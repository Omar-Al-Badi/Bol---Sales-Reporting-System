using Portal.Application.Options;
using Portal.Domain.Constants;
using Microsoft.EntityFrameworkCore;

namespace Portal.Infrastructure.Data;

internal static class PortalSettingsSmsAlertSchemaUpgrader
{
    public static async Task UpgradeIfNeededAsync(
        PortalDbContext db,
        string provider,
        CancellationToken ct = default)
    {
        if (!await db.Database.CanConnectAsync(ct))
            return;

        if (string.Equals(provider, DatabaseProviders.Sqlite, StringComparison.OrdinalIgnoreCase))
        {
            await UpgradeSqliteAsync(db, ct);
            return;
        }

        if (string.Equals(provider, DatabaseProviders.SqlServer, StringComparison.OrdinalIgnoreCase))
        {
            await UpgradeSqlServerAsync(db, ct);
            return;
        }

        if (string.Equals(provider, DatabaseProviders.Postgres, StringComparison.OrdinalIgnoreCase))
        {
            await UpgradePostgresAsync(db, ct);
            return;
        }

        if (string.Equals(provider, DatabaseProviders.MySql, StringComparison.OrdinalIgnoreCase))
        {
            await UpgradeMySqlAsync(db, ct);
        }
    }

    private static async Task<bool> ColumnExistsAsync(
        PortalDbContext db,
        string columnName,
        CancellationToken ct)
    {
        await db.Database.OpenConnectionAsync(ct);
        try
        {
            await using var command = db.Database.GetDbConnection().CreateCommand();
            command.CommandText =
                "SELECT COUNT(*) FROM pragma_table_info('portal_settings') WHERE name = $columnName";
            var parameter = command.CreateParameter();
            parameter.ParameterName = "$columnName";
            parameter.Value = columnName;
            command.Parameters.Add(parameter);
            var result = await command.ExecuteScalarAsync(ct);
            return Convert.ToInt64(result) > 0;
        }
        finally
        {
            await db.Database.CloseConnectionAsync();
        }
    }

    private static async Task UpgradeSqliteAsync(PortalDbContext db, CancellationToken ct)
    {
        if (!await ColumnExistsAsync(db, "sms_alert_emails", ct))
        {
            await db.Database.ExecuteSqlRawAsync(
                "ALTER TABLE portal_settings ADD COLUMN sms_alert_emails TEXT NOT NULL DEFAULT '[]';",
                ct);
        }

        if (!await ColumnExistsAsync(db, "sms_alert_failure_threshold", ct))
        {
            await db.Database.ExecuteSqlRawAsync(
                "ALTER TABLE portal_settings ADD COLUMN sms_alert_failure_threshold INTEGER NOT NULL DEFAULT "
                + PortalConstants.DefaultSmsAlertFailureThreshold + ";",
                ct);
        }

        if (!await ColumnExistsAsync(db, "sms_alert_cooldown_minutes", ct))
        {
            await db.Database.ExecuteSqlRawAsync(
                "ALTER TABLE portal_settings ADD COLUMN sms_alert_cooldown_minutes INTEGER NOT NULL DEFAULT "
                + PortalConstants.DefaultSmsAlertCooldownMinutes + ";",
                ct);
        }

        await db.Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS sms_delivery_logs (
                id INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
                phone_number TEXT NOT NULL,
                purpose TEXT NOT NULL,
                status TEXT NOT NULL,
                provider_error TEXT NULL,
                created_at TEXT NOT NULL
            );
            """,
            ct);
        await db.Database.ExecuteSqlRawAsync(
            "CREATE INDEX IF NOT EXISTS IX_sms_delivery_logs_created_at ON sms_delivery_logs (created_at);",
            ct);
    }

    private static async Task UpgradeSqlServerAsync(PortalDbContext db, CancellationToken ct)
    {
        await db.Database.ExecuteSqlRawAsync(
            """
            IF COL_LENGTH('portal_settings', 'sms_alert_emails') IS NULL
            BEGIN
                ALTER TABLE portal_settings ADD sms_alert_emails nvarchar(max) NOT NULL
                    CONSTRAINT DF_portal_settings_sms_alert_emails DEFAULT '[]';
            END
            """,
            ct);
        await db.Database.ExecuteSqlRawAsync(
            "IF COL_LENGTH('portal_settings', 'sms_alert_failure_threshold') IS NULL " +
            "ALTER TABLE portal_settings ADD sms_alert_failure_threshold int NOT NULL DEFAULT " +
            PortalConstants.DefaultSmsAlertFailureThreshold + ";",
            ct);
        await db.Database.ExecuteSqlRawAsync(
            "IF COL_LENGTH('portal_settings', 'sms_alert_cooldown_minutes') IS NULL " +
            "ALTER TABLE portal_settings ADD sms_alert_cooldown_minutes int NOT NULL DEFAULT " +
            PortalConstants.DefaultSmsAlertCooldownMinutes + ";",
            ct);
        await db.Database.ExecuteSqlRawAsync(
            """
            IF OBJECT_ID(N'sms_delivery_logs', N'U') IS NULL
            BEGIN
                CREATE TABLE sms_delivery_logs (
                    id int NOT NULL IDENTITY(1,1) PRIMARY KEY,
                    phone_number nvarchar(32) NOT NULL,
                    purpose nvarchar(32) NOT NULL,
                    status nvarchar(32) NOT NULL,
                    provider_error nvarchar(500) NULL,
                    created_at nvarchar(64) NOT NULL
                );
                CREATE INDEX IX_sms_delivery_logs_created_at ON sms_delivery_logs (created_at);
            END
            """,
            ct);
    }

    private static async Task UpgradePostgresAsync(PortalDbContext db, CancellationToken ct)
    {
        await db.Database.ExecuteSqlRawAsync(
            "ALTER TABLE portal_settings ADD COLUMN IF NOT EXISTS sms_alert_emails text NOT NULL DEFAULT '[]';",
            ct);
        await db.Database.ExecuteSqlRawAsync(
            "ALTER TABLE portal_settings ADD COLUMN IF NOT EXISTS sms_alert_failure_threshold integer NOT NULL DEFAULT "
            + PortalConstants.DefaultSmsAlertFailureThreshold + ";",
            ct);
        await db.Database.ExecuteSqlRawAsync(
            "ALTER TABLE portal_settings ADD COLUMN IF NOT EXISTS sms_alert_cooldown_minutes integer NOT NULL DEFAULT "
            + PortalConstants.DefaultSmsAlertCooldownMinutes + ";",
            ct);
        await db.Database.ExecuteSqlRawAsync(
            """
            CREATE TABLE IF NOT EXISTS sms_delivery_logs (
                id integer GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
                phone_number character varying(32) NOT NULL,
                purpose character varying(32) NOT NULL,
                status character varying(32) NOT NULL,
                provider_error character varying(500) NULL,
                created_at character varying(64) NOT NULL
            );
            """,
            ct);
        await db.Database.ExecuteSqlRawAsync(
            "CREATE INDEX IF NOT EXISTS IX_sms_delivery_logs_created_at ON sms_delivery_logs (created_at);",
            ct);
    }

    private static async Task UpgradeMySqlAsync(PortalDbContext db, CancellationToken ct)
    {
        await db.Database.ExecuteSqlRawAsync(
            """
            SET @has_column := (
                SELECT COUNT(*) FROM information_schema.columns
                WHERE table_schema = DATABASE()
                  AND table_name = 'portal_settings'
                  AND column_name = 'sms_alert_emails'
            );
            SET @sql := IF(
                @has_column = 0,
                'ALTER TABLE portal_settings ADD COLUMN sms_alert_emails longtext NOT NULL DEFAULT (''[]'')',
                'SELECT 1');
            PREPARE stmt FROM @sql;
            EXECUTE stmt;
            DEALLOCATE PREPARE stmt;
            """,
            ct);
        await db.Database.ExecuteSqlRawAsync(
            "SET @has_column := (" +
            "SELECT COUNT(*) FROM information_schema.columns " +
            "WHERE table_schema = DATABASE() AND table_name = 'portal_settings' " +
            "AND column_name = 'sms_alert_failure_threshold'); " +
            "SET @sql := IF(@has_column = 0, " +
            "'ALTER TABLE portal_settings ADD COLUMN sms_alert_failure_threshold int NOT NULL DEFAULT "
            + PortalConstants.DefaultSmsAlertFailureThreshold + "', 'SELECT 1'); " +
            "PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;",
            ct);
        await db.Database.ExecuteSqlRawAsync(
            "SET @has_column := (" +
            "SELECT COUNT(*) FROM information_schema.columns " +
            "WHERE table_schema = DATABASE() AND table_name = 'portal_settings' " +
            "AND column_name = 'sms_alert_cooldown_minutes'); " +
            "SET @sql := IF(@has_column = 0, " +
            "'ALTER TABLE portal_settings ADD COLUMN sms_alert_cooldown_minutes int NOT NULL DEFAULT "
            + PortalConstants.DefaultSmsAlertCooldownMinutes + "', 'SELECT 1'); " +
            "PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;",
            ct);
        await db.Database.ExecuteSqlRawAsync(
            """
            SET @has_table := (
                SELECT COUNT(*) FROM information_schema.tables
                WHERE table_schema = DATABASE()
                  AND table_name = 'sms_delivery_logs'
            );
            SET @sql := IF(
                @has_table = 0,
                'CREATE TABLE sms_delivery_logs (id int NOT NULL AUTO_INCREMENT PRIMARY KEY, phone_number varchar(32) NOT NULL, purpose varchar(32) NOT NULL, status varchar(32) NOT NULL, provider_error varchar(500) NULL, created_at varchar(64) NOT NULL, INDEX IX_sms_delivery_logs_created_at (created_at))',
                'SELECT 1');
            PREPARE stmt FROM @sql;
            EXECUTE stmt;
            DEALLOCATE PREPARE stmt;
            """,
            ct);
    }
}
