using System.Text.Json;
using System.Text.RegularExpressions;
using Portal.Application.Models;
using Portal.Application.Options;
using Portal.Domain.Constants;
using Portal.Domain.Entities;
using Microsoft.Extensions.Options;

namespace Portal.Application.Services;

public static partial class PortalValidation
{
    private static readonly Regex EmailAddressRe = MyRegex();
    private static readonly Regex LightGradientColorRe = MyRegex1();
    private static readonly Regex InvalidFilenameChars = MyRegex2();

    public static bool ValidateEmailAddress(string email) =>
        !string.IsNullOrEmpty(email) && email.Length <= 254 && EmailAddressRe.IsMatch(email);

    public static string? NormalizeLightGradientColor(string? value)
    {
        if (value is null) return null;
        var trimmed = value.Trim();
        if (trimmed.Length == 0) return null;
        if (!LightGradientColorRe.IsMatch(trimmed))
            throw new ArgumentException("Invalid gradient color");
        if (trimmed.Length == 4)
        {
            var r = trimmed[1]; var g = trimmed[2]; var b = trimmed[3];
            trimmed = $"#{r}{r}{g}{g}{b}{b}";
        }
        return trimmed.ToUpperInvariant();
    }

    public static string NormalizeLightGradientStyle(string? value, string? emptyFallback = null)
    {
        if (string.IsNullOrWhiteSpace(value))
            return emptyFallback ?? PortalConstants.DefaultLightGradientStyle;
        var trimmed = value.Trim().ToLowerInvariant();
        if (!PortalConstants.LightGradientStyles.Contains(trimmed))
            throw new ArgumentException("Invalid gradient style");
        return trimmed;
    }

    public static string ResolveUploadLightGradientStyle(PortalSettings row) =>
        NormalizeLightGradientStyle(row.UploadLightGradientStyle);

    public static string ResolveHeaderLightGradientStyle(PortalSettings row) =>
        NormalizeLightGradientStyle(row.HeaderLightGradientStyle, PortalConstants.DefaultHeaderLightGradientStyle);

    public static List<string> ParseDocumentEmails(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw)) return [];
        try
        {
            var parsed = JsonSerializer.Deserialize<List<string>>(raw);
            return parsed?.Where(e => !string.IsNullOrWhiteSpace(e)).Select(e => e.Trim()).ToList() ?? [];
        }
        catch { return []; }
    }

    public static (List<string>? Emails, string? Error) NormalizeDocumentEmails(List<string>? emails)
    {
        if (emails is null) return (null, "Invalid email list");
        var normalized = new List<string>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var item in emails)
        {
            var email = (item ?? "").Trim();
            if (email.Length == 0) continue;
            if (seen.Contains(email)) continue;
            if (!ValidateEmailAddress(email))
                return (null, $"Invalid email address: {email}");
            seen.Add(email);
            normalized.Add(email);
        }
        if (normalized.Count > PortalConstants.DocumentEmailMax)
            return (null, $"At most {PortalConstants.DocumentEmailMax} recipients allowed");
        return (normalized, null);
    }

    public static List<EmailSubjectPartDto> DefaultEmailSubjectParts() =>
        PortalConstants.EmailSubjectPartIds.Select(id => new EmailSubjectPartDto(id, true)).ToList();

    public static List<EmailSubjectPartDto> DefaultPdfAttachmentNameParts() =>
        PortalConstants.EmailSubjectPartIds.Select(id => new EmailSubjectPartDto(id, id == "shipment_no")).ToList();

    public static List<EmailSubjectPartDto> ReadEmailSubjectParts(PortalSettings? row)
    {
        if (row is null || string.IsNullOrWhiteSpace(row.EmailSubjectParts))
            return DefaultEmailSubjectParts();
        try
        {
            var parsed = JsonSerializer.Deserialize<List<EmailSubjectPartDto>>(row.EmailSubjectParts);
            var (normalized, error) = NormalizeEmailSubjectParts(parsed);
            return error is null ? normalized! : DefaultEmailSubjectParts();
        }
        catch { return DefaultEmailSubjectParts(); }
    }

    public static List<EmailSubjectPartDto> ReadPdfAttachmentNameParts(PortalSettings? row)
    {
        if (row is null || string.IsNullOrWhiteSpace(row.PdfAttachmentNameParts))
            return DefaultPdfAttachmentNameParts();
        try
        {
            var parsed = JsonSerializer.Deserialize<List<EmailSubjectPartDto>>(row.PdfAttachmentNameParts);
            var (normalized, error) = NormalizeEmailSubjectParts(parsed);
            return error is null ? normalized! : DefaultPdfAttachmentNameParts();
        }
        catch { return DefaultPdfAttachmentNameParts(); }
    }

    public static (List<EmailSubjectPartDto>? Parts, string? Error) NormalizeEmailSubjectParts(List<EmailSubjectPartDto>? data)
    {
        if (data is null) return (null, "Invalid email subject parts");
        if (data.Count != PortalConstants.EmailSubjectPartIds.Length)
            return (null, "Email subject must include exactly three parts");

        var seen = new HashSet<string>();
        var normalized = new List<EmailSubjectPartDto>();
        foreach (var item in data)
        {
            if (!PortalConstants.EmailSubjectPartIds.Contains(item.Id))
                return (null, "Invalid email subject part");
            if (!seen.Add(item.Id))
                return (null, "Duplicate email subject part");
            normalized.Add(new EmailSubjectPartDto(item.Id, item.Enabled));
        }
        if (seen.Count != PortalConstants.EmailSubjectPartIds.Length)
            return (null, "Email subject must include all three parts");
        if (!normalized.Any(p => p.Enabled))
            return (null, "At least one email subject part must be enabled");
        return (normalized, null);
    }

    public static (string? Subject, string? Error) BuildEmailSubject(
        IReadOnlyList<EmailSubjectPartDto> parts,
        string shipmentNo,
        string platformNo,
        string customText,
        IEnumerable<string>? excludePartIds = null)
    {
        var exclude = new HashSet<string>(excludePartIds ?? []);
        var values = new Dictionary<string, string>
        {
            ["shipment_no"] = shipmentNo.Trim(),
            ["platform_no"] = platformNo.Trim(),
            ["custom"] = customText.Trim()
        };
        var segments = parts
            .Where(p => p.Enabled && !exclude.Contains(p.Id) && values.TryGetValue(p.Id, out var v) && v.Length > 0)
            .Select(p => values[p.Id])
            .ToList();
        if (segments.Count == 0)
            return (null, "Email subject has no enabled parts with values");
        var subject = string.Join(" - ", segments);
        return subject.Length > 500 ? (null, "Email subject is too long") : (subject, null);
    }

    public static string BuildDocumentPdfFilename(
        IReadOnlyList<EmailSubjectPartDto> parts,
        string shipmentNo,
        string platformNo,
        string customText)
    {
        var (stem, _) = BuildEmailSubject(parts, shipmentNo, platformNo, customText);
        if (string.IsNullOrEmpty(stem)) return "document.pdf";
        stem = InvalidFilenameChars.Replace(stem, "-").TrimEnd('.', ' ');
        if (stem.Length > 200) stem = stem[..200].TrimEnd('.', ' ');
        return (string.IsNullOrEmpty(stem) ? "document" : stem) + ".pdf";
    }

    public static string NormalizePhoneDigits(string? value, string countryCode)
    {
        var digits = Regex.Replace(value ?? "", @"\D+", "");
        if (digits.Length == 0) throw new ArgumentException("Phone number is required");
        countryCode = Regex.Replace(countryCode, @"\D+", "");
        if (countryCode.Length > 0 && !digits.StartsWith(countryCode) && digits.Length <= 8)
            digits = countryCode + digits;
        if (digits.Length < 8 || digits.Length > 15)
            throw new ArgumentException("Phone number must contain 8 to 15 digits");
        return digits;
    }

    [GeneratedRegex(@"^[^@\s]+@[^@\s]+\.[^@\s]+$")]
    private static partial Regex MyRegex();

    [GeneratedRegex(@"^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$")]
    private static partial Regex MyRegex1();

    [GeneratedRegex(@"[\\/:*?""<>|]")]
    private static partial Regex MyRegex2();
}

public static class UserMapper
{
    public static UserDto ToDto(
        User user,
        IReadOnlyList<AssignedPlatformDto> platforms,
        IReadOnlyList<string> roles,
        string roleDisplayName,
        string loginMethod,
        bool canHavePlatform,
        bool isSuperadmin,
        IReadOnlyDictionary<string, FeatureAccessDto> permissions) =>
        new(
            user.Id,
            user.Username,
            string.IsNullOrWhiteSpace(user.DisplayName) ? user.Username : user.DisplayName.Trim(),
            (user.PhoneNumber ?? "").Trim(),
            user.Role,
            roles,
            platforms,
            user.CreatedAt,
            roleDisplayName,
            loginMethod,
            canHavePlatform,
            isSuperadmin,
            permissions);
}

public static class UiFlagsMapper
{
    public static UiFlagsDto From(AppOptions app) =>
        new(
            app.EffectiveShowTestModeIndicator,
            app.EffectiveAllowDocumentFileUpload,
            app.EffectiveShowMailtrapProvider);

    public static PortalSettingsResponse ToResponse(PortalSettingsDto settings, AppOptions app) =>
        new(
            settings,
            app.EffectiveShowTestModeIndicator ? true : null,
            From(app));
}

public static class PortalMapper
{
    public static PortalSettingsDto ToPublicDto(PortalSettings row, AppOptions app) =>
        new(
            row.CompanyName,
            row.CompanyTagline,
            PortalLogo.PublicPath(row.LogoPath, row.UpdatedAt),
            row.UpdatedAt,
            PortalValidation.NormalizeLightGradientColor(row.UploadLightGradientColor),
            PortalValidation.ResolveUploadLightGradientStyle(row),
            OtpTtlSeconds: row.OtpTtlSeconds,
            OtpCooldownSeconds: row.OtpCooldownSeconds,
            OtpLength: row.OtpLength,
            SmsDefaultCountryCode: app.SmsDefaultCountryCode,
            TestMode: app.EffectiveShowTestModeIndicator ? true : null,
            HeaderLightGradientColor: PortalValidation.NormalizeLightGradientColor(row.HeaderLightGradientColor),
            HeaderLightGradientStyle: PortalValidation.ResolveHeaderLightGradientStyle(row));

    public static PortalSettingsDto ToAdminDto(PortalSettings row, AppOptions app)
    {
        var emails = PortalValidation.ParseDocumentEmails(row.DocumentEmails);
        var emailConfigured = GetEmailConfigStatus(row, emails).Configured;
        var otpConfigured = GetOtpConfigStatus(row).Configured;
        var smsAlertEmails = PortalValidation.ParseDocumentEmails(row.SmsAlertEmails);
        return new PortalSettingsDto(
            row.CompanyName,
            row.CompanyTagline,
            PortalLogo.PublicPath(row.LogoPath, row.UpdatedAt),
            row.UpdatedAt,
            PortalValidation.NormalizeLightGradientColor(row.UploadLightGradientColor),
            PortalValidation.ResolveUploadLightGradientStyle(row),
            emails,
            emailConfigured,
            row.SmtpProvider,
            row.SmtpServer,
            row.SmtpPort,
            row.SmtpUsername,
            row.SmtpEnableSsl,
            row.EmailFrom,
            string.IsNullOrWhiteSpace(row.EmailSubject) ? PortalConstants.DefaultEmailSubject : row.EmailSubject,
            PortalValidation.ReadEmailSubjectParts(row),
            PortalValidation.ReadPdfAttachmentNameParts(row),
            row.PdfAttachmentCustomText ?? "",
            string.IsNullOrWhiteSpace(row.EmailBody) ? PortalConstants.DefaultEmailBody : row.EmailBody,
            !string.IsNullOrEmpty(row.SmtpPassword),
            row.StorePdfsOnServer,
            emailConfigured,
            row.SmsProvider,
            row.SmsApiUrl,
            row.SmsUserId,
            row.SmsHeader,
            row.SmsLang,
            row.SmsApiSender,
            row.OtpTtlSeconds,
            row.OtpCooldownSeconds,
            row.OtpLength,
            !string.IsNullOrEmpty(row.SmsPassword),
            !string.IsNullOrEmpty(row.SmsApiToken),
            otpConfigured,
            app.SmsDefaultCountryCode,
            app.EffectiveShowTestModeIndicator ? true : null,
            smsAlertEmails,
            row.SmsAlertFailureThreshold,
            row.SmsAlertCooldownMinutes,
            PortalValidation.NormalizeLightGradientColor(row.HeaderLightGradientColor),
            PortalValidation.ResolveHeaderLightGradientStyle(row));
    }

    public static (bool Configured, List<string> Issues) GetEmailConfigStatus(PortalSettings row, List<string> recipients)
    {
        var issues = new List<string>();
        if (recipients.Count == 0) issues.Add("recipients");
        if (string.IsNullOrWhiteSpace(row.SmtpServer)) issues.Add("smtp_server");
        if (row.SmtpPort is < 1 or > 65535) issues.Add("smtp_port");
        if (string.IsNullOrWhiteSpace(row.SmtpUsername)) issues.Add("smtp_username");
        if (string.IsNullOrWhiteSpace(row.SmtpPassword)) issues.Add("smtp_password");
        if (string.IsNullOrWhiteSpace(row.EmailFrom)) issues.Add("email_from");
        else if (!PortalValidation.ValidateEmailAddress(row.EmailFrom)) issues.Add("email_from");
        return (issues.Count == 0, issues);
    }

    public static (bool Configured, List<string> Issues) GetOtpConfigStatus(PortalSettings row)
    {
        var issues = new List<string>();
        if (string.IsNullOrWhiteSpace(row.SmsApiUrl)) issues.Add("sms_api_url");
        if (row.SmsProvider == "ismart")
        {
            if (string.IsNullOrWhiteSpace(row.SmsUserId)) issues.Add("sms_user_id");
            if (string.IsNullOrWhiteSpace(row.SmsPassword)) issues.Add("sms_password");
            if (string.IsNullOrWhiteSpace(row.SmsHeader)) issues.Add("sms_header");
        }
        return (issues.Count == 0, issues);
    }
}

/// <summary>
/// The company logo. An uploaded logo is stored as uploads/portal-logo.{ext} and served at
/// /branding/logo on every hostname, so the supervisor sites can show it too.
/// </summary>
public static class PortalLogo
{
    public const string UploadsPrefix = "/data/uploads/" + PortalConstants.PortalLogoFileStem;

    public static bool IsCustom(string? logoPath) =>
        !string.IsNullOrWhiteSpace(logoPath) &&
        (logoPath.StartsWith(UploadsPrefix, StringComparison.OrdinalIgnoreCase) ||
         logoPath.StartsWith(PortalConstants.BrandingLogoUrl, StringComparison.OrdinalIgnoreCase));

    /// <summary>The address pages use: /branding/logo?v=… for an uploaded logo, else the built-in one.</summary>
    public static string PublicPath(string? logoPath, string? updatedAt)
    {
        if (!IsCustom(logoPath)) return PortalConstants.DefaultLogoPath;
        var version = string.IsNullOrWhiteSpace(updatedAt) ? "1" : new string(updatedAt.Where(char.IsDigit).ToArray());
        return $"{PortalConstants.BrandingLogoUrl}?v={version}";
    }

    /// <summary>The tab icon: the built-in rounded icon, or the uploaded logo itself.</summary>
    public static string IconPath(string publicLogoPath) =>
        publicLogoPath.StartsWith(PortalConstants.BrandingLogoUrl, StringComparison.OrdinalIgnoreCase)
            ? publicLogoPath
            : PortalConstants.DefaultIconPath;

    /// <summary>The stored file name (portal-logo.png etc.) of an uploaded logo, or null.</summary>
    public static string? StoredFileName(string? logoPath)
    {
        if (string.IsNullOrWhiteSpace(logoPath) || !logoPath.StartsWith(UploadsPrefix, StringComparison.OrdinalIgnoreCase))
            return null;
        var name = logoPath["/data/uploads/".Length..].Split('?')[0];
        return name.Contains('/') || name.Contains("..") ? null : name;
    }

    public static string ContentType(string fileName) => Path.GetExtension(fileName).ToLowerInvariant() switch
    {
        ".jpg" or ".jpeg" => "image/jpeg",
        ".webp" => "image/webp",
        ".gif" => "image/gif",
        ".svg" => "image/svg+xml",
        _ => "image/png"
    };
}
