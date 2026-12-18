(function () {
  var shared = window.AdminShared;
  var api = shared.api;
  var escapeHtml = shared.escapeHtml;
  var iconEdit = shared.iconEdit;
  var iconDelete = shared.iconDelete;
  var iconButton = shared.iconButton;
  var scrollToForm = shared.scrollToForm;
  var appendFormHeader = shared.appendFormHeader;
  var appendFormActions = shared.appendFormActions;
  var appendFormError = shared.appendFormError;
  var createInlineFormGuard = shared.createInlineFormGuard;

  var fuelStationsStatus = document.getElementById("fuel-stations-status");
  var btnAddFuelStation = document.getElementById("btn-add-fuel-station");
  var fuelStationsSearchInput = document.getElementById("fuel-stations-search");
  var fuelStationsSearchToolbar = document.getElementById("fuel-stations-search-toolbar");
  var fuelStationsSearchEmpty = document.getElementById("fuel-stations-search-empty");
  var fuelStationsPagination = document.getElementById("fuel-stations-pagination");
  var panelFuelStations = document.getElementById("panel-fuel-stations");

  var fuelStations = [];
  var supervisors = [];
  var inlineEditId = null;
  var fuelStationsSearchQuery = "";
  var fuelStationsCurrentPage = 1;
  var fuelStationsTotal = 0;
  var fuelStationsPageSize = null;
  var fuelStationsSearchDebounceTimer = null;
  var fuelStationsInfiniteScroll = null;
  var FUEL_STATIONS_PAGE_SIZE = 6;

  function setStatus(message, isError) {
    fuelStationsStatus.textContent = message || "";
    fuelStationsStatus.classList.toggle("is-error", !!isError);
  }

  function clearInlineForm() {
    inlineEditId = null;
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

  function supervisorLabel(supervisor) {
    return (
      supervisor.display_name ||
      supervisor.username ||
      supervisor.phone_number ||
      "Supervisor"
    );
  }

  function supervisorEditLabel(supervisor) {
    var name = supervisorLabel(supervisor);
    var phone = supervisor.phone_number;
    if (phone && name !== phone) {
      return name + " (" + phone + ")";
    }
    return name;
  }

  function supervisorChipLabelHtml(supervisor) {
    var name =
      supervisor.display_name ||
      supervisor.username ||
      supervisor.phone_number ||
      "Supervisor";
    var phone = supervisor.phone_number || "";
    var html =
      '<span class="admin-supervisor-chip__name">' +
      escapeHtml(name) +
      "</span>";
    if (phone && phone !== name) {
      html +=
        '<span class="admin-supervisor-chip__phone"> (' +
        escapeHtml(phone) +
        ")</span>";
    }
    return html;
  }

  function supervisorMatchesQuery(supervisor, query) {
    if (!query) return true;
    var haystack = [
      supervisor.display_name,
      supervisor.username,
      supervisor.phone_number,
      supervisorEditLabel(supervisor),
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.indexOf(query) !== -1;
  }

  function findSupervisorById(supervisorId) {
    var id = Number(supervisorId);
    return supervisors.find(function (supervisor) {
      return supervisor.id === id;
    });
  }

  function getAssignableSupervisors(fuelStationId) {
    var stationId = Number(fuelStationId);
    return supervisors.filter(function (supervisor) {
      if (!window.PortalAuthz.canHavePlatform(supervisor)) return false;
      return !(supervisor.assigned_platforms || []).some(function (station) {
        return Number(station.id) === stationId;
      });
    });
  }

  function fuelStationMatchesSearch(fuelStation, query) {
    if (!query) return true;
    var supervisorText = (fuelStation.operators || [])
      .map(function (supervisor) {
        return supervisorLabel(supervisor);
      })
      .join(" ");
    var haystack = [fuelStation.name, fuelStation.no, supervisorText]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return haystack.indexOf(query) !== -1;
  }

  function renderSupervisorChips(fuelStation, editable) {
    var assigned = fuelStation.operators || [];
    if (!assigned.length) {
      return '<div class="admin-item__meta">Assigned supervisors: None</div>';
    }

    var chips = assigned
      .map(function (supervisor) {
        var chip =
          '<span class="admin-supervisor-chip admin-station-picker__chip">' +
          '<span class="admin-supervisor-chip__label">' +
          supervisorChipLabelHtml(supervisor) +
          "</span>";
        if (editable) {
          chip +=
            '<button type="button" class="admin-supervisor-chip__remove" data-action="unassign-supervisor" data-supervisor-id="' +
            supervisor.id +
            '" aria-label="Remove Supervisor">&times;</button>';
        }
        chip += "</span>";
        return chip;
      })
      .join("");

    if (!editable) {
      chips +=
        '<span class="admin-supervisor-chip admin-supervisor-chip--more is-overflow-hidden" aria-hidden="true">' +
        '<span class="admin-supervisor-chip__label"></span>' +
        "</span>";
    }

    return (
      '<div class="admin-item__assigned">' +
      '<div class="admin-item__meta">Assigned supervisors:</div>' +
      '<div class="admin-station-picker__chips">' +
      chips +
      "</div>" +
      "</div>"
    );
  }

  var clampAssignedSupervisorChips = function () {};

  function renderAssignSupervisorControl(fuelStation) {
    if (
      !window.PortalAuthz.can(window.__ADMIN_ACTOR__, "platforms", "execute")
    ) {
      return "";
    }
    var assignable = getAssignableSupervisors(fuelStation.id);

    if (!assignable.length) {
      var emptyMessage = supervisors.some(function (supervisor) {
        return window.PortalAuthz.canHavePlatform(supervisor);
      })
        ? "All available supervisors are already assigned to this station."
        : "No supervisors available to assign.";
      return (
        '<div class="admin-item__assign-supervisor">' +
        '<span class="admin-item__meta">' +
        emptyMessage +
        "</span>" +
        "</div>"
      );
    }

    var resultsId =
      "supervisor-assign-results-" + Math.random().toString(36).slice(2, 9);

    return (
      '<div class="admin-item__assign-supervisor">' +
      '<label class="form-label">Assign supervisor</label>' +
      '<div class="admin-station-picker" data-role="supervisor-assign-picker">' +
      '<div class="admin-station-picker__field">' +
      '<input type="search" class="form-control admin-station-picker__search" data-role="supervisor-search" ' +
      'placeholder="Search supervisors…" autocomplete="off" aria-autocomplete="list" aria-expanded="false" ' +
      'aria-controls="' +
      resultsId +
      '" />' +
      '<button type="button" class="admin-station-picker__trigger" data-role="supervisor-trigger" ' +
      'aria-label="Show supervisors" tabindex="-1">' +
      '<svg class="admin-station-picker__chevron" viewBox="0 0 24 24" width="18" height="18" fill="none" ' +
      'stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polyline points="6 9 12 15 18 9" />' +
      "</svg></button></div>" +
      '<div class="admin-station-picker__menu" data-role="supervisor-menu" hidden>' +
      '<div class="admin-station-picker__results" id="' +
      resultsId +
      '" data-role="supervisor-results" role="listbox"></div>' +
      "</div></div></div>"
    );
  }

  function initSupervisorAssignPicker(pickerEl, fuelStation) {
    var searchInput = pickerEl.querySelector("[data-role='supervisor-search']");
    var triggerBtn = pickerEl.querySelector("[data-role='supervisor-trigger']");
    var menuEl = pickerEl.querySelector("[data-role='supervisor-menu']");
    var resultsEl = pickerEl.querySelector("[data-role='supervisor-results']");
    if (!searchInput || !triggerBtn || !menuEl || !resultsEl) return;

    function getAvailableSupervisors(query) {
      var normalized = (query || "").trim().toLowerCase();
      return getAssignableSupervisors(fuelStation.id).filter(function (supervisor) {
        return supervisorMatchesQuery(supervisor, normalized);
      });
    }

    function renderPickerResults(query) {
      resultsEl.innerHTML = "";
      var available = getAvailableSupervisors(query);

      if (!available.length) {
        var emptyEl = document.createElement("div");
        emptyEl.className =
          "admin-station-picker__result admin-station-picker__result--empty";
        emptyEl.textContent = getAssignableSupervisors(fuelStation.id).length
          ? "No matching supervisors"
          : "All supervisors assigned";
        resultsEl.appendChild(emptyEl);
        return;
      }

      available.forEach(function (supervisor) {
        var option = document.createElement("button");
        option.type = "button";
        option.className = "admin-station-picker__result";
        option.setAttribute("role", "option");
        option.dataset.supervisorId = String(supervisor.id);

        var nameEl = document.createElement("span");
        nameEl.className = "admin-station-picker__result-name";
        nameEl.textContent = supervisorEditLabel(supervisor);

        option.appendChild(nameEl);

        option.addEventListener("click", function () {
          var supervisorId = Number(option.dataset.supervisorId);
          if (!supervisorId) return;
          searchInput.value = "";
          closeMenu();
          assignSupervisor(fuelStation.id, supervisorId);
        });

        resultsEl.appendChild(option);
      });
    }

    function isMenuOpen() {
      return !menuEl.hidden;
    }

    function setMenuOpen(open) {
      menuEl.hidden = !open;
      pickerEl.classList.toggle("is-open", open);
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
      if (!document.body.contains(pickerEl)) {
        document.removeEventListener("click", handleDocumentClick);
        return;
      }
      if (!pickerEl.contains(event.target)) {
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
          ".admin-station-picker__result[data-supervisor-id]"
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
    renderPickerResults("");
  }

  function createFuelStationItem(fuelStation) {
    var item = document.createElement("article");
    item.className = "admin-item admin-item--station";
    item.dataset.id = String(fuelStation.id);
    var actions =
      window.PortalAuthz &&
      window.PortalAuthz.can(window.__ADMIN_ACTOR__, "platforms", "write")
        ? iconButton("edit", "Edit", iconEdit()) +
          iconButton("delete", "Delete", iconDelete(), true)
        : "";
    item.innerHTML =
      '<div class="admin-item__body">' +
      '<div class="admin-item__title admin-item__title--station">' +
      '<span class="admin-item__title-name">' +
      escapeHtml(fuelStation.name) +
      "</span>" +
      '<span class="admin-item__meta admin-item__meta--inline">No: ' +
      escapeHtml(fuelStation.no) +
      "</span>" +
      "</div>" +
      renderSupervisorChips(fuelStation, false) +
      "</div>" +
      '<div class="admin-item__actions">' +
      actions +
      "</div>";
    return item;
  }

  function createFuelStationForm(fuelStation) {
    var isEdit = !!fuelStation;
    var item = document.createElement("article");
    item.className = "admin-item admin-item--form";
    item.dataset.inlineForm = "fuel-station";
    if (isEdit) item.dataset.id = String(fuelStation.id);

    var form = document.createElement("form");
    form.className = "admin-item-form__body";
    form.noValidate = true;

    var nameGroup = document.createElement("div");
    nameGroup.className = "form-group";
    nameGroup.innerHTML =
      '<label class="form-label">Fuel Station Name <span class="required">*</span></label>' +
      '<input class="form-control" type="text" required autocomplete="off" />';
    var nameInput = nameGroup.querySelector("input");
    nameInput.value = isEdit ? fuelStation.name : "";
    form.appendChild(nameGroup);

    var noGroup = document.createElement("div");
    noGroup.className = "form-group";
    noGroup.innerHTML =
      '<label class="form-label">Fuel Station No. <span class="required">*</span></label>' +
      '<input class="form-control" type="text" required autocomplete="off" />';
    var noInput = noGroup.querySelector("input");
    noInput.value = isEdit ? fuelStation.no : "";
    form.appendChild(noGroup);

    if (isEdit) {
      var supervisorGroup = document.createElement("div");
      supervisorGroup.className = "form-group";
      supervisorGroup.innerHTML =
        renderSupervisorChips(fuelStation, true) +
        renderAssignSupervisorControl(fuelStation);
      form.appendChild(supervisorGroup);

      var pickerEl = supervisorGroup.querySelector(
        '[data-role="supervisor-assign-picker"]'
      );
      if (pickerEl) {
        initSupervisorAssignPicker(pickerEl, fuelStation);
      }

      supervisorGroup.addEventListener("click", function (e) {
        var button = e.target.closest("[data-action]");
        if (!button) return;
        var action = button.getAttribute("data-action");

        if (action === "unassign-supervisor") {
          var removeId = Number(button.getAttribute("data-supervisor-id"));
          if (!removeId) return;
          var assignedSupervisor = (fuelStation.operators || []).find(function (supervisor) {
            return supervisor.id === removeId;
          });
          var supervisorName = assignedSupervisor
            ? supervisorEditLabel(assignedSupervisor)
            : "this supervisor";
          unassignSupervisor(fuelStation.id, removeId, supervisorName);
        }
      });
    }

    var err = appendFormError(form);
    appendFormActions(form);

    function saveFuelStationForm(options) {
      options = options || {};
      err.textContent = "";
      var name = nameInput.value.trim();
      var stationNo = noInput.value.trim();
      if (!name) {
        err.textContent = "Fuel station name is required";
        return Promise.resolve(false);
      }
      if (!stationNo) {
        err.textContent = "Fuel Station No. is required";
        return Promise.resolve(false);
      }

      var payload = { name: name, no: stationNo };
      var request;
      if (isEdit) {
        payload.id = fuelStation.id;
        request = api("/api/admin/platforms", {
          method: "PUT",
          body: JSON.stringify(payload),
        });
      } else {
        request = api("/api/admin/platforms", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }

      return request.then(function (result) {
        if (!result.ok) {
          err.textContent = (result.data && result.data.error) || "Unable to save";
          return false;
        }
        clearInlineForm();
        if (options.silent) {
          return reloadFuelStationsList().then(function () {
            return true;
          });
        }
        return AdminConfirm.showSuccess({
          title: isEdit ? "Updated" : "Created",
          message: isEdit
            ? 'Fuel Station "' + name + '" was updated.'
            : 'Fuel Station "' + name + '" was created.',
        }).then(function () {
          return reloadFuelStationsList().then(function () {
            return true;
          });
        });
      });
    }

    var guard = createInlineFormGuard({
      getSnapshot: function () {
        return {
          name: nameInput.value.trim(),
          no: noInput.value.trim(),
        };
      },
      saveSilently: function () {
        return saveFuelStationForm({ silent: true });
      },
    });
    window.AdminInlineForm.setActiveGuard(guard);

    var onCancel = function () {
      guard
        .confirmSaveChanges("You have unsaved changes. Save before closing?")
        .then(function (canClose) {
          if (!canClose) return;
          clearInlineForm();
          renderFuelStations();
        });
    };
    appendFormHeader(
      form,
      isEdit ? "Edit Fuel Station" : "Add Fuel Station",
      onCancel
    );

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      saveFuelStationForm();
    });

    item.appendChild(form);
    return item;
  }

  function hideFuelStationsPagination() {
    shared.updateAdminListPagination(fuelStationsPagination, { show: false });
  }

  function resetFuelStationsPaging() {
    fuelStationsCurrentPage = 1;
    fuelStationsPageSize = null;
  }

  function getFuelStationsPageSize() {
    if (shared.isDesktopAdminList()) return FUEL_STATIONS_PAGE_SIZE;
    if (fuelStationsPageSize) return fuelStationsPageSize;
    fuelStationsPageSize = shared.measureAdminListPageSize(
      document.getElementById("fuel-stations-list"),
      120
    );
    return fuelStationsPageSize;
  }

  function fuelStationsHasMore() {
    return fuelStations.length < fuelStationsTotal;
  }

  function fuelStationsInfiniteEnabled() {
    return !inlineEditId;
  }

  function scheduleFuelStationsSearchLoad() {
    if (fuelStationsSearchDebounceTimer) clearTimeout(fuelStationsSearchDebounceTimer);
    fuelStationsSearchDebounceTimer = setTimeout(function () {
      resetFuelStationsPaging();
      loadFuelStations();
    }, 300);
  }

  function renderFuelStations(options) {
    options = options || {};
    var list = document.getElementById("fuel-stations-list");
    var empty = document.getElementById("fuel-stations-empty");
    if (inlineEditId || !options.append) {
      list.innerHTML = "";
    }

    if (inlineEditId === "new") {
      empty.hidden = true;
      if (fuelStationsSearchEmpty) fuelStationsSearchEmpty.hidden = true;
      hideFuelStationsPagination();
      list.appendChild(createFuelStationForm(null));
      scrollToForm(list.querySelector('[data-inline-form="fuel-station"]'));
      return;
    }

    if (inlineEditId) {
      var editing = fuelStations.find(function (fuelStation) {
        return fuelStation.id === inlineEditId;
      });
      if (editing) {
        empty.hidden = true;
        if (fuelStationsSearchEmpty) fuelStationsSearchEmpty.hidden = true;
        hideFuelStationsPagination();
        list.appendChild(createFuelStationForm(editing));
        scrollToForm(list.querySelector('[data-inline-form="fuel-station"]'));
        return;
      }
      inlineEditId = null;
      window.AdminInlineForm.clearActiveGuard();
    }

    window.AdminInlineForm.clearActiveGuard();
    if (!options.append) {
      var hasSearch = !!fuelStationsSearchQuery.trim();
      empty.hidden = fuelStations.length > 0 || hasSearch;
      if (fuelStationsSearchEmpty) {
        fuelStationsSearchEmpty.hidden = fuelStations.length > 0 || !hasSearch;
      }
    }

    var fromIndex = options.append ? options.fromIndex || 0 : 0;
    var nodes = fuelStations.slice(fromIndex).map(createFuelStationItem);
    if (options.append) {
      shared.appendAdminListItems(list, nodes);
    } else {
      nodes.forEach(function (node) {
        list.appendChild(node);
      });
      if (fuelStationsInfiniteEnabled()) shared.ensureAdminListSentinel(list);
    }

    shared.updateAdminListPagination(fuelStationsPagination, {
      show: true,
      itemCount: fuelStationsTotal,
      currentPage: fuelStationsCurrentPage,
      pageSize: FUEL_STATIONS_PAGE_SIZE,
    });
    clampAssignedSupervisorChips();
  }

  function assignSupervisor(fuelStationId, supervisorId) {
    var supervisor = findSupervisorById(supervisorId);
    var supervisorName = supervisor
      ? supervisorEditLabel(supervisor)
      : "Supervisor";

    return api("/api/admin/platforms/operators", {
      method: "PUT",
      body: JSON.stringify({
        platform_id: fuelStationId,
        operator_id: supervisorId,
      }),
    }).then(function (result) {
      if (!result.ok) {
        setStatus(
          (result.data && result.data.error) || "Unable to assign supervisor",
          true
        );
        return;
      }

      setStatus("");

      var reload = Promise.all([loadSupervisors(), reloadFuelStationsList()]);
      if (!window.AdminConfirm) {
        return reload;
      }

      return window.AdminConfirm.showSuccess({
        title: "Assigned",
        message:
          '"' + supervisorName + '" was assigned to this Fuel Station No.',
      }).then(function () {
        return reload;
      });
    });
  }

  function unassignSupervisor(fuelStationId, supervisorId, supervisorName) {
    var payload = {
      platform_id: fuelStationId,
      operator_id: supervisorId,
    };
    if (!window.AdminConfirm) {
      return api("/api/admin/platforms/operators", {
        method: "DELETE",
        body: JSON.stringify(payload),
      }).then(function (result) {
        if (!result.ok) {
          setStatus(
            (result.data && result.data.error) || "Unable to remove supervisor",
            true
          );
          return;
        }
        setStatus("");
        return Promise.all([loadSupervisors(), reloadFuelStationsList()]);
      });
    }

    return window.AdminConfirm.show({
      title: "Remove Supervisor",
      message:
        'Remove "' + supervisorName + '" from this Fuel Station No.?',
      confirmLabel: "Remove",
      successTitle: "Removed",
      successMessage: "Supervisor removed from this Fuel Station No.",
      onDelete: function () {
        return api("/api/admin/platforms/operators", {
          method: "DELETE",
          body: JSON.stringify(payload),
        }).then(function (result) {
          if (!result.ok) {
            setStatus(
              (result.data && result.data.error) || "Unable to remove supervisor",
              true
            );
          } else {
            setStatus("");
          }
          return result;
        });
      },
    }).then(function (outcome) {
      if (outcome === "deleted") {
        return Promise.all([loadSupervisors(), reloadFuelStationsList()]);
      }
    });
  }

  function loadSupervisors() {
    return api("/api/admin/users").then(function (result) {
      if (result.status === 401) {
        window.location.href = "/admin/login/";
        return;
      }
      if (result.status === 403) {
        supervisors = [];
        return;
      }
      if (!result.ok) {
        setStatus("Unable to load supervisors", true);
        return;
      }
      supervisors = (result.data.users || []).filter(function (user) {
        return window.PortalAuthz.canHavePlatform(user);
      });
    });
  }

  function loadFuelStations(options) {
    options = options || {};
    var append = !!options.append;
    var fromIndex = fuelStations.length;
    var page = append ? fuelStationsCurrentPage + 1 : fuelStationsCurrentPage;
    var url = shared.buildAdminPagedUrl("/api/admin/platforms", {
      page: page,
      pageSize: getFuelStationsPageSize(),
      search: fuelStationsSearchQuery,
    });
    if (!append) {
      shared.setListLoading(document.getElementById("fuel-stations-list"), true);
    }
    return api(url).then(function (result) {
      shared.setListLoading(document.getElementById("fuel-stations-list"), false);
      if (result.status === 401 || result.status === 403) {
        window.location.href = "/admin/login/";
        return;
      }
      if (!result.ok) {
        setStatus("Unable to load data", true);
        return;
      }
      var pageStations = result.data.platforms || [];
      if (typeof result.data.total === "number") {
        fuelStationsTotal = result.data.total;
      } else if (!append) {
        fuelStationsTotal = pageStations.length;
      }
      if (typeof result.data.page === "number" && result.data.page > 0) {
        fuelStationsCurrentPage = result.data.page;
      } else if (append) {
        fuelStationsCurrentPage = page;
      }
      if (append) {
        shared.concatAdminListById(fuelStations, pageStations);
      } else {
        fuelStations = pageStations;
      }
      shared.updateHeadingCount("fuel-stations-count", fuelStationsTotal, "fuel stations");
      if (append && fuelStations.length === fromIndex) return false;
      renderFuelStations(append ? { append: true, fromIndex: fromIndex } : {});
      setStatus("");
      if (!append && fuelStationsInfiniteScroll) return fuelStationsInfiniteScroll.refresh();
    });
  }

  function reloadFuelStationsList() {
    resetFuelStationsPaging();
    return loadFuelStations();
  }

  window.AdminViews.register({
    path: "/admin/fuel-stations",
    panelId: "panel-fuel-stations",
    title: "Fuel Station | al Maha Petroleum Products Marketing Company",
    requiredFeature: "platforms",
    init: function () {
      if (btnAddFuelStation) {
        btnAddFuelStation.hidden = !(
          window.PortalAuthz &&
          window.PortalAuthz.can(window.__ADMIN_ACTOR__, "platforms", "write")
        );
      }
      var importBtn = document.getElementById("btn-import-fs-data-stations");
      if (importBtn) {
        importBtn.hidden = !(
          window.PortalAuthz &&
          window.PortalAuthz.can(window.__ADMIN_ACTOR__, "platforms", "execute")
        );
      }
      document
        .getElementById("fuel-stations-list")
        .addEventListener("click", function (e) {
          var button = e.target.closest("[data-action]");
          if (!button) return;
          var item = button.closest(".admin-item");
          if (!item || item.dataset.inlineForm) return;
          var id = Number(item.dataset.id);
          var fuelStation = fuelStations.find(function (entry) {
            return entry.id === id;
          });
          if (!fuelStation) return;
          var action = button.getAttribute("data-action");

          if (action === "edit") {
            confirmLeaveInlineForm(
              "You have unsaved changes. Save before continuing?",
              function () {
                inlineEditId = fuelStation.id;
                renderFuelStations();
              }
            );
            return;
          }
          if (action === "delete") {
            AdminConfirm.show({
              title: "Delete Fuel Station",
              message:
                'Are you sure you want to delete Fuel Station "' +
                fuelStation.name +
                '" (' +
                fuelStation.no +
                ')? This action cannot be undone.',
              successTitle: "Deleted",
              successMessage:
                'Fuel Station "' + fuelStation.name + '" was deleted.',
              onDelete: function () {
                return api("/api/admin/platforms", {
                  method: "DELETE",
                  body: JSON.stringify({ id: fuelStation.id }),
                });
              },
            }).then(function (outcome) {
              if (outcome === "deleted") return reloadFuelStationsList();
            });
          }
        });

      btnAddFuelStation.addEventListener("click", function () {
        confirmLeaveInlineForm(
          "You have unsaved changes. Save before continuing?",
          function () {
            inlineEditId = "new";
            renderFuelStations();
          }
        );
      });

      if (fuelStationsSearchInput) {
        fuelStationsSearchInput.addEventListener("input", function () {
          var nextQuery = fuelStationsSearchInput.value;
          var previousQuery = fuelStationsSearchQuery;
          if (!window.AdminInlineForm.hasUnsavedChanges()) {
            fuelStationsSearchQuery = nextQuery;
            scheduleFuelStationsSearchLoad();
            return;
          }
          window.AdminInlineForm.confirmSaveChanges(
            "You have unsaved changes. Save before continuing?"
          ).then(function (canProceed) {
            if (canProceed) {
              fuelStationsSearchQuery = nextQuery;
              scheduleFuelStationsSearchLoad();
            } else {
              fuelStationsSearchInput.value = previousQuery;
            }
          });
        });
        fuelStationsSearchInput.addEventListener("search", function () {
          if (!fuelStationsSearchInput.value) {
            var previousQuery = fuelStationsSearchQuery;
            if (!window.AdminInlineForm.hasUnsavedChanges()) {
              fuelStationsSearchQuery = "";
              scheduleFuelStationsSearchLoad();
              return;
            }
            window.AdminInlineForm.confirmSaveChanges(
              "You have unsaved changes. Save before continuing?"
            ).then(function (canProceed) {
              if (canProceed) {
                fuelStationsSearchQuery = "";
                scheduleFuelStationsSearchLoad();
              } else {
                fuelStationsSearchInput.value = previousQuery;
              }
            });
          }
        });
      }

      shared.bindAdminListPagination(
        panelFuelStations,
        function () {
          return {
            currentPage: fuelStationsCurrentPage,
            itemCount: fuelStationsTotal,
          };
        },
        function (nextPage) {
          fuelStationsCurrentPage = nextPage;
          loadFuelStations();
        },
        FUEL_STATIONS_PAGE_SIZE
      );

      fuelStationsInfiniteScroll = shared.bindAdminListInfiniteScroll({
        getListEl: function () {
          return document.getElementById("fuel-stations-list");
        },
        getRootEl: function () {
          return document.getElementById("fuel-stations-list");
        },
        isEnabled: fuelStationsInfiniteEnabled,
        hasMore: fuelStationsHasMore,
        loadMore: function () {
          return loadFuelStations({ append: true });
        },
      });

      shared.onAdminListDesktopChange(function () {
        if (panelFuelStations.hidden) return;
        if (inlineEditId) {
          renderFuelStations();
          return;
        }
        resetFuelStationsPaging();
        loadFuelStations();
      });

      if (
        window.PortalAuthz &&
        window.PortalAuthz.can(window.__ADMIN_ACTOR__, "platforms", "execute")
      ) {
        shared.initFsDataImport("btn-import-fs-data-stations", fuelStationsStatus, function () {
          resetFuelStationsPaging();
          return loadSupervisors().then(loadFuelStations);
        });
      }

      clampAssignedSupervisorChips = shared.initAssignedChipClamp(
        document.getElementById("fuel-stations-list"),
        ".admin-item--station .admin-item__assigned",
        "supervisors"
      );
    },
    activate: function () {
      resetFuelStationsPaging();
      return loadSupervisors().then(loadFuelStations);
    },
    deactivate: function () {
      clearInlineForm();
      fuelStationsSearchQuery = "";
      resetFuelStationsPaging();
      if (fuelStationsSearchDebounceTimer) clearTimeout(fuelStationsSearchDebounceTimer);
      if (fuelStationsSearchInput) fuelStationsSearchInput.value = "";
      if (fuelStationsSearchEmpty) fuelStationsSearchEmpty.hidden = true;
      if (fuelStationsInfiniteScroll) fuelStationsInfiniteScroll.disconnect();
      hideFuelStationsPagination();
      setStatus("");
    },
  });
})();
