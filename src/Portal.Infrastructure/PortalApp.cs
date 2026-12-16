namespace Portal.Infrastructure;

/// <summary>Which of the three apps is running: Admin (staff), BoL (supervisor uploads) or Sales (supervisor daily sales).</summary>
public enum PortalApp
{
    Admin,
    Bol,
    Sales,
}

public sealed record PortalAppInfo(PortalApp App)
{
    /// <summary>
    /// The app's own session cookie. Browsers share cookies between ports of one host, so with the apps on
    /// localhost:5280, 5281 and 5282 a shared name would let one app's sign-in replace another's.
    /// </summary>
    public string SessionCookieName { get; } = $"portal_session_{App.ToString().ToLowerInvariant()}";
}
