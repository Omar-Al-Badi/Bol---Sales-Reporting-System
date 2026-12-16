using Portal.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace Portal.Infrastructure.Data;

/// <summary>The Daily Sales database: its entries, its sign-in codes and SMS log, and a copy of Admin's directory.</summary>
public class SalesDbContext(DbContextOptions<SalesDbContext> options) : DirectoryDbContext(options)
{
    public DbSet<SalesEntry> SalesEntries => Set<SalesEntry>();
    public DbSet<SalesEntryLine> SalesEntryLines => Set<SalesEntryLine>();

    protected override bool IsDirectoryCopy => true;

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<SalesEntry>(e =>
        {
            e.ToTable("sales_entries");
            e.HasKey(x => new { x.StationNo, x.SalesDate });
            e.Property(x => x.StationNo).HasColumnName("station_no").HasMaxLength(50);
            e.Property(x => x.SalesDate).HasColumnName("sales_date").HasMaxLength(10).HasConversion(DateText());
            e.Property(x => x.StationName).HasColumnName("station_name").HasMaxLength(200).IsRequired();
            e.Property(x => x.SubmittedAt).HasColumnName("submitted_at").HasMaxLength(64).HasConversion(UtcText());
            e.Property(x => x.SubmittedBy).HasColumnName("submitted_by").HasMaxLength(200).IsRequired();
            e.Property(x => x.UpdatedAt).HasColumnName("updated_at").HasMaxLength(64).HasConversion(UtcText());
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
            e.Property(x => x.SalesDate).HasColumnName("sales_date").HasMaxLength(10).HasConversion(DateText());
            e.Property(x => x.Product).HasColumnName("product").HasMaxLength(16);
            e.Property(x => x.Subsidized).HasColumnName("subsidized");
            e.Property(x => x.NonSubsidized).HasColumnName("non_subsidized");
            e.Property(x => x.FuelCards).HasColumnName("fuel_cards");
            e.Ignore(x => x.Total);
        });
    }
}
