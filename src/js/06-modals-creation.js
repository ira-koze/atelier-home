function resolveAtelierVaultAreas(app, view) {
  const cached = view?._cachedData || {};
  const fromCache = Array.isArray(cached.areaFiles) && cached.areaFiles.length > 0
    ? cached.areaFiles
    : Array.isArray(cached.areas) && cached.areas.length > 0
    ? cached.areas
    : [];
  if (fromCache.length > 0) return fromCache;
  try {
    const mdFiles = app?.vault?.getMarkdownFiles?.() || [];
    const vp = CORE.detectVaultPaths(mdFiles.map((f) => f.path), view?.plugin?.settings?.vaultPaths);
    const dirPrefix = `${vp.areasDir}/`;
    return mdFiles
      .filter((f) => f.path.startsWith(dirPrefix) && !f.path.slice(dirPrefix.length).includes("/"))
      .map((f) => ({ name: f.basename, path: f.path }))
      .sort((a, b) => a.name.localeCompare(b.name));
  } catch (_) {
    return [];
  }
}

function buildAtelierMiniCalendar(parent, dateInput, opts = {}) {
  const weekStartsMon = opts.weekStartsOn === "monday";
  const wrap = parent.createDiv({ cls: "at-cal-pop" });
  const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
  let viewMonth = window.moment
    ? (dateInput.value && window.moment(dateInput.value, "YYYY-MM-DD", true).isValid()
        ? window.moment(dateInput.value, "YYYY-MM-DD").startOf("month")
        : window.moment().startOf("month"))
    : null;

  if (dateInput && !dateInput.dataset.atPickerBound) {
    dateInput.dataset.atPickerBound = "1";
    dateInput.addEventListener("click", () => {
      try {
        if (typeof dateInput.showPicker === "function") dateInput.showPicker();
      } catch (_) {}
    });
  }

  const head = wrap.createDiv({ cls: "at-cal-pop-head" });
  const prevB = head.createEl("button", { cls: "at-cal-pop-nav", attr: { type: "button", title: "Previous month" } });
  if (!mountModalIcon(prevB, "chevron-left", { size: 13 })) prevB.setText("‹");
  const titleEl = head.createSpan({ cls: "at-cal-pop-title" });
  const nextB = head.createEl("button", { cls: "at-cal-pop-nav", attr: { type: "button", title: "Next month" } });
  if (!mountModalIcon(nextB, "chevron-right", { size: 13 })) nextB.setText("›");
  const grid = wrap.createDiv({ cls: "at-cal-pop-grid" });

  const renderCal = () => {
    if (!viewMonth) return;
    titleEl.setText(viewMonth.format("MMMM YYYY"));
    grid.empty();
    const dows = weekStartsMon ? ["M", "T", "W", "T", "F", "S", "S"] : ["S", "M", "T", "W", "T", "F", "S"];
    for (const d of dows) grid.createSpan({ cls: "at-cal-pop-dow", text: d });
    const startUnit = weekStartsMon ? "isoWeek" : "week";
    const cur = viewMonth.clone().startOf(startUnit);
    const end = viewMonth.clone().endOf("month").endOf(startUnit);
    const selVal = String(dateInput.value || "").slice(0, 10);
    while (cur.isSameOrBefore(end, "day")) {
      const iso = cur.format("YYYY-MM-DD");
      const inMonth = cur.month() === viewMonth.month();
      const btn = grid.createEl("button", {
        cls: `at-cal-pop-day${inMonth ? "" : " is-out"}${iso === todayIso ? " is-today" : ""}${iso === selVal ? " is-selected" : ""}`,
        text: String(cur.date()),
        attr: { type: "button", "data-iso": iso },
      });
      btn.addEventListener("click", () => {
        dateInput.value = iso;
        dateInput.dispatchEvent(new Event("input", { bubbles: true }));
        dateInput.dispatchEvent(new Event("change", { bubbles: true }));
        viewMonth = window.moment(iso, "YYYY-MM-DD").startOf("month");
        renderCal();
      });
      cur.add(1, "day");
    }
  };

  prevB.addEventListener("click", () => {
    if (!viewMonth) return;
    viewMonth = viewMonth.clone().subtract(1, "month");
    renderCal();
  });
  nextB.addEventListener("click", () => {
    if (!viewMonth) return;
    viewMonth = viewMonth.clone().add(1, "month");
    renderCal();
  });
  dateInput.addEventListener("input", () => {
    if (viewMonth && dateInput.value && window.moment(dateInput.value, "YYYY-MM-DD", true).isValid()) {
      viewMonth = window.moment(dateInput.value, "YYYY-MM-DD").startOf("month");
    }
    renderCal();
  });
  dateInput.addEventListener("change", renderCal);
  renderCal();
  return wrap;
}

function buildAtelierQuickDateChips(parent, dateInput, presets = null, opts = {}) {
  const chips = parent.createDiv({ cls: "at-quick-chips" });
  const m = window.moment ? window.moment() : null;
  const items = presets || [
    { label: "+1w", calc: () => m && m.clone().add(7, "days").format("YYYY-MM-DD") },
    { label: "+2w", calc: () => m && m.clone().add(14, "days").format("YYYY-MM-DD") },
    { label: "Month", calc: () => m && m.clone().endOf("month").format("YYYY-MM-DD") },
    { label: "Quarter", calc: () => m && m.clone().endOf("quarter").format("YYYY-MM-DD") },
    { label: "Clear", calc: () => "" },
  ];
  for (const it of items) {
    const b = chips.createEl("button", { cls: "at-quick-chip", text: it.label, attr: { type: "button" } });
    b.addEventListener("click", () => {
      const val = it.calc();
      dateInput.value = val || "";
      dateInput.dispatchEvent(new Event("input", { bubbles: true }));
      dateInput.dispatchEvent(new Event("change", { bubbles: true }));
      chips.querySelectorAll(".at-quick-chip").forEach((c) => c.classList.remove("active"));
      if (val) b.addClass("active");
    });
  }
  if (opts.withCalendar !== false) {
    buildAtelierMiniCalendar(parent, dateInput, opts);
  }
  return chips;
}

/**
 * Builds a unified inline Date Trigger field + paired compact expandable dark-noir Mini Calendar drawer
 * (zero redundant native mm/dd/yyyy input bar above the calendar).
 */
function buildAtelierDateControl(fieldHost, drawerHost, opts = {}) {
  const df = opts.dateFormat || "MMM D";
  const todayIso = opts.todayIso || (window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10));
  const placeholder = opts.placeholder || "Set date";
  const fieldKey = opts.fieldKey || "date";

  if (opts.label) fieldHost.createEl("label", { text: opts.label });

  // Visually hidden canonical YYYY-MM-DD input kept synced for buildAtelierMiniCalendar & form reads
  const dateInp = fieldHost.createEl("input", {
    cls: "at-sr-sync-select",
    type: "date",
    attr: { tabindex: "-1", "aria-hidden": "true" },
  });
  if (opts.value) dateInp.value = String(opts.value).slice(0, 10);

  const wrap = fieldHost.createDiv({ cls: "at-ed-date-wrap" });
  const triggerBtn = wrap.createEl("button", {
    cls: "at-ed-date-trigger",
    attr: { type: "button", "data-field": fieldKey, "aria-expanded": "false" },
  });
  mountModalIcon(triggerBtn, "calendar", { size: 13.5, cls: "at-ed-date-ico" });
  const valSpan = triggerBtn.createSpan({ cls: "at-ed-date-val", text: placeholder });
  mountModalIcon(triggerBtn, "chevron-down", { size: 12, cls: "at-ed-date-caret" });

  const clearBtn = wrap.createEl("button", {
    cls: "at-ed-date-clear",
    attr: { type: "button", title: "Clear date", "aria-label": "Clear date" },
  });
  if (!mountModalIcon(clearBtn, "close", { size: 11 })) clearBtn.setText("×");

  const drawerEl = drawerHost.createDiv({ cls: "at-ed-cal-drawer", attr: { style: "display:none;" } });
  const bar = drawerEl.createDiv({ cls: "at-ed-cal-bar" });
  const chipRefs = [];
  if (!opts.hideDrawerChips) {
    const m = window.moment ? window.moment() : null;
    const presets = opts.presets || [
      { label: "+1w", calc: () => m && m.clone().add(7, "days").format("YYYY-MM-DD") },
      { label: "+2w", calc: () => m && m.clone().add(14, "days").format("YYYY-MM-DD") },
      { label: "Month", calc: () => m && m.clone().endOf("month").format("YYYY-MM-DD") },
      { label: "Quarter", calc: () => m && m.clone().endOf("quarter").format("YYYY-MM-DD") },
      { label: "Clear", calc: () => "" },
    ];
    const chips = bar.createDiv({ cls: "at-quick-chips" });
    for (const it of presets) {
      const b = chips.createEl("button", { cls: "at-quick-chip", text: it.label, attr: { type: "button" } });
      b.addEventListener("click", () => {
        const nextVal = it.calc() || "";
        dateInp.value = nextVal;
        dateInp.dispatchEvent(new Event("input", { bubbles: true }));
        dateInp.dispatchEvent(new Event("change", { bubbles: true }));
      });
      chipRefs.push({ btn: b, calc: it.calc });
    }
  } else {
    bar.createSpan({ cls: "at-ed-cal-hint", text: "Select date" });
  }
  const doneBtn = bar.createEl("button", { cls: "at-sec-link at-ed-cal-done", text: "Done", attr: { type: "button" } });

  buildAtelierMiniCalendar(drawerEl, dateInp, {
    weekStartsOn: opts.weekStartsOn || "sunday",
  });

  let open = false;
  const setOpen = (next) => {
    open = Boolean(next);
    drawerHost.style.display = open ? "flex" : "none";
    drawerEl.style.display = open ? "flex" : "none";
    triggerBtn.toggleClass("is-open", open);
    triggerBtn.setAttribute("aria-expanded", open ? "true" : "false");
    if (typeof opts.onOpenChange === "function") opts.onOpenChange(open);
  };
  drawerHost.style.display = "none";

  const sync = () => {
    const v = String(dateInp.value || "").trim();
    const pretty = v ? CORE.formatDateDisplay(v, df, todayIso) : "";
    valSpan.setText(pretty || placeholder);
    triggerBtn.toggleClass("has-val", Boolean(v));
    wrap.toggleClass("has-val", Boolean(v));
    clearBtn.style.display = v ? "inline-flex" : "none";
    for (const cr of chipRefs) {
      const cv = cr.calc ? cr.calc() || "" : "";
      cr.btn.toggleClass("active", Boolean(v) && cv === v);
    }
    if (typeof opts.onChange === "function") opts.onChange(v);
  };

  triggerBtn.addEventListener("click", () => setOpen(!open));
  doneBtn.addEventListener("click", () => setOpen(false));
  clearBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    dateInp.value = "";
    dateInp.dispatchEvent(new Event("input", { bubbles: true }));
    dateInp.dispatchEvent(new Event("change", { bubbles: true }));
  });
  dateInp.addEventListener("input", sync);
  dateInp.addEventListener("change", sync);
  sync();

  return {
    input: dateInp,
    triggerBtn,
    drawerEl,
    isOpen: () => open,
    setOpen,
    sync,
    setValue: (iso) => {
      dateInp.value = iso ? String(iso).slice(0, 10) : "";
      dateInp.dispatchEvent(new Event("input", { bubbles: true }));
      dateInp.dispatchEvent(new Event("change", { bubbles: true }));
    },
  };
}

/**
 * Renders a serene, magazine-grade Obsidian editorial note preview (no nested
 * debug boxes, no raw YAML wall by default — pure Markdown source tucked behind
 * an optional Rendered | Markdown switcher).
 */
function renderAtelierEditorialPreview(host, opts = {}) {
  host.empty();
  const showSource = Boolean(opts.showSource);
  const frameOuter = host.createDiv({ cls: "at-note-preview-frame at-ed-page at-ed-page-framed" });
  const { track: frame } = createAtelierRail(frameOuter, {
    axis: "y",
    size: "drawer",
    trackCls: "at-ed-page-track",
  });

  if (showSource) {
    frame.createEl("pre", { cls: "at-note-preview-md", text: opts.markdown || "" });
    return frameOuter;
  }

  // 1. Editorial Georgia Serif H1
  frame.createEl("h3", { cls: "at-ed-page-h1", text: opts.title || "Untitled Note" });

  // 2. Whisper-clean live ```atelier cockpit strip (single flat hairline surface, zero nested boxes)
  if (opts.widgetMode) {
    const bar = frame.createDiv({ cls: "at-ed-cockpit" });
    const rowTop = bar.createDiv({ cls: "at-ed-cockpit-top" });
    const left = rowTop.createDiv({ cls: "at-ed-cockpit-meta" });
    left.createSpan({ cls: "at-ed-cockpit-kicker", text: `ATELIER ${String(opts.widgetMode).toUpperCase()}` });
    if (opts.status) {
      left.createSpan({ cls: `at-ed-status-dot status-${opts.status}` });
      left.createSpan({ cls: "at-ed-cockpit-chip", text: opts.status });
    }
    if (opts.badge) left.createSpan({ cls: "at-ed-cockpit-chip muted", text: opts.badge });
    rowTop.createSpan({
      cls: "at-ed-cockpit-stat",
      text: opts.taskCount > 0 ? `0/${opts.taskCount} actions` : "Live widget",
    });
    const rail = bar.createDiv({ cls: "at-ed-cockpit-rail" });
    const fill = rail.createDiv({ cls: "at-ed-cockpit-fill" });
    fill.style.width = opts.taskCount > 0 ? "16%" : "0%";
  }

  // 3. Parse real Markdown body cleanly into rendered editorial callouts, headings, checkboxes & bullets
  const raw = String(opts.markdown || "").replace(/^---[\s\S]*?---\s*/, "");
  const lines = raw.split(/\r?\n/);
  let inFence = false;
  let calloutTitle = "";
  let calloutBody = [];
  const flushCallout = () => {
    if (!calloutTitle && calloutBody.length === 0) return;
    const call = frame.createDiv({ cls: "at-ed-callout" });
    if (calloutTitle) call.createDiv({ cls: "at-ed-callout-kicker", text: calloutTitle });
    if (calloutBody.length > 0) call.createDiv({ cls: "at-ed-callout-body", text: calloutBody.join(" ") });
    calloutTitle = "";
    calloutBody = [];
  };

  for (const ln of lines) {
    const trimmed = ln.trim();
    if (/^```/.test(trimmed)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    if (/^#\s+/.test(trimmed)) continue; // H1 already rendered above

    const callHead = trimmed.match(/^>\s*\[!([A-Z]+)\]\s*(.*)$/i);
    if (callHead) {
      flushCallout();
      calloutTitle = (callHead[2] || callHead[1]).trim();
      continue;
    }
    if (/^>\s*/.test(trimmed) && calloutTitle) {
      const txt = trimmed.replace(/^>\s*/, "").trim();
      if (txt) calloutBody.push(txt);
      continue;
    }
    flushCallout();

    if (!trimmed || trimmed === "-" || trimmed === "*") continue;
    const h2 = trimmed.match(/^##\s+(.+)$/);
    if (h2) {
      frame.createDiv({ cls: "at-ed-h2", text: h2[1].trim() });
      continue;
    }
    const taskM = trimmed.match(/^[-*]\s*\[([ xX])\]\s*(.*)$/);
    if (taskM) {
      const done = taskM[1].toLowerCase() === "x";
      const cleanTxt = taskM[2].replace(/\[[^\]]+::[^\]]+\]/g, "").trim();
      const row = frame.createDiv({ cls: `at-ed-task${done ? " is-done" : ""}` });
      const chk = row.createSpan({ cls: "at-ed-chk" });
      if (done && !mountModalIcon(chk, "check", { size: 9.5 })) chk.setText("✓");
      row.createSpan({ cls: "at-ed-task-txt", text: cleanTxt || "Write first action…" });
      const repM = taskM[2].match(/\[repeat::([^\]]+)\]/i);
      if (repM) {
        const repPill = row.createSpan({ cls: "at-ed-inline-pill" });
        mountModalIcon(repPill, "repeat", { size: 10 });
        repPill.createSpan({ text: repM[1] });
      }
      continue;
    }
    const bulM = trimmed.match(/^[-*]\s+(.*)$/);
    if (bulM) {
      const txt = bulM[1].replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b || a).trim();
      if (!txt) continue;
      const row = frame.createDiv({ cls: "at-ed-bullet" });
      row.createSpan({ cls: "at-ed-bullet-dot", text: "·" });
      row.createSpan({ text: txt });
      continue;
    }
    frame.createDiv({ cls: "at-ed-para", text: trimmed });
  }
  flushCallout();
  return frameOuter;
}

class AtelierProjectModal extends Modal {
  constructor(app, view, existingProject = null, opts = {}) {
    super(app);
    this.view = view;
    this.existingProject = existingProject;
    this.opts = opts || {};
    this._saving = false;
  }

  onOpen() {
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset);
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-project-modal");
    contentEl.addClass("at-guided-modal");
    const pr = this.existingProject;
    const isEdit = Boolean(pr && pr.path);
    const file = isEdit ? this.app.vault.getAbstractFileByPath(pr.path) : null;
    const fm = file ? this.app.metadataCache?.getFileCache?.(file)?.frontmatter || {} : {};
    const cachedData = this.view?._cachedData || {};
    const vaultGoals = Array.isArray(cachedData.goals) ? cachedData.goals : [];
    const vaultAreas = resolveAtelierVaultAreas(this.app, this.view);

    // Serene Apple x Linear header — flush single row, Georgia serif title
    const headBar = contentEl.createDiv({ cls: "at-ed-head" });
    const headLeft = headBar.createDiv({ cls: "at-ed-head-titles" });
    headLeft.createDiv({ cls: "at-modal-eyebrow", text: isEdit ? "EDIT PROJECT" : "NEW PROJECT" });
    headLeft.createEl("h2", { cls: "at-ed-modal-title", text: isEdit ? "Edit project" : "New project" });

    let previewMode = false;
    let previewAsSource = false;
    let modeEditBtn = null;
    let modePrevBtn = null;
    if (!isEdit) {
      const modeTabs = headBar.createDiv({ cls: "at-modal-mode-tabs" });
      modeEditBtn = modeTabs.createEl("button", { cls: "at-modal-mode-btn active", text: "Compose", attr: { type: "button" } });
      modePrevBtn = modeTabs.createEl("button", { cls: "at-modal-mode-btn", text: "Preview Note", attr: { type: "button" } });
    }

    const form = contentEl.createDiv({ cls: "at-ed-form" });
    const previewWrap = contentEl.createDiv({ cls: "at-ed-preview-wrap", attr: { style: "display:none;" } });

    // Unmistakable, clearly bounded editorial inputs (keeps input[type='text'] nth(0) & nth(1) contract!)
    const heroGroup = form.createDiv({ cls: "at-ed-hero-group" });
    const titleField = heroGroup.createDiv({ cls: "at-ed-field" });
    titleField.createEl("label", { text: "Project Name" });
    const titleInp = titleField.createEl("input", {
      cls: "at-ed-title-inp",
      type: "text",
      placeholder: "e.g., Launch Atelier Studio v2…",
      attr: { "aria-label": "Project Name" },
    });
    if (isEdit) titleInp.value = pr.name || "";

    const outField = heroGroup.createDiv({ cls: "at-ed-field" });
    outField.createEl("label", { text: "Outcome & Definition of Done" });
    const outcomeInp = outField.createEl("input", {
      cls: "at-ed-outcome-inp",
      type: "text",
      placeholder: "What does finished look like?",
      attr: { "aria-label": "Outcome & Definition of Done" },
    });
    if (pr?.goal || (isEdit && fm.goal)) {
      outcomeInp.value = pr?.goal || String(fm.goal || "").replace(/[\[\]"]/g, "");
    }

    // Unified Clean Flow: Primary Organizing Context Row (North Star Goal · Life Area · Target Date)
    const ctxRow = form.createDiv({ cls: "at-ed-context-row cols-3" });
    const calDrawerHost = form.createDiv({ cls: "at-ed-cal-host" });

    // 1. North Star Goal (directly visible in context row)
    const goalCol = ctxRow.createDiv({ cls: "at-ed-field" });
    goalCol.createEl("label", { text: "North Star Goal" });
    const goalSel = goalCol.createEl("select", { attr: { "data-field": "goal", "aria-label": "North Star Goal" } });
    goalSel.createEl("option", { value: "", text: "Standalone" });
    for (const g of vaultGoals) goalSel.createEl("option", { value: g.name, text: g.name });
    if (pr?.goal && vaultGoals.some((g) => g.name.toLowerCase() === String(pr.goal).toLowerCase())) {
      goalSel.value = vaultGoals.find((g) => g.name.toLowerCase() === String(pr.goal).toLowerCase()).name;
    } else if (this.opts?.prelinkGoal && vaultGoals.some((g) => g.name.toLowerCase() === String(this.opts.prelinkGoal).toLowerCase())) {
      goalSel.value = vaultGoals.find((g) => g.name.toLowerCase() === String(this.opts.prelinkGoal).toLowerCase()).name;
    } else if (isEdit && fm.goal) {
      const cleanG = String(fm.goal).replace(/[\[\]"]/g, "").split("|")[0].trim();
      if (vaultGoals.some((g) => g.name.toLowerCase() === cleanG.toLowerCase())) {
        goalSel.value = vaultGoals.find((g) => g.name.toLowerCase() === cleanG.toLowerCase()).name;
      }
    }

    // 2. Life Area (directly visible & populated with real vault Areas!)
    const areaCol = ctxRow.createDiv({ cls: "at-ed-field" });
    areaCol.createEl("label", { text: "Life Area" });
    const areaSel = areaCol.createEl("select", { attr: { "data-field": "area", "aria-label": "Life Area" } });
    areaSel.createEl("option", { value: "", text: "None" });
    for (const a of vaultAreas) areaSel.createEl("option", { value: a.name, text: a.name });
    const seedArea = this.opts?.prelinkArea || (isEdit && fm.area ? String(fm.area).replace(/[\[\]"]/g, "").split("|")[0].trim() : "");
    if (seedArea && vaultAreas.some((a) => a.name.toLowerCase() === seedArea.toLowerCase())) {
      areaSel.value = vaultAreas.find((a) => a.name.toLowerCase() === seedArea.toLowerCase()).name;
    }

    // 3. Target Date (inline interactive trigger -> toggles compact dark-noir Mini Calendar right beneath!)
    const dateCol = ctxRow.createDiv({ cls: "at-ed-field" });
    const df = this.view?.plugin?.settings?.dateFormat || "MMM D";
    let activeTray = "";
    const trays = new Map();
    const pillBtns = new Map();
    let trayHost = null;
    const syncSecondaryTrays = () => {
      if (trayHost) trayHost.style.display = activeTray ? "flex" : "none";
      for (const [k, el] of trays.entries()) el.style.display = k === activeTray ? "flex" : "none";
      for (const [k, b] of pillBtns.entries()) b.toggleClass("is-open", k === activeTray);
    };
    const dateCtrl = buildAtelierDateControl(dateCol, calDrawerHost, {
      label: "Target Date",
      placeholder: "Set date",
      value: isEdit && fm.due ? String(fm.due).slice(0, 10) : "",
      fieldKey: "date",
      dateFormat: df,
      weekStartsOn: this.view?.plugin?.settings?.weekStartsOn || "sunday",
      onOpenChange: (opened) => {
        if (opened && activeTray) {
          activeTray = "";
          syncSecondaryTrays();
        }
      },
    });
    const dueInp = dateCtrl.input;

    // Smart Progressive Disclosure: ONLY genuinely optional secondary fields (Status & Color, Kickoff Note)
    const pillBar = form.createDiv({ cls: "at-meta-pillbar at-ed-optional-bar" });
    trayHost = form.createDiv({ cls: "at-meta-tray-host", attr: { style: "display:none;" } });
    const toggleTray = (key) => {
      activeTray = activeTray === key ? "" : key;
      if (activeTray && dateCtrl.isOpen()) dateCtrl.setOpen(false);
      syncSecondaryTrays();
    };
    const mkMorphPill = (key) => {
      const b = pillBar.createEl("button", { cls: "at-meta-pill", attr: { type: "button" } });
      b.addEventListener("click", () => toggleTray(key));
      pillBtns.set(key, b);
      const tray = trayHost.createDiv({ cls: "at-meta-tray", attr: { style: "display:none;" } });
      trays.set(key, tray);
      return { btn: b, tray };
    };

    // Optional 1: Status & Accent Color
    const statusMorph = mkMorphPill("status");
    statusMorph.tray.createEl("label", { text: "Status & Card Accent" });
    const statusRow = statusMorph.tray.createDiv({ cls: "at-status-color-row" });
    const statusSel = statusRow.createEl("select");
    statusSel.createEl("option", { value: "ongoing", text: "Active" });
    statusSel.createEl("option", { value: "paused", text: "Paused" });
    statusSel.createEl("option", { value: "completed", text: "Completed" });
    if (isEdit && fm.status) statusSel.value = String(fm.status).toLowerCase();
    let chosenColor = isEdit && fm.color ? String(fm.color) : "";
    const swRow = statusRow.createDiv({ cls: "at-swatch-row" });
    for (const hex of ["#d9844e", "#d4af37", "#6fa884", "#7b9acc", "#d65a5a"]) {
      const sw = swRow.createEl("button", {
        cls: `at-swatch${chosenColor === hex ? " active" : ""}`,
        attr: { type: "button", title: `Card accent ${hex}`, style: `background:${hex};` },
      });
      sw.addEventListener("click", () => {
        chosenColor = chosenColor === hex ? "" : hex;
        swRow.querySelectorAll(".at-swatch").forEach((s) => s.classList.remove("active"));
        if (chosenColor) sw.addClass("active");
        syncStatusPill();
      });
    }
    const syncStatusPill = () => {
      const lbl = statusSel.value === "paused" ? "Paused" : statusSel.value === "completed" ? "Completed" : "Active";
      statusMorph.btn.empty();
      const dot = statusMorph.btn.createSpan({ cls: "at-pill-dot" });
      dot.style.background =
        chosenColor ||
        (statusSel.value === "completed" ? "#6fa884" : statusSel.value === "paused" ? "#d4af37" : "var(--at-accent, #d9844e)");
      statusMorph.btn.createSpan({ cls: "at-btn-lbl", text: lbl });
      statusMorph.btn.toggleClass("has-val", statusSel.value !== "ongoing" || Boolean(chosenColor));
    };
    statusSel.addEventListener("change", syncStatusPill);
    syncStatusPill();

    let tasksTa = null;
    let ctxInp = null;
    // Optional: Tags (Obsidian-valid live slug preview)
    const projTagsMorph = mkMorphPill("tags");
    const initProjTags = isEdit && fm.tags ? CORE.normalizeObsidianTags(fm.tags) : [];
    const projTagsCtrl = mountAtelierTagInput(projTagsMorph.tray, {
      label: "Tags (comma-separated · Optional)",
      placeholder: "project, creator-os, q1-launch",
      value: initProjTags,
      ariaLabel: "Project Tags",
      onChange: (tags) => {
        applyModalBtnIcon(
          projTagsMorph.btn,
          "tag",
          tags.length > 0 ? `Tags (${tags.length})` : "Tags",
          { size: 12.5, accent: tags.length > 0 }
        );
        projTagsMorph.btn.toggleClass("has-val", tags.length > 0);
      },
      onEnter: () => doCreate(false),
    });
    if (!isEdit) {
      // Optional 2: Kickoff Note (only opened when desired)
      const kickMorph = mkMorphPill("kickoff");
      applyModalBtnIcon(kickMorph.btn, "edit", "Kickoff Note", { size: 12.5 });
      kickMorph.tray.createEl("label", { text: "Kickoff Note (Decisions & Working Log)" });
      ctxInp = kickMorph.tray.createEl("input", {
        type: "text",
        placeholder: "Why now? Key constraints, links, or opening decision…",
      });
      ctxInp.addEventListener("input", () => {
        const val = ctxInp.value.trim();
        kickMorph.btn.toggleClass("has-val", Boolean(val));
        applyModalBtnIcon(kickMorph.btn, "edit", val ? "Kickoff Note · Added" : "Kickoff Note", { size: 12.5 });
      });

      const actBlock = form.createDiv({ cls: "at-ed-field" });
      actBlock.createEl("label", { text: "First Milestones (one per line · optional)" });
      tasksTa = actBlock.createEl("textarea", {
        cls: "at-ed-textarea",
        attr: { rows: "2", placeholder: "Define scope & v1 deliverable\nBuild core prototype\nReview & ship" },
      });
    }

    const buildDraftMarkdown = () => {
      const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
      const linkedGoal = goalSel.value.trim();
      const outcomeText = outcomeInp.value.trim();
      return CORE.buildProjectNoteMarkdown({
        title: titleInp.value.trim() || "Untitled Project",
        goal: linkedGoal || outcomeText,
        outcome: outcomeText,
        area: areaSel.value.trim(),
        due: dueInp.value.trim(),
        status: statusSel.value || "ongoing",
        color: chosenColor,
        tags: projTagsCtrl.getTags(),
        tasks: tasksTa ? tasksTa.value : "",
        contextNote: ctxInp ? ctxInp.value.trim() : "",
        today,
      });
    };

    const renderPreviewPane = () => {
      previewWrap.empty();
      const bar = previewWrap.createDiv({ cls: "at-ed-preview-bar" });
      bar.createSpan({ cls: "at-panel-meta", text: previewAsSource ? "PURE MARKDOWN SOURCE" : "RENDERED NOTE PREVIEW" });
      const srcToggle = bar.createEl("button", {
        cls: "at-sec-link",
        text: previewAsSource ? "← Rendered View" : "</> View Markdown",
        attr: { type: "button" },
      });
      srcToggle.addEventListener("click", () => {
        previewAsSource = !previewAsSource;
        renderPreviewPane();
      });
      const host = previewWrap.createDiv();
      const md = buildDraftMarkdown();
      const taskCount = (tasksTa?.value || "").split(/\r?\n/).filter((l) => l.trim()).length || 1;
      renderAtelierEditorialPreview(host, {
        title: titleInp.value.trim() || "Untitled Project",
        widgetMode: "project",
        status: statusSel.value || "ongoing",
        badge: dueInp.value ? `Due ${CORE.formatDateDisplay(dueInp.value, df)}` : goalSel.value ? `→ ${goalSel.value}` : "",
        taskCount,
        markdown: md,
        showSource: previewAsSource,
      });
    };

    const syncModeView = (showPreview) => {
      previewMode = showPreview;
      if (modeEditBtn && modePrevBtn) {
        modeEditBtn.toggleClass("active", !previewMode);
        modePrevBtn.toggleClass("active", previewMode);
      }
      form.style.display = previewMode ? "none" : "";
      previewWrap.style.display = previewMode ? "" : "none";
      if (previewMode) renderPreviewPane();
    };
    modeEditBtn?.addEventListener("click", () => syncModeView(false));
    modePrevBtn?.addEventListener("click", () => syncModeView(true));

    const foot = contentEl.createDiv({ cls: "at-modal-foot split at-ed-foot" });
    let rightActs = foot;
    if (isEdit && file) {
      const leftActs = foot.createDiv({ cls: "at-top-actions" });
      let confirmTrash = false;
      const trashB = leftActs.createEl("button", {
        cls: "at-sec-link at-link-danger",
        text: "Trash",
        attr: { type: "button" },
      });
      trashB.addEventListener("click", async () => {
        if (!confirmTrash) {
          confirmTrash = true;
          trashB.setText("Confirm Trash?");
          setTimeout(() => {
            if (trashB.isConnected) {
              confirmTrash = false;
              trashB.setText("Trash");
            }
          }, 3500);
          return;
        }
        this.view?.plugin?.recordSelfWrite?.(file.path);
        await this.app.vault.trash(file, true);
        this.close();
        await this.view?.plugin?.dispatchMutation?.({ paths: [file.path], originView: this.view, force: true });
        new Notice(`Moved project "${pr.name}" to Trash.`);
      });
      const openNoteB = leftActs.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      applyModalBtnIcon(openNoteB, "arrow-up-right", "Open Note", { iconPos: "right", size: 12.5 });
      openNoteB.addEventListener("click", () => {
        this.close();
        this.view.openPath(file.path, true);
      });
      rightActs = foot.createDiv({ cls: "at-top-actions" });
    } else {
      const leftHint = foot.createDiv({ cls: "at-top-actions" });
      const tmplLink = leftHint.createEl("button", {
        cls: "at-sec-link",
        attr: { type: "button" },
      });
      applyModalBtnIcon(tmplLink, "arrow-right", "Template Studio", { iconPos: "right", size: 12.5 });
      tmplLink.addEventListener("click", () => {
        this.close();
        this.view?.openTemplateStudio?.("project");
      });
      rightActs = foot.createDiv({ cls: "at-top-actions" });
    }

    const cancelB = rightActs.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelB.addEventListener("click", () => this.close());
    let createOpenB = null;
    if (!isEdit) {
      createOpenB = rightActs.createEl("button", {
        cls: "at-action-btn",
        attr: { type: "button" },
      });
      applyModalBtnIcon(createOpenB, "arrow-up-right", "Create & Open", { iconPos: "right", size: 12.5 });
    }
    const createB = rightActs.createEl("button", {
      cls: "mod-cta",
      text: isEdit ? "Save Changes" : "Create Project",
      attr: { type: "button" },
    });

    const doCreate = async (openAfter = false) => {
      if (this._saving) return;
      const rawTitle = titleInp.value.trim();
      if (!rawTitle) {
        if (previewMode) syncModeView(false);
        new Notice("Enter a project name.");
        titleInp.focus();
        return;
      }
      this._saving = true;
      createB.disabled = true;
      if (createOpenB) createOpenB.disabled = true;
      try {
        if (isEdit && file) {
          const cleanTitle = rawTitle.replace(/[\\/:*?"<>|]/g, "").trim() || pr.name;
          let finalPath = file.path;
          const dir = file.path.includes("/") ? file.path.slice(0, file.path.lastIndexOf("/")) : "";
          const desiredPath = dir ? `${dir}/${cleanTitle}.md` : `${cleanTitle}.md`;
          if (desiredPath !== file.path && !this.app.vault.getAbstractFileByPath(desiredPath)) {
            this.view?.plugin?.recordSelfWrite?.(file.path);
            this.view?.plugin?.recordSelfWrite?.(desiredPath);
            await this.app.fileManager.renameFile(file, desiredPath);
            finalPath = desiredPath;
          }
          const updatedFile = this.app.vault.getAbstractFileByPath(finalPath) || file;
          this.view?.plugin?.recordSelfWrite?.(finalPath);
          const finalGoalVal = goalSel.value.trim() || outcomeInp.value.trim();
          if (this.app.fileManager?.processFrontMatter) {
            await this.app.fileManager.processFrontMatter(updatedFile, (f) => {
              f.status = statusSel.value || "ongoing";
              if (finalGoalVal) f.goal = finalGoalVal;
              else delete f.goal;
              if (areaSel.value.trim()) f.area = `[[${areaSel.value.trim()}]]`;
              else delete f.area;
              if (dueInp.value.trim()) f.due = dueInp.value.trim();
              else delete f.due;
              if (chosenColor) f.color = chosenColor;
              else delete f.color;
              const nextTags = projTagsCtrl.getTags();
              if (nextTags.length > 0) f.tags = nextTags;
              else delete f.tags;
            });
          }
          this.close();
          await this.view?.plugin?.dispatchMutation?.({ paths: [file.path, finalPath], originView: this.view, force: true });
          new Notice(`Updated project: ${cleanTitle}`);
          return;
        }
        const cleanTitle = rawTitle.replace(/[\\/:*?"<>|]/g, "").trim() || "New Project";
        const files = this.app.vault.getMarkdownFiles().map((f) => f.path);
        const vp = CORE.detectVaultPaths(files, this.view?.plugin?.settings?.vaultPaths);
        await this.app.vault.adapter.mkdir(vp.projectsDir).catch(() => {});
        let notePath = `${vp.projectsDir}/${cleanTitle}.md`;
        let suffix = 2;
        while (this.app.vault.getAbstractFileByPath(notePath)) {
          notePath = `${vp.projectsDir}/${cleanTitle} ${suffix++}.md`;
        }
        const md = buildDraftMarkdown();
        this.view?.plugin?.recordSelfWrite?.(notePath);
        const createdFile = await this.app.vault.create(notePath, md);
        this.close();
        await this.view?.plugin?.dispatchMutation?.({
          paths: [notePath],
          originView: this.view,
          fmPatches: {
            [notePath]: {
              type: "project",
              status: statusSel.value || "ongoing",
              goal: goalSel.value.trim() || outcomeInp.value.trim(),
              due: dueInp.value.trim(),
            },
          },
        });
        if (openAfter && createdFile) {
          try {
            await this.app.workspace.getLeaf("tab").openFile(createdFile);
          } catch (_) {}
          new Notice(`Created & opened project: ${rawTitle}`);
        } else {
          new Notice(`Created project: ${rawTitle}`);
        }
      } finally {
        this._saving = false;
        createB.disabled = false;
        if (createOpenB) createOpenB.disabled = false;
      }
    };

    createB.addEventListener("click", () => doCreate(false));
    createOpenB?.addEventListener("click", () => doCreate(true));
    titleInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        doCreate(false);
      }
    });
    form.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        doCreate(false);
      }
    });
    setTimeout(() => titleInp.focus(), 30);
  }
}

class AtelierGoalModal extends Modal {
  constructor(app, view, existingGoal = null, opts = {}) {
    super(app);
    this.view = view;
    this.existingGoal = existingGoal;
    this.opts = opts || {};
    this._saving = false;
  }

  onOpen() {
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-project-modal");
    contentEl.addClass("at-guided-modal");
    contentEl.addClass("at-goal-modal");
    const gObj = this.existingGoal;
    const isEdit = Boolean(gObj && gObj.path);
    const goalFileRef = isEdit ? this.app.vault.getAbstractFileByPath(gObj.path) : null;
    const fm = goalFileRef ? this.app.metadataCache?.getFileCache?.(goalFileRef)?.frontmatter || {} : {};
    const vaultAreas = resolveAtelierVaultAreas(this.app, this.view);

    const headBar = contentEl.createDiv({ cls: "at-ed-head" });
    const headLeft = headBar.createDiv({ cls: "at-ed-head-titles" });
    headLeft.createDiv({ cls: "at-modal-eyebrow", text: isEdit ? "EDIT NORTH STAR GOAL" : "NORTH STAR GOAL" });
    headLeft.createEl("h2", { cls: "at-ed-modal-title", text: isEdit ? "Edit goal" : "New goal" });

    let modeEditBtn = null;
    let modePrevBtn = null;
    if (!isEdit) {
      const modeTabs = headBar.createDiv({ cls: "at-modal-mode-tabs" });
      modeEditBtn = modeTabs.createEl("button", { cls: "at-modal-mode-btn active", text: "Compose", attr: { type: "button" } });
      modePrevBtn = modeTabs.createEl("button", { cls: "at-modal-mode-btn", text: "Preview Note", attr: { type: "button" } });
    } else if (goalFileRef) {
      const openBtn = headBar.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      applyModalBtnIcon(openBtn, "arrow-up-right", "Open Note", { iconPos: "right", size: 12.5 });
      openBtn.addEventListener("click", () => {
        this.close();
        this.view?.openPath?.(goalFileRef.path, true);
      });
    }

    const form = contentEl.createDiv({ cls: "at-ed-form" });
    const previewWrap = contentEl.createDiv({ cls: "at-ed-preview-wrap", attr: { style: "display:none;" } });

    const heroGroup = form.createDiv({ cls: "at-ed-hero-group" });
    const gTitleF = heroGroup.createDiv({ cls: "at-ed-field" });
    gTitleF.createEl("label", { text: "Goal Outcome" });
    const titleInp = gTitleF.createEl("input", {
      cls: "at-ed-title-inp",
      type: "text",
      placeholder: "What big outcome are you building toward?",
    });
    if (isEdit) titleInp.value = gObj.name || goalFileRef?.basename || "";

    const gWhyF = heroGroup.createDiv({ cls: "at-ed-field" });
    gWhyF.createEl("label", { text: "Why It Matters" });
    const whyInp = gWhyF.createEl("input", {
      cls: "at-ed-outcome-inp",
      type: "text",
      placeholder: "What changes when this is done?",
    });
    if (isEdit && fm.why) whyInp.value = String(fm.why);

    // Unified Clean Flow: Primary Inline Context Row (Target Horizon · Life Area)
    const gCtxRow = form.createDiv({ cls: "at-ed-context-row cols-2" });
    const gCalHost = form.createDiv({ cls: "at-ed-cal-host" });
    const gDateCol = gCtxRow.createDiv({ cls: "at-ed-field" });
    const gAreaCol = gCtxRow.createDiv({ cls: "at-ed-field" });

    // Optional progressive disclosure trays
    const gTrays = new Map();
    const gPills = new Map();
    let gActive = "";
    let gTrayHost = null;
    const syncGTrays = () => {
      if (gTrayHost) gTrayHost.style.display = gActive ? "flex" : "none";
      for (const [tk, el] of gTrays.entries()) el.style.display = tk === gActive ? "flex" : "none";
      for (const [pk, b] of gPills.entries()) b.toggleClass("is-open", pk === gActive);
    };

    const existingDue = isEdit ? String(fm.deadline || fm.target_date || fm.due || "").slice(0, 10) : "";
    const m = window.moment ? window.moment() : null;
    const df = this.view?.plugin?.settings?.dateFormat || "MMM D";
    const gDateCtrl = buildAtelierDateControl(gDateCol, gCalHost, {
      label: "Target Horizon",
      placeholder: "Set horizon",
      value: /^\d{4}-\d{2}-\d{2}$/.test(existingDue) ? existingDue : "",
      fieldKey: "horizon",
      dateFormat: df,
      weekStartsOn: this.view?.plugin?.settings?.weekStartsOn || "sunday",
      presets: [
        { label: "30d", calc: () => m && m.clone().add(30, "days").format("YYYY-MM-DD") },
        { label: "Quarter", calc: () => m && m.clone().endOf("quarter").format("YYYY-MM-DD") },
        { label: "6m", calc: () => m && m.clone().add(6, "months").format("YYYY-MM-DD") },
        { label: "Year", calc: () => m && m.clone().endOf("year").format("YYYY-MM-DD") },
        { label: "Clear", calc: () => "" },
      ],
      onOpenChange: (opened) => {
        if (opened && gActive) {
          gActive = "";
          syncGTrays();
        }
      },
    });
    const dateInp = gDateCtrl.input;

    gAreaCol.createEl("label", { text: "Life Area" });
    const areaSel = gAreaCol.createEl("select", { attr: { "data-field": "area", "aria-label": "Life Area" } });
    areaSel.createEl("option", { value: "", text: "Optional area…" });
    for (const a of vaultAreas) areaSel.createEl("option", { value: a.name, text: a.name });
    const seedArea =
      this.opts?.prelinkArea ||
      (isEdit && fm.area ? String(fm.area).replace(/[\[\]"]/g, "").split("|")[0].trim() : "");
    if (seedArea && vaultAreas.some((a) => a.name.toLowerCase() === seedArea.toLowerCase())) {
      areaSel.value = vaultAreas.find((a) => a.name.toLowerCase() === seedArea.toLowerCase()).name;
    } else if (seedArea) {
      areaSel.createEl("option", { value: seedArea, text: seedArea });
      areaSel.value = seedArea;
    }

    // Smart Progressive Disclosure: ONLY genuinely optional secondary fields (Success Metric, Status, + Starter Project)
    const gPillBar = form.createDiv({ cls: "at-meta-pillbar at-ed-optional-bar" });
    gTrayHost = form.createDiv({ cls: "at-meta-tray-host", attr: { style: "display:none;" } });
    const gToggle = (k) => {
      gActive = gActive === k ? "" : k;
      if (gActive && gDateCtrl.isOpen()) gDateCtrl.setOpen(false);
      syncGTrays();
    };
    const mkGPill = (k) => {
      const b = gPillBar.createEl("button", { cls: "at-meta-pill", attr: { type: "button" } });
      b.addEventListener("click", () => gToggle(k));
      gPills.set(k, b);
      const t = gTrayHost.createDiv({ cls: "at-meta-tray", attr: { style: "display:none;" } });
      gTrays.set(k, t);
      return { btn: b, tray: t };
    };

    const gMetM = mkGPill("metric");
    gMetM.tray.createEl("label", { text: "Success Metric (How you'll know it's done)" });
    const metricInp = gMetM.tray.createEl("input", {
      type: "text",
      placeholder: "e.g., 12 published films, 21.1km under 2h…",
    });
    if (isEdit && fm.metric) metricInp.value = String(fm.metric);
    const syncGMet = () => {
      const hasVal = Boolean(metricInp.value.trim());
      applyModalBtnIcon(gMetM.btn, "target", hasVal ? "Success Metric · Set" : "Success Metric", { size: 12.5 });
      gMetM.btn.toggleClass("has-val", hasVal);
    };
    metricInp.addEventListener("input", syncGMet);
    syncGMet();

    let statusSel = null;
    if (isEdit) {
      const gStM = mkGPill("status");
      gStM.tray.createEl("label", { text: "Goal Status" });
      statusSel = gStM.tray.createEl("select");
      statusSel.createEl("option", { value: "ongoing", text: "Active (Ongoing)" });
      statusSel.createEl("option", { value: "paused", text: "Paused" });
      statusSel.createEl("option", { value: "completed", text: "Achieved / Completed" });
      const curSt = String(fm.status || "ongoing").toLowerCase();
      statusSel.value = ["ongoing", "paused", "completed"].includes(curSt) ? curSt : curSt === "achieved" ? "completed" : "ongoing";
      const syncGSt = () => {
        const lbl = statusSel.value === "completed" ? "Achieved" : statusSel.value === "paused" ? "Paused" : "Active";
        gStM.btn.empty();
        const dot = gStM.btn.createSpan({ cls: "at-pill-dot" });
        dot.style.background =
          statusSel.value === "completed" ? "#6fa884" : statusSel.value === "paused" ? "#d4af37" : "var(--at-accent, #d9844e)";
        gStM.btn.createSpan({ cls: "at-btn-lbl", text: lbl });
        gStM.btn.toggleClass("has-val", statusSel.value !== "ongoing");
      };
      statusSel.addEventListener("change", syncGSt);
      syncGSt();
    }

    const gTagsM = mkGPill("tags");
    const initGoalTags = isEdit && fm.tags ? CORE.normalizeObsidianTags(fm.tags) : [];
    const goalTagsCtrl = mountAtelierTagInput(gTagsM.tray, {
      label: "Tags (comma-separated · Optional)",
      placeholder: "north-star, 2026-goals, creative",
      value: initGoalTags,
      ariaLabel: "Goal Tags",
      onChange: (tags) => {
        applyModalBtnIcon(
          gTagsM.btn,
          "tag",
          tags.length > 0 ? `Tags (${tags.length})` : "Tags",
          { size: 12.5, accent: tags.length > 0 }
        );
        gTagsM.btn.toggleClass("has-val", tags.length > 0);
      },
      onEnter: () => doSave(true),
    });

    const spawnChk = { checked: false };
    let msTa = null;
    if (!isEdit) {
      const spawnBtn = gPillBar.createEl("button", { cls: "at-meta-pill", attr: { type: "button" } });
      const syncSpawnBtn = () => {
        applyModalBtnIcon(spawnBtn, spawnChk.checked ? "check" : "plus", "Starter Project", { size: 12.5 });
        spawnBtn.toggleClass("has-val", spawnChk.checked);
      };
      syncSpawnBtn();
      spawnBtn.addEventListener("click", () => {
        spawnChk.checked = !spawnChk.checked;
        syncSpawnBtn();
      });

      const msBlock = form.createDiv({ cls: "at-ed-field" });
      msBlock.createEl("label", { text: "Key Milestones (optional)" });
      msTa = msBlock.createEl("textarea", {
        cls: "at-ed-textarea",
        attr: { rows: "2", placeholder: "Hit first checkpoint\nComplete mid-point review\nShip final milestone" },
      });
    }

    let previewAsSource = false;
    const buildDraftMarkdown = () => {
      const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
      const rawTitle = titleInp.value.trim() || "Untitled Goal";
      return CORE.buildGoalNoteMarkdown({
        title: rawTitle,
        why: whyInp.value.trim(),
        successMetric: metricInp.value.trim(),
        targetDate: dateInp.value.trim(),
        area: areaSel.value.trim(),
        tags: goalTagsCtrl.getTags(),
        milestones: msTa ? msTa.value : "",
        linkedProject: spawnChk.checked ? `${rawTitle} — Sprint 1` : "",
        today,
      });
    };

    const renderPreviewPane = () => {
      previewWrap.empty();
      const bar = previewWrap.createDiv({ cls: "at-ed-preview-bar" });
      bar.createSpan({ cls: "at-panel-meta", text: previewAsSource ? "PURE MARKDOWN SOURCE" : "RENDERED NOTE PREVIEW" });
      const srcToggle = bar.createEl("button", {
        cls: "at-sec-link",
        text: previewAsSource ? "← Rendered View" : "</> View Markdown",
        attr: { type: "button" },
      });
      srcToggle.addEventListener("click", () => {
        previewAsSource = !previewAsSource;
        renderPreviewPane();
      });
      const host = previewWrap.createDiv();
      const cnt = msTa ? msTa.value.split(/\r?\n/).filter((l) => l.trim()).length || 1 : 1;
      renderAtelierEditorialPreview(host, {
        title: titleInp.value.trim() || "Untitled Goal",
        widgetMode: "goal",
        status: "ongoing",
        badge: dateInp.value ? `Target ${CORE.formatDateDisplay(dateInp.value, df)}` : areaSel.value || "",
        taskCount: cnt,
        markdown: buildDraftMarkdown(),
        showSource: previewAsSource,
      });
    };

    const syncMode = (showPrev) => {
      if (modeEditBtn) modeEditBtn.toggleClass("active", !showPrev);
      if (modePrevBtn) modePrevBtn.toggleClass("active", showPrev);
      form.style.display = showPrev ? "none" : "";
      previewWrap.style.display = showPrev ? "" : "none";
      if (showPrev) renderPreviewPane();
    };
    if (modeEditBtn) modeEditBtn.addEventListener("click", () => syncMode(false));
    if (modePrevBtn) modePrevBtn.addEventListener("click", () => syncMode(true));

    const foot = contentEl.createDiv({ cls: "at-modal-foot at-ed-foot" });
    if (isEdit && goalFileRef) {
      let armedDel = false;
      const delB = foot.createEl("button", {
        cls: "at-sec-link at-link-danger",
        text: "Delete Goal",
        attr: { type: "button", style: "margin-right:auto;" },
      });
      delB.addEventListener("click", async () => {
        if (!armedDel) {
          armedDel = true;
          delB.setText("Confirm Delete?");
          setTimeout(() => {
            armedDel = false;
            if (delB.isConnected) delB.setText("Delete Goal");
          }, 3200);
          return;
        }
        const delPath = goalFileRef.path;
        this.view?.plugin?.recordSelfWrite?.(delPath);
        await this.app.vault.trash(goalFileRef, true).catch(() => this.app.vault.delete(goalFileRef));
        this.view?.plugin?.playSound?.("undo");
        this.close();
        await this.view?.plugin?.dispatchMutation?.({ paths: [delPath], originView: this.view, force: true });
        new Notice(`Moved goal to trash: ${gObj.name}`);
      });
    }
    const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelB.addEventListener("click", () => this.close());
    const createStayB = !isEdit ? foot.createEl("button", { cls: "at-action-btn", text: "Create & Stay", attr: { type: "button" } }) : null;
    const createB = foot.createEl("button", { cls: "mod-cta", attr: { type: "button" } });
    if (isEdit) createB.setText("Save Goal");
    else applyModalBtnIcon(createB, "arrow-up-right", "Create & Open", { iconPos: "right", size: 12.5 });

    const doSave = async (openAfter = true) => {
      if (this._saving) return;
      const rawTitle = titleInp.value.trim();
      if (!rawTitle) {
        syncMode(false);
        new Notice("Enter a goal outcome.");
        titleInp.focus();
        return;
      }
      this._saving = true;
      createB.disabled = true;
      if (createStayB) createStayB.disabled = true;
      try {
        if (isEdit && goalFileRef) {
          const prevPath = goalFileRef.path;
          let activeFile = goalFileRef;
          const cleanTitle = rawTitle.replace(/[\\/:*?"<>|]/g, "").trim() || goalFileRef.basename;
          const dir = prevPath.includes("/") ? prevPath.slice(0, prevPath.lastIndexOf("/")) : "";
          const desiredPath = dir ? `${dir}/${cleanTitle}.md` : `${cleanTitle}.md`;
          if (desiredPath !== prevPath && !this.app.vault.getAbstractFileByPath(desiredPath)) {
            this.view?.plugin?.recordSelfWrite?.(prevPath);
            this.view?.plugin?.recordSelfWrite?.(desiredPath);
            await this.app.fileManager.renameFile(goalFileRef, desiredPath);
            activeFile = this.app.vault.getAbstractFileByPath(desiredPath) || goalFileRef;
          }
          this.view?.plugin?.recordSelfWrite?.(activeFile.path);
          await this.app.fileManager.processFrontMatter(activeFile, (f) => {
            f.status = statusSel ? statusSel.value : f.status || "ongoing";
            if (areaSel.value.trim()) f.area = `[[${areaSel.value.trim()}]]`;
            else delete f.area;
            if (dateInp.value.trim()) {
              f.deadline = dateInp.value.trim();
              f.target_date = dateInp.value.trim();
            } else {
              delete f.deadline;
              delete f.target_date;
            }
            if (whyInp.value.trim()) f.why = whyInp.value.trim();
            if (metricInp.value.trim()) f.metric = metricInp.value.trim();
            const nextGoalTags = goalTagsCtrl.getTags();
            if (nextGoalTags.length > 0) f.tags = nextGoalTags;
            else delete f.tags;
            if (!f.type) f.type = "goal";
          });
          this.view?.plugin?.playSound?.("create");
          this.close();
          await this.view?.plugin?.dispatchMutation?.({ paths: [prevPath, activeFile.path], originView: this.view, force: true });
          new Notice(`Updated goal: ${cleanTitle}`);
          return;
        }

        const cleanTitle = rawTitle.replace(/[\\/:*?"<>|]/g, "").trim() || "New Goal";
        const files = this.app.vault.getMarkdownFiles().map((f) => f.path);
        const vp = CORE.detectVaultPaths(files, this.view?.plugin?.settings?.vaultPaths);
        const goalsDir = vp.mode === "para" ? "0-planning/0-goals" : "Goals";
        await this.app.vault.adapter.mkdir(goalsDir).catch(() => {});
        let notePath = `${goalsDir}/${cleanTitle}.md`;
        let suffix = 2;
        while (this.app.vault.getAbstractFileByPath(notePath)) notePath = `${goalsDir}/${cleanTitle} ${suffix++}.md`;
        const today = window.moment().format("YYYY-MM-DD");
        const md = buildDraftMarkdown();
        this.view?.plugin?.recordSelfWrite?.(notePath);
        const goalFile = await this.app.vault.create(notePath, md);
        const touched = [notePath];

        if (spawnChk.checked) {
          await this.app.vault.adapter.mkdir(vp.projectsDir).catch(() => {});
          const projTitle = `${cleanTitle} — Sprint 1`;
          let projPath = `${vp.projectsDir}/${projTitle}.md`;
          let ps = 2;
          while (this.app.vault.getAbstractFileByPath(projPath)) projPath = `${vp.projectsDir}/${projTitle} ${ps++}.md`;
          const projMd = CORE.buildProjectNoteMarkdown({
            title: projTitle,
            goal: rawTitle,
            outcome: metricInp.value.trim() || `First execution sprint toward ${rawTitle}`,
            area: areaSel.value.trim(),
            due: dateInp.value.trim(),
            tasks: (msTa ? msTa.value : "") || `Kick off first milestone for ${rawTitle}`,
            today,
          });
          this.view?.plugin?.recordSelfWrite?.(projPath);
          await this.app.vault.create(projPath, projMd);
          touched.push(projPath);
        }

        this.view?.plugin?.playSound?.("create");
        this.close();
        await this.view?.plugin?.dispatchMutation?.({ paths: touched, originView: this.view });
        if (openAfter && goalFile) {
          try {
            await this.app.workspace.getLeaf("tab").openFile(goalFile);
          } catch (_) {}
        }
        new Notice(spawnChk.checked ? `Created goal + starter project: ${rawTitle}` : `Created goal: ${rawTitle}`);
      } finally {
        this._saving = false;
        createB.disabled = false;
        if (createStayB) createStayB.disabled = false;
      }
    };
    createB.addEventListener("click", () => doSave(true));
    if (createStayB) createStayB.addEventListener("click", () => doSave(false));
    titleInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        doSave(true);
      }
    });
    form.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        doSave(true);
      }
    });
    setTimeout(() => titleInp.focus(), 30);
  }
}

class AtelierAreaModal extends Modal {
  constructor(app, view) {
    super(app);
    this.view = view;
    this._saving = false;
  }

  onOpen() {
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-project-modal");
    contentEl.addClass("at-guided-modal");

    const headBar = contentEl.createDiv({ cls: "at-ed-head" });
    const headLeft = headBar.createDiv({ cls: "at-ed-head-titles" });
    headLeft.createDiv({ cls: "at-modal-eyebrow", text: "LIFE AREA" });
    headLeft.createEl("h2", { cls: "at-ed-modal-title", text: "New area" });

    const modeTabs = headBar.createDiv({ cls: "at-modal-mode-tabs" });
    const modeEditBtn = modeTabs.createEl("button", { cls: "at-modal-mode-btn active", text: "Compose", attr: { type: "button" } });
    const modePrevBtn = modeTabs.createEl("button", { cls: "at-modal-mode-btn", text: "Preview Note", attr: { type: "button" } });

    const form = contentEl.createDiv({ cls: "at-ed-form" });
    const previewWrap = contentEl.createDiv({ cls: "at-ed-preview-wrap", attr: { style: "display:none;" } });

    const heroGroup = form.createDiv({ cls: "at-ed-hero-group" });
    const aTitleF = heroGroup.createDiv({ cls: "at-ed-field" });
    aTitleF.createEl("label", { text: "Area Name" });
    const titleInp = aTitleF.createEl("input", {
      cls: "at-ed-title-inp",
      type: "text",
      placeholder: "e.g., Health, Craft, Finance, Business…",
    });
    const aStdF = heroGroup.createDiv({ cls: "at-ed-field" });
    aStdF.createEl("label", { text: "Standard to Maintain" });
    const stdInp = aStdF.createEl("input", {
      cls: "at-ed-outcome-inp",
      type: "text",
      placeholder: "What does excellence look like week to week?",
    });

    // Unified Clean Flow: Rhythm inline directly + optional Key Resources progressive pill
    const cadBlock = form.createDiv({ cls: "at-ed-field" });
    cadBlock.createEl("label", { text: "Review & Habit Rhythm" });
    const cadSel = cadBlock.createEl("select", { attr: { "data-field": "cadence", "aria-label": "Review & Habit Rhythm" } });
    cadSel.createEl("option", { value: "weekly", text: "Weekly rhythm" });
    cadSel.createEl("option", { value: "daily", text: "Daily non-negotiables" });
    cadSel.createEl("option", { value: "monthly", text: "Monthly check-in" });

    const aPillBar = form.createDiv({ cls: "at-meta-pillbar at-ed-optional-bar" });
    const aTrayHost = form.createDiv({ cls: "at-meta-tray-host", attr: { style: "display:none;" } });
    let aActiveTray = "";
    const aTrays = new Map();
    const aPills = new Map();
    const syncATrays = () => {
      aTrayHost.style.display = aActiveTray ? "flex" : "none";
      for (const [k, el] of aTrays.entries()) el.style.display = k === aActiveTray ? "flex" : "none";
      for (const [k, b] of aPills.entries()) b.toggleClass("is-open", k === aActiveTray);
    };
    const mkAPill = (k) => {
      const b = aPillBar.createEl("button", { cls: "at-meta-pill", attr: { type: "button" } });
      b.addEventListener("click", () => {
        aActiveTray = aActiveTray === k ? "" : k;
        syncATrays();
      });
      aPills.set(k, b);
      const t = aTrayHost.createDiv({ cls: "at-meta-tray", attr: { style: "display:none;" } });
      aTrays.set(k, t);
      return { btn: b, tray: t };
    };

    const resM = mkAPill("resources");
    applyModalBtnIcon(resM.btn, "plus", "Key Resources", { size: 12.5 });
    resM.tray.createEl("label", { text: "Anchor Resources & Links" });
    const resTa = resM.tray.createEl("textarea", {
      cls: "at-ed-textarea",
      attr: { rows: "2", placeholder: "Playbook note, dashboard link, or reference book…" },
    });
    resTa.addEventListener("input", () => {
      const hasVal = Boolean(resTa.value.trim());
      resM.btn.toggleClass("has-val", hasVal);
      applyModalBtnIcon(resM.btn, hasVal ? "check" : "plus", hasVal ? "Key Resources · Added" : "Key Resources", { size: 12.5 });
    });

    const aTagsM = mkAPill("tags");
    const areaTagsCtrl = mountAtelierTagInput(aTagsM.tray, {
      label: "Tags (comma-separated · Optional)",
      placeholder: "area, health, personal-craft",
      ariaLabel: "Area Tags",
      onChange: (tags) => {
        applyModalBtnIcon(
          aTagsM.btn,
          "tag",
          tags.length > 0 ? `Tags (${tags.length})` : "Tags",
          { size: 12.5, accent: tags.length > 0 }
        );
        aTagsM.btn.toggleClass("has-val", tags.length > 0);
      },
      onEnter: () => doCreate(true),
    });

    const habBlock = form.createDiv({ cls: "at-ed-field" });
    habBlock.createEl("label", { text: "Recurring Habits (optional · auto-tagged with repeat)" });
    const habTa = habBlock.createEl("textarea", {
      cls: "at-ed-textarea",
      attr: { rows: "2", placeholder: "Review weekly scorecard\nProtect 3 deep-work blocks" },
    });

    let previewAsSource = false;
    const buildDraftMarkdown = () => {
      const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
      return CORE.buildAreaNoteMarkdown({
        title: titleInp.value.trim() || "Untitled Area",
        standard: stdInp.value.trim(),
        cadence: cadSel.value || "weekly",
        tags: areaTagsCtrl.getTags(),
        habits: habTa.value,
        resources: resTa.value,
        today,
      });
    };

    const renderPreviewPane = () => {
      previewWrap.empty();
      const bar = previewWrap.createDiv({ cls: "at-ed-preview-bar" });
      bar.createSpan({ cls: "at-panel-meta", text: previewAsSource ? "PURE MARKDOWN SOURCE" : "RENDERED NOTE PREVIEW" });
      const srcToggle = bar.createEl("button", {
        cls: "at-sec-link",
        text: previewAsSource ? "← Rendered View" : "</> View Markdown",
        attr: { type: "button" },
      });
      srcToggle.addEventListener("click", () => {
        previewAsSource = !previewAsSource;
        renderPreviewPane();
      });
      const host = previewWrap.createDiv();
      const cnt = habTa.value.split(/\r?\n/).filter((l) => l.trim()).length || 1;
      renderAtelierEditorialPreview(host, {
        title: titleInp.value.trim() || "Untitled Area",
        widgetMode: "area",
        status: "active",
        badge: `${cadSel.value} rhythm`,
        taskCount: cnt,
        markdown: buildDraftMarkdown(),
        showSource: previewAsSource,
      });
    };

    const syncMode = (showPrev) => {
      modeEditBtn.toggleClass("active", !showPrev);
      modePrevBtn.toggleClass("active", showPrev);
      form.style.display = showPrev ? "none" : "";
      previewWrap.style.display = showPrev ? "" : "none";
      if (showPrev) renderPreviewPane();
    };
    modeEditBtn.addEventListener("click", () => syncMode(false));
    modePrevBtn.addEventListener("click", () => syncMode(true));

    const foot = contentEl.createDiv({ cls: "at-modal-foot at-ed-foot" });
    const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelB.addEventListener("click", () => this.close());
    const stayB = foot.createEl("button", { cls: "at-action-btn", text: "Create & Stay", attr: { type: "button" } });
    const createB = foot.createEl("button", { cls: "mod-cta", attr: { type: "button" } });
    applyModalBtnIcon(createB, "arrow-up-right", "Create & Open", { iconPos: "right", size: 12.5 });

    const doCreate = async (openAfter = true) => {
      if (this._saving) return;
      const rawTitle = titleInp.value.trim();
      if (!rawTitle) {
        syncMode(false);
        new Notice("Enter an area name.");
        titleInp.focus();
        return;
      }
      this._saving = true;
      createB.disabled = true;
      stayB.disabled = true;
      try {
        const cleanTitle = rawTitle.replace(/[\\/:*?"<>|]/g, "").trim() || "New Area";
        const files = this.app.vault.getMarkdownFiles().map((f) => f.path);
        const vp = CORE.detectVaultPaths(files, this.view?.plugin?.settings?.vaultPaths);
        await this.app.vault.adapter.mkdir(vp.areasDir).catch(() => {});
        let notePath = `${vp.areasDir}/${cleanTitle}.md`;
        let suffix = 2;
        while (this.app.vault.getAbstractFileByPath(notePath)) notePath = `${vp.areasDir}/${cleanTitle} ${suffix++}.md`;
        const md = buildDraftMarkdown();
        this.view?.plugin?.recordSelfWrite?.(notePath);
        const areaFile = await this.app.vault.create(notePath, md);
        this.close();
        await this.view?.plugin?.dispatchMutation?.({ paths: [notePath], originView: this.view });
        if (openAfter && areaFile) {
          try {
            await this.app.workspace.getLeaf("tab").openFile(areaFile);
          } catch (_) {}
        }
        new Notice(`Created area: ${rawTitle}`);
      } finally {
        this._saving = false;
        createB.disabled = false;
        stayB.disabled = false;
      }
    };
    createB.addEventListener("click", () => doCreate(true));
    stayB.addEventListener("click", () => doCreate(false));
    titleInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        doCreate(true);
      }
    });
    form.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        doCreate(true);
      }
    });
    setTimeout(() => titleInp.focus(), 30);
  }
}

class AtelierTemplateStudioModal extends Modal {
  constructor(app, view, initialKey = "project") {
    super(app);
    this.view = view;
    this.selectedKey = initialKey || "project";
    this.showRaw = false;
    this._editorDraft = null;
    this._editorPreview = false;
    this._confirmDeleteId = "";
  }

  _getSettingsObj() {
    const s = this.view?.plugin?.settings;
    if (!s || typeof s !== "object") return null;
    if (!Array.isArray(s.customBoardTemplates)) s.customBoardTemplates = [];
    if (!Array.isArray(s.hiddenStarterTemplates)) s.hiddenStarterTemplates = [];
    return s;
  }

  _getCategoryMeta(category, vp) {
    const map = {
      "Creative Board": { icon: "layout-grid", folder: vp.mode === "para" ? "3-resources/Boards" : "Boards", type: "board" },
      Project: { icon: "folder", folder: vp.projectsDir || "1-projects", type: "project" },
      Goal: { icon: "target", folder: vp.mode === "para" ? "0-planning/0-goals" : "Goals", type: "goal" },
      "Life Area": { icon: "compass", folder: vp.areasDir || "2-areas", type: "area" },
      "Daily & Review": { icon: "calendar", folder: vp.dailyDir || "0-planning/1-daily", type: "daily" },
      "Content Script": { icon: "script", folder: vp.mode === "para" ? "1-projects/Content" : "Content", type: "script" },
      "Notes & Reference": { icon: "note", folder: vp.mode === "para" ? "3-resources" : "Notes", type: "note" },
    };
    return map[category] || map["Creative Board"];
  }

  onOpen() {
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-project-modal");
    contentEl.addClass("at-guided-modal");
    contentEl.addClass("at-template-studio-modal");

    const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const weekKey = window.moment ? window.moment().format("GGGG-[W]WW") : "2026-W49";
    const dateFmt = this.view?.plugin?.settings?.dateFormat || "MMM D";
    const todayFormatted =
      typeof CORE.formatDateDisplay === "function"
        ? CORE.formatDateDisplay(today, dateFmt, "", { relative: false })
        : today;
    const vp = this.view?._cachedData?.vp || CORE.detectVaultPaths([]);

    const expandTemplateTokens = (rawMd, titleVal) => {
      const src = String(rawMd || "");
      const cleanTitle = String(titleVal || "New Note").trim() || "New Note";
      const sub = (str, dateVal) =>
        str
          .replace(/\{\{\s*title\s*\}\}/gi, cleanTitle)
          .replace(/\{\{\s*date\s*\}\}/gi, dateVal)
          .replace(/\{\{\s*week\s*\}\}/gi, weekKey);
      const fmMatch = src.match(/^(---[\r\n][\s\S]*?[\r\n]---(?:\r?\n|$))([\s\S]*)$/);
      if (fmMatch) {
        return sub(fmMatch[1], today) + sub(fmMatch[2], todayFormatted);
      }
      return sub(src, todayFormatted);
    };

    const createNoteFromTemplate = async (tmplName, folderRaw, rawMd) => {
      const folder = String(folderRaw || "").replace(/^\/+|\/+$/g, "");
      const cleanBase = String(tmplName || "New Note").replace(/[\\/:*?"<>|]+/g, " ").trim() || "New Note";
      const fileStem = `${cleanBase} ${today}`;
      let targetPath = folder ? `${folder}/${fileStem}.md` : `${fileStem}.md`;
      let suffix = 2;
      while (this.app.vault.getAbstractFileByPath(targetPath)) {
        targetPath = folder ? `${folder}/${fileStem} ${suffix++}.md` : `${fileStem} ${suffix++}.md`;
      }
      const renderedMd = expandTemplateTokens(rawMd, cleanBase);
      const plat =
        this.view?.plugin?.platform ||
        (typeof ATELIER_PLATFORM !== "undefined" && typeof ATELIER_PLATFORM.createObsidianAdapter === "function"
          ? ATELIER_PLATFORM.createObsidianAdapter(this.app, this.view?.plugin)
          : null);
      this.view?.plugin?.recordSelfWrite?.(targetPath);
      if (plat && (typeof plat.writeFile === "function" || typeof plat.write === "function")) {
        if (typeof plat.writeFile === "function") await plat.writeFile(targetPath, renderedMd);
        else await plat.write(targetPath, renderedMd);
      } else {
        if (folder) await this.app.vault.adapter.mkdir(folder).catch(() => {});
        await this.app.vault.create(targetPath, renderedMd);
      }
      const created = this.app.vault.getAbstractFileByPath(targetPath);
      if (created) await this.app.workspace.getLeaf("tab").openFile(created);
      await this.view?.plugin?.dispatchMutation?.({ paths: [targetPath], originView: this.view });
      new Notice(`Created "${cleanBase}"`);
    };

    const buildStarterTemplates = () => {
      const starters = [
        {
          key: "project",
          isStarter: true,
          category: "Project",
          icon: "folder",
          name: "Project",
          sub: "Live progress & outcomes",
          folder: vp.projectsDir || "1-projects",
          sampleTitle: "Launch Atelier v2",
          widgetMode: "project",
          status: "ongoing",
          badge: "Due Dec 31",
          taskCount: 3,
          markdown: CORE.buildProjectNoteMarkdown({
            title: "Launch Atelier v2",
            goal: "Calm Creator OS",
            outcome: "Ship Atelier v2 with guided creation modals and zero plugin dependencies.",
            area: "Business",
            due: "2026-12-31",
            tasks: ["Finalize guided creation modals", "Polish live note widgets", "Publish free multi-app pack"],
            contextNote: "Prioritizing calm, zero-friction creation over manual template editing.",
            today,
          }),
          launch: () => this.view?.openProjectModal?.(),
        },
        {
          key: "goal",
          isStarter: true,
          category: "Goal",
          icon: "target",
          name: "North Star Goal",
          sub: "Rolls up linked projects",
          folder: vp.mode === "para" ? "0-planning/0-goals" : "Goals",
          sampleTitle: "Ship 12 High-Craft Films",
          widgetMode: "goal",
          status: "ongoing",
          badge: "Target Q1",
          taskCount: 3,
          markdown: CORE.buildGoalNoteMarkdown({
            title: "Ship 12 High-Craft Films",
            why: "Build a timeless creative studio system that compounds every single week.",
            successMetric: "12 published films with >55% retention",
            targetDate: "2026-12-31",
            area: "Creative Craft",
            milestones: ["Lock repeatable lighting & audio rig", "Publish first 4 anchor videos", "Hit 12 published films"],
            linkedProject: "Q1 Anchor Film Sprint",
            today,
          }),
          launch: () => this.view?.openGoalModal?.(),
        },
        {
          key: "area",
          isStarter: true,
          category: "Life Area",
          icon: "compass",
          name: "Life Area",
          sub: "Standards & habits",
          folder: vp.areasDir || "2-areas",
          sampleTitle: "Health & Energy",
          widgetMode: "area",
          status: "active",
          badge: "Weekly rhythm",
          taskCount: 2,
          markdown: CORE.buildAreaNoteMarkdown({
            title: "Health & Energy",
            standard: "Train 4x/week, sleep 7.5h+, and protect calm morning focus.",
            cadence: "weekly",
            habits: ["4 strength & conditioning sessions", "Sunday meal & sleep reset"],
            resources: ["Training Log", "Sleep Protocol"],
            today,
          }),
          launch: () => this.view?.openAreaModal?.(),
        },
        {
          key: "daily",
          isStarter: true,
          category: "Daily & Review",
          icon: "calendar",
          name: "Daily Log",
          sub: "Intention, focus & wins",
          folder: vp.dailyDir || "0-planning/1-daily",
          sampleTitle: window.moment ? window.moment().format("dddd · MMMM D") : today,
          widgetMode: "daily",
          status: "active",
          badge: weekKey,
          taskCount: 2,
          markdown: CORE.buildDailyNoteMarkdown(today, {
            vp,
            heading: window.moment ? window.moment().format("dddd · MMMM D, YYYY") : today,
            intention: "Protect one uninterrupted 90-minute deep-work block before checking messages.",
            weekKey,
          }),
          launch: () => this.view?.plugin?.openTodayNote?.(),
        },
        {
          key: "weekly",
          isStarter: true,
          category: "Daily & Review",
          icon: "layers",
          name: "Weekly Review",
          sub: "Goals & reflection",
          folder: vp.mode === "para" ? "0-planning/2-weekly" : vp.dailyDir,
          sampleTitle: `Weekly Review · ${weekKey}`,
          widgetMode: "weekly",
          status: "active",
          badge: weekKey,
          taskCount: 2,
          markdown: CORE.buildPeriodicNoteMarkdown("weekly", weekKey, { today, title: `Weekly Review · ${weekKey}` }),
          launch: () => {
            const wDir = vp.mode === "para" ? "0-planning/2-weekly" : vp.dailyDir;
            this.view?.openPath?.(`${wDir}/${weekKey}.md`, true);
          },
        },
        {
          key: "script",
          isStarter: true,
          category: "Content Script",
          icon: "script",
          name: "Content Script",
          sub: "Hook, beats & teleprompter",
          folder: vp.mode === "para" ? "1-projects/Content" : "Content",
          sampleTitle: "Why Calm Workspaces Win",
          widgetMode: "",
          status: "idea",
          badge: "Longform",
          taskCount: 0,
          markdown: CORE.buildScriptNoteMarkdown({
            title: "Why Calm Workspaces Win",
            channel:
              typeof CORE.getDefaultChannelId === "function"
                ? CORE.getDefaultChannelId(this.view?.plugin?.settings)
                : this.view?.plugin?.settings?.channels?.[0]?.id || "main",
            format: "longform",
            hook: "Most productivity setups collapse the week you get busy — here is the one-screen system that actually sticks.",
            angle: "Show why calm, minimal workflows outperform bloated productivity systems.",
            beats: ["The trap of 15 plugins", "Single-screen cockpit walkthrough", "How pure Markdown stays future-proof"],
            today,
          }),
          launch: () => this.view?.openQuickCapture?.({ defaultKind: "idea" }),
        },
      ];

      // Append active Craft Pack starter templates when a Profession Pack is active
      const activePackId = String(this.view?.plugin?.settings?.activeCraftPack || "").trim();
      const activeStageId = String(this.view?.plugin?.settings?.activeLifeStage || "").trim();
      if (activePackId && typeof CORE !== "undefined" && typeof CORE.getCraftPackTemplates === "function") {
        const packMeta = typeof CORE.getCraftPack === "function" ? CORE.getCraftPack(activePackId) : null;
        const packTmpls = CORE.getCraftPackTemplates(activePackId, activeStageId) || [];
        for (const ct of packTmpls) {
          if (!ct || !ct.key) continue;
          starters.push({
            key: ct.key,
            isStarter: true,
            category: packMeta?.shortName || "Creative Board",
            icon: ct.icon || packMeta?.icon || "note",
            name: ct.name,
            sub: `${packMeta?.shortName || "Craft"} · ${ct.sub || "Starter template"}`,
            folder: String(ct.folder || "assets/templates").replace(/^\/+|\/+$/g, ""),
            sampleTitle: ct.name,
            widgetMode: "",
            status: "active",
            badge: packMeta?.shortName || "Craft Pack",
            taskCount: 0,
            markdown: ct.markdown || "",
            launch: async () => createNoteFromTemplate(ct.name, ct.folder || "assets/templates", ct.markdown || ""),
          });
        }
      }
      return starters;
    };

    const getVisibleTemplates = () => {
      const s = this._getSettingsObj();
      const hiddenSet = new Set(Array.isArray(s?.hiddenStarterTemplates) ? s.hiddenStarterTemplates : []);
      const customList = Array.isArray(s?.customBoardTemplates) ? s.customBoardTemplates : [];

      const customEntries = customList
        .filter((ct) => ct && ct.id && ct.name)
        .map((ct) => {
          const catMeta = this._getCategoryMeta(ct.category || "Creative Board", vp);
          return {
            key: ct.id,
            id: ct.id,
            isCustom: true,
            isStarter: false,
            category: ct.category || "Creative Board",
            icon: ct.icon || catMeta.icon,
            name: ct.name,
            sub: ct.description || `${ct.category || "Creative Board"} · Custom`,
            folder: ct.folder || catMeta.folder,
            replacesStarterKey: ct.replacesStarterKey || "",
            sampleTitle: ct.name,
            widgetMode: "",
            status: "active",
            badge: ct.category || "Custom",
            taskCount: 0,
            markdown: ct.markdown || "",
            launch: async () => createNoteFromTemplate(ct.name, ct.folder || catMeta.folder, ct.markdown || ""),
          };
        });

      const starterEntries = buildStarterTemplates().filter((st) => !hiddenSet.has(st.key));
      return {
        customEntries,
        starterEntries,
        all: [...customEntries, ...starterEntries],
        hiddenCount: hiddenSet.size,
      };
    };

    // Unified Editorial Header — crisp Preview | Markdown segmented switcher
    const headBar = contentEl.createDiv({ cls: "at-ed-head" });
    const headLeft = headBar.createDiv({ cls: "at-ed-head-titles" });
    headLeft.createDiv({ cls: "at-modal-eyebrow", text: "NOTE & BOARD TEMPLATES · WORKS IN PLAIN MARKDOWN" });
    headLeft.createEl("h2", { cls: "at-ed-modal-title", text: "Template Studio" });

    const modeTabs = headBar.createDiv({ cls: "at-modal-mode-tabs", attr: { role: "tablist", "aria-label": "Template view mode" } });
    const prevTabBtn = modeTabs.createEl("button", {
      cls: "at-modal-mode-btn active",
      text: "Preview",
      attr: { type: "button", role: "tab", "aria-selected": "true" },
    });
    const mdTabBtn = modeTabs.createEl("button", {
      cls: "at-modal-mode-btn",
      text: "Markdown",
      attr: { type: "button", role: "tab", "aria-selected": "false" },
    });

    const body = contentEl.createDiv({ cls: "at-tmpl-studio" });
    const nav = body.createDiv({ cls: "at-tmpl-nav" });
    const stage = body.createDiv({ cls: "at-tmpl-stage" });

    const openEditor = (seed = null) => {
      const defaultCat = seed?.category || "Creative Board";
      const catMeta = this._getCategoryMeta(defaultCat, vp);
      this._editorPreview = false;
      this._confirmDeleteId = "";
      this._editorDraft = {
        id: seed?.id || "",
        name: seed?.name || "",
        category: defaultCat,
        description: seed?.description || "",
        folder: seed?.folder || catMeta.folder,
        icon: seed?.icon || catMeta.icon,
        replacesStarterKey: seed?.replacesStarterKey || "",
        replaceOriginal: Boolean(seed?.replacesStarterKey),
        markdown:
          seed?.markdown ||
          `---\ntype: ${catMeta.type}\ncreated: {{date}}\n---\n\n# {{title}}\n\n## Focus\n- \n\n## Next Steps\n- [ ] \n`,
      };
      renderStudio();
    };

    const renderStudio = () => {
      nav.empty();
      stage.empty();
      const { customEntries, starterEntries, all: templates, hiddenCount } = getVisibleTemplates();
      const isEditing = Boolean(this._editorDraft);

      modeTabs.style.display = isEditing ? "none" : "";
      prevTabBtn.toggleClass("active", !this.showRaw);
      prevTabBtn.setAttribute("aria-selected", !this.showRaw ? "true" : "false");
      mdTabBtn.toggleClass("active", Boolean(this.showRaw));
      mdTabBtn.setAttribute("aria-selected", this.showRaw ? "true" : "false");

      // Top "+ New Template" calm tonal button in left rail
      const newBtn = nav.createEl("button", {
        cls: `at-action-btn at-tmpl-new-btn${isEditing && !this._editorDraft.id ? " is-active" : ""}`,
        attr: {
          type: "button",
          "data-action": "new-board-template",
          style: "width:100%; justify-content:center; margin-bottom:8px;",
        },
      });
      applyModalBtnIcon(newBtn, "plus", "New Template", { size: 12.5, accent: true });
      newBtn.addEventListener("click", () => {
        this.view?.plugin?.playSound?.("click");
        openEditor(null);
      });

      const cur = !isEditing
        ? templates.find((t) => t.key === this.selectedKey) || templates[0] || null
        : null;
      if (cur) this.selectedKey = cur.key;

      const appendNavGroup = (kicker, list) => {
        if (!list.length) return;
        const lbl = nav.createDiv({
          cls: "at-panel-meta",
          text: kicker,
          attr: { style: "padding:6px 10px 2px; font-size:9.5px; letter-spacing:0.1em; opacity:0.62;" },
        });
        void lbl;
        for (const t of list) {
          const isAct = !isEditing && cur && t.key === cur.key;
          const b = nav.createEl("button", {
            cls: `at-tmpl-nav-btn${isAct ? " active" : ""}`,
            attr: { type: "button", "data-template-key": t.key },
          });
          const row = b.createDiv({ cls: "at-tmpl-nav-row" });
          const glyphWrap = row.createSpan({ cls: "at-tmpl-nav-glyph" });
          mountModalIcon(glyphWrap, t.icon || "note", { size: 14.5, accent: isAct });
          row.createSpan({ cls: "at-tmpl-nav-title", text: t.name });
          b.createSpan({ cls: "at-tmpl-nav-sub", text: t.sub });
          b.addEventListener("click", () => {
            this._editorDraft = null;
            this._confirmDeleteId = "";
            this.selectedKey = t.key;
            this.view?.plugin?.playSound?.("click");
            renderStudio();
          });
        }
      };

      appendNavGroup("YOUR TEMPLATES", customEntries);
      appendNavGroup("STARTER TEMPLATES", starterEntries);

      if (hiddenCount > 0) {
        const restoreBtn = nav.createEl("button", {
          cls: "at-sec-link",
          attr: {
            type: "button",
            "data-action": "restore-starter-templates",
            style: "margin-top:auto; padding:8px 10px 2px; justify-content:flex-start; font-size:11.5px;",
          },
        });
        applyModalBtnIcon(restoreBtn, "restore", `Restore defaults (${hiddenCount} hidden)`, { size: 11.5 });
        restoreBtn.addEventListener("click", async () => {
          const s = this._getSettingsObj();
          if (s) {
            s.hiddenStarterTemplates = [];
            await this.view?.plugin?.saveSettings?.();
          }
          this._editorDraft = null;
          this.view?.plugin?.playSound?.("click");
          new Notice("Restored built-in starter templates.");
          renderStudio();
        });
      }

      // MODE A: Inline Custom / Replace Template Editor
      if (isEditing) {
        const draft = this._editorDraft;
        const editorWrap = stage.createDiv({
          cls: "at-ed-form",
          attr: { "data-template-editor": "1", style: "display:flex; flex-direction:column; gap:11px; flex:1;" },
        });

        const edTop = editorWrap.createDiv({
          attr: { style: "display:flex; align-items:center; justify-content:space-between; gap:8px;" },
        });
        edTop.createSpan({
          cls: "at-panel-meta",
          text: draft.id
            ? "EDIT CUSTOM TEMPLATE"
            : draft.replacesStarterKey
            ? "CUSTOMIZE & REPLACE STARTER TEMPLATE"
            : "CREATE CUSTOM BOARD / NOTE TEMPLATE",
        });
        const edPrevToggle = edTop.createEl("button", {
          cls: "at-sec-link",
          text: this._editorPreview ? "← Back to Editor" : "Preview Note",
          attr: { type: "button" },
        });
        edPrevToggle.addEventListener("click", () => {
          this._editorPreview = !this._editorPreview;
          renderStudio();
        });

        if (this._editorPreview) {
          const prevHost = editorWrap.createDiv({ cls: "at-tmpl-canvas-host" });
          const draftTitle = draft.name.trim() || "Untitled Template";
          renderAtelierEditorialPreview(prevHost, {
            title: draftTitle,
            widgetMode: "",
            status: "active",
            badge: draft.category || "Custom",
            taskCount: 0,
            markdown: expandTemplateTokens(draft.markdown || "", draftTitle),
            showSource: false,
          });
        } else {
          const row1 = editorWrap.createDiv({ cls: "at-ed-context-row cols-2" });
          const nameF = row1.createDiv({ cls: "at-ed-field" });
          nameF.createEl("label", { text: "Template Name" });
          const nameInp = nameF.createEl("input", {
            type: "text",
            placeholder: "e.g., Creative Board, Episode Brief…",
            value: draft.name,
            attr: { "data-field": "tmpl-name", "aria-label": "Template Name" },
          });
          nameInp.addEventListener("input", () => {
            draft.name = nameInp.value;
          });

          const catF = row1.createDiv({ cls: "at-ed-field" });
          catF.createEl("label", { text: "Board / Category" });
          const catSel = catF.createEl("select", {
            attr: { "data-field": "tmpl-category", "aria-label": "Board or Category" },
          });
          const catOptions = [
            "Creative Board",
            "Project",
            "Goal",
            "Life Area",
            "Daily & Review",
            "Content Script",
            "Notes & Reference",
          ];
          for (const cOpt of catOptions) {
            const o = catSel.createEl("option", { value: cOpt, text: cOpt });
            if (draft.category === cOpt) o.selected = true;
          }

          const row2 = editorWrap.createDiv({ cls: "at-ed-context-row cols-2" });
          const descF = row2.createDiv({ cls: "at-ed-field" });
          descF.createEl("label", { text: "Short Subtitle (Optional)" });
          const descInp = descF.createEl("input", {
            type: "text",
            placeholder: "What is this template best for?",
            value: draft.description,
            attr: { "data-field": "tmpl-desc" },
          });
          descInp.addEventListener("input", () => {
            draft.description = descInp.value;
          });

          const dirF = row2.createDiv({ cls: "at-ed-field" });
          dirF.createEl("label", { text: "Save Notes Into Folder" });
          const dirInp = dirF.createEl("input", {
            type: "text",
            placeholder: "e.g., 3-resources/Boards",
            value: draft.folder,
            attr: { "data-field": "tmpl-folder" },
          });
          dirInp.addEventListener("input", () => {
            draft.folder = dirInp.value;
          });

          catSel.addEventListener("change", () => {
            const prevMeta = this._getCategoryMeta(draft.category, vp);
            draft.category = catSel.value;
            const nextMeta = this._getCategoryMeta(draft.category, vp);
            draft.icon = nextMeta.icon;
            if (!draft.folder || draft.folder === prevMeta.folder) {
              draft.folder = nextMeta.folder;
              dirInp.value = nextMeta.folder;
            }
          });

          const bodyF = editorWrap.createDiv({ cls: "at-ed-field", attr: { style: "flex:1; display:flex; flex-direction:column;" } });
          bodyF.createEl("label", { text: "Content & Structure (supports {{title}} and {{date}})" });
          const mdTa = bodyF.createEl("textarea", {
            cls: "at-ed-textarea",
            attr: {
              rows: "9",
              "data-field": "tmpl-markdown",
              placeholder: "# {{title}}\n\n## Notes\n- ",
              style: "font-family:var(--font-monospace, monospace); font-size:12px; line-height:1.5; min-height:190px; resize:vertical;",
            },
          });
          mdTa.value = draft.markdown || "";
          mdTa.addEventListener("input", () => {
            draft.markdown = mdTa.value;
          });

          if (draft.replacesStarterKey && !draft.id) {
            const repLbl = editorWrap.createEl("label", {
              attr: { style: "display:inline-flex; align-items:center; gap:7px; font-size:12px; opacity:0.86; cursor:pointer;" },
            });
            const repChk = repLbl.createEl("input", { type: "checkbox" });
            repChk.checked = Boolean(draft.replaceOriginal);
            repChk.addEventListener("change", () => {
              draft.replaceOriginal = repChk.checked;
            });
            repLbl.createSpan({ text: "Replace the built-in starter template (hides original — restore anytime)" });
          }

          setTimeout(() => nameInp.focus(), 20);
        }

        const edFoot = stage.createDiv({ cls: "at-tmpl-stage-foot" });
        const edRight = edFoot.createDiv({ cls: "at-top-actions" });
        const cancelEdB = edRight.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
        cancelEdB.addEventListener("click", () => {
          this._editorDraft = null;
          this._editorPreview = false;
          renderStudio();
        });
        const saveEdB = edRight.createEl("button", {
          cls: "mod-cta",
          text: draft.id ? "Save Changes" : "Save Template",
          attr: { type: "button", "data-action": "save-board-template" },
        });
        saveEdB.addEventListener("click", async () => {
          const cleanName = String(draft.name || "").trim();
          if (!cleanName) {
            new Notice("Give your template a name first.");
            return;
          }
          const s = this._getSettingsObj();
          if (!s) {
            new Notice("Unable to save template settings.");
            return;
          }
          const catMeta = this._getCategoryMeta(draft.category || "Creative Board", vp);
          const id = draft.id || `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
          const record = {
            id,
            name: cleanName,
            category: draft.category || "Creative Board",
            description: String(draft.description || "").trim(),
            folder: String(draft.folder || catMeta.folder).trim().replace(/^\/+|\/+$/g, ""),
            icon: draft.icon || catMeta.icon,
            replacesStarterKey: draft.replacesStarterKey || "",
            markdown: String(draft.markdown || ""),
            updatedAt: Date.now(),
          };
          const idx = s.customBoardTemplates.findIndex((x) => x && x.id === id);
          if (idx >= 0) s.customBoardTemplates[idx] = record;
          else s.customBoardTemplates.unshift(record);

          if (draft.replacesStarterKey && draft.replaceOriginal) {
            if (!s.hiddenStarterTemplates.includes(draft.replacesStarterKey)) {
              s.hiddenStarterTemplates.push(draft.replacesStarterKey);
            }
          }

          await this.view?.plugin?.saveSettings?.();
          this._editorDraft = null;
          this._editorPreview = false;
          this.selectedKey = id;
          this.view?.plugin?.playSound?.("create");
          new Notice(`Saved template "${cleanName}"`);
          renderStudio();
        });
        return;
      }

      // MODE B: Empty state (all starters hidden and no custom templates yet)
      if (!cur) {
        const emptyBox = stage.createDiv({
          cls: "at-empty-lane",
          attr: { style: "padding:36px 20px; text-align:center; display:flex; flex-direction:column; align-items:center; gap:10px;" },
        });
        emptyBox.createDiv({ text: "All starter templates are hidden." });
        const empActs = emptyBox.createDiv({ cls: "at-top-actions" });
        const mkBtn = empActs.createEl("button", { cls: "mod-cta", text: "Create Custom Template", attr: { type: "button" } });
        mkBtn.addEventListener("click", () => openEditor(null));
        const resBtn = empActs.createEl("button", { cls: "at-action-btn", text: "Restore Defaults", attr: { type: "button" } });
        resBtn.addEventListener("click", async () => {
          const s = this._getSettingsObj();
          if (s) {
            s.hiddenStarterTemplates = [];
            await this.view?.plugin?.saveSettings?.();
          }
          renderStudio();
        });
        return;
      }

      // MODE C: Preview / Markdown inspection + calm utility controls
      const previewHost = stage.createDiv({ cls: "at-tmpl-canvas-host" });
      renderAtelierEditorialPreview(previewHost, {
        title: cur.sampleTitle,
        widgetMode: cur.widgetMode,
        status: cur.status,
        badge: cur.badge,
        taskCount: cur.taskCount,
        markdown: this.showRaw ? cur.markdown : expandTemplateTokens(cur.markdown, cur.sampleTitle || cur.name),
        showSource: this.showRaw,
      });

      const foot = stage.createDiv({ cls: "at-tmpl-stage-foot" });
      // Calm, directly discoverable utility actions (zero mystery menu, zero overcrowded button wall)
      const utilLinks = foot.createDiv({ cls: "at-tmpl-util-links" });
      const copyB = utilLinks.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      applyModalBtnIcon(copyB, "copy", "Copy Markdown", { size: 12.5 });
      copyB.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(cur.markdown);
          applyModalBtnIcon(copyB, "check", "Copied", { size: 12.5 });
          new Notice(`Copied ${cur.name} template`);
          setTimeout(() => {
            if (copyB.isConnected) applyModalBtnIcon(copyB, "copy", "Copy Markdown", { size: 12.5 });
          }, 1800);
        } catch (_) {}
      });

      utilLinks.createSpan({ cls: "at-tmpl-dot-sep", text: "·" });

      if (cur.isCustom) {
        const editB = utilLinks.createEl("button", {
          cls: "at-sec-link is-accent",
          attr: { type: "button", "data-action": "edit-custom-template" },
        });
        applyModalBtnIcon(editB, "edit", "Edit", { size: 12.5, accent: true });
        editB.addEventListener("click", () => {
          const s = this._getSettingsObj();
          const raw = (s?.customBoardTemplates || []).find((x) => x && x.id === cur.id);
          openEditor(raw || cur);
        });

        utilLinks.createSpan({ cls: "at-tmpl-dot-sep", text: "·" });

        const isArmed = this._confirmDeleteId === cur.id;
        const delB = utilLinks.createEl("button", {
          cls: "at-sec-link at-link-danger",
          text: isArmed ? "Confirm Delete?" : "Delete",
          attr: { type: "button", "data-action": "delete-custom-template" },
        });
        delB.addEventListener("click", async () => {
          if (this._confirmDeleteId !== cur.id) {
            this._confirmDeleteId = cur.id;
            renderStudio();
            return;
          }
          const s = this._getSettingsObj();
          if (s) {
            s.customBoardTemplates = s.customBoardTemplates.filter((x) => x && x.id !== cur.id);
            await this.view?.plugin?.saveSettings?.();
          }
          this._confirmDeleteId = "";
          this.selectedKey = "";
          new Notice(`Deleted template "${cur.name}"`);
          renderStudio();
        });
      } else {
        const repB = utilLinks.createEl("button", {
          cls: "at-sec-link",
          attr: { type: "button", "data-action": "customize-starter-template", title: "Edit your own version or replace this starter template" },
        });
        applyModalBtnIcon(repB, "edit", "Customize", { size: 12 });
        repB.addEventListener("click", () => {
          openEditor({
            name: cur.name,
            category: cur.category || "Creative Board",
            description: cur.sub || "",
            folder: cur.folder || "",
            icon: cur.icon || "note",
            replacesStarterKey: cur.key,
            markdown: cur.markdown || "",
          });
        });

        utilLinks.createSpan({ cls: "at-tmpl-dot-sep", text: "·" });

        const hideB = utilLinks.createEl("button", {
          cls: "at-sec-link",
          attr: { type: "button", "data-action": "hide-starter-template", title: "Hide this starter template (restore anytime)" },
        });
        applyModalBtnIcon(hideB, "eye-off", "Hide", { size: 12 });
        hideB.addEventListener("click", async () => {
          const s = this._getSettingsObj();
          if (s && !s.hiddenStarterTemplates.includes(cur.key)) {
            s.hiddenStarterTemplates.push(cur.key);
            await this.view?.plugin?.saveSettings?.();
          }
          this.selectedKey = "";
          new Notice(`Hid "${cur.name}" — restore anytime from the bottom of the list.`);
          renderStudio();
        });
      }

      utilLinks.createSpan({ cls: "at-tmpl-dot-sep", text: "·" });

      const migB = utilLinks.createEl("button", {
        cls: "at-sec-link is-accent",
        attr: { type: "button", title: "Scan & upgrade older notes to clean plain-Markdown layouts" },
      });
      applyModalBtnIcon(migB, "upgrade", "Upgrade Legacy Notes", { size: 12.5, accent: true });
      migB.addEventListener("click", () => {
        this.close();
        this.view?.openObsiBrainMigratorModal?.();
      });

      if (this.view?.plugin?.scaffoldStarterVault) {
        utilLinks.createSpan({ cls: "at-tmpl-dot-sep", text: "·" });
        const syncB = utilLinks.createEl("button", {
          cls: "at-sec-link",
          attr: { type: "button", title: `Save starter templates to ${vp.templatesDir}/ (never overwrites existing notes)` },
        });
        applyModalBtnIcon(syncB, "sync", "Sync", { size: 12 });
        syncB.addEventListener("click", async () => {
          await this.view.plugin.scaffoldStarterVault({ seedTemplates: true, seedWelcome: false });
          new Notice(`Starter templates saved to ${vp.templatesDir}/ (existing notes untouched)`);
        });
      }

      const rightF = foot.createDiv({ cls: "at-top-actions" });
      const closeB = rightF.createEl("button", { cls: "at-action-btn", text: "Close", attr: { type: "button" } });
      closeB.addEventListener("click", () => this.close());
      const useB = rightF.createEl("button", { cls: "mod-cta", attr: { type: "button" } });
      applyModalBtnIcon(useB, "arrow-up-right", `Use ${cur.name}`, { iconPos: "right", size: 12.5 });
      useB.addEventListener("click", () => {
        this.close();
        cur.launch();
      });
    };

    prevTabBtn.addEventListener("click", () => {
      if (!this.showRaw) return;
      this.showRaw = false;
      this.view?.plugin?.playSound?.("morph");
      renderStudio();
    });
    mdTabBtn.addEventListener("click", () => {
      if (this.showRaw) return;
      this.showRaw = true;
      this.view?.plugin?.playSound?.("morph");
      renderStudio();
    });

    renderStudio();
  }
}

class CraftPackScaffoldModal extends Modal {
  constructor(app, plugin, packId, stageId = "", opts = {}) {
    super(app);
    this.plugin = plugin;
    this.packId = packId;
    this.stageId = stageId;
    this.opts = opts || {};
  }

  onOpen() {
    styleAtelierModal(this, this.plugin?.settings?.accentPreset || "copper");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-project-modal");
    contentEl.addClass("at-guided-modal");
    contentEl.addClass("at-craft-scaffold-modal");

    const existingPaths = (this.app?.vault?.getFiles?.() || []).map((f) => f?.path).filter(Boolean);
    const plan =
      typeof CORE !== "undefined" && typeof CORE.planCraftPackScaffold === "function"
        ? CORE.planCraftPackScaffold(this.packId, this.stageId, existingPaths)
        : { packName: "Craft Pack", stageLabel: "", items: [], toCreateCount: 0, existingCount: 0 };

    const selectedIds = new Set(plan.items.filter((i) => i.status === "create").map((i) => i.id));

    const head = contentEl.createDiv({ cls: "at-ed-head" });
    const headLeft = head.createDiv({ cls: "at-ed-head-titles" });
    headLeft.createDiv({ cls: "at-modal-eyebrow", text: "CRAFT PACK · PREVIEW FILES TO ADD" });
    headLeft.createEl("h2", {
      cls: "at-ed-modal-title",
      text: `${plan.packName}${plan.stageLabel ? ` · ${plan.stageLabel}` : ""}`,
    });

    const summaryEl = contentEl.createDiv({ cls: "at-ob-sub" });
    summaryEl.style.fontVariantNumeric = "tabular-nums";

    const listEl = contentEl.createDiv({ cls: "at-craft-scaffold-list" });
    listEl.style.cssText =
      "display:flex;flex-direction:column;gap:6px;max-height:360px;overflow-y:auto;margin:6px 0 12px;";

    const kindLabels = { base: "Database", template: "Template", "task-list": "Tasks" };
    let applyBtn = null;

    const refreshSummary = () => {
      const selCount = selectedIds.size;
      summaryEl.setText(
        `${selCount} file${selCount === 1 ? "" : "s"} to add · ${plan.existingCount} already in vault (your existing files stay untouched)`
      );
      if (applyBtn) {
        applyBtn.disabled = selCount === 0;
        applyBtn.setText(selCount > 0 ? `Create ${selCount} Starter File${selCount === 1 ? "" : "s"}` : "All Files Already Exist");
      }
    };

    for (const item of plan.items) {
      const isExisting = item.status === "exists";
      const row = listEl.createEl("label", {
        cls: `at-craft-scaffold-row${isExisting ? " is-existing" : ""}`,
        attr: { "data-scaffold-path": item.path, "data-scaffold-status": item.status },
      });
      row.style.cssText =
        "display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 11px;border-radius:9px;border:1px solid rgba(128,128,128,0.2);background:rgba(128,128,128,0.06);cursor:" +
        (isExisting ? "default;opacity:0.6;" : "pointer;");

      const left = row.createDiv();
      left.style.cssText = "display:flex;align-items:flex-start;gap:9px;min-width:0;flex:1 1 auto;";
      const cb = left.createEl("input", { type: "checkbox" });
      cb.checked = !isExisting;
      cb.disabled = isExisting;
      cb.style.marginTop = "3px";
      cb.addEventListener("change", () => {
        if (cb.checked) selectedIds.add(item.id);
        else selectedIds.delete(item.id);
        refreshSummary();
      });

      const info = left.createDiv();
      info.style.minWidth = "0";
      const nameRow = info.createDiv();
      nameRow.style.cssText = "font-size:12.5px;font-weight:580;line-height:1.3;";
      nameRow.setText(item.label);
      const pathRow = info.createDiv({ text: item.path });
      pathRow.style.cssText =
        "font-family:var(--font-monospace,monospace);font-size:10.5px;opacity:0.65;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;";

      const right = row.createDiv();
      right.style.cssText = "display:inline-flex;align-items:center;gap:6px;flex-shrink:0;";
      const kindPill = right.createSpan({ text: kindLabels[item.kind] || item.kind });
      kindPill.style.cssText =
        "font-size:10px;font-weight:600;padding:2px 7px;border-radius:999px;border:1px solid rgba(128,128,128,0.24);opacity:0.78;";
      const statusPill = right.createSpan({ text: isExisting ? "Exists · untouched" : "Add" });
      statusPill.style.cssText = isExisting
        ? "font-size:10px;font-weight:600;padding:2px 7px;border-radius:999px;background:rgba(128,128,128,0.14);opacity:0.78;"
        : "font-size:10px;font-weight:600;padding:2px 7px;border-radius:999px;background:var(--at-accent-soft,rgba(217,132,78,0.16));color:var(--at-accent,#d9844e);";
    }

    const foot = contentEl.createDiv({ cls: "at-ob-foot" });
    const cancelBtn = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelBtn.addEventListener("click", () => this.close());

    applyBtn = foot.createEl("button", {
      cls: "mod-cta",
      attr: { type: "button", "data-action": "craft-scaffold-apply" },
    });
    applyBtn.addEventListener("click", async () => {
      const toWrite = plan.items.filter((i) => i.status === "create" && selectedIds.has(i.id));
      if (toWrite.length === 0) {
        this.close();
        return;
      }
      applyBtn.disabled = true;
      applyBtn.setText("Creating…");

      const plat =
        this.plugin?.platform ||
        (typeof ATELIER_PLATFORM !== "undefined" && typeof ATELIER_PLATFORM.createObsidianAdapter === "function"
          ? ATELIER_PLATFORM.createObsidianAdapter(this.app, this.plugin)
          : null);

      let created = 0;
      let skipped = 0;
      for (const item of toWrite) {
        try {
          const alreadyThere =
            (plat && typeof plat.exists === "function" ? await plat.exists(item.path) : false) ||
            Boolean(this.app.vault.getAbstractFileByPath(item.path));
          if (alreadyThere) {
            skipped += 1;
            continue;
          }
          if (plat && (typeof plat.writeFile === "function" || typeof plat.write === "function")) {
            if (typeof plat.writeFile === "function") await plat.writeFile(item.path, item.content);
            else await plat.write(item.path, item.content);
          } else {
            const dir = item.path.includes("/") ? item.path.slice(0, item.path.lastIndexOf("/")) : "";
            if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
            await this.app.vault.create(item.path, item.content);
          }
          created += 1;
        } catch (err) {
          skipped += 1;
          console.warn("[Atelier] Craft scaffold skipped:", item.path, err);
        }
      }

      this.plugin?.refreshOpenViews?.(true, false, [], true);
      new Notice(
        `Created ${created} starter file${created === 1 ? "" : "s"}${skipped > 0 ? ` (${skipped} existing untouched)` : ""}.`
      );
      if (typeof this.opts.onScaffolded === "function") this.opts.onScaffolded({ created, skipped });
      this.close();
    });

    refreshSummary();
  }
}

class AtelierBookmarkModal extends Modal {
  constructor(app, view, existingBookmark = null, opts = {}) {
    super(app);
    this.view = view;
    this.existingBookmark = existingBookmark;
    this.opts = opts && typeof opts === "object" ? opts : {};
    this._saving = false;
    this._fetchSeq = 0;
    this._fetchDebounce = null;
  }

  onClose() {
    if (this._fetchDebounce) {
      clearTimeout(this._fetchDebounce);
      this._fetchDebounce = null;
    }
    this._fetchSeq += 1;
    this.contentEl?.empty?.();
  }

  onOpen() {
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-project-modal");
    contentEl.addClass("at-bookmark-modal");
    this.modalEl.addClass("at-bookmark-shell");
    const bm = this.existingBookmark;
    const isEdit = Boolean(bm && bm.path && bm.source === "vault");
    const parsedDraft = !isEdit && this.opts?.parsedDraft && typeof this.opts.parsedDraft === "object" ? this.opts.parsedDraft : null;
    const fromQuickSave = Boolean(!isEdit && this.opts?.fromQuickSave);
    const settings = this.view?.plugin?.settings || {};

    const head = contentEl.createDiv({ cls: "at-ed-head" });
    const headTitles = head.createDiv({ cls: "at-ed-head-titles" });
    headTitles.createEl("h2", {
      cls: "at-ed-modal-title",
      text: isEdit ? "Edit bookmark" : fromQuickSave ? "Preview bookmark" : "Save bookmark",
    });

    const form = contentEl.createDiv({ cls: "at-modal-form" });

    // Live Visual Cover & Metadata Preview Card
    const previewCard = form.createDiv({ cls: "at-bm-modal-preview" });
    const previewThumb = previewCard.createDiv({ cls: "at-bm-modal-preview-thumb" });
    const previewMeta = previewCard.createDiv({ cls: "at-bm-modal-preview-meta" });
    const previewTopRow = previewMeta.createDiv({ cls: "at-bm-modal-preview-top" });
    const previewDomainEl = previewTopRow.createSpan({ cls: "at-bm-modal-preview-domain", text: "Paste a URL to preview" });
    const previewStatusEl = previewTopRow.createSpan({ cls: "at-bm-modal-preview-status", text: "" });
    const previewTitleEl = previewMeta.createDiv({ cls: "at-bm-modal-preview-title", text: "Untitled bookmark" });
    const previewDescEl = previewMeta.createDiv({ cls: "at-bm-modal-preview-desc", text: "" });

    let fetchedMeta = {
      image: isEdit ? String(bm.image || bm.imageUrl || "").trim() : "",
      icon: isEdit ? String(bm.icon || bm.iconUrl || "").trim() : "",
      description: isEdit ? String(bm.description || "").trim() : "",
    };
    let lastFetchedUrl = "";
    let titleTouched = Boolean(isEdit || (parsedDraft && parsedDraft.titleIsAuto === false));
    let noteTouched = Boolean(isEdit ? (bm.note || "").trim() : parsedDraft?.note);
    let coverTouched = Boolean(isEdit && fetchedMeta.image);
    let previewFetched = false;

    const urlLabelRow = form.createDiv({ cls: "at-bm-modal-label-row" });
    urlLabelRow.createEl("label", { text: "URL" });
    const fetchPrevBtn = urlLabelRow.createEl("button", {
      cls: "at-mini-btn ghost at-bm-modal-fetch-btn",
      attr: {
        type: "button",
        "data-action": "fetch-bookmark-preview",
        title: "Fetch live cover image, title, and summary for this URL",
      },
    });
    mountModalIcon(fetchPrevBtn, "sync", { size: 11.5 });
    fetchPrevBtn.createSpan({ cls: "at-btn-lbl", text: "Fetch Preview" });

    const urlInp = form.createEl("input", { type: "url", placeholder: "https://…", attr: { "aria-label": "Bookmark URL" } });
    if (isEdit) urlInp.value = bm.url || "";
    else if (parsedDraft?.url) urlInp.value = parsedDraft.url;
    else if (typeof this.opts?.draftInput === "string" && /^https?:\/\//i.test(this.opts.draftInput.trim())) {
      urlInp.value = this.opts.draftInput.trim();
    }

    form.createEl("label", { text: "Title" });
    const titleInp = form.createEl("input", { type: "text", placeholder: "Use the page title", attr: { "aria-label": "Bookmark title" } });
    if (isEdit) titleInp.value = bm.title || "";
    else if (parsedDraft && parsedDraft.titleIsAuto === false && parsedDraft.title) titleInp.value = parsedDraft.title;

    const options = form.createEl("details", { cls: "at-bm-options" });
    options.createEl("summary", { text: isEdit ? "Cover and type" : "Cover, type and save preferences" });
    const extraRow = options.createDiv({ cls: "at-modal-row" });
    const coverCol = extraRow.createDiv({ cls: "at-modal-col" });
    coverCol.createEl("label", { text: "Cover image URL" });
    const coverInp = coverCol.createEl("input", {
      type: "text", placeholder: "Paste an image URL",
      attr: { "data-field": "bm-cover-url", "aria-label": "Cover image URL" },
    });
    if (fetchedMeta.image) coverInp.value = fetchedMeta.image;

    const activeSidebarCol =
      !isEdit && this.view?.bmChannel && this.view.bmChannel !== "all"
        ? this.view.bmChannel
        : !isEdit && this.view?.bmCategory && this.view.bmCategory !== "all"
          ? this.view.bmCategory
          : "";
    const activeSidebarTag = !isEdit && this.view?.bmTagFilter && this.view.bmTagFilter !== "all" ? this.view.bmTagFilter : "";
    const initTags = isEdit
      ? bm.tags || []
      : Array.from(new Set([...(parsedDraft?.tags || []), ...(activeSidebarTag ? [activeSidebarTag] : [])]));
    const initCat = isEdit
      ? bm.category && bm.category !== "General"
        ? bm.category
        : ""
      : (parsedDraft?.collections?.[0] || parsedDraft?.channels?.[0] || activeSidebarCol || "");

    const row2 = form.createDiv({ cls: "at-modal-row" });
    const tCol = row2.createDiv({ cls: "at-modal-col" });
    const tagsCtrl = mountAtelierTagInput(tCol, {
      label: "Tags",
      placeholder: "design, tools",
      value: initTags,
      lowercase: true,
      ariaLabel: "Bookmark Tags",
      onEnter: () => doSave(),
    });

    const nCol = row2.createDiv({ cls: "at-modal-col" });
    nCol.createEl("label", { text: "Note" });
    const noteInp = nCol.createEl("input", { type: "text", placeholder: "Why you saved this", attr: { "aria-label": "Bookmark note" } });
    if (isEdit) noteInp.value = bm.note || bm.description || "";
    else if (parsedDraft?.note) noteInp.value = parsedDraft.note;

    const row3 = form.createDiv({ cls: "at-modal-row" });
    const cCol = row3.createDiv({ cls: "at-modal-col" });
    cCol.createEl("label", { text: "Collection" });
    const catListId = `at-bm-cats-${Date.now()}`;
    const catInp = cCol.createEl("input", { type: "text", placeholder: "Choose or create", attr: { list: catListId, "aria-label": "Bookmark collection" } });
    if (initCat) catInp.value = initCat;
    const dl = cCol.createEl("datalist", { attr: { id: catListId } });
    const colMapKeys = typeof this.view?.getBookmarkCollectionsMap === "function"
      ? Object.keys(this.view.getBookmarkCollectionsMap()).filter((k) => k && !k.startsWith("__") && !/^general$/i.test(k))
      : [];
    const existingCats = Array.from(
      new Set([
        ...colMapKeys,
        "Design",
        "Filmmaking",
        "Tools",
        "Reading",
        "Inspiration",
        ...(this.view?._cachedData?.bookmarks || []).map((b) => b.category).filter((c) => c && !/^general$/i.test(c)),
      ])
    );
    for (const c of existingCats) dl.createEl("option", { attr: { value: c } });

    // A preview must carry every @collection that an instant save would use.
    const extraCollections = new Set([...(parsedDraft?.collections || parsedDraft?.channels || []), activeSidebarCol]
      .filter(name => name && name.toLowerCase() !== initCat.toLowerCase()));
    for (const name of extraCollections) {
      const chip = cCol.createEl("button", {
        cls: "at-mini-btn at-bm-extra-col", text: name + " ×",
        attr: { type: "button", "aria-label": "Remove collection " + name },
      });
      chip.addEventListener("click", () => {
        extraCollections.delete(name);
        chip.remove();
        catInp.focus();
      });
    }
    const kCol = extraRow.createDiv({ cls: "at-modal-col" });
    kCol.createEl("label", { text: "Type" });
    const kindSel = kCol.createEl("select", { cls: "at-select", attr: { "aria-label": "Bookmark type" } });
    kindSel.createEl("option", { value: "auto", text: "Auto-detect" });
    for (const [kv, kl] of [
      ["article", "Article"],
      ["tool", "Tool"],
      ["design", "Design"],
      ["video", "Video"],
      ["code", "Code"],
      ["shopping", "Shopping"],
      ["reference", "Reference"],
    ]) {
      kindSel.createEl("option", { value: kv, text: kl });
    }
    kindSel.value = isEdit && bm.kind ? bm.kind : "auto";

    row2.appendChild(cCol);
    row3.appendChild(nCol);
    const fCol = form.createDiv({ cls: "at-bm-flag-col" });
    form.appendChild(options);
    const flagRow = fCol.createDiv({ cls: "at-bm-flag-row" });
    const starLbl = flagRow.createEl("label", { cls: "at-bm-chk" });
    const starChk = starLbl.createEl("input", { type: "checkbox" });
    starChk.checked = isEdit ? Boolean(bm.starred) : this.view?.bmView === "starred";
    mountModalIcon(starLbl, "star-filled", { size: 12, accent: true });
    starLbl.createSpan({ text: "Starred" });

    const flagLbl = flagRow.createEl("label", { cls: "at-bm-chk" });
    const flagChk = flagLbl.createEl("input", { type: "checkbox" });
    flagChk.checked = isEdit ? Boolean(bm.flagged) : this.view?.bmView === "flagged";
    mountModalIcon(flagLbl, "flag", { size: 12, accent: true });
    flagLbl.createSpan({ text: "Flagged" });

    const unreadLbl = flagRow.createEl("label", { cls: "at-bm-chk" });
    const unreadChk = unreadLbl.createEl("input", { type: "checkbox" });
    unreadChk.checked = isEdit ? bm.status === "unread" : this.view?.bmView === "unread";
    mountModalIcon(unreadLbl, "eye", { size: 12 });
    unreadLbl.createSpan({ text: "To Read" });

    let archivedChk = null;
    if (isEdit && bm.status === "archived") {
      const archLbl = flagRow.createEl("label", { cls: "at-bm-chk" });
      archivedChk = archLbl.createEl("input", { type: "checkbox" });
      archivedChk.checked = true;
      mountModalIcon(archLbl, "archive", { size: 12 });
      archLbl.createSpan({ text: "Archived" });
    }

    const updatePreviewCard = (statusLabel = "") => {
      const rawUrlVal = urlInp.value.trim();
      previewCard.hidden = !rawUrlVal;
      const normUrl = rawUrlVal ? (/^https?:\/\//i.test(rawUrlVal) ? rawUrlVal : `https://${rawUrlVal}`) : "";
      const domain =
        typeof CORE.extractBookmarkDomain === "function" ? CORE.extractBookmarkDomain(normUrl) : "";
      const seed =
        typeof CORE.buildBookmarkAccentSeed === "function"
          ? CORE.buildBookmarkAccentSeed(domain || normUrl || "atelier")
          : { accent: "#d9844e", monogram: "A" };
      previewDomainEl.textContent = domain || "Paste a URL to preview";
      previewTitleEl.textContent =
        titleInp.value.trim() ||
        (parsedDraft?.title && parsedDraft.url === normUrl ? parsedDraft.title : "") ||
        (normUrl && typeof CORE.inferBookmarkTitleFromUrl === "function" ? CORE.inferBookmarkTitleFromUrl(normUrl) : "") ||
        "Untitled bookmark";
      previewDescEl.textContent = noteInp.value.trim() || fetchedMeta.description || "";
      if (statusLabel !== undefined && statusLabel !== null) {
        previewStatusEl.textContent = statusLabel;
      }

      previewThumb.empty();
      previewThumb.style.setProperty("--at-bm-poster-accent", seed.accent || "#d9844e");
      previewThumb.createSpan({ cls: "at-bm-modal-preview-mono", text: seed.monogram || "A" });

      const covRaw = coverInp.value.trim();
      const resolvedSrc = /^https?:\/\//i.test(covRaw)
        ? covRaw
        : typeof this.view?._resolveSafeLocalBookmarkMediaSrc === "function"
          ? this.view._resolveSafeLocalBookmarkMediaSrc(covRaw)
          : "";
      if (resolvedSrc) {
        const img = previewThumb.createEl("img", {
          cls: "at-bm-modal-preview-img",
          attr: { src: resolvedSrc, alt: "", decoding: "async", referrerpolicy: "no-referrer" },
        });
        img.addEventListener("load", () => {
          if (img.naturalWidth > 0) img.addClass("is-loaded");
          else img.remove();
        });
        img.addEventListener("error", () => img.remove());
      }
    };

    const runPreviewFetch = async (explicit = false) => {
      if (typeof this.view?.fetchBookmarkMetadata !== "function") return;
      let raw = urlInp.value.trim();
      if (!raw) {
        if (explicit) new Notice("Enter a URL first.");
        return;
      }
      if (!/^https?:\/\//i.test(raw)) raw = `https://${raw}`;
      let parsedU;
      try {
        parsedU = new URL(raw);
        if (!parsedU.hostname || !parsedU.hostname.includes(".")) return;
      } catch (_) {
        return;
      }
      if (!explicit && raw === lastFetchedUrl) return;
      lastFetchedUrl = raw;
      const mySeq = ++this._fetchSeq;
      fetchPrevBtn.disabled = true;
      updatePreviewCard("Fetching preview…");
      try {
        const meta = await this.view.fetchBookmarkMetadata(raw);
        if (mySeq !== this._fetchSeq || !contentEl.isConnected) return;
        previewFetched = true;
        if (meta && meta.ok) {
          if (meta.title && !titleTouched && !titleInp.value.trim()) {
            titleInp.value = meta.title.slice(0, 150);
          } else if (meta.title && !titleTouched && fromQuickSave) {
            titleInp.value = meta.title.slice(0, 150);
          }
          if (meta.description) {
            fetchedMeta.description = meta.description.slice(0, 300);
            if (!noteTouched && !noteInp.value.trim()) {
              noteInp.value = fetchedMeta.description;
            }
          }
          if (meta.image && (!coverTouched || explicit)) {
            fetchedMeta.image = meta.image;
            coverInp.value = meta.image;
          }
          if (meta.icon) fetchedMeta.icon = meta.icon;
          updatePreviewCard(meta.image ? "Cover ready ✓" : "Metadata ready");
        } else {
          updatePreviewCard("No preview found");
        }
      } catch (_) {
        if (mySeq === this._fetchSeq && contentEl.isConnected) {
          updatePreviewCard("Preview unavailable");
        }
      } finally {
        if (mySeq === this._fetchSeq && fetchPrevBtn.isConnected) {
          fetchPrevBtn.disabled = false;
        }
      }
    };

    fetchPrevBtn.addEventListener("click", () => runPreviewFetch(true));
    titleInp.addEventListener("input", () => {
      titleTouched = Boolean(titleInp.value.trim());
      updatePreviewCard(null);
    });
    noteInp.addEventListener("input", () => {
      noteTouched = Boolean(noteInp.value.trim());
      updatePreviewCard(null);
    });
    coverInp.addEventListener("input", () => {
      coverTouched = true;
      updatePreviewCard(null);
    });
    urlInp.addEventListener("input", () => {
      const raw = urlInp.value.trim();
      if (!titleInp.value.trim()) {
        try {
          const u = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
          const host = u.hostname.replace(/^www\./i, "");
          if (host && host.includes(".")) titleInp.placeholder = `Auto: ${host}`;
        } catch (_) {}
      }
      updatePreviewCard(null);
      if (this._fetchDebounce) clearTimeout(this._fetchDebounce);
      if (this.view?.plugin?.settings?.bookmarkAutoFetchMetadata !== false && raw.includes(".")) {
        this._fetchDebounce = setTimeout(() => runPreviewFetch(false), 480);
      }
    });

    // Save preferences apply to future bookmarks as well.
    if (!isEdit && this.view?.plugin?.settings) {
      const prefsBox = options.createDiv({ cls: "at-bm-modal-prefs" });
      const prefRow = prefsBox.createDiv({ cls: "at-bm-modal-pref-row" });

      const prevModeLbl = prefRow.createEl("label", { cls: "at-bm-chk" });
      const prevModeChk = prevModeLbl.createEl("input", {
        type: "checkbox",
        attr: { "data-pref": "bm-quick-save-preview" },
      });
      prevModeChk.checked = settings.bookmarkQuickSaveMode === "preview";
      prevModeLbl.createSpan({ text: "Preview before Quick-Save" });
      prevModeChk.addEventListener("change", async () => {
        this.view.plugin.settings.bookmarkQuickSaveMode = prevModeChk.checked ? "preview" : "instant";
        await this.view.plugin.saveSettings();
        this.view?.render?.({ preserveScroll: true });
        new Notice(prevModeChk.checked ? "Quick save now opens a preview." : "Quick save now saves immediately.");
      });

      const autoFetchLbl = prefRow.createEl("label", { cls: "at-bm-chk" });
      const autoFetchChk = autoFetchLbl.createEl("input", {
        type: "checkbox",
        attr: { "data-pref": "bm-auto-fetch" },
      });
      autoFetchChk.checked = settings.bookmarkAutoFetchMetadata !== false;
      autoFetchLbl.createSpan({ text: "Auto-fetch cover & details" });
      autoFetchChk.addEventListener("change", async () => {
        this.view.plugin.settings.bookmarkAutoFetchMetadata = autoFetchChk.checked;
        await this.view.plugin.saveSettings();
        if (autoFetchChk.checked && urlInp.value.trim() && !previewFetched) {
          runPreviewFetch(false);
        }
      });

      prefsBox.createDiv({
        cls: "at-bm-modal-pref-hint",
        text: "These preferences also apply to future bookmarks.",
      });
    }

    const grimoireUrl = String(
      settings.grimoireBookmarksUrl || settings.grimoireUrl || ""
    ).trim();
    let pushGrimoireChk = null;
    if (!IS_PUBLIC_RELEASE && !isEdit && grimoireUrl) {
      const grRow = options.createEl("label", {
        cls: "at-script-move-toggle",
        attr: { style: "margin-top:2px; color: var(--at-muted) !important;" },
      });
      pushGrimoireChk = grRow.createEl("input", { type: "checkbox" });
      pushGrimoireChk.checked = false;
      grRow.createSpan({ text: "Also push to Grimoire server (when online)" });
    }

    const foot = contentEl.createDiv({ cls: "at-modal-foot" });
    const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelB.addEventListener("click", () => this.close());
    const saveB = foot.createEl("button", {
      cls: "mod-cta",
      text: isEdit ? "Save Changes" : "Save Bookmark",
      attr: { type: "button", "data-action": "confirm-save-bookmark" },
    });

    const doSave = async () => {
      if (this._saving) return;
      let rawUrl = urlInp.value.trim();
      if (!rawUrl) {
        new Notice("Enter a URL first.");
        urlInp.focus();
        return;
      }
      if (!/^https?:\/\//i.test(rawUrl)) rawUrl = `https://${rawUrl}`;
      this._saving = true;
      saveB.disabled = true;
      try {
        const cleanTags = tagsCtrl.getTags();
        const inferredTitle =
          typeof CORE.inferBookmarkTitleFromUrl === "function"
            ? CORE.inferBookmarkTitleFromUrl(rawUrl)
            : rawUrl.replace(/^https?:\/\/(www\.)?/i, "").split("/")[0];
        const finalTitle = titleInp.value.trim() || inferredTitle;
        const finalCategory = catInp.value.trim() || extraCollections.values().next().value || "General";
        const finalNote = noteInp.value.trim();
        const finalDesc = fetchedMeta.description || "";
        const finalKind =
          kindSel.value && kindSel.value !== "auto"
            ? kindSel.value
            : typeof CORE.classifyBookmarkKind === "function"
              ? CORE.classifyBookmarkKind(rawUrl, finalTitle, cleanTags)
              : "article";
        const finalStatus = unreadChk.checked
          ? "unread"
          : archivedChk
          ? archivedChk.checked
            ? "archived"
            : "active"
          : isEdit && bm.status === "archived"
          ? "archived"
          : "active";

        let finalImage = coverInp.value.trim();
        if (finalImage && /^https?:\/\//i.test(finalImage) && typeof this.view?.cacheBookmarkCoverLocally === "function") {
          const cached = await this.view.cacheBookmarkCoverLocally(rawUrl, finalImage, {
            forceRefresh: false,
            fallbackToRemote: true,
          });
          if (cached) finalImage = cached;
        }

        const nowIso =
          typeof window !== "undefined" && typeof window.moment === "function"
            ? window.moment().format("YYYY-MM-DDTHH:mm:ss")
            : new Date().toISOString().slice(0, 19);

        const colArr = Array.from(new Set([finalCategory, ...extraCollections])).filter(c => !/^general$/i.test(c));
        const entryObj = {
          ...(isEdit ? bm : {}),
          title: finalTitle,
          url: rawUrl,
          domain: typeof CORE.extractBookmarkDomain === "function" ? CORE.extractBookmarkDomain(rawUrl) : "",
          category: finalCategory,
          channels: isEdit ? Array.from(new Set([...(bm.channels || []), ...colArr])) : colArr,
          collections: isEdit ? Array.from(new Set([...(bm.collections || []), ...colArr])) : colArr,
          kind: finalKind,
          starred: starChk.checked,
          flagged: flagChk.checked,
          status: finalStatus,
          read: finalStatus !== "unread",
          archived: finalStatus === "archived",
          tags: cleanTags,
          note: finalNote,
          description: finalDesc,
          image: finalImage,
          imageUrl: finalImage,
          icon: fetchedMeta.icon || (isEdit ? bm.icon || "" : ""),
          iconUrl: fetchedMeta.icon || (isEdit ? bm.icon || "" : ""),
          opens: isEdit ? Math.max(0, Number(bm.opens ?? bm.openedTimes) || 0) : 0,
          openedTimes: isEdit ? Math.max(0, Number(bm.opens ?? bm.openedTimes) || 0) : 0,
          created: isEdit ? (bm.createdAt || bm.created || nowIso) : nowIso,
          createdAt: isEdit ? (bm.createdAt || bm.created || nowIso) : nowIso,
          source: "vault",
        };

        const line =
          typeof CORE.formatSingleNativeBookmarkEntry === "function"
            ? CORE.formatSingleNativeBookmarkEntry(entryObj)
            : CORE.buildBookmarkMarkdownLine(entryObj);

        if (isEdit) {
          const editFile = this.app.vault.getAbstractFileByPath(bm.path);
          if (editFile) {
            this.view?.plugin?.recordSelfWrite?.(bm.path);
            await this.app.vault.process(editFile, (txt) => {
              if (typeof this.view?._replaceBookmarkEntryInMarkdown === "function") {
                return this.view._replaceBookmarkEntryInMarkdown(txt, bm.url, line, bm.line).text;
              }
              const lines = txt.split(/\r?\n/);
              const targetIdx =
                Number.isInteger(bm.line) && bm.line >= 0 && bm.line < lines.length && lines[bm.line].includes(bm.url)
                  ? bm.line
                  : lines.findIndex((l) => l.includes(bm.url));
              if (targetIdx >= 0) lines[targetIdx] = line;
              else lines.push(line);
              return lines.join("\n");
            });
            this.close();
            await this.view?.plugin?.dispatchMutation?.({ paths: [bm.path], originView: this.view });
            new Notice("Bookmark updated ✓");
            return;
          }
        }

        const resolvedNative =
          typeof this.view?.resolveNativeBookmarksPath === "function"
            ? this.view.resolveNativeBookmarksPath()
            : (() => {
                const files = this.app.vault.getMarkdownFiles().map((f) => f.path);
                const vp = CORE.detectVaultPaths(files, settings.vaultPaths);
                const p = vp.mode === "para" ? "3-resources/Bookmarks/Atelier-Bookmarks.md" : "Bookmarks/Atelier-Bookmarks.md";
                return { dir: p.slice(0, p.lastIndexOf("/")), path: p };
              })();
        const bmPath = resolvedNative.path;
        if (resolvedNative.dir) await this.app.vault.adapter.mkdir(resolvedNative.dir).catch(() => {});
        this.view?.plugin?.recordSelfWrite?.(bmPath);
        let file = this.app.vault.getAbstractFileByPath(bmPath);
        if (!file) {
          const initContent =
            typeof CORE.formatNativeBookmarksMarkdown === "function"
              ? CORE.formatNativeBookmarksMarkdown([entryObj])
              : `---\ntype: bookmarks\n---\n\n# Atelier Bookmarks\n\n${line}\n`;
          file = await this.app.vault.create(bmPath, initContent);
          entryObj.line = initContent.split("\n").findIndex((l) => l.includes(`(${rawUrl})`));
        } else {
          await this.app.vault.process(file, (txt) => {
            if (typeof this.view?._replaceBookmarkEntryInMarkdown === "function") {
              const res = this.view._replaceBookmarkEntryInMarkdown(txt, rawUrl, line, -1);
              entryObj.line = res.line;
              return res.text;
            }
            return `${txt.trimEnd()}\n${line}\n`;
          });
        }
        entryObj.path = bmPath;

        if (colArr.length > 0 && typeof this.view?.getBookmarkCollectionsMap === "function") {
          const colMap = this.view.getBookmarkCollectionsMap();
          const uk = this.view._normBookmarkUrlKey(rawUrl);
          for (const colName of colArr) {
            const key = Object.keys(colMap).find((k) => k.toLowerCase() === colName.toLowerCase()) || colName;
            if (!Array.isArray(colMap[key])) colMap[key] = [];
            if (!colMap[key].some((u) => this.view._normBookmarkUrlKey(u) === uk)) {
              colMap[key].push(rawUrl);
            }
          }
          this.view._syncCollectionsLegacyMirror?.();
          await this.view.plugin.saveSettings();
        }

        let grimoirePushed = false;
        


        if (typeof this.opts?.onSaved === "function") {
          try {
            this.opts.onSaved(entryObj);
          } catch (_) {}
        }
        this.close();
        this.view?.plugin?.playSound?.("complete");
        // If Auto-Fetch is enabled and preview wasn't fetched before saving, enrich in background!
        if (
          !finalImage &&
          !previewFetched &&
          this.view?.plugin?.settings?.bookmarkAutoFetchMetadata !== false &&
          typeof this.view?.enrichBookmarkMetadataAsync === "function"
        ) {
          this.view
            .enrichBookmarkMetadataAsync(entryObj, { forceRefresh: false, overwriteTitle: !titleTouched })
            .catch(() => {});
        }
        await this.view?.plugin?.dispatchMutation?.({ paths: [bmPath], originView: this.view });
        new Notice(
          pushGrimoireChk?.checked
            ? grimoirePushed
              ? "Bookmark saved to Vault & Grimoire ✓"
              : "Saved to Vault (Grimoire offline — will stay local)."
            : `Saved "${finalTitle}" ✓`
        );
      } finally {
        this._saving = false;
        if (saveB.isConnected) saveB.disabled = false;
      }
    };
    saveB.addEventListener("click", doSave);
    for (const inp of [urlInp, titleInp, coverInp, noteInp, catInp]) {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          doSave();
        }
      });
    }
    form.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        doSave();
      }
    });

    updatePreviewCard("");
    if (urlInp.value.trim() && !isEdit && this.view?.plugin?.settings?.bookmarkAutoFetchMetadata !== false) {
      runPreviewFetch(false);
    }
    if (!window.matchMedia("(pointer: coarse)").matches) {
      requestAnimationFrame(() => {
        if (form.isConnected) (urlInp.value.trim() ? titleInp : urlInp).focus({ preventScroll: true });
      });
    }
  }
}

class AtelierDailyWrapModal extends Modal {
  constructor(app, view, data) {
    super(app);
    this.view = view;
    this.data = data || view?._cachedData || {};
    this._saving = false;
  }

  onOpen() {
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-wrap-modal");

    const data = this.data || {};
    const now = window.moment();
    const todayStr = now.format("YYYY-MM-DD");
    const tomorrowStr = now.clone().add(1, "days").format("YYYY-MM-DD");
    const vp = data.vp || CORE.detectVaultPaths([], this.view?.plugin?.settings?.vaultPaths);
    const completedToday = Array.isArray(data.completedToday) ? data.completedToday : [];
    const remainingDue = (data.openTasks || []).filter((t) => !t.isEmail && t.isOverdueOrToday);
    const acc = CORE.computeDailyAccomplishment({
      completedToday,
      openDueToday: remainingDue.length,
      readingMinToday: data.readingStats?.todayMin || 0,
      streakDays: data.readingStats?.streakDays || 0,
      hasDailyNote: Boolean(data.dailyNotes?.has?.(todayStr)),
    });

    const hero = contentEl.createDiv({ cls: "at-wrap-hero" });
    const ringHost = hero.createDiv({ cls: "at-wrap-ring" });
    mountSvgMarkup(
      ringHost,
      CORE.buildSvgRing(acc.pct, {
        size: 70,
        strokeWidth: 5,
        label: acc.totalPlanned > 0 ? `${acc.pct}%` : `${acc.doneCount}`,
      })
    );
    const heroText = hero.createDiv({ cls: "at-wrap-hero-text" });
    heroText.createDiv({ cls: "at-wrap-eyebrow", text: now.format("dddd · MMMM D").toUpperCase() });
    heroText.createEl("h2", { cls: "at-wrap-title", text: acc.headline });
    const subParts = [];
    if (acc.totalPlanned > 0) subParts.push(`${acc.doneCount} of ${acc.totalPlanned} planned tasks complete`);
    else if (acc.doneCount > 0) subParts.push(`${acc.doneCount} task${acc.doneCount === 1 ? "" : "s"} completed today`);
    else subParts.push("Capture a win or wind down cleanly");
    heroText.createDiv({ cls: "at-wrap-sub", text: subParts.join(" · ") });

    const kpis = contentEl.createDiv({ cls: "at-wrap-kpis" });
    const addKpi = (val, lbl) => {
      const k = kpis.createDiv({ cls: "at-wrap-kpi" });
      k.createDiv({ cls: "at-wrap-kpi-val", text: String(val) });
      k.createDiv({ cls: "at-wrap-kpi-lbl", text: lbl });
    };
    addKpi(acc.doneCount, "Done Today");
    addKpi(`${acc.readingMinToday}m`, "Reading");
    addKpi(acc.focusCount, "Focus Sprints");

    contentEl.createDiv({ cls: "at-wrap-sec-lbl", text: `COMPLETED TODAY (${completedToday.length})` });
    const winsList = contentEl.createDiv({ cls: "at-wrap-wins-list" });
    if (completedToday.length === 0) {
      winsList.createDiv({
        cls: "at-wrap-empty",
        text: "Check off tasks or complete a Focus session — every finished item lands here.",
      });
    } else {
      for (const w of completedToday.slice(0, 14)) {
        const row = winsList.createDiv({ cls: "at-wrap-win-row" });
        const chk = row.createSpan({ cls: "at-wrap-check" });
        if (!mountModalIcon(chk, "check", { size: 12 })) chk.setText("✓");
        row.createSpan({ cls: "at-wrap-win-txt", text: w.text });
        row.createSpan({ cls: "at-wrap-win-src", text: w.source || "" });
        if (w.path) {
          row.addEventListener("click", () => {
            this.close();
            this.view.openPath(w.path, true);
          });
        }
      }
    }

    const refBox = contentEl.createDiv({ cls: "at-modal-form at-wrap-reflect" });
    refBox.createEl("label", { text: "Log a Win or Reflection (saves to Today's Note)" });
    const refRow = refBox.createDiv({ cls: "at-wrap-ref-row" });
    const refInp = refRow.createEl("input", {
      type: "text",
      placeholder: "What moved the needle today?",
    });
    const saveWinB = refRow.createEl("button", { cls: "mod-cta", text: "Save Win", attr: { type: "button" } });

    const saveWin = async () => {
      if (this._saving) return;
      const val = refInp.value.trim();
      if (!val) {
        refInp.focus();
        return;
      }
      this._saving = true;
      saveWinB.disabled = true;
      try {
        let dailyPath = `${vp.dailyDir}/${todayStr}.md`;
        let file = null;
        if (typeof this.view?.plugin?.ensureDailyNote === "function") {
          const ensured = await this.view.plugin.ensureDailyNote(todayStr, { vp });
          file = ensured.file;
          dailyPath = ensured.path;
        } else {
          this.view?.plugin?.recordSelfWrite?.(dailyPath);
          file = this.app.vault.getAbstractFileByPath(dailyPath);
          if (!file) {
            await this.app.vault.adapter.mkdir(vp.dailyDir).catch(() => {});
            file = await this.app.vault.create(dailyPath, CORE.buildDailyNoteMarkdown(todayStr, { vp }));
          }
        }
        this.view?.plugin?.recordSelfWrite?.(dailyPath);
        await this.app.vault.process(file, (txt) =>
          typeof CORE.insertWinIntoDailyMarkdown === "function"
            ? CORE.insertWinIntoDailyMarkdown(txt, val)
            : `${txt.trimEnd()}\n\n> [!WIN] ${val}\n`
        );
        refInp.value = "";
        new Notice("Win saved to today's note.");
        await this.view?.plugin?.dispatchMutation?.({ paths: [dailyPath], originView: this.view });
      } finally {
        this._saving = false;
        saveWinB.disabled = false;
      }
    };
    saveWinB.addEventListener("click", saveWin);
    refInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        saveWin();
      }
    });

    const foot = contentEl.createDiv({ cls: "at-modal-foot at-wrap-foot" });
    if (remainingDue.length > 0) {
      const deferB = foot.createEl("button", {
        cls: "at-action-btn accent",
        text: `Move Remaining (${remainingDue.length}) → Tomorrow`,
        attr: { type: "button" },
      });
      deferB.addEventListener("click", async () => {
        deferB.disabled = true;
        await this.view.deferTasksToDate(remainingDue, tomorrowStr, "Tomorrow");
        this.close();
      });
    } else {
      foot.createSpan({ cls: "at-panel-meta", text: "No remaining tasks due today." });
    }
    const doneB = foot.createEl("button", { cls: "at-action-btn", text: "Close", attr: { type: "button" } });
    doneB.addEventListener("click", () => this.close());
    setTimeout(() => refInp.focus(), 30);
  }
}

/* ==========================================================================
   VAULT HEALTH & LEGACY OBSIBRAIN MIGRATOR MODAL (Dry-Run + Backup Safe)
   Tabs: 1) ObsiBrain Upgrade  2) Fix Invalid Obsidian Tags
   ========================================================================== */
class AtelierObsiBrainMigratorModal extends Modal {
  constructor(app, view, initialTab = "auto") {
    super(app);
    this.view = view;
    this.initialTab = initialTab || "auto";
    this.activeTab = initialTab === "tags" ? "tags" : "legacy";
    this.candidates = [];
    this.selected = new Set();
    this.tagCandidates = [];
    this.selectedTags = new Set();
    this._running = false;
  }

  async onOpen() {
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-guided-modal");
    contentEl.addClass("at-migrator-modal");

    const head = contentEl.createDiv({ cls: "at-ed-head" });
    const hLeft = head.createDiv({ cls: "at-ed-head-titles" });
    hLeft.createDiv({ cls: "at-modal-eyebrow", text: "VAULT HEALTH · PREVIEW CHANGES" });
    hLeft.createEl("h2", { cls: "at-ed-modal-title", text: "Vault health & plain-Markdown upgrade" });

    const tabBar = head.createDiv({ cls: "at-modal-mode-tabs", attr: { role: "tablist", "aria-label": "Vault Health Tools" } });
    const legacyTabBtn = tabBar.createEl("button", {
      cls: "at-modal-mode-btn",
      text: "Legacy Notes",
      attr: { type: "button", role: "tab" },
    });
    const tagsTabBtn = tabBar.createEl("button", {
      cls: "at-modal-mode-btn",
      text: "Fix Invalid Tags",
      attr: { type: "button", role: "tab" },
    });

    const body = contentEl.createDiv({ cls: "at-ed-form" });
    const foot = contentEl.createDiv({ cls: "at-modal-foot at-ed-foot" });
    body.createDiv({ cls: "at-panel-meta", text: "Scanning vault for legacy note blocks & tag issues…" });

    const files = this.app.vault.getMarkdownFiles().filter((f) => {
      const p = f.path || "";
      if (
        p.startsWith("4-archives/") ||
        p.startsWith("assets/") ||
        p.startsWith("scripts/") ||
        p.startsWith("3-resources/Integrations/Synced/")
      ) {
        return false;
      }
      return true;
    });
    const foundLegacy = [];
    const foundTags = [];
    const CHUNK = 24;
    for (let i = 0; i < files.length; i += CHUNK) {
      const batch = files.slice(i, i + CHUNK);
      const results = await Promise.all(
        batch.map(async (f) => {
          try {
            const md = await this.app.vault.cachedRead(f);
            let legacyHit = null;
            if (
              !f.path.startsWith("3-resources/Books/") &&
              (md.includes("scripts/dataview/views/") || md.includes("meta-bind-button") || md.includes("<js-todo-callout>"))
            ) {
              const info = CORE.detectLegacyObsiBrainBlocks(md, f.path);
              if (info.hasLegacy) {
                legacyHit = { file: f, path: f.path, name: f.basename, count: info.count, mode: info.mode || "note" };
              }
            }
            let tagHit = null;
            if (md.startsWith("---") && /(?:^|\n)tags?\s*:/i.test(md.slice(0, 2400))) {
              const audit = CORE.auditNoteTags(md, f.path);
              if (audit.hasInvalid) {
                tagHit = {
                  file: f,
                  path: f.path,
                  name: f.basename,
                  changes: audit.changes,
                  fixedTags: audit.fixedTags,
                };
              }
            }
            return { legacyHit, tagHit };
          } catch (_) {
            return { legacyHit: null, tagHit: null };
          }
        })
      );
      for (const r of results) {
        if (r.legacyHit) foundLegacy.push(r.legacyHit);
        if (r.tagHit) foundTags.push(r.tagHit);
      }
    }

    this.candidates = foundLegacy.sort((a, b) => a.mode.localeCompare(b.mode) || a.name.localeCompare(b.name));
    this.selected = new Set(this.candidates.map((c) => c.path));
    this.tagCandidates = foundTags.sort((a, b) => b.changes.length - a.changes.length || a.name.localeCompare(b.name));
    this.selectedTags = new Set(this.tagCandidates.map((c) => c.path));

    if (this.initialTab === "auto") {
      this.activeTab = this.candidates.length === 0 && this.tagCandidates.length > 0 ? "tags" : "legacy";
    }

    legacyTabBtn.setText(`Legacy Vault Blocks (${this.candidates.length})`);
    tagsTabBtn.setText(`Invalid Tags (${this.tagCandidates.length})`);

    const renderActiveTab = () => {
      body.empty();
      foot.empty();
      const isTags = this.activeTab === "tags";
      legacyTabBtn.toggleClass("active", !isTags);
      legacyTabBtn.setAttribute("aria-selected", !isTags ? "true" : "false");
      tagsTabBtn.toggleClass("active", isTags);
      tagsTabBtn.setAttribute("aria-selected", isTags ? "true" : "false");

      if (isTags) {
        if (this.tagCandidates.length === 0) {
          body.createDiv({
            cls: "at-empty-lane",
            text: "Every note has clean note properties and valid Obsidian tags — no spaces, leading #, or unsupported characters found!",
          });
          const closeB = foot.createEl("button", { cls: "mod-cta", text: "Done", attr: { type: "button" } });
          closeB.addEventListener("click", () => this.close());
          return;
        }

        const totalBadTags = this.tagCandidates.reduce((acc, c) => acc + c.changes.length, 0);
        body.createDiv({
          cls: "at-eco-desc",
          text: `Found ${this.tagCandidates.length} note${this.tagCandidates.length === 1 ? "" : "s"} (${totalBadTags} invalid tag${totalBadTags === 1 ? "" : "s"}). Cleans spaces, leading #, disallowed punctuation & numeric-only tags in clean note properties (e.g., everyday carry → everyday-carry). Your note text stays untouched, with backups in 4-archives/obsibrain-backup/.`,
        });

        const toggleRow = body.createDiv({ cls: "at-top-actions", attr: { style: "justify-content:space-between;" } });
        const selMeta = toggleRow.createSpan({ cls: "at-panel-meta", text: `${this.selectedTags.size} of ${this.tagCandidates.length} selected` });
        const selAllB = toggleRow.createEl("button", { cls: "at-sec-link", text: "Toggle All", attr: { type: "button" } });

        const listEl = body.createDiv({ cls: "at-mig-list" });
        const chks = [];
        let syncFixBtn = () => {};
        for (const c of this.tagCandidates) {
          const row = listEl.createEl("label", { cls: "at-mig-row" });
          const cb = row.createEl("input", { type: "checkbox" });
          cb.checked = this.selectedTags.has(c.path);
          cb.addEventListener("change", () => {
            if (cb.checked) this.selectedTags.add(c.path);
            else this.selectedTags.delete(c.path);
            selMeta.setText(`${this.selectedTags.size} of ${this.tagCandidates.length} selected`);
            syncFixBtn();
          });
          chks.push([c.path, cb]);
          const infoDiv = row.createDiv({ cls: "at-mig-info" });
          infoDiv.createSpan({ cls: "at-mig-title", text: c.name });
          infoDiv.createSpan({ cls: "at-mig-path", text: c.path });
          const previewPairs = c.changes
            .slice(0, 3)
            .map((ch) => `${ch.from} → ${ch.to || "(removed)"}`)
            .join(" · ");
          const extra = c.changes.length > 3 ? ` (+${c.changes.length - 3} more)` : "";
          const diffEl = infoDiv.createSpan({ cls: "at-mig-path", text: `${previewPairs}${extra}` });
          diffEl.style.color = "var(--at-accent, #d9844e)";
          row.createSpan({
            cls: "at-mig-badge",
            text: `${c.changes.length} INVALID TAG${c.changes.length === 1 ? "" : "S"}`,
          });
        }

        selAllB.addEventListener("click", () => {
          const turnOn = this.selectedTags.size < this.tagCandidates.length;
          this.selectedTags.clear();
          for (const [p, cb] of chks) {
            cb.checked = turnOn;
            if (turnOn) this.selectedTags.add(p);
          }
          selMeta.setText(`${this.selectedTags.size} of ${this.tagCandidates.length} selected`);
          syncFixBtn();
        });

        const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
        cancelB.addEventListener("click", () => this.close());
        const fixB = foot.createEl("button", { cls: "mod-cta", attr: { type: "button" } });
        syncFixBtn = () => {
          fixB.disabled = this.selectedTags.size === 0 || this._running;
          fixB.setText(
            this.selectedTags.size > 0
              ? `Fix Invalid Tags in ${this.selectedTags.size} Note${this.selectedTags.size === 1 ? "" : "s"}`
              : "Select Notes to Fix"
          );
        };
        syncFixBtn();
        fixB.addEventListener("click", async () => {
          if (this._running || this.selectedTags.size === 0) return;
          this._running = true;
          fixB.disabled = true;
          fixB.setText("Fixing tags…");
          const fixedPaths = [];
          try {
            for (const c of this.tagCandidates) {
              if (!this.selectedTags.has(c.path)) continue;
              const orig = await this.app.vault.read(c.file);
              const res = CORE.repairNoteTagsMarkdown(orig, c.path);
              if (!res.changed) continue;
              let backupPath = `4-archives/obsibrain-backup/${c.path}`;
              if (await this.app.vault.adapter.exists(backupPath)) {
                backupPath = `4-archives/obsibrain-backup/tags-fix/${c.path}`;
              }
              const backupDir = backupPath.slice(0, backupPath.lastIndexOf("/"));
              await this.app.vault.adapter.mkdir(backupDir).catch(() => {});
              await this.app.vault.adapter.write(backupPath, orig).catch(() => {});
              this.view?.plugin?.recordSelfWrite?.(c.path);
              await this.app.vault.modify(c.file, res.markdown);
              fixedPaths.push(c.path);
            }
            this.close();
            if (fixedPaths.length > 0) {
              await this.view?.plugin?.dispatchMutation?.({ paths: fixedPaths, originView: this.view, force: true });
              new Notice(`Fixed invalid Obsidian tags in ${fixedPaths.length} note${fixedPaths.length === 1 ? "" : "s"} (backup saved in 4-archives/obsibrain-backup/)`);
            }
          } finally {
            this._running = false;
          }
        });
        return;
      }

      // Legacy Upgrade Tab
      if (this.candidates.length === 0) {
        body.createDiv({
          cls: "at-empty-lane",
          text: "All notes already work in plain Markdown — no legacy plugin blocks found!",
        });
        const closeB = foot.createEl("button", { cls: "mod-cta", text: "Done", attr: { type: "button" } });
        closeB.addEventListener("click", () => this.close());
        return;
      }

      body.createDiv({
        cls: "at-eco-desc",
        text: `Found ${this.candidates.length} note${this.candidates.length === 1 ? "" : "s"} with legacy widgets. Upgrading replaces them with clean plain-Markdown Atelier headers while keeping 100% of your tasks and text untouched. Originals are backed up safely to 4-archives/obsibrain-backup/.`,
      });

      const toggleRow = body.createDiv({ cls: "at-top-actions", attr: { style: "justify-content:space-between;" } });
      const selMeta = toggleRow.createSpan({ cls: "at-panel-meta", text: `${this.selected.size} of ${this.candidates.length} selected` });
      const selAllB = toggleRow.createEl("button", { cls: "at-sec-link", text: "Toggle All", attr: { type: "button" } });

      const listEl = body.createDiv({ cls: "at-mig-list" });
      const chks = [];
      let syncUpgradeBtn = () => {};
      for (const c of this.candidates) {
        const row = listEl.createEl("label", { cls: "at-mig-row" });
        const cb = row.createEl("input", { type: "checkbox" });
        cb.checked = this.selected.has(c.path);
        cb.addEventListener("change", () => {
          if (cb.checked) this.selected.add(c.path);
          else this.selected.delete(c.path);
          selMeta.setText(`${this.selected.size} of ${this.candidates.length} selected`);
          syncUpgradeBtn();
        });
        chks.push([c.path, cb]);
        const infoDiv = row.createDiv({ cls: "at-mig-info" });
        infoDiv.createSpan({ cls: "at-mig-title", text: c.name });
        infoDiv.createSpan({ cls: "at-mig-path", text: c.path });
        row.createSpan({
          cls: "at-mig-badge",
          text: `${c.mode.toUpperCase()} · ${c.count} legacy block${c.count === 1 ? "" : "s"}`,
        });
      }
      selAllB.addEventListener("click", () => {
        const turnOn = this.selected.size < this.candidates.length;
        this.selected.clear();
        for (const [p, cb] of chks) {
          cb.checked = turnOn;
          if (turnOn) this.selected.add(p);
        }
        selMeta.setText(`${this.selected.size} of ${this.candidates.length} selected`);
        syncUpgradeBtn();
      });

      const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
      cancelB.addEventListener("click", () => this.close());
      const runB = foot.createEl("button", { cls: "mod-cta", text: `Upgrade ${this.selected.size} Notes → Native Atelier`, attr: { type: "button" } });
      syncUpgradeBtn = () => {
        runB.disabled = this.selected.size === 0 || this._running;
        runB.setText(
          this.selected.size > 0
            ? `Upgrade ${this.selected.size} Note${this.selected.size === 1 ? "" : "s"} → Native Atelier`
            : "Select Notes to Upgrade"
        );
      };
      syncUpgradeBtn();
      runB.addEventListener("click", async () => {
        if (this._running || this.selected.size === 0) return;
        this._running = true;
        runB.disabled = true;
        runB.setText("Upgrading…");
        const upgradedPaths = [];
        try {
          for (const c of this.candidates) {
            if (!this.selected.has(c.path)) continue;
            const orig = await this.app.vault.read(c.file);
            const res = CORE.migrateObsiBrainNoteMarkdown(orig, c.path);
            if (!res.changed) continue;
            const backupPath = `4-archives/obsibrain-backup/${c.path}`;
            const backupDir = backupPath.slice(0, backupPath.lastIndexOf("/"));
            await this.app.vault.adapter.mkdir(backupDir).catch(() => {});
            if (!(await this.app.vault.adapter.exists(backupPath))) {
              await this.app.vault.adapter.write(backupPath, orig).catch(() => {});
            }
            this.view?.plugin?.recordSelfWrite?.(c.path);
            await this.app.vault.modify(c.file, res.markdown);
            upgradedPaths.push(c.path);
          }
          this.close();
          if (upgradedPaths.length > 0) {
            await this.view?.plugin?.dispatchMutation?.({ paths: upgradedPaths, originView: this.view, force: true });
            new Notice(`Upgraded ${upgradedPaths.length} note${upgradedPaths.length === 1 ? "" : "s"} to Native Atelier (backup saved in 4-archives/obsibrain-backup/)`);
          }
        } finally {
          this._running = false;
        }
      });
    };

    legacyTabBtn.addEventListener("click", () => {
      if (this.activeTab === "legacy") return;
      this.activeTab = "legacy";
      renderActiveTab();
    });
    tagsTabBtn.addEventListener("click", () => {
      if (this.activeTab === "tags") return;
      this.activeTab = "tags";
      renderActiveTab();
    });

    renderActiveTab();
  }
}

/* ==========================================================================
   DIRECT EPUB / PDF BOOK UPLOAD & AUTO-ORGANIZE MODAL (+ Add Book)
   ========================================================================== */
class AtelierBookUploadModal extends Modal {
  constructor(app, view, allCategories = []) {
    super(app);
    this.view = view;
    this.allCategories = Array.from(
      new Set([
        "Strategy & Wealth",
        "Psychology & Mastery",
        "Philosophy & Consciousness",
        "Esoteric & Hermetics",
        "History & Culture",
        "Literature & Fiction",
        "Craft & Reference",
        ...(Array.isArray(allCategories) ? allCategories : []),
      ].filter(Boolean))
    );
    this.staged = [];
    this._saving = false;
  }

  onOpen() {
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-guided-modal");
    contentEl.addClass("at-book-upload-modal");

    const head = contentEl.createDiv({ cls: "at-ed-head" });
    const hLeft = head.createDiv({ cls: "at-ed-head-titles" });
    hLeft.createDiv({ cls: "at-modal-eyebrow", text: "LIBRARY · AUTO-ORGANIZE" });
    hLeft.createEl("h2", { cls: "at-ed-modal-title", text: "Add books to Atelier" });

    const form = contentEl.createDiv({ cls: "at-ed-form" });
    const dropZone = form.createDiv({ cls: "at-upload-dropzone" });
    const upIco = dropZone.createDiv({ cls: "at-upload-icon" });
    if (!mountModalIcon(upIco, "arrow-down", { size: 22, accent: true })) upIco.setText("↓");
    dropZone.createDiv({ cls: "at-upload-title", text: "Drop EPUB or PDF files here" });
    dropZone.createDiv({
      cls: "at-upload-sub",
      text: "Auto-extracts title, author & cover image, suggests a shelf, and creates a native Book Note",
    });
    const browseBtn = dropZone.createEl("button", { cls: "at-action-btn accent", text: "Choose Files…", attr: { type: "button" } });
    const fileInp = dropZone.createEl("input", {
      type: "file",
      attr: { accept: ".epub,.pdf,application/epub+zip,application/pdf", multiple: "multiple", style: "display:none;" },
    });
    browseBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      fileInp.click();
    });
    dropZone.addEventListener("click", () => fileInp.click());

    const listWrap = form.createDiv({ cls: "at-upload-staged" });
    const foot = contentEl.createDiv({ cls: "at-modal-foot at-ed-foot" });
    const openAfterRow = foot.createEl("label", { cls: "at-script-move-toggle", attr: { style: "margin-right:auto; color: var(--at-muted) !important;" } });
    const openAfterChk = openAfterRow.createEl("input", { type: "checkbox" });
    openAfterChk.checked = true;
    openAfterRow.createSpan({ text: "Open first book in Reading Room" });
    const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelB.addEventListener("click", () => this.close());
    const importB = foot.createEl("button", { cls: "mod-cta", text: "Import Books", attr: { type: "button" } });
    importB.disabled = true;

    const renderStaged = () => {
      listWrap.empty();
      importB.disabled = this.staged.length === 0 || this._saving;
      importB.setText(this.staged.length > 0 ? `Import ${this.staged.length} Book${this.staged.length === 1 ? "" : "s"}` : "Import Books");
      for (const item of this.staged) {
        const card = listWrap.createDiv({ cls: "at-upload-item" });
        const left = card.createDiv({ cls: "at-upload-item-meta" });
        const tInp = left.createEl("input", { cls: "at-ed-outcome-inp", type: "text", placeholder: "Book title" });
        tInp.value = item.title;
        tInp.addEventListener("input", () => {
          item.title = tInp.value;
        });
        const row2 = left.createDiv({ cls: "at-upload-item-row" });
        const aInp = row2.createEl("input", { type: "text", placeholder: "Author" });
        aInp.value = item.author;
        aInp.addEventListener("input", () => {
          item.author = aInp.value;
        });
        const cSel = row2.createEl("select");
        for (const c of this.allCategories) cSel.createEl("option", { value: c, text: c });
        cSel.value = item.category;
        cSel.addEventListener("change", () => {
          item.category = cSel.value;
        });
        const rmB = card.createEl("button", { cls: "at-mini-btn ghost at-ico-btn", attr: { type: "button", title: "Remove" } });
        if (!mountModalIcon(rmB, "close", { size: 12 })) rmB.setText("×");
        rmB.addEventListener("click", () => {
          this.staged = this.staged.filter((x) => x !== item);
          renderStaged();
        });
      }
    };

    const ingestFiles = async (fileList) => {
      for (const f of Array.from(fileList || [])) {
        const ext = (f.name.match(/\.(epub|pdf)$/i)?.[1] || "").toLowerCase();
        if (!ext) continue;
        const buf = await f.arrayBuffer();
        const baseName = f.name.replace(/\.(epub|pdf)$/i, "").replace(/[_-]+/g, " ").trim();
        let title = baseName;
        let author = "";
        let coverBytes = null;
        let coverExt = ".jpg";
        const openEpubFn =
          typeof EPUB_CORE?.openEpub === "function"
            ? EPUB_CORE.openEpub
            : typeof EPUB_CORE?.parseEpub === "function"
            ? EPUB_CORE.parseEpub
            : null;
        if (ext === "epub" && openEpubFn) {
          try {
            const parsed = await openEpubFn(buf);
            if (parsed?.title && parsed.title.trim()) title = parsed.title.trim();
            if (parsed?.author && parsed.author.trim()) author = parsed.author.trim();
            const covPath = parsed?.coverPath || "";
            if (covPath && typeof parsed.getResourceBytes === "function") {
              const rawCov = await parsed.getResourceBytes(covPath).catch(() => null);
              if (rawCov && rawCov.byteLength > 256) {
                coverBytes = rawCov;
                const ce = covPath.match(/\.(jpg|jpeg|png|webp|avif)$/i)?.[0];
                if (ce) coverExt = ce.toLowerCase();
              }
            }
          } catch (_) {}
        }
        const category = CORE.inferBookShelfCategory(title, author, this.allCategories);
        this.staged.push({ file: f, ext, buf, title, author, category, coverBytes, coverExt });
      }
      renderStaged();
    };

    fileInp.addEventListener("change", async () => {
      await ingestFiles(fileInp.files);
      fileInp.value = "";
    });
    dropZone.addEventListener("dragover", (e) => {
      e.preventDefault();
      dropZone.addClass("drag-over");
    });
    dropZone.addEventListener("dragleave", () => dropZone.removeClass("drag-over"));
    dropZone.addEventListener("drop", (e) => {
      e.preventDefault();
      dropZone.removeClass("drag-over");
      ingestFiles(e.dataTransfer?.files);
    });

    importB.addEventListener("click", async () => {
      if (this._saving || this.staged.length === 0) return;
      this._saving = true;
      importB.disabled = true;
      importB.setText("Importing & organizing…");
      try {
        const files = this.app.vault.getMarkdownFiles().map((f) => f.path);
        const vp = CORE.detectVaultPaths(files, this.view?.plugin?.settings?.vaultPaths);
        const epubDir = `${vp.booksDir}/epubs`;
        await this.app.vault.adapter.mkdir(epubDir).catch(() => {});
        await this.app.vault.adapter.mkdir("assets/book-covers").catch(() => {});
        await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});

        let cat = { url: "", home_url: "", mode: "local", categories: [], books: [] };
        if (await this.app.vault.adapter.exists(BOOKS_CATALOG_PATH)) {
          try {
            const parsed = JSON.parse(await this.app.vault.adapter.read(BOOKS_CATALOG_PATH));
            if (parsed && Array.isArray(parsed.books)) cat = parsed;
          } catch (_) {}
        }

        const addedBooks = [];
        for (const item of this.staged) {
          const cleanTitle = (item.title || "Untitled Book").trim();
          const slug = cleanTitle
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 48) + `-${Date.now().toString(36).slice(-4)}`;
          const relBookPath = `${epubDir}/${slug}.${item.ext}`;
          if (typeof this.app.vault.adapter.writeBinary === "function") {
            await this.app.vault.adapter.writeBinary(relBookPath, item.buf);
          }
          let coverPath = "";
          if (item.coverBytes && typeof this.app.vault.adapter.writeBinary === "function") {
            const relCov = `assets/book-covers/book-${slug}${item.coverExt}`;
            const covBuf = item.coverBytes.buffer
              ? item.coverBytes.buffer.slice(item.coverBytes.byteOffset, item.coverBytes.byteOffset + item.coverBytes.byteLength)
              : item.coverBytes;
            await this.app.vault.adapter.writeBinary(relCov, covBuf).catch(() => {});
            coverPath = relCov;
          }
          const bookMeta = {
            slug,
            id: slug,
            title: cleanTitle,
            author: (item.author || "").trim(),
            category: item.category || "Craft & Reference",
            format: item.ext.toUpperCase(),
            local_epub_path: relBookPath,
            cover_path: coverPath,
            downloaded: true,
            status: "reading",
            on_deck: true,
            progress: 0,
            last_opened: new Date().toISOString(),
          };
          const noteFile = await this.view?.plugin?.ensureSmartBookNote?.(bookMeta);
          if (noteFile) bookMeta.vault_note_path = noteFile.path;
          cat.books.unshift(bookMeta);
          addedBooks.push(bookMeta);
        }

        const counts = {};
        for (const b of cat.books) {
          const c = b.category || "Craft & Reference";
          counts[c] = (counts[c] || 0) + 1;
        }
        cat.categories = Object.entries(counts)
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .map(([name, count]) => ({ name, count }));
        this.view?.plugin?.recordSelfWrite?.(BOOKS_CATALOG_PATH);
        await this.app.vault.adapter.write(BOOKS_CATALOG_PATH, JSON.stringify(cat, null, 2));
        this.close();
        await this.view?.plugin?.dispatchMutation?.({ paths: [BOOKS_CATALOG_PATH], originView: this.view, force: true });
        new Notice(`Imported & organized ${addedBooks.length} book${addedBooks.length === 1 ? "" : "s"}!`);
        if (openAfterChk.checked && addedBooks[0]) {
          const firstBook = addedBooks[0];
          if (typeof this.view?.plugin?.openEpubBook === "function") {
            await this.view.plugin.openEpubBook(firstBook);
          } else if (firstBook.local_epub_path) {
            await this.app.workspace.openLinkText?.(firstBook.local_epub_path, "", true).catch(() => {});
          }
        }
      } finally {
        this._saving = false;
      }
    });
  }
}

/* ==========================================================================
   WAVE 19 — MODULAR HOMELAB SERVICE CONNECTOR MODAL (`HomelabConnectorModal`)
   Grouped 19-service picker -> minimal URL/auth fields -> live Test Connection
   with real latency dot & parsed stats preview before saving.
   ========================================================================== */
const AT_FALLBACK_CONNECTOR_CATALOG = [
  { type: "uptime-kuma", name: "Uptime Kuma", group: "Monitoring", icon: "activity", defaultPort: 3001, fields: [{ key: "slug", label: "Status Page Slug", type: "text", placeholder: "default" }] },
  { type: "beszel", name: "Beszel", group: "Infra", icon: "cpu", defaultPort: 8090, fields: [{ key: "apiKey", label: "Token (optional)", type: "password", placeholder: "PocketBase token" }] },
  { type: "netdata", name: "Netdata", group: "Infra", icon: "activity", defaultPort: 19999, fields: [{ key: "apiKey", label: "Bearer Token (optional)", type: "password", placeholder: "Optional token" }] },
  { type: "proxmox", name: "Proxmox VE", group: "Infra", icon: "server", defaultPort: 8006, fields: [{ key: "apiKey", label: "API Token (user@realm!id=secret)", type: "password", placeholder: "root@pam!atelier=uuid" }] },
  { type: "portainer", name: "Portainer", group: "Infra", icon: "layers", defaultPort: 9443, fields: [{ key: "apiKey", label: "Access Token", type: "password", placeholder: "ptr_..." }, { key: "envId", label: "Environment ID", type: "text", placeholder: "1" }] },
  { type: "truenas", name: "TrueNAS", group: "Infra", icon: "hard-drive", defaultPort: 443, fields: [{ key: "apiKey", label: "API Key", type: "password", placeholder: "Bearer key" }] },
  { type: "syncthing", name: "Syncthing", group: "Infra", icon: "sync", defaultPort: 8384, fields: [{ key: "apiKey", label: "API Key", type: "password", placeholder: "X-API-Key" }] },
  { type: "pihole", name: "Pi-hole", group: "Network", icon: "shield", defaultPort: 80, fields: [{ key: "apiKey", label: "App Password / API Token", type: "password", placeholder: "v6 password or v5 token" }] },
  { type: "adguard", name: "AdGuard Home", group: "Network", icon: "shield", defaultPort: 3000, fields: [{ key: "username", label: "Username", type: "text", placeholder: "admin" }, { key: "password", label: "Password", type: "password", placeholder: "Password" }] },
  { type: "tailscale", name: "Tailscale", group: "Network", icon: "globe", defaultPort: 443, fields: [{ key: "tailnet", label: "Tailnet", type: "text", placeholder: "- (default)" }, { key: "apiKey", label: "API Key", type: "password", placeholder: "tskey-api-..." }] },
  { type: "jellyfin", name: "Jellyfin", group: "Media", icon: "play", defaultPort: 8096, fields: [{ key: "apiKey", label: "API Key", type: "password", placeholder: "X-Emby-Token" }] },
  { type: "plex", name: "Plex", group: "Media", icon: "play", defaultPort: 32400, fields: [{ key: "apiKey", label: "X-Plex-Token", type: "password", placeholder: "Plex token" }] },
  { type: "immich", name: "Immich", group: "Media", icon: "image", defaultPort: 2283, fields: [{ key: "apiKey", label: "API Key", type: "password", placeholder: "Immich key" }] },
  { type: "audiobookshelf", name: "Audiobookshelf", group: "Media", icon: "audio", defaultPort: 13378, fields: [{ key: "apiKey", label: "API Token", type: "password", placeholder: "Bearer token" }] },
  { type: "homeassistant", name: "Home Assistant", group: "Home", icon: "home", defaultPort: 8123, fields: [{ key: "apiKey", label: "Long-Lived Token", type: "password", placeholder: "eyJ..." }] },
  { type: "sonarr", name: "Sonarr", group: "Downloads", icon: "arrow-down", defaultPort: 8989, fields: [{ key: "apiKey", label: "API Key", type: "password", placeholder: "Sonarr API key" }] },
  { type: "radarr", name: "Radarr", group: "Downloads", icon: "arrow-down", defaultPort: 7878, fields: [{ key: "apiKey", label: "API Key", type: "password", placeholder: "Radarr API key" }] },
  { type: "qbittorrent", name: "qBittorrent", group: "Downloads", icon: "arrow-down", defaultPort: 8080, fields: [{ key: "username", label: "Username (optional)", type: "text", placeholder: "admin" }, { key: "password", label: "Password (optional)", type: "password", placeholder: "Optional" }] },
  { type: "http-ping", name: "HTTP Ping / App", group: "Apps", icon: "globe", defaultPort: 80, fields: [] },
];

class HomelabConnectorModal extends Modal {
  constructor(app, plugin, viewOrOpts = null, opts = {}) {
    super(app);
    this.app = app;
    this.plugin = plugin;
    if (viewOrOpts && typeof viewOrOpts.render === "function") {
      this.view = viewOrOpts;
      this.opts = opts || {};
    } else {
      this.view = opts?.view || null;
      this.opts = (viewOrOpts && typeof viewOrOpts === "object" ? viewOrOpts : opts) || {};
    }
    this._catalog = this._getCatalogList();
    this._existing = this.opts.connector && this.opts.connector.id ? this.opts.connector : null;
    const prefill = this.opts.prefill || {};
    const initialType = this._existing?.type || prefill.type || "";
    const def = this._getDef(initialType);
    this._step = initialType ? "config" : "pick";
    this._pickerQuery = "";
    this._testing = false;
    this._testResult = null;
    this._draft = {
      id: this._existing?.id || "",
      type: initialType || "http-ping",
      name: this._existing?.name || prefill.name || def?.name || "",
      group: this._existing?.group || prefill.group || def?.group || "Apps",
      url: this._existing?.url || prefill.url || (initialType === "tailscale" ? "https://api.tailscale.com" : ""),
      href: this._existing?.href || prefill.href || "",
      enabled: this._existing ? this._existing.enabled !== false : true,
      pinnedToHome: Boolean(this._existing?.pinnedToHome ?? prefill.pinnedToHome),
      config: Object.assign({}, prefill.config || {}, this._existing?.config || {}),
    };
  }

  _getCatalogList() {
    const raw = typeof CORE !== "undefined" ? CORE.HOMELAB_CONNECTORS : null;
    if (Array.isArray(raw) && raw.length > 0) return raw;
    if (raw && typeof raw === "object") {
      const vals = Object.values(raw).filter((x) => x && x.type);
      if (vals.length > 0) return vals;
    }
    return AT_FALLBACK_CONNECTOR_CATALOG;
  }

  _getDef(type) {
    if (!type) return null;
    if (typeof CORE !== "undefined" && typeof CORE.getHomelabConnectorDef === "function") {
      const found = CORE.getHomelabConnectorDef(type);
      if (found) return found;
    }
    return this._catalog.find((c) => c.type === type) || null;
  }

  _selectType(type) {
    const def = this._getDef(type);
    const prevDef = this._getDef(this._draft.type);
    this._draft.type = type;
    if (!this._draft.name || (prevDef && this._draft.name === prevDef.name)) {
      this._draft.name = def?.name || type;
    }
    this._draft.group = def?.group || "Apps";
    if (!this._draft.url && type === "tailscale") {
      this._draft.url = "https://api.tailscale.com";
    }
    this._testResult = null;
    this._step = "config";
    this._render();
  }

  onOpen() {
    this.modalEl.addClass("atelier-modal", "at-modal-shell", "at-hl-conn-modal");
    this._render();
  }

  onClose() {
    this.contentEl.empty();
  }

  _render() {
    const { contentEl } = this;
    contentEl.empty();
    const isEdit = Boolean(this._existing);
    const def = this._getDef(this._draft.type) || this._catalog[this._catalog.length - 1];

    const head = contentEl.createDiv({ cls: "at-hl-conn-head" });
    const headLeft = head.createDiv({ cls: "at-hl-conn-head-left" });
    const icoWrap = headLeft.createSpan({ cls: "at-hl-conn-head-ico" });
    const safeIcon = (k, fb = "server") => (typeof AT_ICONS !== "undefined" && AT_ICONS[k] ? k : fb);
    mountAtIcon(icoWrap, safeIcon(this._step === "pick" ? "plug" : def?.icon, "server"), { size: 15, accent: true });
    headLeft.createEl("h3", {
      cls: "at-hl-conn-title",
      text: isEdit ? `Edit ${this._draft.name || def?.name || "Service"}` : this._step === "pick" ? "Add Service" : `Configure ${def?.name || "Service"}`,
    });
    if (!isEdit && this._step === "config") {
      const backBtn = head.createEl("button", {
        cls: "at-mini-btn ghost",
        text: "← All Services",
        attr: { type: "button", "data-action": "connector-back-picker" },
      });
      backBtn.addEventListener("click", () => {
        this._step = "pick";
        this._render();
      });
    }

    if (this._step === "pick") {
      this._renderPicker(contentEl, safeIcon);
      return;
    }
    this._renderConfig(contentEl, def, isEdit, safeIcon);
  }

  _renderPicker(contentEl, safeIcon) {
    const searchWrap = contentEl.createDiv({ cls: "at-hl-conn-search-wrap" });
    const searchInp = searchWrap.createEl("input", {
      cls: "at-hl-conn-search",
      type: "search",
      placeholder: "Filter services (Uptime Kuma, Jellyfin, Proxmox, HTTP…)",
      attr: { "data-field": "connector-search", "aria-label": "Filter service connectors" },
    });
    searchInp.value = this._pickerQuery;

    const groupsHost = contentEl.createDiv({ cls: "at-hl-conn-groups" });
    const renderGroups = () => {
      groupsHost.empty();
      const q = this._pickerQuery.trim().toLowerCase();
      const filtered = this._catalog.filter((c) => {
        if (!q) return true;
        return `${c.name} ${c.type} ${c.group}`.toLowerCase().includes(q);
      });
      if (filtered.length === 0) {
        groupsHost.createDiv({ cls: "at-hl-conn-empty", text: "No matching services." });
        return;
      }
      const order = ["Monitoring", "Infra", "Network", "Media", "Home", "Downloads", "Apps"];
      const byGroup = new Map();
      for (const c of filtered) {
        const g = c.group || "Apps";
        if (!byGroup.has(g)) byGroup.set(g, []);
        byGroup.get(g).push(c);
      }
      const sortedGroups = Array.from(byGroup.keys()).sort((a, b) => {
        const ia = order.indexOf(a);
        const ib = order.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
      });
      for (const grp of sortedGroups) {
        const sec = groupsHost.createDiv({ cls: "at-hl-conn-group" });
        sec.createDiv({ cls: "at-hl-conn-group-lbl", text: grp.toUpperCase() });
        const grid = sec.createDiv({ cls: "at-hl-conn-picker-grid" });
        for (const item of byGroup.get(grp)) {
          const btn = grid.createEl("button", {
            cls: "at-hl-conn-pick-card",
            attr: { type: "button", "data-connector-type": item.type },
          });
          const iSpan = btn.createSpan({ cls: "at-hl-conn-pick-ico" });
          mountAtIcon(iSpan, safeIcon(item.icon, "server"), { size: 14, accent: true });
          const copy = btn.createDiv({ cls: "at-hl-conn-pick-copy" });
          copy.createSpan({ cls: "at-hl-conn-pick-name", text: item.name });
          if (item.defaultPort && item.type !== "http-ping" && item.type !== "tailscale") {
            copy.createSpan({ cls: "at-hl-conn-pick-port", text: `:${item.defaultPort}` });
          }
          btn.addEventListener("click", () => this._selectType(item.type));
        }
      }
    };
    searchInp.addEventListener("input", () => {
      this._pickerQuery = searchInp.value;
      renderGroups();
    });
    renderGroups();
    setTimeout(() => searchInp.focus(), 20);
  }

  _renderConfig(contentEl, def, isEdit, safeIcon) {
    const body = contentEl.createDiv({ cls: "at-hl-conn-form" });

    const addField = (label, inputAttrs, val, onChange, opts = {}) => {
      const f = body.createDiv({ cls: "at-hl-conn-field" });
      f.createEl("label", { cls: "at-hl-conn-lbl", text: label });
      const wrap = f.createDiv({ cls: "at-hl-conn-inp-wrap" });
      const inp = wrap.createEl("input", {
        cls: "at-hl-conn-inp",
        attr: Object.assign({ type: "text" }, inputAttrs),
      });
      inp.value = val ?? "";
      inp.addEventListener("input", () => onChange(inp.value));
      if (opts.secret) {
        const revBtn = wrap.createEl("button", {
          cls: "at-hl-conn-reveal",
          attr: { type: "button", title: "Show / hide secret", "aria-label": `Toggle ${label} visibility` },
        });
        mountAtIcon(revBtn, safeIcon("eye", "sliders"), { size: 12.5 });
        revBtn.addEventListener("click", () => {
          inp.type = inp.type === "password" ? "text" : "password";
        });
      }
      return inp;
    };

    const rowTop = body.createDiv({ cls: "at-hl-conn-row2" });
    const nameF = rowTop.createDiv({ cls: "at-hl-conn-field" });
    nameF.createEl("label", { cls: "at-hl-conn-lbl", text: "Name" });
    const nameInp = nameF.createEl("input", {
      cls: "at-hl-conn-inp",
      attr: { type: "text", placeholder: def?.name || "Service", "data-field": "conn-name" },
    });
    nameInp.value = this._draft.name;
    nameInp.addEventListener("input", () => { this._draft.name = nameInp.value; });

    const grpF = rowTop.createDiv({ cls: "at-hl-conn-field" });
    grpF.createEl("label", { cls: "at-hl-conn-lbl", text: "Group" });
    const grpSel = grpF.createEl("select", { cls: "at-hl-conn-sel", attr: { "data-field": "conn-group" } });
    for (const g of ["Monitoring", "Infra", "Network", "Media", "Home", "Downloads", "Apps"]) {
      const o = grpSel.createEl("option", { value: g, text: g });
      if (this._draft.group === g) o.selected = true;
    }
    grpSel.addEventListener("change", () => { this._draft.group = grpSel.value; });

    const defaultPlaceholder =
      this._draft.type === "tailscale"
        ? "https://api.tailscale.com"
        : `http://server.example.com${def?.defaultPort && def.defaultPort !== 80 && def.defaultPort !== 443 ? `:${def.defaultPort}` : ""}`;
    const urlInp = addField(
      "URL",
      { type: "url", placeholder: defaultPlaceholder, "data-field": "conn-url" },
      this._draft.url,
      (v) => { this._draft.url = v; }
    );

    const fields = Array.isArray(def?.fields) ? def.fields : [];
    for (const fd of fields) {
      const key = String(fd.key || "");
      if (!key) continue;
      const isSecret = fd.type === "password" || /key|token|pass|secret/i.test(key);
      const curVal = this._draft.config[key] ?? fd.defaultValue ?? "";
      addField(
        fd.label || key,
        {
          type: isSecret ? "password" : fd.type || "text",
          placeholder: fd.placeholder || "",
          "data-field": `conn-cfg-${key}`,
          autocomplete: "off",
        },
        curVal,
        (v) => { this._draft.config[key] = v; },
        { secret: isSecret }
      );
    }

    addField(
      "Open Link (optional)",
      { type: "url", placeholder: "External dashboard URL (defaults to URL)", "data-field": "conn-href" },
      this._draft.href,
      (v) => { this._draft.href = v; }
    );

    // Compact toggle pills (Enabled · Pin to Home)
    const toggles = body.createDiv({ cls: "at-hl-conn-toggles" });
    const mkToggle = (label, checked, attrName, onChange) => {
      const lbl = toggles.createEl("label", { cls: "at-hl-conn-check" });
      const cb = lbl.createEl("input", { type: "checkbox", attr: { "data-field": attrName } });
      cb.checked = Boolean(checked);
      cb.addEventListener("change", () => onChange(cb.checked));
      lbl.createSpan({ text: label });
    };
    mkToggle("Enabled", this._draft.enabled, "conn-enabled", (v) => { this._draft.enabled = v; });
    mkToggle("Pin to Home Vitals", this._draft.pinnedToHome, "conn-pinned", (v) => { this._draft.pinnedToHome = v; });

    // Live Test Preview Box
    const previewHost = body.createDiv({ cls: "at-hl-conn-preview-host" });
    const renderPreview = () => {
      previewHost.empty();
      if (this._testing) {
        const box = previewHost.createDiv({ cls: "at-hl-test-preview is-loading" });
        box.createSpan({ cls: "at-hl-status-dot is-warn" });
        box.createSpan({ text: "Testing connection…" });
        return;
      }
      const res = this._testResult;
      if (!res) return;
      const st = String(res.status || "down");
      const box = previewHost.createDiv({
        cls: `at-hl-test-preview is-${st}`,
        attr: { "data-test-status": st },
      });
      const top = box.createDiv({ cls: "at-hl-test-top" });
      const left = top.createDiv({ cls: "at-hl-test-lead" });
      left.createSpan({ cls: `at-hl-status-dot is-${st}` });
      left.createSpan({
        cls: "at-hl-test-status",
        text: st === "ok" ? "Connected" : st === "degraded" ? "Degraded" : st === "auth" ? "Auth Required" : "Unreachable",
      });
      if (Number.isFinite(res.latencyMs)) {
        top.createSpan({ cls: "at-hl-latency-chip", text: `${Math.round(res.latencyMs)} ms` });
      }
      if (Array.isArray(res.stats) && res.stats.length > 0) {
        const stRow = box.createDiv({ cls: "at-hl-test-stats" });
        for (const item of res.stats.slice(0, 4)) {
          const pill = stRow.createDiv({ cls: "at-hl-stat-pill" });
          pill.createSpan({ cls: "at-hl-stat-lbl", text: item.label });
          pill.createSpan({ cls: `at-hl-stat-val${item.tone ? ` tone-${item.tone}` : ""}`, text: String(item.value ?? "—") });
        }
      }
      if (res.error) {
        box.createDiv({ cls: "at-hl-test-err", text: String(res.error) });
      }
    };
    renderPreview();

    const buildCandidate = () => {
      const cleanCfg = {};
      for (const [k, v] of Object.entries(this._draft.config || {})) {
        const sVal = typeof v === "string" ? v.trim() : v;
        if (sVal !== "" && sVal !== undefined && sVal !== null) cleanCfg[k] = sVal;
      }
      return {
        id: this._draft.id || `conn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        type: this._draft.type,
        name: String(this._draft.name || def?.name || "Service").trim(),
        group: this._draft.group || def?.group || "Apps",
        url: String(this._draft.url || "").trim().replace(/\/+$/, ""),
        href: String(this._draft.href || "").trim(),
        enabled: this._draft.enabled !== false,
        pinnedToHome: Boolean(this._draft.pinnedToHome),
        config: cleanCfg,
      };
    };

    const foot = contentEl.createDiv({ cls: "at-modal-foot at-hl-conn-foot" });
    if (isEdit) {
      let armed = false;
      const delBtn = foot.createEl("button", {
        cls: "at-sec-link at-link-danger",
        text: "Remove",
        attr: { type: "button", "data-action": "delete-connector", style: "margin-right:auto;" },
      });
      delBtn.addEventListener("click", async () => {
        if (!armed) {
          armed = true;
          delBtn.setText("Confirm Remove?");
          setTimeout(() => {
            armed = false;
            if (delBtn.isConnected) delBtn.setText("Remove");
          }, 3000);
          return;
        }
        const s = this.plugin?.settings;
        if (s) {
          s.homelabConnectors = (Array.isArray(s.homelabConnectors) ? s.homelabConnectors : []).filter((c) => c.id !== this._existing.id);
          if (s.homelabConnectorCache && typeof s.homelabConnectorCache === "object") {
            delete s.homelabConnectorCache[this._existing.id];
          }
          await this.plugin.saveSettings?.();
        }
        new Notice(`Removed ${this._existing.name || "service"}`);
        this.close();
        this.opts.onSaved?.(null, { deleted: true });
        this.view?.render?.({ preserveScroll: true });
      });
    }

    const testBtn = foot.createEl("button", {
      cls: "at-action-btn",
      attr: { type: "button", "data-action": "test-connector" },
    });
    setAtButtonContent(testBtn, safeIcon("activity", "sync"), "Test Connection", { size: 12.5 });
    testBtn.addEventListener("click", async () => {
      const cand = buildCandidate();
      if (!cand.url) {
        new Notice("Enter a service URL first.");
        urlInp.focus();
        return;
      }
      this._testing = true;
      testBtn.disabled = true;
      renderPreview();
      try {
        if (typeof this.plugin?.testHomelabConnector === "function") {
          this._testResult = await this.plugin.testHomelabConnector(cand);
        } else {
          this._testResult = { status: "down", latencyMs: 0, stats: [], alerts: [], error: "Connection tester unavailable" };
        }
      } catch (err) {
        const msg =
          typeof CORE?.scrubConnectorSecrets === "function"
            ? CORE.scrubConnectorSecrets(String(err?.message || err), cand)
            : String(err?.message || "Connection failed");
        this._testResult = { status: "down", latencyMs: 0, stats: [], alerts: [], error: msg };
      } finally {
        this._testing = false;
        if (testBtn.isConnected) testBtn.disabled = false;
        renderPreview();
      }
    });

    const saveBtn = foot.createEl("button", {
      cls: "at-action-btn accent",
      text: isEdit ? "Save Changes" : "Add Service",
      attr: { type: "button", "data-action": "save-connector" },
    });
    saveBtn.addEventListener("click", async () => {
      const cand = buildCandidate();
      if (!cand.url) {
        new Notice("Enter a valid service URL.");
        urlInp.focus();
        return;
      }
      const s = this.plugin?.settings;
      if (!s) return;
      if (!Array.isArray(s.homelabConnectors)) s.homelabConnectors = [];
      const idx = s.homelabConnectors.findIndex((c) => c.id === cand.id);
      if (idx >= 0) s.homelabConnectors[idx] = cand;
      else s.homelabConnectors.push(cand);

      if (this._testResult) {
        if (!s.homelabConnectorCache || typeof s.homelabConnectorCache !== "object") s.homelabConnectorCache = {};
        s.homelabConnectorCache[cand.id] = Object.assign({ fetchedAt: Date.now() }, this._testResult);
      }
      await this.plugin.saveSettings?.();
      this.plugin.playSound?.("create");
      this.close();
      this.opts.onSaved?.(cand, { created: idx < 0 });
      if (!this._testResult && cand.enabled && typeof this.plugin?.refreshHomelabConnectors === "function") {
        this.plugin.refreshHomelabConnectors(true).then(() => this.view?.render?.({ preserveScroll: true })).catch(() => {});
      }
      this.view?.render?.({ preserveScroll: true });
    });

    if (!this._draft.url) setTimeout(() => urlInp.focus(), 20);
    else setTimeout(() => nameInp.focus(), 20);
  }
}
