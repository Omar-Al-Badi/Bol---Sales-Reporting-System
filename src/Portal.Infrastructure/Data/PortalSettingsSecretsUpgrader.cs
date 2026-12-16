using Portal.Application.Services;
using Microsoft.EntityFrameworkCore;

namespace Portal.Infrastructure.Data;

internal static class PortalSettingsSecretsUpgrader
{
    public static async Task UpgradeIfNeededAsync(
        PortalDbContext db,
        IPortalSecretProtector protector,
        CancellationToken ct = default)
    {
        var row = await db.PortalSettings.FirstOrDefaultAsync(x => x.Id == 1, ct);
        if (row is null)
            return;

        var smtp = protector.Protect(row.SmtpPassword);
        var sms = protector.Protect(row.SmsPassword);
        var token = protector.Protect(row.SmsApiToken);
        if (smtp == row.SmtpPassword && sms == row.SmsPassword && token == row.SmsApiToken)
            return;

        row.SmtpPassword = smtp;
        row.SmsPassword = sms;
        row.SmsApiToken = token;
        await db.SaveChangesAsync(ct);
    }
}
