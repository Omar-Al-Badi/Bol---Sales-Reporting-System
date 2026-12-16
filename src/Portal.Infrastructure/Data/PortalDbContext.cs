using Portal.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Portal.Infrastructure.Data;

public class PortalDbContext(DbContextOptions<PortalDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<UserRole> UserRoles => Set<UserRole>();
    public DbSet<Product> Products => Set<Product>();
    public DbSet<Platform> Platforms => Set<Platform>();
    public DbSet<PlatformOperator> PlatformOperators => Set<PlatformOperator>();
    public DbSet<PortalSettings> PortalSettings => Set<PortalSettings>();
    public DbSet<OperatorOtp> OperatorOtps => Set<OperatorOtp>();
    public DbSet<SmsDeliveryLog> SmsDeliveryLogs => Set<SmsDeliveryLog>();
    public DbSet<Document> Documents => Set<Document>();
    public DbSet<Role> Roles => Set<Role>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<SalesEntry> SalesEntries => Set<SalesEntry>();
    public DbSet<SalesEntryLine> SalesEntryLines => Set<SalesEntryLine>();
    public DbSet<SalesReportSettings> SalesReportSettings => Set<SalesReportSettings>();

    private static DateOnly ParseDate(string value) =>
        DateOnly.ParseExact(value, "yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture);

    private static DateTimeOffset ParseUtc(string value) =>
        DateTimeOffset.Parse(value, System.Globalization.CultureInfo.InvariantCulture,
            System.Globalization.DateTimeStyles.AssumeUniversal | System.Globalization.DateTimeStyles.AdjustToUniversal);

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        // Daily Sales. Dates are stored as yyyy-MM-dd text and times as UTC ISO 8601 text, like the rest of the
        // schema, so they sort and compare the same way on every database provider.
        var salesDate = new Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateOnly, string>(
            d => d.ToString("yyyy-MM-dd", System.Globalization.CultureInfo.InvariantCulture),
            s => ParseDate(s));
        var salesTime = new Microsoft.EntityFrameworkCore.Storage.ValueConversion.ValueConverter<DateTimeOffset, string>(
            t => t.UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss'Z'", System.Globalization.CultureInfo.InvariantCulture),
            s => ParseUtc(s));

        modelBuilder.Entity<SalesEntry>(e =>
        {
            e.ToTable("sales_entries");
            e.HasKey(x => new { x.StationNo, x.SalesDate });
            e.Property(x => x.StationNo).HasColumnName("station_no").HasMaxLength(50);
            e.Property(x => x.SalesDate).HasColumnName("sales_date").HasMaxLength(10).HasConversion(salesDate);
            e.Property(x => x.StationName).HasColumnName("station_name").HasMaxLength(200).IsRequired();
            e.Property(x => x.SubmittedAt).HasColumnName("submitted_at").HasMaxLength(64).HasConversion(salesTime);
            e.Property(x => x.SubmittedBy).HasColumnName("submitted_by").HasMaxLength(200).IsRequired();
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at").HasMaxLength(64).HasConversion(salesTime);
            e.Property(x => x.UpdatedBy).HasColumnName("updated_by").HasMaxLength(200).IsRequired();
            e.HasIndex(x => x.SalesDate);
            e.Ignore(x => x.Total);
            e.HasMany(x => x.Lines).WithOne()
                .HasForeignKey(l => new { l.StationNo, l.SalesDate })
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<SalesEntryLine>(e =>
        {
            e.ToTable("sales_entry_lines");
            e.HasKey(x => new { x.StationNo, x.SalesDate, x.Product });
            e.Property(x => x.StationNo).HasColumnName("station_no").HasMaxLength(50);
            e.Property(x => x.SalesDate).HasColumnName("sales_date").HasMaxLength(10).HasConversion(salesDate);
            e.Property(x => x.Product).HasColumnName("product").HasMaxLength(16);
            e.Property(x => x.Subsidized).HasColumnName("subsidized");
            e.Property(x => x.NonSubsidized).HasColumnName("non_subsidized");
            e.Property(x => x.FuelCards).HasColumnName("fuel_cards");
            e.Ignore(x => x.Total);
        });

        modelBuilder.Entity<SalesReportSettings>(e =>
        {
            e.ToTable("sales_report_settings");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.DeadlineHour).HasColumnName("deadline_hour");
            e.Property(x => x.EditCutoffDays).HasColumnName("edit_cutoff_days");
            e.Property(x => x.Title1).HasColumnName("title1").HasMaxLength(300).IsRequired();
            e.Property(x => x.Title2).HasColumnName("title2").HasMaxLength(300).IsRequired();
            e.Property(x => x.Notes).HasColumnName("notes").HasMaxLength(4000).IsRequired();
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at").HasMaxLength(64).IsRequired();
            e.Property(x => x.UpdatedBy).HasColumnName("updated_by").HasMaxLength(200).IsRequired();
            e.Ignore(x => x.NoteLines);
        });

        modelBuilder.Entity<User>(e =>
        {
            e.ToTable("users");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.Username).HasColumnName("username").HasMaxLength(128).IsRequired();
            e.HasIndex(x => x.Username).IsUnique();
            e.Property(x => x.PasswordHash).HasColumnName("password_hash").HasMaxLength(256).IsRequired();
            e.Property(x => x.Role).HasColumnName("role").HasMaxLength(64).IsRequired();
            e.Property(x => x.DisplayName).HasColumnName("display_name").HasMaxLength(200);
            e.Property(x => x.PhoneNumber).HasColumnName("phone_number").HasMaxLength(32);
            e.Property(x => x.CreatedAt).HasColumnName("created_at").HasMaxLength(64).IsRequired();
            e.HasIndex(x => x.PhoneNumber).IsUnique()
                .HasFilter("phone_number IS NOT NULL AND phone_number != ''");
        });

        modelBuilder.Entity<PlatformOperator>(e =>
        {
            e.ToTable("platform_operators");
            e.HasKey(x => new { x.UserId, x.PlatformId });
            e.Property(x => x.UserId).HasColumnName("user_id");
            e.Property(x => x.PlatformId).HasColumnName("platform_id");
            e.HasOne(x => x.User).WithMany(x => x.PlatformAssignments).HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Platform).WithMany(x => x.OperatorAssignments).HasForeignKey(x => x.PlatformId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<UserRole>(e =>
        {
            e.ToTable("user_roles");
            e.HasKey(x => new { x.UserId, x.Role });
            e.Property(x => x.UserId).HasColumnName("user_id");
            e.Property(x => x.Role).HasColumnName("role").HasMaxLength(64);
            e.HasOne(x => x.User).WithMany(x => x.UserRoles).HasForeignKey(x => x.UserId)
                .OnDelete(DeleteBehavior.Cascade);
        });

        modelBuilder.Entity<Product>(e =>
        {
            e.ToTable("products");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.Name).HasColumnName("name").HasMaxLength(100).IsRequired();
            e.HasIndex(x => x.Name).IsUnique();
            e.Property(x => x.CreatedAt).HasColumnName("created_at").HasMaxLength(64).IsRequired();
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at").HasMaxLength(64).IsRequired();
        });

        modelBuilder.Entity<Platform>(e =>
        {
            e.ToTable("platforms");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.Name).HasColumnName("name").HasMaxLength(200).IsRequired();
            e.HasIndex(x => x.Name).IsUnique();
            e.Property(x => x.No).HasColumnName("no").HasMaxLength(50).IsRequired();
            e.HasIndex(x => x.No).IsUnique();
            e.Property(x => x.CreatedAt).HasColumnName("created_at").HasMaxLength(64).IsRequired();
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at").HasMaxLength(64).IsRequired();
        });

        modelBuilder.Entity<PortalSettings>(e =>
        {
            e.ToTable("portal_settings");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedNever();
            e.Property(x => x.CompanyName).HasColumnName("company_name").HasMaxLength(200).IsRequired();
            e.Property(x => x.CompanyTagline).HasColumnName("company_tagline").HasMaxLength(200).IsRequired();
            e.Property(x => x.LogoPath).HasColumnName("logo_path").HasMaxLength(500).IsRequired();
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at").HasMaxLength(64).IsRequired();
            e.Property(x => x.DocumentEmails).HasColumnName("document_emails").IsRequired();
            e.Property(x => x.UploadLightGradientColor).HasColumnName("upload_light_gradient_color").HasMaxLength(32);
            e.Property(x => x.UploadLightGradientStyle).HasColumnName("upload_light_gradient_style").HasMaxLength(16).IsRequired();
            e.Property(x => x.HeaderLightGradientColor).HasColumnName("header_light_gradient_color").HasMaxLength(32);
            e.Property(x => x.HeaderLightGradientStyle).HasColumnName("header_light_gradient_style").HasMaxLength(16).IsRequired();
            e.Property(x => x.EmailEnabled).HasColumnName("email_enabled");
            e.Property(x => x.SmtpProvider).HasColumnName("smtp_provider").HasMaxLength(64).IsRequired();
            e.Property(x => x.SmtpServer).HasColumnName("smtp_server").HasMaxLength(256).IsRequired();
            e.Property(x => x.SmtpPort).HasColumnName("smtp_port");
            e.Property(x => x.SmtpUsername).HasColumnName("smtp_username").HasMaxLength(256).IsRequired();
            e.Property(x => x.SmtpPassword).HasColumnName("smtp_password").IsRequired();
            e.Property(x => x.SmtpEnableSsl).HasColumnName("smtp_enable_ssl");
            e.Property(x => x.EmailFrom).HasColumnName("email_from").HasMaxLength(256).IsRequired();
            e.Property(x => x.EmailSubject).HasColumnName("email_subject").HasMaxLength(500).IsRequired();
            e.Property(x => x.EmailSubjectParts).HasColumnName("email_subject_parts").IsRequired();
            e.Property(x => x.PdfAttachmentNameParts).HasColumnName("pdf_attachment_name_parts").IsRequired();
            e.Property(x => x.PdfAttachmentCustomText).HasColumnName("pdf_attachment_custom_text").HasMaxLength(500).IsRequired();
            e.Property(x => x.EmailBody).HasColumnName("email_body").IsRequired();
            e.Property(x => x.StorePdfsOnServer).HasColumnName("store_pdfs_on_server");
            e.Property(x => x.SmsProvider).HasColumnName("sms_provider").HasMaxLength(64).IsRequired();
            e.Property(x => x.SmsApiUrl).HasColumnName("sms_api_url").HasMaxLength(500).IsRequired();
            e.Property(x => x.SmsUserId).HasColumnName("sms_user_id").HasMaxLength(128).IsRequired();
            e.Property(x => x.SmsPassword).HasColumnName("sms_password").IsRequired();
            e.Property(x => x.SmsHeader).HasColumnName("sms_header").HasMaxLength(128).IsRequired();
            e.Property(x => x.SmsLang).HasColumnName("sms_lang");
            e.Property(x => x.SmsApiToken).HasColumnName("sms_api_token").IsRequired();
            e.Property(x => x.SmsApiSender).HasColumnName("sms_api_sender").HasMaxLength(128).IsRequired();
            e.Property(x => x.SmsAlertEmails).HasColumnName("sms_alert_emails").IsRequired();
            e.Property(x => x.SmsAlertFailureThreshold).HasColumnName("sms_alert_failure_threshold");
            e.Property(x => x.SmsAlertCooldownMinutes).HasColumnName("sms_alert_cooldown_minutes");
            e.Property(x => x.OtpTtlSeconds).HasColumnName("otp_ttl_seconds");
            e.Property(x => x.OtpCooldownSeconds).HasColumnName("otp_cooldown_seconds");
            e.Property(x => x.OtpLength).HasColumnName("otp_length");
        });

        modelBuilder.Entity<OperatorOtp>(e =>
        {
            e.ToTable("operator_otps");
            e.HasKey(x => x.PhoneNumber);
            e.Property(x => x.PhoneNumber).HasColumnName("phone_number").HasMaxLength(32);
            e.Property(x => x.OtpHash).HasColumnName("otp_hash").HasMaxLength(256).IsRequired();
            e.Property(x => x.ExpiresAt).HasColumnName("expires_at").HasMaxLength(64).IsRequired();
            e.Property(x => x.CreatedAt).HasColumnName("created_at").HasMaxLength(64).IsRequired();
            e.Property(x => x.FailedAttempts).HasColumnName("failed_attempts");
            e.Property(x => x.LastFailedAtUtc).HasColumnName("last_failed_at_utc");
        });

        modelBuilder.Entity<SmsDeliveryLog>(e =>
        {
            e.ToTable("sms_delivery_logs");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id").ValueGeneratedOnAdd();
            e.Property(x => x.PhoneNumber).HasColumnName("phone_number").HasMaxLength(32).IsRequired();
            e.Property(x => x.Purpose).HasColumnName("purpose").HasMaxLength(32).IsRequired();
            e.Property(x => x.Status).HasColumnName("status").HasMaxLength(32).IsRequired();
            e.Property(x => x.ProviderError).HasColumnName("provider_error").HasMaxLength(500);
            e.Property(x => x.CreatedAt).HasColumnName("created_at").HasMaxLength(64).IsRequired();
            e.HasIndex(x => x.CreatedAt);
        });

        modelBuilder.Entity<Document>(e =>
        {
            e.ToTable("documents");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.ShipmentNo).HasColumnName("shipment_no").HasMaxLength(50).IsRequired();
            e.Property(x => x.PlatformNo).HasColumnName("platform_no").HasMaxLength(50).IsRequired();
            e.Property(x => x.PlatformName).HasColumnName("platform_name").HasMaxLength(200).IsRequired();
            e.Property(x => x.SubmittedByUserId).HasColumnName("submitted_by_user_id");
            e.Property(x => x.SubmittedByDisplayName).HasColumnName("submitted_by_display_name").HasMaxLength(200).IsRequired();
            e.Property(x => x.SubmittedAt).HasColumnName("submitted_at").HasMaxLength(64).IsRequired();
            e.Property(x => x.EmailSent).HasColumnName("email_sent");
            e.Property(x => x.EmailError).HasColumnName("email_error").HasMaxLength(500);
            e.Property(x => x.ShortagesJson).HasColumnName("shortages_json").IsRequired();
            e.Property(x => x.CropCornersJson).HasColumnName("crop_corners_json").IsRequired();
            e.Property(x => x.OriginalCropCornersJson).HasColumnName("original_crop_corners_json").IsRequired();
            e.Property(x => x.OriginalImagePath).HasColumnName("original_image_path").HasMaxLength(500).IsRequired();
            e.Property(x => x.PdfFileName).HasColumnName("pdf_file_name").HasMaxLength(500);
            e.Property(x => x.CropUpdatedAt).HasColumnName("crop_updated_at").HasMaxLength(64);
            e.Property(x => x.CropUpdatedByUserId).HasColumnName("crop_updated_by_user_id");
            e.HasOne(x => x.SubmittedByUser).WithMany().HasForeignKey(x => x.SubmittedByUserId)
                .OnDelete(DeleteBehavior.Restrict);
            e.HasOne(x => x.CropUpdatedByUser).WithMany().HasForeignKey(x => x.CropUpdatedByUserId)
                .OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(x => x.SubmittedAt);
        });

        modelBuilder.Entity<Role>(e =>
        {
            e.ToTable("roles");
            e.HasKey(x => x.Id);
            e.Property(x => x.Id).HasColumnName("id");
            e.Property(x => x.Slug).HasColumnName("slug").HasMaxLength(64).IsRequired();
            e.HasIndex(x => x.Slug).IsUnique();
            e.Property(x => x.DisplayName).HasColumnName("display_name").HasMaxLength(200).IsRequired();
            e.Property(x => x.IsSystem).HasColumnName("is_system");
            e.Property(x => x.IsImmutable).HasColumnName("is_immutable");
            e.Property(x => x.LoginMethod).HasColumnName("login_method").HasMaxLength(16).IsRequired();
            e.Property(x => x.CanHavePlatform).HasColumnName("can_have_platform");
            e.Property(x => x.CreatedAt).HasColumnName("created_at").HasMaxLength(64).IsRequired();
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at").HasMaxLength(64).IsRequired();
        });

        modelBuilder.Entity<RolePermission>(e =>
        {
            e.ToTable("role_permissions");
            e.HasKey(x => new { x.RoleId, x.FeatureKey });
            e.Property(x => x.RoleId).HasColumnName("role_id");
            e.Property(x => x.FeatureKey).HasColumnName("feature_key").HasMaxLength(64).IsRequired();
            e.Property(x => x.CanRead).HasColumnName("can_read");
            e.Property(x => x.CanWrite).HasColumnName("can_write");
            e.Property(x => x.CanExecute).HasColumnName("can_execute");
            e.HasOne(x => x.Role).WithMany(x => x.Permissions).HasForeignKey(x => x.RoleId)
                .OnDelete(DeleteBehavior.Cascade);
        });
    }
}
