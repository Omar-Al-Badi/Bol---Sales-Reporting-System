using Portal.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Portal.Infrastructure.Migrations.SqlServer;

// Design-time contexts for `dotnet ef migrations add`, one per app database. Migrations go in Migrations/Admin,
// Migrations/Bol and Migrations/Sales; each database has its own history table (see DependencyInjection).

public sealed class AdminDesignTimeFactory : IDesignTimeDbContextFactory<PortalDbContext>
{
    public PortalDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<PortalDbContext>();
        optionsBuilder.UseSqlServer(
            "Server=localhost,1433;Database=Portal_Admin;User Id=sa;Password=YourStrong!Passw0rd;TrustServerCertificate=True",
            o => o.MigrationsAssembly(typeof(MigrationsSqlServerAnchor).Assembly.GetName().Name).MigrationsHistoryTable("__EFMigrationsHistory_Portal"));
        return new PortalDbContext(optionsBuilder.Options);
    }
}

public sealed class BolDesignTimeFactory : IDesignTimeDbContextFactory<BolDbContext>
{
    public BolDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<BolDbContext>();
        optionsBuilder.UseSqlServer(
            "Server=localhost,1433;Database=Portal_Bol;User Id=sa;Password=YourStrong!Passw0rd;TrustServerCertificate=True",
            o => o.MigrationsAssembly(typeof(MigrationsSqlServerAnchor).Assembly.GetName().Name).MigrationsHistoryTable("__EFMigrationsHistory_Bol"));
        return new BolDbContext(optionsBuilder.Options);
    }
}

public sealed class SalesDesignTimeFactory : IDesignTimeDbContextFactory<SalesDbContext>
{
    public SalesDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<SalesDbContext>();
        optionsBuilder.UseSqlServer(
            "Server=localhost,1433;Database=Portal_Sales;User Id=sa;Password=YourStrong!Passw0rd;TrustServerCertificate=True",
            o => o.MigrationsAssembly(typeof(MigrationsSqlServerAnchor).Assembly.GetName().Name).MigrationsHistoryTable("__EFMigrationsHistory_Sales"));
        return new SalesDbContext(optionsBuilder.Options);
    }
}
