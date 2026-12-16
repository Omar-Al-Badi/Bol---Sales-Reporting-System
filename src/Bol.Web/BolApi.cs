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
using Portal.Web.Auth;

namespace Portal.Web.Bol;

public static class BolApiExtensions
{
    /// <summary>The supervisor upload API: stations and products for the form, and the upload itself.</summary>
    public static RouteGroupBuilder MapBolApi(this WebApplication app)
    {
        var api = app.MapGroup("/api");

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

        return api;
    }
}
