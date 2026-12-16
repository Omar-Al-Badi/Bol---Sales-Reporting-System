using Xunit;
using Microsoft.Extensions.Options;
using Portal.Application.Models;
using Portal.Domain.Constants;
using Portal.Domain.Entities;
using Portal.Web.Sales;

namespace Portal.Tests;

public class DailySalesTests
{
    private static UserDto Supervisor(bool dailySales, params (string No, string Name)[] stations) => new(
        2, "operator_1", "Demo", "96890000001", "operator", ["operator"],
        stations.Select((s, i) => new AssignedPlatformDto(i + 1, s.Name, s.No)).ToList(),
        "2026-01-01T00:00:00Z",
        Permissions: new Dictionary<string, FeatureAccessDto>
        {
            [PortalFeatures.DailySales] = new(false, false, dailySales),
        });

    [Fact]
    public void Supervisor_with_daily_sales_and_stations_gets_their_stations_in_order()
    {
        var (_, stations, error) = SupervisorAccess.ForUser(Supervisor(true, ("1002", "Ruwi"), ("1001", "Al Khoud")));
        Assert.Null(error);
        Assert.Equal(["1001", "1002"], stations.Select(s => s.Code));
    }

    [Fact]
    public void Supervisor_without_daily_sales_is_refused()
    {
        var (_, stations, error) = SupervisorAccess.ForUser(Supervisor(false, ("1001", "Al Khoud")));
        Assert.Equal(SupervisorAccess.NoDailySales, error);
        Assert.Empty(stations);
    }

    [Fact]
    public void Supervisor_without_a_station_is_refused()
    {
        Assert.Equal(SupervisorAccess.NoStation, SupervisorAccess.ForUser(Supervisor(true)).Error);
        Assert.Equal(SupervisorAccess.NotRegistered, SupervisorAccess.ForUser(null).Error);
    }

    [Fact]
    public void Supervisors_edit_today_and_the_cutoff_days_managers_any_past_day()
    {
        var clock = new SalesClock(Options.Create(new SalesOptions()));
        var rules = new SalesRules(new SalesReportSettings { EditCutoffDays = 2 }, clock);
        var today = clock.Today;
        Assert.True(rules.CanEdit(today, manager: false));
        Assert.True(rules.CanEdit(today.AddDays(-2), manager: false));
        Assert.False(rules.CanEdit(today.AddDays(-3), manager: false));
        Assert.False(rules.CanEdit(today.AddDays(1), manager: false));
        Assert.True(rules.CanEdit(today.AddDays(-30), manager: true));
        Assert.Equal("today and the past 2 days", rules.EditWindowText);
    }

    [Fact]
    public void A_day_is_due_at_the_deadline_hour_the_next_day()
    {
        var clock = new SalesClock(Options.Create(new SalesOptions()));
        var rules = new SalesRules(new SalesReportSettings { DeadlineHour = 12 }, clock);
        var date = new DateOnly(2026, 12, 15);
        var due = rules.DueAt(date);
        Assert.Equal(new DateTime(2026, 12, 16, 12, 0, 0), due.DateTime);
        Assert.Equal(TimeSpan.FromHours(4), due.Offset);
        var onTime = new SalesEntry { SubmittedAt = due.AddMinutes(-1) };
        var late = new SalesEntry { SubmittedAt = due.AddMinutes(1) };
        Assert.Equal(ReportState.OnTime, rules.StatusOf(onTime, date).State);
        Assert.Equal(ReportState.Late, rules.StatusOf(late, date).State);
    }

    [Fact]
    public void Blank_values_are_zero_and_too_large_values_are_flagged()
    {
        var raw = new List<string?> { "1,200", "", null, "99999999999" };
        var v = EntryService.ParseValues(raw);
        Assert.Equal(1200, v[0, 0]);
        Assert.Equal(0, v[0, 1]);
        Assert.Equal(0, v[0, 2]);
        Assert.Equal(int.MaxValue, v[1, 0]);
    }

    [Fact]
    public void Light_gradient_variables_match_the_page_script()
    {
        Assert.Equal("--header-bg:#EE2E24", LightGradient.HeaderVariable(null, "flat"));
        Assert.StartsWith("--bg-top:#", LightGradient.CssVariables("#1F6FEB", "soft"));
    }

    private static UserDto Staff(Dictionary<string, FeatureAccessDto> permissions) => new(
        3, "sales_staff", "Sales", "96890000002", "admin", ["admin"], [], "2026-01-01T00:00:00Z", Permissions: permissions);

    [Fact]
    public void Staff_with_only_daily_sales_access_land_on_the_sales_screens()
    {
        var reports = Staff(new() { [PortalFeatures.DailySalesReports] = new(true, false, false) });
        var settingsOnly = Staff(new() { [PortalFeatures.DailySalesSettings] = new(true, false, false) });
        Assert.Equal("/admin/sales/", Portal.Application.Services.RoleHelpers.RedirectHome(reports));
        Assert.Equal("/admin/sales/settings/", Portal.Application.Services.RoleHelpers.RedirectHome(settingsOnly));
        Assert.True(Portal.Application.Services.RoleHelpers.HasAdminStaffAccess(reports));
    }

    [Fact]
    public void Switch_app_lists_only_the_sites_the_supervisor_can_use()
    {
        var sites = new Portal.Web.Sites.SitesOptions
        {
            Bol = new() { Hosts = ["bol.test"], Url = "http://bol.test" },
            Sales = new() { Hosts = ["sales.test"], Url = "http://sales.test" },
        };
        var both = Supervisor(true, ("1001", "Al Khoud")) with
        {
            Permissions = new Dictionary<string, FeatureAccessDto>
            {
                [PortalFeatures.DailySales] = new(false, false, true),
                [PortalFeatures.Documents] = new(false, false, true),
            }
        };
        var salesOnly = Supervisor(true, ("1001", "Al Khoud"));

        var apps = Portal.Web.Sites.SiteSwitch.AppsFor(both, Portal.Web.Sites.SiteKind.Bol, sites);
        Assert.Equal(["bol", "sales"], apps.Select(a => a.Key));
        Assert.True(apps[0].Current);
        Assert.Equal(["sales"], Portal.Web.Sites.SiteSwitch.AppsFor(salesOnly, Portal.Web.Sites.SiteKind.Sales, sites).Select(a => a.Key));
    }
}
