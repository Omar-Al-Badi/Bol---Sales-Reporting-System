namespace Portal.Application.Services;

public interface IPortalSecretProtector
{
    string Protect(string? plaintext);
    string Unprotect(string? stored);
    bool IsProtected(string? stored);
}
