(function () {
  var SVG_ATTRS =
    'viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

  function iconEye() {
    return (
      "<svg " +
      SVG_ATTRS +
      ">" +
      '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/>' +
      '<circle cx="12" cy="12" r="3"/>' +
      "</svg>"
    );
  }

  function iconEyeOff() {
    return (
      "<svg " +
      SVG_ATTRS +
      ">" +
      '<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-10-8-10-8a18.45 18.45 0 0 1 5.06-5.94"/>' +
      '<path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 10 8 10 8a18.5 18.5 0 0 1-2.16 3.19"/>' +
      '<line x1="1" y1="1" x2="23" y2="23"/>' +
      "</svg>"
    );
  }

  function setToggleState(button, visible) {
    button.setAttribute("aria-pressed", visible ? "true" : "false");
    button.setAttribute("aria-label", visible ? "Hide Password" : "Show Password");
    button.innerHTML = visible ? iconEyeOff() : iconEye();
  }

  function enhance(input) {
    if (!input || input.type !== "password" || input.closest(".password-input")) {
      return input;
    }

    var wrapper = document.createElement("div");
    wrapper.className = "password-input";

    var parent = input.parentNode;
    if (!parent) return input;

    parent.insertBefore(wrapper, input);
    wrapper.appendChild(input);
    input.classList.add("password-input__field");

    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "password-input__toggle";
    setToggleState(toggle, false);

    toggle.addEventListener("click", function () {
      var visible = input.type === "text";
      input.type = visible ? "password" : "text";
      setToggleState(toggle, !visible);
    });

    wrapper.appendChild(toggle);
    return input;
  }

  function enhanceAll(root) {
    var scope = root || document;
    scope.querySelectorAll("input[type='password']:not(.password-input__field)").forEach(function (input) {
      enhance(input);
    });
  }

  enhanceAll();

  window.PasswordInput = {
    enhance: enhance,
    enhanceAll: enhanceAll,
  };
})();
