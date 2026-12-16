using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Configuration.CommandLine;
using Portal.Web;
using Xunit;

namespace Portal.Tests;

public sealed class DotEnvConfigurationTests : IDisposable
{
    private readonly string _root = Path.Combine(Path.GetTempPath(), $"portal-dotenv-{Guid.NewGuid():N}");
    private readonly string _contentRoot;

    public DotEnvConfigurationTests()
    {
        _contentRoot = Path.Combine(_root, "src", "Portal.Web");
        Directory.CreateDirectory(_contentRoot);
        File.WriteAllText(Path.Combine(_root, "Portal.slnx"), "<Solution />");
        File.WriteAllText(
            Path.Combine(_contentRoot, "appsettings.json"),
            """{ "Database": { "Provider": "Sqlite", "Name": "from-json" } }""");
    }

    public void Dispose()
    {
        if (Directory.Exists(_root))
            Directory.Delete(_root, recursive: true);
    }

    [Fact]
    public void DotEnvOverridesAppsettings()
    {
        WriteDotEnv("Database__Provider=Postgres");
        var configuration = JsonConfiguration();

        var result = DotEnvConfiguration.Apply(configuration, _contentRoot);

        Assert.Equal(Path.Combine(_root, ".env"), result.FilePath);
        Assert.Equal(new[] { "Database__Provider" }, result.Keys);
        Assert.Equal("Postgres", configuration["Database:Provider"]);
        Assert.Equal("from-json", configuration["Database:Name"]);
    }

    [Fact]
    public void CommandLineOverridesDotEnv()
    {
        WriteDotEnv("Database__Provider=Postgres");
        var configuration = JsonConfiguration();
        configuration.AddCommandLine(new[] { "--Database:Provider=Cli" });

        DotEnvConfiguration.Apply(configuration, _contentRoot);

        Assert.Equal("Cli", configuration["Database:Provider"]);
    }

    [Fact]
    public void RealEnvironmentVariableOverridesDotEnv()
    {
        const string variable = "PORTALTEST_Database__Provider";
        WriteDotEnv("Database__Provider=Postgres");
        var configuration = JsonConfiguration();
        configuration.AddEnvironmentVariables("PORTALTEST_");
        Environment.SetEnvironmentVariable(variable, "EnvVar");
        try
        {
            DotEnvConfiguration.Apply(configuration, _contentRoot);

            Assert.Equal("EnvVar", configuration["Database:Provider"]);
        }
        finally
        {
            Environment.SetEnvironmentVariable(variable, null);
        }
    }

    [Fact]
    public void UseAppsettingsFalseIgnoresJsonFiles()
    {
        WriteDotEnv("USE_APPSETTINGS=false\nDatabase__Name=from-env");
        var configuration = JsonConfiguration();

        var result = DotEnvConfiguration.Apply(configuration, _contentRoot);

        Assert.False(result.AppsettingsEnabled);
        Assert.Null(configuration["Database:Provider"]);
        Assert.Equal("from-env", configuration["Database:Name"]);
    }

    [Fact]
    public void DotEnvDisabledLoadsNothing()
    {
        WriteDotEnv("Database__Provider=Postgres");
        var configuration = JsonConfiguration();
        configuration.AddInMemoryCollection(new Dictionary<string, string?> { [DotEnvConfiguration.EnabledKey] = "false" });

        var result = DotEnvConfiguration.Apply(configuration, _contentRoot);

        Assert.Null(result.FilePath);
        Assert.Equal("Sqlite", configuration["Database:Provider"]);
    }

    [Fact]
    public void MissingDotEnvChangesNothing()
    {
        var configuration = JsonConfiguration();

        var result = DotEnvConfiguration.Apply(configuration, _contentRoot);

        Assert.Null(result.FilePath);
        Assert.Empty(result.Keys);
        Assert.True(result.AppsettingsEnabled);
        Assert.Equal("Sqlite", configuration["Database:Provider"]);
    }

    [Fact]
    public void HostKeysAreIgnoredAndReported()
    {
        WriteDotEnv("ASPNETCORE_URLS=http://localhost:9999\nDOTNET_ENVIRONMENT=Production\nDatabase__Name=from-env");
        var configuration = JsonConfiguration();

        var result = DotEnvConfiguration.Apply(configuration, _contentRoot);

        Assert.Equal(2, result.IgnoredKeys.Count);
        Assert.Contains("ASPNETCORE_URLS", result.IgnoredKeys);
        Assert.Contains("DOTNET_ENVIRONMENT", result.IgnoredKeys);
        Assert.Equal(new[] { "Database__Name" }, result.Keys);
        Assert.Null(configuration["ASPNETCORE_URLS"]);
        Assert.Equal("from-env", configuration["Database:Name"]);
    }

    [Fact]
    public void DatabaseKeysWithAppsettingsAreFlagged()
    {
        WriteDotEnv("Database__Provider=Postgres");
        var configuration = JsonConfiguration();

        var result = DotEnvConfiguration.Apply(configuration, _contentRoot);

        Assert.True(result.DatabaseMixedWithAppsettings);
        Assert.Contains("appsettings.json", result.AppsettingsFiles);
    }

    [Fact]
    public void DatabaseKeysWithAppsettingsDisabledAreNotFlagged()
    {
        WriteDotEnv("USE_APPSETTINGS=false\nDatabase__Provider=Postgres");
        var configuration = JsonConfiguration();

        var result = DotEnvConfiguration.Apply(configuration, _contentRoot);

        Assert.False(result.DatabaseMixedWithAppsettings);
        Assert.Empty(result.AppsettingsFiles);
    }

    private void WriteDotEnv(string contents) =>
        File.WriteAllText(Path.Combine(_root, ".env"), contents + "\n");

    private ConfigurationManager JsonConfiguration()
    {
        var configuration = new ConfigurationManager();
        configuration.AddJsonFile(Path.Combine(_contentRoot, "appsettings.json"), optional: false);
        return configuration;
    }
}
