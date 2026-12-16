using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Portal.Infrastructure.Migrations.Postgres.Migrations
{
    /// <inheritdoc />
    public partial class DailySales : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "sales_entries",
                columns: table => new
                {
                    station_no = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    sales_date = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    station_name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    submitted_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    submitted_by = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    updated_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    updated_by = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_sales_entries", x => new { x.station_no, x.sales_date });
                });

            migrationBuilder.CreateTable(
                name: "sales_report_settings",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    deadline_hour = table.Column<int>(type: "integer", nullable: false),
                    edit_cutoff_days = table.Column<int>(type: "integer", nullable: false),
                    title1 = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    title2 = table.Column<string>(type: "character varying(300)", maxLength: 300, nullable: false),
                    notes = table.Column<string>(type: "character varying(4000)", maxLength: 4000, nullable: false),
                    updated_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    updated_by = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_sales_report_settings", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "sales_entry_lines",
                columns: table => new
                {
                    station_no = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    sales_date = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    product = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    subsidized = table.Column<int>(type: "integer", nullable: false),
                    non_subsidized = table.Column<int>(type: "integer", nullable: false),
                    fuel_cards = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_sales_entry_lines", x => new { x.station_no, x.sales_date, x.product });
                    table.ForeignKey(
                        name: "FK_sales_entry_lines_sales_entries_station_no_sales_date",
                        columns: x => new { x.station_no, x.sales_date },
                        principalTable: "sales_entries",
                        principalColumns: new[] { "station_no", "sales_date" },
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_sales_entries_sales_date",
                table: "sales_entries",
                column: "sales_date");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "sales_entry_lines");

            migrationBuilder.DropTable(
                name: "sales_report_settings");

            migrationBuilder.DropTable(
                name: "sales_entries");
        }
    }
}
