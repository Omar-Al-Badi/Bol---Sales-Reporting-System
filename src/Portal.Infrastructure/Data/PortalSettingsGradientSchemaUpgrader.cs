using Portal.Application.Options;
using Portal.Domain.Constants;
using Microsoft.EntityFrameworkCore;

namespace Portal.Infrastructure.Data;

// The SQL below interpolates only PortalConstants.DefaultLightGradientStyle, a code constant ("soft"), never user input.
#pragma warning disable EF1002
internal static class PortalSettingsGradientSchemaUpgrader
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
        if (!await ColumnExistsAsync(db, "light_gradient_color", ct)
            || await ColumnExistsAsync(db, "upload_light_gradient_color", ct))
            return;

        var uploadDefaultStyle = PortalConstants.DefaultLightGradientStyle;
        await db.Database.ExecuteSqlRawAsync(
            $"""
             ALTER TABLE portal_settings ADD COLUMN upload_light_gradient_color TEXT NULL;
             ALTER TABLE portal_settings ADD COLUMN upload_light_gradient_style TEXT NOT NULL DEFAULT '{uploadDefaultStyle}';
             UPDATE portal_settings
             SET upload_light_gradient_color = light_gradient_color,
                 upload_light_gradient_style = COALESCE(NULLIF(light_gradient_style, ''), '{uploadDefaultStyle}');
             """,
            ct);
    }

    private static async Task UpgradeSqlServerAsync(PortalDbContext db, CancellationToken ct)
    {
        var uploadDefaultStyle = PortalConstants.DefaultLightGradientStyle;
        await db.Database.ExecuteSqlRawAsync(
            $"""
             IF COL_LENGTH('portal_settings', 'light_gradient_color') IS NOT NULL
                AND COL_LENGTH('portal_settings', 'upload_light_gradient_color') IS NULL
             BEGIN
                 ALTER TABLE portal_settings ADD upload_light_gradient_color nvarchar(32) NULL;
                 ALTER TABLE portal_settings ADD upload_light_gradient_style nvarchar(16) NOT NULL
                     CONSTRAINT DF_portal_settings_upload_light_gradient_style DEFAULT '{uploadDefaultStyle}';
                 UPDATE portal_settings
                 SET upload_light_gradient_color = light_gradient_color,
                     upload_light_gradient_style = COALESCE(NULLIF(light_gradient_style, ''), '{uploadDefaultStyle}');
             END
             """,
            ct);
    }

    private static async Task UpgradePostgresAsync(PortalDbContext db, CancellationToken ct)
    {
        var uploadDefaultStyle = PortalConstants.DefaultLightGradientStyle;
        await db.Database.ExecuteSqlRawAsync(
            $"""
             DO $$
             BEGIN
                 IF EXISTS (
                     SELECT 1 FROM information_schema.columns
                     WHERE table_name = 'portal_settings' AND column_name = 'light_gradient_color'
                 ) AND NOT EXISTS (
                     SELECT 1 FROM information_schema.columns
                     WHERE table_name = 'portal_settings' AND column_name = 'upload_light_gradient_color'
                 ) THEN
                     ALTER TABLE portal_settings ADD COLUMN upload_light_gradient_color character varying(32) NULL;
                     ALTER TABLE portal_settings ADD COLUMN upload_light_gradient_style character varying(16) NOT NULL DEFAULT '{uploadDefaultStyle}';
                     UPDATE portal_settings
                     SET upload_light_gradient_color = light_gradient_color,
                         upload_light_gradient_style = COALESCE(NULLIF(light_gradient_style, ''), '{uploadDefaultStyle}');
                 END IF;
             END $$;
             """,
            ct);
    }

    private static async Task UpgradeMySqlAsync(PortalDbContext db, CancellationToken ct)
    {
        var uploadDefaultStyle = PortalConstants.DefaultLightGradientStyle;
        await db.Database.ExecuteSqlRawAsync(
            $"""
             SET @has_legacy := (
                 SELECT COUNT(*) FROM information_schema.columns
                 WHERE table_schema = DATABASE()
                   AND table_name = 'portal_settings'
                   AND column_name = 'light_gradient_color'
             );
             SET @has_new := (
                 SELECT COUNT(*) FROM information_schema.columns
                 WHERE table_schema = DATABASE()
                   AND table_name = 'portal_settings'
                   AND column_name = 'upload_light_gradient_color'
             );
             SET @sql := IF(
                 @has_legacy > 0 AND @has_new = 0,
                 'ALTER TABLE portal_settings
                     ADD COLUMN upload_light_gradient_color varchar(32) NULL,
                     ADD COLUMN upload_light_gradient_style varchar(16) NOT NULL DEFAULT ''{uploadDefaultStyle}'';',
                 'SELECT 1');
             PREPARE stmt FROM @sql;
             EXECUTE stmt;
             DEALLOCATE PREPARE stmt;
             SET @sql := IF(
                 @has_legacy > 0 AND @has_new = 0,
                 'UPDATE portal_settings
                     SET upload_light_gradient_color = light_gradient_color,
                         upload_light_gradient_style = COALESCE(NULLIF(light_gradient_style, ''''), ''{uploadDefaultStyle}'');',
                 'SELECT 1');
             PREPARE stmt FROM @sql;
             EXECUTE stmt;
             DEALLOCATE PREPARE stmt;
             """,
            ct);
    }
}
#pragma warning restore EF1002
