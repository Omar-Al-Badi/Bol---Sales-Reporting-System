using Microsoft.Extensions.Options;
using Portal.Application.Options;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Portal.Infrastructure.Services;

namespace Portal.Web.Sales;

/// <summary>
/// The look of the Daily Sales supervisor site, read from App Configuration: the same company name, tagline, logo,
/// tab icon, header and body gradients as the Bill of Lading supervisor site. Rendered on the server so the first
/// paint is already right.
/// </summary>
public sealed record SupervisorBranding(
    string CompanyName,
    string CompanyTagline,
    string LogoUrl,
    string IconUrl,
    string GradientStyle,
    string GradientVars,
    string HeaderGradientStyle,
    bool ShowTestModeIndicator)
{
    public static SupervisorBranding Default { get; } = new(
        PortalConstants.DefaultCompanyName,
        PortalConstants.DefaultCompanyTagline,
        PortalConstants.DefaultLogoPath,
        PortalConstants.DefaultIconPath,
        LightGradient.StyleName(PortalConstants.DefaultLightGradientStyle),
        LightGradient.CssVariables(null, PortalConstants.DefaultLightGradientStyle)
            + LightGradient.HeaderVariable(null, PortalConstants.DefaultHeaderLightGradientStyle) + ";",
        LightGradient.StyleName(PortalConstants.DefaultHeaderLightGradientStyle),
        false);

    /// <summary>Reads the saved settings, or the built-in branding if they cannot be read.</summary>
    public static async Task<SupervisorBranding> LoadAsync(IServiceProvider services, CancellationToken ct = default)
    {
        var testMode = services.GetService<IOptions<AppOptions>>()?.Value.EffectiveShowTestModeIndicator ?? false;
        try
        {
            var s = await services.GetRequiredService<IPortalService>().GetPublicPortalSettingsAsync(ct);
            var name = string.IsNullOrWhiteSpace(s.CompanyName) ? PortalConstants.DefaultCompanyName : s.CompanyName.Trim();
            var logo = string.IsNullOrWhiteSpace(s.LogoPath) ? PortalConstants.DefaultLogoPath : s.LogoPath;
            // Body: the saved "Supervisor Body Gradient". Header: "Supervisor Header Gradient".
            var headerStyle = s.HeaderLightGradientStyle ?? PortalConstants.DefaultHeaderLightGradientStyle;
            var bodyStyle = s.UploadLightGradientStyle ?? PortalConstants.DefaultLightGradientStyle;
            return new SupervisorBranding(
                name,
                s.CompanyTagline?.Trim() ?? "",
                logo,
                PortalLogo.IconPath(logo),
                LightGradient.StyleName(bodyStyle),
                LightGradient.CssVariables(s.UploadLightGradientColor, bodyStyle)
                    + LightGradient.HeaderVariable(s.HeaderLightGradientColor, headerStyle) + ";",
                LightGradient.StyleName(headerStyle),
                testMode);
        }
        catch (Exception)
        {
            return Default with { ShowTestModeIndicator = testMode };
        }
    }
}
