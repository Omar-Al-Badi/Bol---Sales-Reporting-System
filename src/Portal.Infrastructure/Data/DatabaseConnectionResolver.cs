using Microsoft.Data.Sqlite;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using MySqlConnector;
using Npgsql;
using Portal.Application.Options;

namespace Portal.Infrastructure.Data;

public sealed record ResolvedDatabase(string Provider, string ConnectionString);

internal sealed record DatabaseSettings(
    string Provider,
    bool IsExternal,
    string Host,
    int Port,
    string Name,
    string User,
    string Password,
    string? SslMode,
    bool Encrypt,
    bool TrustServerCertificate,
    string? FilePath,
    string DataDirectory);

public static class DatabaseConnectionResolver
{
    private const string SqliteBaseName = "portal";

    private static readonly string[] KnownProviders =
    [
        DatabaseProviders.Sqlite,
        DatabaseProviders.SqlServer,
        DatabaseProviders.MySql,
        DatabaseProviders.Postgres,
    ];

    public static ResolvedDatabase Resolve(IConfiguration configuration, DatabaseOptions dbOptions, string deploymentMode)
    {
        var rawProvider = ResolveProvider(configuration, dbOptions);
        if (!TryNormalizeProvider(rawProvider, out var provider))
            throw new InvalidOperationException(UnknownProviderMessage(rawProvider));

        if (!string.IsNullOrWhiteSpace(dbOptions.ConnectionString))
            return new ResolvedDatabase(provider, dbOptions.ConnectionString);

        var problems = new List<string>();
        var settings = ReadSettings(configuration, dbOptions, provider, problems);
        if (problems.Count > 0)
            throw new InvalidOperationException(string.Join(" ", problems));

        return new ResolvedDatabase(provider, BuildConnectionString(settings, deploymentMode));
    }

    public static string ResolveProvider(IConfiguration configuration, DatabaseOptions dbOptions)
    {
        var fromEnv = configuration["DATABASE_PROVIDER"];
        if (!string.IsNullOrWhiteSpace(fromEnv))
            return fromEnv.Trim();

        return string.IsNullOrWhiteSpace(dbOptions.Provider)
            ? DatabaseProviders.Sqlite
            : dbOptions.Provider.Trim();
    }

    public static bool TryNormalizeProvider(string provider, out string canonical)
    {
        var trimmed = provider.Trim();
        foreach (var known in KnownProviders)
        {
            if (string.Equals(known, trimmed, StringComparison.OrdinalIgnoreCase))
            {
                canonical = known;
                return true;
            }
        }

        canonical = trimmed;
        return false;
    }

    public static string UnknownProviderMessage(string provider) =>
        $"Unknown database provider '{provider.Trim()}'. Use Sqlite, SqlServer, MySql, or Postgres.";

    public static string ResolveDatabaseName(string baseName, string deploymentMode)
    {
        if (string.IsNullOrWhiteSpace(baseName))
            throw new ArgumentException("Base database name is required.", nameof(baseName));

        return string.Equals(deploymentMode, "dev", StringComparison.OrdinalIgnoreCase)
            ? $"{baseName.TrimEnd()}_dev"
            : baseName.Trim();
    }

    internal static DatabaseSettings ReadSettings(
        IConfiguration? configuration,
        DatabaseOptions dbOptions,
        string provider,
        List<string> problems)
    {
        var raw = FromOptions(dbOptions, provider);
        if (configuration is not null)
            raw = ApplyEnvironment(configuration, raw);

        var prefix = SettingsPrefix(dbOptions.IsExternal, provider);
        var port = ParsePort(raw.Port, provider, prefix, problems);
        var encrypt = ParseBool(raw.Encrypt, "DATABASE_ENCRYPT", $"{prefix}:Encrypt", true, problems);
        var trust = ParseBool(
            raw.TrustServerCertificate,
            "DATABASE_TRUST_SERVER_CERTIFICATE",
            $"{prefix}:TrustServerCertificate",
            false,
            problems);
        var sslMode = string.IsNullOrWhiteSpace(raw.SslMode) ? null : raw.SslMode.Trim();
        ValidateSslMode(provider, sslMode, prefix, problems);

        return new DatabaseSettings(
            provider,
            dbOptions.IsExternal,
            raw.Host.Trim(),
            port,
            raw.Name.Trim(),
            raw.User.Trim(),
            raw.Password,
            sslMode,
            encrypt,
            trust,
            string.IsNullOrWhiteSpace(raw.FilePath) ? null : raw.FilePath.Trim(),
            dbOptions.DataDirectory);
    }

    internal static bool TryParseSslMode<TMode>(string value, TMode fallback, out TMode mode)
        where TMode : struct, Enum
    {
        if (string.IsNullOrWhiteSpace(value))
        {
            mode = fallback;
            return true;
        }

        return Enum.TryParse(value.Trim(), ignoreCase: true, out mode) && Enum.IsDefined(mode);
    }

    internal static bool TryParsePort(string value, out int port) =>
        int.TryParse(value.Trim(), out port) && port > 0;

    private sealed record RawDatabaseValues(
        string Host,
        string Port,
        string Name,
        string User,
        string Password,
        string SslMode,
        string Encrypt,
        string TrustServerCertificate,
        string FilePath);

    private static RawDatabaseValues FromOptions(DatabaseOptions dbOptions, string provider)
    {
        if (dbOptions.IsExternal)
        {
            var e = dbOptions.External;
            return new RawDatabaseValues(
                e.Host,
                e.Port,
                e.Database,
                e.User,
                e.Password,
                e.SslMode,
                e.Encrypt.ToString(),
                e.TrustServerCertificate.ToString(),
                "");
        }

        return provider switch
        {
            DatabaseProviders.SqlServer => FromSqlServer(dbOptions.SqlServer),
            DatabaseProviders.MySql => FromMySql(dbOptions.MySql),
            DatabaseProviders.Postgres => FromPostgres(dbOptions.Postgres),
            _ => new RawDatabaseValues("", "", "", "", "", "", "", "", ""),
        };
    }

    private static RawDatabaseValues FromSqlServer(SqlServerDatabaseSettings s) =>
        new(s.Host, s.Port.ToString(), s.Database, s.User, s.Password, "", "True", s.TrustServerCertificate.ToString(), "");

    private static RawDatabaseValues FromMySql(MySqlDatabaseSettings m) =>
        new(m.Host, m.Port.ToString(), m.Database, m.User, m.Password, "", "", "", "");

    private static RawDatabaseValues FromPostgres(PostgresDatabaseSettings p) =>
        new(p.Host, p.Port.ToString(), p.Database, p.User, p.Password, "", "", "", "");

    private static RawDatabaseValues ApplyEnvironment(IConfiguration configuration, RawDatabaseValues raw) =>
        raw with
        {
            Host = ReadOverride(configuration, "DATABASE_HOST", raw.Host),
            Port = ReadOverride(configuration, "DATABASE_PORT", raw.Port),
            Name = ReadOverride(configuration, "DATABASE_NAME", raw.Name),
            User = ReadOverride(configuration, "DATABASE_USER", raw.User),
            Password = ReadOverride(configuration, "DATABASE_PASSWORD", raw.Password, trim: false),
            SslMode = ReadOverride(configuration, "DATABASE_SSLMODE", raw.SslMode),
            Encrypt = ReadOverride(configuration, "DATABASE_ENCRYPT", raw.Encrypt),
            TrustServerCertificate = ReadOverride(
                configuration, "DATABASE_TRUST_SERVER_CERTIFICATE", raw.TrustServerCertificate),
            FilePath = ReadOverride(configuration, "DATABASE_FILE", raw.FilePath),
        };

    private static string ReadOverride(IConfiguration configuration, string key, string current, bool trim = true)
    {
        var value = configuration[key];
        if (value is null)
            return current;

        return trim ? value.Trim() : value;
    }

    private static string SettingsPrefix(bool isExternal, string provider) =>
        isExternal ? "Database:External" : $"Database:{provider}";

    private static int ParsePort(string raw, string provider, string prefix, List<string> problems)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return DefaultPort(provider);

        if (TryParsePort(raw, out var port))
            return port;

        problems.Add($"DATABASE_PORT (or {prefix}:Port) must be a whole number above zero.");
        return DefaultPort(provider);
    }

    private static bool ParseBool(
        string raw,
        string envName,
        string nestedKey,
        bool fallback,
        List<string> problems)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return fallback;

        if (bool.TryParse(raw.Trim(), out var value))
            return value;

        problems.Add($"{envName} (or {nestedKey}) must be true or false.");
        return fallback;
    }

    private static void ValidateSslMode(string provider, string? sslMode, string prefix, List<string> problems)
    {
        if (sslMode is null)
            return;

        if (provider == DatabaseProviders.Postgres && !TryParseSslMode(sslMode, SslMode.Require, out _))
        {
            problems.Add(
                $"SslMode '{sslMode}' is not valid for Postgres. " +
                $"Set DATABASE_SSLMODE or {prefix}:SslMode to one of Disable, Allow, Prefer, Require, VerifyCA, or VerifyFull.");
        }

        if (provider == DatabaseProviders.MySql && !TryParseSslMode(sslMode, MySqlSslMode.Required, out _))
        {
            problems.Add(
                $"SslMode '{sslMode}' is not valid for MySql. " +
                $"Set DATABASE_SSLMODE or {prefix}:SslMode to one of None, Preferred, Required, VerifyCA, or VerifyFull.");
        }
    }

    private static int DefaultPort(string provider) => provider switch
    {
        DatabaseProviders.Postgres => 5432,
        DatabaseProviders.MySql => 3306,
        DatabaseProviders.SqlServer => 1433,
        _ => 0,
    };

    private static string DatabaseName(DatabaseSettings settings, string deploymentMode) =>
        settings.IsExternal
            ? settings.Name
            : ResolveDatabaseName(settings.Name, deploymentMode);

    private static string BuildConnectionString(DatabaseSettings settings, string deploymentMode) =>
        settings.Provider switch
        {
            DatabaseProviders.Sqlite => BuildSqlite(settings, deploymentMode),
            DatabaseProviders.SqlServer => BuildSqlServer(settings, deploymentMode),
            DatabaseProviders.MySql => BuildMySql(settings, deploymentMode),
            DatabaseProviders.Postgres => BuildPostgres(settings, deploymentMode),
            _ => throw new InvalidOperationException(UnknownProviderMessage(settings.Provider)),
        };

    private static string BuildSqlite(DatabaseSettings settings, string deploymentMode)
    {
        var path = settings.FilePath
            ?? Path.Combine(settings.DataDirectory, $"{ResolveDatabaseName(SqliteBaseName, deploymentMode)}.db");

        var directory = Path.GetDirectoryName(Path.GetFullPath(path));
        if (!string.IsNullOrEmpty(directory))
            Directory.CreateDirectory(directory);

        return new SqliteConnectionStringBuilder
        {
            DataSource = path,
            Cache = SqliteCacheMode.Shared,
        }.ConnectionString;
    }

    private static string BuildSqlServer(DatabaseSettings settings, string deploymentMode) =>
        new SqlConnectionStringBuilder
        {
            DataSource = $"{settings.Host},{settings.Port}",
            InitialCatalog = DatabaseName(settings, deploymentMode),
            UserID = settings.User,
            Password = settings.Password,
            Encrypt = settings.Encrypt,
            TrustServerCertificate = settings.TrustServerCertificate,
        }.ConnectionString;

    private static string BuildMySql(DatabaseSettings settings, string deploymentMode)
    {
        var builder = new MySqlConnectionStringBuilder
        {
            Server = settings.Host,
            Port = (uint)settings.Port,
            Database = DatabaseName(settings, deploymentMode),
            UserID = settings.User,
            Password = settings.Password,
        };

        if (settings.SslMode is not null)
        {
            TryParseSslMode(settings.SslMode, MySqlSslMode.Required, out var mode);
            builder.SslMode = mode;
        }
        else if (settings.IsExternal)
        {
            builder.SslMode = MySqlSslMode.Required;
        }

        return builder.ConnectionString;
    }

    private static string BuildPostgres(DatabaseSettings settings, string deploymentMode)
    {
        var builder = new NpgsqlConnectionStringBuilder
        {
            Host = settings.Host,
            Port = settings.Port,
            Database = DatabaseName(settings, deploymentMode),
            Username = settings.User,
            Password = settings.Password,
        };

        if (settings.SslMode is not null)
        {
            TryParseSslMode(settings.SslMode, SslMode.Require, out var mode);
            builder.SslMode = mode;
        }
        else if (settings.IsExternal)
        {
            builder.SslMode = SslMode.Require;
        }

        return builder.ConnectionString;
    }
}
