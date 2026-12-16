using Portal.Web.Sales;
using System.Text.Json;
using Portal.Application.Options;
using Portal.Infrastructure;
using Portal.Infrastructure.Data;
using Portal.Infrastructure.Services;
using Portal.Web;
using Portal.Web.Auth;
using Portal.Web.HealthChecks;
using Portal.Web.Sites;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Rewrite;
using Microsoft.Extensions.Options;

var builder = WebApplication.CreateBuilder(args);
var dotEnv = DotEnvConfiguration.Apply(builder.Configuration, builder.Environment.ContentRootPath);

builder.WebHost.ConfigureKestrel(options =>
{
    options.Limits.MaxRequestBodySize = 12 * 1024 * 1024;
});

builder.Services.Configure<FormOptions>(options =>
{
    options.MultipartBodyLengthLimit = 12 * 1024 * 1024;
});

ConfigurationStartupGuard.ThrowIfIncomplete(builder.Configuration);

builder.Services.AddPortalInfrastructure(builder.Configuration);
builder.Services.PostConfigure<DataStorageOptions>(options =>
{
    var contentRoot = builder.Environment.ContentRootPath;
    options.UploadsPath = Path.GetFullPath(Path.Combine(contentRoot, options.UploadsPath));
    options.DocumentsPath = Path.GetFullPath(Path.Combine(contentRoot, options.DocumentsPath));
});
builder.Services.AddPortalAuth();
builder.Services.Configure<SitesOptions>(builder.Configuration.GetSection(SitesOptions.SectionName));
builder.Services.AddDailySales(builder.Configuration);
builder.Services.AddHealthChecks()
    .AddCheck<SmsGatewayHealthCheck>("sms_gateway")
    .AddCheck<DatabaseHealthCheck>("database");
builder.Services.ConfigureHttpJsonOptions(options =>
{
    options.SerializerOptions.PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower;
});

var app = builder.Build();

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
{
    await scope.ServiceProvider.GetRequiredService<IDatabaseBootstrapService>().InitializeAsync();
}
// Development only: demo Daily Sales for the fuel stations when Sales:SeedDemo is on and there are no sales yet.
await DemoSeeder.SeedOnStartupAsync(app);

var storage = app.Services.GetRequiredService<IOptions<DataStorageOptions>>().Value;
Directory.CreateDirectory(storage.UploadsPath);
Directory.CreateDirectory(storage.DocumentsPath);
Directory.CreateDirectory("logs");

var rewrite = new RewriteOptions()
    .AddRedirect(@"^login$", "/login/")
    .AddRedirect(@"^admin$", "/admin/users/")
    .AddRedirect(@"^admin/users$", "/admin/users/")
    .AddRedirect(@"^admin/products$", "/admin/products/")
    .AddRedirect(@"^admin/fuel-stations$", "/admin/fuel-stations/")
    .AddRedirect(@"^admin/app-configuration$", "/admin/app-configuration/")
    .AddRedirect(@"^admin/document-management$", "/admin/document-management/")
    .AddRedirect(@"^admin/documents$", "/admin/documents/")
    .AddRedirect(@"^admin/sales$", "/admin/sales/")
    .AddRedirect(@"^admin/sales/(month|settings)$", "/admin/sales/$1/")
    // The lab's Daily Sales staff pages.
    .AddRedirect(@"^(?i)Sales/?$", "/admin/sales/", 301)
    .AddRedirect(@"^(?i)Sales/Month/?$", "/admin/sales/month/", 301)
    .AddRedirect(@"^(?i)Sales/Settings/?$", "/admin/sales/settings/", 301)
    .AddRedirect(@"^admin/documents/(\d+)$", "/admin/documents/$1/")
    .AddRedirect(@"^upload-document$", "/upload-document/")
    .AddRedirect(@"^portal-settings$", "/admin/app-configuration/")
    // Portal Settings was renamed App Configuration; the lab's Razor addresses land here too.
    .AddRedirect(@"^admin/portal-settings(/.*)?$", "/admin/app-configuration/", 301)
    .AddRedirect(@"^(?i)(BillOfLading|AppConfiguration)/?$", "/admin/app-configuration/", 301);
app.UseRewriter(rewrite);

app.UseMiddleware<ApiExceptionMiddleware>();
app.UseMiddleware<NoCacheMiddleware>();
app.UseMiddleware<PortalSessionMiddleware>();
// Supervisor hostnames serve only their own pages. Must stay before the page and file middleware.
app.UseMiddleware<SiteHostMiddleware>();
app.UseMiddleware<PageAuthMiddleware>();
app.UseMiddleware<AdminSpaPathMiddleware>();
app.UseMiddleware<PortalBrandingHtmlMiddleware>();

var defaultFiles = new DefaultFilesOptions();
defaultFiles.DefaultFileNames.Clear();
defaultFiles.DefaultFileNames.Add("index.html");
app.UseDefaultFiles(defaultFiles);

app.UseStaticFiles(new StaticFileOptions
{
    OnPrepareResponse = ctx =>
    {
        if (ctx.Context.Request.Path.StartsWithSegments("/data/uploads"))
            ctx.Context.Response.Headers.CacheControl = "public, max-age=300";
    }
});

app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(
        Path.GetFullPath(storage.UploadsPath)),
    RequestPath = "/data/uploads"
});

// Routing runs after the site middleware, which rewrites Daily Sales addresses (/, /Station) to their pages.
app.UseRouting();
app.UseAuthorization();
app.MapHealthChecks("/health");
app.MapHealthChecks("/health/live", new HealthCheckOptions { Predicate = _ => false });
app.MapHealthChecks("/health/ready", new HealthCheckOptions { Predicate = check => check.Name == "database" });
app.MapPortalApi();
// The Daily Sales supervisor pages (Pages/SalesSite), reached only through the Daily Sales hostname.
app.MapRazorPages();

// The logo uploaded in App Configuration, at the same address on every hostname.
app.MapGet(PortalConstants.BrandingLogoUrl, async (PortalDbContext db, IOptions<DataStorageOptions> storageOptions, CancellationToken ct) =>
{
    var stored = await db.PortalSettings.AsNoTracking().Select(s => s.LogoPath).FirstOrDefaultAsync(ct);
    var name = PortalLogo.StoredFileName(stored);
    var path = name is null ? null : Path.Combine(storageOptions.Value.UploadsPath, name);
    if (path is null || !File.Exists(path))
        return Results.Redirect(PortalConstants.DefaultLogoPath);
    return Results.File(path, PortalLogo.ContentType(name!));
}).AllowAnonymous();

app.Run();

public partial class Program;
