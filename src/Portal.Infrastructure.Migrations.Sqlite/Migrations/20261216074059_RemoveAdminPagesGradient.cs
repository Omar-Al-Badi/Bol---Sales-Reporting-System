using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Portal.Infrastructure.Migrations.Sqlite.Migrations
{
    /// <inheritdoc />
    public partial class RemoveAdminPagesGradient : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "admin_light_gradient_color",
                table: "portal_settings");

            migrationBuilder.DropColumn(
                name: "admin_light_gradient_style",
                table: "portal_settings");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "admin_light_gradient_color",
                table: "portal_settings",
                type: "TEXT",
                maxLength: 32,
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "admin_light_gradient_style",
                table: "portal_settings",
                type: "TEXT",
                maxLength: 16,
                nullable: false,
                defaultValue: "soft");
        }
    }
}
