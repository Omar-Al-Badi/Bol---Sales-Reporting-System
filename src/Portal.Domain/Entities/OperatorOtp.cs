namespace Portal.Domain.Entities;

public class OperatorOtp
{
    public required string PhoneNumber { get; set; }
    public required string OtpHash { get; set; }
    public required string ExpiresAt { get; set; }
    public required string CreatedAt { get; set; }
    public int FailedAttempts { get; set; }
    /// <summary>When the latest wrong code was entered; the count expires OtpLockoutMinutes later.</summary>
    public DateTime? LastFailedAtUtc { get; set; }
}
