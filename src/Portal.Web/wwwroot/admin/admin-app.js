(function () {
  var shared = window.AdminShared;
  var adminMain = document.getElementById("admin-main");
  var adminUser = document.getElementById("admin-user");
  var profileMenu = document.getElementById("profile-menu");

  if (!adminMain) return;

  function performLogout() {
    shared
      .api("/api/logout", { method: "POST", body: "{}" })
      .finally(function () {
        window.location.href = "/admin/login/";
      });
  }

  function bindExitHooks() {
    var btnLogout = document.getElementById("btn-logout");

    if (btnLogout) {
      btnLogout.addEventListener(
        "click",
        function (e) {
          if (!window.AdminInlineForm.hasUnsavedChanges()) {
            return;
          }
          e.preventDefault();
          e.stopImmediatePropagation();
          window.AdminInlineForm.confirmSaveChanges(
            "You have unsaved changes. Save before logging out?"
          ).then(function (saved) {
            if (saved) {
              performLogout();
            }
          });
        },
        true
      );
    }

    document.addEventListener(
      "click",
      function (e) {
        if (!window.AdminInlineForm.hasUnsavedChanges()) {
          return;
        }
        var link = e.target.closest("a[href]");
        if (!link) {
          return;
        }
        var href = link.getAttribute("href");
        if (!href || href.charAt(0) === "#" || href.indexOf("javascript:") === 0) {
          return;
        }
        var url;
        try {
          url = new URL(link.href, window.location.href);
        } catch (err) {
          return;
        }
        if (shared.normalizePath(url.pathname) === shared.normalizePath(window.location.pathname)) {
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        window.AdminInlineForm.confirmSaveChanges(
          "You have unsaved changes. Save before leaving?"
        ).then(function (saved) {
          if (saved) {
            window.location.href = url.href;
          }
        });
      },
      true
    );

    window.addEventListener("beforeunload", function (e) {
      if (!window.AdminInlineForm.hasUnsavedChanges()) {
        return;
      }
      e.preventDefault();
      e.returnValue = "";
    });
  }

  shared
    .api("/api/me")
    .then(function (result) {
      if (!result.ok) {
        window.location.href = "/admin/login/";
        return;
      }

      var currentUser = result.data.user;
      if (!currentUser || !shared.hasAdminAreaAccess(currentUser)) {
        window.location.href = currentUser
          ? shared.homePath(currentUser)
          : "/admin/login/";
        return;
      }

      window.__ADMIN_ACTOR__ = currentUser;
      window.__ADMIN_UI__ = result.data.ui;

      if (profileMenu) profileMenu.hidden = false;
      if (adminUser) {
        adminUser.textContent =
          shared.userDisplayName(currentUser) +
          " (" +
          shared.roleLabel(currentUser) +
          ")";
      }

      window.AdminViews.getAll().forEach(function (view) {
        if (
          view.requiredFeature &&
          !shared.can(currentUser, view.requiredFeature, "read")
        ) {
          view.disabled = true;
        }
      });

      adminMain.hidden = false;

      window.AdminViews.getAll().forEach(function (view) {
        if (view.disabled) return;
        if (view.init) view.init();
      });

      bindExitHooks();
      window.AdminRouter.start();
    })
    .catch(function () {
      window.location.href = "/admin/login/";
    });
})();
