namespace Portal.Web.Sales;

/// <summary>One fuel product on the daily report, in the order the station template uses.</summary>
public record Product(string Key, string Name, string Color);

public static class Products
{
    public static readonly IReadOnlyList<Product> All =
    [
        new("m91", "MOGAS 91", "#1e63c9"),
        new("m95", "MOGAS 95", "#0b8a4a"),
        new("m98", "MOGAS 98", "#990f3d"),
        new("vita", "VITA PLUS", "#7a3fb0"),
        new("dsl", "DIESEL", "#333333"),
    ];

    /// <summary>The three sales categories reported for every product.</summary>
    public static readonly IReadOnlyList<string> Columns = ["Subsidized", "Non-subsidized", "Fuel cards"];
}
