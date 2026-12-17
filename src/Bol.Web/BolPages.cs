using System.Text.Json;
using Microsoft.Extensions.Options;
using Portal.Application.Models;
using Portal.Application.Options;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Portal.Infrastructure.Services;
using Portal.Web.Auth;
using Portal.Web.Sites;

namespace Portal.Web.Bol;

/// <summary>
/// The BoL app's pages: the phone login and the upload wizard, plus the files they load and their API. Anything else is 404,
/// so a supervisor never reaches a staff page. The upload page is sent with the signed-in user already filled in.
/// </summary>
public class BolPagesMiddleware(RequestDelegate next, IOptions<SitesOptions> sites)
{
    private static readonly string[] PageFolders = ["/login/", "/upload-document/", "/shared/", "/vendor/"];

    private static readonly HashSet<string> Api = new(StringComparer.OrdinalIgnoreCase)
    {
        "/api/login/operator/request-otp",
        "/api/login/operator/verify-otp",
        "/api/logout",
        "/api/me",
        "/api/portal-settings",
        "/api/public/platforms",
        "/api/public/products",
        "/api/documents",
    };

    public async Task InvokeAsync(HttpContext context)
    {
        if (await SiteSwitch.TryHandleAsync(context, SiteKind.Bol, sites.Value)) return;

        var path = context.Request.Path.Value ?? "/";
        if (path == "/" || path.Length == 0)
        {
            var user = PortalAuth.GetCurrentUser(context);
            context.Response.Redirect(user is not null && RoleHelpers.CanAccessUpload(user) ? "/upload-document/" : "/login/");
            return;
        }
        if (path.Equals("/login", StringComparison.OrdinalIgnoreCase) || path.Equals("/upload-document", StringComparison.OrdinalIgnoreCase))
        {
            context.Response.Redirect(path + "/");
            return;
        }
        if (path.Equals("/upload-document/", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/upload-document/index.html", StringComparison.OrdinalIgnoreCase))
        {
            var user = PortalAuth.GetCurrentUser(context);
            if (user is null || !RoleHelpers.CanAccessUpload(user)) { context.Response.Redirect("/login/"); return; }
            await ServeUploadWithBootstrap(context, user);
            return;
        }
        if (!IsBolPath(path))
        {
            context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }
        await next(context);
    }

    private static bool IsBolPath(string path)
    {
        if (path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase)) return Api.Contains(path);
        if (path.StartsWith("/health", StringComparison.OrdinalIgnoreCase)) return true;
        if (path.Equals(PortalConstants.BrandingLogoUrl, StringComparison.OrdinalIgnoreCase)) return true;
        if (PageFolders.Any(f => path.StartsWith(f, StringComparison.OrdinalIgnoreCase))) return true;
        // The shared stylesheet, scripts and images at the web root.
        return path.LastIndexOf('/') == 0 && Path.HasExtension(path) &&
               !path.EndsWith(".html", StringComparison.OrdinalIgnoreCase);
    }

    private static async Task ServeUploadWithBootstrap(HttpContext context, UserDto user)
    {
        var env = context.RequestServices.GetRequiredService<IWebHostEnvironment>();
        var portal = context.RequestServices.GetRequiredService<IPortalService>();
        var appOptions = context.RequestServices.GetRequiredService<IOptions<AppOptions>>().Value;
        var html = await SharedWebRoot.ReadTextAsync(env, "/upload-document/index.html", context.RequestAborted);
        var settings = await portal.GetPublicPortalSettingsAsync(context.RequestAborted);
        html = PortalBrandingHtml.Apply(html, settings, context.Request);
        var bootstrap = JsonSerializer.Serialize(
            new { user, allow_file_upload = appOptions.EffectiveAllowDocumentFileUpload },
            PortalJson.Options);
        var inject = $"""<script id="upload-bill-bootstrap">window.__UPLOAD_BILL_BOOTSTRAP__ = {bootstrap};</script>""";
        html = html.Replace("</head>", inject + "\n  </head>", StringComparison.OrdinalIgnoreCase);
        html = html.Replace(
            """<main class="container upload-bill-page" id="upload-bill-main" hidden>""",
            """<main class="container upload-bill-page" id="upload-bill-main">""",
            StringComparison.OrdinalIgnoreCase);
        context.Response.ContentType = "text/html; charset=utf-8";
        context.Response.Headers.CacheControl = "no-store, no-cache, must-revalidate, max-age=0";
        await context.Response.WriteAsync(html, context.RequestAborted);
    }
}
