(function () {
  var GRADIENT_VARS = [
    "--bg-top",
    "--bg-mid",
    "--bg-bottom",
    "--glow",
    "--toggle-border",
  ];

  var DEFAULT_GRADIENT_COLOR = "#EE2E24";
  var DEFAULT_GRADIENT_STYLE = "intense";

  var GRADIENT_PRESETS = {
    soft: {
      bgTopWhite: 0.88,
      bgMidWhite: 0.92,
      bgBottomWhite: 0.82,
      glowAlpha: 0.12,
      toggleBorderAlpha: 0.22,
    },
    vivid: {
      bgTopWhite: 0.5,
      bgMidWhite: 0.55,
      bgBottomWhite: 0.4,
      glowAlpha: 0.22,
      toggleBorderAlpha: 0.38,
    },
    intense: {
      bgTopWhite: 0.18,
      bgMidWhite: 0.22,
      bgBottomWhite: 0.12,
      glowAlpha: 0.32,
      toggleBorderAlpha: 0.5,
    },
    flat: {
      bgTopWhite: 0,
      bgMidWhite: 0.02,
      bgBottomWhite: 0,
      glowAlpha: 0.08,
      toggleBorderAlpha: 0.55,
    },
  };

  function normalizeGradientStyle(style) {
    if (style === true) {
      return "vivid";
    }
    if (style === false || style == null || style === "") {
      return DEFAULT_GRADIENT_STYLE;
    }
    if (typeof style === "string" && GRADIENT_PRESETS[style]) {
      return style;
    }
    return DEFAULT_GRADIENT_STYLE;
  }

  function parseHexColor(hex) {
    if (!hex || typeof hex !== "string") {
      return null;
    }
    var trimmed = hex.trim();
    if (!/^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(trimmed)) {
      return null;
    }
    if (trimmed.length === 4) {
      trimmed =
        "#" +
        trimmed[1] +
        trimmed[1] +
        trimmed[2] +
        trimmed[2] +
        trimmed[3] +
        trimmed[3];
    }
    return {
      r: parseInt(trimmed.slice(1, 3), 16),
      g: parseInt(trimmed.slice(3, 5), 16),
      b: parseInt(trimmed.slice(5, 7), 16),
      hex: trimmed.toUpperCase(),
    };
  }

  function mixWithWhite(rgb, whiteRatio) {
    var colorRatio = 1 - whiteRatio;
    return {
      r: Math.round(rgb.r * colorRatio + 255 * whiteRatio),
      g: Math.round(rgb.g * colorRatio + 255 * whiteRatio),
      b: Math.round(rgb.b * colorRatio + 255 * whiteRatio),
    };
  }

  function rgbToHex(rgb) {
    function channel(value) {
      var hex = value.toString(16);
      return (hex.length === 1 ? "0" + hex : hex).toUpperCase();
    }
    return "#" + channel(rgb.r) + channel(rgb.g) + channel(rgb.b);
  }

  function rgbaString(rgb, alpha) {
    return "rgba(" + rgb.r + ", " + rgb.g + ", " + rgb.b + ", " + alpha + ")";
  }

  function deriveLightGradientTokens(baseHex, style) {
    var rgb = parseHexColor(baseHex);
    if (!rgb) {
      return null;
    }
    var preset = GRADIENT_PRESETS[normalizeGradientStyle(style)];
    return {
      bgTop: rgbToHex(mixWithWhite(rgb, preset.bgTopWhite)),
      bgMid: rgbToHex(mixWithWhite(rgb, preset.bgMidWhite)),
      bgBottom: rgbToHex(mixWithWhite(rgb, preset.bgBottomWhite)),
      glow: rgbaString(rgb, preset.glowAlpha),
      toggleBorder: rgbaString(rgb, preset.toggleBorderAlpha),
    };
  }

  function clearLightGradientVars(root) {
    GRADIENT_VARS.forEach(function (name) {
      root.style.removeProperty(name);
    });
    root.removeAttribute("data-light-gradient-style");
    root.removeAttribute("data-light-gradient-vivid");
  }

  function applyLightGradientTokens(root, tokens) {
    root.style.setProperty("--bg-top", tokens.bgTop);
    root.style.setProperty("--bg-mid", tokens.bgMid);
    root.style.setProperty("--bg-bottom", tokens.bgBottom);
    root.style.setProperty("--glow", tokens.glow);
    root.style.setProperty("--toggle-border", tokens.toggleBorder);
  }

  function applyHeaderGradient(baseHex, style) {
    // Default "Supervisor Header Gradient" style; matches PortalConstants.DefaultHeaderLightGradientStyle.
    style = style || "flat";
    var tokens = deriveLightGradientTokens(baseHex || DEFAULT_GRADIENT_COLOR, style);
    if (!tokens) {
      return;
    }
    document.documentElement.style.setProperty("--header-bg", tokens.bgTop);
    // The header's text and icon colours follow its own style (internal_systems.css).
    document.documentElement.setAttribute("data-header-gradient-style", normalizeGradientStyle(style));
  }

  function applyLightGradientColor(baseHex, style) {
    var root = document.documentElement;
    // Pages rendered with data-server-gradient already have the saved gradient in CSS; never repaint it from script.
    if (root.hasAttribute("data-server-gradient")) {
      return;
    }
    var theme = root.getAttribute("data-theme") || "light";
    var normalizedStyle = normalizeGradientStyle(style);

    if (theme === "dark") {
      clearLightGradientVars(root);
      return;
    }

    if (!baseHex && normalizedStyle === DEFAULT_GRADIENT_STYLE) {
      clearLightGradientVars(root);
      root.setAttribute("data-light-gradient-style", normalizedStyle);
      return;
    }

    var effectiveHex = baseHex || DEFAULT_GRADIENT_COLOR;
    var tokens = deriveLightGradientTokens(effectiveHex, normalizedStyle);
    if (!tokens) {
      clearLightGradientVars(root);
      return;
    }

    applyLightGradientTokens(root, tokens);
    root.setAttribute("data-light-gradient-style", normalizedStyle);
    root.removeAttribute("data-light-gradient-vivid");
  }

  window.parseHexColor = parseHexColor;
  window.normalizeGradientStyle = normalizeGradientStyle;
  window.deriveLightGradientTokens = deriveLightGradientTokens;
  window.applyLightGradientColor = applyLightGradientColor;
  window.applyHeaderGradient = applyHeaderGradient;
})();
