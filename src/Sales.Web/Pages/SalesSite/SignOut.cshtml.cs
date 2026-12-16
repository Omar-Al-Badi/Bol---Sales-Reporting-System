using Microsoft.AspNetCore.Antiforgery;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using Portal.Web.Auth;

namespace Portal.Web.Pages.SalesSite;

/// <summary>
/// Ends the sign-in on the Daily Sales site. The anti-forgery token is checked here rather than by the automatic filter,
/// so a sign-in that has already expired lands on the login page instead of a 400 error.
/// </summary>
[IgnoreAntiforgeryToken]
public class SignOutModel(IAntiforgery antiforgery) : PageModel
{
    public IActionResult OnGet() => Redirect("/");

    public async Task<IActionResult> OnPostAsync()
    {
        if (PortalAuth.GetCurrentUser(HttpContext) is null) return Redirect("/login/");
        if (!await antiforgery.IsRequestValidAsync(HttpContext)) return BadRequest();
        Response.ClearPortalSession(Request.IsHttps);
        return Redirect("/login/");
    }
}
