namespace Portal.Domain.Constants;

public sealed record FeatureDefinition(
    string Key,
    string Label,
    bool HasRead,
    bool HasWrite,
    bool HasExecute,
    bool SuperadminConfigurable = false);

public static class PortalFeatures
{
    public const string Users = "users";
    public const string Products = "products";
    public const string Platforms = "platforms";
    public const string Documents = "documents";
    public const string DocumentStatistics = "document_statistics";
    public const string PortalSettings = "portal_settings";
    /// <summary>Signing in to the Daily Sales supervisor site (nss-sales). Execute only.</summary>
    public const string DailySales = "daily_sales";
    /// <summary>Daily Sales staff reports: read = Reporting Status and Monthly Report, write = correct entries.</summary>
    public const string DailySalesReports = "daily_sales_reports";
    /// <summary>Daily Sales settings: deadline, edit cutoff and Excel template.</summary>
    public const string DailySalesSettings = "daily_sales_settings";

    public const string AccessRead = "read";
    public const string AccessWrite = "write";
    public const string AccessExecute = "execute";

    public const string LoginPassword = "password";
    public const string LoginOtp = "otp";

    public static readonly FeatureDefinition[] Catalog =
    [
        new(Users, "Users", true, true, false),
        new(Products, "Products", true, true, false),
        new(Platforms, "Fuel Stations", true, true, true),
        new(Documents, "Bills Of Lading", true, true, true),
        new(DocumentStatistics, "Bill Statistics", true, false, false, true),
        new(PortalSettings, "App Configuration", true, true, true),
        new(DailySales, "Daily Sales Entry", false, false, true),
        new(DailySalesReports, "Daily Sales Reports", true, true, false),
        new(DailySalesSettings, "Daily Sales Settings", true, true, false)
    ];

    public static bool IsSuperadminConfigurable(string feature) =>
        Catalog.Any(f => f.Key == feature && f.SuperadminConfigurable);

    public static readonly string[] AdminAreaFeatures =
    [
        Users, Products, Platforms, Documents, DocumentStatistics, PortalSettings,
        DailySalesReports, DailySalesSettings
    ];
}
