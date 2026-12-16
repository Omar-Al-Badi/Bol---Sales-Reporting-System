using Portal.Web.Auth;

namespace Portal.Web.Sites;

/// <summary>One supervisor site: the hostnames that serve it and its public address.</summary>
public sealed class SupervisorSiteOptions
{
    /// <summary>Hostnames (no port) that serve only this site, e.g. bol-automation.almaha.com.om.</summary>
    public string[] Hosts { get; set; } = [];

    /// <summary>Full address of the site, e.g. https://bol-automation.almaha.com.om. Used for links and redirects.</summary>
    public string Url { get; set; } = "";

    public bool Enabled => Hosts.Any(h => !string.IsNullOrWhiteSpace(h));

    public bool Matches(HttpContext context) =>
        Hosts.Any(h => string.Equals(h.Trim(), context.Request.Host.Host, StringComparison.OrdinalIgnoreCase));

    public string Link(string path) =>
        string.IsNullOrWhiteSpace(Url) ? path : Url.TrimEnd('/') + path;
}

/// <summary>
/// The app answers on three kinds of hostname: the admin dashboard (any host not listed below),
/// the BoL supervisor site (Sites:Bol:Hosts) and the Daily Sales supervisor site (Sites:Sales:Hosts).
/// </summary>
public sealed class SitesOptions
{
    public const string SectionName = "Sites";

    public SupervisorSiteOptions Bol { get; set; } = new();
    public SupervisorSiteOptions Sales { get; set; } = new();
}

public enum SiteKind
{
    Admin,
    Bol,
    Sales
}

public static class SiteContext
{
    private const string ItemKey = "PortalSite";

    public static SiteKind Current(HttpContext context) =>
        context.Items.TryGetValue(ItemKey, out var kind) && kind is SiteKind k ? k : SiteKind.Admin;

    internal static void Set(HttpContext context, SiteKind kind) => context.Items[ItemKey] = kind;
}

/// <summary>
/// Keeps each supervisor hostname to its own pages. On the BoL host only the phone login, the bill upload,
/// the files they load and their API calls are served; everything else is 404, so supervisors never reach
/// an admin page or the password login. The Daily Sales host is handled by <see cref="Portal.Web.Sales.SalesSite"/>. On the admin host, the supervisor login moves to the BoL site
/// when that site is configured.
/// </summary>
public sealed class SiteHostMiddleware(RequestDelegate next, Microsoft.Extensions.Options.IOptions<SitesOptions> options)
{
    private static readonly string[] BolPageFolders = ["/login/", "/upload-document/", "/shared/"];

    private static readonly HashSet<string> BolApi = new(StringComparer.OrdinalIgnoreCase)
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
        var sites = options.Value;
        var path = context.Request.Path.Value ?? "/";

        if (sites.Bol.Enabled && sites.Bol.Matches(context))
        {
            SiteContext.Set(context, SiteKind.Bol);
            if (await SiteSwitch.TryHandleAsync(context, SiteKind.Bol, sites)) return;
            if (!IsBolPath(path))
            {
                context.Response.StatusCode = StatusCodes.Status404NotFound;
                return;
            }
            await next(context);
            return;
        }

        if (sites.Sales.Enabled && sites.Sales.Matches(context))
        {
            SiteContext.Set(context, SiteKind.Sales);
            if (await SiteSwitch.TryHandleAsync(context, SiteKind.Sales, sites)) return;
            if (await Portal.Web.Sales.SalesSite.HandleAsync(context)) return;
            await next(context);
            return;
        }

        SiteContext.Set(context, SiteKind.Admin);
        if (path.StartsWith(Portal.Web.Sales.SalesSite.PagePrefix, StringComparison.OrdinalIgnoreCase))
        {
            // The Daily Sales pages are served on the Daily Sales hostname only.
            var rest = path[Portal.Web.Sales.SalesSite.PagePrefix.Length..];
            if (sites.Sales.Enabled && !string.IsNullOrWhiteSpace(sites.Sales.Url))
                context.Response.Redirect(sites.Sales.Link(rest.Length == 0 ? "/" : rest) + context.Request.QueryString);
            else
                context.Response.StatusCode = StatusCodes.Status404NotFound;
            return;
        }
        if (sites.Bol.Enabled && !string.IsNullOrWhiteSpace(sites.Bol.Url))
        {
            // Supervisors sign in on the BoL site; this host keeps the staff (password) login.
            if (path.Equals("/login/", StringComparison.OrdinalIgnoreCase) ||
                path.Equals("/login/index.html", StringComparison.OrdinalIgnoreCase))
            {
                context.Response.Redirect(sites.Bol.Link("/login/"));
                return;
            }
            if ((path == "/" || path.Length == 0) && PortalAuth.GetCurrentUser(context) is null)
            {
                context.Response.Redirect("/admin/login/");
                return;
            }
        }
        await next(context);
    }

    private static bool IsBolPath(string path)
    {
        if (path == "/" || path.Length == 0) return true;
        if (path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase)) return BolApi.Contains(path);
        if (path.Equals(Portal.Domain.Constants.PortalConstants.BrandingLogoUrl, StringComparison.OrdinalIgnoreCase)) return true;
        if (path.Equals("/login", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/upload-document", StringComparison.OrdinalIgnoreCase)) return true;
        if (BolPageFolders.Any(f => path.StartsWith(f, StringComparison.OrdinalIgnoreCase))) return true;
        // The shared stylesheet, scripts and images that sit at the web root.
        return path.LastIndexOf('/') == 0 && Path.HasExtension(path) &&
               !path.EndsWith(".html", StringComparison.OrdinalIgnoreCase);
    }
}
