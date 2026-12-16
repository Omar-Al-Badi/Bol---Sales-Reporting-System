(function () {
  function setFieldError(input, errorEl, message) {
    if (!input || !errorEl) return;
    var hasError = !!message;
    input.classList.toggle("is-invalid", hasError);
    input.setAttribute("aria-invalid", hasError ? "true" : "false");
    errorEl.textContent = message || "";
    errorEl.hidden = !hasError;
  }

  window.setFieldError = setFieldError;
})();
