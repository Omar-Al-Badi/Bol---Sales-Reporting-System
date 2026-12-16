using System.Text.Json;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Portal.Application.Options;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Portal.Infrastructure;
using Portal.Infrastructure.Data;
using Portal.Infrastructure.Services;
using Portal.Web.Auth;
using Portal.Web.HealthChecks;
using Portal.Web.Sites;

namespace Portal.Web;

/// <summary>Start-up steps every app shares: configuration, databases, sign-in, health checks and shared files.</summary>
public static class PortalHost
{
    public static (WebApplicationBuilder Builder, DotEnvLoadResult DotEnv) CreateBuilder(string[] args, PortalApp portalApp)
    {
        var builder = WebApplication.CreateBuilder(args);
        var dotEnv = DotEnvConfiguration.Apply(builder.Configuration, builder.Environment.ContentRootPath);

        builder.WebHost.ConfigureKestrel(options => options.Limits.MaxRequestBodySize = 12 * 1024 * 1024);
        builder.Services.Configure<FormOptions>(options => options.MultipartBodyLengthLimit = 12 * 1024 * 1024);

        ConfigurationStartupGuard.ThrowIfIncomplete(builder.Configuration);

        builder.Services.AddPortalInfrastructure(builder.Configuration, portalApp);
        builder.Services.PostConfigure<DataStorageOptions>(options =>
        {
            var contentRoot = builder.Environment.ContentRootPath;
            options.UploadsPath = Path.GetFullPath(Path.Combine(contentRoot, options.UploadsPath));
            options.DocumentsPath = Path.GetFullPath(Path.Combine(contentRoot, options.DocumentsPath));
        });
        builder.Services.AddPortalAuth();
        builder.Services.Configure<SitesOptions>(builder.Configuration.GetSection(SitesOptions.SectionName));
        builder.Services.AddHealthChecks()
            .AddCheck<SmsGatewayHealthCheck>("sms_gateway")
            .AddCheck<DatabaseHealthCheck>("database");
        builder.Services.ConfigureHttpJsonOptions(options =>
            options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower);
        return (builder, dotEnv);
    }

    /// <summary>Logs the configuration notes, prepares this app's database and folders, and adds the shared files.</summary>
    public static async Task InitializeAsync(WebApplication app, DotEnvLoadResult dotEnv)
    {
        if (dotEnv.FilePath is not null)
            app.Logger.LogInformation("Loaded {Count} setting(s) from {Path}: {Keys}", dotEnv.Keys.Count, dotEnv.FilePath, string.Join(", ", dotEnv.Keys));
        if (dotEnv.IgnoredKeys.Count > 0)
            app.Logger.LogWarning(
                "Ignored {Keys} in .env: the host reads these before the file loads. Set them in the launch profile, the shell, or Coolify.",
                string.Join(", ", dotEnv.IgnoredKeys));
        if (dotEnv.DatabaseMixedWithAppsettings)
            app.Logger.LogWarning(
                "Database values from .env are combined with {Files}. Any value not set in .env falls back to those files. Set USE_APPSETTINGS=false to use only .env.",
                string.Join(", ", dotEnv.AppsettingsFiles));
        if (!dotEnv.AppsettingsEnabled)
            app.Logger.LogInformation("appsettings*.json files are ignored because USE_APPSETTINGS is false.");

        using (var scope = app.Services.CreateScope())
            await scope.ServiceProvider.GetRequiredService<IDatabaseBootstrapService>().InitializeAsync();

        var storage = app.Services.GetRequiredService<IOptions<DataStorageOptions>>().Value;
        Directory.CreateDirectory(storage.UploadsPath);
        Directory.CreateDirectory(storage.DocumentsPath);
        Directory.CreateDirectory("logs");

        app.Environment.UseSharedWebRoot();
    }

    /// <summary>Error handling, no-cache API answers and the signed-in user, before any app middleware.</summary>
    public static void UsePortalCommon(this WebApplication app)
    {
        app.UseMiddleware<ApiExceptionMiddleware>();
        app.UseMiddleware<NoCacheMiddleware>();
        app.UseMiddleware<PortalSessionMiddleware>();
    }

    /// <summary>index.html for folder addresses, then the app's own and the shared static files.</summary>
    public static void UsePortalStaticFiles(this WebApplication app)
    {
        var defaultFiles = new DefaultFilesOptions { FileProvider = app.Environment.WebRootFileProvider };
        defaultFiles.DefaultFileNames.Clear();
        defaultFiles.DefaultFileNames.Add("index.html");
        app.UseDefaultFiles(defaultFiles);
        app.UseStaticFiles(new StaticFileOptions
        {
            FileProvider = app.Environment.WebRootFileProvider,
            // Pages and scripts are not versioned in their addresses, so the browser must check for a newer
            // copy each time (a cheap 304 when unchanged). Without this it may pair a cached script with a
            // newer page, and a script that no longer matches its page breaks the screen.
            OnPrepareResponse = ctx =>
            {
                var ext = Path.GetExtension(ctx.File.Name);
                if (ext is ".html" or ".js" or ".css" or ".mjs")
                    ctx.Context.Response.Headers.CacheControl = "no-cache";
            },
        });
    }

    /// <summary>Health checks, the shared API and the App Configuration logo.</summary>
    public static void MapPortalCommon(this WebApplication app)
    {
        app.MapHealthChecks("/health");
        app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false });
        app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Name == "database" });
        app.MapSharedApi();

        // The logo uploaded in App Configuration. Its bytes are in the settings row (BoL and Daily Sales have a copy);
        // Admin also keeps the file, which older settings rows point to.
        app.MapGet(PortalConstants.BrandingLogoUrl, async (DirectoryDbContext db, IOptions<DataStorageOptions> storageOptions, CancellationToken ct) =>
        {
            var row = await db.PortalSettings.AsNoTracking()
                .Select(s => new { s.LogoPath, s.LogoContent, s.LogoContentType })
                .FirstOrDefaultAsync(ct);
            if (row?.LogoContent is { Length: > 0 } && PortalLogo.IsCustom(row.LogoPath))
                return Results.File(row.LogoContent, row.LogoContentType ?? "application/octet-stream");
            var name = PortalLogo.StoredFileName(row?.LogoPath);
            var path = name is null ? null : Path.Combine(storageOptions.Value.UploadsPath, name);
            if (path is null || !File.Exists(path))
                return Results.Redirect(PortalConstants.DefaultLogoPath);
            return Results.File(path, PortalLogo.ContentType(name!));
        }).AllowAnonymous();
    }
}
