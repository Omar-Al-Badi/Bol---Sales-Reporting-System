using Portal.Infrastructure;
using Portal.Web;
using Portal.Web.Sales;

// The Daily Sales supervisor app: phone sign-in and the daily sales form. It keeps its own database (sales entries,
// sign-in codes) and a copy of Admin's directory, so it keeps running while Admin is changed, restarted or down.
var (builder, dotEnv) = PortalHost.CreateBuilder(args, PortalApp.Sales);
builder.Services.AddDailySales(builder.Configuration);

var app = builder.Build();
await PortalHost.InitializeAsync(app, dotEnv);
// Development only: demo sales for the fuel stations when Sales:SeedDemo is on and there are no sales yet.
await DemoSeeder.SeedOnStartupAsync(app);

app.UsePortalCommon();
app.UseMiddleware<SalesSiteMiddleware>();
app.UseMiddleware<PortalBrandingHtmlMiddleware>();
app.UsePortalStaticFiles();

// Routing runs after the site middleware, which rewrites the addresses (/, /Station) to the Razor pages.
app.UseRouting();
app.UseAuthorization();
app.MapPortalCommon();
app.MapRazorPages();

app.Run();

public partial class Program;
