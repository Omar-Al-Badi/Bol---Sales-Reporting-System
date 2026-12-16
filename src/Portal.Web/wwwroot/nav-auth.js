(function () {
  var siteHeaderNav = document.getElementById("site-header-nav");
  var linkAdmin = document.getElementById("link-admin");
  var linkAppConfig = document.getElementById("link-app-config");
  var linkBols = document.getElementById("link-bols");
  var linkSales = document.getElementById("link-sales");
  var profileLinkPortalSettings = document.getElementById(
    "profile-link-portal-settings"
  );
  var profileLinkAdminSection = document.getElementById(
    "profile-link-admin-section"
  );
  var profileMenu = document.getElementById("profile-menu");
  var profileMenuUser = document.getElementById("profile-menu-user");
  var btnLogout = document.getElementById("btn-logout");

  if (
    !siteHeaderNav &&
    !linkAdmin &&
    !linkAppConfig &&
    !linkBols &&
    !linkSales &&
    !profileLinkPortalSettings &&
    !profileLinkAdminSection &&
    !profileMenu
  ) {
    return;
  }

  if (btnLogout) {
    btnLogout.addEventListener("click", function () {
      fetch("/api/logout", {
        method: "POST",
        credentials: "same-origin",
        body: "{}",
      }).finally(function () {
        window.location.href = window.location.pathname.startsWith("/admin/")
          ? "/admin/login/"
          : "/login/";
      });
    });
  }

  function normalizePath(path) {
    if (!path) return "/";
    var p = path.split("?")[0].split("#")[0];
    if (p.endsWith("/index.html")) {
      p = p.slice(0, -"/index.html".length) || "/";
    }
    if (p.length > 1 && p.endsWith("/")) {
      p = p.slice(0, -1);
    }
    return p || "/";
  }

  function resolveLinkPath(href) {
    if (!href || href === "#") return null;
    try {
      return normalizePath(new URL(href, window.location.href).pathname);
    } catch (e) {
      return null;
    }
  }

  function isCurrentNavLink(linkPath, currentPath, link) {
    if (!linkPath) return false;
    if (linkPath === currentPath) return true;
    if (currentPath.startsWith(linkPath + "/")) return true;
    // App Configuration also covers the Products and Fuel Stations screens.
    var also = link && link.getAttribute("data-also-current");
    if (!also) return false;
    return also.split(",").some(function (p) {
      p = normalizePath(p.trim());
      return p === currentPath || currentPath.startsWith(p + "/");
    });
  }

  function updateNavSlider() {
    var slider = document.getElementById("site-header-nav-slider");
    var nav = document.getElementById("site-header-nav");
    if (!slider || !nav || nav.hidden) return;

    var active = nav.querySelector(
      ".site-header__nav-link.is-current:not([hidden])"
    );
    if (!active) {
      slider.hidden = true;
      return;
    }

    slider.hidden = false;
    var track = nav.querySelector(".site-header__nav-track");
    if (!track) return;

    var trackRect = track.getBoundingClientRect();
    var linkRect = active.getBoundingClientRect();
    slider.style.width = linkRect.width + "px";
    slider.style.transform =
      "translateX(" + (linkRect.left - trackRect.left) + "px)";
  }

  function markCurrentNavLink() {
    var nav = document.getElementById("site-header-nav");
    if (!nav) return;

    var currentPath = normalizePath(window.location.pathname);
    nav.querySelectorAll(".site-header__nav-link").forEach(function (link) {
      var linkPath = resolveLinkPath(link.getAttribute("href"));
      var isCurrent = isCurrentNavLink(linkPath, currentPath, link);
      link.classList.toggle("is-current", isCurrent);
      if (isCurrent) {
        link.setAttribute(
          "aria-current",
          linkPath === currentPath ? "page" : "true"
        );
        link.hidden = false;
      } else {
        link.removeAttribute("aria-current");
      }
    });

    updateNavSlider();
  }

  function setNavLinkVisible(link, visible) {
    if (!link) return;
    if (link.classList.contains("is-current")) {
      link.hidden = false;
      return;
    }
    link.hidden = !visible;
  }

  function hasAdminAccess(user) {
    return window.PortalAuthz
      ? window.PortalAuthz.hasAdminAreaAccess(user)
      : !!(user && (user.role === "superadmin" || user.role === "admin"));
  }

  function hasSuperadminAccess(user) {
    return !!(user && user.is_superadmin);
  }

  function hasPortalSettingsAccess(user) {
    if (hasSuperadminAccess(user)) return true;
    return window.PortalAuthz
      ? window.PortalAuthz.can(user, "portal_settings", "read")
      : false;
  }

  function isPortalSettingsPage() {
    return normalizePath(window.location.pathname) === "/admin/app-configuration";
  }

  function userLabel(user) {
    if (!user) return "";
    return user.display_name || user.username || user.phone_number || "User";
  }

  function roleLabel(role) {
    if (window.PortalAuthz) return window.PortalAuthz.roleLabel(role);
    if (role === "superadmin") return "Super Admin";
    if (role === "admin") return "Admin";
    if (role === "operator") return "Supervisor";
    return role;
  }

  function applyNavAuth(user) {
    var adminAccess = hasAdminAccess(user);

    if (siteHeaderNav) {
      siteHeaderNav.hidden = !adminAccess;
    }

    setNavLinkVisible(linkAdmin, window.PortalAuthz ? window.PortalAuthz.can(user, "users", "read") : adminAccess);
    if (linkSales) {
      var canSalesReports = window.PortalAuthz ? window.PortalAuthz.can(user, "daily_sales_reports", "read") : false;
      var canSalesSettings = window.PortalAuthz ? window.PortalAuthz.can(user, "daily_sales_settings", "read") : false;
      linkSales.setAttribute("href", canSalesReports ? "/admin/sales/" : "/admin/sales/settings/");
      setNavLinkVisible(linkSales, canSalesReports || canSalesSettings);
    }

    if (linkAppConfig) {
      var canSettings = hasPortalSettingsAccess(user);
      var canProducts = window.PortalAuthz ? window.PortalAuthz.can(user, "products", "read") : adminAccess;
      var canStations = window.PortalAuthz ? window.PortalAuthz.can(user, "platforms", "read") : adminAccess;
      // Opens the first App Configuration tab this user can see.
      linkAppConfig.setAttribute(
        "href",
        canSettings ? "/admin/app-configuration/" : canProducts ? "/admin/products/" : "/admin/fuel-stations/"
      );
      setNavLinkVisible(linkAppConfig, canSettings || canProducts || canStations);
    }
    setNavLinkVisible(linkBols, window.PortalAuthz ? window.PortalAuthz.can(user, "documents", "read") : adminAccess);

    if (profileLinkPortalSettings) {
      profileLinkPortalSettings.hidden = !hasPortalSettingsAccess(user);
    }

    if (profileLinkAdminSection) {
      var adminSection =
        window.PortalAuthz &&
        (window.PortalAuthz.can(user, "users", "read") ||
          window.PortalAuthz.can(user, "products", "read") ||
          window.PortalAuthz.can(user, "platforms", "read") ||
          window.PortalAuthz.can(user, "documents", "read") ||
          window.PortalAuthz.can(user, "daily_sales_reports", "read") ||
          window.PortalAuthz.can(user, "daily_sales_settings", "read"));
      profileLinkAdminSection.hidden = !adminSection;
    }

    if (profileMenu) {
      profileMenu.hidden = !user;
      if (user && profileMenuUser) {
        profileMenuUser.textContent =
          userLabel(user) + " (" + roleLabel(user) + ")";
      }
    }

    markCurrentNavLink();
  }

  markCurrentNavLink();
  window.addEventListener("resize", updateNavSlider);
  window.addEventListener("admin:routechange", markCurrentNavLink);

  fetch("/api/me", { credentials: "same-origin" })
    .then(function (res) {
      if (!res.ok) {
        return null;
      }
      return res.json();
    })
    .then(function (data) {
      applyNavAuth(data && data.user ? data.user : null);
    })
    .catch(function () {
      applyNavAuth(null);
    });
})();
