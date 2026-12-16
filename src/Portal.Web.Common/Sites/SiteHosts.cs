namespace Portal.Web.Sites;

/// <summary>One supervisor site's public address, for links between the apps.</summary>
public sealed class SupervisorSiteOptions
{
    /// <summary>Full address of the site, e.g. https://bol-automation.almaha.com.om.</summary>
    public string Url { get; set; } = "";

    public bool Enabled => !string.IsNullOrWhiteSpace(Url);

    public string Link(string path) =>
        string.IsNullOrWhiteSpace(Url) ? path : Url.TrimEnd('/') + path;
}

/// <summary>
/// Where the two supervisor apps are, so the app switcher can send a supervisor from one to the other
/// (Sites:Bol:Url and Sites:Sales:Url). Each app runs on its own; this is only for links.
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
