using System.Security.Claims;
using System.Text.Json;
using Portal.Application.Models;
using Portal.Web;
using Portal.Application.Options;
using Portal.Application.Services;
using Portal.Domain.Constants;
using Portal.Infrastructure.Services;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Options;
using Portal.Web.Sales;

namespace Portal.Web.Auth;

public static class PortalAuth
{
    public const string PolicySuperadmin = "Superadmin";
    public const string PolicyAuthenticated = "Authenticated";

    public static IServiceCollection AddPortalAuth(this IServiceCollection services)
    {
        services.AddHttpContextAccessor();
        // There is no authentication scheme (the session middleware sets the user), so a failed policy must not
        // challenge: answer 401 or 403 the way the feature filters do.
        services.AddSingleton<Microsoft.AspNetCore.Authorization.IAuthorizationMiddlewareResultHandler, PortalAuthorizationResultHandler>();
        services.AddAuthorizationBuilder()
            .AddPolicy(PolicyAuthenticated, p => p.RequireAuthenticatedUser())
            .AddPolicy(PolicySuperadmin, p => p.RequireAssertion(ctx =>
                ctx.User.FindFirst(ClaimTypes.Role)?.Value == PortalConstants.SuperadminRole));
        return services;
    }

    public static UserDto? GetCurrentUser(HttpContext ctx) =>
        ctx.Items.TryGetValue("PortalUser", out var user) ? user as UserDto : null;
}

public sealed class PortalAuthorizationResultHandler : Microsoft.AspNetCore.Authorization.IAuthorizationMiddlewareResultHandler
{
    private readonly Microsoft.AspNetCore.Authorization.Policy.AuthorizationMiddlewareResultHandler _default = new();

    public async Task HandleAsync(RequestDelegate next, HttpContext context, Microsoft.AspNetCore.Authorization.AuthorizationPolicy policy,
        Microsoft.AspNetCore.Authorization.Policy.PolicyAuthorizationResult authorizeResult)
    {
        if (authorizeResult.Challenged || authorizeResult.Forbidden)
        {
            var signedIn = PortalAuth.GetCurrentUser(context) is not null;
            await Results.Json(new ApiError("Unauthorized"), statusCode: signedIn ? 403 : 401).ExecuteAsync(context);
            return;
        }
        await _default.HandleAsync(next, context, policy, authorizeResult);
    }
}

public static class FeatureAuthExtensions
{
    public static RouteHandlerBuilder RequireFeature(this RouteHandlerBuilder builder, string feature, string access) =>
        builder.AddEndpointFilter(async (ctx, next) =>
        {
            var user = PortalAuth.GetCurrentUser(ctx.HttpContext);
            if (user is null)
                return Results.Json(new ApiError("Unauthorized"), statusCode: 401);
            if (!RoleHelpers.HasAccess(user, feature, access))
                return Results.Json(new ApiError("Unauthorized"), statusCode: 403);
            return await next(ctx);
        });

    public static RouteHandlerBuilder RequireSuperadmin(this RouteHandlerBuilder builder) =>
        builder.AddEndpointFilter(async (ctx, next) =>
        {
            var user = PortalAuth.GetCurrentUser(ctx.HttpContext);
            if (user is null)
                return Results.Json(new ApiError("Unauthorized"), statusCode: 401);
            if (!RoleHelpers.IsSuperadmin(user))
                return Results.Json(new ApiError("Unauthorized"), statusCode: 403);
            return await next(ctx);
        });
}

public class PortalSessionMiddleware(RequestDelegate next, ISessionTokenService tokenService, IServiceScopeFactory scopeFactory)
{
    public async Task InvokeAsync(HttpContext context)
    {
        var token = context.Request.Cookies[context.SessionCookieName()];
        if (!string.IsNullOrEmpty(token))
        {
            var payload = tokenService.ParseToken(token);
            if (payload is not null)
            {
                using var scope = scopeFactory.CreateScope();
                var portalService = scope.ServiceProvider.GetRequiredService<IPortalService>();
                var user = await portalService.GetUserFromSessionAsync(payload, context.RequestAborted);
                if (user is not null)
                {
                    context.Items["PortalUser"] = user;
                    var claims = new[]
                    {
                        new Claim(ClaimTypes.NameIdentifier, user.Id.ToString()),
                        new Claim(ClaimTypes.Name, user.Username),
                        new Claim(ClaimTypes.Role, user.Role)
                    };
                    context.User = new ClaimsPrincipal(new ClaimsIdentity(claims, "PortalSession"));
                }
            }
        }
        await next(context);
    }
}

public static class SessionCookieExtensions
{
    /// <summary>This app's session cookie name (see <see cref="Portal.Infrastructure.PortalAppInfo.SessionCookieName"/>).</summary>
    public static string SessionCookieName(this HttpContext context) =>
        context.RequestServices.GetRequiredService<Portal.Infrastructure.PortalAppInfo>().SessionCookieName;

    public static void SetPortalSession(this HttpResponse response, string token, bool secure)
    {
        response.Cookies.Append(response.HttpContext.SessionCookieName(), token, new CookieOptions
        {
            Path = "/",
            HttpOnly = true,
            SameSite = SameSiteMode.Lax,
            MaxAge = TimeSpan.FromSeconds(PortalConstants.SessionTtlSeconds),
            Secure = secure
        });
    }

    public static void ClearPortalSession(this HttpResponse response, bool secure)
    {
        response.Cookies.Append(response.HttpContext.SessionCookieName(), "", new CookieOptions
        {
            Path = "/",
            HttpOnly = true,
            SameSite = SameSiteMode.Lax,
            MaxAge = TimeSpan.Zero,
            Secure = secure
        });
    }
}

public static class SharedApiExtensions
{
    /// <summary>Sign-out, who is signed in, and the public App Configuration: the same on every app.</summary>
    public static RouteGroupBuilder MapSharedApi(this WebApplication app)
    {
        var api = app.MapGroup("/api");

        api.MapPost("/logout", (HttpContext ctx) =>
        {
            ctx.Response.ClearPortalSession(ctx.Request.IsHttps);
            return Results.Json(new ApiOk(true));
        });

        api.MapGet("/me", (HttpContext ctx, IOptions<AppOptions> opts) =>
        {
            var user = PortalAuth.GetCurrentUser(ctx);
            return user is null
                ? Results.Json(new ApiError("Unauthorized"), statusCode: 401)
                : Results.Json(new MeResponse(user, UiFlagsMapper.From(opts.Value)));
        });

        api.MapGet("/portal-settings", async (HttpContext ctx, IPortalService portal, IOptions<AppOptions> opts) =>
        {
            var settings = await portal.GetPublicPortalSettingsAsync(ctx.RequestAborted);
            return Results.Json(UiFlagsMapper.ToResponse(settings, opts.Value));
        });

        return api;
    }

    /// <summary>Supervisor sign-in by phone code (the BoL login page and the shared supervisor login page).</summary>
    public static RouteGroupBuilder MapOperatorLoginApi(this WebApplication app)
    {
        var api = app.MapGroup("/api");

        api.MapPost("/login/operator/request-otp", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            var phoneRaw = body.TryGetProperty("phone_number", out var p) ? p.GetString() : null;
            try
            {
                var phone = PortalValidation.NormalizePhoneDigits(phoneRaw, appOptions(ctx).SmsDefaultCountryCode);
                var (ok, err, testMode) = await portal.RequestOperatorOtpAsync(phone, ctx.RequestAborted);
                if (!ok)
                {
                    var error = err ?? "Could not send the code";
                    return Results.Json(new ApiError(error), statusCode: error == PortalConstants.OtpNotConfiguredError ? 503 : error.Contains("wait") ? 429 : error.Contains("not registered") ? 403 : 502);
                }
                var message = "OTP sent to your phone number.";
                return Results.Json(new OtpRequestResponse(true, testMode, message));
            }
            catch (ArgumentException ex)
            {
                return Results.Json(new ApiError(ex.Message), statusCode: 400);
            }
        });

        api.MapPost("/login/operator/verify-otp", async (HttpContext ctx, IPortalService portal, ISessionTokenService tokens, [FromBody] JsonElement body) =>
        {
            try
            {
                var phone = PortalValidation.NormalizePhoneDigits(
                    body.TryGetProperty("phone_number", out var p) ? p.GetString() : null,
                    appOptions(ctx).SmsDefaultCountryCode);
                var otp = body.TryGetProperty("otp", out var o) ? o.GetString()?.Trim() : null;
                if (string.IsNullOrEmpty(otp))
                    return Results.Json(new ApiError("Phone number and OTP are required"), statusCode: 400);

                var (ok, err, user) = await portal.VerifyOperatorOtpAsync(phone, otp, ctx.RequestAborted);
                if (!ok) return Results.Json(new ApiError(err!), statusCode: err == "Invalid OTP" ? 401 : 403);
                var token = tokens.CreateToken(user!.Id, user.Username, user.Role);
                ctx.Response.SetPortalSession(token, ctx.Request.IsHttps);
                return Results.Json(new LoginResponse(true, user));
            }
            catch (ArgumentException ex)
            {
                return Results.Json(new ApiError(ex.Message), statusCode: 400);
            }
        });

        return api;
    }

    private static AppOptions appOptions(HttpContext ctx) =>
        ctx.RequestServices.GetRequiredService<IOptions<AppOptions>>().Value;

    private static bool CryptographicEquals(string a, string b)
    {
        var ba = System.Text.Encoding.UTF8.GetBytes(a);
        var bb = System.Text.Encoding.UTF8.GetBytes(b);
        return ba.Length == bb.Length && System.Security.Cryptography.CryptographicOperations.FixedTimeEquals(ba, bb);
    }
}

public class NoCacheMiddleware(RequestDelegate next)
{
    public async Task InvokeAsync(HttpContext context)
    {
        if (context.Request.Path.StartsWithSegments("/api"))
        {
            context.Response.OnStarting(() =>
            {
                context.Response.Headers.CacheControl = "no-store, no-cache, must-revalidate, max-age=0";
                context.Response.Headers.Pragma = "no-cache";
                context.Response.Headers.Expires = "0";
                return Task.CompletedTask;
            });
        }
        await next(context);
    }
}

public class ApiExceptionMiddleware(RequestDelegate next, ILogger<ApiExceptionMiddleware> logger)
{
    public async Task InvokeAsync(HttpContext context)
    {
        try
        {
            await next(context);
        }
        catch (Exception ex)
        {
            if (!context.Request.Path.StartsWithSegments("/api"))
                throw;

            if (ex is OperationCanceledException && context.RequestAborted.IsCancellationRequested)
            {
                logger.LogInformation("Client disconnected during {Path}", context.Request.Path);
                return;
            }

            var reference = ApiProblems.NewReference();
            logger.LogError(ex, "Unhandled API exception for {Path} (reference {Reference})", context.Request.Path, reference);
            if (context.Response.HasStarted)
                throw;

            var env = context.RequestServices.GetRequiredService<IWebHostEnvironment>();
            var problem = ApiProblems.Describe(ex, context, reference, env.IsDevelopment());
            context.Response.StatusCode = ApiProblems.StatusFor(problem);
            context.Response.ContentType = "application/json; charset=utf-8";
            await context.Response.WriteAsJsonAsync(new ApiProblemResponse(problem.Title, problem));
        }
    }
}
