(function () {
  var imMain = document.getElementById("im-main");
  var imUser = document.getElementById("im-user");
  var profileMenu = document.getElementById("profile-menu");
  var btnLogout = document.getElementById("btn-logout");

  function api(path, options) {
    options = options || {};
    options.credentials = "same-origin";
    options.headers = Object.assign(
      { "Content-Type": "application/json" },
      options.headers || {}
    );
    return fetch(path, options).then(function (res) {
      return res.json().then(function (data) {
        return { ok: res.ok, status: res.status, data: data };
      });
    });
  }

  btnLogout.addEventListener("click", function () {
    api("/api/logout", { method: "POST", body: "{}" }).finally(function () {
      window.location.href = "/admin/login/";
    });
  });

  api("/api/me")
    .then(function (result) {
      if (!result.ok) {
        window.location.href = "/admin/login/";
        return;
      }
      var user = result.data.user;
      if (
        !window.PortalAuthz ||
        !window.PortalAuthz.can(user, "documents", "read")
      ) {
        window.location.href = window.PortalAuthz
          ? window.PortalAuthz.homePath(user)
          : "/admin/login/";
        return;
      }

      profileMenu.hidden = false;
      imUser.textContent =
        (user.display_name || user.username) +
        " (" +
        (window.PortalAuthz ? window.PortalAuthz.roleLabel(user) : user.role) +
        ")";
      imMain.hidden = false;
    })
    .catch(function () {
      window.location.href = "/admin/login/";
    });
})();
