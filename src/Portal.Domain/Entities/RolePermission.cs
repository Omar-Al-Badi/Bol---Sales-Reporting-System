namespace Portal.Domain.Entities;

public class RolePermission
{
    public int RoleId { get; set; }
    public required string FeatureKey { get; set; }
    public bool CanRead { get; set; }
    public bool CanWrite { get; set; }
    public bool CanExecute { get; set; }

    public Role Role { get; set; } = null!;
}
