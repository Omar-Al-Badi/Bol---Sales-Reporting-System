using System.Net.Http.Headers;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Portal.Application.Options;
using Microsoft.Extensions.Http;
using Microsoft.Extensions.Options;

namespace Portal.Infrastructure.Integrations;

public interface ISmsService
{
    Task<SmsSendResult> SendSmsAsync(SmsSettings settings, string phoneNumber, string message, CancellationToken ct = default);
    Task<SmsSendResult> SendOtpSmsAsync(SmsSettings settings, string phoneNumber, string code, CancellationToken ct = default);
    string DetectProvider(string? url, string? explicitProvider);
}

public readonly record struct SmsSendResult(bool Ok, string? Error, bool TimedOut)
{
    public static SmsSendResult Success() => new(true, null, false);
    public static SmsSendResult Failed(string error) => new(false, error, false);
    public static SmsSendResult Timeout(string error) => new(false, error, true);
}

public record SmsSettings(
    string SmsProvider,
    string SmsApiUrl,
    string SmsUserId,
    string SmsPassword,
    string SmsHeader,
    int SmsLang,
    string SmsApiToken,
    string SmsApiSender);

public sealed class SmsService(IHttpClientFactory httpClientFactory, IOptions<AppOptions> appOptions) : ISmsService
{
    private static readonly Dictionary<string, string> ISmartErrorCodes = new()
    {
        ["18"] = "User not registered for HTTP API",
        ["19"] = "Registered sender header missing",
        ["20"] = "Server IP not whitelisted",
    };

    public string DetectProvider(string? url, string? explicitProvider)
    {
        if (!string.IsNullOrWhiteSpace(explicitProvider))
        {
            var p = explicitProvider.Trim().ToLowerInvariant();
            if (p is "ismart" or "genericjson") return p;
            throw new ArgumentException($"Invalid provider {explicitProvider}. Use ismart or genericjson.");
        }
        if (url?.Contains("ismartsms.net", StringComparison.OrdinalIgnoreCase) == true)
            return "ismart";
        return "genericjson";
    }

    public Task<SmsSendResult> SendOtpSmsAsync(SmsSettings settings, string phoneNumber, string code, CancellationToken ct = default) =>
        SendSmsAsync(settings, phoneNumber, $"Your OTP is: {code}", ct);

    public async Task<SmsSendResult> SendSmsAsync(SmsSettings settings, string phoneNumber, string message, CancellationToken ct = default)
    {
        var provider = (settings.SmsProvider ?? "genericjson").Trim().ToLowerInvariant();
        return provider == "ismart"
            ? await SendIsmartAsync(settings, phoneNumber, message, ct)
            : await SendGenericJsonAsync(settings, phoneNumber, message, ct);
    }

    private async Task<SmsSendResult> SendIsmartAsync(SmsSettings settings, string phoneNumber, string message, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(settings.SmsApiUrl)) return SmsSendResult.Failed("SMS API URL is not configured");
        if (string.IsNullOrWhiteSpace(settings.SmsUserId) || string.IsNullOrEmpty(settings.SmsPassword))
            return SmsSendResult.Failed("iSmart credentials are not configured");
        if (string.IsNullOrWhiteSpace(settings.SmsHeader))
            return SmsSendResult.Failed("iSmart sender header is not configured");

        var mobile = NormalizePhoneDigits(phoneNumber);
        var tz = TimeZoneInfo.FindSystemTimeZoneById(GetTimezoneId());
        var pushDateTime = TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz).ToString("MM/dd/yyyy HH:mm:ss");
        var payload = new Dictionary<string, string>
        {
            ["UserId"] = settings.SmsUserId,
            ["Password"] = settings.SmsPassword,
            ["MobileNo"] = mobile,
            ["Message"] = message,
            ["PushDateTime"] = pushDateTime,
            ["Lang"] = settings.SmsLang.ToString(),
            ["Header"] = settings.SmsHeader,
            ["referenceIds"] = Random.Shared.Next(100000, 999999).ToString()
        };

        var client = httpClientFactory.CreateClient("sms");
        using var content = new FormUrlEncodedContent(payload);
        try
        {
            using var response = await client.PostAsync(settings.SmsApiUrl, content, ct);
            var raw = (await response.Content.ReadAsStringAsync(ct)).Trim();
            if (!response.IsSuccessStatusCode)
                return SmsSendResult.Failed(FormatIsmartError(raw.Length > 0 ? raw : $"HTTP {(int)response.StatusCode}"));
            return raw == "1" ? SmsSendResult.Success() : SmsSendResult.Failed(FormatIsmartError(raw));
        }
        catch (OperationCanceledException ex)
        {
            return SmsSendResult.Timeout($"SMS provider timed out: {ex.Message}");
        }
        catch (Exception ex)
        {
            return SmsSendResult.Failed($"Could not reach SMS provider: {ex.Message}");
        }
    }

    private async Task<SmsSendResult> SendGenericJsonAsync(SmsSettings settings, string phoneNumber, string message, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(settings.SmsApiUrl)) return SmsSendResult.Failed("SMS API URL is not configured");

        var payload = new Dictionary<string, string>
        {
            ["to"] = $"+{NormalizePhoneDigits(phoneNumber)}",
            ["message"] = message
        };
        if (!string.IsNullOrWhiteSpace(settings.SmsApiSender))
            payload["sender"] = settings.SmsApiSender;

        var client = httpClientFactory.CreateClient("sms");
        using var request = new HttpRequestMessage(HttpMethod.Post, settings.SmsApiUrl)
        {
            Content = new StringContent(JsonSerializer.Serialize(payload), Encoding.UTF8, "application/json")
        };
        if (!string.IsNullOrWhiteSpace(settings.SmsApiToken))
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", settings.SmsApiToken);

        try
        {
            using var response = await client.SendAsync(request, ct);
            return response.IsSuccessStatusCode
                ? SmsSendResult.Success()
                : SmsSendResult.Failed($"SMS provider returned HTTP {(int)response.StatusCode}");
        }
        catch (OperationCanceledException ex)
        {
            return SmsSendResult.Timeout($"SMS provider timed out: {ex.Message}");
        }
        catch (Exception ex)
        {
            return SmsSendResult.Failed($"Could not reach SMS provider: {ex.Message}");
        }
    }

    private string NormalizePhoneDigits(string value)
    {
        var countryCode = Regex.Replace(appOptions.Value.SmsDefaultCountryCode, @"\D+", "");
        var digits = Regex.Replace(value, @"\D+", "");
        if (digits.Length == 0) throw new ArgumentException("Phone number is required");
        if (countryCode.Length > 0 && !digits.StartsWith(countryCode) && digits.Length <= 8)
            digits = countryCode + digits;
        if (digits.Length is < 8 or > 15)
            throw new ArgumentException("Phone number must contain 8 to 15 digits");
        return digits;
    }

    private string GetTimezoneId()
    {
        var name = appOptions.Value.AppTimezone.Trim();
        try { return TimeZoneInfo.FindSystemTimeZoneById(name).Id; }
        catch
        {
            try { return TimeZoneInfo.FindSystemTimeZoneById("Asia/Muscat").Id; }
            catch { return "UTC"; }
        }
    }

    private static string FormatIsmartError(string raw)
    {
        var code = raw.Trim();
        if (ISmartErrorCodes.TryGetValue(code, out var msg))
            return $"iSmart error {code}: {msg}";
        if (code.All(char.IsDigit)) return $"iSmart error {code}";
        return code.Length > 0 ? $"iSmart error: {code}" : "iSmart SMS request failed";
    }
}

public interface IEmailService
{
    Task<(bool Ok, string? Error)> SendDocumentNotificationAsync(
        PortalEmailSettings settings,
        IReadOnlyList<string> recipients,
        string subject,
        string body,
        byte[] attachment,
        string attachmentName,
        CancellationToken ct = default);
    Task<(bool Ok, string? Error)> SendTextNotificationAsync(
        PortalEmailSettings settings,
        IReadOnlyList<string> recipients,
        string subject,
        string body,
        CancellationToken ct = default);
}

public record PortalEmailSettings(
    string SmtpServer,
    int SmtpPort,
    string SmtpUsername,
    string SmtpPassword,
    bool SmtpEnableSsl,
    string EmailFrom);

public sealed class EmailService : IEmailService
{
    private static string FormatSmtpError(PortalEmailSettings settings, string message)
    {
        var isOffice365 = settings.SmtpServer.Contains("office365", StringComparison.OrdinalIgnoreCase) ||
                          settings.SmtpServer.Contains("outlook", StringComparison.OrdinalIgnoreCase);
        if (!isOffice365)
            return message;

        if (message.Contains("535", StringComparison.OrdinalIgnoreCase) ||
            message.Contains("authentication", StringComparison.OrdinalIgnoreCase) ||
            message.Contains("authenticate", StringComparison.OrdinalIgnoreCase))
        {
            return "SMTP authentication failed for Outlook/Office 365. Re-enter the mailbox password after switching providers. " +
                   "If MFA is enabled, use an app password. Ask your Microsoft 365 admin to confirm SMTP AUTH is enabled for this mailbox.";
        }

        return message;
    }

    public async Task<(bool Ok, string? Error)> SendDocumentNotificationAsync(
        PortalEmailSettings settings,
        IReadOnlyList<string> recipients,
        string subject,
        string body,
        byte[] attachment,
        string attachmentName,
        CancellationToken ct = default)
    {
        try
        {
            using var message = new MimeKit.MimeMessage();
            message.From.Add(MimeKit.MailboxAddress.Parse(settings.EmailFrom));
            foreach (var r in recipients)
                message.To.Add(MimeKit.MailboxAddress.Parse(r));
            message.Subject = subject;

            var builder = new MimeKit.BodyBuilder { TextBody = body };
            builder.Attachments.Add(attachmentName, attachment, new MimeKit.ContentType("application", "pdf"));
            message.Body = builder.ToMessageBody();

            using var client = new MailKit.Net.Smtp.SmtpClient();
            await client.ConnectAsync(settings.SmtpServer, settings.SmtpPort,
                settings.SmtpEnableSsl ? MailKit.Security.SecureSocketOptions.StartTls : MailKit.Security.SecureSocketOptions.Auto, ct);
            await client.AuthenticateAsync(settings.SmtpUsername, settings.SmtpPassword, ct);
            await client.SendAsync(message, ct);
            await client.DisconnectAsync(true, ct);
            return (true, null);
        }
        catch (Exception ex)
        {
            return (false, FormatSmtpError(settings, ex.Message));
        }
    }

    public async Task<(bool Ok, string? Error)> SendTextNotificationAsync(
        PortalEmailSettings settings,
        IReadOnlyList<string> recipients,
        string subject,
        string body,
        CancellationToken ct = default)
    {
        try
        {
            using var message = new MimeKit.MimeMessage();
            message.From.Add(MimeKit.MailboxAddress.Parse(settings.EmailFrom));
            foreach (var r in recipients)
                message.To.Add(MimeKit.MailboxAddress.Parse(r));
            message.Subject = subject;
            message.Body = new MimeKit.BodyBuilder { TextBody = body }.ToMessageBody();

            using var client = new MailKit.Net.Smtp.SmtpClient();
            await client.ConnectAsync(settings.SmtpServer, settings.SmtpPort,
                settings.SmtpEnableSsl ? MailKit.Security.SecureSocketOptions.StartTls : MailKit.Security.SecureSocketOptions.Auto, ct);
            await client.AuthenticateAsync(settings.SmtpUsername, settings.SmtpPassword, ct);
            await client.SendAsync(message, ct);
            await client.DisconnectAsync(true, ct);
            return (true, null);
        }
        catch (Exception ex)
        {
            return (false, FormatSmtpError(settings, ex.Message));
        }
    }
}

public interface IFileStorageService
{
    Task<string> SavePortalLogoAsync(Stream content, string extension, CancellationToken ct = default);
    Task<(string StoredName, string FullPath)> SaveDocumentPdfAsync(string directory, string baseFilename, byte[] content, CancellationToken ct = default);
    Task<(string RelativePath, string FullPath)> SaveDocumentOriginalAsync(string documentsDirectory, string baseFilename, byte[] content, CancellationToken ct = default);
    bool IsValidPortalLogoPath(string logoPath, string webRoot);
}

public sealed class FileStorageService(IOptions<DataStorageOptions> storageOptions) : IFileStorageService
{
    public async Task<string> SavePortalLogoAsync(Stream content, string extension, CancellationToken ct = default)
    {
        var ext = extension.Equals(".jpeg", StringComparison.OrdinalIgnoreCase) ? ".jpg" : extension;
        var storedName = "portal-logo" + ext;
        var dir = storageOptions.Value.UploadsPath;
        Directory.CreateDirectory(dir);
        var path = Path.Combine(dir, storedName);
        await using var fs = File.Create(path);
        await content.CopyToAsync(fs, ct);
        return "/data/uploads/" + storedName;
    }

    public async Task<(string StoredName, string FullPath)> SaveDocumentPdfAsync(string directory, string baseFilename, byte[] content, CancellationToken ct = default)
    {
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, baseFilename);
        if (!File.Exists(path))
        {
            await File.WriteAllBytesAsync(path, content, ct);
            return (baseFilename, path);
        }
        var stem = Path.GetFileNameWithoutExtension(baseFilename);
        var ext = Path.GetExtension(baseFilename);
        var timestamp = DateTime.UtcNow.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'").Replace(":", "-");
        var storedName = $"{stem} {timestamp}{ext}";
        var storedPath = Path.Combine(directory, storedName);
        await File.WriteAllBytesAsync(storedPath, content, ct);
        return (storedName, storedPath);
    }

    public async Task<(string RelativePath, string FullPath)> SaveDocumentOriginalAsync(
        string documentsDirectory, string baseFilename, byte[] content, CancellationToken ct = default)
    {
        var originalsDir = Path.Combine(documentsDirectory, "originals");
        Directory.CreateDirectory(originalsDir);
        var path = Path.Combine(originalsDir, baseFilename);
        await File.WriteAllBytesAsync(path, content, ct);
        return ("originals/" + baseFilename, path);
    }

    public bool IsValidPortalLogoPath(string logoPath, string webRoot)
    {
        if (string.IsNullOrEmpty(logoPath) || !logoPath.StartsWith('/') || logoPath.Contains(".."))
            return false;
        var full = Path.Combine(webRoot, logoPath.TrimStart('/').Replace('/', Path.DirectorySeparatorChar));
        return File.Exists(full);
    }

}
