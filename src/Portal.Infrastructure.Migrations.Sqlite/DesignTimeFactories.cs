using Portal.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Portal.Infrastructure.Migrations.Sqlite;

// Design-time contexts for `dotnet ef migrations add`, one per app database. Migrations go in Migrations/Admin,
// Migrations/Bol and Migrations/Sales; each database has its own history table (see DependencyInjection).

public sealed class AdminDesignTimeFactory : IDesignTimeDbContextFactory<PortalDbContext>
{
    public PortalDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<PortalDbContext>();
        optionsBuilder.UseSqlite(
            "Data Source=design-time-admin.db",
            o => o.MigrationsAssembly(typeof(MigrationsSqliteAnchor).Assembly.GetName().Name).MigrationsHistoryTable("__EFMigrationsHistory_Portal"));
        return new PortalDbContext(optionsBuilder.Options);
    }
}

public sealed class BolDesignTimeFactory : IDesignTimeDbContextFactory<BolDbContext>
{
    public BolDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<BolDbContext>();
        optionsBuilder.UseSqlite(
            "Data Source=design-time-bol.db",
            o => o.MigrationsAssembly(typeof(MigrationsSqliteAnchor).Assembly.GetName().Name).MigrationsHistoryTable("__EFMigrationsHistory_Bol"));
        return new BolDbContext(optionsBuilder.Options);
    }
}

public sealed class SalesDesignTimeFactory : IDesignTimeDbContextFactory<SalesDbContext>
{
    public SalesDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<SalesDbContext>();
        optionsBuilder.UseSqlite(
            "Data Source=design-time-sales.db",
            o => o.MigrationsAssembly(typeof(MigrationsSqliteAnchor).Assembly.GetName().Name).MigrationsHistoryTable("__EFMigrationsHistory_Sales"));
        return new SalesDbContext(optionsBuilder.Options);
    }
}
