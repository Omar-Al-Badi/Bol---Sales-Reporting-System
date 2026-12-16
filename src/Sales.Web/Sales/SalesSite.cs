using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Options;
using Portal.Application.Models;
using Portal.Application.Options;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Portal.Infrastructure.Services;
using Portal.Web.Auth;

namespace Portal.Web.Sales;

/// <summary>
/// The Daily Sales supervisor site. Signed out it shows the Bill of Lading supervisor login page,
/// with the "Daily Sales Reporting" subtitle and the same phone-code API, but sign-in also needs Daily Sales Entry access
/// and at least one assigned fuel station. Signed in it shows the sales entry form (Razor pages under /SalesSite, served
/// from /, /Station and /SignOut). The session is the portal's own session cookie, on this hostname.
/// </summary>
public static class SalesSite
{
    public const string Subtitle = "Daily Sales Reporting";

    /// <summary>The Razor pages live under this folder; supervisors see them at the site root.</summary>
    public const string PagePrefix = "/SalesSite";

    private static readonly HashSet<string> PassThroughApi = new(StringComparer.OrdinalIgnoreCase)
    {
        "/api/logout",
        "/api/portal-settings",
    };

    public static IServiceCollection AddDailySales(this IServiceCollection services, IConfiguration config)
    {
        services.AddDailySalesCore(config);
        services.AddRazorPages();
        return services;
    }

    /// <summary>
    /// Handles a request on the Daily Sales host. Returns true when the request was answered here; otherwise the
    /// request continues (its path may have been rewritten to a /SalesSite page).
    /// </summary>
    public static async Task<bool> HandleAsync(HttpContext context)
    {
        var path = context.Request.Path.Value ?? "/";
        var lower = path.ToLowerInvariant();

        if (lower.StartsWith("/api/"))
        {
            if (PassThroughApi.Contains(lower)) return false;
            context.Response.Headers.CacheControl = "no-store";
            IResult result;
            try
            {
                result = await HandleApiAsync(context, lower);
            }
            catch (Exception ex) when (ex is JsonException or BadHttpRequestException or InvalidDataException)
            {
                result = Error("Invalid request", 400);
            }
            await result.ExecuteAsync(context);
            return true;
        }

        if (lower.StartsWith("/health")) return false;

        if (lower == "/login")
        {
            context.Response.Redirect("/login/" + context.Request.QueryString);
            return true;
        }
        if (lower is "/login/" or "/login/index.html")
        {
            await SendLoginPageAsync(context);
            return true;
        }

        // Pages: "/" is the home, which sends a signed-in supervisor to their station form.
        if (lower is "/" or "" or "/index")
        {
            context.Request.Path = PagePrefix;
            KeepPrefixOutOfRedirects(context);
            return false;
        }
        if (lower is "/station" or "/signout")
        {
            context.Request.Path = PagePrefix + path;
            KeepPrefixOutOfRedirects(context);
            return false;
        }
        if (lower.StartsWith(PagePrefix.ToLowerInvariant()))
        {
            KeepPrefixOutOfRedirects(context);
            return false;
        }

        // The login page's scripts, the site's own files, the shared stylesheet, scripts and images, and the logo.
        if (lower.StartsWith("/login/") || lower.StartsWith("/sales/") || lower == PortalConstants.BrandingLogoUrl ||
            (lower.LastIndexOf('/') == 0 && Path.HasExtension(lower) && !lower.EndsWith(".html")))
            return false;

        context.Response.StatusCode = StatusCodes.Status404NotFound;
        return true;
    }

    /// <summary>A short id for the current sign-in, so the page forgets the chosen station at the next sign-in.</summary>
    public static string SignInId(HttpContext context)
    {
        var token = context.Request.Cookies[context.SessionCookieName()] ?? "";
        var hash = SHA256.HashData(Encoding.UTF8.GetBytes(token));
        return Convert.ToHexString(hash)[..12].ToLowerInvariant();
    }

    private static void KeepPrefixOutOfRedirects(HttpContext context)
    {
        // Pages live under /SalesSite; keep that prefix out of the addresses supervisors see.
        context.Response.OnStarting(() =>
        {
            var location = context.Response.Headers.Location.ToString();
            if (location.StartsWith(PagePrefix, StringComparison.OrdinalIgnoreCase))
            {
                var rest = location[PagePrefix.Length..];
                context.Response.Headers.Location = rest.Length == 0 || rest[0] is '?' or '#' ? "/" + rest : rest;
            }
            return Task.CompletedTask;
        });
    }

    private static async Task<IResult> HandleApiAsync(HttpContext context, string path)
    {
        var portal = context.RequestServices.GetRequiredService<IPortalService>();
        var app = context.RequestServices.GetRequiredService<IOptions<AppOptions>>().Value;
        var ct = context.RequestAborted;

        switch (context.Request.Method, path)
        {
            case ("POST", "/api/login/operator/request-otp"):
                return await RequestOtpAsync(context, portal, app);
            case ("POST", "/api/login/operator/verify-otp"):
                return await VerifyOtpAsync(context, portal, app);
            case ("GET", "/api/me"):
                var (user, _, error) = SupervisorAccess.ForUser(PortalAuth.GetCurrentUser(context));
                return error is null
                    ? Results.Json(new MeResponse(user!, UiFlagsMapper.From(app)), PortalJson.Options)
                    : Error("Unauthorized", 401);
            default:
                return Error("Not found", 404);
        }
    }

    private static async Task<IResult> RequestOtpAsync(HttpContext context, IPortalService portal, AppOptions app)
    {
        var body = await ReadBodyAsync(context);
        if (!TryGetPhone(body, app, out var phone, out var phoneError)) return Error(phoneError, 400);

        // Refuse before sending a code: a supervisor without Daily Sales or a station could not use it.
        var (_, _, refusal) = await Access(context).ForPhoneAsync(phone, context.RequestAborted);
        if (refusal is not null) return Error(refusal, 403);

        var (ok, err, testMode) = await portal.SendPhoneOtpAsync(phone, context.RequestAborted);
        if (ok) return Results.Json(new OtpRequestResponse(true, testMode, "OTP sent to your phone number."), PortalJson.Options);
        return Error(err!, err switch
        {
            PortalConstants.OtpNotConfiguredError => 503,
            PortalConstants.OtpLockedError => 429,
            _ when err!.Contains("wait") => 429,
            _ => 502
        });
    }

    private static async Task<IResult> VerifyOtpAsync(HttpContext context, IPortalService portal, AppOptions app)
    {
        var body = await ReadBodyAsync(context);
        if (!TryGetPhone(body, app, out var phone, out var phoneError)) return Error(phoneError, 400);
        var otp = GetString(body, "otp")?.Trim();
        if (string.IsNullOrEmpty(otp)) return Error("Phone number and OTP are required", 400);

        var (ok, err) = await portal.CheckPhoneOtpAsync(phone, otp, context.RequestAborted);
        if (!ok)
            return Error(err!, err switch
            {
                "Invalid OTP" => 401,
                PortalConstants.OtpLockedError => 429,
                _ => 403
            });

        var (user, _, refusal) = await Access(context).ForPhoneAsync(phone, context.RequestAborted);
        if (refusal is not null) return Error(refusal, 403);

        var tokens = context.RequestServices.GetRequiredService<ISessionTokenService>();
        context.Response.SetPortalSession(tokens.CreateToken(user!.Id, user.Username, user.Role), context.Request.IsHttps);
        return Results.Json(new LoginResponse(true, user), PortalJson.Options);
    }

    private static SupervisorAccess Access(HttpContext context) =>
        context.RequestServices.GetRequiredService<SupervisorAccess>();

    /// <summary>The supervisor login page with this site's subtitle, and sign-in leading to this site's home (/).</summary>
    private static async Task SendLoginPageAsync(HttpContext context)
    {
        if (PortalAuth.GetCurrentUser(context) is { } current && SupervisorAccess.ForUser(current).Error is null)
        {
            context.Response.Redirect("/");
            return;
        }
        var env = context.RequestServices.GetRequiredService<IWebHostEnvironment>();
        var html = await SharedWebRoot.ReadTextAsync(env, "/login/index.html", context.RequestAborted);
        var portal = context.RequestServices.GetRequiredService<IPortalService>();
        html = PortalBrandingHtml.Apply(html, await portal.GetPublicPortalSettingsAsync(context.RequestAborted), context.Request);
        var site = JsonSerializer.Serialize(new { subtitle = Subtitle, home = "/" });
        html = html
            .Replace(">Bill of Lading Automation<", $">{Subtitle}<")
            .Replace("</head>", $"<script>window.__SUPERVISOR_SITE__ = {site};</script>\n  </head>", StringComparison.OrdinalIgnoreCase);
        context.Response.Headers.CacheControl = "no-store";
        context.Response.ContentType = "text/html; charset=utf-8";
        await context.Response.WriteAsync(html, context.RequestAborted);
    }

    private static async Task<JsonElement> ReadBodyAsync(HttpContext context) =>
        await JsonSerializer.DeserializeAsync<JsonElement>(context.Request.Body, cancellationToken: context.RequestAborted);

    private static string? GetString(JsonElement body, string name) =>
        body.ValueKind == JsonValueKind.Object && body.TryGetProperty(name, out var el) && el.ValueKind == JsonValueKind.String
            ? el.GetString()
            : null;

    private static bool TryGetPhone(JsonElement body, AppOptions app, out string phone, out string error)
    {
        phone = error = "";
        try
        {
            phone = PortalValidation.NormalizePhoneDigits(GetString(body, "phone_number"), app.SmsDefaultCountryCode);
            return true;
        }
        catch (ArgumentException ex)
        {
            error = ex.Message;
            return false;
        }
    }

    private static IResult Error(string message, int status) =>
        Results.Json(new ApiError(message), PortalJson.Options, statusCode: status);
}

/// <summary>The app switcher's addresses, then the Daily Sales site's own handling (<see cref="SalesSite.HandleAsync"/>).</summary>
public sealed class SalesSiteMiddleware(RequestDelegate next, IOptions<Portal.Web.Sites.SitesOptions> sites)
{
    public async Task InvokeAsync(HttpContext context)
    {
        if (await Portal.Web.Sites.SiteSwitch.TryHandleAsync(context, Portal.Web.Sites.SiteKind.Sales, sites.Value)) return;
        if (await SalesSite.HandleAsync(context)) return;
        await next(context);
    }
}
