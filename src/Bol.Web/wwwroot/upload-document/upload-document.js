(function () {
  var MAX_BYTES = 10 * 1024 * 1024;
  var ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];
  var OUTPUT_WIDTH = 800;
  var OUTPUT_HEIGHT = 1100;
  var FOOTER_HEIGHT = 76;
  var FOOTER_PADDING = 12;
  var RECEIVED_LABEL = "Received:";
  var SHORTAGE_LABEL = "Shortage:";
  var NO_PRODUCTS_TEXT = "No fuel products";
  var FOOTER_SEPARATOR = " · ";
  var LABEL_GAP = 8;
  var CORNER_HIT_RADIUS = 44;
  var HANDLE_RADIUS = 10;
  var CORNER_KEYS = [
    "topLeftCorner",
    "topRightCorner",
    "bottomRightCorner",
    "bottomLeftCorner",
  ];

  var stepDetails = document.getElementById("step-details");
  var stepCapture = document.getElementById("step-capture");
  var stepReview = document.getElementById("step-review");
  var stepProcessing = document.getElementById("step-processing");
  var stepAdjust = document.getElementById("step-adjust");
  var stepSuccess = document.getElementById("step-success");
  var uploadBillMain = document.getElementById("upload-bill-main");
  var uploadBillPanel = document.querySelector(".upload-bill__panel");
  var uploadBillNav = document.getElementById("upload-bill-nav");
  var navActionsDetails = document.getElementById("nav-actions-details");
  var navActionsCapture = document.getElementById("nav-actions-capture");
  var navActionsReview = document.getElementById("nav-actions-review");
  var btnLogout = document.getElementById("btn-logout");
  var statusEl = document.getElementById("upload-bill-status");
  var submitProgressModal = document.getElementById("submit-progress-modal");
  var sendConfirmModal = document.getElementById("send-confirm-modal");
  var emailFailedModal = document.getElementById("email-failed-modal");
  var btnCloseEmailFailed = document.getElementById("btn-close-email-failed");
  var btnOkEmailFailed = document.getElementById("btn-ok-email-failed");
  var btnConfirmSend = document.getElementById("btn-confirm-send");
  var btnCloseSendConfirm = document.getElementById("btn-close-send-confirm");
  var processingText = document.getElementById("processing-text");
  var previewCropped = document.getElementById("preview-cropped");
  var previewEmpty = document.getElementById("preview-empty");
  var previewFrame = document.getElementById("preview-frame");
  var btnPreviewExpand = document.getElementById("btn-preview-expand");
  var btnReviewExpand = document.getElementById("btn-review-expand");
  var reviewComposite = document.getElementById("review-composite");
  var reviewPreviewModal = document.getElementById("review-preview-modal");
  var reviewPreviewFull = document.getElementById("review-preview-full");
  var successMessage = document.getElementById("success-message");
  var cameraInput = document.getElementById("camera-input");
  var uploadInput = document.getElementById("upload-input");
  var btnCapture = document.getElementById("btn-capture");
  var captureMenuPanel = document.getElementById("capture-menu-panel");
  var btnCaptureCamera = document.getElementById("btn-capture-camera");
  var btnCaptureUpload = document.getElementById("btn-capture-upload");
  var fuelStationPicker = document.getElementById("fuel-station-picker");
  var fuelStationSearchInput = document.getElementById("fuel-station-search");
  var fuelStationDisplay = document.getElementById("fuel-station-display");
  var fuelStationLabel = document.getElementById("fuel-station-label");
  var fuelStationTrigger = document.getElementById("fuel-station-trigger");
  var fuelStationMenu = document.getElementById("fuel-station-menu");
  var fuelStationResults = document.getElementById("fuel-station-results");
  var shipmentNoInput = document.getElementById("shipment-no");
  var btnContinueDetails = document.getElementById("btn-continue-details");
  var shortageList = document.getElementById("shortage-list");
  var shortageRowTemplate = document.getElementById("shortage-row-template");
  var shortageSkeletonTemplate = document.getElementById("shortage-skeleton-template");
  var PRODUCT_SKELETON_ROW_COUNT = 5;
  var btnConfirm = document.getElementById("btn-confirm");
  var btnSendReview = document.getElementById("btn-send-review");
  var btnBackToCapture = document.getElementById("btn-back-to-capture");
  var btnBackToDetails = document.getElementById("btn-back-to-details");
  var btnPreviewAdjust = document.getElementById("btn-preview-adjust");
  var btnApplyCrop = document.getElementById("btn-apply-crop");
  var btnRetakeAdjust = document.getElementById("btn-retake-adjust");
  var adjustStage = document.getElementById("adjust-stage");
  var adjustCanvas = document.getElementById("adjust-canvas");
  var indicatorDetails = document.getElementById("step-indicator-details");
  var indicatorCapture = document.getElementById("step-indicator-capture");
  var indicatorReview = document.getElementById("step-indicator-review");

  var originalObjectUrl = null;
  var croppedPreviewUrl = null;
  var compositePreviewUrl = null;
  var croppedBlob = null;
  var compositeBlob = null;
  var compositeCanvas = null;
  var sourceImage = null;
  var outputType = "image/jpeg";
  var corners = null;
  var activeCornerKey = null;
  var adjustScaleX = 1;
  var adjustScaleY = 1;
  var adjustListenersBound = false;
  var cvReadyPromise = null;
  var jscanifyReadyPromise = null;
  var jspdfReadyPromise = null;
  var shortageRows = [];
  var products = [];
  var productLoadMessage = "Loading fuel products…";
  var fuelStations = [];
  var selectedFuelStation = null;
  var currentUser = null;
  var stationPickerLocked = false;
  var supervisorBlocked = false;
  var stationPickerMessage = "";
  var detailsState = {
    fuelStationId: "",
    fuelStationName: "",
    platformNo: "",
    shipmentNo: "",
    shortages: [],
  };
  var currentStep = stepDetails;

  function setStatus(message, isError) {
    if (!statusEl) return;
    if (!message) {
      statusEl.hidden = true;
      statusEl.textContent = "";
      statusEl.classList.remove("is-error");
      return;
    }
    statusEl.hidden = false;
    statusEl.textContent = message;
    statusEl.classList.toggle("is-error", !!isError);
  }

  function showEmailFailedModal() {
    if (!emailFailedModal) return;
    emailFailedModal.hidden = false;
    syncBodyModalOpen();
    if (btnOkEmailFailed) {
      btnOkEmailFailed.focus();
    }
  }

  function closeEmailFailedModal() {
    if (!emailFailedModal || emailFailedModal.hidden) return;
    emailFailedModal.hidden = true;
    syncBodyModalOpen();
    if (btnSendReview && navActionsReview && !navActionsReview.hidden) {
      btnSendReview.focus();
    }
  }

  function syncBodyModalOpen() {
    var anyOpen =
      (submitProgressModal && !submitProgressModal.hidden) ||
      (sendConfirmModal && !sendConfirmModal.hidden) ||
      (emailFailedModal && !emailFailedModal.hidden) ||
      (reviewPreviewModal && !reviewPreviewModal.hidden);
    document.body.classList.toggle("ticket-modal-open", anyOpen);
  }

  function setSubmitProgressVisible(visible) {
    if (!submitProgressModal) return;
    submitProgressModal.hidden = !visible;
    syncBodyModalOpen();
  }

  function setReviewPreviewZoomable(enabled) {
    var frame =
      reviewComposite && reviewComposite.closest(".upload-bill__preview-frame");
    if (!frame) return;
    if (btnReviewExpand) {
      btnReviewExpand.hidden = !enabled;
    }
    frame.classList.toggle("is-zoomable", enabled);
    if (enabled) {
      frame.setAttribute("tabindex", "0");
      frame.setAttribute("role", "button");
      frame.setAttribute("aria-label", "View Full-Size Bill Preview");
    } else {
      frame.removeAttribute("tabindex");
      frame.removeAttribute("role");
      frame.removeAttribute("aria-label");
    }
  }

  function openImagePreview(srcUrl) {
    if (!srcUrl) return;
    if (reviewPreviewFull) reviewPreviewFull.src = srcUrl;
    if (reviewPreviewModal) reviewPreviewModal.hidden = false;
    syncBodyModalOpen();
  }

  function openReviewPreview() {
    if (!reviewComposite || !reviewComposite.src) return;
    openImagePreview(reviewComposite.src);
  }

  function closeReviewPreview() {
    if (!reviewPreviewModal || reviewPreviewModal.hidden) return;
    reviewPreviewModal.hidden = true;
    if (reviewPreviewFull) reviewPreviewFull.removeAttribute("src");
    syncBodyModalOpen();
  }

  function openSendConfirmModal() {
    if (!sendConfirmModal) return;
    sendConfirmModal.hidden = false;
    syncBodyModalOpen();
    if (btnConfirmSend) btnConfirmSend.focus();
  }

  function closeSendConfirmModal() {
    if (!sendConfirmModal || sendConfirmModal.hidden) return;
    sendConfirmModal.hidden = true;
    syncBodyModalOpen();
    if (btnSendReview && navActionsReview && !navActionsReview.hidden) {
      btnSendReview.focus();
    }
  }

  function setCapturePreviewZoomable(enabled) {
    if (!previewFrame) return;
    previewFrame.classList.toggle("is-zoomable", enabled);
    if (enabled) {
      previewFrame.setAttribute("tabindex", "0");
      previewFrame.setAttribute("role", "button");
      previewFrame.setAttribute("aria-label", "View Full-Size Document");
    } else {
      previewFrame.removeAttribute("tabindex");
      previewFrame.removeAttribute("role");
      previewFrame.removeAttribute("aria-label");
    }
  }

  function openCapturePreview() {
    if (!previewCropped || !previewCropped.src || previewCropped.hidden) return;
    openImagePreview(previewCropped.src);
  }

  function canUseUploadBill(user) {
    return window.PortalAuthz
      ? window.PortalAuthz.can(user, "documents", "execute")
      : false;
  }

  var captureMenuTrigger = null;
  var captureMenuTriggers = [btnCapture];
  var allowFileUpload = (function () {
    var bootstrap = window.__UPLOAD_BILL_BOOTSTRAP__;
    return !(bootstrap && bootstrap.allow_file_upload === false);
  })();

  function configureCaptureMode() {
    if (allowFileUpload) {
      return;
    }
    if (btnCaptureUpload) {
      btnCaptureUpload.hidden = true;
    }
    if (uploadInput) {
      uploadInput.hidden = true;
    }
    if (captureMenuPanel) {
      captureMenuPanel.hidden = true;
    }
    if (stepCapture) {
      var captureHint = stepCapture.querySelector(".upload-bill__hint");
      if (captureHint) {
        captureHint.textContent = "Take a photo, then continue to review.";
      }
    }
    if (btnCapture) {
      btnCapture.removeAttribute("aria-haspopup");
      btnCapture.removeAttribute("aria-controls");
    }
  }

  configureCaptureMode();

  function positionCaptureMenu(trigger) {
    if (!captureMenuPanel || !trigger) return;
    var toolbar = trigger.closest(".upload-bill__preview-toolbar");
    if (!toolbar) return;
    var toolbarRect = toolbar.getBoundingClientRect();
    var triggerRect = trigger.getBoundingClientRect();
    var left = triggerRect.left - toolbarRect.left + triggerRect.width / 2;
    captureMenuPanel.style.left = left + "px";
  }

  function setCaptureMenuOpen(open, trigger) {
    if (open && trigger) {
      captureMenuTrigger = trigger;
      positionCaptureMenu(trigger);
    }
    if (!open) {
      captureMenuTrigger = null;
    }
    if (captureMenuPanel) {
      captureMenuPanel.hidden = !open;
    }
    captureMenuTriggers.forEach(function (btn) {
      if (!btn) return;
      btn.setAttribute(
        "aria-expanded",
        open && btn === captureMenuTrigger ? "true" : "false"
      );
    });
  }

  function closeCaptureMenu() {
    setCaptureMenuOpen(false);
  }

  function toggleCaptureMenu(trigger) {
    var isOpen = captureMenuPanel && !captureMenuPanel.hidden;
    if (isOpen && captureMenuTrigger === trigger) {
      closeCaptureMenu();
      return;
    }
    setCaptureMenuOpen(true, trigger);
  }

  function updateCapturePreviewState() {
    var hasImage = !!croppedBlob;
    if (previewEmpty) {
      previewEmpty.hidden = hasImage;
    }
    if (previewCropped) {
      previewCropped.hidden = !hasImage;
    }
    if (btnPreviewExpand) {
      btnPreviewExpand.hidden = !hasImage;
    }
    setCapturePreviewZoomable(hasImage);
    if (btnPreviewAdjust) {
      btnPreviewAdjust.disabled = !hasImage;
    }
    if (btnConfirm) {
      btnConfirm.disabled = !hasImage;
    }
    updateStepIndicatorReadyState(currentStep);
    updateStepIndicatorClickability(currentStep);
  }

  function getMainStep(step) {
    if (step === stepDetails) return stepDetails;
    if (
      step === stepCapture ||
      step === stepProcessing ||
      step === stepAdjust
    ) {
      return stepCapture;
    }
    if (step === stepReview || step === stepSuccess) return stepReview;
    return null;
  }

  function hasReceivedFuelEntry() {
    return shortageRows.some(function (row) {
      var value = trimValue(row.receivedInput && row.receivedInput.value);
      return !!value && parseFloat(value) > 0;
    });
  }

  function detailsAreFilled() {
    var platformNo = selectedFuelStation ? selectedFuelStation.no : "";
    var shipmentNo = trimValue(shipmentNoInput && shipmentNoInput.value);
    return !!platformNo && !!shipmentNo && hasReceivedFuelEntry();
  }

  function updateStepIndicatorReadyState(step) {
    var mainStep = getMainStep(step || currentStep);
    if (indicatorDetails) {
      indicatorDetails.classList.toggle(
        "is-ready",
        mainStep === stepDetails && detailsAreFilled()
      );
    }
    if (indicatorCapture) {
      indicatorCapture.classList.toggle(
        "is-ready",
        mainStep === stepCapture && !!croppedBlob
      );
    }
    if (indicatorReview) {
      indicatorReview.classList.toggle(
        "is-ready",
        mainStep === stepReview && step !== stepSuccess
      );
    }
  }

  function updateStepIndicatorClickability(step) {
    var navigationBlocked = step === stepProcessing || step === stepSuccess;
    var mainStep = getMainStep(step);
    var indicatorConfig = [
      { el: indicatorDetails, target: stepDetails },
      { el: indicatorCapture, target: stepCapture },
      { el: indicatorReview, target: stepReview },
    ];

    indicatorConfig.forEach(function (config) {
      if (!config.el) return;
      var isDone = config.el.classList.contains("is-done");
      var isActive = config.el.classList.contains("is-active");
      var clickable = false;

      if (!navigationBlocked && config.target !== mainStep) {
        if (isDone) {
          clickable = true;
        } else if (config.target === stepCapture && detailsAreFilled()) {
          clickable = true;
        } else if (
          config.target === stepReview &&
          detailsAreFilled() &&
          croppedBlob
        ) {
          clickable = true;
        }
      }

      config.el.classList.toggle("is-clickable", clickable);
      config.el.disabled = !clickable;
      if (isActive) {
        config.el.setAttribute("aria-current", "step");
      } else {
        config.el.removeAttribute("aria-current");
      }
    });
  }

  var panelHeightSyncRaf = null;

  function isMobileUploadBill() {
    return window.matchMedia("(max-width: 640px)").matches;
  }

  function isIosPreviewDevice() {
    var ua = navigator.userAgent || "";
    return (
      /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
    );
  }

  function revokePreviewUrl(url) {
    if (url && url.indexOf("blob:") === 0) {
      URL.revokeObjectURL(url);
    }
  }

  function blobToPreviewUrl(blob) {
    if (isIosPreviewDevice()) {
      return new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () {
          resolve(reader.result);
        };
        reader.onerror = function () {
          reject(new Error("Unable to display preview image."));
        };
        reader.readAsDataURL(blob);
      });
    }
    return Promise.resolve(URL.createObjectURL(blob));
  }

  function updateKeyboardOffset() {
    if (!isMobileUploadBill()) {
      document.documentElement.style.removeProperty("--upload-bill-keyboard-offset");
      return;
    }

    var vv = window.visualViewport;
    if (!vv) return;

    var offset = Math.max(0, window.innerHeight - vv.height - vv.offsetTop);
    document.documentElement.style.setProperty(
      "--upload-bill-keyboard-offset",
      offset + "px"
    );
  }

  function getVisibleViewportBounds() {
    var vv = window.visualViewport;
    var navHeight =
      uploadBillNav && !uploadBillNav.hidden ? uploadBillNav.offsetHeight : 0;
    var padding = 16;

    if (vv) {
      return {
        top: vv.offsetTop + padding,
        bottom: vv.height + vv.offsetTop - navHeight - padding,
      };
    }

    return {
      top: padding,
      bottom: window.innerHeight - navHeight - padding,
    };
  }

  var stationMenuPositionTimers = [];
  var stationMenuGap = 6;
  var stationMenuMounted = false;
  var stationMenuMountParent = null;
  var stationMenuMountNextSibling = null;
  var stationMenuScrollListener = null;

  function isStationMenuOpen() {
    return !!(fuelStationMenu && !fuelStationMenu.hidden);
  }

  function getStationMenuAnchor() {
    if (!fuelStationPicker) return fuelStationSearchInput;
    var field = fuelStationPicker.querySelector(".upload-bill__station-field");
    return field || fuelStationSearchInput;
  }

  function clearStationMenuPositionTimers() {
    stationMenuPositionTimers.forEach(function (timerId) {
      window.clearTimeout(timerId);
    });
    stationMenuPositionTimers = [];
  }

  function setStationMenuScrollListeners(enabled) {
    if (!stationMenuScrollListener) {
      stationMenuScrollListener = function () {
        scheduleStationMenuPosition();
      };
    }
    if (enabled) {
      window.addEventListener("scroll", stationMenuScrollListener, true);
      if (uploadBillPanel) {
        uploadBillPanel.addEventListener("scroll", stationMenuScrollListener);
      }
      return;
    }
    window.removeEventListener("scroll", stationMenuScrollListener, true);
    if (uploadBillPanel) {
      uploadBillPanel.removeEventListener("scroll", stationMenuScrollListener);
    }
  }

  function mountStationMenu() {
    if (!isMobileUploadBill() || !fuelStationMenu || stationMenuMounted) return;
    if (fuelStationMenu.parentElement !== document.body) {
      stationMenuMountParent = fuelStationMenu.parentElement;
      stationMenuMountNextSibling = fuelStationMenu.nextSibling;
      document.body.appendChild(fuelStationMenu);
    }
    stationMenuMounted = true;
    if (uploadBillPanel) {
      uploadBillPanel.classList.add("upload-bill__panel--station-menu-open");
    }
    setStationMenuScrollListeners(true);
  }

  function unmountStationMenu() {
    if (!fuelStationMenu) return;
    if (
      stationMenuMounted &&
      fuelStationMenu.parentElement === document.body &&
      stationMenuMountParent
    ) {
      if (stationMenuMountNextSibling) {
        stationMenuMountParent.insertBefore(fuelStationMenu, stationMenuMountNextSibling);
      } else {
        stationMenuMountParent.appendChild(fuelStationMenu);
      }
    }
    stationMenuMounted = false;
    stationMenuMountParent = null;
    stationMenuMountNextSibling = null;
    if (uploadBillPanel) {
      uploadBillPanel.classList.remove("upload-bill__panel--station-menu-open");
    }
    setStationMenuScrollListeners(false);
    clearStationMenuPositionTimers();
  }

  function resetStationMenuPosition() {
    if (!fuelStationMenu) return;
    unmountStationMenu();
    fuelStationMenu.classList.remove("upload-bill__station-menu--floating");
    fuelStationMenu.style.removeProperty("top");
    fuelStationMenu.style.removeProperty("bottom");
    fuelStationMenu.style.removeProperty("left");
    fuelStationMenu.style.removeProperty("right");
    fuelStationMenu.style.removeProperty("width");
    if (fuelStationResults) {
      fuelStationResults.style.removeProperty("max-height");
    }
  }

  function positionStationMenu() {
    if (!isStationMenuOpen() || !fuelStationMenu || !isMobileUploadBill()) {
      return;
    }

    mountStationMenu();

    var anchor = getStationMenuAnchor();
    if (!anchor) return;

    var anchorRect = anchor.getBoundingClientRect();
    var bounds = getVisibleViewportBounds();
    var spaceBelow = bounds.bottom - anchorRect.bottom - stationMenuGap;
    var spaceAbove = anchorRect.top - bounds.top - stationMenuGap;
    var flip = spaceBelow < 120 && spaceAbove > spaceBelow;
    var availableSpace = flip ? spaceAbove : spaceBelow;
    var menuChrome = 16;
    var maxResultsHeight = Math.min(Math.max(availableSpace - menuChrome, 0), 224);

    fuelStationMenu.classList.add("upload-bill__station-menu--floating");
    fuelStationMenu.style.left = anchorRect.left + "px";
    fuelStationMenu.style.width = anchorRect.width + "px";
    fuelStationMenu.style.right = "auto";

    if (fuelStationResults) {
      fuelStationResults.style.maxHeight = maxResultsHeight + "px";
    }

    if (flip) {
      fuelStationMenu.style.top = "auto";
      fuelStationMenu.style.bottom =
        window.innerHeight - anchorRect.top + stationMenuGap + "px";
    } else {
      fuelStationMenu.style.bottom = "auto";
      fuelStationMenu.style.top = anchorRect.bottom + stationMenuGap + "px";
    }
  }

  function scheduleStationMenuPosition() {
    clearStationMenuPositionTimers();
    [0, 50, 150, 300, 500].forEach(function (delay) {
      stationMenuPositionTimers.push(window.setTimeout(positionStationMenu, delay));
    });
  }

  function scrollElementBy(el, deltaY) {
    if (!deltaY) return false;
    el.scrollTop += deltaY;
    return true;
  }

  function ensureFieldVisible(input) {
    if (!input || !isMobileUploadBill()) return;

    function scrollFieldIntoView() {
      var bounds = getVisibleViewportBounds();
      var rect = input.getBoundingClientRect();

      if (rect.top >= bounds.top && rect.bottom <= bounds.bottom) {
        return;
      }

      var deltaY = 0;
      if (rect.bottom > bounds.bottom) {
        deltaY = rect.bottom - bounds.bottom;
      } else if (rect.top < bounds.top) {
        deltaY = rect.top - bounds.top;
      }

      if (!deltaY) return;

      var el = input.parentElement;
      while (el) {
        if (el === document.body || el === document.documentElement) {
          break;
        }
        var style = window.getComputedStyle(el);
        var overflowY = style.overflowY;
        if (
          (overflowY === "auto" || overflowY === "scroll") &&
          el.scrollHeight > el.clientHeight
        ) {
          if (scrollElementBy(el, deltaY)) {
            return;
          }
        }
        el = el.parentElement;
      }

      window.scrollBy({ top: deltaY, behavior: "smooth" });
    }

    window.requestAnimationFrame(function () {
      window.setTimeout(scrollFieldIntoView, 300);
    });
  }

  function setupMobileKeyboardSupport() {
    function handleViewportChange() {
      updateKeyboardOffset();
      if (isStationMenuOpen()) {
        scheduleStationMenuPosition();
      }
    }

    if (window.visualViewport) {
      window.visualViewport.addEventListener("resize", handleViewportChange);
      window.visualViewport.addEventListener("scroll", handleViewportChange);
    }
    window.addEventListener("resize", handleViewportChange);
    updateKeyboardOffset();

    if (stepDetails) {
      stepDetails.addEventListener("focusin", function (event) {
        var target = event.target;
        if (!target || !target.matches) return;
        if (
          target.matches(".upload-bill__shortage-value") ||
          target.matches("#shipment-no") ||
          target.matches("#fuel-station-search")
        ) {
          ensureFieldVisible(target);
          if (target.matches("#fuel-station-search") && isStationMenuOpen()) {
            scheduleStationMenuPosition();
          }
        }
      });
    }
  }

  function syncPanelHeightToDetails() {
    if (!uploadBillPanel || !stepDetails) return;

    if (
      isMobileUploadBill() &&
      (currentStep === stepDetails ||
        currentStep === stepCapture ||
        currentStep === stepReview)
    ) {
      uploadBillPanel.style.removeProperty("--upload-bill-panel-height");
      return;
    }

    var wasHidden = stepDetails.hidden;
    var panelStyles = window.getComputedStyle(uploadBillPanel);
    if (wasHidden) {
      // Measure step 1 off-flow at the panel's content width so its wrapped
      // height is accurate even while another step is active.
      var contentWidth =
        uploadBillPanel.clientWidth -
        parseFloat(panelStyles.paddingLeft) -
        parseFloat(panelStyles.paddingRight);
      stepDetails.hidden = false;
      stepDetails.classList.add("is-active");
      stepDetails.style.position = "absolute";
      stepDetails.style.width = contentWidth + "px";
      stepDetails.style.visibility = "hidden";
      stepDetails.style.pointerEvents = "none";
    }
    var height = stepDetails.getBoundingClientRect().height;
    if (wasHidden) {
      stepDetails.hidden = true;
      stepDetails.classList.remove("is-active");
      stepDetails.style.position = "";
      stepDetails.style.width = "";
      stepDetails.style.visibility = "";
      stepDetails.style.pointerEvents = "";
    }
    if (height > 0) {
      var chrome =
        parseFloat(panelStyles.paddingTop) +
        parseFloat(panelStyles.paddingBottom) +
        parseFloat(panelStyles.borderTopWidth) +
        parseFloat(panelStyles.borderBottomWidth);
      uploadBillPanel.style.setProperty(
        "--upload-bill-panel-height",
        Math.ceil(height + chrome) + "px"
      );
    }
  }

  function schedulePanelHeightSync() {
    if (panelHeightSyncRaf) {
      window.cancelAnimationFrame(panelHeightSyncRaf);
    }
    panelHeightSyncRaf = window.requestAnimationFrame(function () {
      panelHeightSyncRaf = null;
      syncPanelHeightToDetails();
    });
  }

  function updateNavBar(step) {
    var navGroups = [navActionsDetails, navActionsCapture, navActionsReview];
    var showNav =
      step === stepDetails || step === stepCapture || step === stepReview;

    if (uploadBillNav) {
      uploadBillNav.hidden = !showNav;
    }

    navGroups.forEach(function (el) {
      if (!el) return;
      el.hidden = true;
    });

    if (step === stepDetails && navActionsDetails) {
      navActionsDetails.hidden = false;
    } else if (step === stepCapture && navActionsCapture) {
      navActionsCapture.hidden = false;
    } else if (step === stepReview && navActionsReview) {
      navActionsReview.hidden = false;
    }
  }

  function showStep(step) {
    currentStep = step;
    var steps = [stepDetails, stepCapture, stepReview, stepProcessing, stepAdjust, stepSuccess];
    steps.forEach(function (el) {
      if (!el) return;
      var active = el === step;
      el.hidden = !active;
      el.classList.toggle("is-active", active);
    });

    if (step === stepCapture) {
      closeCaptureMenu();
    }

    var indicatorDetailsEl = indicatorDetails;
    var indicatorCaptureEl = indicatorCapture;
    var indicatorReviewEl = indicatorReview;
    var indicators = [indicatorDetailsEl, indicatorCaptureEl, indicatorReviewEl];

    indicators.forEach(function (el) {
      if (!el) return;
      el.classList.remove("is-active", "is-done", "is-ready");
    });

    if (step === stepDetails) {
      if (indicatorDetailsEl) indicatorDetailsEl.classList.add("is-active");
    } else if (
      step === stepCapture ||
      step === stepProcessing ||
      step === stepAdjust
    ) {
      if (indicatorDetailsEl) indicatorDetailsEl.classList.add("is-done");
      if (indicatorCaptureEl) indicatorCaptureEl.classList.add("is-active");
    } else if (step === stepReview) {
      if (indicatorDetailsEl) indicatorDetailsEl.classList.add("is-done");
      if (indicatorCaptureEl) indicatorCaptureEl.classList.add("is-done");
      if (indicatorReviewEl) indicatorReviewEl.classList.add("is-active");
    } else if (step === stepSuccess) {
      if (indicatorDetailsEl) indicatorDetailsEl.classList.add("is-done");
      if (indicatorCaptureEl) indicatorCaptureEl.classList.add("is-done");
      if (indicatorReviewEl) indicatorReviewEl.classList.add("is-active", "is-done");
    }

    updateStepIndicatorReadyState(step);
    updateStepIndicatorClickability(step);
    updateNavBar(step);
    schedulePanelHeightSync();
    updateKeyboardOffset();
  }

  function navigateToStep(targetStep) {
    if (targetStep === stepDetails) {
      setStatus("");
      closeCaptureMenu();
      closeStationMenu();
      showStep(stepDetails);
    } else if (targetStep === stepCapture) {
      if (supervisorBlocked) {
        setStatus("No Fuel Station No. assigned. Contact your administrator.", true);
        showStep(stepDetails);
        return;
      }
      if (!validateDetails()) {
        setStatus(
          detailsValidationMessage() || "Enter the required shipment details to continue.",
          true
        );
        showStep(stepDetails);
        return;
      }
      setStatus("");
      updateCapturePreviewState();
      showStep(stepCapture);
    } else if (targetStep === stepReview) {
      if (supervisorBlocked) {
        setStatus("No Fuel Station No. assigned. Contact your administrator.", true);
        showStep(stepDetails);
        return;
      }
      if (!validateDetails()) {
        setStatus(
          detailsValidationMessage() || "Enter the required shipment details to continue.",
          true
        );
        showStep(stepDetails);
        return;
      }
      if (!croppedBlob) {
        setStatus("Capture a bill image before continuing.", true);
        showStep(stepCapture);
        return;
      }
      showReviewStep();
    }
  }

  function trimValue(value) {
    return (value || "").trim();
  }

  function collectShortages() {
    return shortageRows.map(function (row) {
      return {
        productId: row.productId,
        fuel: row.productName,
        received: trimValue(row.receivedInput && row.receivedInput.value) || "0",
        shortage: trimValue(row.shortageInput && row.shortageInput.value) || "0",
      };
    });
  }

  function formatFuelStationLabel(station) {
    if (!station) return "";
    return station.no;
  }

  function setStationMenuOpen(open) {
    if (fuelStationMenu) {
      fuelStationMenu.hidden = !open;
    }
    if (fuelStationSearchInput) {
      fuelStationSearchInput.setAttribute("aria-expanded", open ? "true" : "false");
    }
    if (fuelStationTrigger) {
      fuelStationTrigger.setAttribute("aria-expanded", open ? "true" : "false");
    }
    if (fuelStationPicker) {
      fuelStationPicker.classList.toggle("is-open", open);
    }
    if (open) {
      scheduleStationMenuPosition();
    } else {
      resetStationMenuPosition();
    }
  }

  function updateStationDisplay() {
    if (supervisorBlocked && fuelStationDisplay) {
      fuelStationDisplay.textContent = "N/A";
      return;
    }
    if (stationPickerLocked && fuelStationDisplay) {
      fuelStationDisplay.textContent = selectedFuelStation
        ? formatFuelStationLabel(selectedFuelStation)
        : "";
      return;
    }
    if (!fuelStationSearchInput) return;
    if (selectedFuelStation) {
      fuelStationSearchInput.value = formatFuelStationLabel(selectedFuelStation);
      return;
    }
    if (!trimValue(fuelStationSearchInput.value)) {
      fuelStationSearchInput.value = "";
    }
  }

  function lockStationPicker() {
    stationPickerLocked = true;
    if (fuelStationPicker) {
      fuelStationPicker.classList.add("is-locked");
    }
    if (fuelStationSearchInput) {
      fuelStationSearchInput.hidden = true;
      fuelStationSearchInput.tabIndex = -1;
      fuelStationSearchInput.readOnly = true;
      fuelStationSearchInput.setAttribute("aria-readonly", "true");
    }
    if (fuelStationDisplay) {
      fuelStationDisplay.hidden = false;
    }
    if (fuelStationLabel) {
      fuelStationLabel.htmlFor = "fuel-station-display";
    }
    if (fuelStationTrigger) {
      fuelStationTrigger.hidden = true;
    }
    updateStationDisplay();
    closeStationMenu();
  }

  function unlockStationPicker() {
    stationPickerLocked = false;
    supervisorBlocked = false;
    if (fuelStationPicker) {
      fuelStationPicker.classList.remove("is-locked");
    }
    if (fuelStationSearchInput) {
      fuelStationSearchInput.hidden = false;
      fuelStationSearchInput.tabIndex = 0;
      fuelStationSearchInput.readOnly = false;
      fuelStationSearchInput.removeAttribute("aria-readonly");
      fuelStationSearchInput.disabled = false;
    }
    if (fuelStationDisplay) {
      fuelStationDisplay.hidden = true;
    }
    if (fuelStationLabel) {
      fuelStationLabel.htmlFor = "fuel-station-search";
    }
    if (fuelStationTrigger) {
      fuelStationTrigger.hidden = false;
    }
    if (shipmentNoInput) {
      shipmentNoInput.disabled = false;
    }
  }

  function blockUnassignedSupervisor() {
    supervisorBlocked = true;
    if (btnContinueDetails) {
      btnContinueDetails.disabled = true;
    }
    if (shipmentNoInput) {
      shipmentNoInput.disabled = true;
    }
    if (fuelStationSearchInput) {
      fuelStationSearchInput.disabled = true;
    }
    lockStationPicker();
    setStatus("No Fuel Station No. assigned. Contact your administrator.", true);
  }

  function applyAssignedStation(user) {
    if (!user || !user.can_have_platform) {
      return;
    }

    var assigned = (user.assigned_platforms || []).filter(function (station) {
      return station && station.no;
    });
    if (!assigned.length) {
      fuelStations = [];
      stationPickerMessage = "No Fuel Station Nos. assigned.";
      blockUnassignedSupervisor();
      return;
    }

    fuelStations = assigned.map(function (station) {
      return {
        id: station.id,
        name: station.name,
        no: station.no,
      };
    });
    stationPickerMessage = "";
    supervisorBlocked = false;

    if (assigned.length === 1) {
      selectedFuelStation = fuelStations[0];
      syncDetailsState();
      updateStationDisplay();
      lockStationPicker();
      setStatus("");
      if (shipmentNoInput) {
        shipmentNoInput.disabled = false;
      }
      return;
    }

    var keepId = selectedFuelStation ? Number(selectedFuelStation.id) : null;
    selectedFuelStation = keepId
      ? fuelStations.find(function (entry) {
          return Number(entry.id) === keepId;
        }) || null
      : null;
    unlockStationPicker();
    if (!selectedFuelStation && fuelStationSearchInput) {
      fuelStationSearchInput.value = "";
    }
    syncDetailsState();
    updateStationDisplay();
    setStatus("");
  }

  function clearSelectedFuelStation() {
    if (stationPickerLocked) return;
    selectedFuelStation = null;
    syncDetailsState();
  }

  function filterFuelStations(query) {
    var normalized = trimValue(query).toLowerCase();
    if (!normalized) {
      return fuelStations.slice(0, 8);
    }
    return fuelStations.filter(function (station) {
      return (
        station.name.toLowerCase().indexOf(normalized) !== -1 ||
        station.no.toLowerCase().indexOf(normalized) !== -1
      );
    });
  }

  function renderStationResults(query) {
    if (!fuelStationResults) return;

    fuelStationResults.innerHTML = "";
    var items = filterFuelStations(query);
    var message = stationPickerMessage;

    if (!message && !items.length) {
      message = "No matching Fuel Station Nos. found.";
    }

    if (message) {
      var emptyEl = document.createElement("div");
      emptyEl.className = "upload-bill__station-result upload-bill__station-result--empty";
      emptyEl.textContent = message;
      fuelStationResults.appendChild(emptyEl);
      if (isStationMenuOpen()) {
        scheduleStationMenuPosition();
      }
      return;
    }

    items.forEach(function (station) {
      var option = document.createElement("button");
      option.type = "button";
      option.className = "upload-bill__station-result";
      option.setAttribute("role", "option");
      option.dataset.stationId = String(station.id);
      if (fuelStations.length > 1) {
        option.textContent = station.no;
      } else {
        var nameEl = document.createElement("span");
        nameEl.className = "upload-bill__station-result-name";
        nameEl.textContent = station.name;
        var codeEl = document.createElement("span");
        codeEl.className = "upload-bill__station-result-code";
        codeEl.textContent = station.no;
        option.appendChild(nameEl);
        option.appendChild(codeEl);
      }
      option.addEventListener("click", function () {
        selectedFuelStation = station;
        syncDetailsState();
        updateStationDisplay();
        closeStationMenu();
      });
      fuelStationResults.appendChild(option);
    });
    if (isStationMenuOpen()) {
      scheduleStationMenuPosition();
    }
  }

  function openStationMenu() {
    if (stationPickerLocked || supervisorBlocked) return;
    setStationMenuOpen(true);
    renderStationResults(fuelStationSearchInput && fuelStationSearchInput.value);
  }

  function closeStationMenu() {
    setStationMenuOpen(false);
    updateStationDisplay();
  }

  function loadFuelStations() {
    stationPickerMessage = "Loading stations...";
    renderStationResults("");
    setStationMenuOpen(false);
    return bolFetch("/api/public/platforms")
      .then(function (result) {
        if (!result.ok) {
          throw new Error((result.data && result.data.error) || "Unable to load Fuel Station Nos.");
        }
        fuelStations = (result.data && result.data.platforms) || [];
        stationPickerMessage = fuelStations.length ? "" : "No Fuel Station Nos. available.";
        setStatus("");
      })
      .catch(function (err) {
        fuelStations = [];
        stationPickerMessage = "Unable to load Fuel Station Nos.";
        setStatus(err.message || "Unable to load Fuel Station Nos.", true);
      })
      .finally(function () {
        renderStationResults("");
        setStationMenuOpen(false);
      });
  }

  function loadProducts() {
    productLoadMessage = "Loading fuel products…";
    renderProductShortageSkeleton(PRODUCT_SKELETON_ROW_COUNT);
    return bolFetch("/api/public/products")
      .then(function (result) {
        if (!result.ok) {
          throw new Error((result.data && result.data.error) || "Unable to load fuel products.");
        }
        products = (result.data && result.data.products) || [];
        productLoadMessage = products.length ? "" : "No fuel products available.";
        setStatus("");
      })
      .catch(function (err) {
        products = [];
        productLoadMessage = "Unable to load fuel products.";
        setStatus(err.message || "Unable to load fuel products.", true);
      })
      .finally(function () {
        if (shortageList) {
          shortageList.removeAttribute("aria-busy");
          shortageList.removeAttribute("aria-label");
        }
        renderProductShortageRows(products);
      });
  }

  function updateContinueButtonState() {
    if (!btnContinueDetails) return;
    btnContinueDetails.disabled = supervisorBlocked || !detailsAreFilled();
  }

  function syncDetailsState() {
    detailsState.fuelStationId = selectedFuelStation ? String(selectedFuelStation.id) : "";
    detailsState.fuelStationName = selectedFuelStation ? selectedFuelStation.name : "";
    detailsState.platformNo = selectedFuelStation ? selectedFuelStation.no : "";
    detailsState.shipmentNo = trimValue(shipmentNoInput && shipmentNoInput.value);
    detailsState.shortages = collectShortages();
    updateStepIndicatorReadyState(currentStep);
    updateStepIndicatorClickability(currentStep);
    updateContinueButtonState();
  }

  function formatDeliveryValue(value) {
    var num = parseFloat(value);
    if (!value || value === "0" || num === 0) {
      return "N/A";
    }
    return value + " L";
  }

  function buildDeliveryFooterRows(shortages) {
    var list = shortages || [];
    if (!list.length) {
      return {
        receivedLabel: RECEIVED_LABEL,
        shortageLabel: SHORTAGE_LABEL,
        receivedCells: [NO_PRODUCTS_TEXT],
        shortageCells: [NO_PRODUCTS_TEXT],
      };
    }
    return {
      receivedLabel: RECEIVED_LABEL,
      shortageLabel: SHORTAGE_LABEL,
      receivedCells: list.map(function (item) {
        return item.fuel + ": " + formatDeliveryValue(item.received);
      }),
      shortageCells: list.map(function (item) {
        return item.fuel + ": " + formatDeliveryValue(item.shortage);
      }),
    };
  }

  function measureDeliveryFooterWidth(ctx, rows) {
    var labelWidth = Math.max(
      ctx.measureText(rows.receivedLabel).width,
      ctx.measureText(rows.shortageLabel).width
    );
    var separatorWidth = ctx.measureText(FOOTER_SEPARATOR).width;
    var total = labelWidth + LABEL_GAP;
    var i;
    for (i = 0; i < rows.receivedCells.length; i += 1) {
      if (i > 0) {
        total += separatorWidth;
      }
      total += Math.max(
        ctx.measureText(rows.receivedCells[i]).width,
        ctx.measureText(rows.shortageCells[i]).width
      );
    }
    return {
      total: total,
      labelWidth: labelWidth,
      separatorWidth: separatorWidth,
    };
  }

  function drawAlignedDeliveryFooter(ctx, shortages, billWidth, billHeight) {
    var rows = buildDeliveryFooterRows(shortages);
    ctx.fillStyle = "#111827";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";

    var fontSize = 16;
    var minFontSize = 10;
    var maxWidth = billWidth - FOOTER_PADDING * 2;
    var lineGap = 4;
    var metrics;

    while (fontSize >= minFontSize) {
      ctx.font = "600 " + fontSize + "px Inter, system-ui, sans-serif";
      metrics = measureDeliveryFooterWidth(ctx, rows);
      if (metrics.total <= maxWidth) {
        break;
      }
      fontSize -= 1;
    }

    var lineHeight = fontSize + lineGap;
    var footerCenterY = billHeight + FOOTER_HEIGHT / 2;
    var receivedY = footerCenterY - lineHeight / 2;
    var shortageY = footerCenterY + lineHeight / 2;
    var x = (billWidth - metrics.total) / 2;

    ctx.fillText(rows.receivedLabel, x, receivedY);
    ctx.fillText(rows.shortageLabel, x, shortageY);
    x += metrics.labelWidth + LABEL_GAP;

    var i;
    for (i = 0; i < rows.receivedCells.length; i += 1) {
      if (i > 0) {
        ctx.fillText(FOOTER_SEPARATOR, x, receivedY);
        ctx.fillText(FOOTER_SEPARATOR, x, shortageY);
        x += metrics.separatorWidth;
      }
      var colWidth = Math.max(
        ctx.measureText(rows.receivedCells[i]).width,
        ctx.measureText(rows.shortageCells[i]).width
      );
      ctx.fillText(rows.receivedCells[i], x, receivedY);
      ctx.fillText(rows.shortageCells[i], x, shortageY);
      x += colWidth;
    }
  }

  function bindShortageRow(rowEl, product) {
    var receivedInput = rowEl.querySelector(".upload-bill__shortage-value--received");
    var shortageInput = rowEl.querySelector(".upload-bill__shortage-value--shortage");
    var row = {
      element: rowEl,
      productId: String(product.id),
      productName: product.name,
      receivedInput: receivedInput,
      shortageInput: shortageInput,
    };

    function handleChange() {
      syncDetailsState();
    }

    if (receivedInput) receivedInput.addEventListener("input", handleChange);
    if (shortageInput) shortageInput.addEventListener("input", handleChange);
    shortageRows.push(row);
  }

  function renderProductShortageSkeleton(count) {
    if (!shortageList || !shortageSkeletonTemplate) return;
    if (shortageList.querySelector(".upload-bill__shortage-row--skeleton")) {
      shortageList.setAttribute("aria-busy", "true");
      shortageList.setAttribute("aria-label", "Loading fuel products");
      return;
    }
    shortageRows = [];
    shortageList.innerHTML = "";
    shortageList.setAttribute("aria-busy", "true");
    shortageList.setAttribute("aria-label", "Loading fuel products");

    var rowCount = count || PRODUCT_SKELETON_ROW_COUNT;
    for (var i = 0; i < rowCount; i += 1) {
      shortageList.appendChild(shortageSkeletonTemplate.content.cloneNode(true));
    }
    schedulePanelHeightSync();
  }

  function renderProductShortageRows(productList) {
    if (!shortageList) return;
    shortageRows = [];
    shortageList.innerHTML = "";

    if (!productList.length) {
      if (productLoadMessage === "Loading fuel products…") {
        return;
      }
      var emptyEl = document.createElement("p");
      emptyEl.className = "upload-bill__shortage-empty";
      emptyEl.textContent = productLoadMessage || "No fuel products available.";
      shortageList.appendChild(emptyEl);
      syncDetailsState();
      return;
    }

    if (!shortageRowTemplate) return;

    productList.forEach(function (product) {
      var fragment = shortageRowTemplate.content.cloneNode(true);
      var rowEl = fragment.querySelector(".upload-bill__shortage-row");
      if (!rowEl) return;
      rowEl.dataset.productId = String(product.id);
      var labelEl = rowEl.querySelector(".upload-bill__shortage-fuel-label");
      var receivedInput = rowEl.querySelector(".upload-bill__shortage-value--received");
      var shortageInput = rowEl.querySelector(".upload-bill__shortage-value--shortage");
      if (labelEl) labelEl.textContent = product.name;
      if (receivedInput) {
        receivedInput.setAttribute("aria-label", "Received amount for " + product.name);
      }
      if (shortageInput) {
        shortageInput.setAttribute("aria-label", "Shortage amount for " + product.name);
      }
      shortageList.appendChild(fragment);
      bindShortageRow(shortageList.lastElementChild, product);
    });

    syncDetailsState();
    schedulePanelHeightSync();
  }

  function detailsValidationMessage() {
    syncDetailsState();
    var missingStation = !detailsState.platformNo;
    var missingShipment = !detailsState.shipmentNo;
    var missingReceived = !hasReceivedFuelEntry();
    if (!missingStation && !missingShipment && !missingReceived) {
      return "";
    }
    if (missingStation && missingShipment) {
      return "Select a Fuel Station No. and enter a Shipment No. to continue.";
    }
    if (missingStation) {
      return "Select a Fuel Station No. to continue.";
    }
    if (missingShipment) {
      return "Enter a Shipment No. to continue.";
    }
    return "Enter at least one Received fuel amount to continue.";
  }

  function validateDetails() {
    if (supervisorBlocked) {
      return false;
    }
    return !detailsValidationMessage();
  }

  function revokeOriginalUrl() {
    if (originalObjectUrl) {
      URL.revokeObjectURL(originalObjectUrl);
      originalObjectUrl = null;
    }
  }

  function revokeCroppedPreviewUrl() {
    if (croppedPreviewUrl) {
      revokePreviewUrl(croppedPreviewUrl);
      croppedPreviewUrl = null;
    }
  }

  function revokeCompositePreviewUrl() {
    if (compositePreviewUrl) {
      revokePreviewUrl(compositePreviewUrl);
      compositePreviewUrl = null;
    }
  }

  function resetInputs() {
    if (cameraInput) cameraInput.value = "";
    if (uploadInput) uploadInput.value = "";
  }

  function retakePhoto() {
    revokeOriginalUrl();
    revokeCroppedPreviewUrl();
    revokeCompositePreviewUrl();
    croppedBlob = null;
    compositeBlob = null;
    compositeCanvas = null;
    sourceImage = null;
    corners = null;
    activeCornerKey = null;
    resetInputs();
    if (previewCropped) {
      previewCropped.removeAttribute("src");
      previewCropped.hidden = true;
    }
    if (reviewComposite) {
      reviewComposite.removeAttribute("src");
    }
    setReviewPreviewZoomable(false);
    closeReviewPreview();
    updateCapturePreviewState();
    setStatus("");
    showStep(stepCapture);
    if (!allowFileUpload) {
      if (cameraInput) cameraInput.click();
    } else if (btnCapture) {
      toggleCaptureMenu(btnCapture);
    }
  }

  function waitForOpenCv() {
    if (typeof cv !== "undefined" && cv.Mat) {
      return Promise.resolve();
    }
    if (!cvReadyPromise) {
      cvReadyPromise = new Promise(function (resolve, reject) {
        var attempts = 0;
        var maxAttempts = 200;
        var interval = setInterval(function () {
          attempts += 1;
          if (typeof cv !== "undefined" && cv.Mat) {
            clearInterval(interval);
            resolve();
            return;
          }
          if (attempts >= maxAttempts) {
            clearInterval(interval);
            reject(new Error("Document scanner failed to load. Please refresh and try again."));
          }
        }, 100);
      });
    }
    return cvReadyPromise;
  }

  function waitForJscanify() {
    if (typeof jscanify !== "undefined") {
      return Promise.resolve();
    }
    if (!jscanifyReadyPromise) {
      jscanifyReadyPromise = new Promise(function (resolve, reject) {
        var attempts = 0;
        var maxAttempts = 200;
        var interval = setInterval(function () {
          attempts += 1;
          if (typeof jscanify !== "undefined") {
            clearInterval(interval);
            resolve();
            return;
          }
          if (attempts >= maxAttempts) {
            clearInterval(interval);
            reject(
              new Error(
                "Document scanner library failed to load. Please refresh and try again."
              )
            );
          }
        }, 100);
      });
    }
    return jscanifyReadyPromise;
  }

  function validateFile(file) {
    if (!file) {
      return "No file selected.";
    }
    if (ALLOWED_TYPES.indexOf(file.type) === -1) {
      return "Unsupported file type. Use JPG, PNG, or WebP.";
    }
    if (file.size > MAX_BYTES) {
      return "File size exceeds 10 MB.";
    }
    return null;
  }

  function loadImageFromFile(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        resolve({ img: img, url: url });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Unable to read the selected image."));
      };
      img.src = url;
    });
  }

  function dataUrlToBlob(dataUrl, type) {
    var parts = dataUrl.split(",");
    var mimeType = type || "image/jpeg";
    if (parts[0] && parts[0].indexOf("data:") >= 0) {
      var mimeMatch = parts[0].match(/data:([^;]+)/);
      if (mimeMatch) {
        mimeType = mimeMatch[1];
      }
    }
    var binary = atob(parts[1]);
    var len = binary.length;
    var bytes = new Uint8Array(len);
    for (var i = 0; i < len; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mimeType });
  }

  function canvasToBlob(canvas, type) {
    var mimeType = type || "image/jpeg";
    return new Promise(function (resolve, reject) {
      canvas.toBlob(function (blob) {
        if (blob) {
          resolve(blob);
          return;
        }
        try {
          var dataUrl = canvas.toDataURL(mimeType, 0.92);
          resolve(dataUrlToBlob(dataUrl, mimeType));
        } catch (err) {
          reject(new Error("Unable to prepare cropped image."));
        }
      }, mimeType, 0.92);
    });
  }

  function loadImageFromBlob(blob) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        resolve({ img: img, url: url });
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error("Unable to load cropped image."));
      };
      img.src = url;
    });
  }

  function renderCompositeBillImage(blob) {
    return loadImageFromBlob(blob).then(function (loaded) {
      var img = loaded.img;
      var billWidth = img.naturalWidth;
      var billHeight = img.naturalHeight;
      var canvas = document.createElement("canvas");
      canvas.width = billWidth;
      canvas.height = billHeight + FOOTER_HEIGHT;
      var ctx = canvas.getContext("2d");
      if (!ctx) {
        URL.revokeObjectURL(loaded.url);
        throw new Error("Unable to prepare review image.");
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, billWidth, billHeight);

      ctx.fillStyle = "#f3f4f6";
      ctx.fillRect(0, billHeight, billWidth, FOOTER_HEIGHT);
      syncDetailsState();
      drawAlignedDeliveryFooter(ctx, detailsState.shortages, billWidth, billHeight);

      URL.revokeObjectURL(loaded.url);
      return canvas;
    });
  }

  function ensureJsPdf() {
    if (window.jspdf && window.jspdf.jsPDF) {
      return Promise.resolve();
    }
    if (!jspdfReadyPromise) {
      jspdfReadyPromise = new Promise(function (resolve, reject) {
        var script = document.createElement("script");
        script.src = "/vendor/jspdf.umd.min.js";
        script.onload = resolve;
        script.onerror = function () {
          reject(new Error("PDF library failed to load."));
        };
        document.head.appendChild(script);
      });
    }
    return jspdfReadyPromise;
  }

  function canvasToPdfBlob(canvas) {
    return ensureJsPdf().then(function () {
      var jsPDF = window.jspdf.jsPDF;
      var pxToMm = 0.264583;
      var widthMm = canvas.width * pxToMm;
      var heightMm = canvas.height * pxToMm;
      var orientation = canvas.width > canvas.height ? "landscape" : "portrait";
      var pdf = new jsPDF({
        orientation: orientation,
        unit: "mm",
        format: [widthMm, heightMm],
      });
      var imgData = canvas.toDataURL("image/jpeg", 0.92);
      pdf.addImage(imgData, "JPEG", 0, 0, widthMm, heightMm);
      return pdf.output("blob");
    });
  }

  function getCompositeCanvasForSubmit() {
    if (compositeCanvas) {
      return Promise.resolve(compositeCanvas);
    }
    if (!croppedBlob) {
      return Promise.reject(new Error("No bill to send."));
    }
    return renderCompositeBillImage(croppedBlob).then(function (canvas) {
      compositeCanvas = canvas;
      return canvas;
    });
  }

  function cloneCorners(source) {
    return {
      topLeftCorner: { x: source.topLeftCorner.x, y: source.topLeftCorner.y },
      topRightCorner: { x: source.topRightCorner.x, y: source.topRightCorner.y },
      bottomLeftCorner: {
        x: source.bottomLeftCorner.x,
        y: source.bottomLeftCorner.y,
      },
      bottomRightCorner: {
        x: source.bottomRightCorner.x,
        y: source.bottomRightCorner.y,
      },
    };
  }

  function defaultInsetCorners(img) {
    var w = img.naturalWidth;
    var h = img.naturalHeight;
    var insetX = w * 0.1;
    var insetY = h * 0.1;
    return {
      topLeftCorner: { x: insetX, y: insetY },
      topRightCorner: { x: w - insetX, y: insetY },
      bottomLeftCorner: { x: insetX, y: h - insetY },
      bottomRightCorner: { x: w - insetX, y: h - insetY },
    };
  }

  function detectAutoCorners(img) {
    if (typeof jscanify === "undefined" || typeof cv === "undefined") {
      return null;
    }
    var scanner = new jscanify();
    var mat = cv.imread(img);
    var contour = scanner.findPaperContour(mat);
    var detected = null;
    if (contour) {
      detected = scanner.getCornerPoints(contour);
      if (
        !detected.topLeftCorner ||
        !detected.topRightCorner ||
        !detected.bottomLeftCorner ||
        !detected.bottomRightCorner
      ) {
        detected = null;
      }
    }
    mat.delete();
    return detected;
  }

  function detectAndCrop(img, cornerPoints) {
    if (typeof jscanify === "undefined") {
      throw new Error("Document scanner library failed to load.");
    }
    var scanner = new jscanify();
    var croppedCanvas = scanner.extractPaper(
      img,
      OUTPUT_WIDTH,
      OUTPUT_HEIGHT,
      cornerPoints || undefined
    );
    if (!croppedCanvas || !croppedCanvas.width || !croppedCanvas.height) {
      return null;
    }
    return croppedCanvas;
  }

  function clampCorner(point, img) {
    return {
      x: Math.max(0, Math.min(img.naturalWidth, point.x)),
      y: Math.max(0, Math.min(img.naturalHeight, point.y)),
    };
  }

  function imageToDisplay(point) {
    return {
      x: point.x / adjustScaleX,
      y: point.y / adjustScaleY,
    };
  }

  function displayToImage(x, y) {
    return {
      x: x * adjustScaleX,
      y: y * adjustScaleY,
    };
  }

  function getCanvasPoint(event) {
    var rect = adjustCanvas.getBoundingClientRect();
    var scaleX = adjustCanvas.width / rect.width;
    var scaleY = adjustCanvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function getCornerHitRadius() {
    if (!adjustCanvas) return CORNER_HIT_RADIUS;
    var rect = adjustCanvas.getBoundingClientRect();
    if (!rect.width || !adjustCanvas.width) return CORNER_HIT_RADIUS;
    var displayScale = rect.width / adjustCanvas.width;
    if (!displayScale) return CORNER_HIT_RADIUS;
    return CORNER_HIT_RADIUS / displayScale;
  }

  function findCornerAt(displayX, displayY) {
    var nearestKey = null;
    var nearestDist = getCornerHitRadius();
    CORNER_KEYS.forEach(function (key) {
      if (!corners || !corners[key]) return;
      var displayPoint = imageToDisplay(corners[key]);
      var dx = displayPoint.x - displayX;
      var dy = displayPoint.y - displayY;
      var dist = Math.hypot(dx, dy);
      if (dist <= nearestDist) {
        nearestDist = dist;
        nearestKey = key;
      }
    });
    return nearestKey;
  }

  function drawAdjustCanvas() {
    if (!adjustCanvas || !sourceImage || !corners) return;
    var ctx = adjustCanvas.getContext("2d");
    if (!ctx) return;

    ctx.clearRect(0, 0, adjustCanvas.width, adjustCanvas.height);
    ctx.drawImage(sourceImage, 0, 0, adjustCanvas.width, adjustCanvas.height);

    var displayPoints = CORNER_KEYS.map(function (key) {
      return imageToDisplay(corners[key]);
    });

    ctx.save();
    ctx.strokeStyle = getComputedStyle(document.documentElement)
      .getPropertyValue("--primary")
      .trim() || "#2563eb";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(displayPoints[0].x, displayPoints[0].y);
    for (var i = 1; i < displayPoints.length; i += 1) {
      ctx.lineTo(displayPoints[i].x, displayPoints[i].y);
    }
    ctx.closePath();
    ctx.stroke();

    displayPoints.forEach(function (point, index) {
      var key = CORNER_KEYS[index];
      var isActive = key === activeCornerKey;
      ctx.beginPath();
      ctx.fillStyle = isActive ? "#ffffff" : "#ffffff";
      ctx.strokeStyle = isActive ? "#1d4ed8" : "#2563eb";
      ctx.lineWidth = isActive ? 3 : 2;
      ctx.arc(point.x, point.y, HANDLE_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
  }

  function sizeAdjustCanvas() {
    if (!adjustCanvas || !sourceImage || !adjustStage) return;
    var maxWidth = adjustStage.clientWidth;
    var maxHeight = adjustStage.clientHeight;
    if (!maxWidth || !maxHeight) return;
    var scale = Math.min(
      1,
      maxWidth / sourceImage.naturalWidth,
      maxHeight / sourceImage.naturalHeight
    );
    adjustCanvas.width = Math.max(1, Math.round(sourceImage.naturalWidth * scale));
    adjustCanvas.height = Math.max(1, Math.round(sourceImage.naturalHeight * scale));
    adjustScaleX = sourceImage.naturalWidth / adjustCanvas.width;
    adjustScaleY = sourceImage.naturalHeight / adjustCanvas.height;
  }

  function bindAdjustCanvasEvents() {
    if (!adjustCanvas || adjustListenersBound) return;
    adjustListenersBound = true;

    adjustCanvas.addEventListener("pointerdown", function (event) {
      if (!corners) return;
      var point = getCanvasPoint(event);
      var hitKey = findCornerAt(point.x, point.y);
      if (!hitKey) return;
      activeCornerKey = hitKey;
      adjustCanvas.setPointerCapture(event.pointerId);
      drawAdjustCanvas();
      event.preventDefault();
    });

    adjustCanvas.addEventListener("pointermove", function (event) {
      if (!activeCornerKey || !corners || !sourceImage) return;
      var point = getCanvasPoint(event);
      var imagePoint = displayToImage(point.x, point.y);
      corners[activeCornerKey] = clampCorner(imagePoint, sourceImage);
      drawAdjustCanvas();
      event.preventDefault();
    });

    function endDrag(event) {
      if (!activeCornerKey) return;
      activeCornerKey = null;
      if (adjustCanvas.hasPointerCapture(event.pointerId)) {
        adjustCanvas.releasePointerCapture(event.pointerId);
      }
      drawAdjustCanvas();
    }

    adjustCanvas.addEventListener("pointerup", endDrag);
    adjustCanvas.addEventListener("pointercancel", endDrag);
  }

  function showAdjustStep(message) {
    if (!sourceImage) return;
    if (!corners) {
      corners = defaultInsetCorners(sourceImage);
    }
    showStep(stepAdjust);
    setStatus(message || "");
    sizeAdjustCanvas();
    bindAdjustCanvasEvents();
    drawAdjustCanvas();
    window.requestAnimationFrame(function () {
      sizeAdjustCanvas();
      drawAdjustCanvas();
    });
  }

  function showPreviewFromBlob(blob, goToReview) {
    croppedBlob = blob;
    compositeBlob = null;
    compositeCanvas = null;
    revokeCroppedPreviewUrl();
    revokeCompositePreviewUrl();
    blobToPreviewUrl(blob)
      .then(function (url) {
        croppedPreviewUrl = url;
        if (previewCropped) previewCropped.src = url;
        updateCapturePreviewState();
        if (goToReview) {
          showReviewStep();
        } else {
          showStep(stepCapture);
          setStatus("");
        }
      })
      .catch(function (err) {
        setStatus(err.message || "Unable to display preview image.", true);
        updateCapturePreviewState();
        if (!goToReview) {
          showStep(stepCapture);
        }
      });
  }

  function continueFromDetails() {
    if (supervisorBlocked) {
      setStatus("No Fuel Station No. assigned. Contact your administrator.", true);
      return;
    }
    if (!validateDetails()) {
      setStatus(
        detailsValidationMessage() || "Enter the required shipment details to continue.",
        true
      );
      return;
    }
    setStatus("");
    updateCapturePreviewState();
    showStep(stepCapture);
  }

  function showReviewStep() {
    if (supervisorBlocked) {
      setStatus("No Fuel Station No. assigned. Contact your administrator.", true);
      return;
    }
    if (!croppedBlob) {
      setStatus("Capture a bill image before continuing.", true);
      return;
    }

    if (btnConfirm) btnConfirm.disabled = true;
    setStatus("Preparing review image…");

    renderCompositeBillImage(croppedBlob)
      .then(function (canvas) {
        compositeCanvas = canvas;
        if (isIosPreviewDevice()) {
          revokeCompositePreviewUrl();
          compositePreviewUrl = canvas.toDataURL(outputType, 0.92);
          if (reviewComposite) reviewComposite.src = compositePreviewUrl;
        }
        return canvasToBlob(canvas, outputType);
      })
      .then(function (blob) {
        compositeBlob = blob;
        if (!isIosPreviewDevice()) {
          revokeCompositePreviewUrl();
          compositePreviewUrl = URL.createObjectURL(blob);
          if (reviewComposite) reviewComposite.src = compositePreviewUrl;
        }
        setReviewPreviewZoomable(true);
        setStatus("");
        showStep(stepReview);
      })
      .catch(function (err) {
        setStatus(err.message || "Unable to prepare review image.", true);
      })
      .finally(function () {
        if (btnConfirm) btnConfirm.disabled = !croppedBlob;
      });
  }

  function continueToReview() {
    if (supervisorBlocked) {
      setStatus("No Fuel Station No. assigned. Contact your administrator.", true);
      return;
    }
    if (!croppedBlob) {
      setStatus("Capture a bill image before continuing.", true);
      return;
    }
    showReviewStep();
  }

  function applyManualCrop() {
    if (!sourceImage || !corners) {
      setStatus("No image to crop.", true);
      return;
    }

    btnApplyCrop.disabled = true;
    setStatus("");

    try {
      var croppedCanvas = detectAndCrop(sourceImage, corners);
      if (!croppedCanvas) {
        setStatus("Unable to crop with these corners. Adjust and try again.", true);
        btnApplyCrop.disabled = false;
        return;
      }
      canvasToBlob(croppedCanvas, outputType)
        .then(function (blob) {
          showPreviewFromBlob(blob);
        })
        .catch(function (err) {
          setStatus(err.message || "Unable to prepare cropped image.", true);
        })
        .finally(function () {
          btnApplyCrop.disabled = false;
        });
    } catch (err) {
      btnApplyCrop.disabled = false;
      setStatus(err.message || "Unable to crop image.", true);
    }
  }

  function processFile(file) {
    var validationError = validateFile(file);
    if (validationError) {
      setStatus(validationError, true);
      return;
    }

    outputType = file.type === "image/png" ? "image/png" : "image/jpeg";
    setStatus("");
    showStep(stepProcessing);
    if (processingText) {
      processingText.textContent = "Loading document scanner…";
    }

    waitForOpenCv()
      .then(function () {
        if (processingText) {
          processingText.textContent = "Loading scanner…";
        }
        return waitForJscanify();
      })
      .then(function () {
        if (processingText) {
          processingText.textContent = "Detecting document edges…";
        }
        return loadImageFromFile(file);
      })
      .then(function (loaded) {
        revokeOriginalUrl();
        originalObjectUrl = loaded.url;
        sourceImage = loaded.img;

        var autoCorners = detectAutoCorners(sourceImage);
        corners = autoCorners ? cloneCorners(autoCorners) : null;

        var croppedCanvas = detectAndCrop(sourceImage, corners);
        if (!croppedCanvas) {
          if (!corners) {
            corners = defaultInsetCorners(sourceImage);
          }
          showAdjustStep(
            "Could not detect document edges automatically. Drag the corners to fit your document."
          );
          return null;
        }

        return canvasToBlob(croppedCanvas, outputType).then(function (blob) {
          showPreviewFromBlob(blob);
        });
      })
      .catch(function (err) {
        revokeOriginalUrl();
        sourceImage = null;
        corners = null;
        resetInputs();
        showStep(stepCapture);
        setStatus(err.message || "Something went wrong. Please try again.", true);
      });
  }

  function sourceImageToBlob() {
    if (!sourceImage) return Promise.resolve(null);
    if (window.BillImage && window.BillImage.imageToBlob) {
      return window.BillImage.imageToBlob(sourceImage, outputType || "image/jpeg");
    }
    var canvas = document.createElement("canvas");
    canvas.width = sourceImage.naturalWidth;
    canvas.height = sourceImage.naturalHeight;
    var ctx = canvas.getContext("2d");
    if (!ctx) return Promise.reject(new Error("Unable to export original image."));
    ctx.drawImage(sourceImage, 0, 0);
    return canvasToBlob(canvas, outputType || "image/jpeg");
  }

  function submitBill() {
    if (supervisorBlocked) {
      setStatus("No Fuel Station No. assigned. Contact your administrator.", true);
      return;
    }
    if (!compositeCanvas && !compositeBlob && !croppedBlob) {
      setStatus("No bill to send.", true);
      return;
    }

    if (btnSendReview) btnSendReview.disabled = true;
    setStatus("");
    setSubmitProgressVisible(true);

    getCompositeCanvasForSubmit()
      .then(function (canvas) {
        return canvasToPdfBlob(canvas);
      })
      .then(function (pdfBlob) {
        syncDetailsState();
        return sourceImageToBlob().then(function (originalBlob) {
          var formData = new FormData();
          formData.append("document", pdfBlob, "bill.pdf");
          formData.append("shipmentNo", detailsState.shipmentNo || "");
          formData.append("platformNo", detailsState.platformNo || "");
          if (originalBlob) {
            formData.append("originalImage", originalBlob, "original.jpg");
          }
          if (corners) {
            formData.append("cropCorners", JSON.stringify(corners));
          }
          formData.append("shortages", JSON.stringify(detailsState.shortages || []));

          return bolFetch("/api/documents", {
            method: "POST",
            body: formData,
          });
        });
      })
      .then(function (result) {
        if (!result.ok) {
          throw new Error(
            (result.data && result.data.error) || "Unable to submit bill."
          );
        }
        var data = result.data || {};
        if (successMessage) {
          successMessage.textContent =
            data.message || "Bill submitted successfully.";
        }
        showStep(stepSuccess);
      })
      .catch(function () {
        showStep(stepReview);
        showEmailFailedModal();
      })
      .finally(function () {
        setSubmitProgressVisible(false);
        if (btnSendReview) btnSendReview.disabled = false;
      });
  }

  function handleFileInputChange(event) {
    var file = event.target.files && event.target.files[0];
    if (!file) return;
    processFile(file);
  }

  if (cameraInput) {
    cameraInput.addEventListener("change", handleFileInputChange);
  }
  if (uploadInput) {
    uploadInput.addEventListener("change", handleFileInputChange);
  }
  if (btnContinueDetails) {
    btnContinueDetails.addEventListener("click", continueFromDetails);
  }
  [
    { el: indicatorDetails, step: stepDetails },
    { el: indicatorCapture, step: stepCapture },
    { el: indicatorReview, step: stepReview },
  ].forEach(function (item) {
    if (!item.el) return;
    item.el.addEventListener("click", function () {
      navigateToStep(item.step);
    });
  });
  if (fuelStationSearchInput) {
    fuelStationSearchInput.addEventListener("click", function () {
      if (stationPickerLocked || supervisorBlocked) return;
      openStationMenu();
    });
    fuelStationSearchInput.addEventListener("input", function () {
      if (stationPickerLocked || supervisorBlocked) return;
      if (
        selectedFuelStation &&
        trimValue(fuelStationSearchInput.value) !== formatFuelStationLabel(selectedFuelStation)
      ) {
        clearSelectedFuelStation();
      }
      if (fuelStationMenu && fuelStationMenu.hidden) {
        openStationMenu();
      } else {
        renderStationResults(fuelStationSearchInput.value);
      }
    });
    fuelStationSearchInput.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeStationMenu();
        return;
      }
      if (event.key === "Enter") {
        var firstResult = fuelStationResults
          ? fuelStationResults.querySelector(".upload-bill__station-result[data-station-id]")
          : null;
        if (firstResult) {
          event.preventDefault();
          firstResult.click();
        }
      }
    });
  }
  if (fuelStationTrigger) {
    fuelStationTrigger.addEventListener("click", function (event) {
      if (stationPickerLocked || supervisorBlocked) return;
      event.preventDefault();
      event.stopPropagation();
      if (fuelStationMenu && !fuelStationMenu.hidden) {
        closeStationMenu();
        return;
      }
      openStationMenu();
      if (fuelStationSearchInput) {
        fuelStationSearchInput.focus();
      }
    });
  }
  document.addEventListener("click", function (event) {
    if (
      !event.target.closest(".upload-bill__station-picker") &&
      !event.target.closest("#fuel-station-menu")
    ) {
      closeStationMenu();
    }
    if (
      !event.target.closest("#btn-capture") &&
      !event.target.closest("#capture-menu-panel")
    ) {
      closeCaptureMenu();
    }
  });
  if (shipmentNoInput) {
    shipmentNoInput.addEventListener("input", function () {
      syncDetailsState();
    });
  }
  if (btnConfirm) {
    btnConfirm.addEventListener("click", continueToReview);
  }
  if (btnSendReview) {
    btnSendReview.addEventListener("click", openSendConfirmModal);
  }
  if (btnBackToCapture) {
    btnBackToCapture.addEventListener("click", function () {
      setStatus("");
      showStep(stepCapture);
    });
  }
  if (btnBackToDetails) {
    btnBackToDetails.addEventListener("click", function () {
      setStatus("");
      closeCaptureMenu();
      showStep(stepDetails);
    });
  }
  if (btnPreviewAdjust) {
    btnPreviewAdjust.addEventListener("click", function () {
      showAdjustStep("");
    });
  }
  if (btnApplyCrop) {
    btnApplyCrop.addEventListener("click", applyManualCrop);
  }
  if (btnRetakeAdjust) {
    btnRetakeAdjust.addEventListener("click", retakePhoto);
  }
  captureMenuTriggers.forEach(function (btn) {
    if (!btn) return;
    btn.addEventListener("click", function (event) {
      event.stopPropagation();
      if (!allowFileUpload) {
        closeCaptureMenu();
        if (cameraInput) cameraInput.click();
        return;
      }
      toggleCaptureMenu(btn);
    });
  });
  if (btnCaptureCamera) {
    btnCaptureCamera.addEventListener("click", function () {
      closeCaptureMenu();
      if (cameraInput) cameraInput.click();
    });
  }
  if (btnCaptureUpload) {
    btnCaptureUpload.addEventListener("click", function () {
      closeCaptureMenu();
      if (uploadInput) uploadInput.click();
    });
  }
  if (reviewComposite) {
    var reviewFrame = reviewComposite.closest(".upload-bill__preview-frame");
    reviewComposite.addEventListener("click", function () {
      openReviewPreview();
    });
    if (reviewFrame) {
      reviewFrame.addEventListener("keydown", function (event) {
        if (!reviewFrame.classList.contains("is-zoomable")) return;
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openReviewPreview();
        }
      });
    }
  }
  if (btnPreviewExpand) {
    btnPreviewExpand.addEventListener("click", function (event) {
      event.stopPropagation();
      openCapturePreview();
    });
  }
  if (btnReviewExpand) {
    btnReviewExpand.addEventListener("click", function (event) {
      event.stopPropagation();
      openReviewPreview();
    });
  }
  if (previewCropped) {
    previewCropped.addEventListener("click", function () {
      openCapturePreview();
    });
  }
  if (previewFrame) {
    previewFrame.addEventListener("keydown", function (event) {
      if (!previewFrame.classList.contains("is-zoomable")) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openCapturePreview();
      }
    });
  }
  if (sendConfirmModal) {
    if (btnConfirmSend) {
      btnConfirmSend.addEventListener("click", function () {
        closeSendConfirmModal();
        submitBill();
      });
    }
    if (btnCloseSendConfirm) {
      btnCloseSendConfirm.addEventListener("click", closeSendConfirmModal);
    }
    var btnCancelSend = document.getElementById("btn-cancel-send");
    if (btnCancelSend) btnCancelSend.addEventListener("click", closeSendConfirmModal);
    sendConfirmModal.querySelectorAll("[data-send-confirm-close]").forEach(function (el) {
      el.addEventListener("click", closeSendConfirmModal);
    });
  }
  if (emailFailedModal) {
    if (btnCloseEmailFailed) {
      btnCloseEmailFailed.addEventListener("click", closeEmailFailedModal);
    }
    if (btnOkEmailFailed) {
      btnOkEmailFailed.addEventListener("click", closeEmailFailedModal);
    }
    emailFailedModal.querySelectorAll("[data-email-failed-close]").forEach(function (el) {
      el.addEventListener("click", closeEmailFailedModal);
    });
  }
  if (reviewPreviewModal) {
    reviewPreviewModal.querySelectorAll("[data-review-preview-close]").forEach(function (el) {
      el.addEventListener("click", function () {
        closeReviewPreview();
      });
    });
  }
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") {
      closeSendConfirmModal();
      closeEmailFailedModal();
      closeReviewPreview();
      closeCaptureMenu();
    }
  });

  var panelHeightResizeTimer = null;
  window.addEventListener("resize", function () {
    if (stepAdjust && !stepAdjust.hidden) {
      sizeAdjustCanvas();
      drawAdjustCanvas();
    }
    if (panelHeightResizeTimer) {
      window.clearTimeout(panelHeightResizeTimer);
    }
    panelHeightResizeTimer = window.setTimeout(function () {
      panelHeightResizeTimer = null;
      schedulePanelHeightSync();
    }, 150);
  });

  setupMobileKeyboardSupport();
  schedulePanelHeightSync();

  if (btnLogout) {
    btnLogout.addEventListener("click", function () {
      bolFetch("/api/logout", {
        method: "POST",
        body: "{}",
      }).finally(function () {
        window.location.href = "/login/";
      });
    });
  }

  function getBootstrapUser() {
    var bootstrap = window.__UPLOAD_BILL_BOOTSTRAP__;
    return bootstrap && bootstrap.user ? bootstrap.user : null;
  }

  function initializeUploadBill(user) {
    if (!user || !canUseUploadBill(user)) {
      window.location.href = window.PortalAuthz
        ? window.PortalAuthz.homePath(user)
        : "/login/";
      return Promise.resolve(null);
    }

    currentUser = user;
    if (uploadBillMain) {
      uploadBillMain.hidden = false;
    }
    if (btnLogout) {
      btnLogout.hidden = false;
    }

    applyAssignedStation(user);
    showStep(stepDetails);

    return Promise.all([
      user.can_have_platform ? Promise.resolve() : loadFuelStations(),
      loadProducts(),
    ]).then(function () {
      updateCapturePreviewState();
      return user;
    });
  }

  function fetchCurrentUser() {
    return bolFetch("/api/me")
      .then(function (result) {
        if (!result.ok) {
          return null;
        }
        return result.data;
      })
      .then(function (data) {
        var user = data && data.user;
        if (!user || !canUseUploadBill(user)) {
          return null;
        }
        currentUser = user;
        return user;
      });
  }

  function startUploadBill() {
    var bootstrapUser = getBootstrapUser();
    var initPromise;
    if (bootstrapUser) {
      initPromise = initializeUploadBill(bootstrapUser);
    } else {
      initPromise = fetchCurrentUser().then(function (user) {
        if (!user) {
          window.location.href = "/login/";
          return null;
        }
        return initializeUploadBill(user);
      });
    }

    initPromise.catch(function () {
      window.location.href = "/login/";
    });
  }

  startUploadBill();

  window.addEventListener("pageshow", function () {
    if (
      !currentUser ||
      !(window.PortalAuthz && window.PortalAuthz.canHavePlatform(currentUser))
    )
      return;
    fetchCurrentUser().then(function (user) {
      if (!user) return;
      currentUser = user;
      applyAssignedStation(user);
    });
  });
})();
