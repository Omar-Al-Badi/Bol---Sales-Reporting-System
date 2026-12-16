using System.Collections.Concurrent;
using System.Text.Json;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.Extensions.Options;
using Portal.Application.Models;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Portal.Infrastructure.Services;
using Portal.Web.Auth;
using Portal.Web.Sales;

namespace Portal.Web.Sites;

/// <summary>
/// Moves a signed-in supervisor between the BoL site and the Daily Sales site without a second phone code.
/// The two sites are separate hostnames, so each has its own session cookie. <c>POST /api/supervisor/switch</c> on
/// one site returns a link to <c>/switch?t=…</c> on the other; the token in it is encrypted, names the user and the
/// target site, expires after a minute and works once. The target site checks the user may use it before signing
/// them in.
/// </summary>
public static class SiteSwitch
{
    public const string AppsPath = "/api/supervisor/apps";
    public const string SwitchPath = "/api/supervisor/switch";
    public const string LandingPath = "/switch";

    private static readonly TimeSpan TokenLifetime = TimeSpan.FromSeconds(60);
    private const string Purpose = "Portal.SiteSwitch.v1";

    // Token ids already used, so a link cannot be replayed. Entries are dropped once they would have expired anyway.
    private static readonly ConcurrentDictionary<string, DateTimeOffset> UsedTokens = new();

    private sealed record Handoff(string Id, int Uid, string U, string To);

    public sealed record SupervisorApp(string Key, string Name, string Description, bool Current);

    /// <summary>Answers the switcher's own requests on a supervisor host. Returns false for any other path.</summary>
    public static async Task<bool> TryHandleAsync(HttpContext context, SiteKind site, SitesOptions sites)
    {
        var path = (context.Request.Path.Value ?? "").TrimEnd('/');
        if (path.Length == 0) return false;

        if (path.Equals(AppsPath, StringComparison.OrdinalIgnoreCase) && HttpMethods.IsGet(context.Request.Method))
        {
            context.Response.Headers.CacheControl = "no-store";
            await AppsAsync(context, site, sites).ExecuteAsync(context);
            return true;
        }
        if (path.Equals(SwitchPath, StringComparison.OrdinalIgnoreCase) && HttpMethods.IsPost(context.Request.Method))
        {
            context.Response.Headers.CacheControl = "no-store";
            await (await SwitchAsync(context, site, sites)).ExecuteAsync(context);
            return true;
        }
        if (path.Equals(LandingPath, StringComparison.OrdinalIgnoreCase) && HttpMethods.IsGet(context.Request.Method))
        {
            context.Response.Headers.CacheControl = "no-store";
            await LandAsync(context, site);
            return true;
        }
        return false;
    }

    /// <summary>The supervisor apps this user can use, in menu order, plus who is signed in.</summary>
    public static List<SupervisorApp> AppsFor(UserDto user, SiteKind current, SitesOptions sites)
    {
        var apps = new List<SupervisorApp>();
        if (CanUse(user, SiteKind.Bol) && (current == SiteKind.Bol || Reachable(sites.Bol)))
            apps.Add(new SupervisorApp("bol", "Bill of Lading", "Photograph and send delivery bills", current == SiteKind.Bol));
        if (CanUse(user, SiteKind.Sales) && (current == SiteKind.Sales || Reachable(sites.Sales)))
            apps.Add(new SupervisorApp("sales", "Daily Sales", "Enter yesterday's fuel sales", current == SiteKind.Sales));
        return apps;
    }

    public static bool CanUse(UserDto? user, SiteKind site) => site switch
    {
        SiteKind.Bol => RoleHelpers.CanAccessUpload(user),
        SiteKind.Sales => SupervisorAccess.ForUser(user).Error is null,
        _ => false,
    };

    private static bool Reachable(SupervisorSiteOptions site) => site.Enabled && !string.IsNullOrWhiteSpace(site.Url);

    private static IResult AppsAsync(HttpContext context, SiteKind site, SitesOptions sites)
    {
        var user = PortalAuth.GetCurrentUser(context);
        if (user is null) return Results.Json(new ApiError("Unauthorized"), statusCode: 401);
        return Results.Json(new
        {
            current = site == SiteKind.Sales ? "sales" : "bol",
            user = new
            {
                display_name = string.IsNullOrWhiteSpace(user.DisplayName) ? user.Username : user.DisplayName,
                phone_number = user.PhoneNumber,
                role = string.IsNullOrWhiteSpace(user.RoleDisplayName) ? "Supervisor" : user.RoleDisplayName,
            },
            apps = AppsFor(user, site, sites),
        }, PortalJson.Options);
    }

    private static async Task<IResult> SwitchAsync(HttpContext context, SiteKind site, SitesOptions sites)
    {
        var user = PortalAuth.GetCurrentUser(context);
        if (user is null) return Results.Json(new ApiError("Unauthorized"), statusCode: 401);

        string? to = null;
        try
        {
            var body = await JsonSerializer.DeserializeAsync<JsonElement>(context.Request.Body, cancellationToken: context.RequestAborted);
            if (body.ValueKind == JsonValueKind.Object && body.TryGetProperty("to", out var t) && t.ValueKind == JsonValueKind.String)
                to = t.GetString();
        }
        catch (JsonException)
        {
            return Results.Json(new ApiError("Invalid request"), statusCode: 400);
        }

        var (target, options) = to switch
        {
            "bol" => (SiteKind.Bol, sites.Bol),
            "sales" => (SiteKind.Sales, sites.Sales),
            _ => (SiteKind.Admin, (SupervisorSiteOptions?)null),
        };
        if (options is null || target == site) return Results.Json(new ApiError("Unknown app"), statusCode: 400);
        if (!Reachable(options)) return Results.Json(new ApiError("That app is not available"), statusCode: 404);
        if (!CanUse(user, target)) return Results.Json(new ApiError("You cannot use that app"), statusCode: 403);

        var handoff = new Handoff(Guid.NewGuid().ToString("N"), user.Id, user.Username, to!);
        var token = Protector(context).Protect(JsonSerializer.Serialize(handoff), TokenLifetime);
        return Results.Json(new { url = options.Link(LandingPath + "?t=" + Uri.EscapeDataString(token)) }, PortalJson.Options);
    }

    private static async Task LandAsync(HttpContext context, SiteKind site)
    {
        var loginPath = "/login/";
        var token = context.Request.Query["t"].ToString();
        Handoff? handoff = null;
        try
        {
            if (!string.IsNullOrEmpty(token))
                handoff = JsonSerializer.Deserialize<Handoff>(Protector(context).Unprotect(token, out _));
        }
        catch (Exception ex) when (ex is System.Security.Cryptography.CryptographicException or JsonException or FormatException)
        {
            handoff = null;
        }

        var expected = site == SiteKind.Sales ? "sales" : "bol";
        if (handoff is null || handoff.To != expected || !MarkUsed(handoff.Id))
        {
            context.Response.Redirect(loginPath);
            return;
        }

        var portal = context.RequestServices.GetRequiredService<IPortalService>();
        var user = await portal.GetUserFromSessionAsync(
            new SessionPayload(handoff.Uid, handoff.U, "", DateTimeOffset.UtcNow.AddMinutes(1).ToUnixTimeSeconds()), context.RequestAborted);
        if (user is null || !CanUse(user, site))
        {
            context.Response.Redirect(loginPath);
            return;
        }

        var tokens = context.RequestServices.GetRequiredService<ISessionTokenService>();
        context.Response.SetPortalSession(tokens.CreateToken(user.Id, user.Username, user.Role), context.Request.IsHttps);
        context.Response.Redirect(site == SiteKind.Sales ? "/" : "/upload-document/");
    }

    private static ITimeLimitedDataProtector Protector(HttpContext context) =>
        context.RequestServices.GetRequiredService<IDataProtectionProvider>().CreateProtector(Purpose).ToTimeLimitedDataProtector();

    private static bool MarkUsed(string id)
    {
        var now = DateTimeOffset.UtcNow;
        foreach (var (key, until) in UsedTokens)
        {
            if (until < now) UsedTokens.TryRemove(key, out _);
        }
        return UsedTokens.TryAdd(id, now + TokenLifetime + TimeSpan.FromSeconds(30));
    }
}
