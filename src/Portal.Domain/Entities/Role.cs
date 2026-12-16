namespace Portal.Domain.Entities;

public class Role
{
    public int Id { get; set; }
    public required string Slug { get; set; }
    public required string DisplayName { get; set; }
    public bool IsSystem { get; set; }
    public bool IsImmutable { get; set; }
    public required string LoginMethod { get; set; }
    public bool CanHavePlatform { get; set; }
    public required string CreatedAt { get; set; }
    public required string UpdatedAt { get; set; }

    public ICollection<RolePermission> Permissions { get; set; } = [];
}
