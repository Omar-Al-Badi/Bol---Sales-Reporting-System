using Microsoft.EntityFrameworkCore;
using Portal.Domain.Entities;
using Portal.Infrastructure.Data;

namespace Portal.Web.Sales;

public record DateChip(
    DateOnly Date,
    string Label,
    string Status,
    string Css,
    bool Selected,
    bool CanEdit,
    ReportState State,
    string RelativeLabel,
    DateTimeOffset DueAt,
    string? SubmittedTime);

public record HistoryRow(DateOnly Date, ReportStatus Status, long? Total);

/// <summary>Everything the sales entry form shows for one station and date.</summary>
public class EntryView
{
    public required SalesStation Station { get; init; }
    public required DateOnly Date { get; init; }
    public required DateOnly Today { get; init; }
    public required DateOnly MinEditable { get; init; }
    public required bool CanEdit { get; init; }
    public required bool IsManager { get; init; }
    public SalesEntry? Entry { get; init; }
    public required string EditRule { get; init; }
    /// <summary>Plain-language editable window, e.g. "today and the past 3 days".</summary>
    public required string EditWindow { get; init; }
    /// <summary>Local deadline time, e.g. "12:00".</summary>
    public required string DeadlineTime { get; init; }
    /// <summary>How long is left to submit the selected day, e.g. "About 2 hours left"; null when it is not due soon.</summary>
    public string? TimeLeftLabel { get; init; }
    public required IReadOnlyList<DateChip> Chips { get; init; }
    public required IReadOnlyList<HistoryRow> History { get; init; }
    /// <summary>An error or lock note shown above the submit bar; null when there is nothing to warn about.</summary>
    public string? Note { get; init; }
    public bool NoteIsError { get; init; }
    /// <summary>Punctuality of an existing submission: "On time" or "Late".</summary>
    public string? SubmittedLabel { get; init; }
    /// <summary>e.g. "Submitted Tue 15 Dec, 09:52".</summary>
    public string? SubmittedMeta { get; init; }
    /// <summary>e.g. "Last edited Tue 15 Dec, 10:05"; null until the entry is changed after submission.</summary>
    public string? LastEditedMeta { get; init; }
    /// <summary>e.g. "Last saved Tue 15 Dec, 09:52", shown while the form has unsaved edits.</summary>
    public string? LastSavedMeta { get; init; }

    public int Value(int product, int column) => Entry?.Line(Products.All[product].Key)?[column] ?? 0;
    public long ProductTotal(int product) => Entry?.ProductTotal(Products.All[product].Key) ?? 0;
    public long Total => Entry?.Total ?? 0;
    public string SubmitLabel => Entry != null ? "Update" : "Submit";
}

/// <summary>
/// Reads and saves daily sales (the Daily Sales database). Stations and settings come from the directory: Admin's own
/// in Admin, the copy in Daily Sales.
/// </summary>
public class EntryService
{
    private readonly SalesDbContext _db;
    private readonly DirectoryDbContext _directory;
    private readonly SalesClock _clock;

    public EntryService(SalesDbContext db, DirectoryDbContext directory, SalesClock clock)
    {
        _db = db;
        _directory = directory;
        _clock = clock;
    }

    public SalesClock Clock => _clock;

    public async Task<SalesReportSettings> GetSettingsAsync(CancellationToken ct = default) =>
        await _directory.SalesReportSettings.AsNoTracking().FirstOrDefaultAsync(s => s.Id == SalesReportSettings.SingletonId, ct)
        ?? new SalesReportSettings();

    public async Task<SalesRules> GetRulesAsync(CancellationToken ct = default) => new(await GetSettingsAsync(ct), _clock);

    /// <summary>Every fuel station, ordered by its No.</summary>
    public async Task<List<SalesStation>> StationsAsync(CancellationToken ct = default) =>
        (await _directory.Platforms.AsNoTracking().Select(p => new { p.No, p.Name }).ToListAsync(ct))
            .Select(p => new SalesStation(p.No.Trim(), p.Name))
            .OrderBy(s => s.Code, StringComparer.Ordinal)
            .ToList();

    public async Task<SalesStation?> StationAsync(string code, CancellationToken ct = default) =>
        (await StationsAsync(ct)).FirstOrDefault(s => s.Code == code);

    /// <summary>
    /// For the station switcher: Saved when the report due now is in, Due when it is due today or overdue,
    /// Not due when it is not due until tomorrow.
    /// </summary>
    public async Task<List<(SalesStation Station, string Tag)>> StationTagsAsync(IEnumerable<SalesStation> stations)
    {
        var rules = await GetRulesAsync();
        var date = DefaultDate(rules, manager: false);
        var entries = await EntriesAsync(date, date);
        var dueToday = DateOnly.FromDateTime(rules.DueAt(date).DateTime) <= rules.Today;
        return stations
            .Select(s => (s, entries.ContainsKey((s.Code, date)) ? "Saved" : dueToday ? "Due" : "Not due"))
            .ToList();
    }

    /// <summary>Entries between two dates (inclusive), keyed by station No and date.</summary>
    public async Task<Dictionary<(string Code, DateOnly Date), SalesEntry>> EntriesAsync(DateOnly from, DateOnly to, string? code = null)
    {
        var q = _db.SalesEntries.AsNoTracking().Include(e => e.Lines).Where(e => e.SalesDate >= from && e.SalesDate <= to);
        if (code != null) q = q.Where(e => e.StationNo == code);
        return (await q.ToListAsync()).ToDictionary(e => (e.StationNo, e.SalesDate));
    }

    public DateOnly DefaultDate(SalesRules rules, bool manager)
    {
        var yesterday = rules.Today.AddDays(-1);
        return rules.CanEdit(yesterday, manager) ? yesterday : rules.Today;
    }

    public async Task<EntryView> BuildViewAsync(SalesStation station, DateOnly? requested, bool manager)
    {
        var rules = await GetRulesAsync();
        var today = rules.Today;
        var min = rules.MinEditable(manager);
        var date = requested is { } r && r <= today ? r : DefaultDate(rules, manager);

        var monthStart = new DateOnly(today.Year, today.Month, 1);
        var from = new[] { monthStart, today.AddDays(-6), date }.Min();
        var entries = await EntriesAsync(from, today, station.Code);
        SalesEntry? Find(DateOnly d) => entries.GetValueOrDefault((station.Code, d));

        var chips = new List<DateChip>();
        for (var i = 0; i < 7; i++)
        {
            var d = today.AddDays(-i);
            var e = Find(d);
            var st = rules.StatusOf(e, d);
            var relative = d == today ? "Today" : d == today.AddDays(-1) ? "Yesterday" : "";
            chips.Add(new DateChip(
                d,
                Fmt.LongDate(d),
                e != null ? "✓ " + st.Label : st.Label,
                st.Css,
                d == date,
                rules.CanEdit(d, manager),
                st.State,
                relative,
                rules.DueAt(d),
                e == null ? null : Fmt.Clock(_clock.ToLocal(e.SubmittedAt))));
        }
        chips.Reverse();

        var history = new List<HistoryRow>();
        for (var day = today.Day; day >= 1; day--)
        {
            var d = new DateOnly(today.Year, today.Month, day);
            var e = Find(d);
            history.Add(new HistoryRow(d, rules.StatusOf(e, d), e?.Total));
        }

        var entry = Find(date);
        var canEdit = rules.CanEdit(date, manager);
        string? note = null;
        var noteIsError = false;
        if (!canEdit)
        {
            note = $"Editing is closed for {Fmt.LongDate(date)}. Contact your manager to correct it.";
            noteIsError = true;
        }

        var selectedStatus = rules.StatusOf(entry, date);
        var submittedLocal = entry == null ? default : _clock.ToLocal(entry.SubmittedAt);
        var updatedLocal = entry == null ? default : _clock.ToLocal(entry.UpdatedAt);
        var wasEdited = entry != null && entry.UpdatedAt != entry.SubmittedAt;
        var submittedLabel = entry == null ? null : selectedStatus.Label;
        var submittedMeta = entry == null ? null : $"Submitted {Fmt.Stamp(submittedLocal)}";
        var lastEditedMeta = wasEdited ? $"Last edited {Fmt.Stamp(updatedLocal)}" : null;
        var lastSavedMeta = entry == null ? null : $"Last saved {Fmt.Stamp(wasEdited ? updatedLocal : submittedLocal)}";
        var dueAt = rules.DueAt(date);
        var timeLeft = selectedStatus.State == ReportState.Pending ? Fmt.TimeLeft(dueAt - _clock.Now) : null;

        return new EntryView
        {
            Station = station, Date = date, Today = today, MinEditable = min, CanEdit = canEdit, IsManager = manager,
            Entry = entry, EditRule = rules.EditRuleText, EditWindow = rules.EditWindowText,
            DeadlineTime = $"{Math.Clamp(rules.Settings.DeadlineHour, 0, 23):00}:00", TimeLeftLabel = timeLeft,
            Chips = chips, History = history, Note = note, NoteIsError = noteIsError,
            SubmittedLabel = submittedLabel, SubmittedMeta = submittedMeta,
            LastEditedMeta = lastEditedMeta, LastSavedMeta = lastSavedMeta,
        };
    }

    /// <summary>Parses the 15 form values (product by product, three categories each). Blank means 0.</summary>
    public static int[,] ParseValues(IReadOnlyList<string?>? raw)
    {
        var v = new int[Products.All.Count, 3];
        for (var p = 0; p < Products.All.Count; p++)
            for (var c = 0; c < 3; c++)
            {
                var s = raw != null && p * 3 + c < raw.Count ? Phone.Digits(raw[p * 3 + c]) : "";
                v[p, c] = s.Length == 0 ? 0 : int.TryParse(s, out var n) ? n : int.MaxValue;
            }
        return v;
    }

    /// <summary>Saves a day's sales. Returns an error message, or null when saved.</summary>
    public async Task<(string? Error, long Total)> SaveAsync(SalesStation station, DateOnly date, int[,] values, bool manager, string by)
    {
        var rules = await GetRulesAsync();
        if (!rules.CanEdit(date, manager)) return ("Editing is closed for this date.", 0);
        if (values.Cast<int>().Any(x => x == int.MaxValue)) return ("One of the numbers is too large. Enter whole litres.", 0);

        var now = DateTimeOffset.UtcNow;
        var entry = await _db.SalesEntries.Include(e => e.Lines)
            .FirstOrDefaultAsync(e => e.StationNo == station.Code && e.SalesDate == date);
        if (entry == null)
        {
            entry = new SalesEntry { StationNo = station.Code, SalesDate = date, SubmittedAt = now, SubmittedBy = by };
            _db.SalesEntries.Add(entry);
        }
        entry.StationName = station.Name;
        entry.UpdatedAt = now;
        entry.UpdatedBy = by;

        for (var p = 0; p < Products.All.Count; p++)
        {
            var key = Products.All[p].Key;
            var line = entry.Line(key);
            if (line == null)
            {
                line = new SalesEntryLine { StationNo = station.Code, SalesDate = date, Product = key };
                entry.Lines.Add(line);
            }
            line.Subsidized = values[p, 0];
            line.NonSubsidized = values[p, 1];
            line.FuelCards = values[p, 2];
        }

        await _db.SaveChangesAsync();
        return (null, entry.Total);
    }
}
