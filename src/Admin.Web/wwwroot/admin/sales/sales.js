(function () {
  // Daily Sales staff screens: Reporting Status (with entry corrections), Monthly Report and Settings.
  var shared = window.AdminShared;
  var api = shared.api;
  var esc = shared.escapeHtml;

  var TABS = [
    { key: "status", label: "Reporting Status", path: "/admin/sales", feature: "daily_sales_reports" },
    { key: "month", label: "Monthly Report", path: "/admin/sales/month", feature: "daily_sales_reports" },
    { key: "settings", label: "Settings", path: "/admin/sales/settings", feature: "daily_sales_settings" },
  ];

  var FILTERS = [
    { key: "", label: "All" },
    { key: "missing", label: "Missing" },
    { key: "late", label: "Late" },
    { key: "ontime", label: "On Time" },
    { key: "pending", label: "Not Yet Due" },
  ];

  var BADGE = { ontime: "admin-table__badge--ok", late: "admin-table__badge--warn", missing: "admin-table__badge--error", pending: "" };

  function actor() {
    return window.__ADMIN_ACTOR__;
  }

  function can(feature, access) {
    return !!(window.PortalAuthz && window.PortalAuthz.can(actor(), feature, access));
  }

  function litres(n) {
    return Number(n || 0).toLocaleString("en-US") + " L";
  }

  function number(n) {
    return Number(n || 0).toLocaleString("en-US");
  }

  function setStatus(el, message, isError) {
    if (!el) return;
    el.textContent = message || "";
    el.classList.toggle("is-error", !!isError);
  }

  function setLoading(el) {
    if (!el) return;
    el.textContent = "";
    el.classList.remove("is-error");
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
    el.appendChild(wrap);
  }

  function kpiPlaceholders(labels) {
    return labels
      .map(function (l) {
        return '<div class="sales-kpi"><div class="sales-kpi__label">' + esc(l) + '</div><div class="sales-kpi__value sales-kpi__value--empty">&mdash;</div></div>';
      })
      .join("");
  }

  // Swap a screen's content for the load-problem card, grey out its controls, and keep Try again wired to reload.
  function showLoadProblem(els, panelId, result, title, labels, retry) {
    setStatus(els.status, "");
    els.kpis.innerHTML = kpiPlaceholders(labels);
    var toolbar = document.querySelector("#" + panelId + " .sales-toolbar");
    if (toolbar) toolbar.classList.add("is-load-blocked");
    shared.renderProblem(els.table, result.data, { fallbackTitle: title, onRetry: retry });
  }

  function clearLoadProblem(panelId) {
    var toolbar = document.querySelector("#" + panelId + " .sales-toolbar");
    if (toolbar) toolbar.classList.remove("is-load-blocked");
  }

  function badge(state, label) {
    return '<span class="admin-table__badge ' + (BADGE[state] || "") + '">' + esc(label) + "</span>";
  }

  /* ---------- tab strip above the three screens ---------- */

  function renderTabs() {
    document.querySelectorAll("[data-sales-tabs]").forEach(function (host) {
      var current = host.getAttribute("data-current");
      var html =
        '<div class="portal-settings__tab-track" role="tablist" aria-label="Daily Sales sections">' +
        '<span class="portal-settings__tab-slider" aria-hidden="true" hidden></span>';
      TABS.forEach(function (tab) {
        if (!can(tab.feature, "read")) return;
        var on = tab.key === current;
        html +=
          '<a class="portal-settings__tab' + (on ? " is-current" : "") + '" role="tab" href="' + tab.path + '/"' +
          ' aria-selected="' + (on ? "true" : "false") + '" data-path="' + tab.path + '">' + esc(tab.label) + "</a>";
      });
      host.innerHTML = html + "</div>";
      host.hidden = false;
      host.addEventListener("click", function (e) {
        var link = e.target.closest("a[data-path]");
        if (!link) return;
        e.preventDefault();
        window.AdminRouter.navigate(link.getAttribute("data-path"));
      });
      if (window.ResizeObserver) {
        new ResizeObserver(function () {
          placeTabSlider(host);
        }).observe(host);
      }
    });
  }

  function placeTabSlider(host) {
    var track = host.querySelector(".portal-settings__tab-track");
    var slider = host.querySelector(".portal-settings__tab-slider");
    var active = host.querySelector(".portal-settings__tab.is-current");
    if (!track || !slider || !active || !active.offsetWidth) return;
    var t = track.getBoundingClientRect();
    var r = active.getBoundingClientRect();
    slider.hidden = false;
    slider.style.width = r.width + "px";
    slider.style.transform = "translateX(" + (r.left - t.left) + "px)";
  }

  /* ---------- Reporting Status ---------- */

  var statusEls = {};
  var statusData = null;
  var statusFilter = "";
  var statusDate = "";

  function loadStatus() {
    var q = statusDate ? "?date=" + encodeURIComponent(statusDate) : "";
    setLoading(statusEls.status);
    return api("/api/admin/sales/status" + q).then(function (result) {
      if (!result.ok) {
        if (result.status >= 500) {
          showLoadProblem(statusEls, "panel-sales-status", result, "Couldn't load the reporting status",
            ["Reported", "Litres Reported", "Due By"], loadStatus);
          return;
        }
        setStatus(statusEls.status, result.data.error || "Unable to load the reporting status", true);
        return;
      }
      clearLoadProblem("panel-sales-status");
      setStatus(statusEls.status, "");
      statusData = result.data;
      statusDate = statusData.date;
      renderStatus();
    });
  }

  function renderStatus() {
    var d = statusData;
    var total = d.rows.length;
    var pct = total ? Math.round((d.reported * 100) / total) : 0;
    statusEls.kpis.innerHTML =
      '<div class="sales-kpi"><div class="sales-kpi__label">Reported</div><div class="sales-kpi__value">' +
      d.reported + " of " + total +
      '</div><div class="sales-meter" role="img" aria-label="' + pct + '% of stations reported"><i style="width:' + pct + '%"></i></div></div>' +
      '<div class="sales-kpi"><div class="sales-kpi__label">Litres Reported</div><div class="sales-kpi__value">' + number(d.litres) + "</div></div>" +
      '<div class="sales-kpi"><div class="sales-kpi__label">Due By</div><div class="sales-kpi__value">' + esc(d.due) + "</div></div>";

    statusEls.date.value = d.date;
    statusEls.date.max = d.today;
    statusEls.next.disabled = d.date >= d.today;

    var counts = {};
    d.rows.forEach(function (r) {
      counts[r.state] = (counts[r.state] || 0) + 1;
    });
    statusEls.filter.innerHTML = FILTERS.map(function (f) {
      var n = f.key ? counts[f.key] || 0 : total;
      var on = f.key === statusFilter;
      return (
        '<button type="button" class="portal-settings__provider-option' + (on ? " is-current" : "") +
        '" data-filter="' + f.key + '" aria-pressed="' + (on ? "true" : "false") + '">' +
        esc(f.label) + '<span class="sales-count">' + n + "</span></button>"
      );
    }).join("");

    renderStatusTable();
  }

  function renderStatusTable() {
    var d = statusData;
    var q = (statusEls.search.value || "").trim().toLowerCase();
    var canWrite = can("daily_sales_reports", "write");
    var rows = d.rows.filter(function (r) {
      if (statusFilter && r.state !== statusFilter) return false;
      if (!q) return true;
      var hay = [r.code, r.name]
        .concat(
          r.supervisors.map(function (s) {
            return s.name + " " + s.phone;
          })
        )
        .join(" ")
        .toLowerCase();
      return hay.indexOf(q) !== -1;
    });

    var body = rows
      .map(function (r) {
        var sup = r.supervisors.length
          ? r.supervisors
              .map(function (s) {
                return esc(s.name) + ' <span class="muted">' + esc(s.phone) + "</span>";
              })
              .join("<br>")
          : '<span class="muted">No supervisor</span>';
        var action = canWrite
          ? '<button type="button" class="sales-link-btn" data-entry="' + esc(r.code) + '">' +
            (r.litres == null ? "Enter" : "Correct") + " &rsaquo;</button>"
          : r.litres == null
          ? ""
          : '<button type="button" class="sales-link-btn" data-entry="' + esc(r.code) + '">View &rsaquo;</button>';
        return (
          "<tr><td><b>" + esc(r.code) + "</b> " + esc(r.name) + "</td>" +
          "<td>" + sup + "</td>" +
          "<td>" + badge(r.state, r.label) + "</td>" +
          "<td>" + (r.submitted ? esc(r.submitted) : "–") + "</td>" +
          '<td class="n">' + (r.litres == null ? "–" : number(r.litres)) + "</td>" +
          '<td class="n">' + action + "</td></tr>"
        );
      })
      .join("");
    if (!rows.length) {
      body =
        '<tr><td colspan="6" class="admin-table__empty"><div class="admin-table__empty-inner">' +
        (d.rows.length ? "No fuel station matches." : "No fuel stations yet. Add them in App Configuration.") +
        "</div></td></tr>";
    }
    statusEls.table.innerHTML =
      '<div class="admin-table-scroll"><table class="admin-table sales-table">' +
      '<thead><tr><th>Fuel Station</th><th>Supervisor</th><th>Status</th><th>Submitted</th><th class="n">Litres</th><th></th></tr></thead>' +
      "<tbody>" + body + "</tbody></table></div>";
  }

  function shiftDate(iso, days) {
    var parts = iso.split("-").map(Number);
    var dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
    return dt.toISOString().slice(0, 10);
  }

  function initStatus() {
    statusEls = {
      status: document.getElementById("sales-status-status"),
      kpis: document.getElementById("sales-status-kpis"),
      date: document.getElementById("sales-status-date"),
      prev: document.getElementById("sales-status-prev"),
      next: document.getElementById("sales-status-next"),
      filter: document.getElementById("sales-status-filter"),
      search: document.getElementById("sales-status-search"),
      table: document.getElementById("sales-status-table"),
    };
    statusEls.prev.addEventListener("click", function () {
      if (!statusDate) return;
      statusDate = shiftDate(statusDate, -1);
      loadStatus();
    });
    statusEls.next.addEventListener("click", function () {
      if (!statusDate) return;
      statusDate = shiftDate(statusDate, 1);
      loadStatus();
    });
    statusEls.date.addEventListener("change", function () {
      if (!statusEls.date.value) return;
      statusDate = statusEls.date.value;
      loadStatus();
    });
    statusEls.filter.addEventListener("click", function (e) {
      var b = e.target.closest("[data-filter]");
      if (!b) return;
      statusFilter = b.getAttribute("data-filter");
      renderStatus();
    });
    statusEls.search.addEventListener("input", function () {
      if (statusData) renderStatusTable();
    });
    statusEls.table.addEventListener("click", function (e) {
      var b = e.target.closest("[data-entry]");
      if (!b) return;
      openEntry(b.getAttribute("data-entry"), statusDate);
    });
  }

  /* ---------- entry correction (modal) ---------- */

  var entry = { modal: null, data: null };

  function openEntry(code, date) {
    api("/api/admin/sales/entry?code=" + encodeURIComponent(code) + "&date=" + encodeURIComponent(date)).then(function (result) {
      if (!result.ok) {
        setStatus(statusEls.status, result.data.error || "Unable to open the entry", true);
        return;
      }
      entry.data = result.data;
      renderEntry();
      entry.modal.hidden = false;
      document.body.classList.add("ticket-modal-open");
      var first = entry.modal.querySelector("input");
      if (first && !first.disabled) first.focus();
    });
  }

  function closeEntry() {
    entry.modal.hidden = true;
    document.body.classList.remove("ticket-modal-open");
  }

  function renderEntry() {
    var d = entry.data;
    var canWrite = can("daily_sales_reports", "write");
    document.getElementById("sales-entry-title").textContent = d.code + " - " + d.name + ", " + d.date_label;
    var state = document.getElementById("sales-entry-state");
    state.className = "admin-table__badge " + (BADGE[d.state] || "");
    state.textContent = d.label;
    document.getElementById("sales-entry-meta").textContent =
      [d.submitted, d.updated].filter(Boolean).join(" · ") || "Not reported yet.";
    var grid = document.getElementById("sales-entry-grid");
    grid.innerHTML = d.products
      .map(function (p, pi) {
        var cells = d.columns
          .map(function (col, ci) {
            var id = "sales-in-" + p.key + "-" + ci;
            var v = d.values[pi][ci];
            return (
              '<div><label for="' + id + '">' + esc(col) + "</label>" +
              '<input class="form-control" id="' + id + '" data-p="' + pi + '" data-c="' + ci + '" inputmode="numeric" placeholder="0" value="' +
              (v ? v : "") + '"' + (canWrite ? "" : " disabled") + "></div>"
            );
          })
          .join("");
        return (
          '<div class="sales-entry__product"><div class="sales-entry__product-name">' + esc(p.name) + "</div>" + cells +
          '<div class="sales-entry__product-total" data-total="' + pi + '"></div></div>'
        );
      })
      .join("");
    document.getElementById("sales-entry-save").hidden = !canWrite;
    var err = document.getElementById("sales-entry-error");
    err.hidden = true;
    updateEntryTotals();
  }

  function readEntryValues() {
    var values = [];
    entry.data.products.forEach(function (p, pi) {
      for (var ci = 0; ci < 3; ci++) {
        var input = document.getElementById("sales-in-" + p.key + "-" + ci);
        values.push(input ? input.value.replace(/[^0-9]/g, "") : "");
      }
    });
    return values;
  }

  function updateEntryTotals() {
    var values = readEntryValues();
    var grand = 0;
    entry.data.products.forEach(function (p, pi) {
      var sum = 0;
      for (var ci = 0; ci < 3; ci++) sum += Number(values[pi * 3 + ci] || 0);
      grand += sum;
      var el = entry.modal.querySelector('[data-total="' + pi + '"]');
      if (el) el.textContent = litres(sum);
    });
    document.getElementById("sales-entry-total").textContent = litres(grand);
  }

  function initEntry() {
    entry.modal = document.getElementById("sales-entry-modal");
    if (!entry.modal) return;
    entry.modal.addEventListener("click", function (e) {
      if (e.target.closest("[data-sales-entry-close]")) closeEntry();
    });
    entry.modal.addEventListener("input", function (e) {
      if (e.target.matches("input")) updateEntryTotals();
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !entry.modal.hidden) closeEntry();
    });
    document.getElementById("sales-entry-form").addEventListener("submit", function (e) {
      e.preventDefault();
      var save = document.getElementById("sales-entry-save");
      var err = document.getElementById("sales-entry-error");
      save.disabled = true;
      api("/api/admin/sales/entry", {
        method: "PUT",
        body: JSON.stringify({ code: entry.data.code, date: entry.data.date, values: readEntryValues() }),
      }).then(function (result) {
        save.disabled = false;
        if (!result.ok) {
          err.textContent = result.data.error || "Unable to save";
          err.hidden = false;
          return;
        }
        closeEntry();
        setStatus(statusEls.status, result.data.message || "Saved.");
        loadStatus().then(function () {
          setStatus(statusEls.status, result.data.message || "Saved.");
        });
      });
    });
  }

  /* ---------- Monthly Report ---------- */

  var monthEls = {};
  var monthValue = "";
  var monthStation = "";

  function shiftMonth(ym, delta) {
    var parts = ym.split("-").map(Number);
    var dt = new Date(Date.UTC(parts[0], parts[1] - 1 + delta, 1));
    return dt.toISOString().slice(0, 7);
  }

  function loadMonth() {
    var q = [];
    if (monthValue) q.push("month=" + encodeURIComponent(monthValue));
    if (monthStation) q.push("station=" + encodeURIComponent(monthStation));
    var qs = q.length ? "?" + q.join("&") : "";
    setLoading(monthEls.status);
    return api("/api/admin/sales/month" + qs).then(function (result) {
      if (!result.ok) {
        if (result.status >= 500) {
          if (monthEls.mix) monthEls.mix.hidden = true;
          showLoadProblem(monthEls, "panel-sales-month", result, "Couldn't load the monthly report",
            ["Litres This Month", "Reported"], loadMonth);
          return;
        }
        setStatus(monthEls.status, result.data.error || "Unable to load the monthly report", true);
        return;
      }
      clearLoadProblem("panel-sales-month");
      setStatus(monthEls.status, "");
      renderMonth(result.data);
    });
  }

  function renderMonth(d) {
    monthValue = d.month;
    monthStation = d.station || "";
    monthEls.month.value = d.month;
    monthEls.month.max = d.current_month;
    monthEls.next.disabled = d.month >= d.current_month;
    monthEls.station.innerHTML =
      '<option value="">All fuel stations (one sheet each)</option>' +
      d.stations
        .map(function (s) {
          return '<option value="' + esc(s.code) + '"' + (s.code === monthStation ? " selected" : "") + ">" +
            esc(s.code + " - " + s.name) + "</option>";
        })
        .join("");
    syncStationPicker();
    monthEls.exportLink.href =
      "/api/admin/sales/month/export?month=" + encodeURIComponent(d.month) +
      (monthStation ? "&station=" + encodeURIComponent(monthStation) : "");

    var pct = d.expected ? Math.round((d.reported * 100) / d.expected) : 0;
    var compare =
      d.change_percent == null
        ? "No " + esc(d.previous_month_label) + " data to compare"
        : (d.change_percent >= 0 ? "+" : "") + d.change_percent.toFixed(1) + "% vs the same days of " + esc(d.previous_month_label);
    monthEls.kpis.innerHTML =
      '<div class="sales-kpi"><div class="sales-kpi__label">Litres This Month</div><div class="sales-kpi__value">' + number(d.grand_total) +
      '</div><div class="sales-kpi__meta">' + compare + " · day " + d.days_counted + " of " + d.days_in_month + "</div></div>" +
      '<div class="sales-kpi"><div class="sales-kpi__label">Reported</div><div class="sales-kpi__value">' + pct + "%</div>" +
      '<div class="sales-meter"><i style="width:' + pct + '%"></i></div><div class="sales-kpi__meta">' +
      d.reported + " of " + d.expected + " station-days</div></div>";

    var order = d.products
      .map(function (p, i) {
        return { p: p, litres: d.product_sums[i] };
      })
      .sort(function (a, b) {
        return b.litres - a.litres;
      });
    if (d.grand_total > 0) {
      monthEls.mix.hidden = false;
      monthEls.mix.innerHTML =
        '<div class="sales-kpi__label">By Product</div><div class="sales-mix__bar">' +
        order
          .map(function (o) {
            return o.litres ? '<i style="flex:' + o.litres + ";background:" + o.p.color + '" title="' + esc(o.p.name) + '"></i>' : "";
          })
          .join("") +
        '</div><div class="sales-mix__legend">' +
        order
          .map(function (o) {
            var share = Math.round((o.litres * 100) / d.grand_total);
            return '<div class="sales-mix__item"><b>' + number(o.litres) + '</b><span><i class="sales-dot" style="background:' + o.p.color + '"></i>' +
              esc(o.p.name) + " · " + share + "%</span></div>";
          })
          .join("") +
        "</div>";
    } else {
      monthEls.mix.hidden = true;
    }

    var head =
      "<tr><th>Date</th>" +
      d.products.map(function (p) {
        return '<th class="n">' + esc(p.name) + "</th>";
      }).join("") +
      '<th class="n">Total</th><th class="n">Reported</th></tr>';
    var rows = d.days
      .slice()
      .reverse()
      .map(function (day) {
        return (
          "<tr><td>" + esc(day.weekday) + " " + day.day + "</td>" +
          day.products.map(function (v) {
            return '<td class="n">' + (v ? number(v) : "–") + "</td>";
          }).join("") +
          '<td class="n"><b>' + (day.total ? number(day.total) : "–") + "</b></td>" +
          '<td class="n">' + day.reported + " / " + d.station_count + "</td></tr>"
        );
      })
      .join("");
    if (!d.days.length) {
      rows = '<tr><td colspan="' + (d.products.length + 3) + '" class="admin-table__empty"><div class="admin-table__empty-inner">No days in this month yet.</div></td></tr>';
    }
    var foot =
      "<tr><td>Total</td>" +
      d.product_sums.map(function (v) {
        return "<td>" + number(v) + "</td>";
      }).join("") +
      "<td>" + number(d.grand_total) + "</td><td>" + d.reported + " / " + d.expected + "</td></tr>";
    monthEls.table.innerHTML =
      '<div class="admin-table-scroll"><table class="admin-table sales-table"><thead>' + head + "</thead><tbody>" + rows +
      "</tbody><tfoot>" + foot + "</tfoot></table></div>";
  }

  /* ---------- Searchable fuel station picker ---------- */

  var picker = { input: null, list: null, select: null, matches: [], active: -1 };

  function stationOptions() {
    return Array.prototype.map.call(picker.select.options, function (o) {
      return { value: o.value, label: o.textContent };
    });
  }

  function syncStationPicker() {
    if (!picker.input) return;
    var opt = picker.select.options[picker.select.selectedIndex];
    picker.input.value = opt ? opt.textContent : "";
  }

  function renderStationList(query) {
    var q = (query || "").trim().toLowerCase();
    picker.matches = stationOptions().filter(function (o) {
      return !q || o.value === "" || o.label.toLowerCase().indexOf(q) !== -1;
    });
    if (q) {
      // With a search typed, "All fuel stations" stays last so the matches come first.
      picker.matches.sort(function (a, b) { return (a.value === "") - (b.value === ""); });
    }
    picker.active = picker.matches.length ? 0 : -1;
    var stationHits = picker.matches.filter(function (o) { return o.value !== ""; }).length;
    picker.list.innerHTML =
      (q && !stationHits ? '<li class="sales-station-picker__empty">No fuel station matches</li>' : "") +
      picker.matches.map(function (o, i) {
        return '<li role="option" id="sales-station-opt-' + i + '" data-index="' + i + '" class="' +
          (o.value === picker.select.value ? "is-selected " : "") + (i === picker.active ? "is-active" : "") +
          '" aria-selected="' + (o.value === picker.select.value) + '">' + esc(o.label) + "</li>";
      }).join("");
    updateActiveOption();
  }

  function updateActiveOption() {
    Array.prototype.forEach.call(picker.list.querySelectorAll("[role=option]"), function (li) {
      li.classList.toggle("is-active", Number(li.getAttribute("data-index")) === picker.active);
    });
    picker.input.setAttribute("aria-activedescendant", picker.active >= 0 ? "sales-station-opt-" + picker.active : "");
    var activeEl = picker.list.querySelector(".is-active");
    if (activeEl) activeEl.scrollIntoView({ block: "nearest" });
  }

  function openStationList() {
    renderStationList("");
    picker.list.hidden = false;
    picker.input.setAttribute("aria-expanded", "true");
  }

  function closeStationList() {
    picker.list.hidden = true;
    picker.input.setAttribute("aria-expanded", "false");
    syncStationPicker();
  }

  function chooseStation(index) {
    var o = picker.matches[index];
    if (!o) return;
    closeStationList();
    if (o.value !== picker.select.value) {
      picker.select.value = o.value;
      picker.select.dispatchEvent(new Event("change"));
    }
    syncStationPicker();
  }

  function initStationPicker() {
    picker.input = document.getElementById("sales-month-station-search");
    picker.list = document.getElementById("sales-month-station-list");
    picker.select = monthEls.station;
    if (!picker.input || !picker.list || !picker.select) return;
    picker.input.addEventListener("focus", function () {
      picker.input.select();
      openStationList();
    });
    picker.input.addEventListener("input", function () {
      picker.list.hidden = false;
      picker.input.setAttribute("aria-expanded", "true");
      renderStationList(picker.input.value);
    });
    picker.input.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        if (picker.list.hidden) openStationList();
        var n = picker.matches.length;
        if (!n) return;
        picker.active = (picker.active + (e.key === "ArrowDown" ? 1 : -1) + n) % n;
        updateActiveOption();
      } else if (e.key === "Enter") {
        e.preventDefault();
        if (!picker.list.hidden) chooseStation(picker.active);
      } else if (e.key === "Escape") {
        closeStationList();
        picker.input.blur();
      }
    });
    picker.input.addEventListener("blur", function () {
      // Let a click on an option land before the list closes.
      setTimeout(closeStationList, 150);
    });
    picker.list.addEventListener("mousedown", function (e) {
      var li = e.target.closest("[role=option]");
      if (!li) return;
      e.preventDefault();
      chooseStation(Number(li.getAttribute("data-index")));
      picker.input.blur();
    });
  }

  function initMonth() {
    monthEls = {
      status: document.getElementById("sales-month-status"),
      month: document.getElementById("sales-month-month"),
      prev: document.getElementById("sales-month-prev"),
      next: document.getElementById("sales-month-next"),
      station: document.getElementById("sales-month-station"),
      exportLink: document.getElementById("sales-month-export"),
      kpis: document.getElementById("sales-month-kpis"),
      mix: document.getElementById("sales-month-mix"),
      table: document.getElementById("sales-month-table"),
    };
    monthEls.prev.addEventListener("click", function () {
      if (!monthValue) return;
      monthValue = shiftMonth(monthValue, -1);
      loadMonth();
    });
    monthEls.next.addEventListener("click", function () {
      if (!monthValue) return;
      monthValue = shiftMonth(monthValue, 1);
      loadMonth();
    });
    monthEls.month.addEventListener("change", function () {
      if (!monthEls.month.value) return;
      monthValue = monthEls.month.value;
      loadMonth();
    });
    monthEls.station.addEventListener("change", function () {
      monthStation = monthEls.station.value;
      loadMonth();
    });
    initStationPicker();
  }

  /* ---------- Settings ---------- */

  var settingsEls = {};
  var savedSnapshot = "";
  var settingsGuard = null;

  function hourLabel(h) {
    return (h < 10 ? "0" : "") + h + ":00";
  }

  function settingsPayload() {
    return {
      deadline_hour: Number(settingsEls.deadline.value),
      edit_cutoff_days: Math.max(0, Math.min(30, Number(settingsEls.cutoff.value) || 0)),
      title1: settingsEls.title1.value.trim(),
      title2: settingsEls.title2.value.trim(),
      notes: settingsEls.notes.value
        .split("\n")
        .map(function (n) {
          return n.trim();
        })
        .filter(Boolean),
    };
  }

  function updateSettingsHints() {
    var p = settingsPayload();
    settingsEls.deadlineNote.textContent =
      "A day's sales are due by " + hourLabel(p.deadline_hour) + " the next day. Later submissions show as Late.";
    settingsEls.cutoffNote.textContent =
      p.edit_cutoff_days === 0
        ? "Supervisors can enter or edit today only."
        : p.edit_cutoff_days === 1
        ? "Supervisors can enter or edit today and yesterday."
        : "Supervisors can enter or edit today and the past " + p.edit_cutoff_days + " days.";
    var lines = ["<b>" + esc(p.title1 || "(no title line 1)") + "</b>", esc(p.title2 || "(no title line 2)"),
      "FS Code: 1001", "FS Name: Al Khoud Station", "Month: December 2026"];
    if (p.notes.length) {
      lines.push("", "Notes:");
      p.notes.slice(0, 6).forEach(function (n) {
        lines.push(esc(n));
      });
    }
    settingsEls.preview.innerHTML = lines.join("\n");
    settingsEls.title1Count.textContent = String(settingsEls.title1.value.length);
    settingsEls.title2Count.textContent = String(settingsEls.title2.value.length);
    var dirty = JSON.stringify(p) !== savedSnapshot;
    var canWrite = can("daily_sales_settings", "write");
    settingsEls.save.disabled = !dirty || !canWrite;
    settingsEls.cancel.disabled = !dirty || !canWrite;
    settingsEls.dirty.textContent = dirty ? "Unsaved changes" : "No changes";
    settingsEls.dirty.classList.toggle("ps-chip--dirty", dirty);
    settingsEls.dirty.hidden = !canWrite;
    placeSettingsBar();
  }

  // The bar is fixed to the bottom of the screen; line its left edge up with the main area beside the sidebar.
  function placeSettingsBar() {
    var bar = document.getElementById("sales-settings-bar");
    var main = document.querySelector(".as-main");
    if (bar && main) bar.style.left = main.getBoundingClientRect().left + "px";
  }
  window.addEventListener("resize", placeSettingsBar);

  function applySettings(d) {
    settingsEls.deadline.value = String(d.deadline_hour);
    settingsEls.cutoff.value = String(d.edit_cutoff_days);
    settingsEls.title1.value = d.title1 || "";
    settingsEls.title2.value = d.title2 || "";
    settingsEls.notes.value = (d.notes || []).join("\n");
  }

  function loadSettings() {
    setStatus(settingsEls.status, "Loading...");
    return api("/api/admin/sales/settings").then(function (result) {
      if (!result.ok) {
        setStatus(settingsEls.status, result.data.error || "Unable to load the settings", true);
        return;
      }
      setStatus(settingsEls.status, "");
      var d = result.data;
      applySettings(d);
      settingsEls.meta.textContent = d.updated_at
        ? "Last saved " + new Date(d.updated_at).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) + " by " + d.updated_by + ". Times use " + d.time_zone + "."
        : "Not saved yet: the defaults apply. Times use " + d.time_zone + ".";
      savedSnapshot = JSON.stringify(settingsPayload());
      updateSettingsHints();
    });
  }

  function initSettings() {
    settingsEls = {
      status: document.getElementById("sales-settings-status"),
      form: document.getElementById("sales-settings-form"),
      deadline: document.getElementById("sales-deadline"),
      deadlineNote: document.getElementById("sales-deadline-note"),
      cutoff: document.getElementById("sales-cutoff"),
      cutoffNote: document.getElementById("sales-cutoff-note"),
      title1: document.getElementById("sales-title1"),
      title2: document.getElementById("sales-title2"),
      notes: document.getElementById("sales-notes"),
      preview: document.getElementById("sales-preview"),
      meta: document.getElementById("sales-settings-meta"),
      save: document.getElementById("sales-settings-save"),
      cancel: document.getElementById("sales-settings-cancel"),
      dirty: document.getElementById("sales-settings-dirty"),
      title1Count: document.getElementById("sales-title1-count"),
      title2Count: document.getElementById("sales-title2-count"),
    };
    var options = "";
    for (var h = 0; h < 24; h++) options += '<option value="' + h + '">' + hourLabel(h) + "</option>";
    settingsEls.deadline.innerHTML = options;
    var readOnly = !can("daily_sales_settings", "write");
    settingsEls.form.querySelectorAll("input, select, textarea, #sales-cutoff-minus, #sales-cutoff-plus").forEach(function (el) {
      el.disabled = readOnly;
    });
    settingsEls.save.hidden = readOnly;
    settingsEls.cancel.hidden = readOnly;

    settingsEls.form.addEventListener("input", updateSettingsHints);
    settingsEls.form.addEventListener("change", updateSettingsHints);
    document.getElementById("sales-cutoff-minus").addEventListener("click", function () {
      settingsEls.cutoff.value = String(Math.max(0, (Number(settingsEls.cutoff.value) || 0) - 1));
      updateSettingsHints();
    });
    document.getElementById("sales-cutoff-plus").addEventListener("click", function () {
      settingsEls.cutoff.value = String(Math.min(30, (Number(settingsEls.cutoff.value) || 0) + 1));
      updateSettingsHints();
    });
    settingsEls.form.addEventListener("submit", function (e) {
      e.preventDefault();
      settingsEls.save.disabled = true;
      api("/api/admin/sales/settings", { method: "PUT", body: JSON.stringify(settingsPayload()) }).then(function (result) {
        if (!result.ok) {
          setStatus(settingsEls.status, result.data.error || "Unable to save the settings", true);
          updateSettingsHints();
          return;
        }
        loadSettings().then(function () {
          setStatus(settingsEls.status, "Daily Sales settings were saved.");
        });
      });
    });
    // Leaving with unsaved changes asks first: Leave (left) drops them, Stay (right) keeps you here.
    settingsGuard = {
      hasUnsavedChanges: function () {
        var panel = document.getElementById("panel-sales-settings");
        return !!savedSnapshot && !!panel && !panel.hidden && can("daily_sales_settings", "write") &&
          JSON.stringify(settingsPayload()) !== savedSnapshot;
      },
      confirmSaveChanges: function () {
        if (!settingsGuard.hasUnsavedChanges()) return Promise.resolve(true);
        if (!window.AdminConfirm) return Promise.resolve(window.confirm("Leave without saving? Your changes will be lost."));
        return window.AdminConfirm.showConfirm({
          title: "Leave without saving?",
          message: "You have unsaved changes on Report Configuration. They will be lost if you leave this page.",
          leaveLabel: "Leave",
          confirmLabel: "Stay",
          variant: "leave",
        }).then(function (outcome) {
          if (outcome !== "left") return false;
          applySettings(JSON.parse(savedSnapshot));
          updateSettingsHints();
          return true;
        });
      },
    };

    // Cancel puts back the last saved values.
    settingsEls.cancel.addEventListener("click", function () {
      if (!savedSnapshot) return;
      applySettings(JSON.parse(savedSnapshot));
      setStatus(settingsEls.status, "");
      updateSettingsHints();
    });
  }

  /* ---------- views ---------- */

  var tabsRendered = false;
  function ensureTabs() {
    if (tabsRendered) return;
    tabsRendered = true;
    renderTabs();
  }

  window.AdminViews.register({
    path: "/admin/sales",
    panelId: "panel-sales-status",
    title: "Reporting Status | al Maha Petroleum Products Marketing Company",
    requiredFeature: "daily_sales_reports",
    init: function () {
      ensureTabs();
      initStatus();
      initEntry();
    },
    activate: loadStatus,
  });

  window.AdminViews.register({
    path: "/admin/sales/month",
    panelId: "panel-sales-month",
    title: "Monthly Report | al Maha Petroleum Products Marketing Company",
    requiredFeature: "daily_sales_reports",
    init: function () {
      ensureTabs();
      initMonth();
    },
    activate: loadMonth,
  });

  window.AdminViews.register({
    path: "/admin/sales/settings",
    panelId: "panel-sales-settings",
    title: "Daily Sales Settings | al Maha Petroleum Products Marketing Company",
    requiredFeature: "daily_sales_settings",
    init: function () {
      ensureTabs();
      initSettings();
    },
    activate: function () {
      if (settingsGuard && window.AdminInlineForm) window.AdminInlineForm.setActiveGuard(settingsGuard);
      return loadSettings();
    },
  });
})();
