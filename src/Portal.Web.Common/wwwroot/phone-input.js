(function () {
  var DEFAULT_COUNTRY_CODE = "968";
  var LOCAL_DIGIT_LIMIT = 8;
  var countryCodePromise = null;

  function normalizeCountryCode(value) {
    return String(value || DEFAULT_COUNTRY_CODE).replace(/\D+/g, "") || DEFAULT_COUNTRY_CODE;
  }

  function fetchCountryCode() {
    if (!countryCodePromise) {
      countryCodePromise = fetch("/api/portal-settings", { credentials: "same-origin" })
        .then(function (res) {
          if (!res.ok) return DEFAULT_COUNTRY_CODE;
          return res.json();
        })
        .then(function (data) {
          var code =
            data &&
            data.settings &&
            data.settings.sms_default_country_code;
          return normalizeCountryCode(code);
        })
        .catch(function () {
          return DEFAULT_COUNTRY_CODE;
        });
    }
    return countryCodePromise;
  }

  function stripLocalDigits(fullNumber, countryCode) {
    var digits = String(fullNumber || "").replace(/\D+/g, "");
    var code = normalizeCountryCode(countryCode);
    if (code && digits.indexOf(code) === 0) {
      return digits.slice(code.length);
    }
    return digits;
  }

  function buildFullNumber(localDigits, countryCode) {
    var local = String(localDigits || "").replace(/\D+/g, "");
    var code = normalizeCountryCode(countryCode);
    if (!local) return "";
    if (code && local.indexOf(code) === 0) {
      return local;
    }
    return code + local;
  }

  function renderPrefix(prefixEl, countryCode) {
    var code = normalizeCountryCode(countryCode);
    var html = "";
    if (code === "968") {
      html += '<span class="phone-input__flag" aria-hidden="true">🇴🇲</span>';
    }
    html += '<span class="phone-input__code">+' + code + "</span>";
    prefixEl.innerHTML = html;
  }

  function syncPrefixWidth(container) {
    var prefix = container.querySelector(".phone-input__prefix");
    var slot = container.closest(".form-field-slot");
    if (!prefix || !slot) return;
    slot.style.setProperty("--phone-input-prefix-width", prefix.offsetWidth + "px");
  }

  function filterDigits(value) {
    return String(value || "").replace(/\D+/g, "").slice(0, LOCAL_DIGIT_LIMIT);
  }

  function ensurePhoneInput(container) {
    if (!container || container.dataset.phoneInputReady === "true") {
      return container;
    }

    container.classList.add("phone-input");
    container.dataset.phoneInput = "true";

    var existingInput = container.querySelector("input");
    var input = existingInput || document.createElement("input");
    input.className = "form-control phone-input__field";
    input.type = "tel";
    input.inputMode = "numeric";
    input.autocomplete = input.autocomplete || "tel";
    input.maxLength = LOCAL_DIGIT_LIMIT;

    var prefix = document.createElement("span");
    prefix.className = "phone-input__prefix";
    prefix.setAttribute("aria-hidden", "true");

    container.textContent = "";
    container.appendChild(prefix);
    container.appendChild(input);

    input.addEventListener("input", function () {
      var filtered = filterDigits(input.value);
      if (input.value !== filtered) {
        input.value = filtered;
      }
    });

    container.dataset.phoneInputReady = "true";
    container.dataset.countryCode = DEFAULT_COUNTRY_CODE;
    return container;
  }

  function init(container, options) {
    options = options || {};
    if (!container) {
      return Promise.resolve(null);
    }

    var phoneInput = ensurePhoneInput(container);
    var input = phoneInput.querySelector(".phone-input__field");
    var prefix = phoneInput.querySelector(".phone-input__prefix");
    renderPrefix(prefix, DEFAULT_COUNTRY_CODE);
    syncPrefixWidth(phoneInput);

    if (options.required) {
      input.required = true;
    }

    if (options.id) {
      input.id = options.id;
    }

    if (options.name) {
      input.name = options.name;
    }

    if (options.inputAttributes) {
      Object.keys(options.inputAttributes).forEach(function (key) {
        input.setAttribute(key, options.inputAttributes[key]);
      });
    }

    if (options.value != null) {
      input.value = stripLocalDigits(options.value, DEFAULT_COUNTRY_CODE);
    }

    return fetchCountryCode().then(function (countryCode) {
      phoneInput.dataset.countryCode = countryCode;
      renderPrefix(prefix, countryCode);
      syncPrefixWidth(phoneInput);

      if (options.value != null) {
        input.value = stripLocalDigits(options.value, countryCode);
      }

      return phoneInput;
    });
  }

  function getCountryCode(container) {
    if (!container) return DEFAULT_COUNTRY_CODE;
    return normalizeCountryCode(container.dataset.countryCode);
  }

  function getLocalDigits(container) {
    if (!container) return "";
    var input = container.querySelector(".phone-input__field");
    return filterDigits(input ? input.value : "");
  }

  function getFullNumber(container) {
    return buildFullNumber(getLocalDigits(container), getCountryCode(container));
  }

  function getInput(container) {
    return container ? container.querySelector(".phone-input__field") : null;
  }

  window.PhoneInput = {
    init: init,
    fetchCountryCode: fetchCountryCode,
    stripLocalDigits: stripLocalDigits,
    buildFullNumber: buildFullNumber,
    getCountryCode: getCountryCode,
    getLocalDigits: getLocalDigits,
    getFullNumber: getFullNumber,
    getInput: getInput,
  };
})();
