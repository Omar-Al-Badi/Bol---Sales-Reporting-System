namespace Portal.Domain.Entities;

public class PlatformOperator
{
    public int UserId { get; set; }
    public int PlatformId { get; set; }

    public User User { get; set; } = null!;
    public Platform Platform { get; set; } = null!;
}
