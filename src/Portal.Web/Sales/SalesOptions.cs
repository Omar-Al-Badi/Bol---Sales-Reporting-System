namespace Portal.Web.Sales;

/// <summary>Daily Sales settings from configuration (section "Sales").</summary>
public class SalesOptions
{
    public const string SectionName = "Sales";

    /// <summary>Time zone the stations report in. "Today" and the deadline follow it.</summary>
    public string TimeZone { get; set; } = "Asia/Muscat";

    /// <summary>Add two weeks of demo sales for the existing fuel stations when there are none (never in Production).</summary>
    public bool SeedDemo { get; set; }
}

/// <summary>A fuel station as Daily Sales sees it: a row of <c>platforms</c>. Code is the station's No.</summary>
public sealed record SalesStation(string Code, string Name)
{
    public static SalesStation None { get; } = new("", "");
}
