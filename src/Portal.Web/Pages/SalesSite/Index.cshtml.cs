using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using Portal.Web.Auth;
using Portal.Web.Sales;
using Portal.Web.Sites;

namespace Portal.Web.Pages.SalesSite;

/// <summary>
/// The Daily Sales site's home. Signed out: the supervisor login page at /login/. Signed in: the entry form, which asks a
/// supervisor with several stations to choose one first.
/// </summary>
public class IndexModel : PageModel
{
    public IActionResult OnGet()
    {
        if (SiteContext.Current(HttpContext) != SiteKind.Sales) return NotFound();
        var (_, stations, error) = SupervisorAccess.ForUser(PortalAuth.GetCurrentUser(HttpContext));
        if (error != null) return Redirect("/login/");
        return stations.Count == 1
            ? Redirect("/Station?code=" + Uri.EscapeDataString(stations[0].Code))
            : Redirect("/Station");
    }
}
