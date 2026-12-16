using Microsoft.Extensions.FileProviders;

namespace Portal.Web;

/// <summary>
/// The pages, scripts, styles and images all three apps use (theme, branding, the supervisor login page and header menu)
/// live in this assembly's wwwroot. Each app serves them at its site root next to its own wwwroot; the app's own file wins.
/// </summary>
public static class SharedWebRoot
{
    public static IFileProvider Files { get; } = new ManifestEmbeddedFileProvider(typeof(SharedWebRoot).Assembly, "wwwroot");

    /// <summary>Adds the shared files under the app's own web root, for static files and for pages read in code.</summary>
    public static void UseSharedWebRoot(this IWebHostEnvironment env) =>
        env.WebRootFileProvider = new CompositeFileProvider(env.WebRootFileProvider, Files);

    /// <summary>Reads a page from the web root, for example "/login/index.html".</summary>
    public static async Task<string> ReadTextAsync(IWebHostEnvironment env, string path, CancellationToken ct)
    {
        var file = env.WebRootFileProvider.GetFileInfo(path);
        if (!file.Exists) throw new FileNotFoundException("Web root file not found.", path);
        await using var stream = file.CreateReadStream();
        using var reader = new StreamReader(stream);
        return await reader.ReadToEndAsync(ct);
    }
}
