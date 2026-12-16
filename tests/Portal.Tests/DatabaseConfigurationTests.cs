using Microsoft.Data.Sqlite;
using Microsoft.Data.SqlClient;
using Microsoft.Extensions.Configuration;
using MySqlConnector;
using Npgsql;
using Portal.Application.Options;
using Portal.Infrastructure.Data;
using Xunit;

namespace Portal.Tests;

public sealed class DatabaseConfigurationTests : IDisposable
{
    private readonly string _dataDirectory = Path.Combine(Path.GetTempPath(), $"portal-db-{Guid.NewGuid():N}");

    public void Dispose()
    {
        if (Directory.Exists(_dataDirectory))
            Directory.Delete(_dataDirectory, recursive: true);
    }

    [Fact]
    public void Postgres_external_connection_requires_ssl_by_default()
    {
        var options = new DatabaseOptions
        {
            Provider = DatabaseProviders.Postgres,
            IsExternal = true,
            External = new ExternalDatabaseSettings
            {
                Host = "db.example.com",
                Port = "25060",
                Database = "defaultdb",
                User = "doadmin",
                Password = "secret",
            },
        };

        var resolved = DatabaseConnectionResolver.Resolve(EmptyConfiguration(), options, "prod");
        var builder = new NpgsqlConnectionStringBuilder(resolved.ConnectionString);

        Assert.Equal("db.example.com", builder.Host);
        Assert.Equal(25060, builder.Port);
        Assert.Equal("defaultdb", builder.Database);
        Assert.Equal("doadmin", builder.Username);
        Assert.Equal(Npgsql.SslMode.Require, builder.SslMode);
    }

    [Fact]
    public void External_database_name_is_not_suffixed_in_dev()
    {
        var options = new DatabaseOptions
        {
            Provider = DatabaseProviders.MySql,
            IsExternal = true,
            External = new ExternalDatabaseSettings
            {
                Host = "mysql.example.com",
                Database = "bdh",
                User = "app",
                Password = "secret",
            },
        };

        var resolved = DatabaseConnectionResolver.Resolve(EmptyConfiguration(), options, "dev");

        Assert.Equal("bdh", new MySqlConnectionStringBuilder(resolved.ConnectionString).Database);
    }

    [Fact]
    public void Internal_postgres_password_with_special_characters_round_trips()
    {
        var options = new DatabaseOptions
        {
            Provider = DatabaseProviders.Postgres,
            Postgres = new PostgresDatabaseSettings { Host = "localhost", Password = "pa;ss=word" },
        };

        var resolved = DatabaseConnectionResolver.Resolve(EmptyConfiguration(), options, "prod");

        Assert.Equal("pa;ss=word", new NpgsqlConnectionStringBuilder(resolved.ConnectionString).Password);
    }

    [Fact]
    public void MySql_external_connection_requires_ssl_by_default()
    {
        var options = new DatabaseOptions
        {
            Provider = DatabaseProviders.MySql,
            IsExternal = true,
            External = new ExternalDatabaseSettings
            {
                Host = "mysql.example.com",
                Port = "3306",
                Database = "bdh",
                User = "app",
                Password = "secret",
            },
        };

        var resolved = DatabaseConnectionResolver.Resolve(EmptyConfiguration(), options, "prod");
        var builder = new MySqlConnectionStringBuilder(resolved.ConnectionString);

        Assert.Equal("mysql.example.com", builder.Server);
        Assert.Equal<uint>(3306, builder.Port);
        Assert.Equal(MySqlSslMode.Required, builder.SslMode);
    }

    [Fact]
    public void SqlServer_external_connection_uses_encryption_settings()
    {
        var options = new DatabaseOptions
        {
            Provider = DatabaseProviders.SqlServer,
            IsExternal = true,
            External = new ExternalDatabaseSettings
            {
                Host = "sql.example.com",
                Port = "1433",
                Database = "Portal",
                User = "app",
                Password = "secret",
                Encrypt = true,
                TrustServerCertificate = false,
            },
        };

        var resolved = DatabaseConnectionResolver.Resolve(EmptyConfiguration(), options, "prod");
        var builder = new SqlConnectionStringBuilder(resolved.ConnectionString);

        Assert.Equal("sql.example.com,1433", builder.DataSource);
        Assert.Equal("Portal", builder.InitialCatalog);
        Assert.False(builder.TrustServerCertificate);
        Assert.True(builder.Encrypt);
    }

    [Fact]
    public void Flat_database_variables_override_nested_settings()
    {
        var configuration = Build(
            ("DATABASE_HOST", "flat.example.com"),
            ("DATABASE_PORT", "6543"),
            ("DATABASE_USER", "flat-user"),
            ("DATABASE_PASSWORD", "flat-pass"));
        var options = new DatabaseOptions
        {
            Provider = DatabaseProviders.Postgres,
            Postgres = new PostgresDatabaseSettings { Host = "nested.example.com", Port = 5432, User = "nested", Password = "nested" },
        };

        var resolved = DatabaseConnectionResolver.Resolve(configuration, options, "prod");
        var builder = new NpgsqlConnectionStringBuilder(resolved.ConnectionString);

        Assert.Equal("flat.example.com", builder.Host);
        Assert.Equal(6543, builder.Port);
        Assert.Equal("flat-user", builder.Username);
        Assert.Equal("flat-pass", builder.Password);
    }

    [Fact]
    public void Database_provider_environment_variable_wins_over_nested_setting()
    {
        var configuration = Build(("DATABASE_PROVIDER", "Postgres"));
        var options = new DatabaseOptions { Provider = DatabaseProviders.Sqlite };

        Assert.Equal(DatabaseProviders.Postgres, DatabaseConnectionResolver.ResolveProvider(configuration, options));
    }

    [Fact]
    public void Database_file_is_used_exactly_for_sqlite()
    {
        var file = Path.Combine(_dataDirectory, "custom", "exact.db");
        var configuration = Build(("DATABASE_PROVIDER", "Sqlite"), ("DATABASE_FILE", file));

        var resolved = DatabaseConnectionResolver.Resolve(configuration, SqliteOptions(), "prod");

        Assert.Equal(file, new SqliteConnectionStringBuilder(resolved.ConnectionString).DataSource);
    }

    [Fact]
    public void Sqlite_dev_database_name_gets_dev_suffix()
    {
        var resolved = DatabaseConnectionResolver.Resolve(EmptyConfiguration(), SqliteOptions(), "dev");

        Assert.Equal(
            Path.Combine(_dataDirectory, "portal_dev.db"),
            new SqliteConnectionStringBuilder(resolved.ConnectionString).DataSource);
    }

    [Fact]
    public void Guard_accepts_complete_external_postgres_configuration()
    {
        ConfigurationStartupGuard.ThrowIfIncomplete(ExternalPostgresConfig());
    }

    [Fact]
    public void Guard_refuses_external_without_password()
    {
        AssertRefused(ExternalPostgresConfig(("Database:External:Password", "")), "Database:External:Password");
    }

    [Fact]
    public void Guard_refuses_external_without_host()
    {
        AssertRefused(ExternalPostgresConfig(("Database:External:Host", "")), "Database:External:Host");
    }

    [Fact]
    public void Guard_accepts_external_without_port_and_uses_the_provider_default()
    {
        ConfigurationStartupGuard.ThrowIfIncomplete(ExternalPostgresConfig(("Database:External:Port", "")));
    }

    [Fact]
    public void Guard_refuses_external_with_recreate_enabled()
    {
        AssertRefused(ExternalPostgresConfig(("Database:RecreateOnStartup", "true")), "RecreateOnStartup");
    }

    [Fact]
    public void Guard_refuses_external_in_dev_mode()
    {
        AssertRefused(ExternalPostgresConfig(("App:DeploymentMode", "dev")), "only allowed when DeploymentMode is prod");
    }

    [Fact]
    public void Guard_refuses_external_sqlite()
    {
        AssertRefused(ExternalPostgresConfig(("DATABASE_PROVIDER", "Sqlite")), "Sqlite cannot be external");
    }

    [Fact]
    public void Guard_refuses_unknown_postgres_ssl_mode()
    {
        AssertRefused(ExternalPostgresConfig(("Database:External:SslMode", "Maybe")), "SslMode 'Maybe' is not valid for Postgres");
    }

    [Fact]
    public void Guard_requires_database_provider_in_prod()
    {
        AssertRefused(
            Build(("App:DeploymentMode", "prod"), ("App:SecretKey", "test-secret")),
            "DATABASE_PROVIDER is required when DeploymentMode is prod");
    }

    [Fact]
    public void Guard_refuses_blank_database_provider_in_prod()
    {
        AssertRefused(
            Build(("App:DeploymentMode", "prod"), ("App:SecretKey", "test-secret"), ("DATABASE_PROVIDER", " ")),
            "DATABASE_PROVIDER is required when DeploymentMode is prod");
    }

    [Fact]
    public void Guard_does_not_default_to_sqlite_in_prod()
    {
        AssertRefused(
            Build(("App:DeploymentMode", "prod"), ("App:SecretKey", "test-secret"), ("Database:Provider", "Sqlite")),
            "DATABASE_PROVIDER is required");
    }

    [Fact]
    public void Guard_refuses_unknown_provider()
    {
        AssertRefused(
            Build(("App:DeploymentMode", "dev"), ("DATABASE_PROVIDER", "Oracle")),
            "Unknown database provider 'Oracle'");
    }

    [Fact]
    public void Guard_refuses_blank_required_flat_variable()
    {
        AssertRefused(
            Build(
                ("App:DeploymentMode", "prod"),
                ("App:SecretKey", "test-secret"),
                ("DATABASE_PROVIDER", "Postgres"),
                ("DATABASE_HOST", ""),
                ("DATABASE_NAME", "portal"),
                ("DATABASE_USER", "portal"),
                ("DATABASE_PASSWORD", "secret")),
            "DATABASE_HOST");
    }

    [Fact]
    public void Guard_refuses_server_variable_for_sqlite()
    {
        AssertRefused(
            Build(("App:DeploymentMode", "dev"), ("DATABASE_PROVIDER", "Sqlite"), ("DATABASE_HOST", "db.example.com")),
            "DATABASE_HOST does not apply to Sqlite");
    }

    [Fact]
    public void Guard_refuses_database_file_for_postgres()
    {
        AssertRefused(
            ExternalPostgresConfig(("Database:IsExternal", "false"), ("DATABASE_FILE", "/app/data/portal.db")),
            "DATABASE_FILE does not apply to Postgres");
    }

    [Fact]
    public void Guard_refuses_non_numeric_port()
    {
        AssertRefused(
            Build(("App:DeploymentMode", "dev"), ("DATABASE_PROVIDER", "Postgres"), ("DATABASE_PORT", "abc"), ("DATABASE_PASSWORD", "x")),
            "DATABASE_PORT");
    }

    [Fact]
    public void Guard_accepts_sqlite_in_prod_without_server_settings()
    {
        ConfigurationStartupGuard.ThrowIfIncomplete(
            Build(("App:DeploymentMode", "prod"), ("App:SecretKey", "test-secret"), ("DATABASE_PROVIDER", "Sqlite")));
    }

    [Fact]
    public void Guard_refuses_example_secret_in_prod()
    {
        AssertRefused(
            Build(("App:DeploymentMode", "prod"), ("DATABASE_PROVIDER", "Sqlite"), ("SECRET_KEY", "change-me-please")),
            "SECRET_KEY");
    }

    private IConfiguration ExternalPostgresConfig(params (string Key, string? Value)[] overrides)
    {
        var values = new List<(string, string?)>
        {
            ("App:DeploymentMode", "prod"),
            ("App:SecretKey", "test-secret"),
            ("Database:Provider", "Postgres"),
            ("DATABASE_PROVIDER", "Postgres"),
            ("Database:IsExternal", "true"),
            ("Database:External:Host", "db.example.com"),
            ("Database:External:Port", "5432"),
            ("Database:External:Database", "appdb"),
            ("Database:External:User", "app"),
            ("Database:External:Password", "secret"),
        };

        foreach (var (key, value) in overrides)
        {
            values.RemoveAll(pair => pair.Item1 == key);
            values.Add((key, value));
        }

        return Build(values.ToArray());
    }

    private DatabaseOptions SqliteOptions() => new()
    {
        Provider = DatabaseProviders.Sqlite,
        DataDirectory = _dataDirectory,
    };

    private static IConfiguration EmptyConfiguration() => Build();

    private static IConfiguration Build(params (string Key, string? Value)[] values) =>
        new ConfigurationBuilder()
            .AddInMemoryCollection(values.ToDictionary(pair => pair.Key, pair => pair.Value))
            .Build();

    private static void AssertRefused(IConfiguration configuration, string expectedText)
    {
        var error = Assert.Throws<InvalidOperationException>(
            () => ConfigurationStartupGuard.ThrowIfIncomplete(configuration));
        Assert.Contains(expectedText, error.Message);
    }
}
