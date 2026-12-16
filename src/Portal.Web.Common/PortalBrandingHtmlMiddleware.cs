using Portal.Infrastructure.Services;

namespace Portal.Web;

public class PortalBrandingHtmlMiddleware(RequestDelegate next, IWebHostEnvironment env)
{
    public async Task InvokeAsync(HttpContext context)
    {
        var path = context.Request.Path.Value ?? "/";
        if (path.StartsWith("/api/", StringComparison.OrdinalIgnoreCase) ||
            !PortalBrandingHtml.TryResolveHtmlFile(env.WebRootFileProvider, path, out var filePath))
        {
            await next(context);
            return;
        }

        var portal = context.RequestServices.GetRequiredService<IPortalService>();
        var settings = await portal.GetPublicPortalSettingsAsync(context.RequestAborted);
        var html = await SharedWebRoot.ReadTextAsync(env, filePath, context.RequestAborted);
        html = PortalBrandingHtml.Apply(html, settings, context.Request);

        context.Response.ContentType = "text/html; charset=utf-8";
        context.Response.Headers.CacheControl = "no-store, no-cache, must-revalidate, max-age=0";
        await context.Response.WriteAsync(html, context.RequestAborted);
    }
}
