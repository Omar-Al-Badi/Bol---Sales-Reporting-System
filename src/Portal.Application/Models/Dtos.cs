namespace Portal.Application.Models;

public record FeatureAccessDto(bool Read, bool Write, bool Execute);

public record FeatureDefinitionDto(
    string Key,
    string Label,
    bool HasRead,
    bool HasWrite,
    bool HasExecute,
    bool SuperadminConfigurable = false);

public record UserDto(
    int Id,
    string Username,
    string DisplayName,
    string PhoneNumber,
    string Role,
    IReadOnlyList<string> Roles,
    IReadOnlyList<AssignedPlatformDto> AssignedPlatforms,
    string CreatedAt,
    string RoleDisplayName = "",
    string LoginMethod = "password",
    bool CanHavePlatform = false,
    bool IsSuperadmin = false,
    IReadOnlyDictionary<string, FeatureAccessDto>? Permissions = null);

public record RoleDto(
    int Id,
    string Slug,
    string DisplayName,
    bool IsSystem,
    bool IsImmutable,
    string LoginMethod,
    bool CanHavePlatform,
    IReadOnlyDictionary<string, FeatureAccessDto> Permissions,
    int UserCount,
    string CreatedAt,
    string UpdatedAt);

public record RoleOptionDto(
    string Slug,
    string DisplayName,
    string LoginMethod,
    bool CanHavePlatform);

public record RolesListResponse(
    IReadOnlyList<FeatureDefinitionDto> Catalog,
    IReadOnlyList<RoleDto> Roles);

public record RoleOptionsResponse(IReadOnlyList<RoleOptionDto> Roles);

public record RoleResponse(RoleDto Role);

public record AssignedPlatformDto(int Id, string Name, string No);

public record OperatorBriefDto(int Id, string DisplayName, string PhoneNumber);

public record PlatformDto(int Id, string Name, string No, string CreatedAt, string UpdatedAt);

public record PlatformAdminDto(
    int Id,
    string Name,
    string No,
    string CreatedAt,
    string UpdatedAt,
    IReadOnlyList<OperatorBriefDto> Operators);

public record ProductDto(int Id, string Name, string CreatedAt, string UpdatedAt);

public record EmailSubjectPartDto(string Id, bool Enabled);

public record PortalSettingsDto(
    string CompanyName,
    string CompanyTagline,
    string LogoPath,
    string? UpdatedAt,
    string? UploadLightGradientColor = null,
    string? UploadLightGradientStyle = null,
    IReadOnlyList<string>? DocumentEmails = null,
    bool? EmailEnabled = null,
    string? SmtpProvider = null,
    string? SmtpServer = null,
    int? SmtpPort = null,
    string? SmtpUsername = null,
    bool? SmtpEnableSsl = null,
    string? EmailFrom = null,
    string? EmailSubject = null,
    IReadOnlyList<EmailSubjectPartDto>? EmailSubjectParts = null,
    IReadOnlyList<EmailSubjectPartDto>? PdfAttachmentNameParts = null,
    string? PdfAttachmentCustomText = null,
    string? EmailBody = null,
    bool? SmtpPasswordSet = null,
    bool? StorePdfsOnServer = null,
    bool? EmailConfigured = null,
    string? SmsProvider = null,
    string? SmsApiUrl = null,
    string? SmsUserId = null,
    string? SmsHeader = null,
    int? SmsLang = null,
    string? SmsApiSender = null,
    int? OtpTtlSeconds = null,
    int? OtpCooldownSeconds = null,
    int? OtpLength = null,
    bool? SmsPasswordSet = null,
    bool? SmsApiTokenSet = null,
    bool? OtpConfigured = null,
    string? SmsDefaultCountryCode = null,
    bool? TestMode = null,
    IReadOnlyList<string>? SmsAlertEmails = null,
    int? SmsAlertFailureThreshold = null,
    int? SmsAlertCooldownMinutes = null,
    string? HeaderLightGradientColor = null,
    string? HeaderLightGradientStyle = null);

public record SessionPayload(int Uid, string U, string Role, long Exp);

public record ApiError(string Error);

public record ApiOk(bool Ok);

public record LoginResponse(bool Ok, UserDto User);

public record MeResponse(UserDto User, UiFlagsDto? Ui = null);

public record UsersResponse(IReadOnlyList<UserDto> Users);

public record PagedUsersResponse(
    IReadOnlyList<UserDto> Users,
    int Total,
    int Page,
    int PageSize);

public record UserResponse(UserDto User);

public record ProductsResponse(IReadOnlyList<ProductDto> Products);

public record PagedProductsResponse(
    IReadOnlyList<ProductDto> Products,
    int Total,
    int Page,
    int PageSize);

public record ProductResponse(ProductDto Product);

public record PlatformsResponse(IReadOnlyList<PlatformDto> Platforms);

public record PlatformsAdminResponse(IReadOnlyList<PlatformAdminDto> Platforms);

public record PagedPlatformsAdminResponse(
    IReadOnlyList<PlatformAdminDto> Platforms,
    int Total,
    int Page,
    int PageSize);

public record PlatformResponse(PlatformDto Platform);

public record PortalSettingsResponse(PortalSettingsDto Settings, bool? TestMode = null, UiFlagsDto? Ui = null);

public record UiFlagsDto(
    bool ShowTestModeIndicator,
    bool AllowDocumentFileUpload,
    bool ShowMailtrapProvider);

public record PortalSettingsUpdateResponse(bool Ok, PortalSettingsDto Settings);

public record OtpRequestResponse(bool Ok, bool TestMode, string Message);

public record DocumentUploadResponse(bool Ok, string Message, bool EmailSent, string? EmailError = null);

public record DocumentDto(
    int Id,
    string ShipmentNo,
    string PlatformNo,
    string PlatformName,
    string SubmittedByDisplayName,
    string SubmittedAt,
    bool EmailSent,
    string? EmailError,
    string ShortagesJson,
    string CropCornersJson,
    string OriginalCropCornersJson,
    bool HasPdf,
    bool HasOriginal,
    string? CropUpdatedAt);

public record PagedDocumentsResponse(
    IReadOnlyList<DocumentDto> Documents,
    int Total,
    int Page,
    int PageSize);

public record DocumentStatisticsProductDto(int? ProductId, string Name, decimal Received, decimal Lost);

public record DocumentStatisticsOperatorLossDto(int UserId, string DisplayName, decimal Lost);

public record DocumentStatisticsPlatformLossDto(string PlatformNo, string PlatformName, decimal Lost);

public record DocumentStatisticsResponse(
    string Period,
    string PeriodStart,
    string PeriodEnd,
    int DeliveryCount,
    IReadOnlyList<DocumentStatisticsProductDto> Products,
    IReadOnlyList<DocumentStatisticsOperatorLossDto> OperatorsByLost,
    IReadOnlyList<DocumentStatisticsPlatformLossDto> PlatformsByLost);

public record DocumentResponse(
    DocumentDto Document,
    int? PrevId = null,
    int? NextId = null,
    int Position = 0,
    int Total = 0);

public record DeleteResponse(bool Ok, int Id);

public record AssignResponse(bool Ok);

public record PlatformDataImportResponse(
    bool Ok,
    int PlatformsCreated,
    int PlatformsUpdated,
    int OperatorsCreated,
    int AssignmentsAdded,
    int RowsSkipped,
    IReadOnlyList<string> Warnings);
