using Microsoft.Extensions.Diagnostics.HealthChecks;
using Portal.Domain.Constants;
using Portal.Infrastructure.Data;
using Portal.Infrastructure.Services;

namespace Portal.Web.HealthChecks;

public sealed class SmsGatewayHealthCheck(SmsFailureTracker tracker) : IHealthCheck
{
    public Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        var failures = tracker.ConsecutiveFailures;
        var data = new Dictionary<string, object>
        {
            ["consecutive_failures"] = failures,
            ["last_success_utc"] = tracker.LastSuccessUtc == default ? "never" : tracker.LastSuccessUtc.ToString("o"),
            ["last_alert_utc"] = tracker.LastAlertUtc == default ? "never" : tracker.LastAlertUtc.ToString("o")
        };
        if (failures == 0)
            return Task.FromResult(HealthCheckResult.Healthy("No consecutive SMS failures", data));
        if (failures < PortalConstants.DefaultSmsAlertFailureThreshold)
            return Task.FromResult(HealthCheckResult.Degraded($"{failures} consecutive SMS send failure(s)", null, data));
        return Task.FromResult(HealthCheckResult.Unhealthy($"{failures} consecutive SMS send failure(s)", null, data));
    }
}

public sealed class DatabaseHealthCheck(DirectoryDbContext db) : IHealthCheck
{
    public async Task<HealthCheckResult> CheckHealthAsync(HealthCheckContext context, CancellationToken cancellationToken = default)
    {
        try
        {
            return await db.Database.CanConnectAsync(cancellationToken)
                ? HealthCheckResult.Healthy()
                : HealthCheckResult.Unhealthy("Cannot connect to the database");
        }
        catch (Exception ex)
        {
            return HealthCheckResult.Unhealthy("Database health check failed", ex);
        }
    }
}
