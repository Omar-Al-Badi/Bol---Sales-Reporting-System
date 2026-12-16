using System.Text.Json;
using Portal.Application.Models;

namespace Portal.Application.Services;

public interface IRoleCatalogService
{
    Task SeedMissingAsync(CancellationToken ct = default);
    Task<IReadOnlyList<RoleDto>> ListAsync(CancellationToken ct = default);
    Task<RoleDto?> GetBySlugAsync(string slug, CancellationToken ct = default);
    Task<IReadOnlyList<RoleOptionDto>> ListOptionsAsync(CancellationToken ct = default);
    Task<IReadOnlyList<string>> GetOtpSlugsAsync(CancellationToken ct = default);
    Task<IReadOnlyList<string>> GetPlatformSlugsAsync(CancellationToken ct = default);
    Task<(RoleDto? Role, string? Error, int Status)> CreateAsync(JsonElement data, CancellationToken ct = default);
    Task<(RoleDto? Role, string? Error, int Status)> UpdateAsync(JsonElement data, CancellationToken ct = default);
    Task<(RoleDto? Role, string? Error, int Status)> CloneAsync(JsonElement data, CancellationToken ct = default);
    Task<(bool Ok, string? Error, int Status)> DeleteAsync(string slug, CancellationToken ct = default);
    void Invalidate();
}
