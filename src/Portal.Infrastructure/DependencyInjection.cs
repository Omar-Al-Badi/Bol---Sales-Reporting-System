using Portal.Application.Options;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Portal.Infrastructure.Data;
using Portal.Infrastructure.Integrations;
using Portal.Infrastructure.Services;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace Portal.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddPortalInfrastructure(this IServiceCollection services, IConfiguration configuration, PortalApp app)
    {
        services.Configure<AppOptions>(configuration.GetSection(AppOptions.SectionName));
        services.Configure<AppOptions>(options =>
        {
            options.DeploymentMode = configuration["DEPLOYMENT_MODE"] ?? configuration["App:DeploymentMode"] ?? options.DeploymentMode;
            options.SecretKey = configuration["SECRET_KEY"] ?? configuration["App:SecretKey"];
            options.SetupToken = configuration["SETUP_TOKEN"] ?? configuration["App:SetupToken"] ?? "";
            options.SuperadminUsername = configuration["SUPERADMIN_USERNAME"] ?? configuration["App:SuperadminUsername"];
            options.SuperadminPassword = configuration["SUPERADMIN_PASSWORD"] ?? configuration["App:SuperadminPassword"];
            options.AdminUsername = configuration["ADMIN_USERNAME"];
            options.AdminPassword = configuration["ADMIN_PASSWORD"];
            options.SeedProducts = configuration["SEED_PRODUCTS"] ?? configuration["App:SeedProducts"];
            options.DocumentRecipientEmail = configuration["DOCUMENT_RECIPIENT_EMAIL"] ?? configuration["App:DocumentRecipientEmail"];
            options.SmsDefaultCountryCode = configuration["SMS_DEFAULT_COUNTRY_CODE"] ?? options.SmsDefaultCountryCode;
            options.AppTimezone = configuration["APP_TIMEZONE"] ?? options.AppTimezone;
            if (bool.TryParse(configuration["ALLOW_OTP_BYPASS"], out var bypass))
                options.AllowOtpBypass = bypass;
            if (bool.TryParse(configuration["SHOW_TEST_MODE_INDICATOR"] ?? configuration["App:ShowTestModeIndicator"], out var showTestMode))
                options.ShowTestModeIndicator = showTestMode;
            if (bool.TryParse(configuration["ALLOW_DOCUMENT_FILE_UPLOAD"] ?? configuration["App:AllowDocumentFileUpload"], out var allowFileUpload))
                options.AllowDocumentFileUpload = allowFileUpload;
            if (bool.TryParse(configuration["SHOW_MAILTRAP_PROVIDER"] ?? configuration["App:ShowMailtrapProvider"], out var showMailtrap))
                options.ShowMailtrapProvider = showMailtrap;
            if (bool.TryParse(configuration["ALLOW_UPLOAD_SUCCESS_ON_EMAIL_FAILURE"] ?? configuration["App:AllowUploadSuccessOnEmailFailure"], out var allowUploadSuccessOnEmailFailure))
                options.AllowUploadSuccessOnEmailFailure = allowUploadSuccessOnEmailFailure;
        });

        services.Configure<DatabaseOptions>(configuration.GetSection(DatabaseOptions.SectionName));
        services.Configure<DataStorageOptions>(configuration.GetSection(DataStorageOptions.SectionName));

        var dbOptions = configuration.GetSection(DatabaseOptions.SectionName).Get<DatabaseOptions>() ?? new DatabaseOptions();
        var deploymentMode = configuration["DEPLOYMENT_MODE"] ?? configuration["App:DeploymentMode"] ?? "prod";
        var own = DatabaseConnectionResolver.Resolve(configuration, dbOptions, deploymentMode);
        ResolvedDatabase Other(PortalApp other) =>
            DatabaseConnectionResolver.ResolveOtherApp(configuration, dbOptions, deploymentMode, own.Provider, other);

        services.AddSingleton(new PortalAppInfo(app));
        switch (app)
        {
            case PortalApp.Admin:
                // Admin owns the directory, and reads (and for corrections, writes) the BoL and Daily Sales databases.
                AddContext<PortalDbContext>(services, own);
                AddContext<BolDbContext>(services, Other(PortalApp.Bol));
                AddContext<SalesDbContext>(services, Other(PortalApp.Sales));
                services.AddScoped<DirectoryDbContext>(sp => sp.GetRequiredService<PortalDbContext>());
                break;
            case PortalApp.Bol:
                AddContext<BolDbContext>(services, own);
                AddContext<PortalDbContext>(services, DatabaseConnectionResolver.ReadOnly(Other(PortalApp.Admin)));
                services.AddScoped<DirectoryDbContext>(sp => sp.GetRequiredService<BolDbContext>());
                services.AddSingleton<DirectoryCopySync<BolDbContext>>();
                services.AddSingleton<IDirectoryCopy>(sp => sp.GetRequiredService<DirectoryCopySync<BolDbContext>>());
                services.AddHostedService(sp => sp.GetRequiredService<DirectoryCopySync<BolDbContext>>());
                break;
            case PortalApp.Sales:
                AddContext<SalesDbContext>(services, own);
                AddContext<PortalDbContext>(services, DatabaseConnectionResolver.ReadOnly(Other(PortalApp.Admin)));
                services.AddScoped<DirectoryDbContext>(sp => sp.GetRequiredService<SalesDbContext>());
                services.AddSingleton<DirectoryCopySync<SalesDbContext>>();
                services.AddSingleton<IDirectoryCopy>(sp => sp.GetRequiredService<DirectoryCopySync<SalesDbContext>>());
                services.AddHostedService(sp => sp.GetRequiredService<DirectoryCopySync<SalesDbContext>>());
                break;
        }

        services.AddHttpClient("sms", client =>
            client.Timeout = TimeSpan.FromSeconds(PortalConstants.OtpSendTimeoutSeconds));

        // One key ring for all three apps: Admin encrypts the SMS and email passwords with it, BoL and Daily Sales read them,
        // and the app switcher's links pass between BoL and Daily Sales. Admin makes new keys; the others only read them.
        var keysDir = Path.GetFullPath(configuration["DataProtection:KeysPath"] ?? Path.Combine(dbOptions.DataDirectory, "keys"));
        Directory.CreateDirectory(keysDir);
        var dataProtection = services.AddDataProtection()
            .SetApplicationName("Portal")
            .PersistKeysToFileSystem(new DirectoryInfo(keysDir));
        if (app != PortalApp.Admin)
            dataProtection.DisableAutomaticKeyGeneration();

        services.AddSingleton<IPasswordHasher, PasswordHasher>();
        services.AddSingleton<ISessionTokenService, SessionTokenService>();
        services.AddSingleton<IPortalSecretProtector, PortalSecretProtector>();
        services.AddScoped<IPortalService, PortalService>();
        services.AddScoped<IRoleCatalogService, RoleCatalogService>();
        services.AddScoped<IDatabaseBootstrapService, DatabaseBootstrapService>();
        services.AddSingleton<IEmailService, EmailService>();
        services.AddSingleton<ISmsService, SmsService>();
        services.AddSingleton<SmsFailureTracker>();
        services.AddSingleton<IFileStorageService, FileStorageService>();

        return services;
    }

    private static void AddContext<TContext>(IServiceCollection services, ResolvedDatabase database) where TContext : DbContext
    {
        var provider = database.Provider;
        var connectionString = database.ConnectionString;
        // Each database keeps its own migration history, so the three apps' migrations never mix.
        var history = $"__EFMigrationsHistory_{typeof(TContext).Name.Replace("DbContext", "")}";
        services.AddDbContext<TContext>(options =>
        {
            if (string.Equals(provider, DatabaseProviders.SqlServer, StringComparison.OrdinalIgnoreCase))
            {
                options.UseSqlServer(connectionString, sql =>
                {
                    sql.MigrationsAssembly(PortalMigrationAssemblies.SqlServer);
                    sql.MigrationsHistoryTable(history);
                });
                return;
            }

            if (string.Equals(provider, DatabaseProviders.MySql, StringComparison.OrdinalIgnoreCase))
            {
                ServerVersion serverVersion;
                try
                {
                    serverVersion = ServerVersion.AutoDetect(connectionString);
                }
                catch
                {
                    serverVersion = ServerVersion.Parse("8.4.0-mysql");
                }

                options.UseMySql(connectionString, serverVersion, mysql =>
                {
                    mysql.MigrationsAssembly(PortalMigrationAssemblies.MySql);
                    mysql.MigrationsHistoryTable(history);
                });
                return;
            }

            if (string.Equals(provider, DatabaseProviders.Postgres, StringComparison.OrdinalIgnoreCase))
            {
                options.UseNpgsql(connectionString, npgsql =>
                {
                    npgsql.MigrationsAssembly(PortalMigrationAssemblies.Postgres);
                    npgsql.MigrationsHistoryTable(history);
                });
                return;
            }

            options.UseSqlite(connectionString, sqlite =>
            {
                sqlite.MigrationsAssembly(PortalMigrationAssemblies.Sqlite);
                sqlite.MigrationsHistoryTable(history);
            });
        });
    }
}
