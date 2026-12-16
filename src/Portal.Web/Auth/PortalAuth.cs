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
        var token = context.Request.Cookies[PortalConstants.SessionCookieName];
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
    public static void SetPortalSession(this HttpResponse response, string token, bool secure)
    {
        response.Cookies.Append(PortalConstants.SessionCookieName, token, new CookieOptions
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
        response.Cookies.Append(PortalConstants.SessionCookieName, "", new CookieOptions
        {
            Path = "/",
            HttpOnly = true,
            SameSite = SameSiteMode.Lax,
            MaxAge = TimeSpan.Zero,
            Secure = secure
        });
    }
}

public static class ApiEndpointExtensions
{
    public static RouteGroupBuilder MapPortalApi(this WebApplication app)
    {
        var api = app.MapGroup("/api");

        api.MapPost("/login", async (HttpContext ctx, IPortalService portal, ISessionTokenService tokens, [FromBody] JsonElement body) =>
        {
            var username = body.TryGetProperty("username", out var u) ? u.GetString()?.Trim() : null;
            var password = body.TryGetProperty("password", out var p) ? p.GetString() : null;
            if (string.IsNullOrEmpty(username) || string.IsNullOrEmpty(password))
                return Results.Json(new ApiError("Username and password are required"), statusCode: 400);

            var user = await portal.AuthenticateAsync(username, password, ctx.RequestAborted);
            if (user is null)
            {
                var supervisor = await portal.GetOperatorByPhoneAsync(username, ctx.RequestAborted);
                if (supervisor is not null)
                    return Results.Json(new ApiError("Supervisors must sign in with a phone number and OTP"), statusCode: 403);
                return Results.Json(new ApiError("Invalid credentials"), statusCode: 401);
            }

            var token = tokens.CreateToken(user.Id, user.Username, user.Role);
            ctx.Response.SetPortalSession(token, ctx.Request.IsHttps);
            return Results.Json(new LoginResponse(true, user));
        });

        api.MapPost("/login/operator/request-otp", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            var phoneRaw = body.TryGetProperty("phone_number", out var p) ? p.GetString() : null;
            try
            {
                var phone = PortalValidation.NormalizePhoneDigits(phoneRaw, appOptions(ctx).SmsDefaultCountryCode);
                var (ok, err, testMode) = await portal.RequestOperatorOtpAsync(phone, ctx.RequestAborted);
                if (!ok) return Results.Json(new ApiError(err!), statusCode: err == PortalConstants.OtpNotConfiguredError ? 503 : err.Contains("wait") ? 429 : err.Contains("not registered") ? 403 : 502);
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

        api.MapPost("/setup/bootstrap", async (HttpContext ctx, IPortalService portal, IOptions<AppOptions> opts, [FromBody] JsonElement body) =>
        {
            var token = ctx.Request.Headers["X-Setup-Token"].FirstOrDefault() ?? "";
            var setupToken = opts.Value.SetupToken;
            if (string.IsNullOrEmpty(setupToken) || !CryptographicEquals(token, setupToken))
                return Results.Json(new ApiError("Unauthorized"), statusCode: 403);

            var username = body.TryGetProperty("username", out var u) ? u.GetString()?.Trim() : null;
            var password = body.TryGetProperty("password", out var p) ? p.GetString() : null;
            if (string.IsNullOrEmpty(username) || string.IsNullOrEmpty(password))
                return Results.Json(new ApiError("Username and password are required"), statusCode: 400);

            if (await portal.HasUsersAsync(ctx.RequestAborted))
                return Results.Json(new ApiError("Users already exist"), statusCode: 409);

            var (ok, err) = await portal.BootstrapSuperadminAsync(username, password, ctx.RequestAborted);
            return ok
                ? Results.Json(new { ok = true, username }, statusCode: 201)
                : Results.Json(new ApiError(err!), statusCode: 400);
        });

        api.MapGet("/portal-settings", async (HttpContext ctx, IPortalService portal, IOptions<AppOptions> opts) =>
        {
            var settings = await portal.GetPublicPortalSettingsAsync(ctx.RequestAborted);
            return Results.Json(UiFlagsMapper.ToResponse(settings, opts.Value));
        });

        api.MapGet("/public/platforms", async (IPortalService portal, CancellationToken ct) =>
            Results.Json(new PlatformsResponse(await portal.ListPublicPlatformsAsync(ct))));

        api.MapGet("/public/products", async (IPortalService portal, CancellationToken ct) =>
            Results.Json(new ProductsResponse((await portal.ListProductsAsync(ct: ct)).Products)));

        api.MapPost("/documents", async (HttpContext ctx, IPortalService portal) =>
        {
            var user = PortalAuth.GetCurrentUser(ctx);
            if (user is null || !RoleHelpers.CanAccessUpload(user))
                return Results.Json(new ApiError("Unauthorized"), statusCode: 403);

            if (!ctx.Request.HasFormContentType)
                return Results.Json(new ApiError("Bill PDF is required"), statusCode: 400);

            var form = await ctx.Request.ReadFormAsync(ctx.RequestAborted);
            var file = form.Files.GetFile("document");
            if (file is null || file.Length == 0)
                return Results.Json(new ApiError("Bill PDF is required"), statusCode: 400);

            await using var ms = new MemoryStream();
            await file.CopyToAsync(ms, ctx.RequestAborted);
            byte[]? originalBytes = null;
            string? originalFilename = null;
            var originalFile = form.Files.GetFile("originalImage");
            if (originalFile is { Length: > 0 })
            {
                await using var origMs = new MemoryStream();
                await originalFile.CopyToAsync(origMs, ctx.RequestAborted);
                originalBytes = origMs.ToArray();
                originalFilename = originalFile.FileName;
            }
            var cropCorners = form["cropCorners"].ToString();
            var shortages = form["shortages"].ToString();
            var (response, err, status) = await portal.UploadDocumentAsync(
                user, ms.ToArray(), file.FileName, file.ContentType,
                form["shipmentNo"].ToString(), form["platformNo"].ToString(),
                originalBytes, originalFilename, cropCorners, shortages, ctx.RequestAborted);
            return err is not null
                ? Results.Json(new ApiError(err), statusCode: status)
                : Results.Json(response);
        });

        var admin = api.MapGroup("/admin").RequireAuthorization(PortalAuth.PolicyAuthenticated);

        admin.MapGet("/users", async (
            IPortalService portal,
            int? page,
            int? page_size,
            string? search,
            CancellationToken ct) =>
            Results.Json(await portal.ListUsersAsync(
                page ?? 1,
                page_size ?? 0,
                search,
                ct)))
            .RequireFeature(PortalFeatures.Users, PortalFeatures.AccessRead);

        admin.MapPost("/users", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            var actor = PortalAuth.GetCurrentUser(ctx)!;
            var (user, err, status) = await portal.CreateUserAsync(actor, body, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new UserResponse(user!), statusCode: status);
        }).RequireFeature(PortalFeatures.Users, PortalFeatures.AccessWrite);

        admin.MapPut("/users", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            var actor = PortalAuth.GetCurrentUser(ctx)!;
            var (user, err, status) = await portal.UpdateUserAsync(actor, body, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new UserResponse(user!));
        }).RequireFeature(PortalFeatures.Users, PortalFeatures.AccessWrite);

        admin.MapDelete("/users", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement? body, int? id) =>
        {
            var actor = PortalAuth.GetCurrentUser(ctx)!;
            var userId = id ?? (body?.TryGetProperty("id", out var el) == true && el.TryGetInt32(out var i) ? i : 0);
            if (userId == 0) return Results.Json(new ApiError("User ID is required"), statusCode: 400);
            var (ok, err, status) = await portal.DeleteUserAsync(actor, userId, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new DeleteResponse(true, userId));
        }).RequireFeature(PortalFeatures.Users, PortalFeatures.AccessWrite);

        admin.MapGet("/roles/options", async (IRoleCatalogService roles, CancellationToken ct) =>
            Results.Json(new RoleOptionsResponse(await roles.ListOptionsAsync(ct))))
            .RequireFeature(PortalFeatures.Users, PortalFeatures.AccessRead);

        admin.MapGet("/roles", async (IRoleCatalogService roles, CancellationToken ct) =>
            Results.Json(new RolesListResponse(
                PortalFeatures.Catalog.Select(f => new FeatureDefinitionDto(f.Key, f.Label, f.HasRead, f.HasWrite, f.HasExecute, f.SuperadminConfigurable)).ToList(),
                await roles.ListAsync(ct))))
            .RequireSuperadmin();

        admin.MapPost("/roles", async (IRoleCatalogService roles, [FromBody] JsonElement body, CancellationToken ct) =>
        {
            var (role, err, status) = await roles.CreateAsync(body, ct);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new RoleResponse(role!), statusCode: status);
        }).RequireSuperadmin();

        admin.MapPut("/roles", async (IRoleCatalogService roles, [FromBody] JsonElement body, CancellationToken ct) =>
        {
            var (role, err, status) = await roles.UpdateAsync(body, ct);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new RoleResponse(role!));
        }).RequireSuperadmin();

        admin.MapPost("/roles/clone", async (IRoleCatalogService roles, [FromBody] JsonElement body, CancellationToken ct) =>
        {
            var (role, err, status) = await roles.CloneAsync(body, ct);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new RoleResponse(role!), statusCode: status);
        }).RequireSuperadmin();

        admin.MapDelete("/roles", async (IRoleCatalogService roles, [FromBody] JsonElement? body, string? slug) =>
        {
            var roleSlug = slug ?? (body?.TryGetProperty("slug", out var el) == true ? el.GetString() : null);
            var (ok, err, status) = await roles.DeleteAsync(roleSlug ?? "", CancellationToken.None);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new ApiOk(true));
        }).RequireSuperadmin();

        admin.MapGet("/products", async (
            IPortalService portal,
            int? page,
            int? page_size,
            string? search,
            CancellationToken ct) =>
            Results.Json(await portal.ListProductsAsync(
                page ?? 1,
                page_size ?? 0,
                search,
                ct)))
            .RequireFeature(PortalFeatures.Products, PortalFeatures.AccessRead);

        admin.MapPost("/products", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            var name = body.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "";
            var (product, err, status) = await portal.CreateProductAsync(name, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new ProductResponse(product!), statusCode: status);
        }).RequireFeature(PortalFeatures.Products, PortalFeatures.AccessWrite);

        admin.MapPut("/products", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            if (!body.TryGetProperty("id", out var idEl) || !idEl.TryGetInt32(out var id))
                return Results.Json(new ApiError("Product ID is required"), statusCode: 400);
            var name = body.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "";
            var (product, err, status) = await portal.UpdateProductAsync(id, name, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new ProductResponse(product!));
        }).RequireFeature(PortalFeatures.Products, PortalFeatures.AccessWrite);

        admin.MapDelete("/products", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement? body, int? id) =>
        {
            var productId = id ?? (body?.TryGetProperty("id", out var el) == true && el.TryGetInt32(out var i) ? i : 0);
            if (productId == 0) return Results.Json(new ApiError("Product ID is required"), statusCode: 400);
            var (ok, err, status) = await portal.DeleteProductAsync(productId, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new DeleteResponse(true, productId));
        }).RequireFeature(PortalFeatures.Products, PortalFeatures.AccessWrite);

        admin.MapGet("/platforms", async (
            IPortalService portal,
            int? page,
            int? page_size,
            string? search,
            CancellationToken ct) =>
            Results.Json(await portal.ListAdminPlatformsAsync(
                page ?? 1,
                page_size ?? 0,
                search,
                ct)))
            .RequireFeature(PortalFeatures.Platforms, PortalFeatures.AccessRead);

        admin.MapPost("/platforms", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            var name = body.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "";
            var no = body.TryGetProperty("no", out var noEl) ? noEl.GetString() ?? "" : "";
            var (platform, err, status) = await portal.CreatePlatformAsync(name, no, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new PlatformResponse(platform!), statusCode: status);
        }).RequireFeature(PortalFeatures.Platforms, PortalFeatures.AccessWrite);

        admin.MapPut("/platforms", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            if (!body.TryGetProperty("id", out var idEl) || !idEl.TryGetInt32(out var id))
                return Results.Json(new ApiError("Fuel station ID is required"), statusCode: 400);
            var name = body.TryGetProperty("name", out var n) ? n.GetString() ?? "" : "";
            var no = body.TryGetProperty("no", out var noEl) ? noEl.GetString() ?? "" : "";
            var (platform, err, status) = await portal.UpdatePlatformAsync(id, name, no, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new PlatformResponse(platform!));
        }).RequireFeature(PortalFeatures.Platforms, PortalFeatures.AccessWrite);

        admin.MapDelete("/platforms", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement? body, int? id) =>
        {
            var fsId = id ?? (body?.TryGetProperty("id", out var el) == true && el.TryGetInt32(out var i) ? i : 0);
            if (fsId == 0) return Results.Json(new ApiError("Fuel station ID is required"), statusCode: 400);
            var (ok, err, status) = await portal.DeletePlatformAsync(fsId, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new DeleteResponse(true, fsId));
        }).RequireFeature(PortalFeatures.Platforms, PortalFeatures.AccessWrite);

        admin.MapPut("/platforms/operators", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            if (!body.TryGetProperty("platform_id", out var fs) || !fs.TryGetInt32(out var platformId))
                return Results.Json(new ApiError("Fuel station ID is required"), statusCode: 400);
            if (!body.TryGetProperty("operator_id", out var sv) || !sv.TryGetInt32(out var operatorId))
                return Results.Json(new ApiError("Supervisor ID is required"), statusCode: 400);
            var (ok, err, status) = await portal.AssignOperatorAsync(platformId, operatorId, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new AssignResponse(true));
        }).RequireFeature(PortalFeatures.Platforms, PortalFeatures.AccessExecute);

        admin.MapDelete("/platforms/operators", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement? body, int? operator_id, int? platform_id) =>
        {
            var operatorId = operator_id ?? (body?.TryGetProperty("operator_id", out var el) == true && el.TryGetInt32(out var i) ? i : 0);
            var platformId = platform_id ?? (body?.TryGetProperty("platform_id", out var platformElement) == true && platformElement.TryGetInt32(out var bodyPlatformId) ? bodyPlatformId : 0);
            if (operatorId == 0) return Results.Json(new ApiError("Supervisor ID is required"), statusCode: 400);
            if (platformId == 0) return Results.Json(new ApiError("Fuel station ID is required"), statusCode: 400);
            var (ok, err, status) = await portal.UnassignOperatorAsync(platformId, operatorId, ctx.RequestAborted);
            return err is not null ? Results.Json(new ApiError(err), statusCode: status) : Results.Json(new AssignResponse(true));
        }).RequireFeature(PortalFeatures.Platforms, PortalFeatures.AccessExecute);

        admin.MapGet("/documents", async (
            IPortalService portal,
            int? page,
            int? page_size,
            string? search,
            CancellationToken ct) =>
            Results.Json(await portal.ListDocumentsAsync(
                page ?? 1,
                page_size ?? 10,
                search,
                ct)))
            .RequireFeature(PortalFeatures.Documents, PortalFeatures.AccessRead);

        admin.MapGet("/documents/{id:int}", async (
            int id,
            IPortalService portal,
            string? search,
            CancellationToken ct) =>
        {
            var detail = await portal.GetDocumentDetailAsync(id, search, ct);
            return detail is null
                ? Results.Json(new ApiError("Bill not found"), statusCode: 404)
                : Results.Json(detail);
        }).RequireFeature(PortalFeatures.Documents, PortalFeatures.AccessRead);

        admin.MapGet("/documents/{id:int}/original", async (int id, IPortalService portal, CancellationToken ct) =>
        {
            var (path, contentType) = await portal.GetDocumentOriginalFileAsync(id, ct);
            return path is null
                ? Results.NotFound()
                : TypedResults.PhysicalFile(path, contentType ?? "image/jpeg");
        }).RequireFeature(PortalFeatures.Documents, PortalFeatures.AccessRead);

        admin.MapGet("/documents/{id:int}/pdf", async (int id, IPortalService portal, CancellationToken ct) =>
        {
            var (path, downloadName) = await portal.GetDocumentPdfFileAsync(id, ct);
            return path is null
                ? Results.NotFound()
                : TypedResults.PhysicalFile(path, "application/pdf", downloadName ?? "document.pdf");
        }).RequireFeature(PortalFeatures.Documents, PortalFeatures.AccessRead);

        admin.MapPut("/documents/{id:int}/crop", async (HttpContext ctx, IPortalService portal, int id) =>
        {
            var actor = PortalAuth.GetCurrentUser(ctx)!;
            if (!ctx.Request.HasFormContentType)
                return Results.Json(new ApiError("Bill PDF is required"), statusCode: 400);
            var form = await ctx.Request.ReadFormAsync(ctx.RequestAborted);
            var file = form.Files.GetFile("document");
            if (file is null || file.Length == 0)
                return Results.Json(new ApiError("Bill PDF is required"), statusCode: 400);
            await using var ms = new MemoryStream();
            await file.CopyToAsync(ms, ctx.RequestAborted);
            var cropCorners = form["cropCorners"].ToString();
            var (bill, err, status) = await portal.UpdateDocumentCropAsync(
                actor, id, ms.ToArray(), cropCorners, ctx.RequestAborted);
            return err is not null
                ? Results.Json(new ApiError(err), statusCode: status)
                : Results.Json(new DocumentResponse(bill!));
        }).RequireFeature(PortalFeatures.Documents, PortalFeatures.AccessWrite);

        admin.MapPost("/import/platform-data", async (HttpContext ctx, IPortalService portal) =>
        {
            if (!ctx.Request.HasFormContentType)
                return Results.Json(new ApiError("Excel file is required"), statusCode: 400);

            var form = await ctx.Request.ReadFormAsync(ctx.RequestAborted);
            var file = form.Files.GetFile("file");
            if (file is null || file.Length == 0)
                return Results.Json(new ApiError("Excel file is required"), statusCode: 400);

            if (file.Length > 5 * 1024 * 1024)
                return Results.Json(new ApiError("File is too large (max 5 MB)"), statusCode: 400);

            var extension = Path.GetExtension(file.FileName);
            if (!string.Equals(extension, ".xlsx", StringComparison.OrdinalIgnoreCase))
                return Results.Json(new ApiError("Only .xlsx files are supported"), statusCode: 400);

            await using var stream = file.OpenReadStream();
            var (response, err, status) = await portal.ImportPlatformsAndOperatorsAsync(stream, ctx.RequestAborted);
            return err is not null
                ? Results.Json(new ApiError(err), statusCode: status)
                : Results.Json(response);
        }).RequireFeature(PortalFeatures.Platforms, PortalFeatures.AccessExecute);

        admin.MapGet("/documents/statistics", async (
            IPortalService portal,
            string? period,
            string? scope,
            string? platform_no,
            int? operator_id,
            CancellationToken ct) =>
        {
            var (stats, err, status) = await portal.GetDocumentStatisticsAsync(
                period, scope, platform_no, operator_id, ct);
            return err is not null
                ? Results.Json(new ApiError(err), statusCode: status)
                : Results.Json(stats);
        }).RequireFeature(PortalFeatures.DocumentStatistics, PortalFeatures.AccessRead);

        admin.MapGet("/portal-settings", async (HttpContext ctx, IPortalService portal, IOptions<AppOptions> opts) =>
        {
            var settings = await portal.GetAdminPortalSettingsAsync(ctx.RequestAborted);
            return Results.Json(UiFlagsMapper.ToResponse(settings, opts.Value));
        }).RequireFeature(PortalFeatures.PortalSettings, PortalFeatures.AccessRead);

        admin.MapPut("/portal-settings", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            var (settings, err) = await portal.UpdatePortalSettingsAsync(body, ctx.RequestAborted);
            return err is not null
                ? Results.Json(new ApiError(err), statusCode: 400)
                : Results.Json(new PortalSettingsUpdateResponse(true, settings!));
        }).RequireFeature(PortalFeatures.PortalSettings, PortalFeatures.AccessWrite);

        admin.MapPost("/portal-settings/logo", async (HttpContext ctx, IPortalService portal, IWebHostEnvironment env) =>
        {
            if (!ctx.Request.HasFormContentType)
                return Results.Json(new ApiError("Logo file is required"), statusCode: 400);
            var form = await ctx.Request.ReadFormAsync(ctx.RequestAborted);
            var file = form.Files.GetFile("logo");
            if (file is null || file.Length == 0)
                return Results.Json(new ApiError("Logo file is required"), statusCode: 400);
            if (file.Length > PortalConstants.LogoMaxBytes)
                return Results.Json(new ApiError("Logo size must not exceed 2 MB"), statusCode: 400);
            var ext = Path.GetExtension(file.FileName).ToLowerInvariant();
            if (ext is not (".jpg" or ".jpeg" or ".png" or ".webp"))
                return Results.Json(new ApiError("Unsupported file type. Use JPG, PNG, or WebP"), statusCode: 400);

            await using var stream = file.OpenReadStream();
            var (settings, err) = await portal.UploadPortalLogoAsync(stream, ext, env.WebRootPath, ctx.RequestAborted);
            return err is not null
                ? Results.Json(new ApiError(err), statusCode: 400)
                : Results.Json(new PortalSettingsUpdateResponse(true, settings!));
        }).RequireFeature(PortalFeatures.PortalSettings, PortalFeatures.AccessWrite);

        admin.MapPost("/portal-settings/test-sms", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            var (ok, err) = await portal.TestPortalSmsAsync(body, ctx.RequestAborted);
            return ok ? Results.Json(new ApiOk(true)) : Results.Json(new ApiError(err!), statusCode: err == "SMS is not fully configured" ? 400 : 502);
        }).RequireFeature(PortalFeatures.PortalSettings, PortalFeatures.AccessExecute);

        admin.MapPost("/portal-settings/test-email", async (HttpContext ctx, IPortalService portal, [FromBody] JsonElement body) =>
        {
            var (ok, err) = await portal.TestPortalEmailAsync(body, ctx.RequestAborted);
            return ok ? Results.Json(new ApiOk(true)) : Results.Json(new ApiError(err!), statusCode: err == "Email is not fully configured" ? 400 : 502);
        }).RequireFeature(PortalFeatures.PortalSettings, PortalFeatures.AccessExecute);

        admin.MapSalesAdminApi();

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

public class PageAuthMiddleware(RequestDelegate next)
{
    private static readonly HashSet<string> AdminPaths = new(StringComparer.OrdinalIgnoreCase)
    {
        "/admin/users", "/admin/products", "/admin/fuel-stations", "/admin/app-configuration", "/admin/document-management", "/admin/documents",
        "/admin/sales"
    };

    public async Task InvokeAsync(HttpContext context)
    {
        var path = context.Request.Path.Value ?? "/";
        if (path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase))
        {
            await next(context);
            return;
        }

        if (path == "/" || path == "")
        {
            var user = PortalAuth.GetCurrentUser(context);
            context.Response.Redirect(RedirectHome(user));
            return;
        }

        if (path.Equals("/upload-document", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/upload-document/", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/upload-document/index.html", StringComparison.OrdinalIgnoreCase))
        {
            var user = PortalAuth.GetCurrentUser(context);
            if (user is null) { context.Response.Redirect("/login/"); return; }
            if (!RoleHelpers.CanAccessUpload(user)) { context.Response.Redirect(RedirectHome(user)); return; }
            await ServeUploadWithBootstrap(context, user);
            return;
        }

        if (path.Equals("/admin/index.html", StringComparison.OrdinalIgnoreCase) ||
            AdminPaths.Any(p => path.StartsWith(p, StringComparison.OrdinalIgnoreCase)))
        {
            var user = PortalAuth.GetCurrentUser(context);
            if (user is null) { context.Response.Redirect("/admin/login/"); return; }
            if (!CanAccessAdminPath(path, user))
            { context.Response.Redirect(RedirectHome(user)); return; }
        }

        await next(context);
    }

    private static string RedirectHome(UserDto? user) => RoleHelpers.RedirectHome(user);

    private static bool CanAccessAdminPath(string path, UserDto user)
    {
        if (RoleHelpers.IsSuperadmin(user)) return true;
        if (path.Contains("/app-configuration", StringComparison.OrdinalIgnoreCase))
            return RoleHelpers.CanRead(user, PortalFeatures.PortalSettings);
        if (path.Contains("/admin/users", StringComparison.OrdinalIgnoreCase) ||
            path.Equals("/admin/index.html", StringComparison.OrdinalIgnoreCase))
            return RoleHelpers.CanRead(user, PortalFeatures.Users);
        if (path.Contains("/admin/products", StringComparison.OrdinalIgnoreCase))
            return RoleHelpers.CanRead(user, PortalFeatures.Products);
        if (path.Contains("/admin/fuel-stations", StringComparison.OrdinalIgnoreCase))
            return RoleHelpers.CanRead(user, PortalFeatures.Platforms);
        if (path.StartsWith("/admin/sales/settings", StringComparison.OrdinalIgnoreCase))
            return RoleHelpers.CanRead(user, PortalFeatures.DailySalesSettings);
        if (path.StartsWith("/admin/sales", StringComparison.OrdinalIgnoreCase))
            return RoleHelpers.CanRead(user, PortalFeatures.DailySalesReports);
        if (path.Contains("/admin/documents", StringComparison.OrdinalIgnoreCase) ||
            path.Contains("/admin/document-management", StringComparison.OrdinalIgnoreCase))
            return RoleHelpers.CanRead(user, PortalFeatures.Documents);
        return RoleHelpers.HasAdminStaffAccess(user);
    }

    private static async Task ServeUploadWithBootstrap(HttpContext context, UserDto user)
    {
        var env = context.RequestServices.GetRequiredService<IWebHostEnvironment>();
        var portal = context.RequestServices.GetRequiredService<IPortalService>();
        var appOptions = context.RequestServices.GetRequiredService<IOptions<AppOptions>>().Value;
        var filePath = Path.Combine(env.WebRootPath, "upload-document", "index.html");
        if (!File.Exists(filePath)) { context.Response.StatusCode = 404; return; }
        var html = await File.ReadAllTextAsync(filePath, context.RequestAborted);
        var settings = await portal.GetPublicPortalSettingsAsync(context.RequestAborted);
        html = PortalBrandingHtml.Apply(html, settings, context.Request);
        var bootstrap = JsonSerializer.Serialize(
            new { user, allow_file_upload = appOptions.EffectiveAllowDocumentFileUpload },
            PortalJson.Options);
        var inject = $"""<script id="upload-bill-bootstrap">window.__UPLOAD_BILL_BOOTSTRAP__ = {bootstrap};</script>""";
        html = html.Replace("</head>", inject + "\n  </head>", StringComparison.OrdinalIgnoreCase);
        html = html.Replace(
            """<main class="container upload-bill-page" id="upload-bill-main" hidden>""",
            """<main class="container upload-bill-page" id="upload-bill-main">""",
            StringComparison.OrdinalIgnoreCase);
        context.Response.ContentType = "text/html; charset=utf-8";
        context.Response.Headers.CacheControl = "no-store, no-cache, must-revalidate, max-age=0";
        await context.Response.WriteAsync(html, context.RequestAborted);
    }
}

public class AdminSpaPathMiddleware(RequestDelegate next)
{
    private static readonly Dictionary<string, string> SpaRoutes = new(StringComparer.OrdinalIgnoreCase)
    {
        ["/admin/users"] = "/admin/index.html",
        ["/admin/users/"] = "/admin/index.html",
        ["/admin/products"] = "/admin/index.html",
        ["/admin/products/"] = "/admin/index.html",
        ["/admin/fuel-stations"] = "/admin/index.html",
        ["/admin/fuel-stations/"] = "/admin/index.html",
        ["/admin/document-management"] = "/document-management/index.html",
        ["/admin/document-management/"] = "/document-management/index.html",
        ["/admin/documents"] = "/admin/index.html",
        ["/admin/documents/"] = "/admin/index.html",
        ["/admin/sales"] = "/admin/index.html",
        ["/admin/sales/"] = "/admin/index.html",
        ["/admin/sales/month"] = "/admin/index.html",
        ["/admin/sales/month/"] = "/admin/index.html",
        ["/admin/sales/settings"] = "/admin/index.html",
        ["/admin/sales/settings/"] = "/admin/index.html",
    };

    public async Task InvokeAsync(HttpContext context)
    {
        var path = context.Request.Path.Value ?? "/";
        if (SpaRoutes.TryGetValue(path, out var target))
            context.Request.Path = target;
        else if (IsDocumentDetailPath(path))
            context.Request.Path = "/admin/index.html";
        await next(context);
    }

    private static bool IsDocumentDetailPath(string path)
    {
        const string prefix = "/admin/documents/";
        if (!path.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
            return false;
        var rest = path.AsSpan(prefix.Length).TrimEnd('/');
        if (rest.Length == 0)
            return false;
        foreach (var c in rest)
        {
            if (!char.IsDigit(c))
                return false;
        }
        return true;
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

            logger.LogError(ex, "Unhandled API exception for {Path}", context.Request.Path);
            if (context.Response.HasStarted)
                throw;

            context.Response.StatusCode = StatusCodes.Status500InternalServerError;
            context.Response.ContentType = "application/json; charset=utf-8";
            await context.Response.WriteAsJsonAsync(new ApiError("An unexpected error occurred."));
        }
    }
}
