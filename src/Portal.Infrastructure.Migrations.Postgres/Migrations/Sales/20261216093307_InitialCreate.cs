using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Portal.Infrastructure.Migrations.Postgres.Migrations.Sales
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "operator_otps",
                columns: table => new
                {
                    phone_number = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    otp_hash = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    expires_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    created_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    failed_attempts = table.Column<int>(type: "integer", nullable: false),
                    last_failed_at_utc = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_operator_otps", x => x.phone_number);
                });

            migrationBuilder.CreateTable(
                name: "platforms",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    no = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    created_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    updated_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_platforms", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "portal_settings",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    company_name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    company_tagline = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    logo_content = table.Column<byte[]>(type: "bytea", nullable: true),
                    logo_content_type = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: true),
                    logo_path = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    updated_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    document_emails = table.Column<string>(type: "text", nullable: false),
                    upload_light_gradient_color = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    upload_light_gradient_style = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    header_light_gradient_color = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    header_light_gradient_style = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    email_enabled = table.Column<bool>(type: "boolean", nullable: false),
                    smtp_provider = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    smtp_server = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    smtp_port = table.Column<int>(type: "integer", nullable: false),
                    smtp_username = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    smtp_password = table.Column<string>(type: "text", nullable: false),
                    smtp_enable_ssl = table.Column<bool>(type: "boolean", nullable: false),
                    email_from = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    email_subject = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    email_subject_parts = table.Column<string>(type: "text", nullable: false),
                    pdf_attachment_name_parts = table.Column<string>(type: "text", nullable: false),
                    pdf_attachment_custom_text = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    email_body = table.Column<string>(type: "text", nullable: false),
                    store_pdfs_on_server = table.Column<bool>(type: "boolean", nullable: false),
                    sms_provider = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    sms_api_url = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: false),
                    sms_user_id = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    sms_password = table.Column<string>(type: "text", nullable: false),
                    sms_header = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    sms_lang = table.Column<int>(type: "integer", nullable: false),
                    sms_api_token = table.Column<string>(type: "text", nullable: false),
                    sms_api_sender = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    sms_alert_emails = table.Column<string>(type: "text", nullable: false),
                    sms_alert_failure_threshold = table.Column<int>(type: "integer", nullable: false),
                    sms_alert_cooldown_minutes = table.Column<int>(type: "integer", nullable: false),
                    otp_ttl_seconds = table.Column<int>(type: "integer", nullable: false),
                    otp_cooldown_seconds = table.Column<int>(type: "integer", nullable: false),
                    otp_length = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_portal_settings", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "products",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    name = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: false),
                    created_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    updated_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_products", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "roles",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    slug = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    display_name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    is_system = table.Column<bool>(type: "boolean", nullable: false),
                    is_immutable = table.Column<bool>(type: "boolean", nullable: false),
                    login_method = table.Column<string>(type: "character varying(16)", maxLength: 16, nullable: false),
                    can_have_platform = table.Column<bool>(type: "boolean", nullable: false),
                    created_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    updated_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_roles", x => x.id);
                });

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
                name: "sms_delivery_logs",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    phone_number = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    purpose = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    status = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: false),
                    provider_error = table.Column<string>(type: "character varying(500)", maxLength: 500, nullable: true),
                    created_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_sms_delivery_logs", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "users",
                columns: table => new
                {
                    id = table.Column<int>(type: "integer", nullable: false),
                    username = table.Column<string>(type: "character varying(128)", maxLength: 128, nullable: false),
                    password_hash = table.Column<string>(type: "character varying(256)", maxLength: 256, nullable: false),
                    role = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    display_name = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    phone_number = table.Column<string>(type: "character varying(32)", maxLength: 32, nullable: true),
                    created_at = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_users", x => x.id);
                });

            migrationBuilder.CreateTable(
                name: "role_permissions",
                columns: table => new
                {
                    role_id = table.Column<int>(type: "integer", nullable: false),
                    feature_key = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false),
                    can_read = table.Column<bool>(type: "boolean", nullable: false),
                    can_write = table.Column<bool>(type: "boolean", nullable: false),
                    can_execute = table.Column<bool>(type: "boolean", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_role_permissions", x => new { x.role_id, x.feature_key });
                    table.ForeignKey(
                        name: "FK_role_permissions_roles_role_id",
                        column: x => x.role_id,
                        principalTable: "roles",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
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

            migrationBuilder.CreateTable(
                name: "platform_operators",
                columns: table => new
                {
                    user_id = table.Column<int>(type: "integer", nullable: false),
                    platform_id = table.Column<int>(type: "integer", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_platform_operators", x => new { x.user_id, x.platform_id });
                    table.ForeignKey(
                        name: "FK_platform_operators_platforms_platform_id",
                        column: x => x.platform_id,
                        principalTable: "platforms",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_platform_operators_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "user_roles",
                columns: table => new
                {
                    user_id = table.Column<int>(type: "integer", nullable: false),
                    role = table.Column<string>(type: "character varying(64)", maxLength: 64, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_user_roles", x => new { x.user_id, x.role });
                    table.ForeignKey(
                        name: "FK_user_roles_users_user_id",
                        column: x => x.user_id,
                        principalTable: "users",
                        principalColumn: "id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_platform_operators_platform_id",
                table: "platform_operators",
                column: "platform_id");

            migrationBuilder.CreateIndex(
                name: "IX_platforms_name",
                table: "platforms",
                column: "name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_platforms_no",
                table: "platforms",
                column: "no",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_products_name",
                table: "products",
                column: "name",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_roles_slug",
                table: "roles",
                column: "slug",
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_sales_entries_sales_date",
                table: "sales_entries",
                column: "sales_date");

            migrationBuilder.CreateIndex(
                name: "IX_sms_delivery_logs_created_at",
                table: "sms_delivery_logs",
                column: "created_at");

            migrationBuilder.CreateIndex(
                name: "IX_users_phone_number",
                table: "users",
                column: "phone_number",
                unique: true,
                filter: "phone_number IS NOT NULL AND phone_number != ''");

            migrationBuilder.CreateIndex(
                name: "IX_users_username",
                table: "users",
                column: "username",
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "operator_otps");

            migrationBuilder.DropTable(
                name: "platform_operators");

            migrationBuilder.DropTable(
                name: "portal_settings");

            migrationBuilder.DropTable(
                name: "products");

            migrationBuilder.DropTable(
                name: "role_permissions");

            migrationBuilder.DropTable(
                name: "sales_entry_lines");

            migrationBuilder.DropTable(
                name: "sales_report_settings");

            migrationBuilder.DropTable(
                name: "sms_delivery_logs");

            migrationBuilder.DropTable(
                name: "user_roles");

            migrationBuilder.DropTable(
                name: "platforms");

            migrationBuilder.DropTable(
                name: "roles");

            migrationBuilder.DropTable(
                name: "sales_entries");

            migrationBuilder.DropTable(
                name: "users");
        }
    }
}
