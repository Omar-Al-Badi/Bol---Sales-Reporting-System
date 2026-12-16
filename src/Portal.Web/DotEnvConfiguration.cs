using DotNetEnv;
using DotNetEnv.Extensions;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Configuration.CommandLine;
using Microsoft.Extensions.Configuration.EnvironmentVariables;
using Microsoft.Extensions.Configuration.Json;
using Microsoft.Extensions.Configuration.Memory;

namespace Portal.Web;

public sealed record DotEnvLoadResult(
    string? FilePath,
    IReadOnlyList<string> Keys,
    IReadOnlyList<string> IgnoredKeys,
    bool AppsettingsEnabled,
    IReadOnlyList<string> AppsettingsFiles)
{
    public bool DatabaseMixedWithAppsettings =>
        AppsettingsEnabled
        && AppsettingsFiles.Count > 0
        && Keys.Any(IsDatabaseKey);

    private static bool IsDatabaseKey(string key) =>
        key.StartsWith("DATABASE_", StringComparison.OrdinalIgnoreCase)
        || key.StartsWith("Database__", StringComparison.OrdinalIgnoreCase);
}

public static class DotEnvConfiguration
{
    public const string EnabledKey = "DOTENV_ENABLED";
    public const string UseAppsettingsKey = "USE_APPSETTINGS";

    private const string FileName = ".env";
    private const string SolutionFileName = "Portal.slnx";
    private static readonly string[] HostKeyPrefixes = ["ASPNETCORE_", "DOTNET_"];

    public static DotEnvLoadResult Apply(ConfigurationManager configuration, string contentRootPath)
    {
        var filePath = IsFalse(configuration[EnabledKey]) ? null : FindFile(contentRootPath);
        IDictionary<string, string> fileValues = filePath is null
            ? new Dictionary<string, string>()
            : ReadFile(filePath);

        var fileUseAppsettings = fileValues.TryGetValue(UseAppsettingsKey, out var fileFlag) ? fileFlag : null;
        var appsettingsEnabled = !IsFalse(configuration[UseAppsettingsKey] ?? fileUseAppsettings);
        if (!appsettingsEnabled)
            RemoveAppsettingsSources(configuration.Sources);

        var appsettingsFiles = AppsettingsSourceNames(configuration.Sources);

        var applied = new List<string>();
        var ignored = new List<string>();
        var overrides = new Dictionary<string, string?>();
        foreach (var pair in fileValues)
        {
            if (IsHostKey(pair.Key))
            {
                ignored.Add(pair.Key);
                continue;
            }

            applied.Add(pair.Key);
            overrides[pair.Key.Replace("__", ":", StringComparison.Ordinal)] = pair.Value;
        }

        if (filePath is not null)
        {
            configuration.Sources.Insert(
                OverrideIndex(configuration.Sources),
                new MemoryConfigurationSource { InitialData = overrides });
        }

        return new DotEnvLoadResult(filePath, applied, ignored, appsettingsEnabled, appsettingsFiles);
    }

    private static string? FindFile(string contentRootPath)
    {
        for (var directory = new DirectoryInfo(Path.GetFullPath(contentRootPath)); directory is not null; directory = directory.Parent)
        {
            if (!File.Exists(Path.Combine(directory.FullName, SolutionFileName)))
                continue;

            var candidate = Path.Combine(directory.FullName, FileName);
            return File.Exists(candidate) ? candidate : null;
        }

        return null;
    }

    private static IDictionary<string, string> ReadFile(string path)
    {
        try
        {
            return Env.NoEnvVars().Load(path).ToDotEnvDictionary();
        }
        catch (Exception ex)
        {
            throw new InvalidOperationException($"Could not read {path}: {ex.Message}", ex);
        }
    }

    private static void RemoveAppsettingsSources(IList<IConfigurationSource> sources)
    {
        for (var i = sources.Count - 1; i >= 0; i--)
        {
            if (sources[i] is JsonConfigurationSource { Path: { } path } && IsAppsettingsFile(path))
                sources.RemoveAt(i);
        }
    }

    private static IReadOnlyList<string> AppsettingsSourceNames(IList<IConfigurationSource> sources) =>
        sources.OfType<JsonConfigurationSource>()
            .Where(source => source.Path is not null && IsAppsettingsFile(source.Path))
            .Select(source => Path.GetFileName(source.Path!))
            .ToList();

    private static bool IsAppsettingsFile(string path)
    {
        var name = Path.GetFileName(path);
        return name.StartsWith("appsettings", StringComparison.OrdinalIgnoreCase)
            && name.EndsWith(".json", StringComparison.OrdinalIgnoreCase);
    }

    private static bool IsHostKey(string key) =>
        HostKeyPrefixes.Any(prefix => key.StartsWith(prefix, StringComparison.OrdinalIgnoreCase));

    private static int OverrideIndex(IList<IConfigurationSource> sources)
    {
        for (var i = 0; i < sources.Count; i++)
        {
            if (sources[i] is EnvironmentVariablesConfigurationSource or CommandLineConfigurationSource)
                return i;
        }

        return sources.Count;
    }

    private static bool IsFalse(string? value) =>
        string.Equals(value?.Trim(), "false", StringComparison.OrdinalIgnoreCase);
}
