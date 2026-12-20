/* ==========================================================================
   THE ATELIER — Plug-and-Play Bento Canvas Engine & Live Widgets (08b-view-studio-canvas.js)
   - 12-column Bento Canvas with Sticky Customize Studio Bar, Undo/Redo, Tidy Grid, Presets Popover & JSON
   - Whole-Header Pointer Magnetic Drag-to-Reorder + FLIP Animation + Edge Auto-Scroll + Catalog Drag-to-Place
   - Selected Widget Focus + Studio Keyboard Power-Keys ([ / ], Shift+[ / ], Alt+Arrows, ⌘D, Delete)
   - Anchored Quick-Size Popover + Double-Click Snap + Live 12-Col Numbered Blueprint Ruler
   - Non-Blocking Slide-Over Live Widget Inspector Drawer (instant live preview + Revert / Done)
   - Inline Double-Click Title Rename + Rich Right-Click Widget Context Menu + Note|Task Append Toggle
   - Custom User Dashboard Tabs CRUD + All 16 Live Vault-Integrated Widgets
   - Zero innerHTML · Mobile-safe · Calm by Default, Deep on Demand
   ========================================================================== */

const AT_CANVAS_TAB_ICONS = [
  "layout-bento",
  "compass",
  "target",
  "book",
  "script",
  "calendar",
  "sun-horizon",
  "history",
  "schedule-plan",
  "link-2",
  "layers",
  "memo",
  "bookmark",
  "image",
  "server",
  "home",
];

const AT_CANVAS_CATALOG_CATEGORIES = [
  { id: "all", label: "All" },
  { id: "planning", label: "Planning" },
  { id: "focus", label: "Focus" },
  { id: "capture", label: "Capture" },
  { id: "creative", label: "Creative" },
  { id: "library", label: "Library" },
  { id: "knowledge", label: "Knowledge" },
  { id: "system", label: "System" },
  { id: "layout", label: "Layout" },
];

const AT_QUICK_WIDTH_STOPS = [
  { cols: 4, label: "⅓", sub: "4" },
  { cols: 6, label: "½", sub: "6" },
  { cols: 8, label: "⅔", sub: "8" },
  { cols: 9, label: "¾", sub: "9" },
  { cols: 12, label: "Full", sub: "12" },
];

function buildAtelierPresetThumbSvg(widgets = []) {
  const ns = typeof AT_SVG_NS === "string" ? AT_SVG_NS : "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("xmlns", ns);
  svg.setAttribute("viewBox", "0 0 44 30");
  svg.setAttribute("width", "44");
  svg.setAttribute("height", "30");
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");

  const list = Array.isArray(widgets) ? widgets : [];
  const rows = [];
  let curRow = [];
  let curSum = 0;
  for (const w of list) {
    const span = Math.max(3, Math.min(12, Math.round(Number(w?.colSpan) || 12)));
    if (curRow.length > 0 && curSum + span > 12) {
      rows.push(curRow);
      curRow = [];
      curSum = 0;
    }
    curRow.push({ span, type: w?.type || "" });
    curSum += span;
    if (rows.length >= 4) break;
  }
  if (curRow.length > 0 && rows.length < 4) rows.push(curRow);

  const visibleRows = rows.slice(0, 4);
  if (visibleRows.length === 0) {
    const emptyRect = document.createElementNS(ns, "rect");
    emptyRect.setAttribute("x", "2");
    emptyRect.setAttribute("y", "2");
    emptyRect.setAttribute("width", "40");
    emptyRect.setAttribute("height", "26");
    emptyRect.setAttribute("rx", "3");
    emptyRect.setAttribute("fill", "none");
    emptyRect.setAttribute("stroke", "currentColor");
    emptyRect.setAttribute("stroke-opacity", "0.35");
    emptyRect.setAttribute("stroke-dasharray", "3 2");
    svg.appendChild(emptyRect);
    return svg;
  }

  const pad = 2;
  const gap = 2;
  const innerW = 44 - pad * 2;
  const innerH = 30 - pad * 2;
  const rowH = Math.max(4, (innerH - gap * (visibleRows.length - 1)) / visibleRows.length);

  visibleRows.forEach((row, rIdx) => {
    const y = pad + rIdx * (rowH + gap);
    let xCol = 0;
    row.forEach((cell, cIdx) => {
      const colW = (cell.span / 12) * innerW;
      const x = pad + (xCol / 12) * innerW + (cIdx > 0 ? gap * 0.5 : 0);
      const w = Math.max(3, colW - (row.length > 1 ? gap * 0.5 : 0));
      const rect = document.createElementNS(ns, "rect");
      rect.setAttribute("x", x.toFixed(1));
      rect.setAttribute("y", y.toFixed(1));
      rect.setAttribute("width", w.toFixed(1));
      rect.setAttribute("height", Math.max(3, rowH).toFixed(1));
      rect.setAttribute("rx", "1.6");
      const isHighlight = cell.type === "hero" || cell.type === "focus-timer" || (rIdx === 0 && cIdx === 0);
      rect.setAttribute("fill", isHighlight ? "var(--at-accent, #d9844e)" : "currentColor");
      rect.setAttribute("fill-opacity", isHighlight ? "0.78" : "0.24");
      svg.appendChild(rect);
      xCol += cell.span;
    });
  });

  return svg;
}

function clampPopoverPosition(el, anchorRect, opts = {}) {
  if (!el || !anchorRect) return;
  const margin = Number(opts.margin) || 12;
  const gap = Number(opts.gap) || 6;
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 800;
  el.style.position = "fixed";
  el.style.left = "0px";
  el.style.top = "0px";
  el.style.visibility = "hidden";
  const rect = el.getBoundingClientRect();
  const w = rect.width || Number(opts.fallbackWidth) || 260;
  const h = rect.height || Number(opts.fallbackHeight) || 220;

  let left = opts.alignRight ? anchorRect.right - w : anchorRect.left;
  if (left + w > vw - margin) left = vw - margin - w;
  if (left < margin) left = margin;

  let top = anchorRect.bottom + gap;
  if (top + h > vh - margin) {
    const aboveTop = anchorRect.top - h - gap;
    top = aboveTop >= margin ? aboveTop : Math.max(margin, vh - margin - h);
  }
  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(top)}px`;
  el.style.visibility = "visible";
}

function renderAtelierWidgetConfigFields(grid, { app, view, widget, def, draft, data, onPatch }) {
  const emit = (patch, opts = {}) => {
    if (typeof onPatch === "function") onPatch(patch, opts);
  };

  const addToggleField = (label, checked, onChange, full = false) => {
    const field = grid.createDiv({ cls: `at-widget-cfg-field${full ? " is-full" : ""}` });
    const row = field.createEl("label", { cls: "at-widget-cfg-toggle" });
    row.createSpan({ text: label });
    const cb = row.createEl("input", { type: "checkbox" });
    cb.checked = Boolean(checked);
    cb.addEventListener("change", () => onChange(cb.checked));
    return cb;
  };

  const addRangeField = (label, min, max, value, fieldKey, onChange) => {
    const field = grid.createDiv({ cls: "at-widget-cfg-field" });
    const head = field.createDiv({ cls: "at-top-actions", attr: { style: "justify-content:space-between;" } });
    head.createSpan({ cls: "at-widget-cfg-label", text: label });
    const valBadge = head.createSpan({ cls: "at-widget-badge", text: String(value) });
    const inp = field.createEl("input", {
      type: "range",
      attr: { min: String(min), max: String(max), value: String(value), "data-field": fieldKey },
    });
    inp.value = String(value);
    inp.addEventListener("input", () => {
      const n = Number(inp.value) || min;
      valBadge.setText(String(n));
      onChange(n);
    });
    return inp;
  };

  const addPillField = (label, options, currentVal, onChange, full = false) => {
    const field = grid.createDiv({ cls: `at-widget-cfg-field${full ? " is-full" : ""}` });
    field.createSpan({ cls: "at-widget-cfg-label", text: label });
    const wrap = field.createDiv({ cls: "at-widget-span-pills" });
    const btns = [];
    for (const [val, txt] of options) {
      const active = String(currentVal) === String(val);
      const b = wrap.createEl("button", {
        cls: active ? "is-active" : "",
        text: txt,
        attr: { type: "button", "aria-pressed": active ? "true" : "false" },
      });
      btns.push([val, b]);
      b.addEventListener("click", () => {
        onChange(val);
        for (const [v, el] of btns) {
          const isAct = String(v) === String(val);
          el.classList.toggle("is-active", isAct);
          el.setAttribute("aria-pressed", isAct ? "true" : "false");
        }
      });
    }
  };

  const addSelectField = (label, options, currentVal, onChange, full = false) => {
    const field = grid.createDiv({ cls: `at-widget-cfg-field${full ? " is-full" : ""}` });
    field.createSpan({ cls: "at-widget-cfg-label", text: label });
    const sel = field.createEl("select");
    for (const [val, txt] of options) {
      const opt = sel.createEl("option", { value: String(val), text: String(txt) });
      if (String(currentVal) === String(val)) opt.selected = true;
    }
    sel.addEventListener("change", () => onChange(sel.value));
    return sel;
  };

  // 1. Custom Title
  const titleField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
  titleField.createSpan({ cls: "at-widget-cfg-label", text: "Custom Title" });
  const titleInp = titleField.createEl("input", {
    type: "text",
    placeholder: def.label,
    attr: { "data-field": "title", maxlength: "80" },
  });
  titleInp.value = draft.title;
  titleInp.addEventListener("input", () => {
    draft.title = titleInp.value;
    emit({ title: draft.title }, { debounce: true });
  });

  // 2. Width (Column Span Pills)
  const minCol = Math.max(3, Number(def.minColSpan) || 3);
  const maxCol = Math.min(12, Number(def.maxColSpan) || 12);
  const baseCols = [3, 4, 5, 6, 7, 8, 9, 12].filter((c) => c >= minCol && c <= maxCol);
  if (!baseCols.includes(draft.colSpan) && draft.colSpan >= minCol && draft.colSpan <= maxCol) {
    baseCols.push(draft.colSpan);
    baseCols.sort((a, b) => a - b);
  }
  const resolveSizeClassForDraft = () => {
    if (typeof CORE.resolveWidgetSizeClass === "function") {
      return CORE.resolveWidgetSizeClass(draft.colSpan, draft.rowSpan, 0);
    }
    if (draft.rowSpan <= 1) return draft.colSpan <= 4 ? "micro" : "strip";
    if (draft.rowSpan >= 3) return draft.colSpan <= 5 ? "tall" : draft.colSpan === 6 ? "square" : "stage";
    return draft.colSpan <= 6 ? "square" : "stage";
  };
  const SIZE_MODE_LABELS = { micro: "Micro", strip: "Strip", square: "Square", tall: "Tall", stage: "Stage" };
  let sizeModePill = null;
  const syncSizeModePill = () => {
    if (!sizeModePill) return;
    const sc = resolveSizeClassForDraft();
    sizeModePill.setText(SIZE_MODE_LABELS[sc] || "Square");
    sizeModePill.setAttribute("data-size-class", sc);
  };

  const widthField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
  widthField.createSpan({ cls: "at-widget-cfg-label", text: "Width (12-Column Grid)" });
  const widthPills = widthField.createDiv({ cls: "at-widget-span-pills" });
  const widthBtns = [];
  for (const c of baseCols) {
    const b = widthPills.createEl("button", {
      cls: draft.colSpan === c ? "is-active" : "",
      text: `${c}/12`,
      attr: { type: "button", "data-col-option": String(c), "aria-pressed": draft.colSpan === c ? "true" : "false" },
    });
    widthBtns.push([c, b]);
    b.addEventListener("click", () => {
      draft.colSpan = c;
      for (const [val, el] of widthBtns) {
        el.classList.toggle("is-active", val === c);
        el.setAttribute("aria-pressed", val === c ? "true" : "false");
      }
      syncSizeModePill();
      emit({ colSpan: c });
    });
  }

  // 3. Height (Row Span Pills) + Live Adaptive Size Mode Readout
  const minRow = Math.max(1, Number(def.minRowSpan) || 1);
  const maxRow = Math.min(6, Number(def.maxRowSpan) || 5);
  if (maxRow > minRow) {
    const heightField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
    const heightHead = heightField.createDiv({ cls: "at-widget-cfg-label-row" });
    heightHead.createSpan({ cls: "at-widget-cfg-label", text: "Height (Rows)" });
    sizeModePill = heightHead.createSpan({
      cls: "at-inspector-size-mode-pill",
      attr: { "data-inspector-size-mode": "true", title: "Adaptive layout mode for this size" },
    });
    syncSizeModePill();
    const heightPills = heightField.createDiv({ cls: "at-widget-span-pills" });
    const rowBtns = [];
    for (let r = minRow; r <= maxRow; r++) {
      const b = heightPills.createEl("button", {
        cls: draft.rowSpan === r ? "is-active" : "",
        text: `${r}r`,
        attr: { type: "button", "data-row-option": String(r), "aria-pressed": draft.rowSpan === r ? "true" : "false" },
      });
      rowBtns.push([r, b]);
      b.addEventListener("click", () => {
        draft.rowSpan = r;
        for (const [val, el] of rowBtns) {
          el.classList.toggle("is-active", val === r);
          el.setAttribute("aria-pressed", val === r ? "true" : "false");
        }
        syncSizeModePill();
        emit({ rowSpan: r });
      });
    }
  }

  // 4. Density
  const densField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
  densField.createSpan({ cls: "at-widget-cfg-label", text: "Density" });
  const densPills = densField.createDiv({ cls: "at-widget-span-pills" });
  const densBtns = [];
  for (const [dv, dl] of [
    ["compact", "Compact"],
    ["cozy", "Cozy"],
    ["expanded", "Expanded"],
  ]) {
    const b = densPills.createEl("button", {
      cls: draft.density === dv ? "is-active" : "",
      text: dl,
      attr: { type: "button", "data-density-option": dv, "aria-pressed": draft.density === dv ? "true" : "false" },
    });
    densBtns.push([dv, b]);
    b.addEventListener("click", () => {
      draft.density = dv;
      for (const [val, el] of densBtns) {
        el.classList.toggle("is-active", val === dv);
        el.setAttribute("aria-pressed", val === dv ? "true" : "false");
      }
      emit({ density: dv });
    });
  }

  // 5. Widget-Specific Deep Controls
  const cfg = draft.config;
  const type = widget.type;
  const s = view.plugin?.settings || {};

  if (type === "day-arc") {
    addToggleField("Show hour ticks", cfg.showTicks !== false, (v) => {
      cfg.showTicks = v;
      emit({ config: { showTicks: v } });
    }, true);
    addToggleField("Show upcoming blocks (2r)", cfg.showUpcoming !== false, (v) => {
      cfg.showUpcoming = v;
      emit({ config: { showUpcoming: v } });
    }, true);
  } else if (type === "tasks") {
    const scopeField = grid.createDiv({ cls: "at-widget-cfg-field" });
    scopeField.createSpan({ cls: "at-widget-cfg-label", text: "Task Scope" });
    const scopeSel = scopeField.createEl("select", { attr: { "data-field": "scope" } });
    for (const [v, l] of [
      ["today", "Today & Due"],
      ["all", "All Open"],
      ["overdue", "Overdue Only"],
      ["high", "High Priority"],
      ["list", "Specific List"],
    ]) {
      const opt = scopeSel.createEl("option", { value: v, text: l });
      if ((cfg.scope || "today") === v) opt.selected = true;
    }

    const listField = grid.createDiv({ cls: "at-widget-cfg-field" });
    listField.createSpan({ cls: "at-widget-cfg-label", text: "Task List" });
    const listSel = listField.createEl("select", { attr: { "data-field": "listName" } });
    listSel.createEl("option", { value: "", text: "Any List" });
    const listNames = new Set([
      ...(Array.isArray(data.planifyLists) ? data.planifyLists : []),
      ...(Array.isArray(data.nativeTaskLists) ? data.nativeTaskLists : []),
      ...(Array.isArray(data.openTasks) ? data.openTasks.map((t) => t.listName || t.source).filter(Boolean) : []),
    ]);
    for (const ln of Array.from(listNames).sort((a, b) => a.localeCompare(b))) {
      const opt = listSel.createEl("option", { value: ln, text: ln });
      if (String(cfg.listName || "") === ln) opt.selected = true;
    }
    listSel.disabled = (cfg.scope || "today") !== "list";
    scopeSel.addEventListener("change", () => {
      cfg.scope = scopeSel.value;
      listSel.disabled = cfg.scope !== "list";
      emit({ config: { scope: cfg.scope } });
    });
    listSel.addEventListener("change", () => {
      cfg.listName = listSel.value;
      emit({ config: { listName: cfg.listName } });
    });

    const tagField = grid.createDiv({ cls: "at-widget-cfg-field" });
    tagField.createSpan({ cls: "at-widget-cfg-label", text: "Tag Filter" });
    const tagInp = tagField.createEl("input", {
      type: "text",
      placeholder: "e.g. deepwork",
      attr: { "data-field": "tagFilter" },
    });
    tagInp.value = String(cfg.tagFilter || "");
    tagInp.addEventListener("input", () => {
      cfg.tagFilter = tagInp.value.trim().replace(/^#/, "");
      emit({ config: { tagFilter: cfg.tagFilter } }, { debounce: true });
    });

    addRangeField("Max Items", 3, 15, Number(cfg.maxItems) || 6, "maxItems", (n) => {
      cfg.maxItems = n;
      emit({ config: { maxItems: n } });
    });
    addToggleField("Show inline Quick-Add", cfg.showInlineAdd !== false, (v) => {
      cfg.showInlineAdd = v;
      emit({ config: { showInlineAdd: v } });
    }, true);
    addToggleField("Show Today's schedule strip", cfg.showScheduleStrip !== false, (v) => {
      cfg.showScheduleStrip = v;
      emit({ config: { showScheduleStrip: v } });
    }, true);
  } else if (type === "content-pipeline") {
    const chField = grid.createDiv({ cls: "at-widget-cfg-field" });
    chField.createSpan({ cls: "at-widget-cfg-label", text: "Channel Filter" });
    const chSel = chField.createEl("select", { attr: { "data-field": "channel" } });
    chSel.createEl("option", { value: "all", text: "All Channels" });
    const channels = Array.isArray(s.channels) && s.channels.length > 0 ? s.channels : DEFAULT_CHANNELS;
    for (const ch of channels) {
      const opt = chSel.createEl("option", { value: ch.id, text: ch.name });
      if (String(cfg.channel || "all") === String(ch.id)) opt.selected = true;
    }
    chSel.addEventListener("change", () => {
      cfg.channel = chSel.value;
      emit({ config: { channel: cfg.channel } });
    });

    const stField = grid.createDiv({ cls: "at-widget-cfg-field" });
    stField.createSpan({ cls: "at-widget-cfg-label", text: "Stage Filter" });
    const stSel = stField.createEl("select", { attr: { "data-field": "status" } });
    for (const [v, l] of [
      ["all", "All Active Stages"],
      ["idea", "Idea"],
      ["script", "Scripting"],
      ["ready-to-shoot", "Ready to Shoot"],
      ["ongoing", "In Production"],
      ["published", "Published"],
    ]) {
      const opt = stSel.createEl("option", { value: v, text: l });
      if (String(cfg.status || "all") === v) opt.selected = true;
    }
    stSel.addEventListener("change", () => {
      cfg.status = stSel.value;
      emit({ config: { status: cfg.status } });
    });

    addRangeField("Max Story Cards", 2, 8, Number(cfg.maxItems) || 4, "maxItems", (n) => {
      cfg.maxItems = n;
      emit({ config: { maxItems: n } });
    });
    addToggleField("Show channel filter strip", cfg.showChannels !== false, (v) => {
      cfg.showChannels = v;
      emit({ config: { showChannels: v } });
    }, true);
  } else if (type === "schedule") {
    addPillField(
      "Date Range",
      [
        ["today", "Today"],
        ["tomorrow", "Tomorrow"],
        ["3days", "Next 3 Days"],
      ],
      cfg.range || "today",
      (v) => {
        cfg.range = v;
        emit({ config: { range: v } });
      },
      true
    );
    addRangeField("Max Timeline Rows", 3, 16, Number(cfg.maxItems) || 8, "maxItems", (n) => {
      cfg.maxItems = n;
      emit({ config: { maxItems: n } });
    });
    addToggleField("Show calendar events", cfg.showEvents !== false, (v) => {
      cfg.showEvents = v;
      emit({ config: { showEvents: v } });
    }, true);
    addToggleField("Show timed tasks", cfg.showTasks !== false, (v) => {
      cfg.showTasks = v;
      emit({ config: { showTasks: v } });
    }, true);
  } else if (type === "focus-timer") {
    const preField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
    preField.createSpan({ cls: "at-widget-cfg-label", text: "Duration Presets (Minutes)" });
    const preInp = preField.createEl("input", {
      type: "text",
      placeholder: "15, 25, 45, 50",
      attr: { "data-field": "presets" },
    });
    const presetsArr = Array.isArray(cfg.presets) && cfg.presets.length > 0 ? cfg.presets : [15, 25, 45, 50];
    preInp.value = presetsArr.join(", ");
    preInp.addEventListener("input", () => {
      const parsed = preInp.value
        .split(/[,\s]+/)
        .map((x) => Math.round(Number(x)))
        .filter((n) => Number.isFinite(n) && n >= 1 && n <= 180);
      if (parsed.length > 0) {
        cfg.presets = Array.from(new Set(parsed)).slice(0, 6);
        emit({ config: { presets: cfg.presets } }, { debounce: true });
      }
    });
  } else if (type === "note-embed") {
    const noteField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
    noteField.createSpan({ cls: "at-widget-cfg-label", text: "Vault Markdown Note" });
    const mdFiles = (app.vault.getMarkdownFiles?.() || [])
      .slice()
      .sort((a, b) => (b.stat?.mtime || 0) - (a.stat?.mtime || 0));

    const searchInp = noteField.createEl("input", {
      type: "search",
      placeholder: "Search vault notes by name or path…",
      attr: { "data-field": "note-search" },
    });
    searchInp.value = String(cfg.path || "");

    const sel = noteField.createEl("select", { attr: { "data-field": "path", size: "5", style: "height:auto;padding:4px;" } });
    const populateOptions = (q) => {
      sel.empty();
      const needle = String(q || "").trim().toLowerCase();
      const matches = needle
        ? mdFiles.filter((f) => f.path.toLowerCase().includes(needle) || f.basename.toLowerCase().includes(needle))
        : mdFiles;
      const capped = matches.slice(0, 60);
      if (capped.length === 0) {
        sel.createEl("option", { value: "", text: "No matching notes" });
        return;
      }
      for (const f of capped) {
        const opt = sel.createEl("option", { value: f.path, text: `${f.basename} — ${f.path}` });
        if (f.path === cfg.path) opt.selected = true;
      }
    };
    populateOptions("");
    searchInp.addEventListener("input", () => {
      populateOptions(searchInp.value);
      const trimmed = searchInp.value.trim();
      if (trimmed && app.vault.getAbstractFileByPath(trimmed)) {
        cfg.path = trimmed;
        emit({ config: { path: cfg.path } }, { debounce: true });
      }
    });
    sel.addEventListener("change", () => {
      if (sel.value) {
        cfg.path = sel.value;
        searchInp.value = sel.value;
        emit({ config: { path: cfg.path } });
      }
    });

    addRangeField("Max Preview Lines", 6, 40, Number(cfg.maxLines) || 18, "maxLines", (n) => {
      cfg.maxLines = n;
      emit({ config: { maxLines: n } });
    });
    addToggleField("Show inline Quick Append", cfg.showQuickAppend !== false, (v) => {
      cfg.showQuickAppend = v;
      emit({ config: { showQuickAppend: v } });
    }, true);
  } else if (type === "bookmarks") {
    const colField = grid.createDiv({ cls: "at-widget-cfg-field" });
    colField.createSpan({ cls: "at-widget-cfg-label", text: "Collection Filter" });
    const colSel = colField.createEl("select", { attr: { "data-field": "collection" } });
    colSel.createEl("option", { value: "all", text: "All Collections" });
    const colNames = new Set();
    for (const bm of data.bookmarks || []) {
      if (bm.category) colNames.add(String(bm.category));
      for (const ch of bm.channels || []) colNames.add(String(ch));
    }
    for (const k of Object.keys(s.bookmarkCollections || {})) colNames.add(k);
    for (const k of Object.keys(s.bookmarkChannels || {})) colNames.add(k);
    for (const cn of Array.from(colNames).sort((a, b) => a.localeCompare(b))) {
      const opt = colSel.createEl("option", { value: cn, text: cn });
      if (String(cfg.collection || "all") === cn) opt.selected = true;
    }
    colSel.addEventListener("change", () => {
      cfg.collection = colSel.value;
      emit({ config: { collection: cfg.collection } });
    });

    addRangeField("Max Bookmarks", 3, 12, Number(cfg.maxItems) || 6, "maxItems", (n) => {
      cfg.maxItems = n;
      emit({ config: { maxItems: n } });
    });
  } else if (type === "gallery-pinboard") {
    const bField = grid.createDiv({ cls: "at-widget-cfg-field" });
    bField.createSpan({ cls: "at-widget-cfg-label", text: "Board Filter" });
    const bSel = bField.createEl("select", { attr: { "data-field": "board" } });
    bSel.createEl("option", { value: "all", text: "All Media" });
    for (const bn of Object.keys(s.galleryBoards || {}).sort((a, b) => a.localeCompare(b))) {
      const opt = bSel.createEl("option", { value: bn, text: bn });
      if (String(cfg.board || "all") === bn) opt.selected = true;
    }
    bSel.addEventListener("change", () => {
      cfg.board = bSel.value;
      emit({ config: { board: cfg.board } });
    });

    addPillField(
      "Columns",
      [
        [2, "2 Cols"],
        [3, "3 Cols"],
        [4, "4 Cols"],
      ],
      Number(cfg.columns) || 3,
      (v) => {
        cfg.columns = Number(v) || 3;
        emit({ config: { columns: cfg.columns } });
      }
    );
    addRangeField("Max Tiles", 3, 12, Number(cfg.maxItems) || 6, "maxItems", (n) => {
      cfg.maxItems = n;
      emit({ config: { maxItems: n } });
    });
    addToggleField("Favorites only", Boolean(cfg.favoritesOnly), (v) => {
      cfg.favoritesOnly = v;
      emit({ config: { favoritesOnly: v } });
    }, true);
  } else if (type === "books-reading") {
    addPillField(
      "Shelf Mode",
      [
        ["reading", "Continue Reading"],
        ["recent", "Recently Opened"],
        ["pinned", "Pinned"],
      ],
      cfg.mode || "reading",
      (v) => {
        cfg.mode = v;
        emit({ config: { mode: v } });
      },
      true
    );
    addPillField(
      "Book Count",
      [
        [false, "Auto (Fit Card)"],
        [true, "Fixed Limit"],
      ],
      Boolean(cfg.maxItemsLocked),
      (v) => {
        cfg.maxItemsLocked = Boolean(v);
        emit({ config: { maxItemsLocked: Boolean(v) } });
      },
      true
    );
    addRangeField("Max Books (when Fixed)", 2, 18, Number(cfg.maxItems) || 6, "maxItems", (n) => {
      cfg.maxItems = n;
      cfg.maxItemsLocked = true;
      emit({ config: { maxItems: n, maxItemsLocked: true } });
    });
    addToggleField("Show Highlights link", cfg.showHighlightsLink !== false, (v) => {
      cfg.showHighlightsLink = v;
      emit({ config: { showHighlightsLink: v } });
    }, true);
  } else if (type === "projects") {
    addPillField(
      "Projects Filter",
      [
        ["active", "Active"],
        ["all", "All"],
      ],
      cfg.filter || "active",
      (v) => {
        cfg.filter = v;
        emit({ config: { filter: v } });
      }
    );
    addRangeField("Max Projects", 2, 12, Number(cfg.maxItems) || 6, "maxItems", (n) => {
      cfg.maxItems = n;
      emit({ config: { maxItems: n } });
    });
  } else if (type === "quick-jot") {
    const rawDailyStyle = String(s.dailyLogHomeStyle || "classic").trim().toLowerCase();
    const curDailyStyle = rawDailyStyle === "editorial" ? "editorial" : "classic";
    addPillField(
      "Card Style",
      [
        ["classic", "Classic"],
        ["editorial", "Editorial"],
      ],
      curDailyStyle,
      async (v) => {
        const nextStyle = v === "editorial" ? "editorial" : "classic";
        if (view?.plugin?.settings) {
          view.plugin.settings.dailyLogHomeStyle = nextStyle;
          await view.plugin.saveSettings?.();
          view.plugin.playSound?.("click");
          view.contentEl?.querySelectorAll?.('.at-bento-widget[data-widget-type="quick-jot"]')?.forEach?.((el) => {
            el.setAttribute("data-daily-log-style", nextStyle);
          });
          view.render?.({ preserveScroll: true });
        }
      },
      true
    );
    addToggleField("Show 14-day Daily Rhythm", cfg.showRhythm !== false, (v) => {
      cfg.showRhythm = v;
      emit({ config: { showRhythm: v } });
    }, true);
    addToggleField("Show Quick Jot composer", cfg.showComposer !== false, (v) => {
      cfg.showComposer = v;
      emit({ config: { showComposer: v } });
    }, true);
    addRangeField("Recent Jots Shown", 0, 8, cfg.showRecentCount !== undefined ? Number(cfg.showRecentCount) : 3, "showRecentCount", (n) => {
      cfg.showRecentCount = n;
      emit({ config: { showRecentCount: n } });
    });
  } else if (type === "habits") {
    const rawHStyle = String(s.habitsStyle || "matrix").trim().toLowerCase();
    const curHStyle = rawHStyle === "grid" ? "matrix" : rawHStyle === "list" ? "checklist" : ["matrix", "rings", "checklist"].includes(rawHStyle) ? rawHStyle : "matrix";
    addPillField(
      "Display Style",
      [
        ["matrix", "Grid"],
        ["rings", "Rings"],
        ["checklist", "List"],
      ],
      curHStyle,
      async (v) => {
        if (view?.plugin?.settings) {
          view.plugin.settings.habitsStyle = v;
          await view.plugin.saveSettings?.();
          view.plugin.playSound?.("click");
          view.render?.({ preserveScroll: true });
        }
      },
      true
    );
    addToggleField("Show 7-day dot strip", cfg.showWeekStrip !== false, (v) => {
      cfg.showWeekStrip = v;
      emit({ config: { showWeekStrip: v } });
    }, true);
    addToggleField("Hide completed today", Boolean(cfg.hideCompleted), (v) => {
      cfg.hideCompleted = v;
      emit({ config: { hideCompleted: v } });
    }, true);
    addSelectField(
      "Time of Day",
      [
        ["all", "All"],
        ["morning", "Morning"],
        ["afternoon", "Afternoon"],
        ["evening", "Evening"],
        ["anytime", "Anytime"],
      ],
      cfg.timeFilter || "all",
      (v) => {
        cfg.timeFilter = v;
        emit({ config: { timeFilter: v } });
      }
    );
  } else if (type === "hero") {
    const triStateVal = (v) => (v === true ? true : v === false ? false : "inherit");
    const curHeroLayout = !cfg.layout || cfg.layout === "inherit" ? "" : String(cfg.layout).toLowerCase();
    addPillField(
      "Hero Layout",
      [
        ["", "Inherit"],
        ["editorial", "Editorial"],
        ["split", "Split"],
        ["minimal", "Minimal"],
        ["focus", "Focus"],
      ],
      curHeroLayout,
      (v) => {
        cfg.layout = v;
        emit({ config: { layout: v } });
      },
      true
    );
    addPillField(
      "Clock in Hero",
      [
        ["inherit", "Inherit"],
        [true, "On"],
        [false, "Off"],
      ],
      triStateVal(cfg.showClock),
      (v) => {
        cfg.showClock = v;
        emit({ config: { showClock: v } });
      },
      true
    );
    addPillField(
      "Weather in Hero",
      [
        ["inherit", "Inherit"],
        [true, "On"],
        [false, "Off"],
      ],
      triStateVal(cfg.showWeather),
      (v) => {
        cfg.showWeather = v;
        emit({ config: { showWeather: v } });
      },
      true
    );
    addPillField(
      "Banner Photo",
      [
        ["inherit", "Inherit"],
        [true, "On"],
        [false, "Off"],
      ],
      triStateVal(cfg.showPhoto),
      (v) => {
        cfg.showPhoto = v;
        emit({ config: { showPhoto: v } });
      },
      true
    );
    const validCoverModes = new Set(["single", "every-visit", "interval", "time-of-day", "weather"]);
    const rawCoverMode = String(s.heroCoverMode || "single").trim().toLowerCase();
    const curCoverMode = validCoverModes.has(rawCoverMode) ? rawCoverMode : "single";
    addPillField(
      "Cover Mode",
      [
        ["single", "Single"],
        ["every-visit", "Every Visit"],
        ["interval", "Schedule"],
        ["time-of-day", "Time of Day"],
        ["weather", "Weather"],
      ],
      curCoverMode,
      async (v) => {
        s.heroCoverMode = validCoverModes.has(v) ? v : "single";
        if (view) view._heroManualOffset = 0;
        await view?.plugin?.saveSettings?.();
        view?.plugin?.playSound?.("click");
        emit({ config: {} });
        view?.render?.({ preserveScroll: true });
      },
      true
    );
    const coverCfgLinkRow = grid.createDiv({ cls: "at-widget-cfg-field is-full at-hero-cover-cfg-link-row" });
    const coverCfgLinkBtn = coverCfgLinkRow.createEl("button", {
      cls: "at-hero-cover-cfg-link-btn",
      attr: {
        type: "button",
        "data-action": "hero-open-cover-settings",
        title: "Open Appearance → Greeting & Identity cover settings",
      },
    });
    if (typeof setAtButtonContent === "function") {
      setAtButtonContent(coverCfgLinkBtn, "sliders-horizontal", "Configure cover pool & slots in Settings", { size: 12 });
    } else {
      coverCfgLinkBtn.setText("Configure cover pool & slots in Settings");
    }
    coverCfgLinkBtn.addEventListener("click", () => {
      const targetPlugin = view?.plugin;
      const targetApp = app || view?.app;
      if (targetPlugin?._settingTab) targetPlugin._settingTab._activeCategory = "appearance";
      targetApp?.setting?.open?.();
      targetApp?.setting?.openTabById?.(targetPlugin?.manifest?.id || "atelier-home");
    });
    addPillField(
      "Clock Format",
      [
        ["auto", "Auto"],
        ["12h", "12h"],
        ["24h", "24h"],
      ],
      String(s.clockFormat || "auto").toLowerCase(),
      async (v) => {
        s.clockFormat = ["auto", "12h", "24h"].includes(v) ? v : "auto";
        await view?.plugin?.saveSettings?.();
        view?.plugin?.playSound?.("click");
        emit({ config: {} });
        view?.render?.({ preserveScroll: true });
      },
      true
    );
    const validHeights = new Set(["auto", "compact", "editorial", "cinema"]);
    const rawHeightVal = String(cfg.heightStyle || "").trim().toLowerCase();
    const curCustomH = Number(cfg.customHeight || s.heroCoverCustomHeight || 0);
    const curHeightVal = curCustomH >= 52 ? "" : validHeights.has(rawHeightVal) ? rawHeightVal : "";
    addPillField(
      curCustomH >= 52 ? `Banner Height (Custom ${Math.round(curCustomH)}px — drag bottom edge)` : "Banner Height",
      [
        ["", "Inherit"],
        ["auto", "Auto"],
        ["compact", "Compact"],
        ["editorial", "Editorial"],
        ["cinema", "Cinema"],
      ],
      curHeightVal,
      async (v) => {
        cfg.heightStyle = v;
        cfg.customHeight = 0;
        if (s) s.heroCoverCustomHeight = 0;
        await view?.plugin?.saveSettings?.();
        emit({ config: { heightStyle: v, customHeight: 0 } });
      },
      true
    );

    const clampCoverY = (val, fb = 50) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fb;
    };
    const settingsPosMode = String(s.heroCoverPosition || "center").trim().toLowerCase();
    const inheritedPosY =
      settingsPosMode === "top"
        ? 0
        : settingsPosMode === "bottom"
        ? 100
        : settingsPosMode === "custom"
        ? clampCoverY(s.heroCoverPositionY, 50)
        : 50;
    const rawCfgPos = String(cfg.coverPosition || "").trim().toLowerCase();
    const initPosY =
      rawCfgPos === "top"
        ? 0
        : rawCfgPos === "center"
        ? 50
        : rawCfgPos === "bottom"
        ? 100
        : rawCfgPos === "custom"
        ? clampCoverY(cfg.coverPositionY, inheritedPosY)
        : cfg.coverPositionY !== undefined && cfg.coverPositionY !== null && cfg.coverPositionY !== ""
        ? clampCoverY(cfg.coverPositionY, inheritedPosY)
        : inheritedPosY;

    const framingField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
    const framingHead = framingField.createDiv({ cls: "at-widget-cfg-label-row" });
    framingHead.createSpan({ cls: "at-widget-cfg-label", text: "Cover Framing" });
    const focalBadge = framingHead.createSpan({ cls: "at-widget-badge", text: `${initPosY}%` });
    const framingPills = framingField.createDiv({ cls: "at-widget-span-pills" });
    const framingBtns = [];
    const framingSlider = framingField.createEl("input", {
      type: "range",
      attr: {
        min: "0",
        max: "100",
        step: "1",
        value: String(initPosY),
        "data-field": "coverPositionY",
        "aria-label": "Hero cover vertical focal point",
      },
    });
    framingSlider.value = String(initPosY);

    const syncFramingPills = (mode) => {
      for (const [val, el] of framingBtns) {
        const isAct = String(val) === String(mode);
        el.classList.toggle("is-active", isAct);
        el.setAttribute("aria-pressed", isAct ? "true" : "false");
      }
    };

    const curCoverPosPill = ["top", "center", "bottom"].includes(rawCfgPos) ? rawCfgPos : rawCfgPos === "custom" ? "custom" : "";
    for (const [val, txt] of [
      ["", "Inherit"],
      ["top", "Top"],
      ["center", "Center"],
      ["bottom", "Bottom"],
    ]) {
      const active = curCoverPosPill === val;
      const b = framingPills.createEl("button", {
        cls: active ? "is-active" : "",
        text: txt,
        attr: { type: "button", "aria-pressed": active ? "true" : "false", "data-cover-pos-option": val || "inherit" },
      });
      framingBtns.push([val, b]);
      b.addEventListener("click", () => {
        cfg.coverPosition = val;
        if (!val) {
          cfg.coverPositionY = null;
          framingSlider.value = String(inheritedPosY);
          focalBadge.setText(`${inheritedPosY}%`);
        } else {
          const nextY = val === "top" ? 0 : val === "bottom" ? 100 : 50;
          cfg.coverPositionY = nextY;
          framingSlider.value = String(nextY);
          focalBadge.setText(`${nextY}%`);
        }
        syncFramingPills(val);
        emit({ config: { coverPosition: cfg.coverPosition, coverPositionY: cfg.coverPositionY } });
      });
    }

    framingSlider.addEventListener("input", () => {
      const nextY = clampCoverY(framingSlider.value, 50);
      const nextMode = nextY === 0 ? "top" : nextY === 50 ? "center" : nextY === 100 ? "bottom" : "custom";
      cfg.coverPosition = nextMode;
      cfg.coverPositionY = nextY;
      focalBadge.setText(`${nextY}%`);
      syncFramingPills(nextMode);
      emit({ config: { coverPosition: nextMode, coverPositionY: nextY } }, { debounce: true });
    });

    const validScrims = new Set(["adaptive", "soft", "deep", "clear"]);
    const rawScrimVal = String(cfg.coverScrim || "").trim().toLowerCase();
    addPillField(
      "Contrast Veil",
      [
        ["", "Inherit"],
        ["adaptive", "Adaptive"],
        ["soft", "Soft"],
        ["deep", "Deep"],
        ["clear", "Clear"],
      ],
      validScrims.has(rawScrimVal) ? rawScrimVal : "",
      (v) => {
        cfg.coverScrim = v;
        emit({ config: { coverScrim: v } });
      },
      true
    );

    addPillField(
      "Adapt to Light Theme",
      [
        ["inherit", "Inherit"],
        [true, "On"],
        [false, "Off"],
      ],
      triStateVal(cfg.coverThemeAdapt),
      (v) => {
        cfg.coverThemeAdapt = v;
        emit({ config: { coverThemeAdapt: v } });
      },
      true
    );

    addToggleField("Show Quote / Echo", cfg.showQuote !== false, (v) => {
      cfg.showQuote = v;
      emit({ config: { showQuote: v } });
    }, true);
    addToggleField("Show Action Dock", cfg.showDock !== false, (v) => {
      cfg.showDock = v;
      emit({ config: { showDock: v } });
    }, true);
    addToggleField("Show Daily Wins Pill", cfg.showWinsPill !== false, (v) => {
      cfg.showWinsPill = v;
      emit({ config: { showWinsPill: v } });
    }, true);
  } else if (type === "smart-brief") {
    addPillField(
      "Display Mode",
      [
        ["both", "Both Cards"],
        ["next-up", "Next Up Only"],
        ["companion", "Companion Only"],
      ],
      cfg.mode || "both",
      (v) => {
        cfg.mode = v;
        emit({ config: { mode: v } });
      },
      true
    );
    addPillField(
      "Style",
      [
        ["split", "Split"],
        ["minimal", "Minimal"],
      ],
      cfg.style || "split",
      (v) => {
        cfg.style = v;
        emit({ config: { style: v } });
      },
      true
    );
  } else if (type === "areas") {
    addRangeField("Max Area Pills", 4, 16, Number(cfg.maxItems) || 8, "maxItems", (n) => {
      cfg.maxItems = n;
      emit({ config: { maxItems: n } });
    });
    addToggleField("Show Resources & System links", cfg.showSystemLinks !== false, (v) => {
      cfg.showSystemLinks = v;
      emit({ config: { showSystemLinks: v } });
    }, true);
  } else if (type === "daily-momentum") {
    addToggleField("Show North Star goal switcher", cfg.showGoalPicker !== false, (v) => {
      cfg.showGoalPicker = v;
      emit({ config: { showGoalPicker: v } });
    }, true);
    addToggleField("Show Today's Intention banner", cfg.showIntention !== false, (v) => {
      cfg.showIntention = v;
      emit({ config: { showIntention: v } });
    }, true);
  } else if (type === "homelab-vitals") {
    addToggleField("Show service health badges", cfg.showServices !== false, (v) => {
      cfg.showServices = v;
      emit({ config: { showServices: v } });
    }, true);
  } else if (type === "email-triage") {
    addPillField(
      "Filter",
      [
        { id: "all", label: "All" },
        { id: "action", label: "Action" },
        { id: "unread", label: "Unread" },
      ],
      String(cfg.filter || "all"),
      (v) => {
        cfg.filter = v;
        emit({ config: { filter: v } });
      }
    );
    addStepperField("Max emails", Number(cfg.maxItems) || 5, 3, 10, (v) => {
      cfg.maxItems = v;
      emit({ config: { maxItems: v } });
    });
  } else if (type === "recent-pinned") {
    addPillField(
      "Style",
      [
        ["list", "List"],
        ["cards", "Cards"],
        ["compact", "Compact"],
      ],
      cfg.style || "list",
      (v) => {
        cfg.style = v;
        emit({ config: { style: v } });
      },
      true
    );
    addToggleField("Show pinned bar", cfg.showPinned !== false, (v) => {
      cfg.showPinned = v;
      emit({ config: { showPinned: v } });
    }, true);
    addToggleField("Show recent notes", cfg.showRecent !== false, (v) => {
      cfg.showRecent = v;
      emit({ config: { showRecent: v } });
    }, true);
    addRangeField("Max recent notes", 3, 12, Number(cfg.maxRecent) || 6, "maxRecent", (n) => {
      cfg.maxRecent = n;
      emit({ config: { maxRecent: n } });
    });
    addToggleField("Show snippets", cfg.showSnippets !== false, (v) => {
      cfg.showSnippets = v;
      emit({ config: { showSnippets: v } });
    });
    addToggleField("Show covers", cfg.showCovers !== false, (v) => {
      cfg.showCovers = v;
      emit({ config: { showCovers: v } });
    });
  } else if (type === "resurface") {
    addPillField(
      "Style",
      [
        ["editorial", "Editorial"],
        ["minimal", "Minimal"],
      ],
      cfg.style || "editorial",
      (v) => {
        cfg.style = v;
        emit({ config: { style: v } });
      },
      true
    );
    addPillField(
      "Default view",
      [
        ["random", "Random"],
        ["stubs", "Stubs"],
      ],
      cfg.mode || "random",
      (v) => {
        cfg.mode = v;
        emit({ config: { mode: v } });
      },
      true
    );
  } else if (type === "clock") {
    const s = view?.plugin?.settings || {};
    addPillField(
      "Face",
      [
        ["editorial", "Editorial"],
        ["analog", "Analog"],
        ["minimal", "Minimal"],
      ],
      cfg.style || s.clockStyle || "editorial",
      (v) => {
        cfg.style = v;
        emit({ config: { style: v } });
      },
      true
    );
    addPillField(
      "Format",
      [
        ["auto", "Auto"],
        ["12h", "12h"],
        ["24h", "24h"],
      ],
      cfg.format || "auto",
      (v) => {
        cfg.format = v;
        emit({ config: { format: v } });
      },
      true
    );
    addToggleField("Show seconds", Boolean(cfg.showSeconds), (v) => {
      cfg.showSeconds = v;
      emit({ config: { showSeconds: v } });
    });
    addToggleField("Show date", cfg.showDate !== false, (v) => {
      cfg.showDate = v;
      emit({ config: { showDate: v } });
    });
    const tzField = grid.createDiv({ cls: "at-widget-cfg-field" });
    tzField.createSpan({ cls: "at-widget-cfg-label", text: "Second Zone (IANA)" });
    const tzInp = tzField.createEl("input", {
      type: "text",
      placeholder: "e.g. Asia/Tokyo",
      attr: { "data-field": "secondZone" },
    });
    tzInp.value = String(cfg.secondZone || s.clockSecondZone || "");
    tzInp.addEventListener("input", () => {
      cfg.secondZone = tzInp.value.trim();
      emit({ config: { secondZone: cfg.secondZone } }, { debounce: true });
    });
    const lblField = grid.createDiv({ cls: "at-widget-cfg-field" });
    lblField.createSpan({ cls: "at-widget-cfg-label", text: "Zone Label" });
    const lblInp = lblField.createEl("input", {
      type: "text",
      placeholder: "Tokyo",
      attr: { "data-field": "secondLabel" },
    });
    lblInp.value = String(cfg.secondLabel || s.clockSecondLabel || "");
    lblInp.addEventListener("input", () => {
      cfg.secondLabel = lblInp.value.trim();
      emit({ config: { secondLabel: cfg.secondLabel } }, { debounce: true });
    });
  } else if (type === "weather") {
    const s = view?.plugin?.settings || {};
    addPillField(
      "Style",
      [
        ["editorial", "Editorial"],
        ["compact", "Compact"],
        ["atmospheric", "Atmospheric"],
      ],
      cfg.style || "editorial",
      (v) => {
        cfg.style = v;
        emit({ config: { style: v } });
      },
      true
    );
    const cityField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
    cityField.createSpan({ cls: "at-widget-cfg-label", text: "City" });
    const cityInp = cityField.createEl("input", {
      type: "text",
      placeholder: "e.g. Toronto, Tokyo, Paris",
      attr: { "data-field": "location" },
    });
    cityInp.value = String(cfg.location || s.weatherLocation || "");
    cityInp.addEventListener("input", () => {
      cfg.location = cityInp.value.trim();
      emit({ config: { location: cfg.location } }, { debounce: true });
    });
    addPillField(
      "Units",
      [
        ["auto", "Auto"],
        ["C", "°C"],
        ["F", "°F"],
      ],
      cfg.units || s.weatherUnits || "auto",
      (v) => {
        cfg.units = v;
        emit({ config: { units: v } });
      },
      true
    );
    addToggleField("Show high/low & feels like", cfg.showDetails !== false, (v) => {
      cfg.showDetails = v;
      emit({ config: { showDetails: v } });
    }, true);
  } else if (type === "spacer-divider") {
    const hField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
    hField.createSpan({ cls: "at-widget-cfg-label", text: "Section Heading" });
    const hInp = hField.createEl("input", { type: "text", placeholder: "Studio Zone", attr: { "data-field": "heading" } });
    hInp.value = String(cfg.heading || "");
    hInp.addEventListener("input", () => {
      cfg.heading = hInp.value;
      emit({ config: { heading: cfg.heading } }, { debounce: true });
    });

    const subField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
    subField.createSpan({ cls: "at-widget-cfg-label", text: "Subtitle (Optional)" });
    const subInp = subField.createEl("input", { type: "text", placeholder: "DEEP WORK", attr: { "data-field": "subtitle" } });
    subInp.value = String(cfg.subtitle || "");
    subInp.addEventListener("input", () => {
      cfg.subtitle = subInp.value;
      emit({ config: { subtitle: cfg.subtitle } }, { debounce: true });
    });

    addToggleField("Show editorial hairline rule", cfg.showRule !== false, (v) => {
      cfg.showRule = v;
      emit({ config: { showRule: v } });
    }, true);
  }

  // 6. Collapse toggle
  addToggleField("Start collapsed", draft.collapsed, (v) => {
    draft.collapsed = v;
    emit({ collapsed: v });
  }, true);

  return { titleInp };
}

class AtelierWidgetConfigModal extends Modal {
  constructor(app, view, widget, ctx, data) {
    super(app);
    this.view = view;
    this.widget = widget;
    this.ctx = ctx;
    this.data = data || {};
    const def = typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(widget.type) : null;
    this.def = def || {
      type: widget.type,
      label: widget.type,
      icon: "layout-bento",
      minColSpan: 3,
      maxColSpan: 12,
      minRowSpan: 1,
      maxRowSpan: 6,
      defaultColSpan: 6,
      defaultRowSpan: 2,
      defaultConfig: {},
    };
    this.draft = {
      title: String(widget.title || ""),
      colSpan: Number(widget.colSpan) || this.def.defaultColSpan || 6,
      rowSpan: Number(widget.rowSpan) || this.def.defaultRowSpan || 2,
      density: String(widget.density || "cozy"),
      collapsed: Boolean(widget.collapsed),
      config: Object.assign({}, this.def.defaultConfig || {}, widget.config || {}),
    };
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass("atelier-modal", "at-widget-config-modal");
    contentEl.empty();

    const head = contentEl.createDiv({ cls: "at-panel-head" });
    const titleWrap = head.createDiv({ cls: "at-top-actions", attr: { style: "gap:10px;" } });
    const icoBox = titleWrap.createSpan({ cls: "at-widget-cat-ico", attr: { style: "width:30px;height:30px;" } });
    mountAtIcon(icoBox, this.def.icon || "sliders", { size: 15, accent: true });
    titleWrap.createEl("h2", { text: `Configure ${this.def.label}` });

    const grid = contentEl.createDiv({ cls: "at-widget-cfg-grid" });
    const { titleInp } = renderAtelierWidgetConfigFields(grid, {
      app: this.app,
      view: this.view,
      widget: this.widget,
      def: this.def,
      draft: this.draft,
      data: this.data,
      onPatch: () => {},
    });

    const foot = contentEl.createDiv({
      cls: "at-top-actions",
      attr: { style: "justify-content:flex-end;gap:8px;padding-top:10px;border-top:1px solid var(--at-border);" },
    });
    const cancelBtn = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelBtn.addEventListener("click", () => this.close());
    const saveBtn = foot.createEl("button", {
      cls: "at-action-btn accent",
      text: "Save Changes",
      attr: { type: "button", "data-action": "save-widget-config" },
    });
    const commit = async () => {
      const nextLayout = CORE.updateCanvasWidgetConfig(this.ctx.layout, this.widget.id, {
        title: this.draft.title,
        colSpan: this.draft.colSpan,
        rowSpan: this.draft.rowSpan,
        density: this.draft.density,
        collapsed: this.draft.collapsed,
        config: this.draft.config,
      });
      this.close();
      await this.view._commitCanvasLayout(this.ctx, nextLayout, {
        undoLabel: `Updated ${this.draft.title || this.def.label}`,
      });
    };
    saveBtn.addEventListener("click", commit);
    titleInp?.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
      }
    });
  }
}

class AtelierCreateCustomTabModal extends Modal {
  constructor(app, view, existingTab = null) {
    super(app);
    this.view = view;
    this.existingTab = existingTab;
    this.tabName = existingTab ? String(existingTab.name || "") : "";
    this.tabIcon = existingTab ? String(existingTab.icon || "layout-bento") : "layout-bento";
    this.starterPreset = "blank";
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass("atelier-modal", "at-custom-tab-modal");
    contentEl.empty();

    const isEdit = Boolean(this.existingTab);
    contentEl.createEl("h2", { text: isEdit ? "Rename Dashboard Tab" : "New Custom Dashboard Tab" });

    const grid = contentEl.createDiv({ cls: "at-widget-cfg-grid" });

    const nameField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
    nameField.createSpan({ cls: "at-widget-cfg-label", text: "Tab Name" });
    const nameInp = nameField.createEl("input", {
      type: "text",
      placeholder: "e.g. Morning HQ, Creator Desk, Research…",
      attr: { "data-field": "tab-name", maxlength: "40" },
    });
    nameInp.value = this.tabName;
    nameInp.addEventListener("input", () => {
      this.tabName = nameInp.value;
    });

    const icoField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
    icoField.createSpan({ cls: "at-widget-cfg-label", text: "Icon" });
    const icoWrap = icoField.createDiv({ cls: "at-widget-span-pills" });
    const icoBtns = [];
    for (const ico of AT_CANVAS_TAB_ICONS) {
      const act = this.tabIcon === ico;
      const b = icoWrap.createEl("button", {
        cls: act ? "is-active" : "",
        attr: {
          type: "button",
          title: ico,
          "aria-label": ico,
          "data-tab-icon": ico,
          "aria-pressed": act ? "true" : "false",
          style: "min-width:34px;padding:0;display:inline-flex;align-items:center;justify-content:center;",
        },
      });
      mountAtIcon(b, ico, { size: 14 });
      icoBtns.push([ico, b]);
      b.addEventListener("click", () => {
        this.tabIcon = ico;
        for (const [k, el] of icoBtns) {
          el.classList.toggle("is-active", k === ico);
          el.setAttribute("aria-pressed", k === ico ? "true" : "false");
        }
      });
    }

    if (!isEdit) {
      const preField = grid.createDiv({ cls: "at-widget-cfg-field is-full" });
      preField.createSpan({ cls: "at-widget-cfg-label", text: "Starter Template" });
      const preSel = preField.createEl("select", { attr: { "data-field": "starter-preset" } });
      const savedPresets = Array.isArray(this.view.plugin?.settings?.savedLayoutPresets)
        ? this.view.plugin.settings.savedLayoutPresets
        : [];
      const presetChoices = [
        ["blank", "Blank Canvas — build from scratch"],
        ["capture-desk", "Capture Desk — quick jot, tasks, bookmarks & live note"],
        ["morning-focus", "Morning Focus — tasks, schedule, focus & momentum"],
        ["minimal-zen", "Minimal Zen — quiet header, focus timer, tasks & jot"],
        ["creator-hq", "Creator HQ — pipeline, pinboard, tasks & bookmarks"],
        ["deep-reader", "Deep Reader — reading shelf, live note & quick jot"],
        ["command-center", "Command Center — full operational cockpit"],
        ["clone-home", "Clone Current Home — copy your existing Home layout"],
        ...savedPresets.map((sp) => [`saved:${sp.id}`, `Saved Preset: ${sp.name}`]),
      ];
      for (const [val, lbl] of presetChoices) {
        const opt = preSel.createEl("option", { value: val, text: lbl });
        if (this.starterPreset === val) opt.selected = true;
      }
      preSel.addEventListener("change", () => {
        this.starterPreset = preSel.value || "blank";
      });
    }

    const foot = contentEl.createDiv({
      cls: "at-top-actions",
      attr: { style: "justify-content:space-between;gap:8px;padding-top:10px;border-top:1px solid var(--at-border);" },
    });
    const footLeft = foot.createDiv({ cls: "at-top-actions", attr: { style: "gap:6px;" } });
    if (!isEdit) {
      const importBtn = footLeft.createEl("button", {
        cls: "at-action-btn",
        attr: { type: "button", "data-action": "import-shared-page", title: "Create a custom page from a shared layout code or JSON" },
      });
      setAtButtonContent(importBtn, "upload", "Import Shared…", { size: 12 });
      importBtn.addEventListener("click", () => {
        this.close();
        this.view.openCanvasJsonModal("import");
      });
    }
    const footRight = foot.createDiv({ cls: "at-top-actions", attr: { style: "gap:8px;" } });
    const cancelBtn = footRight.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelBtn.addEventListener("click", () => this.close());

    const submitBtn = footRight.createEl("button", {
      cls: "at-action-btn accent",
      text: isEdit ? "Save Page" : "Create Page",
      attr: { type: "button", "data-action": "confirm-custom-tab" },
    });

    const commit = async () => {
      const cleanName = String(this.tabName || "").trim();
      if (!cleanName) {
        nameInp.focus();
        new Notice("Enter a name for your custom layout page.");
        return;
      }
      const s = this.view.plugin.settings;
      if (!Array.isArray(s.customCanvasTabs)) s.customCanvasTabs = [];
      if (isEdit) {
        s.customCanvasTabs = CORE.renameCustomCanvasTab(s.customCanvasTabs, this.existingTab.id, cleanName, this.tabIcon);
        await this.view.plugin.saveSettings();
        this.view.plugin.playSound?.("click");
        this.close();
        new Notice(`Renamed page to "${cleanName}"`);
        await this.view.render({ preserveScroll: true });
        return;
      }

      let layout;
      if (this.starterPreset === "clone-home") {
        const homeLayout = s.homeCanvasLayout || CORE.buildDefaultHomeCanvasLayout(s);
        layout = CORE.normalizeCanvasLayout(homeLayout, { allowEmpty: true, settings: s });
      } else if (String(this.starterPreset || "").startsWith("saved:")) {
        const sid = String(this.starterPreset).slice(6);
        const hit = (s.savedLayoutPresets || []).find((p) => p && p.id === sid);
        layout = hit?.layout
          ? CORE.normalizeCanvasLayout(hit.layout, { allowEmpty: true, settings: s })
          : CORE.buildPresetCanvasLayout("blank", s);
      } else {
        layout = CORE.buildPresetCanvasLayout(this.starterPreset, s);
      }

      const res = CORE.createCustomCanvasTab(s.customCanvasTabs, {
        name: cleanName,
        icon: this.tabIcon,
        layout,
        settings: s,
      });
      s.customCanvasTabs = res.tabs;
      await this.view.plugin.saveSettings();
      this.view.plugin.playSound?.("click");
      this.view.activeTab = res.tab.id;
      if (this.starterPreset === "blank") {
        this.view.canvasEditMode = true;
      }
      this.view.invalidateCache?.(false);
      this.close();
      new Notice(`Created "${res.tab.name}" dashboard`);
      await this.view.render({ preserveScroll: false });
    };

    submitBtn.addEventListener("click", commit);
    nameInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
      }
    });
    setTimeout(() => nameInp.focus(), 20);
  }
}

class AtelierSavePresetModal extends Modal {
  constructor(app, view, layout) {
    super(app);
    this.view = view;
    this.layout = layout;
    this.presetName = "";
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass("atelier-modal", "at-widget-config-modal");
    contentEl.empty();

    contentEl.createEl("h2", { text: "Save Layout Preset" });
    const field = contentEl.createDiv({ cls: "at-widget-cfg-field is-full" });
    field.createSpan({ cls: "at-widget-cfg-label", text: "Preset Name" });
    const inp = field.createEl("input", {
      type: "text",
      placeholder: "e.g. Weekend Writing Studio",
      attr: { "data-field": "preset-name", maxlength: "50" },
    });
    inp.addEventListener("input", () => {
      this.presetName = inp.value;
    });

    const foot = contentEl.createDiv({
      cls: "at-top-actions",
      attr: { style: "justify-content:flex-end;gap:8px;padding-top:10px;border-top:1px solid var(--at-border);" },
    });
    const cancelBtn = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelBtn.addEventListener("click", () => this.close());
    const saveBtn = foot.createEl("button", {
      cls: "at-action-btn accent",
      text: "Save Preset",
      attr: { type: "button", "data-action": "confirm-save-preset" },
    });

    const commit = async () => {
      const clean = String(this.presetName || "").trim();
      if (!clean) {
        inp.focus();
        return;
      }
      const s = this.view.plugin.settings;
      if (!Array.isArray(s.savedLayoutPresets)) s.savedLayoutPresets = [];
      const cloned = CORE.normalizeCanvasLayout(this.layout, { allowEmpty: true, settings: s });
      s.savedLayoutPresets.push({
        id: `preset-${Date.now().toString(36)}`,
        name: clean,
        createdAt: new Date().toISOString(),
        layout: cloned,
      });
      await this.view.plugin.saveSettings();
      this.view.plugin.playSound?.("click");
      this.close();
      new Notice(`Saved preset "${clean}"`);
      await this.view.render({ preserveScroll: true });
    };

    saveBtn.addEventListener("click", commit);
    inp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
      }
    });
    setTimeout(() => inp.focus(), 20);
  }
}

class AtelierCanvasJsonModal extends Modal {
  constructor(app, view, mode = "export", ctx = null) {
    super(app);
    this.view = view;
    this.mode = mode === "import" ? "import" : "export";
    this.scope = "current";
    this.ctx = ctx || view._activeCanvasCtx || null;
  }

  _buildExportPayload() {
    const s = this.view.plugin.settings;
    const currentLayout =
      this.ctx?.layout ||
      (s.homeCanvasLayout ? CORE.normalizeCanvasLayout(s.homeCanvasLayout, { settings: s }) : CORE.buildDefaultHomeCanvasLayout(s));
    if (this.scope === "workspace") {
      return {
        layout: s.homeCanvasLayout || CORE.buildDefaultHomeCanvasLayout(s),
        customTabs: Array.isArray(s.customCanvasTabs) ? s.customCanvasTabs : [],
        presets: Array.isArray(s.savedLayoutPresets) ? s.savedLayoutPresets : [],
      };
    }
    const pageMeta = this.ctx?.customTab
      ? { name: this.ctx.customTab.name || "Custom Page", icon: this.ctx.customTab.icon || "layout-bento" }
      : { name: "Home Layout", icon: "home" };
    return { layout: currentLayout, pageMeta };
  }

  _buildExportText() {
    return CORE.serializeCanvasExport(this._buildExportPayload());
  }

  onOpen() {
    const { contentEl, modalEl } = this;
    modalEl.addClass("atelier-modal", "at-canvas-json-modal");
    contentEl.empty();

    const head = contentEl.createDiv({ cls: "at-panel-head" });
    head.createEl("h2", { text: "Share & Import Layout" });

    const modePills = head.createDiv({ cls: "at-widget-span-pills" });
    for (const [mv, ml] of [
      ["export", "Share / Export"],
      ["import", "Import"],
    ]) {
      const b = modePills.createEl("button", {
        cls: this.mode === mv ? "is-active" : "",
        text: ml,
        attr: { type: "button", "data-json-mode": mv, "aria-pressed": this.mode === mv ? "true" : "false" },
      });
      b.addEventListener("click", () => {
        this.mode = mv;
        this.onOpen();
      });
    }

    if (this.mode === "export") {
      const scopeRow = contentEl.createDiv({ cls: "at-widget-span-pills" });
      const curScopeLbl = this.ctx?.customTab?.name ? `Page: ${this.ctx.customTab.name}` : "Current Page";
      for (const [sv, sl] of [
        ["current", curScopeLbl],
        ["workspace", "Full Workspace Bundle"],
      ]) {
        const b = scopeRow.createEl("button", {
          cls: this.scope === sv ? "is-active" : "",
          text: sl,
          attr: { type: "button", "data-export-scope": sv, "aria-pressed": this.scope === sv ? "true" : "false" },
        });
        b.addEventListener("click", () => {
          this.scope = sv;
          this.onOpen();
        });
      }

      const jsonText = this._buildExportText();
      const shareCode =
        typeof CORE.encodeCanvasShareCode === "function" ? CORE.encodeCanvasShareCode(jsonText) : jsonText;
      const ta = contentEl.createEl("textarea", {
        cls: "at-canvas-json-textarea",
        attr: { readonly: "true", spellcheck: "false", "aria-label": "Exported layout JSON" },
      });
      ta.value = jsonText;

      const parsed = CORE.parseCanvasImport(jsonText);
      const statusEl = contentEl.createDiv({ cls: "at-canvas-json-status is-ok" });
      const wCount = parsed.layout?.widgets?.length || 0;
      const tCount = parsed.customTabs?.length || 0;
      const pCount = parsed.presets?.length || 0;
      statusEl.setText(
        `Valid ${CORE.CANVAS_EXPORT_SCHEMA} · ${wCount} widgets${tCount ? ` · ${tCount} custom pages` : ""}${pCount ? ` · ${pCount} presets` : ""}`
      );

      const foot = contentEl.createDiv({
        cls: "at-top-actions",
        attr: { style: "justify-content:flex-end;gap:8px;flex-wrap:wrap;" },
      });
      const dlBtn = foot.createEl("button", {
        cls: "at-action-btn",
        attr: { type: "button", "data-action": "download-canvas-json" },
      });
      setAtButtonContent(dlBtn, "download", "Download .json", { size: 12.5 });
      dlBtn.addEventListener("click", () => {
        try {
          const blob = new Blob([jsonText], { type: "application/json" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `atelier-layout-${window.moment().format("YYYY-MM-DD")}.json`;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          new Notice("Downloaded layout JSON");
        } catch (_) {
          new Notice("Could not download JSON file");
        }
      });

      const copyJsonBtn = foot.createEl("button", {
        cls: "at-action-btn",
        attr: { type: "button", "data-action": "copy-canvas-json" },
      });
      setAtButtonContent(copyJsonBtn, "copy", "Copy JSON", { size: 12.5 });
      copyJsonBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(jsonText);
          new Notice("Copied layout JSON to clipboard");
        } catch (_) {
          ta.select();
          document.execCommand?.("copy");
          new Notice("Copied layout JSON");
        }
      });

      const copyCodeBtn = foot.createEl("button", {
        cls: "at-action-btn accent",
        attr: { type: "button", "data-action": "copy-canvas-share-code", title: "Copy compact 1-line share code" },
      });
      setAtButtonContent(copyCodeBtn, "link-2", "Copy Share Code", { size: 12.5 });
      copyCodeBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(shareCode);
          new Notice("Copied share code — anyone can paste it into Import");
        } catch (_) {
          ta.value = shareCode;
          ta.select();
          document.execCommand?.("copy");
          ta.value = jsonText;
          new Notice("Copied share code");
        }
      });
    } else {
      const ta = contentEl.createEl("textarea", {
        cls: "at-canvas-json-textarea",
        attr: {
          placeholder: 'Paste an "ATELIER-LAYOUT-V1:…" Share Code or Atelier Layout JSON…',
          spellcheck: "false",
          "aria-label": "Import shared layout code or JSON",
          "data-field": "import-json",
        },
      });
      const statusEl = contentEl.createDiv({
        cls: "at-canvas-json-status",
        text: "Paste a Share Code, JSON, or load a .json file to validate.",
      });

      const foot = contentEl.createDiv({
        cls: "at-top-actions",
        attr: { style: "justify-content:space-between;gap:8px;flex-wrap:wrap;" },
      });

      const fileInp = foot.createEl("input", { type: "file", attr: { accept: ".json,application/json", style: "display:none;" } });
      const loadBtn = foot.createEl("button", { cls: "at-action-btn", attr: { type: "button" } });
      setAtButtonContent(loadBtn, "upload", "Load .json", { size: 12.5 });
      loadBtn.addEventListener("click", () => fileInp.click());

      const rightActs = foot.createDiv({ cls: "at-top-actions", attr: { style: "gap:8px;flex-wrap:wrap;" } });
      const cancelBtn = rightActs.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
      cancelBtn.addEventListener("click", () => this.close());
      const asPageBtn = rightActs.createEl("button", {
        cls: "at-action-btn",
        text: "Import as New Page",
        attr: { type: "button", disabled: "true", "data-action": "import-as-custom-page" },
      });
      const applyBtn = rightActs.createEl("button", {
        cls: "at-action-btn accent",
        text: "Apply to Current",
        attr: { type: "button", disabled: "true", "data-action": "apply-canvas-import" },
      });

      let latestParsed = null;
      const revalidate = () => {
        const raw = ta.value.trim();
        if (!raw) {
          latestParsed = null;
          statusEl.className = "at-canvas-json-status";
          statusEl.setText("Paste a Share Code, JSON, or load a .json file to validate.");
          applyBtn.disabled = true;
          asPageBtn.disabled = true;
          return;
        }
        const res = CORE.parseCanvasImport(raw);
        if (!res.ok) {
          latestParsed = null;
          statusEl.className = "at-canvas-json-status is-error";
          statusEl.setText(res.error || "Invalid layout.");
          applyBtn.disabled = true;
          asPageBtn.disabled = true;
          return;
        }
        latestParsed = res;
        const bits = [];
        if (res.pageMeta?.name) bits.push(`"${res.pageMeta.name}"`);
        if (res.layout) bits.push(`${res.layout.widgets.length} widgets`);
        if (res.customTabs.length > 0) bits.push(`${res.customTabs.length} custom pages`);
        if (res.presets.length > 0) bits.push(`${res.presets.length} presets`);
        if (res.strippedWidgets > 0) bits.push(`${res.strippedWidgets} unsupported skipped`);
        statusEl.className = "at-canvas-json-status is-ok";
        statusEl.setText(`Valid & sanitized: ${bits.join(" · ")}`);
        applyBtn.disabled = false;
        asPageBtn.disabled = !res.layout;
      };

      ta.addEventListener("input", revalidate);
      fileInp.addEventListener("change", async () => {
        const f = fileInp.files?.[0];
        if (!f) return;
        try {
          ta.value = await f.text();
          revalidate();
        } catch (_) {
          new Notice("Could not read JSON file");
        }
      });

      asPageBtn.addEventListener("click", async () => {
        if (!latestParsed || !latestParsed.ok || !latestParsed.layout) return;
        const s = this.view.plugin.settings;
        const prevTabs = Array.isArray(s.customCanvasTabs) ? JSON.parse(JSON.stringify(s.customCanvasTabs)) : [];
        const prevTabId = this.view.activeTab;
        const pageName = latestParsed.pageMeta?.name || "Shared Layout";
        const pageIcon = latestParsed.pageMeta?.icon || "layout-bento";
        const res = CORE.createCustomCanvasTab(s.customCanvasTabs || [], {
          name: pageName,
          icon: pageIcon,
          layout: latestParsed.layout,
          settings: s,
        });
        s.customCanvasTabs = res.tabs;
        this.view.activeTab = res.tab.id;
        await this.view.plugin.saveSettings();
        this.view.plugin.playSound?.("click");
        this.close();
        this.view.showUndoToast(`Imported page "${res.tab.name}"`, async () => {
          s.customCanvasTabs = prevTabs;
          this.view.activeTab = prevTabId;
          await this.view.plugin.saveSettings();
          await this.view.render({ preserveScroll: false });
        });
        await this.view.render({ preserveScroll: false });
      });

      applyBtn.addEventListener("click", async () => {
        if (!latestParsed || !latestParsed.ok) return;
        const s = this.view.plugin.settings;
        const prevHome = s.homeCanvasLayout ? JSON.parse(JSON.stringify(s.homeCanvasLayout)) : null;
        const prevTabs = Array.isArray(s.customCanvasTabs) ? JSON.parse(JSON.stringify(s.customCanvasTabs)) : [];
        const prevPresets = Array.isArray(s.savedLayoutPresets) ? JSON.parse(JSON.stringify(s.savedLayoutPresets)) : [];

        if (latestParsed.customTabs.length > 0) {
          const existingIds = new Set((s.customCanvasTabs || []).map((t) => t.id));
          const merged = Array.isArray(s.customCanvasTabs) ? s.customCanvasTabs.slice() : [];
          for (const ct of latestParsed.customTabs) {
            if (existingIds.has(ct.id)) {
              const idx = merged.findIndex((x) => x.id === ct.id);
              if (idx >= 0) merged[idx] = ct;
            } else {
              merged.push(ct);
            }
          }
          s.customCanvasTabs = merged;
        }
        if (latestParsed.presets.length > 0) {
          const existingPids = new Set((s.savedLayoutPresets || []).map((p) => p.id));
          const mergedP = Array.isArray(s.savedLayoutPresets) ? s.savedLayoutPresets.slice() : [];
          for (const pr of latestParsed.presets) {
            if (!existingPids.has(pr.id)) mergedP.push(pr);
          }
          s.savedLayoutPresets = mergedP;
        }

        if (latestParsed.layout && this.ctx && typeof this.ctx.onSaveLayout === "function") {
          await this.ctx.onSaveLayout(latestParsed.layout);
          const hist = this.view._getCanvasHistory(this.ctx.tabId, latestParsed.layout);
          hist.push(latestParsed.layout);
        } else if (latestParsed.layout) {
          s.homeCanvasLayout = latestParsed.layout;
        }

        await this.view.plugin.saveSettings();
        this.view.plugin.playSound?.("click");
        this.close();
        this.view.showUndoToast("Imported shared layout", async () => {
          s.homeCanvasLayout = prevHome;
          s.customCanvasTabs = prevTabs;
          s.savedLayoutPresets = prevPresets;
          await this.view.plugin.saveSettings();
          await this.view.render({ preserveScroll: true });
        });
        await this.view.render({ preserveScroll: true });
      });
      setTimeout(() => ta.focus(), 20);
    }
  }
}

(function registerStudioCanvasMethods() {
  class _StudioCanvasMethods {
    isCanvasTab(tabId) {
      const id = String(tabId || "");
      return id === "overview" || id.startsWith("canvas-");
    }

    _getCanvasHistory(tabId, initialLayout) {
      if (!this._canvasHistoryByTab) this._canvasHistoryByTab = new Map();
      const key = String(tabId || "overview");
      let hist = this._canvasHistoryByTab.get(key);
      if (!hist && typeof CORE.createCanvasHistory === "function") {
        hist = CORE.createCanvasHistory(initialLayout, 30);
        this._canvasHistoryByTab.set(key, hist);
      }
      return hist;
    }

    _closeCanvasOverlays() {
      if (typeof this._canvasOverlayCleanup === "function") {
        try {
          this._canvasOverlayCleanup();
        } catch (_) {}
        this._canvasOverlayCleanup = null;
      }
      if (this._activeCanvasOverlayEl) {
        try {
          this._activeCanvasOverlayEl.remove();
        } catch (_) {}
        this._activeCanvasOverlayEl = null;
      }
      const presetTrig = this.contentEl?.querySelector?.('[data-action="canvas-preset-trigger"]');
      if (presetTrig) presetTrig.setAttribute("aria-expanded", "false");
    }

    _syncCanvasDockState(rootEl = null) {
      const root = rootEl || this.contentEl?.closest?.(".atelier-studio-root") || this.contentEl;
      if (!root) return;
      const onCanvas = this.isCanvasTab(this.activeTab);
      let dockKind = "";
      if (onCanvas && this.canvasEditMode && this.canvasCatalogOpen) {
        dockKind = "catalog";
      } else if (onCanvas && this._inspectorWidgetId && this._inspectorDrawerEl?.isConnected) {
        dockKind = "inspector";
      }
      if (dockKind) {
        root.classList.add("is-canvas-dock-open");
        root.setAttribute("data-canvas-dock", dockKind);
      } else {
        root.classList.remove("is-canvas-dock-open");
        root.removeAttribute("data-canvas-dock");
      }
    }

    _closeWidgetInspector(opts = {}) {
      if (this._inspectorDebounceTimer) {
        clearTimeout(this._inspectorDebounceTimer);
        this._inspectorDebounceTimer = null;
      }
      if (typeof this._inspectorKeyCleanup === "function") {
        try {
          this._inspectorKeyCleanup();
        } catch (_) {}
        this._inspectorKeyCleanup = null;
      }
      if (this._inspectorDrawerEl) {
        try {
          this._inspectorDrawerEl.remove();
        } catch (_) {}
        this._inspectorDrawerEl = null;
      }
      this._inspectorWidgetId = "";
      this._inspectorRevertSnapshot = null;
      this._syncCanvasDockState();
      if (opts.reRender) {
        this.render({ preserveScroll: true });
      }
    }

    _cleanupCanvasToolbarChrome(rootEl = null) {
      if (typeof this._canvasBarCleanup === "function") {
        try {
          this._canvasBarCleanup();
        } catch (_) {}
        this._canvasBarCleanup = null;
      }
      const root =
        rootEl?.classList?.contains?.("atelier-studio-root")
          ? rootEl
          : rootEl?.closest?.(".atelier-studio-root") ||
            this.contentEl?.closest?.(".atelier-studio-root") ||
            this.contentEl;
      if (root) {
        root.classList.remove("is-canvas-editing", "is-customizing");
        root.style?.removeProperty?.("--at-canvas-bar-h");
        root.style?.removeProperty?.("--at-canvas-dock-top");
        root.style?.removeProperty?.("--at-canvas-view-top");
        this._expChromeH = 0;
        root.style?.removeProperty?.("--at-chrome-h");
      }
    }

    _bindCanvasToolbarChromeSync(bar, rootEl = null) {
      if (typeof this._canvasBarCleanup === "function") {
        try {
          this._canvasBarCleanup();
        } catch (_) {}
        this._canvasBarCleanup = null;
      }
      const root =
        rootEl?.classList?.contains?.("atelier-studio-root")
          ? rootEl
          : rootEl?.closest?.(".atelier-studio-root") ||
            this.contentEl?.closest?.(".atelier-studio-root") ||
            this.contentEl;
      if (!root || !bar) return;

      const sync = () => {
        if (!bar.isConnected || !root.isConnected || !this.canvasEditMode) return;
        const h = Math.max(40, Math.round(bar.offsetHeight || 52));
        const barRect = bar.getBoundingClientRect();
        const paneEl = root.closest?.(".view-content") || root;
        const paneRect = paneEl.getBoundingClientRect();
        const viewTop = Math.max(0, Math.round(paneRect.top || 0));
        const dockTop = Math.max(h, Math.round(barRect.bottom || viewTop + h));
        root.style.setProperty("--at-canvas-bar-h", `${h}px`);
        root.style.setProperty("--at-chrome-h", `${h}px`);
        root.style.setProperty("--at-canvas-dock-top", `${dockTop}px`);
        // Side sheets (catalog / inspector) run the full height of the view, flush with its top edge.
        root.style.setProperty("--at-canvas-view-top", `${viewTop}px`);
      };

      sync();
      const rafId = typeof requestAnimationFrame === "function" ? requestAnimationFrame(sync) : 0;
      let ro = null;
      if (typeof ResizeObserver === "function") {
        ro = new ResizeObserver(sync);
        ro.observe(bar);
        ro.observe(root);
      }
      const onResize = () => sync();
      if (typeof window !== "undefined") {
        window.addEventListener("resize", onResize, { passive: true });
      }
      const cleanup = () => {
        if (rafId && typeof cancelAnimationFrame === "function") cancelAnimationFrame(rafId);
        if (ro) {
          try {
            ro.disconnect();
          } catch (_) {}
          ro = null;
        }
        if (typeof window !== "undefined") {
          window.removeEventListener("resize", onResize);
        }
      };
      this._canvasBarCleanup = cleanup;
      if (typeof this._registerCleanup === "function") {
        this._registerCleanup(cleanup);
      }
    }

    toggleCanvasEditMode(forceState) {
      const next = typeof forceState === "boolean" ? forceState : !this.canvasEditMode;
      this.canvasEditMode = next;
      this._closeCanvasOverlays();
      const root = this.contentEl?.closest?.(".atelier-studio-root") || this.contentEl;
      if (!next) {
        this.canvasCatalogOpen = false;
        this._wasCanvasCatalogOpen = false;
        this._pendingCatalogInsertIndex = null;
        this._pendingCatalogColSpan = null;
        this._selectedWidgetId = "";
        this._closeWidgetInspector();
        this._cleanupCanvasToolbarChrome(root);
      } else if (root) {
        root.classList.add("is-customizing", "is-canvas-editing");
      }
      this._syncCanvasDockState();
      this.plugin.playSound?.("click");
      this.render({ preserveScroll: true });
    }

    _selectCanvasWidget(widgetId, rootEl = null) {
      const nextId = String(widgetId || "");
      this._selectedWidgetId = nextId;
      const scope = rootEl || this.contentEl;
      if (!scope) return;
      scope.querySelectorAll(".at-bento-widget").forEach((el) => {
        el.classList.toggle("is-selected", el.getAttribute("data-widget-id") === nextId);
      });
      this._syncCanvasStatusPill(scope);
    }

    _syncCanvasStatusPill(scopeEl = null) {
      const scope = scopeEl || this.contentEl;
      const pill = scope?.querySelector?.(".at-canvas-status-pill");
      const ctx = this._activeCanvasCtx;
      if (!pill || !ctx) return;
      const widgets = ctx.layout?.widgets || [];
      if (this._selectedWidgetId) {
        const w = widgets.find((x) => x.id === this._selectedWidgetId);
        if (w) {
          const def = typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(w.type) : null;
          const label = String(w.title || def?.label || w.type).slice(0, 22);
          const colNote = Number.isFinite(Number(w.colStart)) && Number(w.colStart) > 1 ? ` · C${w.colStart}` : "";
          pill.setText(`${label} · ${w.colSpan}/12 · ${w.rowSpan}r${colNote}`);
          return;
        }
      }
      pill.setText("Customize");
    }

    _handleSelectedWidgetKeyDown(e) {
      const tag = (e.target?.tagName || "").toUpperCase();
      const isEditable = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(e.target?.isContentEditable);

      // Escape dismisses popovers, context menus, or live inspector cleanly before closing catalog / edit mode
      if (e.key === "Escape") {
        if (this._activeCanvasOverlayEl) {
          e.preventDefault();
          e.stopPropagation();
          this._closeCanvasOverlays();
          return true;
        }
        if (this._inspectorWidgetId && this._inspectorDrawerEl) {
          e.preventDefault();
          e.stopPropagation();
          this._finishWidgetInspector(true);
          return true;
        }
        return false;
      }

      if (isEditable) return false;

      // "/" inside Widget Catalog Drawer focuses the catalog search input
      if (e.key === "/" && !e.metaKey && !e.ctrlKey && !e.altKey && this.canvasCatalogOpen) {
        const catSearch = this.contentEl?.querySelector?.(".at-widget-drawer-search");
        if (catSearch) {
          e.preventDefault();
          e.stopPropagation();
          catSearch.focus();
          return true;
        }
      }

      if (!this.canvasEditMode || !this.isCanvasTab(this.activeTab) || !this._activeCanvasCtx) return false;
      const ctx = this._activeCanvasCtx;
      const selId = this._selectedWidgetId;
      if (!selId) return false;
      const w = (ctx.layout?.widgets || []).find((x) => x.id === selId);
      if (!w) return false;
      const def = typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(w.type) : null;

      // [ / ] -> colSpan ±1; Shift+[ / Shift+] -> rowSpan ±1
      if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.code === "BracketLeft" || e.key === "[" || e.key === "{")) {
        e.preventDefault();
        e.stopPropagation();
        const patch = e.shiftKey ? { rowSpan: w.rowSpan - 1 } : { colSpan: w.colSpan - 1 };
        const nextLayout = CORE.resizeCanvasWidget(ctx.layout, w.id, patch);
        const after = nextLayout.widgets.find((x) => x.id === w.id);
        if (after && (after.colSpan !== w.colSpan || after.rowSpan !== w.rowSpan)) {
          this._commitCanvasLayout(ctx, nextLayout, { scrollToWidgetId: w.id });
        }
        return true;
      }

      if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.code === "BracketRight" || e.key === "]" || e.key === "}")) {
        e.preventDefault();
        e.stopPropagation();
        const patch = e.shiftKey ? { rowSpan: w.rowSpan + 1 } : { colSpan: w.colSpan + 1 };
        const nextLayout = CORE.resizeCanvasWidget(ctx.layout, w.id, patch);
        const after = nextLayout.widgets.find((x) => x.id === w.id);
        if (after && (after.colSpan !== w.colSpan || after.rowSpan !== w.rowSpan)) {
          this._commitCanvasLayout(ctx, nextLayout, { scrollToWidgetId: w.id });
        }
        return true;
      }

      // Alt + Arrows -> reorder selected widget
      if (e.altKey && !e.metaKey && !e.ctrlKey) {
        let delta = 0;
        if (e.key === "ArrowUp" || e.key === "ArrowLeft") delta = -1;
        else if (e.key === "ArrowDown" || e.key === "ArrowRight") delta = 1;
        if (delta) {
          e.preventDefault();
          e.stopPropagation();
          const nextLayout = CORE.moveCanvasWidgetByDelta(ctx.layout, w.id, delta);
          if (nextLayout.widgets.map((x) => x.id).join("|") !== ctx.layout.widgets.map((x) => x.id).join("|")) {
            this._commitCanvasLayout(ctx, nextLayout, { scrollToWidgetId: w.id, focusWidget: true });
          }
          return true;
        }
      }

      // Cmd/Ctrl + D -> duplicate selected widget (when allowMultiple)
      if ((e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "d") {
        e.preventDefault();
        e.stopPropagation();
        if (def?.allowMultiple) {
          const res = CORE.duplicateCanvasWidget(ctx.layout, w.id);
          if (res.widget) {
            this._selectedWidgetId = res.widget.id;
            this._commitCanvasLayout(ctx, res.layout, {
              undoLabel: `Duplicated ${w.title || def.label}`,
              scrollToWidgetId: res.widget.id,
              pulseWidgetId: res.widget.id,
              scrollBlock: "center",
            });
          }
        }
        return true;
      }

      // Backspace / Delete -> remove selected widget with Undo toast
      if (!e.metaKey && !e.ctrlKey && !e.altKey && (e.key === "Backspace" || e.key === "Delete")) {
        e.preventDefault();
        e.stopPropagation();
        const nextLayout = CORE.removeCanvasWidget(ctx.layout, w.id);
        this._selectedWidgetId = "";
        if (this._inspectorWidgetId === w.id) this._closeWidgetInspector();
        this._commitCanvasLayout(ctx, nextLayout, {
          undoLabel: `Removed ${w.title || def?.label || w.type}`,
        });
        return true;
      }

      return false;
    }

    async _commitCanvasLayout(ctx, nextLayout, opts = {}) {
      const s = this.plugin.settings;
      const prevTypes = new Set((ctx.layout?.widgets || []).map((w) => w.type));
      const normalized = CORE.normalizeCanvasLayout(nextLayout, { allowEmpty: true, settings: s });
      const hist = this._getCanvasHistory(ctx.tabId, ctx.layout);
      if (hist && !opts.skipHistory) {
        hist.push(normalized, opts.historyLabel || opts.undoLabel || "");
      }
      ctx.layout = normalized;
      if (typeof ctx.onSaveLayout === "function") {
        await ctx.onSaveLayout(normalized);
      }
      const needsFreshData =
        Boolean(opts.invalidateData) ||
        normalized.widgets.some(
          (w) =>
            (w.type === "gallery-pinboard" || w.type === "bookmarks" || w.type === "homelab-vitals" || w.type === "email-triage") &&
            !prevTypes.has(w.type)
        );
      if (needsFreshData) {
        this.invalidateCache?.(false);
      }
      this.plugin.playSound?.(opts.sound || "click");
      if (opts.undoLabel && typeof this.showUndoToast === "function") {
        this.showUndoToast(opts.undoLabel, async () => {
          await this.undoCanvasLayout();
        });
      }
      if (!opts.skipRender) {
        await this.render({ preserveScroll: opts.preserveScroll !== false });
      }
      const targetId = opts.pulseWidgetId || opts.scrollToWidgetId;
      if (targetId) {
        setTimeout(() => {
          const el = this.contentEl?.querySelector?.(
            `.at-bento-widget[data-widget-id="${CSS.escape(targetId)}"]`
          );
          if (!el) return;
          const reduced = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
          if (opts.scrollToWidgetId) {
            el.scrollIntoView({
              behavior: reduced ? "auto" : "smooth",
              block: opts.scrollBlock || (opts.pulseWidgetId ? "center" : "nearest"),
            });
          }
          if (opts.pulseWidgetId) {
            el.classList.remove("is-just-added");
            void el.offsetWidth;
            el.classList.add("is-just-added");
            setTimeout(() => {
              if (el.isConnected) el.classList.remove("is-just-added");
            }, 1250);
          }
          if (opts.focusWidget) el.focus?.();
        }, 45);
      }
      return normalized;
    }

    _refreshLiveWidgetTile(widgetId, ctx) {
      const w = (ctx.layout?.widgets || []).find((x) => x.id === widgetId);
      if (!w) return;
      const tile = this.contentEl?.querySelector?.(`.at-bento-widget[data-widget-id="${CSS.escape(widgetId)}"]`);
      if (!tile) return;
      const def = typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(w.type) : null;

      tile.style.setProperty("--at-col-span", String(w.colSpan));
      tile.style.setProperty("--at-row-span", String(w.rowSpan));
      tile.setAttribute("data-col-span", String(w.colSpan));
      tile.setAttribute("data-row-span", String(w.rowSpan));
      const normColStart =
        typeof CORE.normalizeWidgetColStart === "function"
          ? CORE.normalizeWidgetColStart(w.colStart, w.colSpan)
          : Number.isFinite(Number(w.colStart)) && Number(w.colStart) >= 1 && w.colSpan < 12
          ? Math.min(13 - w.colSpan, Math.round(Number(w.colStart)))
          : null;
      if (normColStart !== null) {
        tile.setAttribute("data-col-start", String(normColStart));
        tile.style.setProperty("--at-col-start", String(normColStart));
      } else {
        tile.removeAttribute("data-col-start");
        tile.style.removeProperty("--at-col-start");
      }
      const sizeClass = this._resolveWidgetSizeClass(w.colSpan, w.rowSpan, tile.clientWidth || 0);
      tile.setAttribute("data-size-class", sizeClass);
      tile.classList.remove("density-compact", "density-cozy", "density-expanded");
      tile.classList.add(`density-${w.density || "cozy"}`);
      tile.classList.toggle("is-collapsed", Boolean(w.collapsed));
      if (w.type === "quick-jot") {
        const rawStyle = String(w.config?.style || "rail").trim().toLowerCase();
        const logStyle = ["rail", "quiet", "notebook", "classic"].includes(rawStyle) ? rawStyle : "rail";
        tile.setAttribute("data-log-style", logStyle);
      } else if (w.type === "smart-brief") {
        const rawBrief = String(w.config?.style || "split").trim().toLowerCase();
        tile.setAttribute("data-brief-style", rawBrief === "minimal" ? "minimal" : "split");
      } else if (w.type === "weather") {
        const rawWx = String(w.config?.style || "editorial").trim().toLowerCase();
        tile.setAttribute("data-wx-style", ["editorial", "compact", "atmospheric"].includes(rawWx) ? rawWx : "editorial");
      }

      const chromeTitle = tile.querySelector(".at-widget-chrome-title");
      if (chromeTitle) chromeTitle.textContent = w.title || def?.label || w.type;
      const badge = tile.querySelector(".at-widget-badge");
      if (badge) badge.textContent = `${w.colSpan}/12 × ${w.rowSpan}r`;
      const hud = tile.querySelector(".at-widget-resize-hud");
      if (hud) hud.textContent = `${w.colSpan}/12 × ${w.rowSpan}r · ${this._formatSizeClassLabel(sizeClass)}`;
      tile.querySelectorAll(".at-widget-qw-pill[data-quick-col]").forEach((pillEl) => {
        const col = Number(pillEl.getAttribute("data-quick-col")) || 0;
        const active = col === w.colSpan;
        pillEl.classList.toggle("is-active", active);
        pillEl.setAttribute("aria-pressed", active ? "true" : "false");
      });
      tile.querySelectorAll(".at-widget-qw-pill[data-quick-row]").forEach((pillEl) => {
        const row = Number(pillEl.getAttribute("data-quick-row")) || 0;
        const active = row === w.rowSpan;
        pillEl.classList.toggle("is-active", active);
        pillEl.setAttribute("aria-pressed", active ? "true" : "false");
      });
      if (w.type === "hero") {
        const s = this.plugin?.settings || {};
        const validHeroLayouts = new Set(["editorial", "split", "minimal", "focus"]);
        const cfgL = String(w.config?.layout || "").trim().toLowerCase();
        const setL = String(s.heroLayout || "editorial").trim().toLowerCase();
        const activeHeroL = validHeroLayouts.has(cfgL) ? cfgL : validHeroLayouts.has(setL) ? setL : "editorial";
        tile.querySelectorAll(".at-widget-hero-layouts button[data-hero-layout]").forEach((pillEl) => {
          const mode = pillEl.getAttribute("data-hero-layout") || "";
          const active = mode === activeHeroL;
          pillEl.classList.toggle("is-active", active);
          pillEl.setAttribute("aria-pressed", active ? "true" : "false");
        });
        const effHero = {
          clock: w.config?.showClock === true ? true : w.config?.showClock === false ? false : Boolean(s.heroShowClock),
          weather: w.config?.showWeather === true ? true : w.config?.showWeather === false ? false : Boolean(s.heroShowWeather),
          photo: w.config?.showPhoto === true ? true : w.config?.showPhoto === false ? false : s.heroShowPhoto !== false,
        };
        tile.querySelectorAll(".at-widget-hero-toggles button[data-hero-toggle]").forEach((btnEl) => {
          const key = btnEl.getAttribute("data-hero-toggle") || "";
          const active = Boolean(effHero[key]);
          btnEl.classList.toggle("is-active", active);
          btnEl.setAttribute("aria-pressed", active ? "true" : "false");
        });
      }

      const body = tile.querySelector(":scope > .at-widget-body");
      if (body) {
        body.classList.remove("at-spread", "single");
        body.empty();
        this._renderCanvasWidgetBody(body, this._cachedData || {}, w, ctx, sizeClass);
      }
      this._syncCanvasStatusPill();
    }

    _canvasLayoutSig(layout) {
      const ws = Array.isArray(layout?.widgets) ? layout.widgets : [];
      return ws
        .map((w) => `${w.id}:${w.type}:${w.colSpan}x${w.rowSpan}:${w.colStart || ""}`)
        .join("|");
    }

    _writeCanvasLayoutForTab(tabId, nextLayout) {
      const s = this.plugin?.settings;
      if (!s || !nextLayout) return;
      const tid = String(tabId || "overview");
      const cloned = JSON.parse(JSON.stringify(nextLayout));
      if (tid === "overview") {
        s.homeCanvasLayout = cloned;
      } else if (tid.startsWith("canvas-")) {
        const tabs = Array.isArray(s.customCanvasTabs) ? s.customCanvasTabs : [];
        const target = tabs.find((t) => t && t.id === tid);
        if (target) target.layout = cloned;
      }
      if (this._activeCanvasCtx && this._activeCanvasCtx.tabId === tid) {
        this._activeCanvasCtx.layout = cloned;
      }
    }

    _readCanvasLayoutForTab(tabId) {
      const s = this.plugin?.settings;
      if (!s) return null;
      const tid = String(tabId || "overview");
      if (tid === "overview") {
        return s.homeCanvasLayout
          ? CORE.normalizeCanvasLayout(s.homeCanvasLayout, { allowEmpty: true, settings: s })
          : CORE.buildDefaultHomeCanvasLayout(s);
      }
      const tabs = Array.isArray(s.customCanvasTabs) ? s.customCanvasTabs : [];
      const target = tabs.find((t) => t && t.id === tid);
      return target ? CORE.normalizeCanvasLayout(target.layout, { allowEmpty: true, settings: s }) : null;
    }

    async _applyCanvasLayoutForActiveTab(nextLayout) {
      const tabId = String(this.activeTab || "overview");
      this._writeCanvasLayoutForTab(tabId, nextLayout);
      await this.plugin.saveSettings();
    }

    _dismissActiveTransferToast(pair = null) {
      const targetEl = pair?.toastEl || this._activeTransferToastEl || null;
      if (targetEl && this._undoToastEl === targetEl) {
        if (this._undoTimer) clearTimeout(this._undoTimer);
        if (this._undoTickTimer) clearInterval(this._undoTickTimer);
        this._undoTimer = null;
        this._undoTickTimer = null;
        targetEl.remove();
        this._undoToastEl = null;
      } else if (targetEl && targetEl.isConnected) {
        targetEl.remove();
      }
      if (pair) pair.toastEl = null;
      if (this._activeTransferToastEl === targetEl) {
        this._activeTransferToastEl = null;
      }
    }

    async undoCanvasLayout() {
      const tabId = String(this.activeTab || "overview");
      if (!this.isCanvasTab(tabId)) return false;
      const hist = this._canvasHistoryByTab?.get(tabId);
      if (!hist || !hist.canUndo()) return false;
      const beforeUndoSig = this._canvasLayoutSig(this._readCanvasLayoutForTab(tabId));
      const prev = hist.undo();
      if (!prev) return false;
      const afterUndoSig = this._canvasLayoutSig(prev);
      this._closeCanvasOverlays();

      // Atomic cross-tab undo: if this step was a cross-tab widget transfer, revert BOTH source & destination tabs!
      const pairs = Array.isArray(this._crossTabTransferPairs) ? this._crossTabTransferPairs : [];
      let matchedPair = null;
      for (let i = pairs.length - 1; i >= 0; i--) {
        const p = pairs[i];
        if (!p || p.undone) continue;
        const isFromMatch =
          p.fromTabId === tabId && p.fromSigAfter === beforeUndoSig && p.fromSigBefore === afterUndoSig;
        const isToMatch =
          p.toTabId === tabId && p.toSigAfter === beforeUndoSig && p.toSigBefore === afterUndoSig;
        if (isFromMatch || isToMatch) {
          matchedPair = p;
          break;
        }
      }

      if (matchedPair) {
        const partnerTabId = matchedPair.fromTabId === tabId ? matchedPair.toTabId : matchedPair.fromTabId;
        const partnerBefore = matchedPair.fromTabId === tabId ? matchedPair.toBefore : matchedPair.fromBefore;
        const selfBefore = matchedPair.fromTabId === tabId ? matchedPair.fromBefore : matchedPair.toBefore;
        this._writeCanvasLayoutForTab(tabId, selfBefore || prev);
        this._writeCanvasLayoutForTab(partnerTabId, partnerBefore);
        const partnerHist = this._canvasHistoryByTab?.get(partnerTabId);
        if (partnerHist && partnerHist.canUndo()) {
          partnerHist.undo();
        }
        matchedPair.undone = true;
        this._dismissActiveTransferToast(matchedPair);
        await this.plugin.saveSettings();
      } else {
        await this._applyCanvasLayoutForActiveTab(prev);
      }

      this.plugin.playSound?.("click");
      await this.render({ preserveScroll: true });
      return true;
    }

    async redoCanvasLayout() {
      const tabId = String(this.activeTab || "overview");
      if (!this.isCanvasTab(tabId)) return false;
      const hist = this._canvasHistoryByTab?.get(tabId);
      if (!hist || !hist.canRedo()) return false;
      const beforeRedoSig = this._canvasLayoutSig(this._readCanvasLayoutForTab(tabId));
      const next = hist.redo();
      if (!next) return false;
      const afterRedoSig = this._canvasLayoutSig(next);
      this._closeCanvasOverlays();

      // Atomic cross-tab redo: re-apply BOTH source & destination tabs cleanly!
      const pairs = Array.isArray(this._crossTabTransferPairs) ? this._crossTabTransferPairs : [];
      let matchedPair = null;
      for (let i = pairs.length - 1; i >= 0; i--) {
        const p = pairs[i];
        if (!p || !p.undone) continue;
        const isFromMatch =
          p.fromTabId === tabId && p.fromSigBefore === beforeRedoSig && p.fromSigAfter === afterRedoSig;
        const isToMatch =
          p.toTabId === tabId && p.toSigBefore === beforeRedoSig && p.toSigAfter === afterRedoSig;
        if (isFromMatch || isToMatch) {
          matchedPair = p;
          break;
        }
      }

      if (matchedPair) {
        const partnerTabId = matchedPair.fromTabId === tabId ? matchedPair.toTabId : matchedPair.fromTabId;
        const partnerAfter = matchedPair.fromTabId === tabId ? matchedPair.toAfter : matchedPair.fromAfter;
        const selfAfter = matchedPair.fromTabId === tabId ? matchedPair.fromAfter : matchedPair.toAfter;
        this._writeCanvasLayoutForTab(tabId, selfAfter || next);
        this._writeCanvasLayoutForTab(partnerTabId, partnerAfter);
        const partnerHist = this._canvasHistoryByTab?.get(partnerTabId);
        if (partnerHist && partnerHist.canRedo()) {
          partnerHist.redo();
        }
        matchedPair.undone = false;
        this._dismissActiveTransferToast(matchedPair);
        await this.plugin.saveSettings();
      } else {
        await this._applyCanvasLayoutForActiveTab(next);
      }

      this.plugin.playSound?.("click");
      await this.render({ preserveScroll: true });
      return true;
    }

    openCreateCustomTabModal(existingTab = null) {
      new AtelierCreateCustomTabModal(this.app, this, existingTab).open();
    }

    openCanvasJsonModal(mode = "export") {
      new AtelierCanvasJsonModal(this.app, this, mode, this._activeCanvasCtx || null).open();
    }

    renderCustomCanvasTab(shell, data, customTab) {
      if (!customTab) {
        this.renderOverview(shell, data);
        return;
      }
      const s = this.plugin.settings;
      const arch = String(s.workspaceArchetype || "creator").toLowerCase();
      shell.addClass("at-home-stage", `at-arch-${arch}`, "at-custom-canvas-stage");

      const layout = CORE.normalizeCanvasLayout(customTab.layout, { allowEmpty: true, settings: s });
      const head = shell.createDiv({ cls: "at-custom-tab-head" });
      const left = head.createDiv({ cls: "at-custom-tab-head-left" });
      const icoBox = left.createSpan({ cls: "at-custom-tab-icon" });
      mountAtIcon(icoBox, customTab.icon || "layout-bento", { size: 17, accent: true });
      const titleWrap = left.createDiv({ cls: "at-custom-tab-title-wrap" });
      const titleEl = titleWrap.createEl("h1", {
        cls: "at-custom-tab-title",
        text: customTab.name || "Custom Studio",
        attr: { title: "Double-click to rename tab" },
      });
      titleEl.addEventListener("dblclick", (e) => {
        e.stopPropagation();
        this._startInlineRename(titleEl, customTab.name || "Custom Studio", {
          extraCls: "at-custom-tab-rename-inp",
          onCommit: async (nextName) => {
            const clean = String(nextName || "").trim();
            if (!clean || clean === customTab.name) return;
            s.customCanvasTabs = CORE.renameCustomCanvasTab(s.customCanvasTabs, customTab.id, clean, customTab.icon);
            await this.plugin.saveSettings();
            this.plugin.playSound?.("click");
            await this.render({ preserveScroll: true });
          },
        });
      });

      titleWrap.createSpan({
        cls: "at-custom-tab-count",
        text: `${layout.widgets.length} ${layout.widgets.length === 1 ? "WIDGET" : "WIDGETS"}`,
      });

      const acts = head.createDiv({ cls: "at-custom-tab-actions" });
      const shareBtn = acts.createEl("button", {
        cls: "at-action-btn",
        attr: { type: "button", "data-action": "share-custom-tab", title: "Share or export this custom layout page" },
      });
      setAtButtonContent(shareBtn, "link-2", "Share", { size: 12 });
      shareBtn.addEventListener("click", () => this.openCanvasJsonModal("export"));

      if (this.canvasEditMode) {
        const renBtn = acts.createEl("button", {
          cls: "at-action-btn",
          attr: { type: "button", "data-action": "rename-custom-tab", title: "Rename tab or change icon" },
        });
        setAtButtonContent(renBtn, "edit", "Rename", { size: 12 });
        renBtn.addEventListener("click", () => this.openCreateCustomTabModal(customTab));

        const dupBtn = acts.createEl("button", {
          cls: "at-action-btn",
          attr: { type: "button", "data-action": "duplicate-custom-tab", title: "Duplicate this dashboard tab" },
        });
        setAtButtonContent(dupBtn, "duplicate", "Duplicate", { size: 12 });
        dupBtn.addEventListener("click", async () => {
          if (typeof CORE.duplicateCustomCanvasTab !== "function") return;
          const prevTabs = Array.isArray(s.customCanvasTabs) ? JSON.parse(JSON.stringify(s.customCanvasTabs)) : [];
          const res = CORE.duplicateCustomCanvasTab(s.customCanvasTabs, customTab.id, s);
          if (!res?.tab) return;
          s.customCanvasTabs = res.tabs;
          this.activeTab = res.tab.id;
          await this.plugin.saveSettings();
          this.plugin.playSound?.("click");
          this.showUndoToast(`Duplicated "${customTab.name}"`, async () => {
            s.customCanvasTabs = prevTabs;
            this.activeTab = customTab.id;
            await this.plugin.saveSettings();
            await this.render({ preserveScroll: false });
          });
          await this.render({ preserveScroll: false });
        });

        const delBtn = acts.createEl("button", {
          cls: "at-action-btn danger",
          attr: { type: "button", "data-action": "delete-custom-tab", title: "Delete this custom dashboard tab" },
        });
        setAtButtonContent(delBtn, "trash", "Delete Tab", { size: 12 });
        delBtn.addEventListener("click", async () => {
          const prevTabs = Array.isArray(s.customCanvasTabs) ? JSON.parse(JSON.stringify(s.customCanvasTabs)) : [];
          const removedName = customTab.name || "Custom Tab";
          const removedId = customTab.id;
          s.customCanvasTabs = CORE.deleteCustomCanvasTab(s.customCanvasTabs, removedId);
          this.activeTab =
            typeof CORE.resolveLandingTab === "function" ? CORE.resolveLandingTab(s, "overview") : "overview";
          this.canvasCatalogOpen = false;
          this._closeWidgetInspector();
          await this.plugin.saveSettings();
          this.plugin.playSound?.("click");
          this.showUndoToast(`Deleted "${removedName}"`, async () => {
            s.customCanvasTabs = prevTabs;
            this.activeTab = removedId;
            await this.plugin.saveSettings();
            await this.render({ preserveScroll: false });
          });
          await this.render({ preserveScroll: false });
        });
      }

      this.renderBentoCanvas(shell, data, {
        tabId: customTab.id,
        isHome: false,
        customTab,
        layout,
        onSaveLayout: async (nextLayout) => {
          const target = (s.customCanvasTabs || []).find((t) => t && t.id === customTab.id);
          if (target) target.layout = nextLayout;
          await this.plugin.saveSettings();
        },
      });
    }

    _startInlineRename(targetEl, initialText, { extraCls = "", onCommit } = {}) {
      if (!targetEl || !targetEl.parentNode) return;
      if (targetEl.dataset.atRenaming === "1") return;
      targetEl.dataset.atRenaming = "1";
      const originalDisplay = targetEl.style.display;
      targetEl.style.display = "none";

      const inp = document.createElement("input");
      inp.type = "text";
      inp.className = extraCls ? `at-widget-title-inline-input ${extraCls}` : "at-widget-title-inline-input";
      inp.value = String(initialText || "");
      inp.setAttribute("aria-label", "Rename title");
      targetEl.parentNode.insertBefore(inp, targetEl.nextSibling);
      inp.focus();
      inp.select();

      let done = false;
      const finish = async (shouldSave) => {
        if (done) return;
        done = true;
        const val = inp.value;
        inp.remove();
        targetEl.style.display = originalDisplay;
        delete targetEl.dataset.atRenaming;
        if (shouldSave && typeof onCommit === "function") {
          await onCommit(val);
        }
      };

      inp.addEventListener("pointerdown", (ev) => ev.stopPropagation());
      inp.addEventListener("click", (ev) => ev.stopPropagation());
      inp.addEventListener("dblclick", (ev) => ev.stopPropagation());
      inp.addEventListener("keydown", (ev) => {
        ev.stopPropagation();
        if (ev.key === "Enter") {
          ev.preventDefault();
          finish(true);
        } else if (ev.key === "Escape") {
          ev.preventDefault();
          finish(false);
        }
      });
      inp.addEventListener("blur", () => finish(true));
    }

    renderBentoCanvas(shell, data, ctx) {
      this._closeCanvasOverlays();
      const s = this.plugin.settings;
      const isEditing = Boolean(this.canvasEditMode);
      const layout = CORE.normalizeCanvasLayout(ctx.layout, { allowEmpty: true, settings: s });
      ctx.layout = layout;
      this._activeCanvasCtx = ctx;
      const hist = this._getCanvasHistory(ctx.tabId, layout);

      const root = shell.closest?.(".atelier-studio-root");
      if (root) {
        root.classList.toggle("is-customizing", isEditing);
        root.classList.toggle("is-canvas-editing", isEditing);
        if (!isEditing) {
          this._cleanupCanvasToolbarChrome(root);
        }
      }

      // Reset catalog filter & search on every false -> true open transition
      const catalogActive = Boolean(isEditing && this.canvasCatalogOpen);
      if (catalogActive && !this._wasCanvasCatalogOpen) {
        this._canvasCatalogCat = "all";
        this._canvasCatalogQuery = "";
        this._canvasCatalogScrollTop = 0;
      }
      if (!catalogActive) {
        this._pendingCatalogInsertIndex = null;
        this._pendingCatalogColSpan = null;
      }
      this._wasCanvasCatalogOpen = catalogActive;

      if (typeof this._registerCleanup === "function") {
        this._registerCleanup(() => {
          this._closeCanvasOverlays();
          if (this._inspectorDebounceTimer) {
            clearTimeout(this._inspectorDebounceTimer);
            this._inspectorDebounceTimer = null;
          }
          document.body?.classList?.remove("at-widget-dragging");
          this._cleanupCanvasToolbarChrome(root);
          if (root) {
            root.classList.remove("is-canvas-dock-open");
            root.removeAttribute("data-canvas-dock");
          }
        });
      }

      // 1. Sticky Glassmorphic Customize Studio Toolbar (strictly hidden outside Customize mode)
      if (isEditing) {
        this._renderCanvasToolbar(shell, ctx, hist, root || shell);
      }

      // 2. Live 12-Col Numbered Blueprint Ruler (calm in Edit Mode, illuminates exact colStart..colEnd on drag/resize)
      let rulerEl = null;
      if (isEditing) {
        rulerEl = shell.createDiv({ cls: "at-bento-ruler", attr: { "aria-hidden": "true" } });
        for (let col = 1; col <= 12; col++) {
          rulerEl.createDiv({ cls: "at-bento-ruler-col", text: String(col), attr: { "data-col": String(col) } });
        }
      }

      // 3. 12-Column Bento Grid
      const gapMode = ["compact", "cozy", "airy"].includes(String(s.homeCanvasGap || "").toLowerCase())
        ? String(s.homeCanvasGap).toLowerCase()
        : layout.gap || "cozy";
      const cardStyle = ["elevated", "hairline", "flat"].includes(String(s.bentoCardStyle || "").toLowerCase())
        ? String(s.bentoCardStyle).toLowerCase()
        : "elevated";

      const grid = shell.createDiv({
        cls: `at-bento-grid gap-${gapMode}${isEditing ? " is-editing" : ""}`,
        attr: { "data-canvas-tab": ctx.tabId, "data-at-card-style": cardStyle },
      });

      const placementInfo =
        isEditing && layout.widgets.length > 0 && typeof CORE.computeCanvasGridPlacements === "function"
          ? CORE.computeCanvasGridPlacements(layout)
          : null;
      const gapByInsertIdx = new Map();
      if (placementInfo && Array.isArray(placementInfo.gaps)) {
        for (const g of placementInfo.gaps) {
          if (g && g.colSpan >= 3 && Number.isFinite(g.insertIndex)) {
            gapByInsertIdx.set(g.insertIndex, g);
          }
        }
      }

      if (layout.widgets.length === 0) {
        const empty = grid.createDiv({ cls: "at-bento-empty" });
        mountAtIcon(empty, "layout-bento", { size: 28, accent: true });
        empty.createEl("h3", { cls: "at-bento-empty-title", text: "Empty Canvas" });
        const addBtn = empty.createEl("button", {
          cls: "at-action-btn accent",
          attr: { type: "button", "data-action": "open-widget-catalog-empty" },
        });
        setAtButtonContent(addBtn, "plus", "Add Widget", { size: 13 });
        addBtn.addEventListener("click", () => {
          this.canvasEditMode = true;
          this._closeWidgetInspector();
          this.canvasCatalogOpen = true;
          this._pendingCatalogInsertIndex = 0;
          this._pendingCatalogColSpan = null;
          this.render({ preserveScroll: true });
        });
      } else {
        let visibleCount = 0;
        for (let wi = 0; wi < layout.widgets.length; wi++) {
          const w = layout.widgets[wi];
          const available =
            typeof CORE.isCanvasWidgetAvailable === "function" ? CORE.isCanvasWidgetAvailable(w.type, s) : true;
          if (!available && !isEditing) continue;
          this._renderBentoWidgetTile(grid, data, w, ctx, isEditing, { root: root || shell, rulerEl });
          if (!available) grid.lastElementChild?.classList?.add("is-space-off");
          visibleCount++;

          // Subtle empty row gap cue for rows with >= 3 open columns in Edit Mode
          if (isEditing) {
            const gap = gapByInsertIdx.get(wi + 1);
            if (gap) {
              const gapCue = grid.createEl("button", {
                cls: "at-bento-gap-cue",
                attr: {
                  type: "button",
                  "data-action": "fill-row-gap",
                  "data-gap-index": String(gap.insertIndex),
                  "data-gap-cols": String(gap.colSpan),
                  title: `Add widget into ${gap.colSpan}/12 open columns`,
                },
              });
              gapCue.style.setProperty("--at-col-span", String(gap.colSpan));
              setAtButtonContent(gapCue, "plus", `${gap.colSpan}/12`, { size: 12 });
              gapCue.addEventListener("click", (ev) => {
                ev.stopPropagation();
                this._closeCanvasOverlays();
                this._closeWidgetInspector();
                this._pendingCatalogInsertIndex = gap.insertIndex;
                this._pendingCatalogColSpan = gap.colSpan;
                this.canvasCatalogOpen = true;
                this.plugin.playSound?.("click");
                this.render({ preserveScroll: true });
              });
            }
          }
        }
        if (visibleCount === 0 && !isEditing) {
          this._renderBentoWidgetTile(
            grid,
            data,
            { id: "w-recent-pinned-fallback", type: "recent-pinned", colSpan: 12, rowSpan: 2, density: "cozy", config: {} },
            ctx,
            false,
            { root: root || shell, rulerEl }
          );
        }
        // Bottom "+ Add Widget" drop-target tile when customizing
        if (isEditing) {
          const addTile = grid.createDiv({ cls: "at-bento-add-tile" });
          const addTileBtn = addTile.createEl("button", {
            cls: "at-canvas-btn at-canvas-add-btn",
            attr: { type: "button", "data-action": "open-widget-catalog-bottom" },
          });
          setAtButtonContent(addTileBtn, "plus", "Add Widget", { size: 13 });
          const openCat = () => {
            this._closeWidgetInspector();
            this._pendingCatalogInsertIndex = null;
            this._pendingCatalogColSpan = null;
            this.canvasCatalogOpen = true;
            this.plugin.playSound?.("click");
            this.render({ preserveScroll: true });
          };
          addTileBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            openCat();
          });
          addTile.addEventListener("click", openCat);
        }
      }

      // 4. Non-Modal Docked Widget Catalog Side Panel (mutually exclusive with Inspector)
      if (catalogActive) {
        if (this._inspectorWidgetId) {
          this._closeWidgetInspector();
        }
        this._renderWidgetCatalogDrawer(root || shell, ctx, grid, rulerEl);
      }

      // 5. Re-mount Non-Modal Docked Live Widget Inspector if open for a widget in this tab
      if (!catalogActive && this._inspectorWidgetId) {
        const liveW = layout.widgets.find((x) => x.id === this._inspectorWidgetId);
        if (liveW) {
          this._mountLiveWidgetInspector(root || shell, liveW, ctx, data, { preserveSnapshot: true });
        } else {
          this._inspectorWidgetId = "";
          this._inspectorRevertSnapshot = null;
        }
      }

      this._syncCanvasDockState(root || shell);

      if (isEditing) {
        this._syncCanvasStatusPill(root || shell);
      }
    }

    _renderCanvasToolbar(shell, ctx, hist, rootEl) {
      const s = this.plugin.settings;
      const bar = shell.createDiv({ cls: "at-canvas-toolbar", attr: { role: "toolbar", "aria-label": "Customize Studio Canvas" } });
      // Promote toolbar directly to the top of the studio shell so it replaces .at-topbar cleanly on Home & Custom Tabs
      const topbarEl = shell.querySelector?.(":scope > .at-topbar");
      if (topbarEl && topbarEl.parentElement === shell) {
        topbarEl.insertAdjacentElement("afterend", bar);
      } else if (shell.firstChild && shell.firstChild !== bar) {
        shell.prepend(bar);
      }
      this._bindCanvasToolbarChromeSync(bar, rootEl);
      const left = bar.createDiv({ cls: "at-canvas-toolbar-left" });
      const center = bar.createDiv({ cls: "at-canvas-toolbar-center" });
      const right = bar.createDiv({ cls: "at-canvas-toolbar-right" });

      // Left: Primary "+ Add" button + Canvas Tab pills (Home | Focus | + — also live drag-to-transfer targets!)
      const addBtn = left.createEl("button", {
        cls: `at-canvas-btn at-canvas-add-btn${this.canvasCatalogOpen ? " is-open" : ""}`,
        attr: {
          type: "button",
          "data-action": "open-widget-catalog",
          "aria-expanded": this.canvasCatalogOpen ? "true" : "false",
          title: "Add widget to canvas",
        },
      });
      setAtButtonContent(addBtn, "plus", "Add", { size: 12.5 });
      addBtn.addEventListener("click", () => {
        this._closeCanvasOverlays();
        const willOpen = !this.canvasCatalogOpen;
        if (willOpen) {
          this._closeWidgetInspector();
          this._pendingCatalogInsertIndex = null;
          this._pendingCatalogColSpan = null;
        }
        this.canvasCatalogOpen = willOpen;
        this.plugin.playSound?.("click");
        this.render({ preserveScroll: true });
      });

      const allCanvasTabs = this._getAllCanvasTabsSnapshot();
      const tabStrip = left.createDiv({
        cls: "at-canvas-tab-strip",
        attr: { role: "tablist", "aria-label": "Canvas tabs — click to switch or drag a widget onto a tab to move it" },
      });
      for (const ct of allCanvasTabs) {
        const isCur = ct.id === ctx.tabId;
        const tBtn = tabStrip.createEl("button", {
          cls: `at-canvas-tab-pill${isCur ? " is-active" : ""}`,
          attr: {
            type: "button",
            role: "tab",
            "aria-selected": isCur ? "true" : "false",
            "data-canvas-tab-id": ct.id,
            "data-canvas-tab-name": ct.name,
            title: isCur ? `Editing ${ct.name}` : `Switch to ${ct.name} · Drop any widget here to move it`,
          },
        });
        mountAtIcon(tBtn, ct.icon || (ct.id === "overview" ? "home" : "layout-bento"), { size: 11.5 });
        tBtn.createSpan({ cls: "at-canvas-tab-pill-lbl", text: ct.name });
        tBtn.addEventListener("click", () => {
          if (isCur) return;
          this._closeCanvasOverlays();
          this._closeWidgetInspector();
          this._selectedWidgetId = "";
          this.activeTab = ct.id;
          this.plugin.playSound?.("click");
          this.render({ preserveScroll: false });
        });
        if (!isCur) {
          tBtn.addEventListener("dragover", (ev) => {
            if (!this._draggedWidgetId) return;
            ev.preventDefault();
            if (ev.dataTransfer) ev.dataTransfer.dropEffect = "move";
            tBtn.classList.add("is-tab-drop-target");
          });
          tBtn.addEventListener("dragleave", (ev) => {
            if (!tBtn.contains(ev.relatedTarget)) tBtn.classList.remove("is-tab-drop-target");
          });
          tBtn.addEventListener("drop", async (ev) => {
            if (!this._draggedWidgetId) return;
            ev.preventDefault();
            const wid = this._draggedWidgetId;
            this._draggedWidgetId = "";
            tBtn.classList.remove("is-tab-drop-target");
            await this._transferWidgetAcrossTabs(ctx.tabId, ct.id, wid);
          });
        }
      }
      const newTabPill = tabStrip.createEl("button", {
        cls: "at-canvas-tab-pill at-canvas-tab-add-btn",
        attr: {
          type: "button",
          "data-action": "new-custom-tab",
          title: "New Canvas Tab",
          "aria-label": "New Canvas Tab",
        },
      });
      mountAtIcon(newTabPill, "plus", { size: 11.5 });
      newTabPill.addEventListener("click", () => {
        this._closeCanvasOverlays();
        this.openCreateCustomTabModal();
      });

      // Center: Direct 1-click surface controls — Presets ▾ · Tidy · 1-click Density pill · More ▾
      const presetsBtn = center.createEl("button", {
        cls: "at-canvas-btn at-canvas-preset-trigger",
        attr: {
          type: "button",
          "data-action": "canvas-preset-trigger",
          "aria-haspopup": "menu",
          "aria-expanded": "false",
          title: "Switch or save layout presets",
        },
      });
      mountAtIcon(presetsBtn, "layout-bento", { size: 12.5 });
      presetsBtn.createSpan({ cls: "at-btn-lbl", text: "Presets" });
      mountAtIcon(presetsBtn, "chevron-down", { size: 11, cls: "at-style-trigger-caret" });
      presetsBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const alreadyOpen = Boolean(this._activeCanvasOverlayEl?.classList?.contains("at-canvas-preset-popover"));
        this._closeCanvasOverlays();
        if (alreadyOpen) return;
        this._openPresetsPopover(presetsBtn, ctx, rootEl);
      });

      const tidyBtn = center.createEl("button", {
        cls: "at-canvas-btn at-canvas-tidy-btn",
        attr: {
          type: "button",
          "data-action": "canvas-tidy",
          title: "Auto-balance row widths to fill gaps",
        },
      });
      setAtButtonContent(tidyBtn, "layout-grid", "Tidy", { size: 12.5 });
      tidyBtn.addEventListener("click", async () => {
        this._closeCanvasOverlays();
        if (typeof CORE.tidyCanvasLayout !== "function") return;
        const tidied = CORE.tidyCanvasLayout(ctx.layout, { settings: s });
        const beforeSig = ctx.layout.widgets.map((w) => `${w.id}:${w.colSpan}:${w.colStart || ""}`).join("|");
        const afterSig = tidied.widgets.map((w) => `${w.id}:${w.colSpan}:${w.colStart || ""}`).join("|");
        if (beforeSig === afterSig) {
          this.plugin.playSound?.("click");
          new Notice("Grid rows are already balanced");
          return;
        }
        await this._commitCanvasLayout(ctx, tidied, { undoLabel: "Tidied grid rows" });
      });

      const DENSITY_CYCLE = [
        { id: "compact", label: "Compact", icon: "density-compact" },
        { id: "cozy", label: "Cozy", icon: "density-cozy" },
        { id: "airy", label: "Airy", icon: "spacing-edge" },
      ];
      const resolveDensity = (raw) => {
        const clean = String(raw || "cozy").toLowerCase();
        return DENSITY_CYCLE.find((d) => d.id === clean) || DENSITY_CYCLE[1];
      };
      let curDensity = resolveDensity(s.homeCanvasGap || ctx.layout?.gap || "cozy");
      const densityBtn = center.createEl("button", {
        cls: "at-canvas-btn at-canvas-density-btn",
        attr: {
          type: "button",
          "data-action": "canvas-density-cycle",
          "data-canvas-gap": curDensity.id,
          title: `Spacing: ${curDensity.label} — click to cycle Compact / Cozy / Airy`,
          "aria-label": `Canvas density: ${curDensity.label}. Click to cycle`,
        },
      });
      const paintDensityBtn = (d) => {
        densityBtn.empty();
        mountAtIcon(densityBtn, d.icon, { size: 12.5 });
        densityBtn.createSpan({ cls: "at-btn-lbl", text: d.label });
        densityBtn.setAttribute("data-canvas-gap", d.id);
        densityBtn.setAttribute("title", `Spacing: ${d.label} — click to cycle Compact / Cozy / Airy`);
        densityBtn.setAttribute("aria-label", `Canvas density: ${d.label}. Click to cycle`);
      };
      paintDensityBtn(curDensity);
      densityBtn.addEventListener("click", async () => {
        this._closeCanvasOverlays();
        const idx = DENSITY_CYCLE.findIndex((d) => d.id === curDensity.id);
        curDensity = DENSITY_CYCLE[(idx + 1) % DENSITY_CYCLE.length];
        s.homeCanvasGap = curDensity.id;
        ctx.layout = Object.assign({}, ctx.layout, { gap: curDensity.id });
        paintDensityBtn(curDensity);
        const liveGrid = (rootEl || this.contentEl)?.querySelector?.(".at-bento-grid");
        if (liveGrid) {
          liveGrid.classList.remove("gap-compact", "gap-cozy", "gap-airy");
          liveGrid.classList.add(`gap-${curDensity.id}`);
        }
        await this.plugin.saveSettings();
        this.plugin.playSound?.("click");
      });

      const moreBtn = center.createEl("button", {
        cls: "at-canvas-btn at-canvas-style-trigger",
        attr: {
          type: "button",
          "data-action": "canvas-style-trigger",
          "aria-haspopup": "menu",
          "aria-expanded": "false",
          title: "Card style, JSON import/export & reset",
        },
      });
      mountAtIcon(moreBtn, "sliders-horizontal", { size: 12.5 });
      moreBtn.createSpan({ cls: "at-btn-lbl", text: "More" });
      mountAtIcon(moreBtn, "chevron-down", { size: 11, cls: "at-style-trigger-caret" });
      moreBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const alreadyOpen = Boolean(this._activeCanvasOverlayEl?.classList?.contains("at-canvas-style-popover"));
        this._closeCanvasOverlays();
        if (alreadyOpen) return;
        this._openCanvasStylePopover(moreBtn, ctx, rootEl);
      });

      // Right: Undo · Redo · Done
      const undoLbl = typeof hist?.peekUndoLabel === "function" ? hist.peekUndoLabel() : "";
      const redoLbl = typeof hist?.peekRedoLabel === "function" ? hist.peekRedoLabel() : "";

      const undoBtn = right.createEl("button", {
        cls: "at-canvas-btn at-canvas-icon-btn",
        attr: {
          type: "button",
          "data-action": "canvas-undo",
          title: undoLbl ? `Undo: ${undoLbl} (⌘Z)` : "Undo layout change (⌘Z)",
          "aria-label": undoLbl ? `Undo ${undoLbl}` : "Undo layout change",
        },
      });
      mountAtIcon(undoBtn, "undo", { size: 13.5 });
      undoBtn.disabled = !(hist && hist.canUndo());
      undoBtn.addEventListener("click", () => this.undoCanvasLayout());

      const redoBtn = right.createEl("button", {
        cls: "at-canvas-btn at-canvas-icon-btn",
        attr: {
          type: "button",
          "data-action": "canvas-redo",
          title: redoLbl ? `Redo: ${redoLbl} (⌘⇧Z)` : "Redo layout change (⌘⇧Z)",
          "aria-label": redoLbl ? `Redo ${redoLbl}` : "Redo layout change",
        },
      });
      mountAtIcon(redoBtn, "redo", { size: 13.5 });
      redoBtn.disabled = !(hist && hist.canRedo());
      redoBtn.addEventListener("click", () => this.redoCanvasLayout());

      const doneBtn = right.createEl("button", {
        cls: "at-canvas-btn at-canvas-done-btn",
        attr: { type: "button", "data-action": "canvas-done" },
      });
      setAtButtonContent(doneBtn, "check", "Done", { size: 12.5 });
      doneBtn.addEventListener("click", () => this.toggleCanvasEditMode(false));
    }

    _openCanvasStylePopover(anchorEl, ctx, rootEl) {
      const s = this.plugin.settings;
      const pop = (rootEl || this.contentEl).createDiv({
        cls: "at-canvas-style-popover",
        attr: { role: "dialog", "aria-label": "More Canvas Options" },
      });
      this._activeCanvasOverlayEl = pop;
      anchorEl.setAttribute("aria-expanded", "true");

      // 1. Card Style (Elevated | Hairline | Flat)
      const styleSec = pop.createDiv({ cls: "at-style-pop-sec" });
      styleSec.createDiv({ cls: "at-size-pop-label", text: "Card Style" });
      const cardSeg = styleSec.createDiv({
        cls: "at-canvas-gap-seg at-canvas-card-seg at-style-pop-seg",
        attr: { role: "group", "aria-label": "Card surface style" },
      });
      const activeCardStyle = ["elevated", "hairline", "flat"].includes(String(s.bentoCardStyle || "").toLowerCase())
        ? String(s.bentoCardStyle).toLowerCase()
        : "elevated";
      const cardBtns = [];
      for (const [cv, cl] of [
        ["elevated", "Elevated"],
        ["hairline", "Hairline"],
        ["flat", "Flat"],
      ]) {
        const cb = cardSeg.createEl("button", {
          cls: activeCardStyle === cv ? "is-active" : "",
          text: cl,
          attr: { type: "button", "data-canvas-card-style": cv, "aria-pressed": activeCardStyle === cv ? "true" : "false" },
        });
        cardBtns.push([cv, cb]);
        cb.addEventListener("click", async () => {
          s.bentoCardStyle = cv;
          for (const [v, el] of cardBtns) {
            el.classList.toggle("is-active", v === cv);
            el.setAttribute("aria-pressed", v === cv ? "true" : "false");
          }
          const liveGrid = (rootEl || this.contentEl)?.querySelector?.(".at-bento-grid");
          if (liveGrid) liveGrid.setAttribute("data-at-card-style", cv);
          await this.plugin.saveSettings();
          this.plugin.playSound?.("click");
        });
      }

      // 1b. Hero & Ambient Visual Toggles (Clock, Weather, Photo, Timeline, Clock Face, Aurora)
      pop.createDiv({ cls: "at-ctx-sep" });
      const visSec = pop.createDiv({ cls: "at-style-pop-sec" });
      visSec.createDiv({ cls: "at-size-pop-label", text: "Hero & Live Visuals" });
      const heroW = (ctx.layout?.widgets || []).find((x) => x.type === "hero");
      const effHeroFlag = (cfgKey, sVal) =>
        heroW?.config?.[cfgKey] === true ? true : heroW?.config?.[cfgKey] === false ? false : Boolean(sVal);
      const visGrid = visSec.createDiv({
        cls: "at-style-pop-vis-grid",
        attr: { role: "group", "aria-label": "Hero visual toggles" },
      });
      const addVisPill = (id, icon, label, initOn, onToggle) => {
        let on = Boolean(initOn);
        const btn = visGrid.createEl("button", {
          cls: `at-style-vis-pill${on ? " is-active" : ""}`,
          attr: { type: "button", "data-canvas-vis": id, "aria-pressed": on ? "true" : "false" },
        });
        mountAtIcon(btn, icon, { size: 12 });
        btn.createSpan({ text: label });
        btn.addEventListener("click", async () => {
          on = !on;
          btn.classList.toggle("is-active", on);
          btn.setAttribute("aria-pressed", on ? "true" : "false");
          await onToggle(on);
          this.plugin.playSound?.("click");
        });
      };
      const syncHeroVisualToggle = async (sKey, cfgKey, nextVal) => {
        s[sKey] = nextVal;
        if (heroW && typeof CORE.updateCanvasWidgetConfig === "function") {
          const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, heroW.id, { config: { [cfgKey]: nextVal } });
          await this._commitCanvasLayout(ctx, nextLayout, { skipRender: true });
          this._refreshLiveWidgetTile(heroW.id, ctx);
        } else {
          await this.plugin.saveSettings();
          this.render({ preserveScroll: true });
        }
      };
      addVisPill("clock", "clock", "Clock", effHeroFlag("showClock", s.heroShowClock), (v) =>
        syncHeroVisualToggle("heroShowClock", "showClock", v)
      );
      addVisPill("weather", "cloud-sun", "Weather", effHeroFlag("showWeather", s.heroShowWeather), (v) =>
        syncHeroVisualToggle("heroShowWeather", "showWeather", v)
      );
      addVisPill("photo", "image", "Photo", effHeroFlag("showPhoto", s.heroShowPhoto !== false), (v) =>
        syncHeroVisualToggle("heroShowPhoto", "showPhoto", v)
      );
      addVisPill("day-arc", "sun-horizon", "Timeline", effHeroFlag("showDayArc", s.showDayArc !== false), (v) =>
        syncHeroVisualToggle("showDayArc", "showDayArc", v)
      );

      // Clock Style (Editorial | Analog | Minimal)
      const clkRow = visSec.createDiv({ cls: "at-style-pop-subrow" });
      clkRow.createSpan({ cls: "at-size-pop-label", text: "Clock" });
      const clkSeg = clkRow.createDiv({
        cls: "at-canvas-gap-seg at-style-pop-seg",
        attr: { role: "group", "aria-label": "Clock style" },
      });
      const curClk = ["editorial", "analog", "minimal"].includes(String(s.clockStyle || "").toLowerCase())
        ? String(s.clockStyle).toLowerCase()
        : "editorial";
      const clkBtns = [];
      for (const [cv, cl] of [
        ["editorial", "Editorial"],
        ["analog", "Analog"],
        ["minimal", "Minimal"],
      ]) {
        const b = clkSeg.createEl("button", {
          cls: curClk === cv ? "is-active" : "",
          text: cl,
          attr: { type: "button", "data-canvas-clock-style": cv, "aria-pressed": curClk === cv ? "true" : "false" },
        });
        clkBtns.push([cv, b]);
        b.addEventListener("click", async () => {
          s.clockStyle = cv;
          for (const [v, el] of clkBtns) {
            el.classList.toggle("is-active", v === cv);
            el.setAttribute("aria-pressed", v === cv ? "true" : "false");
          }
          await this.plugin.saveSettings();
          this.plugin.playSound?.("click");
          this.render({ preserveScroll: true });
        });
      }

      // Ambient Aurora (Subtle | Vivid | Off)
      const aurRow = visSec.createDiv({ cls: "at-style-pop-subrow" });
      aurRow.createSpan({ cls: "at-size-pop-label", text: "Glow" });
      const aurSeg = aurRow.createDiv({
        cls: "at-canvas-gap-seg at-style-pop-seg",
        attr: { role: "group", "aria-label": "Ambient aurora" },
      });
      const curAur = ["subtle", "atmospheric", "off"].includes(String(s.ambientAurora || "").toLowerCase())
        ? String(s.ambientAurora).toLowerCase()
        : "subtle";
      const aurBtns = [];
      for (const [av, al] of [
        ["subtle", "Subtle"],
        ["atmospheric", "Vivid"],
        ["off", "Off"],
      ]) {
        const b = aurSeg.createEl("button", {
          cls: curAur === av ? "is-active" : "",
          text: al,
          attr: { type: "button", "data-canvas-aurora": av, "aria-pressed": curAur === av ? "true" : "false" },
        });
        aurBtns.push([av, b]);
        b.addEventListener("click", async () => {
          s.ambientAurora = av;
          for (const [v, el] of aurBtns) {
            el.classList.toggle("is-active", v === av);
            el.setAttribute("aria-pressed", v === av ? "true" : "false");
          }
          const studioRoot = rootEl || this.contentEl;
          studioRoot?.setAttribute?.("data-at-aurora", av);
          this.contentEl?.setAttribute?.("data-at-aurora", av);
          await this.plugin.saveSettings();
          this.plugin.playSound?.("click");
        });
      }

      pop.createDiv({ cls: "at-ctx-sep" });

      // 2. Advanced & Reset Actions
      const toolsList = pop.createDiv({ cls: "at-style-pop-actions" });

      const jsonRow = toolsList.createEl("button", {
        cls: "at-style-pop-row",
        attr: { type: "button", "data-action": "canvas-json" },
      });
      const jsonL = jsonRow.createSpan({ cls: "at-style-pop-row-left" });
      mountAtIcon(jsonL, "link-2", { size: 13.5 });
      jsonL.createSpan({ text: "Share / Import Layout" });
      jsonRow.addEventListener("click", () => {
        this._closeCanvasOverlays();
        this.openCanvasJsonModal("export");
      });

      const resetRow = toolsList.createEl("button", {
        cls: "at-style-pop-row is-danger",
        attr: { type: "button", "data-action": "canvas-reset" },
      });
      const resetL = resetRow.createSpan({ cls: "at-style-pop-row-left" });
      mountAtIcon(resetL, "restore", { size: 13.5 });
      resetL.createSpan({ text: ctx.isHome ? "Reset Home to Default" : "Reset Canvas" });
      resetRow.addEventListener("click", async () => {
        this._closeCanvasOverlays();
        const next = ctx.isHome
          ? CORE.buildDefaultHomeCanvasLayout(s)
          : CORE.buildPresetCanvasLayout("blank", s);
        await this._commitCanvasLayout(ctx, next, {
          undoLabel: ctx.isHome ? "Reset Home to default layout" : "Cleared custom canvas",
        });
      });

      clampPopoverPosition(pop, anchorEl.getBoundingClientRect(), { fallbackWidth: 296, fallbackHeight: 390 });

      const onOutside = (ev) => {
        if (pop.contains(ev.target) || anchorEl.contains(ev.target)) return;
        this._closeCanvasOverlays();
      };
      const onEsc = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          this._closeCanvasOverlays();
        }
      };
      setTimeout(() => {
        document.addEventListener("pointerdown", onOutside, true);
        window.addEventListener("keydown", onEsc, true);
      }, 0);
      this._canvasOverlayCleanup = () => {
        anchorEl.setAttribute("aria-expanded", "false");
        document.removeEventListener("pointerdown", onOutside, true);
        window.removeEventListener("keydown", onEsc, true);
      };
    }

    _openPresetsPopover(anchorEl, ctx, rootEl) {
      const s = this.plugin.settings;
      const pop = (rootEl || this.contentEl).createDiv({
        cls: "at-canvas-preset-popover",
        attr: { role: "menu", "aria-label": "Layout Presets" },
      });
      this._activeCanvasOverlayEl = pop;
      anchorEl.setAttribute("aria-expanded", "true");

      const renderPopBody = () => {
        pop.empty();
        pop.createDiv({ cls: "at-widget-cfg-label", text: "Built-in Presets", attr: { style: "padding:4px 8px 6px;" } });
        const list = pop.createDiv({ cls: "at-preset-list" });
        for (const p of CORE.CANVAS_BUILTIN_PRESETS || []) {
          const previewLayout = typeof p.build === "function" ? p.build(s) : CORE.buildPresetCanvasLayout(p.id, s);
          const item = list.createEl("button", {
            cls: "at-preset-item",
            attr: { type: "button", "data-preset-id": p.id, role: "menuitem" },
          });
          const thumb = item.createSpan({ cls: "at-preset-thumb" });
          thumb.appendChild(buildAtelierPresetThumbSvg(previewLayout?.widgets || []));
          const info = item.createDiv({ attr: { style: "display:flex;flex-direction:column;gap:2px;min-width:0;text-align:left;" } });
          info.createSpan({ cls: "at-preset-item-name", text: p.name });
          info.createSpan({ cls: "at-preset-item-desc", text: p.description || "" });
          item.addEventListener("click", async () => {
            this._closeCanvasOverlays();
            const next = CORE.buildPresetCanvasLayout(p.id, s);
            await this._commitCanvasLayout(ctx, next, {
              undoLabel: `Applied "${p.name}" preset`,
            });
          });
        }

        const saved = Array.isArray(s.savedLayoutPresets) ? s.savedLayoutPresets : [];
        if (saved.length > 0) {
          pop.createDiv({ cls: "at-ctx-sep" });
          pop.createDiv({ cls: "at-widget-cfg-label", text: "Saved Presets", attr: { style: "padding:4px 8px 6px;" } });
          const sList = pop.createDiv({ cls: "at-preset-list" });
          for (const sp of saved) {
            const row = sList.createDiv({
              cls: "at-preset-item",
              attr: { "data-saved-preset-id": sp.id, role: "menuitem", tabindex: "0" },
            });
            const thumb = row.createSpan({ cls: "at-preset-thumb" });
            thumb.appendChild(buildAtelierPresetThumbSvg(sp.layout?.widgets || []));
            const info = row.createDiv({ attr: { style: "display:flex;flex-direction:column;gap:2px;min-width:0;flex:1;text-align:left;" } });
            info.createSpan({ cls: "at-preset-item-name", text: sp.name });
            info.createSpan({
              cls: "at-preset-item-desc",
              text: `${sp.layout?.widgets?.length || 0} widgets`,
            });
            const shareB = row.createEl("button", {
              cls: "at-widget-act-btn at-preset-share-btn",
              attr: { type: "button", title: `Copy share code for "${sp.name}"`, "aria-label": `Share ${sp.name}`, "data-share-preset-id": sp.id },
            });
            mountAtIcon(shareB, "link-2", { size: 11.5 });
            shareB.addEventListener("click", async (ev) => {
              ev.stopPropagation();
              const payload = { layout: sp.layout, pageMeta: { name: sp.name, icon: "layout-bento" } };
              const code =
                typeof CORE.encodeCanvasShareCode === "function"
                  ? CORE.encodeCanvasShareCode(payload)
                  : CORE.serializeCanvasExport(payload);
              try {
                await navigator.clipboard.writeText(code);
                this.plugin.playSound?.("click");
                new Notice(`Copied share code for "${sp.name}"`);
              } catch (_) {
                this._closeCanvasOverlays();
                this.openCanvasJsonModal("export");
              }
            });
            const delB = row.createEl("button", {
              cls: "at-widget-act-btn at-preset-del-btn danger",
              attr: { type: "button", title: `Delete preset "${sp.name}"`, "aria-label": `Delete ${sp.name}`, "data-delete-preset-id": sp.id },
            });
            mountAtIcon(delB, "trash", { size: 11.5 });
            delB.addEventListener("click", async (ev) => {
              ev.stopPropagation();
              s.savedLayoutPresets = (s.savedLayoutPresets || []).filter((x) => x.id !== sp.id);
              await this.plugin.saveSettings();
              this.plugin.playSound?.("click");
              renderPopBody();
            });
            const applySaved = async () => {
              this._closeCanvasOverlays();
              if (sp.layout) {
                await this._commitCanvasLayout(ctx, sp.layout, {
                  undoLabel: `Applied "${sp.name}" preset`,
                });
              }
            };
            row.addEventListener("click", applySaved);
            row.addEventListener("keydown", (ev) => {
              if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                applySaved();
              }
            });
          }
        }

        // Inline Save Current as Preset
        pop.createDiv({ cls: "at-ctx-sep" });
        const saveRow = pop.createDiv({ cls: "at-preset-save-row" });
        const inp = saveRow.createEl("input", {
          type: "text",
          placeholder: "Save current as preset…",
          attr: { "data-field": "preset-name", maxlength: "50", "aria-label": "Save current layout as preset" },
        });
        const saveBtn = saveRow.createEl("button", {
          cls: "at-action-btn accent",
          text: "Save",
          attr: { type: "button", "data-action": "save-preset-inline" },
        });
        const commitSave = async () => {
          const clean = inp.value.trim();
          if (!clean) {
            inp.focus();
            return;
          }
          if (!Array.isArray(s.savedLayoutPresets)) s.savedLayoutPresets = [];
          const cloned = CORE.normalizeCanvasLayout(ctx.layout, { allowEmpty: true, settings: s });
          s.savedLayoutPresets.push({
            id: `preset-${Date.now().toString(36)}`,
            name: clean,
            createdAt: new Date().toISOString(),
            layout: cloned,
          });
          await this.plugin.saveSettings();
          this.plugin.playSound?.("click");
          new Notice(`Saved preset "${clean}"`);
          renderPopBody();
        };
        saveBtn.addEventListener("click", commitSave);
        inp.addEventListener("keydown", (ev) => {
          ev.stopPropagation();
          if (ev.key === "Enter") {
            ev.preventDefault();
            commitSave();
          } else if (ev.key === "Escape") {
            ev.preventDefault();
            this._closeCanvasOverlays();
          }
        });

        // Quick Custom Page & Share/Import actions
        const shareBar = pop.createDiv({ cls: "at-preset-share-bar" });
        const addQuickAct = (icon, label, actionKey, onClick) => {
          const b = shareBar.createEl("button", {
            cls: "at-preset-share-btn-pill",
            attr: { type: "button", "data-action": actionKey },
          });
          mountAtIcon(b, icon, { size: 11.5 });
          b.createSpan({ text: label });
          b.addEventListener("click", () => {
            this._closeCanvasOverlays();
            onClick();
          });
        };
        addQuickAct("plus", "New Page", "preset-new-page", () => this.openCreateCustomTabModal());
        addQuickAct("link-2", "Share", "preset-share-current", () => this.openCanvasJsonModal("export"));
        addQuickAct("upload", "Import", "preset-import-shared", () => this.openCanvasJsonModal("import"));
      };

      renderPopBody();
      clampPopoverPosition(pop, anchorEl.getBoundingClientRect(), { fallbackWidth: 320, fallbackHeight: 440 });

      const onOutside = (ev) => {
        if (pop.contains(ev.target) || anchorEl.contains(ev.target)) return;
        this._closeCanvasOverlays();
      };
      const onEsc = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          this._closeCanvasOverlays();
        }
      };
      setTimeout(() => {
        document.addEventListener("pointerdown", onOutside, true);
        window.addEventListener("keydown", onEsc, true);
      }, 0);
      this._canvasOverlayCleanup = () => {
        document.removeEventListener("pointerdown", onOutside, true);
        window.removeEventListener("keydown", onEsc, true);
      };
    }

    _openQuickSizePopover(anchorEl, widgetId, ctx, rootEl) {
      const pop = (rootEl || this.contentEl).createDiv({
        cls: "at-widget-size-popover",
        attr: { role: "dialog", "aria-label": "Quick Resize Widget" },
      });
      this._activeCanvasOverlayEl = pop;

      const renderPop = () => {
        const w = (ctx.layout?.widgets || []).find((x) => x.id === widgetId);
        if (!w) {
          this._closeCanvasOverlays();
          return;
        }
        const def = typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(w.type) : null;
        const minCol = Math.max(3, Number(def?.minColSpan) || 3);
        const maxCol = Math.min(12, Number(def?.maxColSpan) || 12);
        const minRow = Math.max(1, Number(def?.minRowSpan) || 1);
        const maxRow = Math.min(6, Number(def?.maxRowSpan) || 6);

        pop.empty();

        const applyQuickPatch = async (patch) => {
          const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, widgetId, patch);
          await this._commitCanvasLayout(ctx, nextLayout, { skipRender: true });
          this._refreshLiveWidgetTile(widgetId, ctx);
          renderPop();
        };

        // Visual Width Preset Bar (⅓ 4, ½ 6, ⅔ 8, ¾ 9, Full 12)
        pop.createDiv({ cls: "at-widget-cfg-label", text: "Width" });
        const bar = pop.createDiv({ cls: "at-size-pop-bar" });
        const validStops = AT_QUICK_WIDTH_STOPS.filter((st) => st.cols >= minCol && st.cols <= maxCol);
        for (const st of validStops) {
          const b = bar.createEl("button", {
            cls: w.colSpan === st.cols ? "is-active" : "",
            text: `${st.label} ${st.sub}`,
            attr: {
              type: "button",
              "data-size-col": String(st.cols),
              "aria-pressed": w.colSpan === st.cols ? "true" : "false",
            },
          });
          b.addEventListener("click", () => applyQuickPatch({ colSpan: st.cols }));
        }

        // Fine Column Stepper
        const colStep = pop.createDiv({ cls: "at-size-stepper" });
        const colDec = colStep.createEl("button", { text: "−", attr: { type: "button", "data-step-col": "-1", "aria-label": "Decrease columns" } });
        colDec.disabled = w.colSpan <= minCol;
        colDec.addEventListener("click", () => applyQuickPatch({ colSpan: w.colSpan - 1 }));
        colStep.createSpan({ cls: "at-size-stepper-val", text: `${w.colSpan} / 12 cols` });
        const colInc = colStep.createEl("button", { text: "+", attr: { type: "button", "data-step-col": "1", "aria-label": "Increase columns" } });
        colInc.disabled = w.colSpan >= maxCol;
        colInc.addEventListener("click", () => applyQuickPatch({ colSpan: w.colSpan + 1 }));

        // Column Alignment (Auto | Left | Center | Right) when narrower than 12/12
        if (w.colSpan < 12) {
          pop.createDiv({ cls: "at-widget-cfg-label", text: "Horizontal Position" });
          const alignBar = pop.createDiv({ cls: "at-size-pop-bar" });
          const maxStart = Math.max(1, 13 - w.colSpan);
          const centerStart = Math.max(1, Math.round((12 - w.colSpan) / 2) + 1);
          const curStart = Number.isFinite(Number(w.colStart)) ? Number(w.colStart) : null;
          for (const [aVal, aLbl] of [
            [null, "Auto"],
            [1, "Left"],
            [centerStart, "Center"],
            [maxStart, "Right"],
          ]) {
            const isAct = aVal === null ? curStart === null : curStart === aVal;
            const ab = alignBar.createEl("button", {
              cls: isAct ? "is-active" : "",
              text: aLbl,
              attr: { type: "button", "data-size-align": aVal === null ? "auto" : String(aVal), "aria-pressed": isAct ? "true" : "false" },
            });
            ab.addEventListener("click", () => applyQuickPatch({ colStart: aVal }));
          }
        }

        // Visual Height Preset Bar (1r · 2r · 3r · 4r) + Fine Row Stepper
        if (maxRow > minRow) {
          const curSizeClass = this._resolveWidgetSizeClass(w.colSpan, w.rowSpan, 0);
          const heightLabelRow = pop.createDiv({ cls: "at-widget-cfg-label-row" });
          heightLabelRow.createDiv({ cls: "at-widget-cfg-label", text: "Height" });
          heightLabelRow.createSpan({
            cls: "at-inspector-size-mode-pill",
            text: this._formatSizeClassLabel(curSizeClass),
            attr: { "data-size-class": curSizeClass },
          });

          const rowStops = this._getWidgetQuickRowStops(w.type, def);
          if (rowStops.length > 1) {
            const rowBar = pop.createDiv({ cls: "at-size-pop-bar" });
            for (const rs of rowStops) {
              const rb = rowBar.createEl("button", {
                cls: w.rowSpan === rs.rows ? "is-active" : "",
                text: rs.label,
                attr: {
                  type: "button",
                  "data-size-row": String(rs.rows),
                  "aria-pressed": w.rowSpan === rs.rows ? "true" : "false",
                },
              });
              rb.addEventListener("click", () => applyQuickPatch({ rowSpan: rs.rows }));
            }
          }

          const rowStep = pop.createDiv({ cls: "at-size-stepper" });
          const rowDec = rowStep.createEl("button", { text: "−", attr: { type: "button", "data-step-row": "-1", "aria-label": "Decrease rows" } });
          rowDec.disabled = w.rowSpan <= minRow;
          rowDec.addEventListener("click", () => applyQuickPatch({ rowSpan: w.rowSpan - 1 }));
          rowStep.createSpan({ cls: "at-size-stepper-val", text: `${w.rowSpan} ${w.rowSpan === 1 ? "row" : "rows"}` });
          const rowInc = rowStep.createEl("button", { text: "+", attr: { type: "button", "data-step-row": "1", "aria-label": "Increase rows" } });
          rowInc.disabled = w.rowSpan >= maxRow;
          rowInc.addEventListener("click", () => applyQuickPatch({ rowSpan: w.rowSpan + 1 }));
        }

        // Density Pills
        pop.createDiv({ cls: "at-widget-cfg-label", text: "Density" });
        const densBar = pop.createDiv({ cls: "at-size-pop-bar" });
        for (const [dv, dl] of [
          ["compact", "Compact"],
          ["cozy", "Cozy"],
          ["expanded", "Expanded"],
        ]) {
          const b = densBar.createEl("button", {
            cls: (w.density || "cozy") === dv ? "is-active" : "",
            text: dl,
            attr: {
              type: "button",
              "data-size-density": dv,
              "aria-pressed": (w.density || "cozy") === dv ? "true" : "false",
            },
          });
          b.addEventListener("click", () => applyQuickPatch({ density: dv }));
        }
      };

      renderPop();
      clampPopoverPosition(pop, anchorEl.getBoundingClientRect(), { fallbackWidth: 256, fallbackHeight: 230 });

      const onOutside = (ev) => {
        if (pop.contains(ev.target) || anchorEl.contains(ev.target)) return;
        this._closeCanvasOverlays();
      };
      const onEsc = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          this._closeCanvasOverlays();
        }
      };
      setTimeout(() => {
        document.addEventListener("pointerdown", onOutside, true);
        window.addEventListener("keydown", onEsc, true);
      }, 0);
      this._canvasOverlayCleanup = () => {
        document.removeEventListener("pointerdown", onOutside, true);
        window.removeEventListener("keydown", onEsc, true);
      };
    }

    _mountLiveWidgetInspector(rootEl, widget, ctx, data, opts = {}) {
      if (this._inspectorDrawerEl) {
        try {
          this._inspectorDrawerEl.remove();
        } catch (_) {}
        this._inspectorDrawerEl = null;
      }
      if (this._inspectorDebounceTimer) {
        clearTimeout(this._inspectorDebounceTimer);
        this._inspectorDebounceTimer = null;
      }

      const def =
        (typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(widget.type) : null) || {
          type: widget.type,
          label: widget.type,
          icon: "sliders",
          minColSpan: 3,
          maxColSpan: 12,
          minRowSpan: 1,
          maxRowSpan: 6,
          defaultColSpan: 6,
          defaultRowSpan: 2,
          defaultConfig: {},
        };

      this._inspectorWidgetId = widget.id;
      if (!opts.preserveSnapshot || !this._inspectorRevertSnapshot) {
        this._inspectorRevertSnapshot = JSON.parse(JSON.stringify(ctx.layout));
      }

      const draft = {
        title: String(widget.title || ""),
        colSpan: Number(widget.colSpan) || def.defaultColSpan || 6,
        rowSpan: Number(widget.rowSpan) || def.defaultRowSpan || 2,
        density: String(widget.density || "cozy"),
        collapsed: Boolean(widget.collapsed),
        config: Object.assign({}, def.defaultConfig || {}, widget.config || {}),
      };

      const drawer = (rootEl || this.contentEl).createEl("aside", {
        cls: "at-widget-inspector-drawer",
        attr: { role: "complementary", "aria-label": `Live Inspector — ${def.label}`, "data-inspector-widget-id": widget.id },
      });
      this._inspectorDrawerEl = drawer;
      this._syncCanvasDockState(rootEl || this.contentEl);

      // Sticky Header
      const head = drawer.createDiv({ cls: "at-widget-inspector-head at-widget-drawer-head" });
      const titleWrap = head.createDiv({ cls: "at-top-actions", attr: { style: "gap:9px;min-width:0;" } });
      const icoBox = titleWrap.createSpan({ cls: "at-widget-cat-ico", attr: { style: "width:28px;height:28px;" } });
      mountAtIcon(icoBox, def.icon || "sliders", { size: 14, accent: true });
      const hTxt = titleWrap.createDiv({ attr: { style: "display:flex;flex-direction:column;min-width:0;" } });
      hTxt.createSpan({ cls: "at-widget-cfg-label", text: "Live Inspector" });
      hTxt.createEl("h2", { cls: "at-widget-drawer-title", text: def.label, attr: { style: "font-size:1.05rem;" } });

      const closeBtn = head.createEl("button", {
        cls: "at-widget-drawer-close",
        attr: { type: "button", "data-action": "close-widget-inspector", "aria-label": "Close inspector" },
      });
      mountAtIcon(closeBtn, "close", { size: 14 });
      closeBtn.addEventListener("click", () => this._finishWidgetInspector(true));

      // Scrollable Body
      const bodyWrap = drawer.createDiv({ cls: "at-widget-inspector-body at-widget-drawer-body" });
      const grid = bodyWrap.createDiv({ cls: "at-widget-cfg-grid" });

      const applyLive = (patch, { debounce = false } = {}) => {
        const exec = async () => {
          const s = this.plugin.settings;
          const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, widget.id, patch);
          const normalized = CORE.normalizeCanvasLayout(nextLayout, { allowEmpty: true, settings: s });
          ctx.layout = normalized;
          this._refreshLiveWidgetTile(widget.id, ctx);
          if (typeof ctx.onSaveLayout === "function") {
            await ctx.onSaveLayout(normalized);
          }
        };
        if (debounce) {
          if (this._inspectorDebounceTimer) clearTimeout(this._inspectorDebounceTimer);
          this._inspectorDebounceTimer = setTimeout(() => {
            this._inspectorDebounceTimer = null;
            exec();
          }, 80);
        } else {
          exec();
        }
      };

      const { titleInp } = renderAtelierWidgetConfigFields(grid, {
        app: this.app,
        view: this,
        widget,
        def,
        draft,
        data: data || this._cachedData || {},
        onPatch: applyLive,
      });

      // Cross-Tab Transfer Section inside Live Inspector (when >=2 canvas tabs exist)
      const moveTargets = this._getAllCanvasTabsSnapshot().filter((t) => t.id !== ctx.tabId);
      if (moveTargets.length > 0) {
        const moveField = grid.createDiv({ cls: "at-widget-cfg-field is-full at-inspector-move-tab-field" });
        moveField.createSpan({ cls: "at-widget-cfg-label", text: "Move to Canvas Tab" });
        const movePills = moveField.createDiv({ cls: "at-widget-span-pills" });
        for (const mt of moveTargets) {
          const mb = movePills.createEl("button", {
            cls: "at-inspector-move-tab-btn",
            attr: { type: "button", "data-move-to-tab-id": mt.id, title: `Move ${widget.title || def.label} to ${mt.name}` },
          });
          setAtButtonContent(mb, "arrow-up-right", mt.name, { iconPos: "right", size: 11 });
          mb.addEventListener("click", async () => {
            await this._transferWidgetAcrossTabs(ctx.tabId, mt.id, widget.id);
          });
        }
      }

      // Sticky Footer
      const foot = drawer.createDiv({
        cls: "at-widget-inspector-foot",
      });
      const revertBtn = foot.createEl("button", {
        cls: "at-action-btn",
        text: "Revert",
        attr: { type: "button", "data-action": "revert-widget-config" },
      });
      revertBtn.addEventListener("click", async () => {
        if (this._inspectorDebounceTimer) {
          clearTimeout(this._inspectorDebounceTimer);
          this._inspectorDebounceTimer = null;
        }
        const snap = this._inspectorRevertSnapshot;
        if (snap) {
          const s = this.plugin.settings;
          const restored = CORE.normalizeCanvasLayout(snap, { allowEmpty: true, settings: s });
          ctx.layout = restored;
          if (typeof ctx.onSaveLayout === "function") {
            await ctx.onSaveLayout(restored);
          }
          this._refreshLiveWidgetTile(widget.id, ctx);
          this.plugin.playSound?.("click");
          const revertedW = restored.widgets.find((x) => x.id === widget.id);
          if (revertedW) {
            this._mountLiveWidgetInspector(rootEl, revertedW, ctx, data, { preserveSnapshot: true });
          } else {
            this._closeWidgetInspector();
          }
        }
      });

      const doneBtn = foot.createEl("button", {
        cls: "at-action-btn accent",
        text: "Done",
        attr: { type: "button", "data-action": "save-widget-config" },
      });
      doneBtn.addEventListener("click", () => this._finishWidgetInspector(true));

      titleInp?.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") {
          ev.preventDefault();
          this._finishWidgetInspector(true);
        }
      });

      if (typeof this._inspectorKeyCleanup === "function") {
        try {
          this._inspectorKeyCleanup();
        } catch (_) {}
      }
      const onEscInspector = (ev) => {
        if (ev.key === "Escape" && this._inspectorDrawerEl?.isConnected) {
          ev.preventDefault();
          ev.stopPropagation();
          this._finishWidgetInspector(true);
        }
      };
      window.addEventListener("keydown", onEscInspector, true);
      this._inspectorKeyCleanup = () => window.removeEventListener("keydown", onEscInspector, true);
    }

    async _switchWidgetInspector(nextWidgetId, ctx, data, rootEl) {
      if (!nextWidgetId || this._inspectorWidgetId === nextWidgetId) return;
      if (this._inspectorDebounceTimer) {
        clearTimeout(this._inspectorDebounceTimer);
        this._inspectorDebounceTimer = null;
      }
      const prevSnap = this._inspectorRevertSnapshot;
      const prevWid = this._inspectorWidgetId;
      if (ctx && prevSnap) {
        const beforeStr = JSON.stringify(prevSnap);
        const afterStr = JSON.stringify(ctx.layout);
        if (beforeStr !== afterStr) {
          const hist = this._getCanvasHistory(ctx.tabId, prevSnap);
          const prevW = ctx.layout.widgets.find((x) => x.id === prevWid);
          const prevDef = prevW && typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(prevW.type) : null;
          if (hist) hist.push(ctx.layout, `Updated ${prevW?.title || prevDef?.label || "widget"}`);
          if (typeof ctx.onSaveLayout === "function") {
            await ctx.onSaveLayout(ctx.layout);
          }
        }
      }
      const nextW = (ctx?.layout?.widgets || []).find((x) => x.id === nextWidgetId);
      if (!nextW) {
        this._closeWidgetInspector();
        return;
      }
      this._inspectorRevertSnapshot = null;
      this._mountLiveWidgetInspector(rootEl || this.contentEl, nextW, ctx, data);
    }

    async _finishWidgetInspector(commitHistory = true) {
      if (this._inspectorDebounceTimer) {
        clearTimeout(this._inspectorDebounceTimer);
        this._inspectorDebounceTimer = null;
      }
      const ctx = this._activeCanvasCtx;
      const snap = this._inspectorRevertSnapshot;
      const wid = this._inspectorWidgetId;
      this._closeWidgetInspector();

      if (commitHistory && ctx && snap) {
        const beforeStr = JSON.stringify(snap);
        const afterStr = JSON.stringify(ctx.layout);
        if (beforeStr !== afterStr) {
          const w = ctx.layout.widgets.find((x) => x.id === wid);
          const def = w && typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(w.type) : null;
          const label = `Updated ${w?.title || def?.label || "widget"}`;
          const hist = this._getCanvasHistory(ctx.tabId, snap);
          if (hist) hist.push(ctx.layout, label);
          if (typeof ctx.onSaveLayout === "function") {
            await ctx.onSaveLayout(ctx.layout);
          }
          this.plugin.playSound?.("click");
          this.showUndoToast(label, async () => {
            await this.undoCanvasLayout();
          });
          await this.render({ preserveScroll: true });
        }
      }
    }

    _openWidgetContextMenu(clientX, clientY, widget, ctx, data, rootEl) {
      this._closeCanvasOverlays();
      const def = typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(widget.type) : null;
      const widgets = ctx.layout?.widgets || [];
      const wIdx = widgets.findIndex((x) => x.id === widget.id);
      const minCol = Math.max(3, Number(def?.minColSpan) || 3);
      const maxCol = Math.min(12, Number(def?.maxColSpan) || 12);

      const menu = (rootEl || this.contentEl).createDiv({
        cls: "at-canvas-ctx-menu",
        attr: { role: "menu", "aria-label": `Actions for ${widget.title || def?.label || widget.type}`, "data-ctx-widget-id": widget.id },
      });
      this._activeCanvasOverlayEl = menu;

      const addItem = (iconName, label, actionKey, onClick, { danger = false, disabled = false } = {}) => {
        const btn = menu.createEl("button", {
          cls: `at-ctx-item${danger ? " danger" : ""}`,
          attr: { type: "button", role: "menuitem", "data-ctx-action": actionKey },
        });
        if (disabled) btn.disabled = true;
        mountAtIcon(btn, iconName, { size: 13 });
        btn.createSpan({ text: label });
        btn.addEventListener("click", async () => {
          this._closeCanvasOverlays();
          await onClick();
        });
        return btn;
      };

      addItem(
        "sliders",
        this.canvasEditMode ? "Exit Customize" : "Customize Layout",
        "toggle-customize",
        () => this.toggleCanvasEditMode()
      );
      addItem("edit", "Configure Widget…", "configure", () => {
        this.canvasCatalogOpen = false;
        this._wasCanvasCatalogOpen = false;
        const catDrawer = (rootEl || this.contentEl)?.querySelector?.(".at-widget-drawer");
        catDrawer?.remove();
        this._selectCanvasWidget(widget.id, rootEl);
        this._mountLiveWidgetInspector(rootEl, widget, ctx, data);
      });

      menu.createDiv({ cls: "at-ctx-sep" });

      // Inline Quick Width Row (⅓ | ½ | ⅔ | Full)
      const wRow = menu.createDiv({ cls: "at-ctx-width-row" });
      for (const st of [
        { cols: 4, label: "⅓" },
        { cols: 6, label: "½" },
        { cols: 8, label: "⅔" },
        { cols: 12, label: "Full" },
      ].filter((x) => x.cols >= minCol && x.cols <= maxCol)) {
        const wb = wRow.createEl("button", {
          cls: widget.colSpan === st.cols ? "is-active" : "",
          text: st.label,
          attr: {
            type: "button",
            "data-ctx-col": String(st.cols),
            title: `${st.cols}/12 columns`,
          },
        });
        wb.addEventListener("click", async () => {
          this._closeCanvasOverlays();
          const nextLayout = CORE.resizeCanvasWidget(ctx.layout, widget.id, { colSpan: st.cols });
          await this._commitCanvasLayout(ctx, nextLayout, { undoLabel: `Resized to ${st.cols}/12` });
        });
      }

      menu.createDiv({ cls: "at-ctx-sep" });

      if (def?.allowMultiple) {
        addItem("duplicate", "Duplicate", "duplicate", async () => {
          const res = CORE.duplicateCanvasWidget(ctx.layout, widget.id);
          if (res.widget) {
            await this._commitCanvasLayout(ctx, res.layout, {
              undoLabel: `Duplicated ${widget.title || def.label}`,
              scrollToWidgetId: res.widget.id,
              pulseWidgetId: res.widget.id,
              scrollBlock: "center",
            });
          }
        });
      }

      addItem(
        widget.collapsed ? "chevron-down" : "chevron-up",
        widget.collapsed ? "Expand" : "Collapse",
        "toggle-collapse",
        async () => {
          const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, widget.id, { collapsed: !widget.collapsed });
          await this._commitCanvasLayout(ctx, nextLayout);
        }
      );

      addItem(
        "arrow-up",
        "Move Up",
        "move-up",
        async () => {
          const nextLayout = CORE.moveCanvasWidgetByDelta(ctx.layout, widget.id, -1);
          await this._commitCanvasLayout(ctx, nextLayout, { undoLabel: "Moved widget up" });
        },
        { disabled: wIdx <= 0 }
      );

      addItem(
        "arrow-down",
        "Move Down",
        "move-down",
        async () => {
          const nextLayout = CORE.moveCanvasWidgetByDelta(ctx.layout, widget.id, 1);
          await this._commitCanvasLayout(ctx, nextLayout, { undoLabel: "Moved widget down" });
        },
        { disabled: wIdx < 0 || wIdx >= widgets.length - 1 }
      );

      const ctxOtherTabs = this._getAllCanvasTabsSnapshot().filter((t) => t.id !== ctx.tabId);
      if (ctxOtherTabs.length > 0) {
        menu.createDiv({ cls: "at-ctx-sep" });
        menu.createDiv({ cls: "at-ctx-subhead", text: "Move to tab" });
        for (const dt of ctxOtherTabs) {
          addItem(dt.icon || (dt.id === "overview" ? "home" : "layout-bento"), `Move to ${dt.name} →`, `move-tab-${dt.id}`, async () => {
            await this._transferWidgetAcrossTabs(ctx.tabId, dt.id, widget.id);
          });
        }
      }

      menu.createDiv({ cls: "at-ctx-sep" });

      addItem(
        "trash",
        "Remove Widget",
        "remove",
        async () => {
          const nextLayout = CORE.removeCanvasWidget(ctx.layout, widget.id);
          if (this._inspectorWidgetId === widget.id) this._closeWidgetInspector();
          if (this._selectedWidgetId === widget.id) this._selectedWidgetId = "";
          await this._commitCanvasLayout(ctx, nextLayout, {
            undoLabel: `Removed ${widget.title || def?.label || widget.type}`,
          });
        },
        { danger: true }
      );

      clampPopoverPosition(
        menu,
        { left: clientX, right: clientX, top: clientY, bottom: clientY },
        { gap: 2, fallbackWidth: 220, fallbackHeight: 280 }
      );

      const onOutside = (ev) => {
        if (menu.contains(ev.target)) return;
        this._closeCanvasOverlays();
      };
      const onEscMenu = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          this._closeCanvasOverlays();
        }
      };
      setTimeout(() => {
        document.addEventListener("pointerdown", onOutside, true);
        window.addEventListener("keydown", onEscMenu, true);
      }, 0);
      this._canvasOverlayCleanup = () => {
        document.removeEventListener("pointerdown", onOutside, true);
        window.removeEventListener("keydown", onEscMenu, true);
      };
    }

    _getAllCanvasTabsSnapshot() {
      const s = this.plugin?.settings || {};
      const defaultHome =
        typeof CORE.buildDefaultHomeCanvasLayout === "function"
          ? CORE.buildDefaultHomeCanvasLayout(s)
          : { version: 1, columns: 12, gap: "cozy", widgets: [] };
      const homeLayout = s.homeCanvasLayout
        ? CORE.normalizeCanvasLayout(s.homeCanvasLayout, { settings: s, fallbackLayout: defaultHome })
        : defaultHome;
      const list = [{ id: "overview", name: "Home", icon: "home", layout: homeLayout }];
      const customTabs = Array.isArray(s.customCanvasTabs) ? s.customCanvasTabs : [];
      for (const ct of customTabs) {
        if (!ct || !ct.id) continue;
        list.push({
          id: String(ct.id),
          name: String(ct.name || "Custom Studio"),
          icon: String(ct.icon || "layout-bento"),
          layout: CORE.normalizeCanvasLayout(ct.layout, { allowEmpty: true, settings: s }),
        });
      }
      return list;
    }

    async _transferWidgetAcrossTabs(fromTabId, toTabId, widgetId) {
      if (typeof CORE.moveWidgetAcrossCanvasTabs !== "function") return false;
      const s = this.plugin?.settings;
      if (!s) return false;
      const allTabs = this._getAllCanvasTabsSnapshot();
      const srcTab = allTabs.find((t) => t.id === fromTabId);
      const dstTab = allTabs.find((t) => t.id === toTabId);
      if (!srcTab || !dstTab) return false;

      const srcWidget = (srcTab.layout?.widgets || []).find((w) => w.id === widgetId);
      const def = srcWidget && typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(srcWidget.type) : null;
      const widgetLabel = String(srcWidget?.title || def?.label || srcWidget?.type || "Widget");

      const prevHomeSnap = s.homeCanvasLayout ? JSON.parse(JSON.stringify(s.homeCanvasLayout)) : null;
      const prevCustomSnap = Array.isArray(s.customCanvasTabs) ? JSON.parse(JSON.stringify(s.customCanvasTabs)) : [];

      const res = CORE.moveWidgetAcrossCanvasTabs(allTabs, fromTabId, toTabId, widgetId);
      if (!res || !res.changed) {
        if (res?.reason === "singleton-exists") {
          new Notice(`"${dstTab.name}" already has a ${def?.label || widgetLabel} widget.`);
        }
        return false;
      }

      const nextHome = res.tabs.find((t) => t.id === "overview");
      if (nextHome) s.homeCanvasLayout = nextHome.layout;
      s.customCanvasTabs = res.tabs
        .filter((t) => t.id !== "overview")
        .map((t) => ({ id: t.id, name: t.name, icon: t.icon, layout: t.layout }));

      // Keep active context & BOTH tab histories synchronized + link pair for atomic toolbar Undo/Redo
      const nextFromTab = res.tabs.find((t) => t.id === fromTabId);
      const nextToTab = res.tabs.find((t) => t.id === toTabId);
      if (this._activeCanvasCtx && this._activeCanvasCtx.tabId === fromTabId && nextFromTab) {
        this._activeCanvasCtx.layout = nextFromTab.layout;
      }
      const fromBeforeClone = JSON.parse(JSON.stringify(srcTab.layout));
      const toBeforeClone = JSON.parse(JSON.stringify(dstTab.layout));
      const fromAfterClone = nextFromTab ? JSON.parse(JSON.stringify(nextFromTab.layout)) : null;
      const toAfterClone = nextToTab ? JSON.parse(JSON.stringify(nextToTab.layout)) : null;

      const fromHist = this._getCanvasHistory(fromTabId, fromBeforeClone);
      if (fromHist && fromAfterClone) fromHist.push(fromAfterClone, `Moved ${widgetLabel} to ${dstTab.name}`);
      const toHist = this._getCanvasHistory(toTabId, toBeforeClone);
      if (toHist && toAfterClone) toHist.push(toAfterClone, `Received ${widgetLabel} from ${srcTab.name}`);

      if (!Array.isArray(this._crossTabTransferPairs)) this._crossTabTransferPairs = [];
      const pairRecord = {
        fromTabId,
        toTabId,
        fromBefore: fromBeforeClone,
        fromAfter: fromAfterClone,
        toBefore: toBeforeClone,
        toAfter: toAfterClone,
        fromSigBefore: this._canvasLayoutSig(fromBeforeClone),
        fromSigAfter: this._canvasLayoutSig(fromAfterClone),
        toSigBefore: this._canvasLayoutSig(toBeforeClone),
        toSigAfter: this._canvasLayoutSig(toAfterClone),
        undone: false,
      };
      this._crossTabTransferPairs.push(pairRecord);
      if (this._crossTabTransferPairs.length > 30) {
        this._crossTabTransferPairs.shift();
      }

      if (this._selectedWidgetId === widgetId) this._selectedWidgetId = "";
      if (this._inspectorWidgetId === widgetId) this._closeWidgetInspector();
      this._closeCanvasOverlays();

      await this.plugin.saveSettings();
      this.plugin.playSound?.("click");
      await this.render({ preserveScroll: true });

      const openDest = async () => {
        this.activeTab = toTabId;
        this._selectedWidgetId = res.movedWidget?.id || "";
        await this.render({ preserveScroll: false });
      };

      if (typeof this.showUndoToast === "function") {
        this.showUndoToast(
          `Moved ${widgetLabel} to ${dstTab.name}`,
          async () => {
            if (pairRecord.undone) return;
            s.homeCanvasLayout = prevHomeSnap;
            s.customCanvasTabs = prevCustomSnap;
            pairRecord.undone = true;
            pairRecord.toastEl = null;
            if (this._activeTransferToastEl === this._undoToastEl) this._activeTransferToastEl = null;
            await this.plugin.saveSettings();
            if (this._canvasHistoryByTab) {
              this._canvasHistoryByTab.delete(fromTabId);
              this._canvasHistoryByTab.delete(toTabId);
            }
            this.activeTab = fromTabId;
            await this.render({ preserveScroll: true });
          },
          {
            secondaryLabel: `Open ${dstTab.name}`,
            onSecondary: openDest,
            durationMs: 5500,
          }
        );
        pairRecord.toastEl = this._undoToastEl || null;
        this._activeTransferToastEl = pairRecord.toastEl;
      } else {
        new Notice(`Moved ${widgetLabel} to ${dstTab.name}`);
      }
      return true;
    }

    _openMoveToTabPopover(anchorEl, widget, ctx, rootEl) {
      const targets = this._getAllCanvasTabsSnapshot().filter((t) => t.id !== ctx.tabId);
      if (targets.length === 0) return;
      const pop = (rootEl || this.contentEl).createDiv({
        cls: "at-canvas-move-tab-popover",
        attr: { role: "menu", "aria-label": "Move widget to another canvas tab" },
      });
      this._activeCanvasOverlayEl = pop;
      pop.createDiv({ cls: "at-size-pop-label", text: "Move to Tab" });
      const list = pop.createDiv({ cls: "at-style-pop-actions" });
      for (const dt of targets) {
        const row = list.createEl("button", {
          cls: "at-style-pop-row",
          attr: { type: "button", role: "menuitem", "data-move-to-tab-id": dt.id },
        });
        const rowL = row.createSpan({ cls: "at-style-pop-row-left" });
        mountAtIcon(rowL, dt.icon || (dt.id === "overview" ? "home" : "layout-bento"), { size: 13, accent: true });
        rowL.createSpan({ text: dt.name });
        const cnt = Array.isArray(dt.layout?.widgets) ? dt.layout.widgets.length : 0;
        row.createSpan({ cls: "at-style-pop-row-hint", text: `${cnt}` });
        row.addEventListener("click", async () => {
          this._closeCanvasOverlays();
          await this._transferWidgetAcrossTabs(ctx.tabId, dt.id, widget.id);
        });
      }

      clampPopoverPosition(pop, anchorEl.getBoundingClientRect(), { fallbackWidth: 224, fallbackHeight: 160, alignRight: true });
      const onOutside = (ev) => {
        if (pop.contains(ev.target) || anchorEl.contains(ev.target)) return;
        this._closeCanvasOverlays();
      };
      const onEsc = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          this._closeCanvasOverlays();
        }
      };
      setTimeout(() => {
        document.addEventListener("pointerdown", onOutside, true);
        window.addEventListener("keydown", onEsc, true);
      }, 0);
      this._canvasOverlayCleanup = () => {
        document.removeEventListener("pointerdown", onOutside, true);
        window.removeEventListener("keydown", onEsc, true);
      };
    }

    _setRulerRange(grid, rulerEl, colStart, colEnd, active, mode = "resize") {
      if (grid) {
        if (mode === "resize") {
          grid.classList.toggle("is-resizing-any", Boolean(active));
          grid.classList.toggle("is-canvas-resizing", Boolean(active));
        } else {
          grid.classList.toggle("is-dragging-over", Boolean(active));
          grid.classList.toggle("is-canvas-dragging", Boolean(active));
        }
      }
      if (!rulerEl) return;
      rulerEl.classList.toggle("is-visible", Boolean(active));
      rulerEl.classList.toggle("is-active-drag", Boolean(active));
      const lo = active ? Math.max(1, Math.min(12, Math.round(Number(colStart) || 1))) : 0;
      const hi = active ? Math.max(lo, Math.min(12, Math.round(Number(colEnd) || lo))) : 0;
      rulerEl.querySelectorAll(".at-bento-ruler-col").forEach((colEl) => {
        const cNum = Number(colEl.getAttribute("data-col")) || 0;
        colEl.classList.toggle("is-active", Boolean(active) && cNum >= lo && cNum <= hi);
      });
    }

    _clearDirectionalDropHighlights(grid) {
      if (!grid) return;
      grid
        .querySelectorAll(
          ".at-bento-widget.is-drop-before, .at-bento-widget.is-drop-after, .at-bento-widget.is-drop-left, .at-bento-widget.is-drop-right, .at-bento-widget.is-split-preview"
        )
        .forEach((el) => {
          el.classList.remove("is-drop-before", "is-drop-after", "is-drop-left", "is-drop-right", "is-split-preview");
          if (el.hasAttribute("data-split-prev-col-span")) {
            const prevSpan = el.getAttribute("data-split-prev-col-span") || "";
            const prevGridCol = el.getAttribute("data-split-prev-grid-col") || "";
            if (prevSpan) el.style.setProperty("--at-col-span", prevSpan);
            else el.style.removeProperty("--at-col-span");
            if (prevGridCol) el.style.gridColumn = prevGridCol;
            else el.style.removeProperty("grid-column");
            el.removeAttribute("data-split-prev-col-span");
            el.removeAttribute("data-split-prev-grid-col");
          }
        });
    }

    _applyDirectionalDropHighlight(grid, dropInfo, preview = null) {
      if (!grid) return;
      const mode = String(dropInfo?.mode || dropInfo?.side || "").toLowerCase();
      const isSideSplit = mode === "left" || mode === "right";
      const partnerId = isSideSplit
        ? String(preview?.splitPartner?.id || dropInfo?.splitTargetId || dropInfo?.anchorId || "")
        : "";
      const partnerSpan =
        isSideSplit && Number.isFinite(Number(preview?.splitPartner?.colSpan))
          ? Math.max(3, Math.min(12, Math.round(Number(preview.splitPartner.colSpan))))
          : 0;

      // Clear highlights & restore any previous split-partner preview that is no longer active
      grid
        .querySelectorAll(
          ".at-bento-widget.is-drop-before, .at-bento-widget.is-drop-after, .at-bento-widget.is-drop-left, .at-bento-widget.is-drop-right, .at-bento-widget.is-split-preview"
        )
        .forEach((el) => {
          const elId = el.getAttribute("data-widget-id") || "";
          el.classList.remove("is-drop-before", "is-drop-after", "is-drop-left", "is-drop-right");
          if (!partnerId || elId !== partnerId || !partnerSpan) {
            el.classList.remove("is-split-preview");
            if (el.hasAttribute("data-split-prev-col-span")) {
              const prevSpan = el.getAttribute("data-split-prev-col-span") || "";
              const prevGridCol = el.getAttribute("data-split-prev-grid-col") || "";
              if (prevSpan) el.style.setProperty("--at-col-span", prevSpan);
              else el.style.removeProperty("--at-col-span");
              if (prevGridCol) el.style.gridColumn = prevGridCol;
              else el.style.removeProperty("grid-column");
              el.removeAttribute("data-split-prev-col-span");
              el.removeAttribute("data-split-prev-grid-col");
            }
          }
        });

      if (!dropInfo || !dropInfo.anchorId) return;
      if (!["left", "right", "before", "after"].includes(mode)) return;
      const targetEl = grid.querySelector(`.at-bento-widget[data-widget-id="${CSS.escape(dropInfo.anchorId)}"]`);
      if (targetEl) {
        targetEl.classList.add(`is-drop-${mode}`);
      }

      // Live side-by-side split preview: shrink partner inline so slot + partner share the exact same row (sum <= 12)
      if (partnerId && partnerSpan > 0) {
        const partnerEl = grid.querySelector(`.at-bento-widget[data-widget-id="${CSS.escape(partnerId)}"]`);
        if (partnerEl) {
          if (!partnerEl.hasAttribute("data-split-prev-col-span")) {
            partnerEl.setAttribute("data-split-prev-col-span", partnerEl.style.getPropertyValue("--at-col-span") || "");
            partnerEl.setAttribute("data-split-prev-grid-col", partnerEl.style.gridColumn || "");
          }
          partnerEl.classList.add("is-split-preview");
          partnerEl.style.setProperty("--at-col-span", String(partnerSpan));
          partnerEl.style.gridColumn = `auto / span ${partnerSpan}`;
        }
      }
    }

    _collectCanvasWidgetRects(grid, ignoreTile = null) {
      const widgets = Array.from(grid.children).filter(
        (el) => el.classList.contains("at-bento-widget") && el !== ignoreTile
      );
      const gridRect = grid.getBoundingClientRect();
      // Compute layout-space offset (immune to mid-flight FLIP CSS translate3d transforms!)
      const layoutOffset = (node) => {
        let x = 0;
        let y = 0;
        let p = node;
        let guard = 0;
        while (p && guard++ < 32) {
          x += p.offsetLeft || 0;
          y += p.offsetTop || 0;
          const op = p.offsetParent;
          if (!op) break;
          x += (op.clientLeft || 0) - (op.scrollLeft || 0);
          y += (op.clientTop || 0) - (op.scrollTop || 0);
          p = op;
        }
        return { x, y };
      };
      const gridPos = layoutOffset(grid);

      return widgets.map((el, index) => {
        const ow = el.offsetWidth;
        const oh = el.offsetHeight;
        let left, top, width, height;
        if (ow > 0 && oh > 0 && el.offsetParent) {
          const elPos = layoutOffset(el);
          left = gridRect.left + (elPos.x - gridPos.x);
          top = gridRect.top + (elPos.y - gridPos.y);
          width = ow;
          height = oh;
        } else {
          const r = el.getBoundingClientRect();
          left = r.left;
          top = r.top;
          width = r.width;
          height = r.height;
        }
        const rawCs = Number(el.getAttribute("data-col-start") || 0);
        const liveSpan = el.classList.contains("is-split-preview")
          ? Number(el.style.getPropertyValue("--at-col-span") || el.getAttribute("data-col-span") || 6)
          : Number(el.getAttribute("data-col-span") || 6);
        return {
          id: el.getAttribute("data-widget-id") || "",
          type: el.getAttribute("data-widget-type") || "",
          index,
          left,
          top,
          right: left + width,
          bottom: top + height,
          width,
          height,
          colSpan: liveSpan,
          colStart: el.classList.contains("is-split-preview")
            ? null
            : Number.isFinite(rawCs) && rawCs >= 1
            ? rawCs
            : null,
        };
      });
    }

    _resolveDropTargetAndPreview(grid, layout, itemSpec, clientX, clientY, ignoreTile = null, dragMeta = null) {
      const siblings = Array.from(grid.children).filter(
        (el) => el.classList.contains("at-bento-widget") && el !== ignoreTile
      );
      const addTile = grid.querySelector(":scope > .at-bento-add-tile");
      const gridRect = grid.getBoundingClientRect();
      const rects = this._collectCanvasWidgetRects(grid, ignoreTile);
      const draggedColSpan = Number(itemSpec?.colSpan) || 6;
      const draggedType = String(itemSpec?.type || "").trim();

      let insertIndex = siblings.length;
      let dropInfo = null;
      if (typeof CORE.resolveCanvasDirectionalDrop === "function") {
        dropInfo = CORE.resolveCanvasDirectionalDrop(
          rects,
          { x: clientX, y: clientY },
          {
            gridRect,
            draggedColSpan,
            draggedType,
            originRect: dragMeta?.originRect || null,
            originIndex: dragMeta?.originIndex,
            startX: dragMeta?.startX,
          }
        );
        if (dropInfo && Number.isFinite(dropInfo.insertIndex)) {
          insertIndex = Math.max(0, Math.min(siblings.length, Math.round(dropInfo.insertIndex)));
        }
      } else if (typeof CORE.resolveCanvasDropIndex === "function") {
        dropInfo = CORE.resolveCanvasDropIndex(rects, { x: clientX, y: clientY }, { gridRect, draggedColSpan });
        if (dropInfo && Number.isFinite(dropInfo.insertIndex)) {
          insertIndex = Math.max(0, Math.min(siblings.length, Math.round(dropInfo.insertIndex)));
        }
      } else {
        const fallbackNode = this._computeDropSlotInsertTarget(grid, clientX, clientY, ignoreTile);
        const fbIdx = fallbackNode ? siblings.indexOf(fallbackNode) : -1;
        insertIndex = fbIdx >= 0 ? fbIdx : siblings.length;
      }

      let preview = null;
      if (dropInfo && typeof CORE.previewCanvasSpatialDrop === "function") {
        preview = CORE.previewCanvasSpatialDrop(layout, itemSpec, dropInfo);
      } else if (typeof CORE.previewCanvasInsertion === "function") {
        preview = CORE.previewCanvasInsertion(layout, itemSpec, insertIndex);
      }

      const insertBeforeNode = insertIndex < siblings.length ? siblings[insertIndex] : addTile || null;
      return { insertIndex, insertBeforeNode, dropInfo, preview };
    }

    _updateDropSlotContent(slotEl, label, previewSlot, fallbackColSpan = 6, insertIndex = 0, previewMeta = null) {
      if (!slotEl) return;
      const colSpan = Number(previewSlot?.colSpan) || Number(fallbackColSpan) || 6;
      const row = Number(previewSlot?.row) || 1;
      const colStart = Number(previewSlot?.colStart) || 1;
      const colEnd = Number(previewSlot?.colEnd) || Math.min(12, colStart + colSpan - 1);
      const mode = String(previewMeta?.mode || "").toLowerCase();
      const splitPartner = previewMeta?.splitPartner || null;
      const explicitColStart = previewSlot?.explicitColStart ?? null;

      slotEl.style.setProperty("--at-col-span", String(colSpan));
      if (mode === "column" && Number.isFinite(Number(explicitColStart)) && Number(explicitColStart) >= 1) {
        slotEl.classList.add("is-anchored-col");
        slotEl.style.setProperty("--at-drop-col-start", String(explicitColStart));
      } else {
        slotEl.classList.remove("is-anchored-col");
        slotEl.style.removeProperty("--at-drop-col-start");
      }
      slotEl.classList.toggle("is-side-split", mode === "left" || mode === "right");
      slotEl.setAttribute("data-drop-index", String(insertIndex));
      slotEl.setAttribute("data-drop-row", String(row));
      slotEl.setAttribute("data-drop-col-span", String(colSpan));
      slotEl.setAttribute("data-drop-col-start", String(colStart));
      slotEl.setAttribute("data-drop-col-end", String(colEnd));
      if (mode) slotEl.setAttribute("data-drop-mode", mode);

      let inner = slotEl.querySelector(".at-drop-slot-inner");
      if (!inner) {
        slotEl.textContent = "";
        inner = document.createElement("div");
        inner.className = "at-drop-slot-inner";
        const titleEl = document.createElement("span");
        titleEl.className = "at-drop-slot-title";
        const metaEl = document.createElement("span");
        metaEl.className = "at-drop-slot-meta";
        inner.appendChild(titleEl);
        inner.appendChild(metaEl);
        slotEl.appendChild(inner);
      }
      const titleEl = inner.querySelector(".at-drop-slot-title");
      const metaEl = inner.querySelector(".at-drop-slot-meta");
      if (titleEl) titleEl.textContent = String(label || "Widget");
      if (metaEl) {
        if ((mode === "left" || mode === "right") && splitPartner) {
          const sideLbl = mode === "left" ? "Left of" : "Right of";
          metaEl.textContent = `${sideLbl} ${String(splitPartner.label || "card").slice(0, 18)} · ${colSpan}/12 + ${splitPartner.colSpan}/12`;
        } else if (mode === "column" && explicitColStart) {
          const anchorTxt = explicitColStart === 1 ? "Left" : colEnd >= 12 ? "Right" : `Cols ${colStart}–${colEnd}`;
          metaEl.textContent = `${colSpan}/12 · ${anchorTxt} (Cols ${colStart}–${colEnd})`;
        } else {
          metaEl.textContent = `${colSpan}/12 cols · Row ${row}`;
        }
      }
    }

    _runFlipMove(grid, slotEl, insertBeforeNode, ignoreTile = null) {
      const reduced = Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
      const siblings = Array.from(grid.children).filter(
        (el) => el.classList.contains("at-bento-widget") && el !== ignoreTile
      );

      // Skip if slot is already in the exact target DOM position
      const addTile = grid.querySelector(":scope > .at-bento-add-tile");
      const expectedNext = insertBeforeNode && insertBeforeNode.parentNode === grid ? insertBeforeNode : addTile || null;
      if (slotEl.parentNode === grid && slotEl.nextElementSibling === expectedNext) {
        return;
      }

      const firstRects = new Map();
      if (!reduced) {
        for (const el of siblings) {
          firstRects.set(el, el.getBoundingClientRect());
        }
      }

      if (insertBeforeNode && insertBeforeNode.parentNode === grid) {
        grid.insertBefore(slotEl, insertBeforeNode);
      } else {
        if (addTile) grid.insertBefore(slotEl, addTile);
        else grid.appendChild(slotEl);
      }

      if (reduced) return;

      const moved = [];
      for (const el of siblings) {
        if (el.classList.contains("is-split-preview")) {
          el.style.transition = "";
          el.style.transform = "";
          continue;
        }
        const first = firstRects.get(el);
        if (!first) continue;
        const last = el.getBoundingClientRect();
        const dx = first.left - last.left;
        const dy = first.top - last.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          el.style.transition = "none";
          el.style.transform = `translate3d(${dx}px, ${dy}px, 0)`;
          moved.push(el);
        }
      }
      if (moved.length > 0) {
        void grid.offsetWidth;
        for (const el of moved) {
          el.style.transition = "transform 180ms cubic-bezier(0.22, 1, 0.36, 1)";
          el.style.transform = "";
          setTimeout(() => {
            if (el.isConnected) el.style.transition = "";
          }, 200);
        }
      }
    }

    _computeDropSlotInsertTarget(grid, clientX, clientY, ignoreTile = null) {
      const siblings = Array.from(grid.children).filter(
        (el) => el.classList.contains("at-bento-widget") && el !== ignoreTile
      );
      const addTile = grid.querySelector(":scope > .at-bento-add-tile");
      if (siblings.length === 0) return addTile || null;

      const gridWidth = grid.getBoundingClientRect().width || 1000;
      let best = null;
      let bestDist = Infinity;

      for (const el of siblings) {
        const r = el.getBoundingClientRect();
        if (clientX >= r.left && clientX <= r.right && clientY >= r.top && clientY <= r.bottom) {
          best = { el, rect: r };
          bestDist = 0;
          break;
        }
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const d = Math.hypot(clientX - cx, (clientY - cy) * 1.4);
        if (d < bestDist) {
          bestDist = d;
          best = { el, rect: r };
        }
      }

      if (!best) return addTile || null;
      const { el, rect } = best;
      const isRowShared = rect.width < gridWidth * 0.84;
      const isAfter = isRowShared
        ? clientX > rect.left + rect.width / 2
        : clientY > rect.top + rect.height / 2;

      if (!isAfter) return el;
      const idx = siblings.indexOf(el);
      return idx >= 0 && idx + 1 < siblings.length ? siblings[idx + 1] : addTile || null;
    }

    _startEdgeAutoScroll(grid, getClientY) {
      const scroller = grid.closest(".view-content") || grid.closest(".atelier-studio-root");
      if (!scroller) return () => {};
      let rafId = 0;
      let active = true;
      const step = () => {
        if (!active) return;
        const y = getClientY();
        const r = scroller.getBoundingClientRect();
        const zone = 64;
        if (y < r.top + zone) {
          const factor = Math.max(0.25, (r.top + zone - y) / zone);
          scroller.scrollTop -= Math.round(14 * factor);
        } else if (y > r.bottom - zone) {
          const factor = Math.max(0.25, (y - (r.bottom - zone)) / zone);
          scroller.scrollTop += Math.round(14 * factor);
        }
        rafId = requestAnimationFrame(step);
      };
      rafId = requestAnimationFrame(step);
      return () => {
        active = false;
        if (rafId) cancelAnimationFrame(rafId);
      };
    }

    _renderBentoWidgetTile(grid, data, w, ctx, isEditing, helpers = {}) {
      const def = typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(w.type) : null;
      const rootEl = helpers.root || this.contentEl;
      const rulerEl = helpers.rulerEl || null;
      const isFrameless = Boolean(def?.frameless);
      const tileCls = [
        "at-bento-widget",
        `at-wtype-${w.type}`,
        `density-${w.density || "cozy"}`,
      ];
      if (isFrameless) tileCls.push("is-frameless");
      if (w.collapsed) tileCls.push("is-collapsed");
      if (isEditing && this._selectedWidgetId === w.id) tileCls.push("is-selected");

      const estGridW = grid.clientWidth || (rootEl?.clientWidth ? Math.max(0, rootEl.clientWidth - 48) : 0);
      const estTileW = estGridW > 0 ? Math.round((estGridW * w.colSpan) / 12) : 0;
      const initialSizeClass = this._resolveWidgetSizeClass(w.colSpan, w.rowSpan, estTileW);
      const tileAttrs = {
        "data-widget-id": w.id,
        "data-widget-type": w.type,
        "data-col-span": String(w.colSpan),
        "data-row-span": String(w.rowSpan),
        "data-size-class": initialSizeClass,
      };
      if (w.type === "quick-jot") {
        const rawStyle = String(w.config?.style || "rail").trim().toLowerCase();
        tileAttrs["data-log-style"] = ["rail", "quiet", "notebook", "classic"].includes(rawStyle) ? rawStyle : "rail";
      } else if (w.type === "smart-brief") {
        const rawBrief = String(w.config?.style || "split").trim().toLowerCase();
        tileAttrs["data-brief-style"] = rawBrief === "minimal" ? "minimal" : "split";
      } else if (w.type === "weather") {
        const rawWx = String(w.config?.style || "editorial").trim().toLowerCase();
        tileAttrs["data-wx-style"] = ["editorial", "compact", "atmospheric"].includes(rawWx) ? rawWx : "editorial";
      }
      const normColStart =
        typeof CORE.normalizeWidgetColStart === "function"
          ? CORE.normalizeWidgetColStart(w.colStart, w.colSpan)
          : Number.isFinite(Number(w.colStart)) && Number(w.colStart) >= 1 && w.colSpan < 12
          ? Math.min(13 - w.colSpan, Math.round(Number(w.colStart)))
          : null;
      if (normColStart !== null) {
        tileAttrs["data-col-start"] = String(normColStart);
      }
      if (isEditing) tileAttrs.tabindex = "0";

      const tile = grid.createEl("section", {
        cls: tileCls.join(" "),
        attr: tileAttrs,
      });
      tile.style.setProperty("--at-col-span", String(w.colSpan));
      tile.style.setProperty("--at-row-span", String(w.rowSpan));
      if (normColStart !== null) tile.style.setProperty("--at-col-start", String(normColStart));
      if (w.minHeight > 0) tile.style.setProperty("--at-min-height", `${w.minHeight}px`);

      // Right-click Context Menu on ANY widget (works even outside Customize mode!)
      tile.addEventListener("contextmenu", (e) => {
        const tag = (e.target?.tagName || "").toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        e.preventDefault();
        e.stopPropagation();
        const freshW = (ctx.layout?.widgets || []).find((x) => x.id === w.id) || w;
        this._openWidgetContextMenu(e.clientX, e.clientY, freshW, ctx, data, rootEl);
      });

      let spanBadgeEl = null;

      if (isEditing) {
        // Click anywhere on tile selects it; if Live Inspector is open, switch Inspector seamlessly
        tile.addEventListener("pointerdown", (e) => {
          if (this._selectedWidgetId !== w.id) {
            this._selectCanvasWidget(w.id, rootEl);
          }
          if (
            this._inspectorWidgetId &&
            this._inspectorWidgetId !== w.id &&
            !e.target.closest?.(".at-widget-act-btn, .at-widget-qw-pill, .at-widget-badge, .at-widget-resize-e, .at-widget-resize-s, .at-widget-resize-se")
          ) {
            this._switchWidgetInspector(w.id, ctx, data, rootEl);
          }
        });

        // Edit Chrome Bar (whole-header pointer magnetic drag!)
        const chrome = tile.createDiv({ cls: "at-widget-chrome" });
        chrome.addEventListener("dragstart", (ev) => {
          if (!ev.target.closest?.(".at-widget-drag-grip")) {
            ev.preventDefault();
          }
        });
        const cLeft = chrome.createDiv({ cls: "at-widget-chrome-left" });

        const grip = cLeft.createEl("button", {
          cls: "at-widget-drag-grip",
          attr: {
            type: "button",
            draggable: "true",
            title: "Drag to reorder · Alt + Arrow keys",
            "aria-label": `Reorder ${w.title || def?.label || w.type}`,
          },
        });
        mountAtIcon(grip, "grip", { size: 13 });

        const chromeTitle = cLeft.createSpan({
          cls: "at-widget-chrome-title",
          text: w.title || def?.label || w.type,
          attr: { title: "Double-click to rename · Drag header to move" },
        });
        chromeTitle.addEventListener("dblclick", (e) => {
          e.stopPropagation();
          const curW = (ctx.layout?.widgets || []).find((x) => x.id === w.id) || w;
          this._startInlineRename(chromeTitle, curW.title || def?.label || curW.type, {
            onCommit: async (nextVal) => {
              const trimmed = String(nextVal || "").trim();
              const nextTitle = trimmed === (def?.label || "") ? "" : trimmed;
              if (nextTitle === String(curW.title || "")) return;
              const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, w.id, { title: nextTitle });
              await this._commitCanvasLayout(ctx, nextLayout, { undoLabel: "Renamed widget" });
            },
          });
        });

        // Clickable span badge opens Anchored Quick-Size Popover
        spanBadgeEl = cLeft.createEl("button", {
          cls: "at-widget-badge",
          text: `${w.colSpan}/12 × ${w.rowSpan}r`,
          attr: {
            type: "button",
            "data-action": "widget-quick-size",
            title: "Click to adjust width, rows & density",
          },
        });
        spanBadgeEl.addEventListener("click", (e) => {
          e.stopPropagation();
          const alreadyOpen = Boolean(this._activeCanvasOverlayEl?.classList?.contains("at-widget-size-popover"));
          this._closeCanvasOverlays();
          if (alreadyOpen) return;
          this._openQuickSizePopover(spanBadgeEl, w.id, ctx, rootEl);
        });

        const cActs = chrome.createDiv({ cls: "at-widget-chrome-actions" });

        // Inline 1-Click Hero Layout Pills (Editorial | Split | Minimal | Focus) on selected Hero,
        // or Inline 1-Click Width Pills (1/3 · 1/2 · 2/3 · Full) on all other widgets
        if (w.type === "hero") {
          const validHeroLayouts = new Set(["editorial", "split", "minimal", "focus"]);
          const cfgL = String(w.config?.layout || "").trim().toLowerCase();
          const setL = String(this.plugin?.settings?.heroLayout || "editorial").trim().toLowerCase();
          const activeHeroL = validHeroLayouts.has(cfgL) ? cfgL : validHeroLayouts.has(setL) ? setL : "editorial";
          const hlBar = cActs.createDiv({
            cls: "at-widget-hero-layouts",
            attr: { role: "group", "aria-label": "Hero layout" },
          });
          for (const [mode, label] of [
            ["editorial", "Editorial"],
            ["split", "Split"],
            ["minimal", "Minimal"],
            ["focus", "Focus"],
          ]) {
            const activeMode = activeHeroL === mode;
            const hb = hlBar.createEl("button", {
              cls: `at-widget-qw-pill${activeMode ? " is-active" : ""}`,
              text: label,
              attr: {
                type: "button",
                "data-action": "widget-hero-layout",
                "data-hero-layout": mode,
                "aria-pressed": activeMode ? "true" : "false",
                title: `Switch Hero to ${label} layout`,
              },
            });
            hb.addEventListener("click", async (e) => {
              e.stopPropagation();
              const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, w.id, { config: { layout: mode } });
              await this._commitCanvasLayout(ctx, nextLayout, {
                undoLabel: `Hero layout: ${label}`,
                historyLabel: `Switched Hero layout to ${label}`,
              });
            });
          }
          // Inline 1-Click Hero Visual Toggles (Clock | Weather | Photo) right in Hero Chrome
          const sHero = this.plugin?.settings || {};
          const htBar = cActs.createDiv({
            cls: "at-widget-hero-toggles",
            attr: { role: "group", "aria-label": "Hero visual toggles" },
          });
          for (const [key, cfgKey, sKey, ico, lbl, defOn] of [
            ["clock", "showClock", "heroShowClock", "clock", "Clock", Boolean(sHero.heroShowClock)],
            ["weather", "showWeather", "heroShowWeather", "cloud-sun", "Weather", Boolean(sHero.heroShowWeather)],
            ["photo", "showPhoto", "heroShowPhoto", "image", "Photo", sHero.heroShowPhoto !== false],
          ]) {
            const effOn =
              w.config?.[cfgKey] === true ? true : w.config?.[cfgKey] === false ? false : defOn;
            const tb = htBar.createEl("button", {
              cls: `at-widget-qw-pill at-widget-hero-toggle-pill${effOn ? " is-active" : ""}`,
              attr: {
                type: "button",
                "data-action": "widget-hero-toggle",
                "data-hero-toggle": key,
                "aria-pressed": effOn ? "true" : "false",
                title: `Toggle ${lbl} in Hero`,
                "aria-label": `Toggle ${lbl} in Hero`,
              },
            });
            mountAtIcon(tb, ico, { size: 11.5 });
            tb.createSpan({ cls: "at-hero-toggle-lbl", text: lbl });
            tb.addEventListener("click", async (e) => {
              e.stopPropagation();
              const curW = (ctx.layout?.widgets || []).find((x) => x.id === w.id) || w;
              const curOn =
                curW.config?.[cfgKey] === true
                  ? true
                  : curW.config?.[cfgKey] === false
                  ? false
                  : sKey === "heroShowPhoto"
                  ? sHero[sKey] !== false
                  : Boolean(sHero[sKey]);
              const nextVal = !curOn;
              if (ctx.isHome) sHero[sKey] = nextVal;
              const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, w.id, { config: { [cfgKey]: nextVal } });
              await this._commitCanvasLayout(ctx, nextLayout, {
                skipRender: true,
                undoLabel: `${lbl}: ${nextVal ? "On" : "Off"}`,
              });
              this._refreshLiveWidgetTile(w.id, ctx);
            });
          }
        } else {
          // Quick horizontal nudges (◀ Left | Right ▶) for instant side-by-side / anchor placement
          const nudgeBar = cActs.createDiv({
            cls: "at-widget-align-nudges",
            attr: { role: "group", "aria-label": "Move left or right" },
          });
          const leftNudge = nudgeBar.createEl("button", {
            cls: "at-widget-qw-pill at-widget-nudge-btn",
            attr: {
              type: "button",
              "data-action": "widget-align-left",
              title: w.colSpan >= 12 ? "Snap to left half (6/12)" : "Move or anchor left",
              "aria-label": "Move widget left",
            },
          });
          mountAtIcon(leftNudge, "chevron-left", { size: 11 });
          leftNudge.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (typeof CORE.nudgeCanvasWidgetHorizontal !== "function") return;
            const res = CORE.nudgeCanvasWidgetHorizontal(ctx.layout, w.id, "left");
            if (res && res.changed && res.layout) {
              await this._commitCanvasLayout(ctx, res.layout, {
                undoLabel: res.label || "Moved left",
                historyLabel: res.label || "Moved widget left",
              });
            }
          });
          const rightNudge = nudgeBar.createEl("button", {
            cls: "at-widget-qw-pill at-widget-nudge-btn",
            attr: {
              type: "button",
              "data-action": "widget-align-right",
              title: w.colSpan >= 12 ? "Snap to right half (6/12)" : "Move or anchor right",
              "aria-label": "Move widget right",
            },
          });
          mountAtIcon(rightNudge, "chevron-right", { size: 11 });
          rightNudge.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (typeof CORE.nudgeCanvasWidgetHorizontal !== "function") return;
            const res = CORE.nudgeCanvasWidgetHorizontal(ctx.layout, w.id, "right");
            if (res && res.changed && res.layout) {
              await this._commitCanvasLayout(ctx, res.layout, {
                undoLabel: res.label || "Moved right",
                historyLabel: res.label || "Moved widget right",
              });
            }
          });

          const minColW = Math.max(3, Number(def?.minColSpan) || 3);
          const maxColW = Math.min(12, Number(def?.maxColSpan) || 12);
          const quickStops =
            typeof CORE.getWidgetQuickWidthStops === "function"
              ? CORE.getWidgetQuickWidthStops(w.type)
              : [
                  { cols: 4, label: "1/3" },
                  { cols: 6, label: "1/2" },
                  { cols: 8, label: "2/3" },
                  { cols: 12, label: "Full" },
                ].filter((st) => st.cols >= minColW && st.cols <= maxColW);
          if (Array.isArray(quickStops) && quickStops.length > 1) {
            const qwBar = cActs.createDiv({
              cls: "at-widget-quick-widths",
              attr: { role: "group", "aria-label": "Quick width" },
            });
            for (const st of quickStops) {
              const activeStop = w.colSpan === st.cols;
              const qb = qwBar.createEl("button", {
                cls: `at-widget-qw-pill${activeStop ? " is-active" : ""}`,
                text: st.label,
                attr: {
                  type: "button",
                  "data-action": "widget-quick-width",
                  "data-quick-col": String(st.cols),
                  "aria-pressed": activeStop ? "true" : "false",
                  title: `${st.cols}/12 columns`,
                },
              });
              qb.addEventListener("click", async (e) => {
                e.stopPropagation();
                const res =
                  typeof CORE.setCanvasWidgetSpan === "function"
                    ? CORE.setCanvasWidgetSpan(ctx.layout, w.id, { colSpan: st.cols })
                    : {
                        layout: CORE.resizeCanvasWidget(ctx.layout, w.id, { colSpan: st.cols }),
                        changed: st.cols !== w.colSpan,
                      };
                if (res && res.changed !== false && res.layout) {
                  await this._commitCanvasLayout(ctx, res.layout, {
                    undoLabel: `Resized to ${st.cols}/12`,
                    historyLabel: `Resized ${w.title || def?.label || w.type} to ${st.cols}/12`,
                  });
                }
              });
            }
          }
        }

        // Inline 1-Click Height Pills (1r · 2r · 3r · 4r) revealed on selected widget
        const rowStops = this._getWidgetQuickRowStops(w.type, def);
        if (Array.isArray(rowStops) && rowStops.length > 1) {
          const qhBar = cActs.createDiv({
            cls: "at-widget-quick-heights",
            attr: { role: "group", "aria-label": "Quick height" },
          });
          for (const st of rowStops) {
            const activeRow = w.rowSpan === st.rows;
            const rb = qhBar.createEl("button", {
              cls: `at-widget-qw-pill${activeRow ? " is-active" : ""}`,
              text: st.label,
              attr: {
                type: "button",
                "data-action": "widget-quick-row",
                "data-quick-row": String(st.rows),
                "aria-pressed": activeRow ? "true" : "false",
                title: `${st.rows} ${st.rows === 1 ? "row" : "rows"} tall`,
              },
            });
            rb.addEventListener("click", async (e) => {
              e.stopPropagation();
              const res =
                typeof CORE.setCanvasWidgetSpan === "function"
                  ? CORE.setCanvasWidgetSpan(ctx.layout, w.id, { rowSpan: st.rows })
                  : {
                      layout: CORE.resizeCanvasWidget(ctx.layout, w.id, { rowSpan: st.rows }),
                      changed: st.rows !== w.rowSpan,
                    };
              if (res && res.changed !== false && res.layout) {
                await this._commitCanvasLayout(ctx, res.layout, {
                  undoLabel: `Resized height to ${st.rows}r`,
                  historyLabel: `Resized ${w.title || def?.label || w.type} height to ${st.rows}r`,
                });
              }
            });
          }
        }

        // Width button also opens Quick-Size Popover!
        const stepBtn = cActs.createEl("button", {
          cls: "at-widget-act-btn",
          attr: { type: "button", "data-action": "widget-step-width", title: "Resize width, rows & density", "aria-label": "Resize widget" },
        });
        mountAtIcon(stepBtn, "columns", { size: 12.5 });
        stepBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const alreadyOpen = Boolean(this._activeCanvasOverlayEl?.classList?.contains("at-widget-size-popover"));
          this._closeCanvasOverlays();
          if (alreadyOpen) return;
          this._openQuickSizePopover(stepBtn, w.id, ctx, rootEl);
        });

        // Configure widget button -> Non-Modal Docked Live Widget Inspector!
        const cfgBtn = cActs.createEl("button", {
          cls: "at-widget-act-btn",
          attr: { type: "button", "data-action": "widget-configure", title: "Open Live Widget Inspector", "aria-label": "Configure widget" },
        });
        mountAtIcon(cfgBtn, "sliders", { size: 12.5 });
        cfgBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this._closeCanvasOverlays();
          this.canvasCatalogOpen = false;
          this._wasCanvasCatalogOpen = false;
          const catDrawer = rootEl?.querySelector?.(".at-widget-drawer");
          catDrawer?.remove();
          const freshW = (ctx.layout?.widgets || []).find((x) => x.id === w.id) || w;
          this._selectCanvasWidget(w.id, rootEl);
          this._mountLiveWidgetInspector(rootEl, freshW, ctx, data);
        });

        // Move to another Canvas Tab button (when >=2 canvas tabs exist)
        const otherTabsForBtn = this._getAllCanvasTabsSnapshot().filter((t) => t.id !== ctx.tabId);
        if (otherTabsForBtn.length > 0) {
          const moveTabBtn = cActs.createEl("button", {
            cls: "at-widget-act-btn at-widget-move-tab-btn",
            attr: {
              type: "button",
              "data-action": "widget-move-tab",
              title: "Move widget to another canvas tab",
              "aria-label": "Move widget to another tab",
              "aria-haspopup": "menu",
            },
          });
          mountAtIcon(moveTabBtn, "arrow-up-right", { size: 12.5 });
          moveTabBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const alreadyOpen = Boolean(this._activeCanvasOverlayEl?.classList?.contains("at-canvas-move-tab-popover"));
            this._closeCanvasOverlays();
            if (alreadyOpen) return;
            const freshW = (ctx.layout?.widgets || []).find((x) => x.id === w.id) || w;
            this._openMoveToTabPopover(moveTabBtn, freshW, ctx, rootEl);
          });
        }

        // Duplicate button (for multi-instance widgets)
        if (def?.allowMultiple) {
          const dupBtn = cActs.createEl("button", {
            cls: "at-widget-act-btn",
            attr: { type: "button", "data-action": "widget-duplicate", title: "Duplicate widget (⌘D)", "aria-label": "Duplicate widget" },
          });
          mountAtIcon(dupBtn, "duplicate", { size: 12.5 });
          dupBtn.addEventListener("click", async (e) => {
            e.stopPropagation();
            const res = CORE.duplicateCanvasWidget(ctx.layout, w.id);
            if (res.widget) {
              this._selectedWidgetId = res.widget.id;
              await this._commitCanvasLayout(ctx, res.layout, {
                undoLabel: `Duplicated ${w.title || def.label}`,
                scrollToWidgetId: res.widget.id,
                pulseWidgetId: res.widget.id,
                scrollBlock: "center",
              });
            }
          });
        }

        // Collapse / Expand button
        const colBtn = cActs.createEl("button", {
          cls: "at-widget-act-btn",
          attr: {
            type: "button",
            "data-action": "widget-collapse",
            title: w.collapsed ? "Expand widget" : "Collapse widget",
            "aria-label": w.collapsed ? "Expand widget" : "Collapse widget",
          },
        });
        mountAtIcon(colBtn, w.collapsed ? "chevron-down" : "chevron-up", { size: 12.5 });
        colBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, w.id, { collapsed: !w.collapsed });
          await this._commitCanvasLayout(ctx, nextLayout);
        });

        // Remove button
        const remBtn = cActs.createEl("button", {
          cls: "at-widget-act-btn danger",
          attr: { type: "button", "data-action": "widget-remove", title: "Remove widget (Delete)", "aria-label": "Remove widget" },
        });
        mountAtIcon(remBtn, "trash", { size: 12.5 });
        remBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const nextLayout = CORE.removeCanvasWidget(ctx.layout, w.id);
          if (this._inspectorWidgetId === w.id) this._closeWidgetInspector();
          if (this._selectedWidgetId === w.id) this._selectedWidgetId = "";
          await this._commitCanvasLayout(ctx, nextLayout, {
            undoLabel: `Removed ${w.title || def?.label || w.type}`,
          });
        });

        // WHOLE-HEADER POINTER MAGNETIC DRAG (4-WAY DIRECTIONAL + SMART AUTO-SPLIT + FREE COLUMN PLACEMENT)
        chrome.addEventListener("pointerdown", (e) => {
          if (e.button !== undefined && e.button !== 0) return;
          if (e.target.closest(".at-widget-act-btn, .at-widget-qw-pill, .at-widget-badge, .at-widget-drag-grip, input, textarea, select")) {
            return;
          }
          const startX = e.clientX;
          const startY = e.clientY;
          let lastX = startX;
          let lastY = startY;
          let dragging = false;
          let ghostEl = null;
          let slotEl = null;
          let stopScroll = null;
          let grabOffX = 0;
          let grabOffY = 0;
          let originRect = null;
          let originIndex = 0;
          let lastDropInfo = null;
          let hoveredTabDrop = null;
          let tabTransferBadge = null;

          const curWidgetObj = () => (ctx.layout?.widgets || []).find((x) => x.id === w.id) || w;

          const clearTabDropTargets = () => {
            (rootEl || document).querySelectorAll("[data-canvas-tab-id].is-tab-drop-target").forEach((el) => {
              el.classList.remove("is-tab-drop-target");
            });
            hoveredTabDrop = null;
            if (tabTransferBadge) {
              tabTransferBadge.style.display = "none";
            }
          };

          const hitTestCanvasTabTarget = (px, py) => {
            const pills = (rootEl || document).querySelectorAll("[data-canvas-tab-id]");
            for (const pill of pills) {
              const tid = String(pill.getAttribute("data-canvas-tab-id") || "");
              if (!tid || tid === ctx.tabId) continue;
              const r = pill.getBoundingClientRect();
              if (r.width <= 0 || r.height <= 0) continue;
              if (px >= r.left - 6 && px <= r.right + 6 && py >= r.top - 10 && py <= r.bottom + 10) {
                return {
                  id: tid,
                  name: String(pill.getAttribute("data-canvas-tab-name") || pill.textContent || tid).trim(),
                  el: pill,
                };
              }
            }
            return null;
          };

          const startMagneticDrag = () => {
            dragging = true;
            window.getSelection?.()?.removeAllRanges?.();
            this._closeCanvasOverlays();
            document.body?.classList?.add("at-widget-dragging");
            chrome.addClass("is-dragging-header");
            tile.addClass("is-drag-origin");
            const rect = tile.getBoundingClientRect();
            originRect = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
            originIndex = Math.max(0, (ctx.layout?.widgets || []).findIndex((x) => x.id === w.id));
            grabOffX = Math.max(12, Math.min(rect.width - 12, startX - rect.left));
            grabOffY = Math.max(10, Math.min(44, startY - rect.top));

            // Create sleek floating ghost clone
            ghostEl = tile.cloneNode(true);
            ghostEl.classList.remove("is-selected", "is-dragging");
            ghostEl.classList.add("at-widget-drag-ghost");
            ghostEl.style.position = "fixed";
            ghostEl.style.width = `${Math.round(rect.width)}px`;
            ghostEl.style.maxHeight = `${Math.min(Math.round(rect.height), 260)}px`;
            ghostEl.style.overflow = "hidden";
            ghostEl.style.left = `${Math.round(startX - grabOffX)}px`;
            ghostEl.style.top = `${Math.round(startY - grabOffY)}px`;
            (rootEl || document.body).appendChild(ghostEl);

            tabTransferBadge = document.createElement("div");
            tabTransferBadge.className = "at-tab-drop-badge";
            tabTransferBadge.style.display = "none";
            (rootEl || document.body).appendChild(tabTransferBadge);

            // Create glowing copper drop-slot placeholder matching widget span & height
            slotEl = document.createElement("div");
            slotEl.className = "at-widget-drop-slot";
            const curW = curWidgetObj();
            const baseSlotHeight = `${Math.max(100, Math.min(Math.round(rect.height), 280))}px`;
            slotEl.dataset.baseSlotHeight = baseSlotHeight;
            slotEl.style.setProperty("--at-col-span", String(curW.colSpan));
            slotEl.style.setProperty("--at-slot-height", baseSlotHeight);
            const initPlace =
              typeof CORE.computeCanvasGridPlacements === "function"
                ? CORE.computeCanvasGridPlacements(ctx.layout)?.byId?.[curW.id]
                : null;
            this._updateDropSlotContent(slotEl, curW.title || def?.label || curW.type, initPlace, curW.colSpan, initPlace?.index || 0);
            grid.insertBefore(slotEl, tile);
            tile.style.display = "none";

            if (initPlace) {
              this._setRulerRange(grid, rulerEl, initPlace.colStart, initPlace.colEnd, true, "drag");
            } else {
              this._setRulerRange(grid, rulerEl, 1, curW.colSpan, true, "drag");
            }

            stopScroll = this._startEdgeAutoScroll(grid, () => lastY);
          };

          const onMove = (ev) => {
            lastX = ev.clientX;
            lastY = ev.clientY;
            if (!dragging) {
              if (Math.hypot(lastX - startX, lastY - startY) < 5) return;
              startMagneticDrag();
            }
            ev.preventDefault();
            if (ghostEl) {
              ghostEl.style.left = `${Math.round(lastX - grabOffX)}px`;
              ghostEl.style.top = `${Math.round(lastY - grabOffY)}px`;
            }

            // Check cross-tab transfer hover on [data-canvas-tab-id] pills first!
            const tabHit = hitTestCanvasTabTarget(lastX, lastY);
            if (tabHit) {
              clearTabDropTargets();
              hoveredTabDrop = tabHit;
              tabHit.el.classList.add("is-tab-drop-target");
              this._clearDirectionalDropHighlights(grid);
              if (slotEl) slotEl.classList.add("is-transfer-hidden");
              if (ghostEl) ghostEl.classList.add("is-transfer-mode");
              if (tabTransferBadge) {
                tabTransferBadge.textContent = `Move to ${tabHit.name}`;
                tabTransferBadge.style.display = "inline-flex";
                tabTransferBadge.style.left = `${Math.round(lastX + 14)}px`;
                tabTransferBadge.style.top = `${Math.round(lastY + 14)}px`;
              }
              return;
            }

            if (hoveredTabDrop) {
              clearTabDropTargets();
              if (slotEl) slotEl.classList.remove("is-transfer-hidden");
              if (ghostEl) ghostEl.classList.remove("is-transfer-mode");
            }

            if (slotEl) {
              const curW = curWidgetObj();
              const { insertIndex, insertBeforeNode, dropInfo, preview } = this._resolveDropTargetAndPreview(
                grid,
                ctx.layout,
                { moveWidgetId: curW.id, type: curW.type, colSpan: curW.colSpan, rowSpan: curW.rowSpan },
                lastX,
                lastY,
                tile,
                { originRect, originIndex, startX }
              );
              lastDropInfo = dropInfo;
              const pSlot = preview?.previewSlot || null;
              // Apply slot + split-partner preview widths BEFORE moving slotEl in CSS Grid
              // so side-by-side splits stay on the exact same row (sum <= 12) with zero wrap oscillation
              const splitMode = String(dropInfo?.mode || dropInfo?.side || "").toLowerCase();
              const partnerId = preview?.splitPartner?.id || dropInfo?.splitTargetId || "";
              if ((splitMode === "left" || splitMode === "right") && partnerId) {
                const partnerEl = grid.querySelector(`.at-bento-widget[data-widget-id="${CSS.escape(partnerId)}"]`);
                const partnerH = partnerEl ? Math.round(partnerEl.getBoundingClientRect().height) : 0;
                if (partnerH >= 80) {
                  slotEl.style.setProperty("--at-slot-height", `${Math.min(280, partnerH)}px`);
                }
              } else if (slotEl.dataset.baseSlotHeight) {
                slotEl.style.setProperty("--at-slot-height", slotEl.dataset.baseSlotHeight);
              }
              this._updateDropSlotContent(slotEl, curW.title || def?.label || curW.type, pSlot, curW.colSpan, insertIndex, preview);
              this._applyDirectionalDropHighlight(grid, dropInfo, preview);
              this._runFlipMove(grid, slotEl, insertBeforeNode, tile);
              const cStart = pSlot?.colStart || 1;
              const cEnd = pSlot?.colEnd || Math.min(12, cStart + (pSlot?.colSpan || curW.colSpan) - 1);
              this._setRulerRange(grid, rulerEl, cStart, cEnd, true, "drag");
            }
          };

          const cleanupDrag = async (ev) => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", cleanupDrag);
            window.removeEventListener("pointercancel", cleanupDrag);
            if (!dragging) return;
            const cancelled = ev?.type === "pointercancel";
            const dropTabTarget = hoveredTabDrop;
            clearTabDropTargets();
            document.body?.classList?.remove("at-widget-dragging");
            chrome.removeClass("is-dragging-header");
            tile.removeClass("is-drag-origin");
            this._clearDirectionalDropHighlights(grid);
            this._setRulerRange(grid, rulerEl, 0, 0, false, "drag");
            if (stopScroll) stopScroll();
            if (ghostEl) ghostEl.remove();
            if (tabTransferBadge) tabTransferBadge.remove();

            let targetIdx = -1;
            if (slotEl && slotEl.parentNode === grid) {
              const orderedNodes = Array.from(grid.children).filter(
                (el) => el === slotEl || (el.classList.contains("at-bento-widget") && el !== tile)
              );
              targetIdx = orderedNodes.indexOf(slotEl);
              slotEl.remove();
            }
            tile.style.display = "";

            if (!cancelled && dropTabTarget && dropTabTarget.id) {
              await this._transferWidgetAcrossTabs(ctx.tabId, dropTabTarget.id, w.id);
              return;
            }

            if (!cancelled) {
              const sigOf = (lay) => (lay?.widgets || []).map((x) => `${x.id}:${x.colSpan}:${x.colStart || ""}`).join("|");
              const beforeSig = sigOf(ctx.layout);
              let nextLayout = null;
              if (lastDropInfo && typeof CORE.applyCanvasSpatialDrop === "function") {
                nextLayout = CORE.applyCanvasSpatialDrop(ctx.layout, w.id, lastDropInfo);
              } else {
                const widgets = ctx.layout.widgets.slice();
                const fromIdx = widgets.findIndex((x) => x.id === w.id);
                if (fromIdx >= 0 && targetIdx >= 0 && targetIdx !== fromIdx) {
                  const [moved] = widgets.splice(fromIdx, 1);
                  widgets.splice(Math.min(targetIdx, widgets.length), 0, moved);
                  nextLayout = Object.assign({}, ctx.layout, { widgets });
                }
              }
              if (nextLayout && sigOf(nextLayout) !== beforeSig) {
                const mode = String(lastDropInfo?.mode || "").toLowerCase();
                const label =
                  mode === "left" || mode === "right"
                    ? "Placed side-by-side"
                    : mode === "column"
                    ? "Positioned widget"
                    : "Reordered widget";
                await this._commitCanvasLayout(ctx, nextLayout, {
                  undoLabel: label,
                  historyLabel: `${label}: ${w.title || def?.label || w.type}`,
                });
              }
            }
          };

          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", cleanupDrag);
          window.addEventListener("pointercancel", cleanupDrag);
        });

        // Keyboard Alt+Arrow Reorder on focused tile
        tile.addEventListener("keydown", async (e) => {
          if (!e.altKey || e.metaKey || e.ctrlKey) return;
          const tag = (e.target?.tagName || "").toUpperCase();
          if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
          let delta = 0;
          if (e.key === "ArrowUp" || e.key === "ArrowLeft") delta = -1;
          else if (e.key === "ArrowDown" || e.key === "ArrowRight") delta = 1;
          if (!delta) return;
          e.preventDefault();
          e.stopPropagation();
          const nextLayout = CORE.moveCanvasWidgetByDelta(ctx.layout, w.id, delta);
          const beforeOrder = ctx.layout.widgets.map((x) => x.id).join("|");
          const afterOrder = nextLayout.widgets.map((x) => x.id).join("|");
          if (beforeOrder !== afterOrder) {
            await this._commitCanvasLayout(ctx, nextLayout, {
              scrollToWidgetId: w.id,
              focusWidget: true,
            });
          }
        });

        // HTML5 Drag-and-Drop Reorder on .at-widget-drag-grip (4-way directional + auto-split!)
        const startWidgetDrag = (e) => {
          this._draggedWidgetId = w.id;
          tile.addClass("is-dragging");
          grid.classList.add("is-canvas-dragging", "is-dragging-over");
          try {
            e.dataTransfer?.setData("text/plain", w.id);
            if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
          } catch (_) {}
        };
        const endWidgetDrag = () => {
          this._draggedWidgetId = "";
          tile.removeClass("is-dragging");
          grid.classList.remove("is-canvas-dragging", "is-dragging-over");
          this._clearDirectionalDropHighlights(grid);
        };
        grip.addEventListener("dragstart", startWidgetDrag);
        grip.addEventListener("dragend", endWidgetDrag);

        tile.addEventListener("dragover", (e) => {
          if (!this._draggedWidgetId || this._draggedWidgetId === w.id) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
          const rect = tile.getBoundingClientRect();
          const relX = (e.clientX - rect.left) / Math.max(1, rect.width);
          const relY = (e.clientY - rect.top) / Math.max(1, rect.height);
          let dir = "before";
          if (relY <= 0.2) dir = "before";
          else if (relY >= 0.8) dir = "after";
          else if (relX <= 0.3) dir = "left";
          else if (relX >= 0.7) dir = "right";
          else dir = relY >= 0.5 ? "after" : "before";
          tile.classList.toggle("is-drop-left", dir === "left");
          tile.classList.toggle("is-drop-right", dir === "right");
          tile.classList.toggle("is-drop-before", dir === "before");
          tile.classList.toggle("is-drop-after", dir === "after");
        });
        tile.addEventListener("dragleave", (e) => {
          if (!tile.contains(e.relatedTarget)) {
            tile.classList.remove("is-drop-before", "is-drop-after", "is-drop-left", "is-drop-right");
          }
        });
        tile.addEventListener("drop", async (e) => {
          if (!this._draggedWidgetId || this._draggedWidgetId === w.id) return;
          e.preventDefault();
          const draggedId = this._draggedWidgetId;
          const dir = tile.classList.contains("is-drop-left")
            ? "left"
            : tile.classList.contains("is-drop-right")
            ? "right"
            : tile.classList.contains("is-drop-after")
            ? "after"
            : "before";
          endWidgetDrag();
          const sigOf = (lay) => (lay?.widgets || []).map((x) => `${x.id}:${x.colSpan}:${x.colStart || ""}`).join("|");
          const nextLayout =
            (dir === "left" || dir === "right") && typeof CORE.applyCanvasSpatialDrop === "function"
              ? CORE.applyCanvasSpatialDrop(ctx.layout, draggedId, {
                  mode: dir,
                  anchorId: w.id,
                  splitTargetId: w.id,
                })
              : CORE.moveCanvasWidget(ctx.layout, draggedId, w.id, dir === "after" ? "after" : "before");
          if (sigOf(nextLayout) !== sigOf(ctx.layout)) {
            await this._commitCanvasLayout(ctx, nextLayout, {
              undoLabel: dir === "left" || dir === "right" ? "Placed side-by-side" : "Reordered widget",
            });
          }
        });

        // 3 Pointer-Event Resize Handles (E, S, SE) + Double-Click Snap + Live 12-Col Blueprint Ruler + HUD
        const hud = tile.createDiv({
          cls: "at-widget-resize-hud",
          text: `${w.colSpan} / 12 cols · ${w.rowSpan} ${w.rowSpan === 1 ? "row" : "rows"}`,
        });

        const setRulerActiveCols = (activeCols, visible) => {
          if (!visible) {
            this._setRulerRange(grid, rulerEl, 0, 0, false, "resize");
            return;
          }
          let colStart = 1;
          if (typeof CORE.computeCanvasGridPlacements === "function") {
            const p = CORE.computeCanvasGridPlacements(ctx.layout)?.byId?.[w.id];
            if (p && Number.isFinite(p.colStart)) {
              colStart = p.colStart + activeCols - 1 > 12 ? 1 : p.colStart;
            }
          }
          const colEnd = Math.min(12, colStart + activeCols - 1);
          this._setRulerRange(grid, rulerEl, colStart, colEnd, true, "resize");
        };

        const bindResizeHandle = (axis, clsName, ariaLabel) => {
          const handle = tile.createDiv({
            cls: clsName,
            attr: {
              "data-resize-axis": axis,
              role: "separator",
              "aria-label": ariaLabel,
              title: ariaLabel,
            },
          });

          // Double-click snap!
          if (axis === "e") {
            handle.addEventListener("dblclick", async (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              const curW = (ctx.layout?.widgets || []).find((x) => x.id === w.id) || w;
              const maxC = Math.min(12, Number(def?.maxColSpan) || 12);
              const defC = Number(def?.defaultColSpan) || 6;
              const altC = defC === maxC ? Math.max(Number(def?.minColSpan) || 4, 6) : defC;
              const nextCol = curW.colSpan === maxC ? altC : maxC;
              const nextLayout = CORE.resizeCanvasWidget(ctx.layout, w.id, { colSpan: nextCol });
              await this._commitCanvasLayout(ctx, nextLayout, { undoLabel: `Snapped width to ${nextCol}/12` });
            });
          } else if (axis === "s") {
            handle.addEventListener("dblclick", async (ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              const defR = Number(def?.defaultRowSpan) || 2;
              const nextLayout = CORE.resizeCanvasWidget(ctx.layout, w.id, { rowSpan: defR });
              await this._commitCanvasLayout(ctx, nextLayout, { undoLabel: `Reset height to ${defR}r` });
            });
          }

          handle.addEventListener("pointerdown", (e) => {
            if (e.button !== undefined && e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            this._closeCanvasOverlays();
            try {
              handle.setPointerCapture?.(e.pointerId);
            } catch (_) {}

            const curW = (ctx.layout?.widgets || []).find((x) => x.id === w.id) || w;
            const startX = e.clientX;
            const startY = e.clientY;
            const startCol = Number(curW.colSpan) || 6;
            const startRow = Number(curW.rowSpan) || 2;
            const minCol = Math.max(3, Number(def?.minColSpan) || 3);
            const maxCol = Math.min(12, Number(def?.maxColSpan) || 12);
            const minRow = Math.max(1, Number(def?.minRowSpan) || 1);
            const maxRow = Math.min(6, Number(def?.maxRowSpan) || 6);
            const gridWidthPx = Math.max(320, grid.getBoundingClientRect().width || 1100);
            const gridCS = typeof getComputedStyle === "function" ? getComputedStyle(grid) : null;
            const rowGapPx = parseFloat(gridCS?.rowGap || "") || 18;
            const rowUnitPx = parseFloat(gridCS?.getPropertyValue("--at-row-unit") || "") || 152;
            const rowPitchPx = rowUnitPx + rowGapPx;

            let curCol = startCol;
            let curRow = startRow;

            tile.addClass("is-resizing");
            grid.classList.add("is-resizing-any");
            hud.addClass("is-visible");
            if (axis.includes("e")) setRulerActiveCols(curCol, true);

            const syncLive = () => {
              tile.style.setProperty("--at-col-span", String(curCol));
              tile.style.setProperty("--at-row-span", String(curRow));
              tile.setAttribute("data-col-span", String(curCol));
              tile.setAttribute("data-row-span", String(curRow));
              const wxEl = tile.querySelector(".at-wx-widget");
              if (wxEl) wxEl.setAttribute("data-wx-rows", String(Math.min(3, Math.max(1, curRow))));
              const liveSizeClass = this._resolveWidgetSizeClass(curCol, curRow, tile.clientWidth || 0);
              tile.setAttribute("data-size-class", liveSizeClass);
              if (spanBadgeEl) spanBadgeEl.setText(`${curCol}/12 × ${curRow}r`);
              hud.setText(`${curCol}/12 × ${curRow}r · ${this._formatSizeClassLabel(liveSizeClass)}`);
              if (axis.includes("e")) setRulerActiveCols(curCol, true);
            };
            syncLive();

            const onMove = (ev) => {
              const prevCol = curCol;
              const prevRow = curRow;
              if (axis.includes("e")) {
                curCol = CORE.snapPointerDeltaToColSpan(startCol, ev.clientX - startX, gridWidthPx, minCol, maxCol);
              }
              if (axis.includes("s")) {
                curRow = CORE.snapPointerDeltaToRowSpan(startRow, ev.clientY - startY, rowPitchPx, minRow, maxRow);
              }
              if (curCol !== prevCol || curRow !== prevRow) {
                this.plugin.playSound?.("click");
              }
              syncLive();
            };

            const finish = async () => {
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", finish);
              window.removeEventListener("pointercancel", finish);
              try {
                handle.releasePointerCapture?.(e.pointerId);
              } catch (_) {}
              tile.removeClass("is-resizing");
              grid.classList.remove("is-resizing-any");
              hud.removeClass("is-visible");
              setRulerActiveCols(0, false);
              if (curCol !== startCol || curRow !== startRow) {
                const nextLayout = CORE.resizeCanvasWidget(ctx.layout, w.id, {
                  colSpan: curCol,
                  rowSpan: curRow,
                });
                await this._commitCanvasLayout(ctx, nextLayout, {
                  undoLabel: `Resized to ${curCol}/12 × ${curRow}r`,
                });
              }
            };

            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", finish);
            window.addEventListener("pointercancel", finish);
          });
          return handle;
        };

        const wMinCol = Math.max(3, Number(def?.minColSpan) || 3);
        const wMaxCol = Math.min(12, Number(def?.maxColSpan) || 12);
        const wMinRow = Math.max(1, Number(def?.minRowSpan) || 1);
        const wMaxRow = Math.min(6, Number(def?.maxRowSpan) || 6);

        if (wMaxCol > wMinCol) {
          bindResizeHandle("e", "at-widget-resize-e", "Drag right edge to resize · Double-click to snap full/default");
        }
        if (w.type !== "hero" && wMaxRow > wMinRow) {
          bindResizeHandle("s", "at-widget-resize-s", "Drag bottom edge to resize · Double-click to reset height");
        }
        if (w.type !== "hero" && wMaxCol > wMinCol && wMaxRow > wMinRow) {
          bindResizeHandle("se", "at-widget-resize-se", "Drag corner to resize width and height");
        }
      } else if (w.collapsed) {
        const bar = tile.createDiv({ cls: "at-widget-collapsed-bar" });
        const tWrap = bar.createSpan({ cls: "at-widget-collapsed-title" });
        mountAtIcon(tWrap, def?.icon || "layout-bento", { size: 13.5, accent: true });
        tWrap.createSpan({ text: w.title || def?.label || w.type });
        const expBtn = bar.createEl("button", { cls: "at-sec-link", text: "Expand ↓", attr: { type: "button" } });
        expBtn.addEventListener("click", async () => {
          const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, w.id, { collapsed: false });
          await this._commitCanvasLayout(ctx, nextLayout);
        });
      }

      const body = tile.createDiv({ cls: "at-widget-body" });
      this._renderCanvasWidgetBody(body, data, w, ctx, initialSizeClass);

      // Reactive Size-Class & Reading-Capacity Observer: re-evaluates on real container width changes
      if (typeof ResizeObserver !== "undefined" && !isFrameless && !w.collapsed) {
        let roRaf = null;
        let lastSizeClass = initialSizeClass;
        let lastBooksSig = "";
        if (w.type === "books-reading") {
          const bkEl = body.querySelector?.(".at-books-panel");
          if (bkEl) {
            lastBooksSig = `${bkEl.getAttribute("data-books-cols") || ""}x${bkEl.getAttribute("data-books-rows") || ""}x${bkEl.getAttribute("data-books-cap") || ""}`;
          }
        }
        const ro = new ResizeObserver((entries) => {
          const entry = entries[0];
          const cw = entry?.contentRect?.width || tile.clientWidth || 0;
          if (cw <= 0 || !tile.isConnected) return;
          if (roRaf) cancelAnimationFrame(roRaf);
          roRaf = requestAnimationFrame(() => {
            roRaf = null;
            if (!tile.isConnected || tile.classList.contains("is-resizing")) return;
            const liveW = (ctx.layout?.widgets || []).find((x) => x.id === w.id) || w;
            const nextSc = this._resolveWidgetSizeClass(liveW.colSpan, liveW.rowSpan, cw);
            const sizeChanged = nextSc !== lastSizeClass;
            const prevSc = lastSizeClass;
            if (sizeChanged) {
              lastSizeClass = nextSc;
              tile.setAttribute("data-size-class", nextSc);
            }
            const desktopWide = typeof window === "undefined" || window.innerWidth > 720;
            const wasCompact = prevSc === "micro" || prevSc === "strip";
            const isCompact = nextSc === "micro" || nextSc === "strip";
            let needBooksReflow = false;
            if (liveW.type === "books-reading" && !isCompact && typeof CORE.computeReadingWidgetCapacity === "function") {
              const nextCap = CORE.computeReadingWidgetCapacity({
                colSpan: liveW.colSpan,
                rowSpan: liveW.rowSpan,
                containerWidth: cw,
                userMaxItems: Number(liveW.config?.maxItems) || 0,
                lockedMax: Boolean(liveW.config?.maxItemsLocked),
              });
              const nextBooksSig = `${nextCap.cols}x${nextCap.rows}x${nextCap.count}`;
              if (nextBooksSig !== lastBooksSig) {
                lastBooksSig = nextBooksSig;
                needBooksReflow = true;
              }
            }
            if (
              needBooksReflow ||
              (sizeChanged && desktopWide && (wasCompact || isCompact) && this._isAdaptiveCompactWidgetType(liveW.type))
            ) {
              body.classList.remove("at-spread", "single");
              body.empty();
              this._renderCanvasWidgetBody(body, this._cachedData || data, liveW, ctx, nextSc);
            }
          });
        });
        ro.observe(tile);
        if (typeof this._registerCleanup === "function") {
          this._registerCleanup(() => {
            if (roRaf) cancelAnimationFrame(roRaf);
            try {
              ro.disconnect();
            } catch (_) {}
          });
        }
      }
    }

    _renderWidgetCatalogDrawer(hostEl, ctx, bentoGridEl, rulerEl = null) {
      const s = this.plugin?.settings || {};

      const drawer = hostEl.createEl("aside", {
        cls: "at-widget-drawer",
        attr: { role: "complementary", "aria-label": "Widget Catalog" },
      });

      const head = drawer.createDiv({ cls: "at-widget-drawer-head" });
      head.createEl("h2", { cls: "at-widget-drawer-title", text: "Widget Catalog" });
      const closeBtn = head.createEl("button", {
        cls: "at-widget-drawer-close",
        attr: { type: "button", "data-action": "close-widget-catalog", "aria-label": "Close widget catalog" },
      });
      mountAtIcon(closeBtn, "close", { size: 14 });
      closeBtn.addEventListener("click", () => {
        this.canvasCatalogOpen = false;
        this._wasCanvasCatalogOpen = false;
        this._pendingCatalogInsertIndex = null;
        this._pendingCatalogColSpan = null;
        this.render({ preserveScroll: true });
      });

      const sticky = drawer.createDiv({ cls: "at-widget-drawer-sticky" });
      const searchWrap = sticky.createDiv({ cls: "at-widget-search-wrap" });
      const searchInp = searchWrap.createEl("input", {
        cls: "at-widget-drawer-search",
        type: "search",
        placeholder: "Search widgets…",
        attr: { "data-action": "catalog-search", "aria-label": "Search widgets" },
      });
      searchInp.value = String(this._canvasCatalogQuery || "");

      const clearBtn = searchWrap.createEl("button", {
        cls: "at-widget-search-clear",
        attr: { type: "button", "data-action": "catalog-search-clear", "aria-label": "Clear search", title: "Clear search" },
      });
      mountAtIcon(clearBtn, "close", { size: 12 });
      const syncClearBtn = () => {
        clearBtn.style.display = searchInp.value ? "inline-flex" : "none";
      };
      syncClearBtn();

      const catsRow = sticky.createDiv({ cls: "at-widget-drawer-cats" });
      if (!this._canvasCatalogCat) this._canvasCatalogCat = "all";

      const body = drawer.createDiv({ cls: "at-widget-drawer-body" });
      const grid = body.createDiv({ cls: "at-widget-catalog-grid" });

      const existingCounts = new Map();
      for (const w of ctx.layout.widgets || []) {
        existingCounts.set(w.type, (existingCounts.get(w.type) || 0) + 1);
      }

      const computeCounts = (queryStr) => {
        if (typeof CORE.computeCatalogCategoryCounts === "function") {
          const res = CORE.computeCatalogCategoryCounts(s, queryStr);
          if (res && typeof res === "object") {
            return res.counts && typeof res.counts === "object" ? res.counts : res;
          }
        }
        const q = String(queryStr || "").trim().toLowerCase();
        const catalog = Array.isArray(CORE.CANVAS_WIDGET_CATALOG) ? CORE.CANVAS_WIDGET_CATALOG : [];
        const counts = {
          all: 0,
          planning: 0,
          focus: 0,
          capture: 0,
          creative: 0,
          library: 0,
          knowledge: 0,
          system: 0,
          layout: 0,
        };
        for (const def of catalog) {
          const matchQ =
            !q ||
            String(def.label || "").toLowerCase().includes(q) ||
            String(def.description || "").toLowerCase().includes(q) ||
            String(def.type || "").toLowerCase().includes(q) ||
            String(def.category || "").toLowerCase().includes(q);
          if (!matchQ) continue;
          const avail =
            typeof CORE.isCanvasWidgetAvailable === "function" ? CORE.isCanvasWidgetAvailable(def.type, s) : true;
          if (!avail) continue;
          counts.all += 1;
          const key = def.category === "header" ? "layout" : def.category;
          if (Object.prototype.hasOwnProperty.call(counts, key)) counts[key] += 1;
        }
        return counts;
      };

      const catBtns = [];
      const syncCategoryCounts = () => {
        const counts = computeCounts(this._canvasCatalogQuery || "");
        for (const [cid, _btn, countEl] of catBtns) {
          const n = Number(counts?.[cid]) || 0;
          countEl.textContent = `(${n})`;
        }
      };

      const renderCards = () => {
        syncCategoryCounts();
        grid.empty();
        const q = String(this._canvasCatalogQuery || "").trim().toLowerCase();
        const activeCat = String(this._canvasCatalogCat || "all").toLowerCase();
        const catalog = Array.isArray(CORE.CANVAS_WIDGET_CATALOG) ? CORE.CANVAS_WIDGET_CATALOG : [];

        // Quiet pinned "Recommended for your craft" shelf when an active Craft Pack is selected
        const activePackId = String(s.activeCraftPack || "").trim();
        if (
          activePackId &&
          activeCat === "all" &&
          typeof CORE.getCraftPackStage === "function" &&
          typeof CORE.getCraftPackRecommendedWidgets === "function"
        ) {
          const pair = CORE.getCraftPackStage(activePackId, s.activeLifeStage || "");
          const recs = CORE.getCraftPackRecommendedWidgets(activePackId, s.activeLifeStage || "").filter((rec) => {
            if (!rec || !rec.type) return false;
            if (typeof CORE.isCanvasWidgetAvailable === "function" && !CORE.isCanvasWidgetAvailable(rec.type, s)) return false;
            if (!q) return true;
            return (
              String(rec.label || "").toLowerCase().includes(q) ||
              String(rec.badge || "").toLowerCase().includes(q) ||
              String(rec.type || "").toLowerCase().includes(q)
            );
          });
          if (pair?.pack && recs.length > 0) {
            const shelf = grid.createDiv({
              cls: "at-widget-craft-shelf",
              attr: { "data-craft-pack": pair.pack.id },
            });
            shelf.style.cssText =
              "grid-column:1/-1;display:flex;flex-direction:column;gap:7px;padding:10px;border-radius:11px;border:1px solid var(--at-accent-border,rgba(217,132,78,0.34));background:var(--at-accent-soft,rgba(217,132,78,0.08));margin-bottom:4px;";
            const shelfHead = shelf.createDiv({ cls: "at-widget-craft-shelf-head" });
            shelfHead.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;";
            const shelfTitleWrap = shelfHead.createDiv();
            shelfTitleWrap.style.cssText = "display:inline-flex;align-items:center;gap:6px;min-width:0;";
            mountAtIcon(shelfTitleWrap, pair.pack.icon || "compass", { size: 12.5, accent: true });
            const shelfLbl = shelfTitleWrap.createSpan({ text: "Recommended for your craft" });
            shelfLbl.style.cssText = "font-size:11px;font-weight:650;letter-spacing:0.04em;text-transform:uppercase;";
            const shelfPill = shelfHead.createSpan({
              text: `${pair.pack.shortName}${pair.stage ? ` · ${pair.stage.label}` : ""}`,
            });
            shelfPill.style.cssText = "font-size:10px;opacity:0.72;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";

            const shelfList = shelf.createDiv({ cls: "at-widget-craft-shelf-list" });
            shelfList.style.cssText = "display:flex;flex-direction:column;gap:5px;";

            for (const rec of recs.slice(0, 4)) {
              const def = catalog.find((d) => d.type === rec.type);
              if (!def) continue;
              const recCount = existingCounts.get(def.type) || 0;
              const locked = !def.allowMultiple && recCount > 0;
              const row = shelfList.createDiv({
                cls: "at-widget-craft-row",
                attr: { "data-craft-widget-type": def.type },
              });
              row.style.cssText =
                "display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 8px;border-radius:8px;border:1px solid rgba(128,128,128,0.16);background:var(--at-surface,rgba(20,20,24,0.45));";
              const rLeft = row.createDiv();
              rLeft.style.cssText = "display:flex;align-items:center;gap:7px;min-width:0;flex:1 1 auto;";
              mountAtIcon(rLeft, def.icon || "layout-bento", { size: 13.5, accent: true });
              const rText = rLeft.createDiv();
              rText.style.cssText = "min-width:0;";
              const rName = rText.createDiv({ text: rec.label || def.label });
              rName.style.cssText = "font-size:12px;font-weight:580;line-height:1.25;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;";
              const rMeta = rText.createDiv({
                text: `${rec.badge ? `${rec.badge} · ` : ""}${rec.colSpan || def.defaultColSpan}/12 · ${rec.rowSpan || def.defaultRowSpan}r`,
              });
              rMeta.style.cssText = "font-size:10px;opacity:0.64;font-variant-numeric:tabular-nums;";

              const rBtn = row.createEl("button", {
                cls: `at-widget-catalog-add${locked ? " is-added" : ""}`,
                attr: {
                  type: "button",
                  "data-action": "add-craft-widget",
                  "data-widget-type": def.type,
                },
              });
              if (locked) {
                setAtButtonContent(rBtn, "check", "Added", { size: 11 });
                rBtn.disabled = true;
              } else {
                setAtButtonContent(rBtn, "plus", "Add", { size: 11 });
                rBtn.addEventListener("click", async (ev) => {
                  ev.stopPropagation();
                  this._canvasCatalogScrollTop = body.scrollTop;
                  const addOpts = {
                    colSpan: rec.colSpan || def.defaultColSpan,
                    rowSpan: rec.rowSpan || def.defaultRowSpan,
                    config: rec.config || {},
                  };
                  let res = null;
                  if (Number.isFinite(this._pendingCatalogInsertIndex)) {
                    const idx = this._pendingCatalogInsertIndex;
                    this._pendingCatalogInsertIndex = null;
                    this._pendingCatalogColSpan = null;
                    res =
                      typeof CORE.insertCanvasWidgetAt === "function"
                        ? CORE.insertCanvasWidgetAt(ctx.layout, def.type, idx, addOpts)
                        : CORE.addCanvasWidget(ctx.layout, def.type, Object.assign({ index: idx }, addOpts));
                  } else {
                    res = CORE.addCanvasWidget(ctx.layout, def.type, addOpts);
                  }
                  if (!res?.widget) return;
                  this._selectedWidgetId = res.widget.id;
                  await this._commitCanvasLayout(ctx, res.layout, {
                    undoLabel: `Added ${rec.label || def.label}`,
                    historyLabel: `Added ${rec.label || def.label}`,
                    scrollToWidgetId: res.widget.id,
                    pulseWidgetId: res.widget.id,
                    scrollBlock: "center",
                  });
                });
              }
            }
          }
        }

        const matches = catalog.filter((def) => {
          if (activeCat !== "all") {
            const catMatch =
              activeCat === "layout"
                ? def.category === "layout" || def.category === "header"
                : def.category === activeCat;
            if (!catMatch) return false;
          }
          if (!q) return true;
          return (
            String(def.label || "").toLowerCase().includes(q) ||
            String(def.description || "").toLowerCase().includes(q) ||
            String(def.type || "").toLowerCase().includes(q) ||
            String(def.category || "").toLowerCase().includes(q)
          );
        });

        if (matches.length === 0) {
          const emp = grid.createDiv({ cls: "at-w-empty" });
          emp.createSpan({ cls: "at-panel-meta", text: "No matching widgets" });
          return;
        }

        const isAvail = (def) =>
          typeof CORE.isCanvasWidgetAvailable === "function" ? CORE.isCanvasWidgetAvailable(def.type, s) : true;
        const offSpaceDefs = matches.filter((def) => !isAvail(def));
        const onSpaceDefs = matches.filter((def) => isAvail(def));

        for (const def of onSpaceDefs) {
          const count = existingCounts.get(def.type) || 0;
          const isLockedSingleton = !def.allowMultiple && count > 0;
          const card = grid.createDiv({
            cls: `at-widget-catalog-card${isLockedSingleton ? "" : " is-draggable"}`,
            attr: {
              "data-catalog-type": def.type,
              "data-catalog-category": def.category,
            },
          });

          const top = card.createDiv({ cls: "at-widget-catalog-card-top" });
          const icoBox = top.createSpan({ cls: "at-widget-cat-ico" });
          mountAtIcon(icoBox, def.icon || "layout-bento", { size: 16, accent: true });

          const info = top.createDiv({ cls: "at-widget-catalog-info" });
          info.createDiv({ cls: "at-widget-catalog-name", text: def.label });
          info.createDiv({ cls: "at-widget-catalog-desc", text: def.description });

          const foot = card.createDiv({ cls: "at-widget-catalog-foot" });
          const metaLeft = foot.createDiv({ cls: "at-widget-catalog-meta-left" });
          if (!isLockedSingleton) {
            const gripCue = metaLeft.createSpan({ cls: "at-widget-catalog-grip", attr: { "aria-hidden": "true" } });
            mountAtIcon(gripCue, "grip", { size: 12 });
          }
          metaLeft.createSpan({
            cls: "at-widget-catalog-span",
            text: `${def.defaultColSpan}/12 · ${def.defaultRowSpan}r`,
          });

          const btn = foot.createEl("button", {
            cls: `at-widget-catalog-add${isLockedSingleton ? " is-added" : ""}`,
            attr: {
              type: "button",
              "data-action": "add-widget",
              "data-widget-type": def.type,
            },
          });
          if (isLockedSingleton) {
            setAtButtonContent(btn, "check", "Added", { size: 11.5 });
            btn.disabled = true;
          } else if (count > 0 && def.allowMultiple) {
            setAtButtonContent(btn, "plus", "Add Another", { size: 11.5 });
          } else {
            setAtButtonContent(btn, "plus", "Add", { size: 11.5 });
          }

          if (!isLockedSingleton) {
            card.addEventListener("dragstart", (ev) => ev.preventDefault());

            btn.addEventListener("click", async (ev) => {
              ev.stopPropagation();
              this._canvasCatalogScrollTop = body.scrollTop;
              let res = null;
              if (Number.isFinite(this._pendingCatalogInsertIndex)) {
                const targetIdx = this._pendingCatalogInsertIndex;
                const gapCols = Number(this._pendingCatalogColSpan) || 0;
                const insertOpts = {};
                if (gapCols >= 3) {
                  const minC = Math.max(3, Number(def.minColSpan) || 3);
                  const maxC = Math.min(12, Number(def.maxColSpan) || 12);
                  insertOpts.colSpan = Math.max(minC, Math.min(maxC, gapCols));
                }
                this._pendingCatalogInsertIndex = null;
                this._pendingCatalogColSpan = null;
                res =
                  typeof CORE.insertCanvasWidgetAt === "function"
                    ? CORE.insertCanvasWidgetAt(ctx.layout, def.type, targetIdx, insertOpts)
                    : CORE.addCanvasWidget(ctx.layout, def.type, Object.assign({ index: targetIdx }, insertOpts));
              } else {
                res = CORE.addCanvasWidget(ctx.layout, def.type);
              }
              if (!res?.widget) return;
              this._selectedWidgetId = res.widget.id;
              await this._commitCanvasLayout(ctx, res.layout, {
                undoLabel: `Added ${def.label}`,
                historyLabel: `Added ${def.label}`,
                scrollToWidgetId: res.widget.id,
                pulseWidgetId: res.widget.id,
                scrollBlock: "center",
              });
            });

            // Bulletproof Pointer Drag-and-Drop Handoff (Catalog Drawer -> Live Bento Grid Reflow)
            if (bentoGridEl) {
              card.addEventListener("pointerdown", (e) => {
                if (e.button !== undefined && e.button !== 0) return;
                if (e.target.closest("button")) return;
                const startX = e.clientX;
                const startY = e.clientY;
                let lastX = startX;
                let lastY = startY;
                let dragging = false;
                let ghostEl = null;
                let slotEl = null;
                let stopScroll = null;
                let lastDropIndex = ctx.layout.widgets.length;
                let lastCatalogDropInfo = null;
                const itemSpec = {
                  type: def.type,
                  colSpan: def.defaultColSpan || 6,
                  rowSpan: def.defaultRowSpan || 1,
                };

                const updateDragPreview = (px, py) => {
                  if (!slotEl) return;
                  const { insertIndex, insertBeforeNode, dropInfo, preview } = this._resolveDropTargetAndPreview(
                    bentoGridEl,
                    ctx.layout,
                    itemSpec,
                    px,
                    py,
                    null
                  );
                  lastDropIndex = insertIndex;
                  lastCatalogDropInfo = dropInfo;
                  const pSlot = preview?.previewSlot || null;
                  this._updateDropSlotContent(slotEl, def.label, pSlot, itemSpec.colSpan, insertIndex, preview);
                  this._applyDirectionalDropHighlight(bentoGridEl, dropInfo, preview);
                  this._runFlipMove(bentoGridEl, slotEl, insertBeforeNode, null);
                  const cStart = pSlot?.colStart || 1;
                  const cEnd = pSlot?.colEnd || Math.min(12, cStart + (pSlot?.colSpan || itemSpec.colSpan) - 1);
                  this._setRulerRange(bentoGridEl, rulerEl, cStart, cEnd, true, "drag");
                };

                const onMove = (ev) => {
                  lastX = ev.clientX;
                  lastY = ev.clientY;
                  if (!dragging) {
                    if (Math.hypot(lastX - startX, lastY - startY) < 6) return;
                    dragging = true;
                    window.getSelection?.()?.removeAllRanges?.();
                    document.body?.classList?.add("at-widget-dragging");
                    drawer.classList.add("is-dragging-out");
                    bentoGridEl.classList.add("is-dragging-over", "is-canvas-dragging");

                    ghostEl = document.createElement("div");
                    ghostEl.className = "at-widget-drag-ghost is-catalog-ghost";
                    ghostEl.style.position = "fixed";
                    ghostEl.style.width = "268px";
                    ghostEl.style.left = `${Math.round(lastX - 134)}px`;
                    ghostEl.style.top = `${Math.round(lastY - 26)}px`;
                    const gIco = document.createElement("span");
                    gIco.className = "at-widget-cat-ico";
                    mountAtIcon(gIco, def.icon || "layout-bento", { size: 14, accent: true });
                    const gTitle = document.createElement("span");
                    gTitle.className = "at-catalog-ghost-title";
                    gTitle.textContent = def.label;
                    const gSpan = document.createElement("span");
                    gSpan.className = "at-widget-badge";
                    gSpan.textContent = `${itemSpec.colSpan}/12`;
                    ghostEl.appendChild(gIco);
                    ghostEl.appendChild(gTitle);
                    ghostEl.appendChild(gSpan);
                    hostEl.appendChild(ghostEl);

                    slotEl = document.createElement("div");
                    slotEl.className = "at-widget-drop-slot";
                    slotEl.style.setProperty("--at-col-span", String(itemSpec.colSpan));
                    slotEl.style.setProperty("--at-slot-height", `${Math.max(108, Math.min(220, itemSpec.rowSpan * 108))}px`);
                    updateDragPreview(lastX, lastY);

                    stopScroll = this._startEdgeAutoScroll(bentoGridEl, () => lastY);
                  }
                  ev.preventDefault();
                  if (ghostEl) {
                    ghostEl.style.left = `${Math.round(lastX - 134)}px`;
                    ghostEl.style.top = `${Math.round(lastY - 26)}px`;
                  }
                  updateDragPreview(lastX, lastY);
                };

                const onUp = async (ev) => {
                  window.removeEventListener("pointermove", onMove);
                  window.removeEventListener("pointerup", onUp);
                  window.removeEventListener("pointercancel", onUp);
                  if (!dragging) return;
                  const cancelled = ev?.type === "pointercancel";
                  document.body?.classList?.remove("at-widget-dragging");
                  drawer.classList.remove("is-dragging-out");
                  bentoGridEl.classList.remove("is-dragging-over", "is-canvas-dragging");
                  this._clearDirectionalDropHighlights(bentoGridEl);
                  this._setRulerRange(bentoGridEl, rulerEl, 0, 0, false, "drag");
                  if (stopScroll) stopScroll();
                  if (ghostEl) ghostEl.remove();

                  const gRect = bentoGridEl.getBoundingClientRect();
                  const droppedInGrid =
                    lastX >= gRect.left - 48 &&
                    lastX <= gRect.right + 48 &&
                    lastY >= gRect.top - 64 &&
                    lastY <= gRect.bottom + 100;

                  let dropIdx = lastDropIndex;
                  if (slotEl && slotEl.parentNode === bentoGridEl) {
                    const nodes = Array.from(bentoGridEl.children).filter(
                      (el) => el === slotEl || el.classList.contains("at-bento-widget")
                    );
                    const idx = nodes.indexOf(slotEl);
                    if (idx >= 0) dropIdx = idx;
                    slotEl.remove();
                  }

                  if (!cancelled && droppedInGrid) {
                    this._canvasCatalogScrollTop = body.scrollTop;
                    this._pendingCatalogInsertIndex = null;
                    this._pendingCatalogColSpan = null;
                    const res =
                      lastCatalogDropInfo && typeof CORE.applyCanvasCatalogSpatialDrop === "function"
                        ? CORE.applyCanvasCatalogSpatialDrop(ctx.layout, def.type, lastCatalogDropInfo)
                        : typeof CORE.insertCanvasWidgetAt === "function"
                        ? CORE.insertCanvasWidgetAt(ctx.layout, def.type, dropIdx)
                        : CORE.addCanvasWidget(ctx.layout, def.type, { index: dropIdx });
                    if (res?.widget) {
                      this._selectedWidgetId = res.widget.id;
                      await this._commitCanvasLayout(ctx, res.layout, {
                        undoLabel: `Added ${def.label}`,
                        historyLabel: `Added ${def.label}`,
                        scrollToWidgetId: res.widget.id,
                        pulseWidgetId: res.widget.id,
                        scrollBlock: "center",
                      });
                    }
                  }
                };

                window.addEventListener("pointermove", onMove);
                window.addEventListener("pointerup", onUp);
                window.addEventListener("pointercancel", onUp);
              });
            }
          }
        }

        if (offSpaceDefs.length > 0) {
          this._renderCatalogMoreSpaces(grid, ctx, offSpaceDefs, body);
        }
      };

      const initialCounts = computeCounts(this._canvasCatalogQuery || "");
      for (const cat of AT_CANVAS_CATALOG_CATEGORIES) {
        const active = this._canvasCatalogCat === cat.id;
        const cb = catsRow.createEl("button", {
          cls: `at-widget-cat-pill${active ? " is-active" : ""}`,
          attr: { type: "button", "data-catalog-cat": cat.id, "aria-pressed": active ? "true" : "false" },
        });
        cb.createSpan({ cls: "at-widget-cat-label", text: cat.label });
        const countEl = cb.createSpan({
          cls: "at-widget-cat-count",
          text: `(${Number(initialCounts?.[cat.id]) || 0})`,
        });
        catBtns.push([cat.id, cb, countEl]);
        cb.addEventListener("click", () => {
          this._canvasCatalogCat = cat.id;
          for (const [cid, el] of catBtns) {
            el.classList.toggle("is-active", cid === cat.id);
            el.setAttribute("aria-pressed", cid === cat.id ? "true" : "false");
          }
          renderCards();
        });
      }

      searchInp.addEventListener("input", () => {
        this._canvasCatalogQuery = searchInp.value;
        syncClearBtn();
        renderCards();
      });
      clearBtn.addEventListener("click", () => {
        this._canvasCatalogQuery = "";
        searchInp.value = "";
        syncClearBtn();
        renderCards();
        searchInp.focus();
      });

      const onCatalogSlash = (ev) => {
        if (ev.key === "/" && !ev.metaKey && !ev.ctrlKey && !ev.altKey && drawer.isConnected) {
          const t = (ev.target?.tagName || "").toUpperCase();
          if (t !== "INPUT" && t !== "TEXTAREA" && t !== "SELECT" && !ev.target?.isContentEditable) {
            ev.preventDefault();
            ev.stopPropagation();
            searchInp.focus();
          }
        }
      };
      window.addEventListener("keydown", onCatalogSlash, true);
      if (typeof this._registerCleanup === "function") {
        this._registerCleanup(() => {
          window.removeEventListener("keydown", onCatalogSlash, true);
          document.body?.classList?.remove("at-widget-dragging");
        });
      }

      renderCards();
      if (this._canvasCatalogScrollTop > 0) {
        body.scrollTop = this._canvasCatalogScrollTop;
      }
    }

    _resolveWidgetSizeClass(colSpan, rowSpan, containerWidth = 0) {
      const cols = Math.max(3, Math.min(12, Math.round(Number(colSpan) || 6)));
      const rows = Math.max(1, Math.min(6, Math.round(Number(rowSpan) || 2)));
      const fallback = (cw) => {
        const hasW = Number.isFinite(cw) && cw > 0;
        if (rows === 1) return (hasW ? cw <= 380 : cols <= 4) ? "micro" : "strip";
        if (rows >= 3) {
          if (hasW) return cw <= 460 ? "tall" : cw <= 660 ? "square" : "stage";
          return cols <= 5 ? "tall" : cols === 6 ? "square" : "stage";
        }
        return (hasW ? cw <= 620 : cols <= 6) ? "square" : "stage";
      };
      const spanClass =
        typeof CORE.resolveWidgetSizeClass === "function"
          ? CORE.resolveWidgetSizeClass(cols, rows, 0)
          : fallback(0);
      const cw = Number(containerWidth) || 0;
      if (cw <= 0) return spanClass;
      const widthClass =
        typeof CORE.resolveWidgetSizeClass === "function"
          ? CORE.resolveWidgetSizeClass(cols, rows, cw)
          : fallback(cw);
      if (rows === 1) {
        return spanClass === "micro" || widthClass === "micro" ? "micro" : "strip";
      }
      const rank = { tall: 0, square: 1, stage: 2 };
      const rSpan = rank[spanClass] ?? 1;
      const rWidth = rank[widthClass] ?? 1;
      return rWidth < rSpan ? widthClass : spanClass;
    }

    _formatSizeClassLabel(sizeClass) {
      return (
        {
          micro: "Micro",
          strip: "Strip",
          square: "Square",
          tall: "Tall",
          stage: "Stage",
        }[String(sizeClass || "").toLowerCase()] || "Square"
      );
    }

    _getWidgetQuickRowStops(type, def = null) {
      if (typeof CORE.getWidgetQuickRowStops === "function") {
        const stops = CORE.getWidgetQuickRowStops(type);
        if (Array.isArray(stops) && stops.length > 0) return stops;
      }
      const d = def || (typeof CORE.getCanvasWidgetDef === "function" ? CORE.getCanvasWidgetDef(type) : null);
      const minR = Math.max(1, Number(d?.minRowSpan) || 1);
      const maxR = Math.min(6, Number(d?.maxRowSpan) || 4);
      return [1, 2, 3, 4]
        .filter((r) => r >= minR && r <= maxR)
        .map((r) => ({ rows: r, label: `${r}r` }));
    }

    _isAdaptiveCompactWidgetType(type) {
      return new Set([
        "tasks",
        "schedule",
        "projects",
        "books-reading",
        "content-pipeline",
        "bookmarks",
        "gallery-pinboard",
        "habits",
        "recent-pinned",
        "resurface",
        "quick-jot",
        "email-triage",
        "homelab-vitals",
        "note-embed",
        "areas",
      ]).has(String(type || ""));
    }

    _mountAdaptiveStepper(panel, items, renderSlide, opts = {}) {
      if (!this._adaptiveStepperState) this._adaptiveStepperState = new Map();
      const widgetId = String(opts.widgetId || opts.title || "adp");
      const list = Array.isArray(items) ? items : [];
      const total = list.length;

      const head = panel.createDiv({ cls: "at-adp-head" });
      const titleGrp = head.createDiv({ cls: "at-adp-title-grp" });
      titleGrp.createEl("h3", { cls: "at-w-title at-adp-title", text: String(opts.title || "").trim() || "Widget" });
      if (opts.countText !== undefined && opts.countText !== null && String(opts.countText) !== "") {
        titleGrp.createSpan({
          cls: `at-adp-count${opts.countAccent ? " is-accent" : ""}`,
          text: String(opts.countText),
        });
      } else if (total > 0) {
        titleGrp.createSpan({ cls: "at-adp-count", text: String(total) });
      }

      const nav = head.createDiv({ cls: "at-adp-step-nav", attr: { role: "group", "aria-label": `${opts.title || "Item"} navigation` } });
      const prevBtn = nav.createEl("button", {
        cls: "at-adp-step-btn",
        text: "‹",
        attr: { type: "button", "data-adp-step": "prev", "aria-label": "Previous item", title: "Previous" },
      });
      const cntEl = nav.createSpan({
        cls: "at-adp-step-cnt",
        text: total > 0 ? `1/${total}` : "0/0",
        attr: { "aria-live": "polite", "data-adp-step-count": "true" },
      });
      const nextBtn = nav.createEl("button", {
        cls: "at-adp-step-btn",
        text: "›",
        attr: { type: "button", "data-adp-step": "next", "aria-label": "Next item", title: "Next" },
      });

      const stage = panel.createDiv({
        cls: "at-adp-step-stage",
        attr: { tabindex: total > 1 ? "0" : "-1" },
      });

      if (total === 0) {
        prevBtn.disabled = true;
        nextBtn.disabled = true;
        nav.addClass("is-empty");
        const emp = stage.createDiv({ cls: "at-adp-empty" });
        emp.createSpan({ cls: "at-panel-meta", text: opts.emptyText || "Nothing here yet." });
        if (opts.emptyCtaLabel && typeof opts.onEmptyCta === "function") {
          const cta = emp.createEl("button", {
            cls: "at-mini-btn ghost",
            text: opts.emptyCtaLabel,
            attr: { type: "button" },
          });
          cta.addEventListener("click", (e) => {
            e.stopPropagation();
            opts.onEmptyCta();
          });
        }
        return { head, stage };
      }

      const rawIdx = Number(this._adaptiveStepperState.get(widgetId) || 0);
      let idx = Math.max(0, Math.min(total - 1, Number.isFinite(rawIdx) ? rawIdx : 0));

      const paint = () => {
        this._adaptiveStepperState.set(widgetId, idx);
        cntEl.setText(`${idx + 1}/${total}`);
        prevBtn.disabled = total <= 1;
        nextBtn.disabled = total <= 1;
        stage.empty();
        renderSlide(stage, list[idx], idx, {
          total,
          step: (delta) => {
            if (total <= 1) return;
            idx = ((idx + delta) % total + total) % total;
            paint();
          },
        });
      };

      const move = (delta) => {
        if (total <= 1) return;
        idx = ((idx + delta) % total + total) % total;
        this.plugin?.playSound?.("click");
        paint();
      };

      prevBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        move(-1);
      });
      nextBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        move(1);
      });
      stage.addEventListener("keydown", (e) => {
        if (total <= 1) return;
        const tag = (e.target?.tagName || "").toUpperCase();
        if (tag === "INPUT" || tag === "TEXTAREA") return;
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          move(-1);
        } else if (e.key === "ArrowRight") {
          e.preventDefault();
          move(1);
        }
      });

      paint();
      return { head, stage, move };
    }

    _mountAdaptiveRail(panel, items, renderChip, opts = {}) {
      const list = Array.isArray(items) ? items : [];
      const head = panel.createDiv({ cls: "at-adp-head" });
      const titleGrp = head.createDiv({ cls: "at-adp-title-grp" });
      titleGrp.createEl("h3", { cls: "at-w-title at-adp-title", text: String(opts.title || "").trim() || "Widget" });
      if (opts.countText !== undefined && opts.countText !== null && String(opts.countText) !== "") {
        titleGrp.createSpan({
          cls: `at-adp-count${opts.countAccent ? " is-accent" : ""}`,
          text: String(opts.countText),
        });
      } else if (list.length > 0) {
        titleGrp.createSpan({ cls: "at-adp-count", text: String(list.length) });
      }

      const rightActs = head.createDiv({ cls: "at-adp-head-acts" });
      const nav = rightActs.createDiv({
        cls: "at-adp-rail-nav",
        attr: { role: "group", "aria-label": `Scroll ${opts.title || "rail"}` },
      });
      const prevBtn = nav.createEl("button", {
        cls: "at-adp-rail-btn at-adp-rail-prev",
        text: "‹",
        attr: { type: "button", "data-adp-rail": "prev", "aria-label": "Scroll left", title: "Scroll left" },
      });
      const nextBtn = nav.createEl("button", {
        cls: "at-adp-rail-btn at-adp-rail-next",
        text: "›",
        attr: { type: "button", "data-adp-rail": "next", "aria-label": "Scroll right", title: "Scroll right" },
      });

      if (opts.linkLabel && typeof opts.onLink === "function") {
        const linkBtn = rightActs.createEl("button", {
          cls: "at-sec-link at-adp-link",
          text: opts.linkLabel,
          attr: { type: "button" },
        });
        linkBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          opts.onLink();
        });
      }

      if (list.length === 0) {
        nav.addClass("is-hidden");
        const emp = panel.createDiv({ cls: "at-adp-empty" });
        emp.createSpan({ cls: "at-panel-meta", text: opts.emptyText || "Nothing here yet." });
        if (opts.emptyCtaLabel && typeof opts.onEmptyCta === "function") {
          const cta = emp.createEl("button", {
            cls: "at-mini-btn ghost",
            text: opts.emptyCtaLabel,
            attr: { type: "button" },
          });
          cta.addEventListener("click", (e) => {
            e.stopPropagation();
            opts.onEmptyCta();
          });
        }
        return { head, track: null };
      }

      const { shell, track } = createAtelierRail(panel, {
        axis: "x",
        size: "compact",
        shellCls: `at-adp-rail-shell${opts.shellCls ? ` ${opts.shellCls}` : ""}`,
        trackCls: `at-adp-rail-track${opts.trackCls ? ` ${opts.trackCls}` : ""}`,
      });

      list.forEach((item, idx) => {
        renderChip(track, item, idx);
      });

      const syncNav = () => {
        if (!track.isConnected) return;
        const maxScroll = Math.max(0, track.scrollWidth - track.clientWidth);
        const overflows = maxScroll > 4;
        nav.classList.toggle("is-hidden", !overflows);
        prevBtn.disabled = track.scrollLeft <= 2;
        nextBtn.disabled = track.scrollLeft >= maxScroll - 2;
        shell.setAttribute("data-fade-overflow", overflows ? "true" : "false");
        shell.setAttribute("data-fade-left", track.scrollLeft > 4 ? "true" : "false");
        shell.setAttribute("data-fade-right", track.scrollLeft < maxScroll - 4 ? "true" : "false");
      };

      const scrollByDir = (dir) => {
        const reduced =
          typeof window !== "undefined" &&
          typeof window.matchMedia === "function" &&
          window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const step = Math.max(180, Math.round((track.clientWidth || 320) * 0.72));
        track.scrollBy({ left: dir * step, behavior: reduced ? "auto" : "smooth" });
      };

      prevBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        scrollByDir(-1);
      });
      nextBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        scrollByDir(1);
      });
      track.addEventListener("scroll", syncNav, { passive: true });
      track.addEventListener(
        "wheel",
        (e) => {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && track.scrollWidth > track.clientWidth + 4) {
            e.preventDefault();
            track.scrollLeft += e.deltaY;
          }
        },
        { passive: false }
      );

      requestAnimationFrame(syncNav);
      if (typeof ResizeObserver !== "undefined") {
        const railRo = new ResizeObserver(syncNav);
        railRo.observe(track);
        if (typeof this._registerCleanup === "function") {
          this._registerCleanup(() => {
            try {
              railRo.disconnect();
            } catch (_) {}
          });
        }
      }
      return { head, shell, track, syncNav };
    }

    _renderAdaptiveCompactWidget(body, data, widget, ctx, sizeClass) {
      const isMicro = sizeClass === "micro";
      const s = this.plugin?.settings || {};
      const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
      const now = window.moment();
      const todayStr = now.format("YYYY-MM-DD");
      const tf = s.timeFormat || "12h";

      const panel = body.createDiv({
        cls: `at-panel at-adp-panel ${isMicro ? "at-adp-micro-panel" : "at-adp-strip-panel"} is-adp-${widget.type}`,
        attr: { "data-adp-mode": sizeClass },
      });

      const formatDue = (due) => {
        if (!due) return "";
        if (due === todayStr) return "Today";
        const m = window.moment(due, "YYYY-MM-DD", true);
        if (!m.isValid()) return String(due);
        if (m.isBefore(now, "day")) return "Overdue";
        return m.format("MMM D");
      };

      const formatTime = (tStr) => {
        if (!tStr) return "";
        if (typeof CORE.formatTimeDisplay === "function") return CORE.formatTimeDisplay(tStr, tf);
        return String(tStr);
      };

      switch (widget.type) {
        case "tasks": {
          const scope = String(cfg.scope || cfg.filter || "today").toLowerCase();
          const allOpen = Array.isArray(data.openTasks) ? data.openTasks.filter((t) => !t.isEmail) : [];
          let pool;
          if (scope === "all") pool = allOpen.slice();
          else if (scope === "overdue") pool = allOpen.filter((t) => t.due && t.due < todayStr);
          else if (scope === "high" || scope === "priority") pool = allOpen.filter((t) => t.priority === "high" || t.priority === "urgent");
          else if (scope === "today" && typeof CORE.filterOverviewTasks === "function") pool = CORE.filterOverviewTasks(allOpen);
          else pool = allOpen.slice();
          if (pool.length === 0 && scope !== "all") pool = allOpen.slice();
          const items = pool.slice(0, Math.max(8, Number(cfg.maxItems) || 12));
          const title = String(widget.title || "").trim() || "Tasks";

          const buildTaskNode = (host, t, compactChip) => {
            const itemEl = host.createDiv({
              cls: compactChip ? "at-adp-chip at-adp-task-chip" : "at-adp-focus-item at-adp-task-slide",
            });
            const cb = itemEl.createEl("button", {
              cls: "at-adp-check-btn",
              attr: { type: "button", "aria-label": `Complete ${t.text || "task"}`, "data-adp-check": "true" },
            });
            mountAtIcon(cb, "check", { size: 11 });
            cb.addEventListener("click", (e) => {
              e.stopPropagation();
              cb.addClass("is-checked");
              if (typeof this.toggleTask === "function") {
                this.toggleTask(t, itemEl);
              }
            });
            const copy = itemEl.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-title", text: String(t.text || "Untitled task") });
            const dueLbl = formatDue(t.due);
            const metaBits = [dueLbl, t.priority === "high" || t.priority === "urgent" ? "High" : ""].filter(Boolean);
            if (metaBits.length > 0) {
              const metaRow = copy.createDiv({ cls: "at-adp-meta-row" });
              for (const bit of metaBits) {
                metaRow.createSpan({
                  cls: `at-adp-pill${bit === "Overdue" ? " is-warn" : bit === "Today" || bit === "High" ? " is-accent" : ""}`,
                  text: bit,
                });
              }
            }
            if (t.file) {
              itemEl.addEventListener("click", () => this.openPath?.(t.file, true));
            }
          };

          if (isMicro) {
            this._mountAdaptiveStepper(panel, items, (stage, t) => buildTaskNode(stage, t, false), {
              widgetId: widget.id,
              title,
              emptyText: "All clear.",
              emptyCtaLabel: "+ Task",
              onEmptyCta: () => this.openQuickCapture?.({ defaultKind: "task", defaultDate: todayStr }),
            });
          } else {
            this._mountAdaptiveRail(panel, items, (track, t) => buildTaskNode(track, t, true), {
              title,
              linkLabel: "Tasks →",
              onLink: () =>
                this._lpNavigate?.("calendar", {
                  beforeRender: () => {
                    this.calMode = "tasks";
                  },
                }),
              emptyText: "All clear.",
              emptyCtaLabel: "+ Task",
              onEmptyCta: () => this.openQuickCapture?.({ defaultKind: "task", defaultDate: todayStr }),
            });
          }
          return true;
        }

        case "schedule": {
          const range = String(cfg.range || "today").toLowerCase();
          const showEvents = cfg.showEvents !== false;
          const showTasks = cfg.showTasks !== false;
          const targetDates =
            range === "tomorrow"
              ? [now.clone().add(1, "day").format("YYYY-MM-DD")]
              : range === "3days"
              ? [0, 1, 2].map((d) => now.clone().add(d, "days").format("YYYY-MM-DD"))
              : [todayStr];
          const items = [];
          for (const ds of targetDates) {
            const dayPrefix = range === "3days" ? `${window.moment(ds).format("ddd")} ` : "";
            if (showEvents) {
              for (const ev of data.eventsByDate?.[ds] || []) {
                items.push({
                  kind: "event",
                  date: ds,
                  sortKey: `${ds}|${ev.startTime || "99:99"}`,
                  timeLabel: ev.startTime ? `${dayPrefix}${formatTime(ev.startTime)}` : `${dayPrefix}All day`,
                  title: ev.title || "Event",
                  sub: ev.calendar || ev.source || "",
                  path: ev.path || "",
                });
              }
            }
            if (showTasks) {
              for (const tk of data.tasksByDate?.[ds] || []) {
                if (tk.done) continue;
                items.push({
                  kind: "task",
                  date: ds,
                  sortKey: `${ds}|${tk.time || "99:99"}`,
                  timeLabel: tk.time ? `${dayPrefix}${formatTime(tk.time)}` : `${dayPrefix}Due`,
                  title: tk.text || "Task",
                  sub: "Task",
                  path: tk.file || "",
                });
              }
            }
          }
          items.sort((a, b) => a.sortKey.localeCompare(b.sortKey));
          const title = String(widget.title || "").trim() || (range === "tomorrow" ? "Tomorrow" : "Schedule");
          const openCal = () => {
            this.selectedDate = targetDates[0];
            this.activeTab = "calendar";
            this.calMode = "day";
            this.render({ preserveScroll: false });
          };
          const buildSchNode = (host, it, isChip) => {
            const card = host.createEl("button", {
              cls: isChip ? "at-adp-chip at-adp-sch-chip" : "at-adp-focus-item at-adp-sch-slide",
              attr: { type: "button" },
            });
            card.createSpan({
              cls: `at-adp-pill${it.kind === "event" ? " is-accent" : ""}`,
              text: it.timeLabel,
            });
            const copy = card.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-title", text: it.title });
            if (it.sub) copy.createSpan({ cls: "at-adp-item-sub", text: it.sub });
            card.addEventListener("click", () => (it.path ? this.openPath?.(it.path, true) : openCal()));
          };
          if (isMicro) {
            this._mountAdaptiveStepper(panel, items, (stage, it) => buildSchNode(stage, it, false), {
              widgetId: widget.id,
              title,
              emptyText: "Open calendar.",
              emptyCtaLabel: "+ Block",
              onEmptyCta: () => this.openQuickCapture?.({ defaultKind: "task", defaultDate: targetDates[0] }),
            });
          } else {
            this._mountAdaptiveRail(panel, items, (track, it) => buildSchNode(track, it, true), {
              title,
              linkLabel: "Calendar →",
              onLink: openCal,
              emptyText: "Open calendar.",
              emptyCtaLabel: "+ Block",
              onEmptyCta: () => this.openQuickCapture?.({ defaultKind: "task", defaultDate: targetDates[0] }),
            });
          }
          return true;
        }

        case "habits": {
          const timeFilter = String(cfg.timeFilter || "all");
          const hideCompleted = Boolean(cfg.hideCompleted);
          const allHabits = Array.isArray(data?.habits)
            ? data.habits
            : Array.isArray(this._habitsList)
            ? this._habitsList
            : [];
          const activeHabits = allHabits
            .filter((h) => h && !h.archived)
            .filter((h) => (timeFilter === "all" ? true : h.timeOfDay === timeFilter));
          const visible = hideCompleted ? activeHabits.filter((h) => !h.doneToday) : activeHabits;
          const doneCount = activeHabits.filter((h) => h.doneToday).length;
          const title = String(widget.title || "").trim() || "Habits";
          const countText = activeHabits.length > 0 ? `${doneCount}/${activeHabits.length}` : "";

          const buildHabitNode = (host, h, isChip) => {
            const habitTitle = String(h.title || h.name || "Habit").trim() || "Habit";
            const streakVal = Number(h.currentStreak ?? h.streak ?? 0);
            const streakUnit = String(h.streakUnit || "d");
            const btn = host.createEl("button", {
              cls: `${isChip ? "at-adp-chip at-adp-habit-chip" : "at-adp-focus-item at-adp-habit-slide"}${h.doneToday ? " is-done" : ""}`,
              attr: {
                type: "button",
                "aria-pressed": h.doneToday ? "true" : "false",
                "data-habit-id": h.id,
                style: h.color ? `--hab-color:${h.color}` : "",
              },
            });
            const dot = btn.createSpan({ cls: `at-adp-habit-dot${h.doneToday ? " is-done" : ""}` });
            if (h.doneToday) mountAtIcon(dot, "check", { size: 10 });
            const copy = btn.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-title", text: habitTitle });
            if (streakVal > 0) {
              const metaRow = copy.createDiv({ cls: "at-adp-meta-row" });
              metaRow.createSpan({ cls: "at-adp-pill is-accent", text: `${streakVal}${streakUnit}` });
            }
            btn.addEventListener("click", async (e) => {
              e.stopPropagation();
              if (typeof this._toggleHabitOnDate === "function") {
                await this._toggleHabitOnDate(h.id, todayStr);
              }
            });
          };

          if (isMicro) {
            this._mountAdaptiveStepper(panel, visible, (stage, h) => buildHabitNode(stage, h, false), {
              widgetId: widget.id,
              title,
              countText,
              countAccent: doneCount === activeHabits.length && activeHabits.length > 0,
              emptyText: activeHabits.length > 0 ? "All done today." : "No habits yet.",
            });
          } else {
            this._mountAdaptiveRail(panel, visible, (track, h) => buildHabitNode(track, h, true), {
              title,
              countText,
              countAccent: doneCount === activeHabits.length && activeHabits.length > 0,
              linkLabel: "Habits →",
              onLink: () =>
                this._lpNavigate?.("calendar", {
                  beforeRender: () => {
                    this.calMode = "habits";
                  },
                }),
              emptyText: activeHabits.length > 0 ? "All done today." : "No habits yet.",
            });
          }
          return true;
        }

        case "projects": {
          const filterMode = String(cfg.filter || "active").toLowerCase();
          let pool = Array.isArray(data.ongoingProjects) ? data.ongoingProjects.slice() : [];
          if (filterMode === "active") {
            const inc = pool.filter((p) => !(p.total > 0 && p.done >= p.total));
            if (inc.length > 0) pool = inc;
          }
          const title = String(widget.title || "").trim() || "Projects";
          const buildProjNode = (host, p, isChip) => {
            const pct = p.total > 0 ? Math.round((p.done / p.total) * 100) : 0;
            const btn = host.createEl("button", {
              cls: isChip ? "at-adp-chip at-adp-proj-chip" : "at-adp-focus-item at-adp-proj-slide",
              attr: { type: "button" },
            });
            const copy = btn.createDiv({ cls: "at-adp-copy" });
            const top = copy.createDiv({ cls: "at-adp-row-between" });
            top.createSpan({ cls: "at-adp-item-title", text: p.name || p.title || "Project" });
            top.createSpan({ cls: "at-adp-pill", text: p.total > 0 ? `${p.done}/${p.total}` : `${pct}%` });
            const bar = copy.createDiv({ cls: "at-adp-prog" });
            const fill = bar.createDiv({ cls: "at-adp-prog-fill" });
            fill.style.width = `${Math.max(4, Math.min(100, pct))}%`;
            btn.addEventListener("click", () => p.path && this.openPath?.(p.path, true));
          };
          if (isMicro) {
            this._mountAdaptiveStepper(panel, pool, (stage, p) => buildProjNode(stage, p, false), {
              widgetId: widget.id,
              title,
              emptyText: "No active projects.",
              emptyCtaLabel: "+ Project",
              onEmptyCta: () => this.openProjectModal?.(),
            });
          } else {
            this._mountAdaptiveRail(panel, pool, (track, p) => buildProjNode(track, p, true), {
              title,
              linkLabel: "Projects →",
              onLink: () =>
                this._lpNavigate?.("calendar", {
                  beforeRender: () => {
                    this.calMode = "tasks";
                    this.taskListFilter = "projects";
                  },
                }),
              emptyText: "No active projects.",
              emptyCtaLabel: "+ Project",
              onEmptyCta: () => this.openProjectModal?.(),
            });
          }
          return true;
        }

        case "books-reading": {
          const catalogBooks = Array.isArray(data.booksCatalog?.books) ? data.booksCatalog.books : [];
          const pinnedBooks = new Set(Array.isArray(s.pinnedBookSlugs) ? s.pinnedBookSlugs : []);
          const mode = String(cfg.mode || "reading").toLowerCase();
          let pool =
            mode === "pinned"
              ? catalogBooks.filter((b) => pinnedBooks.has(b.slug))
              : catalogBooks.filter(
                  (b) =>
                    pinnedBooks.has(b.slug) ||
                    b.status === "reading" ||
                    b.progress > 0 ||
                    (typeof this._parseBookOpenedMs === "function" && this._parseBookOpenedMs(b) > 0)
                );
          if (pool.length === 0) pool = catalogBooks.slice(0, 8);
          if (typeof this._sortContinueReading === "function") pool = this._sortContinueReading(pool);
          const items = pool.slice(0, 10);
          const title = String(widget.title || "").trim() || "Reading";

          const buildBookNode = (host, bk, isChip) => {
            const pct = Math.max(0, Math.min(100, Math.round(Number(bk.progress) || 0)));
            const btn = host.createEl("button", {
              cls: isChip ? "at-adp-chip at-adp-book-chip" : "at-adp-focus-item at-adp-book-slide",
              attr: { type: "button" },
            });
            const thumb = btn.createDiv({ cls: "at-adp-book-thumb" });
            if (bk.cover_path && this.app?.vault?.adapter?.getResourcePath) {
              thumb.createEl("img", {
                attr: { src: this.app.vault.adapter.getResourcePath(bk.cover_path), alt: bk.title || "Book", loading: "lazy" },
              });
            } else {
              thumb.createSpan({ text: String(bk.title || "B").slice(0, 2).toUpperCase() });
            }
            const copy = btn.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-title", text: bk.title || "Untitled" });
            const meta = copy.createDiv({ cls: "at-adp-row-between" });
            if (bk.author) meta.createSpan({ cls: "at-adp-item-sub", text: bk.author });
            meta.createSpan({ cls: "at-adp-pill is-accent", text: `${pct}%` });
            btn.addEventListener("click", () => {
              if (typeof this.plugin?.openEpubBook === "function") this.plugin.openEpubBook(bk);
              else this._lpNavigate?.("library");
            });
          };

          if (isMicro) {
            this._mountAdaptiveStepper(panel, items, (stage, bk) => buildBookNode(stage, bk, false), {
              widgetId: widget.id,
              title,
              emptyText: "Library empty.",
              emptyCtaLabel: "Library",
              onEmptyCta: () => this._lpNavigate?.("library"),
            });
          } else {
            this._mountAdaptiveRail(panel, items, (track, bk) => buildBookNode(track, bk, true), {
              title,
              linkLabel: "Library →",
              onLink: () => this._lpNavigate?.("library"),
              emptyText: "Library empty.",
            });
          }
          return true;
        }

        case "content-pipeline": {
          const homeCtx = typeof this._buildHomeTimeCtx === "function" ? this._buildHomeTimeCtx(data) : {};
          let pool = Array.isArray(homeCtx.homeScripts) ? homeCtx.homeScripts.slice() : [];
          const chF = String(cfg.channel || "all").trim().toLowerCase();
          const stF = String(cfg.status || "all").trim().toLowerCase();
          if (chF && chF !== "all") pool = pool.filter((c) => String(c.channel || "").toLowerCase() === chF);
          if (stF && stF !== "all") pool = pool.filter((c) => String(c.status || "").toLowerCase() === stF);
          if (typeof CORE.rankAdaptiveContent === "function") {
            pool = CORE.rankAdaptiveContent(pool, {
              pinnedPaths: s.pinnedContentPaths || [],
              canvasNames: (data.canvases || []).map((c) => c.name),
              todayStr,
              nowMs: Date.now(),
              daySeed: now.dayOfYear() + (this.adaptiveSeedOffset || 0),
            });
          }
          const title = String(widget.title || "").trim() || "Content";
          const countText = pool.length > 0 ? String(pool.length) : "";

          const buildScriptNode = (host, item, isChip) => {
            const rawTitle = item.isUntitled && item.firstHeading ? item.firstHeading : item.title || item.name || "Untitled";
            const cleanTitle = typeof normalizeTitle === "function" ? normalizeTitle(rawTitle) : String(rawTitle);
            const stageLabel = String(item.status || "").replace(/-/g, " ").trim();
            const chLabel = String(item.channel || "").replace(/_/g, " ").trim();
            const btn = host.createEl("button", {
              cls: isChip ? "at-adp-chip at-adp-script-chip" : "at-adp-focus-item at-adp-script-slide",
              attr: { type: "button", title: cleanTitle },
            });
            const copy = btn.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-title", text: cleanTitle });
            const row = copy.createDiv({ cls: "at-adp-meta-row" });
            if (stageLabel) row.createSpan({ cls: "at-adp-pill is-accent", text: stageLabel });
            if (chLabel) row.createSpan({ cls: "at-adp-item-sub", text: chLabel });
            btn.addEventListener("click", () => (item.path ? this.openPath?.(item.path, true) : this._lpNavigate?.("studio")));
          };

          if (isMicro) {
            this._mountAdaptiveStepper(panel, pool, (stage, it) => buildScriptNode(stage, it, false), {
              widgetId: widget.id,
              title,
              countText,
              emptyText: "No drafts queued.",
            });
          } else {
            this._mountAdaptiveRail(panel, pool, (track, it) => buildScriptNode(track, it, true), {
              title,
              countText,
              linkLabel: "Pipeline →",
              onLink: () => this._lpNavigate?.("studio"),
              emptyText: "No drafts queued.",
            });
          }
          return true;
        }

        case "bookmarks": {
          const synced = typeof this.plugin?.getSyncedHomelabBundle === "function" ? this.plugin.getSyncedHomelabBundle() : {};
          const rawBms = Array.isArray(data.bookmarks) ? data.bookmarks : [];
          let pool =
            typeof this.plugin?.mergeGrimoireBookmarks === "function"
              ? this.plugin.mergeGrimoireBookmarks(rawBms, synced.bookmarks || [])
              : rawBms.slice();
          const cat = String(cfg.category || "all").trim().toLowerCase();
          if (cat && cat !== "all") pool = pool.filter((b) => String(b.category || "").toLowerCase() === cat);
          const title = String(widget.title || "").trim() || "Bookmarks";

          const buildBmNode = (host, bm, isChip) => {
            const btn = host.createEl("button", {
              cls: isChip ? "at-adp-chip at-adp-bm-chip" : "at-adp-focus-item at-adp-bm-slide",
              attr: { type: "button" },
            });
            const copy = btn.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-title", text: bm.title || bm.domain || bm.url || "Link" });
            const dom = bm.domain || String(bm.url || "").replace(/^https?:\/\/(www\.)?/i, "").split("/")[0];
            if (dom) copy.createSpan({ cls: "at-adp-item-sub", text: dom });
            btn.addEventListener("click", () => bm.url && window.open(bm.url, "_blank", "noopener"));
          };

          if (isMicro) {
            this._mountAdaptiveStepper(panel, pool.slice(0, 12), (stage, bm) => buildBmNode(stage, bm, false), {
              widgetId: widget.id,
              title,
              emptyText: "No bookmarks yet.",
              emptyCtaLabel: "+ Save",
              onEmptyCta: () => this.openBookmarkModal?.(),
            });
          } else {
            this._mountAdaptiveRail(panel, pool.slice(0, 16), (track, bm) => buildBmNode(track, bm, true), {
              title,
              linkLabel: "Bookmarks →",
              onLink: () => this._lpNavigate?.("bookmarks"),
              emptyText: "No bookmarks yet.",
            });
          }
          return true;
        }

        case "gallery-pinboard": {
          const board = String(cfg.board || "all").trim();
          const favOnly = Boolean(cfg.favoritesOnly);
          let pool = Array.isArray(data.galleryMedia) ? data.galleryMedia.filter((m) => m && m.kind === "image") : [];
          if (board !== "all") pool = pool.filter((m) => String(m.board || "") === board);
          if (favOnly) {
            const favSet = new Set(Array.isArray(s.galleryFavorites) ? s.galleryFavorites : []);
            pool = pool.filter((m) => favSet.has(m.path));
          }
          const shown = pool.slice(0, 14);
          const title = String(widget.title || "").trim() || "Gallery";

          const openImg = (item, idx) => {
            if (typeof this.openGalleryLightbox === "function") this.openGalleryLightbox(shown, idx);
            else if (item.path) this.openPath?.(item.path, true);
          };

          const buildImgNode = (host, item, idx, isChip) => {
            const btn = host.createEl("button", {
              cls: isChip ? "at-adp-chip at-adp-gal-chip" : "at-adp-focus-item at-adp-gal-slide",
              attr: { type: "button", title: item.name || "Image" },
            });
            const src = this.app?.vault?.adapter?.getResourcePath?.(item.path) || "";
            if (src) {
              btn.createEl("img", { cls: "at-adp-gal-img", attr: { src, alt: item.name || "Gallery image", loading: "lazy" } });
            }
            if (!isChip) {
              btn.createSpan({ cls: "at-adp-gal-cap", text: String(item.name || "").replace(/\.[^.]+$/, "") });
            }
            btn.addEventListener("click", () => openImg(item, idx));
          };

          if (isMicro) {
            this._mountAdaptiveStepper(panel, shown, (stage, item, idx) => buildImgNode(stage, item, idx, false), {
              widgetId: widget.id,
              title,
              emptyText: "No images pinned.",
            });
          } else {
            this._mountAdaptiveRail(panel, shown, (track, item, idx) => buildImgNode(track, item, idx, true), {
              title,
              linkLabel: "Gallery →",
              onLink: () => this._lpNavigate?.("gallery"),
              emptyText: "No images pinned.",
            });
          }
          return true;
        }

        case "recent-pinned": {
          const pins = typeof this._lpPins === "function" ? this._lpPins() : [];
          const title = String(widget.title || "").trim() || "Pinned";
          const buildPinNode = (host, pin, isChip) => {
            const btn = host.createEl("button", {
              cls: isChip ? "at-adp-chip at-adp-pin-chip" : "at-adp-focus-item at-adp-pin-slide",
              attr: { type: "button" },
            });
            mountAtIcon(btn, pin.kind === "folder" ? "folder" : pin.kind === "tab" ? "compass" : "file-text", { size: 13, accent: true });
            const copy = btn.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-title", text: pin.label || pin.name || "Pin" });
            btn.addEventListener("click", () => this._lpOpenPinned?.(pin));
          };
          if (isMicro) {
            this._mountAdaptiveStepper(panel, pins, (stage, pin) => buildPinNode(stage, pin, false), {
              widgetId: widget.id,
              title,
              emptyText: "No pins yet.",
              emptyCtaLabel: "+ Pin",
              onEmptyCta: () => this._lpOpenPinPicker?.(),
            });
          } else {
            this._mountAdaptiveRail(panel, pins, (track, pin) => buildPinNode(track, pin, true), {
              title,
              linkLabel: "+ Pin",
              onLink: () => this._lpOpenPinPicker?.(),
              emptyText: "No pins yet.",
            });
          }
          return true;
        }

        case "resurface": {
          const mode = String(cfg.mode || "week").toLowerCase();
          const pool = typeof this._lpResurfacePool === "function" ? this._lpResurfacePool(mode) : [];
          const items = Array.isArray(pool) ? pool.slice(0, 10) : [];
          const title = String(widget.title || "").trim() || "Resurface";
          const buildRsNode = (host, item, isChip) => {
            const btn = host.createEl("button", {
              cls: isChip ? "at-adp-chip at-adp-rs-chip" : "at-adp-focus-item at-adp-rs-slide",
              attr: { type: "button" },
            });
            const copy = btn.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-title", text: item.title || item.basename || "Note" });
            if (item.snippet || item.ageLabel) {
              copy.createSpan({ cls: "at-adp-item-sub", text: item.ageLabel || item.snippet });
            }
            btn.addEventListener("click", () => item.path && this.openPath?.(item.path, true));
          };
          if (isMicro) {
            this._mountAdaptiveStepper(panel, items, (stage, item) => buildRsNode(stage, item, false), {
              widgetId: widget.id,
              title,
              emptyText: "No notes to resurface.",
            });
          } else {
            this._mountAdaptiveRail(panel, items, (track, item) => buildRsNode(track, item, true), {
              title,
              emptyText: "No notes to resurface.",
            });
          }
          return true;
        }

        case "quick-jot": {
          const dailyNotes = data.dailyNotes instanceof Set ? data.dailyNotes : new Set();
          let streak = 0;
          for (let i = 0; i < 14; i++) {
            const ds = now.clone().subtract(i, "days").format("YYYY-MM-DD");
            if (dailyNotes.has(ds)) streak++;
            else if (i > 0) break;
          }
          const showComposer = cfg.showComposer !== false;
          let isCollapsed = showComposer
            ? typeof this._getHomeJotComposerCollapsed === "function"
              ? this._getHomeJotComposerCollapsed(widget)
              : Boolean(this._homeJotComposerCollapsed)
            : false;

          const title = String(widget.title || "").trim() || "Daily Log";
          const head = panel.createDiv({ cls: "at-adp-head" });
          const tg = head.createDiv({ cls: "at-adp-title-grp" });
          tg.createEl("h3", { cls: "at-w-title at-adp-title", text: title });
          if (streak > 0) {
            tg.createSpan({ cls: "at-adp-count is-accent", text: `${streak}d` });
          }
          const acts = head.createDiv({ cls: "at-adp-head-acts" });
          if (!isMicro) {
            const dots = acts.createDiv({ cls: "at-adp-rhythm-dots", attr: { title: "Last 7 days" } });
            for (let i = 6; i >= 0; i--) {
              const ds = now.clone().subtract(i, "days").format("YYYY-MM-DD");
              dots.createSpan({ cls: `at-adp-rhythm-dot${dailyNotes.has(ds) ? " is-lit" : ""}` });
            }
          }

          let toggleBtn = null;
          let form = null;
          let inp = null;
          let collapsedHint = null;

          const paintAdaptiveJotCollapse = ({ focusInput = false } = {}) => {
            panel.classList.toggle("is-composer-collapsed", isCollapsed);
            panel.setAttribute("data-composer-collapsed", isCollapsed ? "1" : "0");
            if (form) form.hidden = isCollapsed;
            if (collapsedHint) collapsedHint.hidden = !isCollapsed;
            if (toggleBtn) {
              toggleBtn.classList.toggle("is-collapsed", isCollapsed);
              toggleBtn.setAttribute("aria-expanded", String(!isCollapsed));
              toggleBtn.setAttribute("title", isCollapsed ? "Show Quick Jot input" : "Collapse Quick Jot input");
              toggleBtn.setAttribute("aria-label", isCollapsed ? "Show Quick Jot input" : "Collapse Quick Jot input");
              toggleBtn.empty();
              if (isCollapsed) {
                mountAtIcon(toggleBtn, "plus", { size: 11 });
                toggleBtn.createSpan({ text: "Jot" });
              } else {
                mountAtIcon(toggleBtn, "chevron-up", { size: 12 });
              }
            }
            if (!isCollapsed && focusInput && inp) {
              window.requestAnimationFrame(() => inp?.focus?.());
            }
          };

          if (showComposer) {
            toggleBtn = acts.createEl("button", {
              cls: `at-home-jot-collapse-btn${isCollapsed ? " is-collapsed" : ""}`,
              attr: {
                type: "button",
                "data-action": "toggle-home-jot-composer",
                "aria-expanded": String(!isCollapsed),
              },
            });
            toggleBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              isCollapsed =
                typeof this._setHomeJotComposerCollapsed === "function"
                  ? this._setHomeJotComposerCollapsed(!isCollapsed)
                  : !isCollapsed;
              this.plugin?.playSound?.("click");
              paintAdaptiveJotCollapse({ focusInput: !isCollapsed });
            });
          }

          if (!isMicro && s.showMemosTab !== false) {
            const link = acts.createEl("button", { cls: "at-sec-link at-adp-link", text: "Jots →", attr: { type: "button" } });
            link.addEventListener("click", () => this._lpNavigate?.("memos"));
          }

          if (showComposer) {
            collapsedHint = panel.createEl("button", {
              cls: "at-adp-jot-collapsed-cta",
              attr: { type: "button", "data-action": "expand-home-jot-composer" },
            });
            mountAtIcon(collapsedHint, "plus", { size: 12, accent: true });
            collapsedHint.createSpan({
              cls: "at-adp-jot-collapsed-lbl",
              text: streak > 0 ? `Write a quick jot · ${streak}d streak` : "Capture a quick thought…",
            });
            collapsedHint.addEventListener("click", () => {
              isCollapsed =
                typeof this._setHomeJotComposerCollapsed === "function"
                  ? this._setHomeJotComposerCollapsed(false)
                  : false;
              this.plugin?.playSound?.("click");
              paintAdaptiveJotCollapse({ focusInput: true });
            });

            form = panel.createDiv({ cls: "at-adp-jot-bar" });
            inp = form.createEl("input", {
              cls: "at-adp-jot-inp",
              attr: { type: "text", placeholder: "Capture a quick jot…", "data-action": "adaptive-quick-jot" },
            });
            const sendBtn = form.createEl("button", {
              cls: "at-mini-btn active at-adp-jot-send",
              text: "Jot",
              attr: { type: "button", "data-action": "submit-home-jot" },
            });
            const submitJot = async () => {
              const val = String(inp.value || "").trim();
              if (!val) return;
              inp.value = "";
              if (typeof this.createNativeMemo === "function") await this.createNativeMemo(val);
              else if (typeof this.addQuickMemo === "function") await this.addQuickMemo(val);
            };
            sendBtn.addEventListener("click", submitJot);
            inp.addEventListener("keydown", (e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                submitJot();
              } else if (e.key === "Escape" && !String(inp.value || "").trim()) {
                e.preventDefault();
                isCollapsed =
                  typeof this._setHomeJotComposerCollapsed === "function"
                    ? this._setHomeJotComposerCollapsed(true)
                    : true;
                paintAdaptiveJotCollapse();
                toggleBtn?.focus?.();
              }
            });
            paintAdaptiveJotCollapse();
          }
          return true;
        }

        case "email-triage": {
          const rawItems = Array.isArray(data?.emailTriageItems)
            ? data.emailTriageItems
            : typeof this._resolveEmailTriageItems === "function"
            ? this._resolveEmailTriageItems(data)
            : [];
          const filter = ["all", "action", "unread"].includes(String(cfg.filter || "unread").toLowerCase())
            ? String(cfg.filter || "unread").toLowerCase()
            : "unread";
          let filtered =
            typeof CORE?.filterEmailTriageItems === "function"
              ? CORE.filterEmailTriageItems(rawItems, filter, "")
              : rawItems.filter((m) => m && !m.dismissed && !m.triaged && !m.snoozed);
          if (filtered.length === 0 && filter !== "all") {
            filtered =
              typeof CORE?.filterEmailTriageItems === "function"
                ? CORE.filterEmailTriageItems(rawItems, "all", "")
                : rawItems.filter((m) => m && !m.dismissed && !m.triaged && !m.snoozed);
          }
          const actionCnt = filtered.filter((m) => m.isActionNeeded).length;
          const title = String(widget.title || "").trim() || "Email Triage";

          const triageAct = async (item, action) => {
            if (typeof this.plugin?.triageEmailAction !== "function") return;
            const res = await this.plugin.triageEmailAction(item, action);
            if (res?.ok) {
              this.showUndoToast?.(action === "task" ? "Created task from email" : "Email triaged", async () => {
                await this.plugin.triageEmailAction(item, "undo", res.undoPayload);
                this.render({ preserveScroll: true });
              });
              this.render({ preserveScroll: true });
            }
          };

          const buildMailNode = (host, item, isChip) => {
            const sender = String(item.senderName || item.senderEmail || "Mail").trim();
            const mono = sender.split(/\s+/).map((p) => p[0] || "").join("").slice(0, 2).toUpperCase() || "M";
            const row = host.createDiv({
              cls: `${isChip ? "at-adp-chip at-adp-mail-chip" : "at-adp-focus-item at-adp-mail-slide"}${item.unread ? " is-unread" : ""}`,
            });
            row.createSpan({ cls: `at-email-avatar is-sm${item.unread ? " has-unread" : ""}`, text: mono });
            const copy = row.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-title", text: item.subject || "(No subject)" });
            copy.createSpan({ cls: "at-adp-item-sub", text: sender });
            const acts = row.createDiv({ cls: "at-adp-inline-acts" });
            if (!isChip) {
              const tBtn = acts.createEl("button", { cls: "at-mini-btn ghost at-adp-mail-task-btn", text: "→ Task", attr: { type: "button", title: "Create task from email" } });
              tBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                triageAct(item, "task");
              });
            }
            const dBtn = acts.createEl("button", { cls: "at-mini-btn ghost", attr: { type: "button", "aria-label": "Mark done", title: "Done" } });
            mountAtIcon(dBtn, "check", { size: 11 });
            dBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              triageAct(item, "done");
            });
          };

          if (isMicro) {
            this._mountAdaptiveStepper(panel, filtered.slice(0, 12), (stage, it) => buildMailNode(stage, it, false), {
              widgetId: widget.id,
              title,
              countText: filtered.length > 0 ? String(filtered.length) : "",
              countAccent: actionCnt > 0,
              emptyText: "Inbox clear.",
            });
          } else {
            this._mountAdaptiveRail(panel, filtered.slice(0, 12), (track, it) => buildMailNode(track, it, true), {
              title,
              countText: filtered.length > 0 ? String(filtered.length) : "",
              countAccent: actionCnt > 0,
              linkLabel: "Inbox →",
              onLink: () => {
                this.activeTab = s.showEmailTab ? "email" : "ecosystem";
                if (!s.showEmailTab) this.homelabSection = "email";
                this.render({ preserveScroll: false });
              },
              emptyText: "Inbox clear.",
            });
          }
          return true;
        }

        case "homelab-vitals": {
          const synced =
            typeof this.getSyncedHomelabBundle === "function"
              ? this.getSyncedHomelabBundle(data)
              : typeof this.plugin?.getSyncedHomelabBundle === "function"
              ? this.plugin.getSyncedHomelabBundle()
              : {};
          const rawVitals = synced.vitals || data.homelabVitals || null;
          const connectors = Array.isArray(s.homelabConnectors) ? s.homelabConnectors.filter((c) => c && c.enabled !== false) : [];
          const cache = s.homelabConnectorCache && typeof s.homelabConnectorCache === "object" ? s.homelabConnectorCache : {};
          const merged = typeof CORE?.mergeHomelabSources === "function" ? CORE.mergeHomelabSources(cache, rawVitals, data.snapshots || {}, connectors) : null;
          const vitals = merged?.vitals || rawVitals || {};
          const incidents = typeof CORE?.collectHomelabIncidents === "function" ? CORE.collectHomelabIncidents(cache, vitals, connectors) : [];
          const metrics = [];
          const cpuVal = vitals.cpu_pct ?? vitals.cpuPct;
          const ramVal = vitals.ram_pct ?? vitals.memPct;
          const diskVal = vitals.disk_pct ?? vitals.diskPct;
          const containersRunning = vitals.containers?.running ?? vitals.containersRunning;
          const containersTotal = vitals.containers?.total;
          if (cpuVal != null && Number.isFinite(Number(cpuVal))) {
            const c = Math.round(Number(cpuVal));
            metrics.push({ label: "CPU", val: `${c}%`, level: c >= 85 ? "crit" : c >= 65 ? "warn" : "ok" });
          }
          if (ramVal != null && Number.isFinite(Number(ramVal))) {
            const r = Math.round(Number(ramVal));
            metrics.push({ label: "RAM", val: `${r}%`, level: r >= 88 ? "crit" : r >= 72 ? "warn" : "ok" });
          }
          if (diskVal != null && Number.isFinite(Number(diskVal))) {
            const d = Math.round(Number(diskVal));
            metrics.push({ label: "Disk", val: `${d}%`, level: d >= 90 ? "crit" : d >= 78 ? "warn" : "ok" });
          }
          if (containersRunning != null) {
            const cTxt = containersTotal != null ? `${containersRunning}/${containersTotal}` : String(containersRunning);
            metrics.push({ label: "Apps", val: cTxt, level: "ok" });
          }
          if (vitals.speedtest?.download_mbps) {
            metrics.push({ label: "Net", val: `${Math.round(vitals.speedtest.download_mbps)} Mbps`, level: "ok" });
          }
          for (const c of connectors.slice(0, 6)) {
            const st = cache[c.id] || {};
            const stCode = String(st.status || (st.ok === false ? "down" : "ok")).toLowerCase();
            const isDown = st.ok === false || stCode === "down" || stCode === "auth" || stCode === "error";
            const isWarn = !isDown && stCode !== "ok" && stCode !== "healthy";
            const firstStat = Array.isArray(st.stats) && st.stats[0] ? `${st.stats[0].value}` : "";
            metrics.push({
              label: c.name || c.kind || "Service",
              val: isDown ? "Down" : firstStat || st.summary || "OK",
              level: isDown ? "crit" : isWarn ? "warn" : "ok",
            });
          }
          const title = String(widget.title || "").trim() || "Homelab";
          const openLab = () => {
            this.activeTab = "ecosystem";
            this.render({ preserveScroll: false });
          };
          const buildMetricNode = (host, m, isChip) => {
            const btn = host.createEl("button", {
              cls: isChip ? "at-adp-chip at-adp-vital-chip" : "at-adp-focus-item at-adp-vital-slide",
              attr: { type: "button" },
            });
            btn.createSpan({ cls: `at-adp-status-dot is-${m.level || "ok"}` });
            const copy = btn.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-sub", text: m.label });
            copy.createSpan({ cls: "at-adp-vital-val", text: m.val });
            btn.addEventListener("click", openLab);
          };
          if (isMicro) {
            this._mountAdaptiveStepper(panel, metrics, (stage, m) => buildMetricNode(stage, m, false), {
              widgetId: widget.id,
              title,
              countText: incidents.length > 0 ? `${incidents.length}!` : "",
              countAccent: incidents.length > 0,
              emptyText: "No telemetry.",
              emptyCtaLabel: "Homelab",
              onEmptyCta: openLab,
            });
          } else {
            this._mountAdaptiveRail(panel, metrics, (track, m) => buildMetricNode(track, m, true), {
              title,
              countText: incidents.length > 0 ? `${incidents.length}!` : "",
              countAccent: incidents.length > 0,
              linkLabel: "Homelab →",
              onLink: openLab,
              emptyText: "No telemetry.",
            });
          }
          return true;
        }

        case "note-embed": {
          const notePath = String(cfg.notePath || "").trim();
          const title = String(widget.title || "").trim() || (notePath ? notePath.split("/").pop().replace(/\.md$/i, "") : "Pinned Note");
          const head = panel.createDiv({ cls: "at-adp-head" });
          head.createEl("h3", { cls: "at-w-title at-adp-title", text: title });
          if (notePath) {
            const openBtn = head.createEl("button", { cls: "at-sec-link at-adp-link", text: "Open →", attr: { type: "button" } });
            openBtn.addEventListener("click", () => this.openPath?.(notePath, true));
          }
          const stage = panel.createDiv({ cls: "at-adp-note-excerpt" });
          if (!notePath) {
            stage.createSpan({ cls: "at-panel-meta", text: "No note pinned." });
            return true;
          }
          const file = this.app?.vault?.getAbstractFileByPath?.(notePath);
          if (!file) {
            stage.createSpan({ cls: "at-panel-meta", text: notePath });
            return true;
          }
          const previewEl = stage.createDiv({ cls: "at-adp-note-lines", text: "…" });
          this.app.vault
            .cachedRead(file)
            .then((raw) => {
              if (!previewEl.isConnected) return;
              const clean = String(raw || "")
                .replace(/^---[\s\S]*?---\s*/, "")
                .replace(/[#>*_`\[\]]/g, "")
                .split(/\r?\n/)
                .map((l) => l.trim())
                .filter(Boolean)
                .slice(0, 3)
                .join(" · ");
              previewEl.setText(clean || notePath);
            })
            .catch(() => {
              if (previewEl.isConnected) previewEl.setText(notePath);
            });
          stage.addEventListener("click", () => this.openPath?.(notePath, true));
          return true;
        }

        case "areas": {
          const areas = Array.isArray(data.areaFiles) ? data.areaFiles : [];
          const title = String(widget.title || "").trim() || "Areas";
          const buildAreaNode = (host, a, isChip) => {
            const name = a.basename || String(a.name || a.path || "Area").replace(/\.md$/i, "");
            const btn = host.createEl("button", {
              cls: isChip ? "at-adp-chip at-adp-area-chip" : "at-adp-focus-item at-adp-area-slide",
              attr: { type: "button" },
            });
            mountAtIcon(btn, "compass", { size: 13, accent: true });
            const copy = btn.createDiv({ cls: "at-adp-copy" });
            copy.createSpan({ cls: "at-adp-item-title", text: name });
            btn.addEventListener("click", () => a.path && this.openPath?.(a.path, true));
          };
          if (isMicro) {
            this._mountAdaptiveStepper(panel, areas, (stage, a) => buildAreaNode(stage, a, false), {
              widgetId: widget.id,
              title,
              emptyText: "No areas yet.",
              emptyCtaLabel: "+ Area",
              onEmptyCta: () => this.openAreaModal?.(),
            });
          } else {
            this._mountAdaptiveRail(panel, areas, (track, a) => buildAreaNode(track, a, true), {
              title,
              linkLabel: "+ Area",
              onLink: () => this.openAreaModal?.(),
              emptyText: "No areas yet.",
            });
          }
          return true;
        }

        default:
          return false;
      }
    }

    _renderCanvasWidgetBody(body, data, widget, ctx, sizeClassOverride = "") {
      const now = window.moment();
      const todayStr = now.format("YYYY-MM-DD");
      const hour = now.hour();

      const resolvedSizeClass =
        sizeClassOverride ||
        body.closest?.(".at-bento-widget")?.getAttribute("data-size-class") ||
        this._resolveWidgetSizeClass(widget.colSpan, widget.rowSpan, 0);
      const desktopWide = typeof window === "undefined" || window.innerWidth > 720;

      if (
        desktopWide &&
        (resolvedSizeClass === "micro" || resolvedSizeClass === "strip") &&
        this._isAdaptiveCompactWidgetType(widget.type)
      ) {
        if (this._renderAdaptiveCompactWidget(body, data, widget, ctx, resolvedSizeClass)) {
          return;
        }
      }

      switch (widget.type) {
        case "hero":
          this._renderHeroWidget(body, data, widget);
          break;
        case "smart-brief":
          this.renderSmartBrief(body, data, todayStr, hour, widget.config || {});
          break;
        case "tasks":
          this._renderTasksWidget(body, data, widget);
          break;
        case "quick-jot":
          this._renderQuickJotWidget(body, data, widget);
          break;
        case "habits":
          this._renderHabitsWidget?.(body, data, widget);
          this._enhanceHabitsWidgetLayout(body, data, widget, resolvedSizeClass);
          break;
        case "content-pipeline":
          this._renderContentWidget(body, data, widget);
          break;
        case "projects":
          this._renderProjectsWidget(body, data, widget);
          break;
        case "books-reading":
          this._renderBooksWidget(body, data, widget);
          break;
        case "areas":
          this._renderAreasWidget(body, data, widget);
          break;
        case "schedule":
          this._renderScheduleWidget(body, data, widget);
          break;
        case "day-arc":
          this._renderDayArcWidget(body, data, widget, resolvedSizeClass);
          break;
        case "focus-timer":
          this._renderFocusTimerWidget(body, data, widget);
          break;
        case "bookmarks":
          this._renderBookmarksWidget(body, data, widget);
          break;
        case "gallery-pinboard":
          this._renderGalleryPinboardWidget(body, data, widget);
          break;
        case "note-embed":
          this._renderNoteEmbedWidget(body, data, widget, ctx);
          break;
        case "daily-momentum":
          this._renderDailyMomentumWidget(body, data, widget);
          break;
        case "homelab-vitals":
          this._renderHomelabVitalsWidget(body, data, widget);
          break;
        case "email-triage":
          this._renderEmailTriageWidget(body, data, widget);
          break;
        case "spacer-divider":
          this._renderSpacerDividerWidget(body, data, widget);
          break;
        case "recent-pinned":
          this._renderRecentPinnedWidget(body, data, widget);
          break;
        case "resurface":
          this._renderResurfaceWidget(body, data, widget);
          break;
        case "clock":
          this._renderClockWidget(body, data, widget);
          break;
        case "weather":
          this._renderWeatherWidget(body, data, widget);
          break;
        default: {
          const emp = body.createDiv({ cls: "at-w-empty" });
          emp.createSpan({ cls: "at-panel-meta", text: `Unknown widget type: ${widget.type}` });
        }
      }
    }

    // =========================================================================
    // STANDALONE TODAY'S TIMELINE (DAY ARC) BENTO WIDGET
    // =========================================================================

    _renderDayArcWidget(body, data, widget, sizeClass = "strip") {
      const s = this.plugin?.settings || {};
      const tf = s.timeFormat || "12h";
      const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
      const now = window.moment();
      const todayStr = now.format("YYYY-MM-DD");
      const isMicro = sizeClass === "micro" && (typeof window === "undefined" || window.innerWidth > 720);
      const isStrip = sizeClass === "strip";
      const titleText = String(widget.title || "").trim() || "Today's Timeline";

      const fmtT = (hhmm) => {
        if (!hhmm) return "";
        if (typeof CORE.formatTimeDisplay === "function") return CORE.formatTimeDisplay(hhmm, tf);
        return String(hhmm);
      };

      const cleanMd = (raw) =>
        typeof this._stripDisplayMarkdown === "function" ? this._stripDisplayMarkdown(raw) : String(raw || "");

      const collectBlocks = () => [
        ...((data?.tasksByDate || {})[todayStr] || [])
          .filter((t) => t && t.startTime && !t.isEmail)
          .map((t) => {
            let color = "";
            try {
              color = typeof this._getTaskBlockColor === "function" ? this._getTaskBlockColor(t) : "";
            } catch (_) {}
            return { kind: "task", startTime: t.startTime, endTime: t.endTime || "", title: cleanMd(t.text), task: t, color };
          }),
        ...((data?.eventsByDate || {})[todayStr] || [])
          .filter((ev) => ev && ev.startTime)
          .map((ev) => ({ kind: "event", startTime: ev.startTime, endTime: ev.endTime || "", title: cleanMd(ev.title), event: ev, color: ev.color || "" })),
      ];

      const openCalendarDay = () => {
        if (typeof this._expOpenDay === "function") {
          this._expOpenDay(todayStr);
          return;
        }
        this.selectedDate = todayStr;
        this.activeTab = "calendar";
        this.calMode = "day";
        this.render({ preserveScroll: false });
      };

      const openBlock = (blk) => {
        if (blk && typeof this._expOpenArcBlock === "function") {
          this._expOpenArcBlock(blk, todayStr);
          return;
        }
        if (blk?.task?.file) this.openPath?.(blk.task.file, true);
        else openCalendarDay();
      };

      const panelCls = [
        "at-panel",
        "at-w-day-arc",
        isMicro ? "is-micro" : isStrip ? "is-strip" : "is-expanded",
        cfg.showTicks === false ? "is-no-ticks" : "",
      ]
        .filter(Boolean)
        .join(" ");
      const panel = body.createDiv({ cls: panelCls });

      if (isMicro) {
        const blocks = collectBlocks();
        const topRow = panel.createDiv({ cls: "at-w-day-arc-micro-top" });
        const kickerEl = topRow.createSpan({ cls: "at-w-day-arc-kicker" });
        const metaEl = topRow.createSpan({ cls: "at-adp-pill is-accent at-w-day-arc-pill" });
        const titleBtn = panel.createEl("button", {
          cls: "at-w-day-arc-micro-title",
          attr: { type: "button" },
        });
        const bar = panel.createDiv({ cls: "at-w-day-arc-micro-bar", attr: { "aria-hidden": "true" } });
        const fill = bar.createDiv({ cls: "at-w-day-arc-micro-fill" });

        let activeBlock = null;
        const paintMicro = () => {
          const m = window.moment();
          const nowMin = m.hours() * 60 + m.minutes();
          if (typeof CORE.buildWorkdayDayArc === "function") {
            const arc = CORE.buildWorkdayDayArc(blocks, nowMin, s);
            const desc =
              typeof EXPERIENCE_CORE?.describeNow === "function"
                ? EXPERIENCE_CORE.describeNow(arc)
                : arc.current
                ? { kind: "now", kicker: "Now", title: arc.current.title, meta: "", block: arc.current }
                : arc.next
                ? { kind: "next", kicker: "Next", title: arc.next.title, meta: "", block: arc.next }
                : { kind: "open", kicker: "Open day", title: "Plan your day", meta: "" };
            activeBlock = desc.block || null;
            kickerEl.setText(
              desc.kind === "next" && desc.block ? `${desc.kicker} · ${fmtT(desc.block.startTime)}` : desc.kicker
            );
            titleBtn.setText(desc.title || "Open day");
            const pillTxt =
              desc.kind === "now" && desc.block?.endTime
                ? `until ${fmtT(desc.block.endTime)}`
                : desc.meta || `${Math.round(arc.nowPct)}%`;
            metaEl.setText(pillTxt);
            fill.style.width = `${Math.max(2, Math.min(100, arc.nowPct)).toFixed(1)}%`;
          } else if (typeof EXPERIENCE_CORE?.buildDayArc === "function" && typeof EXPERIENCE_CORE?.describeNow === "function") {
            const arc = EXPERIENCE_CORE.buildDayArc(blocks, nowMin);
            const desc = EXPERIENCE_CORE.describeNow(arc);
            activeBlock = desc.block || null;
            kickerEl.setText(
              desc.kind === "next" && desc.block ? `${desc.kicker} · ${fmtT(desc.block.startTime)}` : desc.kicker
            );
            titleBtn.setText(desc.title || "Open day");
            const pillTxt =
              desc.kind === "now" && desc.block?.endTime
                ? `until ${fmtT(desc.block.endTime)}`
                : desc.meta || `${Math.round(arc.nowPct)}%`;
            metaEl.setText(pillTxt);
            fill.style.width = `${Math.max(2, Math.min(100, arc.nowPct)).toFixed(1)}%`;
          } else {
            const sorted = blocks.slice().sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)));
            activeBlock = sorted[0] || null;
            kickerEl.setText(activeBlock ? `NEXT · ${fmtT(activeBlock.startTime)}` : "TODAY");
            titleBtn.setText(activeBlock ? activeBlock.title : "Open day");
            metaEl.setText(sorted.length > 0 ? `${sorted.length} blocks` : "Clear");
            fill.style.width = `${Math.max(2, Math.min(100, (nowMin / (24 * 60)) * 100)).toFixed(1)}%`;
          }
        };
        titleBtn.addEventListener("click", () => (activeBlock ? openBlock(activeBlock) : openCalendarDay()));
        paintMicro();
        const timer = window.setInterval(() => {
          if (!panel.isConnected) return;
          paintMicro();
        }, 30000);
        this._registerCleanup?.(() => window.clearInterval(timer));
        return;
      }

      // Strip (12x1 / 8x1 / 6x1) & 2r Expanded Standalone Day Arc
      const head = panel.createDiv({ cls: "at-w-head at-w-day-arc-head" });
      head.createEl("h3", { cls: "at-w-title", text: titleText });
      const calBtn = head.createEl("button", { cls: "at-sec-link", text: "Calendar →", attr: { type: "button" } });
      calBtn.addEventListener("click", openCalendarDay);

      const arcHost = panel.createDiv({ cls: "at-w-day-arc-host" });
      if (typeof this._renderScaledDayArc === "function") {
        this._renderScaledDayArc(arcHost, data, todayStr);
      } else if (typeof this.renderDayArc === "function") {
        this.renderDayArc(arcHost, data, todayStr);
      } else {
        arcHost.createSpan({ cls: "at-panel-meta", text: "Today's timeline ready." });
      }

      if (!isStrip && cfg.showUpcoming !== false) {
        const nowHHMM = now.format("HH:mm");
        const upcoming = collectBlocks()
          .filter((b) => String(b.endTime || b.startTime || "") >= nowHHMM)
          .sort((a, b) => String(a.startTime).localeCompare(String(b.startTime)))
          .slice(0, 4);
          if (upcoming.length > 0) {
          const list = panel.createDiv({ cls: "at-w-day-arc-upcoming" });
          for (const blk of upcoming) {
            const row = list.createEl("button", { cls: "at-w-day-arc-up-row", attr: { type: "button" } });
            const dot = row.createSpan({ cls: "at-w-day-arc-up-dot" });
            if (blk.color && !/^var\(/.test(blk.color)) dot.style.background = blk.color;
            row.createSpan({ cls: "at-w-day-arc-up-time", text: fmtT(blk.startTime) });
            row.createSpan({ cls: "at-w-day-arc-up-title", text: blk.title || "Block" });
            row.addEventListener("click", () => openBlock(blk));
          }
        } else {
          const calmRow = panel.createEl("button", {
            cls: "at-w-day-arc-open-cue",
            attr: { type: "button" },
          });
          calmRow.createSpan({ cls: "at-panel-meta", text: "Open rest of day" });
          calmRow.createSpan({ cls: "at-sec-link", text: "Plan blocks →" });
          calmRow.addEventListener("click", openCalendarDay);
        }
      }
    }

    // =========================================================================
    // 8 NEW LIVE VAULT-INTEGRATED BENTO WIDGETS
    // =========================================================================

    _renderScheduleWidget(body, data, widget) {
      const s = this.plugin.settings;
      const tf = s.timeFormat || "12h";
      const now = window.moment();
      const todayStr = now.format("YYYY-MM-DD");
      const cfg = widget.config || {};
      const range = String(cfg.range || "today").toLowerCase();
      const showEvents = cfg.showEvents !== false;
      const showTasks = cfg.showTasks !== false;
      const maxItems = Math.max(3, Math.min(16, Number(cfg.maxItems) || 8));

      const targetDates =
        range === "tomorrow"
          ? [now.clone().add(1, "days").format("YYYY-MM-DD")]
          : range === "3days"
          ? [0, 1, 2].map((d) => now.clone().add(d, "days").format("YYYY-MM-DD"))
          : [todayStr];

      const rangeLabel =
        range === "tomorrow" ? "Tomorrow's Schedule" : range === "3days" ? "Next 3 Days" : "Today's Schedule";

      const panel = body.createDiv({ cls: "at-panel at-w-schedule" });
      const head = panel.createDiv({ cls: "at-w-head" });
      head.createEl("h3", { cls: "at-w-title", text: String(widget.title || "").trim() || rangeLabel });
      const acts = head.createDiv({ cls: "at-top-actions", attr: { style: "gap:8px;" } });
      const addBlk = acts.createEl("button", {
        cls: "at-mini-btn ghost",
        text: "+ Block",
        attr: { type: "button", title: "Add a scheduled block" },
      });
      addBlk.addEventListener("click", () =>
        this.openQuickCapture({ defaultKind: "task", defaultDate: targetDates[0] })
      );
      const jumpBtn = acts.createEl("button", { cls: "at-sec-link", text: "Calendar →", attr: { type: "button" } });
      jumpBtn.addEventListener("click", () => {
        this.selectedDate = targetDates[0];
        this.activeTab = "calendar";
        this.calMode = "day";
        this.render({ preserveScroll: false });
      });

      const cleanSchedMd = (raw) =>
        typeof this._stripDisplayMarkdown === "function" ? this._stripDisplayMarkdown(raw) : String(raw || "");
      const items = [];
      for (const ds of targetDates) {
        const dayPrefix = range === "3days" ? `${window.moment(ds).format("ddd")} ` : "";
        if (showEvents) {
          for (const ev of data.eventsByDate?.[ds] || []) {
            items.push({
              kind: "event",
              date: ds,
              dayPrefix,
              sortKey: `${ds}|${ev.startTime || "99:99"}`,
              startTime: ev.startTime || "",
              endTime: ev.endTime || "",
              title: cleanSchedMd(ev.title) || "Event",
              source: ev.calendar || ev.source || "Event",
              event: ev,
            });
          }
        }
        if (showTasks) {
          for (const t of data.tasksByDate?.[ds] || []) {
            if (!t.startTime && range === "3days") continue;
            items.push({
              kind: "task",
              date: ds,
              dayPrefix,
              sortKey: `${ds}|${t.startTime || "99:98"}`,
              startTime: t.startTime || "",
              endTime: t.endTime || "",
              title: cleanSchedMd(t.text) || "Task",
              source: t.source || t.listName || "Task",
              task: t,
            });
          }
        }
      }
      items.sort((a, b) => a.sortKey.localeCompare(b.sortKey));

      if (items.length === 0) {
        const emp = panel.createDiv({ cls: "at-w-empty" });
        emp.createSpan({ cls: "at-panel-meta", text: "Open calendar — no time blocks scheduled yet." });
        const cta = emp.createEl("button", { cls: "at-action-btn accent", text: "+ Schedule Block", attr: { type: "button" } });
        cta.addEventListener("click", () =>
          this.openQuickCapture({ defaultKind: "task", defaultDate: targetDates[0] })
        );
        return;
      }

      const list = panel.createDiv({ cls: "at-w-schedule-list" });
      for (const it of items.slice(0, maxItems)) {
        const row = list.createDiv({ cls: "at-w-schedule-row" });
        const timeStr = it.startTime
          ? `${it.dayPrefix}${CORE.formatTimeDisplay(it.startTime, tf, { compact: true })}`
          : `${it.dayPrefix}All day`;
        row.createSpan({ cls: "at-w-schedule-time", text: timeStr });
        const rail = row.createSpan({ cls: "at-w-schedule-rail" });
        if (it.kind === "event") {
          rail.style.setProperty("--at-sched-color", "#6da6d9");
        }
        row.createSpan({ cls: "at-w-schedule-title", text: it.title });
        row.createSpan({
          cls: `at-w-schedule-pill${it.kind === "event" ? " is-event" : ""}`,
          text: it.kind === "event" ? "Event" : String(it.source || "Task").slice(0, 14),
        });
        row.addEventListener("click", () => {
          if (it.kind === "task" && it.task) {
            this.openTaskInspector(it.task);
          } else {
            this.selectedDate = it.date;
            this.activeTab = "calendar";
            this.calMode = "day";
            this.render({ preserveScroll: false });
          }
        });
      }
    }

    _renderFocusTimerWidget(body, data, widget) {
      const cfg = widget.config || {};
      const presets =
        Array.isArray(cfg.presets) && cfg.presets.length > 0
          ? cfg.presets.map((n) => Math.max(1, Math.min(180, Math.round(Number(n) || 25))))
          : [15, 25, 45, 50];

      const panel = body.createDiv({ cls: "at-panel at-w-focus" });
      const head = panel.createDiv({ cls: "at-w-head" });
      head.createEl("h3", { cls: "at-w-title", text: String(widget.title || "").trim() || "Focus Sprint" });
      const openTasksForTimer = Array.isArray(data?.openTasks)
        ? data.openTasks.filter((t) => t && !t.isEmail)
        : [];
      const studioBtn = head.createEl("button", {
        cls: "at-sec-link",
        text: "Studio →",
        attr: {
          type: "button",
          "data-action": "open-timer-studio",
          title: "Open Focus Timer Studio (presets, task binding, ambient soundscapes)",
        },
      });
      studioBtn.addEventListener("click", () => {
        this.openTimerStudioModal({ tasks: openTasksForTimer });
      });

      const main = panel.createDiv({ cls: "at-w-focus-main" });
      const readout = main.createDiv({
        cls: "at-w-focus-readout is-clickable",
        attr: {
          role: "button",
          tabindex: "0",
          title: "Open Focus Timer Studio",
          "aria-label": "Open Focus Timer Studio",
        },
      });
      readout.addEventListener("click", () => this.openTimerStudioModal({ tasks: openTasksForTimer }));
      readout.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          this.openTimerStudioModal({ tasks: openTasksForTimer });
        }
      });
      const stateEl = readout.createSpan({ cls: "at-w-focus-state" });
      const timeEl = readout.createDiv({ cls: "at-w-focus-time" });
      const labelEl = readout.createSpan({ cls: "at-w-focus-label" });

      const controls = main.createDiv({ cls: "at-w-focus-controls" });
      const toggleBtn = controls.createEl("button", {
        cls: "at-action-btn accent",
        attr: { type: "button", "data-action": "focus-widget-toggle" },
      });
      toggleBtn.addEventListener("click", () => {
        this.plugin.toggleFocusTimer?.();
        syncFocusDom();
      });

      const plusBtn = controls.createEl("button", {
        cls: "at-mini-btn ghost",
        text: "+5m",
        attr: { type: "button", title: "Extend sprint by 5 minutes" },
      });
      plusBtn.addEventListener("click", () => {
        this.plugin.extendFocusMinutes?.(5);
        syncFocusDom();
      });

      const resetBtn = controls.createEl("button", {
        cls: "at-mini-btn ghost",
        attr: { type: "button", title: "Reset focus timer", "aria-label": "Reset focus timer" },
      });
      mountAtIcon(resetBtn, "restore", { size: 12.5 });
      resetBtn.addEventListener("click", () => {
        this.plugin.resetFocusTimer?.();
        syncFocusDom();
      });

      const track = panel.createDiv({ cls: "at-w-focus-track" });
      const fill = track.createDiv({ cls: "at-w-focus-fill" });

      const preRow = panel.createDiv({ cls: "at-w-focus-presets" });
      const presetBtns = [];
      for (const mins of presets) {
        const pb = preRow.createEl("button", {
          cls: "at-w-focus-preset",
          text: `${mins}m`,
          attr: { type: "button", "data-focus-preset": String(mins) },
        });
        presetBtns.push([mins, pb]);
        pb.addEventListener("click", () => {
          this.plugin.setFocusDuration?.(mins);
          syncFocusDom();
        });
      }

      const syncFocusDom = () => {
        if (!panel.isConnected) return;
        const running = Boolean(this.plugin.focusRunning);
        const totalSec = Math.max(
          60,
          Number(this.plugin.focusTotalSeconds) || (Number(this.plugin.settings.focusMinutes) || 25) * 60
        );
        const leftSec = Math.max(0, Number(this.plugin.focusSecondsLeft ?? totalSec));
        const mm = String(Math.floor(leftSec / 60)).padStart(2, "0");
        const ss = String(leftSec % 60).padStart(2, "0");
        const pct = Math.max(0, Math.min(100, Math.round(((totalSec - leftSec) / totalSec) * 100)));

        panel.classList.toggle("is-running", running);
        stateEl.setText(running ? "IN FOCUS" : leftSec < totalSec ? "PAUSED" : "READY");
        timeEl.setText(`${mm}:${ss}`);
        labelEl.setText(this.plugin.focusLabel ? String(this.plugin.focusLabel).slice(0, 36) : "Deep Work Sprint");
        fill.style.width = `${pct}%`;

        setAtButtonContent(toggleBtn, running ? "pause" : "play", running ? "Pause" : leftSec < totalSec ? "Resume" : "Start", {
          size: 12,
        });
        const curMins = Math.round(totalSec / 60);
        for (const [m, el] of presetBtns) {
          el.classList.toggle("is-active", m === curMins);
        }
      };

      syncFocusDom();
      const onFocusEvt = () => syncFocusDom();
      window.addEventListener("atelier:focus-state", onFocusEvt);
      const tickId = setInterval(() => {
        if (!panel.isConnected) {
          clearInterval(tickId);
          window.removeEventListener("atelier:focus-state", onFocusEvt);
          return;
        }
        if (this.plugin.focusRunning) syncFocusDom();
      }, 500);
      if (typeof this._registerCleanup === "function") {
        this._registerCleanup(() => {
          clearInterval(tickId);
          window.removeEventListener("atelier:focus-state", onFocusEvt);
        });
      }
    }

    _renderBookmarksWidget(body, data, widget) {
      const cfg = widget.config || {};
      const collection = String(cfg.collection || "all").trim();
      const maxItems = Math.max(3, Math.min(12, Number(cfg.maxItems) || 6));

      const syncedBundle = typeof this.getSyncedHomelabBundle === "function" ? this.getSyncedHomelabBundle(data) : {};
      const allBm =
        typeof this.mergeGrimoireBookmarks === "function"
          ? this.mergeGrimoireBookmarks(data.bookmarks || [], syncedBundle.grimoireBookmarks)
          : Array.isArray(data.bookmarks)
          ? data.bookmarks
          : [];

      let pool = allBm.filter((b) => b && b.status !== "archived" && b.url);
      if (collection && collection !== "all") {
        const colLow = collection.toLowerCase();
        pool = pool.filter(
          (b) =>
            String(b.category || "").toLowerCase() === colLow ||
            (Array.isArray(b.channels) && b.channels.some((c) => String(c || "").toLowerCase() === colLow)) ||
            (Array.isArray(b.tags) && b.tags.some((t) => String(t || "").toLowerCase() === colLow))
        );
      }

      const panel = body.createDiv({ cls: "at-panel at-w-bookmarks" });
      const head = panel.createDiv({ cls: "at-w-head" });
      const titleText =
        String(widget.title || "").trim() || (collection !== "all" ? `Bookmarks · ${collection}` : "Bookmarks");
      head.createEl("h3", { cls: "at-w-title", text: titleText });

      const acts = head.createDiv({ cls: "at-top-actions", attr: { style: "gap:8px;" } });
      const addB = acts.createEl("button", { cls: "at-mini-btn ghost", text: "+ Save", attr: { type: "button" } });
      addB.addEventListener("click", () => this.openBookmarkModal());
      const allLink = acts.createEl("button", { cls: "at-sec-link", text: "All →", attr: { type: "button" } });
      allLink.addEventListener("click", () => this._lpNavigate("bookmarks"));

      const shown = pool.slice(0, maxItems);
      if (shown.length === 0) {
        const emp = panel.createDiv({ cls: "at-w-empty" });
        emp.createSpan({ cls: "at-panel-meta", text: "No saved bookmarks match this filter yet." });
        const cta = emp.createEl("button", { cls: "at-action-btn accent", text: "+ Save Bookmark", attr: { type: "button" } });
        cta.addEventListener("click", () => this.openBookmarkModal());
        return;
      }

      const grid = panel.createDiv({ cls: "at-w-bookmarks-grid" });
      for (const bm of shown) {
        const card = grid.createDiv({ cls: "at-w-bm-card", attr: { title: bm.url } });
        card.createDiv({ cls: "at-w-bm-title", text: bm.title || bm.domain || bm.url });
        const meta = card.createDiv({ cls: "at-w-bm-meta" });
        let domain = bm.domain || "";
        if (!domain) {
          try {
            domain = new URL(bm.url).hostname.replace(/^www\./, "");
          } catch (_) {
            domain = "link";
          }
        }
        meta.createSpan({ cls: "at-w-bm-domain", text: domain });
        const colBadge = bm.category || (Array.isArray(bm.channels) && bm.channels[0]) || "";
        if (colBadge) meta.createSpan({ cls: "at-w-bm-col", text: colBadge });
        card.addEventListener("click", () => {
          if (/^https?:\/\//i.test(bm.url)) {
            window.open(bm.url, "_blank", "noopener");
          }
        });
      }
    }

    _renderGalleryPinboardWidget(body, data, widget) {
      const s = this.plugin.settings;
      const cfg = widget.config || {};
      const board = String(cfg.board || "all").trim();
      const favOnly = Boolean(cfg.favoritesOnly);
      const cols = Math.max(2, Math.min(4, Number(cfg.columns) || 3));
      const maxItems = Math.max(3, Math.min(12, Number(cfg.maxItems) || 6));

      const panel = body.createDiv({ cls: "at-panel at-w-gallery" });
      const head = panel.createDiv({ cls: "at-w-head" });
      const titleText =
        String(widget.title || "").trim() || (board !== "all" ? `Pinboard · ${board}` : "Gallery Pinboard");
      head.createEl("h3", { cls: "at-w-title", text: titleText });

      const jumpBtn = head.createEl("button", { cls: "at-sec-link", text: "Gallery →", attr: { type: "button" } });
      jumpBtn.addEventListener("click", () =>
        this._lpNavigate("gallery", {
          beforeRender: () => {
            if (board !== "all") this.galleryBoard = board;
          },
        })
      );

      const favSet = new Set(Array.isArray(s.galleryFavorites) ? s.galleryFavorites : []);
      const boardPaths =
        board !== "all" && Array.isArray(s.galleryBoards?.[board]) ? new Set(s.galleryBoards[board]) : null;

      let pool = (Array.isArray(data.galleryMedia) ? data.galleryMedia : []).filter((m) => m && m.kind === "image");
      if (boardPaths) pool = pool.filter((m) => boardPaths.has(m.path));
      if (favOnly) pool = pool.filter((m) => favSet.has(m.path));

      const shown = pool.slice(0, maxItems);
      if (shown.length === 0) {
        const emp = panel.createDiv({ cls: "at-w-empty" });
        emp.createSpan({ cls: "at-panel-meta", text: "No pinned images found for this board." });
        const cta = emp.createEl("button", { cls: "at-action-btn accent", text: "Open Gallery", attr: { type: "button" } });
        cta.addEventListener("click", () => this._lpNavigate("gallery"));
        return;
      }

      const grid = panel.createDiv({ cls: "at-w-gallery-grid" });
      grid.style.setProperty("--at-gallery-cols", String(cols));
      shown.forEach((item, idx) => {
        const f = this.app.vault.getAbstractFileByPath(item.path);
        const src = f && typeof this.app.vault.getResourcePath === "function" ? this.app.vault.getResourcePath(f) : "";
        const tile = grid.createDiv({ cls: "at-w-gallery-tile", attr: { tabindex: "0", title: item.name } });
        if (src) {
          const img = tile.createEl("img", { attr: { src, alt: item.name, loading: "lazy" } });
          img.addEventListener("error", () => {
            img.remove();
            mountAtIcon(tile, "image", { size: 22 });
          });
        } else {
          mountAtIcon(tile, "image", { size: 22 });
        }
        tile.createSpan({ cls: "at-w-gallery-cap", text: item.name });
        const openItem = () => {
          if (typeof this.openGalleryLightbox === "function") {
            this.openGalleryLightbox(shown, idx);
          } else {
            this.openPath(item.path, true);
          }
        };
        tile.addEventListener("click", openItem);
        tile.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openItem();
          }
        });
      });
    }

    _renderNoteEmbedWidget(body, data, widget, ctx) {
      const cfg = widget.config || {};
      const notePath = String(cfg.path || cfg.notePath || "").trim();
      const maxLines = Math.max(6, Math.min(40, Number(cfg.maxLines) || 18));
      const showQuickAppend = cfg.showQuickAppend !== false;

      const panel = body.createDiv({ cls: "at-panel at-w-note" });
      const file = notePath ? this.app.vault.getAbstractFileByPath(notePath) : null;

      const head = panel.createDiv({ cls: "at-w-head" });
      head.createEl("h3", {
        cls: "at-w-title",
        text: String(widget.title || "").trim() || (file ? file.basename : "Live Vault Note"),
      });
      const acts = head.createDiv({ cls: "at-top-actions", attr: { style: "gap:8px;" } });
      if (file) {
        const changeBtn = acts.createEl("button", {
          cls: "at-mini-btn ghost",
          text: "Change",
          attr: { type: "button", "data-action": "pick-embed-note", title: "Pick a different vault note" },
        });
        changeBtn.addEventListener("click", () => {
          const rootEl = body.closest?.(".atelier-studio-root") || this.contentEl;
          this._mountLiveWidgetInspector(rootEl, widget, ctx, data);
        });
        const openBtn = acts.createEl("button", {
          cls: "at-sec-link",
          text: "Open →",
          attr: { type: "button" },
        });
        openBtn.addEventListener("click", () => this.openPath(file.path, true));
      }

      if (!file) {
        const picker = panel.createDiv({ cls: "at-w-note-picker" });
        picker.createSpan({ cls: "at-panel-meta", text: "PIN ANY VAULT MARKDOWN NOTE" });
        const searchInp = picker.createEl("input", {
          type: "search",
          placeholder: "Search notes to embed…",
          attr: { "data-action": "embed-note-search", "aria-label": "Search vault note to embed" },
        });
        const listEl = picker.createDiv({ cls: "at-w-schedule-list", attr: { style: "max-height:190px;overflow-y:auto;" } });
        const mdFiles = (this.app.vault.getMarkdownFiles?.() || [])
          .slice()
          .sort((a, b) => (b.stat?.mtime || 0) - (a.stat?.mtime || 0));

        const renderMatches = (q) => {
          listEl.empty();
          const needle = String(q || "").trim().toLowerCase();
          const hits = (needle
            ? mdFiles.filter((f) => f.path.toLowerCase().includes(needle) || f.basename.toLowerCase().includes(needle))
            : mdFiles
          ).slice(0, 8);
          if (hits.length === 0) {
            listEl.createSpan({ cls: "at-panel-meta", text: "No matching notes." });
            return;
          }
          for (const mf of hits) {
            const btn = listEl.createEl("button", {
              cls: "at-mini-btn ghost",
              attr: {
                type: "button",
                "data-pick-note-path": mf.path,
                style: "justify-content:space-between;width:100%;text-align:left;padding:6px 10px;",
              },
            });
            btn.createSpan({ text: mf.basename, attr: { style: "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" } });
            const dir = mf.path.includes("/") ? mf.path.slice(0, mf.path.lastIndexOf("/")) : "";
            if (dir) {
              btn.createSpan({
                cls: "at-panel-meta",
                text: dir.slice(0, 26),
                attr: { style: "font-size:10px;opacity:0.75;flex-shrink:0;" },
              });
            }
            btn.addEventListener("click", async () => {
              const nextLayout = CORE.updateCanvasWidgetConfig(ctx.layout, widget.id, {
                config: { path: mf.path },
              });
              await this._commitCanvasLayout(ctx, nextLayout, {
                undoLabel: `Pinned "${mf.basename}"`,
              });
            });
          }
        };
        searchInp.addEventListener("input", () => renderMatches(searchInp.value));
        renderMatches("");
        return;
      }

      panel.createDiv({ cls: "at-w-note-path", text: file.path });
      const previewEl = panel.createDiv({ cls: "at-w-note-body" });
      previewEl.createSpan({ cls: "at-panel-meta", text: "Loading note…" });

      const appendRichInline = (parent, text) => {
        const str = String(text || "");
        const re = /\[\[([^\]]+)\]\]/g;
        let lastIdx = 0;
        let m;
        while ((m = re.exec(str)) !== null) {
          if (m.index > lastIdx) {
            parent.appendChild(document.createTextNode(str.slice(lastIdx, m.index)));
          }
          const rawTarget = m[1];
          const [linkPath, alias] = rawTarget.split("|");
          const pill = parent.createEl("button", {
            cls: "at-w-note-wikilink",
            text: (alias || linkPath).trim(),
            attr: { type: "button", title: `Open [[${linkPath.trim()}]]` },
          });
          pill.addEventListener("click", (e) => {
            e.stopPropagation();
            const dest = this.app.metadataCache?.getFirstLinkpathDest?.(linkPath.trim(), file.path);
            if (dest) this.openPath(dest.path, true);
            else this.openPath(`${linkPath.trim()}.md`, true);
          });
          lastIdx = re.lastIndex;
        }
        if (lastIdx < str.length) {
          parent.appendChild(document.createTextNode(str.slice(lastIdx)));
        }
      };

      const renderMarkdownPreview = async () => {
        try {
          const raw = await this.app.vault.cachedRead(file);
          if (!previewEl.isConnected) return;
          previewEl.empty();

          const allLines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
          let startIdx = 0;
          if (allLines[0]?.trim() === "---") {
            for (let i = 1; i < allLines.length; i++) {
              if (allLines[i]?.trim() === "---") {
                startIdx = i + 1;
                break;
              }
            }
          }

          let rendered = 0;
          for (let lineIdx = startIdx; lineIdx < allLines.length && rendered < maxLines; lineIdx++) {
            const line = allLines[lineIdx];
            const trimmed = line.trim();
            if (!trimmed) continue;

            const hM = trimmed.match(/^(#{1,3})\s+(.+)$/);
            if (hM) {
              const lvl = hM[1].length;
              const hEl = previewEl.createDiv({ cls: `at-w-note-h at-w-note-h${lvl}` });
              appendRichInline(hEl, hM[2]);
              rendered++;
              continue;
            }

            const cbM = line.match(/^(\s*[-*]\s*\[)([ xX])(\]\s+)(.+)$/);
            if (cbM) {
              const done = cbM[2].toLowerCase() === "x";
              const targetLineIdx = lineIdx;
              const row = previewEl.createDiv({ cls: `at-w-note-check-row${done ? " is-done" : ""}` });
              const cb = row.createEl("input", {
                cls: "at-w-note-check",
                type: "checkbox",
                attr: { "aria-label": cbM[4].trim() },
              });
              cb.checked = done;
              cb.addEventListener("change", async () => {
                const nextMark = cb.checked ? "x" : " ";
                const prevMark = done ? "x" : " ";
                this.plugin.recordSelfWrite(file.path);
                this._dirtyPaths.add(file.path);
                await this.app.vault.process(file, (content) => {
                  const arr = content.replace(/\r\n/g, "\n").split("\n");
                  if (arr[targetLineIdx]) {
                    arr[targetLineIdx] = arr[targetLineIdx].replace(/^(\s*[-*]\s*\[)[ xX](\])/, `$1${nextMark}$2`);
                  }
                  return arr.join("\n");
                });
                row.classList.toggle("is-done", cb.checked);
                this.plugin.playSound?.("check");
                this.showUndoToast(cb.checked ? "Completed note item" : "Reopened note item", async () => {
                  this.plugin.recordSelfWrite(file.path);
                  await this.app.vault.process(file, (content) => {
                    const arr = content.replace(/\r\n/g, "\n").split("\n");
                    if (arr[targetLineIdx]) {
                      arr[targetLineIdx] = arr[targetLineIdx].replace(/^(\s*[-*]\s*\[)[ xX](\])/, `$1${prevMark}$2`);
                    }
                    return arr.join("\n");
                  });
                  renderMarkdownPreview();
                });
              });
              const txtSpan = row.createSpan();
              appendRichInline(txtSpan, cbM[4].trim());
              rendered++;
              continue;
            }

            const bulM = trimmed.match(/^[-*]\s+(.+)$/);
            if (bulM) {
              const bEl = previewEl.createDiv({ cls: "at-w-note-bullet" });
              const sp = bEl.createSpan();
              appendRichInline(sp, bulM[1]);
              rendered++;
              continue;
            }

            const qM = trimmed.match(/^>\s*(.+)$/);
            if (qM) {
              const pEl = previewEl.createEl("p", {
                cls: "at-w-note-p",
                attr: { style: "padding-left:10px;border-left:2px solid var(--at-accent);font-style:italic;" },
              });
              appendRichInline(pEl, qM[1]);
              rendered++;
              continue;
            }

            const pEl = previewEl.createEl("p", { cls: "at-w-note-p" });
            appendRichInline(pEl, trimmed);
            rendered++;
          }

          if (rendered === 0) {
            previewEl.createSpan({ cls: "at-panel-meta", text: "Empty note — append a line below." });
          }
        } catch (_) {
          if (previewEl.isConnected) {
            previewEl.empty();
            previewEl.createSpan({ cls: "at-panel-meta", text: "Could not read note preview." });
          }
        }
      };

      renderMarkdownPreview();

      if (showQuickAppend) {
        if (!this._noteAppendModes) this._noteAppendModes = new Map();
        const modeKey = String(widget.id || file.path);
        const appRow = panel.createDiv({ cls: "at-w-note-append" });

        // Compact Note | Task Toggle Pill
        const modeToggle = appRow.createDiv({
          cls: "at-w-note-mode-toggle",
          attr: { role: "group", "aria-label": "Append format" },
        });
        const modeBtns = [];
        const syncMode = (nextMode) => {
          this._noteAppendModes.set(modeKey, nextMode);
          for (const [m, bEl] of modeBtns) {
            bEl.classList.toggle("is-active", m === nextMode);
            bEl.setAttribute("aria-pressed", m === nextMode ? "true" : "false");
          }
          inp.placeholder = nextMode === "task" ? `Add task to ${file.basename}…` : `Append note to ${file.basename}…`;
        };
        for (const [mv, ml] of [
          ["note", "Note"],
          ["task", "Task"],
        ]) {
          const mb = modeToggle.createEl("button", {
            text: ml,
            attr: { type: "button", "data-action": "note-embed-mode-toggle", "data-append-mode": mv },
          });
          modeBtns.push([mv, mb]);
          mb.addEventListener("click", () => {
            syncMode(mv);
            inp.focus();
          });
        }

        const inp = appRow.createEl("input", {
          type: "text",
          placeholder: `Append note to ${file.basename}…`,
          attr: { "data-action": "note-embed-append-input" },
        });
        syncMode(this._noteAppendModes.get(modeKey) || "note");

        const btn = appRow.createEl("button", {
          cls: "at-action-btn accent",
          text: "+ Append",
          attr: { type: "button", "data-action": "note-embed-append-submit" },
        });
        const commitAppend = async () => {
          const val = inp.value.trim();
          if (!val) return;
          inp.value = "";
          const curMode = this._noteAppendModes.get(modeKey) || "note";
          let formattedLine = val;
          if (curMode === "task") {
            formattedLine = /^[-*]\s*\[[ xX]\]/.test(val) ? val : `- [ ] ${val}`;
          } else {
            formattedLine = /^(?:[-*#>]|\d+\.)\s/.test(val) ? val : `- ${val}`;
          }
          const prevRaw = await this.app.vault.read(file);
          this.plugin.recordSelfWrite(file.path);
          this._dirtyPaths.add(file.path);
          await this.app.vault.process(file, (content) => {
            const sep = content.endsWith("\n") || !content ? "" : "\n";
            return `${content}${sep}${formattedLine}\n`;
          });
          this.plugin.playSound?.("click");
          this.showUndoToast(
            curMode === "task" ? `Added task to ${file.basename}` : `Appended to ${file.basename}`,
            async () => {
              this.plugin.recordSelfWrite(file.path);
              await this.app.vault.modify(file, prevRaw);
              renderMarkdownPreview();
            }
          );
          await renderMarkdownPreview();
        };
        btn.addEventListener("click", commitAppend);
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitAppend();
          }
        });
      }
    }

    _renderDailyMomentumWidget(body, data, widget) {
      const s = this.plugin.settings;
      const now = window.moment();
      const todayStr = now.format("YYYY-MM-DD");
      const cfg = widget.config || {};
      const showGoalPicker = cfg.showGoalPicker !== false;
      const showIntention = cfg.showIntention !== false;

      const completedToday = Array.isArray(data.completedToday) ? data.completedToday : [];
      const openDueToday = (data.openTasks || []).filter((t) => !t.isEmail && t.isOverdueOrToday).length;
      const acc = CORE.computeDailyAccomplishment({
        completedToday,
        openDueToday,
        readingMinToday: data.readingStats?.todayMin || 0,
        streakDays: data.readingStats?.streakDays || 0,
        hasDailyNote: Boolean(data.dailyNotes?.has?.(todayStr)),
      });

      const panel = body.createDiv({ cls: "at-panel at-w-momentum" });
      const head = panel.createDiv({ cls: "at-w-head" });
      head.createEl("h3", { cls: "at-w-title", text: String(widget.title || "").trim() || "Daily Momentum" });
      const wrapBtn = head.createEl("button", { cls: "at-sec-link", text: "Daily Wrap →", attr: { type: "button" } });
      wrapBtn.addEventListener("click", () => this.openDailyWrapModal());

      const mBody = panel.createDiv({ cls: "at-w-momentum-body" });
      const ringWrap = mBody.createDiv({ cls: "at-w-momentum-ring" });
      mountSvgMarkup(
        ringWrap,
        CORE.buildSvgRing(acc.pct, { size: 70, strokeWidth: 5, label: "" })
      );
      ringWrap.createSpan({ cls: "at-w-momentum-ring-val", text: `${acc.pct}%` });

      const info = mBody.createDiv({ cls: "at-w-momentum-info" });
      const stats = info.createDiv({ cls: "at-w-momentum-stats" });
      for (const [val, lbl] of [
        [String(acc.doneCount), "Wins"],
        [String(acc.openDueToday), "Due"],
        [`${acc.readingMinToday}m`, "Read"],
        [`${acc.streakDays}d`, "Streak"],
      ]) {
        const st = stats.createDiv({ cls: "at-w-momentum-stat" });
        st.createEl("strong", { text: val });
        st.createSpan({ text: lbl });
      }

      if (showGoalPicker && Array.isArray(data.goals) && data.goals.length > 0) {
        const gWrap = panel.createDiv({ cls: "at-w-momentum-goals" });
        for (const g of data.goals.slice(0, 5)) {
          const active = s.activeNorthStar === g.name;
          const gb = gWrap.createEl("button", {
            cls: `at-w-momentum-goal${active ? " is-active" : ""}`,
            attr: { type: "button", title: `Set North Star: ${g.name}` },
          });
          mountAtIcon(gb, "target", { size: 11, accent: active });
          gb.createSpan({ text: g.name });
          gb.addEventListener("click", async () => {
            s.activeNorthStar = active ? "" : g.name;
            await this.plugin.saveSettings();
            await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
          });
        }
      }

      if (showIntention) {
        const hasInt = Boolean(s.dailyIntention && s.dailyIntentionDate === todayStr);
        const intBox = panel.createDiv({ cls: "at-w-momentum-intention" });
        intBox.createSpan({ text: hasInt ? `“${s.dailyIntention}”` : "Set today's intention…" });
        const edBtn = intBox.createEl("button", {
          cls: "at-sec-link",
          text: hasInt ? "Edit" : "Set →",
          attr: { type: "button", style: "font-style:normal;flex-shrink:0;" },
        });
        edBtn.addEventListener("click", () => {
          this.realignOpen = true;
          this.render({ preserveScroll: true });
        });
      }
    }

    _renderHomelabVitalsWidget(body, data, widget) {
      const s = this.plugin.settings;
      const cfg = widget.config || {};
      const showServices = cfg.showServices !== false;
      const synced = typeof this.getSyncedHomelabBundle === "function" ? this.getSyncedHomelabBundle(data) : {};
      const rawVitals = synced.vitals || data.homelabVitals || null;
      const connectors = Array.isArray(s.homelabConnectors) ? s.homelabConnectors.filter((c) => c && c.enabled !== false) : [];
      const cache = s.homelabConnectorCache && typeof s.homelabConnectorCache === "object" ? s.homelabConnectorCache : {};
      const merged =
        typeof CORE?.mergeHomelabSources === "function"
          ? CORE.mergeHomelabSources(cache, rawVitals, data.snapshots || {}, connectors)
          : null;
      const vitals = merged?.vitals || rawVitals;
      const incidents =
        typeof CORE?.collectHomelabIncidents === "function"
          ? CORE.collectHomelabIncidents(cache, vitals, connectors)
          : [];
      const providers = data.syncState?.providers || {};

      const panel = body.createDiv({ cls: "at-panel at-w-vitals" });
      const head = panel.createDiv({ cls: "at-w-head" });
      const titleGrp = head.createDiv({ cls: "at-w-vitals-title-grp" });
      titleGrp.createEl("h3", { cls: "at-w-title", text: String(widget.title || "").trim() || "Homelab Vitals" });
      if (incidents.length > 0) {
        const hasCrit = incidents.some((inc) => inc.severity === "critical" || inc.severity === "down" || inc.severity === "error");
        const incBtn = titleGrp.createEl("button", {
          cls: `at-w-vitals-incident-badge${hasCrit ? " is-critical" : ""}`,
          text: `${incidents.length} ${incidents.length === 1 ? "alert" : "alerts"}`,
          attr: { type: "button", title: incidents.map((i) => `${i.source || i.service || ""}: ${i.title}`).join("\n") },
        });
        incBtn.addEventListener("click", () => {
          if (s.showServerTab) {
            this.activeTab = "ecosystem";
            this.homelabSection = "sync";
            this.render({ preserveScroll: false });
          }
        });
      }

      const navBtn = head.createEl("button", {
        cls: "at-sec-link",
        text: s.showServerTab ? "Homelab →" : "Settings →",
        attr: { type: "button" },
      });
      navBtn.addEventListener("click", () => {
        if (s.showServerTab) {
          this.activeTab = "ecosystem";
          this.render({ preserveScroll: false });
        } else {
          this.app.setting?.open?.();
          this.app.setting?.openTabById?.(this.plugin.manifest.id);
        }
      });

      const hasMetrics =
        vitals &&
        ((vitals.cpu_pct !== null && vitals.cpu_pct !== undefined) ||
          (vitals.ram_pct !== null && vitals.ram_pct !== undefined) ||
          (vitals.disk_pct !== null && vitals.disk_pct !== undefined) ||
          vitals.speedtest ||
          vitals.containers);

      const providerEntries = Object.entries(providers);
      const pinnedConns = connectors.filter((c) => c.pinnedToHome);
      const displayConns = pinnedConns.length > 0 ? pinnedConns : showServices ? connectors.slice(0, 4) : [];

      if (!hasMetrics && providerEntries.length === 0 && displayConns.length === 0) {
        const emp = panel.createDiv({ cls: "at-w-empty" });
        emp.createSpan({ cls: "at-panel-meta", text: "Homelab telemetry offline or not connected." });
        const cta = emp.createEl("button", { cls: "at-action-btn", text: "+ Add Service", attr: { type: "button" } });
        cta.addEventListener("click", () => {
          if (typeof HomelabConnectorModal === "function") {
            new HomelabConnectorModal(this.app, this.plugin, this).open();
          } else {
            this.app.setting?.open?.();
            this.app.setting?.openTabById?.(this.plugin.manifest.id);
          }
        });
        return;
      }

      if (hasMetrics) {
        const grid = panel.createDiv({ cls: "at-w-vitals-grid" });
        const addTile = (label, val, sub, level = "ok") => {
          const t = grid.createDiv({ cls: "at-w-vital-tile" });
          const top = t.createDiv({ cls: "at-w-vital-top" });
          top.createSpan({ cls: "at-w-vital-label", text: label });
          top.createSpan({ cls: `at-w-vital-dot${level === "warn" ? " is-warn" : level === "err" ? " is-err" : ""}` });
          t.createDiv({ cls: "at-w-vital-val", text: val });
          if (sub) t.createDiv({ cls: "at-w-vital-sub", text: sub });
        };

        if (vitals.cpu_pct !== null && vitals.cpu_pct !== undefined) {
          const cpu = Math.round(Number(vitals.cpu_pct));
          addTile("CPU", `${cpu}%`, vitals.host || "Host load", cpu >= 85 ? "err" : cpu >= 65 ? "warn" : "ok");
        }
        if (vitals.ram_pct !== null && vitals.ram_pct !== undefined) {
          const ram = Math.round(Number(vitals.ram_pct));
          const sub = vitals.ram_used_gb && vitals.ram_total_gb ? `${vitals.ram_used_gb} / ${vitals.ram_total_gb} GB` : "Memory";
          addTile("RAM", `${ram}%`, sub, ram >= 90 ? "err" : ram >= 75 ? "warn" : "ok");
        }
        if (vitals.disk_pct !== null && vitals.disk_pct !== undefined) {
          const disk = Math.round(Number(vitals.disk_pct));
          const sub = vitals.disk_used_gb && vitals.disk_total_gb ? `${vitals.disk_used_gb} / ${vitals.disk_total_gb} GB` : "Storage";
          addTile("DISK", `${disk}%`, sub, disk >= 90 ? "err" : disk >= 80 ? "warn" : "ok");
        }
        if (vitals.containers) {
          addTile("APPS", `${vitals.containers.running}/${vitals.containers.total}`, "Containers", "ok");
        }
        if (vitals.speedtest?.download_mbps) {
          addTile(
            "NET",
            `${Math.round(vitals.speedtest.download_mbps)} Mbps`,
            vitals.speedtest.ping_ms ? `${Math.round(vitals.speedtest.ping_ms)}ms ping` : "Download",
            "ok"
          );
        }
      }

      if (displayConns.length > 0) {
        const connRow = panel.createDiv({ cls: "at-w-vitals-connectors" });
        for (const conn of displayConns.slice(0, 6)) {
          const entry = cache[conn.id] || {};
          const st = String(entry.status || "unknown").toLowerCase();
          const dotCls = st === "ok" ? "" : st === "down" || st === "auth" || st === "error" ? " is-err" : " is-warn";
          const firstStat = Array.isArray(entry.stats) && entry.stats[0] ? `${entry.stats[0].value}` : "";
          const chip = connRow.createEl("button", {
            cls: "at-w-vital-conn-chip",
            attr: {
              type: "button",
              "data-connector-id": conn.id,
              title: `${conn.name}${firstStat ? ` · ${firstStat}` : ""}${Number.isFinite(entry.latencyMs) ? ` · ${Math.round(entry.latencyMs)}ms` : ""}`,
            },
          });
          chip.createSpan({ cls: `at-w-vital-dot${dotCls}` });
          chip.createSpan({ cls: "at-w-vital-conn-name", text: conn.name });
          if (firstStat) chip.createSpan({ cls: "at-w-vital-conn-stat", text: firstStat });
          chip.addEventListener("click", () => {
            const target = conn.href || conn.url;
            if (/^https?:\/\//i.test(target)) window.open(target, "_blank", "noopener,noreferrer");
          });
        }
      } else if (showServices && providerEntries.length > 0) {
        const svcRow = panel.createDiv({ cls: "at-w-vitals-services" });
        for (const [name, info] of providerEntries.slice(0, 8)) {
          const st = String(info?.status || "unknown").toLowerCase();
          const dotCls = st === "ok" ? "" : st === "error" || st === "failed" ? " is-err" : " is-warn";
          const chip = svcRow.createSpan({ cls: "at-w-vital-svc" });
          chip.createSpan({ cls: `at-w-vital-dot${dotCls}` });
          chip.createSpan({ text: name.charAt(0).toUpperCase() + name.slice(1) });
        }
      }
    }

    _renderEmailTriageWidget(body, data, widget) {
      const s = this.plugin.settings;
      const cfg = widget.config || {};
      const filterMode = ["all", "action", "unread"].includes(String(cfg.filter || "all")) ? String(cfg.filter || "all") : "all";
      const maxItems = Math.max(3, Math.min(10, Number(cfg.maxItems) || 5));

      const rawItems = Array.isArray(data?.emailTriageItems)
        ? data.emailTriageItems
        : typeof this._resolveEmailTriageItems === "function"
        ? this._resolveEmailTriageItems(data)
        : [];
      const filtered =
        typeof CORE?.filterEmailTriageItems === "function"
          ? CORE.filterEmailTriageItems(rawItems, filterMode, "")
          : rawItems.filter((it) => !it.dismissed && !it.triaged && !it.snoozed);
      const actionCnt = rawItems.filter((it) => !it.dismissed && !it.triaged && !it.snoozed && it.isActionNeeded).length;

      const panel = body.createDiv({ cls: "at-panel at-w-email-triage" });
      const head = panel.createDiv({ cls: "at-w-head" });
      const titleGrp = head.createDiv({ cls: "at-w-vitals-title-grp" });
      titleGrp.createEl("h3", { cls: "at-w-title", text: String(widget.title || "").trim() || "Email Triage" });
      if (filtered.length > 0) {
        titleGrp.createSpan({
          cls: `at-w-email-count${actionCnt > 0 ? " is-accent" : ""}`,
          text: String(filtered.length),
        });
      }

      const openBtn = head.createEl("button", {
        cls: "at-sec-link",
        text: "Inbox →",
        attr: { type: "button" },
      });
      openBtn.addEventListener("click", () => {
        if (s.showEmailTab) {
          this.activeTab = "email";
          this.render({ preserveScroll: false });
        } else if (s.showServerTab) {
          this.activeTab = "ecosystem";
          this.homelabSection = "email";
          this.render({ preserveScroll: false });
        } else {
          this.app.setting?.open?.();
          this.app.setting?.openTabById?.(this.plugin.manifest.id);
        }
      });

      if (filtered.length === 0) {
        const emp = panel.createDiv({ cls: "at-w-empty" });
        emp.createSpan({ cls: "at-panel-meta", text: rawItems.length === 0 ? "No inbox messages synced." : "Inbox clear." });
        if (rawItems.length === 0 && typeof this.plugin?.createLocalEmailInboxNote === "function") {
          const cta = emp.createEl("button", { cls: "at-mini-btn ghost", text: "Create Inbox Note", attr: { type: "button" } });
          cta.addEventListener("click", () => this.plugin.createLocalEmailInboxNote());
        }
        return;
      }

      const list = panel.createDiv({ cls: "at-w-email-list" });
      for (const item of filtered.slice(0, maxItems)) {
        const row = list.createDiv({
          cls: `at-w-email-row${item.unread ? " is-unread" : ""}`,
          attr: { "data-email-id": item.id },
        });
        const sender = String(item.senderName || item.senderEmail || "Mail").trim();
        const mono = sender
          .split(/\s+/)
          .map((p) => p[0] || "")
          .join("")
          .slice(0, 2)
          .toUpperCase() || "M";
        const av = row.createSpan({ cls: "at-email-avatar is-sm", text: mono, attr: { "aria-hidden": "true" } });
        if (item.unread) av.addClass("has-unread");

        const copy = row.createDiv({ cls: "at-w-email-copy" });
        const topLine = copy.createDiv({ cls: "at-w-email-top" });
        topLine.createSpan({ cls: "at-w-email-subj", text: item.subject || "(No subject)" });
        if (item.isActionNeeded) topLine.createSpan({ cls: "at-email-action-badge", text: "Action" });
        copy.createDiv({
          cls: "at-w-email-meta",
          text: [sender, item.account || item.folder || ""].filter(Boolean).join(" · "),
        });

        const acts = row.createDiv({ cls: "at-w-email-acts" });
        const toTaskB = acts.createEl("button", {
          cls: "at-mini-btn ghost",
          text: "→ Task",
          attr: { type: "button", title: "Create native task", "data-email-action": "task" },
        });
        toTaskB.addEventListener("click", async (e) => {
          e.stopPropagation();
          if (typeof this.plugin?.triageEmailAction === "function") {
            const res = await this.plugin.triageEmailAction(item, "task");
            if (res?.ok) {
              this.showUndoToast?.("Created task from email", async () => {
                await this.plugin.triageEmailAction(item, "undo", res.undoPayload);
                this.render({ preserveScroll: true });
              });
              this.render({ preserveScroll: true });
            }
          }
        });

        const doneB = acts.createEl("button", {
          cls: "at-mini-btn ghost",
          attr: { type: "button", title: "Mark done", "aria-label": "Mark done", "data-email-action": "done" },
        });
        mountAtIcon(doneB, "check", { size: 11.5 });
        doneB.addEventListener("click", async (e) => {
          e.stopPropagation();
          if (typeof this.plugin?.triageEmailAction === "function") {
            const res = await this.plugin.triageEmailAction(item, "done");
            if (res?.ok) {
              this.showUndoToast?.("Email triaged", async () => {
                await this.plugin.triageEmailAction(item, "undo", res.undoPayload);
                this.render({ preserveScroll: true });
              });
              this.render({ preserveScroll: true });
            }
          }
        });
      }
    }

    _renderSpacerDividerWidget(body, data, widget) {
      const cfg = widget.config || {};
      const heading = String(widget.title || cfg.heading || "").trim();
      const subtitle = String(cfg.subtitle || "").trim();
      const showRule = cfg.showRule !== false;

      const wrap = body.createDiv({ cls: "at-w-divider" });
      const textWrap = wrap.createDiv({ cls: "at-w-divider-text" });
      if (heading) {
        textWrap.createEl("h2", { cls: "at-w-divider-title", text: heading });
      } else if (this.canvasEditMode) {
        textWrap.createEl("h2", { cls: "at-w-divider-title", text: "Section Divider", attr: { style: "opacity:0.45;" } });
      }
      if (subtitle) {
        textWrap.createSpan({ cls: "at-w-divider-sub", text: subtitle });
      }
      if (showRule) {
        wrap.createDiv({ cls: "at-w-divider-rule" });
      }
    }

    // =========================================================================
    // JUMP BACK IN (recent-pinned) · RESURFACE · SPACE-AWARE NAVIGATION
    // =========================================================================

    /** Consent-gated navigation: never flips show*Tab silently. */
    _lpNavigate(tabId, opts = {}) {
      if (typeof this.navigateToTab === "function") return this.navigateToTab(tabId, opts);
      const s = this.plugin.settings;
      const enabled = typeof CORE.canvasSpaceEnabled === "function" ? CORE.canvasSpaceEnabled(s, tabId) : true;
      if (enabled) {
        if (typeof opts.beforeRender === "function") opts.beforeRender();
        if (opts.calendarView) this.calMode = opts.calendarView;
        this.activeTab = tabId;
        this.render({ preserveScroll: false });
        return true;
      }
      if (typeof opts.fallback === "function") {
        opts.fallback();
        return false;
      }
      const label = typeof CORE.canvasSpaceLabel === "function" ? CORE.canvasSpaceLabel(tabId, s) : tabId;
      new Notice(`${label} space is off`);
      return false;
    }

    /** Explicit opt-in from a user click ("Enable & add"). */
    async _lpEnableSpace(spaceId) {
      const s = this.plugin.settings;
      if (typeof this.plugin.setSpaceEnabled === "function") {
        await this.plugin.setSpaceEnabled(spaceId, true);
        return;
      }
      const sp = Array.isArray(CORE.ATELIER_SPACES) ? CORE.ATELIER_SPACES.find((x) => x && x.id === spaceId) : null;
      const flagMap = {
        overview: "showHomeTab",
        calendar: "showAgendaTab",
        studio: "showContentTab",
        library: "showLibraryTab",
        memos: "showMemosTab",
        gallery: "showGalleryTab",
        bookmarks: "showBookmarksTab",
        ecosystem: "showServerTab",
      };
      const flag = (sp && sp.flag) || flagMap[spaceId];
      if (flag) s[flag] = true;
      await this.plugin.saveSettings();
    }

    _lpSnippet(raw = "", max = 140) {
      if (typeof CORE.extractCleanSnippet === "function") {
        try {
          return String(CORE.extractCleanSnippet(raw, max) || "");
        } catch (_) {}
      }
      const body = String(raw || "")
        .replace(/^---\n[\s\S]*?\n---\n?/, "")
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/^#+\s.*$/gm, " ")
        .replace(/!\[\[[^\]]*\]\]|!\[[^\]]*\]\([^)]*\)/g, " ")
        .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
        .replace(/\[\[([^\]]+)\]\]/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/<[^>]+>/g, " ")
        .replace(/\^[A-Za-z0-9-]+\s*$/gm, " ")
        .replace(/^\s*[-*+]\s+\[.\]\s*/gm, "")
        .replace(/^\s*(?:[-*+>]|\d+\.)\s+/gm, "")
        .replace(/[*_`~=]+/g, "")
        .replace(/\s+/g, " ")
        .trim();
      return body.length > max ? `${body.slice(0, max - 1).trimEnd()}…` : body;
    }

    _lpIsExcludedPath(p = "", { stubs = false } = {}) {
      const path = String(p || "");
      const low = path.toLowerCase();
      if (low.startsWith("4-archives/") || low.startsWith("3-resources/integrations/") || low.startsWith(".obsidian/")) return true;
      if (low.startsWith("templates/") || low.includes("/templates/")) return true;
      if (low.includes(".sync-conflict-")) return true;
      const s = this.plugin.settings;
      const tasksDir = String(s.nativeTasksPath || "0-planning/Tasks").replace(/\/+$/, "").toLowerCase();
      const memosDir = String(s.nativeMemosPath || "0-planning/Memos").replace(/\/+$/, "").toLowerCase();
      if (low.startsWith(`${tasksDir}/`) || low.startsWith(`${memosDir}/`)) return true;
      if (stubs) {
        const dailyDir = String(this._cachedData?.vp?.dailyDir || "0-planning/1-daily").toLowerCase();
        if (low.startsWith(`${dailyDir}/`) || low.startsWith("0-planning/1-daily/")) return true;
        if (/^\d{4}-\d{2}-\d{2}\.md$/.test(path.split("/").pop() || "")) return true;
      }
      return false;
    }

    _lpRecentNotes(data) {
      if (Array.isArray(data?.recentNotes)) return data.recentNotes;
      if (Array.isArray(this._cachedData?.recentNotes)) return this._cachedData.recentNotes;
      const files = (this.app.vault.getMarkdownFiles?.() || [])
        .filter((f) => !this._lpIsExcludedPath(f.path))
        .sort((a, b) => (b.stat?.mtime || 0) - (a.stat?.mtime || 0))
        .slice(0, 24);
      return files.map((f) => ({
        path: f.path,
        basename: f.basename,
        folder: f.parent?.path && f.parent.path !== "/" ? f.parent.path : "",
        mtime: f.stat?.mtime || 0,
        size: f.stat?.size || 0,
        snippet: "",
        cover: "",
      }));
    }

    _lpStubNotes(data) {
      if (Array.isArray(data?.stubNotes)) return data.stubNotes;
      if (Array.isArray(this._cachedData?.stubNotes)) return this._cachedData.stubNotes;
      return (this.app.vault.getMarkdownFiles?.() || [])
        .filter((f) => {
          const size = f.stat?.size || 0;
          return size >= 1 && size <= 420 && !this._lpIsExcludedPath(f.path, { stubs: true });
        })
        .sort((a, b) => (a.stat?.mtime || 0) - (b.stat?.mtime || 0))
        .slice(0, 20)
        .map((f) => ({
          path: f.path,
          basename: f.basename,
          folder: f.parent?.path && f.parent.path !== "/" ? f.parent.path : "",
          mtime: f.stat?.mtime || 0,
          size: f.stat?.size || 0,
          snippet: "",
          cover: "",
        }));
    }

    _lpAgo(ms = 0) {
      const t = Number(ms) || 0;
      if (!t) return "";
      const diff = Math.max(0, Date.now() - t);
      const min = Math.floor(diff / 60000);
      if (min < 1) return "now";
      if (min < 60) return `${min}m`;
      const hr = Math.floor(min / 60);
      if (hr < 24) return `${hr}h`;
      const d = Math.floor(hr / 24);
      if (d < 7) return `${d}d`;
      if (d < 60) return `${Math.floor(d / 7)}w`;
      return window.moment ? window.moment(t).format("MMM D") : `${Math.floor(d / 30)}mo`;
    }

    _lpResolveCover(cover = "") {
      const raw = String(cover || "").trim().replace(/^\[\[|\]\]$/g, "").split("|")[0];
      if (!raw) return "";
      if (/^https?:\/\//i.test(raw)) return raw;
      return typeof this.resolveAsset === "function" ? this.resolveAsset(raw) || "" : "";
    }

    _lpPins() {
      const raw = Array.isArray(this.plugin.settings.pinnedNotes) ? this.plugin.settings.pinnedNotes : [];
      const out = [];
      const seen = new Set();
      for (const p of raw) {
        const path = String((p && typeof p === "object" ? p.path : p) || "").trim();
        if (!path || seen.has(path)) continue;
        seen.add(path);
        const af = this.app.vault.getAbstractFileByPath(path);
        if (!af) continue;
        const isFolder = Array.isArray(af.children);
        const kind = isFolder ? "folder" : /\.base$/i.test(path) ? "base" : "note";
        const label = String((p && p.label) || af.basename || af.name || path).replace(/\.(md|base)$/i, "");
        out.push({ path, kind, label, file: af });
      }
      return out;
    }

    _lpIsPinned(path = "") {
      return this._lpPins().some((p) => p.path === path);
    }

    async _lpTogglePin(path = "", kind = "") {
      const s = this.plugin.settings;
      const list = Array.isArray(s.pinnedNotes) ? s.pinnedNotes.slice() : [];
      const idx = list.findIndex((p) => String((p && typeof p === "object" ? p.path : p) || "") === path);
      if (idx >= 0) list.splice(idx, 1);
      else list.push(kind ? { path, kind } : { path });
      s.pinnedNotes = list;
      await this.plugin.saveSettings();
      this.plugin.playSound?.("click");
      this.render({ preserveScroll: true });
    }

    _lpOpenPinned(pin) {
      if (!pin) return;
      if (pin.kind === "folder") {
        const explorer = this.app.workspace.getLeavesOfType?.("file-explorer")?.[0];
        if (explorer?.view?.revealInFolder) {
          this.app.workspace.revealLeaf?.(explorer);
          explorer.view.revealInFolder(pin.file);
          return;
        }
        new Notice(pin.path);
        return;
      }
      if (pin.kind === "base") {
        this.app.workspace.openLinkText(pin.path, "", true);
        return;
      }
      this.openPath(pin.path, true);
    }

    async _lpNewInFolder(folderPath = "") {
      const folder = this.app.vault.getAbstractFileByPath(folderPath);
      try {
        let file = null;
        if (folder && typeof this.app.fileManager?.createNewMarkdownFile === "function") {
          file = await this.app.fileManager.createNewMarkdownFile(folder, "Untitled");
        } else {
          let n = 0;
          let target = `${folderPath}/Untitled.md`;
          while (this.app.vault.getAbstractFileByPath(target)) target = `${folderPath}/Untitled ${++n}.md`;
          file = await this.app.vault.create(target, "");
        }
        if (file) await this.app.workspace.getLeaf(true).openFile(file);
      } catch (err) {
        new Notice(`Couldn't create note: ${err?.message || err}`);
      }
    }

    _lpOpenPinPicker() {
      const FSM = obsidianMod.FuzzySuggestModal;
      const pinnedSet = new Set(this._lpPins().map((p) => p.path));
      const items = [];
      for (const f of this.app.vault.getAllLoadedFiles?.() || []) {
        if (!f || !f.path || f.path === "/" || pinnedSet.has(f.path)) continue;
        if (this._lpIsExcludedPath(f.path)) continue;
        const isFolder = Array.isArray(f.children);
        const ext = String(f.extension || "").toLowerCase();
        if (!isFolder && ext !== "md" && ext !== "base" && ext !== "canvas") continue;
        items.push({ path: f.path, kind: isFolder ? "folder" : ext === "base" ? "base" : "note" });
      }
      if (typeof FSM !== "function") {
        const active = this.plugin?._lastActiveMarkdownPath || this.app.workspace.getActiveFile?.()?.path;
        if (active) this._lpTogglePin(active, "note");
        return;
      }
      const view = this;
      class AtelierPinPicker extends FSM {
        getItems() {
          return items;
        }
        getItemText(item) {
          return item.kind === "folder" ? `${item.path}/` : item.path;
        }
        onChooseItem(item) {
          view._lpTogglePin(item.path, item.kind);
        }
      }
      const modal = new AtelierPinPicker(this.app);
      modal.setPlaceholder?.("Pin a note, folder, or base…");
      modal.open();
    }

    _renderRecentPinnedWidget(body, data, widget = {}) {
      const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
      const showPinned = cfg.showPinned !== false;
      const showRecent = cfg.showRecent !== false;
      const showSnippets = cfg.showSnippets !== false;
      const showCovers = cfg.showCovers !== false;
      const maxRecent = Math.max(3, Math.min(12, Number(cfg.maxRecent) || 6));
      const rawLpStyle = String(cfg.style || "list").trim().toLowerCase();
      const lpStyle = ["list", "cards", "compact"].includes(rawLpStyle) ? rawLpStyle : "list";

      const panel = body.createDiv({
        cls: `at-panel at-lp-widget is-lp-${lpStyle}`,
        attr: { "data-lp-style": lpStyle },
      });
      const head = panel.createDiv({ cls: "at-panel-head at-lp-head" });
      head.createEl("h3", { cls: "at-panel-title", text: String(widget.title || "").trim() || "Jump Back In" });
      const pinBtn = head.createEl("button", {
        cls: "at-mini-btn ghost at-lp-pin-add",
        attr: { type: "button", title: "Pin a note, folder, or base", "aria-label": "Pin" },
      });
      setAtButtonContent(pinBtn, "pin", "Pin", { size: 12 });
      pinBtn.addEventListener("click", () => this._lpOpenPinPicker());

      const pins = showPinned ? this._lpPins() : [];
      if (pins.length > 0) {
        const { track: rail } = createAtelierRail(panel, {
          axis: "x",
          size: "compact",
          shellCls: "at-lp-pins-shell",
          trackCls: "at-lp-pins",
        });
        for (const pin of pins) {
          const chip = rail.createDiv({ cls: `at-lp-pin is-${pin.kind}`, attr: { "data-pin-path": pin.path } });
          const open = chip.createEl("button", {
            cls: "at-lp-pin-open",
            attr: { type: "button", title: pin.path },
          });
          setAtButtonContent(open, pin.kind === "folder" ? "folder" : pin.kind === "base" ? "layers" : "note", pin.label, {
            size: 12,
          });
          open.addEventListener("click", () => this._lpOpenPinned(pin));
          if (pin.kind === "folder") {
            const add = chip.createEl("button", {
              cls: "at-lp-pin-new",
              attr: { type: "button", title: `New note in ${pin.label}`, "aria-label": `New note in ${pin.label}` },
            });
            mountAtIcon(add, "plus", { size: 11 });
            add.addEventListener("click", (e) => {
              e.stopPropagation();
              this._lpNewInFolder(pin.path);
            });
          }
          const un = chip.createEl("button", {
            cls: "at-lp-pin-x",
            attr: { type: "button", title: "Unpin", "aria-label": `Unpin ${pin.label}` },
          });
          mountAtIcon(un, "close", { size: 10 });
          un.addEventListener("click", (e) => {
            e.stopPropagation();
            this._lpTogglePin(pin.path);
          });
        }
      }

      if (!showRecent) return;
      const pinnedSet = new Set(pins.map((p) => p.path));
      const recent = this._lpRecentNotes(data)
        .filter((n) => n && n.path && !pinnedSet.has(n.path))
        .slice(0, maxRecent);
      if (recent.length === 0) {
        if (pins.length === 0) {
          const emp = panel.createDiv({ cls: "at-w-empty" });
          emp.createSpan({ cls: "at-panel-meta", text: "No recent notes yet." });
        }
        return;
      }

      const list = panel.createDiv({ cls: "at-lp-recent", attr: { role: "list" } });
      for (const note of recent) {
        const row = list.createDiv({
          cls: "at-lp-row",
          attr: { role: "listitem", tabindex: "0", "data-path": note.path },
        });
        if (showCovers) {
          const thumb = row.createDiv({ cls: "at-lp-thumb", attr: { "aria-hidden": "true" } });
          const src = this._lpResolveCover(note.cover);
          if (src) {
            const img = thumb.createEl("img", { attr: { src, alt: "", decoding: "async", loading: "lazy" } });
            img.addEventListener("error", () => {
              img.remove();
              thumb.setText(String(note.basename || "?").charAt(0).toUpperCase());
            });
          } else {
            thumb.setText(String(note.basename || "?").charAt(0).toUpperCase());
          }
        }
        const main = row.createDiv({ cls: "at-lp-row-main" });
        main.createDiv({ cls: "at-lp-row-title", text: note.basename || note.path });
        const sub = showSnippets && note.snippet ? note.snippet : note.folder || "";
        if (sub) main.createDiv({ cls: `at-lp-row-snip${note.snippet ? "" : " is-folder"}`, text: sub });
        row.createSpan({
          cls: "at-lp-row-time",
          text: this._lpAgo(note.mtime),
          attr: note.mtime && window.moment ? { title: window.moment(note.mtime).format("MMM D, YYYY · h:mm A") } : {},
        });
        const pinT = row.createEl("button", {
          cls: "at-lp-row-pin",
          attr: { type: "button", title: "Pin", "aria-label": `Pin ${note.basename}` },
        });
        mountAtIcon(pinT, "pin", { size: 12 });
        pinT.addEventListener("click", (e) => {
          e.stopPropagation();
          this._lpTogglePin(note.path, "note");
        });
        const open = (newTab) => this.openPath(note.path, newTab);
        row.addEventListener("click", () => open(true));
        row.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            open(true);
          } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const sib = e.key === "ArrowDown" ? row.nextElementSibling : row.previousElementSibling;
            sib?.focus?.();
          }
        });
      }
    }

    _lpResurfacePool(mode, data) {
      const snoozed = this.plugin.settings.resurfaceSnoozed || {};
      const now = Date.now();
      const isSnoozed = (p) => Number(snoozed[p] || 0) > now;
      if (mode === "stubs") return this._lpStubNotes(data).filter((n) => n && n.path && !isSnoozed(n.path));
      if (!this._lpRandomPoolCache || now - this._lpRandomPoolCache.at > 60000) {
        const recentCut = now - 14 * 86400000;
        const files = (this.app.vault.getMarkdownFiles?.() || []).filter(
          (f) => (f.stat?.mtime || 0) < recentCut && (f.stat?.size || 0) > 420 && !this._lpIsExcludedPath(f.path, { stubs: true })
        );
        this._lpRandomPoolCache = {
          at: now,
          items: files.map((f) => ({
            path: f.path,
            basename: f.basename,
            folder: f.parent?.path && f.parent.path !== "/" ? f.parent.path : "",
            mtime: f.stat?.mtime || 0,
            size: f.stat?.size || 0,
          })),
        };
      }
      return this._lpRandomPoolCache.items.filter((n) => !isSnoozed(n.path));
    }

    async _lpArchiveNote(path = "") {
      const file = this.app.vault.getAbstractFileByPath(path);
      if (!file || Array.isArray(file.children)) return;
      const target = `4-archives/${path}`;
      const dir = target.slice(0, target.lastIndexOf("/"));
      try {
        if (typeof this._ensureFolderExists === "function") await this._ensureFolderExists(dir);
        else if (!this.app.vault.getAbstractFileByPath(dir)) await this.app.vault.createFolder(dir).catch(() => {});
        if (this.app.vault.getAbstractFileByPath(target)) {
          new Notice("Already in 4-archives");
          return;
        }
        await this.app.fileManager.renameFile(file, target);
        this._lpRandomPoolCache = null;
        this.plugin.playSound?.("click");
        this.showUndoToast(`Archived ${file.basename}`, async () => {
          const moved = this.app.vault.getAbstractFileByPath(target);
          if (moved) await this.app.fileManager.renameFile(moved, path);
          this._lpRandomPoolCache = null;
          await this.render({ preserveScroll: true });
        });
        await this.render({ preserveScroll: true });
      } catch (err) {
        new Notice(`Couldn't archive: ${err?.message || err}`);
      }
    }

    _renderResurfaceWidget(body, data, widget = {}) {
      const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
      if (!this._lpResurfaceMode) this._lpResurfaceMode = cfg.mode === "stubs" ? "stubs" : "random";
      if (typeof this._lpResurfaceSeed !== "number") this._lpResurfaceSeed = Math.floor(Math.random() * 100000);
      const mode = this._lpResurfaceMode;
      const rawRsStyle = String(cfg.style || "editorial").trim().toLowerCase();
      const rsStyle = rawRsStyle === "minimal" ? "minimal" : "editorial";

      const panel = body.createDiv({
        cls: `at-panel at-lp-resurface is-rs-${rsStyle}`,
        attr: { "data-mode": mode, "data-rs-style": rsStyle },
      });
      const head = panel.createDiv({ cls: "at-panel-head at-lp-head" });
      head.createEl("h3", { cls: "at-panel-title", text: String(widget.title || "").trim() || "Resurface" });
      const seg = head.createDiv({ cls: "at-lp-seg", attr: { role: "tablist" } });
      for (const [id, label] of [
        ["random", "Random"],
        ["stubs", "Stubs"],
      ]) {
        const b = seg.createEl("button", {
          cls: `at-lp-seg-btn${mode === id ? " is-active" : ""}`,
          text: label,
          attr: { type: "button", role: "tab", "aria-selected": String(mode === id) },
        });
        b.addEventListener("click", () => {
          if (this._lpResurfaceMode === id) return;
          this._lpResurfaceMode = id;
          this.render({ preserveScroll: true });
        });
      }

      const pool = this._lpResurfacePool(mode, data);
      if (pool.length === 0) {
        const emp = panel.createDiv({ cls: "at-w-empty" });
        emp.createSpan({ cls: "at-panel-meta", text: mode === "stubs" ? "No stubs. Tidy vault." : "Nothing to resurface yet." });
        return;
      }
      const pick = pool[Math.abs(this._lpResurfaceSeed) % pool.length];

      const card = panel.createDiv({ cls: "at-lp-rs-card", attr: { "data-path": pick.path } });
      const titleBtn = card.createEl("button", {
        cls: "at-lp-rs-title",
        text: pick.basename || pick.path,
        attr: { type: "button", title: pick.path },
      });
      titleBtn.addEventListener("click", () => this.openPath(pick.path, true));
      const snip = card.createDiv({ cls: "at-lp-rs-snip" });
      if (pick.snippet) {
        snip.setText(pick.snippet);
      } else {
        const tf = this.app.vault.getAbstractFileByPath(pick.path);
        if (tf && !Array.isArray(tf.children)) {
          this.app.vault
            .cachedRead(tf)
            .then((txt) => {
              const clean = this._lpSnippet(txt, 160);
              if (clean) snip.setText(clean);
              else snip.remove();
            })
            .catch(() => snip.remove());
        }
      }
      const meta = card.createDiv({ cls: "at-lp-rs-meta" });
      const bits = [pick.folder, pick.mtime ? this._lpAgo(pick.mtime) : "", mode === "stubs" && pick.size ? `${pick.size} B` : ""].filter(
        Boolean
      );
      meta.setText(bits.join(" · "));

      const acts = panel.createDiv({ cls: "at-lp-rs-acts" });
      const openB = acts.createEl("button", { cls: "at-mini-btn at-lp-rs-open", attr: { type: "button" } });
      setAtButtonContent(openB, "arrow-up-right", "Open", { size: 12, iconPos: "right" });
      openB.addEventListener("click", () => this.openPath(pick.path, true));

      const snoozeB = acts.createEl("button", {
        cls: "at-mini-btn ghost",
        attr: { type: "button", title: "Hide for 30 days" },
      });
      setAtButtonContent(snoozeB, "clock", "30d", { size: 12 });
      snoozeB.addEventListener("click", async () => {
        const s = this.plugin.settings;
        const prev = Object.assign({}, s.resurfaceSnoozed || {});
        s.resurfaceSnoozed = Object.assign({}, prev, { [pick.path]: Date.now() + 30 * 86400000 });
        // prune expired entries
        for (const [k, v] of Object.entries(s.resurfaceSnoozed)) if (Number(v) < Date.now()) delete s.resurfaceSnoozed[k];
        await this.plugin.saveSettings();
        this.showUndoToast(`Snoozed ${pick.basename}`, async () => {
          s.resurfaceSnoozed = prev;
          await this.plugin.saveSettings();
          await this.render({ preserveScroll: true });
        });
        this.render({ preserveScroll: true });
      });

      const archB = acts.createEl("button", {
        cls: "at-mini-btn ghost",
        attr: { type: "button", title: "Move to 4-archives" },
      });
      setAtButtonContent(archB, "archive", "Archive", { size: 12 });
      archB.addEventListener("click", () => this._lpArchiveNote(pick.path));

      if (pool.length > 1) {
        const nextB = acts.createEl("button", {
          cls: "at-mini-btn ghost at-lp-rs-next",
          attr: { type: "button", title: "Another", "aria-label": "Another note" },
        });
        mountAtIcon(nextB, "repeat", { size: 12 });
        nextB.addEventListener("click", () => {
          this._lpResurfaceSeed += 1 + Math.floor(Math.random() * Math.max(1, pool.length - 1));
          this.render({ preserveScroll: true });
        });
      }
    }

    _renderCatalogMoreSpaces(grid, ctx, defs = [], scrollHost = null) {
      const s = this.plugin.settings;
      const group = grid.createEl("details", { cls: "at-lp-more-spaces" });
      if (this._lpMoreSpacesOpen) group.setAttribute("open", "");
      group.addEventListener("toggle", () => {
        this._lpMoreSpacesOpen = group.open;
      });
      const sum = group.createEl("summary", { cls: "at-lp-more-spaces-sum" });
      sum.createSpan({ text: "More spaces" });
      sum.createSpan({ cls: "at-lp-more-spaces-count", text: String(defs.length) });
      const list = group.createDiv({ cls: "at-lp-more-spaces-list" });
      for (const def of defs) {
        const space = typeof CORE.getCanvasWidgetSpace === "function" ? CORE.getCanvasWidgetSpace(def.type) : null;
        const spaceLabel = space && typeof CORE.canvasSpaceLabel === "function" ? CORE.canvasSpaceLabel(space, s) : "";
        const row = list.createDiv({ cls: "at-lp-more-row", attr: { "data-catalog-type": def.type } });
        const ico = row.createSpan({ cls: "at-widget-cat-ico" });
        mountAtIcon(ico, def.icon || "layout-bento", { size: 14 });
        const info = row.createDiv({ cls: "at-lp-more-info" });
        info.createDiv({ cls: "at-widget-catalog-name", text: def.label });
        if (spaceLabel) info.createDiv({ cls: "at-lp-more-space", text: spaceLabel });
        const btn = row.createEl("button", {
          cls: "at-widget-catalog-add",
          attr: { type: "button", "data-action": "enable-space-add-widget", "data-widget-type": def.type },
        });
        setAtButtonContent(btn, "plus", "Enable & add", { size: 11.5 });
        btn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          if (scrollHost) this._canvasCatalogScrollTop = scrollHost.scrollTop;
          if (space) await this._lpEnableSpace(space);
          const res = CORE.addCanvasWidget(ctx.layout, def.type);
          if (!res.widget) {
            this.render({ preserveScroll: true });
            return;
          }
          this._selectedWidgetId = res.widget.id;
          await this._commitCanvasLayout(ctx, res.layout, {
            undoLabel: `Added ${def.label}`,
            historyLabel: `Added ${def.label}`,
            scrollToWidgetId: res.widget.id,
            pulseWidgetId: res.widget.id,
            scrollBlock: "center",
          });
        });
      }
    }

    // =========================================================================
    // OPT-IN EDITORIAL CLOCK & CACHED WEATHER WIDGETS (Wave 16b)
    // =========================================================================

    _formatClockParts(date, use24h, showSeconds, timeZone = "") {
      const d = date instanceof Date ? date : new Date();
      try {
        const opts = {
          hour: use24h ? "2-digit" : "numeric",
          minute: "2-digit",
          ...(showSeconds ? { second: "2-digit" } : {}),
          hour12: !use24h,
          ...(timeZone ? { timeZone } : {}),
        };
        const parts = new Intl.DateTimeFormat(undefined, opts).formatToParts(d);
        let hour = "";
        let minute = "";
        let second = "";
        let period = "";
        for (const p of parts) {
          if (p.type === "hour") hour = p.value;
          else if (p.type === "minute") minute = p.value;
          else if (p.type === "second") second = p.value;
          else if (p.type === "dayPeriod") period = p.value.toUpperCase();
        }
        return { hm: `${hour}:${minute}`, second, period, valid: Boolean(hour && minute) };
      } catch (_) {
        if (timeZone) return { hm: "", second: "", period: "", valid: false };
        const h24 = d.getHours();
        const m = String(d.getMinutes()).padStart(2, "0");
        const sec = String(d.getSeconds()).padStart(2, "0");
        const h = use24h ? String(h24).padStart(2, "0") : String(h24 % 12 || 12);
        return { hm: `${h}:${m}`, second: showSeconds ? sec : "", period: use24h ? "" : h24 >= 12 ? "PM" : "AM", valid: true };
      }
    }

    _renderClockWidget(body, _data, widget = {}) {
      const s = this.plugin?.settings || {};
      const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
      const rawStyle = String(cfg.style || s.clockStyle || "editorial").toLowerCase();
      const style = ["editorial", "analog", "minimal"].includes(rawStyle) ? rawStyle : "editorial";
      const rawFmt = cfg.format && cfg.format !== "auto" ? cfg.format : s.clockFormat && s.clockFormat !== "auto" ? s.clockFormat : s.timeFormat || "12h";
      const use24h = String(rawFmt).toLowerCase() === "24h";
      const showSeconds = Boolean(cfg.showSeconds);
      const showDate = cfg.showDate !== false;
      const secondZone = String(cfg.secondZone || s.clockSecondZone || "").trim();
      const secondLabel = String(cfg.secondLabel || s.clockSecondLabel || "").trim();

      const panel = body.createDiv({
        cls: `at-panel at-clk-widget is-${style} is-clickable`,
        attr: {
          "data-clock-style": style,
          "data-action": "open-time-studio",
          role: "button",
          tabindex: "0",
          title: "Open Time & World Clock Studio",
          "aria-label": "Open Time & World Clock Studio",
        },
      });
      const openTimeModal = (ev) => {
        ev?.stopPropagation?.();
        if (typeof this.openTimeStudioModal === "function") {
          this.openTimeStudioModal({ format: rawFmt });
        } else if (typeof AtelierTimeStudioModal === "function") {
          new AtelierTimeStudioModal(this.app, this, { format: rawFmt }).open();
        }
      };
      panel.addEventListener("click", (ev) => {
        if (ev.target?.closest?.("button, input, form, a")) return;
        openTimeModal(ev);
      });
      panel.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          openTimeModal(ev);
        }
      });

      const customTitle = String(widget.title || "").trim();
      if (customTitle) {
        const head = panel.createDiv({ cls: "at-panel-head at-clk-head" });
        head.createEl("h3", { cls: "at-panel-title", text: customTitle });
      }

      const stage = panel.createDiv({ cls: "at-clk-stage" });

      let hourHand = null;
      let minHand = null;
      let secHand = null;
      if (style === "analog") {
        const SVG_NS = "http://www.w3.org/2000/svg";
        const dialWrap = stage.createDiv({ cls: "at-clk-dial-wrap", attr: { "aria-hidden": "true" } });
        const svg = document.createElementNS(SVG_NS, "svg");
        svg.setAttribute("viewBox", "0 0 120 120");
        svg.setAttribute("class", "at-clk-dial-svg");

        const rim = document.createElementNS(SVG_NS, "circle");
        rim.setAttribute("cx", "60");
        rim.setAttribute("cy", "60");
        rim.setAttribute("r", "54");
        rim.setAttribute("class", "at-clk-dial-rim");
        svg.appendChild(rim);

        for (let i = 0; i < 12; i++) {
          const deg = i * 30;
          const isMajor = i % 3 === 0;
          const tick = document.createElementNS(SVG_NS, "line");
          tick.setAttribute("x1", "60");
          tick.setAttribute("y1", isMajor ? "11" : "13");
          tick.setAttribute("x2", "60");
          tick.setAttribute("y2", isMajor ? "19" : "17");
          tick.setAttribute("transform", `rotate(${deg} 60 60)`);
          tick.setAttribute("class", isMajor ? "at-clk-tick is-major" : "at-clk-tick");
          svg.appendChild(tick);
        }

        hourHand = document.createElementNS(SVG_NS, "line");
        hourHand.setAttribute("x1", "60");
        hourHand.setAttribute("y1", "60");
        hourHand.setAttribute("x2", "60");
        hourHand.setAttribute("y2", "33");
        hourHand.setAttribute("class", "at-clk-hand-hour");
        svg.appendChild(hourHand);

        minHand = document.createElementNS(SVG_NS, "line");
        minHand.setAttribute("x1", "60");
        minHand.setAttribute("y1", "60");
        minHand.setAttribute("x2", "60");
        minHand.setAttribute("y2", "21");
        minHand.setAttribute("class", "at-clk-hand-min");
        svg.appendChild(minHand);

        secHand = document.createElementNS(SVG_NS, "line");
        secHand.setAttribute("x1", "60");
        secHand.setAttribute("y1", "67");
        secHand.setAttribute("x2", "60");
        secHand.setAttribute("y2", "18");
        secHand.setAttribute("class", "at-clk-hand-sec");
        svg.appendChild(secHand);

        const pin = document.createElementNS(SVG_NS, "circle");
        pin.setAttribute("cx", "60");
        pin.setAttribute("cy", "60");
        pin.setAttribute("r", "3.2");
        pin.setAttribute("class", "at-clk-pin");
        svg.appendChild(pin);

        dialWrap.appendChild(svg);
      }

      const readout = stage.createDiv({ cls: "at-clk-readout" });
      const timeRow = readout.createDiv({ cls: "at-clk-time-row" });
      const hmEl = timeRow.createSpan({ cls: "at-clk-hm" });
      const secEl = showSeconds ? timeRow.createSpan({ cls: "at-clk-sec" }) : null;
      const periodEl = !use24h ? timeRow.createSpan({ cls: "at-clk-period" }) : null;
      const dateEl = showDate ? readout.createDiv({ cls: "at-clk-date" }) : null;

      let zoneTimeEl = null;
      if (secondZone) {
        const probe = this._formatClockParts(new Date(), use24h, false, secondZone);
        if (probe.valid) {
          const zPill = readout.createDiv({ cls: "at-clk-zone-pill" });
          const zLbl = secondLabel || secondZone.split("/").pop().replace(/_/g, " ");
          zPill.createSpan({ cls: "at-clk-zone-lbl", text: zLbl });
          zoneTimeEl = zPill.createSpan({ cls: "at-clk-zone-time" });
        }
      }

      const paint = () => {
        const now = new Date();
        const parts = this._formatClockParts(now, use24h, showSeconds);
        hmEl.setText(parts.hm);
        if (secEl) secEl.setText(parts.second ? `:${parts.second}` : "");
        if (periodEl) periodEl.setText(parts.period);
        if (dateEl) {
          const dateText =
            typeof window !== "undefined" && typeof window.moment === "function"
              ? window.moment(now).format(style === "minimal" ? "ddd, MMM D" : "dddd · MMMM D")
              : now.toLocaleDateString(undefined, { weekday: style === "minimal" ? "short" : "long", month: "short", day: "numeric" });
          dateEl.setText(dateText);
        }
        if (hourHand && minHand && secHand) {
          const sec = now.getSeconds();
          const min = now.getMinutes() + sec / 60;
          const hr = (now.getHours() % 12) + min / 60;
          hourHand.setAttribute("transform", `rotate(${(hr * 30).toFixed(1)} 60 60)`);
          minHand.setAttribute("transform", `rotate(${(min * 6).toFixed(1)} 60 60)`);
          secHand.setAttribute("transform", `rotate(${(sec * 6).toFixed(1)} 60 60)`);
        }
        if (zoneTimeEl && secondZone) {
          const zp = this._formatClockParts(now, use24h, false, secondZone);
          zoneTimeEl.setText(zp.period ? `${zp.hm} ${zp.period}` : zp.hm);
        }
      };

      paint();
      const tickMs = showSeconds || style === "analog" ? 1000 : 15000;
      const timerId = window.setInterval(() => {
        if (!panel.isConnected) {
          window.clearInterval(timerId);
          return;
        }
        paint();
      }, tickMs);
      if (typeof this._registerCleanup === "function") {
        this._registerCleanup(() => window.clearInterval(timerId));
      }
    }

    _wxResolveUnit(rawUnit = "auto") {
      const u = String(rawUnit || "auto").toUpperCase();
      if (u === "C" || u === "F") return u;
      try {
        const loc = String(navigator?.language || "").toUpperCase();
        if (loc.endsWith("-US") || loc === "EN-US") return "F";
      } catch (_) {}
      return "C";
    }

    _wxFormatTemp(tempC, unit) {
      if (tempC === null || tempC === undefined || !Number.isFinite(Number(tempC))) return "—";
      const val = unit === "F" ? (Number(tempC) * 9) / 5 + 32 : Number(tempC);
      return `${Math.round(val)}°`;
    }

    _wxDescribeCode(code, isDay = 1) {
      const c = Number(code);
      if (c === 0) return { label: isDay ? "Clear" : "Clear night", kind: isDay ? "sun" : "moon" };
      if (c === 1) return { label: "Mostly clear", kind: isDay ? "partly" : "moon" };
      if (c === 2) return { label: "Partly cloudy", kind: "partly" };
      if (c === 3) return { label: "Overcast", kind: "cloud" };
      if (c === 45 || c === 48) return { label: "Fog", kind: "fog" };
      if (c >= 51 && c <= 57) return { label: "Drizzle", kind: "rain" };
      if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return { label: "Rain", kind: "rain" };
      if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { label: "Snow", kind: "snow" };
      if (c >= 95) return { label: "Storm", kind: "storm" };
      return { label: "Fair", kind: "partly" };
    }

    _wxMountGlyph(parent, kind = "sun", opts = {}) {
      const SVG_NS = "http://www.w3.org/2000/svg";
      const svg = document.createElementNS(SVG_NS, "svg");
      svg.setAttribute("viewBox", "0 0 36 36");
      svg.setAttribute("class", `at-wx-glyph is-${kind}`);
      svg.setAttribute("aria-hidden", "true");
      const sz = Number(opts?.size);
      if (Number.isFinite(sz) && sz > 0) {
        svg.setAttribute("width", String(sz));
        svg.setAttribute("height", String(sz));
      }
      const add = (tag, attrs) => {
        const el = document.createElementNS(SVG_NS, tag);
        for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
        svg.appendChild(el);
        return el;
      };
      if (kind === "sun") {
        add("circle", { cx: 18, cy: 18, r: 6.5, class: "at-wx-s-accent" });
        for (let i = 0; i < 8; i++) {
          add("line", { x1: 18, y1: 4.5, x2: 18, y2: 8, transform: `rotate(${i * 45} 18 18)`, class: "at-wx-s-accent" });
        }
      } else if (kind === "moon") {
        add("path", { d: "M24.5 21.5A9.5 9.5 0 0 1 14.5 11.5a9.5 9.5 0 1 0 10 10z", class: "at-wx-s-accent" });
      } else if (kind === "partly") {
        add("circle", { cx: 14, cy: 13.5, r: 4.5, class: "at-wx-s-accent" });
        add("line", { x1: 14, y1: 5.5, x2: 14, y2: 7.5, class: "at-wx-s-accent" });
        add("line", { x1: 6.5, y1: 13.5, x2: 8.5, y2: 13.5, class: "at-wx-s-accent" });
        add("line", { x1: 8.8, y1: 8.3, x2: 10.2, y2: 9.7, class: "at-wx-s-accent" });
        add("path", { d: "M12.5 26.5h13a5 5 0 0 0 .6-9.95A6.5 6.5 0 0 0 13.4 16a4.5 4.5 0 0 0-.9 10.5z", class: "at-wx-s-muted" });
      } else if (kind === "cloud") {
        add("path", { d: "M10.5 25.5h15.5a5.2 5.2 0 0 0 .7-10.35A7.2 7.2 0 0 0 12.6 14a4.8 4.8 0 0 0-2.1 11.5z", class: "at-wx-s-muted" });
      } else if (kind === "fog") {
        add("path", { d: "M10.5 20.5h15.5a4.5 4.5 0 0 0 .5-8.95A6.2 6.2 0 0 0 14.3 10.5a4.3 4.3 0 0 0-3.8 10z", class: "at-wx-s-muted" });
        add("line", { x1: 9, y1: 24.5, x2: 27, y2: 24.5, class: "at-wx-s-accent" });
        add("line", { x1: 12, y1: 28.5, x2: 24, y2: 28.5, class: "at-wx-s-muted" });
      } else if (kind === "rain") {
        add("path", { d: "M10.5 21.5h15.5a4.5 4.5 0 0 0 .5-8.95A6.2 6.2 0 0 0 14.3 11.5a4.3 4.3 0 0 0-3.8 10z", class: "at-wx-s-muted" });
        add("line", { x1: 13.5, y1: 24.5, x2: 12, y2: 29, class: "at-wx-s-accent" });
        add("line", { x1: 18.5, y1: 24.5, x2: 17, y2: 29, class: "at-wx-s-accent" });
        add("line", { x1: 23.5, y1: 24.5, x2: 22, y2: 29, class: "at-wx-s-accent" });
      } else if (kind === "snow") {
        add("path", { d: "M10.5 21.5h15.5a4.5 4.5 0 0 0 .5-8.95A6.2 6.2 0 0 0 14.3 11.5a4.3 4.3 0 0 0-3.8 10z", class: "at-wx-s-muted" });
        add("circle", { cx: 13, cy: 26.5, r: 1.2, class: "at-wx-s-accent-fill" });
        add("circle", { cx: 18.5, cy: 28, r: 1.2, class: "at-wx-s-accent-fill" });
        add("circle", { cx: 24, cy: 26.5, r: 1.2, class: "at-wx-s-accent-fill" });
      } else {
        add("path", { d: "M10.5 20.5h15.5a4.5 4.5 0 0 0 .5-8.95A6.2 6.2 0 0 0 14.3 10.5a4.3 4.3 0 0 0-3.8 10z", class: "at-wx-s-muted" });
        add("polyline", { points: "19,21 15.5,26 19,26 16.5,31", class: "at-wx-s-accent" });
      }
      parent.appendChild(svg);
      return svg;
    }

    async _wxRequestJson(url) {
      if (obsidianMod && typeof obsidianMod.requestUrl === "function") {
        const res = await obsidianMod.requestUrl({ url, method: "GET", throw: false });
        if (res && res.status >= 200 && res.status < 300) {
          return res.json !== undefined ? res.json : JSON.parse(res.text || "{}");
        }
        throw new Error(`HTTP ${res?.status || "error"}`);
      }
      if (typeof fetch === "function") {
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.json();
      }
      throw new Error("Offline");
    }

    async _wxRefresh(cityQuery, opts = {}) {
      const s = this.plugin?.settings;
      if (!s) return null;
      const query = String(cityQuery || s.weatherLocation || "").trim();
      if (!query) return null;
      const cacheKey = query.toLowerCase();
      if (!this.plugin._wxInFlightMap) this.plugin._wxInFlightMap = new Map();
      const existingPromise = this.plugin._wxInFlightMap.get(cacheKey);
      if ((existingPromise || (this._wxInFlight && this._wxInFlightKey === cacheKey)) && !opts.force) {
        return existingPromise || null;
      }
      this._wxInFlight = true;
      this._wxInFlightKey = cacheKey;
      this._wxError = "";
      let updated = false;
      const run = (async () => {
        try {
          let lat = Number.isFinite(Number(s.weatherLat)) ? Number(s.weatherLat) : null;
          let lon = Number.isFinite(Number(s.weatherLon)) ? Number(s.weatherLon) : null;
          let resolvedName = s.weatherCache?.resolvedName || query;
          const needGeocode =
            opts.regeocode ||
            lat === null ||
            lon === null ||
            String(s.weatherCache?.query || "").toLowerCase() !== cacheKey;

          if (needGeocode) {
            const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=1&language=en&format=json`;
            const geo = await this._wxRequestJson(geoUrl);
            const hit = Array.isArray(geo?.results) ? geo.results[0] : null;
            if (!hit || !Number.isFinite(Number(hit.latitude)) || !Number.isFinite(Number(hit.longitude))) {
              this._wxError = "City not found";
              return null;
            }
            lat = Number(hit.latitude);
            lon = Number(hit.longitude);
            resolvedName = hit.admin1 ? `${hit.name}, ${hit.admin1}` : hit.country_code ? `${hit.name}, ${hit.country_code}` : hit.name;
            s.weatherLat = lat;
            s.weatherLon = lon;
          }

          const fxUrl =
            typeof CORE.buildWeatherForecastUrl === "function"
              ? CORE.buildWeatherForecastUrl(lat, lon)
              : `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,is_day,wind_speed_10m,surface_pressure&hourly=temperature_2m,precipitation_probability,weather_code,is_day&daily=weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,uv_index_max,precipitation_probability_max&timezone=auto&forecast_days=7`;
          const fx = await this._wxRequestJson(fxUrl);
          const nextCache =
            typeof CORE.normalizeWeatherForecast === "function"
              ? CORE.normalizeWeatherForecast(fx, { query, resolvedName, lat, lon, fetchedAt: Date.now() })
              : {
                  query,
                  resolvedName,
                  lat,
                  lon,
                  fetchedAt: Date.now(),
                  tempC: Number(fx?.current?.temperature_2m),
                  feelsLikeC: Number(fx?.current?.apparent_temperature),
                  highC: Array.isArray(fx?.daily?.temperature_2m_max) ? Number(fx.daily.temperature_2m_max[0]) : null,
                  lowC: Array.isArray(fx?.daily?.temperature_2m_min) ? Number(fx.daily.temperature_2m_min[0]) : null,
                  code: Number(fx?.current?.weather_code ?? 0),
                  isDay: Number(fx?.current?.is_day ?? 1),
                  windKmh: Number(fx?.current?.wind_speed_10m ?? 0),
                };
          s.weatherCache = nextCache;
          updated = true;
          await this.plugin.saveSettings();
          return nextCache;
        } catch (_) {
          this._wxError = "Offline";
          return null;
        } finally {
          this._wxInFlight = false;
          if (this.plugin?._wxInFlightMap?.get(cacheKey) === run) {
            this.plugin._wxInFlightMap.delete(cacheKey);
          }
          if (this.contentEl?.isConnected && (updated || !opts.silent)) {
            this.render({ preserveScroll: true });
          }
        }
      })();
      this.plugin._wxInFlightMap.set(cacheKey, run);
      return run;
    }

    openWeatherStudioModal(opts = {}) {
      if (typeof AtelierWeatherStudioModal === "function") {
        new AtelierWeatherStudioModal(this.app, this, opts).open();
      }
    }

    openTimeStudioModal(opts = {}) {
      if (typeof AtelierTimeStudioModal === "function") {
        new AtelierTimeStudioModal(this.app, this, opts).open();
      }
    }

    openTimerStudioModal(opts = {}) {
      const openTasks = Array.isArray(opts.tasks)
        ? opts.tasks
        : Array.isArray(this._cachedData?.openTasks)
        ? this._cachedData.openTasks.filter((t) => t && !t.isEmail)
        : [];
      const payload = Object.assign({}, opts, { tasks: openTasks, view: this });
      if (typeof this.plugin?.openTimerStudioModal === "function") {
        return this.plugin.openTimerStudioModal(payload);
      }
      if (typeof AtelierTimerStudioModal === "function") {
        const m = new AtelierTimerStudioModal(this.app, this.plugin, payload);
        m.open();
        return m;
      }
      this.plugin?.openFocusOverlay?.();
      return null;
    }

    _enhanceHabitsWidgetLayout(body, data, widget = {}, sizeClass = "square") {
      const panel = body?.querySelector?.(".at-habits-widget");
      if (!panel) return;

      // Remove inline Grid|Rings|List style switcher from the Home Habits Bento widget header
      // (style is controlled calmly via Habits Space or the Widget Inspector, adapting cleanly to card size).
      panel.querySelectorAll(".at-habits-style-seg, .at-style-seg, .at-dg-switch").forEach((el) => el.remove());

      // Keep the Home Habits header link calm & consistent ("Habits →")
      const navLink = panel.querySelector(".at-habits-w-acts .at-sec-link");
      if (navLink) {
        navLink.setText("Habits →");
        navLink.setAttribute("title", "Open Habits");
      }

      const listEl = panel.querySelector(".at-habits-w-list");
      const allHabits = Array.isArray(data?.habits)
        ? data.habits
        : Array.isArray(this._habitsList)
        ? this._habitsList
        : [];
      const active = allHabits.filter((h) => h && !h.archived);
      const visibleCount = listEl ? listEl.children.length : 0;
      const rowSpan = Math.max(1, Math.min(6, Number(widget.rowSpan) || 2));
      const colSpan = Math.max(3, Math.min(12, Number(widget.colSpan) || 5));

      panel.setAttribute("data-habit-count", String(visibleCount));
      panel.setAttribute("data-habit-rows", String(rowSpan));
      panel.setAttribute("data-habit-cols", String(colSpan));
      panel.setAttribute("data-habit-size", String(sizeClass || "square"));

      // Append a calm rhythm footer in 2r..4r cards when habits exist so tall/wide cards fill gracefully with zero dead void
      if (active.length === 0 || rowSpan < 2 || panel.querySelector(".at-habits-w-foot")) return;
      // One meter per card: this richer footer (bar + streak + 7-day spark) replaces the plain rhythm line.
      panel.querySelectorAll(".at-habits-w-rhythm-foot").forEach((el) => el.remove());

      // A short list leaves room: offer a few starters instead of dead space (never ones already tracked).
      if (listEl && visibleCount > 0 && visibleCount < 3 && typeof CORE.upsertHabit === "function" && typeof this._saveHabitsList === "function") {
        const have = new Set(allHabits.map((h) => String(h?.title || "").trim().toLowerCase()));
        const ideas = [
          ["Read 20 min", "daily"],
          ["Move 30 min", "5x/week"],
          ["Journal", "daily"],
          ["Drink water", "daily"],
          ["Stretch", "daily"],
        ]
          .filter(([t]) => !have.has(t.toLowerCase()))
          .slice(0, 3);
        if (ideas.length) {
          const sug = listEl.insertAdjacentElement("afterend", panel.ownerDocument.createElement("div"));
          sug.className = "at-habits-w-suggest";
          const lbl = sug.ownerDocument.createElement("span");
          lbl.className = "at-habits-w-suggest-lbl";
          lbl.textContent = "Add another";
          sug.appendChild(lbl);
          const todayKey = window.moment().format("YYYY-MM-DD");
          for (const [title, cadence] of ideas) {
            const chip = sug.ownerDocument.createElement("button");
            chip.type = "button";
            chip.className = "at-habits-invite-chip is-small";
            chip.textContent = `+ ${title}`;
            chip.setAttribute("data-habit-starter", title);
            chip.addEventListener("click", async () => {
              chip.disabled = true;
              const next = CORE.upsertHabit(this._habitsList || allHabits, { title, cadence }, todayKey);
              await this._saveHabitsList(next, { todayStr: todayKey, undoLabel: `Added habit "${title}"` });
              await this.render({ preserveScroll: true });
            });
            sug.appendChild(chip);
          }
        }
      }

      const todayStr = window.moment().format("YYYY-MM-DD");
      const summary =
        typeof CORE.computeDailyHabitSummary === "function"
          ? CORE.computeDailyHabitSummary(allHabits, todayStr)
          : {
              doneDue: active.filter((h) => h.doneToday).length,
              totalDue: active.length,
              allDone: active.every((h) => h.doneToday),
            };
      const pct = summary.totalDue > 0 ? Math.round((summary.doneDue / summary.totalDue) * 100) : 0;
      const bestStreak = active.reduce((best, h) => Math.max(best, Number(h.currentStreak) || 0), 0);
      const recent7 = typeof CORE.getRecentHabitDates === "function" ? CORE.getRecentHabitDates(todayStr, 7) : [];

      const foot = panel.createDiv({ cls: "at-habits-w-foot" });
      const footLeft = foot.createDiv({ cls: "at-habits-w-foot-left" });
      const bar = footLeft.createDiv({ cls: "at-habits-w-foot-bar" });
      const fill = bar.createDiv({ cls: "at-habits-w-foot-fill" });
      fill.style.width = `${Math.max(pct > 0 ? 6 : 0, Math.min(100, pct))}%`;
      const summaryText = summary.allDone
        ? "All habits complete today"
        : bestStreak >= 2
        ? `${pct}% today · ${bestStreak}d top streak`
        : `${summary.doneDue} of ${summary.totalDue} done today`;
      footLeft.createSpan({ cls: "at-habits-w-foot-txt", text: summaryText });

      if (recent7.length > 0) {
        const spark = foot.createDiv({
          cls: "at-habits-w-foot-spark",
          attr: { title: "7-day habit completion rhythm" },
        });
        for (const ds of recent7) {
          let hit = 0;
          for (const h of active) {
            if (Array.isArray(h.log) && h.log.includes(ds)) hit++;
          }
          const ratio = active.length > 0 ? hit / active.length : 0;
          const col = spark.createSpan({
            cls: `at-habits-w-foot-col${ds === todayStr ? " is-today" : ""}${ratio >= 0.8 ? " is-high" : ""}`,
            attr: { title: `${ds}: ${hit}/${active.length}` },
          });
          col.style.height = `${Math.max(20, Math.round(ratio * 100))}%`;
        }
      }
    }

    /** Hourly strip + 5-day list; CSS container queries reveal them as the tile grows. */
    _wxRenderAdaptiveForecast(panel, cache, unit) {
      const hours = Array.isArray(cache?.hourly24) ? cache.hourly24 : [];
      const days = Array.isArray(cache?.daily7) ? cache.daily7 : [];
      const m = window.moment;
      let hasHourly = false;
      let hasDaily = false;
      if (hours.length >= 4) {
        const nowMs = Date.now();
        const upcoming = hours.filter((h) => !m || m(h.time).valueOf() >= nowMs - 60 * 60 * 1000).slice(0, 8);
        if (upcoming.length >= 4) {
          hasHourly = true;
          const strip = panel.createDiv({ cls: "at-wx-hourly", attr: { "aria-label": "Next hours" } });
          upcoming.forEach((h, i) => {
            const cell = strip.createDiv({ cls: "at-wx-hour" });
            cell.createSpan({ cls: "at-wx-hour-t", text: i === 0 ? "Now" : m ? m(h.time).format(this.plugin?.settings?.timeFormat === "24h" ? "HH" : "ha") : "" });
            const g = cell.createSpan({ cls: "at-wx-hour-g" });
            this._wxMountGlyph(g, this._wxDescribeCode(h.code, h.isDay).kind, { size: 18 });
            cell.createSpan({ cls: "at-wx-hour-v", text: this._wxFormatTemp(h.tempC, unit) });
            if (Number(h.precipPct) >= 30) cell.createSpan({ cls: "at-wx-hour-p", text: `${Math.round(h.precipPct)}%` });
          });
        }
      }
      if (days.length >= 3) {
        hasDaily = true;
        const shown = days.slice(0, 5);
        const lo = Math.min(...shown.map((d) => Number(d.lowC)).filter(Number.isFinite));
        const hi = Math.max(...shown.map((d) => Number(d.highC)).filter(Number.isFinite));
        const span = Math.max(1, hi - lo);
        const list = panel.createDiv({ cls: "at-wx-daily", attr: { "aria-label": "Next days" } });
        shown.forEach((d, i) => {
          const row = list.createDiv({ cls: "at-wx-day" });
          row.createSpan({ cls: "at-wx-day-n", text: i === 0 ? "Today" : m ? m(d.date).format("ddd") : d.date });
          const g = row.createSpan({ cls: "at-wx-day-g" });
          this._wxMountGlyph(g, this._wxDescribeCode(d.code, 1).kind, { size: 16 });
          row.createSpan({ cls: "at-wx-day-lo", text: this._wxFormatTemp(d.lowC, unit) });
          const bar = row.createSpan({ cls: "at-wx-day-bar" });
          const fill = bar.createSpan({ cls: "at-wx-day-fill" });
          fill.style.left = `${Math.round(((Number(d.lowC) - lo) / span) * 100)}%`;
          fill.style.right = `${Math.round(((hi - Number(d.highC)) / span) * 100)}%`;
          row.createSpan({ cls: "at-wx-day-hi", text: this._wxFormatTemp(d.highC, unit) });
        });
      }
      panel.classList.toggle("has-wx-hourly", hasHourly);
      panel.classList.toggle("has-wx-daily", hasDaily);
      return { hasHourly, hasDaily };
    }

    _renderWeatherWidget(body, _data, widget = {}) {
      const s = this.plugin?.settings || {};
      const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
      const location = String(cfg.location || s.weatherLocation || "").trim();
      const unitPref = cfg.units && cfg.units !== "auto" ? cfg.units : s.weatherUnits || "auto";
      const unit = this._wxResolveUnit(unitPref);
      const showDetails = cfg.showDetails !== false;
      const cache = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
      const cacheMatches = Boolean(cache && (!location || String(cache.query || "").toLowerCase() === location.toLowerCase()));
      const cacheAgeMs = cacheMatches && cache.fetchedAt ? Math.max(0, Date.now() - Number(cache.fetchedAt)) : Infinity;
      const isFresh = cacheAgeMs < 30 * 60 * 1000;

      const rawWxStyle = String(cfg.style || "editorial").trim().toLowerCase();
      const wxStyle = ["editorial", "compact", "atmospheric"].includes(rawWxStyle) ? rawWxStyle : "editorial";
      const wxRows = Math.max(1, Number(widget.rowSpan) || 1);
      const panel = body.createDiv({
        cls: `at-panel at-wx-widget is-wx-${wxStyle} is-adaptive`,
        attr: { "data-wx-style": wxStyle, "data-wx-rows": String(Math.min(3, wxRows)) },
      });
      const hostTile = body.closest?.(".at-bento-widget");
      if (hostTile) hostTile.setAttribute("data-wx-style", wxStyle);

      // Quiet inline city setup when unset or editing
      if (!location || this._wxEditingCity) {
        panel.addClass("is-wx-setup");
        if (!location) panel.addClass("is-wx-unconfigured");
        const head = panel.createDiv({ cls: "at-panel-head at-wx-head" });
        const titleWrap = head.createDiv({ cls: "at-wx-setup-title-grp" });
        const headGlyph = titleWrap.createSpan({ cls: "at-wx-setup-mini-glyph" });
        this._wxMountGlyph(headGlyph, "partly", { size: 18 });
        titleWrap.createEl("h3", { cls: "at-panel-title", text: String(widget.title || "").trim() || "Weather" });
        if (location && this._wxEditingCity) {
          const cancelB = head.createEl("button", { cls: "at-mini-btn ghost", text: "Cancel", attr: { type: "button" } });
          cancelB.addEventListener("click", () => {
            this._wxEditingCity = false;
            this.render({ preserveScroll: true });
          });
        } else if (!location) {
          const promptLbl = head.createSpan({ cls: "at-wx-setup-cue", text: "Choose your city →" });
          promptLbl.addEventListener("click", () => inp?.focus?.());
        }
        if (!location) {
          const invite = panel.createDiv({ cls: "at-wx-invite" });
          const g = invite.createDiv({ cls: "at-wx-invite-glyph" });
          this._wxMountGlyph(g, "partly", { size: 34 });
          invite.createDiv({ cls: "at-wx-invite-title", text: "Choose your city →" });
          invite.createDiv({ cls: "at-wx-invite-copy", text: "Live sky, hourly & 5-day forecast — no account needed." });
        }
        const form = panel.createEl("form", { cls: "at-wx-setup" });
        const inp = form.createEl("input", {
          cls: "at-inline-input at-wx-city-inp",
          type: "text",
          placeholder: "City (e.g. Tokyo, Toronto)…",
          attr: { "aria-label": "Weather city" },
        });
        inp.value = location;
        const setBtn = form.createEl("button", {
          cls: "at-mini-btn active at-wx-set-btn",
          text: "Set →",
          attr: { type: "submit" },
        });
        form.addEventListener("submit", async (e) => {
          e.preventDefault();
          const nextCity = inp.value.trim();
          if (!nextCity) {
            inp.focus();
            return;
          }
          setBtn.disabled = true;
          s.weatherLocation = nextCity;
          s.weatherLat = null;
          s.weatherLon = null;
          if (cfg.location) cfg.location = nextCity;
          this._wxEditingCity = false;
          await this.plugin.saveSettings();
          this._wxRefresh(nextCity, { force: true, regeocode: true });
          this.render({ preserveScroll: true });
        });
        return;
      }

      // Trigger silent background refresh if stale (never blocks initial render!)
      if (!isFresh && !this._wxInFlight && !this._wxError) {
        this._wxRefresh(location);
      }

      const openWxModal = (ev) => {
        ev?.stopPropagation?.();
        this.openWeatherStudioModal({ location, units: unit });
      };
      panel.addClass("is-clickable");
      panel.setAttribute("data-action", "open-weather-studio");
      panel.addEventListener("click", (ev) => {
        if (ev.target?.closest?.("button, input, form, a")) return;
        openWxModal(ev);
      });

      const head = panel.createDiv({ cls: "at-panel-head at-wx-head" });
      const cityBtn = head.createEl("button", {
        cls: "at-wx-city-btn",
        text: String(widget.title || "").trim() || (cacheMatches && cache.resolvedName ? cache.resolvedName : location),
        attr: { type: "button", title: "Change city" },
      });
      cityBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this._wxEditingCity = true;
        this.render({ preserveScroll: true });
      });

      const acts = head.createDiv({ cls: "at-wx-acts" });
      const unitBtn = acts.createEl("button", {
        cls: "at-mini-btn ghost at-wx-unit-btn",
        text: `°${unit}`,
        attr: { type: "button", title: `Switch to °${unit === "C" ? "F" : "C"}`, "aria-label": "Toggle temperature unit" },
      });
      unitBtn.addEventListener("click", async (e) => {
        e.stopPropagation();
        const nextUnit = unit === "C" ? "F" : "C";
        s.weatherUnits = nextUnit;
        if (cfg.units && cfg.units !== "auto") cfg.units = nextUnit;
        await this.plugin.saveSettings();
        this.render({ preserveScroll: true });
      });

      const refBtn = acts.createEl("button", {
        cls: `at-mini-btn ghost at-wx-ref-btn${this._wxInFlight ? " is-busy" : ""}`,
        attr: { type: "button", title: "Refresh weather", "aria-label": "Refresh weather" },
      });
      mountAtIcon(refBtn, "sync", { size: 12 });
      refBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this._wxRefresh(location, { force: true });
      });

      if (cacheMatches && Number.isFinite(Number(cache.tempC))) {
        const desc = this._wxDescribeCode(cache.code, cache.isDay);
        panel.setAttribute("data-wx-cond", desc.kind);
        if (hostTile) hostTile.setAttribute("data-wx-cond", desc.kind);
        const hero = panel.createDiv({
          cls: "at-wx-hero",
          attr: { role: "button", tabindex: "0", title: "Open 24-hour & 7-day Weather Studio" },
        });
        hero.addEventListener("click", openWxModal);
        hero.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            openWxModal(ev);
          }
        });
        const glyphBox = hero.createDiv({ cls: "at-wx-glyph-wrap" });
        this._wxMountGlyph(glyphBox, desc.kind);
        const heroMain = hero.createDiv({ cls: "at-wx-hero-main" });
        heroMain.createDiv({ cls: "at-wx-temp", text: this._wxFormatTemp(cache.tempC, unit) });
        heroMain.createDiv({ cls: "at-wx-cond", text: desc.label });

        if (showDetails) {
          const meta = panel.createDiv({ cls: "at-wx-meta" });
          const bits = [];
          if (Number.isFinite(Number(cache.highC)) && Number.isFinite(Number(cache.lowC))) {
            bits.push(`H ${this._wxFormatTemp(cache.highC, unit)} · L ${this._wxFormatTemp(cache.lowC, unit)}`);
          }
          if (Number.isFinite(Number(cache.feelsLikeC))) {
            bits.push(`Feels ${this._wxFormatTemp(cache.feelsLikeC, unit)}`);
          }
          if (bits.length > 0) meta.createSpan({ cls: "at-wx-meta-txt", text: bits.join(" · ") });
          if (this._wxError || !isFresh) {
            const ageLbl = this._wxAgo(cache.fetchedAt);
            meta.createSpan({
              cls: "at-wx-age-pill",
              text: this._wxError ? `${this._wxError}${ageLbl ? ` · ${ageLbl}` : ""}` : ageLbl,
            });
          } else {
            const openLbl = meta.createEl("button", {
              cls: "at-sec-link at-wx-forecast-link",
              text: "Forecast →",
              attr: { type: "button" },
            });
            openLbl.addEventListener("click", openWxModal);
          }
        }
        this._wxRenderAdaptiveForecast(panel, cache, unit);
      } else {
        const state = panel.createDiv({ cls: "at-wx-state" });
        state.createSpan({
          cls: "at-panel-meta",
          text: this._wxInFlight ? `Loading ${location}…` : this._wxError || "Offline",
        });
        if (!this._wxInFlight) {
          const retry = state.createEl("button", { cls: "at-mini-btn ghost", text: "Retry", attr: { type: "button" } });
          retry.addEventListener("click", (e) => {
            e.stopPropagation();
            this._wxRefresh(location, { force: true, regeocode: true });
          });
          const openStudioBtn = state.createEl("button", { cls: "at-sec-link", text: "Open Studio →", attr: { type: "button" } });
          openStudioBtn.addEventListener("click", openWxModal);
        }
      }
    }

    _wxAgo(ms = 0) {
      const diff = Math.max(0, Date.now() - Number(ms || 0));
      const m = Math.floor(diff / 60000);
      if (m < 1) return "just now";
      if (m < 60) return `${m}m ago`;
      const h = Math.floor(m / 60);
      if (h < 24) return `${h}h ago`;
      return `${Math.floor(h / 24)}d ago`;
    }
  }

  for (const k of Object.getOwnPropertyNames(_StudioCanvasMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioCanvasMethods.prototype[k];
  }
})();
