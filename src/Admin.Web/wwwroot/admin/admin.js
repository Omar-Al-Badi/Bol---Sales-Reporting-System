(function () {
  var shared = window.AdminShared;
  var api = shared.api;
  var escapeHtml = shared.escapeHtml;
  var roleLabel = shared.roleLabel;
  var userDisplayName = shared.userDisplayName;
  var iconEdit = shared.iconEdit;
  var iconDelete = shared.iconDelete;
  var iconButton = shared.iconButton;
  var scrollToForm = shared.scrollToForm;
  var appendFormHeader = shared.appendFormHeader;
  var appendFormActions = shared.appendFormActions;
  var appendFormError = shared.appendFormError;
  var createInlineFormGuard = shared.createInlineFormGuard;

  var adminStatus = document.getElementById("admin-status");
  var btnAddUser = document.getElementById("btn-add-user");
  var usersSearchInput = document.getElementById("users-search");
  var usersSearchToolbar = document.getElementById("users-search-toolbar");
  var usersSearchEmpty = document.getElementById("users-search-empty");
  var usersPagination = document.getElementById("users-pagination");
  var panelUsers = document.getElementById("panel-users");

  var users = [];
  var fuelStations = [];
  var usersSearchQuery = "";
  // Users & Permissions shows one kind at a time: "staff" (password roles) or "supervisors" (phone roles).
  // The address hash (#staff or #supervisors) picks it, so the sidebar and the tab strip can link to each.
  function kindFromHash() {
    return (location.hash || "").replace("#", "").toLowerCase() === "supervisors" ? "supervisors" : "staff";
  }
  var usersKind = kindFromHash();
  var usersCurrentPage = 1;
  var usersTotal = 0;
  var usersPageSize = null;
  var usersSearchDebounceTimer = null;
  var usersInfiniteScroll = null;
  var clampAssignedStationChips = function () {};

  var inlineEdit = {
    users: null,
    mode: null,
  };

  function setStatus(message, isError) {
    adminStatus.textContent = message || "";
    adminStatus.classList.toggle("is-error", !!isError);
  }

  var roleOptions = [];

  function currentActor() {
    return window.__ADMIN_ACTOR__ || null;
  }

  function isSupervisorRole(role) {
    return window.PortalAuthz
      ? window.PortalAuthz.usesOtpLogin(role, roleOptions)
      : role === "operator";
  }

  function isCredentialRole(role) {
    return !isSupervisorRole(role);
  }

  function canWriteUsers() {
    return window.PortalAuthz
      ? window.PortalAuthz.can(currentActor(), "users", "write")
      : true;
  }

  function canExecutePlatforms() {
    return window.PortalAuthz
      ? window.PortalAuthz.can(currentActor(), "platforms", "execute")
      : true;
  }

  function roleTypeLabel(role) {
    return roleLabel(role);
  }

  function stationLabel(station) {
    return station.name + " (" + station.no + ")";
  }

  function userStationText(user) {
    if (!window.PortalAuthz.canHavePlatform(user, roleOptions)) return "";
    var stations = user.assigned_platforms || [];
    if (!stations.length) return "Assigned: None";
    return (
      "Assigned: " +
      stations.map(function (station) {
        return stationLabel(station);
      }).join(", ")
    );
  }

  function renderAssignedStationsHtml(user) {
    if (!window.PortalAuthz.canHavePlatform(user, roleOptions)) return "";
    var stations = user.assigned_platforms || [];
    if (!stations.length) {
      return '<div class="admin-item__meta">Assigned: None</div>';
    }

    var chips = stations
      .map(function (station) {
        return (
          '<span class="admin-supervisor-chip admin-station-picker__chip">' +
          '<span class="admin-supervisor-chip__label">' +
          escapeHtml(stationLabel(station)) +
          "</span>" +
          "</span>"
        );
      })
      .join("");

    chips +=
      '<span class="admin-supervisor-chip admin-supervisor-chip--more is-overflow-hidden" aria-hidden="true">' +
      '<span class="admin-supervisor-chip__label"></span>' +
      "</span>";

    return (
      '<div class="admin-item__assigned">' +
      '<div class="admin-item__meta">Assigned:</div>' +
      '<div class="admin-station-picker__chips">' +
      chips +
      "</div>" +
      "</div>"
    );
  }

  function userMatchesSearch(user, query) {
    if (!query) return true;
    var haystack = [
      user.display_name,
      user.username,
      user.phone_number,
      roleLabel(user),
      userStationText(user),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.indexOf(query) !== -1;
  }

  function assignedStationIds(user) {
    return ((user && user.assigned_platforms) || []).map(function (station) {
      return Number(station.id);
    });
  }

  function cancelInlineEdit() {
    inlineEdit.users = null;
    inlineEdit.mode = null;
    window.AdminInlineForm.clearActiveGuard();
  }

  function confirmLeaveInlineForm(message, onProceed) {
    if (!window.AdminInlineForm.hasUnsavedChanges()) {
      onProceed();
      return;
    }
    window.AdminInlineForm.confirmSaveChanges(message).then(function (canProceed) {
      if (canProceed) {
        onProceed();
      }
    });
  }

  function canSelfChangeSuperadminPassword(user) {
    var actor = currentActor();
    return (
      !!actor &&
      actor.is_superadmin &&
      user.role === "superadmin" &&
      user.id === actor.id
    );
  }

  function canManageUser(user) {
    var actor = currentActor();
    if (!canWriteUsers()) return false;
    if (actor && user.id === actor.id) return false;
    if (user.role === "superadmin") return false;
    return true;
  }

  function createUserItem(user) {
    var item = document.createElement("article");
    var selfPassword = canSelfChangeSuperadminPassword(user);
    item.className = "admin-item";
    item.dataset.id = String(user.id);
    var assignedStationsHtml = renderAssignedStationsHtml(user);
    var actionsHtml = "";
    if (canManageUser(user)) {
      actionsHtml =
        iconButton("edit", "Edit", iconEdit()) +
        iconButton("delete", "Delete", iconDelete(), true);
    } else if (selfPassword) {
      actionsHtml = iconButton("edit", "Edit", iconEdit());
    }
    item.innerHTML =
      '<div class="admin-item__body">' +
      '<div class="admin-item__title">' +
      escapeHtml(userDisplayName(user)) +
      ' <span class="admin-badge">' +
      escapeHtml(roleLabel(user)) +
      "</span></div>" +
      assignedStationsHtml +
      "</div>" +
      '<div class="admin-item__actions">' +
      actionsHtml +
      "</div>";
    return item;
  }

  function fuelStationMatchesQuery(station, query) {
    if (!query) return true;
    var haystack = [station.name, station.no]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.indexOf(query) !== -1;
  }

  function initFuelStationPicker(mount, selectedIds, countHintEl) {
    if (!fuelStations.length) {
      mount.innerHTML = '<p class="form-hint">No Fuel Stations available.</p>';
      return null;
    }

    var selectedMap = {};
    (selectedIds || []).forEach(function (id) {
      var stationId = Number(id);
      var station = fuelStations.find(function (entry) {
        return Number(entry.id) === stationId;
      });
      if (station) selectedMap[stationId] = station;
    });

    var pickerSuffix = Math.random().toString(36).slice(2, 9);
    var resultsId = "fuel-station-picker-results-" + pickerSuffix;

    mount.innerHTML =
      '<div class="admin-station-picker" data-role="fuel-station-picker">' +
      '<div class="admin-station-picker__field">' +
      '<input type="search" class="form-control admin-station-picker__search" data-role="station-search" ' +
      'placeholder="Search by name or station no..." autocomplete="off" ' +
      'aria-autocomplete="list" aria-expanded="false" aria-controls="' +
      resultsId +
      '" />' +
      '<button type="button" class="admin-station-picker__trigger" data-role="station-trigger" ' +
      'aria-label="Show Fuel Stations" tabindex="-1">' +
      '<svg class="admin-station-picker__chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polyline points="6 9 12 15 18 9" />' +
      "</svg></button></div>" +
      '<div class="admin-station-picker__menu" data-role="station-menu" hidden>' +
      '<div class="admin-station-picker__results" id="' +
      resultsId +
      '" data-role="station-results" role="listbox"></div></div>' +
      '<div class="admin-station-picker__chips" data-role="selected-chips"></div></div>';

    var picker = mount.querySelector("[data-role='fuel-station-picker']");
    var chipsEl = picker.querySelector("[data-role='selected-chips']");
    var searchInput = picker.querySelector("[data-role='station-search']");
    var triggerBtn = picker.querySelector("[data-role='station-trigger']");
    var menuEl = picker.querySelector("[data-role='station-menu']");
    var resultsEl = picker.querySelector("[data-role='station-results']");

    function selectedCount() {
      return Object.keys(selectedMap).length;
    }

    function getAvailableStations(query) {
      var normalized = (query || "").trim().toLowerCase();
      return fuelStations.filter(function (station) {
        if (selectedMap[Number(station.id)]) return false;
        return fuelStationMatchesQuery(station, normalized);
      });
    }

    function updateCountHint() {
      if (!countHintEl) return;
      var count = selectedCount();
      countHintEl.textContent =
        count === 1 ? "1 Station Selected" : count + " Stations Selected";
    }

    function renderSelectedChips() {
      chipsEl.innerHTML = "";
      var ids = Object.keys(selectedMap)
        .map(Number)
        .sort(function (a, b) {
          return stationLabel(selectedMap[a]).localeCompare(stationLabel(selectedMap[b]));
        });

      if (!ids.length) {
        updateCountHint();
        return;
      }

      ids.forEach(function (id) {
        var station = selectedMap[id];
        var chip = document.createElement("span");
        chip.className = "admin-supervisor-chip admin-station-picker__chip";
        chip.dataset.stationId = String(id);

        var label = document.createElement("span");
        label.className = "admin-supervisor-chip__label";
        label.textContent = stationLabel(station);

        var removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "admin-supervisor-chip__remove";
        removeBtn.setAttribute("aria-label", "Remove " + stationLabel(station));
        removeBtn.innerHTML = "&times;";
        removeBtn.addEventListener("click", function () {
          delete selectedMap[id];
          renderSelectedChips();
          renderPickerResults(searchInput.value);
          updateCountHint();
        });

        chip.appendChild(label);
        chip.appendChild(removeBtn);
        chipsEl.appendChild(chip);
      });
      updateCountHint();
    }

    function renderPickerResults(query) {
      resultsEl.innerHTML = "";
      var available = getAvailableStations(query);
      var message = "";

      if (!available.length) {
        message = selectedCount() === fuelStations.length
          ? "All stations assigned"
          : "No matching fuel stations";
        var emptyEl = document.createElement("div");
        emptyEl.className =
          "admin-station-picker__result admin-station-picker__result--empty";
        emptyEl.textContent = message;
        resultsEl.appendChild(emptyEl);
        return;
      }

      available.forEach(function (station) {
        var option = document.createElement("button");
        option.type = "button";
        option.className = "admin-station-picker__result";
        option.setAttribute("role", "option");
        option.dataset.stationId = String(station.id);

        var nameEl = document.createElement("span");
        nameEl.className = "admin-station-picker__result-name";
        nameEl.textContent = station.name;

        var codeEl = document.createElement("span");
        codeEl.className = "admin-station-picker__result-code";
        codeEl.textContent = station.no;

        option.appendChild(nameEl);
        option.appendChild(codeEl);

        option.addEventListener("click", function () {
          selectedMap[Number(station.id)] = station;
          renderSelectedChips();
          renderPickerResults(searchInput.value);
          searchInput.focus();
        });

        resultsEl.appendChild(option);
      });
    }

    function isMenuOpen() {
      return menuEl && !menuEl.hidden;
    }

    function setMenuOpen(open) {
      menuEl.hidden = !open;
      picker.classList.toggle("is-open", open);
      searchInput.setAttribute("aria-expanded", open ? "true" : "false");
      triggerBtn.setAttribute("aria-expanded", open ? "true" : "false");
    }

    function openMenu() {
      setMenuOpen(true);
      renderPickerResults(searchInput.value);
    }

    function closeMenu() {
      setMenuOpen(false);
    }

    function handleDocumentClick(event) {
      if (!document.body.contains(picker)) {
        document.removeEventListener("click", handleDocumentClick);
        return;
      }
      if (!picker.contains(event.target)) {
        closeMenu();
      }
    }

    searchInput.addEventListener("focus", function () {
      openMenu();
    });
    searchInput.addEventListener("input", function () {
      if (!isMenuOpen()) openMenu();
      else renderPickerResults(searchInput.value);
    });
    searchInput.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeMenu();
        return;
      }
      if (event.key === "Enter") {
        var firstResult = resultsEl.querySelector(
          ".admin-station-picker__result[data-station-id]"
        );
        if (firstResult) {
          event.preventDefault();
          firstResult.click();
        }
      }
    });

    triggerBtn.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (isMenuOpen()) {
        closeMenu();
        return;
      }
      openMenu();
      searchInput.focus();
    });

    document.addEventListener("click", handleDocumentClick);

    renderSelectedChips();
    renderPickerResults("");
    return picker;
  }

  function readFuelStationIds(container) {
    if (!container) return [];
    return Array.prototype.slice
      .call(container.querySelectorAll(".admin-station-picker__chip[data-station-id]"))
      .map(function (chip) {
        return Number(chip.dataset.stationId);
      })
      .filter(function (id) {
        return !!id;
      });
  }

  function updateFormFieldsVisibility(role, supervisorFields, credentialFields, stationGroup) {
    var isSupervisor = isSupervisorRole(role);
    supervisorFields.hidden = !isSupervisor;
    credentialFields.hidden = isSupervisor;
    if (stationGroup) {
      stationGroup.hidden = !window.PortalAuthz.canHavePlatform(role, roleOptions);
    }
  }

  function assignableRoleOptionsHtml() {
    var actor = currentActor();
    // Super Admin is never offered when adding a user: the superadmin account is created by setup only.
    var options = roleOptions.filter(function (role) {
      return role.slug !== "superadmin";
    });
    if (!options.length) {
      return '<option value="operator">Supervisor</option><option value="admin">Admin</option>';
    }
    return options
      .map(function (role) {
        return (
          '<option value="' +
          escapeHtml(role.slug) +
          '">' +
          escapeHtml(role.display_name || role.slug) +
          "</option>"
        );
      })
      .join("");
  }

  function defaultCreateRoleSlug() {
    // On the Staff tab a new user starts as the first password role (Admin); on Supervisors, as Supervisor.
    if (usersKind === "staff") {
      var staffRole = roleOptions.find(function (role) {
        return role.slug !== "superadmin" && !isSupervisorRole(role.slug);
      });
      if (staffRole) return staffRole.slug;
    }
    var operator = roleOptions.find(function (role) {
      return role.slug === "operator";
    });
    if (operator) return operator.slug;
    var first = roleOptions.find(function (role) {
      return role.slug !== "superadmin";
    });
    return first ? first.slug : "operator";
  }

  function createUserForm(user) {
    var isEdit = !!user;
    var selectedRole = isEdit ? user.role : defaultCreateRoleSlug();
    var item = document.createElement("article");
    item.className = "admin-item admin-item--form";
    item.dataset.inlineForm = "user";
    if (isEdit) item.dataset.id = String(user.id);

    var form = document.createElement("form");
    form.className = "admin-item-form__body";
    form.noValidate = true;

    var roleGroup = document.createElement("div");
    roleGroup.className = "form-group";
    if (isEdit) {
      roleGroup.innerHTML =
        '<label class="form-label">Role</label>' +
        '<input class="form-control" type="text" value="' +
        escapeHtml(roleLabel(user)) +
        '" disabled readonly />';
    } else {
      roleGroup.innerHTML =
        '<label class="form-label">Role <span class="required">*</span></label>' +
        '<select class="form-control" data-role="role-select">' +
        assignableRoleOptionsHtml() +
        "</select>";
    }
    var roleSelect = roleGroup.querySelector("[data-role='role-select']");
    if (roleSelect) roleSelect.value = selectedRole;

    var supervisorFields = document.createElement("div");
    supervisorFields.dataset.roleFields = "supervisor";

    var nameGroup = document.createElement("div");
    nameGroup.className = "form-group";
    nameGroup.innerHTML =
      '<label class="form-label">Display Name</label>' +
      '<input class="form-control" type="text" autocomplete="name" data-role="supervisor-name" />';
    var nameInput = nameGroup.querySelector("input");
    nameInput.value = isEdit && isSupervisorRole(selectedRole) ? userDisplayName(user) : "";

    var phoneGroup = document.createElement("div");
    phoneGroup.className = "form-group";
    phoneGroup.innerHTML =
      '<label class="form-label">Phone Number <span class="required">*</span></label>' +
      '<div data-role="supervisor-phone"></div>';
    var phoneInputContainer = phoneGroup.querySelector("[data-role='supervisor-phone']");
    var phoneInitPromise = window.PhoneInput.init(phoneInputContainer, {
      required: true,
      value: isEdit && isSupervisorRole(selectedRole) ? user.phone_number || "" : "",
    });

    var stationGroup = document.createElement("div");
    stationGroup.className = "form-group";
    stationGroup.innerHTML =
      '<div class="admin-station-picker__label-row">' +
      '<label class="form-label">Fuel Station</label>' +
      '<p class="form-hint admin-station-picker__hint" data-role="selection-count" aria-live="polite"></p>' +
      "</div>" +
      '<div data-role="fuel-station-picker-mount"></div>';
    var stationPickerMount = stationGroup.querySelector(
      "[data-role='fuel-station-picker-mount']"
    );
    var stationCountHint = stationGroup.querySelector("[data-role='selection-count']");
    var stationPicker = initFuelStationPicker(
      stationPickerMount,
      isEdit && isSupervisorRole(selectedRole) ? assignedStationIds(user) : [],
      stationCountHint
    );

    var supervisorRow = document.createElement("div");
    supervisorRow.className = "form-grid";
    supervisorRow.appendChild(nameGroup);
    supervisorRow.appendChild(phoneGroup);
    supervisorFields.appendChild(supervisorRow);

    var credentialFields = document.createElement("div");
    credentialFields.dataset.roleFields = "credential";

    var usernameGroup = document.createElement("div");
    usernameGroup.className = "form-group";
    usernameGroup.innerHTML =
      '<label class="form-label">Username <span class="required">*</span></label>' +
      '<input class="form-control" type="text" required autocomplete="username" data-role="credential-username" />';
    var usernameInput = usernameGroup.querySelector("input");
    usernameInput.value =
      isEdit && isCredentialRole(selectedRole) ? user.username || "" : "";

    var displayNameGroup = document.createElement("div");
    displayNameGroup.className = "form-group";
    displayNameGroup.innerHTML =
      '<label class="form-label">Display Name</label>' +
      '<input class="form-control" type="text" autocomplete="name" data-role="credential-display-name" />';
    var displayNameInput = displayNameGroup.querySelector("input");
    displayNameInput.value =
      isEdit && isCredentialRole(selectedRole) ? user.display_name || "" : "";

    var passwordGroup = document.createElement("div");
    passwordGroup.className = "form-group";
    passwordGroup.innerHTML =
      '<label class="form-label">' +
      (isEdit ? "New Password" : "Password") +
      (isEdit ? "" : ' <span class="required">*</span>') +
      "</label>" +
      '<input class="form-control" type="password" autocomplete="new-password" data-role="credential-password" />' +
      (isEdit
        ? '<p class="form-hint">Leave blank to keep the current password.</p>'
        : "");
    var passwordInput = passwordGroup.querySelector("input");
    if (window.PasswordInput) {
      PasswordInput.enhance(passwordInput);
    }

    var credentialRow = document.createElement("div");
    credentialRow.className = "form-grid";
    credentialRow.appendChild(usernameGroup);
    credentialRow.appendChild(displayNameGroup);
    credentialFields.appendChild(credentialRow);
    credentialFields.appendChild(passwordGroup);

    form.appendChild(roleGroup);
    form.appendChild(supervisorFields);
    form.appendChild(credentialFields);
    form.appendChild(stationGroup);

    function getSelectedRole() {
      if (isEdit) return selectedRole;
      return roleSelect ? roleSelect.value : defaultCreateRoleSlug();
    }

    updateFormFieldsVisibility(
      getSelectedRole(),
      supervisorFields,
      credentialFields,
      stationGroup
    );

    if (roleSelect) {
      roleSelect.addEventListener("change", function () {
        updateFormFieldsVisibility(
          roleSelect.value,
          supervisorFields,
          credentialFields,
          stationGroup
        );
      });
    }

    var err = appendFormError(form);
    appendFormActions(form);

    function getUserFormSnapshot() {
      var role = getSelectedRole();
      var stationIds = readFuelStationIds(stationPicker).slice().sort(function (a, b) {
        return a - b;
      });
      if (isSupervisorRole(role)) {
        return {
          role: role,
          display_name: nameInput.value.trim(),
          phone_number: window.PhoneInput.getFullNumber(phoneInputContainer) || "",
          platform_ids: stationIds,
          username: "",
          credential_display_name: "",
          password: "",
        };
      }
      return {
        role: role,
        display_name: "",
        phone_number: "",
        platform_ids: window.PortalAuthz.canHavePlatform(role, roleOptions)
          ? stationIds
          : [],
        username: usernameInput.value.trim(),
        credential_display_name: displayNameInput.value.trim(),
        password: passwordInput.value,
      };
    }

    function saveUserForm(options) {
      options = options || {};
      err.textContent = "";
      var role = getSelectedRole();
      var payload;
      var savedName;

      if (isSupervisorRole(role)) {
        var displayName = nameInput.value.trim();
        var phoneNumber = window.PhoneInput.getFullNumber(phoneInputContainer);

        if (!phoneNumber) {
          err.textContent = "Phone number is required";
          return Promise.resolve(false);
        }

        payload = {
          display_name: displayName,
          phone_number: phoneNumber,
          role: role,
          platform_ids: readFuelStationIds(stationPicker),
        };
        savedName = displayName || phoneNumber;
      } else {
        var username = usernameInput.value.trim();
        var credentialDisplayName = displayNameInput.value.trim();
        var password = passwordInput.value;

        if (!username) {
          err.textContent = "Username is required";
          return Promise.resolve(false);
        }
        if (!isEdit && !password) {
          err.textContent = "Password is required";
          return Promise.resolve(false);
        }

        payload = {
          username: username,
          display_name: credentialDisplayName || username,
          role: role,
        };
        if (password) payload.password = password;
        if (window.PortalAuthz.canHavePlatform(role, roleOptions)) {
          payload.platform_ids = readFuelStationIds(stationPicker);
        }
        savedName = credentialDisplayName || username;
      }

      var request;
      if (isEdit) {
        payload.id = user.id;
        request = api("/api/admin/users", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        request = api("/api/admin/users", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      return request.then(function (result) {
        if (!result.ok) {
          err.textContent = (result.data && result.data.error) || "Unable to save";
          return false;
        }
        cancelInlineEdit();
        if (options.silent) {
          return loadAll().then(function () {
            return true;
          });
        }
        return AdminConfirm.showSuccess({
          title: isEdit ? "Updated" : "Created",
          message: isEdit
            ? roleLabel(role) + ' "' + savedName + '" was updated.'
            : roleLabel(role) + ' "' + savedName + '" was created.',
        }).then(function () {
          return loadAll().then(function () {
            return true;
          });
        });
      });
    }

    var guard = createInlineFormGuard({
      getSnapshot: getUserFormSnapshot,
      saveSilently: function () {
        return saveUserForm({ silent: true });
      },
    });
    window.AdminInlineForm.setActiveGuard(guard);
    phoneInitPromise.then(function () {
      guard.resetSnapshot();
    });

    var onCancel = function () {
      guard
        .confirmSaveChanges("You have unsaved changes. Save before closing?")
        .then(function (canClose) {
          if (!canClose) return;
          cancelInlineEdit();
          renderUsers();
        });
    };
    appendFormHeader(
      form,
      isEdit ? "Edit " + roleTypeLabel(selectedRole) : "Add User",
      onCancel
    );

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      saveUserForm();
    });

    item.appendChild(form);
    return item;
  }

  function createSuperadminPasswordForm(user) {
    var item = document.createElement("article");
    item.className = "admin-item admin-item--form";
    item.dataset.inlineForm = "superadmin-password";
    item.dataset.id = String(user.id);

    var form = document.createElement("form");
    form.className = "admin-item-form__body";
    form.noValidate = true;

    var roleGroup = document.createElement("div");
    roleGroup.className = "form-group";
    roleGroup.innerHTML =
      '<label class="form-label">Role</label>' +
      '<input class="form-control" type="text" value="' +
      escapeHtml(roleLabel(user)) +
      '" disabled readonly />';
    form.appendChild(roleGroup);

    var passwordGroup = document.createElement("div");
    passwordGroup.className = "form-group";
    passwordGroup.innerHTML =
      '<label class="form-label">New Password <span class="required">*</span></label>' +
      '<input class="form-control" type="password" autocomplete="new-password" data-role="new-password" required />';
    var passwordInput = passwordGroup.querySelector("input");
    if (window.PasswordInput) {
      PasswordInput.enhance(passwordInput);
    }

    var confirmGroup = document.createElement("div");
    confirmGroup.className = "form-group";
    confirmGroup.innerHTML =
      '<label class="form-label">Confirm Password <span class="required">*</span></label>' +
      '<input class="form-control" type="password" autocomplete="new-password" data-role="confirm-password" required />';
    var confirmInput = confirmGroup.querySelector("input");
    if (window.PasswordInput) {
      PasswordInput.enhance(confirmInput);
    }

    form.appendChild(passwordGroup);
    form.appendChild(confirmGroup);

    var err = appendFormError(form);
    appendFormActions(form);

    function saveSuperadminPasswordForm(options) {
      options = options || {};
      err.textContent = "";

      var password = passwordInput.value;
      var confirmPassword = confirmInput.value;

      if (!password) {
        err.textContent = "Password is required";
        return Promise.resolve(false);
      }
      if (password !== confirmPassword) {
        err.textContent = "Passwords do not match";
        return Promise.resolve(false);
      }

      return api("/api/admin/users", {
        method: "PUT",
        body: JSON.stringify({
          id: user.id,
          username: user.username,
          display_name: user.display_name || user.username,
          password: password,
        }),
      }).then(function (result) {
        if (!result.ok) {
          err.textContent = (result.data && result.data.error) || "Unable to save";
          return false;
        }
        cancelInlineEdit();
        if (options.silent) {
          return loadAll().then(function () {
            return true;
          });
        }
        return AdminConfirm.showSuccess({
          title: "Updated",
          message: "Your password was updated.",
        }).then(function () {
          return loadAll().then(function () {
            return true;
          });
        });
      });
    }

    var guard = createInlineFormGuard({
      getSnapshot: function () {
        return {
          password: passwordInput.value,
          confirmPassword: confirmInput.value,
        };
      },
      saveSilently: function () {
        return saveSuperadminPasswordForm({ silent: true });
      },
    });
    window.AdminInlineForm.setActiveGuard(guard);

    var onCancel = function () {
      guard
        .confirmSaveChanges("You have unsaved changes. Save before closing?")
        .then(function (canClose) {
          if (!canClose) return;
          cancelInlineEdit();
          renderUsers();
        });
    };
    appendFormHeader(form, "Edit " + roleTypeLabel(user.role), onCancel);

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      saveSuperadminPasswordForm();
    });

    item.appendChild(form);
    return item;
  }

  function hideUsersPagination() {
    shared.updateAdminListPagination(usersPagination, { show: false });
  }

  function resetUsersPaging() {
    usersCurrentPage = 1;
    usersPageSize = null;
  }

  function getUsersPageSize() {
    if (shared.isDesktopAdminList()) return shared.ADMIN_LIST_PAGE_SIZE;
    if (usersPageSize) return usersPageSize;
    usersPageSize = shared.measureAdminListPageSize(
      document.getElementById("users-list"),
      96
    );
    return usersPageSize;
  }

  function usersHasMore() {
    return users.length < usersTotal;
  }

  function usersInfiniteEnabled() {
    return !inlineEdit.users;
  }

  function scheduleUsersSearchLoad() {
    if (usersSearchDebounceTimer) clearTimeout(usersSearchDebounceTimer);
    usersSearchDebounceTimer = setTimeout(function () {
      resetUsersPaging();
      loadUsers();
    }, 300);
  }

  function renderUsers(options) {
    options = options || {};
    var list = document.getElementById("users-list");
    var empty = document.getElementById("users-empty");
    var isForm =
      inlineEdit.users === "new" ||
      (inlineEdit.mode === "password" && inlineEdit.users) ||
      (inlineEdit.mode === "edit" && inlineEdit.users);

    if (isForm || !options.append) {
      list.innerHTML = "";
    }

    if (inlineEdit.users === "new") {
      empty.hidden = true;
      if (usersSearchEmpty) usersSearchEmpty.hidden = true;
      hideUsersPagination();
      list.appendChild(createUserForm(null));
      scrollToForm(list.querySelector('[data-inline-form="user"]'));
      return;
    }

    if (inlineEdit.mode === "password" && inlineEdit.users) {
      var passwordUser = users.find(function (u) {
        return u.id === inlineEdit.users;
      });
      if (passwordUser && canSelfChangeSuperadminPassword(passwordUser)) {
        empty.hidden = true;
        if (usersSearchEmpty) usersSearchEmpty.hidden = true;
        hideUsersPagination();
        list.appendChild(createSuperadminPasswordForm(passwordUser));
        scrollToForm(list.querySelector('[data-inline-form="superadmin-password"]'));
        return;
      }
      cancelInlineEdit();
    }

    if (inlineEdit.mode === "edit" && inlineEdit.users) {
      var editing = users.find(function (u) {
        return u.id === inlineEdit.users;
      });
      if (editing) {
        empty.hidden = true;
        if (usersSearchEmpty) usersSearchEmpty.hidden = true;
        hideUsersPagination();
        list.appendChild(createUserForm(editing));
        scrollToForm(list.querySelector('[data-inline-form="user"]'));
        return;
      }
      cancelInlineEdit();
    }

    window.AdminInlineForm.clearActiveGuard();
    if (!options.append) {
      var hasSearch = !!usersSearchQuery.trim();
      empty.hidden = users.length > 0 || hasSearch;
      if (usersSearchEmpty) {
        usersSearchEmpty.hidden = users.length > 0 || !hasSearch;
      }
    }

    var fromIndex = options.append ? options.fromIndex || 0 : 0;
    var nodes = users.slice(fromIndex).map(createUserItem);
    if (options.append) {
      shared.appendAdminListItems(list, nodes);
    } else {
      nodes.forEach(function (node) {
        list.appendChild(node);
      });
      if (usersInfiniteEnabled()) shared.ensureAdminListSentinel(list);
    }

    shared.updateAdminListPagination(usersPagination, {
      show: true,
      itemCount: usersTotal,
      currentPage: usersCurrentPage,
    });
    clampAssignedStationChips();
  }

  function applyUsersResult(result, append) {
    if (result.status === 401 || result.status === 403) {
      window.location.href = "/admin/login/";
      return false;
    }
    if (!result.ok) {
      setStatus("Unable to load data", true);
      return false;
    }
    var pageUsers = result.data.users || [];
    if (typeof result.data.total === "number") {
      usersTotal = result.data.total;
    } else if (!append) {
      usersTotal = pageUsers.length;
    }
    if (typeof result.data.page === "number" && result.data.page > 0) {
      usersCurrentPage = result.data.page;
    }
    if (append) {
      shared.concatAdminListById(users, pageUsers);
    } else {
      users = pageUsers;
    }
    shared.updateHeadingCount("users-count", usersTotal, "users");
    return true;
  }

  function loadUsers(options) {
    options = options || {};
    var append = !!options.append;
    var fromIndex = users.length;
    var page = append ? usersCurrentPage + 1 : usersCurrentPage;
    var url = shared.buildAdminPagedUrl("/api/admin/users", {
      page: page,
      pageSize: getUsersPageSize(),
      search: usersSearchQuery,
      kind: usersKind,
    });
    if (!append) {
      shared.setListLoading(document.getElementById("users-list"), true);
    }
    return api(url).then(function (result) {
      shared.setListLoading(document.getElementById("users-list"), false);
      if (!applyUsersResult(result, append)) return false;
      if (append && users.length === fromIndex) return false;
      renderUsers(append ? { append: true, fromIndex: fromIndex } : {});
      setStatus("");
      if (!append && usersInfiniteScroll) return usersInfiniteScroll.refresh();
    });
  }

  function loadAll() {
    resetUsersPaging();
    shared.setListLoading(document.getElementById("users-list"), true);
    var requests = [
      api(
        shared.buildAdminPagedUrl("/api/admin/users", {
          page: 1,
          pageSize: getUsersPageSize(),
          search: usersSearchQuery,
          kind: usersKind,
        })
      ),
      api("/api/admin/roles/options"),
    ];
    if (window.PortalAuthz.can(currentActor(), "platforms", "read")) {
      requests.push(api("/api/admin/platforms"));
    }
    return Promise.all(requests).then(function (results) {
      shared.setListLoading(document.getElementById("users-list"), false);
      var usersResult = results[0];
      var rolesResult = results[1];
      var stationsResult = results[2];

      if (usersResult.status === 401) {
        window.location.href = "/admin/login/";
        return;
      }
      if (!usersResult.ok) {
        setStatus("Unable to load data", true);
        return;
      }
      if (rolesResult && rolesResult.ok) {
        roleOptions = rolesResult.data.roles || [];
      }
      applyUsersResult(usersResult, false);
      fuelStations =
        stationsResult && stationsResult.ok
          ? stationsResult.data.platforms || []
          : [];
      renderUsers();
      setStatus("");
      if (usersInfiniteScroll) return usersInfiniteScroll.refresh();
    })
      .catch(function (err) {
        shared.setListLoading(document.getElementById("users-list"), false);
        throw err;
      });
  }

  window.AdminViews.register({
    path: "/admin/users",
    panelId: "panel-users",
    title: "Users | al Maha Petroleum Products Marketing Company",
    requiredFeature: "users",
    init: function () {
      if (btnAddUser) btnAddUser.hidden = !canWriteUsers();
      var importUsersBtn = document.getElementById("btn-import-fs-data-users");
      if (importUsersBtn) importUsersBtn.hidden = !canExecutePlatforms();
      var usersList = document.getElementById("users-list");
      clampAssignedStationChips = shared.initAssignedChipClamp(
        usersList,
        ".admin-item__assigned",
        "stations"
      );

      usersList.addEventListener("click", function (e) {
        var button = e.target.closest("[data-action]");
        if (button) {
          var item = button.closest(".admin-item");
          if (!item || item.dataset.inlineForm) return;
          var id = Number(item.dataset.id);
          var user = users.find(function (u) {
            return u.id === id;
          });
          if (!user) return;
          var action = button.getAttribute("data-action");
          if (action === "edit") {
            confirmLeaveInlineForm(
              "You have unsaved changes. Save before continuing?",
              function () {
                if (canSelfChangeSuperadminPassword(user)) {
                  inlineEdit.users = user.id;
                  inlineEdit.mode = "password";
                } else {
                  inlineEdit.users = user.id;
                  inlineEdit.mode = "edit";
                }
                renderUsers();
              }
            );
            return;
          }
          if (action === "delete") {
            AdminConfirm.show({
              title: "Delete " + roleLabel(user),
              message:
                "Are you sure you want to delete " +
                roleLabel(user) +
                ' "' +
                userDisplayName(user) +
                '"? This action cannot be undone.',
              successTitle: "Deleted",
              successMessage:
                roleLabel(user) + ' "' + userDisplayName(user) + '" was deleted.',
              onDelete: function () {
                return api("/api/admin/users", {
                  method: "DELETE",
                  body: JSON.stringify({ id: user.id }),
                });
              },
            }).then(function (outcome) {
              if (outcome === "deleted") return loadAll();
            });
          }
          return;
        }
      });

      btnAddUser.addEventListener("click", function () {
        confirmLeaveInlineForm(
          "You have unsaved changes. Save before continuing?",
          function () {
            inlineEdit.users = "new";
            inlineEdit.mode = "new";
            renderUsers();
          }
        );
      });

      if (usersSearchInput) {
        usersSearchInput.addEventListener("input", function () {
          var nextQuery = usersSearchInput.value;
          var previousQuery = usersSearchQuery;
          if (!window.AdminInlineForm.hasUnsavedChanges()) {
            usersSearchQuery = nextQuery;
            scheduleUsersSearchLoad();
            return;
          }
          window.AdminInlineForm.confirmSaveChanges(
            "You have unsaved changes. Save before continuing?"
          ).then(function (canProceed) {
            if (canProceed) {
              usersSearchQuery = nextQuery;
              scheduleUsersSearchLoad();
            } else {
              usersSearchInput.value = previousQuery;
            }
          });
        });
        usersSearchInput.addEventListener("search", function () {
          if (!usersSearchInput.value) {
            var previousQuery = usersSearchQuery;
            if (!window.AdminInlineForm.hasUnsavedChanges()) {
              usersSearchQuery = "";
              scheduleUsersSearchLoad();
              return;
            }
            window.AdminInlineForm.confirmSaveChanges(
              "You have unsaved changes. Save before continuing?"
            ).then(function (canProceed) {
              if (canProceed) {
                usersSearchQuery = "";
                scheduleUsersSearchLoad();
              } else {
                usersSearchInput.value = previousQuery;
              }
            });
          }
        });
      }

      shared.bindAdminListPagination(
        panelUsers,
        function () {
          return {
            currentPage: usersCurrentPage,
            itemCount: usersTotal,
          };
        },
        function (nextPage) {
          usersCurrentPage = nextPage;
          loadUsers();
        }
      );

      usersInfiniteScroll = shared.bindAdminListInfiniteScroll({
        getListEl: function () {
          return document.getElementById("users-list");
        },
        getRootEl: function () {
          return document.getElementById("users-list");
        },
        isEnabled: usersInfiniteEnabled,
        hasMore: usersHasMore,
        loadMore: function () {
          return loadUsers({ append: true });
        },
      });

      shared.onAdminListDesktopChange(function () {
        if (panelUsers.hidden) return;
        if (inlineEdit.users) {
          renderUsers();
          return;
        }
        resetUsersPaging();
        loadUsers();
      });

      if (canExecutePlatforms()) {
        shared.initFsDataImport("btn-import-fs-data-users", adminStatus, loadAll);
      }
    },
    activate: function () {
      usersKind = kindFromHash();
      resetUsersPaging();
      return loadAll();
    },
    deactivate: function () {
      cancelInlineEdit();
      usersSearchQuery = "";
      resetUsersPaging();
      if (usersSearchDebounceTimer) clearTimeout(usersSearchDebounceTimer);
      if (usersSearchInput) usersSearchInput.value = "";
      if (usersSearchEmpty) usersSearchEmpty.hidden = true;
      if (usersInfiniteScroll) usersInfiniteScroll.disconnect();
      hideUsersPagination();
      setStatus("");
    },
  });

  window.AdminUsers = {
    kind: function () {
      return usersKind;
    },
    setKind: function (kind) {
      kind = kind === "supervisors" ? "supervisors" : "staff";
      if (kind === usersKind) return;
      if (window.AdminInlineForm && window.AdminInlineForm.hasUnsavedChanges()) return;
      cancelInlineEdit();
      usersKind = kind;
      resetUsersPaging();
      loadUsers();
    },
  };
  window.addEventListener("hashchange", function () {
    if (window.AdminUsers && kindFromHash() !== usersKind) window.AdminUsers.setKind(kindFromHash());
  });
})();
