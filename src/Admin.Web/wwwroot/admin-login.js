(function () {
  if (window.location.search) {
    window.history.replaceState({}, document.title, window.location.pathname);
  }

  var adminForm = document.getElementById("admin-login-form");
  var usernameInput = document.getElementById("username");
  var passwordInput = document.getElementById("password");
  var usernameError = document.getElementById("error-username");
  var passwordError = document.getElementById("error-password");
  var adminLoginError = document.getElementById("admin-login-error");
  var btnLogin = document.getElementById("btn-login");

  function clearAdminErrors() {
    adminLoginError.textContent = "";
    setFieldError(usernameInput, usernameError, "");
    setFieldError(passwordInput, passwordError, "");
  }

  function redirectForUser(user) {
    window.location.href = window.PortalAuthz
      ? window.PortalAuthz.homePath(user)
      : "/admin/login/";
  }

  fetch("/api/me", { credentials: "same-origin" })
    .then(function (res) {
      if (!res.ok) return null;
      return res.json();
    })
    .then(function (data) {
      if (data && data.user) redirectForUser(data.user);
    })
    .catch(function () {});

  adminForm.addEventListener("submit", function (event) {
    event.preventDefault();
    clearAdminErrors();

    var username = usernameInput.value.trim();
    var password = passwordInput.value;
    var valid = true;

    if (!username) {
      setFieldError(usernameInput, usernameError, "Please enter your username");
      valid = false;
    }
    if (!password) {
      setFieldError(passwordInput, passwordError, "Please enter your password");
      valid = false;
    }
    if (!valid) return;

    btnLogin.disabled = true;
    btnLogin.textContent = "Signing In...";

    fetch("/api/login", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username: username, password: password }),
    })
      .then(function (res) {
        return res
          .json()
          .then(function (data) {
            return { ok: res.ok, status: res.status, data: data };
          })
          .catch(function () {
            return res.text().then(function (text) {
              return {
                ok: false,
                status: res.status,
                data: {
                  error:
                    "Server error (" +
                    res.status +
                    ")" +
                    (text ? ": " + text.slice(0, 120) : ""),
                },
              };
            });
          });
      })
      .then(function (result) {
        if (!result.ok) {
          adminLoginError.textContent =
            (result.data && result.data.error) || "Login failed";
          return;
        }
        redirectForUser(result.data.user);
      })
      .catch(function () {
        adminLoginError.textContent = "Unable to connect to the server";
      })
      .finally(function () {
        btnLogin.disabled = false;
        btnLogin.textContent = "Login";
      });
  });

  [usernameInput, passwordInput].forEach(function (input) {
    input.addEventListener("input", clearAdminErrors);
  });
})();
