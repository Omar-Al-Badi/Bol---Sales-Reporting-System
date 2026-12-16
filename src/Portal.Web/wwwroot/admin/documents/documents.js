(function () {
  var shared = window.AdminShared;
  var api = shared.api;
  var escapeHtml = shared.escapeHtml;
  var iconChevronPrev = shared.iconChevronPrev;
  var iconChevronNext = shared.iconChevronNext;
  var iconInfo = shared.iconInfo;
  var BillImage = window.BillImage;

  var bolsStatus = document.getElementById("bols-status");
  var bolsSearchInput = document.getElementById("bols-search");
  var bolsTableWrap = document.getElementById("bols-table-wrap");
  var bolsEmpty = document.getElementById("bols-empty");
  var bolsSearchEmpty = document.getElementById("bols-search-empty");
  var bolDetailStatus = document.getElementById("bol-detail-status");
  var bolDetailTitle = document.getElementById("bol-detail-title");
  var bolDetailContent = document.getElementById("bol-detail-content");
  var bolDetailEmpty = document.getElementById("bol-detail-empty");
  var bolDetailPagination = document.getElementById("bol-detail-pagination");
  var bolDetailPaginationStatus = document.getElementById(
    "bol-detail-pagination-status"
  );
  var btnBolDetailPrev = document.getElementById("btn-bol-detail-prev");
  var btnBolDetailNext = document.getElementById("btn-bol-detail-next");
  var cropCanvas = document.getElementById("bol-crop-canvas");
  var cropStage = document.getElementById("bol-crop-stage");
  var previewModal = document.getElementById("bol-preview-modal");
  var previewStatus = document.getElementById("bol-preview-status");
  var previewImage = document.getElementById("bol-preview-image");
  var previewViewPreview = document.getElementById("bol-modal-view-preview");
  var btnPreviewClose = document.getElementById("btn-bol-preview-close");
  var btnPreviewSave = document.getElementById("btn-bol-preview-save");
  var btnPreviewPrint = document.getElementById("btn-bol-preview-print");
  var btnPreviewOriginal = document.getElementById("btn-bol-preview-original");
  var btnPreviewCrop = document.getElementById("btn-bol-preview-crop");
  var previewToolbar = document.getElementById("bol-preview-toolbar");
  var cropToolbar = document.getElementById("bol-crop-toolbar");
  var btnCropApply = document.getElementById("btn-bol-crop-apply");
  var btnCropBack = document.getElementById("btn-bol-crop-back");

  var PAGE_SIZE = 10;
  var BOLS_TABLE_COLUMNS = [
    "Shipment No.",
    "Fuel Station No.",
    "Submitted By",
    "Email",
    "BoL",
    "Submitted",
    "Actions",
  ];
  var BOLS_TABLE_COLSPAN = BOLS_TABLE_COLUMNS.length;
  var BOLS_TABLE_COL_WIDTHS = ["16%", "16%", "16%", "12%", "12%", "16%", "12%"];
  var bills = [];
  var mobileBills = [];
  var currentPage = 1;
  var totalCount = 0;
  var bolsPageSize = null;
  var bolsInfiniteScroll = null;
  var searchDebounceTimer = null;
  var cropState = null;
  var cropCanvasListenersBound = false;
  var previewState = null;
  var previewCache = Object.create(null);
  var previewQueueIds = [];
  var previewPumping = false;

  var bolsViewToggle = document.getElementById("bols-view-toggle");
  var bolsViewSlider = document.getElementById("bols-view-slider");
  var bolsCount = document.getElementById("bols-count");
  var bolsSearchToolbar = document.getElementById("bols-search-toolbar");
  var bolsStats = document.getElementById("bols-stats");
  var bolsPeriodToggle = document.getElementById("bols-period-toggle");
  var bolsPeriodSlider = document.getElementById("bols-period-slider");
  var bolsScopeToggle = document.getElementById("bols-scope-toggle");
  var bolsScopeSlider = document.getElementById("bols-scope-slider");
  var bolsStatsPicker = document.getElementById("bols-stats-picker");
  var bolsStatsFilter = document.getElementById("bols-stats-filter");
  var bolsStatsFilterTrigger = document.getElementById("bols-stats-filter-trigger");
  var bolsStatsFilterMenu = document.getElementById("bols-stats-filter-menu");
  var bolsStatsFilterResults = document.getElementById("bols-stats-filter-results");
  var bolsStatsKpi = document.getElementById("bols-stats-kpi");
  var bolsStatsKpiValue = document.getElementById("bols-stats-kpi-value");
  var bolsStatsBody = document.getElementById("bols-stats-body");
  var bolsStatsEmpty = document.getElementById("bols-stats-empty");

  var currentView = "bills";
  var bolsListHydrated = false;
  var detailBill = null;
  var detailRequestSeq = 0;
  var DETAIL_TITLE = "Bill Of Lading | al Maha Petroleum Products Marketing Company";
  var statsPeriod = "day";
  var statsScope = "all";
  var statsStations = [];
  var statsSupervisors = [];
  var statsStationNo = "";
  var statsSupervisorId = "";
  var statsFilterListsLoaded = false;
  var statsRequestSeq = 0;

  function currentActor() {
    return window.__ADMIN_ACTOR__ || null;
  }

  function canViewStatistics() {
    var actor = currentActor();
    return !!(
      window.PortalAuthz &&
      window.PortalAuthz.can(actor, "document_statistics", "read")
    );
  }

  function setStatus(message, isError) {
    if (!bolsStatus) return;
    bolsStatus.textContent = message || "";
    bolsStatus.classList.toggle("is-error", !!isError);
  }

  function updateToggleSlider(slider, track) {
    if (!slider || !track) return;
    var active = track.querySelector(".bols-view-toggle__btn.is-current");
    if (!active || track.offsetWidth === 0) {
      slider.hidden = true;
      return;
    }
    slider.hidden = false;
    var trackRect = track.getBoundingClientRect();
    var activeRect = active.getBoundingClientRect();
    slider.style.width = activeRect.width + "px";
    slider.style.transform =
      "translateX(" + (activeRect.left - trackRect.left) + "px)";
  }

  function syncBolsSliders() {
    updateToggleSlider(bolsViewSlider, bolsViewToggle);
    if (currentView === "stats") {
      updateToggleSlider(bolsPeriodSlider, bolsPeriodToggle);
      updateToggleSlider(bolsScopeSlider, bolsScopeToggle);
    }
  }

  function setToggleValue(track, dataAttr, value) {
    if (!track) return;
    var buttons = track.querySelectorAll("[" + dataAttr + "]");
    buttons.forEach(function (button) {
      var isCurrent = button.getAttribute(dataAttr) === value;
      button.classList.toggle("is-current", isCurrent);
      button.setAttribute("aria-selected", isCurrent ? "true" : "false");
    });
  }

  function applyBolsView(view) {
    currentView = view === "stats" && canViewStatistics() ? "stats" : "bills";
    setToggleValue(bolsViewToggle, "data-bols-view", currentView);

    var isStats = currentView === "stats";
    if (bolsSearchToolbar) bolsSearchToolbar.hidden = isStats;
    if (bolsTableWrap) bolsTableWrap.hidden = isStats;
    if (bolsEmpty) bolsEmpty.hidden = true;
    if (bolsSearchEmpty) bolsSearchEmpty.hidden = true;
    if (bolsStats) bolsStats.hidden = !isStats;
    if (isStats && bolsCount) bolsCount.hidden = true;

    requestAnimationFrame(function () {
      syncBolsSliders();
    });

    if (isStats) {
      return ensureStatsFilterLists().then(function () {
        return loadStatistics();
      });
    }
    return loadBills();
  }

  function stationFilterLabel(station) {
    var no = (station && station.no) || "";
    var name = (station && station.name) || "";
    if (no && name) return no + " - " + name;
    return no || name || "Station";
  }

  function supervisorFilterLabel(user) {
    return (user && (user.display_name || user.username)) || "Supervisor";
  }

  function selectedFilterLabel() {
    if (statsScope === "platform" && statsStationNo) {
      var station = statsStations.find(function (entry) {
        return entry.no === statsStationNo;
      });
      return station ? stationFilterLabel(station) : "";
    }
    if (statsScope === "operator" && statsSupervisorId) {
      var user = statsSupervisors.find(function (entry) {
        return String(entry.id) === String(statsSupervisorId);
      });
      return user ? supervisorFilterLabel(user) : "";
    }
    return "";
  }

  function matchesFilterQuery(haystack, query) {
    if (!query) return true;
    return String(haystack || "").toLowerCase().indexOf(query) !== -1;
  }

  function isStatsFilterMenuOpen() {
    return bolsStatsFilterMenu && !bolsStatsFilterMenu.hidden;
  }

  function setStatsFilterMenuOpen(open) {
    if (!bolsStatsFilterMenu || !bolsStatsPicker || !bolsStatsFilter) return;
    bolsStatsFilterMenu.hidden = !open;
    bolsStatsPicker.classList.toggle("is-open", open);
    bolsStatsFilter.setAttribute("aria-expanded", open ? "true" : "false");
    if (bolsStatsFilterTrigger) {
      bolsStatsFilterTrigger.setAttribute("aria-expanded", open ? "true" : "false");
    }
  }

  function closeStatsFilterMenu() {
    setStatsFilterMenuOpen(false);
  }

  function renderStatsFilterResults() {
    if (!bolsStatsFilterResults) return;
    var query = ((bolsStatsFilter && bolsStatsFilter.value) || "").trim().toLowerCase();
    bolsStatsFilterResults.innerHTML = "";

    if (statsScope === "platform") {
      var stations = statsStations.filter(function (station) {
        return (
          matchesFilterQuery(station.no, query) ||
          matchesFilterQuery(station.name, query) ||
          matchesFilterQuery(stationFilterLabel(station), query)
        );
      });
      if (!stations.length) {
        var emptyStation = document.createElement("div");
        emptyStation.className =
          "admin-station-picker__result admin-station-picker__result--empty";
        emptyStation.textContent = "No matching fuel stations";
        bolsStatsFilterResults.appendChild(emptyStation);
        return;
      }
      stations.forEach(function (station) {
        var option = document.createElement("button");
        option.type = "button";
        option.className = "admin-station-picker__result";
        option.setAttribute("role", "option");
        option.dataset.stationNo = station.no || "";

        var nameEl = document.createElement("span");
        nameEl.className = "admin-station-picker__result-name";
        nameEl.textContent = station.name || "Station";

        var codeEl = document.createElement("span");
        codeEl.className = "admin-station-picker__result-code";
        codeEl.textContent = station.no || "";

        option.appendChild(nameEl);
        option.appendChild(codeEl);
        option.addEventListener("click", function () {
          selectStatsStation(station);
        });
        bolsStatsFilterResults.appendChild(option);
      });
      return;
    }

    var supervisors = statsSupervisors.filter(function (user) {
      return (
        matchesFilterQuery(user.display_name, query) ||
        matchesFilterQuery(user.username, query)
      );
    });
    if (!supervisors.length) {
      var emptySupervisor = document.createElement("div");
      emptySupervisor.className =
        "admin-station-picker__result admin-station-picker__result--empty";
      emptySupervisor.textContent = "No matching supervisors";
      bolsStatsFilterResults.appendChild(emptySupervisor);
      return;
    }
    supervisors.forEach(function (user) {
      var option = document.createElement("button");
      option.type = "button";
      option.className = "admin-station-picker__result";
      option.setAttribute("role", "option");
      option.dataset.supervisorId = String(user.id);

      var nameEl = document.createElement("span");
      nameEl.className = "admin-station-picker__result-name";
      nameEl.textContent = supervisorFilterLabel(user);

      option.appendChild(nameEl);
      option.addEventListener("click", function () {
        selectStatsSupervisor(user);
      });
      bolsStatsFilterResults.appendChild(option);
    });
  }

  function openStatsFilterMenu() {
    setStatsFilterMenuOpen(true);
    renderStatsFilterResults();
  }

  function clearStatsFilterSelection() {
    statsStationNo = "";
    statsSupervisorId = "";
    if (bolsStatsFilter) bolsStatsFilter.value = "";
  }

  function selectStatsStation(station) {
    statsStationNo = station.no || "";
    statsSupervisorId = "";
    if (bolsStatsFilter) bolsStatsFilter.value = stationFilterLabel(station);
    closeStatsFilterMenu();
    loadStatistics();
  }

  function selectStatsSupervisor(user) {
    statsSupervisorId = String(user.id);
    statsStationNo = "";
    if (bolsStatsFilter) bolsStatsFilter.value = supervisorFilterLabel(user);
    closeStatsFilterMenu();
    loadStatistics();
  }

  function drillIntoStats(scope, id) {
    if (!id) return;
    if (scope === "platform") {
      var station = statsStations.find(function (entry) {
        return entry.no === id;
      });
      if (!station) return;
      statsScope = "platform";
      setToggleValue(bolsScopeToggle, "data-bols-scope", statsScope);
      selectStatsStation(station);
      syncScopeSelects();
      syncBolsSliders();
      return;
    }
    if (scope !== "operator") return;
    var user = statsSupervisors.find(function (entry) {
      return String(entry.id) === String(id);
    });
    if (!user) return;
    statsScope = "operator";
    setToggleValue(bolsScopeToggle, "data-bols-scope", statsScope);
    selectStatsSupervisor(user);
    syncScopeSelects();
    syncBolsSliders();
  }

  function syncScopeSelects() {
    var showPicker = statsScope === "platform" || statsScope === "operator";
    if (bolsStatsPicker) bolsStatsPicker.hidden = !showPicker;
    if (!showPicker) {
      closeStatsFilterMenu();
      return;
    }
    if (bolsStatsFilter) {
      if (statsScope === "platform") {
        bolsStatsFilter.placeholder = "Search by station name or number...";
        bolsStatsFilter.setAttribute("aria-label", "Search fuel stations");
      } else {
        bolsStatsFilter.placeholder = "Search by name or username...";
        bolsStatsFilter.setAttribute("aria-label", "Search supervisors");
      }
      var label = selectedFilterLabel();
      if (label) bolsStatsFilter.value = label;
    }
  }

  function ensureStatsFilterLists() {
    if (statsFilterListsLoaded) {
      syncScopeSelects();
      return Promise.resolve();
    }
    return Promise.all([
      api("/api/admin/platforms"),
      api("/api/admin/users"),
    ]).then(function (results) {
      var stationsResult = results[0];
      var usersResult = results[1];
      if (stationsResult.status === 401 || usersResult.status === 401) {
        window.location.href = "/admin/login/";
        return;
      }
      if (stationsResult.status === 403) {
        statsStations = [];
      } else if (!stationsResult.ok) {
        throw new Error("Unable to load statistics filters.");
      } else {
        statsStations = stationsResult.data.platforms || [];
      }
      if (usersResult.status === 403) {
        statsSupervisors = [];
      } else if (!usersResult.ok) {
        throw new Error("Unable to load statistics filters.");
      } else {
        statsSupervisors = (usersResult.data.users || []).filter(function (user) {
          return window.PortalAuthz.canHavePlatform(user);
        });
      }
      statsFilterListsLoaded = true;
      syncScopeSelects();
    }).catch(function (err) {
      setStatus(err.message || "Unable to load statistics filters.", true);
      throw err;
    });
  }

  function formatLiters(value) {
    var n = Number(value);
    if (!isFinite(n)) n = 0;
    return n.toLocaleString(undefined, { maximumFractionDigits: 2 }) + " L";
  }

  var PIE_SLICE_LIMIT = 8;
  var PIE_COLORS = [
    "#2563eb",
    "#ef4444",
    "#0d9488",
    "#d97706",
    "#7c3aed",
    "#db2777",
    "#65a30d",
    "#0891b2",
    "#64748b",
  ];
  var HARDCODED_DRIVERS_BY_LOST = [
    {
      label: "Abdul Karim",
      value: 245,
      productsLost: [
        { label: "Diesel", value: 110 },
        { label: "91", value: 80 },
        { label: "95", value: 35 },
        { label: "98", value: 20 },
      ],
    },
    {
      label: "Rahim Uddin",
      value: 198,
      productsLost: [
        { label: "91", value: 72 },
        { label: "Diesel", value: 60 },
        { label: "95", value: 38 },
        { label: "Vita", value: 28 },
      ],
    },
    {
      label: "Shahidul Islam",
      value: 156,
      productsLost: [
        { label: "Diesel", value: 70 },
        { label: "95", value: 40 },
        { label: "98", value: 26 },
        { label: "91", value: 20 },
      ],
    },
    {
      label: "Anwar Hossain",
      value: 112,
      productsLost: [
        { label: "91", value: 48 },
        { label: "Diesel", value: 32 },
        { label: "Vita", value: 20 },
        { label: "95", value: 12 },
      ],
    },
    {
      label: "Tanvir Ahmed",
      value: 89,
      productsLost: [
        { label: "Diesel", value: 40 },
        { label: "91", value: 25 },
        { label: "98", value: 15 },
        { label: "Vita", value: 9 },
      ],
    },
  ];
  var CHILD_PIE_TITLE = "Lost By Product";
  var CHILD_PIE_EMPTY = "No product loss in this period.";

  function polarToCartesian(cx, cy, radius, angleDeg) {
    var rad = ((angleDeg - 90) * Math.PI) / 180;
    return {
      x: cx + radius * Math.cos(rad),
      y: cy + radius * Math.sin(rad),
    };
  }

  function pieSlicePath(cx, cy, radius, startAngle, endAngle) {
    var start = polarToCartesian(cx, cy, radius, startAngle);
    var end = polarToCartesian(cx, cy, radius, endAngle);
    var largeArc = endAngle - startAngle > 180 ? 1 : 0;
    return (
      "M " +
      cx +
      " " +
      cy +
      " L " +
      start.x +
      " " +
      start.y +
      " A " +
      radius +
      " " +
      radius +
      " 0 " +
      largeArc +
      " 1 " +
      end.x +
      " " +
      end.y +
      " Z"
    );
  }

  function collapsePieSlices(items) {
    var slices = (items || []).filter(function (item) {
      return Number(item.value) > 0;
    });
    if (slices.length <= PIE_SLICE_LIMIT) return slices;
    var head = slices.slice(0, PIE_SLICE_LIMIT - 1);
    var tailValue = slices.slice(PIE_SLICE_LIMIT - 1).reduce(function (sum, item) {
      return sum + Number(item.value);
    }, 0);
    head.push({ label: "Other", value: tailValue });
    return head;
  }

  function serializeChildProducts(productsLost) {
    if (!Array.isArray(productsLost) || !productsLost.length) return "";
    return JSON.stringify(
      productsLost.map(function (product) {
        return {
          label: product.label || "",
          value: Number(product.value) || 0,
        };
      })
    );
  }

  function parseChildProducts(raw) {
    if (!raw) return [];
    try {
      var parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (err) {
      return [];
    }
  }

  function productsToLostSlices(products) {
    return (products || []).map(function (product) {
      return { label: product.name || "-", value: product.lost };
    });
  }

  function buildPieMarkup(title, items, emptyMessage) {
    var slices = collapsePieSlices(items);
    var total = slices.reduce(function (sum, item) {
      return sum + Number(item.value);
    }, 0);
    if (!slices.length || total <= 0) {
      return '<p class="bols-stats__pie-empty">' + emptyMessage + "</p>";
    }
    var cx = 60;
    var cy = 60;
    var radius = 58;
    var angle = 0;
    var paths = slices
      .map(function (slice, index) {
        var value = Number(slice.value);
        var sweep = (value / total) * 360;
        var color = PIE_COLORS[index % PIE_COLORS.length];
        var pct = Math.round((value / total) * 1000) / 10;
        var legendText =
          (slice.label || "-") +
          " - " +
          formatLiters(value) +
          " (" +
          pct +
          "%)";
        var sliceTitle = escapeHtml(legendText);
        var drillScope = (slice.drillScope || "").trim();
        var drillId = slice.drillId == null ? "" : String(slice.drillId).trim();
        var childProducts = serializeChildProducts(slice.productsLost);
        var sliceAttrs =
          ' class="bols-stats__pie-slice" data-color="' +
          escapeHtml(color) +
          '" data-legend="' +
          sliceTitle +
          '"';
        if (drillScope && drillId) {
          sliceAttrs +=
            ' data-drill-scope="' +
            escapeHtml(drillScope) +
            '" data-drill-id="' +
            escapeHtml(drillId) +
            '"';
        }
        if (childProducts) {
          sliceAttrs +=
            ' data-child-products="' + escapeHtml(childProducts) + '"';
        }
        var sliceHtml;
        if (slices.length === 1 || sweep >= 359.999) {
          sliceHtml =
            "<circle" +
            sliceAttrs +
            ' cx="' +
            cx +
            '" cy="' +
            cy +
            '" r="' +
            radius +
            '" fill="' +
            color +
            '"><title>' +
            sliceTitle +
            "</title></circle>";
        } else {
          sliceHtml =
            "<path" +
            sliceAttrs +
            ' d="' +
            escapeHtml(pieSlicePath(cx, cy, radius, angle, angle + sweep)) +
            '" fill="' +
            color +
            '"><title>' +
            sliceTitle +
            "</title></path>";
        }
        angle += sweep;
        return sliceHtml;
      })
      .join("");
    return (
      '<div class="bols-stats__pie">' +
      '<svg class="bols-stats__pie-svg" viewBox="0 0 120 120" role="img" aria-label="' +
      escapeHtml(title) +
      '">' +
      paths +
      "</svg>" +
      '<p class="bols-stats__pie-selection" hidden></p>' +
      "</div>"
    );
  }

  function buildPieChart(title, items, emptyMessage, options) {
    var body = buildPieMarkup(title, items, emptyMessage);
    var childSlot =
      options && options.childPie
        ? '<div class="bols-stats__pie-child" hidden></div>'
        : "";
    return (
      '<section class="bols-stats__section">' +
      '<h2 class="bols-stats__section-title">' +
      escapeHtml(title) +
      "</h2>" +
      body +
      childSlot +
      "</section>"
    );
  }

  function bumpChildPieRequest(childSlot) {
    var requestId = Number(childSlot.getAttribute("data-request-id") || "0") + 1;
    childSlot.setAttribute("data-request-id", String(requestId));
    return requestId;
  }

  function hideChildPie(childSlot) {
    if (!childSlot) return;
    bumpChildPieRequest(childSlot);
    childSlot.hidden = true;
    childSlot.innerHTML = "";
  }

  function renderChildPie(childSlot, items) {
    if (!childSlot) return;
    bumpChildPieRequest(childSlot);
    childSlot.hidden = false;
    childSlot.innerHTML =
      '<h3 class="bols-stats__pie-child-title">' +
      escapeHtml(CHILD_PIE_TITLE) +
      "</h3>" +
      buildPieMarkup(CHILD_PIE_TITLE, items, CHILD_PIE_EMPTY);
  }

  function showChildPieLoading(childSlot) {
    if (!childSlot) return 0;
    var requestId = bumpChildPieRequest(childSlot);
    childSlot.hidden = false;
    childSlot.innerHTML =
      '<h3 class="bols-stats__pie-child-title">' +
      escapeHtml(CHILD_PIE_TITLE) +
      "</h3>" +
      '<p class="bols-stats__pie-empty">Loading…</p>';
    return requestId;
  }

  function buildStationStatsUrl(stationNo) {
    var params = new URLSearchParams();
    params.set("period", statsPeriod);
    params.set("scope", "platform");
    params.set("platform_no", stationNo);
    return "/api/admin/documents/statistics?" + params.toString();
  }

  function loadStationChildPie(childSlot, stationNo) {
    var requestId = showChildPieLoading(childSlot);
    return api(buildStationStatsUrl(stationNo)).then(function (result) {
      if (Number(childSlot.getAttribute("data-request-id")) !== requestId) return;
      if (result.status === 401 || result.status === 403) {
        window.location.href = "/admin/login/";
        return;
      }
      if (!result.ok) {
        childSlot.innerHTML =
          '<h3 class="bols-stats__pie-child-title">' +
          escapeHtml(CHILD_PIE_TITLE) +
          "</h3>" +
          '<p class="bols-stats__pie-empty">' +
          CHILD_PIE_EMPTY +
          "</p>";
        return;
      }
      childSlot.innerHTML =
        '<h3 class="bols-stats__pie-child-title">' +
        escapeHtml(CHILD_PIE_TITLE) +
        "</h3>" +
        buildPieMarkup(
          CHILD_PIE_TITLE,
          productsToLostSlices((result.data && result.data.products) || []),
          CHILD_PIE_EMPTY
        );
    }).catch(function () {
      if (Number(childSlot.getAttribute("data-request-id")) !== requestId) return;
      childSlot.innerHTML =
        '<h3 class="bols-stats__pie-child-title">' +
        escapeHtml(CHILD_PIE_TITLE) +
        "</h3>" +
        '<p class="bols-stats__pie-empty">' +
        CHILD_PIE_EMPTY +
        "</p>";
    });
  }

  function sliceUsesChildPie(slice) {
    var drillScope = (slice.getAttribute("data-drill-scope") || "").trim();
    return slice.hasAttribute("data-child-products") || drillScope === "platform";
  }

  function updatePieSelection(pie, slice) {
    var selection = pie.querySelector(".bols-stats__pie-selection");
    if (!selection) return false;
    var slices = pie.querySelectorAll(".bols-stats__pie-slice");
    if (slice.classList.contains("is-selected")) {
      slice.classList.remove("is-selected");
      selection.hidden = true;
      selection.innerHTML = "";
      return false;
    }
    for (var i = 0; i < slices.length; i++) {
      slices[i].classList.remove("is-selected");
    }
    slice.classList.add("is-selected");
    selection.hidden = false;
    var drillScope = (slice.getAttribute("data-drill-scope") || "").trim();
    var drillId = (slice.getAttribute("data-drill-id") || "").trim();
    var legendHtml =
      drillScope && drillId && !sliceUsesChildPie(slice)
        ? '<button type="button" class="bols-stats__pie-selection-link" data-drill-scope="' +
          escapeHtml(drillScope) +
          '" data-drill-id="' +
          escapeHtml(drillId) +
          '">' +
          escapeHtml(slice.getAttribute("data-legend") || "") +
          "</button>"
        : '<span class="bols-stats__pie-selection-text">' +
          escapeHtml(slice.getAttribute("data-legend") || "") +
          "</span>";
    selection.innerHTML =
      '<span class="bols-stats__pie-swatch" style="background:' +
      escapeHtml(slice.getAttribute("data-color") || "") +
      '"></span>' +
      legendHtml;
    return true;
  }

  function buildStatsUrl() {
    var params = new URLSearchParams();
    params.set("period", statsPeriod);
    params.set("scope", statsScope);
    if (statsScope === "platform" && statsStationNo) {
      params.set("platform_no", statsStationNo);
    }
    if (statsScope === "operator" && statsSupervisorId) {
      params.set("operator_id", statsSupervisorId);
    }
    return "/api/admin/documents/statistics?" + params.toString();
  }

  function renderStatistics(data) {
    if (!bolsStatsBody) return;
    var deliveryCount = (data && data.delivery_count) || 0;
    var products = (data && data.products) || [];
    var supervisors = (data && data.operators_by_lost) || [];
    var stations = (data && data.platforms_by_lost) || [];
    if (bolsStatsKpi) bolsStatsKpi.hidden = false;
    if (bolsStatsKpiValue) bolsStatsKpiValue.textContent = String(deliveryCount);
    if (bolsStatsEmpty) bolsStatsEmpty.hidden = deliveryCount > 0;

    var chartsHtml;
    var chartsClass = "bols-stats__charts";
    if (statsScope === "platform" || statsScope === "operator") {
      var receivedSlices = products.map(function (product) {
        return { label: product.name || "-", value: product.received };
      });
      var lostSlices = products.map(function (product) {
        return { label: product.name || "-", value: product.lost };
      });
      chartsHtml =
        buildPieChart(
          "Products Received",
          receivedSlices,
          "No products received in this period."
        ) +
        buildPieChart(
          "Products Lost",
          lostSlices,
          "No product loss in this period."
        );
    } else {
      var supervisorSlices = supervisors.map(function (row) {
        return {
          label: row.display_name || "Supervisor",
          value: row.lost,
          drillScope: "operator",
          drillId: row.user_id,
        };
      });
      var stationSlices = stations.map(function (row) {
        var code = (row.platform_no || "").trim();
        var name = (row.platform_name || "").trim();
        var label = code;
        if (name && name !== code) {
          label = (code ? code + " - " : "") + name;
        } else if (!label) {
          label = "Station";
        }
        return {
          label: label,
          value: row.lost,
          drillScope: "platform",
          drillId: code,
        };
      });
      chartsHtml =
        buildPieChart(
          "Lost By Supervisor",
          supervisorSlices,
          "No product loss in this period."
        ) +
        buildPieChart(
          "Drivers With Most Product Lost",
          HARDCODED_DRIVERS_BY_LOST,
          "No product loss in this period.",
          { childPie: true }
        ) +
        buildPieChart(
          "Lost By Station",
          stationSlices,
          "No product loss in this period.",
          { childPie: true }
        );
      chartsClass += " bols-stats__charts--triple";
    }

    bolsStatsBody.innerHTML =
      '<div class="' + chartsClass + '">' +
      chartsHtml +
      "</div>";
  }

  function loadStatistics() {
    if (currentView !== "stats") return Promise.resolve();
    if (statsScope === "platform" && !statsStationNo) {
      renderStatistics({ delivery_count: 0, products: [], operators_by_lost: [], platforms_by_lost: [] });
      setStatus(statsStations.length ? "" : "No fuel stations available.", !statsStations.length);
      return Promise.resolve();
    }
    if (statsScope === "operator" && !statsSupervisorId) {
      renderStatistics({ delivery_count: 0, products: [], operators_by_lost: [], platforms_by_lost: [] });
      setStatus(statsSupervisors.length ? "" : "No supervisors available.", !statsSupervisors.length);
      return Promise.resolve();
    }

    var requestId = (statsRequestSeq += 1);
    return api(buildStatsUrl()).then(function (result) {
      if (requestId !== statsRequestSeq || currentView !== "stats") return;
      if (result.status === 401 || result.status === 403) {
        window.location.href = "/admin/login/";
        return;
      }
      if (!result.ok) {
        setStatus((result.data && result.data.error) || "Unable to load statistics", true);
        return;
      }
      renderStatistics(result.data || {});
      setStatus("");
    }).catch(function () {
      if (requestId !== statsRequestSeq || currentView !== "stats") return;
      setStatus("Unable to load statistics", true);
    });
  }

  function setPreviewStatus(message, isError) {
    if (!previewStatus) return;
    previewStatus.textContent = message || "";
    previewStatus.classList.toggle("is-error", !!isError);
  }

  function syncModalOpenClass() {
    var previewOpen = previewModal && !previewModal.hidden;
    document.body.classList.toggle("ticket-modal-open", !!previewOpen);
  }

  function previewCacheKey(bill) {
    return String(bill.crop_updated_at || "") + "|" + String(bill.shortages_json || "");
  }

  function revokePreviewEntry(entry) {
    if (entry && entry.url) {
      URL.revokeObjectURL(entry.url);
      entry.url = null;
    }
  }

  function clearPreviewCache() {
    Object.keys(previewCache).forEach(function (id) {
      revokePreviewEntry(previewCache[id]);
    });
    previewCache = Object.create(null);
    previewQueueIds = [];
    previewPumping = false;
  }

  function getCachedPreview(bill) {
    var entry = previewCache[bill.id];
    if (!entry) return null;
    if (entry.key !== previewCacheKey(bill)) {
      revokePreviewEntry(entry);
      delete previewCache[bill.id];
      return null;
    }
    return entry;
  }

  function applyPreviewThumbnail(billId, entry) {
    if (!entry || !entry.url) return;
    var buttons = document.querySelectorAll(
      '[data-action="preview-pdf"][data-id="' + billId + '"]'
    );
    buttons.forEach(function (button) {
      var img = button.querySelector(".bol-pdf-preview__img");
      var placeholder = button.querySelector(".bol-pdf-preview__placeholder");
      if (img) {
        img.src = entry.url;
        img.hidden = false;
      }
      if (placeholder) placeholder.hidden = true;
      button.classList.remove("is-error");
    });
  }

  function markPreviewError(billId) {
    var buttons = document.querySelectorAll(
      '[data-action="preview-pdf"][data-id="' + billId + '"]'
    );
    buttons.forEach(function (button) {
      button.classList.add("is-error");
      button.title = "Unable to load preview";
      var placeholder = button.querySelector(".bol-pdf-preview__placeholder");
      if (placeholder) placeholder.hidden = true;
    });
  }

  function findBillById(id) {
    if (detailBill && detailBill.id === id) return detailBill;
    var pool = mobileBills.length ? mobileBills : bills;
    return pool.find(function (entry) {
      return entry.id === id;
    }) || bills.find(function (entry) {
      return entry.id === id;
    });
  }

  function ensurePreview(bill) {
    if (!BillImage) {
      return Promise.reject(new Error("Preview is unavailable."));
    }
    var existing = getCachedPreview(bill);
    if (existing) {
      if (existing.canvas && existing.url) return Promise.resolve(existing);
      if (existing.promise) return existing.promise;
    }

    var entry = {
      key: previewCacheKey(bill),
      url: null,
      canvas: null,
      promise: null,
      error: null,
    };
    if (existing) revokePreviewEntry(existing);
    previewCache[bill.id] = entry;

    entry.promise = BillImage.waitForOpenCv()
      .then(function () {
        return BillImage.waitForJscanify();
      })
      .then(function () {
        return BillImage.loadImageFromUrl("/api/admin/documents/" + bill.id + "/original");
      })
      .then(function (img) {
        var corners =
          BillImage.parseCornersJson(bill.crop_corners_json) ||
          BillImage.defaultInsetCorners(img);
        var shortages = BillImage.parseShortagesJson(bill.shortages_json);
        var canvas = BillImage.renderCompositeFromImage(img, corners, shortages);
        return BillImage.canvasToBlob(canvas, "image/jpeg").then(function (blob) {
          var current = previewCache[bill.id];
          if (!current || current.key !== entry.key) {
            return entry;
          }
          current.canvas = canvas;
          current.url = URL.createObjectURL(blob);
          current.promise = null;
          applyPreviewThumbnail(bill.id, current);
          return current;
        });
      })
      .catch(function (err) {
        var current = previewCache[bill.id];
        if (current && current.key === entry.key) {
          current.error = err;
          current.promise = null;
          markPreviewError(bill.id);
        }
        throw err;
      });

    return entry.promise;
  }

  function pumpPreviewQueue() {
    if (previewPumping) return;
    var nextId = previewQueueIds.shift();
    if (!nextId) return;
    var bill = findBillById(nextId);
    if (!bill || !bill.has_original) {
      pumpPreviewQueue();
      return;
    }
    var cached = getCachedPreview(bill);
    if (cached && cached.url) {
      applyPreviewThumbnail(bill.id, cached);
      pumpPreviewQueue();
      return;
    }
    previewPumping = true;
    ensurePreview(bill)
      .catch(function () {})
      .then(function () {
        previewPumping = false;
        pumpPreviewQueue();
      });
  }

  function hydratePreviewThumbnails(pool) {
    var pendingIds = [];
    var source = pool || (shared.isDesktopAdminList() ? bills : mobileBills);
    source.forEach(function (bill) {
      if (!bill.has_original) return;
      var cached = getCachedPreview(bill);
      if (cached && cached.url) {
        applyPreviewThumbnail(bill.id, cached);
        return;
      }
      if (cached && cached.error) {
        markPreviewError(bill.id);
        return;
      }
      pendingIds.push(bill.id);
    });
    previewQueueIds = pendingIds;
    pumpPreviewQueue();
  }

  function bolCellHtml(bill) {
    if (bill.has_original) {
      return (
        '<button type="button" class="bol-pdf-preview" data-action="preview-pdf" data-id="' +
        bill.id +
        '" aria-label="Preview Bill" title="Preview Bill">' +
        '<span class="bol-pdf-preview__placeholder" aria-hidden="true"></span>' +
        '<img class="bol-pdf-preview__img" alt="" hidden />' +
        "</button>"
      );
    }
    if (bill.has_pdf) {
      return (
        '<a class="admin-table__link" href="/api/admin/documents/' +
        bill.id +
        '/pdf" target="_blank" rel="noopener">PDF</a>'
      );
    }
    return "-";
  }

  function pdfDownloadName(bill) {
    var raw = (bill && bill.shipment_no) || "bill";
    var stem = String(raw)
      .replace(/[\\/:*?"<>|]+/g, "-")
      .trim();
    return "bill-" + (stem || "bill") + ".pdf";
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 1000);
  }

  function setPreviewToolbarEnabled(enabled) {
    if (btnPreviewSave) btnPreviewSave.disabled = !enabled;
    if (btnPreviewPrint) btnPreviewPrint.disabled = !enabled;
  }

  function setPreviewDocActionsEnabled(bill) {
    var hasOriginal = !!(bill && bill.has_original);
    if (btnPreviewOriginal) {
      btnPreviewOriginal.disabled = !hasOriginal;
      btnPreviewOriginal.setAttribute("aria-pressed", previewState && previewState.mode === "original" ? "true" : "false");
    }
    if (btnPreviewCrop) btnPreviewCrop.disabled = !hasOriginal;
  }

  function setCropToolbarEnabled(enabled) {
    if (btnCropApply) btnCropApply.disabled = !enabled;
    if (btnCropBack) btnCropBack.disabled = !enabled;
  }

  function setCropCanvasReadOnly(readOnly) {
    if (cropCanvas) cropCanvas.classList.toggle("is-readonly", !!readOnly);
  }

  function resetCropState() {
    cropState = null;
    setCropCanvasReadOnly(false);
    setCropToolbarEnabled(true);
  }

  function cancelCropMode() {
    if (!previewState || previewState.mode !== "crop") return;
    resetCropState();
    setPreviewStatus("");
    setBolModalMode("preview");
    setPreviewDocActionsEnabled(previewState.bill);
    if (previewImage && previewImage.src) {
      setPreviewToolbarEnabled(true);
    }
  }

  function resetPreviewModalViews() {
    if (previewImage) {
      previewImage.hidden = true;
      previewImage.removeAttribute("src");
    }
    if (previewViewPreview) previewViewPreview.hidden = false;
    if (cropStage) cropStage.hidden = true;
    setCropCanvasReadOnly(false);
  }

  function setBolModalMode(mode) {
    if (!previewState) return;
    previewState.mode = mode;
    var isPreview = mode === "preview";
    var isOriginal = mode === "original";
    var isCrop = mode === "crop";
    var showCropStage = isOriginal || isCrop;

    if (previewViewPreview) previewViewPreview.hidden = !isPreview;
    if (cropStage) cropStage.hidden = !showCropStage;
    if (previewToolbar) previewToolbar.hidden = isCrop;
    if (cropToolbar) cropToolbar.hidden = !isCrop;
    setCropCanvasReadOnly(isOriginal);

    if (btnPreviewOriginal) {
      btnPreviewOriginal.setAttribute("aria-pressed", isOriginal ? "true" : "false");
      btnPreviewOriginal.title = isOriginal ? "View Generated Preview" : "View Original";
      btnPreviewOriginal.setAttribute(
        "aria-label",
        isOriginal ? "View Generated Preview" : "View Original"
      );
    }

    if (!isPreview) {
      setPreviewToolbarEnabled(false);
    }

    if (showCropStage && cropState) {
      sizeCropCanvas();
      drawCropCanvas();
    }
  }

  function loadPreviewMode(bill) {
    setBolModalMode("preview");
    setPreviewToolbarEnabled(false);
    if (previewImage) {
      previewImage.hidden = true;
      previewImage.removeAttribute("src");
    }
    setPreviewStatus("Loading preview…");

    return ensurePreview(bill)
      .then(function (entry) {
        if (!previewState || previewState.bill.id !== bill.id) return;
        if (!entry || !entry.url) {
          setPreviewStatus("Unable to load preview.", true);
          return;
        }
        previewState.entry = entry;
        if (previewImage) {
          previewImage.src = entry.url;
          previewImage.hidden = false;
        }
        setPreviewStatus("");
        setPreviewToolbarEnabled(true);
      })
      .catch(function (err) {
        if (!previewState || previewState.bill.id !== bill.id) return;
        setPreviewStatus(err.message || "Unable to load preview.", true);
      });
  }

  function cornersForOverlay(bill, img, readOnly) {
    var preferred = readOnly ? bill.original_crop_corners_json : bill.crop_corners_json;
    return (
      BillImage.parseCornersJson(preferred) ||
      BillImage.parseCornersJson(bill.crop_corners_json) ||
      BillImage.defaultInsetCorners(img)
    );
  }

  function initCropOverlay(img, readOnly) {
    var bill = previewState.bill;
    cropState = {
      bill: bill,
      sourceImage: img,
      corners: cornersForOverlay(bill, img, readOnly),
      activeCornerKey: null,
      adjustScaleX: 1,
      adjustScaleY: 1,
      readOnly: !!readOnly,
    };
    setCropCanvasReadOnly(readOnly);
    sizeCropCanvas();
    if (!readOnly) bindCropCanvasEvents();
    drawCropCanvas();
  }

  function showOriginalView() {
    if (!previewState || !previewState.bill.has_original || !BillImage) return;
    if (previewState.mode === "original") {
      resetCropState();
      loadPreviewMode(previewState.bill);
      return;
    }

    setBolModalMode("original");
    setPreviewStatus("Loading original…");

    BillImage.loadImageFromUrl("/api/admin/documents/" + previewState.bill.id + "/original")
      .then(function (img) {
        if (!previewState || previewState.mode !== "original") return;
        initCropOverlay(img, true);
        setPreviewStatus("");
      })
      .catch(function (err) {
        if (!previewState || previewState.mode !== "original") return;
        setPreviewStatus(err.message || "Unable to load original.", true);
      });
  }

  function openCropMode() {
    if (!previewState || !previewState.bill.has_original || !BillImage) return;

    var reusedImage =
      cropState &&
      cropState.sourceImage &&
      cropState.bill &&
      cropState.bill.id === previewState.bill.id
        ? cropState.sourceImage
        : null;

    if (reusedImage) {
      cropState.readOnly = false;
      cropState.activeCornerKey = null;
      cropState.corners = cornersForOverlay(previewState.bill, reusedImage, false);
    }

    setBolModalMode("crop");
    setPreviewStatus("Loading scanner…");
    setCropToolbarEnabled(false);

    if (reusedImage) {
      bindCropCanvasEvents();
      sizeCropCanvas();
      drawCropCanvas();
    }

    BillImage.waitForOpenCv()
      .then(function () {
        return BillImage.waitForJscanify();
      })
      .then(function () {
        if (reusedImage) return reusedImage;
        return BillImage.loadImageFromUrl("/api/admin/documents/" + previewState.bill.id + "/original");
      })
      .then(function (img) {
        if (!previewState || previewState.mode !== "crop") return;
        if (!cropState || cropState.sourceImage !== img) {
          initCropOverlay(img, false);
        }
        setPreviewStatus("");
        setCropToolbarEnabled(true);
      })
      .catch(function (err) {
        if (!previewState || previewState.mode !== "crop") return;
        setPreviewStatus(err.message || "Unable to open crop editor.", true);
      });
  }

  function invalidatePreviewCacheForBill(billId) {
    var entry = previewCache[billId];
    if (!entry) return;
    revokePreviewEntry(entry);
    delete previewCache[billId];
  }

  function closePreviewModal() {
    if (previewModal) previewModal.hidden = true;
    previewState = null;
    resetCropState();
    setPreviewStatus("");
    setPreviewToolbarEnabled(false);
    resetPreviewModalViews();
    if (previewToolbar) previewToolbar.hidden = false;
    if (cropToolbar) cropToolbar.hidden = true;
    syncModalOpenClass();
  }

  function openPreviewModal(bill) {
    if (!previewModal) return;
    previewState = { bill: bill, entry: null, mode: "preview" };
    previewModal.hidden = false;
    document.body.classList.add("ticket-modal-open");
    resetPreviewModalViews();
    setPreviewToolbarEnabled(false);
    setPreviewDocActionsEnabled(bill);
    if (cropToolbar) cropToolbar.hidden = true;
    if (previewToolbar) previewToolbar.hidden = false;
    loadPreviewMode(bill);
  }

  function savePreview() {
    if (!previewState) return;
    var bill = previewState.bill;
    var filename = pdfDownloadName(bill);
    setPreviewToolbarEnabled(false);

    var downloadPromise;
    if (bill.has_pdf) {
      downloadPromise = fetch("/api/admin/documents/" + bill.id + "/pdf", {
        credentials: "same-origin",
      }).then(function (res) {
        if (!res.ok) throw new Error("Unable to download PDF.");
        return res.blob();
      });
    } else if (previewState.entry && previewState.entry.canvas) {
      downloadPromise = BillImage.canvasToPdfBlob(previewState.entry.canvas);
    } else {
      downloadPromise = Promise.reject(new Error("Preview is not ready."));
    }

    downloadPromise
      .then(function (blob) {
        downloadBlob(blob, filename);
      })
      .catch(function (err) {
        setPreviewStatus(err.message || "Unable to save PDF.", true);
      })
      .finally(function () {
        if (previewState) setPreviewToolbarEnabled(true);
      });
  }

  function printPreview() {
    if (!previewState || !previewState.entry || !previewState.entry.url) return;
    var win = window.open("", "_blank");
    if (!win) {
      setPreviewStatus("Allow pop-ups to print this bill.", true);
      return;
    }
    win.document.open();
    win.document.write(
      "<!DOCTYPE html><html><head><title>Bill Preview</title></head><body style=\"margin:0;background:#fff;\">" +
        '<img src="' +
        previewState.entry.url +
        '" alt="Bill with delivery details footer" style="display:block;max-width:100%;margin:0 auto;" />' +
        "</body></html>"
    );
    win.document.close();
    var img = win.document.querySelector("img");
    function triggerPrint() {
      win.focus();
      win.print();
    }
    if (img && !img.complete) {
      img.onload = triggerPrint;
    } else {
      triggerPrint();
    }
  }

  function formatSubmittedAt(value) {
    if (!value) return "-";
    var date = new Date(value);
    if (isNaN(date.getTime())) return escapeHtml(value);
    return escapeHtml(date.toLocaleString());
  }

  function emailLabel(bill) {
    if (bill.email_sent) return '<span class="admin-table__badge admin-table__badge--ok">Sent</span>';
    if (bill.email_error) {
      return (
        '<span class="admin-table__badge admin-table__badge--error" title="' +
        escapeHtml(bill.email_error) +
        '">Failed</span>'
      );
    }
    return '<span class="admin-table__badge">Not sent</span>';
  }

  function resetBolsPaging() {
    currentPage = 1;
    bolsPageSize = null;
  }

  function getBolsPageSize() {
    if (shared.isDesktopAdminList()) return PAGE_SIZE;
    if (bolsPageSize) return bolsPageSize;
    var list = document.getElementById("bols-list") || bolsTableWrap;
    bolsPageSize = Math.min(
      PAGE_SIZE,
      shared.measureAdminListPageSize(list, 148)
    );
    return bolsPageSize;
  }

  function bolsHasMore() {
    return mobileBills.length < totalCount;
  }

  function bolsInfiniteEnabled() {
    return !shared.isDesktopAdminList() && currentView === "bills";
  }

  function totalPages() {
    return totalCount > 0 ? Math.ceil(totalCount / PAGE_SIZE) : 1;
  }

  function buildEmptyRow(message) {
    return (
      '<tr><td colspan="' +
      BOLS_TABLE_COLSPAN +
      '" class="admin-table__empty">' +
      '<span class="admin-table__empty-inner">' +
      escapeHtml(message) +
      "</span></td></tr>"
    );
  }

  function buildPadRows(count) {
    if (count <= 0) return "";
    var cell = "<td>&nbsp;</td>";
    var cells = "";
    for (var i = 0; i < BOLS_TABLE_COLSPAN; i++) cells += cell;
    var rows = "";
    for (var j = 0; j < count; j++) {
      rows +=
        '<tr class="admin-table__pad-row" aria-hidden="true">' + cells + "</tr>";
    }
    return rows;
  }

  function buildPaginationHtml(navId, extraClass) {
    var pages = totalPages();
    var atFirst = currentPage <= 1;
    var atLast = currentPage >= pages;
    var idAttr = navId ? ' id="' + navId + '"' : "";
    var classAttr = extraClass ? " " + extraClass : "";

    return (
      '<nav class="admin-pagination' +
      classAttr +
      '"' +
      idAttr +
      ' aria-label="Bills pagination">' +
      '<div class="admin-pagination__controls">' +
      '<button type="button" class="admin-pagination__nav-btn" data-page-action="prev" aria-label="Previous page"' +
      (atFirst ? " disabled" : "") +
      ">" +
      iconChevronPrev() +
      "</button>" +
      '<span class="admin-pagination__status">Page ' +
      currentPage +
      " of " +
      pages +
      "</span>" +
      '<button type="button" class="admin-pagination__nav-btn" data-page-action="next" aria-label="Next page"' +
      (atLast ? " disabled" : "") +
      ">" +
      iconChevronNext() +
      "</button>" +
      "</div></nav>"
    );
  }

  function buildColgroup() {
    return (
      "<colgroup>" +
      BOLS_TABLE_COL_WIDTHS.map(function (width) {
        return '<col style="width: ' + width + '" />';
      }).join("") +
      "</colgroup>"
    );
  }

  function buildBolsHeaderCell(label) {
    var words = label.split(" ").map(function (word) {
      return "<span>" + word + "</span>";
    }).join(" ");
    return "<th>" + words + "</th>";
  }

  function buildBolsTableShell(tbodyHtml) {
    var headerCells = BOLS_TABLE_COLUMNS.map(buildBolsHeaderCell).join("");
    return (
      '<div class="admin-table-scroll">' +
      '<table class="admin-table" style="--admin-table-page-rows: ' +
      PAGE_SIZE +
      '">' +
      buildColgroup() +
      "<thead><tr>" +
      headerCells +
      "</tr></thead>" +
      "<tbody>" +
      tbodyHtml +
      "</tbody>" +
      '<tfoot><tr><td colspan="' +
      BOLS_TABLE_COLSPAN +
      '">' +
      buildPaginationHtml("bols-pagination") +
      "</td></tr></tfoot></table></div>"
    );
  }

  function detailsActionHtml(bill) {
    return (
      '<button type="button" class="btn btn-outline btn-sm btn-icon" data-action="view-details" data-id="' +
      bill.id +
      '" aria-label="View Details" title="View Details">' +
      iconInfo() +
      "</button>"
    );
  }

  function bolActionsHtml(bill) {
    var preview = "";
    if (bill.has_original || bill.has_pdf) {
      preview = bolCellHtml(bill);
    }
    return preview + detailsActionHtml(bill);
  }

  function buildBolItemHtml(bill) {
    var corrected = bill.crop_updated_at
      ? '<div class="admin-item__meta">Updated At ' +
        formatSubmittedAt(bill.crop_updated_at) +
        "</div>"
      : "";

    return (
      '<article class="admin-item admin-item--bol" data-id="' +
      bill.id +
      '">' +
      '<div class="admin-item__body">' +
      '<div class="admin-item__title">' +
      '<span class="admin-item__title-name">' +
      escapeHtml(bill.shipment_no) +
      "</span>" +
      '<span class="admin-item__meta admin-item__meta--inline">' +
      escapeHtml(bill.platform_no || "-") +
      "</span>" +
      "</div>" +
      '<div class="admin-item__meta">Email: ' +
      emailLabel(bill) +
      "</div>" +
      '<div class="admin-item__meta">Submitted By: ' +
      escapeHtml(bill.submitted_by_display_name || "-") +
      "</div>" +
      '<div class="admin-item__meta">Submitted: ' +
      formatSubmittedAt(bill.submitted_at) +
      "</div>" +
      corrected +
      "</div>" +
      '<div class="admin-item__actions">' +
      bolActionsHtml(bill) +
      "</div>" +
      "</article>"
    );
  }

  function buildBolsCardsShell(itemsHtml) {
    return (
      '<div class="admin-list" id="bols-list">' +
      itemsHtml +
      "</div>"
    );
  }

  function getSearchQuery() {
    return (bolsSearchInput && bolsSearchInput.value.trim()) || "";
  }

  function buildBillsUrl() {
    var params = new URLSearchParams();
    params.set("page", String(currentPage));
    params.set("page_size", String(getBolsPageSize()));
    var search = getSearchQuery();
    if (search) params.set("search", search);
    return "/api/admin/documents?" + params.toString();
  }

  function scheduleSearchLoad() {
    if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
    searchDebounceTimer = setTimeout(function () {
      resetBolsPaging();
      loadBills();
    }, 300);
  }

  function renderBills() {
    if (!bolsTableWrap) return;

    shared.updateHeadingCount("bols-count", totalCount, "submissions");

    if (bolsEmpty) bolsEmpty.hidden = true;
    if (bolsSearchEmpty) bolsSearchEmpty.hidden = true;

    var rows;
    var cardsHtml = "";
    if (bills.length) {
      rows = bills
      .map(function (bill) {
        var corrected = bill.crop_updated_at
          ? '<div class="admin-table__meta">Updated At ' +
            formatSubmittedAt(bill.crop_updated_at) +
            "</div>"
          : "";

        return (
          "<tr>" +
          "<td>" +
          escapeHtml(bill.shipment_no) +
          "</td>" +
          "<td>" +
          escapeHtml(bill.platform_no || "-") +
          "</td>" +
          "<td>" +
          escapeHtml(bill.submitted_by_display_name) +
          "</td>" +
          "<td>" +
          emailLabel(bill) +
          "</td>" +
          "<td>" +
          bolCellHtml(bill) +
          "</td>" +
          "<td>" +
          formatSubmittedAt(bill.submitted_at) +
          corrected +
          "</td>" +
          '<td class="admin-table__actions">' +
          detailsActionHtml(bill) +
          "</td>" +
          "</tr>"
        );
      })
      .join("");
      if (bills.length < PAGE_SIZE) {
        rows += buildPadRows(PAGE_SIZE - bills.length);
      }
      cardsHtml = buildBolsCardsShell(mobileBills.map(buildBolItemHtml).join(""));
    } else {
      rows = buildEmptyRow(
        getSearchQuery()
          ? "No submissions match your search."
          : "No bill submissions yet."
      );
      if (getSearchQuery()) {
        if (bolsSearchEmpty) bolsSearchEmpty.hidden = false;
      } else if (bolsEmpty) {
        bolsEmpty.hidden = false;
      }
    }

    bolsTableWrap.innerHTML = buildBolsTableShell(rows) + cardsHtml;
    if (bolsInfiniteEnabled() && mobileBills.length) {
      shared.ensureAdminListSentinel(document.getElementById("bols-list"));
    }
    hydratePreviewThumbnails();
  }

  function appendBolsCards(pageBills) {
    var list = document.getElementById("bols-list");
    if (!list) {
      renderBills();
      if (bolsInfiniteScroll) return bolsInfiniteScroll.refresh();
      return;
    }
    var nodes = pageBills.map(function (bill) {
      var wrap = document.createElement("div");
      wrap.innerHTML = buildBolItemHtml(bill);
      return wrap.firstElementChild;
    }).filter(Boolean);
    shared.appendAdminListItems(list, nodes);
    hydratePreviewThumbnails(pageBills);
  }

  function loadBills(options) {
    options = options || {};
    var append = !!options.append && !shared.isDesktopAdminList();
    if (append) currentPage += 1;
    else {
      shared.setListLoading(bolsTableWrap, true);
    }
    return api(buildBillsUrl()).then(function (result) {
      shared.setListLoading(bolsTableWrap, false);
      if (result.status === 401 || result.status === 403) {
        window.location.href = "/admin/login/";
        return;
      }
      if (!result.ok) {
        setStatus("Unable to load bills", true);
        return;
      }
      var pageBills = result.data.documents || [];
      totalCount = result.data.total || 0;
      if (typeof result.data.page === "number" && result.data.page > 0) {
        currentPage = result.data.page;
      }
      bills = pageBills;
      if (append) {
        var fromIndex = mobileBills.length;
        shared.concatAdminListById(mobileBills, pageBills);
        if (mobileBills.length === fromIndex) return false;
        appendBolsCards(mobileBills.slice(fromIndex));
      } else {
        mobileBills = pageBills.slice();
        if (currentView !== "bills") return;
        renderBills();
        setStatus("");
        if (bolsInfiniteScroll) return bolsInfiniteScroll.refresh();
      }
      setStatus("");
    });
  }

  function applyCropFix() {
    if (!cropState || !btnCropApply) return;
    setCropToolbarEnabled(false);
    setPreviewStatus("Applying crop…");

    var bill = cropState.bill;
    var shortages = BillImage.parseShortagesJson(bill.shortages_json);
    var croppedCanvas = BillImage.detectAndCrop(cropState.sourceImage, cropState.corners);
    if (!croppedCanvas) {
      setCropToolbarEnabled(true);
      setPreviewStatus("Unable to crop with these corners. Adjust and try again.", true);
      return;
    }

    BillImage.canvasToBlob(croppedCanvas, "image/jpeg")
      .then(function (croppedBlob) {
        return BillImage.croppedBlobToPdfBlob(croppedBlob, shortages);
      })
      .then(function (pdfBlob) {
        var formData = new FormData();
        formData.append("document", pdfBlob, "bill.pdf");
        formData.append("cropCorners", JSON.stringify(cropState.corners));
        return fetch("/api/admin/documents/" + bill.id + "/crop", {
          method: "PUT",
          credentials: "same-origin",
          body: formData,
        }).then(function (res) {
          return res.json().then(function (data) {
            return { ok: res.ok, data: data };
          });
        });
      })
      .then(function (result) {
        if (!result.ok) {
          throw new Error((result.data && result.data.error) || "Unable to save crop.");
        }
        var billId = bill.id;
        invalidatePreviewCacheForBill(billId);
        resetCropState();
        return loadBills().then(function () {
          if (detailBill && detailBill.id === billId) {
            loadBolDetail();
          }
          if (!previewState) return;
          var updatedBill = findBillById(billId) || detailBill;
          if (!updatedBill || updatedBill.id !== billId) return;
          previewState.bill = updatedBill;
          previewState.entry = null;
          setPreviewDocActionsEnabled(updatedBill);
          return loadPreviewMode(updatedBill);
        });
      })
      .catch(function (err) {
        setPreviewStatus(err.message || "Unable to save crop.", true);
      })
      .finally(function () {
        setCropToolbarEnabled(true);
      });
  }

  function sizeCropCanvas() {
    if (!cropCanvas || !cropState || !cropState.sourceImage || !cropStage) return;
    var img = cropState.sourceImage;
    var maxWidth = Math.min(window.innerWidth - 32, 960);
    var maxHeight = Math.min(cropStage.clientHeight || 420, window.innerHeight * 0.6);
    var scale = Math.min(1, maxWidth / img.naturalWidth, maxHeight / img.naturalHeight);
    cropCanvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    cropCanvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    cropState.adjustScaleX = img.naturalWidth / cropCanvas.width;
    cropState.adjustScaleY = img.naturalHeight / cropCanvas.height;
  }

  function imageToDisplay(point) {
    return {
      x: point.x / cropState.adjustScaleX,
      y: point.y / cropState.adjustScaleY,
    };
  }

  function displayToImage(x, y) {
    return {
      x: x * cropState.adjustScaleX,
      y: y * cropState.adjustScaleY,
    };
  }

  function getCanvasPoint(event) {
    var rect = cropCanvas.getBoundingClientRect();
    var scaleX = cropCanvas.width / rect.width;
    var scaleY = cropCanvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  }

  function getCornerHitRadius() {
    var rect = cropCanvas.getBoundingClientRect();
    if (!rect.width || !cropCanvas.width) return BillImage.CORNER_HIT_RADIUS;
    var displayScale = rect.width / cropCanvas.width;
    return BillImage.CORNER_HIT_RADIUS / displayScale;
  }

  function findCornerAt(displayX, displayY) {
    var nearestKey = null;
    var nearestDist = getCornerHitRadius();
    BillImage.CORNER_KEYS.forEach(function (key) {
      if (!cropState.corners || !cropState.corners[key]) return;
      var displayPoint = imageToDisplay(cropState.corners[key]);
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

  function drawCropCanvas() {
    if (!cropCanvas || !cropState || !cropState.sourceImage || !cropState.corners) return;
    var ctx = cropCanvas.getContext("2d");
    if (!ctx) return;
    var img = cropState.sourceImage;
    ctx.clearRect(0, 0, cropCanvas.width, cropCanvas.height);
    ctx.drawImage(img, 0, 0, cropCanvas.width, cropCanvas.height);

    var points = BillImage.CORNER_KEYS.map(function (key) {
      return imageToDisplay(cropState.corners[key]);
    });
    if (points.length === 4) {
      ctx.save();
      ctx.strokeStyle = "#EE2E24";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(points[0].x, points[0].y);
      for (var i = 1; i < points.length; i += 1) {
        ctx.lineTo(points[i].x, points[i].y);
      }
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    BillImage.CORNER_KEYS.forEach(function (key) {
      var point = imageToDisplay(cropState.corners[key]);
      ctx.save();
      ctx.fillStyle = "#ffffff";
      ctx.strokeStyle = "#EE2E24";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(point.x, point.y, BillImage.HANDLE_RADIUS, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    });
  }

  function bindCropCanvasEvents() {
    if (!cropCanvas || cropCanvasListenersBound) return;
    cropCanvasListenersBound = true;

    cropCanvas.addEventListener("pointerdown", function (event) {
      if (!cropState || cropState.readOnly || !cropState.corners) return;
      var point = getCanvasPoint(event);
      var hitKey = findCornerAt(point.x, point.y);
      if (!hitKey) return;
      cropState.activeCornerKey = hitKey;
      cropCanvas.setPointerCapture(event.pointerId);
      drawCropCanvas();
      event.preventDefault();
    });

    cropCanvas.addEventListener("pointermove", function (event) {
      if (
        !cropState ||
        cropState.readOnly ||
        !cropState.activeCornerKey ||
        !cropState.corners ||
        !cropState.sourceImage
      ) {
        return;
      }
      var point = getCanvasPoint(event);
      var imagePoint = displayToImage(point.x, point.y);
      cropState.corners[cropState.activeCornerKey] = BillImage.clampCorner(
        imagePoint,
        cropState.sourceImage
      );
      drawCropCanvas();
      event.preventDefault();
    });

    function endDrag(event) {
      if (!cropState || cropState.readOnly || !cropState.activeCornerKey) return;
      cropState.activeCornerKey = null;
      if (cropCanvas.hasPointerCapture(event.pointerId)) {
        cropCanvas.releasePointerCapture(event.pointerId);
      }
      drawCropCanvas();
    }

    cropCanvas.addEventListener("pointerup", endDrag);
    cropCanvas.addEventListener("pointercancel", endDrag);
  }

  function bolIdFromPath(path) {
    var match = shared.normalizePath(path || location.pathname).match(
      /^\/admin\/documents\/(\d+)$/
    );
    return match ? Number(match[1]) : 0;
  }

  function isBolDetailPath(path) {
    return bolIdFromPath(path) > 0;
  }

  function setDetailStatus(message, isError) {
    if (!bolDetailStatus) return;
    bolDetailStatus.textContent = message || "";
    bolDetailStatus.classList.toggle("is-error", !!isError);
  }

  function stationDetailLabel(bill) {
    var no = (bill && bill.platform_no) || "";
    var name = (bill && bill.platform_name) || "";
    if (no && name) return escapeHtml(no) + " - " + escapeHtml(name);
    return escapeHtml(no || name || "-");
  }

  function shortageField(item, key) {
    if (!item) return "";
    var value = item[key];
    if (value == null) return "";
    return String(value);
  }

  function hideBolDetailPagination() {
    if (bolDetailPagination) bolDetailPagination.hidden = true;
    if (bolDetailPaginationStatus) bolDetailPaginationStatus.textContent = "";
    setBolDetailNavButton(btnBolDetailPrev, null);
    setBolDetailNavButton(btnBolDetailNext, null);
  }

  function setBolDetailNavButton(button, id) {
    if (!button) return;
    if (id) {
      button.disabled = false;
      button.setAttribute("data-id", String(id));
    } else {
      button.disabled = true;
      button.removeAttribute("data-id");
    }
  }

  function updateBolDetailPagination(data) {
    if (!bolDetailPagination) return;
    var prevId = data && data.prev_id;
    var nextId = data && data.next_id;
    var position = data && data.position;
    var total = data && data.total;
    bolDetailPagination.hidden = false;
    setBolDetailNavButton(btnBolDetailPrev, prevId);
    setBolDetailNavButton(btnBolDetailNext, nextId);
    if (bolDetailPaginationStatus) {
      bolDetailPaginationStatus.textContent =
        position && total ? "Bill " + position + " of " + total : "";
    }
  }

  function buildBolDetailUrl(id) {
    var url = "/api/admin/documents/" + id;
    var search = getSearchQuery();
    if (search) url += "?search=" + encodeURIComponent(search);
    return url;
  }

  function navigateBolDetailNeighbor(button) {
    if (!button || button.disabled) return;
    var neighborId = Number(button.getAttribute("data-id"));
    if (!neighborId || !window.AdminRouter) return;
    window.AdminRouter.navigate("/admin/documents/" + neighborId);
    loadBolDetail();
  }

  function showBolDetailMissing() {
    detailBill = null;
    if (bolDetailTitle) bolDetailTitle.textContent = "Bill Of Lading";
    document.title = DETAIL_TITLE;
    if (bolDetailContent) bolDetailContent.innerHTML = "";
    if (bolDetailEmpty) bolDetailEmpty.hidden = false;
    hideBolDetailPagination();
  }

  function renderBolDetail(bill) {
    if (bolDetailEmpty) bolDetailEmpty.hidden = true;
    if (bolDetailTitle) {
      bolDetailTitle.textContent = bill.shipment_no || "Bill Of Lading";
    }
    document.title =
      (bill.shipment_no || "Bill Of Lading") +
      " | al Maha Petroleum Products Marketing Company";

    var shortages = BillImage.parseShortagesJson(bill.shortages_json);
    var deliveryRows = shortages
      .map(function (item) {
        var fuel = shortageField(item, "fuel") || "-";
        var received = BillImage.formatDeliveryValue(
          shortageField(item, "received")
        );
        var shortage = BillImage.formatDeliveryValue(
          shortageField(item, "shortage")
        );
        return (
          "<tr>" +
          "<td>" +
          escapeHtml(fuel) +
          "</td>" +
          "<td>" +
          escapeHtml(received) +
          "</td>" +
          "<td>" +
          escapeHtml(shortage) +
          "</td>" +
          "</tr>"
        );
      })
      .join("");

    var deliveryBody = deliveryRows
      ? '<div class="admin-table-scroll bol-detail__table-wrap">' +
        '<table class="admin-table bol-detail__table">' +
        "<thead><tr>" +
        "<th>Product</th><th>Fuel Delivered</th><th>Shortage</th>" +
        "</tr></thead>" +
        "<tbody>" +
        deliveryRows +
        "</tbody></table></div>"
      : '<p class="admin-empty bol-detail__empty">No delivery details.</p>';

    var cropNote =
      '<div class="bol-detail__field">' +
      "<dt>Updated At</dt>" +
      "<dd>" +
      (bill.crop_updated_at ? formatSubmittedAt(bill.crop_updated_at) : "N/A") +
      "</dd></div>";

    var preview = bolCellHtml(bill);
    var previewBlock =
      preview && preview !== "-"
        ? '<div class="bol-detail__preview">' + preview + "</div>"
        : "";

    if (bolDetailContent) {
      bolDetailContent.innerHTML =
        '<div class="bol-detail">' +
        previewBlock +
        '<dl class="bol-detail__meta">' +
        '<div class="bol-detail__field"><dt>Fuel Station</dt><dd>' +
        stationDetailLabel(bill) +
        "</dd></div>" +
        '<div class="bol-detail__field"><dt>Submitted By</dt><dd>' +
        escapeHtml(bill.submitted_by_display_name || "-") +
        "</dd></div>" +
        '<div class="bol-detail__field"><dt>Email</dt><dd>' +
        emailLabel(bill) +
        "</dd></div>" +
        '<div class="bol-detail__field"><dt>Submitted</dt><dd>' +
        formatSubmittedAt(bill.submitted_at) +
        "</dd></div>" +
        cropNote +
        "</dl>" +
        '<h2 class="bol-detail__section-title">Delivery Details</h2>' +
        deliveryBody +
        "</div>";
    }

    hydratePreviewThumbnails([bill]);
  }

  function loadBolDetail() {
    var id = bolIdFromPath();
    if (!id) {
      showBolDetailMissing();
      setDetailStatus("");
      return Promise.resolve();
    }

    var requestId = (detailRequestSeq += 1);
    if (bolDetailEmpty) bolDetailEmpty.hidden = true;
    hideBolDetailPagination();
    return api(buildBolDetailUrl(id))
      .then(function (result) {
        if (requestId !== detailRequestSeq) return;
        if (result.status === 401 || result.status === 403) {
          window.location.href = "/admin/login/";
          return;
        }
        if (result.status === 404 || !result.ok) {
          showBolDetailMissing();
          setDetailStatus(
            result.status === 404
              ? ""
              : (result.data && result.data.error) || "Unable to load bill",
            result.status !== 404
          );
          return;
        }
        var bill = result.data && result.data.document;
        if (!bill) {
          showBolDetailMissing();
          setDetailStatus("");
          return;
        }
        detailBill = bill;
        renderBolDetail(bill);
        updateBolDetailPagination(result.data);
        setDetailStatus("");
      })
      .catch(function () {
        if (requestId !== detailRequestSeq) return;
        showBolDetailMissing();
        setDetailStatus("Unable to load bill", true);
      });
  }

  window.AdminViews.register({
    path: "/admin/documents",
    panelId: "panel-bols",
    title: "Bills of Lading | al Maha Petroleum Products Marketing Company",
    requiredFeature: "documents",
    init: function () {
      if (bolsViewToggle) bolsViewToggle.hidden = !canViewStatistics();

      if (bolsSearchInput) {
        bolsSearchInput.addEventListener("input", scheduleSearchLoad);
      }

      bolsInfiniteScroll = shared.bindAdminListInfiniteScroll({
        getListEl: function () {
          return document.getElementById("bols-list");
        },
        isEnabled: bolsInfiniteEnabled,
        hasMore: bolsHasMore,
        loadMore: function () {
          return loadBills({ append: true });
        },
      });

      shared.onAdminListDesktopChange(function () {
        var panel = document.getElementById("panel-bols");
        if (panel && panel.hidden) return;
        if (currentView !== "bills") return;
        resetBolsPaging();
        loadBills();
      });

      if (bolsViewToggle) {
        bolsViewToggle.addEventListener("click", function (e) {
          var button = e.target.closest("[data-bols-view]");
          if (!button) return;
          var view = button.getAttribute("data-bols-view");
          if (view === currentView) {
            syncBolsSliders();
            return;
          }
          applyBolsView(view).catch(function (err) {
            setStatus(err.message || "Unable to switch view.", true);
          });
        });
      }

      if (bolsPeriodToggle) {
        bolsPeriodToggle.addEventListener("click", function (e) {
          var button = e.target.closest("[data-bols-period]");
          if (!button) return;
          var period = button.getAttribute("data-bols-period");
          if (!period || period === statsPeriod) return;
          statsPeriod = period;
          setToggleValue(bolsPeriodToggle, "data-bols-period", statsPeriod);
          syncBolsSliders();
          loadStatistics();
        });
      }

      if (bolsScopeToggle) {
        bolsScopeToggle.addEventListener("click", function (e) {
          var button = e.target.closest("[data-bols-scope]");
          if (!button) return;
          var scope = button.getAttribute("data-bols-scope");
          if (!scope || scope === statsScope) return;
          statsScope = scope;
          clearStatsFilterSelection();
          setToggleValue(bolsScopeToggle, "data-bols-scope", statsScope);
          syncScopeSelects();
          syncBolsSliders();
          loadStatistics();
        });
      }

      if (bolsStatsFilter) {
        bolsStatsFilter.addEventListener("focus", function () {
          openStatsFilterMenu();
        });
        bolsStatsFilter.addEventListener("input", function () {
          var currentLabel = selectedFilterLabel();
          if (currentLabel && bolsStatsFilter.value !== currentLabel) {
            statsStationNo = "";
            statsSupervisorId = "";
            loadStatistics();
          }
          if (!isStatsFilterMenuOpen()) openStatsFilterMenu();
          else renderStatsFilterResults();
        });
        bolsStatsFilter.addEventListener("keydown", function (event) {
          if (event.key === "Escape") {
            closeStatsFilterMenu();
            return;
          }
          if (event.key === "Enter") {
            var firstResult = bolsStatsFilterResults &&
              bolsStatsFilterResults.querySelector(
                ".admin-station-picker__result[data-station-no], .admin-station-picker__result[data-supervisor-id]"
              );
            if (firstResult) {
              event.preventDefault();
              firstResult.click();
            }
          }
        });
      }

      if (bolsStatsFilterTrigger) {
        bolsStatsFilterTrigger.addEventListener("click", function (event) {
          event.preventDefault();
          event.stopPropagation();
          if (isStatsFilterMenuOpen()) {
            closeStatsFilterMenu();
            return;
          }
          openStatsFilterMenu();
          if (bolsStatsFilter) bolsStatsFilter.focus();
        });
      }

      document.addEventListener("click", function (event) {
        if (!bolsStatsPicker || bolsStatsPicker.hidden) return;
        if (!bolsStatsPicker.contains(event.target)) {
          closeStatsFilterMenu();
        }
      });

      if (bolsStatsBody) {
        bolsStatsBody.addEventListener("click", function (e) {
          var drillLink = e.target.closest(".bols-stats__pie-selection-link");
          if (drillLink) {
            e.preventDefault();
            drillIntoStats(
              drillLink.getAttribute("data-drill-scope") || "",
              drillLink.getAttribute("data-drill-id") || ""
            );
            return;
          }

          var slice = e.target.closest(".bols-stats__pie-slice");
          if (!slice) return;
          var pie = slice.closest(".bols-stats__pie");
          if (!pie) return;
          var selected = updatePieSelection(pie, slice);
          if (slice.closest(".bols-stats__pie-child")) return;

          var section = slice.closest(".bols-stats__section");
          var childSlot = section && section.querySelector(".bols-stats__pie-child");
          if (!childSlot) return;
          if (!selected) {
            hideChildPie(childSlot);
            return;
          }

          var childProducts = parseChildProducts(
            slice.getAttribute("data-child-products")
          );
          if (childProducts.length) {
            renderChildPie(childSlot, childProducts);
            return;
          }

          var drillScope = (slice.getAttribute("data-drill-scope") || "").trim();
          var drillId = (slice.getAttribute("data-drill-id") || "").trim();
          if (drillScope === "platform" && drillId) {
            loadStationChildPie(childSlot, drillId);
            return;
          }

          hideChildPie(childSlot);
        });
      }

      if (bolsTableWrap) {
        bolsTableWrap.addEventListener("click", function (e) {
          var pageButton = e.target.closest("[data-page-action]");
          if (pageButton) {
            if (pageButton.disabled) return;
            var action = pageButton.getAttribute("data-page-action");
            if (action === "prev" && currentPage > 1) {
              currentPage -= 1;
              loadBills();
            } else if (action === "next" && currentPage < totalPages()) {
              currentPage += 1;
              loadBills();
            }
            return;
          }

          var detailsButton = e.target.closest("[data-action='view-details']");
          if (detailsButton) {
            var detailsId = Number(detailsButton.getAttribute("data-id"));
            if (detailsId && window.AdminRouter) {
              window.AdminRouter.navigate("/admin/documents/" + detailsId);
            }
            return;
          }

          var previewButton = e.target.closest("[data-action='preview-pdf']");
          if (previewButton) {
            var previewId = Number(previewButton.getAttribute("data-id"));
            var previewBill = findBillById(previewId);
            if (previewBill) openPreviewModal(previewBill);
          }
        });
      }

      if (btnCropApply) btnCropApply.addEventListener("click", applyCropFix);
      if (btnCropBack) btnCropBack.addEventListener("click", cancelCropMode);
      if (btnPreviewClose) btnPreviewClose.addEventListener("click", closePreviewModal);
      if (btnPreviewSave) btnPreviewSave.addEventListener("click", savePreview);
      if (btnPreviewPrint) btnPreviewPrint.addEventListener("click", printPreview);
      if (btnPreviewOriginal) btnPreviewOriginal.addEventListener("click", showOriginalView);
      if (btnPreviewCrop) {
        btnPreviewCrop.hidden = !(
          window.PortalAuthz &&
          window.PortalAuthz.can(window.__ADMIN_ACTOR__, "documents", "write")
        );
        btnPreviewCrop.addEventListener("click", openCropMode);
      }
      if (previewModal) {
        previewModal.addEventListener("click", function (e) {
          if (e.target === previewModal || e.target.closest("[data-bol-preview-close]")) {
            closePreviewModal();
          }
        });
      }
      document.addEventListener("keydown", function (e) {
        if (e.key !== "Escape") return;
        if (previewModal && !previewModal.hidden) {
          closePreviewModal();
        }
      });
      window.addEventListener("resize", function () {
        syncBolsSliders();
        if (cropState) {
          sizeCropCanvas();
          drawCropCanvas();
        }
      });
    },
    activate: function () {
      if (bolsViewToggle) bolsViewToggle.hidden = !canViewStatistics();
      if (!canViewStatistics() && currentView === "stats") currentView = "bills";
      if (!bolsListHydrated) {
        resetBolsPaging();
        if (bolsSearchInput) bolsSearchInput.value = "";
        bolsListHydrated = true;
      }
      return applyBolsView(currentView === "stats" ? "stats" : "bills");
    },
    deactivate: function () {
      closePreviewModal();
      setStatus("");
      if (bolsInfiniteScroll) bolsInfiniteScroll.disconnect();
      if (isBolDetailPath()) return;
      clearPreviewCache();
      bolsListHydrated = false;
      currentView = "bills";
      resetBolsPaging();
      if (bolsSearchInput) bolsSearchInput.value = "";
      setToggleValue(bolsViewToggle, "data-bols-view", "bills");
      if (bolsSearchToolbar) bolsSearchToolbar.hidden = false;
      if (bolsTableWrap) bolsTableWrap.hidden = false;
      if (bolsStats) bolsStats.hidden = true;
    },
  });

  window.AdminViews.register({
    path: "/admin/documents/:id",
    match: function (path) {
      return /^\/admin\/documents\/\d+$/.test(path);
    },
    panelId: "panel-bol-detail",
    title: DETAIL_TITLE,
    requiredFeature: "documents",
    init: function () {
      if (btnBolDetailPrev) btnBolDetailPrev.innerHTML = iconChevronPrev();
      if (btnBolDetailNext) btnBolDetailNext.innerHTML = iconChevronNext();
      if (btnBolDetailPrev) {
        btnBolDetailPrev.addEventListener("click", function () {
          navigateBolDetailNeighbor(btnBolDetailPrev);
        });
      }
      if (btnBolDetailNext) {
        btnBolDetailNext.addEventListener("click", function () {
          navigateBolDetailNeighbor(btnBolDetailNext);
        });
      }
      if (bolDetailContent) {
        bolDetailContent.addEventListener("click", function (e) {
          var previewButton = e.target.closest("[data-action='preview-pdf']");
          if (!previewButton) return;
          var previewId = Number(previewButton.getAttribute("data-id"));
          var previewBill = findBillById(previewId);
          if (previewBill) openPreviewModal(previewBill);
        });
      }
    },
    activate: function () {
      return loadBolDetail();
    },
    deactivate: function () {
      closePreviewModal();
      detailRequestSeq += 1;
      detailBill = null;
      setDetailStatus("");
      if (bolDetailContent) bolDetailContent.innerHTML = "";
      if (bolDetailEmpty) bolDetailEmpty.hidden = true;
      if (bolDetailTitle) bolDetailTitle.textContent = "Bill Of Lading";
      hideBolDetailPagination();
    },
  });
})();
