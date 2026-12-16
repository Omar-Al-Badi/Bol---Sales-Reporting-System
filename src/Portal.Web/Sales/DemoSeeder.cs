using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Portal.Domain.Entities;
using Portal.Infrastructure.Data;

namespace Portal.Web.Sales;

/// <summary>
/// Demo Daily Sales data for development: two weeks of reports for the fuel stations that exist, with a few late and
/// missing days so every status shows, and demo report settings. Never runs in Production.
/// </summary>
public static class DemoSeeder
{
    public const string DemoUser = "demo";

    private static readonly string[] DemoNotes =
    [
        "1. Enter volumes in litres (whole numbers). Leave a cell blank or 0 if no consumption in that category.",
        "2. Subsidized: Include sales by cash and bank VISA cards to subsidized card holders at local rates",
        "3. Non-Subsidized: Include sales by cash and bank VISA cards to non-subsidized card holders at international rates",
        "4. Fuel cards: Include sales to Al Maha - Prepaid and Postpaid fuel cards",
        "5. Total Sales: Total of Subsidized, Non-subsidized and Fuel cards",
        "6. Editing of entered data is allowed only for the past 2 days",
    ];

    // Typical daily litres and subsidized share per product.
    private static readonly Dictionary<string, (double Base, double Sub)> BaseVolumes = new()
    {
        ["m98"] = (300, .5), ["vita"] = (180, .4), ["m95"] = (4200, .5), ["m91"] = (3000, .55), ["dsl"] = (3600, .35),
    };

    /// <summary>Seeds at startup when Sales:SeedDemo is on and there are no sales yet (not in Production).</summary>
    public static async Task SeedOnStartupAsync(WebApplication app)
    {
        if (app.Environment.IsProduction()) return;
        using var scope = app.Services.CreateScope();
        if (!scope.ServiceProvider.GetRequiredService<IOptions<SalesOptions>>().Value.SeedDemo) return;
        var db = scope.ServiceProvider.GetRequiredService<PortalDbContext>();
        if (await db.SalesEntries.AnyAsync()) return;
        await SeedAsync(db, scope.ServiceProvider.GetRequiredService<SalesClock>());
    }

    /// <summary>Adds 14 days of demo sales for every fuel station that has none in that period, and demo settings if none exist.</summary>
    public static async Task<int> SeedAsync(PortalDbContext db, SalesClock clock, CancellationToken ct = default)
    {
        var today = clock.Today;
        if (!await db.SalesReportSettings.AnyAsync(ct))
            db.SalesReportSettings.Add(new SalesReportSettings
            {
                DeadlineHour = 12,
                EditCutoffDays = 3,
                Title1 = "Al Maha Petroleum Products Marketing Co. SAOG",
                Title2 = "Sales data - Filling Stations - All Values in Liters",
                Notes = string.Join("\n", DemoNotes),
                UpdatedAt = DateTime.UtcNow.ToString("o"),
                UpdatedBy = DemoUser,
            });

        var stations = (await db.Platforms.AsNoTracking().Select(p => new { p.No, p.Name }).ToListAsync(ct))
            .OrderBy(p => p.No, StringComparer.Ordinal).ToList();
        var from = today.AddDays(-14);
        var taken = (await db.SalesEntries.AsNoTracking()
                .Where(e => e.SalesDate >= from)
                .Select(e => new { e.StationNo, e.SalesDate })
                .ToListAsync(ct))
            .Select(e => (e.StationNo, e.SalesDate))
            .ToHashSet();

        long r = 7;
        double Rnd() { r = r * 16807 % 2147483647; return r / 2147483647d; }

        var added = 0;
        for (var i = 0; i < stations.Count; i++)
        {
            var code = stations[i].No.Trim();
            var scale = .7 + .12 * (i % 6);
            for (var back = 14; back >= 1; back--)
            {
                var date = today.AddDays(-back);
                // Every fifth station misses the last three days, every sixth misses yesterday.
                if (i % 5 == 4 && back <= 3) continue;
                if (i % 6 == 5 && back == 1) continue;
                if (taken.Contains((code, date))) continue;

                var entry = new SalesEntry { StationNo = code, SalesDate = date, StationName = stations[i].Name, SubmittedBy = DemoUser, UpdatedBy = DemoUser };
                foreach (var p in Products.All)
                {
                    var (b, sub) = BaseVolumes[p.Key];
                    var t = b * scale * (.85 + Rnd() * .3);
                    entry.Lines.Add(new SalesEntryLine
                    {
                        StationNo = code, SalesDate = date, Product = p.Key,
                        Subsidized = (int)Math.Round(t * sub),
                        NonSubsidized = (int)Math.Round(t * (1 - sub) * .7),
                        FuelCards = (int)Math.Round(t * (1 - sub) * .3),
                    });
                }

                var hour = 7 + (int)Math.Floor(Rnd() * 3);
                var minute = (int)Math.Floor(Rnd() * 59);
                // A few late reports.
                if (i % 4 == 3 && back == 2) (hour, minute) = (15, 20);
                if (i % 5 == 4 && back == 4) (hour, minute) = (13, 5);
                var submitted = clock.At(date.AddDays(1), hour, minute);
                if (submitted > clock.Now) submitted = clock.Now.AddHours(-1);

                entry.SubmittedAt = entry.UpdatedAt = submitted;
                db.SalesEntries.Add(entry);
                added++;
            }
        }

        await db.SaveChangesAsync(ct);
        return added;
    }

    /// <summary>Removes the demo sales (entries submitted by the demo user). Settings and real entries are kept.</summary>
    public static async Task<int> UnseedAsync(PortalDbContext db, CancellationToken ct = default)
    {
        var demo = await db.SalesEntries.Where(e => e.SubmittedBy == DemoUser).ToListAsync(ct);
        db.SalesEntries.RemoveRange(demo);
        await db.SaveChangesAsync(ct);
        return demo.Count;
    }
}
