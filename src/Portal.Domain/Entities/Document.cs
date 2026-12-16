namespace Portal.Domain.Entities;

public class Document
{
    public int Id { get; set; }
    public required string ShipmentNo { get; set; }
    public string PlatformNo { get; set; } = "";
    public string PlatformName { get; set; } = "";
    public int SubmittedByUserId { get; set; }
    public required string SubmittedByDisplayName { get; set; }
    public required string SubmittedAt { get; set; }
    public bool EmailSent { get; set; }
    public string? EmailError { get; set; }
    public string ShortagesJson { get; set; } = "[]";
    public string CropCornersJson { get; set; } = "{}";
    public string OriginalCropCornersJson { get; set; } = "{}";
    public required string OriginalImagePath { get; set; }
    public string? PdfFileName { get; set; }
    public string? CropUpdatedAt { get; set; }
    public int? CropUpdatedByUserId { get; set; }

    public User? SubmittedByUser { get; set; }
    public User? CropUpdatedByUser { get; set; }
}
