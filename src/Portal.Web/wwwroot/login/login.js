(function () {
  var supervisorForm = document.getElementById("supervisor-login-form");
  var phoneInputContainer = document.querySelector(
    "#supervisor-phone-group [data-phone-input]"
  );
  var phoneInput = document.getElementById("phone-number");
  var supervisorPhoneError = document.getElementById("supervisor-phone-error");
  var otpModal = document.getElementById("otp-modal");
  var otpMessage = document.getElementById("otp-modal-message");
  var otpInput = document.getElementById("otp-code");
  var otpFieldError = document.getElementById("error-otp-code");
  var otpError = document.getElementById("otp-error");
  var otpCountdown = document.getElementById("otp-countdown");
  var btnSendOtp = document.getElementById("btn-send-otp");
  var btnVerifyOtp = document.getElementById("btn-verify-otp");
  var pendingPhoneNumber = "";
  var otpTtlSeconds = 60;
  var otpCooldownSeconds = 60;
  var otpLength = 6;
  var otpCountdownTimer = null;
  var expiryRemaining = 0;
  var cooldownRemaining = 0;
  var otpActionInFlight = false;
  var OTP_NOT_CONFIGURED_ERROR =
    "There was an issue with sending the OTP, please contact the admin!";
  var OTP_SEND_FAILED_ERROR =
    "There was an issue with sending the OTP, please try again later!";
  var OTP_SEND_TIMEOUT_MS = 30000;

  function setBodyModalState(open) {
    document.body.classList.toggle("ticket-modal-open", !!open);
  }

  function otpExpiryMessage(phoneNumber) {
    return "Enter the OTP sent to " + phoneNumber + ".";
  }

  function applyFieldError(input, errorEl, message) {
    if (typeof window.setFieldError === "function") {
      window.setFieldError(input, errorEl, message);
      return;
    }
    if (!errorEl) return;
    var hasError = !!message;
    if (input) {
      input.classList.toggle("is-invalid", hasError);
      input.setAttribute("aria-invalid", hasError ? "true" : "false");
    }
    errorEl.textContent = message || "";
    errorEl.hidden = !hasError;
  }

  function hasPhoneInputApi() {
    return (
      window.PhoneInput &&
      typeof window.PhoneInput.getInput === "function" &&
      typeof window.PhoneInput.getLocalDigits === "function" &&
      typeof window.PhoneInput.getFullNumber === "function"
    );
  }

  function getSupervisorInput() {
    if (hasPhoneInputApi() && phoneInputContainer) {
      return window.PhoneInput.getInput(phoneInputContainer);
    }
    return phoneInput;
  }

  function hasOtpValue() {
    return !!(otpInput && otpInput.value.trim());
  }

  function resolveOtpAction() {
    if (hasOtpValue() && expiryRemaining > 0) return "verify";
    if (cooldownRemaining <= 0) return "resend";
    return "verify";
  }

  function updateOtpActionButton() {
    if (!btnVerifyOtp) return;
    if (otpActionInFlight) {
      btnVerifyOtp.disabled = true;
      return;
    }

    if (expiryRemaining <= 0 && cooldownRemaining > 0) {
      btnVerifyOtp.disabled = true;
      btnVerifyOtp.textContent =
        "Resend OTP in " + Math.max(1, cooldownRemaining) + "s";
      return;
    }

    btnVerifyOtp.disabled = false;
    btnVerifyOtp.textContent =
      resolveOtpAction() === "resend" ? "Resend OTP" : "Verify OTP";
  }

  function stopOtpCountdown() {
    if (otpCountdownTimer) {
      window.clearInterval(otpCountdownTimer);
      otpCountdownTimer = null;
    }
  }

  function startOtpTimers() {
    stopOtpCountdown();
    expiryRemaining = otpTtlSeconds;
    cooldownRemaining = otpCooldownSeconds;
    updateOtpActionButton();
    if (!otpCountdown) return;

    function tick() {
      if (expiryRemaining <= 0) {
        otpCountdown.textContent = "Expired";
        otpCountdown.classList.add("is-expired");
      } else {
        otpCountdown.textContent = expiryRemaining + "s";
        otpCountdown.classList.remove("is-expired");
      }

      updateOtpActionButton();

      if (expiryRemaining > 0) {
        expiryRemaining -= 1;
      }
      if (cooldownRemaining > 0) {
        cooldownRemaining -= 1;
      }
    }

    tick();
    otpCountdownTimer = window.setInterval(tick, 1000);
  }

  function openOtpModal(phoneNumber, message) {
    pendingPhoneNumber = phoneNumber;
    if (otpMessage) {
      otpMessage.textContent = message || otpExpiryMessage(phoneNumber);
    }
    otpModal.hidden = false;
    setBodyModalState(true);
    clearOtpErrors();
    otpInput.value = "";
    startOtpTimers();
    window.setTimeout(function () {
      otpInput.focus();
    }, 0);
  }

  function closeOtpModal() {
    otpModal.hidden = true;
    setBodyModalState(false);
    stopOtpCountdown();
    if (otpCountdown) {
      otpCountdown.textContent = "";
      otpCountdown.classList.remove("is-expired");
    }
    clearOtpErrors();
    otpInput.value = "";
    pendingPhoneNumber = "";
    otpActionInFlight = false;
    if (btnVerifyOtp) {
      btnVerifyOtp.disabled = false;
      btnVerifyOtp.textContent = "Verify OTP";
    }
    expiryRemaining = 0;
    cooldownRemaining = 0;
  }

  function showSupervisorError(message) {
    applyFieldError(getSupervisorInput(), supervisorPhoneError, message);
  }

  function clearSupervisorErrors() {
    applyFieldError(getSupervisorInput(), supervisorPhoneError, "");
  }

  function clearOtpErrors() {
    otpError.textContent = "";
    applyFieldError(otpInput, otpFieldError, "");
  }

  function redirectForUser(user) {
    // The Daily Sales site serves this page too and sends supervisors to its own home.
    var site = window.__SUPERVISOR_SITE__;
    if (site && site.home) {
      window.location.href = site.home;
      return;
    }
    window.location.href = window.PortalAuthz
      ? window.PortalAuthz.homePath(user)
      : "/login/";
  }

  function requestOtp(phoneNumber) {
    if (typeof window.bolFetch !== "function") {
      return Promise.reject(new Error("Login API is unavailable"));
    }
    var abortController = new AbortController();
    var timeoutId = window.setTimeout(function () {
      abortController.abort();
    }, OTP_SEND_TIMEOUT_MS);
    return window.bolFetch("/api/login/operator/request-otp", {
      method: "POST",
      body: JSON.stringify({ phone_number: phoneNumber }),
      signal: abortController.signal,
    }).finally(function () {
      window.clearTimeout(timeoutId);
    });
  }

  function handleInitialOtpSubmit(event) {
    event.preventDefault();
    clearSupervisorErrors();

    var localDigits = hasPhoneInputApi()
      ? window.PhoneInput.getLocalDigits(phoneInputContainer)
      : phoneInput
        ? (phoneInput.value || "").replace(/\D+/g, "")
        : "";

    if (!localDigits) {
      showSupervisorError("Please enter your phone number");
      return;
    }
    if (localDigits.length !== 8) {
      showSupervisorError("Phone number must be 8 digits");
      return;
    }

    var phoneNumber = hasPhoneInputApi()
      ? window.PhoneInput.getFullNumber(phoneInputContainer)
      : phoneInput
        ? phoneInput.value.trim()
        : "";

    if (!btnSendOtp) return;
    btnSendOtp.disabled = true;
    btnSendOtp.textContent = "Sending OTP...";

    Promise.resolve()
      .then(function () {
        return requestOtp(phoneNumber);
      })
      .then(function (result) {
        if (!result.ok) {
          showSupervisorError(
            (result.data && result.data.error) || OTP_SEND_FAILED_ERROR
          );
          return;
        }
        openOtpModal(
          phoneNumber,
          result.data && result.data.message
            ? result.data.message
            : undefined
        );
      })
      .catch(function (error) {
        if (error && error.name === "AbortError") {
          showSupervisorError(OTP_SEND_FAILED_ERROR);
          return;
        }
        showSupervisorError(OTP_SEND_FAILED_ERROR);
      })
      .finally(function () {
        btnSendOtp.disabled = false;
        btnSendOtp.textContent = "Send OTP";
      });
  }

  if (supervisorForm) {
    supervisorForm.addEventListener("submit", handleInitialOtpSubmit);
  }
  if (btnSendOtp) {
    btnSendOtp.addEventListener("click", handleInitialOtpSubmit);
  }

  if (typeof window.bolFetch === "function") {
    window.bolFetch("/api/portal-settings")
      .then(function (result) {
        if (!result.ok) return null;
        return result.data;
      })
      .then(function (data) {
        var ttl = data && data.settings && data.settings.otp_ttl_seconds;
        if (typeof ttl === "number" && ttl > 0) {
          otpTtlSeconds = ttl;
        }
        var cooldown = data && data.settings && data.settings.otp_cooldown_seconds;
        if (typeof cooldown === "number" && cooldown > 0) {
          otpCooldownSeconds = cooldown;
        }
        var length = data && data.settings && data.settings.otp_length;
        if (typeof length === "number" && length > 0) {
          otpLength = length;
          if (otpInput) {
            otpInput.maxLength = otpLength;
          }
        }
      })
      .catch(function () {});
  }

  if (
    window.PhoneInput &&
    phoneInputContainer &&
    typeof window.PhoneInput.init === "function"
  ) {
    try {
      window.PhoneInput.init(phoneInputContainer, {
        id: "phone-number",
        name: "phoneNumber",
        required: true,
        inputAttributes: {
          "aria-describedby": "supervisor-phone-error",
        },
      })
        .then(function () {
          phoneInput = window.PhoneInput.getInput(phoneInputContainer);
        })
        .catch(function () {});
    } catch (error) {}
  }

  if (typeof window.bolFetch === "function") {
    window.bolFetch("/api/me")
      .then(function (result) {
        if (!result.ok) return null;
        return result.data;
      })
      .then(function (data) {
        if (data && data.user) redirectForUser(data.user);
      })
      .catch(function () {});
  }

  function verifyOtp() {
    if (otpActionInFlight) return;
    clearOtpErrors();

    if (!pendingPhoneNumber) {
      otpError.textContent = "Start again and request a new OTP";
      return;
    }

    var otp = otpInput.value.trim();
    if (!otp) {
      applyFieldError(otpInput, otpFieldError, "Please enter the OTP");
      return;
    }

    otpActionInFlight = true;
    if (btnVerifyOtp) {
      btnVerifyOtp.disabled = true;
      btnVerifyOtp.textContent = "Verifying...";
    }

    Promise.resolve()
      .then(function () {
        if (typeof window.bolFetch !== "function") {
          throw new Error("Login API is unavailable");
        }
        return window.bolFetch("/api/login/operator/verify-otp", {
          method: "POST",
          body: JSON.stringify({
            phone_number: pendingPhoneNumber,
            otp: otp,
          }),
        });
      })
      .then(function (result) {
        if (!result.ok) {
          otpError.textContent =
            (result.data && result.data.error) || "OTP verification failed";
          return;
        }
        closeOtpModal();
        redirectForUser(result.data.user);
      })
      .catch(function () {
        otpError.textContent = "Unable to connect to the server";
      })
      .finally(function () {
        otpActionInFlight = false;
        if (btnVerifyOtp) {
          btnVerifyOtp.disabled = false;
          btnVerifyOtp.textContent = "Verify OTP";
        }
        updateOtpActionButton();
      });
  }

  function resendOtp() {
    if (otpActionInFlight || cooldownRemaining > 0) return;
    clearOtpErrors();

    if (!pendingPhoneNumber) {
      otpError.textContent = "Start again and request a new OTP";
      return;
    }

    otpActionInFlight = true;
    if (btnVerifyOtp) {
      btnVerifyOtp.disabled = true;
      btnVerifyOtp.textContent = "Sending...";
    }

    requestOtp(pendingPhoneNumber)
      .then(function (result) {
        if (!result.ok) {
          otpError.textContent =
            (result.data && result.data.error) || OTP_SEND_FAILED_ERROR;
          return;
        }
        clearOtpErrors();
        otpInput.value = "";
        if (otpMessage) {
          otpMessage.textContent =
            (result.data && result.data.message) ||
            otpExpiryMessage(pendingPhoneNumber);
        }
        startOtpTimers();
        window.setTimeout(function () {
          otpInput.focus();
        }, 0);
      })
      .catch(function () {
        otpError.textContent = OTP_SEND_FAILED_ERROR;
      })
      .finally(function () {
        otpActionInFlight = false;
        if (btnVerifyOtp) {
          btnVerifyOtp.disabled = false;
          btnVerifyOtp.textContent = "Verify OTP";
        }
        updateOtpActionButton();
      });
  }

  function handleOtpAction() {
    if (resolveOtpAction() === "resend") {
      resendOtp();
      return;
    }
    if (expiryRemaining <= 0) {
      updateOtpActionButton();
      return;
    }
    verifyOtp();
  }

  if (btnVerifyOtp) {
    btnVerifyOtp.addEventListener("click", handleOtpAction);
  }

  document
    .querySelectorAll("[data-close-otp-modal], #btn-close-otp-modal")
    .forEach(function (button) {
      button.addEventListener("click", closeOtpModal);
    });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape" && otpModal && !otpModal.hidden) {
      closeOtpModal();
      return;
    }
    if (
      event.key === "Enter" &&
      otpModal &&
      !otpModal.hidden &&
      event.target === otpInput
    ) {
      event.preventDefault();
      handleOtpAction();
    }
  });

  if (phoneInputContainer) {
    phoneInputContainer.addEventListener("input", clearSupervisorErrors);
  } else if (phoneInput) {
    phoneInput.addEventListener("input", clearSupervisorErrors);
  }

  if (otpInput) {
    otpInput.addEventListener("input", function () {
      clearOtpErrors();
      updateOtpActionButton();
    });
  }
})();
