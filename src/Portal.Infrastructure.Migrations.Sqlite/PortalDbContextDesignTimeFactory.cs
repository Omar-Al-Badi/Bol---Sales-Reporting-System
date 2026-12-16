using Portal.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Portal.Infrastructure.Migrations.Sqlite;

public sealed class PortalDbContextDesignTimeFactory : IDesignTimeDbContextFactory<PortalDbContext>
{
    public PortalDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<PortalDbContext>();
        optionsBuilder.UseSqlite(
            "Data Source=../../Portal.Web/data/portal-design-time.db",
            sqlite => sqlite.MigrationsAssembly(typeof(MigrationsSqliteAnchor).Assembly.GetName().Name));
        return new PortalDbContext(optionsBuilder.Options);
    }
}
