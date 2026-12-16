using System.Text;
using Portal.Application.Options;
using Microsoft.Extensions.Configuration;

namespace Portal.Infrastructure.Data;

public static class ConfigurationStartupGuard
{
    private const string ExampleSecretPrefix = "change-me";

    private static readonly string[] ServerOnlyVariables =
    [
        "DATABASE_HOST",
        "DATABASE_PORT",
        "DATABASE_NAME",
        "DATABASE_USER",
        "DATABASE_PASSWORD",
        "DATABASE_SSLMODE",
        "DATABASE_ENCRYPT",
        "DATABASE_TRUST_SERVER_CERTIFICATE",
    ];

    public static void ThrowIfIncomplete(IConfiguration configuration)
    {
        var problems = new List<string>();
        var dbOptions = configuration.GetSection(DatabaseOptions.SectionName).Get<DatabaseOptions>() ?? new DatabaseOptions();
        var deploymentMode = configuration["DEPLOYMENT_MODE"] ?? configuration["App:DeploymentMode"] ?? "prod";
        var isProd = string.Equals(deploymentMode, "prod", StringComparison.OrdinalIgnoreCase);

        var username = (
            configuration["SUPERADMIN_USERNAME"]
            ?? configuration["App:SuperadminUsername"]
            ?? configuration["ADMIN_USERNAME"]
            ?? configuration["App:AdminUsername"]
            ?? "").Trim();
        var password =
            configuration["SUPERADMIN_PASSWORD"]
            ?? configuration["App:SuperadminPassword"]
            ?? configuration["ADMIN_PASSWORD"]
            ?? configuration["App:AdminPassword"]
            ?? "";

        if (!string.IsNullOrEmpty(username) && string.IsNullOrEmpty(password))
        {
            problems.Add(
                "App:SuperadminPassword (or SUPERADMIN_PASSWORD) is required when SuperadminUsername is set. " +
                "Leave both empty to use the bootstrap API instead.");
        }

        ValidateDatabase(configuration, dbOptions, isProd, problems);

        var secretKey = configuration["SECRET_KEY"] ?? configuration["App:SecretKey"];
        if (isProd
            && (string.IsNullOrWhiteSpace(secretKey)
                || secretKey.Trim().StartsWith(ExampleSecretPrefix, StringComparison.OrdinalIgnoreCase)))
        {
            problems.Add(
                "App:SecretKey (or SECRET_KEY) is required when DeploymentMode is prod, " +
                "and must be a real random value rather than the example placeholder.");
        }

        if (problems.Count == 0)
            return;

        var message = new StringBuilder();
        message.AppendLine("Configuration is incomplete. Fill the local appsettings overlay or set the matching environment variables:");
        foreach (var problem in problems)
            message.Append("- ").AppendLine(problem);
        throw new InvalidOperationException(message.ToString().TrimEnd());
    }

    private static void ValidateDatabase(
        IConfiguration configuration,
        DatabaseOptions dbOptions,
        bool isProd,
        List<string> problems)
    {
        if (isProd && string.IsNullOrWhiteSpace(configuration["DATABASE_PROVIDER"]))
        {
            problems.Add(
                "DATABASE_PROVIDER is required when DeploymentMode is prod. Set it to Postgres, MySql, SqlServer, or Sqlite.");
        }

        var rawProvider = DatabaseConnectionResolver.ResolveProvider(configuration, dbOptions);
        if (!DatabaseConnectionResolver.TryNormalizeProvider(rawProvider, out var provider))
        {
            problems.Add(DatabaseConnectionResolver.UnknownProviderMessage(rawProvider));
            return;
        }

        var isSqlite = provider == DatabaseProviders.Sqlite;
        if (dbOptions.IsExternal)
        {
            if (isSqlite)
            {
                problems.Add(
                    "Database:IsExternal requires DATABASE_PROVIDER (or Database:Provider) to be SqlServer, MySql, or Postgres. " +
                    "Sqlite cannot be external.");
            }

            if (!isProd)
            {
                problems.Add(
                    "Database:IsExternal is only allowed when DeploymentMode is prod. Use an internal database for dev.");
            }

            var recreate = dbOptions.RecreateOnStartup
                || string.Equals(configuration["DATABASE_RECREATE_ON_STARTUP"], "true", StringComparison.OrdinalIgnoreCase);
            if (recreate)
            {
                problems.Add(
                    "Database:RecreateOnStartup (and DATABASE_RECREATE_ON_STARTUP) must be false when Database:IsExternal is true. " +
                    "The app never drops an external database.");
            }
        }

        if (!string.IsNullOrWhiteSpace(dbOptions.ConnectionString))
            return;

        ValidateNotApplicable(configuration, provider, problems);
        if (isSqlite)
            return;

        var settings = DatabaseConnectionResolver.ReadSettings(configuration, dbOptions, provider, problems);
        var prefix = dbOptions.IsExternal ? "Database:External" : $"Database:{provider}";

        RequireText(settings.Host, "DATABASE_HOST", $"{prefix}:Host", provider, problems);
        RequireText(settings.Name, "DATABASE_NAME", $"{prefix}:Database", provider, problems);
        RequireText(settings.User, "DATABASE_USER", $"{prefix}:User", provider, problems);
        if (string.IsNullOrEmpty(settings.Password))
        {
            problems.Add(
                $"DATABASE_PASSWORD (or {prefix}:Password) is required for {provider}.");
        }
    }

    private static void ValidateNotApplicable(IConfiguration configuration, string provider, List<string> problems)
    {
        var notApplicable = provider switch
        {
            DatabaseProviders.Sqlite => ServerOnlyVariables,
            DatabaseProviders.SqlServer => new[] { "DATABASE_FILE", "DATABASE_SSLMODE" },
            _ => new[] { "DATABASE_FILE", "DATABASE_ENCRYPT", "DATABASE_TRUST_SERVER_CERTIFICATE" },
        };

        foreach (var name in notApplicable)
        {
            if (!string.IsNullOrWhiteSpace(configuration[name]))
                problems.Add($"{name} does not apply to {provider}. Remove it, or change DATABASE_PROVIDER.");
        }
    }

    private static void RequireText(
        string value,
        string envName,
        string nestedKey,
        string provider,
        List<string> problems)
    {
        if (string.IsNullOrWhiteSpace(value))
            problems.Add($"{envName} (or {nestedKey}) is required for {provider}.");
    }
}
