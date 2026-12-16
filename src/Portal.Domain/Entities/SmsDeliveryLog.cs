namespace Portal.Domain.Entities;

public class SmsDeliveryLog
{
    public int Id { get; set; }
    public string PhoneNumber { get; set; } = "";
    public string Purpose { get; set; } = "";
    public string Status { get; set; } = "";
    public string? ProviderError { get; set; }
    public string CreatedAt { get; set; } = "";
}
