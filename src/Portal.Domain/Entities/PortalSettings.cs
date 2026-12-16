using Portal.Domain.Constants;

namespace Portal.Domain.Entities;

public class PortalSettings
{
    public int Id { get; set; } = 1;
    public string CompanyName { get; set; } = PortalConstants.DefaultCompanyName;
    public string CompanyTagline { get; set; } = PortalConstants.DefaultCompanyTagline;
    /// <summary>The uploaded logo itself, so BoL and Daily Sales can serve it from their copy of the settings.</summary>
    public byte[]? LogoContent { get; set; }
    public string? LogoContentType { get; set; }
    public string LogoPath { get; set; } = PortalConstants.DefaultLogoPath;
    public required string UpdatedAt { get; set; }
    public string DocumentEmails { get; set; } = "[]";
    public string? UploadLightGradientColor { get; set; }
    public string UploadLightGradientStyle { get; set; } = PortalConstants.DefaultLightGradientStyle;
    public string? HeaderLightGradientColor { get; set; }
    public string HeaderLightGradientStyle { get; set; } = PortalConstants.DefaultHeaderLightGradientStyle;
    public bool EmailEnabled { get; set; }
    public string SmtpProvider { get; set; } = "outlook";
    public string SmtpServer { get; set; } = "";
    public int SmtpPort { get; set; } = 587;
    public string SmtpUsername { get; set; } = "";
    public string SmtpPassword { get; set; } = "";
    public bool SmtpEnableSsl { get; set; } = true;
    public string EmailFrom { get; set; } = "";
    public string EmailSubject { get; set; } = "Bill of Lading Submitted";
    public string EmailSubjectParts { get; set; } = "";
    public string PdfAttachmentNameParts { get; set; } = "";
    public string PdfAttachmentCustomText { get; set; } = "";
    public string EmailBody { get; set; } = "";
    public bool StorePdfsOnServer { get; set; }
    public string SmsProvider { get; set; } = "ismart";
    public string SmsApiUrl { get; set; } = "";
    public string SmsUserId { get; set; } = "";
    public string SmsPassword { get; set; } = "";
    public string SmsHeader { get; set; } = "";
    public int SmsLang { get; set; }
    public string SmsApiToken { get; set; } = "";
    public string SmsApiSender { get; set; } = "";
    public string SmsAlertEmails { get; set; } = "[]";
    public int SmsAlertFailureThreshold { get; set; } = PortalConstants.DefaultSmsAlertFailureThreshold;
    public int SmsAlertCooldownMinutes { get; set; } = PortalConstants.DefaultSmsAlertCooldownMinutes;
    public int OtpTtlSeconds { get; set; } = PortalConstants.DefaultOtpTtlSeconds;
    public int OtpCooldownSeconds { get; set; } = PortalConstants.DefaultOtpCooldownSeconds;
    public int OtpLength { get; set; } = PortalConstants.DefaultOtpLength;
}
