using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Portal.Application.Models;
using Portal.Domain.Constants;
using Portal.Domain.Entities;
using Portal.Infrastructure.Data;
using Portal.Web.Auth;

namespace Portal.Web.Sales;

/// <summary>
/// The Daily Sales staff API for the dashboard, under /api/admin/sales:
/// Reporting Status, Monthly Report and its Excel export, and entry corrections need Daily Sales Reports
/// (read, or write to save); the settings need Daily Sales Settings (read, or write to save).
/// </summary>
public static class SalesAdminApi
{
    private static readonly ReportState[] StatusOrder = [ReportState.Missing, ReportState.Pending, ReportState.Late, ReportState.OnTime];

    public static void MapSalesAdminApi(this RouteGroupBuilder admin)
    {
        var sales = admin.MapGroup("/sales");
        var reports = PortalFeatures.DailySalesReports;
        var settings = PortalFeatures.DailySalesSettings;

        sales.MapGet("/status", StatusAsync).RequireFeature(reports, PortalFeatures.AccessRead);
        sales.MapGet("/month", MonthAsync).RequireFeature(reports, PortalFeatures.AccessRead);
        sales.MapGet("/month/export", ExportAsync).RequireFeature(reports, PortalFeatures.AccessRead);
        sales.MapGet("/entry", EntryAsync).RequireFeature(reports, PortalFeatures.AccessRead);
        sales.MapPut("/entry", SaveEntryAsync).RequireFeature(reports, PortalFeatures.AccessWrite);
        sales.MapGet("/settings", SettingsAsync).RequireFeature(settings, PortalFeatures.AccessRead);
        sales.MapPut("/settings", SaveSettingsAsync).RequireFeature(settings, PortalFeatures.AccessWrite);
        sales.MapPost("/demo/reset", ResetDemoAsync).RequireFeature(settings, PortalFeatures.AccessWrite);
    }

    /// <summary>Every station's report for one day, missing first, with the station's supervisors.</summary>
    private static async Task<IResult> StatusAsync(string? date, EntryService entries, PortalDbContext db, CancellationToken ct)
    {
        var rules = await entries.GetRulesAsync(ct);
        var today = rules.Today;
        var day = Fmt.ParseDate(date) is { } d && d <= today ? d : today.AddDays(-1);
        var due = rules.DueAt(day);
        var found = await entries.EntriesAsync(day, day);
        var supervisors = await SupervisorsByStationAsync(db, ct);

        var rows = (await entries.StationsAsync(ct))
            .Select(s =>
            {
                var e = found.GetValueOrDefault((s.Code, day));
                var status = rules.StatusOf(e, day);
                return new
                {
                    code = s.Code,
                    name = s.Name,
                    supervisors = supervisors.GetValueOrDefault(s.Code) ?? [],
                    state = Key(status.State),
                    label = status.Label,
                    submitted = e == null ? null : Fmt.Short(entries.Clock.ToLocal(e.SubmittedAt)),
                    litres = e?.Total,
                    order = Array.IndexOf(StatusOrder, status.State),
                };
            })
            .OrderBy(r => r.order)
            .ThenBy(r => r.code, StringComparer.Ordinal)
            .ToList();

        return Results.Json(new
        {
            date = Fmt.Iso(day),
            date_label = Fmt.FullDate(day),
            today = Fmt.Iso(today),
            due = Fmt.Stamp(due),
            reported = rows.Count(r => r.litres != null),
            litres = rows.Sum(r => r.litres ?? 0),
            rows,
        }, PortalJson.Options);
    }

    /// <summary>Litres per product per day for a month, for all stations or one, with a like-for-like comparison.</summary>
    private static async Task<IResult> MonthAsync(string? month, string? station, EntryService entries, CancellationToken ct)
    {
        var (today, first, all, list, selected, found) = await LoadMonthAsync(entries, month, station, ct);
        var last = first.AddMonths(1).AddDays(-1);
        var sums = new long[Products.All.Count];
        var days = new List<object>();
        var reported = 0;
        var expected = 0;
        for (var d = first; d <= last && d <= today; d = d.AddDays(1))
        {
            var daySums = new long[Products.All.Count];
            var n = 0;
            foreach (var s in list)
            {
                if (!found.TryGetValue((s.Code, d), out var e)) continue;
                n++;
                for (var p = 0; p < daySums.Length; p++) daySums[p] += e.ProductTotal(Products.All[p].Key);
            }
            for (var p = 0; p < sums.Length; p++) sums[p] += daySums[p];
            reported += n;
            expected += list.Count;
            days.Add(new { date = Fmt.Iso(d), day = d.Day, weekday = Fmt.DayShort(d), products = daySums, total = daySums.Sum(), reported = n });
        }

        // The same days of the previous month, so a part-month is not compared with a full one.
        long previous = 0;
        var previousMonth = first.AddMonths(-1);
        if (days.Count > 0)
        {
            var prevEnd = previousMonth.AddDays(Math.Min(days.Count, DateTime.DaysInMonth(previousMonth.Year, previousMonth.Month)) - 1);
            var codes = list.Select(s => s.Code).ToHashSet();
            var prev = await entries.EntriesAsync(previousMonth, prevEnd, selected);
            previous = prev.Where(kv => codes.Contains(kv.Key.Code)).Sum(kv => kv.Value.Total);
        }
        var grand = sums.Sum();

        return Results.Json(new
        {
            month = Fmt.Month(first),
            month_label = $"{Fmt.MonthName(first.Month)} {first.Year}",
            previous_month_label = Fmt.MonthName(previousMonth.Month),
            current_month = Fmt.Month(new DateOnly(today.Year, today.Month, 1)),
            station = selected,
            stations = all.Select(s => new { code = s.Code, name = s.Name }),
            products = Products.All.Select(p => new { key = p.Key, name = p.Name, color = p.Color }),
            days,
            product_sums = sums,
            grand_total = grand,
            reported,
            expected,
            station_count = list.Count,
            days_counted = days.Count,
            days_in_month = DateTime.DaysInMonth(first.Year, first.Month),
            previous_total = previous,
            change_percent = previous > 0 ? (grand - previous) * 100.0 / previous : (double?)null,
        }, PortalJson.Options);
    }

    private static async Task<IResult> ExportAsync(string? month, string? station, EntryService entries, CancellationToken ct)
    {
        var (_, first, _, list, selected, found) = await LoadMonthAsync(entries, month, station, ct);
        var bytes = new ExcelExporter().Build(await entries.GetSettingsAsync(ct), first, list, found);
        return Results.File(bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            ExcelExporter.FileName(selected, first));
    }

    /// <summary>One station's entry for a day, for a staff correction. Staff may enter or correct any past day.</summary>
    private static async Task<IResult> EntryAsync(string? code, string? date, EntryService entries, CancellationToken ct)
    {
        var station = code == null ? null : await entries.StationAsync(code, ct);
        var day = Fmt.ParseDate(date);
        if (station == null || day == null) return Error("Fuel station or date not found", 404);
        var rules = await entries.GetRulesAsync(ct);
        if (day > rules.Today) return Error("Sales cannot be entered for a future date", 400);

        var found = await entries.EntriesAsync(day.Value, day.Value, station.Code);
        var e = found.GetValueOrDefault((station.Code, day.Value));
        var status = rules.StatusOf(e, day.Value);
        return Results.Json(new
        {
            code = station.Code,
            name = station.Name,
            date = Fmt.Iso(day.Value),
            date_label = Fmt.FullDate(day.Value),
            products = Products.All.Select(p => new { key = p.Key, name = p.Name }),
            columns = Products.Columns,
            values = Products.All.Select(p => Enumerable.Range(0, 3).Select(c => e?.Line(p.Key)?[c] ?? 0).ToArray()),
            state = Key(status.State),
            label = status.Label,
            submitted = e == null ? null : $"Submitted {Fmt.Stamp(entries.Clock.ToLocal(e.SubmittedAt))} by {e.SubmittedBy}",
            updated = e == null || e.UpdatedAt == e.SubmittedAt ? null : $"Last edited {Fmt.Stamp(entries.Clock.ToLocal(e.UpdatedAt))} by {e.UpdatedBy}",
        }, PortalJson.Options);
    }

    private static async Task<IResult> SaveEntryAsync(HttpContext ctx, EntryService entries, JsonElement body, CancellationToken ct)
    {
        var code = Str(body, "code");
        var station = code == null ? null : await entries.StationAsync(code, ct);
        var day = Fmt.ParseDate(Str(body, "date"));
        if (station == null || day == null) return Error("Fuel station or date not found", 404);
        if (!body.TryGetProperty("values", out var raw) || raw.ValueKind != JsonValueKind.Array)
            return Error("Values are required", 400);

        var values = raw.EnumerateArray()
            .Select(v => v.ValueKind switch
            {
                JsonValueKind.Number => v.GetRawText(),
                JsonValueKind.String => v.GetString(),
                _ => null,
            })
            .ToList();
        var user = PortalAuth.GetCurrentUser(ctx)!;
        var (error, total) = await entries.SaveAsync(station, day.Value, EntryService.ParseValues(values), manager: true, by: user.Username);
        return error != null
            ? Error(error, 400)
            : Results.Json(new { ok = true, total, message = $"Saved {station.Code} for {Fmt.LongDate(day.Value)} ({Fmt.Litres(total)} L)." }, PortalJson.Options);
    }

    private static async Task<IResult> SettingsAsync(EntryService entries, IWebHostEnvironment env, IOptions<SalesOptions> options, CancellationToken ct)
    {
        var s = await entries.GetSettingsAsync(ct);
        return Results.Json(new
        {
            deadline_hour = s.DeadlineHour,
            edit_cutoff_days = s.EditCutoffDays,
            title1 = s.Title1,
            title2 = s.Title2,
            notes = s.NoteLines,
            updated_at = string.IsNullOrEmpty(s.UpdatedAt) ? null : s.UpdatedAt,
            updated_by = string.IsNullOrEmpty(s.UpdatedBy) ? null : s.UpdatedBy,
            time_zone = options.Value.TimeZone,
            can_reset_demo = !env.IsProduction() && options.Value.SeedDemo,
        }, PortalJson.Options);
    }

    private static async Task<IResult> SaveSettingsAsync(HttpContext ctx, PortalDbContext db, JsonElement body, CancellationToken ct)
    {
        if (!body.TryGetProperty("deadline_hour", out var h) || !h.TryGetInt32(out var hour) || hour is < 0 or > 23)
            return Error("Deadline hour must be between 0 and 23", 400);
        if (!body.TryGetProperty("edit_cutoff_days", out var c) || !c.TryGetInt32(out var cutoff) || cutoff is < 0 or > 30)
            return Error("Edit cutoff must be between 0 and 30 days", 400);
        var title1 = Str(body, "title1")?.Trim() ?? "";
        var title2 = Str(body, "title2")?.Trim() ?? "";
        if (title1.Length > 300 || title2.Length > 300) return Error("Title lines can be at most 300 characters", 400);
        var notes = body.TryGetProperty("notes", out var n) && n.ValueKind == JsonValueKind.Array
            ? n.EnumerateArray().Select(x => x.ValueKind == JsonValueKind.String ? x.GetString()!.Trim() : "")
                .Where(x => x.Length > 0).ToList()
            : [];
        var joined = string.Join("\n", notes);
        if (joined.Length > 4000) return Error("Notes can be at most 4000 characters in all", 400);

        var row = await db.SalesReportSettings.FirstOrDefaultAsync(x => x.Id == SalesReportSettings.SingletonId, ct);
        if (row == null)
        {
            row = new SalesReportSettings();
            db.SalesReportSettings.Add(row);
        }
        row.DeadlineHour = hour;
        row.EditCutoffDays = cutoff;
        row.Title1 = title1;
        row.Title2 = title2;
        row.Notes = joined;
        row.UpdatedAt = DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'");
        row.UpdatedBy = PortalAuth.GetCurrentUser(ctx)!.Username;
        await db.SaveChangesAsync(ct);
        return Results.Json(new { ok = true }, PortalJson.Options);
    }

    /// <summary>Development only: replaces the demo sales with a fresh two weeks.</summary>
    private static async Task<IResult> ResetDemoAsync(PortalDbContext db, SalesClock clock, IWebHostEnvironment env, IOptions<SalesOptions> options, CancellationToken ct)
    {
        if (env.IsProduction() || !options.Value.SeedDemo) return Error("Not found", 404);
        await DemoSeeder.UnseedAsync(db, ct);
        var added = await DemoSeeder.SeedAsync(db, clock, ct);
        return Results.Json(new { ok = true, added }, PortalJson.Options);
    }

    private static async Task<(DateOnly Today, DateOnly First, List<SalesStation> All, List<SalesStation> List, string? Selected,
        Dictionary<(string Code, DateOnly Date), SalesEntry> Found)> LoadMonthAsync(EntryService entries, string? month, string? station, CancellationToken ct)
    {
        var rules = await entries.GetRulesAsync(ct);
        var fallback = rules.Today.AddDays(-1);
        var first = Fmt.ParseMonth(month) ?? new DateOnly(fallback.Year, fallback.Month, 1);
        var all = await entries.StationsAsync(ct);
        var selected = all.Any(s => s.Code == station) ? station : null;
        var list = selected == null ? all : all.Where(s => s.Code == selected).ToList();
        var found = await entries.EntriesAsync(first, first.AddMonths(1).AddDays(-1), selected);
        return (rules.Today, first, all, list, selected, found);
    }

    private static async Task<Dictionary<string, List<object>>> SupervisorsByStationAsync(PortalDbContext db, CancellationToken ct)
    {
        var rows = await db.PlatformOperators.AsNoTracking()
            .Select(po => new { po.Platform.No, po.User.DisplayName, po.User.PhoneNumber, po.User.Username })
            .ToListAsync(ct);
        return rows
            .GroupBy(r => r.No.Trim())
            .ToDictionary(
                g => g.Key,
                g => g.OrderBy(r => r.DisplayName)
                    .Select(r => (object)new
                    {
                        name = string.IsNullOrWhiteSpace(r.DisplayName) ? r.Username : r.DisplayName,
                        phone = r.PhoneNumber ?? "",
                    })
                    .ToList());
    }

    private static string Key(ReportState state) => state switch
    {
        ReportState.Missing => "missing",
        ReportState.Late => "late",
        ReportState.OnTime => "ontime",
        _ => "pending",
    };

    private static string? Str(JsonElement body, string name) =>
        body.ValueKind == JsonValueKind.Object && body.TryGetProperty(name, out var el) && el.ValueKind == JsonValueKind.String
            ? el.GetString()
            : null;

    private static IResult Error(string message, int status) =>
        Results.Json(new ApiError(message), PortalJson.Options, statusCode: status);
}
