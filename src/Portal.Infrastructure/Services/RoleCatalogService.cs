using System.Text;
using System.Text.Json;
using Portal.Application.Models;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Portal.Domain.Entities;
using Portal.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;

namespace Portal.Infrastructure.Services;

public sealed class RoleCatalogService(DirectoryDbContext db) : IRoleCatalogService
{
    private IReadOnlyList<RoleDto>? _listCache;
    private Dictionary<string, RoleDto>? _bySlugCache;

    public async Task SeedMissingAsync(CancellationToken ct = default)
    {
        var now = PortalTime.UtcNowIso();
        var existing = await db.Roles.AsNoTracking().Select(r => r.Slug).ToListAsync(ct);
        var existingSlugs = existing.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var added = false;

        foreach (var seed in BuiltInSeeds())
        {
            if (existingSlugs.Contains(seed.Slug)) continue;
            var role = new Role
            {
                Slug = seed.Slug,
                DisplayName = seed.DisplayName,
                IsSystem = true,
                IsImmutable = seed.Slug == PortalConstants.SuperadminRole,
                LoginMethod = seed.LoginMethod,
                CanHavePlatform = seed.CanHavePlatform,
                CreatedAt = now,
                UpdatedAt = now
            };
            db.Roles.Add(role);
            await db.SaveChangesAsync(ct);
            if (seed.Slug != PortalConstants.SuperadminRole)
            {
                foreach (var feature in PortalFeatures.Catalog)
                {
                    seed.Permissions.TryGetValue(feature.Key, out var flags);
                    db.RolePermissions.Add(new RolePermission
                    {
                        RoleId = role.Id,
                        FeatureKey = feature.Key,
                        CanRead = feature.HasRead && flags?.Read == true,
                        CanWrite = feature.HasWrite && flags?.Write == true,
                        CanExecute = feature.HasExecute && flags?.Execute == true
                    });
                }
                await db.SaveChangesAsync(ct);
            }
            added = true;
        }

        if (await EnsureSuperadminConfigurablePermissionsAsync(ct))
            added = true;

        if (await EnsureNewFeaturePermissionsAsync(ct))
            added = true;

        if (added) Invalidate();
    }

    public async Task<IReadOnlyList<RoleDto>> ListAsync(CancellationToken ct = default)
    {
        await EnsureCacheAsync(ct);
        return _listCache!;
    }

    public async Task<RoleDto?> GetBySlugAsync(string slug, CancellationToken ct = default)
    {
        await EnsureCacheAsync(ct);
        return _bySlugCache!.TryGetValue(slug, out var role) ? role : null;
    }

    public async Task<IReadOnlyList<RoleOptionDto>> ListOptionsAsync(CancellationToken ct = default)
    {
        var roles = await ListAsync(ct);
        return roles
            .Select(r => new RoleOptionDto(r.Slug, r.DisplayName, r.LoginMethod, r.CanHavePlatform))
            .ToList();
    }

    public async Task<IReadOnlyList<string>> GetOtpSlugsAsync(CancellationToken ct = default)
    {
        var roles = await ListAsync(ct);
        return roles
            .Where(r => string.Equals(r.LoginMethod, PortalFeatures.LoginOtp, StringComparison.OrdinalIgnoreCase))
            .Select(r => r.Slug)
            .ToList();
    }

    public async Task<IReadOnlyList<string>> GetPlatformSlugsAsync(CancellationToken ct = default)
    {
        var roles = await ListAsync(ct);
        return roles.Where(r => r.CanHavePlatform).Select(r => r.Slug).ToList();
    }

    public async Task<(RoleDto? Role, string? Error, int Status)> CreateAsync(JsonElement data, CancellationToken ct = default)
    {
        var displayName = GetString(data, "display_name");
        if (string.IsNullOrWhiteSpace(displayName))
            return (null, "Role name is required", 400);
        displayName = displayName.Trim();
        if (displayName.Length > 200)
            return (null, "Role name is too long", 400);

        var (loginMethod, loginErr) = ParseLoginMethod(data);
        if (loginErr is not null) return (null, loginErr, 400);

        var canHavePlatform = GetBool(data, "can_have_platform");
        var permissions = ParsePermissions(data);
        var slug = await UniqueSlugAsync(displayName, ct);
        var now = PortalTime.UtcNowIso();

        var role = new Role
        {
            Slug = slug,
            DisplayName = displayName,
            IsSystem = false,
            IsImmutable = false,
            LoginMethod = loginMethod,
            CanHavePlatform = canHavePlatform,
            CreatedAt = now,
            UpdatedAt = now
        };
        db.Roles.Add(role);
        await db.SaveChangesAsync(ct);
        AddPermissionRows(role.Id, permissions);
        await db.SaveChangesAsync(ct);
        Invalidate();
        var created = await GetBySlugAsync(slug, ct);
        return (created, null, 201);
    }

    public async Task<(RoleDto? Role, string? Error, int Status)> UpdateAsync(JsonElement data, CancellationToken ct = default)
    {
        var slug = GetString(data, "slug");
        if (string.IsNullOrWhiteSpace(slug))
            return (null, "Role slug is required", 400);

        var existing = await db.Roles.Include(r => r.Permissions)
            .FirstOrDefaultAsync(r => r.Slug == slug, ct);
        if (existing is null) return (null, "Role not found", 404);
        if (existing.IsImmutable)
        {
            if (data.TryGetProperty("permissions", out _))
                UpsertSuperadminConfigurablePermissions(existing, ParsePermissions(data));
            existing.UpdatedAt = PortalTime.UtcNowIso();
            await db.SaveChangesAsync(ct);
            Invalidate();
            return (await GetBySlugAsync(existing.Slug, ct), null, 200);
        }

        if (data.TryGetProperty("display_name", out _))
        {
            var displayName = GetString(data, "display_name").Trim();
            if (string.IsNullOrWhiteSpace(displayName))
                return (null, "Role name is required", 400);
            if (displayName.Length > 200)
                return (null, "Role name is too long", 400);
            existing.DisplayName = displayName;
        }

        if (data.TryGetProperty("login_method", out _))
        {
            var (loginMethod, loginErr) = ParseLoginMethod(data);
            if (loginErr is not null) return (null, loginErr, 400);
            existing.LoginMethod = loginMethod;
        }

        if (data.TryGetProperty("can_have_platform", out _))
            existing.CanHavePlatform = GetBool(data, "can_have_platform");

        if (data.TryGetProperty("permissions", out _))
        {
            var permissions = ParsePermissions(data);
            db.RolePermissions.RemoveRange(existing.Permissions);
            AddPermissionRows(existing.Id, permissions);
        }

        existing.UpdatedAt = PortalTime.UtcNowIso();
        await db.SaveChangesAsync(ct);
        Invalidate();
        return (await GetBySlugAsync(existing.Slug, ct), null, 200);
    }

    public async Task<(RoleDto? Role, string? Error, int Status)> CloneAsync(JsonElement data, CancellationToken ct = default)
    {
        var sourceSlug = GetString(data, "source_slug");
        if (string.IsNullOrWhiteSpace(sourceSlug))
            return (null, "Source role is required", 400);
        var displayName = GetString(data, "display_name");
        if (string.IsNullOrWhiteSpace(displayName))
            return (null, "Role name is required", 400);
        displayName = displayName.Trim();
        if (displayName.Length > 200)
            return (null, "Role name is too long", 400);

        var source = await GetBySlugAsync(sourceSlug, ct);
        if (source is null) return (null, "Source role not found", 404);

        var permissions = source.Permissions;
        var slug = await UniqueSlugAsync(displayName, ct);
        var now = PortalTime.UtcNowIso();
        var role = new Role
        {
            Slug = slug,
            DisplayName = displayName,
            IsSystem = false,
            IsImmutable = false,
            LoginMethod = source.LoginMethod,
            CanHavePlatform = source.CanHavePlatform,
            CreatedAt = now,
            UpdatedAt = now
        };
        db.Roles.Add(role);
        await db.SaveChangesAsync(ct);
        AddPermissionRows(role.Id, permissions);
        await db.SaveChangesAsync(ct);
        Invalidate();
        return (await GetBySlugAsync(slug, ct), null, 201);
    }

    public async Task<(bool Ok, string? Error, int Status)> DeleteAsync(string slug, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(slug))
            return (false, "Role slug is required", 400);
        var existing = await db.Roles.FirstOrDefaultAsync(r => r.Slug == slug, ct);
        if (existing is null) return (false, "Role not found", 404);
        if (existing.IsImmutable)
            return (false, "The Super Admin role cannot be deleted", 400);
        if (existing.IsSystem)
            return (false, "Built-in roles cannot be deleted", 400);
        var userCount = await db.Users.CountAsync(u => u.Role == existing.Slug, ct);
        if (userCount > 0)
            return (false, "Cannot delete a role that is assigned to users", 400);
        db.Roles.Remove(existing);
        await db.SaveChangesAsync(ct);
        Invalidate();
        return (true, null, 200);
    }

    public void Invalidate()
    {
        _listCache = null;
        _bySlugCache = null;
    }

    private async Task EnsureCacheAsync(CancellationToken ct)
    {
        if (_listCache is not null) return;
        var roles = await db.Roles.AsNoTracking()
            .Include(r => r.Permissions)
            .OrderBy(r => r.IsImmutable ? 0 : r.IsSystem ? 1 : 2)
            .ThenBy(r => r.DisplayName)
            .ToListAsync(ct);
        var userCounts = await db.Users.AsNoTracking()
            .GroupBy(u => u.Role)
            .Select(g => new { Slug = g.Key, Count = g.Count() })
            .ToListAsync(ct);
        var countBySlug = userCounts.ToDictionary(x => x.Slug, x => x.Count, StringComparer.Ordinal);

        var list = new List<RoleDto>(roles.Count);
        foreach (var role in roles)
        {
            var stored = role.Permissions.ToDictionary(
                p => p.FeatureKey,
                p => new FeatureAccessDto(p.CanRead, p.CanWrite, p.CanExecute),
                StringComparer.Ordinal);
            var permissions = role.IsImmutable
                ? RoleHelpers.ApplySuperadminPermissions(stored)
                : RoleHelpers.MergePermissions(stored);
            countBySlug.TryGetValue(role.Slug, out var userCount);
            list.Add(new RoleDto(
                role.Id,
                role.Slug,
                role.DisplayName,
                role.IsSystem,
                role.IsImmutable,
                role.LoginMethod,
                role.CanHavePlatform,
                permissions,
                userCount,
                role.CreatedAt,
                role.UpdatedAt));
        }

        _listCache = list;
        _bySlugCache = list.ToDictionary(r => r.Slug, StringComparer.Ordinal);
    }

    private async Task<bool> EnsureSuperadminConfigurablePermissionsAsync(CancellationToken ct)
    {
        var superadmin = await db.Roles.Include(r => r.Permissions)
            .FirstOrDefaultAsync(r => r.Slug == PortalConstants.SuperadminRole, ct);
        if (superadmin is null) return false;

        var added = false;
        foreach (var feature in PortalFeatures.Catalog)
        {
            if (!feature.SuperadminConfigurable) continue;
            if (superadmin.Permissions.Any(p =>
                    string.Equals(p.FeatureKey, feature.Key, StringComparison.Ordinal)))
                continue;
            db.RolePermissions.Add(new RolePermission
            {
                RoleId = superadmin.Id,
                FeatureKey = feature.Key,
                CanRead = feature.HasRead && feature.Key != PortalFeatures.DocumentStatistics,
                CanWrite = feature.HasWrite,
                CanExecute = feature.HasExecute
            });
            added = true;
        }

        if (added)
            await db.SaveChangesAsync(ct);
        return added;
    }

    private void UpsertSuperadminConfigurablePermissions(
        Role existing,
        IReadOnlyDictionary<string, FeatureAccessDto> incoming)
    {
        foreach (var feature in PortalFeatures.Catalog)
        {
            if (!feature.SuperadminConfigurable) continue;
            incoming.TryGetValue(feature.Key, out var flags);
            var canRead = feature.HasRead && flags is { Read: true };
            var canWrite = feature.HasWrite && flags is { Write: true };
            var canExecute = feature.HasExecute && flags is { Execute: true };
            var row = existing.Permissions.FirstOrDefault(p =>
                string.Equals(p.FeatureKey, feature.Key, StringComparison.Ordinal));
            if (row is null)
            {
                db.RolePermissions.Add(new RolePermission
                {
                    RoleId = existing.Id,
                    FeatureKey = feature.Key,
                    CanRead = canRead,
                    CanWrite = canWrite,
                    CanExecute = canExecute
                });
            }
            else
            {
                row.CanRead = canRead;
                row.CanWrite = canWrite;
                row.CanExecute = canExecute;
            }
        }
    }

    private void AddPermissionRows(int roleId, IReadOnlyDictionary<string, FeatureAccessDto> permissions)
    {
        var merged = RoleHelpers.MergePermissions(permissions);
        foreach (var feature in PortalFeatures.Catalog)
        {
            merged.TryGetValue(feature.Key, out var flags);
            db.RolePermissions.Add(new RolePermission
            {
                RoleId = roleId,
                FeatureKey = feature.Key,
                CanRead = flags?.Read == true,
                CanWrite = flags?.Write == true,
                CanExecute = flags?.Execute == true
            });
        }
    }

    private async Task<string> UniqueSlugAsync(string displayName, CancellationToken ct)
    {
        var baseSlug = Slugify(displayName);
        var slug = baseSlug;
        var i = 2;
        while (await db.Roles.AnyAsync(r => r.Slug == slug, ct)
               || string.Equals(slug, PortalConstants.SuperadminRole, StringComparison.OrdinalIgnoreCase))
        {
            var suffix = "_" + i;
            var keep = Math.Max(1, 64 - suffix.Length);
            var truncated = baseSlug.Length <= keep ? baseSlug : baseSlug[..keep].TrimEnd('_');
            slug = truncated + suffix;
            i++;
        }
        return slug;
    }

    private static string Slugify(string displayName)
    {
        var normalized = displayName.Trim().ToLowerInvariant();
        var sb = new StringBuilder();
        var prevUnderscore = false;
        foreach (var c in normalized)
        {
            if (c is >= 'a' and <= 'z' or >= '0' and <= '9')
            {
                sb.Append(c);
                prevUnderscore = false;
            }
            else if (!prevUnderscore)
            {
                sb.Append('_');
                prevUnderscore = true;
            }
        }
        var slug = sb.ToString().Trim('_');
        if (string.IsNullOrEmpty(slug)) slug = "role";
        if (string.Equals(slug, PortalConstants.SuperadminRole, StringComparison.OrdinalIgnoreCase))
            slug = "role";
        if (slug.Length > 64) slug = slug[..64].Trim('_');
        return string.IsNullOrEmpty(slug) ? "role" : slug;
    }

    private static (string Method, string? Error) ParseLoginMethod(JsonElement data)
    {
        var raw = GetString(data, "login_method");
        if (string.IsNullOrWhiteSpace(raw)) return (PortalFeatures.LoginPassword, null);
        raw = raw.Trim().ToLowerInvariant();
        if (raw is not (PortalFeatures.LoginPassword or PortalFeatures.LoginOtp))
            return ("", "Login method must be password or otp");
        return (raw, null);
    }

    private static IReadOnlyDictionary<string, FeatureAccessDto> ParsePermissions(JsonElement data)
    {
        if (!data.TryGetProperty("permissions", out var el) || el.ValueKind != JsonValueKind.Object)
            return RoleHelpers.EmptyPermissions();
        var map = new Dictionary<string, FeatureAccessDto>(StringComparer.Ordinal);
        foreach (var prop in el.EnumerateObject())
        {
            map[prop.Name] = new FeatureAccessDto(
                GetFlag(prop.Value, "read"),
                GetFlag(prop.Value, "write"),
                GetFlag(prop.Value, "execute"));
        }
        return RoleHelpers.MergePermissions(map);
    }

    private static bool GetFlag(JsonElement el, string name) =>
        el.ValueKind == JsonValueKind.Object
        && el.TryGetProperty(name, out var flag)
        && flag.ValueKind is JsonValueKind.True or JsonValueKind.False
        && flag.GetBoolean();

    private static bool GetBool(JsonElement data, string name) =>
        data.TryGetProperty(name, out var el) && el.ValueKind == JsonValueKind.True;

    private static string GetString(JsonElement data, string name) =>
        data.TryGetProperty(name, out var el) ? el.GetString()?.Trim() ?? "" : "";

    /// <summary>
    /// Roles made before a feature existed get its row: the built-in roles get their seed value
    /// (Supervisor may sign in to Daily Sales, Admin may see Daily Sales reports), any other role gets it off.
    /// Existing rows are never changed.
    /// </summary>
    private async Task<bool> EnsureNewFeaturePermissionsAsync(CancellationToken ct)
    {
        var seeds = BuiltInSeeds().ToDictionary(s => s.Slug, s => s.Permissions, StringComparer.Ordinal);
        var roles = await db.Roles
            .Where(r => r.Slug != PortalConstants.SuperadminRole)
            .Select(r => new { r.Id, r.Slug, Keys = r.Permissions.Select(p => p.FeatureKey).ToList() })
            .ToListAsync(ct);
        var added = false;
        foreach (var role in roles)
        {
            foreach (var feature in PortalFeatures.Catalog)
            {
                if (feature.SuperadminConfigurable || role.Keys.Contains(feature.Key)) continue;
                FeatureAccessDto? flags = null;
                var seeded = seeds.TryGetValue(role.Slug, out var perms) && perms.TryGetValue(feature.Key, out flags);
                db.RolePermissions.Add(new RolePermission
                {
                    RoleId = role.Id,
                    FeatureKey = feature.Key,
                    CanRead = seeded && feature.HasRead && flags?.Read == true,
                    CanWrite = seeded && feature.HasWrite && flags?.Write == true,
                    CanExecute = seeded && feature.HasExecute && flags?.Execute == true
                });
                added = true;
            }
        }
        if (added) await db.SaveChangesAsync(ct);
        return added;
    }

    private static IReadOnlyList<(
        string Slug,
        string DisplayName,
        string LoginMethod,
        bool CanHavePlatform,
        IReadOnlyDictionary<string, FeatureAccessDto> Permissions)> BuiltInSeeds()
    {
        var adminPerms = RoleHelpers.EmptyPermissions().ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.Ordinal);
        adminPerms[PortalFeatures.Users] = new FeatureAccessDto(true, true, false);
        adminPerms[PortalFeatures.Products] = new FeatureAccessDto(true, true, false);
        adminPerms[PortalFeatures.Platforms] = new FeatureAccessDto(true, true, true);
        adminPerms[PortalFeatures.Documents] = new FeatureAccessDto(true, true, true);

        var operatorPerms = RoleHelpers.EmptyPermissions().ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.Ordinal);
        operatorPerms[PortalFeatures.Documents] = new FeatureAccessDto(false, false, true);
        operatorPerms[PortalFeatures.DailySales] = new FeatureAccessDto(false, false, true);
        adminPerms[PortalFeatures.DailySalesReports] = new FeatureAccessDto(true, true, false);

        return
        [
            (PortalConstants.SuperadminRole, PortalConstants.SuperadminDisplayName, PortalFeatures.LoginPassword, false, RoleHelpers.FullGrantablePermissions()),
            (PortalConstants.AdminRole, PortalConstants.AdminDisplayName, PortalFeatures.LoginPassword, false, adminPerms),
            (PortalConstants.OperatorRole, PortalConstants.OperatorDisplayName, PortalFeatures.LoginOtp, true, operatorPerms)
        ];
    }
}
