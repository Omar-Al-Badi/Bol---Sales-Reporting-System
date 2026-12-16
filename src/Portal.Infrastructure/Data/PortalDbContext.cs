using Microsoft.EntityFrameworkCore;

namespace Portal.Infrastructure.Data;

/// <summary>Admin's database: the directory (see <see cref="DirectoryDbContext"/>) and Admin's own sign-in codes and SMS log.</summary>
public class PortalDbContext(DbContextOptions<PortalDbContext> options) : DirectoryDbContext(options);
