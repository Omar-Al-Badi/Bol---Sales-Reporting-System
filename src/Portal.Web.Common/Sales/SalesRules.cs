
using Portal.Domain.Entities;

namespace Portal.Web.Sales;

public enum ReportState { OnTime, Late, Missing, Pending }

public record ReportStatus(ReportState State, string Label)
{
    public string Css => State switch
    {
        ReportState.OnTime => "s-ok",
        ReportState.Late => "s-late",
        ReportState.Missing => "s-miss",
        _ => "s-pend",
    };
}

/// <summary>
/// The reporting rules: each day is due by the deadline hour on the next day, and supervisors
/// may enter or edit today and the past <see cref="SalesReportSettings.EditCutoffDays"/> days.
/// Managers may edit any past day.
/// </summary>
public class SalesRules
{
    private readonly SalesReportSettings _settings;
    private readonly SalesClock _clock;

    public SalesRules(SalesReportSettings settings, SalesClock clock)
    {
        _settings = settings;
        _clock = clock;
    }

    public SalesReportSettings Settings => _settings;
    public DateOnly Today => _clock.Today;

    public DateTimeOffset DueAt(DateOnly date) => _clock.At(date.AddDays(1), Math.Clamp(_settings.DeadlineHour, 0, 23));

    public ReportStatus StatusOf(SalesEntry? entry, DateOnly date)
    {
        var due = DueAt(date);
        if (entry != null)
            return entry.SubmittedAt <= due ? new(ReportState.OnTime, "On time") : new(ReportState.Late, "Late");
        return _clock.Now > due
            ? new(ReportState.Missing, "Missing")
            : new(ReportState.Pending, "Due " + due.ToString("ddd HH:mm", System.Globalization.CultureInfo.GetCultureInfo("en-US")));
    }

    public DateOnly MinEditable(bool manager)
    {
        if (manager) return new DateOnly(2000, 1, 1);
        return Today.AddDays(-Math.Clamp(_settings.EditCutoffDays, 0, 30));
    }

    public bool CanEdit(DateOnly date, bool manager) => date <= Today && date >= MinEditable(manager);

    /// <summary>Plain-language description of the days a supervisor can still change, e.g. "today and the past 3 days".</summary>
    public string EditWindowText
    {
        get
        {
            var days = Math.Clamp(_settings.EditCutoffDays, 0, 30);
            return days switch
            {
                0 => "today only",
                1 => "today and yesterday",
                _ => $"today and the past {days} days",
            };
        }
    }

    public string EditRuleText => $"You can enter or edit {EditWindowText}. Report each day by {_settings.DeadlineHour:00}:00 the next day.";
}
