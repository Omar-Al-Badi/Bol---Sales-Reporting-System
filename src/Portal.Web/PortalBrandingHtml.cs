using System.Net;
using System.Text.RegularExpressions;
using Portal.Application.Models;
using Portal.Application.Services;
using Portal.Domain.Constants;

namespace Portal.Web;

public static partial class PortalBrandingHtml
{
    public static string Apply(string html, PortalSettingsDto settings, HttpRequest request)
    {
        var siteBaseUrl = $"{request.Scheme}://{request.Host.Value}";
        var pageUrl = $"{siteBaseUrl}{request.PathBase}{request.Path}{request.QueryString}";
        return Apply(html, settings, pageUrl, siteBaseUrl);
    }

    public static string Apply(string html, PortalSettingsDto settings, string pageUrl, string siteBaseUrl)
    {
        var companyName = string.IsNullOrWhiteSpace(settings.CompanyName)
            ? PortalConstants.DefaultCompanyName
            : settings.CompanyName.Trim();
        var companyTagline = string.IsNullOrWhiteSpace(settings.CompanyTagline)
            ? PortalConstants.DefaultCompanyTagline
            : settings.CompanyTagline.Trim();
        var logoPath = string.IsNullOrWhiteSpace(settings.LogoPath)
            ? PortalConstants.DefaultLogoPath
            : settings.LogoPath.Trim();

        html = html.Replace(PortalConstants.DefaultCompanyName, companyName, StringComparison.Ordinal);
        html = html.Replace(PortalConstants.DefaultIconPath, PortalLogo.IconPath(logoPath), StringComparison.Ordinal);
        html = html.Replace(PortalConstants.DefaultLogoPath, logoPath, StringComparison.Ordinal);
        html = html.Replace(PortalConstants.DefaultCompanyTagline, companyTagline, StringComparison.Ordinal);

        if (!ContainsOpenGraphTags(html))
        {
            var ogTitle = ExtractTitle(html) ?? companyName;
            var ogDescription = ExtractMetaDescription(html) ?? companyTagline;
            var absoluteLogoUrl = ToAbsoluteUrl(siteBaseUrl, logoPath);
            var socialTags = BuildSocialMetaTags(companyName, ogTitle, ogDescription, absoluteLogoUrl, pageUrl);
            html = html.Replace("</head>", socialTags + "\n  </head>", StringComparison.OrdinalIgnoreCase);
        }

        return html;
    }

    public static bool TryResolveHtmlFile(string webRootPath, string requestPath, out string filePath)
    {
        filePath = string.Empty;
        if (string.IsNullOrWhiteSpace(requestPath))
        {
            return false;
        }

        var normalizedPath = requestPath.Split('?', 2)[0].TrimEnd('/');
        if (string.IsNullOrEmpty(normalizedPath))
        {
            normalizedPath = "/";
        }

        if (normalizedPath.EndsWith(".html", StringComparison.OrdinalIgnoreCase))
        {
            var relativePath = normalizedPath.TrimStart('/');
            filePath = Path.Combine(webRootPath, relativePath);
            return File.Exists(filePath);
        }

        if (!Path.HasExtension(normalizedPath))
        {
            var relativePath = normalizedPath.TrimStart('/');
            if (string.IsNullOrEmpty(relativePath))
            {
                return false;
            }

            filePath = Path.Combine(webRootPath, relativePath, "index.html");
            return File.Exists(filePath);
        }

        return false;
    }

    private static bool ContainsOpenGraphTags(string html) =>
        html.Contains("property=\"og:title\"", StringComparison.OrdinalIgnoreCase);

    private static string? ExtractTitle(string html)
    {
        var match = TitleTagRegex().Match(html);
        return match.Success ? WebUtility.HtmlDecode(match.Groups[1].Value.Trim()) : null;
    }

    private static string? ExtractMetaDescription(string html)
    {
        var match = MetaDescriptionRegex().Match(html);
        return match.Success ? WebUtility.HtmlDecode(match.Groups[1].Value.Trim()) : null;
    }

    private static string ToAbsoluteUrl(string siteBaseUrl, string path)
    {
        if (string.IsNullOrWhiteSpace(path))
        {
            return siteBaseUrl;
        }

        if (path.StartsWith("http://", StringComparison.OrdinalIgnoreCase) ||
            path.StartsWith("https://", StringComparison.OrdinalIgnoreCase))
        {
            return path;
        }

        if (!path.StartsWith('/'))
        {
            path = "/" + path;
        }

        return siteBaseUrl + path;
    }

    private static string BuildSocialMetaTags(
        string companyName,
        string title,
        string description,
        string imageUrl,
        string pageUrl)
    {
        var encodedCompanyName = WebUtility.HtmlEncode(companyName);
        var encodedTitle = WebUtility.HtmlEncode(title);
        var encodedDescription = WebUtility.HtmlEncode(description);
        var encodedImageUrl = WebUtility.HtmlEncode(imageUrl);
        var encodedPageUrl = WebUtility.HtmlEncode(pageUrl);

        return $"""
                <meta property="og:type" content="website" />
                <meta property="og:site_name" content="{encodedCompanyName}" />
                <meta property="og:title" content="{encodedTitle}" />
                <meta property="og:description" content="{encodedDescription}" />
                <meta property="og:image" content="{encodedImageUrl}" />
                <meta property="og:url" content="{encodedPageUrl}" />
                <meta name="twitter:card" content="summary" />
                <meta name="twitter:title" content="{encodedTitle}" />
                <meta name="twitter:description" content="{encodedDescription}" />
                <meta name="twitter:image" content="{encodedImageUrl}" />
            """;
    }

    [GeneratedRegex(@"<title[^>]*>(.*?)</title>", RegexOptions.IgnoreCase | RegexOptions.Singleline)]
    private static partial Regex TitleTagRegex();

    [GeneratedRegex(@"<meta\s+name=""description""\s+content=""([^""]*)""", RegexOptions.IgnoreCase)]
    private static partial Regex MetaDescriptionRegex();
}
