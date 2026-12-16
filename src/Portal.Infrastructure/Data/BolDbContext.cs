using Portal.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Portal.Infrastructure.Data;

/// <summary>
/// The Bill of Lading database: its documents, its sign-in codes and SMS log, and a copy of Admin's directory.
/// Documents keep the supervisor's id and name as plain values; the supervisor lives in Admin's database.
/// </summary>
public class BolDbContext(DbContextOptions<BolDbContext> options) : DirectoryDbContext(options)
{
    public DbSet<Document> Documents => Set<Document>();

    protected override bool IsDirectoryCopy => true;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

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
            e.HasIndex(x => x.SubmittedAt);
        });
    }
}
