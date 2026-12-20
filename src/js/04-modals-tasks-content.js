function styleAtelierModal(modal, accentPresetKey = "copper") {
  if (!modal) return;
  const preset = ACCENT_PRESETS[accentPresetKey] || ACCENT_PRESETS.copper;
  const targets = [modal.modalEl, modal.contentEl].filter(Boolean);
  for (const el of targets) {
    el.addClass("atelier-modal");
    el.style.setProperty("--at-accent", preset.accent);
    el.style.setProperty("--at-accent-soft", preset.soft);
  }
}

function mountSvgMarkup(parent, svgMarkup) {
  if (!parent || !svgMarkup) return null;
  try {
    const raw = String(svgMarkup).trim();
    const markup = /<svg\b[^>]*\bxmlns=/.test(raw)
      ? raw
      : raw.replace(/<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"');
    const doc = new DOMParser().parseFromString(markup, "image/svg+xml");
    const svg = doc.documentElement;
    if (svg && svg.nodeName.toLowerCase() === "svg") {
      const imported = document.importNode(svg, true);
      parent.appendChild(imported);
      return imported;
    }
  } catch (_) {}
  return null;
}

function applyModalBtnIcon(btn, iconName, labelText = "", opts = {}) {
  if (!btn) return btn;
  if (typeof setAtButtonContent === "function") {
    return setAtButtonContent(btn, iconName, labelText, opts);
  }
  btn.setText(String(labelText || ""));
  return btn;
}

function mountModalIcon(parent, iconName, opts = {}) {
  if (!parent) return null;
  if (typeof mountAtIcon === "function") {
    return mountAtIcon(parent, iconName, opts);
  }
  return null;
}

function getAtModKey() {
  if (typeof AT_MOD !== "undefined" && AT_MOD) return AT_MOD;
  const isMac =
    typeof AT_IS_MAC !== "undefined"
      ? AT_IS_MAC
      : typeof navigator !== "undefined" && /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent || "");
  return isMac ? "⌘" : "Ctrl";
}

function getAtModPlus() {
  if (typeof AT_MOD_PLUS !== "undefined" && AT_MOD_PLUS) return AT_MOD_PLUS;
  return getAtModKey() === "⌘" ? "⌘" : "Ctrl+";
}

function getAtShiftEnter() {
  if (typeof AT_SHIFT_ENTER !== "undefined" && AT_SHIFT_ENTER) return AT_SHIFT_ENTER;
  return getAtModKey() === "⌘" ? "⇧↵" : "Shift+Enter";
}

/**
 * Reusable Obsidian-safe tag input with live slugified pill preview and
 * progressive auto-format hint (stays completely silent when input is empty).
 */
function mountAtelierTagInput(parent, opts = {}) {
  const lowercase = Boolean(opts.lowercase);
  const numericPrefix = typeof opts.numericPrefix === "string" ? opts.numericPrefix : "";
  const wrap = parent.createDiv({ cls: "at-tag-input-wrap" });
  wrap.style.display = "flex";
  wrap.style.flexDirection = "column";
  wrap.style.gap = "5px";

  let labelEl = null;
  if (opts.label) {
    labelEl = wrap.createEl("label", { text: opts.label });
  }
  const input = wrap.createEl("input", {
    type: "text",
    cls: opts.inputCls || "",
    placeholder: opts.placeholder || "everyday-carry, minimal-tech, sony-a7cii",
    attr: opts.ariaLabel ? { "aria-label": opts.ariaLabel } : {},
  });
  if (Array.isArray(opts.value)) {
    input.value = opts.value.join(", ");
  } else if (typeof opts.value === "string") {
    input.value = opts.value;
  }

  const previewRow = wrap.createDiv({ cls: "at-tag-preview-row" });
  previewRow.style.display = "none";
  previewRow.style.flexWrap = "wrap";
  previewRow.style.alignItems = "center";
  previewRow.style.gap = "5px";
  previewRow.style.marginTop = "2px";

  const parseRawTokens = (val) => {
    const trimmed = String(val || "").trim();
    if (!trimmed) return [];
    if (/[,;\r\n]/.test(trimmed)) return trimmed.split(/[,;\r\n]+/).map((x) => x.trim()).filter(Boolean);
    if ((trimmed.match(/#/g) || []).length > 1) return trimmed.split(/(?=#)/).map((x) => x.trim()).filter(Boolean);
    return [trimmed];
  };

  const getTags = () =>
    CORE.normalizeObsidianTags(input.value, {
      commaOnly: true,
      lowercase,
      numericPrefix,
    });

  const syncPreview = () => {
    const rawVal = input.value;
    const rawTokens = parseRawTokens(rawVal);
    const cleanTags = getTags();
    previewRow.empty();

    if (rawTokens.length === 0) {
      previewRow.style.display = "none";
      if (typeof opts.onChange === "function") opts.onChange(cleanTags, rawVal);
      return;
    }

    let autoFixedCount = 0;
    let droppedNumeric = 0;
    for (const rt of rawTokens) {
      const stripped = rt.replace(/^#+/, "").trim();
      if (!stripped) continue;
      if (!CORE.isValidObsidianTag(stripped)) {
        const sanitized = CORE.sanitizeObsidianTag(rt, { lowercase, numericPrefix });
        if (sanitized) autoFixedCount++;
        else if (/^[0-9/]+$/.test(stripped)) droppedNumeric++;
      } else if (rt.startsWith("#")) {
        autoFixedCount++;
      }
    }

    previewRow.style.display = "flex";
    for (const tg of cleanTags.slice(0, 14)) {
      const pill = previewRow.createSpan({ cls: "at-tag-preview-pill", text: `#${tg}` });
      pill.style.display = "inline-flex";
      pill.style.alignItems = "center";
      pill.style.padding = "2px 8px";
      pill.style.borderRadius = "999px";
      pill.style.fontSize = "11px";
      pill.style.lineHeight = "1.4";
      pill.style.background = "var(--at-accent-soft, rgba(217, 132, 78, 0.15))";
      pill.style.border = "1px solid color-mix(in srgb, var(--at-accent, #d9844e) 35%, transparent)";
      pill.style.color = "var(--at-ink, #f4f0e8)";
    }
    if (cleanTags.length > 14) {
      const more = previewRow.createSpan({ cls: "at-panel-meta", text: `+${cleanTags.length - 14} more` });
      more.style.fontSize = "11px";
    }

    if (autoFixedCount > 0 || droppedNumeric > 0) {
      const hintParts = [];
      if (autoFixedCount > 0) hintParts.push(`Auto-formatted ${autoFixedCount} tag${autoFixedCount === 1 ? "" : "s"} for Obsidian`);
      if (droppedNumeric > 0) hintParts.push("numeric-only skipped");
      const hint = previewRow.createSpan({ cls: "at-tag-preview-hint", text: hintParts.join(" · ") });
      hint.style.fontSize = "11px";
      hint.style.color = "var(--at-accent, #d9844e)";
      hint.style.marginLeft = "2px";
    }

    if (typeof opts.onChange === "function") opts.onChange(cleanTags, rawVal);
  };

  input.addEventListener("input", syncPreview);
  if (typeof opts.onEnter === "function") {
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        opts.onEnter();
      }
    });
  }
  syncPreview();

  return {
    wrap,
    labelEl,
    input,
    previewRow,
    getTags,
    syncPreview,
    setVisible: (visible) => {
      wrap.style.display = visible ? "flex" : "none";
    },
  };
}

class AtelierCaptureModal extends Modal {
  constructor(app, onSaved, opts = {}) {
    super(app);
    this.onSaved = onSaved;
    this.opts = opts || {};
  }

  onClose() {
    this.modalEl?.removeClass("at-qc-modal-shell");
    this.contentEl.empty();
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    styleAtelierModal(this, this.opts.accentPreset || "copper");
    contentEl.addClass("at-qc-modal");
    this.modalEl?.addClass("at-qc-modal-shell");

    const uid = `qc-${Math.random().toString(36).slice(2, 7)}`;
    const stageLabels = {
      idea: "Ideas",
      script: "Scripting",
      "ready-to-shoot": "Ready to Shoot",
      ongoing: "In Production",
    };
    const defaultStatus = CORE.CANONICAL_STAGES.includes(this.opts.defaultStatus) ? this.opts.defaultStatus : "idea";
    const studioView = this.opts.view || this.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view || null;
    const pluginSettings =
      this.opts.settings ||
      studioView?.plugin?.settings ||
      this.app?.plugins?.plugins?.["atelier-home"]?.settings ||
      {};
    const qcSpaceOn = (id) => {
      if (typeof CORE !== "undefined" && CORE) {
        if (typeof CORE.isSpaceEnabled === "function") {
          try {
            return Boolean(CORE.isSpaceEnabled(pluginSettings, id));
          } catch (_) {}
        }
        if (typeof CORE.canvasSpaceEnabled === "function") {
          try {
            return Boolean(CORE.canvasSpaceEnabled(pluginSettings, id));
          } catch (_) {}
        }
      }
      if (id === "calendar") return pluginSettings.showAgendaTab !== false;
      if (id === "studio") return pluginSettings.showContentTab !== false;
      if (id === "memos") return pluginSettings.showMemosTab !== false;
      if (id === "bookmarks") return Boolean(pluginSettings.showBookmarksTab);
      return true;
    };

    const taskDate = /^\d{4}-\d{2}-\d{2}$/.test(this.opts.defaultDate || "") ? this.opts.defaultDate : "";
    const activeKinds = [];
    if (qcSpaceOn("calendar")) {
      activeKinds.push(["task", "Task", "Task"]);
    }
    if (qcSpaceOn("studio")) {
      activeKinds.push(["idea", "Script", "Script"]);
    }
    if (qcSpaceOn("memos")) {
      activeKinds.push(["jot", "Jot", "Quick Jot"]);
    }
    if (qcSpaceOn("bookmarks")) {
      activeKinds.push(["bookmark", "Bookmark", "Save Bookmark"]);
    }
    if (activeKinds.length === 0) {
      activeKinds.push(["task", "Task", "Task"]);
    }

    // Hidden native <select> kept first in modal DOM for accessibility & E2E sync, driven by flush header tabs
    const kindSel = contentEl.createEl("select", {
      cls: "at-sr-sync-select",
      attr: { "aria-label": "Capture Type", tabindex: "-1" },
    });
    for (const [val, _lbl, optText] of activeKinds) {
      kindSel.createEl("option", { value: val, text: optText });
    }
    const requestedKind = this.opts.defaultKind === "script" ? "idea" : this.opts.defaultKind === "planify" ? "task" : this.opts.defaultKind;
    if (requestedKind && activeKinds.some(([v]) => v === requestedKind)) {
      kindSel.value = requestedKind;
    } else {
      kindSel.value = activeKinds[0][0];
    }

    // 1. Compact Pinned Header with Flush Hairline Mode Tabs (zero box-in-box segmented chrome)
    const head = contentEl.createDiv({ cls: "at-qc-head" });
    const segRow = head.createDiv({ cls: "at-capture-seg", attr: { role: "tablist", "aria-label": "Capture type" } });
    const kindBtns = [];
    for (const [val, lbl] of activeKinds) {
      const b = segRow.createEl("button", {
        cls: `at-capture-seg-btn${kindSel.value === val ? " active" : ""}`,
        text: lbl,
        attr: { type: "button", role: "tab", "aria-selected": kindSel.value === val ? "true" : "false" },
      });
      b.addEventListener("click", () => {
        if (kindSel.value === val) return;
        kindSel.value = val;
        kindSel.dispatchEvent(new Event("change"));
      });
      kindBtns.push([val, b]);
    }
    const stageBadge = head.createSpan({
      cls: "at-qc-stage-badge",
      text: this.opts.defaultStatus && stageLabels[defaultStatus] ? stageLabels[defaultStatus] : "",
    });
    stageBadge.hidden = !(this.opts.defaultStatus && stageLabels[defaultStatus]);

    // 2. Semantic Form Wrapping Scrollable Canvas Body + Pinned Footer
    const form = contentEl.createEl("form", {
      cls: "at-modal-form at-qc-form",
      attr: { novalidate: "", "aria-label": "Quick capture" },
    });
    const body = form.createDiv({ cls: "at-qc-body" });

    // Borderless Editorial Hero Title
    const titleWrap = body.createDiv({ cls: "at-qc-title-wrap" });
    const titleInput = titleWrap.createEl("input", {
      cls: "at-capture-hero-inp at-qc-title-inp",
      type: "text",
      placeholder: "Task title",
      attr: { id: `${uid}-title`, "aria-label": "Title", enterkeyhint: "done" },
    });
    if (this.opts.defaultTitle) titleInput.value = String(this.opts.defaultTitle);
    const nlpPreviewRow = titleWrap.createDiv({ cls: "at-qa-chips at-capture-nlp-chips" });
    nlpPreviewRow.style.display = "none";

    // Calm Single-Row Property & Progressive-Disclosure Strip
    const propBar = body.createDiv({ cls: "at-qc-prop-bar" });

    const listSel = propBar.createEl("select", {
      cls: "at-qc-chip-sel at-qc-list-sel",
      attr: { "aria-label": "Task List" },
    });
    const availLists = Array.isArray(this.opts.planifyLists) ? this.opts.planifyLists : [];
    listSel.createEl("option", { value: "", text: "Daily note" });
    for (const ln of new Set([...availLists, this.opts.defaultList].filter(Boolean))) {
      listSel.createEl("option", { value: ln, text: ln });
    }
    if (this.opts.defaultList) listSel.value = this.opts.defaultList;

    const metaSel = propBar.createEl("select", {
      cls: "at-qc-chip-sel at-qc-meta-sel",
      attr: { "aria-label": "Channel" },
    });

    const fmtSel = propBar.createEl("select", {
      cls: "at-qc-chip-sel at-qc-fmt-sel",
      attr: { "aria-label": "Format" },
    });
    fmtSel.createEl("option", { value: "longform", text: "Longform" });
    fmtSel.createEl("option", { value: "short", text: "Short" });
    let userPickedFmt = false;
    fmtSel.addEventListener("change", () => {
      userPickedFmt = true;
    });

    let rememberedChannel = this.opts.defaultChannel || "";
    let rememberedPriority = "low";

    const syncFormatForChannel = () => {
      if (kindSel.value !== "idea") return;
      rememberedChannel = metaSel.value;
      if (userPickedFmt) return;
      fmtSel.value = metaSel.value === "shorts" ? "short" : "longform";
    };

    const propSep = propBar.createSpan({ cls: "at-qc-prop-sep", attr: { "aria-hidden": "true" } });
    const details = propBar.createEl("button", {
      cls: "at-meta-pill at-qc-add-pill",
      text: "Details",
      attr: { type: "button", "aria-controls": uid + "-details" },
    });
    const sheet = body.createDiv({ cls: "at-qc-sheet", attr: { id: uid + "-details" } });
    let expanded = Boolean(this.opts.expandDetails || this.opts.defaultHook || this.opts.defaultAngle ||
      this.opts.defaultBeats || String(this.opts.defaultTags || "").trim());

    const mountBriefField = ({ key, label, icon, placeholder, initialValue, multiline = false }) => {
      const rowId = `${uid}-${key}`;
      const inputId = `${uid}-${key}-inp`;
      const row = sheet.createDiv({
        cls: `at-qc-row at-qc-brief-row${multiline ? " is-multiline" : ""}`,
        attr: { id: rowId, "data-qc-row": key },
      });
      const rowLbl = row.createEl("label", { cls: "at-qc-row-lbl", attr: { for: inputId } });
      if (typeof buildAtIconSvgMarkup === "function") {
        const icoWrap = rowLbl.createSpan({ cls: "at-qc-lbl-ico", attr: { "aria-hidden": "true" } });
        mountSvgMarkup(icoWrap, buildAtIconSvgMarkup(icon, { size: 12, accent: true }));
      }
      rowLbl.createSpan({ text: label });
      const fieldEl = multiline
        ? row.createEl("textarea", {
            cls: "at-qc-row-ta",
            attr: { id: inputId, rows: "3", placeholder },
          })
        : row.createEl("input", {
            cls: "at-qc-row-inp",
            type: "text",
            placeholder,
            attr: { id: inputId, enterkeyhint: "done" },
          });
      if (initialValue) fieldEl.value = String(initialValue);

      return fieldEl;
    };

    const hookInp = mountBriefField({
      key: "hook",
      label: "Hook",
      icon: "anchor",
      placeholder: "First 5 seconds — why keep watching?",
      initialValue: this.opts.defaultHook || "",
    });
    const angleInp = mountBriefField({
      key: "angle",
      label: "Angle",
      icon: "compass",
      placeholder: "What should viewers feel, learn, or do?",
      initialValue: this.opts.defaultAngle || "",
    });
    const beatsTa = mountBriefField({
      key: "beats",
      label: "Beats",
      icon: "list-ordered",
      placeholder: "Setup & tension\nKey demonstration\nTakeaway & CTA",
      initialValue: this.opts.defaultBeats || "",
      multiline: true,
    });

    // Flat Borderless Inline Tags Row (aligned on the exact same sheet axis; zero box-in-box)
    const tagsRow = sheet.createDiv({ cls: "at-qc-row at-qc-tags-row" });
    const tagsInputId = `${uid}-tags`;
    tagsRow.createEl("label", { cls: "at-qc-row-lbl", text: "Tags", attr: { for: tagsInputId } });
    const tagsHost = tagsRow.createDiv({ cls: "at-qc-tags-host" });
    const tagsCtrl = mountAtelierTagInput(tagsHost, {
      placeholder: "Add tags, comma-separated…",
      value: this.opts.defaultTags || "",
      inputCls: "at-qc-row-inp at-qc-tags-inp",
      ariaLabel: "Script Tags",
      onEnter: () => handleSave(),
    });
    tagsCtrl.input.id = tagsInputId;
    tagsCtrl.input.setAttribute("enterkeyhint", "done");

    const syncDetails = () => {
      const filled = [hookInp, angleInp, beatsTa, tagsCtrl.input].filter(el => el.value.trim()).length;
      details.setText(!expanded && filled ? "Details · " + filled : "Details");
      details.toggleClass("has-val", filled > 0);
      details.toggleClass("is-open", expanded);
      details.setAttribute("aria-expanded", String(expanded));
      sheet.hidden = kindSel.value !== "idea" || !expanded;
    };
    details.addEventListener("click", () => {
      expanded = !expanded;
      syncDetails();
      if (expanded) hookInp.focus();
    });

    // 4. Compact Pinned Footer
    const foot = form.createDiv({ cls: "at-top-actions at-modal-foot split at-qc-foot" });
    const openWrap = foot.createEl("label", { cls: "at-qc-open-toggle" });
    const openChk = openWrap.createEl("input", { type: "checkbox" });
    openChk.checked = true;
    openWrap.createSpan({ text: "Open after creating" });

    const footRight = foot.createDiv({ cls: "at-top-actions at-qc-foot-right" });
    const cancelBtn = footRight.createEl("button", {
      cls: "at-action-btn at-qc-cancel-btn",
      text: "Cancel",
      attr: { type: "button" },
    });
    cancelBtn.addEventListener("click", () => this.close());
    const submit = footRight.createEl("button", {
      cls: "mod-cta at-qc-save-btn",
      text: "Create Script",
      attr: { type: "submit" },
    });

    const configuredChannels =
      typeof CORE.getConfiguredChannels === "function"
        ? CORE.getConfiguredChannels(this.opts.channels || pluginSettings)
        : Array.isArray(this.opts.channels) && this.opts.channels.length > 0
        ? this.opts.channels
        : Array.isArray(pluginSettings?.channels) && pluginSettings.channels.length > 0
        ? pluginSettings.channels
        : DEFAULT_CHANNELS;
    const resolveCaptureVaultPaths = () => {
      if (this.opts.vaultPaths?.dailyDir) return this.opts.vaultPaths;
      if (studioView?._cachedData?.vp?.dailyDir) return studioView._cachedData.vp;
      if (studioView?._cachedData?.vaultPaths?.dailyDir) return studioView._cachedData.vaultPaths;
      if (typeof CORE.getVaultPaths === "function") return CORE.getVaultPaths(this.app, pluginSettings);
      const mdPaths = (this.app.vault.getMarkdownFiles?.() || []).map((f) => f.path);
      return CORE.detectVaultPaths(mdPaths, pluginSettings?.vaultPaths);
    };

    const syncNlpPreview = () => {
      nlpPreviewRow.empty();
      if (kindSel.value !== "task" && kindSel.value !== "planify") {
        nlpPreviewRow.style.display = "none";
        return;
      }
      const rawV = titleInput.value.trim();
      if (typeof CORE.parseQuickAddTask !== "function") {
        nlpPreviewRow.style.display = "none";
        return;
      }
      const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
      const parsed = CORE.parseQuickAddTask(rawV, todayIso, availLists);
      const tokens = [...(parsed.tokens || [])];
      if (taskDate && !parsed.due) tokens.unshift({ kind: "date", label: taskDate });
      if (!tokens.length) {
        nlpPreviewRow.style.display = "none";
        return;
      }
      nlpPreviewRow.style.display = "flex";
      for (const tok of tokens) {
        nlpPreviewRow.createSpan({
          cls: `at-qa-chip is-${tok.kind}`,
          text: tok.label,
        });
      }
    };
    titleInput.addEventListener("input", syncNlpPreview);

    const syncOptions = () => {
      metaSel.empty();
      for (const [val, b] of kindBtns) {
        const isAct = kindSel.value === val;
        b.toggleClass("active", isAct);
        b.setAttribute("aria-selected", isAct ? "true" : "false");
      }
      const mode = kindSel.value;
      const isIdea = mode === "idea";
      const isTask = mode === "task" || mode === "planify";
      const isJot = mode === "jot";
      const isBookmark = mode === "bookmark";
      const showList = isTask && Boolean(this.opts.defaultList);

      stageBadge.hidden = !(isIdea && this.opts.defaultStatus && stageLabels[defaultStatus]);
      titleInput.placeholder = isIdea
        ? "Working title…"
        : isJot
        ? "What’s on your mind?"
        : isBookmark
        ? "Paste a link…"
        : "e.g. Call Sam tomorrow at 2pm";
      titleInput.setAttribute("aria-label", isIdea ? "Script title" : isJot ? "Jot" : isBookmark ? "Bookmark URL" : "Task title");
      listSel.setAttribute("aria-label", "Task List");
      metaSel.setAttribute("aria-label", isIdea ? "Channel" : "Priority");

      propBar.hidden = isJot || isBookmark;
      metaSel.hidden = !(isTask || isIdea);
      listSel.hidden = !showList;
      fmtSel.hidden = !isIdea;
      propSep.hidden = !isIdea;
      details.hidden = !isIdea;
      syncDetails();
      tagsCtrl.setVisible(isIdea);
      openWrap.hidden = !isIdea;
      submit.setText(isIdea ? "Create Script" : isJot ? "Save Jot" : isBookmark ? "Save Bookmark" : "Add Task");

      if (isTask) {
        metaSel.createEl("option", { value: "low", text: "Low priority" });
        metaSel.createEl("option", { value: "medium", text: "Normal priority" });
        metaSel.createEl("option", { value: "high", text: "High priority" });
        metaSel.createEl("option", { value: "urgent", text: "Urgent priority" });
        metaSel.value = ["low", "medium", "high", "urgent"].includes(rememberedPriority) ? rememberedPriority : "low";
      } else if (isIdea) {
        for (const ch of configuredChannels) {
          metaSel.createEl("option", { value: ch.id, text: ch.name });
        }
        if (rememberedChannel && configuredChannels.some((c) => c.id === rememberedChannel)) {
          metaSel.value = rememberedChannel;
        } else if (configuredChannels.length > 0) {
          metaSel.value = configuredChannels[0].id;
          rememberedChannel = metaSel.value;
        }
        if (this.opts.defaultFormat && (this.opts.defaultFormat === "longform" || this.opts.defaultFormat === "short") && !userPickedFmt) {
          fmtSel.value = this.opts.defaultFormat;
        } else {
          syncFormatForChannel();
        }
      }
      syncNlpPreview();
    };
    syncOptions();
    kindSel.addEventListener("change", syncOptions);
    metaSel.addEventListener("change", () => {
      if (kindSel.value === "idea") syncFormatForChannel();
      else rememberedPriority = metaSel.value || "low";
    });

    let saving = false;
    const handleSave = async () => {
      if (saving) return;
      const val = titleInput.value.trim();
      if (!val) {
        new Notice(kindSel.value === "jot" ? "Write a jot first." : kindSel.value === "bookmark" ? "Paste a link first." : "Enter a title first.");
        titleInput.focus();
        return;
      }
      saving = true;
      submit.disabled = true;
      try {
        const today = window.moment().format("YYYY-MM-DD");
        const df = pluginSettings?.dateFormat || "MMM D";
        const vp = resolveCaptureVaultPaths();
        let writtenPath = "";
        let fmPatch = null;
        let savedTitle = val;
        let scriptFileToOpen = null;
        let scriptNoticeMsg = "";
        let shouldAutoOpenScript = false;
        if (kindSel.value === "task" || kindSel.value === "planify") {
          const parsed =
            typeof CORE.parseQuickAddTask === "function"
              ? CORE.parseQuickAddTask(val, today, availLists)
              : CORE.parseQuickTaskInput(val, today);
          const title = parsed.text || val;
          savedTitle = title;
          const pri = parsed.priority || (metaSel.value !== "low" ? metaSel.value : "");
          const chosenList = parsed.list || listSel.value.trim();
          const finalDue = parsed.due || taskDate || (chosenList ? "" : today);
          const priTag = pri ? ` [priority::${pri}]` : "";
          const timeTag = parsed.startTime ? (parsed.endTime ? ` [time::${parsed.startTime}-${parsed.endTime}]` : ` [time::${parsed.startTime}]`) : "";
          const repTag = parsed.repeat ? ` [repeat::${parsed.repeat}]` : "";
          const hashTags = Array.isArray(parsed.tags) && parsed.tags.length > 0 ? ` ${parsed.tags.map((tg) => `#${tg}`).join(" ")}` : "";
          const useNativeListFile = Boolean(chosenList);

          if (useNativeListFile) {
            const targetList = chosenList || "Inbox";
            const nativeDir =
              String(pluginSettings?.nativeTasksPath || "0-planning/Tasks")
                .trim()
                .replace(/^\/+|\/+$/g, "") || "0-planning/Tasks";
            const safeListFile =
              typeof CORE.sanitizeTaskListFileName === "function"
                ? CORE.sanitizeTaskListFileName(targetList)
                : targetList.replace(/[\\/:*?"<>|]/g, " ").trim() || "Inbox";
            const existingPath = studioView?._cachedData?.nativeListPaths?.[targetList] || "";
            const listPath = existingPath || `${nativeDir}/${safeListFile}.md`;
            writtenPath = listPath;
            this.opts.recordSelfWrite?.(listPath);
            let file = this.app.vault.getAbstractFileByPath(listPath);
            if (!file) {
              await this.app.vault.adapter.mkdir(nativeDir).catch(() => {});
              file = await this.app.vault.create(
                listPath,
                `---\ncssclasses:\n  - atelier-note\ntype: task-list\nlist: ${JSON.stringify(targetList)}\n---\n\n# ${targetList}\n\n`
              );
            }
            const taskLine =
              typeof CORE.buildNativeTaskLine === "function"
                ? CORE.buildNativeTaskLine({
                    text: title,
                    list: targetList,
                    due: finalDue,
                    startTime: parsed.startTime,
                    endTime: parsed.endTime,
                    repeat: parsed.repeat,
                    priority: pri,
                    tags: parsed.tags || [],
                  })
                : `- [ ] ${title} [list::${targetList}]${priTag}${finalDue ? ` [due::${finalDue}]` : ""}${timeTag}${repTag}${hashTags}`;
            await this.app.vault.process(file, (data) =>
              typeof CORE.insertTaskIntoNativeMarkdown === "function"
                ? CORE.insertTaskIntoNativeMarkdown(data, taskLine, parsed.section || "")
                : `${data.endsWith("\n") || !data ? "" : "\n"}${taskLine}\n`
            );
            new Notice(parsed.section ? `Added to ${targetList} / ${parsed.section}.` : `Added to ${targetList}.`);
          } else {
            const dailyDir = vp.dailyDir || "0-planning/1-daily";
            const targetDue = finalDue || today;
            const dailyPath = `${dailyDir}/${targetDue}.md`;
            writtenPath = dailyPath;
            this.opts.recordSelfWrite?.(dailyPath);
            let file = this.app.vault.getAbstractFileByPath(dailyPath);
            if (!file) {
              await this.app.vault.adapter.mkdir(dailyDir).catch(() => {});
              const initialMd =
                typeof CORE.buildDailyNoteMarkdown === "function"
                  ? CORE.buildDailyNoteMarkdown(targetDue, { vp, skipPlaceholderTask: true })
                  : `---\ncreated: '[[${targetDue}]]'\n---\n\n`;
              file = await this.app.vault.create(dailyPath, initialMd);
            }
            const taskLine = `- [ ] ${title}${priTag} [due::${targetDue}]${timeTag}${repTag}${hashTags} [created::${today}]`;
            await this.app.vault.process(file, (data) =>
              typeof CORE.insertTaskIntoDailyMarkdown === "function"
                ? CORE.insertTaskIntoDailyMarkdown(data, taskLine)
                : `${data}${data.endsWith("\n") || data.length === 0 ? "" : "\n"}${taskLine}\n`
            );
            new Notice(`Task added to ${CORE.formatDateDisplay(targetDue, df, today)}`);
          }
        } else if (kindSel.value === "jot") {
          if (studioView && typeof studioView.createNativeMemo === "function") {
            await studioView.createNativeMemo(val, {});
          } else {
            const memosDir =
              String(pluginSettings?.nativeMemosPath || "0-planning/Memos")
                .trim()
                .replace(/^\/+|\/+$/g, "") || "0-planning/Memos";
            const monthKey = today.slice(0, 7);
            const memoPath = `${memosDir}/${monthKey}.md`;
            writtenPath = memoPath;
            this.opts.recordSelfWrite?.(memoPath);
            await this.app.vault.adapter.mkdir(memosDir).catch(() => {});
            let mf = this.app.vault.getAbstractFileByPath(memoPath);
            const timeStr = window.moment ? window.moment().format("HH:mm") : "12:00";
            const entry = `- **${today} ${timeStr}** ${val}`;
            if (!mf) {
              mf = await this.app.vault.create(
                memoPath,
                `---\ntype: atelier-memos\nmonth: ${monthKey}\n---\n\n# Jots · ${monthKey}\n\n${entry}\n`
              );
            } else {
              await this.app.vault.process(mf, (d) => `${d.endsWith("\n") || !d ? "" : "\n"}${entry}\n`);
            }
            new Notice("Jot saved.");
          }
        } else if (kindSel.value === "bookmark") {
          if (studioView && typeof studioView.quickSaveBookmark === "function") {
            const res = await studioView.quickSaveBookmark(val);
            if (!res) return;
          } else {
            const bmDir =
              String(pluginSettings?.nativeBookmarksPath || "3-resources/Bookmarks")
                .trim()
                .replace(/^\/+|\/+$/g, "") || "3-resources/Bookmarks";
            const bmPath = `${bmDir}/Atelier-Bookmarks.md`;
            writtenPath = bmPath;
            this.opts.recordSelfWrite?.(bmPath);
            await this.app.vault.adapter.mkdir(bmDir).catch(() => {});
            let bf = this.app.vault.getAbstractFileByPath(bmPath);
            const line = `- [${val}](${val}) [created::${today}]`;
            if (!bf) {
              bf = await this.app.vault.create(
                bmPath,
                `---\ntype: atelier-bookmarks\n---\n\n# Bookmarks\n\n${line}\n`
              );
            } else {
              await this.app.vault.process(bf, (d) => `${d.endsWith("\n") || !d ? "" : "\n"}${line}\n`);
            }
            new Notice("Bookmark saved.");
          }
        } else {
          const cleanName = val.replace(/[\\/:*?"<>|]/g, "").trim() || "Untitled Script";
          const defaultCh =
            typeof CORE.getDefaultChannelId === "function"
              ? CORE.getDefaultChannelId(configuredChannels)
              : configuredChannels[0]?.id || "main";
          const chosenChannel = metaSel.value || defaultCh;
          const chosenFormat = fmtSel.value || (chosenChannel === "shorts" ? "short" : "longform");
          const folder = CORE.resolveCanonicalScriptFolder(chosenChannel, chosenFormat, {
            channels: configuredChannels,
            vp,
          });
          await this.app.vault.adapter.mkdir(folder).catch(() => {});
          const notePath = `${folder}/${cleanName}.md`;
          writtenPath = notePath;
          const cleanTags = tagsCtrl.getTags();
          const content = CORE.buildScriptNoteMarkdown({
            title: val,
            channel: chosenChannel,
            format: chosenFormat,
            status: defaultStatus,
            hook: hookInp.value.trim(),
            angle: angleInp.value.trim(),
            beats: beatsTa.value,
            tags: cleanTags,
            today,
          });
          let targetFile = this.app.vault.getAbstractFileByPath(notePath);
          if (!targetFile) {
            this.opts.recordSelfWrite?.(notePath);
            targetFile = await this.app.vault.create(notePath, content);
            fmPatch = {
              channel: chosenChannel,
              status: defaultStatus,
              format: chosenFormat,
              due: "",
              storyboard: "",
              pinned: false,
              ...(cleanTags.length > 0 ? { tags: cleanTags } : {}),
              created: today,
            };
            scriptNoticeMsg = openChk.checked
              ? `Created & opened script: ${cleanName}`
              : `Script created → ${folder.split("/").pop()}/${cleanName}`;
          } else {
            scriptNoticeMsg = openChk.checked
              ? `Opening existing script: ${cleanName}`
              : `Script already exists → ${folder.split("/").pop()}/${cleanName}`;
          }
          scriptFileToOpen = targetFile;
          shouldAutoOpenScript = Boolean(openChk.checked);
        }
        this.close();
        if (this.onSaved) await this.onSaved(writtenPath, { fmPatch, title: savedTitle });
        if (scriptFileToOpen) {
          if (shouldAutoOpenScript) {
            try {
              await this.app.workspace.getLeaf("tab").openFile(scriptFileToOpen);
            } catch (_) {
              await this.app.workspace.openLinkText?.(scriptFileToOpen.path, "", true).catch(() => {});
            }
            new Notice(scriptNoticeMsg);
          } else {
            const notice = new Notice(scriptNoticeMsg, 7000);
            if (notice?.messageEl) {
              const row = document.createElement("div");
              row.style.marginTop = "6px";
              const openBtn = document.createElement("button");
              openBtn.type = "button";
              openBtn.className = "at-mini-btn accent";
              applyModalBtnIcon(openBtn, "arrow-up-right", "Open Script", { iconPos: "right", size: 11.5 });
              openBtn.addEventListener("click", (ev) => {
                ev.stopPropagation();
                this.app.workspace.getLeaf("tab").openFile(scriptFileToOpen).catch(() => {
                  this.app.workspace.openLinkText?.(scriptFileToOpen.path, "", true);
                });
                notice.hide?.();
              });
              row.appendChild(openBtn);
              notice.messageEl.appendChild(row);
            }
          }
        }
      } finally {
        saving = false;
        submit.disabled = false;
      }
    };

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      handleSave();
    });
    for (const inp of [titleInput, hookInp, angleInp]) {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter" && !e.isComposing) {
          e.preventDefault();
          handleSave();
        }
      });
    }
    form.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        handleSave();
      }
    });
    setTimeout(() => titleInput.focus(), 40);
  }
}

class AtelierTaskModal extends Modal {
  constructor(app, view, task) {
    super(app);
    this.view = view;
    this.task = task;
    this._cleanups = [];
  }

  onClose() {
    for (const fn of this._cleanups || []) {
      try {
        fn();
      } catch (_) {}
    }
    this._cleanups = [];
    this.modalEl?.removeClass("at-task-modal-shell");
    this.contentEl.empty();
  }

  onOpen() {
    const { contentEl } = this;
    const t = this.task;
    this._cleanups = [];
    contentEl.empty();
    contentEl.addClass("at-task-modal");
    this.modalEl?.addClass("at-task-modal-shell");
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");

    let chosenList = t.listName || "";
    const isListTask = Boolean(t.isPlanify || t.isNativeTask);
    const resolveContextLabel = () => (isListTask ? (chosenList || "Inbox") : (t.source || "Task"));
    const resolveProjectDotColor = (overrideColor) =>
      overrideColor ||
      (chosenList && typeof this.view?._getProjectColor === "function"
        ? this.view._getProjectColor(chosenList)
        : "var(--at-accent, #d9844e)");

    // 1. Compact Pinned Header (zero jargon, zero duplicate banner heading)
    const head = contentEl.createDiv({ cls: "at-tm-head" });
    const headLeft = head.createDiv({ cls: "at-tm-head-left" });
    const headDot = headLeft.createSpan({ cls: "at-tm-proj-dot", attr: { "aria-hidden": "true" } });
    const headContextEl = headLeft.createSpan({
      cls: "at-modal-title at-tm-context-label",
      text: resolveContextLabel(),
    });
    const headRight = head.createDiv({ cls: "at-tm-head-right" });
    const srcBtn = headRight.createEl("button", { cls: "at-sec-link at-tm-source-link", attr: { type: "button" } });
    applyModalBtnIcon(srcBtn, "arrow-up-right", "Source Note", { iconPos: "right", size: 12 });
    srcBtn.addEventListener("click", () => {
      this.close();
      this.view.openPath(t.path, true);
    });

    // 2. Cleanly Scrollable Body
    const form = contentEl.createDiv({ cls: "at-modal-form at-ed-form at-tm-body" });
    const titleWrap = form.createDiv({ cls: "at-tm-title-wrap" });
    const titleInp = titleWrap.createEl("input", {
      cls: "at-tm-title-inp",
      type: "text",
      placeholder: "Task title…",
      attr: { "aria-label": "Task title" },
    });
    titleInp.value = t.text;

    const today = window.moment().format("YYYY-MM-DD");
    const tomorrow = window.moment().add(1, "days").format("YYYY-MM-DD");
    const nextWeek = window.moment().add(7, "days").format("YYYY-MM-DD");
    const tf = this.view?.plugin?.settings?.timeFormat || "12h";
    const df = this.view?.plugin?.settings?.dateFormat || "MMM D";
    const weekStartsOn = this.view?.plugin?.settings?.weekStartsOn || "sunday";

    // Aligned 2-Column Schedule & Project Grid + Whisper Quick-Date Strip
    const ctxBlock = form.createDiv({ cls: "at-ed-task-context at-tm-context" });
    const ctxRow = ctxBlock.createDiv({ cls: "at-ed-context-row cols-2 at-tm-context-row" });
    const dueField = ctxRow.createDiv({ cls: "at-ed-field" });
    const locField = ctxRow.createDiv({ cls: "at-ed-field" });
    const quickSchedRow = ctxBlock.createDiv({ cls: "at-ed-quick-sched at-tm-quick-sched" });
    const calDrawerHost = ctxBlock.createDiv({ cls: "at-ed-cal-host" });

    // Calm Single-Row Property Strip (Time Block collapsed until clicked; active time still shows on chip)
    const pillBar = form.createDiv({ cls: "at-meta-pillbar at-ed-optional-bar at-tm-prop-bar" });
    const trayHost = form.createDiv({ cls: "at-meta-tray-host at-tm-tray-host" });
    const trays = new Map();
    const pillBtns = new Map();
    let activeTray = "";
    let dateCtrl = null;
    const syncTrayOpen = () => {
      trayHost.style.display = activeTray ? "flex" : "none";
      for (const [k, el] of trays.entries()) el.style.display = k === activeTray ? "flex" : "none";
      for (const [k, b] of pillBtns.entries()) b.toggleClass("is-open", k === activeTray);
    };
    const mkTaskPill = (key, iconName, lbl, opts = {}) => {
      let b = null;
      if (!opts.trayOnly) {
        b = pillBar.createEl("button", { cls: "at-meta-pill", attr: { type: "button" } });
        applyModalBtnIcon(b, iconName, lbl, { size: 12 });
        b.addEventListener("click", () => {
          activeTray = activeTray === key ? "" : key;
          if (activeTray && dateCtrl?.isOpen?.()) dateCtrl.setOpen(false);
          syncTrayOpen();
        });
        pillBtns.set(key, b);
      }
      const tray = trayHost.createDiv({ cls: `at-meta-tray${opts.trayCls ? ` ${opts.trayCls}` : ""}`, attr: { style: "display:none;" } });
      trays.set(key, tray);
      return { btn: b, tray };
    };

    // 1. Aligned Due Date trigger + Quiet Quick-Date chips + expandable Mini Calendar
    const dueChips = [];
    let dueInp = null;
    const syncDueChips = () => {
      const cur = dueInp?.value || "";
      dueChips.forEach((b) => b.toggleClass("active", b.dataset.dueVal === cur));
    };
    if (typeof buildAtelierDateControl === "function") {
      dateCtrl = buildAtelierDateControl(dueField, calDrawerHost, {
        label: "Due",
        placeholder: "No date",
        value: t.due || "",
        fieldKey: "due",
        dateFormat: df,
        todayIso: today,
        weekStartsOn,
        hideDrawerChips: true,
        onOpenChange: (opened) => {
          if (opened && activeTray) {
            activeTray = "";
            syncTrayOpen();
          }
        },
        onChange: () => syncDueChips(),
      });
      dueInp = dateCtrl.input;
    } else {
      dueField.createEl("label", { text: "Due" });
      dueInp = dueField.createEl("input", { type: "date" });
      dueInp.value = t.due || "";
      dueInp.addEventListener("change", syncDueChips);
      dueInp.addEventListener("input", syncDueChips);
    }
    for (const [lbl, val] of [["Today", today], ["Tomorrow", tomorrow], ["Next Week", nextWeek], ["No Date", ""]]) {
      const b = quickSchedRow.createEl("button", { cls: "at-quick-chip", text: lbl, attr: { type: "button" } });
      b.dataset.dueVal = val;
      b.addEventListener("click", (e) => {
        e.preventDefault();
        if (dateCtrl?.setValue) dateCtrl.setValue(val);
        else {
          dueInp.value = val;
          syncDueChips();
        }
      });
      dueChips.push(b);
    }
    syncDueChips();

    // 2. Aligned Project / Location <select>
    const curLocValue = isListTask ? `list:${chosenList}` : `file:${t.path}`;
    let chosenLocValue = curLocValue;
    locField.createEl("label", { text: "Project" });
    const locSel = locField.createEl("select", { attr: { "data-field": "location", "aria-label": "Project / Location" } });
    const vp =
      this.view._cachedData?.vp ||
      this.view._cachedData?.vaultPaths ||
      (typeof CORE.getVaultPaths === "function"
        ? CORE.getVaultPaths(this.app, this.view?.plugin?.settings)
        : CORE.detectVaultPaths((this.app.vault.getMarkdownFiles?.() || []).map((f) => f.path), this.view?.plugin?.settings?.vaultPaths));
    const todayDailyPath = `${vp.dailyDir}/${today}.md`;
    const todayPretty = CORE.formatDateDisplay(today, df, "", { relative: false });
    const vaultProjs = Array.isArray(this.view._cachedData?.ongoingProjects) ? this.view._cachedData.ongoingProjects : [];
    const allLists = Array.from(
      new Set([
        ...(this.view._cachedData?.nativeTaskLists || []),
        ...(this.view._cachedData?.planifyLists || []),
        ...(this.view._cachedData?.openTasks || []).map((x) => x.listName).filter(Boolean),
        chosenList,
      ].filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));

    if (!isListTask && t.path !== todayDailyPath && !vaultProjs.some((p) => p.path === t.path)) {
      locSel.createEl("option", { value: curLocValue, text: `Current · ${t.source || t.path.split("/").pop()}` });
    }
    const dailyGroup = locSel.createEl("optgroup", { attr: { label: "Daily Note" } });
    dailyGroup.createEl("option", { value: `file:${todayDailyPath}`, text: `Today's Note (${todayPretty})` });
    if (vaultProjs.length > 0) {
      const vpGroup = locSel.createEl("optgroup", { attr: { label: "Vault Projects" } });
      for (const pr of vaultProjs) {
        vpGroup.createEl("option", { value: `file:${pr.path}`, text: pr.name });
      }
    }
    if (allLists.length > 0) {
      const plGroup = locSel.createEl("optgroup", {
        attr: { label: "Task Lists" },
      });
      for (const ln of allLists) {
        plGroup.createEl("option", { value: `list:${ln}`, text: ln });
      }
    }
    locSel.value = curLocValue;

    // 3. Slim Inline Time Block Tray (zero box-in-box bloat, collapsed until expanded)
    const timeM = mkTaskPill("time", "clock", "Time", { trayCls: "at-tm-time-tray" });
    const timeLine = timeM.tray.createDiv({ cls: "at-tm-time-inline" });
    const timePair = timeLine.createDiv({ cls: "at-tm-time-pair" });
    const startInp = timePair.createEl("input", {
      cls: "at-tm-time-inp",
      type: "time",
      attr: { "aria-label": "Start time" },
    });
    startInp.value = t.startTime || "";
    timePair.createSpan({ cls: "at-tm-time-dash", text: "–", attr: { "aria-hidden": "true" } });
    const endInp = timePair.createEl("input", {
      cls: "at-tm-time-inp",
      type: "time",
      attr: { "aria-label": "End time" },
    });
    endInp.value = t.endTime || "";

    const pushPhoneLbl = timeLine.createEl("label", { cls: "at-tm-phone-pill" });
    const pushPhoneChk = pushPhoneLbl.createEl("input", { type: "checkbox" });
    pushPhoneLbl.createSpan({ text: "Calendar Event" });
    const pushRemSel = timeLine.createEl("select", { cls: "at-phone-rem-select at-tm-phone-rem", attr: { "aria-label": "Reminder lead time" } });
    const defaultRemMin = Number(this.view?.plugin?.settings?.calendarReminderMinutes ?? 15);
    for (const [rv, rlbl] of [
      ["", "Default (5m)"],
      ["0", "At start"],
      ["5", "5m alert"],
      ["10", "10m alert"],
      ["15", "15m alert"],
      ["30", "30m alert"],
      ["60", "1h alert"],
      ["off", "No alert"],
    ]) {
      pushRemSel.createEl("option", { value: rv, text: rlbl });
    }
    const initTaskRem = t.reminderDisabled
      ? "off"
      : t.reminderMin !== null && t.reminderMin !== undefined && Number.isFinite(Number(t.reminderMin))
      ? String(Math.round(Number(t.reminderMin)))
      : "";
    if (initTaskRem && !["", "0", "5", "10", "15", "30", "60", "off"].includes(initTaskRem)) {
      pushRemSel.createEl("option", { value: initTaskRem, text: `${initTaskRem}m alert` });
    }
    pushRemSel.value = initTaskRem;
    const clearTimeB = timeLine.createEl("button", { cls: "at-sec-link at-tm-time-clear", text: "Clear", attr: { type: "button" } });
    const syncPushPhoneState = () => {
      pushPhoneLbl.toggleClass("is-checked", pushPhoneChk.checked);
      pushRemSel.style.display = pushPhoneChk.checked || Boolean(startInp.value) ? "" : "none";
    };
    pushPhoneChk.addEventListener("change", syncPushPhoneState);
    syncPushPhoneState();
    const syncTimePill = () => {
      const sV = startInp.value || "";
      const eV = endInp.value || "";
      const formatted = sV ? CORE.formatTimeRangeDisplay(sV, eV, tf) : "";
      applyModalBtnIcon(timeM.btn, "clock", formatted || "Time", { size: 12 });
      timeM.btn.toggleClass("has-val", Boolean(sV));
      clearTimeB.style.display = sV || eV ? "" : "none";
      syncPushPhoneState();
    };
    clearTimeB.addEventListener("click", () => {
      startInp.value = "";
      endInp.value = "";
      syncTimePill();
    });

    const initRange = t.startTime ? CORE.parseTimeRange(t.startTime, t.endTime, 60) : null;
    let trackedDur = initRange ? initRange.durationMin : 60;
    const syncTimeOnStartChange = () => {
      const sMin = CORE.timeToMinutes(startInp.value);
      if (sMin < 0) {
        if (!startInp.value) endInp.value = "";
        syncTimePill();
        return;
      }
      if (!dueInp.value) {
        const autoDate = this.view.selectedDate || today;
        if (dateCtrl?.setValue) dateCtrl.setValue(autoDate);
        else {
          dueInp.value = autoDate;
          syncDueChips();
        }
      }
      const newEnd = Math.min(1439, sMin + Math.max(15, trackedDur));
      endInp.value = CORE.minutesToTime(newEnd);
      syncTimePill();
    };
    startInp.addEventListener("change", syncTimeOnStartChange);
    endInp.addEventListener("change", () => {
      const eMin = CORE.timeToMinutes(endInp.value);
      const sMin = CORE.timeToMinutes(startInp.value);
      if (eMin >= 0 && sMin < 0) {
        const autoS = Math.max(0, eMin - 60);
        startInp.value = CORE.minutesToTime(autoS);
        if (!dueInp.value) {
          const autoDate = this.view.selectedDate || today;
          if (dateCtrl?.setValue) dateCtrl.setValue(autoDate);
          else {
            dueInp.value = autoDate;
            syncDueChips();
          }
        }
        trackedDur = Math.max(15, eMin - autoS);
      } else if (eMin > sMin && sMin >= 0) {
        trackedDur = eMin - sMin;
      }
      syncTimePill();
    });
    syncTimePill();

    // 3b. Duration Pill (15m / 30m / 45m / 1h / 90m / 2h) — syncs estimate + endTime cleanly
    let chosenEstimate = String(t.estimate || "").trim();
    const initEstMin = typeof CORE.parseDurationEstimateMin === "function" ? CORE.parseDurationEstimateMin(chosenEstimate) : 0;
    if (initEstMin > 0 && !initRange) trackedDur = initEstMin;
    const durM = mkTaskPill("dur", "timer", chosenEstimate || "Duration", { trayCls: "at-tm-dur-tray" });
    const durRow = durM.tray.createDiv({ cls: "at-tm-dur-row" });
    const durPresets = [
      ["15m", 15],
      ["30m", 30],
      ["45m", 45],
      ["1h", 60],
      ["90m", 90],
      ["2h", 120],
    ];
    const durPresetBtns = [];
    const syncDurUi = () => {
      const hasEst = Boolean(chosenEstimate);
      const calcLabel = !hasEst && startInp.value && endInp.value && trackedDur > 0 && typeof CORE.formatDuration === "function"
        ? CORE.formatDuration(trackedDur)
        : chosenEstimate;
      applyModalBtnIcon(durM.btn, "timer", calcLabel || "Duration", { size: 12, accent: Boolean(calcLabel) });
      durM.btn.toggleClass("has-val", Boolean(calcLabel));
      for (const { btn, lbl } of durPresetBtns) {
        const active = chosenEstimate.toLowerCase() === lbl.toLowerCase();
        btn.toggleClass("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      }
    };
    for (const [lbl, mins] of durPresets) {
      const db = durRow.createEl("button", {
        cls: "at-tm-dur-chip",
        text: lbl,
        attr: { type: "button", "data-dur-preset": lbl },
      });
      db.addEventListener("click", (e) => {
        e.preventDefault();
        chosenEstimate = chosenEstimate.toLowerCase() === lbl.toLowerCase() ? "" : lbl;
        if (chosenEstimate) {
          trackedDur = mins;
          const sMin = CORE.timeToMinutes(startInp.value);
          if (sMin >= 0) {
            endInp.value = CORE.minutesToTime(Math.min(1439, sMin + mins));
            syncTimePill();
          }
        }
        syncDurUi();
        this.view?.plugin?.playSound?.("morph");
      });
      durPresetBtns.push({ btn: db, lbl });
    }
    const clrDurBtn = durRow.createEl("button", {
      cls: "at-sec-link at-tm-time-clear",
      text: "Clear",
      attr: { type: "button" },
    });
    clrDurBtn.addEventListener("click", () => {
      chosenEstimate = "";
      syncDurUi();
    });
    syncDurUi();

    // 3c. Section Pill (visible whenever chosen location is a native task list with sections)
    let chosenSection = String(t.section || "").trim();
    const initialSection = chosenSection;
    const secM = mkTaskPill("section", "layers", chosenSection || "Section", { trayCls: "at-tm-sec-tray" });
    secM.tray.createEl("label", { text: "Section" });
    const secSel = secM.tray.createEl("select", { cls: "at-tm-sec-sel", attr: { "data-field": "task-section", "aria-label": "Section" } });
    const syncSectionUi = () => {
      const targetList = chosenLocValue.startsWith("list:") ? chosenLocValue.slice(5) : "";
      const listSecs = Array.from(
        new Set([
          ...((targetList && this.view?._cachedData?.nativeListSections?.[targetList]) || []),
          ...(targetList === (t.listName || "") && chosenSection ? [chosenSection] : []),
        ].filter(Boolean))
      );
      const showSec = Boolean(targetList && listSecs.length > 0);
      secM.btn.style.display = showSec ? "" : "none";
      if (!showSec) {
        if (activeTray === "section") {
          activeTray = "";
          syncTrayOpen();
        }
        return;
      }
      secSel.empty();
      secSel.createEl("option", { value: "", text: "General (No section)" });
      for (const sc of listSecs) {
        secSel.createEl("option", { value: sc, text: sc });
      }
      if (!listSecs.some((sc) => sc.toLowerCase() === chosenSection.toLowerCase())) {
        chosenSection = "";
      }
      secSel.value = chosenSection;
      applyModalBtnIcon(secM.btn, "layers", chosenSection || "Section", { size: 12, accent: Boolean(chosenSection) });
      secM.btn.toggleClass("has-val", Boolean(chosenSection));
    };
    secSel.addEventListener("change", () => {
      chosenSection = secSel.value;
      syncSectionUi();
    });
    syncSectionUi();

    // 4. Unified Priority Pill (1-click cycle with bullseye icon + P1–P3 / Priority, no nested tray)
    let chosenPri = String(t.priority || "low").toLowerCase();
    if (chosenPri === "normal") chosenPri = "medium";
    if (!["low", "medium", "high", "urgent"].includes(chosenPri)) chosenPri = "low";
    const priCycleOrder = ["low", "medium", "high", "urgent"];
    const resolveModalPrioMeta = (val) => {
      const resolved = typeof resolveAtPriority === "function" ? resolveAtPriority(val) : null;
      if (resolved) return resolved;
      if (val === "urgent") return { id: "urgent", code: "p1", label: "Urgent" };
      if (val === "high") return { id: "high", code: "p2", label: "High" };
      if (val === "medium" || val === "normal") return { id: "normal", code: "p3", label: "Normal" };
      return { id: "low", code: "p4", label: "Low" };
    };
    const priBtn = pillBar.createEl("button", {
      cls: "at-meta-pill at-morph-pill at-tm-prio-pill",
      attr: { type: "button" },
    });
    const syncPriPill = () => {
      const meta = resolveModalPrioMeta(chosenPri);
      const code = String(meta.code || (chosenPri === "urgent" ? "p1" : chosenPri === "high" ? "p2" : chosenPri === "medium" ? "p3" : "p4")).toUpperCase();
      const isElevated = chosenPri !== "low";
      applyModalBtnIcon(priBtn, "target", isElevated ? code : "Priority", { size: 12, accent: isElevated });
      priBtn.toggleClass("has-val", isElevated);
      priBtn.dataset.priority = chosenPri;
      priBtn.dataset.prioTier = meta.id;
      priBtn.setAttribute("title", `Priority: ${code} · ${meta.label} — click to cycle`);
    };
    priBtn.addEventListener("click", (e) => {
      e.preventDefault();
      if (activeTray) {
        activeTray = "";
        syncTrayOpen();
      }
      const curIdx = priCycleOrder.indexOf(chosenPri);
      chosenPri = curIdx >= 0 ? priCycleOrder[(curIdx + 1) % priCycleOrder.length] : "low";
      syncPriPill();
      this.view?.plugin?.playSound?.("morph");
    });
    syncPriPill();

    // 4b. Optional Power Tray: Calendar / Block Color
    let chosenColor = typeof CORE.normalizeTaskColor === "function" ? CORE.normalizeTaskColor(t.color) : String(t.color || "").trim();
    const colorPalette = Array.isArray(CORE.CALENDAR_COLOR_PALETTE)
      ? CORE.CALENDAR_COLOR_PALETTE
      : [
          { hex: "#d9844e", name: "Copper" },
          { hex: "#52b788", name: "Sage" },
          { hex: "#6c9bd2", name: "Slate" },
          { hex: "#d4a853", name: "Amber" },
          { hex: "#a78bfa", name: "Violet" },
          { hex: "#e07a6a", name: "Terracotta" },
        ];
    const colorM = mkTaskPill("color", "palette", "Color");
    colorM.tray.createEl("label", { text: "Block Color" });
    const colorRow = colorM.tray.createDiv({ cls: "at-task-color-row" });
    const colorBtns = [];
    const autoColorBtn = colorRow.createEl("button", {
      cls: `at-mini-btn at-task-color-auto${!chosenColor ? " active" : ""}`,
      text: chosenList ? `Auto (${chosenList})` : "Auto",
      attr: { type: "button", "data-task-color": "", title: "Inherit color from Project/List" },
    });
    const syncHeaderContext = () => {
      const selOpt = locSel.options?.[locSel.selectedIndex];
      const nextCtx = chosenLocValue.startsWith("list:")
        ? chosenList || "Inbox"
        : selOpt?.textContent?.replace(/^Current ·\s*/, "") || resolveContextLabel();
      headContextEl.setText(nextCtx);
      headDot.style.background = resolveProjectDotColor(chosenColor);
      autoColorBtn.setText(chosenList ? `Auto (${chosenList})` : "Auto");
    };
    const syncColorUi = () => {
      const hit = colorPalette.find((c) => c.hex.toLowerCase() === chosenColor.toLowerCase());
      const effectiveDot = resolveProjectDotColor(chosenColor);
      colorM.btn.empty();
      const dot = colorM.btn.createSpan({ cls: "at-pill-color-dot" });
      dot.style.background = effectiveDot;
      colorM.btn.createSpan({ text: hit ? hit.name : chosenColor ? "Custom" : "Color" });
      colorM.btn.toggleClass("has-val", Boolean(chosenColor));
      colorM.btn.dataset.color = chosenColor;
      autoColorBtn.toggleClass("active", !chosenColor);
      for (const { btn, hex } of colorBtns) {
        btn.toggleClass("is-active", chosenColor.toLowerCase() === hex.toLowerCase());
        btn.setAttribute("aria-pressed", chosenColor.toLowerCase() === hex.toLowerCase() ? "true" : "false");
      }
      headDot.style.background = effectiveDot;
    };
    locSel.addEventListener("change", () => {
      chosenLocValue = locSel.value;
      if (chosenLocValue.startsWith("list:")) chosenList = chosenLocValue.slice(5);
      syncHeaderContext();
      syncColorUi();
      syncSectionUi();
    });
    autoColorBtn.addEventListener("click", (e) => {
      e.preventDefault();
      chosenColor = "";
      syncColorUi();
      this.view?.plugin?.playSound?.("morph");
    });
    for (const c of colorPalette) {
      const sw = colorRow.createEl("button", {
        cls: "at-proj-color-swatch at-task-color-swatch",
        attr: { type: "button", "data-task-color": c.hex, title: c.name, "aria-label": `${c.name} color` },
      });
      sw.style.background = c.hex;
      sw.addEventListener("click", (e) => {
        e.preventDefault();
        chosenColor = chosenColor.toLowerCase() === c.hex.toLowerCase() ? "" : c.hex;
        syncColorUi();
        this.view?.plugin?.playSound?.("morph");
      });
      colorBtns.push({ btn: sw, hex: c.hex });
    }
    syncHeaderContext();
    syncColorUi();

    // 5. Optional Power Tray: Repeat
    const repM = mkTaskPill("rep", "repeat", "Repeat");
    repM.tray.createEl("label", { text: "Repeat" });
    const repSel = repM.tray.createEl("select");
    const stdPresets = [
      ["", "Does not repeat"],
      ["daily", "Every day"],
      ["weekdays", "Every weekday (Mon–Fri)"],
      ["weekends", "Weekends (Sat–Sun)"],
      ["weekly", "Every week"],
      ["2w", "Every 2 weeks"],
      ["monthly", "Every month"],
      ["yearly", "Every year"],
      ["__custom__", "Custom schedule..."],
    ];
    for (const [rv, rlbl] of stdPresets) {
      repSel.createEl("option", { value: rv, text: rlbl });
    }
    const curRec = t.recurrence || null;
    const curRep = curRec?.token || "";
    const isStd = stdPresets.some(([rv]) => rv !== "__custom__" && rv === curRep);
    repSel.value = isStd ? curRep : "__custom__";

    const customWrap = repM.tray.createDiv({ cls: "at-repeat-custom" });
    const customRow = customWrap.createDiv({ cls: "at-repeat-custom-row" });
    customRow.createSpan({ cls: "at-panel-meta", text: "Every" });
    const intInp = customRow.createEl("input", {
      cls: "at-repeat-num",
      type: "number",
      attr: { min: "1", max: "99", value: String(curRec?.interval || 1) },
    });
    const unitSel = customRow.createEl("select", { cls: "at-repeat-unit" });
    for (const [uv, ul] of [
      ["days", "Days"],
      ["weeks", "Weeks"],
      ["months", "Months"],
      ["years", "Years"],
    ]) {
      unitSel.createEl("option", { value: uv, text: ul });
    }
    unitSel.value =
      curRec?.kind === "byday"
        ? "weeks"
        : curRec?.kind === "monthday"
        ? "months"
        : curRec?.kind && ["days", "weeks", "months", "years"].includes(curRec.kind)
        ? curRec.kind
        : "weeks";

    const dayPillsRow = customWrap.createDiv({ cls: "at-repeat-days" });
    const selectedDays = new Set(Array.isArray(curRec?.days) ? curRec.days : []);
    const dayDefs = [
      [1, "M", "mon"],
      [2, "T", "tue"],
      [3, "W", "wed"],
      [4, "T", "thu"],
      [5, "F", "fri"],
      [6, "S", "sat"],
      [0, "S", "sun"],
    ];
    for (const [dNum, dLbl] of dayDefs) {
      const db = dayPillsRow.createEl("button", {
        cls: `at-mini-btn at-day-pill${selectedDays.has(dNum) ? " active" : ""}`,
        text: dLbl,
        attr: { type: "button" },
      });
      db.addEventListener("click", (e) => {
        e.preventDefault();
        if (selectedDays.has(dNum)) selectedDays.delete(dNum);
        else selectedDays.add(dNum);
        db.toggleClass("active", selectedDays.has(dNum));
      });
    }

    const resolveRepeatToken = () => {
      if (repSel.value !== "__custom__") return repSel.value;
      const n = Math.max(1, Math.min(99, Math.round(Number(intInp.value) || 1)));
      const u = unitSel.value || "weeks";
      if (u === "weeks" && selectedDays.size > 0) {
        const slugs = dayDefs.filter(([dNum]) => selectedDays.has(dNum)).map(([, , sl]) => sl).join(",");
        return n === 1 ? slugs : `every ${n}w on ${slugs}`;
      }
      if (u === "days") return n === 1 ? "daily" : `${n}d`;
      if (u === "weeks") return n === 1 ? "weekly" : `${n}w`;
      if (u === "months") return n === 1 ? "monthly" : `${n}m`;
      return n === 1 ? "yearly" : `${n}y`;
    };
    const syncCustomVisibility = () => {
      const show = repSel.value === "__custom__";
      customWrap.style.display = show ? "flex" : "none";
      dayPillsRow.style.display = show && unitSel.value === "weeks" ? "flex" : "none";
      const tok = resolveRepeatToken();
      applyModalBtnIcon(repM.btn, "repeat", tok || "Repeat", { size: 12 });
      repM.btn.toggleClass("has-val", Boolean(tok));
    };
    syncCustomVisibility();
    repSel.addEventListener("change", syncCustomVisibility);
    unitSel.addEventListener("change", syncCustomVisibility);

    // 5b. Optional Power Tray: Labels (#tags)
    const initialTags = Array.isArray(t.tags) ? t.tags.slice() : [];
    const tagsM = mkTaskPill("tags", "tag", initialTags.length > 0 ? `#${initialTags[0]}${initialTags.length > 1 ? ` +${initialTags.length - 1}` : ""}` : "Labels");
    const taskTagsCtrl = mountAtelierTagInput(tagsM.tray, {
      label: "Labels (#tags)",
      placeholder: "design, focus, studio",
      value: initialTags,
      ariaLabel: "Task Labels",
      onChange: (cleanTags) => {
        const lbl = cleanTags.length > 0 ? `#${cleanTags[0]}${cleanTags.length > 1 ? ` +${cleanTags.length - 1}` : ""}` : "Labels";
        applyModalBtnIcon(tagsM.btn, "tag", lbl, { size: 12, accent: cleanTags.length > 0 });
        tagsM.btn.toggleClass("has-val", cleanTags.length > 0);
      },
    });
    tagsM.btn.toggleClass("has-val", initialTags.length > 0);

    // 5c. Clean Collapsible Notes Section right in the editorial flow (auto-opens when notes exist)
    const notesSec = form.createEl("details", {
      cls: "at-modal-calm-details at-tm-notes-details",
    });
    const notesSum = notesSec.createEl("summary", { cls: "at-modal-calm-summary" });
    const notesSumLbl = notesSum.createSpan({ text: "Notes" });
    const modalNoteTa = notesSec.createEl("textarea", {
      cls: "at-modal-note-ta at-tm-note-ta",
      attr: { rows: "3", placeholder: "Context, links, or details…", "aria-label": "Task notes" },
    });
    let modalInitialNote = "";
    let modalNoteTouched = false;
    const syncNotesSummary = () => {
      const hasN = Boolean(modalNoteTa.value.trim());
      notesSumLbl.setText(hasN ? "Notes · Added" : "Notes");
    };
    modalNoteTa.addEventListener("input", () => {
      modalNoteTouched = true;
      syncNotesSummary();
    });
    if (typeof this.view?._loadTaskNoteFresh === "function") {
      this.view._loadTaskNoteFresh(t).then((loaded) => {
        if (!modalNoteTa.isConnected || modalNoteTouched) return;
        modalInitialNote = loaded || "";
        modalNoteTa.value = modalInitialNote;
        syncNotesSummary();
        if (modalInitialNote.trim()) notesSec.open = true;
      });
    }

    // 6. On-demand Nest under Parent Task Tray (opened cleanly from More ⋯ so property bar stays 1 calm row)
    const candidateParents = (this.view._cachedData?.openTasks || [])
      .filter((x) => !x.isEmail && x !== t && !(x.path === t.path && x.line === t.line) && x.text.toLowerCase() !== t.text.toLowerCase())
      .sort((a, b) => (a.path === t.path ? -1 : 0) - (b.path === t.path ? -1 : 0) || (a.isOverdueOrToday ? -1 : 0) - (b.isOverdueOrToday ? -1 : 0))
      .slice(0, 35);
    if (candidateParents.length > 0) {
      const nestM = mkTaskPill("nest", "layers", "Nest", { trayOnly: true });
      const nestHead = nestM.tray.createDiv({ cls: "at-tray-head" });
      nestHead.createEl("label", { text: "Make Subtask Of" });
      const closeNestB = nestHead.createEl("button", { cls: "at-sec-link", text: "Close", attr: { type: "button" } });
      closeNestB.addEventListener("click", () => {
        activeTray = "";
        syncTrayOpen();
      });
      const nestRow = nestM.tray.createDiv({ cls: "at-modal-sub-add" });
      const parentSel = nestRow.createEl("select");
      parentSel.createEl("option", { value: "", text: "Choose parent task..." });
      candidateParents.forEach((p, idx) => {
        const srcTag = p.listName || p.source || "";
        parentSel.createEl("option", { value: String(idx), text: `${p.text.slice(0, 48)}${srcTag ? ` (${srcTag})` : ""}` });
      });
      const nestBtn = nestRow.createEl("button", { cls: "at-mini-btn at-nowrap-btn", attr: { type: "button" } });
      applyModalBtnIcon(nestBtn, "layers", "Nest", { size: 12 });
      nestBtn.addEventListener("click", async () => {
        const idx = Number(parentSel.value);
        if (!parentSel.value || !Number.isInteger(idx) || !candidateParents[idx]) {
          new Notice("Choose a parent task first.");
          return;
        }
        this.close();
        await this.view.nestTaskUnderParent(t, candidateParents[idx]);
      });
    }
    syncTrayOpen();

    // Calm progressive-disclosure Subtasks manager (open automatically when subtasks exist)
    const hasInitSubs = Array.isArray(t.subtasks) && t.subtasks.length > 0;
    const subSec = form.createEl("details", {
      cls: "at-modal-subtasks at-modal-calm-details",
      ...(hasInitSubs ? { attr: { open: "" } } : {}),
    });
    const subSum = subSec.createEl("summary", { cls: "at-modal-calm-summary" });
    const subSumLbl = subSum.createSpan({ text: hasInitSubs ? `Subtasks (${t.subtasks.length})` : "Subtasks" });
    const subListEl = subSec.createDiv({ cls: "at-modal-sub-list" });
    const resyncSubtasksFromFile = async () => {
      try {
        const file = t.file || (t.path ? this.app.vault.getAbstractFileByPath(t.path) : null);
        if (!file) return false;
        const raw = await this.app.vault.read(file);
        const lines = raw.split(/\r?\n/);
        const pIdx =
          typeof this.view.resolveTaskLineIndex === "function"
            ? this.view.resolveTaskLineIndex(lines, t)
            : Number.isInteger(t.line)
            ? t.line
            : -1;
        if (pIdx < 0 || pIdx >= lines.length) return false;
        t.line = pIdx;
        const parentIndentM = (lines[pIdx] || "").match(/^(\s*)/);
        const parentIndentLen = (parentIndentM ? parentIndentM[1] : "").replace(/\t/g, "  ").length;
        const freshSubs = [];
        for (let i = pIdx + 1; i < lines.length; i++) {
          const ln = lines[i] || "";
          const noteM = ln.match(/^(\s+)>\s?/);
          if (noteM && noteM[1].replace(/\t/g, "  ").length > parentIndentLen) continue;
          const sm = ln.match(/^(\s*)[-*]\s*\[([ xX])\]\s+(.+)$/);
          if (!sm) break;
          const indLen = sm[1].replace(/\t/g, "  ").length;
          if (indLen <= parentIndentLen) break;
          const parsed = CORE.parseTaskLine(ln, { path: t.path, line: i, file, basename: file.basename || "" }, today);
          freshSubs.push({
            text: parsed?.text || sm[3].trim(),
            done: sm[2].toLowerCase() === "x",
            path: t.path,
            line: i,
            file,
          });
        }
        t.subtasks = freshSubs;
        return true;
      } catch (_) {
        return false;
      }
    };
    const renderModalSubs = () => {
      subListEl.empty();
      const subs = Array.isArray(t.subtasks) ? t.subtasks : [];
      subSumLbl.setText(subs.length > 0 ? `Subtasks (${subs.length})` : "Subtasks");
      for (const sub of subs) {
        const sr = subListEl.createDiv({ cls: `at-modal-sub-row${sub.done ? " is-done" : ""}` });
        const sc = sr.createEl("input", { type: "checkbox" });
        sc.checked = Boolean(sub.done);
        sc.addEventListener("change", async () => {
          sub.done = sc.checked;
          sr.toggleClass("is-done", sub.done);
          await this.view.toggleSubtask(sub);
          if (await resyncSubtasksFromFile()) renderModalSubs();
        });
        sr.createSpan({ cls: "at-modal-sub-txt", text: sub.text });
        const promB = sr.createEl("button", {
          cls: "at-mini-btn ghost at-ico-btn",
          attr: { type: "button", title: "Promote subtask to top-level task" },
        });
        if (!mountModalIcon(promB, "arrow-up-left", { size: 12 })) promB.setText("↖");
        promB.addEventListener("click", async () => {
          await this.view.promoteSubtask(sub);
          const synced = await resyncSubtasksFromFile();
          if (!synced) t.subtasks = (t.subtasks || []).filter((x) => x !== sub);
          renderModalSubs();
        });
        const delSubB = sr.createEl("button", {
          cls: "at-mini-btn ghost at-ico-btn",
          attr: { type: "button", title: "Remove subtask" },
        });
        if (!mountModalIcon(delSubB, "close", { size: 12 })) delSubB.setText("×");
        delSubB.addEventListener("click", async () => {
          await this.view.deleteSubtask(sub);
          const synced = await resyncSubtasksFromFile();
          if (!synced) t.subtasks = (t.subtasks || []).filter((x) => x !== sub);
          renderModalSubs();
        });
      }
    };
    renderModalSubs();
    const subAddRow = subSec.createDiv({ cls: "at-modal-sub-add", attr: { style: "margin-top:6px;" } });
    const subInp = subAddRow.createEl("input", { type: "text", placeholder: "+ Add subtask..." });
    const subAddB = subAddRow.createEl("button", { cls: "at-mini-btn at-nowrap-btn", text: "+ Add", attr: { type: "button" } });
    const commitModalSub = async () => {
      const val = subInp.value.trim();
      if (!val) return;
      subInp.value = "";
      await this.view.addSubtaskToTask(t, val);
      const synced = await resyncSubtasksFromFile();
      if (!synced) {
        if (!Array.isArray(t.subtasks)) t.subtasks = [];
        t.subtasks.push({ text: val, done: false, path: t.path, line: (t.line || 0) + t.subtasks.length + 1, file: t.file });
      }
      renderModalSubs();
    };
    subAddB.addEventListener("click", commitModalSub);
    subInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitModalSub();
      }
    });

    // 3. Pinned Sticky Footer (Focus · Complete · More ⋯ · Delete | Cancel · Save Changes)
    const actions = contentEl.createDiv({ cls: "at-top-actions at-modal-foot split at-tm-foot" });
    const leftActs = actions.createDiv({ cls: "at-top-actions at-tm-foot-left" });
    const focusB = leftActs.createEl("button", {
      cls: "at-action-btn at-tm-foot-btn",
      attr: { type: "button" },
    });
    applyModalBtnIcon(focusB, "timer", `Focus ${this.view.plugin.settings.focusMinutes || 25}m`, { size: 13, accent: true });
    focusB.addEventListener("click", () => {
      this.view.plugin.startFocusOnTask(titleInp.value.trim() || t.text, t, this.view);
      this.close();
    });
    const doneB = leftActs.createEl("button", { cls: "at-action-btn at-tm-foot-btn", attr: { type: "button" } });
    applyModalBtnIcon(doneB, "check", "Complete", { size: 12 });
    doneB.addEventListener("click", async () => {
      this.close();
      await this.view.toggleTask(t);
    });

    // Sleek upward More ⋯ menu housing secondary lifecycle flows (replaces clunky bordered FLOW box)
    const moreWrap = leftActs.createDiv({ cls: "at-tm-more-wrap" });
    const moreBtn = moreWrap.createEl("button", {
      cls: "at-action-btn at-tm-more-btn",
      attr: {
        type: "button",
        "data-action": "task-modal-more",
        "aria-haspopup": "menu",
        "aria-expanded": "false",
        title: "More task actions (Unschedule, Demote to Jot, To Note, Nest)",
        "aria-label": "More task actions",
      },
    });
    if (!mountModalIcon(moreBtn, "more", { size: 14 })) moreBtn.setText("More");
    const moreMenu = moreWrap.createDiv({
      cls: "at-tm-more-menu",
      attr: { role: "menu", "aria-label": "More task actions" },
    });
    let moreOpen = false;
    const setMoreOpen = (next) => {
      moreOpen = Boolean(next);
      moreMenu.toggleClass("is-open", moreOpen);
      moreBtn.toggleClass("active", moreOpen);
      moreBtn.setAttribute("aria-expanded", moreOpen ? "true" : "false");
    };
    moreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setMoreOpen(!moreOpen);
    });
    const onOutsideMore = (e) => {
      if (!moreOpen || !moreWrap.isConnected) return;
      if (moreWrap.contains(e.target)) return;
      setMoreOpen(false);
    };
    const onEscMore = (e) => {
      if (e.key === "Escape" && moreOpen) {
        e.stopPropagation();
        setMoreOpen(false);
        moreBtn.focus();
      }
    };
    document.addEventListener("mousedown", onOutsideMore);
    document.addEventListener("keydown", onEscMore, true);
    this._cleanups.push(() => {
      document.removeEventListener("mousedown", onOutsideMore);
      document.removeEventListener("keydown", onEscMore, true);
    });

    const addMoreItem = (iconName, label, actionAttr, title, onClick) => {
      const item = moreMenu.createEl("button", {
        cls: "at-tm-more-item",
        attr: { type: "button", role: "menuitem", "data-action": actionAttr, title },
      });
      applyModalBtnIcon(item, iconName, label, { size: 12.5 });
      item.addEventListener("click", async (e) => {
        e.stopPropagation();
        setMoreOpen(false);
        await onClick();
      });
      return item;
    };

    if (t.due || t.startTime) {
      addMoreItem(
        "calendar-off",
        "Unschedule",
        "modal-unschedule-task",
        "Remove date & time block to move back to unscheduled Tasks",
        async () => {
          this.close();
          if (typeof this.view.unscheduleTask === "function") {
            await this.view.unscheduleTask(t);
          }
        }
      );
    }
    addMoreItem(
      "memo",
      "Demote to Jot",
      "modal-demote-task-memo",
      "Demote back to a native Jot (preserves notes & subtasks, with Undo)",
      async () => {
        const liveState = {
          text: titleInp.value.trim() || t.text,
          note: modalNoteTa.value,
          noteLoaded: true,
          tags: taskTagsCtrl.getTags().map((x) => `#${x}`).join(" "),
        };
        this.close();
        if (typeof this.view.demoteTaskToMemo === "function") {
          await this.view.demoteTaskToMemo(t, liveState, { graceMs: 0 });
        }
      }
    );
    addMoreItem(
      "arrow-up-right",
      "Convert to Note",
      "modal-task-to-note",
      "Convert task into a linked Vault Note",
      async () => {
        const liveState = {
          text: titleInp.value.trim() || t.text,
          note: modalNoteTa.value,
          noteLoaded: true,
          due: dueInp.value || "",
          priority: chosenPri,
          listName: chosenList,
        };
        this.close();
        if (typeof this.view.convertTaskToVaultNote === "function") {
          await this.view.convertTaskToVaultNote(t, liveState);
        }
      }
    );
    if (candidateParents.length > 0) {
      addMoreItem(
        "layers",
        "Nest under Task…",
        "modal-nest-task",
        "Move this task as a subtask under another task",
        () => {
          activeTray = "nest";
          if (dateCtrl?.isOpen?.()) dateCtrl.setOpen(false);
          syncTrayOpen();
        }
      );
    }

    let confirmDelTask = false;
    const delTaskB = leftActs.createEl("button", {
      cls: "at-sec-link at-link-danger at-tm-del-btn",
      text: "Delete",
      attr: { type: "button", title: "Remove this task line (with Undo)" },
    });
    delTaskB.addEventListener("click", async () => {
      if (!confirmDelTask) {
        confirmDelTask = true;
        delTaskB.setText("Confirm?");
        setTimeout(() => {
          if (delTaskB.isConnected) {
            confirmDelTask = false;
            delTaskB.setText("Delete");
          }
        }, 3000);
        return;
      }
      this.close();
      await this.view.deleteTask(t);
    });

    const rightActs = actions.createDiv({ cls: "at-top-actions at-tm-foot-right" });
    const cancelB = rightActs.createEl("button", { cls: "at-action-btn at-tm-cancel-btn", text: "Cancel", attr: { type: "button" } });
    cancelB.addEventListener("click", () => this.close());
    const saveB = rightActs.createEl("button", { cls: "mod-cta at-tm-save-btn", text: "Save Changes", attr: { type: "button" } });
    let saving = false;
    const commit = async () => {
      if (saving) return;
      saving = true;
      saveB.disabled = true;
      try {
        let finalStart = startInp.value || "";
        let finalEnd = endInp.value || "";
        let finalDue = dueInp.value || "";
        const sMin = CORE.timeToMinutes(finalStart);
        const eMin = CORE.timeToMinutes(finalEnd);
        if (sMin < 0 && eMin >= 0) {
          finalStart = CORE.minutesToTime(Math.max(0, eMin - 60));
        } else if (sMin >= 0 && finalEnd && eMin <= sMin) {
          finalEnd = CORE.minutesToTime(Math.min(1439, sMin + Math.max(30, trackedDur)));
        }
        if (finalStart && !finalDue) {
          finalDue = this.view.selectedDate || today;
        }
        const editedTags = taskTagsCtrl.getTags();
        const tagsChanged =
          editedTags.length !== initialTags.length ||
          editedTags.some((tg, idx) => tg.toLowerCase() !== String(initialTags[idx] || "").toLowerCase());
        const upd = {
          text: titleInp.value.trim() || t.text,
          due: finalDue,
          startTime: finalStart,
          endTime: finalStart ? finalEnd : "",
          estimate: chosenEstimate,
          remind: finalStart ? pushRemSel.value : "",
          priority: chosenPri,
          color: chosenColor,
          repeat: resolveRepeatToken(),
          ...(tagsChanged ? { tags: editedTags } : {}),
        };
        const movingLocation = chosenLocValue && chosenLocValue !== curLocValue;
        if (t.isPlanify && !t.isNativeTask && chosenLocValue.startsWith("list:")) {
          upd.listName = chosenLocValue.slice(5);
        }
        await this.view.updateTaskDetails(t, upd);
        if (
          !movingLocation &&
          chosenSection.toLowerCase() !== initialSection.toLowerCase() &&
          typeof this.view.moveTaskToSection === "function"
        ) {
          const secRef = Object.assign({}, t, {
            text: upd.text,
            due: upd.due,
            startTime: upd.startTime,
            endTime: upd.endTime,
          });
          await this.view.moveTaskToSection(secRef, chosenSection);
        }
        const cleanModalNote = modalNoteTa.value.replace(/\r\n/g, "\n").trim();
        if (cleanModalNote !== modalInitialNote.trim() && typeof CORE.upsertTaskNoteInMarkdown === "function") {
          const nf = t.file || (t.path ? this.app.vault.getAbstractFileByPath(t.path) : null);
          if (nf) {
            this.view.plugin.recordSelfWrite(nf.path);
            this.view._dirtyPaths.add(nf.path);
            await this.app.vault.process(nf, (raw) => {
              const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
              const idx = this.view.resolveTaskLineIndex(lines, Object.assign({}, t, { text: upd.text }));
              if (idx < 0) return raw;
              return CORE.upsertTaskNoteInMarkdown(raw, idx, cleanModalNote);
            });
            this.view.invalidateCache(true, nf.path);
          }
        }
        if (movingLocation) {
          const updatedRef = Object.assign({}, t, {
            text: upd.text,
            due: upd.due,
            startTime: upd.startTime,
            endTime: upd.endTime,
          });
          if (chosenLocValue.startsWith("list:") && (!t.isPlanify || t.isNativeTask)) {
            await this.view.moveTaskToList(updatedRef, chosenLocValue.slice(5));
          } else if (chosenLocValue.startsWith("file:")) {
            const targetPath = chosenLocValue.slice(5);
            const targetName =
              vaultProjs.find((p) => p.path === targetPath)?.name ||
              (targetPath === todayDailyPath ? `Today (${todayPretty})` : targetPath.split("/").pop().replace(/\.md$/, ""));
            await this.view.moveTaskToVaultFile(updatedRef, targetPath, targetName);
          }
        }
        if (pushPhoneChk.checked && typeof this.view.pushCalendarEventToNextcloud === "function") {
          const phoneRemMin =
            pushRemSel.value === "off"
              ? 0
              : pushRemSel.value === ""
              ? defaultRemMin
              : Number(pushRemSel.value || 0);
          await this.view.pushCalendarEventToNextcloud({
            title: upd.text,
            date: finalDue || this.view.selectedDate || today,
            startTime: finalStart,
            endTime: finalStart ? finalEnd : "",
            reminderMin: phoneRemMin,
          });
        }
        this.close();
      } finally {
        saving = false;
        saveB.disabled = false;
      }
    };
    saveB.addEventListener("click", commit);
    for (const inp of [titleInp, dueInp, startInp, endInp]) {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") commit();
      });
    }
    setTimeout(() => titleInp.focus(), 40);
  }
}

function _normalizeFeedUrlFallback(raw) {
  const s = String(raw || "").trim();
  if (!s) return { ok: false, url: "", provider: "ics", error: "Paste an ICS or webcal link first." };
  const normalized = s.replace(/^webcals?:\/\//i, "https://");
  if (!/^https?:\/\//i.test(normalized)) {
    return { ok: false, url: "", provider: "ics", error: "Link must start with https:// or webcal://" };
  }
  const low = normalized.toLowerCase();
  const provider = low.includes("calendar.google.com")
    ? "google"
    : low.includes("icloud.com") || low.includes("apple.com")
    ? "icloud"
    : low.includes("outlook.") || low.includes("office365.com") || low.includes("live.com")
    ? "outlook"
    : low.includes("nextcloud") || low.includes("remote.php/dav")
    ? "caldav"
    : "ics";
  return { ok: true, url: normalized, provider };
}

function renderCalendarConnectGuide(hostEl, view, opts = {}) {
  if (!hostEl) return null;
  hostEl.empty();
  const plugin = view?.plugin;
  const s = plugin?.settings || {};

  const providers = [
    {
      id: "google",
      label: "Google Calendar",
      defaultName: "Google Calendar",
      color: "#6c9bd2",
      steps: [
        "Open Google Calendar on the web → Settings → choose your calendar.",
        "Scroll to Integrate calendar, copy Secret address in iCal format (.ics), and paste below.",
      ],
    },
    {
      id: "icloud",
      label: "Apple iCloud",
      defaultName: "Apple iCloud",
      color: "#d9844e",
      steps: [
        "Open Calendar on Mac, iPhone, or iCloud.com → click the Share icon beside a calendar.",
        "Enable Public Calendar, copy the webcal:// link, and paste below.",
      ],
    },
    {
      id: "outlook",
      label: "Outlook / CalDAV",
      defaultName: "Outlook Calendar",
      color: "#6fa68a",
      steps: [
        "In Outlook Web → Settings → Calendar → Shared calendars → Publish a calendar (ICS) and copy the link.",
        "Want two-way phone push? Enable Nextcloud CalDAV under Settings → Integrations.",
      ],
    },
  ];

  let activeProvId = opts.initialProvider || "google";
  let chosenColor = providers[0].color;

  const card = hostEl.createDiv({
    cls: `at-cal-guide-card${opts.compact ? " is-compact" : ""}`,
    attr: { "data-cal-connect-guide": "1" },
  });

  const head = card.createDiv({ cls: "at-cal-guide-head" });
  const titleWrap = head.createDiv({ cls: "at-cal-guide-title-wrap" });
  if (typeof mountAtIcon === "function") mountAtIcon(titleWrap, "link-2", { size: 13.5, accent: true });
  titleWrap.createSpan({ cls: "at-cal-guide-title", text: opts.title || "Connect Your Real Calendar" });

  if (opts.showDismiss !== false) {
    const dismissBtn = head.createEl("button", {
      cls: "at-sec-link at-cal-guide-dismiss",
      text: "Got it",
      attr: { type: "button", "data-action": "dismiss-calendar-guide" },
    });
    dismissBtn.addEventListener("click", async () => {
      if (plugin?.settings) {
        plugin.settings.calendarGuideDismissed = true;
        await plugin.saveSettings?.();
      }
      opts.onDismiss?.();
    });
  }

  card.createDiv({
    cls: "at-cal-guide-sub",
    text: "Events you save here always work offline in your vault. Paste any private iCal / webcal link below to bring your Google, Apple, or Outlook schedule straight into Atelier.",
  });

  const tabs = card.createDiv({
    cls: "at-cal-guide-tabs",
    attr: { role: "tablist", "aria-label": "Calendar providers" },
  });
  const stepsEl = card.createEl("ol", { cls: "at-cal-guide-steps" });

  // Strictly type="url" and type="search" (NEVER type="text") so modal input[type="text"].first() stays Event Title
  const formRow = card.createDiv({ cls: "at-cal-guide-form" });
  const urlInp = formRow.createEl("input", {
    cls: "at-cal-guide-url",
    type: "url",
    attr: {
      "data-field": "cal-feed-url",
      placeholder: "https://calendar.google.com/.../basic.ics or webcal://...",
      "aria-label": "Calendar ICS or webcal URL",
      spellcheck: "false",
    },
  });

  const metaRow = formRow.createDiv({ cls: "at-cal-guide-meta-row" });
  const nameInp = metaRow.createEl("input", {
    cls: "at-cal-guide-name",
    type: "search",
    attr: {
      "data-field": "cal-feed-name",
      placeholder: "Calendar label (e.g., Work, Personal)",
      "aria-label": "Calendar label",
    },
  });

  const colorGroup = metaRow.createDiv({
    cls: "at-cal-guide-colors",
    attr: { role: "group", "aria-label": "Feed color" },
  });
  const swatches = ["#6c9bd2", "#d9844e", "#6fa68a", "#a78bfa", "#d15b6b"];
  const swBtns = [];
  const syncSwatches = () => {
    for (const { btn, hex } of swBtns) {
      btn.classList.toggle("is-active", hex.toLowerCase() === chosenColor.toLowerCase());
      btn.setAttribute("aria-pressed", hex.toLowerCase() === chosenColor.toLowerCase() ? "true" : "false");
    }
  };
  for (const hex of swatches) {
    const sw = colorGroup.createEl("button", {
      cls: "at-cal-guide-swatch",
      attr: { type: "button", title: `Color ${hex}`, "aria-label": `Select color ${hex}` },
    });
    sw.style.background = hex;
    sw.addEventListener("click", () => {
      chosenColor = hex;
      syncSwatches();
    });
    swBtns.push({ btn: sw, hex });
  }

  const connectBtn = metaRow.createEl("button", {
    cls: "at-mini-btn accent at-cal-guide-connect-btn",
    attr: { type: "button", "data-action": "cal-feed-connect" },
  });
  if (typeof setAtButtonContent === "function") setAtButtonContent(connectBtn, "link-2", "Test & Connect", { size: 11.5 });
  else connectBtn.setText("Test & Connect");

  const statusEl = card.createDiv({ cls: "at-cal-guide-status", attr: { role: "status", "aria-live": "polite" } });
  const setStatus = (msg, tone = "") => {
    statusEl.setText(msg || "");
    statusEl.className = `at-cal-guide-status${tone ? ` is-${tone}` : ""}`;
    statusEl.style.display = msg ? "block" : "none";
  };
  setStatus("");

  const tabBtns = new Map();
  const renderProviderTab = (provId) => {
    activeProvId = provId;
    const prov = providers.find((p) => p.id === provId) || providers[0];
    for (const [id, b] of tabBtns.entries()) {
      const on = id === prov.id;
      b.classList.toggle("is-active", on);
      b.setAttribute("aria-selected", on ? "true" : "false");
    }
    stepsEl.empty();
    for (const stepText of prov.steps) {
      stepsEl.createEl("li", { text: stepText });
    }
    if (!nameInp.value.trim()) nameInp.placeholder = `${prov.defaultName} (optional label)`;
    chosenColor = prov.color;
    syncSwatches();
  };

  for (const prov of providers) {
    const tb = tabs.createEl("button", {
      cls: "at-cal-guide-tab",
      text: prov.label,
      attr: {
        type: "button",
        role: "tab",
        "data-cal-provider-tab": prov.id,
        "aria-selected": "false",
      },
    });
    tb.addEventListener("click", () => renderProviderTab(prov.id));
    tabBtns.set(prov.id, tb);
  }
  renderProviderTab(activeProvId);

  let busy = false;
  const doConnect = async () => {
    if (busy) return;
    const rawUrl = urlInp.value.trim();
    const norm =
      typeof CORE !== "undefined" && typeof CORE.normalizeCalendarFeedUrl === "function"
        ? CORE.normalizeCalendarFeedUrl(rawUrl)
        : _normalizeFeedUrlFallback(rawUrl);
    if (!norm || !norm.ok || !norm.url) {
      setStatus(norm?.error || "Enter a valid https:// or webcal:// calendar link.", "error");
      urlInp.focus();
      return;
    }

    const existing = Array.isArray(s.calendarFeeds) ? s.calendarFeeds : [];
    if (existing.some((f) => f && String(f.url || "").trim().toLowerCase() === norm.url.toLowerCase())) {
      setStatus("That calendar feed is already connected.", "error");
      return;
    }

    const activeProv = providers.find((p) => p.id === activeProvId) || providers[0];
    const detectedProv = norm.provider || activeProv.id;
    const labelMap = { google: "Google Calendar", icloud: "Apple iCloud", outlook: "Outlook Calendar", caldav: "CalDAV Calendar", ics: "Subscribed Calendar" };
    const feedName = nameInp.value.trim() || labelMap[detectedProv] || activeProv.defaultName;
    const newFeed = {
      id: `feed-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name: feedName,
      url: norm.url,
      color: chosenColor,
      provider: detectedProv,
      enabled: true,
    };

    busy = true;
    connectBtn.disabled = true;
    setStatus("Testing calendar link…", "pending");
    try {
      let fetchRes = { ok: true, events: [], fetchedAt: Date.now(), error: "" };
      if (typeof plugin?.fetchCalendarFeed === "function") {
        fetchRes = await plugin.fetchCalendarFeed(newFeed);
      }
      if (!fetchRes || !fetchRes.ok) {
        setStatus(fetchRes?.error || "Could not fetch that calendar link. Check the URL and sharing settings.", "error");
        return;
      }

      if (plugin?.settings) {
        if (!Array.isArray(plugin.settings.calendarFeeds)) plugin.settings.calendarFeeds = [];
        plugin.settings.calendarFeeds.push(newFeed);
        if (!plugin.settings.calendarFeedCache || typeof plugin.settings.calendarFeedCache !== "object") {
          plugin.settings.calendarFeedCache = {};
        }
        plugin.settings.calendarFeedCache[newFeed.id] = {
          fetchedAt: fetchRes.fetchedAt || Date.now(),
          error: "",
          events: Array.isArray(fetchRes.events) ? fetchRes.events : [],
        };
        plugin.settings.calendarGuideDismissed = true;
        await plugin.saveSettings?.();
        await plugin.dispatchMutation?.({ paths: [], force: false, originView: view });
      }
      const evCount = Array.isArray(fetchRes.events) ? fetchRes.events.length : 0;
      urlInp.value = "";
      nameInp.value = "";
      setStatus(`Connected ${feedName} · ${evCount} upcoming ${evCount === 1 ? "event" : "events"} loaded.`, "ok");
      new Notice(`Connected ${feedName} (${evCount} events)`);
      opts.onConnected?.(newFeed, fetchRes);
    } catch (err) {
      setStatus(err?.message || "Connection failed. Check network access and try again.", "error");
    } finally {
      busy = false;
      connectBtn.disabled = false;
    }
  };

  connectBtn.addEventListener("click", doConnect);
  urlInp.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      e.preventDefault();
      doConnect();
    }
  });

  const legend = card.createDiv({ cls: "at-cal-guide-legend" });
  legend.createSpan({
    text: "Subscribed feeds sync read-only · Local events always save offline · Two-way CalDAV push lives in Integrations.",
  });
  if (opts.showSettingsLink !== false && view?.app?.setting) {
    const setBtn = legend.createEl("button", {
      cls: "at-sec-link",
      text: "Settings →",
      attr: { type: "button" },
    });
    setBtn.addEventListener("click", () => {
      opts.onOpenSettings?.();
      try {
        view.app.setting.open();
        view.app.setting.openTabById(plugin?.manifest?.id || "atelier-home");
      } catch (_) {}
    });
  }

  return card;
}

class AtelierScheduleModal extends Modal {
  constructor(app, view, opts = {}) {
    super(app);
    this.view = view;
    this.opts = opts;
  }

  onClose() {
    this.opts.onPreviewClose?.(Boolean(this.scheduleSaved));
  }

  onOpen() {
    const { contentEl } = this;
    const { date, startTime = "", endTime = "", defaultTarget = "daily" } = this.opts;
    contentEl.empty();
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");

    const s = this.view?.plugin?.settings || {};
    const tf = s.timeFormat || "12h";
    const df = s.dateFormat || "MMM D";
    const todayIso = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const buildHeaderTitle = (isoDate, sTime, eTime) => {
      const dateLbl = CORE.formatDateDisplay(isoDate || todayIso, df, todayIso, { relative: false });
      const timeFmt = sTime ? CORE.formatTimeRangeDisplay(sTime, eTime || "", tf) : "";
      return `${dateLbl}${timeFmt ? ` · ${timeFmt}` : ""}`;
    };
    const head = contentEl.createDiv({ cls: "at-ed-head" });
    const headTitles = head.createDiv({ cls: "at-ed-head-titles" });
    const eyebrowRow = headTitles.createDiv({ cls: "at-cal-sched-eyebrow-row" });
    const eyebrowEl = eyebrowRow.createDiv({
      cls: "at-modal-eyebrow",
      text: defaultTarget === "event" ? "CALENDAR EVENT" : "SCHEDULE",
    });
    const connectToggleBtn = eyebrowRow.createEl("button", {
      cls: "at-sec-link at-cal-guide-reopen",
      attr: { type: "button", "data-action": "toggle-calendar-guide" },
    });
    const headerTitleEl = headTitles.createEl("h2", { cls: "at-ed-modal-title", text: buildHeaderTitle(date, startTime, endTime) });

    const form = contentEl.createDiv({ cls: "at-modal-form" });

    // First-time Calendar Connect Guide host (contains strictly type="url" & type="search" inputs, never type="text")
    const guideHost = form.createDiv({ cls: "at-cal-guide-host" });
    const connectedFeeds = Array.isArray(s.calendarFeeds) ? s.calendarFeeds : [];
    let guideOpen = defaultTarget === "event" && !s.calendarGuideDismissed && connectedFeeds.length === 0;
    const syncConnectToggleLabel = () => {
      const count = Array.isArray(this.view?.plugin?.settings?.calendarFeeds) ? this.view.plugin.settings.calendarFeeds.length : 0;
      const lbl = guideOpen
        ? "Hide Calendar Guide"
        : count > 0
        ? `${count} ${count === 1 ? "calendar" : "calendars"} linked`
        : "Connect Calendar…";
      if (typeof setAtButtonContent === "function") setAtButtonContent(connectToggleBtn, "link-2", lbl, { size: 11, accent: count > 0 });
      else connectToggleBtn.setText(lbl);
    };
    const renderGuideSlot = () => {
      const isEventNow = destSel ? destSel.value === "event" : defaultTarget === "event";
      connectToggleBtn.style.display = isEventNow ? "inline-flex" : "none";
      syncConnectToggleLabel();
      if (isEventNow && guideOpen) {
        guideHost.style.display = "block";
        renderCalendarConnectGuide(guideHost, this.view, {
          compact: true,
          showDismiss: true,
          onDismiss: () => {
            guideOpen = false;
            renderGuideSlot();
          },
          onConnected: () => {
            syncConnectToggleLabel();
          },
          onOpenSettings: () => this.close(),
        });
      } else {
        guideHost.empty();
        guideHost.style.display = "none";
      }
    };
    connectToggleBtn.addEventListener("click", () => {
      guideOpen = !guideOpen;
      renderGuideSlot();
    });

    const titleLbl = form.createEl("label", { text: defaultTarget === "event" ? "Event Title" : "Task / Time Block" });
    const titleInp = form.createEl("input", {
      type: "text",
      placeholder: defaultTarget === "event" ? "e.g., Studio Shoot, Dentist, Flight..." : "e.g., Film A-roll, Edit video, Deep Work block...",
    });

    const weekStartsOn = s.weekStartsOn || "sunday";
    let dateInp = null;
    let startInp = null;
    let endInp = null;
    const syncSchedHeader = () => {
      headerTitleEl.setText(
        buildHeaderTitle(
          dateInp?.value || date,
          startInp ? startInp.value || "" : startTime,
          endInp ? endInp.value || "" : endTime
        )
      );
    };
    const schedCalHost = form.createDiv({ cls: "at-ed-cal-host" });
    if (typeof buildAtelierDateControl === "function") {
      const schedDateField = form.createDiv({ cls: "at-ed-field" });
      form.insertBefore(schedDateField, schedCalHost);
      const schedDateCtrl = buildAtelierDateControl(schedDateField, schedCalHost, {
        label: "Date",
        placeholder: "Select date",
        value: date || todayIso,
        fieldKey: "date",
        dateFormat: df,
        todayIso,
        weekStartsOn,
        onChange: syncSchedHeader,
      });
      dateInp = schedDateCtrl.input;
    } else {
      form.createEl("label", { text: "Date" });
      dateInp = form.createEl("input", { type: "date" });
      dateInp.value = date || todayIso;
    }

    form.createEl("label", { text: "Time" });
    const dtRow = form.createDiv({ cls: "at-time-pair" });
    startInp = dtRow.createEl("input", { type: "time" });
    startInp.value = startTime;
    endInp = dtRow.createEl("input", { type: "time" });
    endInp.value = endTime;
    dateInp.addEventListener("change", syncSchedHeader);
    const initRange = startTime ? CORE.parseTimeRange(startTime, endTime, 60) : null;
    let trackedDur = initRange ? initRange.durationMin : 60;
    startInp.addEventListener("change", () => {
      const sMin = CORE.timeToMinutes(startInp.value);
      if (sMin < 0) {
        if (!startInp.value) endInp.value = "";
        syncSchedHeader();
        return;
      }
      endInp.value = CORE.minutesToTime(Math.min(1439, sMin + Math.max(15, trackedDur)));
      syncSchedHeader();
    });
    endInp.addEventListener("change", () => {
      const sMin = CORE.timeToMinutes(startInp.value);
      const eMin = CORE.timeToMinutes(endInp.value);
      if (eMin > sMin && sMin >= 0) trackedDur = eMin - sMin;
      syncSchedHeader();
    });

    form.createEl("label", { text: "Destination & Priority" });
    const optRow = form.createDiv({ cls: "at-time-pair" });
    const destSel = optRow.createEl("select", { attr: { "data-field": "schedule-dest" } });
    destSel.createEl("option", { value: "daily", text: "Daily Note (Obsidian)" });
    destSel.createEl("option", { value: "event", text: "Calendar Event" });
    destSel.createEl("option", {
      value: "planify",
      text: "Native Task List",
    });
    destSel.value = defaultTarget;

    const priSel = optRow.createEl("select");
    priSel.createEl("option", { value: "low", text: "Low Priority" });
    priSel.createEl("option", { value: "medium", text: "Normal Priority" });
    priSel.createEl("option", { value: "high", text: "High Priority" });
    priSel.createEl("option", { value: "urgent", text: "Urgent Priority" });

    const planLists = Array.isArray(this.view._cachedData?.planifyLists) ? this.view._cachedData.planifyLists : [];
    const listLbl = form.createEl("label", {
      text: "Task List",
    });
    const listSel = form.createEl("select");
    listSel.createEl("option", { value: "", text: "General / Inbox" });
    for (const ln of planLists) listSel.createEl("option", { value: ln, text: ln });

    // Calendar Event Reminder controls (strictly checkbox + select + textarea — never extra input[type=text])
    const phoneRow = form.createDiv({ cls: "at-phone-push-row" });
    const phoneToggleLbl = phoneRow.createEl("label", { cls: "at-phone-push-toggle" });
    const phoneChk = phoneToggleLbl.createEl("input", { type: "checkbox", attr: { "data-field": "push-phone-calendar" } });
    phoneChk.checked = defaultTarget === "event";
    phoneToggleLbl.createSpan({ text: "Sync as Calendar Event & Reminder" });
    const remSel = phoneRow.createEl("select", {
      cls: "at-phone-rem-select",
      attr: { "data-field": "reminder-min", "aria-label": "Reminder lead time" },
    });
    const defaultRem = Number(s.calendarReminderMinutes ?? 15);
    for (const [rv, rlbl] of [
      ["0", "No alert"],
      ["5", "5m before"],
      ["10", "10m before"],
      ["15", "15m before"],
      ["30", "30m before"],
      ["60", "1h before"],
    ]) {
      remSel.createEl("option", { value: rv, text: rlbl });
    }
    remSel.value = ["0", "5", "10", "15", "30", "60"].includes(String(defaultRem)) ? String(defaultRem) : "15";

    const notesWrap = form.createEl("details", { cls: "at-modal-calm-details at-sched-notes-details" });
    notesWrap.createEl("summary", { cls: "at-modal-calm-summary", text: "Add notes (optional)" });
    const notesTa = notesWrap.createEl("textarea", {
      cls: "at-event-notes-ta",
      attr: { rows: "4", placeholder: "Location, meeting link, or reminder details...", "aria-label": "Event notes" },
    });

    const foot = form.createDiv({ cls: "at-top-actions at-modal-foot" });
    const cancelBtn = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelBtn.addEventListener("click", () => this.close());
    const submit = foot.createEl("button", {
      cls: "mod-cta",
      text: defaultTarget === "event" ? "Save Calendar Event" : "Add to Schedule",
      attr: { type: "button" },
    });

    const syncDestUi = () => {
      const isEvent = destSel.value === "event";
      const showList = destSel.value === "planify" && planLists.length > 0;
      listLbl.style.display = showList ? "block" : "none";
      listSel.style.display = showList ? "block" : "none";
      priSel.style.display = isEvent ? "none" : "";
      if (isEvent) phoneChk.checked = true;
      phoneChk.disabled = isEvent;
      remSel.style.display = phoneChk.checked || Boolean(startInp.value) ? "" : "none";
      notesWrap.style.display = phoneChk.checked ? "block" : "none";
      eyebrowEl.setText(isEvent ? "CALENDAR EVENT" : "SCHEDULE");
      titleLbl.setText(isEvent ? "Event Title" : "Task / Time Block");
      titleInp.placeholder = isEvent
        ? "e.g., Studio Shoot, Dentist, Flight..."
        : "e.g., Film A-roll, Edit video, Deep Work block...";
      submit.setText(isEvent ? "Save Calendar Event" : "Add to Schedule");
      if (isEvent && !this.view?.plugin?.settings?.calendarGuideDismissed && (!Array.isArray(this.view?.plugin?.settings?.calendarFeeds) || this.view.plugin.settings.calendarFeeds.length === 0)) {
        guideOpen = true;
      }
      renderGuideSlot();
    };
    syncDestUi();
    destSel.addEventListener("change", syncDestUi);
    phoneChk.addEventListener("change", syncDestUi);
    startInp.addEventListener("change", syncDestUi);
    let saving = false;
    const commit = async () => {
      if (saving) return;
      const val = titleInp.value.trim();
      if (!val) {
        new Notice("Enter a title first.");
        return;
      }
      saving = true;
      submit.disabled = true;
      try {
        let finalStart = startInp.value || "";
        let finalEnd = endInp.value || "";
        const sMin = CORE.timeToMinutes(finalStart);
        const eMin = CORE.timeToMinutes(finalEnd);
        if (sMin >= 0 && finalEnd && eMin <= sMin) {
          finalEnd = CORE.minutesToTime(Math.min(1439, sMin + Math.max(30, trackedDur)));
        }
        const chosenDate = dateInp.value || date;
        if (chosenDate && this.view.activeTab === "calendar" && this.view.calMode !== "tasks") {
          this.view.selectedDate = chosenDate;
          this.view.calMonth = window.moment(chosenDate).startOf("month");
        }
        if (destSel.value === "event") {
          if (typeof this.view.pushCalendarEventToNextcloud === "function") {
            await this.view.pushCalendarEventToNextcloud({
              title: val,
              date: chosenDate,
              startTime: finalStart,
              endTime: finalStart ? finalEnd : "",
              reminderMin: Number(remSel.value || 0),
              notes: notesTa.value.trim(),
            });
          }
        } else {
          if (destSel.value === "planify" && typeof this.view.addNativeQuickTask === "function") {
            await this.view.addNativeQuickTask(val, {
              defaultList: listSel.value || "Inbox",
              defaultDue: chosenDate,
              overrideStartTime: finalStart,
              overrideEndTime: finalStart ? finalEnd : "",
              overrideRemind: finalStart ? (Number(remSel.value || 0) === 0 ? "off" : Number(remSel.value)) : "",
              overridePriority: priSel.value !== "low" ? priSel.value : "",
            });
          } else {
            await this.view.addScheduledTask({
              text: val,
              date: chosenDate,
              startTime: finalStart,
              endTime: finalStart ? finalEnd : "",
              remind: finalStart ? (Number(remSel.value || 0) === 0 ? "off" : Number(remSel.value)) : "",
              target: destSel.value,
              listName: destSel.value === "planify" ? listSel.value : "",
              priority: priSel.value,
            });
          }
          if (phoneChk.checked && typeof this.view.pushCalendarEventToNextcloud === "function") {
            await this.view.pushCalendarEventToNextcloud({
              title: val,
              date: chosenDate,
              startTime: finalStart,
              endTime: finalStart ? finalEnd : "",
              reminderMin: Number(remSel.value || 0),
              notes: notesTa.value.trim(),
            });
          }
        }
        this.scheduleSaved = true;
        this.close();
      } finally {
        saving = false;
        submit.disabled = false;
      }
    };
    submit.addEventListener("click", commit);
    for (const inp of [titleInp, dateInp, startInp, endInp]) {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") commit();
      });
    }
    setTimeout(() => titleInp.focus(), 40);
  }
}

/* ==========================================================================
   BOOK EDITOR MODAL — Edit Title, Author, Shelf/Category & Grab/Change Cover
   ========================================================================== */
class AtelierBookEditModal extends Modal {
  constructor(app, plugin, book, allCategories, onSaved) {
    super(app);
    this.plugin = plugin;
    this.book = Object.assign({}, book);
    this.allCategories = Array.from(new Set([...(allCategories || []), book.category || "Craft & Reference"].filter(Boolean)));
    this.onSaved = onSaved;
  }

  resolveCoverSrc(relPath) {
    if (!relPath) return "";
    if (/^https?:\/\//i.test(relPath)) return relPath;
    const f = this.app.vault.getAbstractFileByPath(relPath);
    return f ? this.app.vault.getResourcePath(f) : "";
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-book-edit-modal");
    styleAtelierModal(this, this.plugin?.settings?.accentPreset || "copper");

    const head = contentEl.createDiv({ cls: "at-ed-head" });
    const headTitles = head.createDiv({ cls: "at-ed-head-titles" });
    headTitles.createDiv({ cls: "at-modal-eyebrow", text: "LIBRARY" });
    headTitles.createEl("h2", { cls: "at-ed-modal-title", text: "Edit book" });
    const noteLink = head.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
    applyModalBtnIcon(noteLink, "arrow-up-right", "Smart Book Note", { iconPos: "right", size: 12.5 });
    noteLink.addEventListener("click", async () => {
      const f = await this.plugin.ensureSmartBookNote(this.book);
      if (f) {
        this.close();
        await this.app.workspace.getLeaf("tab").openFile(f);
      }
    });

    // Cover Preview + Quick Cover Controls
    const covRow = contentEl.createDiv({ cls: "at-book-edit-cover-row" });
    const previewWrap = covRow.createDiv({ cls: "at-book-edit-preview" });
    let currentCoverPath = this.book.cover_path || "";
    const renderPreview = () => {
      previewWrap.empty();
      const src = this.resolveCoverSrc(currentCoverPath);
      if (src) {
        const img = previewWrap.createEl("img", { cls: "at-book-edit-img", attr: { src, alt: this.book.title || "Cover" } });
        img.addEventListener("error", () => {
          previewWrap.empty();
          previewWrap.createDiv({ cls: "at-book-spine", text: (this.book.title || "Book").slice(0, 32) });
        });
      } else {
        const sp = previewWrap.createDiv({ cls: "at-book-spine" });
        sp.createSpan({ text: (this.book.title || "Book").slice(0, 32) });
        sp.createSpan({ text: this.book.format || "EPUB", attr: { style: "opacity:0.7; font-size:9px;" } });
      }
    };
    renderPreview();

    const covCtrls = covRow.createDiv({ cls: "at-book-edit-cover-ctrls" });
    const covUrlInp = covCtrls.createEl("input", {
      type: "text",
      placeholder: "Paste image URL or vault path (assets/...)",
    });
    covUrlInp.value = currentCoverPath;

    const covBtns = covCtrls.createDiv({ cls: "at-top-actions", attr: { style: "flex-wrap:wrap;" } });
    const autoFetchB = covBtns.createEl("button", { cls: "at-action-btn accent", attr: { type: "button" } });
    applyModalBtnIcon(autoFetchB, "image", "Auto-Fetch Cover", { size: 12.5 });
    const uploadLabel = covBtns.createEl("label", { cls: "at-action-btn", text: "Upload Image..." });
    uploadLabel.style.cursor = "pointer";
    const fileInp = uploadLabel.createEl("input", { type: "file", attr: { accept: "image/*", style: "display:none;" } });
    const clearCovB = covBtns.createEl("button", { cls: "at-action-btn", text: "Clear" });

    covUrlInp.addEventListener("input", () => {
      currentCoverPath = covUrlInp.value.trim();
      renderPreview();
    });

    clearCovB.addEventListener("click", () => {
      currentCoverPath = "";
      covUrlInp.value = "";
      renderPreview();
    });

    fileInp.addEventListener("change", async () => {
      const f = fileInp.files && fileInp.files[0];
      if (!f) return;
      try {
        const buf = await f.arrayBuffer();
        const ext = (f.name.match(/\.(jpg|jpeg|png|webp|avif)$/i)?.[0] || ".jpg").toLowerCase();
        const rel = `assets/book-covers/book-${this.book.slug || Date.now()}${ext}`;
        await this.app.vault.adapter.mkdir("assets/book-covers").catch(() => {});
        if (typeof this.app.vault.adapter.writeBinary === "function") {
          await this.app.vault.adapter.writeBinary(rel, buf);
        } else {
          new Notice("Local binary upload requires desktop Obsidian.");
          return;
        }
        currentCoverPath = rel;
        covUrlInp.value = rel;
        renderPreview();
        new Notice("Cover saved to vault.");
      } catch (e) {
        new Notice(`Cover upload failed: ${e.message}`);
      }
    });

    const form = contentEl.createDiv({ cls: "at-modal-form" });
    form.createEl("label", { text: "Title" });
    const titleInp = form.createEl("input", { type: "text" });
    titleInp.value = this.book.title || "";

    form.createEl("label", { text: "Author" });
    const authorInp = form.createEl("input", { type: "text" });
    authorInp.value = this.book.author || "";

    form.createEl("label", { text: "Shelf / Category" });
    const catSel = form.createEl("select");
    for (const c of this.allCategories) {
      catSel.createEl("option", { value: c, text: c });
    }
    catSel.createEl("option", { value: "__new__", text: "+ Create new shelf..." });
    catSel.value = this.book.category || this.allCategories[0] || "Craft & Reference";

    const newCatInp = form.createEl("input", {
      type: "text",
      placeholder: "New shelf name (e.g., Design & Taste)",
    });
    newCatInp.style.display = "none";
    catSel.addEventListener("change", () => {
      newCatInp.style.display = catSel.value === "__new__" ? "block" : "none";
      if (catSel.value === "__new__") setTimeout(() => newCatInp.focus(), 20);
    });

    autoFetchB.addEventListener("click", async () => {
      autoFetchB.disabled = true;
      autoFetchB.setText("Fetching...");
      const pastedUrl = /^https?:\/\//i.test(covUrlInp.value.trim()) ? covUrlInp.value.trim() : "";
      const rel = await this.plugin.fetchBookCover(this.book.slug, {
        title: titleInp.value.trim() || this.book.title,
        author: authorInp.value.trim() || this.book.author,
        coverUrl: pastedUrl,
      });
      autoFetchB.disabled = false;
      applyModalBtnIcon(autoFetchB, "image", "Auto-Fetch Cover", { size: 12.5 });
      if (rel) {
        currentCoverPath = rel;
        covUrlInp.value = rel;
        renderPreview();
        new Notice("Cover downloaded & linked.");
      } else {
        new Notice("No cover found — paste a direct image URL or upload an image.");
      }
    });

    const foot = form.createDiv({ cls: "at-top-actions at-modal-foot" });
    const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelB.addEventListener("click", () => this.close());
    const saveB = foot.createEl("button", { cls: "mod-cta", text: "Save Changes", attr: { type: "button" } });

    let saving = false;
    const commit = async () => {
      if (saving) return;
      saving = true;
      saveB.disabled = true;
      try {
        const nextTitle = titleInp.value.trim() || this.book.title;
        const nextAuthor = authorInp.value.trim();
        const chosenCat = catSel.value === "__new__" ? (newCatInp.value.trim() || this.book.category || "Craft & Reference") : catSel.value;
        let nextCover = covUrlInp.value.trim();
        if (/^https?:\/\//i.test(nextCover)) {
          const downloaded = await this.plugin.fetchBookCover(this.book.slug, { title: nextTitle, author: nextAuthor, coverUrl: nextCover });
          if (downloaded) nextCover = downloaded;
        }
        await this.plugin.updateBookMetadata(this.book.slug, {
          title: nextTitle,
          author: nextAuthor,
          category: chosenCat,
          cover_path: nextCover,
        });
        new Notice("Book updated.");
        this.close();
        if (this.onSaved) await this.onSaved({ title: nextTitle, author: nextAuthor, category: chosenCat, cover_path: nextCover });
      } finally {
        saving = false;
        saveB.disabled = false;
      }
    };

    saveB.addEventListener("click", commit);
    for (const inp of [titleInp, authorInp, newCatInp]) {
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") commit();
      });
    }
    setTimeout(() => titleInp.focus(), 40);
  }
}

/* ==========================================================================
   SHELVES MANAGER MODAL — Create, Rename, and Merge Book Categories
   ========================================================================== */
class AtelierShelvesModal extends Modal {
  constructor(app, plugin, categoriesWithCounts, onChanged) {
    super(app);
    this.plugin = plugin;
    this.categories = categoriesWithCounts.slice();
    this.onChanged = onChanged;
    this.busy = false;
  }

  onOpen() {
    styleAtelierModal(this, this.plugin?.settings?.accentPreset || "copper");
    this.renderList();
  }

  renderList() {
    const { contentEl } = this;
    contentEl.empty();
    const head = contentEl.createDiv({ cls: "at-panel-head at-modal-head" });
    head.createEl("h2", { text: "Manage Shelves" });

    const list = contentEl.createDiv({ cls: "at-shelves-mgr-list" });
    for (const [name, count] of this.categories) {
      const row = list.createDiv({ cls: "at-shelf-mgr-row" });
      const inp = row.createEl("input", { type: "text", cls: "at-shelf-mgr-inp" });
      inp.value = name;
      row.createSpan({ cls: "at-planify-count", text: String(count) });

      const saveB = row.createEl("button", { cls: "at-mini-btn", text: "Rename", attr: { type: "button" } });
      const doRename = async () => {
        if (this.busy) return;
        const next = inp.value.trim();
        if (!next || next === name) return;
        this.busy = true;
        saveB.disabled = true;
        try {
          await this.plugin.renameShelfCategory(name, next);
          new Notice(`Shelf renamed: ${name} → ${next}`);
          this.categories = this.categories.map(([c, n]) => (c === name ? [next, n] : [c, n]));
          if (this.onChanged) await this.onChanged(name, next);
          this.renderList();
        } finally {
          this.busy = false;
        }
      };
      saveB.addEventListener("click", doRename);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") doRename();
      });

      if (this.categories.length > 1) {
        const delB = row.createEl("button", {
          cls: "at-mini-btn at-ico-btn",
          attr: { type: "button", title: "Remove shelf (moves books to another shelf)", "aria-label": "Remove shelf" },
        });
        if (!mountModalIcon(delB, "close", { size: 12 })) delB.setText("×");
        delB.addEventListener("click", async () => {
          if (this.busy) return;
          this.busy = true;
          delB.disabled = true;
          try {
            const fallback = (this.categories.find(([c]) => c !== name) || ["Craft & Reference"])[0];
            const movedCount = count || 0;
            await this.plugin.deleteShelfCategory(name, fallback);
            new Notice(`Removed "${name}" → moved books to "${fallback}"`);
            this.categories = this.categories
              .filter(([c]) => c !== name)
              .map(([c, n]) => (c === fallback ? [c, n + movedCount] : [c, n]));
            if (this.onChanged) await this.onChanged(name, fallback);
            this.renderList();
          } finally {
            this.busy = false;
          }
        });
      }
    }

    const addRow = contentEl.createDiv({ cls: "at-inline-add", attr: { style: "margin-top:14px;" } });
    const addInp = addRow.createEl("input", { cls: "at-inline-input", type: "text", placeholder: "New shelf name..." });
    const addBtn = addRow.createEl("button", { cls: "at-action-btn accent", text: "+ Add Shelf", attr: { type: "button" } });
    const addShelf = async () => {
      if (this.busy) return;
      const val = addInp.value.trim();
      if (!val) return;
      this.busy = true;
      addBtn.disabled = true;
      try {
        await this.plugin.addCustomShelfCategory(val);
        if (!this.categories.some(([c]) => c === val)) this.categories.push([val, 0]);
        addInp.value = "";
        new Notice(`Added shelf: ${val}`);
        if (this.onChanged) await this.onChanged("", val);
        this.renderList();
      } finally {
        this.busy = false;
      }
    };
    addBtn.addEventListener("click", addShelf);
    addInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") addShelf();
    });

    const foot = contentEl.createDiv({ cls: "at-top-actions at-modal-foot" });
    const doneBtn = foot.createEl("button", { cls: "at-action-btn", text: "Done", attr: { type: "button" } });
    doneBtn.addEventListener("click", () => this.close());
  }
}

/* ==========================================================================
   SCRIPT INSPECTOR MODAL — Quick-Edit Channel, Stage, Format, Due, Storyboard, Rename & Move
   ========================================================================== */
class AtelierScriptModal extends Modal {
  constructor(app, view, item, canvases = []) {
    super(app);
    this.view = view;
    this.item = item;
    this.canvases = Array.isArray(canvases) ? canvases : [];
  }

  onOpen() {
    const { contentEl } = this;
    const item = this.item;
    contentEl.empty();
    contentEl.addClass("at-script-modal");
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");

    const head = contentEl.createDiv({ cls: "at-ed-head" });
    const headTitles = head.createDiv({ cls: "at-ed-head-titles" });
    headTitles.createDiv({ cls: "at-modal-eyebrow", text: "CONTENT STUDIO" });
    headTitles.createEl("h2", { cls: "at-ed-modal-title", text: "Script Inspector" });
    const headActs = head.createDiv({ cls: "at-top-actions", attr: { style: "gap:10px;" } });
    const tpBtn = headActs.createEl("button", {
      cls: "at-mini-btn",
      attr: { type: "button", title: `Open Script Peek & Teleprompter (${getAtShiftEnter()})` },
    });
    applyModalBtnIcon(tpBtn, "play", "Teleprompter", { size: 11.5 });
    tpBtn.addEventListener("click", () => {
      this.close();
      this.view.openTeleprompterModal(item, "teleprompter");
    });
    const openBtn = headActs.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
    applyModalBtnIcon(openBtn, "arrow-up-right", "Open Note", { iconPos: "right", size: 12.5 });
    openBtn.addEventListener("click", () => {
      this.close();
      this.view.openPath(item.path, true);
    });

    const dur = CORE.estimateSpeakDuration(item.wordCount, item.format);
    const readiness = CORE.computeScriptReadiness(item);
    const metaStrip = contentEl.createDiv({ cls: "at-script-inspector-meta" });
    const runtimeTxt = dur.label
      ? `${dur.label}${dur.overShortLimit ? " · >60s" : ""} · ${(item.wordCount || 0).toLocaleString()}w`
      : item.wordCount > 0
      ? `${item.wordCount.toLocaleString()}w`
      : "Draft";
    metaStrip.createSpan({
      cls: `at-speak-badge${dur.overShortLimit ? " warn" : ""}`,
      text: runtimeTxt,
      attr: { title: dur.overShortLimit ? "Exceeds 60s Short pacing target (150 wpm)" : "Estimated spoken duration at 150 wpm" },
    });
    const rDots = metaStrip.createSpan({ cls: "at-ready-dots", attr: { title: readiness.summary } });
    for (const [ok, lbl] of [[readiness.hook, "Hook"], [readiness.length, "Length"], [readiness.canvas, "Canvas"]]) {
      rDots.createSpan({ cls: `at-ready-dot${ok ? " on" : ""}`, attr: { title: `${lbl}: ${ok ? "Ready" : "Pending"}` } });
    }
    metaStrip.createSpan({ cls: "at-panel-meta", text: readiness.summary });

    const form = contentEl.createDiv({ cls: "at-modal-form" });

    // Editable Title (renames file via app.fileManager.renameFile)
    form.createEl("label", { text: "Title" });
    const titleInp = form.createEl("input", { type: "text" });
    titleInp.value = item.isUntitled && item.firstHeading ? item.firstHeading : item.name;

    // Channel + Format row
    const row1 = form.createDiv({ cls: "at-script-modal-row" });
    const chCol = row1.createDiv();
    chCol.createEl("label", { text: "Channel" });
    const chSel = chCol.createEl("select");
    const configuredChannels =
      Array.isArray(this.view.plugin.settings.channels) && this.view.plugin.settings.channels.length > 0
        ? this.view.plugin.settings.channels
        : DEFAULT_CHANNELS;
    for (const ch of configuredChannels) {
      chSel.createEl("option", { value: ch.id, text: ch.name });
    }
    chSel.value = configuredChannels.some((c) => c.id === item.channel) ? item.channel : configuredChannels[0].id;

    const fmtCol = row1.createDiv();
    fmtCol.createEl("label", { text: "Format" });
    const fmtSel = fmtCol.createEl("select");
    fmtSel.createEl("option", { value: "longform", text: "Longform" });
    fmtSel.createEl("option", { value: "short", text: "Short" });
    fmtSel.value = item.format === "short" ? "short" : "longform";

    // Stage + Due row
    const row2 = form.createDiv({ cls: "at-script-modal-row" });
    const stCol = row2.createDiv();
    stCol.createEl("label", { text: "Stage" });
    const stageSel = stCol.createEl("select");
    for (const [v, lbl] of [
      ["idea", "Idea"],
      ["script", "Scripting"],
      ["ready-to-shoot", "Ready to Shoot"],
      ["ongoing", "In Production"],
      ["published", "Published"],
    ]) {
      stageSel.createEl("option", { value: v, text: lbl });
    }
    stageSel.value = CORE.CANONICAL_STAGES.includes(item.status) ? item.status : "idea";

    const dueCol = row2.createDiv({ cls: "at-ed-field" });
    const scriptCalHost = form.createDiv({ cls: "at-ed-cal-host" });
    const df = this.view?.plugin?.settings?.dateFormat || "MMM D";
    const weekStartsOn = this.view?.plugin?.settings?.weekStartsOn || "sunday";
    let dueInp = null;
    if (typeof buildAtelierDateControl === "function") {
      const dueCtrl = buildAtelierDateControl(dueCol, scriptCalHost, {
        label: "Due Date",
        placeholder: "No date",
        value: item.due || "",
        fieldKey: "due",
        dateFormat: df,
        weekStartsOn,
      });
      dueInp = dueCtrl.input;
    } else {
      dueCol.createEl("label", { text: "Due Date" });
      const dueWrap = dueCol.createDiv({ cls: "at-script-inline-ctrl" });
      dueInp = dueWrap.createEl("input", { type: "date" });
      dueInp.value = item.due || "";
      const clearDueB = dueWrap.createEl("button", { cls: "at-mini-btn", text: "Clear", attr: { type: "button" } });
      clearDueB.addEventListener("click", () => {
        dueInp.value = "";
      });
    }

    // Series (optional)
    form.createEl("label", { text: "Series" });
    const seriesInp = form.createEl("input", { type: "text", placeholder: "Optional (e.g., Studio Lab, Deep Dives)" });
    seriesInp.value = item.series || "";

    // Tags (with live Obsidian-valid slug preview & automatic invalid-tag repair hint)
    const scriptFileRef = item.file || (item.path ? this.app.vault.getAbstractFileByPath(item.path) : null);
    const liveFmTags = scriptFileRef ? this.app.metadataCache?.getFileCache?.(scriptFileRef)?.frontmatter?.tags : null;
    const initialRawTags = Array.isArray(liveFmTags)
      ? liveFmTags.map((x) => String(x ?? "").trim()).filter(Boolean)
      : typeof liveFmTags === "string" && liveFmTags.trim()
      ? liveFmTags.split(/[,;\r\n]+/).map((x) => x.trim()).filter(Boolean)
      : Array.isArray(item.rawTags) && item.rawTags.length > 0
      ? item.rawTags
      : Array.isArray(item.tags)
      ? item.tags
      : [];
    const hadInvalidScriptTags = initialRawTags.some((t) => !CORE.isValidObsidianTag(t));
    const scriptTagsCtrl = mountAtelierTagInput(form, {
      label: hadInvalidScriptTags ? "Tags (auto-cleaning invalid Obsidian tags on save)" : "Tags (comma-separated · Optional)",
      placeholder: "edc, everyday-carry, minimal-tech, sony-a7cii",
      value: initialRawTags,
      numericPrefix: "tag-",
      ariaLabel: "Script Tags",
      onEnter: () => commit(),
    });

    // Storyboard pairing control
    form.createEl("label", { text: "Storyboard Canvas" });
    const sbWrap = form.createDiv({ cls: "at-script-inline-ctrl" });
    const sbSel = sbWrap.createEl("select");
    sbSel.createEl("option", { value: "", text: "None" });
    const sortedCanvases = this.canvases.slice().sort((a, b) => {
      const aSug = item.suggestedCanvas && a.path === item.suggestedCanvas.path ? -1 : 0;
      const bSug = item.suggestedCanvas && b.path === item.suggestedCanvas.path ? -1 : 0;
      if (aSug !== bSug) return aSug - bSug;
      return (b.nodeCount || 0) - (a.nodeCount || 0) || a.name.localeCompare(b.name);
    });
    for (const cv of sortedCanvases) {
      const isSug = !item.linkedCanvas && item.suggestedCanvas && cv.path === item.suggestedCanvas.path;
      const shots = cv.nodeCount > 0 ? ` · ${cv.nodeCount} shots` : " · Blank";
      sbSel.createEl("option", {
        value: cv.path,
        text: `${isSug ? "★ " : ""}${cv.name}${shots}`,
      });
    }
    if (item.linkedCanvas?.path) sbSel.value = item.linkedCanvas.path;

    const newSbBtn = sbWrap.createEl("button", {
      cls: "at-mini-btn",
      attr: { type: "button" },
    });
    const syncSbBtn = () => {
      if (sbSel.value) applyModalBtnIcon(newSbBtn, "arrow-up-right", "Open", { iconPos: "right", size: 12 });
      else applyModalBtnIcon(newSbBtn, "plus", "Canvas", { size: 12 });
    };
    syncSbBtn();
    newSbBtn.addEventListener("click", async () => {
      if (sbSel.value) {
        this.close();
        await this.view.openPath(sbSel.value, true);
      } else {
        const cleanTitle = titleInp.value.trim() || item.name;
        this.close();
        await this.view.createStoryboardCanvas(cleanTitle, item);
      }
    });
    sbSel.addEventListener("change", syncSbBtn);

    // Pin toggle
    const pinRow = form.createDiv({ cls: "at-script-check-row" });
    const pinChk = pinRow.createEl("input", { type: "checkbox" });
    const pinnedList = Array.isArray(this.view.plugin.settings.pinnedContentPaths)
      ? this.view.plugin.settings.pinnedContentPaths
      : [];
    pinChk.checked = Boolean(item.pinned || item.isPinned || pinnedList.includes(item.path));
    pinRow.createEl("span", { text: "Pin to Home" });

    // Canonical Location bar (updates live as channel/format change)
    const locBar = form.createDiv({ cls: "at-script-loc-bar" });
    const locText = locBar.createSpan({ cls: "at-script-loc-path" });
    const moveChkWrap = locBar.createEl("label", { cls: "at-script-move-toggle" });
    const moveChk = moveChkWrap.createEl("input", { type: "checkbox" });
    const moveLbl = moveChkWrap.createSpan({ text: "Move to canonical folder" });

    const normFolder = (dir) => String(dir || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    const rawItemFolder =
      item.folder || (item.path && item.path.includes("/") ? item.path.slice(0, item.path.lastIndexOf("/")) : "");
    const curFolder = normFolder(rawItemFolder);
    const curFolderLower = curFolder.toLowerCase();
    const curParentLeafLower = curFolderLower.includes("/") ? curFolderLower.slice(curFolderLower.lastIndexOf("/") + 1) : curFolderLower;

    const syncLocBar = () => {
      const targetFolder = normFolder(
        CORE.resolveCanonicalScriptFolder(chSel.value, fmtSel.value, this.view?.plugin?.settings)
      );
      const targetLower = targetFolder.toLowerCase();
      const targetLeafLower = targetLower.includes("/") ? targetLower.slice(targetLower.lastIndexOf("/") + 1) : targetLower;
      const alreadyInTarget =
        Boolean(targetLower) &&
        (curFolderLower === targetLower ||
          (curParentLeafLower && targetLeafLower && curParentLeafLower === targetLeafLower && curFolderLower.includes("/scripts/")) ||
          (targetLower.endsWith("/scripts/shorts/shoot") &&
            (curFolderLower.startsWith(`${targetLower}/`) ||
              (stageSel.value === "published" && curFolderLower.endsWith("/scripts/shorts/posted")))));
      locText.setText(alreadyInTarget ? (curFolder || targetFolder) : `${curFolder} → ${targetFolder}`);
      moveChkWrap.style.setProperty("display", alreadyInTarget ? "none" : "inline-flex", "important");
      moveChkWrap.hidden = alreadyInTarget;
      moveLbl.setText(`Move → ${targetFolder.split("/").pop()}/`);
      if (alreadyInTarget) moveChk.checked = false;
    };
    syncLocBar();
    chSel.addEventListener("change", () => {
      if (chSel.value === "shorts") fmtSel.value = "short";
      syncLocBar();
    });
    fmtSel.addEventListener("change", syncLocBar);
    stageSel.addEventListener("change", syncLocBar);

    // Actions footer (with safe 2-step Move to Trash)
    const actions = form.createDiv({ cls: "at-modal-foot split" });
    const leftActs = actions.createDiv({ cls: "at-top-actions" });
    let confirmTrash = false;
    const trashBtn = leftActs.createEl("button", {
      cls: "at-action-btn at-btn-danger",
      text: "Trash Script",
      attr: { type: "button", title: "Move script note safely to Trash" },
    });
    trashBtn.addEventListener("click", async () => {
      if (!confirmTrash) {
        confirmTrash = true;
        trashBtn.setText("Confirm Trash?");
        setTimeout(() => {
          if (trashBtn.isConnected) {
            confirmTrash = false;
            trashBtn.setText("Trash Script");
          }
        }, 3500);
        return;
      }
      const f = this.app.vault.getAbstractFileByPath(item.path);
      if (f) {
        this.view.plugin.recordSelfWrite(item.path);
        await this.app.vault.trash(f, true);
        this.close();
        await this.view.plugin.dispatchMutation({ paths: [item.path], originView: this.view, force: true });
        new Notice(`Moved "${item.name}" to Trash.`);
      }
    });

    const rightActs = actions.createDiv({ cls: "at-top-actions" });
    const cancelBtn = rightActs.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelBtn.addEventListener("click", () => this.close());
    const saveBtn = rightActs.createEl("button", { cls: "mod-cta", text: "Save Changes", attr: { type: "button" } });

    let saving = false;
    const commit = async () => {
      if (saving) return;
      saving = true;
      saveBtn.disabled = true;
      try {
        const nextTitle = titleInp.value.trim();
        const selectedCv = this.canvases.find((c) => c.path === sbSel.value) || null;
        const targetFolder = moveChk.checked
          ? CORE.resolveCanonicalScriptFolder(chSel.value, fmtSel.value, this.view?.plugin?.settings)
          : "";
        const nextTags = scriptTagsCtrl.getTags();
        const tagsChanged =
          hadInvalidScriptTags ||
          nextTags.join("|") !== initialRawTags.join("|");
        await this.view.updateScriptMetadata(item, {
          newTitle: nextTitle && nextTitle !== item.name ? nextTitle : "",
          channel: chSel.value,
          format: fmtSel.value,
          status: stageSel.value,
          due: dueInp.value.trim(),
          series: seriesInp.value.trim(),
          storyboard: selectedCv ? `[[${selectedCv.name}.canvas]]` : "",
          pinned: pinChk.checked,
          moveToFolder: targetFolder,
        });
        if (tagsChanged) {
          const cleanName = nextTitle ? nextTitle.replace(/[\\/:*?"<>|]/g, "").trim() : item.name;
          const destFolder = targetFolder || item.folder;
          const resolvedPath = destFolder ? `${destFolder}/${cleanName}.md` : `${cleanName}.md`;
          const targetFile =
            this.app.vault.getAbstractFileByPath(resolvedPath) ||
            this.app.vault.getAbstractFileByPath(item.path) ||
            item.file;
          if (targetFile && this.app.fileManager?.processFrontMatter) {
            this.view.plugin.recordSelfWrite(targetFile.path);
            await this.app.fileManager.processFrontMatter(targetFile, (fm) => {
              if (nextTags.length > 0) fm.tags = nextTags;
              else delete fm.tags;
            });
            await this.view.plugin.dispatchMutation({
              paths: [targetFile.path],
              originView: this.view,
              force: true,
              fmPatches: { [targetFile.path]: { tags: nextTags } },
            });
          }
        }
        this.close();
      } finally {
        saving = false;
        saveBtn.disabled = false;
      }
    };

    saveBtn.addEventListener("click", commit);
    titleInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") commit();
    });
    seriesInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") commit();
    });
    setTimeout(() => titleInp.focus(), 40);
  }
}

/* ==========================================================================
   SCRIPT PEEK & TELEPROMPTER MODAL — StudioBinder Runtime + Auto-Scroll Cue View
   ========================================================================== */
class AtelierTeleprompterModal extends Modal {
  constructor(app, view, item, initialMode = "teleprompter") {
    super(app);
    this.view = view;
    this.item = item;
    this.mode = initialMode === "peek" ? "peek" : "teleprompter";
    this.wpm = 150;
    this.fontSize = 34;
    this.mirrored = false;
    this.playing = false;
    this._rafId = 0;
    this._lastTs = 0;
    this._scrollCarry = 0;
    this._bodyText = "";
    this._stageEl = null;
    this._playBtn = null;
    this._wpmLbl = null;
    this._durBadgeEl = null;
    this._sizeLbl = null;
    this._mirrorBtn = null;
    this._closed = false;
    this._kbAbortCtrl = null;
    this._onKeyDown = (e) => this.handleKey(e);
  }

  async onOpen() {
    this._closed = false;
    const { contentEl, modalEl } = this;
    contentEl.empty();
    contentEl.addClass("at-tp-modal-body");
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");
    if (modalEl) modalEl.addClass("at-tp-modal");

    try {
      const f = this.item?.file || (this.item?.path ? this.app.vault.getAbstractFileByPath(this.item.path) : null);
      if (f) {
        const raw = await this.app.vault.read(f);
        this._bodyText = CORE.extractBodyWithoutFrontmatter(raw);
      }
    } catch (_) {
      this._bodyText = "";
    }

    if (this._closed) return;
    this.renderUi();
    if (this._kbAbortCtrl) {
      try { this._kbAbortCtrl.abort(); } catch (_) {}
    }
    this._kbAbortCtrl = typeof AbortController === "function" ? new AbortController() : null;
    window.addEventListener(
      "keydown",
      this._onKeyDown,
      this._kbAbortCtrl ? { capture: true, signal: this._kbAbortCtrl.signal } : true
    );
  }

  onClose() {
    this._closed = true;
    this.stopScroll();
    if (this._kbAbortCtrl) {
      try { this._kbAbortCtrl.abort(); } catch (_) {}
      this._kbAbortCtrl = null;
    }
    window.removeEventListener("keydown", this._onKeyDown, true);
  }

  updateWpmUi() {
    if (this._wpmLbl) this._wpmLbl.setText(`${this.wpm} wpm`);
    if (this._durBadgeEl && this.item) {
      const dur = CORE.estimateSpeakDuration(this.item.wordCount, this.item.format, this.wpm);
      const txt = dur.label
        ? `${dur.label}${dur.overShortLimit ? " · >60s" : ""} · ${(this.item.wordCount || 0).toLocaleString()}w`
        : this.item.wordCount > 0
        ? `${this.item.wordCount.toLocaleString()}w`
        : "Draft";
      this._durBadgeEl.setText(txt);
      this._durBadgeEl.toggleClass("warn", Boolean(dur.overShortLimit));
      this._durBadgeEl.setAttribute(
        "title",
        dur.overShortLimit
          ? `Exceeds 60s Short pacing target (${this.wpm} wpm)`
          : `Estimated spoken duration at ${this.wpm} wpm`
      );
    }
  }

  adjustFontSize(delta) {
    this.fontSize = Math.max(22, Math.min(52, this.fontSize + delta));
    if (this._sizeLbl) this._sizeLbl.setText(`${this.fontSize}px`);
    if (this._stageEl) this._stageEl.style.setProperty("--at-tp-size", `${this.fontSize}px`);
  }

  stopScroll() {
    this.playing = false;
    if (this._rafId) {
      cancelAnimationFrame(this._rafId);
      this._rafId = 0;
    }
    this._lastTs = 0;
    if (this._playBtn) {
      applyModalBtnIcon(this._playBtn, "play", "Play", { size: 12 });
      this._playBtn.toggleClass("active", false);
    }
  }

  togglePlay() {
    if (this.mode !== "teleprompter") {
      this.mode = "teleprompter";
      this.renderUi();
    }
    if (this.playing) {
      this.stopScroll();
      return;
    }
    if (this._stageEl) {
      const maxScroll = this._stageEl.scrollHeight - this._stageEl.clientHeight;
      if (maxScroll <= 0) {
        this.stopScroll();
        return;
      }
      if (this._stageEl.scrollTop >= maxScroll - 2) {
        this._stageEl.scrollTop = 0;
      }
    }
    this.playing = true;
    this._lastTs = 0;
    if (this._playBtn) {
      applyModalBtnIcon(this._playBtn, "pause", "Pause", { size: 12 });
      this._playBtn.toggleClass("active", true);
    }
    const step = (ts) => {
      if (!this.playing || !this._stageEl) return;
      const maxScroll = this._stageEl.scrollHeight - this._stageEl.clientHeight;
      if (maxScroll <= 0 || this._stageEl.scrollTop >= maxScroll - 2) {
        this.stopScroll();
        return;
      }
      if (!this._lastTs) this._lastTs = ts;
      const dt = Math.min(0.1, (ts - this._lastTs) / 1000);
      this._lastTs = ts;
      // Scale px/sec proportionally to WPM and font size (~9 words per line at 34px)
      const wordsPerLine = Math.max(4, Math.round(640 / (this.fontSize * 0.56)));
      const linePx = this.fontSize * 1.62;
      const pxPerSec = (this.wpm / 60 / wordsPerLine) * linePx;
      this._scrollCarry += pxPerSec * dt;
      if (this._scrollCarry >= 0.5) {
        const move = Math.floor(this._scrollCarry);
        this._scrollCarry -= move;
        this._stageEl.scrollTop += move;
      }
      if (this._stageEl.scrollTop >= maxScroll - 2) {
        this.stopScroll();
        return;
      }
      this._rafId = requestAnimationFrame(step);
    };
    this._rafId = requestAnimationFrame(step);
  }

  handleKey(e) {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      this.close();
      return;
    }
    const tag = (e.target?.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
    if (this.mode !== "teleprompter") return;
    if (e.key === " ") {
      e.preventDefault();
      e.stopPropagation();
      if (document.activeElement && this.modalEl?.contains(document.activeElement) && document.activeElement.tagName === "BUTTON") {
        document.activeElement.blur();
      }
      this.togglePlay();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      this.wpm = Math.min(200, this.wpm + 10);
      this.updateWpmUi();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      this.wpm = Math.max(110, this.wpm - 10);
      this.updateWpmUi();
    } else if (e.key === "+" || e.key === "=") {
      e.preventDefault();
      this.adjustFontSize(3);
    } else if (e.key === "-" || e.key === "_") {
      e.preventDefault();
      this.adjustFontSize(-3);
    } else if (e.key === "m" || e.key === "M") {
      e.preventDefault();
      this.mirrored = !this.mirrored;
      if (this._stageEl) this._stageEl.toggleClass("mirrored", this.mirrored);
      if (this._mirrorBtn) this._mirrorBtn.toggleClass("active", this.mirrored);
    } else if (e.key === "r" || e.key === "R") {
      e.preventDefault();
      this.stopScroll();
      if (this._stageEl) this._stageEl.scrollTop = 0;
    }
  }

  renderTextWithCues(parentEl, lineText) {
    const clean = String(lineText || "")
      .replace(/!\[\[[^\]]+\]\]/g, "")
      .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[*_`~]/g, "")
      .trim();
    if (!clean) return;
    const cueRe = /(\[(?:B-?ROLL|PAUSE|CUT|SFX|MUSIC|GFX|ZOOM|BEAT|TITLE|NOTE|SHOT)[^\]]*\])/gi;
    const parts = clean.split(cueRe);
    for (const part of parts) {
      if (!part) continue;
      if (cueRe.test(part)) {
        parentEl.createSpan({ cls: "at-tp-cue", text: part });
      } else {
        parentEl.appendChild(document.createTextNode(part));
      }
      cueRe.lastIndex = 0;
    }
  }

  renderUi() {
    const { contentEl } = this;
    this.stopScroll();
    contentEl.empty();
    this._durBadgeEl = null;

    const item = this.item || {};
    const title = normalizeTitle(item.isUntitled && item.firstHeading ? item.firstHeading : item.name || "Untitled Script");
    const dur = CORE.estimateSpeakDuration(item.wordCount, item.format, this.wpm);
    const readiness = CORE.computeScriptReadiness(item);
    const hook = item.hook || CORE.extractScriptHook(this._bodyText);
    const outline = Array.isArray(item.outline) && item.outline.length > 0 ? item.outline : CORE.extractScriptOutline(this._bodyText);

    const head = contentEl.createDiv({ cls: "at-panel-head at-modal-head at-tp-head" });
    const titleBox = head.createDiv({ cls: "at-tp-title-box" });
    titleBox.createEl("h2", { text: title });
    const subRow = titleBox.createDiv({ cls: "at-tp-sub-row" });
    if (dur.label || item.wordCount > 0) {
      this._durBadgeEl = subRow.createSpan({
        cls: `at-speak-badge${dur.overShortLimit ? " warn" : ""}`,
        text: dur.label
          ? `${dur.label}${dur.overShortLimit ? " · >60s" : ""} · ${(item.wordCount || 0).toLocaleString()}w`
          : `${(item.wordCount || 0).toLocaleString()}w`,
        attr: {
          title: dur.overShortLimit
            ? `Exceeds 60s Short pacing target (${this.wpm} wpm)`
            : `Estimated spoken duration at ${this.wpm} wpm`,
        },
      });
    }
    const rDots = subRow.createSpan({ cls: "at-ready-dots", attr: { title: readiness.summary } });
    for (const ok of [readiness.hook, readiness.length, readiness.canvas]) {
      rDots.createSpan({ cls: `at-ready-dot${ok ? " on" : ""}` });
    }

    const headRight = head.createDiv({ cls: "at-top-actions", attr: { style: "gap:8px;" } });
    const modeSeg = headRight.createDiv({ cls: "at-seg-group at-seg-compact" });
    for (const [mk, ml] of [["peek", "Peek"], ["teleprompter", "Teleprompter"]]) {
      const mb = modeSeg.createEl("button", {
        cls: `at-seg-btn${this.mode === mk ? " active" : ""}`,
        text: ml,
        attr: { type: "button" },
      });
      mb.addEventListener("click", () => {
        if (this.mode === mk) return;
        this.mode = mk;
        this.renderUi();
      });
    }
    const editNoteB = headRight.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
    applyModalBtnIcon(editNoteB, "arrow-up-right", "Edit Note", { iconPos: "right", size: 12 });
    editNoteB.addEventListener("click", () => {
      this.close();
      if (item.path) this.view.openPath(item.path, true);
    });

    if (this.mode === "peek") {
      const peekWrap = contentEl.createDiv({ cls: "at-tp-peek" });
      peekWrap.createSpan({ cls: "at-panel-meta", text: "HOOK" });
      peekWrap.createDiv({
        cls: "at-tp-peek-hook",
        text: hook || "No hook drafted yet — open note to draft your opening beat.",
      });
      if (outline.length > 0) {
        peekWrap.createSpan({ cls: "at-panel-meta", text: "OUTLINE" });
        const ol = peekWrap.createEl("ul", { cls: "at-tp-outline" });
        for (const h of outline) {
          ol.createEl("li", { cls: `lvl-${h.level}`, text: h.text });
        }
      }
      peekWrap.createSpan({ cls: "at-panel-meta", text: `READINESS · ${readiness.summary}` });
      const foot = contentEl.createDiv({ cls: "at-top-actions at-modal-foot" });
      const inspectB = foot.createEl("button", { cls: "at-action-btn", text: "Inspect Metadata", attr: { type: "button" } });
      inspectB.addEventListener("click", () => {
        this.close();
        this.view.openScriptInspector(item);
      });
      const goTp = foot.createEl("button", { cls: "mod-cta", attr: { type: "button" } });
      applyModalBtnIcon(goTp, "play", "Start Teleprompter", { size: 12 });
      goTp.addEventListener("click", () => {
        this.mode = "teleprompter";
        this.renderUi();
      });
      return;
    }

    // TELEPROMPTER MODE
    const stageWrap = contentEl.createDiv({ cls: "at-tp-stage-wrap" });
    stageWrap.createDiv({ cls: "at-tp-eyeline" });
    const stage = stageWrap.createDiv({ cls: `at-tp-stage${this.mirrored ? " mirrored" : ""}` });
    stage.style.setProperty("--at-tp-size", `${this.fontSize}px`);
    this._stageEl = stage;

    const inner = stage.createDiv({ cls: "at-tp-content" });
    if (hook) {
      const hk = inner.createDiv({ cls: "at-tp-hook-lead" });
      hk.createSpan({ cls: "at-panel-meta", text: "HOOK" });
      const hkP = hk.createEl("p");
      this.renderTextWithCues(hkP, hook);
    }

    const blocks = CORE.cleanScriptForTeleprompter(this._bodyText || "");
    const normHook = hook ? hook.toLowerCase().replace(/…$/, "").trim() : "";
    let skippedDupHook = false;
    let renderedCount = 0;
    for (const blk of blocks) {
      if (blk.kind === "heading") {
        inner.createEl("h3", { cls: "at-tp-section", text: blk.text });
        renderedCount++;
      } else {
        if (
          !skippedDupHook &&
          normHook &&
          normHook.length >= 16 &&
          blk.text.toLowerCase().startsWith(normHook.slice(0, Math.min(36, normHook.length)))
        ) {
          skippedDupHook = true;
          continue;
        }
        const p = inner.createEl("p", { cls: "at-tp-para" });
        this.renderTextWithCues(p, blk.text);
        renderedCount++;
      }
    }
    if (renderedCount === 0 && !hook) {
      inner.createEl("p", { cls: "at-tp-para at-tp-empty", text: "No spoken lines drafted yet — click Edit Note to start writing." });
    }

    // Bottom Control Dock
    const dock = contentEl.createDiv({ cls: "at-tp-dock" });
    const leftDock = dock.createDiv({ cls: "at-top-actions", attr: { style: "gap:8px;" } });
    this._playBtn = leftDock.createEl("button", { cls: "at-action-btn accent", attr: { type: "button", title: "Play / Pause (Space)" } });
    applyModalBtnIcon(this._playBtn, "play", "Play", { size: 12 });
    this._playBtn.addEventListener("click", () => {
      this._playBtn.blur();
      this.togglePlay();
    });

    const resetBtn = leftDock.createEl("button", { cls: "at-action-btn", attr: { type: "button", title: "Reset to top (R)" } });
    applyModalBtnIcon(resetBtn, "restore", "Top", { size: 12 });
    resetBtn.addEventListener("click", () => {
      resetBtn.blur();
      this.stopScroll();
      if (this._stageEl) this._stageEl.scrollTop = 0;
    });

    const wpmWrap = dock.createDiv({ cls: "at-tp-stepper" });
    const wpmDec = wpmWrap.createEl("button", { cls: "at-mini-btn ghost", text: "−", attr: { type: "button", title: "Slower (↓)" } });
    this._wpmLbl = wpmWrap.createSpan({ cls: "at-tp-val", text: `${this.wpm} wpm` });
    const wpmInc = wpmWrap.createEl("button", { cls: "at-mini-btn ghost", text: "+", attr: { type: "button", title: "Faster (↑)" } });
    wpmDec.addEventListener("click", () => {
      wpmDec.blur();
      this.wpm = Math.max(110, this.wpm - 10);
      this.updateWpmUi();
    });
    wpmInc.addEventListener("click", () => {
      wpmInc.blur();
      this.wpm = Math.min(200, this.wpm + 10);
      this.updateWpmUi();
    });

    const sizeWrap = dock.createDiv({ cls: "at-tp-stepper" });
    const szDec = sizeWrap.createEl("button", { cls: "at-mini-btn ghost", text: "A−", attr: { type: "button", title: "Smaller text (-)" } });
    this._sizeLbl = sizeWrap.createSpan({ cls: "at-tp-val", text: `${this.fontSize}px` });
    const szInc = sizeWrap.createEl("button", { cls: "at-mini-btn ghost", text: "A+", attr: { type: "button", title: "Larger text (+)" } });
    szDec.addEventListener("click", () => {
      szDec.blur();
      this.adjustFontSize(-3);
    });
    szInc.addEventListener("click", () => {
      szInc.blur();
      this.adjustFontSize(3);
    });

    this._mirrorBtn = dock.createEl("button", {
      cls: `at-action-btn${this.mirrored ? " active" : ""}`,
      text: "Mirror",
      attr: { type: "button", title: "Mirror horizontally for glass teleprompter (M)" },
    });
    this._mirrorBtn.addEventListener("click", () => {
      this._mirrorBtn.blur();
      this.mirrored = !this.mirrored;
      stage.toggleClass("mirrored", this.mirrored);
      this._mirrorBtn.toggleClass("active", this.mirrored);
    });

    // Subtle keyboard shortcut hint bar
    const hintBar = contentEl.createDiv({ cls: "at-tp-shortcuts-hint" });
    hintBar.style.display = "flex";
    hintBar.style.alignItems = "center";
    hintBar.style.justifyContent = "center";
    hintBar.style.flexWrap = "wrap";
    hintBar.style.gap = "6px 12px";
    hintBar.style.fontSize = "11px";
    hintBar.style.color = "var(--at-muted, #9a938a)";
    hintBar.style.opacity = "0.85";
    hintBar.style.marginTop = "-4px";
    const hints = [
      ["Space", "Play/Pause"],
      ["↑↓", "Speed"],
      ["+/-", "Size"],
      ["M", "Mirror"],
      ["Esc", "Exit"],
    ];
    hints.forEach(([k, lbl], idx) => {
      if (idx > 0) hintBar.createSpan({ text: "·", attr: { "aria-hidden": "true" } });
      const itemEl = hintBar.createSpan({ cls: "at-cmd-hint" });
      itemEl.style.display = "inline-flex";
      itemEl.style.alignItems = "center";
      itemEl.style.gap = "4px";
      itemEl.createEl("kbd", { text: k });
      itemEl.createSpan({ text: lbl });
    });
  }
}

/* ==========================================================================
   SAFE REORGANIZATION PREVIEW MODAL — Dry-Run Plan + Rollback Manifest
   ========================================================================== */
const CONTENT_REORG_MANIFEST_PATH = "4-archives/content-cleanup-manifest.json";

class AtelierScriptReorgModal extends Modal {
  constructor(app, view, items = [], canvases = []) {
    super(app);
    this.view = view;
    this.items = Array.isArray(items) ? items : [];
    this.canvases = Array.isArray(canvases) ? canvases : [];
    this.ops = CORE.buildScriptReorgPlan(this.items, this.canvases);
    this.selected = new Set(this.ops.filter((o) => o.checkedByDefault).map((o) => o.id));
    this.hasManifest = false;
  }

  async onOpen() {
    this.hasManifest = await this.app.vault.adapter.exists(CONTENT_REORG_MANIFEST_PATH).catch(() => false);
    this.renderModal();
  }

  renderModal() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.addClass("at-reorg-modal");
    styleAtelierModal(this, this.view?.plugin?.settings?.accentPreset || "copper");

    const head = contentEl.createDiv({ cls: "at-panel-head at-modal-head" });
    head.createEl("h2", { text: "Organize Scripts" });
    const totalCountEl = head.createSpan({ cls: "at-panel-meta", text: `${this.selected.size} / ${this.ops.length} selected` });

    if (this.ops.length === 0) {
      contentEl.createDiv({ cls: "at-empty-lane", text: "All scripts and storyboards are organized." });
      if (this.hasManifest) {
        const foot = contentEl.createDiv({ cls: "at-top-actions at-modal-foot" });
        const rb = foot.createEl("button", { cls: "at-action-btn", text: "Rollback Last Organize", attr: { type: "button" } });
        rb.addEventListener("click", () => this.rollbackLast());
      }
      return;
    }

    const categories = [
      ["rename", "Rename Untitled"],
      ["move", "Move to Canonical Folders"],
      ["docs", "Move Strategy Docs"],
      ["frontmatter", "Normalize Frontmatter"],
      ["pair", "Link Suggested Storyboards"],
      ["duplicates", "Archive Exact Duplicates (Opt-in)"],
      ["empty", "Archive Empty Untitled (Opt-in)"],
    ];

    const listEl = contentEl.createDiv({ cls: "at-reorg-list" });
    const groupTrackers = [];
    let applyBtn = null;

    const syncSelectionUi = () => {
      totalCountEl.setText(`${this.selected.size} / ${this.ops.length} selected`);
      for (const gt of groupTrackers) {
        const selCount = gt.group.filter((o) => this.selected.has(o.id)).length;
        gt.groupChk.checked = selCount === gt.group.length;
        gt.groupChk.indeterminate = selCount > 0 && selCount < gt.group.length;
        gt.groupCountEl.setText(`${selCount}/${gt.group.length}`);
        for (const [opId, chk] of gt.rowChks) {
          chk.checked = this.selected.has(opId);
        }
      }
      if (applyBtn) {
        applyBtn.setText(`Apply ${this.selected.size} Change${this.selected.size === 1 ? "" : "s"}`);
        applyBtn.disabled = this.selected.size === 0;
      }
    };

    for (const [catKey, catTitle] of categories) {
      const group = this.ops.filter((o) => o.category === catKey);
      if (group.length === 0) continue;

      const sec = listEl.createEl("details", { cls: "at-reorg-group" });
      if (catKey !== "duplicates" && catKey !== "empty") sec.setAttribute("open", "");
      const sum = sec.createEl("summary", { cls: "at-reorg-summary" });
      const groupSelectedCount = group.filter((o) => this.selected.has(o.id)).length;
      const sumLeft = sum.createDiv({ cls: "at-reorg-sum-left" });
      const groupChk = sumLeft.createEl("input", { type: "checkbox" });
      groupChk.checked = groupSelectedCount === group.length;
      groupChk.indeterminate = groupSelectedCount > 0 && groupSelectedCount < group.length;
      groupChk.addEventListener("click", (e) => e.stopPropagation());
      groupChk.addEventListener("change", () => {
        for (const op of group) {
          if (groupChk.checked) this.selected.add(op.id);
          else this.selected.delete(op.id);
        }
        syncSelectionUi();
      });
      sumLeft.createSpan({ text: catTitle });
      const groupCountEl = sum.createSpan({ cls: "at-panel-meta", text: `${groupSelectedCount}/${group.length}` });

      const rows = sec.createDiv({ cls: "at-reorg-rows" });
      const rowChks = [];
      for (const op of group) {
        const row = rows.createEl("label", { cls: "at-reorg-row" });
        const chk = row.createEl("input", { type: "checkbox" });
        chk.checked = this.selected.has(op.id);
        chk.addEventListener("change", () => {
          if (chk.checked) this.selected.add(op.id);
          else this.selected.delete(op.id);
          syncSelectionUi();
        });
        rowChks.push([op.id, chk]);
        const info = row.createDiv({ cls: "at-reorg-row-info" });
        info.createDiv({ cls: "at-reorg-row-title", text: op.label });
        info.createDiv({
          cls: "at-reorg-row-detail",
          text: String(op.detail || "").replace(/1-projects\/content\//g, ""),
        });
      }
      groupTrackers.push({ group, groupChk, groupCountEl, rowChks });
    }

    const foot = contentEl.createDiv({ cls: "at-top-actions at-modal-foot split" });
    const leftActs = foot.createDiv({ cls: "at-top-actions" });
    if (this.hasManifest) {
      const rb = leftActs.createEl("button", { cls: "at-action-btn", text: "Rollback Last", attr: { type: "button" } });
      rb.addEventListener("click", () => this.rollbackLast());
    }
    const rightActs = foot.createDiv({ cls: "at-top-actions" });
    const cancelBtn = rightActs.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelBtn.addEventListener("click", () => this.close());
    applyBtn = rightActs.createEl("button", {
      cls: "mod-cta",
      text: `Apply ${this.selected.size} Change${this.selected.size === 1 ? "" : "s"}`,
      attr: { type: "button" },
    });
    applyBtn.disabled = this.selected.size === 0;
    applyBtn.addEventListener("click", () => this.applySelected(applyBtn));
  }

  async applySelected(btn) {
    const chosen = this.ops.filter((o) => this.selected.has(o.id));
    if (chosen.length === 0) return;
    btn.disabled = true;
    const manifestEntries = [];
    const touchedPaths = new Set();
    let applied = 0;

    for (const op of chosen) {
      try {
        const file = this.app.vault.getAbstractFileByPath(op.path);
        if (!file) continue;

        let prevFm = null;
        if (op.fmPatch && file.extension === "md") {
          this.view.plugin.recordSelfWrite(file.path);
          await this.app.fileManager.processFrontMatter(file, (fm) => {
            prevFm = Object.assign({}, fm);
            for (const [k, v] of Object.entries(op.fmPatch)) {
              fm[k] = v;
            }
            if (op.fmPatch.format && fm.type) {
              const rawT = Array.isArray(fm.type) ? fm.type.join(",") : String(fm.type);
              if (rawT.toLowerCase().includes("longfom")) fm.type = ["longform"];
            }
          });
          touchedPaths.add(file.path);
        }

        let finalPath = file.path;
        if (op.targetPath && op.targetPath !== file.path) {
          const dir = op.targetPath.slice(0, op.targetPath.lastIndexOf("/"));
          if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
          if (!this.app.vault.getAbstractFileByPath(op.targetPath)) {
            this.view.plugin.recordSelfWrite(file.path);
            this.view.plugin.recordSelfWrite(op.targetPath);
            await this.app.fileManager.renameFile(file, op.targetPath);
            finalPath = op.targetPath;
            touchedPaths.add(op.path);
            touchedPaths.add(op.targetPath);
          }
        }

        manifestEntries.push({
          op: op.kind,
          from: op.path,
          to: finalPath,
          fmPatch: op.fmPatch || null,
          prevFm,
        });
        applied++;
      } catch (_) {}
    }

    if (manifestEntries.length > 0) {
      this.view.plugin.recordSelfWrite(CONTENT_REORG_MANIFEST_PATH);
      await this.app.vault.adapter.mkdir("4-archives").catch(() => {});
      await this.app.vault.adapter.write(
        CONTENT_REORG_MANIFEST_PATH,
        JSON.stringify({ appliedAt: new Date().toISOString(), entries: manifestEntries }, null, 2)
      );
    }

    await this.view.plugin.dispatchMutation({
      paths: Array.from(touchedPaths),
      originView: this.view,
      force: true,
      clearFileCaches: true,
    });
    new Notice(`Organized ${applied} item${applied === 1 ? "" : "s"}`);
    this.close();
  }

  async rollbackLast() {
    try {
      const raw = await this.app.vault.adapter.read(CONTENT_REORG_MANIFEST_PATH);
      const parsed = JSON.parse(raw);
      const entries = Array.isArray(parsed?.entries) ? parsed.entries.slice().reverse() : [];
      let restored = 0;
      for (const e of entries) {
        const curFile = this.app.vault.getAbstractFileByPath(e.to);
        if (!curFile) continue;
        if (e.from && e.from !== e.to && !this.app.vault.getAbstractFileByPath(e.from)) {
          const dir = e.from.slice(0, e.from.lastIndexOf("/"));
          if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
          this.view.plugin.recordSelfWrite(curFile.path);
          this.view.plugin.recordSelfWrite(e.from);
          await this.app.fileManager.renameFile(curFile, e.from);
        }
        const targetFile = this.app.vault.getAbstractFileByPath(e.from) || curFile;
        if (e.prevFm && targetFile && targetFile.extension === "md") {
          this.view.plugin.recordSelfWrite(targetFile.path);
          await this.app.fileManager.processFrontMatter(targetFile, (fm) => {
            for (const k of Object.keys(fm)) delete fm[k];
            for (const [k, v] of Object.entries(e.prevFm)) fm[k] = v;
          });
        }
        restored++;
      }
      await this.app.vault.adapter.remove(CONTENT_REORG_MANIFEST_PATH).catch(() => {});
      await this.view.plugin.dispatchMutation({ originView: this.view, force: true, clearFileCaches: true });
      new Notice(`Rolled back ${restored} item${restored === 1 ? "" : "s"}`);
      this.close();
    } catch (err) {
      new Notice(`Rollback failed: ${err?.message || err}`);
    }
  }
}

/* ==========================================================================
   CENTERED SPOTLIGHT COMMAND PALETTE (Cmd/Ctrl+K) — Fuzzy Search + Recents
   ========================================================================== */
