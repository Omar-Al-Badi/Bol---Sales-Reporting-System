(function () {
  // Supervisor header menu (BoL and Daily Sales). The menu button (#supervisor-menu-btn) opens a panel with:
  //  - Switch App, listing the supervisor apps this user can use (only when there are two or more);
  //  - the account row: initials, name, "Supervisor · phone", and a sign-out button.
  // The button's data-signout names the page's own sign-out control (a button to click or a form to submit),
  // so each site keeps its sign-out flow. Switching asks the server for a one-time link to the other site.

  var SIGN_OUT_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>';

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function initials(name) {
    var parts = String(name || "").trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    if (/^\+?\d+$/.test(parts[0])) return parts[0].replace(/\D/g, "").slice(-2);
    var letters = parts[0].charAt(0) + (parts.length > 1 ? parts[parts.length - 1].charAt(0) : parts[0].charAt(1) || "");
    return letters.toUpperCase();
  }

  function formatPhone(phone) {
    var digits = String(phone || "").replace(/\D/g, "");
    if (digits.length === 11 && digits.indexOf("968") === 0) {
      return "+968 " + digits.slice(3, 7) + " " + digits.slice(7);
    }
    return phone || "";
  }

  function init() {
    var button = document.getElementById("supervisor-menu-btn");
    var header = button && button.closest(".site-header");
    if (!button || !header) return;

    var panel = document.createElement("div");
    panel.className = "supervisor-menu";
    panel.id = "supervisor-menu";
    panel.setAttribute("role", "menu");
    panel.hidden = true;
    header.appendChild(panel);
    button.setAttribute("aria-controls", panel.id);
    button.setAttribute("aria-expanded", "false");

    var scrim = document.createElement("div");
    scrim.className = "supervisor-menu-scrim";
    scrim.hidden = true;
    document.body.appendChild(scrim);

    var data = null;
    var loading = null;

    function load() {
      if (data) return Promise.resolve(data);
      if (loading) return loading;
      loading = fetch("/api/supervisor/apps", { credentials: "same-origin", cache: "no-store" })
        .then(function (res) {
          if (!res.ok) throw new Error("status " + res.status);
          return res.json();
        })
        .then(function (json) {
          data = json;
          return json;
        })
        .finally(function () {
          loading = null;
        });
      return loading;
    }

    function render(json) {
      var html = "";
      var apps = (json && json.apps) || [];
      if (apps.length > 1) {
        html += '<div class="supervisor-menu__heading">Switch App</div>';
        apps.forEach(function (app) {
          html +=
            '<button type="button" role="menuitem" class="supervisor-menu__app' + (app.current ? " is-current" : "") +
            '" data-app="' + escapeHtml(app.key) + '"' + (app.current ? ' aria-current="true"' : "") + ">" +
            '<span class="supervisor-menu__tile supervisor-menu__app-icon--' + escapeHtml(app.key) + '" aria-hidden="true"></span>' +
            '<span class="supervisor-menu__text"><b>' + escapeHtml(app.name) + "</b><span>" + escapeHtml(app.description) + "</span></span>" +
            (app.current ? '<span class="supervisor-menu__check" aria-hidden="true">✓</span>' : "") +
            "</button>";
        });
        html += '<hr class="supervisor-menu__divider">';
      }
      var user = (json && json.user) || {};
      var name = user.display_name || "";
      var meta = [user.role || "Supervisor", formatPhone(user.phone_number)].filter(Boolean).join(" · ");
      html +=
        '<div class="supervisor-menu__account">' +
        '<span class="supervisor-menu__avatar" aria-hidden="true">' + escapeHtml(initials(name)) + "</span>" +
        '<span class="supervisor-menu__text"><b>' + escapeHtml(name) + "</b><span>" + escapeHtml(meta) + "</span></span>" +
        '<button type="button" role="menuitem" class="supervisor-menu__signout" data-menu-signout aria-label="Sign Out" title="Sign Out">' +
        SIGN_OUT_ICON + "</button></div>" +
        '<p class="supervisor-menu__error" hidden></p>';
      panel.innerHTML = html;
    }

    function renderSignOutOnly() {
      panel.innerHTML =
        '<div class="supervisor-menu__account">' +
        '<span class="supervisor-menu__text"><b>Signed in</b></span>' +
        '<button type="button" role="menuitem" class="supervisor-menu__signout" data-menu-signout aria-label="Sign Out" title="Sign Out">' +
        SIGN_OUT_ICON + "</button></div>";
    }

    function open() {
      panel.hidden = false;
      scrim.hidden = false;
      button.setAttribute("aria-expanded", "true");
      button.setAttribute("aria-label", "Close Menu");
      button.title = "Close Menu";
      if (!data) renderSignOutOnly();
      load().then(render, function () {
        if (!data) renderSignOutOnly();
      });
    }

    function close() {
      panel.hidden = true;
      scrim.hidden = true;
      button.setAttribute("aria-expanded", "false");
      button.setAttribute("aria-label", "Menu");
      button.title = "Menu";
    }

    function signOut() {
      close();
      var target = document.querySelector(button.getAttribute("data-signout") || "");
      if (!target) return;
      if (target.tagName === "FORM") {
        if (typeof target.requestSubmit === "function") target.requestSubmit();
        else target.submit();
      } else {
        target.click();
      }
    }

    function switchTo(key, el) {
      var error = panel.querySelector(".supervisor-menu__error");
      panel.querySelectorAll(".supervisor-menu__app").forEach(function (b) {
        b.disabled = true;
      });
      fetch("/api/supervisor/switch", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: key }),
      })
        .then(function (res) {
          return res.json().then(function (json) {
            if (!res.ok || !json.url) throw new Error(json.error || "Unable to open that app");
            window.location.href = json.url;
          });
        })
        .catch(function (err) {
          panel.querySelectorAll(".supervisor-menu__app").forEach(function (b) {
            b.disabled = false;
          });
          if (error) {
            error.textContent = (err && err.message) || "Unable to open that app";
            error.hidden = false;
          }
        });
    }

    button.addEventListener("click", function () {
      if (panel.hidden) open();
      else close();
    });
    scrim.addEventListener("click", close);
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !panel.hidden) {
        close();
        button.focus();
      }
    });
    panel.addEventListener("click", function (e) {
      if (e.target.closest("[data-menu-signout]")) {
        signOut();
        return;
      }
      var app = e.target.closest(".supervisor-menu__app");
      if (!app || app.classList.contains("is-current") || app.disabled) return;
      switchTo(app.getAttribute("data-app"), app);
    });

    // Load in the background so the menu opens already filled in.
    load().catch(function () {});
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
