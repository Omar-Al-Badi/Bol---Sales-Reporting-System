(function () {
  var DEFAULT_COMPANY_NAME = "al Maha Petroleum Products Marketing Company";
  var DEFAULT_COMPANY_TAGLINE = "With you everywhere";
  // A supervisor site (BoL or Daily Sales) can name itself before this script runs.
  var DEFAULT_APP_SUBTITLE =
    (window.__SUPERVISOR_SITE__ && window.__SUPERVISOR_SITE__.subtitle) ||
    "Bill of Lading Automation";
  // Default "Supervisor Body Gradient" style; matches PortalConstants.DefaultLightGradientStyle.
  var DEFAULT_BODY_GRADIENT_STYLE = "soft";
  var DEFAULT_LOGO_PATH = "/AlMaha-logo.png";
  var DEFAULT_ICON_PATH = "/almaha-logo-icon.png";
  var STORAGE_KEY = "bol-branding";
  var cachedSettings = null;
  var fetchedFromApi = false;
  var appliedCompanyName = DEFAULT_COMPANY_NAME;
  var MOBILE_MQ = window.matchMedia("(max-width: 640px)");
  var fitTitlesRaf = 0;
  var fitTitlesResizeTimer = 0;

  function splitCompanyName(name) {
    var words = name.trim().split(/\s+/);
    if (words.length <= 2) {
      return { line1: name, line2: "" };
    }
    var splitAt = Math.ceil(words.length / 2);
    return {
      line1: words.slice(0, splitAt).join(" "),
      line2: words.slice(splitAt).join(" "),
    };
  }

  function getTitleCompanyName(titleEl) {
    if (titleEl.dataset.companyName) {
      return titleEl.dataset.companyName;
    }
    if (titleEl.classList.contains("site-header__title--stacked")) {
      var lines = titleEl.querySelectorAll(".site-header__title-line");
      return Array.prototype.map
        .call(lines, function (line) {
          return line.textContent;
        })
        .join(" ");
    }
    return titleEl.textContent;
  }

  function renderHeaderTitle(titleEl, companyName) {
    var name = companyName || DEFAULT_COMPANY_NAME;
    titleEl.dataset.companyName = name;
    titleEl.style.fontSize = "";

    if (MOBILE_MQ.matches && !titleEl.closest(".page-heading")) {
      var lines = splitCompanyName(name);
      titleEl.classList.add("site-header__title--stacked");
      titleEl.textContent = "";

      var line1 = document.createElement("span");
      line1.className = "site-header__title-line";
      line1.textContent = lines.line1;
      titleEl.appendChild(line1);

      if (lines.line2) {
        var line2 = document.createElement("span");
        line2.className = "site-header__title-line";
        line2.textContent = lines.line2;
        titleEl.appendChild(line2);
      }
      return;
    }

    titleEl.classList.remove("site-header__title--stacked");
    titleEl.textContent = name;
  }

  function fitHeaderTitles() {
    cancelAnimationFrame(fitTitlesRaf);
    fitTitlesRaf = requestAnimationFrame(function () {
      document.querySelectorAll(".site-header__title").forEach(function (title) {
        renderHeaderTitle(title, getTitleCompanyName(title));
      });
    });
  }

  function scheduleFitHeaderTitles() {
    clearTimeout(fitTitlesResizeTimer);
    fitTitlesResizeTimer = setTimeout(fitHeaderTitles, 100);
  }

  function initHeaderTitleFit() {
    fitHeaderTitles();

    if (typeof MOBILE_MQ.addEventListener === "function") {
      MOBILE_MQ.addEventListener("change", scheduleFitHeaderTitles);
    } else if (typeof MOBILE_MQ.addListener === "function") {
      MOBILE_MQ.addListener(scheduleFitHeaderTitles);
    }

    window.addEventListener("resize", scheduleFitHeaderTitles);

    document.querySelectorAll(".site-header__inner").forEach(function (inner) {
      if (typeof ResizeObserver === "function") {
        new ResizeObserver(scheduleFitHeaderTitles).observe(inner);
      }
    });

    document.querySelectorAll(".site-header__utilities").forEach(function (utilities) {
      if (typeof MutationObserver === "function") {
        new MutationObserver(scheduleFitHeaderTitles).observe(utilities, {
          attributes: true,
          subtree: true,
          attributeFilter: ["hidden"],
        });
      }
    });

    document.querySelectorAll(".site-header__logo").forEach(function (logo) {
      if (logo.complete) {
        return;
      }
      logo.addEventListener("load", scheduleFitHeaderTitles);
    });
  }

  function normalizePath(path) {
    if (!path) {
      return "/";
    }
    var p = path.split("?")[0].split("#")[0];
    if (p.endsWith("/index.html")) {
      p = p.slice(0, -"/index.html".length) || "/";
    }
    if (p.length > 1 && p.endsWith("/")) {
      p = p.slice(0, -1);
    }
    return p;
  }

  function getGradientContext() {
    var path = normalizePath(window.location.pathname);
    if (window.__SUPERVISOR_SITE__ || path.indexOf("/upload-document") === 0 || path === "/login") {
      return "upload";
    }
    return "admin";
  }

  function defaultGradientStyleForContext(context) {
    return context === "admin" ? "soft" : DEFAULT_BODY_GRADIENT_STYLE;
  }

  function normalizeGradientStyleValue(style, fallback) {
    var emptyFallback = fallback || DEFAULT_BODY_GRADIENT_STYLE;
    if (style === true) {
      return "vivid";
    }
    if (style === false || style == null || style === "") {
      return emptyFallback;
    }
    if (window.normalizeGradientStyle) {
      return window.normalizeGradientStyle(style);
    }
    if (
      style === "soft" ||
      style === "vivid" ||
      style === DEFAULT_BODY_GRADIENT_STYLE ||
      style === "flat"
    ) {
      return style;
    }
    return emptyFallback;
  }

  function resolveGradientForContext(settings, context) {
    settings = settings || {};
    context = context || getGradientContext();
    // One body gradient for every page: the Supervisor Body Gradient (BoL and Daily Sales) also colours the admin pages.
    var colorKey = "upload_light_gradient_color";
    var styleKey = "upload_light_gradient_style";
    return {
      color: settings[colorKey] || null,
      style: normalizeGradientStyleValue(
        settings[styleKey],
        defaultGradientStyleForContext(context)
      ),
    };
  }

  function readStoredBranding() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return null;
      }
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") {
        return null;
      }
      if (!parsed.company_name && !parsed.logo_path && !parsed.company_tagline) {
        return null;
      }
      return {
        company_name: parsed.company_name || DEFAULT_COMPANY_NAME,
        company_tagline: parsed.company_tagline || DEFAULT_COMPANY_TAGLINE,
        logo_path: parsed.logo_path || DEFAULT_LOGO_PATH,
        upload_light_gradient_color: parsed.upload_light_gradient_color || null,
        upload_light_gradient_style: normalizeGradientStyleValue(
          parsed.upload_light_gradient_style,
          DEFAULT_BODY_GRADIENT_STYLE
        ),
      };
    } catch (_) {
      return null;
    }
  }

  function writeStoredBranding(settings) {
    if (!settings) {
      return;
    }
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          company_name: settings.company_name || DEFAULT_COMPANY_NAME,
          company_tagline: settings.company_tagline || DEFAULT_COMPANY_TAGLINE,
          logo_path: settings.logo_path || DEFAULT_LOGO_PATH,
          upload_light_gradient_color: settings.upload_light_gradient_color || null,
          upload_light_gradient_style: normalizeGradientStyleValue(
            settings.upload_light_gradient_style,
            DEFAULT_BODY_GRADIENT_STYLE
          ),
        })
      );
    } catch (_) {
      /* ignore quota / private mode */
    }
  }

  function markBrandingReady() {
    document.documentElement.setAttribute("data-branding-ready", "");
  }

  function applyAppBranding() {
    document.querySelectorAll(".site-header__subtitle").forEach(function (el) {
      el.textContent = DEFAULT_APP_SUBTITLE;
    });
    // Pages that render App Configuration branding on the server (the Daily Sales site) keep their tagline.
    if (!document.documentElement.hasAttribute("data-server-branding")) {
      document.querySelectorAll(".site-header__tagline").forEach(function (el) {
        el.textContent = DEFAULT_COMPANY_TAGLINE;
      });
    }
    fitHeaderTitles();
  }

  function applyTestModeIndicator(showIndicator) {
    var themeToggle = document.getElementById("theme-toggle");
    if (!themeToggle) {
      return;
    }
    if (showIndicator === true) {
      if (!themeToggle.classList.contains("theme-toggle--test-mode")) {
        themeToggle.classList.add("theme-toggle--test-mode");
        if (typeof window.applyTheme === "function") {
          var theme = document.documentElement.getAttribute("data-theme") || "light";
          window.applyTheme(theme);
        }
      }
      return;
    }
    if (themeToggle.classList.contains("theme-toggle--test-mode")) {
      themeToggle.classList.remove("theme-toggle--test-mode");
      if (typeof window.applyTheme === "function") {
        var currentTheme = document.documentElement.getAttribute("data-theme") || "light";
        window.applyTheme(currentTheme);
      }
    }
  }

  function resolveShowTestModeIndicator(data) {
    if (data && data.ui && typeof data.ui.show_test_mode_indicator === "boolean") {
      return data.ui.show_test_mode_indicator;
    }
    return data && data.test_mode === true;
  }

  function applyBranding(settings) {
    applyAppBranding();

    if (!settings) {
      markBrandingReady();
      return;
    }

    cachedSettings = settings;
    writeStoredBranding(settings);

    document.querySelectorAll(".site-header__title").forEach(function (el) {
      renderHeaderTitle(el, settings.company_name || DEFAULT_COMPANY_NAME);
    });

    document.querySelectorAll(".site-header__tagline").forEach(function (el) {
      el.textContent = settings.company_tagline || DEFAULT_COMPANY_TAGLINE;
    });

    document.querySelectorAll(".site-header__logo, .login-form__logo").forEach(function (el) {
      if (settings.logo_path) {
        el.src = settings.logo_path;
      }
      el.alt = settings.company_name || DEFAULT_COMPANY_NAME;
    });

    var favicon = document.querySelector('link[rel="icon"]');
    if (favicon && settings.logo_path) {
      // The built-in logo has its own rounded tab icon; an uploaded logo is used as is.
      favicon.href =
        settings.logo_path.toLowerCase() === DEFAULT_LOGO_PATH.toLowerCase()
          ? DEFAULT_ICON_PATH
          : settings.logo_path;
    }

    var nextCompanyName = settings.company_name || DEFAULT_COMPANY_NAME;
    if (document.title.indexOf(appliedCompanyName) !== -1) {
      document.title = document.title.replace(appliedCompanyName, nextCompanyName);
    }
    appliedCompanyName = nextCompanyName;

    if (typeof window.applyLightGradientColor === "function") {
      var gradient = resolveGradientForContext(settings);
      window.applyLightGradientColor(gradient.color, gradient.style);
    }

    // Every page (dashboard, BoL and Daily Sales) carries the saved Supervisor Header Gradient.
    if (typeof window.applyHeaderGradient === "function") {
      window.applyHeaderGradient(settings.header_light_gradient_color, settings.header_light_gradient_style);
    }

    markBrandingReady();
    fitHeaderTitles();
  }

  function fetchBranding() {
    if (fetchedFromApi && cachedSettings) {
      return Promise.resolve(cachedSettings);
    }

    return fetch("/api/portal-settings", { credentials: "same-origin" })
      .then(function (res) {
        if (!res.ok) {
          return null;
        }
        return res.json();
      })
      .then(function (data) {
        if (data && data.settings) {
          fetchedFromApi = true;
          applyBranding(data.settings);
        } else {
          markBrandingReady();
        }
        // No settings answer: leave the button as the server drew it.
        if (data) {
          applyTestModeIndicator(resolveShowTestModeIndicator(data));
        }
        return cachedSettings;
      })
      .catch(function () {
        markBrandingReady();
        return cachedSettings;
      });
  }

  window.applyPortalBranding = applyBranding;
  window.fitHeaderTitles = fitHeaderTitles;
  window.applyPortalGradient = function (baseHex, style) {
    if (typeof window.applyLightGradientColor !== "function") {
      return;
    }
    var branding =
      typeof window.getPortalBranding === "function"
        ? window.getPortalBranding()
        : null;
    var gradient = resolveGradientForContext(branding);
    var gradientColor =
      baseHex !== undefined && baseHex !== null ? baseHex : gradient.color;
    var gradientStyle =
      typeof style === "string" || typeof style === "boolean" ? style : gradient.style;
    window.applyLightGradientColor(gradientColor || null, gradientStyle);
  };
  window.getGradientContext = getGradientContext;
  window.resolvePortalGradient = resolveGradientForContext;
  window.getPortalBranding = function () {
    return cachedSettings;
  };
  window.fetchPortalBranding = fetchBranding;

  applyAppBranding();
  var storedBranding = readStoredBranding();
  if (storedBranding) {
    applyBranding(storedBranding);
  }
  fetchBranding();
  initHeaderTitleFit();
})();
