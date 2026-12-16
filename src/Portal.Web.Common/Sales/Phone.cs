namespace Portal.Web.Sales;

public static class Phone
{
    public static string Digits(string? s) => new((s ?? "").Where(char.IsAsciiDigit).ToArray());

    /// <summary>Two numbers match on their last 8 digits, so "+968 9100 0001" matches "91000001".</summary>
    public static bool Same(string? a, string? b)
    {
        var x = Digits(a);
        var y = Digits(b);
        return x.Length >= 7 && y.Length >= 7 && Last8(x) == Last8(y);
    }

    private static string Last8(string d) => d.Length > 8 ? d[^8..] : d;
}
