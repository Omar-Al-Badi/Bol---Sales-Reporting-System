namespace Portal.Domain.Entities;

public class UserRole
{
    public int UserId { get; set; }
    public required string Role { get; set; }

    public User User { get; set; } = null!;
}
