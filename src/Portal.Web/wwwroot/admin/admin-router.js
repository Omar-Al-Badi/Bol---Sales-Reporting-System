(function () {
  var shared = window.AdminShared;
  var DEFAULT_PATH = "/admin/users";
  var currentView = null;
  var displayedView = null;
  var displayedPath = "";
  var pendingFrame = 0;

  function getPanels() {
    return document.querySelectorAll("#admin-main .admin-panel");
  }

  function hideAllPanels() {
    getPanels().forEach(function (panel) {
      panel.hidden = true;
    });
  }

  function dispatchRouteChange(path) {
    window.dispatchEvent(
      new CustomEvent("admin:routechange", { detail: { path: path } })
    );
  }

  function applyDisplayedView() {
    pendingFrame = 0;
    var view = currentView;
    if (!view) return;

    if (displayedView && displayedView !== view && displayedView.deactivate) {
      displayedView.deactivate();
    }

    hideAllPanels();

    var panel = document.getElementById(view.panelId);
    if (panel) panel.hidden = false;

    displayedView = view;
    displayedPath = shared.normalizePath(location.pathname);
    if (view.activate) {
      view.activate();
    }
  }

  function performNavigate(normalized, view, options) {
    if (options.push !== false && shared.normalizePath(location.pathname) !== normalized) {
      history.pushState({ path: normalized }, "", normalized + "/");
    }

    document.title = view.title;
    currentView = view;
    dispatchRouteChange(normalized);

    var pathChanged = displayedPath !== normalized;
    if (!pendingFrame && (displayedView !== view || pathChanged)) {
      pendingFrame = requestAnimationFrame(applyDisplayedView);
    }
  }

  function navigate(path, options) {
    options = options || {};
    var normalized = shared.normalizePath(path);
    var view = window.AdminViews.getByPath(normalized);

    if (!view) {
      var first = (window.AdminViews.getAll() || []).find(function (entry) {
        return !entry.disabled && entry.path;
      });
      normalized = first ? first.path : DEFAULT_PATH;
      view = window.AdminViews.getByPath(normalized);
      if (options.push !== false) {
        history.replaceState({ path: normalized }, "", normalized + "/");
      }
    }

    if (
      currentView &&
      currentView !== view &&
      window.AdminInlineForm &&
      window.AdminInlineForm.hasUnsavedChanges()
    ) {
      window.AdminInlineForm.confirmSaveChanges(
        "You have unsaved changes. Save before switching tabs?"
      ).then(function (canLeave) {
        if (canLeave) {
          performNavigate(normalized, view, options);
        }
      });
      return;
    }

    performNavigate(normalized, view, options);
  }

  function bindNavLinks() {
    var nav = document.getElementById("site-header-nav");
    if (!nav) return;

    nav.addEventListener("click", function (e) {
      var link = e.target.closest(".site-header__nav-link");
      if (!link) return;

      var href = link.getAttribute("href");
      if (!href) return;

      var path = shared.normalizePath(
        new URL(href, window.location.href).pathname
      );
      if (!window.AdminViews.getByPath(path)) return;

      e.preventDefault();
      navigate(path);
    });
  }

  window.AdminRouter = {
    start: function () {
      bindNavLinks();

      window.addEventListener("popstate", function () {
        navigate(shared.normalizePath(location.pathname), { push: false });
      });

      var initialPath = shared.normalizePath(location.pathname);
      navigate(initialPath, { push: false });
    },
    navigate: navigate,
  };
})();
