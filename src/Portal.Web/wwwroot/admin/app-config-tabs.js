(function () {
  // The App Configuration tab strip on the Products and Fuel Stations screens. Those two screens live in the
  // admin app; Branding, Email, OTP and Roles live on /admin/app-configuration/. Both show the same strip.
  var TABS = [
    { key: "branding", label: "Branding", href: "/admin/app-configuration/?tab=branding", feature: "portal_settings" },
    { key: "products", label: "Products", href: "/admin/products/", feature: "products", spa: true },
    { key: "stations", label: "Fuel Stations", href: "/admin/fuel-stations/", feature: "platforms", spa: true },
    { key: "email", label: "Email", href: "/admin/app-configuration/?tab=email", feature: "portal_settings" },
    { key: "otp", label: "OTP", href: "/admin/app-configuration/?tab=otp", feature: "portal_settings" },
    { key: "roles", label: "Roles", href: "/admin/app-configuration/?tab=roles", superadmin: true },
  ];

  function allowed(user, tab) {
    if (!user) return false;
    if (tab.superadmin) return !!user.is_superadmin;
    return window.PortalAuthz ? window.PortalAuthz.can(user, tab.feature, "read") : false;
  }

  function placeSlider(host) {
    var track = host.querySelector(".portal-settings__tab-track");
    var slider = host.querySelector(".portal-settings__tab-slider");
    var active = host.querySelector(".portal-settings__tab.is-current");
    if (!track || !slider || !active || !active.offsetWidth) {
      if (slider) slider.hidden = true;
      return;
    }
    var trackRect = track.getBoundingClientRect();
    var rect = active.getBoundingClientRect();
    slider.hidden = false;
    slider.style.width = rect.width + "px";
    slider.style.transform = "translateX(" + (rect.left - trackRect.left) + "px)";
  }

  function render(host, user) {
    var current = host.getAttribute("data-current");
    var html =
      '<div class="portal-settings__tab-track" role="tablist" aria-label="App Configuration sections">' +
      '<span class="portal-settings__tab-slider" aria-hidden="true" hidden></span>';
    TABS.forEach(function (tab) {
      if (!allowed(user, tab)) return;
      var isCurrent = tab.key === current;
      html +=
        '<a class="portal-settings__tab' + (isCurrent ? " is-current" : "") + '" role="tab" href="' + tab.href + '"' +
        ' aria-selected="' + (isCurrent ? "true" : "false") + '"' + (tab.spa ? ' data-spa="true"' : "") + ">" +
        tab.label + "</a>";
    });
    html += "</div>";
    host.innerHTML = html;
    host.hidden = false;
    host.addEventListener("click", function (e) {
      var link = e.target.closest("a[data-spa]");
      if (!link || !window.AdminRouter) return;
      e.preventDefault();
      window.AdminRouter.navigate(new URL(link.href).pathname);
    });
    // The strip sits in an admin panel that may still be hidden; place the slider once it has a size.
    if (window.ResizeObserver) {
      new ResizeObserver(function () {
        placeSlider(host);
      }).observe(host);
    }
    requestAnimationFrame(function () {
      placeSlider(host);
    });
  }

  function hosts() {
    return document.querySelectorAll("[data-app-config-tabs]");
  }

  function start() {
    fetch("/api/me", { credentials: "same-origin" })
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (data) {
        var user = data && data.user;
        hosts().forEach(function (host) {
          render(host, user);
        });
      })
      .catch(function () {});
  }

  window.addEventListener("resize", function () {
    hosts().forEach(placeSlider);
  });
  window.addEventListener("admin:routechange", function () {
    requestAnimationFrame(function () {
      hosts().forEach(placeSlider);
    });
  });

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start);
  } else {
    start();
  }
})();
