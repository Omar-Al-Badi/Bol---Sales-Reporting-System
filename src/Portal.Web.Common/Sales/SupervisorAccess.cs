using Portal.Application.Models;
using Portal.Application.Services;
using Portal.Infrastructure.Services;

namespace Portal.Web.Sales;

/// <summary>
/// Who may use the Daily Sales supervisor site, and for which stations. Supervisors are the dashboard's users with a
/// phone-code role; their stations are the fuel stations assigned to them on the Users page, the same list the
/// Bill of Lading site uses. Checked at sign-in and again on every page, so a change in the dashboard applies at once.
/// </summary>
public sealed class SupervisorAccess(IPortalService portal)
{
    public const string NotRegistered = "This phone number is not registered as a supervisor";
    public const string NoDailySales = "Your account cannot use Daily Sales. Ask your manager.";
    public const string NoStation = "Your account has no fuel station assigned. Ask your manager.";

    /// <summary>The supervisor with this phone and their stations, or why they cannot sign in.</summary>
    public async Task<(UserDto? User, List<SalesStation> Stations, string? Error)> ForPhoneAsync(string? phone, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(phone)) return (null, [], NotRegistered);
        var user = await portal.GetOperatorByPhoneAsync(phone, ct);
        return user is null ? (null, [], NotRegistered) : ForUser(user);
    }

    /// <summary>A signed-in user's stations, or why they cannot use the site.</summary>
    public static (UserDto? User, List<SalesStation> Stations, string? Error) ForUser(UserDto? user)
    {
        if (user is null) return (null, [], NotRegistered);
        if (!RoleHelpers.CanAccessDailySales(user)) return (user, [], NoDailySales);
        var stations = user.AssignedPlatforms
            .Select(p => new SalesStation(p.No.Trim(), p.Name))
            .OrderBy(s => s.Code, StringComparer.Ordinal)
            .ToList();
        return stations.Count == 0 ? (user, [], NoStation) : (user, stations, null);
    }
}
