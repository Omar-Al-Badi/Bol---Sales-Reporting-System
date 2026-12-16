namespace Portal.Application.Options;

public class AppOptions
{
    public const string SectionName = "App";

    public string DeploymentMode { get; set; } = "prod";
    public string? SecretKey { get; set; }
    public string SetupToken { get; set; } = "";
    public string? SuperadminUsername { get; set; }
    public string? SuperadminPassword { get; set; }
    public string? AdminUsername { get; set; }
    public string? AdminPassword { get; set; }
    public string? SeedProducts { get; set; }
    public string? DocumentRecipientEmail { get; set; }
    public bool AllowOtpBypass { get; set; } = true;
    public bool? ShowTestModeIndicator { get; set; }
    public bool? AllowDocumentFileUpload { get; set; }
    public bool? ShowMailtrapProvider { get; set; }
    public bool AllowUploadSuccessOnEmailFailure { get; set; }
    public int OtpLength { get; set; } = 6;
    public string SmsDefaultCountryCode { get; set; } = "968";
    public string AppTimezone { get; set; } = "Asia/Muscat";
    public string? DefaultLightGradientColor { get; set; }

    public bool IsDevMode => string.Equals(DeploymentMode, "dev", StringComparison.OrdinalIgnoreCase);

    public bool EffectiveShowTestModeIndicator => ShowTestModeIndicator ?? IsDevMode;
    public bool EffectiveAllowDocumentFileUpload => AllowDocumentFileUpload ?? IsDevMode;
    public bool EffectiveShowMailtrapProvider => ShowMailtrapProvider ?? IsDevMode;

    public (string Username, string Password)? SuperadminCredentials()
    {
        var username = (SuperadminUsername ?? AdminUsername ?? "").Trim();
        var password = SuperadminPassword ?? AdminPassword ?? "";
        if (string.IsNullOrEmpty(username) || string.IsNullOrEmpty(password))
            return null;
        return (username, password);
    }
}

public static class DatabaseProviders
{
    public const string Sqlite = "Sqlite";
    public const string SqlServer = "SqlServer";
    public const string MySql = "MySql";
    public const string Postgres = "Postgres";
}

public class DatabaseOptions
{
    public const string SectionName = "Database";

    public string Provider { get; set; } = DatabaseProviders.Sqlite;
    public bool IsExternal { get; set; }
    public bool RecreateOnStartup { get; set; }
    public bool CreateOnStartup { get; set; } = true;
    public string? ConnectionString { get; set; }
    public string DataDirectory { get; set; } = "data";
    /// <summary>SQLite file name before the _dev suffix: admin, bol or sales.</summary>
    public string SqliteName { get; set; } = "portal";
    public ExternalDatabaseSettings External { get; set; } = new();
    public SqlServerDatabaseSettings SqlServer { get; set; } = new();
    public MySqlDatabaseSettings MySql { get; set; } = new();
    public PostgresDatabaseSettings Postgres { get; set; } = new();
}

public class ExternalDatabaseSettings
{
    public string Host { get; set; } = "";
    public string Port { get; set; } = "";
    public string Database { get; set; } = "";
    public string User { get; set; } = "";
    public string Password { get; set; } = "";
    public string SslMode { get; set; } = "";
    public bool Encrypt { get; set; } = true;
    public bool TrustServerCertificate { get; set; }
}

public class SqlServerDatabaseSettings
{
    public string Host { get; set; } = "localhost";
    public int Port { get; set; } = 1433;
    public string Database { get; set; } = "Portal";
    public string User { get; set; } = "sa";
    public string Password { get; set; } = "";
    public bool TrustServerCertificate { get; set; } = true;
}

public class MySqlDatabaseSettings
{
    public string Host { get; set; } = "localhost";
    public int Port { get; set; } = 3306;
    public string Database { get; set; } = "portal";
    public string User { get; set; } = "portal";
    public string Password { get; set; } = "";
}

public class PostgresDatabaseSettings
{
    public string Host { get; set; } = "localhost";
    public int Port { get; set; } = 5432;
    public string Database { get; set; } = "portal";
    public string User { get; set; } = "portal";
    public string Password { get; set; } = "";
}

public class DataStorageOptions
{
    public const string SectionName = "DataStorage";

    public string UploadsPath { get; set; } = "data/uploads";
    public string DocumentsPath { get; set; } = "data/uploads/documents";
}
