using Portal.Web.Sales;
using System.Text.Json;
using Portal.Application.Options;
using Portal.Infrastructure;
using Portal.Infrastructure.Data;
using Portal.Infrastructure.Services;
using Portal.Web;
using Portal.Web.Auth;
using Portal.Web.Admin;
using Portal.Web.HealthChecks;
using Portal.Web.Sites;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Microsoft.EntityFrameworkCore;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.Rewrite;
using Microsoft.Extensions.Options;

// The staff app: users, roles, stations, App Configuration, and the BoL documents and Daily Sales screens. It owns the
// shared directory and reads the BoL and Daily Sales databases, so it can be changed and restarted without affecting them.
var (builder, dotEnv) = PortalHost.CreateBuilder(args, PortalApp.Admin);
builder.Services.AddDailySalesCore(builder.Configuration);

var app = builder.Build();
await PortalHost.InitializeAsync(app, dotEnv);
// Development only: demo data for the Sales:Demo* switches. Admin owns the directory, so it seeds here, and it sets up
// the BoL and Daily Sales tables first so the order the apps start in doesn't matter.
await DemoSeeder.SeedOnStartupAsync(app);

var rewrite = new RewriteOptions()
    // Supervisors sign in on the BoL and Daily Sales apps; this app keeps the staff login.
    .AddRedirect(@"^login(/(index\.html)?)?$", "/admin/login/")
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
    .AddRedirect(@"^portal-settings$", "/admin/app-configuration/")
    // Portal Settings was renamed App Configuration; the lab's Razor addresses land here too.
    .AddRedirect(@"^admin/portal-settings(/.*)?$", "/admin/app-configuration/", 301)
    .AddRedirect(@"^(?i)(BillOfLading|AppConfiguration)/?$", "/admin/app-configuration/", 301);
app.UseRewriter(rewrite);

app.UsePortalCommon();
app.UseMiddleware<PageAuthMiddleware>();
app.UseMiddleware<AdminSpaPathMiddleware>();
app.UseMiddleware<PortalBrandingHtmlMiddleware>();
app.UsePortalStaticFiles();

var storage = app.Services.GetRequiredService<IOptions<DataStorageOptions>>().Value;
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new Microsoft.Extensions.FileProviders.PhysicalFileProvider(Path.GetFullPath(storage.UploadsPath)),
    RequestPath = "/data/uploads",
    OnPrepareResponse = ctx => ctx.Context.Response.Headers.CacheControl = "public, max-age=300",
});

app.UseRouting();
app.UseAuthorization();
app.MapPortalCommon();
app.MapAdminApi();

app.Run();

public partial class Program;
