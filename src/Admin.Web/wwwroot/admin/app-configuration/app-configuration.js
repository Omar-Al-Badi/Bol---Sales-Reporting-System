(function () {
  var psMain = document.getElementById("ps-main");
  var psUser = document.getElementById("ps-user");
  var profileMenu = document.getElementById("profile-menu");
  var btnLogout = document.getElementById("btn-logout");
  var psStatus = document.getElementById("ps-status");
  var form = document.getElementById("portal-settings-form");
  var companyNameInput = document.getElementById("company-name");
  var companyTaglineInput = document.getElementById("company-tagline");
  var logoFileInput = document.getElementById("logo-file");
  var logoPreview = document.getElementById("logo-preview");
  var logoZone = document.getElementById("logo-zone");
  var logoFilename = document.getElementById("logo-filename");
  var billEmailList = document.getElementById("bill-email-list");
  var smsAlertEmailList = document.getElementById("sms-alert-email-list");
  var tabBranding = document.getElementById("ps-tab-branding");
  var tabEmail = document.getElementById("ps-tab-email");
  var tabOtp = document.getElementById("ps-tab-otp");
  var tabRoles = document.getElementById("ps-tab-roles");
  var panelBranding = document.getElementById("ps-panel-branding");
  var panelEmail = document.getElementById("ps-panel-email");
  var panelOtp = document.getElementById("ps-panel-otp");
  var panelRoles = document.getElementById("ps-panel-roles");
  var tabSlider = document.getElementById("ps-tab-slider");
  var rolesDirty = false;
  var rolesSuppressDirty = false;
  var rolesSaving = false;
  var rolesCatalog = [];
  var rolesList = [];
  var selectedRoleSlug = "";
  var roleNameModalMode = "create";
  var rolesListEl = document.getElementById("roles-list");
  var rolesEditor = document.getElementById("roles-editor");
  var roleDisplayNameInput = document.getElementById("role-display-name");
  var roleLoginMethodTrack = document.getElementById("role-login-method-track");
  var roleLoginMethodSlider = document.getElementById("role-login-method-slider");
  var roleCanHavePlatformInput = document.getElementById("role-can-have-platform");
  var rolesMatrix = document.getElementById("roles-matrix");
  var btnRoleCreate = document.getElementById("btn-role-create");
  var btnRoleClone = document.getElementById("btn-role-clone");
  var btnRoleDelete = document.getElementById("btn-role-delete");
  var btnRoleSave = document.getElementById("btn-role-save");
  var roleNameModal = document.getElementById("role-name-modal");
  var roleNameModalTitle = document.getElementById("role-name-modal-title");
  var roleNameModalInput = document.getElementById("role-name-modal-input");
  var roleNameModalError = document.getElementById("role-name-modal-error");
  var btnCloseRoleNameModal = document.getElementById("btn-close-role-name-modal");
  var btnConfirmRoleName = document.getElementById("btn-confirm-role-name");
  var roleSaveConfirmModal = document.getElementById("role-save-confirm-modal");
  var btnCloseRoleSaveConfirm = document.getElementById("btn-close-role-save-confirm");
  var btnConfirmRoleSave = document.getElementById("btn-confirm-role-save");
  var emailConfigStatus = document.getElementById("email-config-status");
  var emailProviderTrack = document.querySelector(
    "#ps-panel-email .portal-settings__provider-track"
  );
  var emailProviderTabs = document.querySelector(
    "#ps-panel-email .portal-settings__provider-tabs"
  );
  var providerSlider = document.getElementById("provider-slider");
  var smtpServerInput = document.getElementById("smtp-server");
  var smtpPortInput = document.getElementById("smtp-port");
  var smtpUsernameInput = document.getElementById("smtp-username");
  var smtpPasswordInput = document.getElementById("smtp-password");
  var smtpCredentialLabel = document.getElementById("smtp-credential-label");
  var smtpEnableSslInput = document.getElementById("smtp-enable-ssl");
  var storePdfsOnServerInput = document.getElementById("store-pdfs-on-server");
  var emailFromInput = document.getElementById("email-from");
  var emailSubjectInput = document.getElementById("email-subject");
  var emailBodyInput = document.getElementById("email-body");
  var emailBodyExpandBtn = document.getElementById("btn-email-body-expand");
  var emailSubjectPreview = document.getElementById("email-subject-preview");
  var emailSubjectPartsList = document.getElementById("email-subject-parts");
  var emailSubjectCustomGroup = document.getElementById("email-subject-custom-group");
  var pdfAttachmentNamePartsList = document.getElementById("pdf-attachment-name-parts");
  var pdfAttachmentCustomGroup = document.getElementById("pdf-attachment-custom-group");
  var pdfAttachmentCustomTextInput = document.getElementById("pdf-attachment-custom-text");
  var pdfAttachmentNamePreview = document.getElementById("pdf-attachment-name-preview");
  var otpConfigStatus = document.getElementById("otp-config-status");
  var smsApiUrlInput = document.getElementById("sms-api-url");
  var smsUserIdInput = document.getElementById("sms-user-id");
  var smsPasswordInput = document.getElementById("sms-password");
  var smsHeaderInput = document.getElementById("sms-header");
  var otpTtlSecondsInput = document.getElementById("otp-ttl-seconds");
  var otpCooldownSecondsInput = document.getElementById("otp-cooldown-seconds");
  var otpLengthInput = document.getElementById("otp-length");
  var smsAlertThresholdInput = document.getElementById("sms-alert-threshold");
  var smsAlertCooldownInput = document.getElementById("sms-alert-cooldown");
  var btnSendTestSms = document.getElementById("btn-send-test-sms");
  var testSmsModal = document.getElementById("test-sms-modal");
  var testSmsPhoneWrap = document.getElementById("test-sms-phone-wrap");
  var testSmsMessageInput = document.getElementById("test-sms-message");
  var testSmsError = document.getElementById("test-sms-error");
  var btnCloseTestSmsModal = document.getElementById("btn-close-test-sms-modal");
  var btnConfirmTestSms = document.getElementById("btn-confirm-test-sms");
  var DEFAULT_TEST_SMS_MESSAGE = "Testing!";
  var testSmsSending = false;
  var btnSendTestEmail = document.getElementById("btn-send-test-email");
  var testEmailModal = document.getElementById("test-email-modal");
  var testEmailRecipientInput = document.getElementById("test-email-recipient");
  var testEmailSubjectInput = document.getElementById("test-email-subject");
  var testEmailBodyInput = document.getElementById("test-email-body");
  var testEmailError = document.getElementById("test-email-error");
  var btnCloseTestEmailModal = document.getElementById("btn-close-test-email-modal");
  var btnConfirmTestEmail = document.getElementById("btn-confirm-test-email");
  var DEFAULT_TEST_EMAIL_SUBJECT = "Bill of Lading Test";
  var testEmailSending = false;

  var currentUser = null;
  var currentSettings = null;
  var pendingLogoFile = null;
  var previewObjectUrl = null;
  var lastAppliedProvider = null;
  var savedSmtpProvider = "outlook";
  var showMailtrapProvider = true;
  var currentUiFlags = null;
  var smtpPasswordSet = false;
  var smsPasswordSet = false;
  var savedFormSnapshot = null;
  var settingsLoaded = false;
  var DEFAULT_GRADIENT_COLOR = "#EE2E24";
  var DEFAULT_EMAIL_SUBJECT = "Bill of Lading Submitted";
  var DEFAULT_EMAIL_BODY =
    "Dear Fuel Operations Team,\n\n" +
    "Please review the attached Bill of Lading.\n\n" +
    "Best regards,\n" +
    "IT Developer's Team";
  var EMAIL_BODY_MAX_LENGTH = 5000;
  var EMAIL_SUBJECT_PREVIEW_CODE = "ABC123";
  var EMAIL_SUBJECT_PREVIEW_STATION = "ST01";
  var SUBJECT_PART_LABELS = {
    shipment_no: "Shipment No.",
    platform_no: "Fuel Station No.",
    custom: "Custom Text",
  };
  var SUBJECT_PART_SHORT_LABELS = {
    shipment_no: "Shipment No.",
    platform_no: "Fuel Stn No.",
    custom: "Custom",
  };
  var subjectPartsConfig = cloneDefaultSubjectParts();
  var pdfPartsConfig = cloneDefaultPdfParts();
  var lastMobileComposerLayout = window.matchMedia("(max-width: 480px)").matches;
  var emailBodyExpanded = false;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  var MAX_BILL_EMAILS = 20;
  var SMTP_PRESETS = {
    mailtrap: {
      smtp_server: "sandbox.smtp.mailtrap.io",
      smtp_port: 2525,
      smtp_enable_ssl: true,
      credential_label: "SMTP Password",
      credential_placeholder: "Leave blank to keep current password",
    },
    outlook: {
      smtp_server: "smtp.office365.com",
      smtp_port: 587,
      smtp_enable_ssl: true,
      credential_label: "SMTP Password",
      credential_placeholder: "Leave blank to keep current password",
    },
  };

  function cloneDefaultSubjectParts() {
    return [
      { id: "shipment_no", enabled: true },
      { id: "platform_no", enabled: true },
      { id: "custom", enabled: true },
    ];
  }

  function cloneDefaultPdfParts() {
    return [
      { id: "shipment_no", enabled: true },
      { id: "platform_no", enabled: false },
      { id: "custom", enabled: false },
    ];
  }

  function normalizePdfParts(parts) {
    if (!Array.isArray(parts) || parts.length !== 3) {
      return cloneDefaultPdfParts();
    }

    var seen = {};
    var normalized = [];
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part || !part.id || !SUBJECT_PART_LABELS[part.id] || seen[part.id]) {
        return cloneDefaultPdfParts();
      }
      seen[part.id] = true;
      normalized.push({
        id: part.id,
        enabled: part.enabled !== false,
      });
    }

    if (!seen.shipment_no || !seen.platform_no || !seen.custom) {
      return cloneDefaultPdfParts();
    }

    return normalized;
  }

  function normalizeSubjectParts(parts) {
    if (!Array.isArray(parts) || parts.length !== 3) {
      return cloneDefaultSubjectParts();
    }

    var seen = {};
    var normalized = [];
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i];
      if (!part || !part.id || !SUBJECT_PART_LABELS[part.id] || seen[part.id]) {
        return cloneDefaultSubjectParts();
      }
      seen[part.id] = true;
      normalized.push({
        id: part.id,
        enabled: part.enabled !== false,
      });
    }

    if (
      !seen.shipment_no ||
      !seen.platform_no ||
      !seen.custom
    ) {
      return cloneDefaultSubjectParts();
    }

    return normalized;
  }

  function isMobileComposerLayout() {
    return window.matchMedia("(max-width: 480px)").matches;
  }

  function getEmailSubjectInlineInput() {
    if (!emailSubjectPartsList) {
      return null;
    }
    return emailSubjectPartsList.querySelector(
      '[data-part-id="custom"] .portal-settings__subject-part-input'
    );
  }

  function getPdfAttachmentInlineInput() {
    if (!pdfAttachmentNamePartsList) {
      return null;
    }
    return pdfAttachmentNamePartsList.querySelector(
      '[data-part-id="custom"] .portal-settings__subject-part-input'
    );
  }

  function getEmailSubjectCustomText() {
    var inline = getEmailSubjectInlineInput();
    if (inline) {
      return inline.value;
    }
    return emailSubjectInput ? emailSubjectInput.value : "";
  }

  function setEmailSubjectCustomText(value) {
    var text = value || "";
    if (emailSubjectInput) {
      emailSubjectInput.value = text;
    }
    var inline = getEmailSubjectInlineInput();
    if (inline) {
      inline.value = text;
    }
  }

  function getPdfAttachmentCustomText() {
    var inline = getPdfAttachmentInlineInput();
    if (inline) {
      return inline.value;
    }
    return pdfAttachmentCustomTextInput ? pdfAttachmentCustomTextInput.value : "";
  }

  function setPdfAttachmentCustomText(value) {
    var text = value || "";
    if (pdfAttachmentCustomTextInput) {
      pdfAttachmentCustomTextInput.value = text;
    }
    var inline = getPdfAttachmentInlineInput();
    if (inline) {
      inline.value = text;
    }
  }

  function createCustomPartInput(value, enabled, ariaLabel, onInput) {
    var input = document.createElement("input");
    input.type = "text";
    input.className = "portal-settings__subject-part-input";
    input.maxLength = 200;
    input.autocomplete = "off";
    input.placeholder = "Custom text";
    input.value = value || "";
    input.disabled = !enabled;
    input.setAttribute("aria-label", ariaLabel);
    input.addEventListener("input", function () {
      onInput(input.value);
    });
    input.addEventListener("change", updateEmailConfigStatus);
    input.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
    });
    return input;
  }

  function splitSubjectPartLabel(text) {
    var space = text.indexOf(" ");
    if (space === -1) {
      return { line1: text, line2: "" };
    }
    var line2 = text.slice(space + 1);
    if (line2) {
      line2 = line2.charAt(0).toUpperCase() + line2.slice(1);
    }
    return { line1: text.slice(0, space), line2: line2 };
  }

  function appendSubjectPartLabelLines(container, text) {
    var lines = splitSubjectPartLabel(text);
    var line1 = document.createElement("span");
    line1.className = "portal-settings__subject-part-label-line";
    line1.textContent = lines.line1;
    container.appendChild(line1);
    if (lines.line2) {
      var line2 = document.createElement("span");
      line2.className = "portal-settings__subject-part-label-line";
      line2.textContent = lines.line2;
      container.appendChild(line2);
    }
  }

  function createSubjectPartToggle(index, enabled, partId) {
    var toggleLabel = document.createElement("label");
    toggleLabel.className =
      "portal-settings__toggle-row portal-settings__subject-part-toggle";
    toggleLabel.setAttribute("for", "email-subject-part-" + index);

    var checkboxWrap = document.createElement("span");
    checkboxWrap.className = "portal-settings__checkbox";

    var checkboxInput = document.createElement("input");
    checkboxInput.type = "checkbox";
    checkboxInput.className = "portal-settings__checkbox-input";
    checkboxInput.id = "email-subject-part-" + index;
    checkboxInput.checked = enabled;
    checkboxInput.setAttribute(
      "aria-label",
      "Include " + SUBJECT_PART_LABELS[partId] + " in subject"
    );

    var iconOff = document.createElement("span");
    iconOff.className = "portal-settings__checkbox-icon portal-settings__checkbox-icon--off";
    iconOff.setAttribute("aria-hidden", "true");

    var iconOn = document.createElement("span");
    iconOn.className = "portal-settings__checkbox-icon portal-settings__checkbox-icon--on";
    iconOn.setAttribute("aria-hidden", "true");
    iconOn.textContent = "\u2713";

    checkboxWrap.appendChild(checkboxInput);
    checkboxWrap.appendChild(iconOff);
    checkboxWrap.appendChild(iconOn);
    toggleLabel.appendChild(checkboxWrap);

    checkboxInput.addEventListener("change", function () {
      toggleSubjectPart(index);
    });

    toggleLabel.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
    });

    return toggleLabel;
  }

  var subjectPartDragState = null;

  function isSubjectPartInteractiveTarget(target) {
    return (
      target.closest(".portal-settings__subject-part-toggle") ||
      target.closest(".portal-settings__subject-part-input")
    );
  }

  function syncSubjectPartsConfigFromDom() {
    if (!emailSubjectPartsList) {
      return;
    }

    var enabledById = {};
    subjectPartsConfig.forEach(function (part) {
      enabledById[part.id] = part.enabled;
    });

    var rows = emailSubjectPartsList.querySelectorAll(".portal-settings__subject-part");
    var newConfig = [];
    rows.forEach(function (row) {
      var id = row.dataset.partId;
      if (id && SUBJECT_PART_LABELS[id]) {
        newConfig.push({
          id: id,
          enabled: enabledById[id] !== undefined ? enabledById[id] : true,
        });
      }
    });

    if (newConfig.length === subjectPartsConfig.length) {
      subjectPartsConfig = newConfig;
    }
  }

  function moveSubjectPartRow(dragRow, pointerX) {
    if (!emailSubjectPartsList) {
      return false;
    }

    var children = Array.prototype.slice.call(emailSubjectPartsList.children);
    var dragIndex = children.indexOf(dragRow);
    if (dragIndex === -1) {
      return false;
    }

    for (var i = 0; i < children.length; i++) {
      var child = children[i];
      if (child === dragRow) {
        continue;
      }

      var rect = child.getBoundingClientRect();
      var mid = rect.left + rect.width / 2;

      if (pointerX < mid && dragIndex > i) {
        emailSubjectPartsList.insertBefore(dragRow, child);
        return true;
      }
      if (pointerX >= mid && dragIndex < i) {
        emailSubjectPartsList.insertBefore(dragRow, child.nextSibling);
        return true;
      }
    }

    return false;
  }

  function clearSubjectPartDropTargets() {
    if (!emailSubjectPartsList) {
      return;
    }

    emailSubjectPartsList
      .querySelectorAll(".portal-settings__subject-part.is-drop-target")
      .forEach(function (row) {
        row.classList.remove("is-drop-target");
      });
  }

  function endSubjectPartDrag(commit) {
    if (!subjectPartDragState) {
      return;
    }

    var state = subjectPartDragState;
    subjectPartDragState = null;

    state.row.classList.remove("is-dragging");
    state.row.style.transform = "";
    state.row.setAttribute("aria-grabbed", "false");
    if (emailSubjectPartsList) {
      emailSubjectPartsList.classList.remove("is-reordering");
    }
    document.body.style.cursor = "";
    clearSubjectPartDropTargets();

    try {
      state.row.releasePointerCapture(state.pointerId);
    } catch (e) {
      /* pointer may already be released */
    }

    if (commit) {
      syncSubjectPartsConfigFromDom();
    }
    renderSubjectPartsList();
  }

  function handleSubjectPartPointerMove(e) {
    if (!subjectPartDragState || subjectPartDragState.pointerId !== e.pointerId) {
      return;
    }

    var moved = moveSubjectPartRow(subjectPartDragState.row, e.clientX);
    if (moved) {
      subjectPartDragState.row.style.transform = "";
      subjectPartDragState.startX = e.clientX;
      updateEmailSubjectPreview();
    }

    var deltaX = e.clientX - subjectPartDragState.startX;
    subjectPartDragState.row.style.transform = "translateX(" + deltaX + "px)";
  }

  function handleSubjectPartPointerUp(e) {
    if (!subjectPartDragState || subjectPartDragState.pointerId !== e.pointerId) {
      return;
    }
    endSubjectPartDrag(true);
  }

  function setupSubjectPartDrag(row, index) {
    row.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) {
        return;
      }
      if (isSubjectPartInteractiveTarget(e.target)) {
        return;
      }

      subjectPartDragState = {
        row: row,
        startX: e.clientX,
        pointerId: e.pointerId,
      };

      row.setPointerCapture(e.pointerId);
      row.classList.add("is-dragging");
      row.setAttribute("aria-grabbed", "true");
      if (emailSubjectPartsList) {
        emailSubjectPartsList.classList.add("is-reordering");
      }
      document.body.style.cursor = "grabbing";
    });

    row.addEventListener("pointermove", handleSubjectPartPointerMove);
    row.addEventListener("pointerup", handleSubjectPartPointerUp);
    row.addEventListener("pointercancel", function (e) {
      if (!subjectPartDragState || subjectPartDragState.pointerId !== e.pointerId) {
        return;
      }
      endSubjectPartDrag(false);
    });

    row.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (index > 0) {
          reorderSubjectPart(index, index - 1);
          var leftRows = emailSubjectPartsList.querySelectorAll(
            ".portal-settings__subject-part"
          );
          if (leftRows[index - 1]) {
            leftRows[index - 1].focus();
          }
        }
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (index < subjectPartsConfig.length - 1) {
          reorderSubjectPart(index, index + 1);
          var rightRows = emailSubjectPartsList.querySelectorAll(
            ".portal-settings__subject-part"
          );
          if (rightRows[index + 1]) {
            rightRows[index + 1].focus();
          }
        }
      }
    });
  }

  function renderSubjectPartsList() {
    if (!emailSubjectPartsList) {
      return;
    }

    var savedCustomText = getEmailSubjectCustomText();
    var focusState = null;
    if (!isMobileComposerLayout()) {
      var active = document.activeElement;
      var customInline = getEmailSubjectInlineInput();
      if (active && customInline && active === customInline) {
        focusState = {
          selectionStart: active.selectionStart,
          selectionEnd: active.selectionEnd,
        };
      }
    }

    emailSubjectPartsList.innerHTML = "";
    emailSubjectPartsList.setAttribute("role", "list");

    subjectPartsConfig.forEach(function (part, index) {
      var row = document.createElement("div");
      row.className = "portal-settings__subject-part";
      row.dataset.partId = part.id;
      row.setAttribute("role", "listitem");
      row.setAttribute("tabindex", "0");
      row.setAttribute("aria-grabbed", "false");
      var ariaLabel =
        part.id === "custom" && !isMobileComposerLayout()
          ? "Custom text input, position " +
            (index + 1) +
            " of " +
            subjectPartsConfig.length +
            ". Drag to reorder."
          : SUBJECT_PART_LABELS[part.id] +
            ", position " +
            (index + 1) +
            " of " +
            subjectPartsConfig.length +
            ". Drag to reorder.";
      row.setAttribute("aria-label", ariaLabel);
      if (!part.enabled) {
        row.classList.add("is-disabled");
      }

      if (part.id === "custom" && !isMobileComposerLayout()) {
        row.appendChild(
          createCustomPartInput(
            savedCustomText,
            part.enabled,
            "Custom text for email subject",
            function (value) {
              setEmailSubjectCustomText(value);
              updateEmailSubjectPreview();
            }
          )
        );
      } else {
        var label = document.createElement("span");
        label.className = "portal-settings__subject-part-label";

        var labelLong = document.createElement("span");
        labelLong.className = "portal-settings__subject-part-label-long";
        appendSubjectPartLabelLines(labelLong, SUBJECT_PART_LABELS[part.id]);

        var labelShort = document.createElement("span");
        labelShort.className = "portal-settings__subject-part-label-short";
        appendSubjectPartLabelLines(labelShort, SUBJECT_PART_SHORT_LABELS[part.id]);

        label.appendChild(labelLong);
        label.appendChild(labelShort);

        row.appendChild(label);
      }

      row.appendChild(createSubjectPartToggle(index, part.enabled, part.id));
      setupSubjectPartDrag(row, index);
      emailSubjectPartsList.appendChild(row);
    });

    if (focusState && !isMobileComposerLayout()) {
      var restoredInput = getEmailSubjectInlineInput();
      if (restoredInput) {
        restoredInput.focus();
        restoredInput.setSelectionRange(focusState.selectionStart, focusState.selectionEnd);
      }
    }

    updateCustomTextFieldState();
    updateEmailSubjectPreview();
  }

  function reorderSubjectPart(fromIndex, toIndex) {
    if (fromIndex === toIndex) {
      return;
    }
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= subjectPartsConfig.length ||
      toIndex >= subjectPartsConfig.length
    ) {
      return;
    }

    var moved = subjectPartsConfig.splice(fromIndex, 1)[0];
    subjectPartsConfig.splice(toIndex, 0, moved);
    renderSubjectPartsList();
  }

  function toggleSubjectPart(index) {
    subjectPartsConfig[index].enabled = !subjectPartsConfig[index].enabled;
    renderSubjectPartsList();
  }

  function isCustomSubjectPartEnabled() {
    for (var i = 0; i < subjectPartsConfig.length; i++) {
      if (subjectPartsConfig[i].id === "custom" && subjectPartsConfig[i].enabled) {
        return true;
      }
    }
    return false;
  }

  function updateCustomTextFieldState() {
    var enabled = isCustomSubjectPartEnabled();
    if (isMobileComposerLayout()) {
      if (emailSubjectInput) {
        emailSubjectInput.disabled = !enabled;
      }
      if (emailSubjectCustomGroup) {
        emailSubjectCustomGroup.classList.toggle("is-disabled", !enabled);
      }
    } else {
      var inline = getEmailSubjectInlineInput();
      if (inline) {
        inline.disabled = !enabled;
      }
    }
  }

  function assembleEmailSubjectPreview() {
    var values = {
      shipment_no: EMAIL_SUBJECT_PREVIEW_CODE,
      platform_no: EMAIL_SUBJECT_PREVIEW_STATION,
      custom: getEmailSubjectCustomText().trim() || DEFAULT_EMAIL_SUBJECT,
    };
    var segments = [];

    subjectPartsConfig.forEach(function (part) {
      if (!part.enabled) {
        return;
      }
      var value = values[part.id];
      if (value) {
        segments.push(value);
      }
    });

    return segments.join(" - ");
  }

  function createPdfPartToggle(index, enabled, partId) {
    var toggleLabel = document.createElement("label");
    toggleLabel.className =
      "portal-settings__toggle-row portal-settings__subject-part-toggle";
    toggleLabel.setAttribute("for", "pdf-attachment-name-part-" + index);

    var checkboxWrap = document.createElement("span");
    checkboxWrap.className = "portal-settings__checkbox";

    var checkboxInput = document.createElement("input");
    checkboxInput.type = "checkbox";
    checkboxInput.className = "portal-settings__checkbox-input";
    checkboxInput.id = "pdf-attachment-name-part-" + index;
    checkboxInput.checked = enabled;
    checkboxInput.setAttribute(
      "aria-label",
      "Include " + SUBJECT_PART_LABELS[partId] + " in PDF attachment name"
    );

    var iconOff = document.createElement("span");
    iconOff.className = "portal-settings__checkbox-icon portal-settings__checkbox-icon--off";
    iconOff.setAttribute("aria-hidden", "true");

    var iconOn = document.createElement("span");
    iconOn.className = "portal-settings__checkbox-icon portal-settings__checkbox-icon--on";
    iconOn.setAttribute("aria-hidden", "true");
    iconOn.textContent = "\u2713";

    checkboxWrap.appendChild(checkboxInput);
    checkboxWrap.appendChild(iconOff);
    checkboxWrap.appendChild(iconOn);
    toggleLabel.appendChild(checkboxWrap);

    checkboxInput.addEventListener("change", function () {
      togglePdfPart(index);
    });

    toggleLabel.addEventListener("pointerdown", function (e) {
      e.stopPropagation();
    });

    return toggleLabel;
  }

  var pdfPartDragState = null;

  function syncPdfPartsConfigFromDom() {
    if (!pdfAttachmentNamePartsList) {
      return;
    }

    var enabledById = {};
    pdfPartsConfig.forEach(function (part) {
      enabledById[part.id] = part.enabled;
    });

    var rows = pdfAttachmentNamePartsList.querySelectorAll(".portal-settings__subject-part");
    var newConfig = [];
    rows.forEach(function (row) {
      var id = row.dataset.partId;
      if (id && SUBJECT_PART_LABELS[id]) {
        newConfig.push({
          id: id,
          enabled: enabledById[id] !== undefined ? enabledById[id] : true,
        });
      }
    });

    if (newConfig.length === pdfPartsConfig.length) {
      pdfPartsConfig = newConfig;
    }
  }

  function movePdfPartRow(dragRow, pointerX) {
    if (!pdfAttachmentNamePartsList) {
      return false;
    }

    var children = Array.prototype.slice.call(pdfAttachmentNamePartsList.children);
    var dragIndex = children.indexOf(dragRow);
    if (dragIndex === -1) {
      return false;
    }

    for (var i = 0; i < children.length; i++) {
      var child = children[i];
      if (child === dragRow) {
        continue;
      }

      var rect = child.getBoundingClientRect();
      var mid = rect.left + rect.width / 2;

      if (pointerX < mid && dragIndex > i) {
        pdfAttachmentNamePartsList.insertBefore(dragRow, child);
        return true;
      }
      if (pointerX >= mid && dragIndex < i) {
        pdfAttachmentNamePartsList.insertBefore(dragRow, child.nextSibling);
        return true;
      }
    }

    return false;
  }

  function endPdfPartDrag(commit) {
    if (!pdfPartDragState) {
      return;
    }

    var state = pdfPartDragState;
    pdfPartDragState = null;

    state.row.classList.remove("is-dragging");
    state.row.style.transform = "";
    state.row.setAttribute("aria-grabbed", "false");
    if (pdfAttachmentNamePartsList) {
      pdfAttachmentNamePartsList.classList.remove("is-reordering");
    }
    document.body.style.cursor = "";

    try {
      state.row.releasePointerCapture(state.pointerId);
    } catch (e) {
      /* pointer may already be released */
    }

    if (commit) {
      syncPdfPartsConfigFromDom();
    }
    renderPdfPartsList();
  }

  function handlePdfPartPointerMove(e) {
    if (!pdfPartDragState || pdfPartDragState.pointerId !== e.pointerId) {
      return;
    }

    var moved = movePdfPartRow(pdfPartDragState.row, e.clientX);
    if (moved) {
      pdfPartDragState.row.style.transform = "";
      pdfPartDragState.startX = e.clientX;
      updatePdfAttachmentNamePreview();
    }

    var deltaX = e.clientX - pdfPartDragState.startX;
    pdfPartDragState.row.style.transform = "translateX(" + deltaX + "px)";
  }

  function handlePdfPartPointerUp(e) {
    if (!pdfPartDragState || pdfPartDragState.pointerId !== e.pointerId) {
      return;
    }
    endPdfPartDrag(true);
  }

  function setupPdfPartDrag(row, index) {
    row.addEventListener("pointerdown", function (e) {
      if (e.button !== 0) {
        return;
      }
      if (isSubjectPartInteractiveTarget(e.target)) {
        return;
      }

      pdfPartDragState = {
        row: row,
        startX: e.clientX,
        pointerId: e.pointerId,
      };

      row.setPointerCapture(e.pointerId);
      row.classList.add("is-dragging");
      row.setAttribute("aria-grabbed", "true");
      if (pdfAttachmentNamePartsList) {
        pdfAttachmentNamePartsList.classList.add("is-reordering");
      }
      document.body.style.cursor = "grabbing";
    });

    row.addEventListener("pointermove", handlePdfPartPointerMove);
    row.addEventListener("pointerup", handlePdfPartPointerUp);
    row.addEventListener("pointercancel", function (e) {
      if (!pdfPartDragState || pdfPartDragState.pointerId !== e.pointerId) {
        return;
      }
      endPdfPartDrag(false);
    });

    row.addEventListener("keydown", function (e) {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        if (index > 0) {
          reorderPdfPart(index, index - 1);
          var leftRows = pdfAttachmentNamePartsList.querySelectorAll(
            ".portal-settings__subject-part"
          );
          if (leftRows[index - 1]) {
            leftRows[index - 1].focus();
          }
        }
        return;
      }

      if (e.key === "ArrowRight") {
        e.preventDefault();
        if (index < pdfPartsConfig.length - 1) {
          reorderPdfPart(index, index + 1);
          var rightRows = pdfAttachmentNamePartsList.querySelectorAll(
            ".portal-settings__subject-part"
          );
          if (rightRows[index + 1]) {
            rightRows[index + 1].focus();
          }
        }
      }
    });
  }

  function renderPdfPartsList() {
    if (!pdfAttachmentNamePartsList) {
      return;
    }

    var savedCustomText = getPdfAttachmentCustomText();
    var focusState = null;
    if (!isMobileComposerLayout()) {
      var active = document.activeElement;
      var customInline = getPdfAttachmentInlineInput();
      if (active && customInline && active === customInline) {
        focusState = {
          selectionStart: active.selectionStart,
          selectionEnd: active.selectionEnd,
        };
      }
    }

    pdfAttachmentNamePartsList.innerHTML = "";
    pdfAttachmentNamePartsList.setAttribute("role", "list");

    pdfPartsConfig.forEach(function (part, index) {
      var row = document.createElement("div");
      row.className = "portal-settings__subject-part";
      row.dataset.partId = part.id;
      row.setAttribute("role", "listitem");
      row.setAttribute("tabindex", "0");
      row.setAttribute("aria-grabbed", "false");
      var ariaLabel =
        part.id === "custom" && !isMobileComposerLayout()
          ? "Custom text input, position " +
            (index + 1) +
            " of " +
            pdfPartsConfig.length +
            ". Drag to reorder."
          : SUBJECT_PART_LABELS[part.id] +
            ", position " +
            (index + 1) +
            " of " +
            pdfPartsConfig.length +
            ". Drag to reorder.";
      row.setAttribute("aria-label", ariaLabel);
      if (!part.enabled) {
        row.classList.add("is-disabled");
      }

      if (part.id === "custom" && !isMobileComposerLayout()) {
        row.appendChild(
          createCustomPartInput(
            savedCustomText,
            part.enabled,
            "Custom text for PDF attachment name",
            function (value) {
              setPdfAttachmentCustomText(value);
              updatePdfAttachmentNamePreview();
            }
          )
        );
      } else {
        var label = document.createElement("span");
        label.className = "portal-settings__subject-part-label";

        var labelLong = document.createElement("span");
        labelLong.className = "portal-settings__subject-part-label-long";
        appendSubjectPartLabelLines(labelLong, SUBJECT_PART_LABELS[part.id]);

        var labelShort = document.createElement("span");
        labelShort.className = "portal-settings__subject-part-label-short";
        appendSubjectPartLabelLines(labelShort, SUBJECT_PART_SHORT_LABELS[part.id]);

        label.appendChild(labelLong);
        label.appendChild(labelShort);

        row.appendChild(label);
      }

      row.appendChild(createPdfPartToggle(index, part.enabled, part.id));
      setupPdfPartDrag(row, index);
      pdfAttachmentNamePartsList.appendChild(row);
    });

    if (focusState && !isMobileComposerLayout()) {
      var restoredInput = getPdfAttachmentInlineInput();
      if (restoredInput) {
        restoredInput.focus();
        restoredInput.setSelectionRange(focusState.selectionStart, focusState.selectionEnd);
      }
    }

    updatePdfCustomTextFieldState();
    updatePdfAttachmentNamePreview();
  }

  function reorderPdfPart(fromIndex, toIndex) {
    if (fromIndex === toIndex) {
      return;
    }
    if (
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= pdfPartsConfig.length ||
      toIndex >= pdfPartsConfig.length
    ) {
      return;
    }

    var moved = pdfPartsConfig.splice(fromIndex, 1)[0];
    pdfPartsConfig.splice(toIndex, 0, moved);
    renderPdfPartsList();
  }

  function togglePdfPart(index) {
    pdfPartsConfig[index].enabled = !pdfPartsConfig[index].enabled;
    renderPdfPartsList();
  }

  function isCustomPdfPartEnabled() {
    for (var i = 0; i < pdfPartsConfig.length; i++) {
      if (pdfPartsConfig[i].id === "custom" && pdfPartsConfig[i].enabled) {
        return true;
      }
    }
    return false;
  }

  function updatePdfCustomTextFieldState() {
    var enabled = isCustomPdfPartEnabled();
    if (isMobileComposerLayout()) {
      if (pdfAttachmentCustomTextInput) {
        pdfAttachmentCustomTextInput.disabled = !enabled;
      }
      if (pdfAttachmentCustomGroup) {
        pdfAttachmentCustomGroup.classList.toggle("is-disabled", !enabled);
      }
    } else {
      var inline = getPdfAttachmentInlineInput();
      if (inline) {
        inline.disabled = !enabled;
      }
    }
  }

  function assemblePdfAttachmentNamePreview() {
    var values = {
      shipment_no: EMAIL_SUBJECT_PREVIEW_CODE,
      platform_no: EMAIL_SUBJECT_PREVIEW_STATION,
      custom: getPdfAttachmentCustomText().trim(),
    };
    var segments = [];

    pdfPartsConfig.forEach(function (part) {
      if (!part.enabled) {
        return;
      }
      var value = values[part.id];
      if (value) {
        segments.push(value);
      }
    });

    if (segments.length === 0) {
      return "bill.pdf";
    }
    return segments.join(" - ") + ".pdf";
  }

  function updatePdfAttachmentNamePreview() {
    if (!pdfAttachmentNamePreview) {
      return;
    }
    var assembled = assemblePdfAttachmentNamePreview();
    pdfAttachmentNamePreview.textContent = assembled
      ? "Preview: " + assembled
      : "Preview: (empty)";
  }

  function api(path, options) {
    options = options || {};
    options.credentials = "same-origin";
    if (!(options.body instanceof FormData)) {
      options.headers = Object.assign(
        { "Content-Type": "application/json" },
        options.headers || {}
      );
    }
    return fetch(path, options).then(function (res) {
      return res.json().then(function (data) {
        return { ok: res.ok, status: res.status, data: data };
      });
    });
  }

  function setStatus(message, isError) {
    psStatus.textContent = message || "";
    psStatus.classList.toggle("is-error", !!isError);
  }

  function setSaveButtonsDisabled(disabled) {
    if (!form) {
      return;
    }
    // The action bar sits outside the form, so query the whole document.
    document.querySelectorAll("#ps-action-bar .portal-settings__save-btn").forEach(function (btn) {
      btn.disabled = disabled;
    });
  }

  function roleLabel(role) {
    if (role === "superadmin") return "Super Admin";
    if (role === "admin") return "Admin";
    if (role === "operator") return "Supervisor";
    return role;
  }

  function redirectUnauthorized(user) {
    window.location.href = window.PortalAuthz
      ? window.PortalAuthz.homePath(user)
      : "/admin/login/";
  }

  function canAccessPortalSettings(user) {
    if (!user) return false;
    if (user.is_superadmin) return true;
    return window.PortalAuthz && window.PortalAuthz.can(user, "portal_settings", "read");
  }

  var ROLE_PERMISSION_HELP = {
    users: {
      summary: "List users and create, edit, or delete non-superadmin accounts.",
      read: "Open the Users page and list accounts.",
      write: "Create, edit, and delete users. Superadmin accounts stay superadmin-only."
    },
    products: {
      summary: "List products and create, edit, or delete them.",
      read: "Open the Products page and list products.",
      write: "Create, edit, and delete products."
    },
    platforms: {
      summary: "List fuel stations, manage station records, assign supervisors, and import from Excel.",
      read: "Open the Fuel Stations page and list stations.",
      write: "Create, edit, and delete fuel stations.",
      execute: "Assign or unassign supervisors and import stations from Excel."
    },
    documents: {
      summary: "List, view, download, recrop, and upload bills of lading.",
      read: "List, view, and download all bills of lading.",
      write: "Recrop existing bills of lading.",
      execute: "Upload new bills of lading."
    },
    document_statistics: {
      summary: "View bill statistics. Super Admin can grant or revoke this for Super Admin and other roles.",
      read: "Open the Bill Statistics tab and call the statistics API."
    },
    portal_settings: {
      summary: "View and save App Configuration, upload a logo, and send test SMS or email.",
      read: "View branding, email, and OTP settings.",
      write: "Save App Configuration and upload a logo. Role catalog stays superadmin-only.",
      execute: "Send test SMS and test email."
    }
  };

  function permissionHelp(featureKey, access) {
    var help = ROLE_PERMISSION_HELP[featureKey] || {};
    return help[access] || "";
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function findRole(slug) {
    for (var i = 0; i < rolesList.length; i++) {
      if (rolesList[i].slug === slug) return rolesList[i];
    }
    return null;
  }

  // Roles bar: Cancel and Save fade until the open role has unsaved changes.
  function setRolesDirty(value) {
    rolesDirty = !!value;
    updateRolesBar();
  }

  function updateRolesBar() {
    var chip = document.getElementById("ps-roles-chip-changes");
    if (chip) {
      chip.textContent = rolesDirty ? "Unsaved changes" : "No changes";
      chip.classList.toggle("ps-chip--dirty", rolesDirty);
    }
    document.querySelectorAll("#btn-role-cancel, #btn-role-save").forEach(function (btn) {
      btn.classList.toggle("is-clean", !rolesDirty);
    });
  }

  function markRolesDirty() {
    if (!rolesSuppressDirty) setRolesDirty(true);
  }

  function getRoleLoginMethod() {
    if (!roleLoginMethodTrack) return "password";
    var current = roleLoginMethodTrack.querySelector(
      ".portal-settings__provider-option.is-current"
    );
    return current && current.dataset.loginMethod === "otp" ? "otp" : "password";
  }

  function updateRoleLoginMethodSlider() {
    updateSliderPosition(
      roleLoginMethodSlider,
      roleLoginMethodTrack,
      ".portal-settings__provider-option.is-current"
    );
  }

  function setRoleLoginMethod(method) {
    var next = method === "otp" ? "otp" : "password";
    if (!roleLoginMethodTrack) return;
    roleLoginMethodTrack
      .querySelectorAll(".portal-settings__provider-option")
      .forEach(function (button) {
        var isCurrent = button.dataset.loginMethod === next;
        button.classList.toggle("is-current", isCurrent);
        button.setAttribute("aria-pressed", isCurrent ? "true" : "false");
      });
    updateRoleLoginMethodSlider();
  }

  function setRoleLoginMethodDisabled(disabled) {
    if (!roleLoginMethodTrack) return;
    roleLoginMethodTrack
      .querySelectorAll(".portal-settings__provider-option")
      .forEach(function (button) {
        button.disabled = !!disabled;
      });
  }

  function selectedRole() {
    return findRole(selectedRoleSlug);
  }

  function roleApiError(result, fallback) {
    return (result && result.data && result.data.error) || fallback;
  }

  function renderRolesList() {
    if (!rolesListEl) return;
    rolesListEl.innerHTML = rolesList
      .map(function (role) {
        var current = role.slug === selectedRoleSlug ? " is-current" : "";
        return (
          '<button type="button" class="roles-manager__role' +
          current +
          '" role="option" aria-selected="' +
          (role.slug === selectedRoleSlug ? "true" : "false") +
          '" data-role-slug="' +
          escapeHtml(role.slug) +
          '">' +
          "<span>" +
          escapeHtml(role.display_name) +
          "</span>" +
          "</button>"
        );
      })
      .join("");
  }

  function permissionCell(featureKey, featureLabel, access, applicable, checked, disabled) {
    if (!applicable) {
      return '<td class="roles-manager__checkbox-cell" hidden></td>';
    }
    var accessLabel = access.charAt(0).toUpperCase() + access.slice(1);
    var help = permissionHelp(featureKey, access);
    var ariaLabel = accessLabel + " " + featureLabel + (help ? ". " + help : "");
    var titleAttr = help ? ' title="' + escapeHtml(help) + '"' : "";
    return (
      '<td class="roles-manager__checkbox-cell"' +
      titleAttr +
      ">" +
      '<span class="portal-settings__checkbox">' +
      '<input type="checkbox" class="portal-settings__checkbox-input" id="perm-' +
      escapeHtml(featureKey) +
      "-" +
      access +
      '" data-feature="' +
      escapeHtml(featureKey) +
      '" data-access="' +
      access +
      '" aria-label="' +
      escapeHtml(ariaLabel) +
      '"' +
      (checked ? " checked" : "") +
      (disabled ? " disabled" : "") +
      " />" +
      '<span class="portal-settings__checkbox-icon portal-settings__checkbox-icon--off" aria-hidden="true"></span>' +
      '<span class="portal-settings__checkbox-icon portal-settings__checkbox-icon--on" aria-hidden="true">\u2713</span>' +
      "</span>" +
      "</td>"
    );
  }

  function renderRolesMatrix(role) {
    if (!rolesMatrix) return;
    var tbody = rolesMatrix.querySelector("tbody");
    if (!tbody) return;
    var locked = !!(role && role.is_immutable);
    var permissions = (role && role.permissions) || {};
    tbody.innerHTML = (rolesCatalog || [])
      .map(function (feature) {
        var flags = permissions[feature.key] || {};
        var summary = permissionHelp(feature.key, "summary");
        var summaryAttr = summary ? " title=\"" + escapeHtml(summary) + "\"" : "";
        var cellLocked = locked && !feature.superadmin_configurable;
        return (
          "<tr>" +
          "<th scope='row'" +
          summaryAttr +
          ">" +
          escapeHtml(feature.label) +
          "</th>" +
          permissionCell(feature.key, feature.label, "read", feature.has_read, !!flags.read, cellLocked) +
          permissionCell(feature.key, feature.label, "write", feature.has_write, !!flags.write, cellLocked) +
          permissionCell(
            feature.key,
            feature.label,
            "execute",
            feature.has_execute,
            !!flags.execute,
            cellLocked
          ) +
          "</tr>"
        );
      })
      .join("");
  }

  function collectPermissions() {
    var permissions = {};
    (rolesCatalog || []).forEach(function (feature) {
      var row = { read: false, write: false, execute: false };
      ["read", "write", "execute"].forEach(function (access) {
        var applicable =
          access === "read"
            ? feature.has_read
            : access === "write"
              ? feature.has_write
              : feature.has_execute;
        if (!applicable) return;
        var el = document.getElementById("perm-" + feature.key + "-" + access);
        row[access] = !!(el && el.checked);
      });
      permissions[feature.key] = row;
    });
    return permissions;
  }

  function fillRoleEditor(role) {
    if (!rolesEditor) return;
    if (!role) {
      rolesEditor.hidden = true;
      if (btnRoleDelete) btnRoleDelete.hidden = true;
      if (btnRoleClone) btnRoleClone.disabled = true;
      return;
    }
    rolesSuppressDirty = true;
    rolesEditor.hidden = false;
    if (roleDisplayNameInput) {
      roleDisplayNameInput.value = role.display_name || "";
      roleDisplayNameInput.disabled = !!role.is_immutable;
    }
    setRoleLoginMethod(role.login_method === "otp" ? "otp" : "password");
    setRoleLoginMethodDisabled(!!role.is_immutable);
    requestAnimationFrame(updateRoleLoginMethodSlider);
    if (roleCanHavePlatformInput) {
      roleCanHavePlatformInput.checked = !!role.can_have_platform;
      roleCanHavePlatformInput.disabled = !!role.is_immutable;
    }
    renderRolesMatrix(role);
    if (btnRoleSave) btnRoleSave.disabled = rolesSaving;
    if (btnRoleDelete) {
      btnRoleDelete.hidden = !!(
        role.is_immutable ||
        role.is_system ||
        (role.user_count || 0) > 0
      );
    }
    if (btnRoleClone) btnRoleClone.disabled = false;
    rolesSuppressDirty = false;
  }

  function selectRole(slug, options) {
    options = options || {};
    if (
      !options.force &&
      rolesDirty &&
      selectedRoleSlug &&
      selectedRoleSlug !== slug
    ) {
      confirmSaveChanges(
        "You have unsaved changes. Save before switching roles?"
      ).then(function (saved) {
        if (saved) selectRole(slug, { force: true });
      });
      return;
    }
    selectedRoleSlug = slug || "";
    setRolesDirty(false);
    renderRolesList();
    fillRoleEditor(selectedRole());
  }

  function loadRoles() {
    return api("/api/admin/roles").then(function (result) {
      if (!result.ok) {
        setStatus(roleApiError(result, "Unable to load roles."), true);
        return false;
      }
      rolesCatalog = result.data.catalog || [];
      rolesList = result.data.roles || [];
      var keep = selectedRoleSlug && findRole(selectedRoleSlug);
      selectRole(keep ? keep.slug : rolesList.length ? rolesList[0].slug : "", {
        force: true,
      });
      return true;
    });
  }

  function saveRolesIfNeeded(options) {
    options = options || {};
    if (!rolesDirty) return Promise.resolve(true);
    var role = selectedRole();
    if (!role) {
      setRolesDirty(false);
      return Promise.resolve(true);
    }
    if (rolesSaving) return Promise.resolve(false);

    var displayName = roleDisplayNameInput
      ? roleDisplayNameInput.value.trim()
      : "";
    if (!displayName) {
      setStatus("Role name is required.", true);
      if (roleDisplayNameInput) roleDisplayNameInput.focus();
      return Promise.resolve(false);
    }

    rolesSaving = true;
    if (btnRoleSave) btnRoleSave.disabled = true;
    if (!options.silent) setStatus("");
    return api("/api/admin/roles", {
      method: "PUT",
      body: JSON.stringify({
        slug: role.slug,
        display_name: displayName,
        login_method: getRoleLoginMethod(),
        can_have_platform: !!(roleCanHavePlatformInput && roleCanHavePlatformInput.checked),
        permissions: collectPermissions(),
      }),
    }).then(function (result) {
      rolesSaving = false;
      if (btnRoleSave) btnRoleSave.disabled = false;
      if (!result.ok) {
        setStatus(roleApiError(result, "Unable to save role."), true);
        return false;
      }
      var updated = result.data.role;
      if (updated) {
        rolesList = rolesList.map(function (entry) {
          return entry.slug === updated.slug ? updated : entry;
        });
        selectedRoleSlug = updated.slug;
        setRolesDirty(false);
        renderRolesList();
        fillRoleEditor(updated);
        if (
          window.__ADMIN_ACTOR__ &&
          window.__ADMIN_ACTOR__.role === updated.slug &&
          updated.permissions
        ) {
          window.__ADMIN_ACTOR__.permissions = updated.permissions;
        }
      } else {
        setRolesDirty(false);
      }
      if (!options.silent) setStatus("Role saved.");
      return true;
    }).catch(function () {
      rolesSaving = false;
      if (btnRoleSave) btnRoleSave.disabled = false;
      setStatus("Unable to save role.", true);
      return false;
    });
  }

  function setRoleNameModalError(message) {
    if (!roleNameModalError) return;
    roleNameModalError.textContent = message || "";
    roleNameModalError.hidden = !message;
  }

  function openRoleSaveConfirmModal() {
    if (!rolesDirty || rolesSaving) return;
    if (!roleSaveConfirmModal) {
      saveRolesIfNeeded();
      return;
    }
    roleSaveConfirmModal.hidden = false;
    document.body.classList.add("ticket-modal-open");
    if (btnConfirmRoleSave) btnConfirmRoleSave.focus();
  }

  function closeRoleSaveConfirmModal() {
    if (!roleSaveConfirmModal || rolesSaving) return;
    roleSaveConfirmModal.hidden = true;
    document.body.classList.remove("ticket-modal-open");
    if (btnRoleSave) btnRoleSave.focus();
  }

  function confirmRoleSave() {
    if (rolesSaving) return;
    closeRoleSaveConfirmModal();
    saveRolesIfNeeded();
  }

  function openRoleNameModal(mode) {
    roleNameModalMode = mode;
    if (!roleNameModal) return;
    setRoleNameModalError("");
    if (roleNameModalTitle) {
      roleNameModalTitle.textContent =
        mode === "clone" ? "Clone Role" : "Create Role";
    }
    if (btnConfirmRoleName) {
      btnConfirmRoleName.textContent =
        mode === "clone" ? "Clone Role" : "Create Role";
    }
    if (roleNameModalInput) {
      roleNameModalInput.value = "";
    }
    roleNameModal.hidden = false;
    document.body.classList.add("ticket-modal-open");
    if (roleNameModalInput) roleNameModalInput.focus();
  }

  function closeRoleNameModal() {
    if (!roleNameModal || rolesSaving) return;
    roleNameModal.hidden = true;
    document.body.classList.remove("ticket-modal-open");
    setRoleNameModalError("");
  }

  function submitRoleNameModal() {
    if (rolesSaving) return;
    var name = roleNameModalInput ? roleNameModalInput.value.trim() : "";
    if (!name) {
      setRoleNameModalError("Role name is required.");
      if (roleNameModalInput) roleNameModalInput.focus();
      return;
    }
    var isClone = roleNameModalMode === "clone";
    var source = selectedRole();
    if (isClone && !source) {
      setRoleNameModalError("Select a role to clone.");
      return;
    }
    rolesSaving = true;
    if (btnConfirmRoleName) btnConfirmRoleName.disabled = true;
    var request = isClone
      ? api("/api/admin/roles/clone", {
          method: "POST",
          body: JSON.stringify({
            source_slug: source.slug,
            display_name: name,
          }),
        })
      : api("/api/admin/roles", {
          method: "POST",
          body: JSON.stringify({ display_name: name }),
        });
    request
      .then(function (result) {
        rolesSaving = false;
        if (btnConfirmRoleName) btnConfirmRoleName.disabled = false;
        if (!result.ok) {
          setRoleNameModalError(
            roleApiError(result, isClone ? "Unable to clone role." : "Unable to create role.")
          );
          return;
        }
        var created = result.data.role;
        if (created) {
          rolesList.push(created);
          rolesList.sort(function (a, b) {
            var rank = function (role) {
              return role.is_immutable ? 0 : role.is_system ? 1 : 2;
            };
            var diff = rank(a) - rank(b);
            if (diff !== 0) return diff;
            return (a.display_name || "").localeCompare(b.display_name || "");
          });
          closeRoleNameModal();
          setRolesDirty(false);
          selectRole(created.slug, { force: true });
          setStatus(isClone ? "Role cloned." : "Role created.");
        }
      })
      .catch(function () {
        rolesSaving = false;
        if (btnConfirmRoleName) btnConfirmRoleName.disabled = false;
        setRoleNameModalError(
          isClone ? "Unable to clone role." : "Unable to create role."
        );
      });
  }

  function confirmDeleteRole() {
    var role = selectedRole();
    if (!role || role.is_immutable || role.is_system || (role.user_count || 0) > 0) {
      return;
    }
    var runDelete = function () {
      return api("/api/admin/roles", {
        method: "DELETE",
        body: JSON.stringify({ slug: role.slug }),
      }).then(function (result) {
        if (!result.ok) {
          setStatus(roleApiError(result, "Unable to delete role."), true);
          return false;
        }
        rolesList = rolesList.filter(function (entry) {
          return entry.slug !== role.slug;
        });
        setRolesDirty(false);
        selectRole(rolesList.length ? rolesList[0].slug : "", { force: true });
        setStatus("Role deleted.");
        return true;
      });
    };
    if (!window.AdminConfirm) {
      if (!window.confirm('Delete role "' + role.display_name + '"?')) return;
      runDelete();
      return;
    }
    window.AdminConfirm.showConfirm({
      title: "Delete Role",
      message:
        'Delete "' +
        role.display_name +
        '"? This cannot be undone.',
      confirmLabel: "Delete",
    }).then(function (outcome) {
      if (outcome === "confirmed") runDelete();
    });
  }

  function withRolesSaved(action) {
    if (!rolesDirty) {
      action();
      return;
    }
    confirmSaveChanges(
      "You have unsaved changes. Save before continuing?"
    ).then(function (saved) {
      if (saved) action();
    });
  }

  function resolveLogoSrc(logoPath) {
    if (!logoPath) {
      return "/AlMaha-logo.png";
    }
    if (logoPath.startsWith("/")) {
      return logoPath;
    }
    return "/" + logoPath;
  }

  function updateSliderPosition(slider, track, activeSelector) {
    if (!slider || !track) {
      return;
    }

    var active = track.querySelector(activeSelector);
    if (!active) {
      slider.hidden = true;
      return;
    }

    var trackRect = track.getBoundingClientRect();
    if (!trackRect.width) {
      slider.hidden = true;
      return;
    }

    slider.hidden = false;
    var activeRect = active.getBoundingClientRect();
    slider.style.width = activeRect.width + "px";
    slider.style.transform =
      "translateX(" + (activeRect.left - trackRect.left) + "px)";
  }

  function updateTabSlider() {
    updateSliderPosition(
      tabSlider,
      document.querySelector(".portal-settings__tab-track"),
      ".portal-settings__tab.is-current"
    );
  }

  function updateProviderSlider() {
    if (!showMailtrapProvider) {
      if (providerSlider) {
        providerSlider.hidden = true;
      }
      return;
    }

    updateSliderPosition(
      providerSlider,
      emailProviderTrack,
      ".portal-settings__provider-option.is-current"
    );
  }

  function fitEmailBodyTextarea() {
    if (!emailBodyInput || emailBodyInput.offsetParent === null) {
      return;
    }
    emailBodyInput.style.height = "auto";
    emailBodyInput.style.height = emailBodyInput.scrollHeight + "px";
  }

  function updateEmailBodyExpandButton() {
    if (!emailBodyExpandBtn || !emailBodyInput) {
      return;
    }
    if (emailBodyInput.offsetParent === null) {
      return;
    }

    if (emailBodyExpanded) {
      emailBodyExpandBtn.hidden = false;
      emailBodyExpandBtn.textContent = "-";
      emailBodyExpandBtn.setAttribute("aria-label", "Collapse");
      emailBodyExpandBtn.setAttribute("aria-expanded", "true");
      return;
    }

    emailBodyExpandBtn.textContent = "+";
    emailBodyExpandBtn.setAttribute("aria-label", "Expand");
    emailBodyExpandBtn.setAttribute("aria-expanded", "false");
    emailBodyExpandBtn.hidden =
      emailBodyInput.scrollHeight <= emailBodyInput.clientHeight;
  }

  function collapseEmailBodyTextarea() {
    if (!emailBodyInput) {
      return;
    }
    emailBodyExpanded = false;
    emailBodyInput.classList.remove("is-expanded");
    emailBodyInput.style.height = "";
    updateEmailBodyExpandButton();
  }

  function expandEmailBodyTextarea() {
    if (!emailBodyInput) {
      return;
    }
    emailBodyExpanded = true;
    emailBodyInput.classList.add("is-expanded");
    fitEmailBodyTextarea();
    updateEmailBodyExpandButton();
  }

  function syncEmailBodyTextarea() {
    if (!emailBodyInput) {
      return;
    }
    if (emailBodyExpanded) {
      fitEmailBodyTextarea();
    } else {
      updateEmailBodyExpandButton();
    }
  }

  function setActiveTab(tabName) {
    // Keep the address in step with the tab, so a reload or a shared link opens the same tab.
    if (window.history && window.history.replaceState) {
      var url = new URL(window.location.href);
      if (url.searchParams.get("tab") !== tabName) {
        url.searchParams.set("tab", tabName);
        window.history.replaceState(null, "", url.pathname + url.search + url.hash);
      }
    }
    var tabs = [
      { name: "branding", tab: tabBranding, panel: panelBranding },
      { name: "email", tab: tabEmail, panel: panelEmail },
      { name: "otp", tab: tabOtp, panel: panelOtp },
      { name: "roles", tab: tabRoles, panel: panelRoles },
    ];

    tabs.forEach(function (entry) {
      var isActive = entry.name === tabName;
      if (entry.tab) {
        entry.tab.classList.toggle("is-current", isActive);
        entry.tab.setAttribute("aria-selected", isActive ? "true" : "false");
      }
      if (entry.panel) {
        entry.panel.hidden = !isActive;
      }
    });

    // Show the Test SMS / Test Email card for the active tab, unless its button is hidden for this user.
    document.querySelectorAll(".ps-test-card").forEach(function (card) {
      var btn = card.querySelector("button");
      card.hidden = card.getAttribute("data-test-tab") !== tabName || !!(btn && btn.hidden);
    });

    updateTabSlider();
    syncActionBar();
    if (tabName === "branding") {
      requestAnimationFrame(function () {
        headerGradient.updateStyleSlider();
        uploadGradient.updateStyleSlider();
      });
    }
    if (tabName === "email") {
      requestAnimationFrame(function () {
        updateProviderSlider();
        collapseEmailBodyTextarea();
      });
    }
    if (tabName === "roles") {
      requestAnimationFrame(function () {
        updateRoleLoginMethodSlider();
      });
    }
    if (form) form.hidden = tabName === "roles";
  }

  function getCommittedRecipients() {
    return getEmailRows(billEmailList).reduce(function (emails, row) {
      var input = row.querySelector("input[type='email']");
      var email = input ? input.value.trim() : "";
      if (email) {
        emails.push(email);
      }
      return emails;
    }, []);
  }

  function getSmsAlertRecipients() {
    return getEmailRows(smsAlertEmailList).reduce(function (emails, row) {
      var input = row.querySelector("input[type='email']");
      var email = input ? input.value.trim() : "";
      if (email) {
        emails.push(email);
      }
      return emails;
    }, []);
  }

  function isEmailConfigComplete(recipients) {
    recipients = recipients || getCommittedRecipients();

    var server = smtpServerInput ? smtpServerInput.value.trim() : "";
    var portValue = smtpPortInput ? parseInt(smtpPortInput.value, 10) : NaN;
    var username = smtpUsernameInput ? smtpUsernameInput.value.trim() : "";
    var password = smtpPasswordInput ? smtpPasswordInput.value : "";
    var fromAddress = emailFromInput ? emailFromInput.value.trim() : "";

    if (!recipients.length) {
      return false;
    }
    if (!server || !username || !(password || smtpPasswordSet)) {
      return false;
    }
    if (!portValue || portValue < 1 || portValue > 65535) {
      return false;
    }
    if (!fromAddress || !EMAIL_RE.test(fromAddress) || fromAddress.length > 254) {
      return false;
    }
    return true;
  }

  function isSmtpConfigComplete() {
    var server = smtpServerInput ? smtpServerInput.value.trim() : "";
    var portValue = smtpPortInput ? parseInt(smtpPortInput.value, 10) : NaN;
    var username = smtpUsernameInput ? smtpUsernameInput.value.trim() : "";
    var password = smtpPasswordInput ? smtpPasswordInput.value : "";
    var fromAddress = emailFromInput ? emailFromInput.value.trim() : "";

    if (!server || !username || !(password || smtpPasswordSet)) {
      return false;
    }
    if (!portValue || portValue < 1 || portValue > 65535) {
      return false;
    }
    if (!fromAddress || !EMAIL_RE.test(fromAddress) || fromAddress.length > 254) {
      return false;
    }
    return true;
  }

  function updateEmailConfigStatus() {
    if (!emailConfigStatus) {
      return;
    }

    var configured = isEmailConfigComplete();
    var label = emailConfigStatus.querySelector(
      ".portal-settings__email-status-label"
    );

    emailConfigStatus.classList.toggle(
      "portal-settings__email-status--ready",
      configured
    );
    emailConfigStatus.classList.toggle(
      "portal-settings__email-status--incomplete",
      !configured
    );

    if (label) {
      label.textContent = configured ? "Ready To Send" : "Not Configured";
    }

    if (btnSendTestEmail) {
      btnSendTestEmail.disabled = !isSmtpConfigComplete();
    }
  }

  function applyUiFlags(ui) {
    if (ui && typeof ui.show_mailtrap_provider === "boolean") {
      showMailtrapProvider = ui.show_mailtrap_provider;
    }

    if (emailProviderTabs) {
      emailProviderTabs.hidden = !showMailtrapProvider;
    }

    if (!emailProviderTrack) {
      return;
    }

    var mailtrapButton = emailProviderTrack.querySelector('[data-provider="mailtrap"]');
    if (mailtrapButton) {
      mailtrapButton.hidden = !showMailtrapProvider;
    }
    if (providerSlider) {
      providerSlider.hidden = !showMailtrapProvider;
    }
  }

  function resolveSmtpProvider(settings) {
    var provider = "outlook";
    if (settings.email_configured) {
      provider = settings.smtp_provider || "outlook";
    }
    if (!showMailtrapProvider && provider === "mailtrap") {
      return "outlook";
    }
    return provider;
  }

  function getSelectedProvider() {
    if (!emailProviderTrack) {
      return "outlook";
    }
    var active = emailProviderTrack.querySelector(
      ".portal-settings__provider-option.is-current"
    );
    return active ? active.dataset.provider || "outlook" : "outlook";
  }

  function updateSmtpCredentialLabels(provider) {
    var preset = SMTP_PRESETS[provider] || SMTP_PRESETS.outlook;

    if (smtpCredentialLabel) {
      smtpCredentialLabel.textContent = preset.credential_label;
    }
    if (smtpPasswordInput) {
      smtpPasswordInput.placeholder = preset.credential_placeholder;
    }
  }

  function setSelectedProvider(provider, applyPreset) {
    if (!emailProviderTrack) {
      return;
    }

    var previousProvider = lastAppliedProvider || getSelectedProvider();
    var providerChanged = applyPreset && previousProvider && provider !== previousProvider;

    emailProviderTrack.querySelectorAll(".portal-settings__provider-option").forEach(
      function (button) {
        var isCurrent = button.dataset.provider === provider;
        button.classList.toggle("is-current", isCurrent);
      }
    );

    if (applyPreset && SMTP_PRESETS[provider]) {
      var preset = SMTP_PRESETS[provider];
      if (smtpServerInput) {
        smtpServerInput.value = preset.smtp_server;
      }
      if (smtpPortInput) {
        smtpPortInput.value = String(preset.smtp_port);
      }
      if (smtpEnableSslInput) {
        smtpEnableSslInput.checked = !!preset.smtp_enable_ssl;
      }
    }

    if (providerChanged) {
      smtpPasswordSet = false;
      if (smtpPasswordInput) {
        smtpPasswordInput.value = "";
      }
    }

    lastAppliedProvider = provider;
    updateSmtpCredentialLabels(provider);
    if (providerChanged && smtpPasswordInput) {
      smtpPasswordInput.placeholder = "Enter SMTP password for " + provider;
    }
    updateProviderSlider();
    updateEmailConfigStatus();
  }

  function applyEmailSettings(settings) {
    settings = settings || {};

    smtpPasswordSet = !!settings.smtp_password_set;
    var storedProvider = settings.smtp_provider || "outlook";
    savedSmtpProvider = storedProvider;
    if (!showMailtrapProvider && storedProvider === "mailtrap") {
      savedSmtpProvider = "outlook";
    }

    var provider = resolveSmtpProvider(settings);
    setSelectedProvider(provider, false);

    var preset = SMTP_PRESETS[provider] || SMTP_PRESETS.outlook;
    var mailtrapPreset = SMTP_PRESETS.mailtrap;
    var server = settings.smtp_server || preset.smtp_server || "";
    var port = settings.smtp_port || preset.smtp_port || 587;
    var enableSsl =
      settings.smtp_enable_ssl !== undefined ? !!settings.smtp_enable_ssl : true;

    if (
      !showMailtrapProvider &&
      provider === "outlook" &&
      (storedProvider === "mailtrap" || server === mailtrapPreset.smtp_server)
    ) {
      server = preset.smtp_server;
      port = preset.smtp_port;
      enableSsl = preset.smtp_enable_ssl;
    }

    if (smtpServerInput) {
      smtpServerInput.value = server;
    }
    if (smtpPortInput) {
      smtpPortInput.value = String(port);
    }
    if (smtpUsernameInput) {
      smtpUsernameInput.value = settings.smtp_username || "";
    }
    if (smtpPasswordInput) {
      smtpPasswordInput.value = "";
    }
    if (smtpEnableSslInput) {
      smtpEnableSslInput.checked = enableSsl;
    }
    if (storePdfsOnServerInput) {
      storePdfsOnServerInput.checked = !!settings.store_pdfs_on_server;
    }
    if (emailFromInput) {
      emailFromInput.value = settings.email_from || "";
    }
    setEmailSubjectCustomText(settings.email_subject || DEFAULT_EMAIL_SUBJECT);
    if (emailBodyInput) {
      emailBodyInput.value = settings.email_body || DEFAULT_EMAIL_BODY;
      collapseEmailBodyTextarea();
    }
    subjectPartsConfig = normalizeSubjectParts(settings.email_subject_parts);
    renderSubjectPartsList();
    setPdfAttachmentCustomText(settings.pdf_attachment_custom_text || "");
    pdfPartsConfig = normalizePdfParts(settings.pdf_attachment_name_parts);
    renderPdfPartsList();

    updateEmailSubjectPreview();
    lastAppliedProvider = provider;
    updateProviderSlider();
    updateEmailConfigStatus();
  }

  function updateEmailSubjectPreview() {
    if (!emailSubjectPreview) {
      return;
    }
    var assembled = assembleEmailSubjectPreview();
    emailSubjectPreview.textContent = assembled
      ? "Preview: " + assembled
      : "Preview: (empty)";
  }

  function validateEmailSettings() {
    var fromAddress = emailFromInput ? emailFromInput.value.trim() : "";
    if (fromAddress && (!EMAIL_RE.test(fromAddress) || fromAddress.length > 254)) {
      return { ok: false, error: "Invalid from address" };
    }

    var emailSubject = getEmailSubjectCustomText().trim();
    var customEnabled = isCustomSubjectPartEnabled();
    if (customEnabled) {
      if (!emailSubject) {
        return {
          ok: false,
          error: "Custom subject text is required when Custom text is enabled",
        };
      }
      if (emailSubject.length > 200) {
        return { ok: false, error: "Custom subject text is too long" };
      }
    } else if (emailSubject.length > 200) {
      return { ok: false, error: "Custom subject text is too long" };
    }

    var emailBody = emailBodyInput ? emailBodyInput.value : "";
    if (emailBody.length > EMAIL_BODY_MAX_LENGTH) {
      return { ok: false, error: "Custom email body is too long" };
    }

    var anyEnabled = subjectPartsConfig.some(function (part) {
      return part.enabled;
    });
    if (!anyEnabled) {
      return {
        ok: false,
        error: "At least one email subject part must be enabled",
      };
    }

    var pdfCustomText = getPdfAttachmentCustomText().trim();
    var pdfCustomEnabled = isCustomPdfPartEnabled();
    if (pdfCustomEnabled) {
      if (!pdfCustomText) {
        return {
          ok: false,
          error: "PDF custom text is required when Custom text is enabled",
        };
      }
      if (pdfCustomText.length > 200) {
        return { ok: false, error: "PDF custom text is too long" };
      }
    } else if (pdfCustomText.length > 200) {
      return { ok: false, error: "PDF custom text is too long" };
    }

    var anyPdfEnabled = pdfPartsConfig.some(function (part) {
      return part.enabled;
    });
    if (!anyPdfEnabled) {
      return {
        ok: false,
        error: "At least one PDF attachment name part must be enabled",
      };
    }

    if (smtpPortInput && smtpPortInput.value.trim()) {
      var portValue = parseInt(smtpPortInput.value, 10);
      if (!portValue || portValue < 1 || portValue > 65535) {
        return { ok: false, error: "Invalid SMTP port" };
      }
    }

    if (getSelectedProvider() !== savedSmtpProvider) {
      var smtpPassword = smtpPasswordInput ? smtpPasswordInput.value : "";
      if (!smtpPassword) {
        return {
          ok: false,
          error: "SMTP password is required when changing email provider",
        };
      }
    }

    return { ok: true };
  }

  function collectEmailSettingsPayload() {
    var payload = {
      smtp_provider: getSelectedProvider(),
      smtp_server: smtpServerInput ? smtpServerInput.value.trim() : "",
      smtp_port: smtpPortInput ? parseInt(smtpPortInput.value, 10) : 587,
      smtp_username: smtpUsernameInput ? smtpUsernameInput.value.trim() : "",
      smtp_enable_ssl: !!(smtpEnableSslInput && smtpEnableSslInput.checked),
      store_pdfs_on_server: !!(storePdfsOnServerInput && storePdfsOnServerInput.checked),
      email_from: emailFromInput ? emailFromInput.value.trim() : "",
      email_subject: getEmailSubjectCustomText().trim() || DEFAULT_EMAIL_SUBJECT,
      email_body: emailBodyInput ? emailBodyInput.value : "",
      email_subject_parts: subjectPartsConfig.map(function (part) {
        return { id: part.id, enabled: part.enabled };
      }),
      pdf_attachment_name_parts: pdfPartsConfig.map(function (part) {
        return { id: part.id, enabled: part.enabled };
      }),
      pdf_attachment_custom_text: getPdfAttachmentCustomText().trim(),
    };

    if (smtpPasswordInput && smtpPasswordInput.value) {
      payload.smtp_password = smtpPasswordInput.value;
    }

    return payload;
  }

  function isOtpConfigComplete() {
    var apiUrl = smsApiUrlInput ? smsApiUrlInput.value.trim() : "";
    if (!apiUrl) {
      return false;
    }

    var userId = smsUserIdInput ? smsUserIdInput.value.trim() : "";
    var header = smsHeaderInput ? smsHeaderInput.value.trim() : "";
    var password = smsPasswordInput ? smsPasswordInput.value : "";
    return !!(userId && header && (password || smsPasswordSet));
  }

  function updateOtpConfigStatus() {
    if (!otpConfigStatus) {
      return;
    }

    var configured = isOtpConfigComplete();
    var label = otpConfigStatus.querySelector(
      ".portal-settings__email-status-label"
    );

    otpConfigStatus.classList.toggle(
      "portal-settings__email-status--ready",
      configured
    );
    otpConfigStatus.classList.toggle(
      "portal-settings__email-status--incomplete",
      !configured
    );

    if (label) {
      label.textContent = configured ? "Ready To Send" : "Not Configured";
    }

    if (btnSendTestSms) {
      btnSendTestSms.disabled = !configured;
    }
  }

  function clearTestSmsError() {
    if (!testSmsError) {
      return;
    }
    testSmsError.textContent = "";
    testSmsError.hidden = true;
  }

  function setTestSmsError(message) {
    if (!testSmsError) {
      return;
    }
    testSmsError.textContent = message || "";
    testSmsError.hidden = !message;
  }

  function openTestSmsModal() {
    if (!testSmsModal || testSmsSending) {
      return;
    }

    clearTestSmsError();

    if (testSmsMessageInput && !testSmsMessageInput.value.trim()) {
      testSmsMessageInput.value = DEFAULT_TEST_SMS_MESSAGE;
    }

    if (testSmsPhoneWrap && window.PhoneInput) {
      PhoneInput.init(testSmsPhoneWrap);
    }

    testSmsModal.hidden = false;
    document.body.classList.add("ticket-modal-open");

    var phoneInput =
      testSmsPhoneWrap && window.PhoneInput
        ? PhoneInput.getInput(testSmsPhoneWrap)
        : null;
    if (phoneInput) {
      phoneInput.focus();
    }
  }

  function closeTestSmsModal() {
    if (!testSmsModal || testSmsSending) {
      return;
    }

    testSmsModal.hidden = true;
    document.body.classList.remove("ticket-modal-open");
    clearTestSmsError();

    if (btnSendTestSms) {
      btnSendTestSms.focus();
    }
  }

  function sendTestSms() {
    if (testSmsSending) {
      return;
    }

    clearTestSmsError();

    var phoneNumber =
      testSmsPhoneWrap && window.PhoneInput
        ? PhoneInput.getFullNumber(testSmsPhoneWrap)
        : "";
    if (!phoneNumber) {
      setTestSmsError("Phone number is required");
      var phoneInput =
        testSmsPhoneWrap && window.PhoneInput
          ? PhoneInput.getInput(testSmsPhoneWrap)
          : null;
      if (phoneInput) {
        phoneInput.focus();
      }
      return;
    }

    var message = testSmsMessageInput ? testSmsMessageInput.value.trim() : "";
    if (!message) {
      setTestSmsError("Message is required");
      if (testSmsMessageInput) {
        testSmsMessageInput.focus();
      }
      return;
    }

    var payload = {
      phone_number: phoneNumber,
      message: message,
    };

    testSmsSending = true;
    if (btnConfirmTestSms) {
      btnConfirmTestSms.disabled = true;
      btnConfirmTestSms.textContent = "Sending…";
    }

    api("/api/admin/portal-settings/test-sms", {
      method: "POST",
      body: JSON.stringify(payload),
    })
      .then(function (result) {
        if (!result.ok) {
          setTestSmsError(
            (result.data && result.data.error) || "Unable to send test SMS"
          );
          return;
        }

        testSmsSending = false;
        closeTestSmsModal();
        if (window.AdminConfirm) {
          AdminConfirm.showSuccess({
            title: "Test SMS sent",
            message: "The test message was sent successfully.",
            okLabel: "OK",
          });
        }
      })
      .catch(function () {
        setTestSmsError("Unable to send test SMS");
      })
      .finally(function () {
        testSmsSending = false;
        if (btnConfirmTestSms) {
          btnConfirmTestSms.disabled = false;
          btnConfirmTestSms.textContent = "Send";
        }
      });
  }

  function clearTestEmailError() {
    if (!testEmailError) {
      return;
    }
    testEmailError.textContent = "";
    testEmailError.hidden = true;
  }

  function setTestEmailError(message) {
    if (!testEmailError) {
      return;
    }
    testEmailError.textContent = message || "";
    testEmailError.hidden = !message;
  }

  function openTestEmailModal() {
    if (!testEmailModal || testEmailSending) {
      return;
    }

    clearTestEmailError();

    if (testEmailSubjectInput && !testEmailSubjectInput.value.trim()) {
      testEmailSubjectInput.value = DEFAULT_TEST_EMAIL_SUBJECT;
    }
    if (testEmailBodyInput && !testEmailBodyInput.value.trim()) {
      testEmailBodyInput.value = DEFAULT_EMAIL_BODY;
    }

    testEmailModal.hidden = false;
    document.body.classList.add("ticket-modal-open");

    if (testEmailRecipientInput) {
      testEmailRecipientInput.focus();
    }
  }

  function closeTestEmailModal() {
    if (!testEmailModal || testEmailSending) {
      return;
    }

    testEmailModal.hidden = true;
    document.body.classList.remove("ticket-modal-open");
    clearTestEmailError();

    if (btnSendTestEmail) {
      btnSendTestEmail.focus();
    }
  }

  function sendTestEmail() {
    if (testEmailSending) {
      return;
    }

    clearTestEmailError();

    var recipient = testEmailRecipientInput
      ? testEmailRecipientInput.value.trim()
      : "";
    if (!recipient) {
      setTestEmailError("Recipient email is required");
      if (testEmailRecipientInput) {
        testEmailRecipientInput.focus();
      }
      return;
    }
    if (!EMAIL_RE.test(recipient) || recipient.length > 254) {
      setTestEmailError("Invalid recipient email address");
      if (testEmailRecipientInput) {
        testEmailRecipientInput.focus();
      }
      return;
    }

    var subject = testEmailSubjectInput ? testEmailSubjectInput.value.trim() : "";
    if (!subject) {
      setTestEmailError("Subject is required");
      if (testEmailSubjectInput) {
        testEmailSubjectInput.focus();
      }
      return;
    }

    var body = testEmailBodyInput ? testEmailBodyInput.value : "";
    if (!body.trim()) {
      setTestEmailError("Body is required");
      if (testEmailBodyInput) {
        testEmailBodyInput.focus();
      }
      return;
    }

    if (getSelectedProvider() !== savedSmtpProvider) {
      var testPassword = smtpPasswordInput ? smtpPasswordInput.value : "";
      if (!testPassword) {
        setTestEmailError(
          "SMTP password is required when changing email provider"
        );
        if (smtpPasswordInput) {
          smtpPasswordInput.focus();
        }
        return;
      }
    }

    var payload = collectEmailSettingsPayload();
    payload.recipient_email = recipient;
    payload.subject = subject;
    payload.body = body;

    testEmailSending = true;
    if (btnConfirmTestEmail) {
      btnConfirmTestEmail.disabled = true;
      btnConfirmTestEmail.textContent = "Sending…";
    }

    api("/api/admin/portal-settings/test-email", {
      method: "POST",
      body: JSON.stringify(payload),
    })
      .then(function (result) {
        if (!result.ok) {
          setTestEmailError(
            (result.data && result.data.error) || "Unable to send test email"
          );
          return;
        }

        testEmailSending = false;
        closeTestEmailModal();
        if (window.AdminConfirm) {
          AdminConfirm.showSuccess({
            title: "Test email sent",
            message: "The test email was sent successfully.",
            okLabel: "OK",
          });
        }
      })
      .catch(function () {
        setTestEmailError("Unable to send test email");
      })
      .finally(function () {
        testEmailSending = false;
        if (btnConfirmTestEmail) {
          btnConfirmTestEmail.disabled = false;
          btnConfirmTestEmail.textContent = "Send";
        }
      });
  }

  function applyOtpSettings(settings) {
    settings = settings || {};

    smsPasswordSet = !!settings.sms_password_set;

    if (smsApiUrlInput) {
      smsApiUrlInput.value = settings.sms_api_url || "";
    }
    if (smsUserIdInput) {
      smsUserIdInput.value = settings.sms_user_id || "";
    }
    if (smsPasswordInput) {
      smsPasswordInput.value = "";
    }
    if (smsHeaderInput) {
      smsHeaderInput.value = settings.sms_header || "";
    }
    if (otpTtlSecondsInput) {
      otpTtlSecondsInput.value = settings.otp_ttl_seconds || 60;
    }
    if (otpCooldownSecondsInput) {
      otpCooldownSecondsInput.value = settings.otp_cooldown_seconds || 60;
    }
    if (otpLengthInput) {
      otpLengthInput.value = settings.otp_length || 4;
    }
    if (smsAlertThresholdInput) {
      smsAlertThresholdInput.value = settings.sms_alert_failure_threshold || 3;
    }
    if (smsAlertCooldownInput) {
      smsAlertCooldownInput.value = settings.sms_alert_cooldown_minutes || 5;
    }

    renderEmailRows(
      smsAlertEmailList,
      settings.sms_alert_emails || []
    );

    updateOtpConfigStatus();
  }

  function validateOtpSettings() {
    var apiUrl = smsApiUrlInput ? smsApiUrlInput.value.trim() : "";
    if (apiUrl && apiUrl.length > 500) {
      return { ok: false, error: "SMS API URL is too long" };
    }

    var userId = smsUserIdInput ? smsUserIdInput.value.trim() : "";
    var header = smsHeaderInput ? smsHeaderInput.value.trim() : "";
    if (apiUrl && (!userId || !header) && !(smsPasswordSet || (smsPasswordInput && smsPasswordInput.value))) {
      return {
        ok: false,
        error: "iSmart requires API URL, User ID, sender header, and password",
      };
    }

    if (otpTtlSecondsInput) {
      var ttl = parseInt(otpTtlSecondsInput.value, 10);
      if (isNaN(ttl) || ttl < 15 || ttl > 300) {
        return {
          ok: false,
          error: "OTP expiry must be between 15 and 300 seconds",
        };
      }
    }

    if (otpCooldownSecondsInput) {
      var cooldown = parseInt(otpCooldownSecondsInput.value, 10);
      if (isNaN(cooldown) || cooldown < 15 || cooldown > 300) {
        return {
          ok: false,
          error: "OTP resend cooldown must be between 15 and 300 seconds",
        };
      }
    }

    if (otpLengthInput) {
      var length = parseInt(otpLengthInput.value, 10);
      if (isNaN(length) || length < 4 || length > 8) {
        return {
          ok: false,
          error: "OTP length must be between 4 and 8 digits",
        };
      }
    }

    if (smsAlertThresholdInput) {
      var threshold = parseInt(smsAlertThresholdInput.value, 10);
      if (isNaN(threshold) || threshold < 1 || threshold > 10) {
        return {
          ok: false,
          error: "Alert threshold must be between 1 and 10 failures",
        };
      }
    }

    if (smsAlertCooldownInput) {
      var alertCooldown = parseInt(smsAlertCooldownInput.value, 10);
      if (isNaN(alertCooldown) || alertCooldown < 1 || alertCooldown > 120) {
        return {
          ok: false,
          error: "Alert cooldown must be between 1 and 120 minutes",
        };
      }
    }

    return { ok: true };
  }

  function collectOtpSettingsPayload() {
    var payload = {
      sms_provider: "ismart",
      sms_api_url: smsApiUrlInput ? smsApiUrlInput.value.trim() : "",
      sms_user_id: smsUserIdInput ? smsUserIdInput.value.trim() : "",
      sms_header: smsHeaderInput ? smsHeaderInput.value.trim() : "",
      sms_lang: 0,
      otp_ttl_seconds: otpTtlSecondsInput
        ? parseInt(otpTtlSecondsInput.value, 10) || 60
        : 60,
      otp_cooldown_seconds: otpCooldownSecondsInput
        ? parseInt(otpCooldownSecondsInput.value, 10) || 60
        : 60,
      otp_length: otpLengthInput
        ? parseInt(otpLengthInput.value, 10) || 4
        : 4,
      sms_alert_emails: getSmsAlertRecipients(),
      sms_alert_failure_threshold: smsAlertThresholdInput
        ? parseInt(smsAlertThresholdInput.value, 10) || 3
        : 3,
      sms_alert_cooldown_minutes: smsAlertCooldownInput
        ? parseInt(smsAlertCooldownInput.value, 10) || 5
        : 5,
    };

    if (smsPasswordInput && smsPasswordInput.value) {
      payload.sms_password = smsPasswordInput.value;
    }

    return payload;
  }

  function getFormSnapshot() {
    return {
      branding: {
        company_name: companyNameInput ? companyNameInput.value.trim() : "",
        company_tagline: companyTaglineInput ? companyTaglineInput.value.trim() : "",
        header: headerGradient.getSnapshot(),
        upload: uploadGradient.getSnapshot(),
        has_pending_logo: !!pendingLogoFile,
      },
      email: Object.assign(
        { document_emails: getCommittedRecipients() },
        collectEmailSettingsPayload()
      ),
      otp: collectOtpSettingsPayload(),
    };
  }

  function captureSavedSnapshot() {
    savedFormSnapshot = JSON.stringify(getFormSnapshot());
  }

  function hasUnsavedChanges() {
    if (getCurrentTabName() === "roles") {
      return rolesDirty;
    }
    if (!settingsLoaded) {
      return false;
    }
    return JSON.stringify(getFormSnapshot()) !== savedFormSnapshot;
  }

  function confirmSaveChanges(message) {
    if (!hasUnsavedChanges()) {
      return Promise.resolve(true);
    }
    var saveFn =
      getCurrentTabName() === "roles"
        ? function () {
            return saveRolesIfNeeded({ silent: true });
          }
        : function () {
            return saveAllSettings({ silent: true });
          };
    if (!window.AdminConfirm) {
      if (!window.confirm(message || "You have unsaved changes. Save before continuing?")) {
        return Promise.resolve(false);
      }
      return saveFn();
    }
    return window.AdminConfirm.showConfirm({
      title: "Unsaved Changes",
      message: message || "You have unsaved changes. Save before continuing?",
      confirmLabel: "Save",
      leaveLabel: "Leave",
    }).then(function (outcome) {
      if (outcome === "left") {
        return true;
      }
      if (outcome !== "confirmed") {
        return false;
      }
      if (window.AdminConfirm.showProcessing) {
        window.AdminConfirm.showProcessing({
          title: "Saving",
          message: "Saving settings…",
        });
      }
      return saveFn().then(function (saved) {
        if (window.AdminConfirm.hideProcessing) {
          window.AdminConfirm.hideProcessing();
        }
        return saved;
      });
    });
  }

  function normalizePath(path) {
    if (!path) {
      return "/";
    }
    var p = path.split("?")[0].split("#")[0];
    if (p.endsWith("/index.html")) {
      p = p.slice(0, -"/index.html".length) || "/";
    }
    if (p.length > 1 && p.endsWith("/")) {
      p = p.slice(0, -1);
    }
    return p;
  }

  function getCurrentTabName() {
    if (tabBranding && tabBranding.classList.contains("is-current")) {
      return "branding";
    }
    if (tabEmail && tabEmail.classList.contains("is-current")) {
      return "email";
    }
    if (tabRoles && tabRoles.classList.contains("is-current")) {
      return "roles";
    }
    return "otp";
  }

  function switchTabIfAllowed(tabName) {
    if (tabName === getCurrentTabName()) {
      return;
    }
    if (!hasUnsavedChanges()) {
      setActiveTab(tabName);
      return;
    }
    confirmSaveChanges(
      "You have unsaved changes. Save before switching tabs?"
    ).then(function (saved) {
      if (saved) {
        setActiveTab(tabName);
      }
    });
  }

  function confirmLeavePage(href) {
    if (!hasUnsavedChanges()) {
      window.location.href = href;
      return;
    }
    confirmSaveChanges(
      "You have unsaved changes. Save before leaving?"
    ).then(function (saved) {
      if (saved) {
        window.location.href = href;
      }
    });
  }

  function performLogout() {
    api("/api/logout", { method: "POST", body: "{}" }).finally(function () {
      window.location.href = "/admin/login/";
    });
  }

  function getEmailRows(list) {
    if (!list) {
      return [];
    }
    return Array.prototype.slice.call(
      list.querySelectorAll(".portal-settings__email-row")
    );
  }

  function getEmailRowInput(row) {
    return row ? row.querySelector("input[type='email']") : null;
  }

  function countFilledEmailRows(list) {
    return getEmailRows(list).filter(function (row) {
      var input = getEmailRowInput(row);
      return input && input.value.trim();
    }).length;
  }

  function focusNextEmailInput(currentRow, list) {
    var input = getEmailRowInput(currentRow);
    var rows = getEmailRows(list);
    var index = rows.indexOf(currentRow);
    if (index >= 0 && index < rows.length - 1) {
      var nextInput = getEmailRowInput(rows[index + 1]);
      if (nextInput) {
        nextInput.focus();
        return;
      }
    }

    if (!input || !input.value.trim()) {
      return;
    }

    if (countFilledEmailRows(list) < MAX_BILL_EMAILS) {
      addEmailRow(list, "", true);
    }
  }

  function addEmailRow(list, value, focusInput) {
    if (!list) {
      return;
    }

    var row = document.createElement("div");
    row.className = "portal-settings__email-row";

    var input = document.createElement("input");
    input.className = "form-control";
    input.type = "email";
    input.placeholder = "name@example.com";
    input.autocomplete = "email";
    input.value = value || "";
    input.maxLength = 254;

    input.addEventListener("input", function () {
      updateEmailConfigStatus();
    });

    input.addEventListener("keydown", function (e) {
      if (e.key === "Enter") {
        e.preventDefault();
        focusNextEmailInput(row, list);
      }
    });

    var removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "portal-settings__email-remove";
    removeBtn.setAttribute("aria-label", "Remove Recipient");
    removeBtn.textContent = "\u00d7";

    removeBtn.addEventListener("click", function () {
      var rows = getEmailRows(list);
      if (rows.length <= 1) {
        input.value = "";
      } else {
        row.remove();
      }
      updateEmailConfigStatus();
    });

    row.appendChild(input);
    row.appendChild(removeBtn);
    list.appendChild(row);

    if (focusInput) {
      input.focus();
    }
  }

  function renderEmailRows(list, emails) {
    if (!list) {
      return;
    }

    list.innerHTML = "";
    emails.forEach(function (email) {
      addEmailRow(list, email, false);
    });

    if (emails.length === 0) {
      addEmailRow(list, "", false);
    }
  }

  function createGradientController(options) {
    options = options || {};
    var prefix = options.prefix || "upload";
    var colorField = options.colorField || prefix + "_light_gradient_color";
    var styleField = options.styleField || prefix + "_light_gradient_style";
    var applyToPage = options.applyToPage === true;
    var defaultStyle = options.defaultStyle || "intense";

    var colorInput = document.getElementById(prefix + "-gradient-color");
    var hexInput = document.getElementById(prefix + "-gradient-color-hex");
    var preview = document.getElementById(prefix + "-gradient-preview");
    var btnReset = document.getElementById("btn-reset-" + prefix + "-gradient");
    var styleTrack = document.getElementById(prefix + "-gradient-style-track");
    var styleSlider = document.getElementById(prefix + "-gradient-style-slider");

    var usesDefault = true;
    var style = defaultStyle;
    var savedSettingsColor = null;

    function normalizeControllerGradientStyle(nextStyle) {
      if (nextStyle === true) {
        return "vivid";
      }
      if (nextStyle === false || nextStyle == null || nextStyle === "") {
        return defaultStyle;
      }
      if (window.normalizeGradientStyle) {
        return window.normalizeGradientStyle(nextStyle);
      }
      if (
        nextStyle === "soft" ||
        nextStyle === "vivid" ||
        nextStyle === "intense" ||
        nextStyle === "flat"
      ) {
        return nextStyle;
      }
      return defaultStyle;
    }

    function getEffectiveColor() {
      if (usesDefault) {
        return null;
      }
      var hex = hexInput ? hexInput.value.trim() : "";
      if (!hex && colorInput) {
        hex = colorInput.value;
      }
      if (!hex) {
        return null;
      }
      if (window.parseHexColor) {
        var parsed = window.parseHexColor(hex);
        return parsed ? parsed.hex : null;
      }
      return /^#([0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})$/.test(hex) ? hex.toUpperCase() : null;
    }

    function resolveStyleFromSettings(settings) {
      if (settings && settings[styleField]) {
        return normalizeControllerGradientStyle(settings[styleField]);
      }
      return defaultStyle;
    }

    function updateStyleSlider() {
      updateSliderPosition(
        styleSlider,
        styleTrack,
        ".portal-settings__provider-option.is-current"
      );
    }

    function updateStyleUi(nextStyle) {
      style = normalizeControllerGradientStyle(nextStyle);
      if (styleTrack) {
        styleTrack.querySelectorAll(".portal-settings__provider-option").forEach(function (button) {
          var isCurrent = button.dataset.gradientStyle === style;
          button.classList.toggle("is-current", isCurrent);
          button.setAttribute("aria-pressed", isCurrent ? "true" : "false");
        });
      }
      updateStyleSlider();
    }

    function updatePreviewSwatch(baseHex, nextStyle) {
      if (!preview) {
        return;
      }

      var previewHex = baseHex || DEFAULT_GRADIENT_COLOR;
      if (!window.deriveLightGradientTokens) {
        return;
      }

      var tokens = window.deriveLightGradientTokens(
        previewHex,
        typeof nextStyle === "string" || typeof nextStyle === "boolean"
          ? normalizeControllerGradientStyle(nextStyle)
          : style
      );
      if (!tokens) {
        return;
      }

      preview.style.background =
        "radial-gradient(ellipse 80% 50% at 50% -10%, " +
        tokens.glow +
        ", transparent 55%), " +
        "linear-gradient(165deg, " +
        tokens.bgTop +
        " 0%, " +
        tokens.bgMid +
        " 45%, " +
        tokens.bgBottom +
        " 100%)";
    }

    function syncInputs(baseHex, isDefault, nextStyle) {
      usesDefault = !!isDefault;
      if (typeof nextStyle === "string" || typeof nextStyle === "boolean") {
        style = normalizeControllerGradientStyle(nextStyle);
      }
      var displayHex = DEFAULT_GRADIENT_COLOR;

      if (!isDefault && baseHex && window.parseHexColor) {
        var parsedDisplay = window.parseHexColor(baseHex);
        displayHex = parsedDisplay ? parsedDisplay.hex : DEFAULT_GRADIENT_COLOR;
      } else if (!isDefault && baseHex) {
        displayHex = baseHex.toUpperCase();
      }

      if (colorInput) {
        colorInput.value = displayHex;
      }
      if (hexInput) {
        hexInput.value = isDefault ? "" : displayHex;
      }
      if (btnReset) {
        btnReset.disabled = isDefault;
      }

      updateStyleUi(style);
      updatePreviewSwatch(isDefault ? null : displayHex, style);

      if (applyToPage && window.applyLightGradientColor) {
        window.applyLightGradientColor(isDefault ? null : displayHex, style);
      }
    }

    function apply(color, nextStyle) {
      if (typeof nextStyle === "string" || typeof nextStyle === "boolean") {
        style = normalizeControllerGradientStyle(nextStyle);
      }
      savedSettingsColor = color || null;
      if (color) {
        syncInputs(color, false, style);
        return;
      }
      syncInputs(null, true, style);
    }

    function handleColorChange(rawHex) {
      if (!window.parseHexColor) {
        return false;
      }

      var parsed = window.parseHexColor(rawHex);
      if (!parsed) {
        setStatus("Invalid gradient color", true);
        return false;
      }

      setStatus("");
      syncInputs(parsed.hex, false, style);
      return true;
    }

    function setStyle(nextStyle) {
      var normalized = normalizeControllerGradientStyle(nextStyle);
      if (style === normalized) {
        return;
      }
      updateStyleUi(normalized);
      syncInputs(usesDefault ? null : getEffectiveColor(), usesDefault, style);
    }

    if (colorInput) {
      function onGradientPickerChange() {
        handleColorChange(colorInput.value);
      }
      colorInput.addEventListener("input", onGradientPickerChange);
      colorInput.addEventListener("change", onGradientPickerChange);
    }

    if (hexInput) {
      hexInput.addEventListener("input", function () {
        var input = hexInput;
        var start = input.selectionStart;
        var end = input.selectionEnd;
        var upper = input.value.toUpperCase();
        if (input.value !== upper) {
          input.value = upper;
          input.setSelectionRange(start, end);
        }

        var value = input.value.trim();
        if (!value) {
          return;
        }
        if (value.charAt(0) !== "#") {
          value = "#" + value;
        }
        handleColorChange(value);
      });

      hexInput.addEventListener("blur", function () {
        var value = hexInput.value.trim();
        if (!value) {
          if (!usesDefault) {
            apply(savedSettingsColor, style);
          }
          return;
        }
        if (value.charAt(0) !== "#") {
          value = "#" + value;
        }
        handleColorChange(value);
      });
    }

    if (btnReset) {
      btnReset.addEventListener("click", function () {
        setStatus("");
        apply(null, style);
      });
    }

    if (styleTrack) {
      styleTrack.querySelectorAll(".portal-settings__provider-option").forEach(function (button) {
        button.addEventListener("click", function () {
          var next = button.dataset.gradientStyle;
          if (!next) {
            return;
          }
          setStyle(next);
        });
      });
    }

    return {
      apply: apply,
      applyFromSettings: function (settings) {
        apply(settings[colorField] || null, resolveStyleFromSettings(settings));
      },
      getSnapshot: function () {
        return {
          uses_default: usesDefault,
          color: getEffectiveColor(),
          style: style,
        };
      },
      getPayload: function () {
        var payload = {};
        payload[colorField] = getEffectiveColor();
        payload[styleField] = style;
        return payload;
      },
      validate: function () {
        if (!usesDefault && !getEffectiveColor()) {
          return { ok: false, focusEl: hexInput };
        }
        return { ok: true };
      },
      updateStyleSlider: updateStyleSlider,
    };
  }

  var headerGradient = createGradientController({
    prefix: "header",
    colorField: "header_light_gradient_color",
    styleField: "header_light_gradient_style",
    applyToPage: false,
    defaultStyle: "flat",
  });

  // The Supervisor Body Gradient also colours the admin pages (the admin background), so its preview applies to this page.
  var uploadGradient = createGradientController({
    prefix: "upload",
    colorField: "upload_light_gradient_color",
    styleField: "upload_light_gradient_style",
    applyToPage: true,
    defaultStyle: "soft",
  });

  function applySettings(settings) {
    currentSettings = settings;
    companyNameInput.value = settings.company_name || "";
    if (companyTaglineInput) {
      companyTaglineInput.value = settings.company_tagline || "";
    }
    logoPreview.src = resolveLogoSrc(settings.logo_path);
    logoPreview.alt = settings.company_name || "Logo preview";
    logoPreview.hidden = false;
    renderEmailRows(billEmailList, settings.document_emails || []);
    headerGradient.applyFromSettings(settings);
    uploadGradient.applyFromSettings(settings);
    applyEmailSettings(settings);
    applyOtpSettings(settings);
    captureSavedSnapshot();
  }

  function validateEmailRows(list) {
    if (!list) {
      return { ok: true, emails: [] };
    }

    var inputs = list.querySelectorAll(
      ".portal-settings__email-row input[type='email']"
    );
    var emails = [];
    var seen = {};

    for (var i = 0; i < inputs.length; i++) {
      var input = inputs[i];
      var email = input.value.trim();
      if (!email) {
        continue;
      }
      if (!EMAIL_RE.test(email) || email.length > 254) {
        return { ok: false, error: "Invalid email address: " + email };
      }
      var key = email.toLowerCase();
      if (seen[key]) {
        return { ok: false, error: "Duplicate email address: " + email };
      }
      seen[key] = true;
      emails.push(email);
    }

    if (emails.length > MAX_BILL_EMAILS) {
      return {
        ok: false,
        error: "At most " + MAX_BILL_EMAILS + " recipients allowed",
      };
    }

    return { ok: true, emails: emails };
  }

  function validateBillSubmissionEmails() {
    return validateEmailRows(billEmailList);
  }

  function validateSmsAlertEmails() {
    return validateEmailRows(smsAlertEmailList);
  }

  // Cancel and Save on Branding, Email and OTP fade until something differs from the saved settings.
  var brandingSnapshot = null;

  function brandingState() {
    if (!form) return "";
    var values = [];
    form.querySelectorAll("input, select, textarea").forEach(function (el) {
      if (el.type === "file" || el.type === "button" || el.type === "submit") return;
      values.push(el.type === "checkbox" || el.type === "radio" ? el.checked : el.value);
    });
    var styles = [];
    form.querySelectorAll("button.is-current, button[aria-pressed='true']").forEach(function (b) {
      styles.push(b.textContent.trim() + "|" + (b.closest("[role=group]") ? b.closest("[role=group]").getAttribute("aria-label") : ""));
    });
    return JSON.stringify([values, styles]);
  }

  function updateBrandingDirty() {
    if (!form || brandingSnapshot === null) return;
    var dirty = brandingState() !== brandingSnapshot;
    document.querySelectorAll("#ps-action-bar .ps-cancel-btn, #ps-action-bar .portal-settings__save-btn").forEach(function (btn) {
      btn.classList.toggle("is-clean", !dirty);
    });
    var changes = document.getElementById("ps-chip-changes");
    if (changes) {
      changes.textContent = dirty ? "Unsaved changes" : "No changes";
      changes.classList.toggle("ps-chip--dirty", dirty);
    }
    syncActionBar();
  }

  // Keep the bar in step when a status changes after a save or a reload, ignoring its own style changes.
  function watchActionBarStatus() {
    var main = document.querySelector(".as-main");
    var bar = document.getElementById("ps-action-bar");
    if (!main || !bar || !window.MutationObserver) return;
    new MutationObserver(function (records) {
      var relevant = records.some(function (r) { return !bar.contains(r.target); });
      if (relevant) syncActionBar();
    }).observe(main, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["class", "hidden"] });
    window.addEventListener("resize", syncActionBar);
  }

  // Shows the bar on OTP, Email and Branding, and mirrors the open tab's configured status on its far left.
  function syncActionBar() {
    var bar = document.getElementById("ps-action-bar");
    if (!bar) return;
    var activePanel = document.querySelector(".portal-settings__panel:not([hidden])");
    var tabName = activePanel ? activePanel.id.replace("ps-panel-", "") : "";
    var show = tabName === "otp" || tabName === "email" || tabName === "branding";
    bar.hidden = !show;
    var main = document.querySelector(".as-main");
    var rolesBar = document.getElementById("ps-roles-bar");
    var rolesShown = tabName === "roles";
    if (main && (show || rolesShown)) {
      var left = main.getBoundingClientRect().left + "px";
      bar.style.left = left;
      if (rolesBar) rolesBar.style.left = left;
    }
    document.body.classList.toggle("ps-has-action-bar", show || rolesShown);
    var config = document.getElementById("ps-chip-config");
    if (config) {
      var pill = activePanel && activePanel.querySelector(".portal-settings__email-status");
      if (pill) {
        var configured = pill.classList.contains("portal-settings__email-status--ready");
        var label = pill.querySelector(".portal-settings__email-status-label");
        config.hidden = false;
        config.textContent = label ? label.textContent.trim() : configured ? "Configured" : "Not Configured";
        config.classList.toggle("ps-chip--configured", configured);
        config.classList.toggle("ps-chip--not-configured", !configured);
      } else {
        config.hidden = true;
      }
    }
  }

  function loadSettings() {
    return api("/api/admin/portal-settings")
      .then(function (result) {
        if (!result.ok) {
          setStatus(
            (result.data && result.data.error) || "Unable to load settings",
            true
          );
          return;
        }
        currentUiFlags = result.data.ui;
        applyUiFlags(currentUiFlags);
        applySettings(result.data.settings);
        settingsLoaded = true;
        applyUiFlags(currentUiFlags);
        brandingSnapshot = brandingState();
        updateBrandingDirty();
        requestAnimationFrame(function () {
          headerGradient.updateStyleSlider();
          uploadGradient.updateStyleSlider();
        });
      })
      .catch(function () {
        setStatus("Unable to load settings", true);
      });
  }

  function uploadLogo(file) {
    var formData = new FormData();
    formData.append("logo", file);
    return api("/api/admin/portal-settings/logo", {
      method: "POST",
      body: formData,
    });
  }

  function resetLogoPickerUi() {
    pendingLogoFile = null;
    if (logoFileInput) {
      logoFileInput.value = "";
    }
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
      previewObjectUrl = null;
    }
    if (logoFilename) {
      logoFilename.textContent = "";
      logoFilename.hidden = true;
    }
    if (logoZone) {
      logoZone.classList.remove("has-file");
    }
  }

  function updateLogoPickerUi(file) {
    if (!file) {
      resetLogoPickerUi();
      return;
    }

    pendingLogoFile = file;
    if (logoFilename) {
      logoFilename.textContent = "Selected file: " + file.name;
      logoFilename.hidden = false;
    }
    if (logoZone) {
      logoZone.classList.add("has-file");
    }
    if (previewObjectUrl) {
      URL.revokeObjectURL(previewObjectUrl);
    }
    previewObjectUrl = URL.createObjectURL(file);
    logoPreview.src = previewObjectUrl;
    logoPreview.hidden = false;
  }

  function handleLogoFile(file) {
    if (!file) {
      updateLogoPickerUi(null);
      return;
    }

    var allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    if (allowedTypes.indexOf(file.type) === -1) {
      setStatus("Unsupported file type. Use JPG, PNG, or WebP", true);
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setStatus("File size exceeds 2 MB", true);
      return;
    }

    setStatus("");
    updateLogoPickerUi(file);
  }

  function assignLogoFile(file) {
    if (!logoFileInput || !file) {
      return;
    }
    var dataTransfer = new DataTransfer();
    dataTransfer.items.add(file);
    logoFileInput.files = dataTransfer.files;
    handleLogoFile(file);
  }

  function saveSettings(billSubmissionEmails) {
    return api("/api/admin/portal-settings", {
      method: "PUT",
      body: JSON.stringify(
        Object.assign(
          collectEmailSettingsPayload(),
          collectOtpSettingsPayload(),
          {
            company_name: companyNameInput.value.trim(),
            company_tagline: companyTaglineInput ? companyTaglineInput.value.trim() : "",
            document_emails: billSubmissionEmails,
          },
          headerGradient.getPayload(),
          uploadGradient.getPayload()
        )
      ),
    });
  }

  function applySavedResults(results, options) {
    options = options || {};
    var failed = results.find(function (result) {
      return !result.ok;
    });
    if (failed) {
      setStatus(
        (failed.data && failed.data.error) || "Unable to save settings",
        true
      );
      return Promise.resolve(false);
    }

    var settingsResult = results[0];
    if (settingsResult.data && settingsResult.data.settings) {
      var settings = settingsResult.data.settings;
      var logoResult = results.length > 1 ? results[results.length - 1] : null;
      if (
        logoResult &&
        logoResult.ok &&
        logoResult.data &&
        logoResult.data.settings &&
        logoResult.data.settings.logo_path
      ) {
        settings = Object.assign({}, settings, {
          logo_path: logoResult.data.settings.logo_path,
        });
      }
      applySettings(settings);
    }

    applyUiFlags(currentUiFlags);

    resetLogoPickerUi();

    if (window.applyPortalBranding) {
      window.applyPortalBranding(currentSettings);
    }

    setStatus("");

    if (!options.silent) {
      if (window.AdminConfirm) {
        return window.AdminConfirm.showSuccess({
          title: "Settings Saved",
          message: "App Configuration was updated successfully.",
        }).then(function () {
          return true;
        });
      }

      setStatus("Settings Saved successfully");
    }

    return Promise.resolve(true);
  }

  function saveAllSettings(options) {
    options = options || {};
    setStatus("");

    var emailValidation = validateBillSubmissionEmails();
    if (!emailValidation.ok) {
      setStatus(emailValidation.error, true);
      return Promise.resolve(false);
    }

    var headerValidation = headerGradient.validate();
    if (!headerValidation.ok) {
      setStatus("Invalid supervisor header gradient color", true);
      if (headerValidation.focusEl) {
        headerValidation.focusEl.focus();
      }
      return Promise.resolve(false);
    }

    var uploadValidation = uploadGradient.validate();
    if (!uploadValidation.ok) {
      setStatus("Invalid supervisor body gradient color", true);
      if (uploadValidation.focusEl) {
        uploadValidation.focusEl.focus();
      }
      return Promise.resolve(false);
    }

    var emailValidationResult = validateEmailSettings();
    if (!emailValidationResult.ok) {
      setStatus(emailValidationResult.error, true);
      setActiveTab("email");
      return Promise.resolve(false);
    }

    var otpValidationResult = validateOtpSettings();
    if (!otpValidationResult.ok) {
      setStatus(otpValidationResult.error, true);
      setActiveTab("otp");
      return Promise.resolve(false);
    }

    var smsAlertValidation = validateSmsAlertEmails();
    if (!smsAlertValidation.ok) {
      setStatus(smsAlertValidation.error, true);
      setActiveTab("otp");
      return Promise.resolve(false);
    }

    setSaveButtonsDisabled(true);

    var saveChain = saveSettings(emailValidation.emails).then(function (saveResult) {
      if (!saveResult.ok || !pendingLogoFile) {
        return [saveResult];
      }
      return uploadLogo(pendingLogoFile).then(function (logoResult) {
        return [saveResult, logoResult];
      });
    });

    return saveChain
      .then(function (results) {
        return applySavedResults(results, { silent: !!options.silent });
      })
      .catch(function () {
        setStatus("Unable to save settings", true);
        return false;
      })
      .finally(function () {
        setSaveButtonsDisabled(false);
      });
  }

  if (logoFileInput) {
    logoFileInput.addEventListener("change", function () {
      var file = logoFileInput.files && logoFileInput.files[0];
      handleLogoFile(file || null);
    });
  }

  if (logoZone) {
    logoZone.addEventListener("dragover", function (e) {
      e.preventDefault();
      logoZone.classList.add("is-dragover");
    });

    logoZone.addEventListener("dragleave", function (e) {
      if (!logoZone.contains(e.relatedTarget)) {
        logoZone.classList.remove("is-dragover");
      }
    });

    logoZone.addEventListener("drop", function (e) {
      e.preventDefault();
      logoZone.classList.remove("is-dragover");
      var file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) {
        assignLogoFile(file);
      }
    });
  }

  if (tabBranding) {
    tabBranding.addEventListener("click", function () {
      switchTabIfAllowed("branding");
    });
  }

  if (tabEmail) {
    tabEmail.addEventListener("click", function () {
      switchTabIfAllowed("email");
    });
  }

  if (tabOtp) {
    tabOtp.addEventListener("click", function () {
      switchTabIfAllowed("otp");
    });
  }

  if (tabRoles) {
    tabRoles.addEventListener("click", function () {
      switchTabIfAllowed("roles");
    });
  }

  if (rolesListEl) {
    rolesListEl.addEventListener("click", function (e) {
      var button = e.target.closest("[data-role-slug]");
      if (!button) return;
      selectRole(button.getAttribute("data-role-slug"));
    });
  }

  [roleDisplayNameInput, roleCanHavePlatformInput].forEach(function (input) {
    if (!input) return;
    input.addEventListener("input", markRolesDirty);
    input.addEventListener("change", markRolesDirty);
  });

  if (roleLoginMethodTrack) {
    roleLoginMethodTrack
      .querySelectorAll(".portal-settings__provider-option")
      .forEach(function (button) {
        button.addEventListener("click", function () {
          if (button.disabled) return;
          var method = button.dataset.loginMethod;
          if (!method || method === getRoleLoginMethod()) return;
          setRoleLoginMethod(method);
          markRolesDirty();
        });
      });
  }

  if (rolesMatrix) {
    rolesMatrix.addEventListener("change", function (e) {
      if (e.target && e.target.matches("input[type='checkbox']")) {
        markRolesDirty();
      }
    });
  }

  if (btnRoleCreate) {
    btnRoleCreate.addEventListener("click", function () {
      withRolesSaved(function () {
        openRoleNameModal("create");
      });
    });
  }

  if (btnRoleClone) {
    btnRoleClone.addEventListener("click", function () {
      if (!selectedRole()) return;
      withRolesSaved(function () {
        openRoleNameModal("clone");
      });
    });
  }

  if (btnRoleDelete) {
    btnRoleDelete.addEventListener("click", confirmDeleteRole);
  }

  if (btnRoleSave) {
    btnRoleSave.addEventListener("click", function () {
      openRoleSaveConfirmModal();
    });
  }

  var btnRoleCancel = document.getElementById("btn-role-cancel");
  if (btnRoleCancel) {
    btnRoleCancel.addEventListener("click", function () {
      // Put the open role back to its saved values.
      setStatus("");
      setRolesDirty(false);
      fillRoleEditor(selectedRole());
    });
  }

  if (btnCloseRoleSaveConfirm) {
    btnCloseRoleSaveConfirm.addEventListener("click", closeRoleSaveConfirmModal);
  }

  if (btnConfirmRoleSave) {
    btnConfirmRoleSave.addEventListener("click", confirmRoleSave);
  }

  if (roleSaveConfirmModal) {
    var roleSaveConfirmOverlay = roleSaveConfirmModal.querySelector(
      "[data-close-role-save-confirm]"
    );
    if (roleSaveConfirmOverlay) {
      roleSaveConfirmOverlay.addEventListener("click", closeRoleSaveConfirmModal);
    }
    roleSaveConfirmModal.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRoleSaveConfirmModal();
      }
    });
  }

  if (btnCloseRoleNameModal) {
    btnCloseRoleNameModal.addEventListener("click", closeRoleNameModal);
  }
  var btnCancelRoleName = document.getElementById("btn-cancel-role-name");
  if (btnCancelRoleName) {
    btnCancelRoleName.addEventListener("click", closeRoleNameModal);
  }
  if (btnConfirmRoleName) {
    btnConfirmRoleName.addEventListener("click", submitRoleNameModal);
  }
  if (roleNameModal) {
    var roleNameOverlay = roleNameModal.querySelector("[data-close-role-name-modal]");
    if (roleNameOverlay) {
      roleNameOverlay.addEventListener("click", closeRoleNameModal);
    }
    roleNameModal.addEventListener("keydown", function (e) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRoleNameModal();
      }
      if (e.key === "Enter" && e.target === roleNameModalInput) {
        e.preventDefault();
        submitRoleNameModal();
      }
    });
  }

  [
    smsApiUrlInput,
    smsUserIdInput,
    smsPasswordInput,
    smsHeaderInput,
  ].forEach(function (input) {
    if (!input) {
      return;
    }
    input.addEventListener("input", updateOtpConfigStatus);
    input.addEventListener("change", updateOtpConfigStatus);
  });

  if (btnSendTestSms) {
    btnSendTestSms.addEventListener("click", openTestSmsModal);
  }

  if (btnCloseTestSmsModal) {
    btnCloseTestSmsModal.addEventListener("click", closeTestSmsModal);
  }

  if (btnConfirmTestSms) {
    btnConfirmTestSms.addEventListener("click", sendTestSms);
  }

  if (testSmsModal) {
    var testSmsOverlay = testSmsModal.querySelector("[data-close-test-sms-modal]");
    if (testSmsOverlay) {
      testSmsOverlay.addEventListener("click", closeTestSmsModal);
    }

    testSmsModal.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !testSmsSending) {
        e.preventDefault();
        closeTestSmsModal();
      }
    });
  }

  if (btnSendTestEmail) {
    btnSendTestEmail.addEventListener("click", openTestEmailModal);
  }

  if (btnCloseTestEmailModal) {
    btnCloseTestEmailModal.addEventListener("click", closeTestEmailModal);
  }

  if (btnConfirmTestEmail) {
    btnConfirmTestEmail.addEventListener("click", sendTestEmail);
  }

  if (testEmailModal) {
    var testEmailOverlay = testEmailModal.querySelector("[data-close-test-email-modal]");
    if (testEmailOverlay) {
      testEmailOverlay.addEventListener("click", closeTestEmailModal);
    }

    testEmailModal.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !testEmailSending) {
        e.preventDefault();
        closeTestEmailModal();
      }
    });
  }

  [
    smtpServerInput,
    smtpPortInput,
    smtpUsernameInput,
    smtpPasswordInput,
    smtpEnableSslInput,
    emailFromInput,
    emailSubjectInput,
    emailBodyInput,
    pdfAttachmentCustomTextInput,
  ].forEach(function (input) {
    if (!input) {
      return;
    }
    input.addEventListener("input", function () {
      if (input === emailSubjectInput) {
        setEmailSubjectCustomText(input.value);
        updateEmailSubjectPreview();
      }
      if (input === pdfAttachmentCustomTextInput) {
        setPdfAttachmentCustomText(input.value);
        updatePdfAttachmentNamePreview();
      }
      if (input === emailBodyInput) {
        syncEmailBodyTextarea();
      }
      updateEmailConfigStatus();
    });
    input.addEventListener("change", updateEmailConfigStatus);
  });

  renderSubjectPartsList();
  renderPdfPartsList();

  if (emailProviderTrack) {
    emailProviderTrack.querySelectorAll(".portal-settings__provider-option").forEach(
      function (button) {
        button.addEventListener("click", function () {
          var provider = button.dataset.provider;
          if (!provider || provider === getSelectedProvider()) {
            return;
          }
          setSelectedProvider(provider, true);
        });
      }
    );
  }

  window.addEventListener("resize", function () {
    updateTabSlider();
    updateProviderSlider();
    headerGradient.updateStyleSlider();
    uploadGradient.updateStyleSlider();
    updateRoleLoginMethodSlider();
    var mobile = isMobileComposerLayout();
    if (mobile !== lastMobileComposerLayout) {
      if (mobile) {
        var inlineEmail = getEmailSubjectInlineInput();
        if (inlineEmail) {
          setEmailSubjectCustomText(inlineEmail.value);
        }
        var inlinePdf = getPdfAttachmentInlineInput();
        if (inlinePdf) {
          setPdfAttachmentCustomText(inlinePdf.value);
        }
      }
      lastMobileComposerLayout = mobile;
      renderSubjectPartsList();
      renderPdfPartsList();
    }
    if (emailBodyExpanded) {
      fitEmailBodyTextarea();
    } else {
      updateEmailBodyExpandButton();
    }
  });

  if (emailBodyExpandBtn) {
    emailBodyExpandBtn.addEventListener("click", function () {
      if (emailBodyExpanded) {
        collapseEmailBodyTextarea();
      } else {
        expandEmailBodyTextarea();
      }
    });
  }

  if (form) {
    form.addEventListener("submit", function (e) {
      e.preventDefault();
      saveAllSettings();
    });
  }

  if (btnLogout) {
    btnLogout.addEventListener(
      "click",
      function (e) {
        if (!hasUnsavedChanges()) {
          return;
        }
        e.preventDefault();
        e.stopImmediatePropagation();
        confirmSaveChanges(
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
      if (!hasUnsavedChanges()) {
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
      if (normalizePath(url.pathname) === normalizePath(window.location.pathname)) {
        return;
      }
      e.preventDefault();
      e.stopImmediatePropagation();
      confirmLeavePage(url.href);
    },
    true
  );

  window.addEventListener("beforeunload", function (e) {
    if (!hasUnsavedChanges()) {
      return;
    }
    e.preventDefault();
    e.returnValue = "";
  });

  api("/api/me")
    .then(function (result) {
      if (!result.ok) {
        window.location.href = "/admin/login/";
        return;
      }

      currentUser = result.data.user;
      if (!canAccessPortalSettings(currentUser)) {
        redirectUnauthorized(currentUser);
        return;
      }

      profileMenu.hidden = false;
      psUser.textContent =
        (currentUser.display_name || currentUser.username) +
        " (" +
        (window.PortalAuthz ? window.PortalAuthz.roleLabel(currentUser) : roleLabel(currentUser.role)) +
        ")";

      var canWriteSettings =
        currentUser.is_superadmin ||
        (window.PortalAuthz && window.PortalAuthz.can(currentUser, "portal_settings", "write"));
      var canExecuteSettings =
        currentUser.is_superadmin ||
        (window.PortalAuthz && window.PortalAuthz.can(currentUser, "portal_settings", "execute"));
      setSaveButtonsDisabled(!canWriteSettings);
      var testSms = document.getElementById("btn-send-test-sms");
      var testEmail = document.getElementById("btn-send-test-email");
      if (testSms) testSms.hidden = !canExecuteSettings;
      if (testEmail) testEmail.hidden = !canExecuteSettings;
      if (tabRoles) tabRoles.hidden = !currentUser.is_superadmin;
      var tabProducts = document.getElementById("ps-tab-products");
      var tabStations = document.getElementById("ps-tab-stations");
      if (tabProducts) tabProducts.hidden = !(window.PortalAuthz && window.PortalAuthz.can(currentUser, "products", "read"));
      if (tabStations) tabStations.hidden = !(window.PortalAuthz && window.PortalAuthz.can(currentUser, "platforms", "read"));

      // ?tab=… opens a tab directly; products and stations live in the admin app.
      var requestedTab = (new URLSearchParams(window.location.search).get("tab") || "branding").toLowerCase();
      if (requestedTab === "products" && tabProducts && !tabProducts.hidden) {
        window.location.replace("/admin/products/");
        return;
      }
      if ((requestedTab === "stations" || requestedTab === "fuel-stations") && tabStations && !tabStations.hidden) {
        window.location.replace("/admin/fuel-stations/");
        return;
      }
      if (requestedTab === "rbac") requestedTab = "roles";
      if (["branding", "email", "otp", "roles"].indexOf(requestedTab) === -1 ||
          (requestedTab === "roles" && !currentUser.is_superadmin)) {
        requestedTab = "branding";
      }

      // Cancel on Branding discards unsaved edits by loading the saved settings again.
      document.querySelectorAll("#ps-action-bar .ps-cancel-btn").forEach(function (cancelBtn) {
        cancelBtn.addEventListener("click", function () {
          setStatus("");
          loadSettings();
        });
      });
      if (form) {
        form.addEventListener("input", updateBrandingDirty);
        form.addEventListener("change", updateBrandingDirty);
        form.addEventListener("click", function () {
          requestAnimationFrame(updateBrandingDirty);
        });
      }

      watchActionBarStatus();
      var loaders = [loadSettings()];
      if (currentUser.is_superadmin) loaders.push(loadRoles());
      Promise.all(loaders).finally(function () {
        psMain.hidden = false;
        setActiveTab(requestedTab);
      });
    })
    .catch(function () {
      window.location.href = "/admin/login/";
    });
})();
