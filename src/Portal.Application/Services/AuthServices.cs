using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Portal.Application.Models;
using Portal.Application.Options;
using Portal.Domain.Constants;
using Microsoft.Extensions.Options;

namespace Portal.Application.Services;

public interface IPasswordHasher
{
    string Hash(string password, string? salt = null);
    bool Verify(string password, string stored);
}

public sealed class PasswordHasher : IPasswordHasher
{
    public string Hash(string password, string? salt = null)
    {
        salt ??= Convert.ToHexString(RandomNumberGenerator.GetBytes(16)).ToLowerInvariant();
        var digest = Convert.ToHexString(
            Rfc2898DeriveBytes.Pbkdf2(
                Encoding.UTF8.GetBytes(password),
                Encoding.UTF8.GetBytes(salt),
                PortalConstants.Pbkdf2Iterations,
                HashAlgorithmName.SHA256,
                32)).ToLowerInvariant();
        return $"{PortalConstants.Pbkdf2Iterations}${salt}${digest}";
    }

    public bool Verify(string password, string stored)
    {
        var parts = stored.Split('$', 3);
        if (parts.Length != 3 || !int.TryParse(parts[0], out var iterations))
            return false;

        var digest = Convert.ToHexString(
            Rfc2898DeriveBytes.Pbkdf2(
                Encoding.UTF8.GetBytes(password),
                Encoding.UTF8.GetBytes(parts[1]),
                iterations,
                HashAlgorithmName.SHA256,
                32)).ToLowerInvariant();
        return CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(digest),
            Encoding.UTF8.GetBytes(parts[2]));
    }
}

public interface ISessionTokenService
{
    string CreateToken(int userId, string username, string role);
    SessionPayload? ParseToken(string? token);
}

public sealed class SessionTokenService(IOptions<AppOptions> options) : ISessionTokenService
{
    private readonly byte[] _key = Encoding.UTF8.GetBytes(
        options.Value.SecretKey ?? Convert.ToHexString(RandomNumberGenerator.GetBytes(32)));

    public string CreateToken(int userId, string username, string role)
    {
        var payload = new SessionPayload(
            userId,
            username,
            role,
            DateTimeOffset.UtcNow.ToUnixTimeSeconds() + PortalConstants.SessionTtlSeconds);
        var body = Base64UrlEncode(JsonSerializer.SerializeToUtf8Bytes(new
        {
            uid = payload.Uid,
            u = payload.U,
            role = payload.Role,
            exp = payload.Exp
        }));
        var sig = Convert.ToHexString(HMACSHA256.HashData(_key, Encoding.ASCII.GetBytes(body)));
        return $"{body}.{sig}";
    }

    public SessionPayload? ParseToken(string? token)
    {
        if (string.IsNullOrWhiteSpace(token))
            return null;

        var dot = token.LastIndexOf('.');
        if (dot <= 0)
            return null;

        var body = token[..dot];
        var sig = token[(dot + 1)..];
        var expected = Convert.ToHexString(HMACSHA256.HashData(_key, Encoding.ASCII.GetBytes(body)));
        if (!CryptographicOperations.FixedTimeEquals(
                Encoding.UTF8.GetBytes(sig),
                Encoding.UTF8.GetBytes(expected)))
            return null;

        try
        {
            var json = JsonDocument.Parse(Base64UrlDecode(body));
            var root = json.RootElement;
            var exp = root.GetProperty("exp").GetInt64();
            if (exp < DateTimeOffset.UtcNow.ToUnixTimeSeconds())
                return null;

            return new SessionPayload(
                root.GetProperty("uid").GetInt32(),
                root.GetProperty("u").GetString() ?? "",
                root.GetProperty("role").GetString() ?? "",
                exp);
        }
        catch
        {
            return null;
        }
    }

    private static string Base64UrlEncode(byte[] data) =>
        Convert.ToBase64String(data).TrimEnd('=').Replace('+', '-').Replace('/', '_');

    private static byte[] Base64UrlDecode(string data)
    {
        var padded = data.Replace('-', '+').Replace('_', '/');
        var mod = padded.Length % 4;
        if (mod == 2) padded += "==";
        else if (mod == 3) padded += "=";
        else if (mod == 1) padded += "===";
        return Convert.FromBase64String(padded);
    }
}

public static class PortalTime
{
    public static string UtcNowIso() =>
        DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'");
}

public static class RoleHelpers
{
    public static bool IsSuperadmin(UserDto? user) =>
        user is not null && (user.IsSuperadmin || user.Role == PortalConstants.SuperadminRole);

    public static bool CanManageSuperadmin(UserDto? user) =>
        IsSuperadmin(user);

    public static bool CanRead(UserDto? user, string feature) =>
        HasAccess(user, feature, PortalFeatures.AccessRead);

    public static bool CanWrite(UserDto? user, string feature) =>
        HasAccess(user, feature, PortalFeatures.AccessWrite);

    public static bool CanExecute(UserDto? user, string feature) =>
        HasAccess(user, feature, PortalFeatures.AccessExecute);

    public static bool HasAccess(UserDto? user, string feature, string access)
    {
        if (user is null) return false;
        if (IsSuperadmin(user) && !PortalFeatures.IsSuperadminConfigurable(feature))
            return true;
        if (user.Permissions is null)
            return IsSuperadmin(user) && PortalFeatures.IsSuperadminConfigurable(feature);
        if (!user.Permissions.TryGetValue(feature, out var flags))
            return IsSuperadmin(user) && PortalFeatures.IsSuperadminConfigurable(feature);
        return access switch
        {
            PortalFeatures.AccessRead => flags.Read,
            PortalFeatures.AccessWrite => flags.Write,
            PortalFeatures.AccessExecute => flags.Execute,
            _ => false
        };
    }

    public static bool HasAdminStaffAccess(UserDto? user)
    {
        if (user is null) return false;
        if (IsSuperadmin(user)) return true;
        foreach (var feature in PortalFeatures.AdminAreaFeatures)
        {
            if (CanRead(user, feature)) return true;
        }
        return false;
    }

    public static bool CanAccessUpload(UserDto? user) =>
        CanExecute(user, PortalFeatures.Documents);

    /// <summary>May sign in to the Daily Sales supervisor site (nss-sales).</summary>
    public static bool CanAccessDailySales(UserDto? user) =>
        CanExecute(user, PortalFeatures.DailySales);

    public static bool CanHavePlatform(UserDto? user) =>
        user is not null && !IsSuperadmin(user) && user.CanHavePlatform;

    public static bool UsesOtpLogin(UserDto? user) =>
        user is not null && string.Equals(user.LoginMethod, PortalFeatures.LoginOtp, StringComparison.OrdinalIgnoreCase);

    public static bool UsesPasswordLogin(UserDto? user) =>
        user is not null && !UsesOtpLogin(user);

    public static string MakeOperatorUsername(string phone) => $"operator_{phone}";

    public static string RedirectHome(UserDto? user)
    {
        if (user is null) return "/login/";
        if (CanRead(user, PortalFeatures.Users)) return "/admin/users/";
        if (CanRead(user, PortalFeatures.Products)) return "/admin/products/";
        if (CanRead(user, PortalFeatures.Platforms)) return "/admin/fuel-stations/";
        if (CanRead(user, PortalFeatures.Documents)) return "/admin/documents/";
        if (CanRead(user, PortalFeatures.DailySalesReports)) return "/admin/sales/";
        if (CanRead(user, PortalFeatures.DailySalesSettings)) return "/admin/sales/settings/";
        if (IsSuperadmin(user) || CanRead(user, PortalFeatures.PortalSettings))
            return "/admin/app-configuration/";
        if (CanAccessUpload(user)) return "/upload-document/";
        return "/login/";
    }

    public static IReadOnlyDictionary<string, FeatureAccessDto> FullGrantablePermissions()
    {
        var map = new Dictionary<string, FeatureAccessDto>(StringComparer.Ordinal);
        foreach (var feature in PortalFeatures.Catalog)
            map[feature.Key] = new FeatureAccessDto(feature.HasRead, feature.HasWrite, feature.HasExecute);
        return map;
    }

    public static IReadOnlyDictionary<string, FeatureAccessDto> ApplySuperadminPermissions(
        IReadOnlyDictionary<string, FeatureAccessDto>? stored)
    {
        var map = FullGrantablePermissions().ToDictionary(kv => kv.Key, kv => kv.Value, StringComparer.Ordinal);
        if (stored is null) return map;
        foreach (var feature in PortalFeatures.Catalog)
        {
            if (!feature.SuperadminConfigurable) continue;
            if (!stored.TryGetValue(feature.Key, out var flags)) continue;
            map[feature.Key] = new FeatureAccessDto(
                feature.HasRead && flags.Read,
                feature.HasWrite && flags.Write,
                feature.HasExecute && flags.Execute);
        }
        return map;
    }

    public static IReadOnlyDictionary<string, FeatureAccessDto> EmptyPermissions()
    {
        var map = new Dictionary<string, FeatureAccessDto>(StringComparer.Ordinal);
        foreach (var feature in PortalFeatures.Catalog)
            map[feature.Key] = new FeatureAccessDto(false, false, false);
        return map;
    }

    public static IReadOnlyDictionary<string, FeatureAccessDto> MergePermissions(
        IReadOnlyDictionary<string, FeatureAccessDto>? stored)
    {
        var map = new Dictionary<string, FeatureAccessDto>(StringComparer.Ordinal);
        foreach (var feature in PortalFeatures.Catalog)
        {
            if (stored is not null && stored.TryGetValue(feature.Key, out var flags))
            {
                map[feature.Key] = new FeatureAccessDto(
                    feature.HasRead && flags.Read,
                    feature.HasWrite && flags.Write,
                    feature.HasExecute && flags.Execute);
            }
            else
            {
                map[feature.Key] = new FeatureAccessDto(false, false, false);
            }
        }
        return map;
    }

    public static string RoleDisplayFallback(string slug) => slug switch
    {
        PortalConstants.SuperadminRole => PortalConstants.SuperadminDisplayName,
        PortalConstants.AdminRole => PortalConstants.AdminDisplayName,
        PortalConstants.OperatorRole => PortalConstants.OperatorDisplayName,
        _ => slug
    };
}
