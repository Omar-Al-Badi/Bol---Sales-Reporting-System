using Microsoft.Extensions.Options;

namespace Portal.Web.Sales;

/// <summary>The current time and date in the stations' time zone.</summary>
public class SalesClock
{
    private readonly TimeZoneInfo _zone;

    public SalesClock(IOptions<SalesOptions> options)
    {
        _zone = TimeZoneInfo.FindSystemTimeZoneById(options.Value.TimeZone);
    }

    public DateTimeOffset Now => TimeZoneInfo.ConvertTime(DateTimeOffset.UtcNow, _zone);

    public DateOnly Today => DateOnly.FromDateTime(Now.DateTime);

    /// <summary>A wall-clock time on a date, in the stations' time zone.</summary>
    public DateTimeOffset At(DateOnly date, int hour, int minute = 0)
    {
        var local = date.ToDateTime(new TimeOnly(hour, minute));
        return new DateTimeOffset(local, _zone.GetUtcOffset(local));
    }

    public DateTimeOffset ToLocal(DateTimeOffset value) => TimeZoneInfo.ConvertTime(value, _zone);
}
