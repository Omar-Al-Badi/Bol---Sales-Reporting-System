(function () {
  var modal = null;
  var panel = null;
  var titleEl = null;
  var messageEl = null;
  var errorEl = null;
  var closeBtn = null;
  var leaveBtn = null;
  var confirmBtn = null;
  var cancelBtn = null;
  var spinnerEl = null;
  var actionsEl = null;
  var overlayEl = null;
  var resolveFn = null;
  var previouslyFocused = null;
  var currentOptions = null;
  var isSuccess = false;
  var isDeleting = false;
  var isProcessing = false;
  var modalMode = null;
  var successOutcome = null;

  function ensureModal() {
    if (modal) return;

    modal = document.createElement("div");
    modal.className = "ticket-modal";
    modal.id = "admin-confirm-modal";
    modal.setAttribute("role", "dialog");
    modal.setAttribute("aria-modal", "true");
    modal.hidden = true;

    modal.innerHTML =
      '<div class="ticket-modal__overlay" data-confirm-dismiss></div>' +
      '<div class="ticket-modal__panel ticket-modal__panel--confirm">' +
      '<div class="ticket-modal__header">' +
      '<h2 class="ticket-modal__title" id="admin-confirm-title"></h2>' +
      '<button type="button" class="confirm-modal__close" id="admin-confirm-close" aria-label="Close">×</button>' +
      "</div>" +
      '<div class="ticket-modal__body">' +
      '<div class="confirm-modal__spinner" id="admin-confirm-spinner" hidden></div>' +
      '<p class="confirm-modal__message" id="admin-confirm-message"></p>' +
      '<p class="confirm-modal__error" id="admin-confirm-error" role="alert" hidden></p>' +
      "</div>" +
      '<div class="ticket-modal__actions" id="admin-confirm-actions">' +
      '<button type="button" class="btn as-btn-cancel" id="admin-confirm-cancel" hidden>Cancel</button>' +
      '<button type="button" class="btn btn-outline" id="admin-confirm-leave" hidden></button>' +
      '<button type="button" class="btn btn-outline" id="admin-confirm-confirm"></button>' +
      "</div>" +
      "</div>";

    document.body.appendChild(modal);

    panel = modal.querySelector(".ticket-modal__panel");
    titleEl = document.getElementById("admin-confirm-title");
    messageEl = document.getElementById("admin-confirm-message");
    errorEl = document.getElementById("admin-confirm-error");
    closeBtn = document.getElementById("admin-confirm-close");
    leaveBtn = document.getElementById("admin-confirm-leave");
    confirmBtn = document.getElementById("admin-confirm-confirm");
    spinnerEl = document.getElementById("admin-confirm-spinner");
    actionsEl = document.getElementById("admin-confirm-actions");
    cancelBtn = document.getElementById("admin-confirm-cancel");
    cancelBtn.addEventListener("click", function () {
      dismiss();
    });
    overlayEl = modal.querySelector("[data-confirm-dismiss]");

    closeBtn.addEventListener("click", function () {
      dismiss();
    });

    leaveBtn.addEventListener("click", function () {
      if (isDeleting || isProcessing) return;
      finish("left");
    });

    confirmBtn.addEventListener("click", function () {
      onConfirmClick();
    });

    overlayEl.addEventListener("click", function () {
      if (isSuccess || isProcessing) return;
      dismiss();
    });

    modal.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        e.preventDefault();
        if (!isProcessing) dismiss();
      }
    });
  }

  function resetModal() {
    isSuccess = false;
    isDeleting = false;
    isProcessing = false;
    modalMode = null;
    successOutcome = null;
    panel.classList.remove("confirm-modal--success", "confirm-modal--processing");
    actionsEl.hidden = false;
    actionsEl.classList.remove("ticket-modal__actions--dual", "as-actions-half");
    cancelBtn.hidden = true;
    cancelBtn.disabled = false;
    confirmBtn.classList.remove("as-btn-save");
    leaveBtn.hidden = true;
    leaveBtn.textContent = "";
    leaveBtn.classList.remove("btn-brand", "btn-primary");
    leaveBtn.classList.add("btn-outline");
    confirmBtn.disabled = false;
    confirmBtn.hidden = false;
    confirmBtn.classList.remove("btn-primary", "btn-success", "btn-brand");
    confirmBtn.classList.add("btn-outline");
    closeBtn.hidden = false;
    spinnerEl.hidden = true;
    messageEl.hidden = false;
    messageEl.classList.remove("confirm-modal__processing-text");
    errorEl.textContent = "";
    errorEl.hidden = true;
  }

  function finish(outcome) {
    if (!modal) return;
    resetModal();
    modal.hidden = true;
    document.body.classList.remove("ticket-modal-open");
    modal.removeAttribute("aria-labelledby");
    currentOptions = null;
    var fn = resolveFn;
    resolveFn = null;
    if (previouslyFocused && previouslyFocused.focus) {
      previouslyFocused.focus();
    }
    previouslyFocused = null;
    if (fn) fn(outcome);
  }

  function dismiss() {
    if (isDeleting || isProcessing) return;
    finish(isSuccess ? successOutcome : null);
  }

  function enterSuccessState(options, outcome) {
    isSuccess = true;
    isDeleting = false;
    isProcessing = false;
    modalMode = "success";
    successOutcome = outcome;
    panel.classList.add("confirm-modal--success");
    panel.classList.remove("confirm-modal--processing");
    titleEl.textContent = options.title || "Success";
    messageEl.textContent = options.message || "";
    messageEl.hidden = false;
    messageEl.classList.remove("confirm-modal__processing-text");
    spinnerEl.hidden = true;
    errorEl.hidden = true;
    actionsEl.hidden = false;
    actionsEl.classList.remove("ticket-modal__actions--dual", "as-actions-half");
    // Result pop-ups: a disabled Cancel and a red OK, split 50:50 like the delete prompts.
    actionsEl.classList.add("as-actions-half");
    cancelBtn.hidden = false;
    cancelBtn.disabled = true;
    leaveBtn.hidden = true;
    closeBtn.hidden = false;
    confirmBtn.hidden = false;
    confirmBtn.disabled = false;
    confirmBtn.textContent = options.okLabel || "OK";
    confirmBtn.classList.remove("btn-outline", "btn-success", "btn-brand", "btn-primary");
    confirmBtn.classList.add("as-btn-save");
    confirmBtn.focus();
  }

  function showDeleteSuccess(options) {
    enterSuccessState(
      {
        title: options.successTitle || "Deleted",
        message: options.successMessage || "Item was deleted.",
        okLabel: options.okLabel,
      },
      "deleted"
    );
  }

  function onConfirmClick() {
    if (isSuccess) {
      finish(successOutcome);
      return;
    }
    if (modalMode === "confirm") {
      finish("confirmed");
      return;
    }
    if (isDeleting || !currentOptions || !currentOptions.onDelete) return;

    isDeleting = true;
    confirmBtn.disabled = true;
    cancelBtn.disabled = true;
    errorEl.hidden = true;
    errorEl.textContent = "";

    Promise.resolve(currentOptions.onDelete())
      .then(function (result) {
        if (!result || !result.ok) {
          isDeleting = false;
          confirmBtn.disabled = false;
          cancelBtn.disabled = false;
          errorEl.textContent =
            (result && result.data && result.data.error) || "Unable to delete";
          errorEl.hidden = false;
          return;
        }
        showDeleteSuccess(currentOptions);
      })
      .catch(function () {
        isDeleting = false;
        confirmBtn.disabled = false;
        cancelBtn.disabled = false;
        errorEl.textContent = "Unable to delete";
        errorEl.hidden = false;
      });
  }

  function showSuccess(options) {
    options = options || {};
    ensureModal();
    resetModal();
    currentOptions = null;

    previouslyFocused = document.activeElement;
    resolveFn = null;

    enterSuccessState(options, "ok");

    modal.hidden = false;
    modal.setAttribute("aria-labelledby", "admin-confirm-title");
    document.body.classList.add("ticket-modal-open");

    return new Promise(function (resolve) {
      resolveFn = resolve;
    });
  }

  function show(options) {
    options = options || {};
    ensureModal();
    resetModal();
    currentOptions = options;
    modalMode = "delete";

    titleEl.textContent = options.title || "Confirm deletion";
    messageEl.textContent =
      options.message || "Are you sure you want to delete this item? This action cannot be undone.";
    confirmBtn.textContent = options.confirmLabel || "Delete";
    // White Cancel and red Delete, split 50:50.
    actionsEl.classList.add("as-actions-half");
    cancelBtn.hidden = false;
    confirmBtn.classList.remove("btn-outline");
    confirmBtn.classList.add("as-btn-save");

    previouslyFocused = document.activeElement;
    resolveFn = null;

    modal.hidden = false;
    modal.setAttribute("aria-labelledby", "admin-confirm-title");
    document.body.classList.add("ticket-modal-open");
    confirmBtn.focus();

    return new Promise(function (resolve) {
      resolveFn = resolve;
    });
  }

  function showConfirm(options) {
    options = options || {};
    ensureModal();
    resetModal();
    currentOptions = null;
    modalMode = "confirm";

    titleEl.textContent = options.title || "Confirm";
    messageEl.textContent = options.message || "";
    confirmBtn.textContent = options.confirmLabel || "Confirm";
    // A named variant lets a caller style this prompt's buttons (see admin-shell.css).
    modal.setAttribute("data-variant", options.variant || "");
    if (options.leaveLabel) {
      leaveBtn.textContent = options.leaveLabel;
      leaveBtn.hidden = false;
      leaveBtn.classList.remove("btn-outline");
      leaveBtn.classList.add("btn-brand");
      confirmBtn.classList.remove("btn-outline");
      confirmBtn.classList.add("btn-brand");
      actionsEl.classList.add("ticket-modal__actions--dual");
    } else {
      // White Cancel and red action, split 50:50, like the delete prompts.
      actionsEl.classList.add("as-actions-half");
      cancelBtn.hidden = false;
      confirmBtn.classList.remove("btn-outline");
      confirmBtn.classList.add("as-btn-save");
    }

    previouslyFocused = document.activeElement;
    resolveFn = null;

    modal.hidden = false;
    modal.setAttribute("aria-labelledby", "admin-confirm-title");
    document.body.classList.add("ticket-modal-open");
    confirmBtn.focus();

    return new Promise(function (resolve) {
      resolveFn = resolve;
    });
  }

  function showProcessing(options) {
    options = options || {};
    ensureModal();
    resetModal();
    currentOptions = null;
    modalMode = "processing";
    isProcessing = true;

    panel.classList.add("confirm-modal--processing");
    titleEl.textContent = options.title || "Processing";
    messageEl.textContent = options.message || "Please wait…";
    messageEl.classList.add("confirm-modal__processing-text");
    spinnerEl.hidden = false;
    errorEl.hidden = true;
    actionsEl.hidden = true;
    actionsEl.classList.remove("ticket-modal__actions--dual");
    leaveBtn.hidden = true;
    confirmBtn.hidden = true;
    closeBtn.hidden = true;

    previouslyFocused = document.activeElement;
    resolveFn = null;

    modal.hidden = false;
    modal.setAttribute("aria-labelledby", "admin-confirm-title");
    document.body.classList.add("ticket-modal-open");
  }

  function hideProcessing() {
    if (!modal || !isProcessing) return;
    finish(null);
  }

  window.AdminConfirm = {
    show: show,
    showSuccess: showSuccess,
    showConfirm: showConfirm,
    showProcessing: showProcessing,
    hideProcessing: hideProcessing,
  };
})();
