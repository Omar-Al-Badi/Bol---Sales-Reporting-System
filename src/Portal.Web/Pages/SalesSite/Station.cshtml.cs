using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using Portal.Web.Auth;
using Portal.Web.Sales;
using Portal.Web.Sites;

namespace Portal.Web.Pages.SalesSite;

/// <summary>A supervisor's daily sales form for one of the fuel stations assigned to them.</summary>
public class StationModel(EntryService entries) : PageModel
{
    private List<SalesStation> _mine = [];

    public EntryView? View { get; private set; }
    /// <summary>The supervisor's stations for the switcher; null with only one station.</summary>
    public IReadOnlyList<StationOption>? Stations { get; private set; }
    /// <summary>Several stations and none chosen: the form is shown locked until one is picked.</summary>
    public bool Locked { get; private set; }
    public string SignInId => Portal.Web.Sales.SalesSite.SignInId(HttpContext);
    [TempData] public string? Message { get; set; }
    [TempData] public bool MessageIsError { get; set; }

    public async Task<IActionResult> OnGetAsync(string? code, string? date)
    {
        if (!Load(out var signedOut)) return signedOut!;
        SalesStation? station;
        if (string.IsNullOrEmpty(code) && _mine.Count > 1)
        {
            // Each sign-in starts with no station chosen. Nothing here belongs to a station, and saving needs one.
            Locked = true;
            station = SalesStation.None;
        }
        else
        {
            station = Resolve(code);
            if (station == null) return Redirect("/Station");
        }
        View = await entries.BuildViewAsync(station, Locked ? null : Fmt.ParseDate(date), manager: false);
        if (_mine.Count > 1)
            Stations = (await entries.StationTagsAsync(_mine))
                .Select(t => new StationOption(t.Station.Code, t.Station.Name, t.Tag))
                .ToList();
        return Page();
    }

    public async Task<IActionResult> OnPostAsync(string? code, string? date, List<string?> v)
    {
        if (!Load(out var signedOut)) return signedOut!;
        var station = Resolve(code);
        if (station == null) return Redirect("/Station");
        var day = Fmt.ParseDate(date);
        if (day == null) return Redirect("/Station?code=" + Uri.EscapeDataString(station.Code));

        var user = PortalAuth.GetCurrentUser(HttpContext)!;
        var by = string.IsNullOrWhiteSpace(user.PhoneNumber) ? user.Username : user.PhoneNumber;
        var (error, total) = await entries.SaveAsync(station, day.Value, EntryService.ParseValues(v), manager: false, by: by);
        MessageIsError = error != null;
        Message = error ?? $"Saved. Thank you, sales for {Fmt.LongDate(day.Value)} are in ({Fmt.Litres(total)} L).";
        return Redirect($"/Station?code={Uri.EscapeDataString(station.Code)}&date={Fmt.Iso(day.Value)}");
    }

    /// <summary>
    /// The fuel stations assigned to the signed-in supervisor, read again on every request (saving too).
    /// Without Daily Sales access or a station, back to the login page.
    /// </summary>
    private bool Load(out IActionResult? signedOut)
    {
        signedOut = null;
        if (SiteContext.Current(HttpContext) != SiteKind.Sales)
        {
            signedOut = NotFound();
            return false;
        }
        var (_, mine, error) = SupervisorAccess.ForUser(PortalAuth.GetCurrentUser(HttpContext));
        if (error != null)
        {
            signedOut = Redirect("/login/");
            return false;
        }
        _mine = mine;
        return true;
    }

    /// <summary>Only an assigned station. With one station, it is always that one.</summary>
    private SalesStation? Resolve(string? code) =>
        _mine.FirstOrDefault(s => s.Code == code) ?? (_mine.Count == 1 ? _mine[0] : null);
}
