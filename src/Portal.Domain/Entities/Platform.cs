namespace Portal.Domain.Entities;

public class Platform
{
    public int Id { get; set; }
    public required string Name { get; set; }
    public required string No { get; set; }
    public required string CreatedAt { get; set; }
    public required string UpdatedAt { get; set; }

    public ICollection<PlatformOperator> OperatorAssignments { get; set; } = [];
}
