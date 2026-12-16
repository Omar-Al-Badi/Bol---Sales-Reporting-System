namespace Portal.Domain.Constants;

public static class PortalConstants
{
    public const string SessionCookieName = "portal_session";
    public const int SessionTtlSeconds = 60 * 60 * 24 * 7;
    public const int Pbkdf2Iterations = 120_000;
    public const int LogoMaxBytes = 2 * 1024 * 1024;
    public const int DocumentMaxBytes = 10 * 1024 * 1024;
    public const int ShipmentNoMaxLength = 50;
    public const int DocumentEmailMax = 20;
    public const int DefaultOtpTtlSeconds = 60;
    public const int OtpTtlMinSeconds = 15;
    public const int OtpTtlMaxSeconds = 300;
    public const int DefaultOtpCooldownSeconds = 60;
    public const int OtpCooldownMinSeconds = 15;
    public const int OtpCooldownMaxSeconds = 300;
    public const int DefaultOtpLength = 6;
    public const int OtpLengthMin = 6;
    public const int OtpLengthMax = 8;
    public const int OtpMaxFailedAttempts = 5;
    public const int OtpLockoutMinutes = 15;
    public const string OtpLockedError = "Too many wrong codes. Please wait 15 minutes and try again.";
    public const int OtpSendTimeoutSeconds = 25;
    public const string OtpNotConfiguredError = "There was an issue with sending the OTP, please contact the admin!";
    public const string OtpSendFailedError = "There was an issue with sending the OTP, please try again later!";
    public const int DefaultSmsAlertFailureThreshold = 3;
    public const int SmsAlertFailureThresholdMin = 1;
    public const int SmsAlertFailureThresholdMax = 10;
    public const int DefaultSmsAlertCooldownMinutes = 5;
    public const int SmsAlertCooldownMinMinutes = 1;
    public const int SmsAlertCooldownMaxMinutes = 120;
    public const string SuperadminRole = "superadmin";
    public const string AdminRole = "admin";
    public const string OperatorRole = "operator";
    public const string SuperadminDisplayName = "Super Admin";
    public const string AdminDisplayName = "Admin";
    public const string OperatorDisplayName = "Supervisor";
    public const string DefaultCompanyName = "al Maha Petroleum Products Marketing Company";
    public const string DefaultCompanyTagline = "With you everywhere";
    public const string DefaultEmailSubject = "Bill of Lading Submitted";
    public const string DefaultLogoPath = "/AlMaha-logo.png";
    /// <summary>Tab icon used while the built-in logo is in use; a custom logo is its own icon.</summary>
    public const string DefaultIconPath = "/almaha-logo-icon.png";
    /// <summary>Where the uploaded logo is served on every host (admin, BoL supervisor, Daily Sales supervisor).</summary>
    public const string BrandingLogoUrl = "/branding/logo";
    public const string PortalLogoFileStem = "portal-logo";
    public const string DefaultLightGradientColor = "#EE2E24";
    /// <summary>Supervisor body gradient: the background of every page (admin, BoL and Daily Sales).</summary>
    public const string DefaultLightGradientStyle = "soft";
    /// <summary>Supervisor header gradient: the header of every page (admin, BoL and Daily Sales).</summary>
    public const string DefaultHeaderLightGradientStyle = "flat";
    public static readonly string[] LightGradientStyles = ["soft", "vivid", "intense", "flat"];
    public const string OperatorTestOtp = "000000";
    public const string DocumentEmailSendError = "Unable to send bill notification email.";
    public const string DocumentEmailNotConfiguredError = "Email is not configured";

    public static readonly string[] PasswordLoginRoles = [SuperadminRole, AdminRole];
    public static readonly string[] ManageableRoles = [SuperadminRole, OperatorRole, AdminRole];
    public static readonly string[] AdminStaffRoles = [SuperadminRole, AdminRole];
    public static readonly string[] SystemRoleSlugs = [SuperadminRole, AdminRole, OperatorRole];
    public static readonly string[] SmtpProviders = ["mailtrap", "outlook"];
    public static readonly string[] SmsProviders = ["ismart", "genericjson"];
    public static readonly string[] DefaultSeedProducts = ["91", "95", "98", "Vita", "Diesel"];
    public static readonly string[] EmailSubjectPartIds = ["shipment_no", "platform_no", "custom"];

    public const string DefaultEmailBody =
        "Dear Fuel Operations Team,\n\n" +
        "Please review the attached Bill of Lading.\n\n" +
        "Best regards,\n" +
        "IT Developer's Team";

    public const string TestEmailPdfFilename = "test-document.pdf";

    public static readonly byte[] TestEmailPdfBytes =
        "%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/MediaBox[0 0 3 3]>>endobj\nxref\n0 4\n0000000000 65535 f\n0000000009 00000 n\n0000000052 00000 n\n0000000101 00000 n\ntrailer<</Size 4/Root 1 0 R>>\nstartxref\n149\n%%EOF\n"u8.ToArray();
}
