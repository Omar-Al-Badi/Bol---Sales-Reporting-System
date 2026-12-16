using System.Globalization;
using System.Security.Cryptography;
using System.Text.Encodings.Web;
using System.Text.Json;
using System.Text.Json.Nodes;
using ClosedXML.Excel;
using Portal.Application.Models;
using Portal.Application.Options;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Portal.Domain.Entities;
using Portal.Infrastructure.Data;
using Portal.Infrastructure.Integrations;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;

namespace Portal.Infrastructure.Services;

public interface IPortalService
{
    Task<UserDto?> GetUserByIdAsync(int id, CancellationToken ct = default);
    Task<UserDto?> GetUserByUsernameAsync(string username, CancellationToken ct = default);
    Task<UserDto?> GetUserFromSessionAsync(SessionPayload session, CancellationToken ct = default);
    Task<UserDto?> AuthenticateAsync(string username, string password, CancellationToken ct = default);
    Task<UserDto?> GetOperatorByPhoneAsync(string phone, CancellationToken ct = default);
    Task<(bool Ok, string? Error, UserDto? User)> VerifyOperatorOtpAsync(string phone, string otp, CancellationToken ct = default);
    Task<(bool Ok, string? Error, bool TestMode)> RequestOperatorOtpAsync(string phone, CancellationToken ct = default);
    /// <summary>Sends a one-time code to a phone number the caller has already checked. Same SMS settings, limits and test mode for every site.</summary>
    Task<(bool Ok, string? Error, bool TestMode)> SendPhoneOtpAsync(string phone, CancellationToken ct = default);
    /// <summary>Checks a code sent by <see cref="SendPhoneOtpAsync"/>. Five wrong codes lock the number for 15 minutes.</summary>
    Task<(bool Ok, string? Error)> CheckPhoneOtpAsync(string phone, string otp, CancellationToken ct = default);
    Task<(bool Ok, string? Error)> BootstrapSuperadminAsync(string username, string password, CancellationToken ct = default);
    Task<bool> HasUsersAsync(CancellationToken ct = default);
    /// <summary>Lists users a page at a time. <paramref name="kind"/> "staff" keeps password-login roles, "supervisors" keeps phone (OTP) roles.</summary>
    Task<PagedUsersResponse> ListUsersAsync(
        int page = 1,
        int pageSize = 0,
        string? search = null,
        string? kind = null,
        CancellationToken ct = default);
    Task<(UserDto? User, string? Error, int Status)> CreateUserAsync(UserDto actor, JsonElement data, CancellationToken ct = default);
    Task<(UserDto? User, string? Error, int Status)> UpdateUserAsync(UserDto actor, JsonElement data, CancellationToken ct = default);
    Task<(bool Ok, string? Error, int Status)> DeleteUserAsync(UserDto actor, int id, CancellationToken ct = default);
    Task<PagedProductsResponse> ListProductsAsync(
        int page = 1,
        int pageSize = 0,
        string? search = null,
        CancellationToken ct = default);
    Task<(ProductDto? Product, string? Error, int Status)> CreateProductAsync(string name, CancellationToken ct = default);
    Task<(ProductDto? Product, string? Error, int Status)> UpdateProductAsync(int id, string name, CancellationToken ct = default);
    Task<(bool Ok, string? Error, int Status)> DeleteProductAsync(int id, CancellationToken ct = default);
    Task<IReadOnlyList<PlatformDto>> ListPublicPlatformsAsync(CancellationToken ct = default);
    Task<PagedPlatformsAdminResponse> ListAdminPlatformsAsync(
        int page = 1,
        int pageSize = 0,
        string? search = null,
        CancellationToken ct = default);
    Task<(PlatformDto? Platform, string? Error, int Status)> CreatePlatformAsync(string name, string no, CancellationToken ct = default);
    Task<(PlatformDto? Platform, string? Error, int Status)> UpdatePlatformAsync(int id, string name, string no, CancellationToken ct = default);
    Task<(bool Ok, string? Error, int Status)> DeletePlatformAsync(int id, CancellationToken ct = default);
    Task<(bool Ok, string? Error, int Status)> AssignOperatorAsync(int platformId, int operatorId, CancellationToken ct = default);
    Task<(bool Ok, string? Error, int Status)> UnassignOperatorAsync(int platformId, int operatorId, CancellationToken ct = default);
    Task<(PlatformDataImportResponse? Response, string? Error, int Status)> ImportPlatformsAndOperatorsAsync(Stream xlsx, CancellationToken ct = default);
    Task<PortalSettingsDto> GetPublicPortalSettingsAsync(CancellationToken ct = default);
    Task<PortalSettingsDto> GetAdminPortalSettingsAsync(CancellationToken ct = default);
    Task<(PortalSettingsDto? Settings, string? Error)> UpdatePortalSettingsAsync(JsonElement data, CancellationToken ct = default);
    Task<(PortalSettingsDto? Settings, string? Error)> UploadPortalLogoAsync(Stream content, string extension, string webRoot, CancellationToken ct = default);
    Task<(bool Ok, string? Error)> TestPortalSmsAsync(JsonElement data, CancellationToken ct = default);
    Task<(bool Ok, string? Error)> TestPortalEmailAsync(JsonElement data, CancellationToken ct = default);
    Task<(DocumentUploadResponse? Response, string? Error, int Status)> UploadDocumentAsync(
        UserDto user, byte[] content, string filename, string? mime,
        string shipmentNo, string? platformNo,
        byte[]? originalImageContent, string? originalImageFilename,
        string? cropCornersJson, string? shortagesJson,
        CancellationToken ct = default);
    Task<PagedDocumentsResponse> ListDocumentsAsync(
        int page = 1,
        int pageSize = 10,
        string? search = null,
        CancellationToken ct = default);
    Task<(DocumentStatisticsResponse? Stats, string? Error, int Status)> GetDocumentStatisticsAsync(
        string? period,
        string? scope,
        string? platformNo,
        int? operatorId,
        CancellationToken ct = default);
    Task<DocumentDto?> GetDocumentAsync(int id, CancellationToken ct = default);
    Task<DocumentResponse?> GetDocumentDetailAsync(
        int id,
        string? search = null,
        CancellationToken ct = default);
    Task<Document?> GetDocumentEntityAsync(int id, CancellationToken ct = default);
    Task<(string? FullPath, string? ContentType)> GetDocumentOriginalFileAsync(int id, CancellationToken ct = default);
    Task<(string? FullPath, string? DownloadName)> GetDocumentPdfFileAsync(int id, CancellationToken ct = default);
    Task<(DocumentDto? Document, string? Error, int Status)> UpdateDocumentCropAsync(
        UserDto actor, int id, byte[] pdfContent, string cropCornersJson, CancellationToken ct = default);
}

public sealed class PortalService(
    DirectoryDbContext db,
    IServiceProvider services,
    IPasswordHasher passwordHasher,
    IPortalSecretProtector secretProtector,
    ISmsService smsService,
    IEmailService emailService,
    IFileStorageService fileStorage,
    IRoleCatalogService roleCatalog,
    SmsFailureTracker smsFailureTracker,
    IOptions<AppOptions> appOptions,
    IOptions<DataStorageOptions> storageOptions,
    ILogger<PortalService> logger) : IPortalService
{
    private readonly AppOptions _app = appOptions.Value;

    // Bill of Lading documents live in the BoL database: BoL's own, or the one Admin reads.
    private BolDbContext Bol => services.GetRequiredService<BolDbContext>();

    public async Task<UserDto?> GetUserByIdAsync(int id, CancellationToken ct = default)
    {
        var user = await UsersWithPlatforms().FirstOrDefaultAsync(u => u.Id == id, ct);
        return user is null ? null : await MapUserAsync(user, ct);
    }

    public async Task<UserDto?> GetUserByUsernameAsync(string username, CancellationToken ct = default)
    {
        var user = await UsersWithPlatforms().FirstOrDefaultAsync(u => u.Username == username, ct);
        return user is null ? null : await MapUserAsync(user, ct);
    }

    public async Task<UserDto?> GetUserFromSessionAsync(SessionPayload session, CancellationToken ct = default)
    {
        var user = await UsersWithPlatforms()
            .FirstOrDefaultAsync(u => u.Id == session.Uid && u.Username == session.U, ct);
        return user is null ? null : await MapUserAsync(user, ct);
    }

    public async Task<UserDto?> AuthenticateAsync(string username, string password, CancellationToken ct = default)
    {
        var user = await UsersWithPlatforms(tracking: true).FirstOrDefaultAsync(u => u.Username == username, ct);
        if (user is null) return null;
        var role = await roleCatalog.GetBySlugAsync(user.Role, ct);
        var loginMethod = role?.LoginMethod
            ?? (PortalConstants.PasswordLoginRoles.Contains(user.Role) ? PortalFeatures.LoginPassword : PortalFeatures.LoginOtp);
        if (!string.Equals(loginMethod, PortalFeatures.LoginPassword, StringComparison.OrdinalIgnoreCase))
            return null;
        if (!passwordHasher.Verify(password, user.PasswordHash)) return null;
        return await MapUserAsync(user, ct);
    }

    public async Task<UserDto?> GetOperatorByPhoneAsync(string phone, CancellationToken ct = default)
    {
        var otpSlugs = await roleCatalog.GetOtpSlugsAsync(ct);
        if (otpSlugs.Count == 0) return null;
        var user = await UsersWithPlatforms()
            .FirstOrDefaultAsync(u => u.PhoneNumber == phone && otpSlugs.Contains(u.Role), ct);
        return user is null ? null : await MapUserAsync(user, ct);
    }

    public async Task<(bool Ok, string? Error, bool TestMode)> RequestOperatorOtpAsync(string phone, CancellationToken ct = default)
    {
        var otpSlugs = await roleCatalog.GetOtpSlugsAsync(ct);
        var supervisor = otpSlugs.Count == 0
            ? null
            : await db.Users.FirstOrDefaultAsync(u => u.PhoneNumber == phone && otpSlugs.Contains(u.Role), ct);
        if (supervisor is null) return (false, "This phone number is not registered as a supervisor", false);
        return await SendPhoneOtpAsync(phone, ct);
    }

    public async Task<(bool Ok, string? Error, bool TestMode)> SendPhoneOtpAsync(string phone, CancellationToken ct = default)
    {
        if (_app.IsDevMode && _app.AllowOtpBypass)
            return (true, null, true);

        if (await IsOtpLockedAsync(phone, ct))
            return (false, PortalConstants.OtpLockedError, false);

        var portal = await GetPortalRowAsync(ct);
        var otpStatus = PortalMapper.GetOtpConfigStatus(portal);
        if (!otpStatus.Configured)
            return (false, PortalConstants.OtpNotConfiguredError, false);

        var ttl = ClampOtpTtl(portal.OtpTtlSeconds);
        var cooldownSeconds = ClampOtpCooldown(portal.OtpCooldownSeconds);
        var cooldown = await GetOtpCooldownAsync(phone, cooldownSeconds, ct);
        if (cooldown > 0)
            return (false, $"Please wait {cooldown} seconds before requesting a new OTP", false);

        var code = GenerateOtpCode(portal.OtpLength);
        await StoreOtpAsync(phone, code, ttl, ct);

        var settings = ToSmsSettings(portal);
        var sms = await smsService.SendOtpSmsAsync(settings, phone, code, CancellationToken.None);
        if (sms.TimedOut)
        {
            logger.LogWarning("OTP SMS send timed out for {Phone}; leaving stored OTP in place", phone);
            smsFailureTracker.RecordFailure();
            await LogSmsDeliveryAsync(phone, "otp", "timed_out", sms.Error, CancellationToken.None);
            await SendSmsFailureAlertAsync(portal, phone, sms.Error, timedOut: true, ct: CancellationToken.None);
            return (true, null, false);
        }
        if (!sms.Ok)
        {
            logger.LogWarning("OTP SMS send failed for {Phone}: {Error}", phone, sms.Error);
            smsFailureTracker.RecordFailure();
            await LogSmsDeliveryAsync(phone, "otp", "failed", sms.Error, CancellationToken.None);
            await ExpireOtpAsync(phone);
            await SendSmsFailureAlertAsync(portal, phone, sms.Error, timedOut: false, ct: CancellationToken.None);
            return (false, PortalConstants.OtpSendFailedError, false);
        }
        smsFailureTracker.RecordSuccess();
        await LogSmsDeliveryAsync(phone, "otp", "sent", null, CancellationToken.None);
        return (true, null, false);
    }

    public async Task<(bool Ok, string? Error, UserDto? User)> VerifyOperatorOtpAsync(string phone, string otp, CancellationToken ct = default)
    {
        var (ok, error) = await CheckPhoneOtpAsync(phone, otp, ct);
        if (!ok) return (false, error, null);
        var user = await GetOperatorByPhoneAsync(phone, ct);
        return user is null
            ? (false, "This phone number is not registered as a supervisor", null)
            : (true, null, user);
    }

    public async Task<(bool Ok, string? Error)> CheckPhoneOtpAsync(string phone, string otp, CancellationToken ct = default)
    {
        var bypass = _app.IsDevMode && _app.AllowOtpBypass && otp == PortalConstants.OperatorTestOtp;
        if (!bypass && !await VerifyOtpAsync(phone, otp, ct))
            return (false, await IsOtpLockedAsync(phone, ct) ? PortalConstants.OtpLockedError : "Invalid OTP");
        return (true, null);
    }

    public async Task<bool> HasUsersAsync(CancellationToken ct = default) =>
        await db.Users.AnyAsync(ct);

    public async Task<(bool Ok, string? Error)> BootstrapSuperadminAsync(string username, string password, CancellationToken ct = default)
    {
        if (await HasUsersAsync(ct)) return (false, "Users already exist");
        var now = PortalTime.UtcNowIso();
        var user = new User
        {
            Username = username,
            PasswordHash = passwordHasher.Hash(password),
            Role = PortalConstants.SuperadminRole,
            DisplayName = username,
            CreatedAt = now
        };
        db.Users.Add(user);
        await db.SaveChangesAsync(ct);
        db.UserRoles.Add(new UserRole { UserId = user.Id, Role = PortalConstants.SuperadminRole });
        await db.SaveChangesAsync(ct);
        return (true, null);
    }

    public async Task<PagedUsersResponse> ListUsersAsync(
        int page = 1,
        int pageSize = 0,
        string? search = null,
        string? kind = null,
        CancellationToken ct = default)
    {
        var (resolvedPage, resolvedPageSize, pageAll) = ResolveAdminListPaging(page, pageSize, AdminListMaxPageSize);
        var query = UsersWithPlatforms();
        if (string.Equals(kind, "staff", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(kind, "supervisors", StringComparison.OrdinalIgnoreCase))
        {
            var otpSlugs = (await roleCatalog.GetOtpSlugsAsync(ct)).ToList();
            query = string.Equals(kind, "supervisors", StringComparison.OrdinalIgnoreCase)
                ? query.Where(u => otpSlugs.Contains(u.Role))
                : query.Where(u => !otpSlugs.Contains(u.Role));
        }
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            var matchingSlugs = (await roleCatalog.ListAsync(ct))
                .Where(r =>
                    r.Slug.ToLower().Contains(term) ||
                    r.DisplayName.ToLower().Contains(term))
                .Select(r => r.Slug)
                .ToList();
            query = query.Where(u =>
                (u.DisplayName ?? "").ToLower().Contains(term) ||
                u.Username.ToLower().Contains(term) ||
                (u.PhoneNumber ?? "").ToLower().Contains(term) ||
                u.Role.ToLower().Contains(term) ||
                matchingSlugs.Contains(u.Role) ||
                u.PlatformAssignments.Any(a =>
                    a.Platform.Name.ToLower().Contains(term) ||
                    a.Platform.No.ToLower().Contains(term)));
        }

        var total = await query.CountAsync(ct);
        query = query
            .OrderBy(u => u.Role == PortalConstants.SuperadminRole ? 0 : 1)
            .ThenBy(u => u.DisplayName ?? u.Username);
        var (responsePage, responsePageSize) = FinalizeAdminListPaging(resolvedPage, resolvedPageSize, pageAll, total);
        if (!pageAll)
            query = query.Skip((responsePage - 1) * responsePageSize).Take(responsePageSize);

        var users = await query.ToListAsync(ct);
        var result = new List<UserDto>(users.Count);
        foreach (var u in users) result.Add(await MapUserAsync(u, ct));
        return new PagedUsersResponse(result, total, responsePage, responsePageSize);
    }

    public async Task<(UserDto? User, string? Error, int Status)> CreateUserAsync(UserDto actor, JsonElement data, CancellationToken ct = default)
    {
        var roleSlug = GetString(data, "role");
        var role = await roleCatalog.GetBySlugAsync(roleSlug, ct);
        if (role is null) return (null, "Invalid role", 400);
        // Super Admin accounts are never created from the UI or API; setup creates the first one.
        if (role.Slug == PortalConstants.SuperadminRole)
            return (null, "Super Admin accounts cannot be added", 403);
        var usesOtp = string.Equals(role.LoginMethod, PortalFeatures.LoginOtp, StringComparison.OrdinalIgnoreCase);
        if (!role.CanHavePlatform && HasPlatformAssignmentProperty(data))
            return (null, "Fuel Station Nos. can only be assigned to supervisors", 400);

        string username, displayName, phoneNumber, passwordHash;
        IReadOnlyList<int> platformIds = [];

        if (usesOtp)
        {
            displayName = GetString(data, "display_name");
            try { phoneNumber = PortalValidation.NormalizePhoneDigits(GetString(data, "phone_number"), _app.SmsDefaultCountryCode); }
            catch (ArgumentException ex) { return (null, ex.Message, 400); }
            if (string.IsNullOrEmpty(phoneNumber)) return (null, "Phone number is required", 400);
            if (string.IsNullOrEmpty(displayName)) displayName = phoneNumber;
            username = RoleHelpers.MakeOperatorUsername(phoneNumber);
            passwordHash = passwordHasher.Hash(Guid.NewGuid().ToString("N"));
            if (data.TryGetProperty("platform_ids", out var fsEl))
            {
                var (ids, err) = await ResolvePlatformIdsAsync(fsEl, ct);
                if (err is not null) return (null, err, 400);
                platformIds = ids!;
            }
        }
        else
        {
            username = GetString(data, "username");
            var password = GetString(data, "password");
            if (string.IsNullOrEmpty(username) || string.IsNullOrEmpty(password))
                return (null, "Username and password are required", 400);
            displayName = GetString(data, "display_name");
            if (string.IsNullOrEmpty(displayName)) displayName = username;
            phoneNumber = "";
            passwordHash = passwordHasher.Hash(password);
        }

        var now = PortalTime.UtcNowIso();
        var user = new User
        {
            Username = username,
            PasswordHash = passwordHash,
            Role = role.Slug,
            DisplayName = displayName,
            PhoneNumber = phoneNumber,
            CreatedAt = now
        };
        try
        {
            db.Users.Add(user);
            await db.SaveChangesAsync(ct);
            db.UserRoles.Add(new UserRole { UserId = user.Id, Role = role.Slug });
            foreach (var platformId in platformIds)
            {
                db.PlatformOperators.Add(new PlatformOperator
                {
                    UserId = user.Id,
                    PlatformId = platformId
                });
            }
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            return (null, usesOtp
                ? "Phone number is already registered to another supervisor"
                : "Username already taken", 400);
        }
        return (await MapUserAsync(await UsersWithPlatforms(tracking: true).FirstAsync(u => u.Id == user.Id, ct), ct), null, 201);
    }

    public async Task<(UserDto? User, string? Error, int Status)> UpdateUserAsync(UserDto actor, JsonElement data, CancellationToken ct = default)
    {
        if (!data.TryGetProperty("id", out var idEl) || !idEl.TryGetInt32(out var userId))
            return (null, "User ID is required", 400);

        var existing = await UsersWithPlatforms(tracking: true).FirstOrDefaultAsync(u => u.Id == userId, ct);
        if (existing is null) return (null, "User not found", 404);

        if (!RoleHelpers.CanManageSuperadmin(actor))
        {
            if (existing.Role == PortalConstants.SuperadminRole) return (null, "Unauthorized", 403);
            if (data.TryGetProperty("role", out var r) && GetString(r) == PortalConstants.SuperadminRole)
                return (null, "Unauthorized", 403);
        }

        var username = existing.Username;
        var displayName = (existing.DisplayName ?? existing.Username).Trim();
        var phoneNumber = (existing.PhoneNumber ?? "").Trim();
        var roleSlug = existing.Role;
        var passwordHash = existing.PasswordHash;
        var currentRole = await roleCatalog.GetBySlugAsync(existing.Role, ct);

        if (data.TryGetProperty("role", out var roleEl))
        {
            var newRoleSlug = GetString(roleEl);
            if (existing.Role == PortalConstants.SuperadminRole && newRoleSlug != PortalConstants.SuperadminRole)
            {
                var count = await db.Users.CountAsync(u => u.Role == PortalConstants.SuperadminRole && u.Id != userId, ct);
                if (count < 1) return (null, "Cannot demote the last super admin", 400);
            }
            var newRole = await roleCatalog.GetBySlugAsync(newRoleSlug, ct);
            if (newRole is null) return (null, "Invalid role", 400);
            roleSlug = newRole.Slug;
            currentRole = newRole;
        }

        var usesOtp = currentRole is not null
            && string.Equals(currentRole.LoginMethod, PortalFeatures.LoginOtp, StringComparison.OrdinalIgnoreCase);
        var canHavePlatform = currentRole?.CanHavePlatform == true;

        if (usesOtp)
        {
            if (data.TryGetProperty("display_name", out var dn))
                displayName = GetString(dn);
            if (data.TryGetProperty("phone_number", out var pn))
            {
                try { phoneNumber = PortalValidation.NormalizePhoneDigits(GetString(pn), _app.SmsDefaultCountryCode); }
                catch (ArgumentException ex) { return (null, ex.Message, 400); }
            }
            if (string.IsNullOrEmpty(phoneNumber)) return (null, "Phone number is required", 400);
            if (string.IsNullOrEmpty(displayName)) displayName = phoneNumber;
            username = RoleHelpers.MakeOperatorUsername(phoneNumber);
        }
        else
        {
            if (data.TryGetProperty("username", out var un)) username = GetString(un);
            if (string.IsNullOrEmpty(username)) return (null, "Username is required", 400);
            if (data.TryGetProperty("display_name", out var dn))
                displayName = GetString(dn);
            if (string.IsNullOrEmpty(displayName)) displayName = username;
            if (data.TryGetProperty("password", out var pw) && !string.IsNullOrEmpty(GetString(pw)))
                passwordHash = passwordHasher.Hash(GetString(pw));
        }

        if (!canHavePlatform && HasPlatformAssignmentProperty(data))
            return (null, "Fuel Station Nos. can only be assigned to supervisors", 400);

        IReadOnlyList<int>? replacementPlatformIds = null;
        if (canHavePlatform && data.TryGetProperty("platform_ids", out var fsEl))
        {
            var (ids, err) = await ResolvePlatformIdsAsync(fsEl, ct);
            if (err is not null) return (null, err, 400);
            replacementPlatformIds = ids;
        }
        else if (!canHavePlatform)
        {
            replacementPlatformIds = [];
            if (!usesOtp) phoneNumber = "";
        }

        existing.Username = username;
        existing.PasswordHash = passwordHash;
        existing.Role = roleSlug;
        existing.DisplayName = displayName;
        existing.PhoneNumber = phoneNumber;

        if (replacementPlatformIds is not null)
        {
            existing.PlatformAssignments.Clear();
            foreach (var platformId in replacementPlatformIds)
            {
                existing.PlatformAssignments.Add(new PlatformOperator
                {
                    UserId = existing.Id,
                    PlatformId = platformId
                });
            }
        }

        try
        {
            db.UserRoles.RemoveRange(db.UserRoles.Where(r => r.UserId == userId));
            db.UserRoles.Add(new UserRole { UserId = userId, Role = roleSlug });
            await db.SaveChangesAsync(ct);
        }
        catch (DbUpdateException)
        {
            return (null, usesOtp
                ? "Phone number is already registered to another supervisor"
                : "Username already taken", 400);
        }
        return (await MapUserAsync(await UsersWithPlatforms(tracking: true).FirstAsync(u => u.Id == userId, ct), ct), null, 200);
    }

    public async Task<(bool Ok, string? Error, int Status)> DeleteUserAsync(UserDto actor, int id, CancellationToken ct = default)
    {
        var existing = await db.Users.FindAsync([id], ct);
        if (existing is null) return (false, "User not found", 404);
        if (!RoleHelpers.CanManageSuperadmin(actor) && existing.Role == PortalConstants.SuperadminRole)
            return (false, "Unauthorized", 403);
        if (existing.Role == PortalConstants.SuperadminRole)
        {
            var count = await db.Users.CountAsync(u => u.Role == PortalConstants.SuperadminRole, ct);
            if (count <= 1) return (false, "Cannot delete the last super admin", 400);
        }
        db.Users.Remove(existing);
        await db.SaveChangesAsync(ct);
        return (true, null, 200);
    }

    public async Task<PagedProductsResponse> ListProductsAsync(
        int page = 1,
        int pageSize = 0,
        string? search = null,
        CancellationToken ct = default)
    {
        var (resolvedPage, resolvedPageSize, pageAll) = ResolveAdminListPaging(page, pageSize, AdminListMaxPageSize);
        var query = db.Products.AsNoTracking().AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(p => p.Name.ToLower().Contains(term));
        }

        var total = await query.CountAsync(ct);
        query = query.OrderBy(p => p.Name);
        var (responsePage, responsePageSize) = FinalizeAdminListPaging(resolvedPage, resolvedPageSize, pageAll, total);
        if (!pageAll)
            query = query.Skip((responsePage - 1) * responsePageSize).Take(responsePageSize);

        var products = await query
            .Select(p => new ProductDto(p.Id, p.Name, p.CreatedAt, p.UpdatedAt))
            .ToListAsync(ct);
        return new PagedProductsResponse(products, total, responsePage, responsePageSize);
    }

    public async Task<(ProductDto? Product, string? Error, int Status)> CreateProductAsync(string name, CancellationToken ct = default)
    {
        name = name.Trim();
        if (string.IsNullOrEmpty(name)) return (null, "Product name is required", 400);
        var now = PortalTime.UtcNowIso();
        var product = new Product { Name = name, CreatedAt = now, UpdatedAt = now };
        try { db.Products.Add(product); await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return (null, "Product name already exists", 400); }
        return (new ProductDto(product.Id, product.Name, product.CreatedAt, product.UpdatedAt), null, 201);
    }

    public async Task<(ProductDto? Product, string? Error, int Status)> UpdateProductAsync(int id, string name, CancellationToken ct = default)
    {
        var product = await db.Products.FindAsync([id], ct);
        if (product is null) return (null, "Product not found", 404);
        name = name.Trim();
        if (string.IsNullOrEmpty(name)) return (null, "Product name is required", 400);
        product.Name = name;
        product.UpdatedAt = PortalTime.UtcNowIso();
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException) { return (null, "Product name already exists", 400); }
        return (new ProductDto(product.Id, product.Name, product.CreatedAt, product.UpdatedAt), null, 200);
    }

    public async Task<(bool Ok, string? Error, int Status)> DeleteProductAsync(int id, CancellationToken ct = default)
    {
        var product = await db.Products.FindAsync([id], ct);
        if (product is null) return (false, "Product not found", 404);
        db.Products.Remove(product);
        await db.SaveChangesAsync(ct);
        return (true, null, 200);
    }

    public async Task<IReadOnlyList<PlatformDto>> ListPublicPlatformsAsync(CancellationToken ct = default) =>
        await db.Platforms.AsNoTracking().OrderBy(f => f.Name)
            .Select(f => new PlatformDto(f.Id, f.Name, f.No, f.CreatedAt, f.UpdatedAt)).ToListAsync(ct);

    public async Task<PagedPlatformsAdminResponse> ListAdminPlatformsAsync(
        int page = 1,
        int pageSize = 0,
        string? search = null,
        CancellationToken ct = default)
    {
        var (resolvedPage, resolvedPageSize, pageAll) = ResolveAdminListPaging(page, pageSize, AdminListMaxPageSize);
        var platformSlugs = await roleCatalog.GetPlatformSlugsAsync(ct);
        var query = db.Platforms.AsNoTracking()
            .Include(s => s.OperatorAssignments)
            .ThenInclude(a => a.User)
            .AsQueryable();
        if (!string.IsNullOrWhiteSpace(search))
        {
            var term = search.Trim().ToLower();
            query = query.Where(s =>
                s.Name.ToLower().Contains(term) ||
                s.No.ToLower().Contains(term) ||
                s.OperatorAssignments.Any(a =>
                    platformSlugs.Contains(a.User.Role) &&
                    ((a.User.DisplayName ?? a.User.Username).ToLower().Contains(term) ||
                     (a.User.PhoneNumber ?? "").ToLower().Contains(term))));
        }

        var total = await query.CountAsync(ct);
        query = query.OrderBy(f => f.Name);
        var (responsePage, responsePageSize) = FinalizeAdminListPaging(resolvedPage, resolvedPageSize, pageAll, total);
        if (!pageAll)
            query = query.Skip((responsePage - 1) * responsePageSize).Take(responsePageSize);

        var platforms = await query.ToListAsync(ct);
        var result = platforms.Select(s => MapAdminPlatform(s, platformSlugs)).ToList();
        return new PagedPlatformsAdminResponse(result, total, responsePage, responsePageSize);
    }

    public async Task<(PlatformDto? Platform, string? Error, int Status)> CreatePlatformAsync(string name, string no, CancellationToken ct = default)
    {
        name = name.Trim(); no = no.Trim();
        if (string.IsNullOrEmpty(name)) return (null, "Fuel station name is required", 400);
        if (string.IsNullOrEmpty(no)) return (null, "Fuel Station No. is required", 400);
        var now = PortalTime.UtcNowIso();
        var platform = new Platform { Name = name, No = no, CreatedAt = now, UpdatedAt = now };
        try { db.Platforms.Add(platform); await db.SaveChangesAsync(ct); }
        catch (DbUpdateException ex)
        {
            var msg = ex.InnerException?.Message ?? ex.Message;
            return (null, msg.Contains("no", StringComparison.OrdinalIgnoreCase) ? "Fuel Station No. already exists" : "Fuel station name already exists", 400);
        }
        return (new PlatformDto(platform.Id, platform.Name, platform.No, platform.CreatedAt, platform.UpdatedAt), null, 201);
    }

    public async Task<(PlatformDto? Platform, string? Error, int Status)> UpdatePlatformAsync(int id, string name, string no, CancellationToken ct = default)
    {
        var platform = await db.Platforms.FindAsync([id], ct);
        if (platform is null) return (null, "Fuel station not found", 404);
        name = name.Trim(); no = no.Trim();
        if (string.IsNullOrEmpty(name)) return (null, "Fuel station name is required", 400);
        if (string.IsNullOrEmpty(no)) return (null, "Fuel Station No. is required", 400);
        platform.Name = name; platform.No = no; platform.UpdatedAt = PortalTime.UtcNowIso();
        try { await db.SaveChangesAsync(ct); }
        catch (DbUpdateException ex)
        {
            var msg = ex.InnerException?.Message ?? ex.Message;
            return (null, msg.Contains("no", StringComparison.OrdinalIgnoreCase) ? "Fuel Station No. already exists" : "Fuel station name already exists", 400);
        }
        return (new PlatformDto(platform.Id, platform.Name, platform.No, platform.CreatedAt, platform.UpdatedAt), null, 200);
    }

    public async Task<(bool Ok, string? Error, int Status)> DeletePlatformAsync(int id, CancellationToken ct = default)
    {
        var platform = await db.Platforms.FindAsync([id], ct);
        if (platform is null) return (false, "Fuel station not found", 404);
        db.Platforms.Remove(platform);
        await db.SaveChangesAsync(ct);
        return (true, null, 200);
    }

    public async Task<(bool Ok, string? Error, int Status)> AssignOperatorAsync(int platformId, int operatorId, CancellationToken ct = default)
    {
        var platform = await db.Platforms.FindAsync([platformId], ct);
        if (platform is null) return (false, "Fuel station not found", 404);
        var supervisor = await db.Users.FindAsync([operatorId], ct);
        if (supervisor is null) return (false, "Supervisor not found", 404);
        var platformSlugs = await roleCatalog.GetPlatformSlugsAsync(ct);
        if (!platformSlugs.Contains(supervisor.Role)) return (false, "User is not a supervisor", 400);
        var alreadyAssigned = await db.PlatformOperators
            .AnyAsync(a => a.UserId == operatorId && a.PlatformId == platformId, ct);
        if (alreadyAssigned) return (true, null, 200);
        db.PlatformOperators.Add(new PlatformOperator
        {
            UserId = operatorId,
            PlatformId = platformId
        });
        await db.SaveChangesAsync(ct);
        return (true, null, 200);
    }

    public async Task<(bool Ok, string? Error, int Status)> UnassignOperatorAsync(int platformId, int operatorId, CancellationToken ct = default)
    {
        var supervisor = await db.Users.FindAsync([operatorId], ct);
        if (supervisor is null) return (false, "Supervisor not found", 404);
        var platformSlugs = await roleCatalog.GetPlatformSlugsAsync(ct);
        if (!platformSlugs.Contains(supervisor.Role)) return (false, "User is not a supervisor", 400);
        var assignment = await db.PlatformOperators
            .FirstOrDefaultAsync(a => a.UserId == operatorId && a.PlatformId == platformId, ct);
        if (assignment is null) return (true, null, 200);
        db.PlatformOperators.Remove(assignment);
        await db.SaveChangesAsync(ct);
        return (true, null, 200);
    }

    public async Task<(PlatformDataImportResponse? Response, string? Error, int Status)> ImportPlatformsAndOperatorsAsync(Stream xlsx, CancellationToken ct = default)
    {
        var warnings = new List<string>();
        int platformsCreated = 0, platformsUpdated = 0, operatorsCreated = 0, assignmentsAdded = 0, rowsSkipped = 0;

        using var workbook = new XLWorkbook(xlsx);
        var sheet = workbook.Worksheets.FirstOrDefault();
        if (sheet is null)
            return (null, "Worksheet is empty", 400);

        var headerRow = sheet.FirstRowUsed();
        if (headerRow is null)
            return (null, "Worksheet is empty", 400);

        var (codeCol, nameCol, gsmCol, headerErr) = ResolvePlatformImportColumns(sheet, headerRow.RowNumber());
        if (headerErr is not null)
            return (null, headerErr, 400);

        var lastRow = sheet.LastRowUsed()?.RowNumber() ?? headerRow.RowNumber();
        for (var row = headerRow.RowNumber() + 1; row <= lastRow; row++)
        {
            var code = GetSheetCellText(sheet, row, codeCol);
            var name = GetSheetCellText(sheet, row, nameCol);
            var gsm = GetSheetCellText(sheet, row, gsmCol);

            if (string.IsNullOrWhiteSpace(code) || string.IsNullOrWhiteSpace(name))
            {
                rowsSkipped++;
                continue;
            }

            code = code.Trim();
            name = name.Trim();

            var existingPlatform = await db.Platforms.FirstOrDefaultAsync(f => f.No == code, ct);
            int platformId;
            if (existingPlatform is null)
            {
                var (platform, err, _) = await CreatePlatformAsync(name, code, ct);
                if (err is not null)
                {
                    warnings.Add($"Row {row}: {err}");
                    rowsSkipped++;
                    continue;
                }
                platformId = platform!.Id;
                platformsCreated++;
            }
            else
            {
                platformId = existingPlatform.Id;
                if (!string.Equals(existingPlatform.Name, name, StringComparison.Ordinal))
                {
                    var (_, err, _) = await UpdatePlatformAsync(existingPlatform.Id, name, code, ct);
                    if (err is null)
                        platformsUpdated++;
                    else
                        warnings.Add($"Row {row}: {err}");
                }
            }

            if (string.IsNullOrWhiteSpace(gsm))
                continue;

            var phones = gsm.Split(new[] { ',', ';' }, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            var seenPhones = new HashSet<string>(StringComparer.Ordinal);
            foreach (var rawPhone in phones)
            {
                try
                {
                    var phone = PortalValidation.NormalizePhoneDigits(rawPhone, _app.SmsDefaultCountryCode);
                    if (seenPhones.Contains(phone))
                        continue;
                    seenPhones.Add(phone);

                    var supervisor = await db.Users.FirstOrDefaultAsync(
                        u => u.PhoneNumber == phone && u.Role == PortalConstants.OperatorRole, ct);
                    if (supervisor is null)
                    {
                        var now = PortalTime.UtcNowIso();
                        supervisor = new User
                        {
                            Username = RoleHelpers.MakeOperatorUsername(phone),
                            PasswordHash = passwordHasher.Hash(Guid.NewGuid().ToString("N")),
                            Role = PortalConstants.OperatorRole,
                            DisplayName = phone,
                            PhoneNumber = phone,
                            CreatedAt = now
                        };
                        db.Users.Add(supervisor);
                        await db.SaveChangesAsync(ct);
                        db.UserRoles.Add(new UserRole { UserId = supervisor.Id, Role = PortalConstants.OperatorRole });
                        await db.SaveChangesAsync(ct);
                        operatorsCreated++;
                    }

                    var alreadyAssigned = await db.PlatformOperators
                        .AnyAsync(a => a.UserId == supervisor.Id && a.PlatformId == platformId, ct);
                    if (!alreadyAssigned)
                    {
                        db.PlatformOperators.Add(new PlatformOperator
                        {
                            UserId = supervisor.Id,
                            PlatformId = platformId
                        });
                        await db.SaveChangesAsync(ct);
                        assignmentsAdded++;
                    }
                }
                catch (ArgumentException ex)
                {
                    warnings.Add($"Row {row}: invalid GSM '{rawPhone}' ({ex.Message})");
                }
            }
        }

        return (new PlatformDataImportResponse(
            true,
            platformsCreated,
            platformsUpdated,
            operatorsCreated,
            assignmentsAdded,
            rowsSkipped,
            warnings), null, 200);
    }

    public async Task<PortalSettingsDto> GetPublicPortalSettingsAsync(CancellationToken ct = default)
    {
        var row = await GetPortalRowAsync(ct);
        return PortalMapper.ToPublicDto(row, _app);
    }

    public async Task<PortalSettingsDto> GetAdminPortalSettingsAsync(CancellationToken ct = default)
    {
        var row = await GetPortalRowAsync(ct);
        return PortalMapper.ToAdminDto(row, _app);
    }

    public async Task<(PortalSettingsDto? Settings, string? Error)> UpdatePortalSettingsAsync(JsonElement data, CancellationToken ct = default)
    {
        var companyName = GetString(data, "company_name");
        if (string.IsNullOrEmpty(companyName)) return (null, "Company name is required");
        if (companyName.Length > 200) return (null, "Company name is too long");

        var row = await GetPortalRowAsync(ct);

        if (data.TryGetProperty("logo_path", out var lp))
        {
            var logoPath = GetString(lp);
            if (string.IsNullOrEmpty(logoPath)) return (null, "Invalid logo path");
        }

        if (data.TryGetProperty("document_emails", out var emailsEl))
        {
            var emails = JsonSerializer.Deserialize<List<string>>(emailsEl.GetRawText());
            var (normalized, err) = PortalValidation.NormalizeDocumentEmails(emails);
            if (err is not null) return (null, err);
            row.DocumentEmails = JsonSerializer.Serialize(normalized);
        }

        if (data.TryGetProperty("sms_alert_emails", out var alertEmailsEl))
        {
            var alertEmails = JsonSerializer.Deserialize<List<string>>(alertEmailsEl.GetRawText());
            var (alertNormalized, alertErr) = PortalValidation.NormalizeDocumentEmails(alertEmails);
            if (alertErr is not null) return (null, alertErr);
            row.SmsAlertEmails = JsonSerializer.Serialize(alertNormalized);
        }

        if (data.TryGetProperty("upload_light_gradient_color", out var ugc))
        {
            try { row.UploadLightGradientColor = PortalValidation.NormalizeLightGradientColor(ugc.ValueKind == JsonValueKind.Null ? null : GetString(ugc)); }
            catch { return (null, "Invalid upload gradient color"); }
        }

        if (data.TryGetProperty("upload_light_gradient_style", out var ugs))
        {
            try
            {
                row.UploadLightGradientStyle = PortalValidation.NormalizeLightGradientStyle(
                    ugs.ValueKind == JsonValueKind.Null ? null : GetString(ugs));
            }
            catch { return (null, "Invalid upload gradient style"); }
        }

        if (data.TryGetProperty("header_light_gradient_color", out var hgc))
        {
            try { row.HeaderLightGradientColor = PortalValidation.NormalizeLightGradientColor(hgc.ValueKind == JsonValueKind.Null ? null : GetString(hgc)); }
            catch { return (null, "Invalid header gradient color"); }
        }

        if (data.TryGetProperty("header_light_gradient_style", out var hgs))
        {
            try
            {
                row.HeaderLightGradientStyle = PortalValidation.NormalizeLightGradientStyle(
                    hgs.ValueKind == JsonValueKind.Null ? null : GetString(hgs),
                    PortalConstants.DefaultHeaderLightGradientStyle);
            }
            catch { return (null, "Invalid header gradient style"); }
        }

        row.CompanyName = companyName;

        if (data.TryGetProperty("company_tagline", out var taglineEl))
        {
            var tagline = GetString(taglineEl).Trim();
            if (tagline.Length > 200) return (null, "Company tagline is too long");
            row.CompanyTagline = string.IsNullOrEmpty(tagline) ? PortalConstants.DefaultCompanyTagline : tagline;
        }

        if (data.TryGetProperty("logo_path", out var logoEl))
            row.LogoPath = GetString(logoEl);

        if (data.TryGetProperty("smtp_provider", out var smtpProviderEl))
        {
            var provider = GetString(smtpProviderEl);
            if (string.Equals(provider, "mailtrap", StringComparison.OrdinalIgnoreCase) && !_app.EffectiveShowMailtrapProvider)
                return (null, "Mailtrap is not available in this environment");

            var providerChanged = !string.Equals(row.SmtpProvider, provider, StringComparison.OrdinalIgnoreCase);
            var hasNewPassword = data.TryGetProperty("smtp_password", out var smtpPwEl) &&
                                 !string.IsNullOrEmpty(GetString(smtpPwEl));
            if (providerChanged && !hasNewPassword)
                return (null, "SMTP password is required when changing email provider");
        }

        ApplyEmailSettings(row, data);
        ApplyOtpSettings(row, data);

        row.UpdatedAt = PortalTime.UtcNowIso();
        await db.SaveChangesAsync(ct);
        return (PortalMapper.ToAdminDto(row, _app), null);
    }

    public async Task<(PortalSettingsDto? Settings, string? Error)> UploadPortalLogoAsync(Stream content, string extension, string webRoot, CancellationToken ct = default)
    {
        // The file is kept for Admin, and the bytes go in the settings row so BoL and Daily Sales can serve it from their copy.
        using var buffer = new MemoryStream();
        await content.CopyToAsync(buffer, ct);
        buffer.Position = 0;
        var logoUrl = await fileStorage.SavePortalLogoAsync(buffer, extension, ct);
        var row = await GetPortalRowAsync(ct);
        row.LogoPath = logoUrl;
        row.LogoContent = buffer.ToArray();
        row.LogoContentType = PortalLogo.ContentType(PortalLogo.StoredFileName(logoUrl) ?? ("logo" + extension));
        row.UpdatedAt = PortalTime.UtcNowIso();
        await db.SaveChangesAsync(ct);
        return (PortalMapper.ToAdminDto(row, _app), null);
    }

    public async Task<(bool Ok, string? Error)> TestPortalSmsAsync(JsonElement data, CancellationToken ct = default)
    {
        var phone = GetString(data, "phone_number");
        var message = GetString(data, "message");
        if (string.IsNullOrEmpty(phone)) return (false, "Phone number is required");
        if (string.IsNullOrEmpty(message)) return (false, "Message is required");
        if (message.Length > 500) return (false, "Message is too long");

        var portal = await GetPortalRowAsync(ct);
        var otpStatus = PortalMapper.GetOtpConfigStatus(portal);
        if (!otpStatus.Configured)
            return (false, "SMS is not fully configured. Save your OTP settings first.");

        try { PortalValidation.NormalizePhoneDigits(phone, _app.SmsDefaultCountryCode); }
        catch (ArgumentException ex) { return (false, ex.Message); }

        var settings = ToSmsSettings(portal);
        var sms = await smsService.SendSmsAsync(settings, phone, message, ct);
        if (sms.Ok)
        {
            smsFailureTracker.RecordSuccess();
            await LogSmsDeliveryAsync(phone, "test", "sent", null, ct);
            return (true, null);
        }
        smsFailureTracker.RecordFailure();
        await LogSmsDeliveryAsync(phone, "test", sms.TimedOut ? "timed_out" : "failed", sms.Error, ct);
        return (false, sms.Error ?? "SMS send failed");
    }

    public async Task<(bool Ok, string? Error)> TestPortalEmailAsync(JsonElement data, CancellationToken ct = default)
    {
        var recipient = GetString(data, "recipient_email");
        var subject = GetString(data, "subject");
        var body = GetString(data, "body");
        if (string.IsNullOrEmpty(recipient)) return (false, "Recipient email is required");
        if (string.IsNullOrEmpty(subject)) return (false, "Subject is required");
        if (string.IsNullOrEmpty(body)) return (false, "Body is required");
        if (subject.Length > 500) return (false, "Subject is too long");
        if (body.Length > 5000) return (false, "Body is too long");
        if (!PortalValidation.ValidateEmailAddress(recipient)) return (false, "Invalid recipient email address");

        var row = await GetPortalRowAsync(ct);
        var smtpPassword = secretProtector.Unprotect(row.SmtpPassword);
        if (data.TryGetProperty("smtp_password", out var pw) && !string.IsNullOrEmpty(GetString(pw)))
            smtpPassword = GetString(pw);

        var smtpServer = data.TryGetProperty("smtp_server", out var ss) ? GetString(ss) : row.SmtpServer;
        var smtpPort = data.TryGetProperty("smtp_port", out var port) && port.TryGetInt32(out var p) ? p : row.SmtpPort;
        var smtpUsername = data.TryGetProperty("smtp_username", out var su) ? GetString(su) : row.SmtpUsername;
        var smtpEnableSsl = data.TryGetProperty("smtp_enable_ssl", out var ssl)
            ? ssl.ValueKind == JsonValueKind.True
            : row.SmtpEnableSsl;
        var emailFrom = data.TryGetProperty("email_from", out var ef) ? GetString(ef) : row.EmailFrom;

        var status = PortalMapper.GetEmailConfigStatus(new PortalSettings
        {
            UpdatedAt = row.UpdatedAt,
            SmtpServer = smtpServer,
            SmtpPort = smtpPort,
            SmtpUsername = smtpUsername,
            SmtpPassword = smtpPassword,
            SmtpEnableSsl = smtpEnableSsl,
            EmailFrom = emailFrom,
        }, [recipient]);
        if (!status.Configured) return (false, "Email is not fully configured");

        var emailSettings = new PortalEmailSettings(
            smtpServer, smtpPort, smtpUsername, smtpPassword, smtpEnableSsl, emailFrom);
        var (ok, err) = await emailService.SendDocumentNotificationAsync(
            emailSettings, [recipient], subject, body,
            PortalConstants.TestEmailPdfBytes, PortalConstants.TestEmailPdfFilename, ct);
        return ok ? (true, null) : (false, err ?? "Email send failed");
    }

    public async Task<(DocumentUploadResponse? Response, string? Error, int Status)> UploadDocumentAsync(
        UserDto user, byte[] content, string filename, string? mime,
        string shipmentNo, string? platformNo,
        byte[]? originalImageContent, string? originalImageFilename,
        string? cropCornersJson, string? shortagesJson,
        CancellationToken ct = default)
    {
        shipmentNo = shipmentNo.Trim();
        if (string.IsNullOrEmpty(shipmentNo)) return (null, "Shipment No. is required", 400);
        if (shipmentNo.Length > PortalConstants.ShipmentNoMaxLength) return (null, "Shipment No. is too long", 400);
        if (content.Length > PortalConstants.DocumentMaxBytes) return (null, "Bill PDF size must not exceed 10 MB", 400);

        var ext = Path.GetExtension(filename).ToLowerInvariant();
        if (ext is not (".pdf" or ".jpg" or ".jpeg" or ".png" or ".webp"))
            return (null, "Unsupported file type. Use PDF", 400);
        if (!string.IsNullOrEmpty(mime) && mime.Split(';')[0].Trim() is var m &&
            m is not ("application/pdf" or "image/jpeg" or "image/png" or "image/webp"))
            return (null, "Unsupported file type. Use PDF", 400);

        var portal = await GetPortalRowAsync(ct);
        var emailParts = PortalValidation.ReadEmailSubjectParts(portal);
        var pdfParts = PortalValidation.ReadPdfAttachmentNameParts(portal);
        var platformNoRequired =
            emailParts.Any(p => p.Id == "platform_no" && p.Enabled) ||
            pdfParts.Any(p => p.Id == "platform_no" && p.Enabled);
        string resolvedPlatformNo = "";
        string resolvedPlatformName = "";
        if (platformNoRequired)
        {
            if (string.IsNullOrWhiteSpace(platformNo)) return (null, "Fuel Station No. is required", 400);
            var platform = await db.Platforms.FirstOrDefaultAsync(f => f.No.ToLower() == platformNo.Trim().ToLower(), ct);
            if (platform is null) return (null, "Invalid Fuel Station No.", 400);
            resolvedPlatformNo = platform.No;
            resolvedPlatformName = platform.Name;
        }
        else if (!string.IsNullOrWhiteSpace(platformNo))
        {
            var platform = await db.Platforms.FirstOrDefaultAsync(f => f.No.ToLower() == platformNo.Trim().ToLower(), ct);
            resolvedPlatformNo = platform?.No ?? platformNo.Trim();
            resolvedPlatformName = platform?.Name ?? "";
        }

        if (user.CanHavePlatform)
        {
            if (user.AssignedPlatforms.Count == 0)
                return (null, "No Fuel Station No. assigned. Contact your administrator.", 403);

            if (!string.IsNullOrWhiteSpace(platformNo))
            {
                var posted = platformNo.Trim();
                var allowed = user.AssignedPlatforms.Any(s =>
                    string.Equals(s.No, posted, StringComparison.OrdinalIgnoreCase));
                if (!allowed)
                    return (null, "You are not assigned to this Fuel Station No.", 403);
            }
        }

        var pdfCustomText = portal.PdfAttachmentCustomText ?? "";
        var baseFilename = PortalValidation.BuildDocumentPdfFilename(pdfParts, shipmentNo, resolvedPlatformNo, pdfCustomText);
        var recipients = GetDocumentRecipients(portal);
        var documentsDir = storageOptions.Value.DocumentsPath;
        var now = PortalTime.UtcNowIso();
        var displayName = string.IsNullOrWhiteSpace(user.DisplayName) ? user.Username : user.DisplayName;

        var document = new Document
        {
            ShipmentNo = shipmentNo,
            PlatformNo = resolvedPlatformNo,
            PlatformName = resolvedPlatformName,
            SubmittedByUserId = user.Id,
            SubmittedByDisplayName = displayName,
            SubmittedAt = now,
            ShortagesJson = string.IsNullOrWhiteSpace(shortagesJson) ? "[]" : shortagesJson,
            CropCornersJson = string.IsNullOrWhiteSpace(cropCornersJson) ? "{}" : cropCornersJson,
            OriginalCropCornersJson = string.IsNullOrWhiteSpace(cropCornersJson) ? "{}" : cropCornersJson,
            OriginalImagePath = ""
        };

        if (originalImageContent is { Length: > 0 })
        {
            var origExt = Path.GetExtension(originalImageFilename ?? ".jpg").ToLowerInvariant();
            if (origExt is not (".jpg" or ".jpeg" or ".png" or ".webp"))
                origExt = ".jpg";
            var origName = $"{Guid.NewGuid():N}{origExt}";
            var (relativePath, _) = await fileStorage.SaveDocumentOriginalAsync(documentsDir, origName, originalImageContent, ct);
            document.OriginalImagePath = relativePath;
        }

        Bol.Documents.Add(document);
        await Bol.SaveChangesAsync(ct);

        bool emailSent;
        string? emailError;

        if (portal.StorePdfsOnServer)
        {
            var (storedName, storedPath) = await fileStorage.SaveDocumentPdfAsync(documentsDir, baseFilename, content, ct);
            document.PdfFileName = storedName;
            (emailSent, emailError) = await SendDocumentEmailAsync(portal, storedPath, storedName, recipients, shipmentNo, resolvedPlatformNo, ct);
        }
        else
        {
            (emailSent, emailError) = await SendDocumentEmailAsync(portal, content, baseFilename, recipients, shipmentNo, resolvedPlatformNo, ct);
        }

        document.EmailSent = emailSent;
        document.EmailError = emailError;
        if (!emailSent)
        {
            var sendAttempted = portal.EmailEnabled && recipients.Count > 0;
            document.EmailError ??= sendAttempted
                ? PortalConstants.DocumentEmailSendError
                : PortalConstants.DocumentEmailNotConfiguredError;
        }
        await Bol.SaveChangesAsync(ct);

        return FinishDocumentUploadEmailResult(emailSent, document.EmailError, recipients, portal);
    }

    public async Task<PagedDocumentsResponse> ListDocumentsAsync(
        int page = 1,
        int pageSize = 10,
        string? search = null,
        CancellationToken ct = default)
    {
        page = Math.Max(1, page);
        pageSize = Math.Clamp(pageSize, 1, 10);

        var query = DocumentsQuery(search);

        var total = await query.CountAsync(ct);
        var lastPage = total == 0 ? 1 : (int)Math.Ceiling(total / (double)pageSize);
        if (page > lastPage)
            page = lastPage;

        var rows = await query
            .OrderByDescending(b => b.SubmittedAt)
            .ThenByDescending(b => b.Id)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .ToListAsync(ct);

        return new PagedDocumentsResponse(
            rows.Select(MapDocument).ToList(),
            total,
            page,
            pageSize);
    }

    public async Task<(DocumentStatisticsResponse? Stats, string? Error, int Status)> GetDocumentStatisticsAsync(
        string? period,
        string? scope,
        string? platformNo,
        int? operatorId,
        CancellationToken ct = default)
    {
        var periodKey = (period ?? "day").Trim().ToLowerInvariant();
        if (periodKey is not ("day" or "week" or "month"))
            return (null, "Period must be day, week, or month", 400);

        var scopeKey = (scope ?? "all").Trim().ToLowerInvariant();
        if (scopeKey is not ("all" or "platform" or "operator"))
            return (null, "Scope must be all, station, or operator", 400);

        var platformFilter = (platformNo ?? "").Trim();
        if (scopeKey == "platform" && platformFilter.Length == 0)
            return (null, "Fuel station is required", 400);

        if (scopeKey == "operator" && (operatorId is null or <= 0))
            return (null, "Supervisor is required", 400);

        var (startIso, endIso) = GetCalendarPeriodUtcIso(periodKey);

        var query = Bol.Documents.AsNoTracking().Where(b =>
            b.SubmittedAt.CompareTo(startIso) >= 0 &&
            b.SubmittedAt.CompareTo(endIso) < 0);

        if (scopeKey == "platform")
        {
            var platformLower = platformFilter.ToLower();
            query = query.Where(b => b.PlatformNo.ToLower() == platformLower);
        }
        else if (scopeKey == "operator")
        {
            var sid = operatorId!.Value;
            query = query.Where(b => b.SubmittedByUserId == sid);
        }

        var bills = await query
            .Select(b => new
            {
                b.PlatformNo,
                b.PlatformName,
                b.SubmittedByUserId,
                b.SubmittedByDisplayName,
                b.ShortagesJson
            })
            .ToListAsync(ct);

        var catalog = await db.Products.AsNoTracking()
            .OrderBy(p => p.Id)
            .ToListAsync(ct);

        var totalsById = catalog.ToDictionary(
            p => p.Id,
            p => (Name: p.Name, Received: 0m, Lost: 0m));
        var nameToId = catalog.ToDictionary(
            p => p.Name,
            p => p.Id,
            StringComparer.OrdinalIgnoreCase);
        var extraByName = new Dictionary<string, (decimal Received, decimal Lost)>(StringComparer.OrdinalIgnoreCase);
        var lostByOperator = new Dictionary<int, (string DisplayName, decimal Lost)>();
        var lostByPlatform = new Dictionary<string, (string No, string Name, decimal Lost)>(StringComparer.OrdinalIgnoreCase);

        foreach (var bill in bills)
        {
            var billLost = 0m;
            foreach (var line in ParseShortageLines(bill.ShortagesJson))
            {
                var received = ParseQuantity(line.Received);
                var lost = ParseQuantity(line.Shortage);
                billLost += lost;
                if (line.ProductId is int pid && totalsById.TryGetValue(pid, out var byId))
                {
                    totalsById[pid] = (byId.Name, byId.Received + received, byId.Lost + lost);
                    continue;
                }

                var fuelName = (line.Fuel ?? "").Trim();
                if (fuelName.Length > 0 && nameToId.TryGetValue(fuelName, out var namedId) &&
                    totalsById.TryGetValue(namedId, out var byName))
                {
                    totalsById[namedId] = (byName.Name, byName.Received + received, byName.Lost + lost);
                    continue;
                }

                var extraKey = fuelName.Length > 0 ? fuelName : "Unknown";
                extraByName.TryGetValue(extraKey, out var extra);
                extraByName[extraKey] = (extra.Received + received, extra.Lost + lost);
            }

            if (billLost <= 0m) continue;

            if (lostByOperator.TryGetValue(bill.SubmittedByUserId, out var supervisor))
            {
                lostByOperator[bill.SubmittedByUserId] = (supervisor.DisplayName, supervisor.Lost + billLost);
            }
            else
            {
                var displayName = (bill.SubmittedByDisplayName ?? "").Trim();
                lostByOperator[bill.SubmittedByUserId] = (
                    displayName.Length > 0 ? displayName : "Supervisor",
                    billLost);
            }

            var platformKey = bill.PlatformNo ?? "";
            if (lostByPlatform.TryGetValue(platformKey, out var platform))
            {
                lostByPlatform[platformKey] = (platform.No, platform.Name, platform.Lost + billLost);
            }
            else
            {
                lostByPlatform[platformKey] = (bill.PlatformNo ?? "", bill.PlatformName, billLost);
            }
        }

        var products = catalog
            .Select(p =>
            {
                var row = totalsById[p.Id];
                return new DocumentStatisticsProductDto(p.Id, row.Name, row.Received, row.Lost);
            })
            .Concat(extraByName
                .OrderBy(kv => kv.Key, StringComparer.OrdinalIgnoreCase)
                .Select(kv => new DocumentStatisticsProductDto(null, kv.Key, kv.Value.Received, kv.Value.Lost)))
            .ToList();

        var operatorsByLost = lostByOperator
            .Select(kv => new DocumentStatisticsOperatorLossDto(kv.Key, kv.Value.DisplayName, kv.Value.Lost))
            .OrderByDescending(s => s.Lost)
            .ThenBy(s => s.DisplayName, StringComparer.OrdinalIgnoreCase)
            .ToList();

        var platformsByLost = lostByPlatform
            .Select(kv => new DocumentStatisticsPlatformLossDto(kv.Value.No, kv.Value.Name, kv.Value.Lost))
            .OrderByDescending(s => s.Lost)
            .ThenBy(s => s.PlatformNo, StringComparer.OrdinalIgnoreCase)
            .ToList();

        return (new DocumentStatisticsResponse(
            periodKey,
            startIso,
            endIso,
            bills.Count,
            products,
            operatorsByLost,
            platformsByLost), null, 200);
    }

    public async Task<DocumentDto?> GetDocumentAsync(int id, CancellationToken ct = default)
    {
        var row = await GetDocumentEntityAsync(id, ct);
        return row is null ? null : MapDocument(row);
    }

    public async Task<DocumentResponse?> GetDocumentDetailAsync(
        int id,
        string? search = null,
        CancellationToken ct = default)
    {
        var row = await GetDocumentEntityAsync(id, ct);
        if (row is null) return null;

        var query = DocumentsQuery(search);
        if (!await query.AnyAsync(b => b.Id == id, ct))
            query = Bol.Documents.AsQueryable();

        var submittedAt = row.SubmittedAt;
        var rowId = row.Id;

        var prevId = await query
            .Where(b =>
                b.SubmittedAt.CompareTo(submittedAt) > 0 ||
                (b.SubmittedAt == submittedAt && b.Id > rowId))
            .OrderBy(b => b.SubmittedAt)
            .ThenBy(b => b.Id)
            .Select(b => (int?)b.Id)
            .FirstOrDefaultAsync(ct);

        var nextId = await query
            .Where(b =>
                b.SubmittedAt.CompareTo(submittedAt) < 0 ||
                (b.SubmittedAt == submittedAt && b.Id < rowId))
            .OrderByDescending(b => b.SubmittedAt)
            .ThenByDescending(b => b.Id)
            .Select(b => (int?)b.Id)
            .FirstOrDefaultAsync(ct);

        var newerCount = await query.CountAsync(
            b =>
                b.SubmittedAt.CompareTo(submittedAt) > 0 ||
                (b.SubmittedAt == submittedAt && b.Id > rowId),
            ct);
        var total = await query.CountAsync(ct);

        return new DocumentResponse(
            MapDocument(row),
            prevId,
            nextId,
            newerCount + 1,
            total);
    }

    public Task<Document?> GetDocumentEntityAsync(int id, CancellationToken ct = default) =>
        Bol.Documents.FirstOrDefaultAsync(b => b.Id == id, ct);

    public async Task<(string? FullPath, string? ContentType)> GetDocumentOriginalFileAsync(int id, CancellationToken ct = default)
    {
        var row = await GetDocumentEntityAsync(id, ct);
        if (row is null || string.IsNullOrWhiteSpace(row.OriginalImagePath)) return (null, null);
        var fullPath = Path.Combine(storageOptions.Value.DocumentsPath, row.OriginalImagePath.Replace('/', Path.DirectorySeparatorChar));
        if (!File.Exists(fullPath)) return (null, null);
        var ext = Path.GetExtension(fullPath).ToLowerInvariant();
        var contentType = ext switch
        {
            ".png" => "image/png",
            ".webp" => "image/webp",
            _ => "image/jpeg"
        };
        return (fullPath, contentType);
    }

    public async Task<(string? FullPath, string? DownloadName)> GetDocumentPdfFileAsync(int id, CancellationToken ct = default)
    {
        var row = await GetDocumentEntityAsync(id, ct);
        if (row is null || string.IsNullOrWhiteSpace(row.PdfFileName)) return (null, null);
        var fullPath = Path.Combine(storageOptions.Value.DocumentsPath, row.PdfFileName);
        if (!File.Exists(fullPath)) return (null, null);
        return (fullPath, row.PdfFileName);
    }

    public async Task<(DocumentDto? Document, string? Error, int Status)> UpdateDocumentCropAsync(
        UserDto actor, int id, byte[] pdfContent, string cropCornersJson, CancellationToken ct = default)
    {
        if (pdfContent.Length == 0) return (null, "Bill PDF is required", 400);
        if (pdfContent.Length > PortalConstants.DocumentMaxBytes) return (null, "Bill PDF size must not exceed 10 MB", 400);

        var row = await GetDocumentEntityAsync(id, ct);
        if (row is null) return (null, "Bill not found", 404);
        if (string.IsNullOrWhiteSpace(row.OriginalImagePath))
            return (null, "Original image is not available for this bill", 400);

        var documentsDir = storageOptions.Value.DocumentsPath;
        Directory.CreateDirectory(documentsDir);
        var pdfName = row.PdfFileName;
        if (string.IsNullOrWhiteSpace(pdfName))
        {
            pdfName = $"document-{row.Id}-{row.ShipmentNo}.pdf".Replace('/', '-');
        }

        var pdfPath = Path.Combine(documentsDir, pdfName);
        await File.WriteAllBytesAsync(pdfPath, pdfContent, ct);

        row.PdfFileName = pdfName;
        row.CropCornersJson = string.IsNullOrWhiteSpace(cropCornersJson) ? row.CropCornersJson : cropCornersJson;
        row.CropUpdatedAt = PortalTime.UtcNowIso();
        row.CropUpdatedByUserId = actor.Id;
        await Bol.SaveChangesAsync(ct);
        return (MapDocument(row), null, 200);
    }

    private IQueryable<Document> DocumentsQuery(string? search)
    {
        var query = Bol.Documents.AsQueryable();
        if (string.IsNullOrWhiteSpace(search)) return query;

        var term = search.Trim().ToLower();
        return query.Where(b =>
            b.ShipmentNo.ToLower().Contains(term) ||
            b.PlatformNo.ToLower().Contains(term) ||
            b.PlatformName.ToLower().Contains(term) ||
            b.SubmittedByDisplayName.ToLower().Contains(term));
    }

    private DocumentDto MapDocument(Document row)
    {
        var documentsDir = storageOptions.Value.DocumentsPath;
        var hasOriginal = !string.IsNullOrWhiteSpace(row.OriginalImagePath)
            && File.Exists(Path.Combine(documentsDir, row.OriginalImagePath.Replace('/', Path.DirectorySeparatorChar)));
        var hasPdf = !string.IsNullOrWhiteSpace(row.PdfFileName)
            && File.Exists(Path.Combine(documentsDir, row.PdfFileName));
        return new DocumentDto(
            row.Id,
            row.ShipmentNo,
            row.PlatformNo,
            row.PlatformName,
            row.SubmittedByDisplayName,
            row.SubmittedAt,
            row.EmailSent,
            row.EmailError,
            row.ShortagesJson,
            row.CropCornersJson,
            row.OriginalCropCornersJson,
            hasPdf,
            hasOriginal,
            row.CropUpdatedAt);
    }

    private (string StartIso, string EndIso) GetCalendarPeriodUtcIso(string period)
    {
        var tz = ResolveAppTimeZone();
        var nowLocal = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz);
        DateTime startLocal;
        DateTime endLocal;
        if (period == "week")
        {
            startLocal = nowLocal.Date.AddDays(-(int)nowLocal.DayOfWeek);
            endLocal = startLocal.AddDays(7);
        }
        else if (period == "month")
        {
            startLocal = new DateTime(nowLocal.Year, nowLocal.Month, 1);
            endLocal = startLocal.AddMonths(1);
        }
        else
        {
            startLocal = nowLocal.Date;
            endLocal = startLocal.AddDays(1);
        }

        return (ToUtcIso(startLocal, tz), ToUtcIso(endLocal, tz));
    }

    private TimeZoneInfo ResolveAppTimeZone()
    {
        var name = (_app.AppTimezone ?? "").Trim();
        if (name.Length > 0)
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById(name); }
            catch { /* fall through */ }
        }

        try { return TimeZoneInfo.FindSystemTimeZoneById("Asia/Muscat"); }
        catch { return TimeZoneInfo.Utc; }
    }

    private static string ToUtcIso(DateTime localUnspecified, TimeZoneInfo tz)
    {
        var utc = TimeZoneInfo.ConvertTimeToUtc(
            DateTime.SpecifyKind(localUnspecified, DateTimeKind.Unspecified), tz);
        return utc.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'");
    }

    private static readonly JsonSerializerOptions ShortageJsonOptions = new()
    {
        PropertyNameCaseInsensitive = true
    };

    private static List<ShortageLine> ParseShortageLines(string? json)
    {
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            return JsonSerializer.Deserialize<List<ShortageLine>>(json, ShortageJsonOptions) ?? [];
        }
        catch (JsonException)
        {
            return [];
        }
    }

    private static decimal ParseQuantity(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return 0;
        return decimal.TryParse(value.Trim(), NumberStyles.Number, CultureInfo.InvariantCulture, out var n)
            ? n
            : 0;
    }

    private sealed class ShortageLine
    {
        public int? ProductId { get; set; }
        public string? Fuel { get; set; }
        public string? Received { get; set; }
        public string? Shortage { get; set; }
    }

    private (DocumentUploadResponse? Response, string? Error, int Status) FinishDocumentUploadEmailResult(
        bool emailSent,
        string? emailError,
        List<string> recipients,
        PortalSettings portal)
    {
        if (emailSent)
            return (new DocumentUploadResponse(true, "Bill submitted successfully.", emailSent, emailError), null, 200);

        var sendAttempted = portal.EmailEnabled && recipients.Count > 0;
        var error = sendAttempted
            ? (!string.IsNullOrWhiteSpace(emailError) ? emailError : PortalConstants.DocumentEmailSendError)
            : PortalConstants.DocumentEmailNotConfiguredError;

        if (_app.AllowUploadSuccessOnEmailFailure)
        {
            return (new DocumentUploadResponse(
                true,
                "Bill submitted successfully, but the notification email could not be sent.",
                emailSent,
                error), null, 200);
        }

        return (null, error, 502);
    }

    private async Task<(bool Sent, string? Error)> SendDocumentEmailAsync(
        PortalSettings portal, object billSource, string filename,
        List<string> recipients, string shipmentNo, string platformNo, CancellationToken ct)
    {
        if (!portal.EmailEnabled || recipients.Count == 0) return (false, null);
        var emailSettings = new PortalEmailSettings(
            portal.SmtpServer, portal.SmtpPort, portal.SmtpUsername, secretProtector.Unprotect(portal.SmtpPassword),
            portal.SmtpEnableSsl, portal.EmailFrom);
        var parts = PortalValidation.ReadEmailSubjectParts(portal);
        var custom = string.IsNullOrWhiteSpace(portal.EmailSubject) ? PortalConstants.DefaultEmailSubject : portal.EmailSubject;
        var (subject, subjectErr) = PortalValidation.BuildEmailSubject(parts, shipmentNo, platformNo, custom);
        if (subjectErr is not null) return (false, subjectErr);
        var body = string.IsNullOrWhiteSpace(portal.EmailBody) ? PortalConstants.DefaultEmailBody : portal.EmailBody;
        var bytes = billSource is string path ? await File.ReadAllBytesAsync(path, ct) : (byte[])billSource;
        return await emailService.SendDocumentNotificationAsync(emailSettings, recipients, subject!, body, bytes, filename, ct);
    }

    private List<string> GetDocumentRecipients(PortalSettings portal)
    {
        var emails = PortalValidation.ParseDocumentEmails(portal.DocumentEmails);
        if (emails.Count > 0) return emails;
        if (string.IsNullOrWhiteSpace(_app.DocumentRecipientEmail)) return [];
        return _app.DocumentRecipientEmail.Split(',').Select(e => e.Trim()).Where(e => e.Length > 0).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
    }

    private async Task SendSmsFailureAlertAsync(PortalSettings portal, string phone, string? error, bool timedOut, CancellationToken ct)
    {
        try
        {
            var recipients = PortalValidation.ParseDocumentEmails(portal.SmsAlertEmails);
            if (recipients.Count == 0 || !portal.EmailEnabled) return;

            var threshold = ClampSmsAlertThreshold(portal.SmsAlertFailureThreshold);
            var cooldownMinutes = ClampSmsAlertCooldown(portal.SmsAlertCooldownMinutes);
            if (!smsFailureTracker.ShouldAlert(threshold, cooldownMinutes)) return;

            var emailSettings = new PortalEmailSettings(
                portal.SmtpServer, portal.SmtpPort, portal.SmtpUsername, secretProtector.Unprotect(portal.SmtpPassword),
                portal.SmtpEnableSsl, portal.EmailFrom);
            var subject = timedOut ? "OTP SMS send timed out" : "OTP SMS send failed";
            var detail = timedOut
                ? $"The SMS gateway did not respond within the timeout. The OTP for {phone} is stored but its delivery is not confirmed."
                : $"The SMS gateway could not send the OTP for {phone}.";
            var body =
                $"{detail}\n\n" +
                $"Phone number: {phone}\n" +
                $"Failure type: {(timedOut ? "timeout (gateway did not respond in time)" : "gateway error")}\n" +
                $"Provider error: {error ?? "unknown"}\n" +
                $"Consecutive failures: {smsFailureTracker.ConsecutiveFailures}\n" +
                $"Time (UTC): {PortalTime.UtcNowIso()}\n\n" +
                $"This alert fires after {threshold} consecutive failures and repeats at most once every {cooldownMinutes} minute(s). " +
                "No automatic retry was attempted. The user can request a new OTP after the resend cooldown.";
            var alertResult = await emailService.SendTextNotificationAsync(emailSettings, recipients, subject, body, ct);
            if (!alertResult.Ok) logger.LogWarning("SMS alert email send returned error: {Error}", alertResult.Error);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Could not send OTP SMS failure alert email");
        }
    }

    private async Task LogSmsDeliveryAsync(string phone, string purpose, string status, string? providerError, CancellationToken ct)
    {
        try
        {
            db.SmsDeliveryLogs.Add(new SmsDeliveryLog
            {
                PhoneNumber = phone,
                Purpose = purpose,
                Status = status,
                ProviderError = providerError is null ? null : providerError[..Math.Min(providerError.Length, 500)],
                CreatedAt = PortalTime.UtcNowIso()
            });
            await db.SaveChangesAsync(ct);
        }
        catch (Exception ex)
        {
            logger.LogWarning(ex, "Could not write SMS delivery log");
        }
    }

    private void ApplyEmailSettings(PortalSettings row, JsonElement data)
    {
        if (!HasAny(data, "smtp_provider", "smtp_server", "smtp_port", "smtp_username", "smtp_password",
                "smtp_enable_ssl", "email_from", "email_subject", "email_subject_parts",
                "pdf_attachment_name_parts", "pdf_attachment_custom_text",
                "email_body", "store_pdfs_on_server"))
            return;

        var previousProvider = row.SmtpProvider;
        if (data.TryGetProperty("smtp_provider", out var sp))
        {
            var newProvider = GetString(sp);
            var providerChanged = !string.Equals(previousProvider, newProvider, StringComparison.OrdinalIgnoreCase);
            row.SmtpProvider = newProvider;
            if (providerChanged &&
                !(data.TryGetProperty("smtp_password", out var clearedPw) && !string.IsNullOrEmpty(GetString(clearedPw))))
                row.SmtpPassword = "";
        }
        if (data.TryGetProperty("smtp_server", out var ss))
            row.SmtpServer = GetString(ss);
        if (data.TryGetProperty("smtp_port", out var port) && port.TryGetInt32(out var p))
            row.SmtpPort = p;
        if (data.TryGetProperty("smtp_username", out var su))
            row.SmtpUsername = GetString(su);
        if (data.TryGetProperty("smtp_password", out var pw) && !string.IsNullOrEmpty(GetString(pw)))
            row.SmtpPassword = secretProtector.Protect(GetString(pw));
        if (data.TryGetProperty("smtp_enable_ssl", out var ssl))
            row.SmtpEnableSsl = ssl.ValueKind == JsonValueKind.True;
        if (data.TryGetProperty("email_from", out var ef))
            row.EmailFrom = GetString(ef);
        if (data.TryGetProperty("email_subject", out var es))
            row.EmailSubject = GetString(es);
        if (data.TryGetProperty("email_subject_parts", out var esp))
        {
            var parts = JsonSerializer.Deserialize<List<EmailSubjectPartDto>>(esp.GetRawText());
            var (normalized, err) = PortalValidation.NormalizeEmailSubjectParts(parts);
            if (err is null) row.EmailSubjectParts = JsonSerializer.Serialize(normalized);
        }
        if (data.TryGetProperty("pdf_attachment_name_parts", out var pap))
        {
            var parts = JsonSerializer.Deserialize<List<EmailSubjectPartDto>>(pap.GetRawText());
            var (normalized, err) = PortalValidation.NormalizeEmailSubjectParts(parts);
            if (err is null) row.PdfAttachmentNameParts = JsonSerializer.Serialize(normalized);
        }
        if (data.TryGetProperty("pdf_attachment_custom_text", out var pact))
            row.PdfAttachmentCustomText = GetString(pact);
        if (data.TryGetProperty("email_body", out var eb))
            row.EmailBody = eb.ValueKind == JsonValueKind.Null ? "" : GetString(eb);
        if (data.TryGetProperty("store_pdfs_on_server", out var store))
            row.StorePdfsOnServer = store.ValueKind == JsonValueKind.True;

        var recipients = PortalValidation.ParseDocumentEmails(row.DocumentEmails);
        row.EmailEnabled = PortalMapper.GetEmailConfigStatus(row, recipients).Configured;
    }

    private void ApplyOtpSettings(PortalSettings row, JsonElement data)
    {
        if (!HasAny(data, "sms_provider", "sms_api_url", "sms_user_id", "sms_password", "sms_header",
                "sms_lang", "sms_api_token", "sms_api_sender", "otp_ttl_seconds", "otp_cooldown_seconds", "otp_length",
                "sms_alert_failure_threshold", "sms_alert_cooldown_minutes"))
            return;

        if (data.TryGetProperty("sms_provider", out var sp)) row.SmsProvider = GetString(sp);
        if (data.TryGetProperty("sms_api_url", out var u)) row.SmsApiUrl = GetString(u);
        if (data.TryGetProperty("sms_user_id", out var uid)) row.SmsUserId = GetString(uid);
        if (data.TryGetProperty("sms_password", out var pw) && !string.IsNullOrEmpty(GetString(pw)))
            row.SmsPassword = secretProtector.Protect(GetString(pw));
        if (data.TryGetProperty("sms_header", out var h)) row.SmsHeader = GetString(h);
        if (data.TryGetProperty("sms_lang", out var l) && l.TryGetInt32(out var lang)) row.SmsLang = lang;
        if (data.TryGetProperty("sms_api_token", out var tk) && !string.IsNullOrEmpty(GetString(tk)))
            row.SmsApiToken = secretProtector.Protect(GetString(tk));
        if (data.TryGetProperty("sms_api_sender", out var s)) row.SmsApiSender = GetString(s);
        if (data.TryGetProperty("otp_ttl_seconds", out var ttl) && ttl.TryGetInt32(out var t))
            row.OtpTtlSeconds = ClampOtpTtl(t);
        if (data.TryGetProperty("otp_cooldown_seconds", out var cd) && cd.TryGetInt32(out var c))
            row.OtpCooldownSeconds = ClampOtpCooldown(c);
        if (data.TryGetProperty("otp_length", out var len) && len.TryGetInt32(out var digits))
            row.OtpLength = ClampOtpLength(digits);
        if (data.TryGetProperty("sms_alert_failure_threshold", out var ft) && ft.TryGetInt32(out var fThreshold))
            row.SmsAlertFailureThreshold = ClampSmsAlertThreshold(fThreshold);
        if (data.TryGetProperty("sms_alert_cooldown_minutes", out var cm) && cm.TryGetInt32(out var cMinutes))
            row.SmsAlertCooldownMinutes = ClampSmsAlertCooldown(cMinutes);
    }

    private async Task<PortalSettings> GetPortalRowAsync(CancellationToken ct)
    {
        var row = await db.PortalSettings.FindAsync([1], ct);
        if (row is not null) return row;
        row = CreateDefaultPortalSettings();
        db.PortalSettings.Add(row);
        await db.SaveChangesAsync(ct);
        return row;
    }

    private PortalSettings CreateDefaultPortalSettings() => new()
    {
        Id = 1,
        UpdatedAt = PortalTime.UtcNowIso(),
        EmailSubjectParts = JsonSerializer.Serialize(PortalValidation.DefaultEmailSubjectParts()),
        PdfAttachmentNameParts = JsonSerializer.Serialize(PortalValidation.DefaultPdfAttachmentNameParts())
    };

    private async Task<UserDto> MapUserAsync(User? user, CancellationToken ct)
    {
        if (user is null) throw new InvalidOperationException("User is null");
        var roles = await db.UserRoles.AsNoTracking().Where(r => r.UserId == user.Id).Select(r => r.Role).OrderBy(r => r).ToListAsync(ct);
        if (roles.Count == 0) roles = [user.Role];
        var platforms = user.PlatformAssignments
            .Where(a => a.Platform is not null)
            .Select(a => a.Platform)
            .OrderBy(s => s.Name)
            .Select(s => new AssignedPlatformDto(s.Id, s.Name, s.No))
            .ToList();
        var role = await roleCatalog.GetBySlugAsync(user.Role, ct);
        var isSuperadmin = user.Role == PortalConstants.SuperadminRole || role?.IsImmutable == true;
        var loginMethod = role?.LoginMethod
            ?? (PortalConstants.PasswordLoginRoles.Contains(user.Role)
                ? PortalFeatures.LoginPassword
                : PortalFeatures.LoginOtp);
        var canHavePlatform = role?.CanHavePlatform == true;
        var permissions = isSuperadmin
            ? RoleHelpers.ApplySuperadminPermissions(role?.Permissions)
            : RoleHelpers.MergePermissions(role?.Permissions);
        return UserMapper.ToDto(
            user,
            platforms,
            roles,
            role?.DisplayName ?? RoleHelpers.RoleDisplayFallback(user.Role),
            loginMethod,
            canHavePlatform,
            isSuperadmin,
            permissions);
    }

    private static DateTime OtpFailureCutoff() =>
        DateTime.UtcNow.AddMinutes(-PortalConstants.OtpLockoutMinutes);

    private Task<bool> IsOtpLockedAsync(string phone, CancellationToken ct)
    {
        var cutoff = OtpFailureCutoff();
        return db.OperatorOtps.AsNoTracking().AnyAsync(o =>
            o.PhoneNumber == phone &&
            o.FailedAttempts >= PortalConstants.OtpMaxFailedAttempts &&
            o.LastFailedAtUtc > cutoff, ct);
    }

    /// <summary>Makes the stored code unusable and lifts the resend cooldown, but keeps the wrong-code count.</summary>
    private Task ExpireOtpAsync(string phone) =>
        db.OperatorOtps.Where(o => o.PhoneNumber == phone).ExecuteUpdateAsync(u => u
            .SetProperty(o => o.ExpiresAt, "1970-01-01T00:00:00Z")
            .SetProperty(o => o.CreatedAt, "1970-01-01T00:00:00Z"));

    private async Task StoreOtpAsync(string phone, string code, int ttl, CancellationToken ct)
    {
        var expires = DateTime.UtcNow.AddSeconds(ttl).ToString("yyyy-MM-dd'T'HH:mm:ss'Z'");
        var row = await db.OperatorOtps.FirstOrDefaultAsync(o => o.PhoneNumber == phone, ct);
        var hash = passwordHasher.Hash(code);
        if (row is null)
        {
            db.OperatorOtps.Add(new OperatorOtp
            {
                PhoneNumber = phone,
                OtpHash = hash,
                ExpiresAt = expires,
                CreatedAt = PortalTime.UtcNowIso()
            });
        }
        else
        {
            row.OtpHash = hash;
            row.ExpiresAt = expires;
            row.CreatedAt = PortalTime.UtcNowIso();
            // Wrong tries carry over to a new code, so asking for another SMS does not reset the limit.
            if (row.LastFailedAtUtc is null || row.LastFailedAtUtc <= OtpFailureCutoff())
                row.FailedAttempts = 0;
        }
        await db.SaveChangesAsync(ct);
    }

    private async Task<bool> VerifyOtpAsync(string phone, string code, CancellationToken ct)
    {
        // Count the try before checking the code, in one statement, so parallel guesses cannot beat the limit.
        var now = DateTime.UtcNow;
        var counted = await db.OperatorOtps
            .Where(o => o.PhoneNumber == phone && o.FailedAttempts < PortalConstants.OtpMaxFailedAttempts)
            .ExecuteUpdateAsync(u => u
                .SetProperty(o => o.FailedAttempts, o => o.FailedAttempts + 1)
                .SetProperty(o => o.LastFailedAtUtc, now), ct);
        if (counted == 0) return false;

        var row = await db.OperatorOtps.AsNoTracking().FirstOrDefaultAsync(o => o.PhoneNumber == phone, ct);
        if (row is null) return false;
        if (!DateTime.TryParse(row.ExpiresAt, out var exp) || DateTime.UtcNow >= exp.ToUniversalTime()) return false;
        if (!passwordHasher.Verify(code, row.OtpHash)) return false;

        // Single use: only the request that removes the row signs in.
        return await db.OperatorOtps
            .Where(o => o.PhoneNumber == phone && o.OtpHash == row.OtpHash)
            .ExecuteDeleteAsync(CancellationToken.None) == 1;
    }

    private async Task<int> GetOtpCooldownAsync(string phone, int cooldownSeconds, CancellationToken ct)
    {
        var row = await db.OperatorOtps.AsNoTracking().FirstOrDefaultAsync(o => o.PhoneNumber == phone, ct);
        if (row is null || !DateTime.TryParse(row.CreatedAt, out var created)) return 0;
        var elapsed = (DateTime.UtcNow - created.ToUniversalTime()).TotalSeconds;
        return (int)Math.Max(0, cooldownSeconds - elapsed);
    }

    private static string GenerateOtpCode(int length)
    {
        var digits = ClampOtpLength(length);
        var upper = (int)Math.Pow(10, digits);
        return RandomNumberGenerator.GetInt32(upper).ToString().PadLeft(digits, '0');
    }

    private static int ClampOtpTtl(int ttl) =>
        Math.Clamp(ttl, PortalConstants.OtpTtlMinSeconds, PortalConstants.OtpTtlMaxSeconds);

    private static int ClampOtpCooldown(int cooldown) =>
        Math.Clamp(cooldown, PortalConstants.OtpCooldownMinSeconds, PortalConstants.OtpCooldownMaxSeconds);

    private static int ClampOtpLength(int length) =>
        Math.Clamp(length, PortalConstants.OtpLengthMin, PortalConstants.OtpLengthMax);

    private static int ClampSmsAlertThreshold(int value) =>
        Math.Clamp(value, PortalConstants.SmsAlertFailureThresholdMin, PortalConstants.SmsAlertFailureThresholdMax);

    private static int ClampSmsAlertCooldown(int minutes) =>
        Math.Clamp(minutes, PortalConstants.SmsAlertCooldownMinMinutes, PortalConstants.SmsAlertCooldownMaxMinutes);

    private SmsSettings ToSmsSettings(PortalSettings row) => new(
        row.SmsProvider, row.SmsApiUrl, row.SmsUserId, secretProtector.Unprotect(row.SmsPassword),
        row.SmsHeader, row.SmsLang, secretProtector.Unprotect(row.SmsApiToken), row.SmsApiSender);

    private const int AdminListMaxPageSize = 50;

    private static (int Page, int PageSize, bool PageAll) ResolveAdminListPaging(int page, int pageSize, int maxPageSize)
    {
        page = Math.Max(1, page);
        if (pageSize <= 0)
            return (1, 0, true);
        return (page, Math.Clamp(pageSize, 1, maxPageSize), false);
    }

    private static (int Page, int PageSize) FinalizeAdminListPaging(int page, int pageSize, bool pageAll, int total)
    {
        if (pageAll)
            return (1, total);
        var lastPage = total == 0 ? 1 : (int)Math.Ceiling(total / (double)pageSize);
        if (page > lastPage)
            page = lastPage;
        return (page, pageSize);
    }

    private static PlatformAdminDto MapAdminPlatform(Platform s, IReadOnlyList<string> platformSlugs)
    {
        var operators = s.OperatorAssignments
            .Select(a => a.User)
            .Where(u => platformSlugs.Contains(u.Role))
            .OrderBy(u => u.DisplayName ?? u.Username)
            .Select(u => new OperatorBriefDto(u.Id, (u.DisplayName ?? u.Username).Trim(), (u.PhoneNumber ?? "").Trim()))
            .ToList();
        return new PlatformAdminDto(s.Id, s.Name, s.No, s.CreatedAt, s.UpdatedAt, operators);
    }

    private IQueryable<User> UsersWithPlatforms(bool tracking = false)
    {
        var query = tracking ? db.Users.AsQueryable() : db.Users.AsNoTracking();
        return query.Include(u => u.PlatformAssignments).ThenInclude(a => a.Platform);
    }

    private async Task<(IReadOnlyList<int>? Ids, string? Error)> ResolvePlatformIdsAsync(JsonElement el, CancellationToken ct)
    {
        if (el.ValueKind == JsonValueKind.Null) return ([], null);
        if (el.ValueKind != JsonValueKind.Array) return (null, "Invalid fuel station IDs");
        var ids = new List<int>();
        foreach (var item in el.EnumerateArray())
        {
            if (!item.TryGetInt32(out var id)) return (null, "Invalid fuel station ID");
            if (!await db.Platforms.AnyAsync(f => f.Id == id, ct)) return (null, "Fuel station not found");
            if (!ids.Contains(id)) ids.Add(id);
        }
        return (ids, null);
    }

    private static bool HasPlatformAssignmentProperty(JsonElement data) =>
        data.TryGetProperty("platform_id", out _) || data.TryGetProperty("platform_ids", out _);

    private static (int CodeCol, int NameCol, int GsmCol, string? Error) ResolvePlatformImportColumns(IXLWorksheet sheet, int headerRow)
    {
        var lastCol = sheet.LastColumnUsed()?.ColumnNumber() ?? 0;
        int codeCol = 0, nameCol = 0, gsmCol = 0;

        for (var col = 1; col <= lastCol; col++)
        {
            var header = GetSheetCellText(sheet, headerRow, col).Trim();
            if (header.Length == 0)
                continue;

            if (string.Equals(header, "Code", StringComparison.OrdinalIgnoreCase))
                codeCol = col;
            else if (string.Equals(header, "Name", StringComparison.OrdinalIgnoreCase))
                nameCol = col;
            else if (string.Equals(header, "GSM", StringComparison.OrdinalIgnoreCase))
                gsmCol = col;
        }

        if (codeCol == 0 || nameCol == 0 || gsmCol == 0)
            return (0, 0, 0, "Worksheet must contain Code, Name, and GSM columns");

        return (codeCol, nameCol, gsmCol, null);
    }

    private static string GetSheetCellText(IXLWorksheet sheet, int row, int col)
    {
        var cell = sheet.Cell(row, col);
        if (cell.IsEmpty())
            return "";

        return cell.GetString().Trim();
    }

    private static string GetString(JsonElement data, string name) =>
        data.TryGetProperty(name, out var el) ? GetString(el) : "";

    private static string GetString(JsonElement el) =>
        el.ValueKind switch
        {
            JsonValueKind.String => el.GetString() ?? "",
            JsonValueKind.Number => el.GetRawText(),
            JsonValueKind.True => "true",
            JsonValueKind.False => "false",
            _ => ""
        };

    private static bool HasAny(JsonElement data, params string[] names) =>
        names.Any(n => data.TryGetProperty(n, out _));
}

public interface IDatabaseBootstrapService
{
    Task InitializeAsync(CancellationToken ct = default);
}

public sealed class DatabaseBootstrapService(
    DirectoryDbContext db,
    IServiceProvider services,
    IPasswordHasher passwordHasher,
    IPortalSecretProtector secretProtector,
    IRoleCatalogService roleCatalog,
    IOptions<AppOptions> appOptions,
    IOptions<DatabaseOptions> dbOptions,
    IConfiguration configuration,
    IHostEnvironment hostEnvironment,
    ILogger<DatabaseBootstrapService> logger) : IDatabaseBootstrapService
{
    public async Task InitializeAsync(CancellationToken ct = default)
    {
        Directory.CreateDirectory(dbOptions.Value.DataDirectory);

        var recreateFromConfig = dbOptions.Value.RecreateOnStartup;
        var recreate = recreateFromConfig
            || string.Equals(configuration["DATABASE_RECREATE_ON_STARTUP"], "true", StringComparison.OrdinalIgnoreCase);
        if (recreate && dbOptions.Value.IsExternal)
            throw new InvalidOperationException("Database recreate is not allowed for external databases.");
        if (recreate && !hostEnvironment.IsDevelopment())
            throw new InvalidOperationException("Database recreate is only allowed in Development.");
        if (recreate)
            await db.Database.EnsureDeletedAsync(ct);

        var createOnStartup = (dbOptions.Value.CreateOnStartup || recreate)
            && !string.Equals(configuration["DATABASE_CREATE_ON_STARTUP"], "false", StringComparison.OrdinalIgnoreCase);

        var creator = db.Database.GetService<IRelationalDatabaseCreator>();
        var exists = await creator.ExistsAsync(ct);
        if (!exists)
        {
            if (dbOptions.Value.IsExternal)
                throw new InvalidOperationException(
                    "The external database does not exist. Create it on the server first, then start the app again. " +
                    "The app does not create external databases.");
            if (!createOnStartup)
                throw new InvalidOperationException(
                    "Database does not exist and CreateOnStartup is disabled. " +
                    "Create the database manually or set Database:CreateOnStartup to true.");
            await creator.CreateAsync(ct);
        }

        await db.Database.MigrateAsync(ct);
        if (db is not PortalDbContext admin)
        {
            // BoL and Daily Sales: their copy of Admin's directory is filled by DirectoryCopySync.
            await services.GetRequiredService<IDirectoryCopy>().SyncOnceAsync(ct);
            if (recreateFromConfig)
                PersistRecreateOnStartupDisabled();
            return;
        }

        var provider = DatabaseConnectionResolver.ResolveProvider(configuration, dbOptions.Value);
        await PortalSettingsGradientSchemaUpgrader.UpgradeIfNeededAsync(admin, provider, ct);
        await EnsurePortalSettingsAsync(ct);
        await PortalSettingsSecretsUpgrader.UpgradeIfNeededAsync(admin, secretProtector, ct);
        await roleCatalog.SeedMissingAsync(ct);
        await SeedSuperadminAsync(ct);
        await SeedProductsAsync(ct);

        if (recreateFromConfig)
            PersistRecreateOnStartupDisabled();
    }

    private void PersistRecreateOnStartupDisabled()
    {
        var path = Path.Combine(hostEnvironment.ContentRootPath, $"appsettings.{hostEnvironment.EnvironmentName}.json");
        if (!File.Exists(path))
            return;

        JsonNode? root;
        try
        {
            root = JsonNode.Parse(File.ReadAllText(path));
        }
        catch (JsonException ex)
        {
            logger.LogWarning(ex, "Could not parse {Path} to reset RecreateOnStartup.", path);
            return;
        }

        var database = root?["Database"];
        if (database is null)
            return;

        var current = database["RecreateOnStartup"] as JsonValue;
        if (current is null || current.GetValueKind() != JsonValueKind.True)
            return;

        database["RecreateOnStartup"] = false;
        var json = root!.ToJsonString(new JsonSerializerOptions
        {
            WriteIndented = true,
            Encoder = JavaScriptEncoder.UnsafeRelaxedJsonEscaping
        });
        File.WriteAllText(path, json + Environment.NewLine);
        logger.LogInformation("Database recreate completed; set RecreateOnStartup to false in {Path}.", path);
    }

    private async Task EnsurePortalSettingsAsync(CancellationToken ct)
    {
        if (await db.PortalSettings.AnyAsync(ct)) return;
        var app = appOptions.Value;
        var now = PortalTime.UtcNowIso();
        var settings = new PortalSettings
        {
            Id = 1,
            UpdatedAt = now,
            EmailSubjectParts = JsonSerializer.Serialize(PortalValidation.DefaultEmailSubjectParts()),
            PdfAttachmentNameParts = JsonSerializer.Serialize(PortalValidation.DefaultPdfAttachmentNameParts())
        };
        if (!string.IsNullOrWhiteSpace(app.DefaultLightGradientColor))
        {
            try
            {
                var defaultColor = PortalValidation.NormalizeLightGradientColor(app.DefaultLightGradientColor);
                settings.UploadLightGradientColor = defaultColor;
                settings.HeaderLightGradientColor = defaultColor;
            }
            catch
            {
                settings.UploadLightGradientColor = PortalConstants.DefaultLightGradientColor;
                settings.HeaderLightGradientColor = PortalConstants.DefaultLightGradientColor;
            }
        }
        db.PortalSettings.Add(settings);
        await db.SaveChangesAsync(ct);
    }

    private async Task SeedSuperadminAsync(CancellationToken ct)
    {
        if (await db.Users.AnyAsync(ct)) return;
        var creds = appOptions.Value.SuperadminCredentials();
        if (creds is null) return;
        var now = PortalTime.UtcNowIso();
        var user = new User
        {
            Username = creds.Value.Username,
            PasswordHash = passwordHasher.Hash(creds.Value.Password),
            Role = PortalConstants.SuperadminRole,
            DisplayName = creds.Value.Username,
            CreatedAt = now
        };
        db.Users.Add(user);
        await db.SaveChangesAsync(ct);
        db.UserRoles.Add(new UserRole { UserId = user.Id, Role = PortalConstants.SuperadminRole });
        await db.SaveChangesAsync(ct);
    }

    private async Task SeedProductsAsync(CancellationToken ct)
    {
        if (await db.Products.AnyAsync(ct)) return;
        var raw = appOptions.Value.SeedProducts?.Trim();
        string[]? names = null;
        if (string.IsNullOrEmpty(raw)) names = PortalConstants.DefaultSeedProducts;
        else if (raw is "0" or "false" or "no" or "off") return;
        else if (raw is "1" or "true" or "yes" or "on") names = PortalConstants.DefaultSeedProducts;
        else names = raw.Split(',').Select(n => n.Trim()).Where(n => n.Length > 0).ToArray();
        if (names is null || names.Length == 0) return;
        var now = PortalTime.UtcNowIso();
        foreach (var name in names)
            db.Products.Add(new Product { Name = name, CreatedAt = now, UpdatedAt = now });
        await db.SaveChangesAsync(ct);
    }
}
