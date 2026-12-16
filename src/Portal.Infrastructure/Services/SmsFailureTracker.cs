namespace Portal.Infrastructure.Services;

public sealed class SmsFailureTracker
{
    private readonly object _lock = new();
    private int _consecutiveFailures;
    private DateTime _lastSuccessUtc;
    private DateTime _lastAlertUtc;

    public int ConsecutiveFailures
    {
        get { lock (_lock) return _consecutiveFailures; }
    }

    public DateTime LastSuccessUtc
    {
        get { lock (_lock) return _lastSuccessUtc; }
    }

    public DateTime LastAlertUtc
    {
        get { lock (_lock) return _lastAlertUtc; }
    }

    public void RecordSuccess()
    {
        lock (_lock)
        {
            _consecutiveFailures = 0;
            _lastSuccessUtc = DateTime.UtcNow;
        }
    }

    public void RecordFailure()
    {
        lock (_lock)
        {
            _consecutiveFailures++;
        }
    }

    public bool ShouldAlert(int threshold, int cooldownMinutes)
    {
        lock (_lock)
        {
            if (_consecutiveFailures < threshold) return false;
            var now = DateTime.UtcNow;
            if (_lastAlertUtc != default && now - _lastAlertUtc < TimeSpan.FromMinutes(cooldownMinutes))
                return false;
            _lastAlertUtc = now;
            return true;
        }
    }
}
