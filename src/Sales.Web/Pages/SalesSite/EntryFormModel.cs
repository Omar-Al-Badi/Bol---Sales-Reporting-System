using Portal.Web.Sales;

namespace Portal.Web.Pages.SalesSite;

/// <summary>The sales entry form, shared by the supervisor page and the manager's "enter for them" page.</summary>
/// <param name="Stations">The supervisor's stations when they have two or more: the title becomes a station switcher.</param>
/// <param name="Locked">No station chosen yet: everything below the switcher is drawn greyed out and inert.</param>
/// <param name="SignInId">Marks this sign-in, so the tab remembers the chosen station only until the next sign-in.</param>
public record EntryFormModel(EntryView View, string? Message, bool MessageIsError,
    IReadOnlyList<StationOption>? Stations = null, bool Locked = false, string? SignInId = null);

/// <summary>One station in the switcher. Tag is Due, Saved or Not due, for the report due now.</summary>
public record StationOption(string Code, string Name, string Tag);
