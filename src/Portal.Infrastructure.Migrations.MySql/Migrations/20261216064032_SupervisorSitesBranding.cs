using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Portal.Infrastructure.Migrations.MySql.Migrations
{
    /// <inheritdoc />
    public partial class SupervisorSitesBranding : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "header_light_gradient_color",
                table: "portal_settings",
                type: "varchar(32)",
                maxLength: 32,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<string>(
                name: "header_light_gradient_style",
                table: "portal_settings",
                type: "varchar(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "flat")
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<int>(
                name: "failed_attempts",
                table: "operator_otps",
                type: "int",
                nullable: false,
                defaultValue: 0);

            migrationBuilder.AddColumn<DateTime>(
                name: "last_failed_at_utc",
                table: "operator_otps",
                type: "datetime(6)",
                nullable: true);

            // Existing sites keep their colour on the new supervisor header; codes become 6 digits.
            migrationBuilder.Sql("UPDATE portal_settings SET header_light_gradient_color = upload_light_gradient_color WHERE header_light_gradient_color IS NULL");
            migrationBuilder.Sql("UPDATE portal_settings SET otp_length = 6 WHERE otp_length < 6");
            // Built-in placeholder branding becomes the al Maha defaults; names a site set itself are kept.
            migrationBuilder.Sql("UPDATE portal_settings SET company_name = 'al Maha Petroleum Products Marketing Company' WHERE company_name = 'Generic Petroleum Marketing Company'");
            migrationBuilder.Sql("UPDATE portal_settings SET company_tagline = 'With you everywhere' WHERE company_tagline = 'Company Tagline'");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "header_light_gradient_color",
                table: "portal_settings");

            migrationBuilder.DropColumn(
                name: "header_light_gradient_style",
                table: "portal_settings");

            migrationBuilder.DropColumn(
                name: "failed_attempts",
                table: "operator_otps");

            migrationBuilder.DropColumn(
                name: "last_failed_at_utc",
                table: "operator_otps");
        }
    }
}
