using Microsoft.Extensions.FileProviders;

namespace Portal.Web;

/// <summary>
/// The pages, scripts, styles and images all three apps use (theme, branding, the supervisor login page and header menu)
/// live in this assembly's wwwroot. Each app serves them at its site root next to its own wwwroot.
/// Rule: the shared copy comes first. Each app also keeps a backup copy of the shared files it uses in its own wwwroot,
/// at the same path, so it still works if it is ever split off from this project. Keep the backups in step with the
/// shared copy when you change a shared file.
/// </summary>
public static class SharedWebRoot
{
    public static IFileProvider Files { get; } = new ManifestEmbeddedFileProvider(typeof(SharedWebRoot).Assembly, "wwwroot");

    /// <summary>Serves the shared files first and the app's own web root (its backups and own pages) after, for static
    /// files and for pages read in code.</summary>
    public static void UseSharedWebRoot(this IWebHostEnvironment env) =>
        env.WebRootFileProvider = new CompositeFileProvider(Files, env.WebRootFileProvider);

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
