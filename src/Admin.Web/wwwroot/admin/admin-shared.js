(function () {
  var SVG_ATTRS =
    'viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

  function api(path, options) {
    options = options || {};
    options.credentials = "same-origin";
    options.headers = Object.assign(
      { "Content-Type": "application/json" },
      options.headers || {}
    );
    return fetch(path, options).then(function (res) {
      return res.text().then(function (text) {
        var data = {};
        if (text) {
          try {
            data = JSON.parse(text);
          } catch (err) {
            data = { error: "Request failed" };
          }
        } else if (!res.ok) {
          data = { error: "Request failed" };
        }
        return { ok: res.ok, status: res.status, data: data };
      });
    });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function roleLabel(role) {
    if (window.PortalAuthz) return window.PortalAuthz.roleLabel(role);
    if (role === "superadmin") return "Super Admin";
    if (role === "operator") return "Supervisor";
    if (role === "admin") return "Admin";
    return role;
  }

  function userDisplayName(user) {
    return user.display_name || user.username || "Unknown";
  }

  function iconEdit() {
    return (
      "<svg " +
      SVG_ATTRS +
      ">" +
      '<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>' +
      '<path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.65-.65l.84-2.873a2 2 0 0 1 .506-.852z"/>' +
      "</svg>"
    );
  }

  function iconDelete() {
    return (
      "<svg " +
      SVG_ATTRS +
      ">" +
      '<path d="M3 6h18"/>' +
      '<path d="M8 6V4h8v2"/>' +
      '<path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/>' +
      '<line x1="10" y1="11" x2="10" y2="17"/>' +
      '<line x1="14" y1="11" x2="14" y2="17"/>' +
      "</svg>"
    );
  }

  function iconUpload() {
    return (
      "<svg " +
      SVG_ATTRS +
      ">" +
      '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>' +
      '<polyline points="17 8 12 3 7 8"/>' +
      '<line x1="12" y1="3" x2="12" y2="15"/>' +
      "</svg>"
    );
  }

  function iconInfo() {
    return (
      "<svg " +
      SVG_ATTRS +
      ">" +
      '<circle cx="12" cy="12" r="10"/>' +
      '<path d="M12 16v-4"/>' +
      '<path d="M12 8h.01"/>' +
      "</svg>"
    );
  }

  function iconCrop() {
    return (
      "<svg " +
      SVG_ATTRS +
      ">" +
      '<path d="M6 2v14a2 2 0 0 0 2 2h14"/>' +
      '<path d="M18 22V8a2 2 0 0 0-2-2H2"/>' +
      "</svg>"
    );
  }

  var NAV_SVG_ATTRS =
    'viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

  function iconChevronPrev() {
    return (
      "<svg " +
      NAV_SVG_ATTRS +
      '><polyline points="15 18 9 12 15 6" /></svg>'
    );
  }

  function iconChevronNext() {
    return (
      "<svg " +
      NAV_SVG_ATTRS +
      '><polyline points="9 6 15 12 9 18" /></svg>'
    );
  }

  function iconButton(action, label, iconHtml, danger) {
    return (
      '<button type="button" class="btn ' +
      (danger ? "btn-danger" : "btn-outline") +
      ' btn-sm btn-icon" data-action="' +
      action +
      '" aria-label="' +
      label +
      '" title="' +
      label +
      '">' +
      iconHtml +
      "</button>"
    );
  }

  function scrollToForm(el) {
    if (el && el.scrollIntoView) {
      el.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function appendFormHeader(form, titleText, onClose) {
    var header = document.createElement("div");
    header.className = "admin-item-form__header";
    var title = document.createElement("h2");
    title.className = "admin-item-form__title";
    title.textContent = titleText;
    var closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "admin-item-form__close";
    closeBtn.setAttribute("aria-label", "Close");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", onClose);
    header.appendChild(title);
    header.appendChild(closeBtn);
    form.insertBefore(header, form.firstChild);
  }

  function appendFormActions(form) {
    var actions = document.createElement("div");
    actions.className = "wizard-actions as-actions-end";
    // Cancel does what the form's × does.
    var cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.className = "btn as-btn-cancel";
    cancelBtn.textContent = "Cancel";
    cancelBtn.addEventListener("click", function () {
      var close = form.querySelector(".admin-item-form__close");
      if (close) close.click();
    });
    var saveBtn = document.createElement("button");
    saveBtn.type = "submit";
    saveBtn.className = "btn as-btn-save";
    saveBtn.textContent = "Save";
    actions.appendChild(cancelBtn);
    actions.appendChild(saveBtn);
    form.appendChild(actions);
  }

  function appendFormError(form) {
    var err = document.createElement("div");
    err.className = "form-error";
    err.setAttribute("role", "alert");
    form.appendChild(err);
    return err;
  }

  function setListLoading(listEl, isLoading) {
    if (!listEl) return;
    var existing = listEl.querySelector(".admin-list-loading");
    if (isLoading) {
      if (existing) return;
      var wrap = document.createElement("div");
      wrap.className = "admin-list-loading";
      wrap.setAttribute("role", "status");
      wrap.setAttribute("aria-live", "polite");
      var spinner = document.createElement("div");
      spinner.className = "admin-list-loading__spinner";
      spinner.setAttribute("aria-hidden", "true");
      var label = document.createElement("span");
      label.textContent = "Loading…";
      wrap.appendChild(spinner);
      wrap.appendChild(label);
      listEl.innerHTML = "";
      listEl.appendChild(wrap);
      return;
    }
    if (existing) existing.remove();
  }

  function normalizePath(path) {
    if (!path) return "/";
    var p = path.split("?")[0].split("#")[0];
    if (p.endsWith("/index.html")) {
      p = p.slice(0, -"/index.html".length) || "/";
    }
    if (p.length > 1 && p.endsWith("/")) {
      p = p.slice(0, -1);
    }
    return p || "/";
  }

  function updateHeadingCount(elementId, count, label) {
    var el = document.getElementById(elementId);
    if (!el) return;
    if (!count || count <= 0) {
      el.hidden = true;
      el.textContent = "";
      el.removeAttribute("aria-label");
      return;
    }
    el.hidden = false;
    el.textContent = String(count);
    el.setAttribute("aria-label", count + " " + label);
  }

  function formatFsImportSummary(data) {
    var parts = [];
    if (data.platforms_created) parts.push(data.platforms_created + " station(s) created");
    if (data.platforms_updated) parts.push(data.platforms_updated + " station(s) updated");
    if (data.operators_created) parts.push(data.operators_created + " supervisor(s) created");
    if (data.assignments_added) parts.push(data.assignments_added + " assignment(s) added");
    if (data.rows_skipped) parts.push(data.rows_skipped + " row(s) skipped");

    var summary = parts.length ? parts.join(", ") : "No changes were needed.";
    var warnings = data.warnings || [];
    if (warnings.length) {
      summary +=
        "\n\n" +
        warnings.length +
        " warning(s): " +
        warnings.slice(0, 3).join("; ");
      if (warnings.length > 3) summary += "…";
    }
    return summary;
  }

  function initFsDataImport(buttonId, statusEl, onSuccess) {
    var button = document.getElementById(buttonId);
    if (!button) return;

    var input = document.createElement("input");
    input.type = "file";
    input.accept = ".xlsx";
    input.hidden = true;
    document.body.appendChild(input);

    function setStatus(message, isError) {
      if (!statusEl) return;
      statusEl.textContent = message || "";
      statusEl.classList.toggle("is-error", !!isError);
    }

    button.addEventListener("click", function () {
      input.click();
    });

    input.addEventListener("change", function () {
      var file = input.files && input.files[0];
      input.value = "";
      if (!file) return;

      if (!file.name.toLowerCase().endsWith(".xlsx")) {
        setStatus("Only .xlsx files are supported", true);
        return;
      }

      if (!window.AdminConfirm) {
        setStatus("Import dialog is unavailable", true);
        return;
      }

      setStatus("");

      AdminConfirm.showConfirm({
        title: "Import from Excel?",
        message: "Import \"" + file.name + "\"?",
        confirmLabel: "Import",
      }).then(function (outcome) {
        if (outcome !== "confirmed") return;

        button.disabled = true;
        AdminConfirm.showProcessing({
          title: "Importing",
          message: "Uploading and processing " + file.name + "…",
        });

        var formData = new FormData();
        formData.append("file", file);

        fetch("/api/admin/import/platform-data", {
          method: "POST",
          credentials: "same-origin",
          body: formData,
        })
          .then(function (res) {
            return res.json().then(function (data) {
              return { ok: res.ok, data: data };
            });
          })
          .then(function (result) {
            AdminConfirm.hideProcessing();
            button.disabled = false;

            if (!result.ok) {
            return AdminConfirm.showSuccess({
              title: "Import failed",
              message: (result.data && result.data.error) || "Import failed",
            });
            }

            var data = result.data || {};
            var warnings = data.warnings || [];
            return AdminConfirm.showSuccess({
              title: "Import complete",
              message: formatFsImportSummary(data),
              okLabel: "OK",
            }).then(function () {
              if (onSuccess) onSuccess();
            });
          })
          .catch(function () {
            AdminConfirm.hideProcessing();
            button.disabled = false;
            AdminConfirm.showSuccess({
              title: "Import failed",
              message: "Import failed. Please try again.",
            });
          });
      });
    });
  }

  var views = [];
  var activeInlineFormGuard = null;

  function createInlineFormGuard(options) {
    options = options || {};
    var savedSnapshot = JSON.stringify(options.getSnapshot());

    function hasUnsavedChanges() {
      return JSON.stringify(options.getSnapshot()) !== savedSnapshot;
    }

    function confirmSaveChanges(message) {
      if (!hasUnsavedChanges()) {
        return Promise.resolve(true);
      }
      if (!window.AdminConfirm) {
        if (
          !window.confirm(
            message || "You have unsaved changes. Save before continuing?"
          )
        ) {
          return Promise.resolve(false);
        }
        return options.saveSilently().then(function (saved) {
          if (saved) {
            savedSnapshot = JSON.stringify(options.getSnapshot());
          }
          return saved;
        });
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
            message: "Saving…",
          });
        }
        return options.saveSilently().then(function (saved) {
          if (window.AdminConfirm.hideProcessing) {
            window.AdminConfirm.hideProcessing();
          }
          if (saved) {
            savedSnapshot = JSON.stringify(options.getSnapshot());
          }
          return saved;
        });
      });
    }

    function resetSnapshot() {
      savedSnapshot = JSON.stringify(options.getSnapshot());
    }

    return {
      hasUnsavedChanges: hasUnsavedChanges,
      confirmSaveChanges: confirmSaveChanges,
      resetSnapshot: resetSnapshot,
    };
  }

  window.AdminInlineForm = {
    setActiveGuard: function (guard) {
      activeInlineFormGuard = guard || null;
    },
    clearActiveGuard: function () {
      activeInlineFormGuard = null;
    },
    hasUnsavedChanges: function () {
      return !!(activeInlineFormGuard && activeInlineFormGuard.hasUnsavedChanges());
    },
    confirmSaveChanges: function (message) {
      if (!activeInlineFormGuard) {
        return Promise.resolve(true);
      }
      return activeInlineFormGuard.confirmSaveChanges(message);
    },
  };

  function visibleAssignedChips(container) {
    var chips = container.querySelectorAll(".admin-supervisor-chip");
    var visible = [];
    for (var i = 0; i < chips.length; i++) {
      if (!chips[i].classList.contains("is-overflow-hidden")) {
        visible.push(chips[i]);
      }
    }
    return visible;
  }

  function assignedChipRowCount(container) {
    var chips = visibleAssignedChips(container);
    var tops = {};
    var count = 0;
    for (var i = 0; i < chips.length; i++) {
      var top = String(Math.round(chips[i].offsetTop));
      if (!tops[top]) {
        tops[top] = true;
        count += 1;
      }
    }
    return count;
  }

  function hideMoreChip(moreChip) {
    moreChip.classList.add("is-overflow-hidden");
    moreChip.setAttribute("aria-hidden", "true");
    moreChip.removeAttribute("title");
    moreChip.removeAttribute("aria-label");
    var label = moreChip.querySelector(".admin-supervisor-chip__label");
    if (label) label.textContent = "";
  }

  function showMoreChip(moreChip, hiddenCount, moreNoun) {
    moreChip.classList.remove("is-overflow-hidden");
    moreChip.removeAttribute("aria-hidden");
    var message = hiddenCount + " more " + moreNoun;
    moreChip.title = message;
    moreChip.setAttribute("aria-label", message);
    var label = moreChip.querySelector(".admin-supervisor-chip__label");
    if (label) label.textContent = "+" + hiddenCount;
  }

  function hiddenRegularChipCount(chips) {
    var count = 0;
    for (var i = 0; i < chips.length; i++) {
      if (chips[i].classList.contains("is-overflow-hidden")) {
        count += 1;
      }
    }
    return count;
  }

  function lastVisibleRegularChipIndex(chips) {
    for (var i = chips.length - 1; i >= 0; i--) {
      if (!chips[i].classList.contains("is-overflow-hidden")) {
        return i;
      }
    }
    return -1;
  }

  function firstHiddenRegularChipIndex(chips) {
    for (var i = 0; i < chips.length; i++) {
      if (chips[i].classList.contains("is-overflow-hidden")) {
        return i;
      }
    }
    return -1;
  }

  function syncMoreChip(moreChip, chips, moreNoun) {
    var hiddenCount = hiddenRegularChipCount(chips);
    if (hiddenCount > 0) {
      showMoreChip(moreChip, hiddenCount, moreNoun);
    } else {
      hideMoreChip(moreChip);
    }
  }

  function clampAssignedChipGroup(container, moreNoun) {
    var chips = container.querySelectorAll(
      ".admin-supervisor-chip:not(.admin-supervisor-chip--more)"
    );
    var moreChip = container.querySelector(".admin-supervisor-chip--more");
    if (!chips.length || !moreChip) return;

    syncMoreChip(moreChip, chips, moreNoun);

    var hidOverflow = false;
    while (assignedChipRowCount(container) > 2) {
      var lastVisible = lastVisibleRegularChipIndex(chips);
      if (lastVisible < 0) break;
      chips[lastVisible].classList.add("is-overflow-hidden");
      syncMoreChip(moreChip, chips, moreNoun);
      hidOverflow = true;
    }

    if (!hidOverflow) {
      var nextHidden = firstHiddenRegularChipIndex(chips);
      while (nextHidden >= 0) {
        chips[nextHidden].classList.remove("is-overflow-hidden");
        syncMoreChip(moreChip, chips, moreNoun);
        if (assignedChipRowCount(container) > 2) {
          chips[nextHidden].classList.add("is-overflow-hidden");
          syncMoreChip(moreChip, chips, moreNoun);
          break;
        }
        nextHidden = firstHiddenRegularChipIndex(chips);
      }
    }

    container.style.maxHeight = String(container.scrollHeight + 1) + "px";
  }

  function clampAssignedChips(listEl, groupSelector, moreNoun) {
    if (!listEl) return;
    var groups = listEl.querySelectorAll(groupSelector);
    for (var i = 0; i < groups.length; i++) {
      clampAssignedChipGroup(groups[i], moreNoun);
    }
  }

  function initAssignedChipClamp(listEl, groupSelector, moreNoun) {
    function clampNow() {
      clampAssignedChips(listEl, groupSelector, moreNoun);
    }

    if (!listEl) return clampNow;

    var scheduled = false;
    var lastWidth = null;

    function schedule() {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(function () {
        scheduled = false;
        clampNow();
      });
    }

    if (typeof ResizeObserver === "function") {
      new ResizeObserver(function (entries) {
        var entry = entries[0];
        if (!entry) return;
        var nextWidth = Math.round(entry.contentRect.width);
        if (nextWidth === lastWidth) return;
        lastWidth = nextWidth;
        schedule();
      }).observe(listEl);
    }
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(schedule);
    }
    window.addEventListener("resize", schedule);
    return clampNow;
  }

  var ADMIN_LIST_DESKTOP_MQL = window.matchMedia("(min-width: 641px)");
  var ADMIN_LIST_PAGE_SIZE = 5;

  function isDesktopAdminList() {
    return ADMIN_LIST_DESKTOP_MQL.matches;
  }

  function resolveAdminListPageSize(pageSize) {
    return pageSize || ADMIN_LIST_PAGE_SIZE;
  }

  function adminListPageCount(itemCount, pageSize) {
    var size = resolveAdminListPageSize(pageSize);
    return itemCount > 0 ? Math.ceil(itemCount / size) : 1;
  }

  function clampAdminListPage(page, itemCount, pageSize) {
    var pages = adminListPageCount(itemCount, pageSize);
    return Math.min(Math.max(page, 1), pages);
  }

  function paginateAdminListItems(items, page, pageSize) {
    if (!isDesktopAdminList()) return items;
    var size = resolveAdminListPageSize(pageSize);
    var start = (page - 1) * size;
    return items.slice(start, start + size);
  }

  function buildAdminListPaginationHtml(options) {
    options = options || {};
    var currentPage = options.currentPage || 1;
    var totalPages = options.totalPages || 1;
    var atFirst = currentPage <= 1;
    var atLast = currentPage >= totalPages;

    return (
      '<div class="admin-pagination__controls">' +
      '<button type="button" class="admin-pagination__nav-btn" data-page-action="prev" aria-label="Previous page"' +
      (atFirst ? " disabled" : "") +
      ">" +
      iconChevronPrev() +
      "</button>" +
      '<span class="admin-pagination__status">Page ' +
      currentPage +
      " of " +
      totalPages +
      "</span>" +
      '<button type="button" class="admin-pagination__nav-btn" data-page-action="next" aria-label="Next page"' +
      (atLast ? " disabled" : "") +
      ">" +
      iconChevronNext() +
      "</button>" +
      "</div>"
    );
  }

  function updateAdminListPagination(navEl, options) {
    if (!navEl) return;
    options = options || {};
    var itemCount = options.itemCount || 0;
    var currentPage = options.currentPage || 1;
    var pageSize = resolveAdminListPageSize(options.pageSize);
    var show =
      !!options.show && isDesktopAdminList() && adminListPageCount(itemCount, pageSize) > 1;

    if (!show) {
      navEl.hidden = true;
      navEl.innerHTML = "";
      return;
    }

    var totalPages = adminListPageCount(itemCount, pageSize);
    navEl.hidden = false;
    navEl.innerHTML = buildAdminListPaginationHtml({
      currentPage: currentPage,
      totalPages: totalPages,
      ariaLabel: options.ariaLabel,
    });
  }

  function bindAdminListPagination(container, getPageState, onPageChange, pageSize) {
    if (!container) return;
    var listPageSize = resolveAdminListPageSize(pageSize);

    container.addEventListener("click", function (e) {
      var pageButton = e.target.closest("[data-page-action]");
      if (!pageButton || pageButton.disabled) return;

      var state = getPageState();
      if (!state) return;

      var action = pageButton.getAttribute("data-page-action");
      var totalPages = adminListPageCount(state.itemCount, listPageSize);
      var nextPage = state.currentPage;

      if (action === "prev" && state.currentPage > 1) {
        nextPage = state.currentPage - 1;
      } else if (action === "next" && state.currentPage < totalPages) {
        nextPage = state.currentPage + 1;
      } else {
        return;
      }

      onPageChange(nextPage);
    });
  }

  function onAdminListDesktopChange(callback) {
    if (!ADMIN_LIST_DESKTOP_MQL.addEventListener) return;
    ADMIN_LIST_DESKTOP_MQL.addEventListener("change", callback);
  }

  function adminListGapPx(listEl) {
    if (!listEl) return 12;
    var style = window.getComputedStyle(listEl);
    var gap = parseFloat(style.rowGap || style.gap);
    return Number.isFinite(gap) ? gap : 12;
  }

  function measureAdminListPageSize(listEl, estimatePx) {
    var estimate = estimatePx || 88;
    var listTop = listEl ? listEl.getBoundingClientRect().top : 0;
    var available = window.innerHeight - listTop;
    if (available < 1) available = window.innerHeight;
    var sample = listEl && listEl.querySelector(".admin-item:not(.admin-item--form)");
    var itemHeight = sample ? sample.getBoundingClientRect().height : estimate;
    if (!(itemHeight > 0)) itemHeight = estimate;
    var stride = itemHeight + adminListGapPx(listEl);
    if (!(stride > 0)) stride = estimate;
    return Math.max(1, Math.ceil(available / stride) + 1);
  }

  function listNeedsMoreFill(listEl) {
    if (!listEl) return false;
    return document.documentElement.scrollHeight <= window.innerHeight + 8;
  }

  function ensureAdminListSentinel(listEl) {
    if (!listEl) return null;
    var sentinel = listEl.querySelector(".admin-list-sentinel");
    if (!sentinel) {
      sentinel = document.createElement("div");
      sentinel.className = "admin-list-sentinel";
      sentinel.setAttribute("aria-hidden", "true");
      listEl.appendChild(sentinel);
    }
    return sentinel;
  }

  function appendAdminListItems(listEl, nodes) {
    if (!listEl) return;
    var sentinel = listEl.querySelector(".admin-list-sentinel");
    nodes.forEach(function (node) {
      if (sentinel) listEl.insertBefore(node, sentinel);
      else listEl.appendChild(node);
    });
    ensureAdminListSentinel(listEl);
  }

  function concatAdminListById(existing, incoming) {
    var seen = Object.create(null);
    existing.forEach(function (item) {
      seen[item.id] = true;
    });
    incoming.forEach(function (item) {
      if (!seen[item.id]) {
        seen[item.id] = true;
        existing.push(item);
      }
    });
    return existing;
  }

  function buildAdminPagedUrl(path, options) {
    options = options || {};
    var params = new URLSearchParams();
    if (options.page) params.set("page", String(options.page));
    if (options.pageSize) params.set("page_size", String(options.pageSize));
    var search = options.search && String(options.search).trim();
    if (search) params.set("search", search);
    if (options.kind) params.set("kind", options.kind);
    var query = params.toString();
    return query ? path + "?" + query : path;
  }

  function bindAdminListInfiniteScroll(options) {
    var observer = null;
    var loading = false;

    function enabled() {
      if (!options.isEnabled) return !isDesktopAdminList();
      return options.isEnabled();
    }

    function disconnect() {
      if (observer) {
        observer.disconnect();
        observer = null;
      }
    }

    function attach() {
      disconnect();
      if (!enabled()) return;
      var listEl = options.getListEl && options.getListEl();
      if (!listEl) return;
      var sentinel = ensureAdminListSentinel(listEl);
      var rootEl = options.getRootEl ? options.getRootEl() : null;
      observer = new IntersectionObserver(
        function (entries) {
          if (!enabled() || loading) return;
          if (!entries.some(function (entry) {
            return entry.isIntersecting;
          }))
            return;
          if (!options.hasMore || !options.hasMore()) return;
          loading = true;
          Promise.resolve(options.loadMore())
            .catch(function () {})
            .then(function (added) {
              loading = false;
              if (added === false) return;
              return fillIfNeeded();
            });
        },
        { root: rootEl, rootMargin: "80px", threshold: 0 }
      );
      observer.observe(sentinel);
    }

    function fillIfNeeded() {
      if (!enabled() || loading) return Promise.resolve();
      if (!options.hasMore || !options.hasMore()) return Promise.resolve();
      var listEl = options.getListEl && options.getListEl();
      var needsFill = options.getRootEl
        ? options.getRootEl().scrollHeight <= options.getRootEl().clientHeight + 8
        : listNeedsMoreFill(listEl);
      if (!needsFill) return Promise.resolve();
      loading = true;
      return Promise.resolve(options.loadMore())
        .catch(function () {})
        .then(function (added) {
          loading = false;
          if (added === false) return;
          return fillIfNeeded();
        });
    }

    return {
      refresh: function () {
        attach();
        return fillIfNeeded();
      },
      disconnect: disconnect,
    };
  }


  /* ---------- load-problem card ----------
     Shown in place of a page's content when its data can't load. The server says what went wrong (problem.kind,
     title, message, database, file, reference, time); an older plain { error } still gets a card. */
  var PROBLEM_ICONS = {
    database:
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.7 4 3 9 3s9-1.3 9-3V5"/><path d="M3 12c0 1.7 4 3 9 3s9-1.3 9-3"/></svg>',
    warning:
      '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',
  };
  var PROBLEM_LABELS = {
    not_set_up: "Database not set up",
    unreachable: "Can't connect to the database",
    timeout: "Database didn't answer in time",
    unexpected: "Unexpected server error",
  };

  function formatProblemTime(iso) {
    var d = iso ? new Date(iso) : new Date();
    if (isNaN(d.getTime())) return "";
    return d.toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  function renderProblem(container, data, opts) {
    if (!container) return;
    opts = opts || {};
    data = data || {};
    var p = data.problem || {
      kind: "unexpected",
      title: opts.fallbackTitle || "Couldn't load this page",
      message: data.error || "Something went wrong. Try again in a moment.",
    };
    var isDb = p.kind && p.kind !== "unexpected";
    var rows = [["Problem", PROBLEM_LABELS[p.kind] || "Unexpected server error"]];
    if (p.database) rows.push(["Database", p.database + (p.file ? " (" + p.file + ")" : "")]);
    if (p.reference) rows.push(["Reference", p.reference]);
    rows.push(["Time", formatProblemTime(p.time)]);
    container.innerHTML =
      '<div class="load-problem" role="alert">' +
      '<div class="load-problem__icon' + (isDb ? " load-problem__icon--db" : "") + '">' + (isDb ? PROBLEM_ICONS.database : PROBLEM_ICONS.warning) + "</div>" +
      '<h3 class="load-problem__title">' + escapeHtml(p.title || "Couldn't load this page") + "</h3>" +
      '<p class="load-problem__message">' + escapeHtml(p.message || "") + "</p>" +
      '<div class="load-problem__actions">' +
      '<button type="button" class="btn as-btn-cancel" data-problem-retry>Try again</button>' +
      '<button type="button" class="btn as-btn-save" data-problem-details aria-expanded="false">Technical details</button>' +
      "</div>" +
      '<dl class="load-problem__details" hidden>' +
      rows.map(function (r) { return "<dt>" + escapeHtml(r[0]) + "</dt><dd>" + escapeHtml(r[1]) + "</dd>"; }).join("") +
      "</dl></div>";
    var retry = container.querySelector("[data-problem-retry]");
    var details = container.querySelector("[data-problem-details]");
    var panel = container.querySelector(".load-problem__details");
    retry.addEventListener("click", function () {
      retry.disabled = true;
      Promise.resolve(opts.onRetry && opts.onRetry()).then(function () { retry.disabled = false; }, function () { retry.disabled = false; });
    });
    details.addEventListener("click", function () {
      panel.hidden = !panel.hidden;
      details.setAttribute("aria-expanded", String(!panel.hidden));
    });
  }

  window.AdminShared = {
    api: api,
    renderProblem: renderProblem,
    escapeHtml: escapeHtml,
    roleLabel: roleLabel,
    userDisplayName: userDisplayName,
    iconEdit: iconEdit,
    iconDelete: iconDelete,
    iconUpload: iconUpload,
    iconCrop: iconCrop,
    iconInfo: iconInfo,
    iconChevronPrev: iconChevronPrev,
    iconChevronNext: iconChevronNext,
    iconButton: iconButton,
    scrollToForm: scrollToForm,
    appendFormHeader: appendFormHeader,
    appendFormActions: appendFormActions,
    appendFormError: appendFormError,
    normalizePath: normalizePath,
    setListLoading: setListLoading,
    updateHeadingCount: updateHeadingCount,
    initFsDataImport: initFsDataImport,
    createInlineFormGuard: createInlineFormGuard,
    clampAssignedChips: clampAssignedChips,
    initAssignedChipClamp: initAssignedChipClamp,
    ADMIN_LIST_PAGE_SIZE: ADMIN_LIST_PAGE_SIZE,
    isDesktopAdminList: isDesktopAdminList,
    adminListPageCount: adminListPageCount,
    clampAdminListPage: clampAdminListPage,
    paginateAdminListItems: paginateAdminListItems,
    buildAdminListPaginationHtml: buildAdminListPaginationHtml,
    updateAdminListPagination: updateAdminListPagination,
    bindAdminListPagination: bindAdminListPagination,
    onAdminListDesktopChange: onAdminListDesktopChange,
    measureAdminListPageSize: measureAdminListPageSize,
    ensureAdminListSentinel: ensureAdminListSentinel,
    appendAdminListItems: appendAdminListItems,
    concatAdminListById: concatAdminListById,
    buildAdminPagedUrl: buildAdminPagedUrl,
    bindAdminListInfiniteScroll: bindAdminListInfiniteScroll,
    can: function (user, feature, access) {
      return window.PortalAuthz ? window.PortalAuthz.can(user, feature, access) : false;
    },
    hasAdminAreaAccess: function (user) {
      return window.PortalAuthz ? window.PortalAuthz.hasAdminAreaAccess(user) : false;
    },
    homePath: function (user) {
      return window.PortalAuthz ? window.PortalAuthz.homePath(user) : "/login/";
    },
  };

  window.AdminViews = {
    register: function (view) {
      views.push(view);
    },
    getAll: function () {
      return views.slice();
    },
    getByPath: function (path) {
      var normalized = normalizePath(path);
      var i;
      for (i = 0; i < views.length; i++) {
        if (views[i].disabled) continue;
        if (views[i].path === normalized) return views[i];
      }
      for (i = 0; i < views.length; i++) {
        if (views[i].disabled) continue;
        if (typeof views[i].match === "function" && views[i].match(normalized)) {
          return views[i];
        }
      }
      return null;
    },
  };
})();
