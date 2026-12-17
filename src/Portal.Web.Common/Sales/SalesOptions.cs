namespace Portal.Web.Sales;

/// <summary>Daily Sales settings from configuration (section "Sales").</summary>
public class SalesOptions
{
    public const string SectionName = "Sales";

    /// <summary>Time zone the stations report in. "Today" and the deadline follow it.</summary>
    public string TimeZone { get; set; } = "Asia/Muscat";

    // Demo data Admin adds at startup (never in Production). Each switch works on its own; see DemoSeeder.

    /// <summary>Supervisor Abu Ali (+968 94515755), linked to whichever of stations ALMFS-001 to ALMFS-003 exist.</summary>
    public bool DemoSupervisor { get; set; }

    /// <summary>Fuel stations ALMFS-001 Al Khuwair, ALMFS-002 Seeb and ALMFS-003 Nizwa (renames them if they already exist).</summary>
    public bool DemoFuelStations { get; set; }

    /// <summary>One bill of lading (DEMO-0001) at station ALMFS-001 (Al Khuwair), dated yesterday.</summary>
    public bool DemoBol { get; set; }

    /// <summary>Daily sales for the two days before today at whichever of stations ALMFS-001 to ALMFS-003 exist.</summary>
    public bool DemoSales { get; set; }
}

/// <summary>A fuel station as Daily Sales sees it: a row of <c>platforms</c>. Code is the station's No.</summary>
public sealed record SalesStation(string Code, string Name)
{
    public static SalesStation None { get; } = new("", "");
}
