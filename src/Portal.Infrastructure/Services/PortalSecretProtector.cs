using Portal.Application.Services;
using Microsoft.AspNetCore.DataProtection;

namespace Portal.Infrastructure.Services;

public sealed class PortalSecretProtector(IDataProtectionProvider provider) : IPortalSecretProtector
{
    public const string Prefix = "dp:v1:";
    public const string Purpose = "Portal.Secrets.v1";

    private readonly IDataProtector _protector = provider.CreateProtector(Purpose);

    public string Protect(string? plaintext)
    {
        if (string.IsNullOrEmpty(plaintext))
            return plaintext ?? "";
        if (IsProtected(plaintext))
            return plaintext;
        return Prefix + _protector.Protect(plaintext);
    }

    public string Unprotect(string? stored)
    {
        if (string.IsNullOrEmpty(stored))
            return stored ?? "";
        if (!IsProtected(stored))
            return stored;
        return _protector.Unprotect(stored[Prefix.Length..]);
    }

    public bool IsProtected(string? stored) =>
        !string.IsNullOrEmpty(stored) && stored.StartsWith(Prefix, StringComparison.Ordinal);
}
