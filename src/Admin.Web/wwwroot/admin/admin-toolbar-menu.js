(function () {
  function initToolbarMenu(root) {
    var trigger = root.querySelector(".admin-toolbar-menu__trigger");
    var dropdown = root.querySelector(".admin-toolbar-menu__dropdown");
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

    dropdown.querySelectorAll("[data-trigger-id]").forEach(function (item) {
      item.addEventListener("click", function () {
        var targetId = item.getAttribute("data-trigger-id");
        var target = targetId ? document.getElementById(targetId) : null;
        close();
        if (target) target.click();
      });
    });

    document.addEventListener("click", function (e) {
      if (root.classList.contains("is-open") && !root.contains(e.target)) {
        close();
      }
    });

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && root.classList.contains("is-open")) {
        close();
        trigger.focus();
      }
    });
  }

  function initAll() {
    document.querySelectorAll(".admin-toolbar-menu").forEach(initToolbarMenu);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initAll);
  } else {
    initAll();
  }
})();
