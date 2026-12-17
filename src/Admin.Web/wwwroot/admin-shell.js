(function () {
  // The Admin app's frame: a left sidebar with grouped links (sub-pages open in a fly-out beside the row),
  // a page header with the company name, page title, clock and theme button, and a tab strip for the
  // current page's sub-pages. It replaces the old top header and pill bar, which stay in the page hidden
  // because the page scripts still read them (branding, logout, theme).

  var ICONS = {
    doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="13" x2="16" y2="13"/><line x1="8" y1="17" x2="16" y2="17"/>',
    check: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    cal: '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>',
    users: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    bell: '<path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>',
    fuel: '<line x1="3" y1="22" x2="15" y2="22"/><line x1="4" y1="9" x2="14" y2="9"/><path d="M14 22V4a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2 2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
    sliders: '<line x1="4" y1="21" x2="4" y2="14"/><line x1="4" y1="10" x2="4" y2="3"/><line x1="12" y1="21" x2="12" y2="12"/><line x1="12" y1="8" x2="12" y2="3"/><line x1="20" y1="21" x2="20" y2="16"/><line x1="20" y1="12" x2="20" y2="3"/><line x1="1" y1="14" x2="7" y2="14"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="17" y1="16" x2="23" y2="16"/>',
    caret: '<path d="M9 6l6 6-6 6"/>',
    collapse: '<path d="M11 18l-6-6 6-6M19 18l-6-6 6-6"/>',
    updown: '<path d="M7 15l5 5 5-5M7 9l5-5 5 5"/>',
    tick: '<path d="M20 6L9 17l-5-5"/>',
    menu: '<line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/>',
    close: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  };

  // Each link shows only to users whose role can read its feature. A link with tabs opens the first tab the
  // user can see; its fly-out (and the strip under the page header) lists them all.
  var NAV = [
    {
      group: "Operations",
      items: [
        { key: "bols", label: "Bills of Lading", icon: "doc", href: "/admin/documents/", feature: "documents",
          sub: "View submitted bills, open originals, and fix the crop when needed." },
      ],
    },
    {
      group: "Sales",
      items: [
        { key: "sales-status", label: "Reporting Status", icon: "check", href: "/admin/sales/", feature: "daily_sales_reports",
          sub: "Every fuel station's Daily Sales report for one day, missing first." },
        { key: "sales-month", label: "Monthly Report", icon: "cal", href: "/admin/sales/month/", feature: "daily_sales_reports",
          sub: "Litres by fuel station and product. Export in the station template." },
      ],
    },
    {
      group: "Administration",
      items: [
        { key: "users", label: "Users & Permissions", icon: "users",
          sub: "Staff accounts and what each role can do.",
          tabs: [
            { key: "staff", label: "Staff", href: "/admin/users/#staff", feature: "users", count: "/api/admin/users?page=1&page_size=1&kind=staff" },
            { key: "roles", label: "Roles", href: "/admin/app-configuration/?tab=roles", superadmin: true },
          ] },
        { key: "fuelstations", label: "Fuel Stations", icon: "fuel",
          sub: "Fuel stations, the products they sell, and their supervisors.",
          tabs: [
            { key: "stations", label: "Fuel Stations", href: "/admin/fuel-stations/", feature: "platforms", count: "/api/admin/platforms?page=1&page_size=1" },
            { key: "products", label: "Products", href: "/admin/products/", feature: "products", count: "/api/admin/products?page=1&page_size=1" },
            { key: "supervisors", label: "Supervisors", href: "/admin/users/#supervisors", feature: "users", count: "/api/admin/users?page=1&page_size=1&kind=supervisors" },
          ] },
        { key: "appconfig", label: "App Configuration", icon: "gear",
          sub: "Company branding for the Bill of Lading and Daily Sales sites.",
          tabs: [
            { key: "branding", label: "Branding", href: "/admin/app-configuration/?tab=branding", feature: "portal_settings" },
          ] },
        { key: "alerts", label: "Alert Settings", icon: "bell",
          sub: "How login codes are sent by SMS, and how Bills of Lading are emailed.",
          tabs: [
            { key: "otp", label: "OTP", href: "/admin/app-configuration/?tab=otp", feature: "portal_settings" },
            { key: "email", label: "Email", href: "/admin/app-configuration/?tab=email", feature: "portal_settings" },
          ] },
        { key: "report", label: "Report Configuration", icon: "sliders", href: "/admin/sales/settings/", feature: "daily_sales_settings",
          sub: "The reporting deadline, how long supervisors can correct past days, and the Excel export headings." },
      ],
    },
  ];

  var SIDEBAR_KEY = "admin-sidebar";
  var user = null;
  var counts = {};
  var els = {};

  function svg(name, cls) {
    return '<svg' + (cls ? ' class="' + cls + '"' : "") + ' viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + ICONS[name] + "</svg>";
  }

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }

  function normalizePath(path) {
    var p = (path || "/").split("?")[0].split("#")[0];
    if (p.endsWith("/index.html")) p = p.slice(0, -"/index.html".length) || "/";
    if (p.length > 1 && p.endsWith("/")) p = p.slice(0, -1);
    return p.toLowerCase() || "/";
  }

  function can(entry) {
    if (!user) return false;
    if (entry.superadmin) return !!user.is_superadmin;
    if (!entry.feature) return true;
    return window.PortalAuthz ? window.PortalAuthz.can(user, entry.feature, "read") : false;
  }

  function visibleTabs(item) {
    return (item.tabs || []).filter(can);
  }

  function itemVisible(item) {
    return item.tabs ? visibleTabs(item).length > 0 : can(item);
  }

  function itemHref(item) {
    if (!item.tabs) return item.href;
    var first = visibleTabs(item)[0];
    return first ? first.href : "#";
  }

  // Which link and tab the address is showing.
  function resolveCurrent() {
    var path = normalizePath(location.pathname);
    var tab = (new URLSearchParams(location.search).get("tab") || "").toLowerCase();
    var hash = (location.hash || "").replace("#", "").toLowerCase();
    if (path === "/admin/users") {
      return hash === "supervisors" ? { item: "fuelstations", tab: "supervisors" } : { item: "users", tab: "staff" };
    }
    if (path === "/admin/products") return { item: "fuelstations", tab: "products" };
    if (path === "/admin/fuel-stations") return { item: "fuelstations", tab: "stations" };
    if (path === "/admin/app-configuration") {
      if (tab === "roles" || tab === "rbac") return { item: "users", tab: "roles" };
      if (tab === "email" || tab === "otp") return { item: "alerts", tab: tab };
      return { item: "appconfig", tab: "branding" };
    }
    if (path === "/admin/sales/month") return { item: "sales-month" };
    if (path === "/admin/sales/settings") return { item: "report" };
    if (path === "/admin/sales") return { item: "sales-status" };
    if (path.indexOf("/admin/documents") === 0 || path === "/admin/document-management") {
      return { item: "bols", detail: /^\/admin\/documents\/\d+$/.test(path) };
    }
    return { item: null };
  }

  function findItem(key) {
    for (var g = 0; g < NAV.length; g++) {
      for (var i = 0; i < NAV[g].items.length; i++) {
        if (NAV[g].items[i].key === key) return { group: NAV[g].group, item: NAV[g].items[i] };
      }
    }
    return null;
  }

  // ---- Building -------------------------------------------------------------------------------------

  function brandInfo() {
    var logo = document.querySelector(".site-header__logo");
    var title = document.querySelector(".site-header__title");
    return {
      logo: logo ? logo.getAttribute("src") : "/AlMaha-logo.png",
      company: title ? (title.dataset.companyName || title.textContent || "").trim() : "",
    };
  }

  function build() {
    var brand = brandInfo();
    document.documentElement.classList.add("as-on");
    try {
      if (localStorage.getItem(SIDEBAR_KEY) === "collapsed") document.documentElement.setAttribute("data-sidebar", "collapsed");
    } catch (e) { /* ignore */ }

    var shell = document.createElement("div");
    shell.className = "as-shell";
    shell.innerHTML =
      '<aside class="as-side" id="as-side" aria-label="Sidebar">' +
      '<div class="as-side__in">' +
      '<a class="as-brand" id="as-brand" href="/admin/">' +
      '<img id="as-brand-logo" src="' + esc(brand.logo) + '" alt="" />' +
      '<span><b>Retail Operations</b><small>Administration</small></span></a>' +
      '<button class="as-side-toggle" id="as-side-toggle" type="button" aria-controls="as-nav">' + svg("collapse") + "</button>" +
      '<button class="as-menu-btn" id="as-menu-btn" type="button" aria-controls="as-nav" aria-expanded="false" aria-label="Open menu">' + svg("menu") + "</button>" +
      '<nav class="as-nav" id="as-nav" aria-label="Sections"></nav>' +
      '<button class="as-me" id="as-me" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="as-user-menu" hidden>' +
      '<span class="as-av" id="as-av"></span>' +
      '<span class="as-me__id"><b id="as-me-name"></b><span class="as-rl" id="as-me-role"></span></span>' +
      svg("updown", "as-me__chev") + "</button>" +
      "</div></aside>" +
      '<div class="as-main" id="as-main">' +
      '<header class="as-head">' +
      '<svg class="as-arcs" viewBox="0 0 400 400" fill="none" aria-hidden="true"><circle cx="200" cy="200" r="190" stroke="#EE3124" stroke-width="1.4"/><circle cx="214" cy="200" r="190" stroke="#B4B4B4" stroke-opacity=".6" stroke-width="1.2"/></svg>' +
      '<div class="as-head__text"><span class="as-eyebrow" id="as-eyebrow">' + esc(brand.company) + "</span>" +
      '<h1 class="as-title" id="as-title"></h1><p class="as-sub" id="as-sub"></p></div>' +
      '<div class="as-head__r" id="as-head-r"><span class="as-clock"><b id="as-clock">--:--:--</b><small id="as-clock-d"></small></span></div>' +
      "</header>" +
      '<div class="as-segbar" id="as-segbar" hidden><div class="as-seg" id="as-seg" role="tablist"></div></div>' +
      "</div>";

    var menu = document.createElement("div");
    menu.className = "as-pop as-user-menu";
    menu.id = "as-user-menu";
    menu.setAttribute("role", "menu");
    menu.hidden = true;
    menu.innerHTML =
      '<div class="as-pop__head"><span class="as-av" id="as-um-av"></span>' +
      '<span class="as-pop__id"><b id="as-um-name"></b><small id="as-um-role"></small></span></div>' +
      '<div class="as-pop__sep" role="separator"></div>';

    var fly = document.createElement("div");
    fly.className = "as-pop as-fly";
    fly.id = "as-fly";
    fly.setAttribute("role", "menu");
    fly.hidden = true;

    var scrim = document.createElement("div");
    scrim.className = "as-scrim";
    scrim.id = "as-scrim";
    scrim.hidden = true;

    // The page content moves into the new main column; the old header and pill bar stay, hidden.
    var mainCol = shell.querySelector("#as-main");
    Array.prototype.slice.call(document.body.querySelectorAll(":scope > main")).forEach(function (m) {
      mainCol.appendChild(m);
    });
    document.body.insertBefore(shell, document.body.firstChild);
    document.body.appendChild(menu);
    document.body.appendChild(fly);
    document.body.appendChild(scrim);

    // Reuse the page's own theme and logout buttons, so their existing handlers keep working.
    var theme = document.getElementById("theme-toggle");
    if (theme) {
      shell.querySelector("#as-head-r").appendChild(theme);
      // Same icons as the Retail Operations theme button (18px, its sun and moon).
      var sun = theme.querySelector(".theme-toggle__icon--sun");
      var moon = theme.querySelector(".theme-toggle__icon--moon");
      var open = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
      if (sun) sun.innerHTML = open + '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
      if (moon) moon.innerHTML = open + '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
    }
    var logout = document.getElementById("btn-logout");
    if (logout) {
      logout.className = "as-pop__item";
      logout.textContent = "Log out";
      menu.appendChild(logout);
    }

    els = {
      nav: shell.querySelector("#as-nav"),
      title: shell.querySelector("#as-title"),
      sub: shell.querySelector("#as-sub"),
      eyebrow: shell.querySelector("#as-eyebrow"),
      logo: shell.querySelector("#as-brand-logo"),
      brand: shell.querySelector("#as-brand"),
      segbar: shell.querySelector("#as-segbar"),
      seg: shell.querySelector("#as-seg"),
      me: shell.querySelector("#as-me"),
      toggle: shell.querySelector("#as-side-toggle"),
      menuBtn: shell.querySelector("#as-menu-btn"),
      userMenu: menu,
      fly: fly,
      scrim: scrim,
    };

    bindSidebarToggle();
    bindDrawer();
    bindUserMenu();
    bindFlyouts();
    bindClicks();
    watchBranding();
    tick();
    setInterval(tick, 1000);
  }

  function renderNav() {
    var html = "";
    NAV.forEach(function (group) {
      var items = group.items.filter(itemVisible);
      if (!items.length) return;
      html += '<span class="as-grp"><span>' + esc(group.group) + "</span></span>";
      items.forEach(function (item) {
        var tabs = visibleTabs(item);
        var hasFly = tabs.length > 1;
        html +=
          '<div class="as-row' + (hasFly ? " has-fly" : "") + '" data-key="' + item.key + '">' +
          '<a class="as-link" href="' + esc(itemHref(item)) + '" title="' + esc(item.label) + '"' +
          (hasFly ? ' aria-haspopup="true" aria-expanded="false"' : "") + ">" +
          svg(item.icon) + "<span>" + esc(item.label) + "</span>" + (hasFly ? svg("caret", "as-car") : "") + "</a>";
        // On phones the fly-out is not used: the tabs are listed under the row in the drawer.
        if (hasFly) {
          html += '<div class="as-subs">';
          tabs.forEach(function (tab) {
            html += '<a class="as-sublink" href="' + esc(tab.href) + '" data-tab="' + tab.key + '">' + esc(tab.label) + "</a>";
          });
          html += "</div>";
        }
        html += "</div>";
      });
    });
    els.nav.innerHTML = html;
  }

  function renderUser() {
    if (!user) return;
    var name = user.display_name || user.username || user.phone_number || "User";
    var role = window.PortalAuthz ? window.PortalAuthz.roleLabel(user) : user.role;
    var initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map(function (w) { return w.charAt(0); }).join("").toUpperCase() || "U";
    document.getElementById("as-av").textContent = initials;
    document.getElementById("as-um-av").textContent = initials;
    document.getElementById("as-me-name").textContent = name;
    document.getElementById("as-um-name").textContent = name;
    document.getElementById("as-me-role").textContent = role;
    document.getElementById("as-um-role").textContent = role;
    els.me.title = name;
    els.me.hidden = false;
  }

  // ---- State on the page ----------------------------------------------------------------------------

  function refresh() {
    if (!els.nav) return;
    var cur = resolveCurrent();
    els.nav.querySelectorAll(".as-row").forEach(function (row) {
      var on = row.getAttribute("data-key") === cur.item;
      var link = row.querySelector(".as-link");
      link.classList.toggle("is-active", on);
      if (on) row.classList.add("is-open");
      if (on) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
      row.querySelectorAll(".as-sublink").forEach(function (a) {
        a.classList.toggle("is-on", on && a.getAttribute("data-tab") === cur.tab);
      });
    });

    var found = cur.item ? findItem(cur.item) : null;
    var item = found && found.item;
    if (cur.detail) {
      var detailTitle = document.getElementById("bol-detail-title");
      els.title.textContent = detailTitle ? detailTitle.textContent : "Bill of Lading";
      els.sub.textContent = "";
    } else {
      els.title.textContent = item ? item.label : "";
      els.sub.textContent = item ? item.sub || "" : "";
    }

    var tabs = item && !cur.detail ? visibleTabs(item) : [];
    if (tabs.length > 1) {
      els.seg.innerHTML = tabs
        .map(function (tab) {
          var on = tab.key === cur.tab;
          var n = counts[tab.key];
          return (
            '<a class="as-seg__tab" role="tab" href="' + esc(tab.href) + '" aria-selected="' + (on ? "true" : "false") + '">' +
            esc(tab.label) + (typeof n === "number" ? '<span class="as-badge">' + n + "</span>" : "") + "</a>"
          );
        })
        .join("");
      els.segbar.hidden = false;
      loadCounts(tabs);
    } else {
      els.segbar.hidden = true;
      els.seg.innerHTML = "";
    }
  }

  var countsLoading = {};
  function loadCounts(tabs) {
    tabs.forEach(function (tab) {
      if (!tab.count || countsLoading[tab.key]) return;
      countsLoading[tab.key] = true;
      fetch(tab.count, { credentials: "same-origin" })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (data) {
          countsLoading[tab.key] = false;
          if (!data || typeof data.total !== "number" || counts[tab.key] === data.total) return;
          counts[tab.key] = data.total;
          refresh();
        })
        .catch(function () { countsLoading[tab.key] = false; });
    });
  }

  // Counts change when a user, product or station is added or removed; reload them after any save.
  function refreshCountsSoon() {
    clearTimeout(refreshCountsSoon.t);
    refreshCountsSoon.t = setTimeout(function () {
      counts = {};
      refresh();
    }, 400);
  }

  // ---- Navigation -----------------------------------------------------------------------------------

  // Moves to a link without a page load when the page can show it: an App Configuration tab on that page,
  // or a screen of the admin app. Anything else loads normally.
  function go(href, e) {
    var url;
    try { url = new URL(href, location.href); } catch (err) { return; }
    if (url.origin !== location.origin) return;
    var here = normalizePath(location.pathname);
    var there = normalizePath(url.pathname);

    if (here === "/admin/app-configuration" && there === here) {
      var tabEl = document.getElementById("ps-tab-" + (url.searchParams.get("tab") || "branding"));
      if (tabEl) {
        e.preventDefault();
        tabEl.click();
        closeDrawer();
        refresh();
      }
      return;
    }

    if (window.AdminRouter && window.AdminViews && window.AdminViews.getByPath(there) && document.getElementById("admin-main")) {
      e.preventDefault();
      closeDrawer();
      if (there === here) {
        if (url.hash && url.hash !== location.hash) location.hash = url.hash;
        refresh();
        return;
      }
      var unsaved = window.AdminInlineForm && window.AdminInlineForm.hasUnsavedChanges();
      window.AdminRouter.navigate(there);
      if (!unsaved && url.hash) history.replaceState(history.state, "", there + "/" + url.hash);
      refresh();
    }
  }

  function bindClicks() {
    document.addEventListener("click", function (e) {
      var a = e.target.closest(".as-link, .as-sublink, .as-fly__item, .as-seg__tab");
      if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
      if (a.classList.contains("as-link") && a.getAttribute("aria-haspopup") && isPhone()) {
        // On phones a row with sub-pages opens its list in the drawer instead of navigating.
        e.preventDefault();
        a.closest(".as-row").classList.toggle("is-open");
        return;
      }
      go(a.getAttribute("href"), e);
      hideFly();
    });
  }

  // ---- Sidebar collapse, phone drawer ---------------------------------------------------------------

  var phoneMq = window.matchMedia("(max-width: 1000px)");
  function isPhone() {
    return phoneMq.matches;
  }

  function bindSidebarToggle() {
    function sync() {
      var collapsed = document.documentElement.getAttribute("data-sidebar") === "collapsed";
      var label = collapsed ? "Expand sidebar" : "Collapse sidebar";
      els.toggle.setAttribute("aria-expanded", String(!collapsed));
      els.toggle.setAttribute("aria-label", label);
      els.toggle.title = label;
    }
    els.toggle.addEventListener("click", function () {
      var collapse = document.documentElement.getAttribute("data-sidebar") !== "collapsed";
      if (collapse) document.documentElement.setAttribute("data-sidebar", "collapsed");
      else document.documentElement.removeAttribute("data-sidebar");
      try { localStorage.setItem(SIDEBAR_KEY, collapse ? "collapsed" : "expanded"); } catch (e) { /* ignore */ }
      sync();
    });
    sync();
  }

  function openDrawer() {
    document.documentElement.classList.add("as-drawer-open");
    els.menuBtn.setAttribute("aria-expanded", "true");
    els.menuBtn.setAttribute("aria-label", "Close menu");
    els.menuBtn.innerHTML = svg("close");
    els.scrim.hidden = false;
  }

  function closeDrawer() {
    if (!document.documentElement.classList.contains("as-drawer-open")) return;
    document.documentElement.classList.remove("as-drawer-open");
    els.menuBtn.setAttribute("aria-expanded", "false");
    els.menuBtn.setAttribute("aria-label", "Open menu");
    els.menuBtn.innerHTML = svg("menu");
    els.scrim.hidden = true;
  }

  function bindDrawer() {
    els.menuBtn.addEventListener("click", function () {
      if (document.documentElement.classList.contains("as-drawer-open")) closeDrawer();
      else openDrawer();
    });
    els.scrim.addEventListener("click", closeDrawer);
    phoneMq.addEventListener("change", function () {
      if (!isPhone()) closeDrawer();
      closeUserMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeDrawer();
    });
  }

  // ---- User menu ------------------------------------------------------------------------------------

  function placeUserMenu() {
    var r = els.me.getBoundingClientRect();
    var width = 248;
    var m = els.userMenu;
    m.style.width = width + "px";
    if (isPhone()) {
      m.style.left = Math.max(8, window.innerWidth - width - 8) + "px";
      m.style.top = Math.round(r.bottom + 8) + "px";
      m.style.bottom = "auto";
      return;
    }
    m.style.left = Math.max(8, Math.min(r.right + 8, window.innerWidth - width - 8)) + "px";
    m.style.top = "auto";
    m.style.bottom = Math.max(8, window.innerHeight - r.bottom) + "px";
  }

  function closeUserMenu(returnFocus) {
    if (els.userMenu.hidden) return;
    els.userMenu.hidden = true;
    els.me.setAttribute("aria-expanded", "false");
    if (returnFocus) els.me.focus();
  }

  function bindUserMenu() {
    els.me.addEventListener("click", function () {
      if (els.userMenu.hidden) {
        placeUserMenu();
        els.userMenu.hidden = false;
        els.me.setAttribute("aria-expanded", "true");
      } else {
        closeUserMenu(false);
      }
    });
    document.addEventListener("pointerdown", function (e) {
      if (!els.userMenu.hidden && !els.userMenu.contains(e.target) && !els.me.contains(e.target)) closeUserMenu(false);
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape") closeUserMenu(true);
    });
    window.addEventListener("resize", function () {
      if (!els.userMenu.hidden) placeUserMenu();
    });
  }

  // ---- Fly-outs (desktop) ---------------------------------------------------------------------------

  var flyKey = null;
  var hideTimer = 0;

  function rowLink(key) {
    return els.nav.querySelector('.as-row[data-key="' + key + '"] > .as-link');
  }

  function showFly(key) {
    if (isPhone()) return;
    var found = findItem(key);
    if (!found) return;
    var tabs = visibleTabs(found.item);
    if (tabs.length < 2) return;
    clearTimeout(hideTimer);
    if (flyKey && flyKey !== key) hideFly();
    var cur = resolveCurrent();
    els.fly.innerHTML =
      '<div class="as-pop__head"><span class="as-fly__av">' + svg(found.item.icon) + "</span>" +
      '<span class="as-pop__id"><b>' + esc(found.item.label) + "</b><small>" + esc(found.group) + "</small></span></div>" +
      '<div class="as-pop__sep" role="separator"></div>' +
      tabs
        .map(function (tab) {
          var on = cur.item === key && cur.tab === tab.key;
          return '<a class="as-fly__item' + (on ? " is-on" : "") + '" role="menuitem" href="' + esc(tab.href) + '"><span>' + esc(tab.label) + "</span>" + svg("tick", "as-fly__ck") + "</a>";
        })
        .join("");
    var r = rowLink(key).getBoundingClientRect();
    els.fly.style.left = Math.round(r.right + 10) + "px";
    els.fly.style.top = Math.max(8, Math.round(r.top - 8)) + "px";
    els.fly.hidden = false;
    rowLink(key).setAttribute("aria-expanded", "true");
    flyKey = key;
  }

  function hideFly() {
    clearTimeout(hideTimer);
    if (!flyKey) return;
    var link = rowLink(flyKey);
    if (link) link.setAttribute("aria-expanded", "false");
    els.fly.hidden = true;
    flyKey = null;
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hideFly, 150);
  }

  function bindFlyouts() {
    els.nav.addEventListener("mouseover", function (e) {
      var row = e.target.closest(".as-row.has-fly");
      if (row) showFly(row.getAttribute("data-key"));
    });
    els.nav.addEventListener("mouseout", function (e) {
      var row = e.target.closest(".as-row.has-fly");
      if (row && !row.contains(e.relatedTarget) && !els.fly.contains(e.relatedTarget)) scheduleHide();
    });
    els.nav.addEventListener("focusin", function (e) {
      var row = e.target.closest(".as-row.has-fly");
      if (row) showFly(row.getAttribute("data-key"));
      else hideFly();
    });
    els.fly.addEventListener("mouseenter", function () { clearTimeout(hideTimer); });
    els.fly.addEventListener("mouseleave", scheduleHide);
    els.fly.addEventListener("focusout", function (e) {
      if (!els.fly.contains(e.relatedTarget) && !els.nav.contains(e.relatedTarget)) scheduleHide();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && flyKey) {
        var link = rowLink(flyKey);
        hideFly();
        if (link) link.focus();
      }
    });
    window.addEventListener("resize", hideFly);
  }

  // ---- Branding, clock ------------------------------------------------------------------------------

  function watchBranding() {
    function sync() {
      var b = brandInfo();
      if (b.logo && els.logo.getAttribute("src") !== b.logo) els.logo.setAttribute("src", b.logo);
      if (b.company) els.eyebrow.textContent = b.company;
    }
    var logo = document.querySelector(".site-header__logo");
    var title = document.querySelector(".site-header__title");
    if (window.MutationObserver) {
      var mo = new MutationObserver(sync);
      if (logo) mo.observe(logo, { attributes: true, attributeFilter: ["src"] });
      if (title) mo.observe(title, { childList: true, characterData: true, subtree: true, attributes: true });
    }
    sync();
  }

  function tick() {
    var d = new Date();
    var c = document.getElementById("as-clock");
    var cd = document.getElementById("as-clock-d");
    if (c) c.textContent = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Muscat" });
    if (cd) cd.textContent = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Muscat" }) + " · Oman (GST)";
  }

  // ---- Start ----------------------------------------------------------------------------------------

  function start() {
    build();
    refresh();
    window.addEventListener("popstate", refresh);
    window.addEventListener("hashchange", refresh);
    window.addEventListener("admin:routechange", function () {
      requestAnimationFrame(refresh);
    });
    // Tabs on App Configuration change the address with replaceState; follow along.
    ["pushState", "replaceState"].forEach(function (name) {
      var orig = history[name];
      history[name] = function () {
        var out = orig.apply(this, arguments);
        setTimeout(refresh, 0);
        return out;
      };
    });
    // The Bill of Lading detail title is filled in after the record loads.
    var detailTitle = document.getElementById("bol-detail-title");
    if (detailTitle && window.MutationObserver) {
      new MutationObserver(refresh).observe(detailTitle, { childList: true, characterData: true, subtree: true });
    }
    // A save that adds or removes a user, product or station changes the counts.
    var origFetch = window.fetch;
    window.fetch = function (input, init) {
      var method = (init && init.method ? init.method : "GET").toUpperCase();
      var p = origFetch.apply(this, arguments);
      var u = typeof input === "string" ? input : input && input.url;
      if (method !== "GET" && /\/api\/admin\/(users|products|platforms|fs-data)/.test(u || "")) {
        p.then(refreshCountsSoon, function () {});
      }
      return p;
    };

    origFetch("/api/me", { credentials: "same-origin" })
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (data) {
        user = data && data.user ? data.user : null;
        if (user) {
          els.brand.setAttribute("href", window.PortalAuthz ? window.PortalAuthz.homePath(user) : "/admin/users/");
        }
        renderNav();
        renderUser();
        refresh();
      })
      .catch(function () {});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
