(function () {
  function initProfileMenu() {
    var root = document.getElementById("profile-menu");
    if (!root) return;

    var trigger = document.getElementById("profile-menu-trigger");
    var dropdown = document.getElementById("profile-menu-dropdown");
    if (!trigger || !dropdown) return;

    function open() {
      root.classList.add("is-open");
      dropdown.hidden = false;
      trigger.setAttribute("aria-expanded", "true");
    }

    function close() {
      root.classList.remove("is-open");
      dropdown.hidden = true;
      trigger.setAttribute("aria-expanded", "false");
    }

    function toggle() {
      if (root.classList.contains("is-open")) close();
      else open();
    }

    trigger.addEventListener("click", function (e) {
      e.stopPropagation();
      toggle();
    });

    document.addEventListener("click", function (e) {
      if (
        !root.hidden &&
        root.classList.contains("is-open") &&
        !root.contains(e.target)
      ) {
        close();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && root.classList.contains("is-open")) {
        close();
        trigger.focus();
      }
    });

    var logoutBtn = document.getElementById("btn-logout");
    if (logoutBtn) {
      logoutBtn.addEventListener("click", function () {
        close();
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initProfileMenu);
  } else {
    initProfileMenu();
  }
})();
