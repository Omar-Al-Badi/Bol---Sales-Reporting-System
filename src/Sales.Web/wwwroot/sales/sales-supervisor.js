// Small progressive enhancements. Every page works without them.
(() => {
  const fmt = n => Math.round(n || 0).toLocaleString('en-US');
  const digits = s => String(s || '').replace(/\D/g, '');
  const num = s => parseInt(digits(s) || '0', 10);

  // Sales entry: digits only, live totals, and unsaved-change tracking against the saved values.
  const form = document.getElementById('entryForm');
  if (form) {
    const PALETTE = ['#1e63c9', '#0b8a4a', '#990f3d', '#7a3fb0', 'var(--diesel, #333)'];
    const inputs = [...form.querySelectorAll('input[data-p]')];
    const tots = [...form.querySelectorAll('[data-tot]')];
    const keys = tots.map(t => t.dataset.tot);
    const hasEntry = form.dataset.hasEntry === '1';
    const saveBtn = document.getElementById('saveBtn');
    const discardBtn = document.getElementById('discardBtn');
    const card = document.getElementById('totalCard');
    const savedStatus = card.querySelector('[data-status="saved"]');
    const defaultStatus = card.querySelector('[data-status="default"]');
    const editingStatus = card.querySelector('[data-status="editing"]');
    const editMeta = card.querySelector('[data-edit-meta]');
    const subTotal = card.querySelector('[data-saved-all]');
    const split = card.querySelector('[data-split]');
    const legend = card.querySelector('[data-legend]');
    const dirty = card.querySelector('[data-dirty]');
    const hint = card.querySelector('[data-empty-hint]');
    const canEdit = !saveBtn.disabled;
    const show = (el, on) => { if (el) el.classList.toggle('hide', !on); };
    const el = (tag, cls, text) => {
      const n = document.createElement(tag);
      if (cls) n.className = cls;
      if (text != null) n.textContent = text;
      return n;
    };
    const nameOf = key => tots.find(t => t.dataset.tot === key)?.closest('.prod')?.querySelector('h3')?.textContent.trim() || key;

    const recalc = () => {
      const sums = {}, saved = {};
      for (const k of keys) { sums[k] = 0; saved[k] = 0; }
      for (const i of inputs) {
        sums[i.dataset.p] += num(i.value);
        saved[i.dataset.p] += num(i.dataset.saved);
      }
      for (const t of tots) t.textContent = fmt(sums[t.dataset.tot]) + ' L';
      const all = keys.reduce((a, k) => a + sums[k], 0);
      const savedAll = keys.reduce((a, k) => a + saved[k], 0);
      document.getElementById('grand').textContent = fmt(all) + ' L';

      const changed = inputs.filter(i => num(i.value) !== num(i.dataset.saved));
      const changedKeys = keys.filter(k => changed.some(i => i.dataset.p === k));
      const n = changed.length;

      // Card state: saved, empty (grey total with the default not-reported pill), or editing.
      // In the editing state the header shows "Unsaved changes" and the last saved time.
      const editing = n > 0;
      card.classList.toggle('unsaved', editing);
      card.classList.toggle('empty', !hasEntry && !editing && all === 0);
      subTotal.textContent = editing ? `pending · ${fmt(savedAll)} L saved` : '';
      show(savedStatus, hasEntry && !editing);
      show(defaultStatus, !hasEntry && !editing);
      show(editingStatus, editing);
      if (editMeta) editMeta.textContent = hasEntry ? (editMeta.dataset.savedMeta || '') : (editMeta.dataset.newMeta || 'Not saved yet');

      // Split bar and legend are always shown; an empty day shows an empty bar.
      split.replaceChildren();
      legend.replaceChildren();
      keys.forEach((k, idx) => {
        const colour = PALETTE[idx % PALETTE.length];
        const seg = el('span');
        seg.style.width = (all ? sums[k] / all * 100 : 0) + '%';
        seg.style.background = colour;
        split.append(seg);

        const item = el('span', changedKeys.includes(k) ? 'mk' : '');
        const dot = el('b', '', '■ ');
        dot.style.color = colour;
        item.append(dot, `${nameOf(k)} · ${fmt(sums[k])} L`);
        const delta = sums[k] - saved[k];
        if (delta) item.append(' ', el('b', 'd', (delta > 0 ? '+' : '−') + fmt(Math.abs(delta))));
        legend.append(item);
      });

      show(hint, !hasEntry && n === 0 && all === 0);
      show(dirty, n > 0);
      if (n) {
        dirty.querySelector('[data-changes-head]').textContent = `${n} change${n === 1 ? '' : 's'} not saved`;
        const list = dirty.querySelector('[data-changes]');
        list.replaceChildren();
        for (const i of changed) {
          const before = !hasEntry && num(i.dataset.saved) === 0 ? 'Empty' : fmt(num(i.dataset.saved));
          const row = el('div', 'cr');
          row.append(el('span', '', `${nameOf(i.dataset.p)} · ${i.dataset.col}`), el('span', '', `${before} → ${fmt(num(i.value))}`));
          list.append(row);
        }
      }

      // Buttons sit side by side in every state, as in the mockup.
      discardBtn.disabled = n === 0;
      discardBtn.textContent = n || hasEntry ? 'Discard' : 'Clear';
      saveBtn.disabled = !canEdit || (!hasEntry && n === 0);
      saveBtn.textContent = n ? (n === 1 ? 'Save Change' : 'Save Changes') : saveBtn.dataset.label;
    };

    form.addEventListener('input', e => {
      const t = e.target;
      if (!t.dataset.p) return;
      const c = digits(t.value);
      if (c !== t.value) t.value = c;
      recalc();
    });

    discardBtn.addEventListener('click', () => {
      for (const i of inputs) {
        const s = num(i.dataset.saved);
        i.value = s ? String(s) : '';
      }
      recalc();
    });

    recalc();
  }

  // Mobile number box: digits only, stops at 8 digits while typing (spaces are free).
  for (const box of document.querySelectorAll('input[data-digits]')) {
    const max = parseInt(box.dataset.digits, 10);
    box.addEventListener('input', () => {
      let out = '', n = 0;
      for (const ch of box.value) {
        if (ch >= '0' && ch <= '9') { if (n === max) break; out += ch; n++; }
        else if (ch === ' ' && out.length && n < max) out += ch;
      }
      if (out !== box.value) box.value = out;
    });
    box.addEventListener('paste', e => {
      e.preventDefault();
      const text = (e.clipboardData || window.clipboardData).getData('text');
      const merged = box.value.slice(0, box.selectionStart) + text + box.value.slice(box.selectionEnd);
      box.value = merged;
      box.dispatchEvent(new Event('input'));
    });
  }

  // Filter forms submit as soon as a date, month or station changes.
  for (const f of document.querySelectorAll('form[data-autosubmit]')) {
    // A select may be set back to an empty option such as "All stations"; an input left empty is half-typed.
    f.addEventListener('change', e => { if (e.target.matches('select') || (e.target.matches('input') && e.target.value)) f.requestSubmit(); });
  }

  // Destructive buttons need a second tap, as in the demo.
  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-confirm]');
    if (!b || b.dataset.armed) return;
    e.preventDefault();
    b.dataset.armed = '1';
    b.dataset.label = b.textContent;
    b.textContent = b.dataset.confirm;
    setTimeout(() => { delete b.dataset.armed; b.textContent = b.dataset.label; }, 4000);
  });

  // Sales Entry / This Month switch is commented out with the This Month view.
  // const tabs = document.querySelectorAll('.sv-seg [data-tab]');
  // const showSalesPanel = name => {
  //   if (!tabs.length) return;
  //   for (const t of tabs) {
  //     const on = t.dataset.tab === name;
  //     t.classList.toggle('on', on);
  //     if (on) t.setAttribute('aria-current', 'page'); else t.removeAttribute('aria-current');
  //   }
  //   for (const s of document.querySelectorAll('[data-panel]')) s.classList.toggle('hide', s.dataset.panel !== name);
  // };
  // if (tabs.length) {
  //   for (const t of tabs) t.addEventListener('click', e => { e.preventDefault(); showSalesPanel(t.dataset.tab); });
  //   showSalesPanel(location.hash === '#sec-month' ? 'month' : 'entry');
  // }

  // Day picker: the phone-only Report / Open For Editing switch and the older-days drawer.
  for (const panel of document.querySelectorAll('[data-day-panel]')) {
    const viewButtons = [...panel.querySelectorAll('[data-day-view]')];
    const setView = name => {
      panel.dataset.mobileView = name;
      for (const b of viewButtons) b.setAttribute('aria-selected', String(b.dataset.dayView === name));
    };
    for (const b of viewButtons) b.addEventListener('click', () => setView(b.dataset.dayView));

    // Coming back with the browser Back button should reopen on the report, not a stale view.
    window.addEventListener('pageshow', e => { if (e.persisted) setView('report'); });

    const olderBtn = panel.querySelector('[data-older-toggle]');
    const olderGrid = panel.querySelector('[data-older-grid]');
    if (olderBtn && olderGrid) {
      const olderLabel = olderBtn.querySelector('[data-older-label]');
      olderBtn.addEventListener('click', () => {
        const opening = olderGrid.hidden;
        olderGrid.hidden = !opening;
        olderBtn.setAttribute('aria-expanded', String(opening));
        if (olderLabel) olderLabel.textContent = opening ? (olderBtn.dataset.labelOpen || 'Hide older days') : (olderBtn.dataset.labelClosed || '');
      });
    }
  }

  // "Start ... report" / "Edit ... sales" opens the entry tab and takes the supervisor straight to the first field.
  for (const start of document.querySelectorAll('[data-start-entry]')) {
    start.addEventListener('click', e => {
      const form = document.getElementById('entryForm');
      if (!form) return;
      e.preventDefault();
      // showSalesPanel('entry'); // This Month / Sales Entry switch is commented out.
      const section = document.getElementById('sec-entry') || form;
      const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      section.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
      const first = form.querySelector('input[data-p]:not([disabled])');
      if (first) first.focus({ preventScroll: true });
    });
  }
})();

// Station switcher: search the supervisor's stations, pick one with the mouse, touch or keyboard.
// Without this script the <details> list of links still works.
(() => {
  const root = document.querySelector('[data-station-switch]');
  if (!root) return;
  const details = root.querySelector('details');
  const summary = details.querySelector('summary');
  const search = root.querySelector('[data-station-search]');
  const empty = root.querySelector('[data-station-empty]');
  const options = [...root.querySelectorAll('[role="option"]')];

  // The chosen station is kept for this tab only (sessionStorage), and only for this sign-in.
  const key = 'sales-station:' + (root.dataset.signin || '');
  const current = root.dataset.current;
  try {
    if (current) sessionStorage.setItem(key, current);
    else {
      const saved = sessionStorage.getItem(key);
      const match = saved && options.find(o => o.id === 'station-opt-' + saved);
      if (match) { window.location.replace(match.dataset.href); return; }
    }
  } catch (_) { /* storage blocked: the supervisor just picks again */ }

  search.hidden = false;
  summary.setAttribute('aria-haspopup', 'listbox');
  summary.setAttribute('aria-expanded', 'false');
  let active = -1;

  const visible = () => options.filter(o => !o.hidden);
  const setActive = i => {
    const list = visible();
    options.forEach(o => o.classList.remove('is-active'));
    active = list.length ? (i + list.length) % list.length : -1;
    if (active < 0) { search.removeAttribute('aria-activedescendant'); return; }
    const o = list[active];
    o.classList.add('is-active');
    search.setAttribute('aria-activedescendant', o.id);
    o.scrollIntoView({ block: 'nearest' });
  };
  const filter = () => {
    const q = search.value.trim().toLowerCase();
    options.forEach(o => { o.hidden = q !== '' && !o.dataset.search.includes(q); });
    empty.hidden = visible().length > 0;
    setActive(0);
  };
  const close = () => { details.open = false; summary.focus(); };

  details.addEventListener('toggle', () => {
    summary.setAttribute('aria-expanded', String(details.open));
    if (!details.open) return;
    search.value = '';
    filter();
    const current = visible().findIndex(o => o.getAttribute('aria-selected') === 'true');
    setActive(Math.max(current, 0));
    search.focus();
  });
  search.addEventListener('input', filter);
  search.addEventListener('keydown', e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Home') { e.preventDefault(); setActive(0); }
    else if (e.key === 'End') { e.preventDefault(); setActive(visible().length - 1); }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const o = visible()[active];
      if (o) window.location.href = o.dataset.href;
    } else if (e.key === 'Escape') { e.preventDefault(); close(); }
  });
  root.addEventListener('keydown', e => { if (e.key === 'Escape' && details.open) { e.preventDefault(); close(); } });
  document.addEventListener('click', e => { if (details.open && !root.contains(e.target)) details.open = false; });
  options.forEach((o, i) => o.addEventListener('mousemove', () => setActive(visible().indexOf(o))));
})();
