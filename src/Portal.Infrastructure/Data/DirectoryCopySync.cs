using System.Security.Cryptography;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Portal.Domain.Entities;

namespace Portal.Infrastructure.Data;

/// <summary>
/// Keeps BoL's or Daily Sales' copy of Admin's directory (users, roles, stations, products, App Configuration and Sales
/// Settings) up to date. It reads Admin's database every minute and rewrites the copy when something changed. When
/// Admin's database cannot be reached, the app keeps working from the last copy, including after a restart.
/// Password hashes are not copied: the supervisor sites only sign in by phone code.
/// </summary>
public interface IDirectoryCopy
{
    /// <summary>Copies Admin's directory now. Returns false when Admin's database could not be read (the old copy stays).</summary>
    Task<bool> SyncOnceAsync(CancellationToken ct);
}

public sealed class DirectoryCopySync<TLocal>(IServiceScopeFactory scopes, ILogger<DirectoryCopySync<TLocal>> logger)
    : BackgroundService, IDirectoryCopy where TLocal : DirectoryDbContext
{
    public static readonly TimeSpan Interval = TimeSpan.FromSeconds(60);

    private string? _lastHash;
    private bool _warned;

    public async Task<bool> SyncOnceAsync(CancellationToken ct)
    {
        using var scope = scopes.CreateScope();
        var source = scope.ServiceProvider.GetRequiredService<PortalDbContext>();
        var local = scope.ServiceProvider.GetRequiredService<TLocal>();

        DirectorySnapshot snapshot;
        try
        {
            snapshot = await DirectorySnapshot.ReadAsync(source, ct);
        }
        catch (Exception ex) when (ex is not OperationCanceledException)
        {
            if (!_warned)
                logger.LogWarning(ex, "Cannot read Admin's database; using the last copy of the directory until it is back.");
            _warned = true;
            return false;
        }

        if (_warned)
            logger.LogInformation("Admin's database is reachable again; refreshing the directory copy.");
        _warned = false;

        var hash = snapshot.Hash();
        if (hash == _lastHash) return true;
        await snapshot.WriteAsync(local, ct);
        _lastHash = hash;
        logger.LogInformation(
            "Directory copy updated: {Users} users, {Stations} stations, {Products} products.",
            snapshot.Users.Count, snapshot.Platforms.Count, snapshot.Products.Count);
        return true;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        // Startup already copied once (DatabaseBootstrapService), so wait one interval first.
        using var timer = new PeriodicTimer(Interval);
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                await SyncOnceAsync(stoppingToken);
            }
            catch (Exception ex) when (ex is not OperationCanceledException)
            {
                logger.LogError(ex, "Could not update the directory copy.");
            }
        }
    }
}

/// <summary>The directory rows as plain values, read from one database and written into another.</summary>
public sealed record DirectorySnapshot(
    List<User> Users,
    List<UserRole> UserRoles,
    List<Role> Roles,
    List<RolePermission> RolePermissions,
    List<Platform> Platforms,
    List<PlatformOperator> PlatformOperators,
    List<Product> Products,
    List<PortalSettings> PortalSettings,
    List<SalesReportSettings> SalesReportSettings)
{
    public static async Task<DirectorySnapshot> ReadAsync(DirectoryDbContext db, CancellationToken ct)
    {
        var users = await db.Users.AsNoTracking().OrderBy(x => x.Id).ToListAsync(ct);
        return new DirectorySnapshot(
            users.Select(u => new User
            {
                Id = u.Id,
                Username = u.Username,
                PasswordHash = "",
                Role = u.Role,
                DisplayName = u.DisplayName,
                PhoneNumber = u.PhoneNumber,
                CreatedAt = u.CreatedAt,
            }).ToList(),
            (await db.UserRoles.AsNoTracking().ToListAsync(ct))
                .Select(r => new UserRole { UserId = r.UserId, Role = r.Role }).OrderBy(r => r.UserId).ThenBy(r => r.Role, StringComparer.Ordinal).ToList(),
            (await db.Roles.AsNoTracking().OrderBy(x => x.Id).ToListAsync(ct)).Select(r => new Role
            {
                Id = r.Id,
                Slug = r.Slug,
                DisplayName = r.DisplayName,
                IsSystem = r.IsSystem,
                IsImmutable = r.IsImmutable,
                LoginMethod = r.LoginMethod,
                CanHavePlatform = r.CanHavePlatform,
                CreatedAt = r.CreatedAt,
                UpdatedAt = r.UpdatedAt,
            }).ToList(),
            (await db.RolePermissions.AsNoTracking().ToListAsync(ct)).Select(p => new RolePermission
            {
                RoleId = p.RoleId,
                FeatureKey = p.FeatureKey,
                CanRead = p.CanRead,
                CanWrite = p.CanWrite,
                CanExecute = p.CanExecute,
            }).OrderBy(p => p.RoleId).ThenBy(p => p.FeatureKey, StringComparer.Ordinal).ToList(),
            (await db.Platforms.AsNoTracking().OrderBy(x => x.Id).ToListAsync(ct)).Select(p => new Platform
            {
                Id = p.Id,
                Name = p.Name,
                No = p.No,
                CreatedAt = p.CreatedAt,
                UpdatedAt = p.UpdatedAt,
            }).ToList(),
            (await db.PlatformOperators.AsNoTracking().ToListAsync(ct))
                .Select(o => new PlatformOperator { UserId = o.UserId, PlatformId = o.PlatformId })
                .OrderBy(o => o.UserId).ThenBy(o => o.PlatformId).ToList(),
            (await db.Products.AsNoTracking().OrderBy(x => x.Id).ToListAsync(ct)).Select(p => new Product
            {
                Id = p.Id,
                Name = p.Name,
                CreatedAt = p.CreatedAt,
                UpdatedAt = p.UpdatedAt,
            }).ToList(),
            await db.PortalSettings.AsNoTracking().OrderBy(x => x.Id).ToListAsync(ct),
            await db.SalesReportSettings.AsNoTracking().OrderBy(x => x.Id).ToListAsync(ct));
    }

    public string Hash() =>
        Convert.ToHexString(SHA256.HashData(JsonSerializer.SerializeToUtf8Bytes(new object[]
        {
            Users, UserRoles, Roles, RolePermissions, Platforms.Select(p => new { p.Id, p.Name, p.No, p.UpdatedAt }),
            PlatformOperators.Select(o => new { o.UserId, o.PlatformId }), Products.Select(p => new { p.Id, p.Name, p.UpdatedAt }),
            PortalSettings, SalesReportSettings,
        }, new JsonSerializerOptions { ReferenceHandler = System.Text.Json.Serialization.ReferenceHandler.IgnoreCycles })));

    /// <summary>Replaces the directory tables of <paramref name="db"/> with these rows, in one transaction.</summary>
    public async Task WriteAsync(DirectoryDbContext db, CancellationToken ct)
    {
        var strategy = db.Database.CreateExecutionStrategy();
        await strategy.ExecuteAsync(async () =>
        {
            await using var tx = await db.Database.BeginTransactionAsync(ct);
            await db.PlatformOperators.ExecuteDeleteAsync(ct);
            await db.UserRoles.ExecuteDeleteAsync(ct);
            await db.RolePermissions.ExecuteDeleteAsync(ct);
            await db.Users.ExecuteDeleteAsync(ct);
            await db.Roles.ExecuteDeleteAsync(ct);
            await db.Platforms.ExecuteDeleteAsync(ct);
            await db.Products.ExecuteDeleteAsync(ct);
            await db.PortalSettings.ExecuteDeleteAsync(ct);
            await db.SalesReportSettings.ExecuteDeleteAsync(ct);

            db.ChangeTracker.Clear();
            db.Users.AddRange(Users);
            db.Roles.AddRange(Roles);
            db.Platforms.AddRange(Platforms);
            db.Products.AddRange(Products);
            db.PortalSettings.AddRange(PortalSettings);
            db.SalesReportSettings.AddRange(SalesReportSettings);
            await db.SaveChangesAsync(ct);
            db.UserRoles.AddRange(UserRoles);
            db.RolePermissions.AddRange(RolePermissions);
            db.PlatformOperators.AddRange(PlatformOperators);
            await db.SaveChangesAsync(ct);
            await tx.CommitAsync(ct);
            db.ChangeTracker.Clear();
        });
    }
}
