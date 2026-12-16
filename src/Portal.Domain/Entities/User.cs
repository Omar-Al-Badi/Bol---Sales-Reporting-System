namespace Portal.Domain.Entities;

public class User
{
    public int Id { get; set; }
    public required string Username { get; set; }
    public required string PasswordHash { get; set; }
    public required string Role { get; set; }
    public string? DisplayName { get; set; }
    public string? PhoneNumber { get; set; }
    public required string CreatedAt { get; set; }

    public ICollection<UserRole> UserRoles { get; set; } = [];
    public ICollection<PlatformOperator> PlatformAssignments { get; set; } = [];
}
