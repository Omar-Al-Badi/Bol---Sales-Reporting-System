using Portal.Infrastructure;
using Portal.Web;
using Portal.Web.Auth;
using Portal.Web.Bol;

// The Bill of Lading supervisor app: phone sign-in and the bill upload. It keeps its own database (documents, sign-in
// codes) and a copy of Admin's directory, so it keeps running while Admin is changed, restarted or down.
var (builder, dotEnv) = PortalHost.CreateBuilder(args, PortalApp.Bol);

var app = builder.Build();
await PortalHost.InitializeAsync(app, dotEnv);

app.UsePortalCommon();
app.UseMiddleware<BolPagesMiddleware>();
app.UseMiddleware<PortalBrandingHtmlMiddleware>();
app.UsePortalStaticFiles();

app.UseRouting();
app.UseAuthorization();
app.MapPortalCommon();
app.MapOperatorLoginApi();
app.MapBolApi();

app.Run();

public partial class Program;
