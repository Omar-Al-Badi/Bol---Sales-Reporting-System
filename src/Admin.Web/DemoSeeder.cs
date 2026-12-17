using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Options;
using Portal.Application.Options;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Portal.Domain.Entities;
using Portal.Infrastructure.Data;

namespace Portal.Web.Sales;

/// <summary>
/// Demo data for development: supervisor Abu Ali on stations ALMFS-001 to ALMFS-003 (Al Khuwair, Seeb, Nizwa), and optionally their sales for the two
/// days before today. Dates are worked out from today on every run, so the demo always looks current. Runs from Admin,
/// which owns the directory; the BoL and Daily Sales apps pick the supervisor up through their directory copy.
/// Safe to run again: it updates the supervisor and never adds a day twice.
/// </summary>
public static class DemoSeeder
{
    public const string DemoUser = "demo";
    public const string SupervisorName = "Abu Ali";
    public const string SupervisorPhone = "94515755";
    public const int SalesDays = 2;
    public const string DemoShipmentNo = "DEMO-0001";
    private static readonly (string No, string Name)[] Stations = [("ALMFS-001", "Al Khuwair"), ("ALMFS-002", "Seeb"), ("ALMFS-003", "Nizwa")];

    // Typical daily litres and subsidized share per product.
    private static readonly Dictionary<string, (double Base, double Sub)> BaseVolumes = new()
    {
        ["m98"] = (300, .5), ["vita"] = (180, .4), ["m95"] = (4200, .5), ["m91"] = (3000, .55), ["dsl"] = (3600, .35),
    };

    /// <summary>Runs at Admin startup, in Development only. Admin reads the BoL and Daily Sales databases, and those apps
    /// may not have started yet, so their tables are always set up here first, with the same migrations those apps run,
    /// whichever Sales:Demo* switches are on; when they start later they find the tables in place and carry on. Start
    /// order doesn't matter. Then it seeds what the switches ask for.</summary>
    public static async Task SeedOnStartupAsync(WebApplication app)
    {
        if (!app.Environment.IsDevelopment()) return;
        var opts = app.Services.GetRequiredService<IOptions<SalesOptions>>().Value;
        var what = $"supervisor={opts.DemoSupervisor} stations={opts.DemoFuelStations} bol={opts.DemoBol} sales={opts.DemoSales}";
        var logger = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger(typeof(DemoSeeder));
        try
        {
            using var scope = app.Services.CreateScope();
            var sp = scope.ServiceProvider;
            var bol = sp.GetRequiredService<BolDbContext>();
            var sales = sp.GetRequiredService<SalesDbContext>();
            await PrepareAsync(bol, "BoL", logger);
            await PrepareAsync(sales, "Daily Sales", logger);
            if (!(opts.DemoSupervisor || opts.DemoFuelStations || opts.DemoBol || opts.DemoSales)) return;
            var result = await SeedAsync(opts, sp.GetRequiredService<PortalDbContext>(), sales, bol,
                sp.GetRequiredService<SalesClock>(), sp.GetRequiredService<IPasswordHasher>(),
                sp.GetRequiredService<IOptions<AppOptions>>().Value.SmsDefaultCountryCode,
                sp.GetRequiredService<IOptions<DataStorageOptions>>().Value.DocumentsPath);
            logger.LogInformation("Demo seed ({What}): {Result}", what, result);
        }
        catch (Exception ex)
        {
            logger.LogWarning("Demo seed ({What}) failed: {Error}", what, ex.GetBaseException().Message);
        }
    }

    /// <summary>Makes sure another app's database has its tables. A missing SQLite file is created; a missing server
    /// database is left for its own app to create, as the apps never create external databases.</summary>
    private static async Task PrepareAsync(DbContext db, string name, ILogger logger)
    {
        var creator = db.Database.GetService<IRelationalDatabaseCreator>();
        if (!await creator.ExistsAsync())
        {
            if (!db.Database.IsSqlite())
                throw new InvalidOperationException($"The {name} database doesn't exist yet. Start the {name} app once, then restart Admin.");
            await creator.CreateAsync();
        }
        await db.Database.MigrateAsync();
        logger.LogDebug("Demo seed: {Name} tables ready", name);
    }

    /// <summary>
    /// Applies each switch on its own. A switch that is off adds nothing and removes nothing. Where one needs another:
    /// the supervisor, sales and bill use stations ALMFS-001 to ALMFS-003 when they exist (made by DemoFuelStations or by hand), and
    /// are skipped for stations that don't; the bill is from Abu Ali when he exists, otherwise from "Demo Supervisor".
    /// </summary>
    public static async Task<string> SeedAsync(SalesOptions opts, PortalDbContext directory, SalesDbContext sales, BolDbContext bol,
        SalesClock clock, IPasswordHasher hasher, string countryCode, string documentsPath, CancellationToken ct = default)
    {
        var done = new List<string>();
        var platforms = await EnsureStationsAsync(directory, create: opts.DemoFuelStations, ct);
        if (opts.DemoFuelStations) done.Add("stations ready");
        if (opts.DemoSupervisor)
        {
            await EnsureSupervisorAsync(directory, platforms, hasher, countryCode, ct);
            done.Add($"supervisor ready on {platforms.Count} stations");
        }
        if (opts.DemoSales)
        {
            await RemoveStaleDemoSalesAsync(sales, platforms, clock, keep: true, ct);
            done.Add($"{await SeedSalesAsync(sales, platforms, clock, ct)} sales days added for {platforms.Count} stations");
        }
        if (opts.DemoBol)
            done.Add(await SeedBillAsync(directory, bol, clock, documentsPath, countryCode, ct) ? "bill added" : "bill already there");
        return string.Join(", ", done);
    }

    /// <summary>The demo stations that exist, after creating the missing ones when <paramref name="create"/> is on.</summary>
    private static async Task<List<Platform>> EnsureStationsAsync(PortalDbContext db, bool create, CancellationToken ct)
    {
        var nos = Stations.Select(s => s.No).ToList();
        var existing = await db.Platforms.Where(p => nos.Contains(p.No)).ToListAsync(ct);
        if (!create) return existing.OrderBy(p => p.No, StringComparer.Ordinal).ToList();
        var now = PortalTime.UtcNowIso();
        foreach (var (no, name) in Stations)
        {
            var found = existing.FirstOrDefault(p => p.No == no);
            if (found is not null)
            {
                if (found.Name != name) { found.Name = name; found.UpdatedAt = now; }
                continue;
            }
            var p = new Platform { No = no, Name = name, CreatedAt = now, UpdatedAt = now };
            db.Platforms.Add(p);
            existing.Add(p);
        }
        await db.SaveChangesAsync(ct);
        return existing.OrderBy(p => p.No, StringComparer.Ordinal).ToList();
    }

    private static async Task EnsureSupervisorAsync(PortalDbContext db, List<Platform> platforms, IPasswordHasher hasher,
        string countryCode, CancellationToken ct)
    {
        var phone = PortalValidation.NormalizePhoneDigits(SupervisorPhone, countryCode);
        var user = await db.Users.Include(u => u.UserRoles).Include(u => u.PlatformAssignments)
            .FirstOrDefaultAsync(u => u.PhoneNumber == phone, ct);
        if (user is null)
        {
            user = new User
            {
                Username = RoleHelpers.MakeOperatorUsername(phone),
                PasswordHash = hasher.Hash(Guid.NewGuid().ToString("N")),
                Role = PortalConstants.OperatorRole,
                PhoneNumber = phone,
                CreatedAt = PortalTime.UtcNowIso(),
            };
            db.Users.Add(user);
        }
        user.DisplayName = SupervisorName;
        user.Role = PortalConstants.OperatorRole;
        await db.SaveChangesAsync(ct);

        if (!user.UserRoles.Any(r => r.Role == PortalConstants.OperatorRole))
            db.UserRoles.Add(new UserRole { UserId = user.Id, Role = PortalConstants.OperatorRole });
        foreach (var p in platforms)
        {
            if (!user.PlatformAssignments.Any(a => a.PlatformId == p.Id))
                db.PlatformOperators.Add(new PlatformOperator { UserId = user.Id, PlatformId = p.Id });
        }
        await db.SaveChangesAsync(ct);
    }

    /// <summary>Adds one demo bill of lading from Abu Ali at station ALMFS-001 (Al Khuwair), submitted yesterday morning, so the Bills of
    /// Lading page has something to show. Skipped when it already exists.</summary>
    public static async Task<bool> SeedBillAsync(PortalDbContext directory, BolDbContext bol, SalesClock clock, string documentsPath,
        string countryCode, CancellationToken ct = default)
    {
        if (await bol.Documents.AnyAsync(d => d.ShipmentNo == DemoShipmentNo, ct)) return false;
        var phone = PortalValidation.NormalizePhoneDigits(SupervisorPhone, countryCode);
        var user = await directory.Users.AsNoTracking().FirstOrDefaultAsync(u => u.PhoneNumber == phone, ct);
        var (no, name) = Stations[0];

        var originals = Path.Combine(documentsPath, "originals");
        Directory.CreateDirectory(originals);
        const string file = "demo-bol.png";
        await using (var src = typeof(DemoSeeder).Assembly.GetManifestResourceStream("DemoSeeder.demo-bol.png")
                               ?? throw new InvalidOperationException("Demo bill image is missing"))
        await using (var dst = File.Create(Path.Combine(originals, file)))
            await src.CopyToAsync(dst, ct);

        var submitted = clock.At(clock.Today.AddDays(-1), 10, 15).UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'");
        bol.Documents.Add(new Document
        {
            ShipmentNo = DemoShipmentNo,
            PlatformNo = no,
            PlatformName = name,
            SubmittedByUserId = user?.Id ?? 0,
            SubmittedByDisplayName = user?.DisplayName ?? "Demo Supervisor",
            SubmittedAt = submitted,
            OriginalImagePath = "originals/" + file,
        });
        await bol.SaveChangesAsync(ct);
        return true;
    }

    /// <summary>Clears demo sales outside the current window (older days or other stations), so only the two days
    /// before today remain. Only the demo user's entries are touched.</summary>
    private static async Task RemoveStaleDemoSalesAsync(SalesDbContext db, List<Platform> platforms, SalesClock clock, bool keep, CancellationToken ct)
    {
        var today = clock.Today;
        var from = today.AddDays(-SalesDays);
        var codes = platforms.Select(p => p.No.Trim()).ToList();
        var stale = await db.SalesEntries
            .Where(e => e.SubmittedBy == DemoUser && (!keep || e.SalesDate < from || e.SalesDate >= today || !codes.Contains(e.StationNo)))
            .ToListAsync(ct);
        if (stale.Count == 0) return;
        db.SalesEntries.RemoveRange(stale);
        await db.SaveChangesAsync(ct);
    }

    private static async Task<int> SeedSalesAsync(SalesDbContext db, List<Platform> platforms, SalesClock clock, CancellationToken ct)
    {
        var today = clock.Today;
        var from = today.AddDays(-SalesDays);
        var codes = platforms.Select(p => p.No.Trim()).ToList();
        var taken = (await db.SalesEntries.AsNoTracking()
                .Where(e => e.SalesDate >= from && e.SalesDate < today && codes.Contains(e.StationNo))
                .Select(e => new { e.StationNo, e.SalesDate })
                .ToListAsync(ct))
            .Select(e => (e.StationNo, e.SalesDate))
            .ToHashSet();

        long r = 7 + today.DayNumber;
        double Rnd() { r = r * 16807 % 2147483647; return r / 2147483647d; }

        var added = 0;
        for (var i = 0; i < platforms.Count; i++)
        {
            var code = platforms[i].No.Trim();
            var scale = .7 + .12 * i;
            for (var back = SalesDays; back >= 1; back--)
            {
                var date = today.AddDays(-back);
                if (taken.Contains((code, date))) continue;

                var entry = new SalesEntry { StationNo = code, SalesDate = date, StationName = platforms[i].Name, SubmittedBy = DemoUser, UpdatedBy = DemoUser };
                foreach (var p in Products.All)
                {
                    var (b, sub) = BaseVolumes.TryGetValue(p.Key, out var v) ? v : (1000, .5);
                    var t = b * scale * (.85 + Rnd() * .3);
                    entry.Lines.Add(new SalesEntryLine
                    {
                        StationNo = code, SalesDate = date, Product = p.Key,
                        Subsidized = (int)Math.Round(t * sub),
                        NonSubsidized = (int)Math.Round(t * (1 - sub) * .7),
                        FuelCards = (int)Math.Round(t * (1 - sub) * .3),
                    });
                }

                // Reported the next morning, on time.
                var submitted = clock.At(date.AddDays(1), 7 + (int)Math.Floor(Rnd() * 3), (int)Math.Floor(Rnd() * 59));
                if (submitted > clock.Now) submitted = clock.Now.AddHours(-1);
                entry.SubmittedAt = entry.UpdatedAt = submitted;
                db.SalesEntries.Add(entry);
                added++;
            }
        }

        await db.SaveChangesAsync(ct);
        return added;
    }

    /// <summary>Removes the demo data: the demo bill, sales submitted by the demo user, and Abu Ali with his station links. Fuel
    /// stations are kept, as real data may use them.</summary>
    public static async Task<int> UnseedAsync(PortalDbContext directory, SalesDbContext sales, BolDbContext bol, string countryCode, CancellationToken ct = default)
    {
        bol.Documents.RemoveRange(bol.Documents.Where(d => d.ShipmentNo == DemoShipmentNo));
        await bol.SaveChangesAsync(ct);

        var demo = await sales.SalesEntries.Where(e => e.SubmittedBy == DemoUser).ToListAsync(ct);
        sales.SalesEntries.RemoveRange(demo);
        await sales.SaveChangesAsync(ct);

        var phone = PortalValidation.NormalizePhoneDigits(SupervisorPhone, countryCode);
        var user = await directory.Users.FirstOrDefaultAsync(u => u.PhoneNumber == phone && u.Role == PortalConstants.OperatorRole, ct);
        if (user is not null)
        {
            directory.PlatformOperators.RemoveRange(directory.PlatformOperators.Where(a => a.UserId == user.Id));
            directory.UserRoles.RemoveRange(directory.UserRoles.Where(x => x.UserId == user.Id));
            directory.Users.Remove(user);
            await directory.SaveChangesAsync(ct);
        }
        return demo.Count;
    }
}
