(function () {
  var STORAGE_KEY = "bol-theme";

  function getPreferredTheme() {
    try {
      var stored = localStorage.getItem(STORAGE_KEY);
      if (stored === "light" || stored === "dark") return stored;
    } catch (_) {
      /* ignore */
    }
    // Supervisor pages (BoL and Daily Sales) start in light theme until the user picks one.
    var pageDefault = document.documentElement.getAttribute("data-default-theme");
    if (pageDefault === "light" || pageDefault === "dark") return pageDefault;
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute("data-theme", theme);
    var button = document.getElementById("theme-toggle");
    if (button) {
      var label =
        theme === "dark" ? "Switch To Light Theme" : "Switch To Dark Theme";
      if (button.classList.contains("theme-toggle--test-mode")) {
        label += " (test mode)";
      }
      button.setAttribute("aria-label", label);
      button.title = label;
    }

    if (typeof window.applyPortalGradient === "function") {
      var branding =
        typeof window.getPortalBranding === "function"
          ? window.getPortalBranding()
          : null;
      var gradient =
        typeof window.resolvePortalGradient === "function"
          ? window.resolvePortalGradient(branding)
          : { color: null, style: "soft" };
      window.applyPortalGradient(gradient.color, gradient.style);
    }
  }

  function setTheme(theme) {
    applyTheme(theme);
    try {
      localStorage.setItem(STORAGE_KEY, theme);
    } catch (_) {
      /* ignore */
    }
  }

  applyTheme(getPreferredTheme());

  window.applyTheme = applyTheme;

  document.addEventListener("DOMContentLoaded", function () {
    applyTheme(getPreferredTheme());

    var button = document.getElementById("theme-toggle");
    if (!button) return;

    button.addEventListener("click", function () {
      var current =
        document.documentElement.getAttribute("data-theme") || "light";
      setTheme(current === "dark" ? "light" : "dark");
    });
  });
})();
