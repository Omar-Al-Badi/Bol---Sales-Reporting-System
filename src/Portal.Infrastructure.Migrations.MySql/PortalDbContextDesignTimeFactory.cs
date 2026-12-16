using Portal.Infrastructure.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Design;

namespace Portal.Infrastructure.Migrations.MySql;

public sealed class PortalDbContextDesignTimeFactory : IDesignTimeDbContextFactory<PortalDbContext>
{
    public PortalDbContext CreateDbContext(string[] args)
    {
        var optionsBuilder = new DbContextOptionsBuilder<PortalDbContext>();
        optionsBuilder.UseMySql(
            "Server=localhost;Port=3306;Database=portal;User=portal;Password=devpassword;",
            ServerVersion.Parse("8.4.0-mysql"),
            mysql => mysql.MigrationsAssembly(typeof(MigrationsMySqlAnchor).Assembly.GetName().Name));
        return new PortalDbContext(optionsBuilder.Options);
    }
}
