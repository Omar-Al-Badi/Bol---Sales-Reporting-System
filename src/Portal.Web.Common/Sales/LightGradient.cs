using System.Globalization;
using System.Text;

namespace Portal.Web.Sales;

/// <summary>
/// Server-side version of the light-theme page gradient in wwwroot/js/gradient-color.js.
/// The sales pages render these variables with the first HTML, so the background never repaints after load.
/// </summary>
public static class LightGradient
{
    private const string DefaultColor = "#EE2E24";
    private const string DefaultStyle = "soft";

    private static readonly Dictionary<string, (double Top, double Mid, double Bottom, double Glow, double Border)> Presets = new()
    {
        ["soft"] = (0.88, 0.92, 0.82, 0.12, 0.22),
        ["vivid"] = (0.5, 0.55, 0.4, 0.22, 0.38),
        ["intense"] = (0.18, 0.22, 0.12, 0.32, 0.5),
        ["flat"] = (0, 0.02, 0, 0.08, 0.55),
    };

    /// <summary>A CSS declaration block for the light theme.</summary>
    public static string CssVariables(string? colorHex, string? style)
    {
        var key = style is not null && Presets.ContainsKey(style) ? style : DefaultStyle;

        var (r, g, b) = Parse(colorHex ?? DefaultColor);
        var p = Presets[key];
        return string.Join(";",
            $"--bg-top:{Hex(Mix(r, g, b, p.Top))}",
            $"--bg-mid:{Hex(Mix(r, g, b, p.Mid))}",
            $"--bg-bottom:{Hex(Mix(r, g, b, p.Bottom))}",
            $"--glow:{Rgba(r, g, b, p.Glow)}",
            $"--toggle-border:{Rgba(r, g, b, p.Border)}") + ";";
    }

    /// <summary>
    /// The header bar colour of the supervisor sites: the top of the header's own gradient, set on the page as --header-bg.
    /// </summary>
    public static string HeaderVariable(string? colorHex, string? style)
    {
        var key = style is not null && Presets.ContainsKey(style) ? style : DefaultStyle;
        var (r, g, b) = Parse(colorHex ?? DefaultColor);
        return $"--header-bg:{Hex(Mix(r, g, b, Presets[key].Top))}";
    }

    /// <summary>The style name the page should carry, as the JS did.</summary>
    public static string StyleName(string? style) =>
        style is not null && Presets.ContainsKey(style) ? style : DefaultStyle;

    private static (int R, int G, int B) Parse(string hex)
    {
        var h = hex.Trim().TrimStart('#');
        if (h.Length == 3) h = $"{h[0]}{h[0]}{h[1]}{h[1]}{h[2]}{h[2]}";
        return (int.Parse(h[..2], NumberStyles.HexNumber),
                int.Parse(h[2..4], NumberStyles.HexNumber),
                int.Parse(h[4..6], NumberStyles.HexNumber));
    }

    private static (int R, int G, int B) Mix(int r, int g, int b, double white)
    {
        var color = 1 - white;
        return (
            (int)Math.Round(r * color + 255 * white, MidpointRounding.AwayFromZero),
            (int)Math.Round(g * color + 255 * white, MidpointRounding.AwayFromZero),
            (int)Math.Round(b * color + 255 * white, MidpointRounding.AwayFromZero));
    }

    private static string Hex((int R, int G, int B) c)
    {
        var sb = new StringBuilder("#");
        foreach (var v in new[] { c.R, c.G, c.B }) sb.Append(v.ToString("X2", CultureInfo.InvariantCulture));
        return sb.ToString();
    }

    private static string Rgba(int r, int g, int b, double alpha) =>
        $"rgba({r}, {g}, {b}, {alpha.ToString(CultureInfo.InvariantCulture)})";
}
