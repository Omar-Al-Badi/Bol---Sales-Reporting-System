using Portal.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Portal.Infrastructure.Migrations.SqlServer;

public sealed class PortalDbContextDesignTimeFactory : IDesignTimeDbContextFactory<PortalDbContext>
{
    public PortalDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<PortalDbContext>();
        optionsBuilder.UseSqlServer(
            "Server=localhost,1433;Database=Portal;User Id=sa;Password=YourStrong!Passw0rd;TrustServerCertificate=True",
            sql => sql.MigrationsAssembly(typeof(MigrationsSqlServerAnchor).Assembly.GetName().Name));
        return new PortalDbContext(optionsBuilder.Options);
    }
}
