using System.Globalization;

namespace Portal.Web.Sales;

/// <summary>Display formats shared by the pages and the Excel export.</summary>
public static class Fmt
{
    private static readonly CultureInfo En = CultureInfo.GetCultureInfo("en-US");

    public static string Litres(long n) => n.ToString("N0", En);

    public static string Iso(DateOnly d) => d.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

    public static string Month(DateOnly d) => d.ToString("yyyy-MM", CultureInfo.InvariantCulture);

    /// <summary>"Sat 13 Dec"</summary>
    public static string LongDate(DateOnly d) => d.ToString("ddd d MMM", En);

    public static string MonthName(int month) => En.DateTimeFormat.GetMonthName(month);

    public static string DayShort(DateOnly d) => d.ToString("ddd", En);

    /// <summary>"Monday 14 Dec"</summary>
    public static string FullDate(DateOnly d) => d.ToString("dddd d MMM", En);

    /// <summary>"Monday"</summary>
    public static string Weekday(DateOnly d) => d.ToString("dddd", En);

    /// <summary>"Dec"</summary>
    public static string MonthShort(DateOnly d) => d.ToString("MMM", En);

    /// <summary>"20:47"</summary>
    public static string Clock(DateTimeOffset t) => t.ToString("HH:mm", En);

    /// <summary>A calm, rounded countdown such as "About 2 hours left"; null when the deadline has passed.</summary>
    public static string? TimeLeft(TimeSpan remaining)
    {
        if (remaining <= TimeSpan.Zero) return null;
        if (remaining.TotalMinutes < 60)
        {
            var minutes = Math.Max(1, (int)Math.Round(remaining.TotalMinutes));
            return minutes == 1 ? "About 1 minute left" : $"About {minutes} minutes left";
        }
        var hours = Math.Max(1, (int)Math.Round(remaining.TotalHours));
        return hours == 1 ? "About 1 hour left" : $"About {hours} hours left";
    }

    public static string Stamp(DateTimeOffset t) => t.ToString("ddd d MMM, HH:mm", En);

    public static string Short(DateTimeOffset t) => t.ToString("d MMM, HH:mm", En);

    public static DateOnly? ParseDate(string? s) =>
        DateOnly.TryParseExact(s, "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;

    public static DateOnly? ParseMonth(string? s) =>
        DateOnly.TryParseExact(s + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var d) ? d : null;
}
