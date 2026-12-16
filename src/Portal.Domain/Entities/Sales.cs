namespace Portal.Domain.Entities;

/// <summary>
/// One fuel station's sales for one day. A station is a row of <c>platforms</c>, matched by its No.
/// Entries are kept when a station is removed or renamed, so the station's name is copied onto the entry.
/// </summary>
public class SalesEntry
{
    public string StationNo { get; set; } = "";
    public DateOnly SalesDate { get; set; }
    public string StationName { get; set; } = "";
    public DateTimeOffset SubmittedAt { get; set; }
    public string SubmittedBy { get; set; } = "";
    public DateTimeOffset UpdatedAt { get; set; }
    public string UpdatedBy { get; set; } = "";
    public List<SalesEntryLine> Lines { get; set; } = [];

    public SalesEntryLine? Line(string product) => Lines.FirstOrDefault(l => l.Product == product);

    public long ProductTotal(string product) => Line(product)?.Total ?? 0;

    public long Total => Lines.Sum(l => l.Total);
}

/// <summary>Litres for one product within an entry, split by sales category.</summary>
public class SalesEntryLine
{
    public string StationNo { get; set; } = "";
    public DateOnly SalesDate { get; set; }
    public string Product { get; set; } = "";
    public int Subsidized { get; set; }
    public int NonSubsidized { get; set; }
    public int FuelCards { get; set; }

    public long Total => (long)Subsidized + NonSubsidized + FuelCards;

    public int this[int column] => column switch { 0 => Subsidized, 1 => NonSubsidized, 2 => FuelCards, _ => 0 };
}

/// <summary>Daily Sales settings: the reporting deadline, the edit cutoff and the Excel title lines and notes. One row.</summary>
public class SalesReportSettings
{
    public const int SingletonId = 1;

    // The defaults the old Daily Sales app showed (nss_sales_reporting_system), used until a row is saved.
    public const string DefaultTitle1 = "Al Maha Petroleum Products Marketing Co. SAOG";
    public const string DefaultTitle2 = "Sales data - Filling Stations - All Values in Liters";
    public static readonly IReadOnlyList<string> DefaultNotes =
    [
        "1. Enter volumes in litres (whole numbers). Leave a cell blank or 0 if no consumption in that category.",
        "2. Subsidized: Include sales by cash and bank VISA cards to subsidized card holders at local rates",
        "3. Non-Subsidized: Include sales by cash and bank VISA cards to non-subsidized card holders at international rates",
        "4. Fuel cards: Include sales to Al Maha - Prepaid and Postpaid fuel cards",
        "5. Total Sales: Total of Subsidized, Non-subsidized and Fuel cards",
        "6. Editing of entered data is allowed only for the past 2 days",
    ];

    public int Id { get; set; } = SingletonId;
    public int DeadlineHour { get; set; } = 12;
    /// <summary>How many days after its report date a supervisor can still enter or edit a day.</summary>
    public int EditCutoffDays { get; set; } = 2;
    public string Title1 { get; set; } = DefaultTitle1;
    public string Title2 { get; set; } = DefaultTitle2;
    /// <summary>Excel notes, one per line.</summary>
    public string Notes { get; set; } = string.Join("\n", DefaultNotes);
    public string UpdatedAt { get; set; } = "";
    public string UpdatedBy { get; set; } = "";

    public IReadOnlyList<string> NoteLines =>
        Notes.Split('\n').Select(n => n.Trim()).Where(n => n.Length > 0).ToList();
}
