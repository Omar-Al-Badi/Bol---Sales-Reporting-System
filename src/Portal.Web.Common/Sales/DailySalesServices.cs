namespace Portal.Web.Sales;

public static class DailySalesServices
{
    /// <summary>The Daily Sales rules and entries, used by the Daily Sales app and by Admin's staff screens.</summary>
    public static IServiceCollection AddDailySalesCore(this IServiceCollection services, IConfiguration config)
    {
        services.Configure<SalesOptions>(config.GetSection(SalesOptions.SectionName));
        services.AddSingleton<SalesClock>();
        services.AddScoped<EntryService>();
        services.AddScoped<SupervisorAccess>();
        return services;
    }
}
