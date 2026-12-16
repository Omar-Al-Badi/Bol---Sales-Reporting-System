using Portal.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Portal.Infrastructure.Migrations.Postgres;

public sealed class PortalDbContextDesignTimeFactory : IDesignTimeDbContextFactory<PortalDbContext>
{
    public PortalDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<PortalDbContext>();
        optionsBuilder.UseNpgsql(
            "Host=localhost;Port=5432;Database=portal;Username=portal;Password=devpassword;",
            npgsql => npgsql.MigrationsAssembly(typeof(MigrationsPostgresAnchor).Assembly.GetName().Name));
        return new PortalDbContext(optionsBuilder.Options);
    }
}
