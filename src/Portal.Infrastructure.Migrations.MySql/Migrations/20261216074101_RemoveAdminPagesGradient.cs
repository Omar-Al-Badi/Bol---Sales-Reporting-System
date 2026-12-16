using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Portal.Infrastructure.Migrations.MySql.Migrations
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
                type: "varchar(32)",
                maxLength: 32,
                nullable: true)
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.AddColumn<string>(
                name: "admin_light_gradient_style",
                table: "portal_settings",
                type: "varchar(16)",
                maxLength: 16,
                nullable: false,
                defaultValue: "soft")
                .Annotation("MySql:CharSet", "utf8mb4");
        }
    }
}
