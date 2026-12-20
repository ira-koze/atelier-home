/* ==========================================================================
   THE ATELIER — Settings Studio (14-settings.js)
   Calm, Properties-inspired Atelier Settings Studio:
   - Compact editorial header + live cross-category filter
   - 5 segmented categories (Spaces, Appearance, Schedule, Vault, Integrations)
   - Zero nested accordions; inline Space configure trays & quiet footer drawers
   - Scroll preservation across re-renders, Dark Noir + Warm Parchment parity
   ========================================================================== */

class AtelierSettingTab extends PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
    this._debounceTimers = new Map();
    this._copyResetTimers = new Set();
    this._displayAbortCtrl = null;
    this._stageAbortCtrl = null;
    this._activeCategory = "spaces";
    this._openSpaceTray = null;
    this._openDisclosures = new Set();
    this._disclosureInit = new Set();
    this._searchQuery = "";
    this._styleApplyScope = "full";
    this._editingHeroWeatherCity = false;
    this._showAdvancedDrawer = false;
    this._calAddProvider = "google";
    this._calAddName = "";
    this._calAddUrl = "";
    this._calAddColor = "#d9844e";
    this._calAddStatus = null;
    this._calSyncBusyId = "";
    this._calSyncAllBusy = false;
    this._hlRefreshAllBusy = false;
    this._showInactiveFolders = false;
    this._showChannelsMuted = false;
    this._showHeroPicker = false;
    this._heroPickerQuery = "";
    this._heroPoolQuery = "";
    this._heroSlotPickerQuery = "";
    this._activeHeroSlotPicker = null; // { kind: "time" | "weather", key: string } | null
    this._identityPreviewRefs = null;
    this._stageEl = null;
    this._navEl = null;
    this._statusPillEl = null;
    this._searchInputEl = null;
    this._searchClearEl = null;
    this._otaCheckState = null;
    this._otaCheckBusy = false;
  }

  hide() {
    if (typeof document !== "undefined") {
      document.body?.classList?.toggle("at-atelier-settings-active", false);
    }
    this._editingHeroWeatherCity = false;
    this._identityPreviewRefs = null;
    if (this._stageAbortCtrl) {
      try {
        this._stageAbortCtrl.abort();
      } catch (_) {}
      this._stageAbortCtrl = null;
    }
    if (this._displayAbortCtrl) {
      try {
        this._displayAbortCtrl.abort();
      } catch (_) {}
      this._displayAbortCtrl = null;
    }
    if (this._copyResetTimers) {
      for (const tid of this._copyResetTimers) clearTimeout(tid);
      this._copyResetTimers.clear();
    }
  }

  debounceSetting(key, fn, delayMs = 380) {
    const prev = this._debounceTimers.get(key);
    if (prev) clearTimeout(prev);
    const id = setTimeout(() => {
      this._debounceTimers.delete(key);
      if (this.plugin?._unloaded) return;
      fn();
    }, delayMs);
    this._debounceTimers.set(key, id);
  }

  _captureScrollSnapshots() {
    const root = this.containerEl;
    if (!root) return [];
    const seen = new Set();
    const candidates = [
      root,
      root.parentElement,
      root.closest?.(".vertical-tab-content"),
      root.closest?.(".vertical-tab-content-container"),
      root.closest?.("#settings-overlay"),
    ];
    const snaps = [];
    for (const el of candidates) {
      if (el && !seen.has(el) && el.scrollTop > 0) {
        seen.add(el);
        snaps.push([el, el.scrollTop]);
      }
    }
    return snaps;
  }

  _restoreScrollSnapshots(snaps) {
    if (!Array.isArray(snaps) || snaps.length === 0) return;
    const apply = () => {
      for (const [el, top] of snaps) {
        if (el && el.isConnected) el.scrollTop = top;
      }
    };
    apply();
    const raf =
      typeof window !== "undefined" && typeof window.requestAnimationFrame === "function"
        ? window.requestAnimationFrame.bind(window)
        : (fn) => setTimeout(fn, 0);
    raf(apply);
  }

  _getSpacesCatalog() {
    if (typeof CORE !== "undefined" && Array.isArray(CORE.ATELIER_SPACES) && CORE.ATELIER_SPACES.length > 0) {
      return CORE.ATELIER_SPACES;
    }
    return [
      { id: "overview", flag: "showHomeTab", defaultOn: true, label: "Home", desc: "Your daily canvas", icon: "home", chord: "h", category: "core" },
      { id: "calendar", flag: "showAgendaTab", defaultOn: true, label: "Agenda", desc: "Tasks and calendar", icon: "calendar", chord: "a", category: "core" },
      { id: "studio", flag: "showContentTab", defaultOn: true, label: "Content", labels: { creator: "Content", builder: "Studio", writer: "Writing", minimal: "Content" }, desc: "Scripts and storyboards", icon: "script", chord: "c", category: "create" },
      { id: "library", flag: "showLibraryTab", defaultOn: true, label: "Books", desc: "Your reading room", icon: "book", chord: "b", category: "collect" },
      { id: "memos", flag: "showMemosTab", defaultOn: true, label: "Jots", desc: "Quick thoughts", icon: "memo", chord: "j", category: "capture" },
      { id: "gallery", flag: "showGalleryTab", defaultOn: false, label: "Gallery", desc: "Visual moodboard", icon: "image", chord: "g", category: "collect" },
      { id: "bookmarks", flag: "showBookmarksTab", defaultOn: false, label: "Bookmarks", desc: "Saved links", icon: "bookmark", chord: "m", category: "collect" },
      { id: "email", flag: "showEmailTab", defaultOn: false, label: "Inbox", desc: "Email triage queue", icon: "mail", chord: "e", category: "capture" },
      { id: "ecosystem", flag: "showServerTab", defaultOn: false, label: "Homelab", desc: "Self-hosted services", icon: "server", chord: "l", category: "infra" },
    ];
  }

  _spaceLabel(sp, s) {
    if (typeof CORE !== "undefined" && typeof CORE.getSpaceLabel === "function") {
      return CORE.getSpaceLabel(s, sp.id);
    }
    if (typeof sp.label === "function") return sp.label(s);
    const arch = s?.workspaceArchetype || "creator";
    if (sp.labels && sp.labels[arch]) return sp.labels[arch];
    return sp.label || sp.id;
  }

  _isSpaceOn(sp, s) {
    if (typeof CORE !== "undefined" && typeof CORE.isSpaceEnabled === "function") {
      return Boolean(CORE.isSpaceEnabled(s, sp.id));
    }
    if (!sp || !sp.flag) return true;
    const raw = s?.[sp.flag];
    return sp.defaultOn ? raw !== false : Boolean(raw);
  }

  _getEnabledTabs(s) {
    if (typeof CORE !== "undefined" && typeof CORE.getEnabledStudioTabs === "function") {
      return CORE.getEnabledStudioTabs(s);
    }
    const out = [];
    for (const sp of this._getSpacesCatalog()) {
      if (this._isSpaceOn(sp, s)) out.push([sp.id, this._spaceLabel(sp, s)]);
    }
    if (Array.isArray(s?.customCanvasTabs)) {
      for (const ct of s.customCanvasTabs) {
        if (ct && ct.id) out.push([ct.id, ct.name || ct.id]);
      }
    }
    return out.length > 0 ? out : [["overview", "Home"]];
  }

  _getVaultSpaceCounts(s) {
    try {
      if (typeof this.plugin?.getSpaceVaultCounts === "function") {
        const res = this.plugin.getSpaceVaultCounts();
        if (res && typeof res === "object") return res;
      }
      if (typeof CORE !== "undefined" && typeof CORE.countSpaceVaultSignals === "function") {
        const files = this.app?.vault?.getFiles?.() || [];
        const paths = files.map((f) => f?.path).filter(Boolean);
        return CORE.countSpaceVaultSignals(paths, s) || {};
      }
    } catch (_) {}
    return {};
  }

  _formatPassiveSignal(spaceId, counts) {
    if (!counts || typeof counts !== "object") return "";
    const map = {
      bookmarks: [counts.bookmarks, "link", "links"],
      library: [counts.books, "book", "books"],
      memos: [counts.memos, "jot", "jots"],
      gallery: [counts.gallery, "item", "items"],
      studio: [counts.scripts, "script", "scripts"],
      calendar: [counts.tasks, "list", "lists"],
      ecosystem: [counts.homelab, "feed", "feeds"],
    };
    const hit = map[spaceId];
    if (!hit) return "";
    const n = Number(hit[0]) || 0;
    if (n <= 0) return "";
    return `${n} ${n === 1 ? hit[1] : hit[2]}`;
  }

  _setTooltipSafe(btnComp, text) {
    if (!btnComp || !text) return;
    if (typeof btnComp.setTooltip === "function") {
      btnComp.setTooltip(text);
    } else if (btnComp.buttonEl) {
      btnComp.buttonEl.setAttribute("title", text);
    }
  }

  _tagSearch(el, categoryLabel, keywords = "") {
    if (!el) return el;
    el.setAttribute("data-at-search-item", "1");
    el.setAttribute("data-at-cat", categoryLabel);
    if (keywords) el.setAttribute("data-at-keywords", keywords);
    return el;
  }

  _makeCard(parent, kicker, rightActionEl = null) {
    const card = parent.createDiv({ cls: "at-set-card" });
    if (kicker || rightActionEl) {
      const head = card.createDiv({ cls: "at-set-card-head" });
      if (kicker) head.createSpan({ cls: "at-set-kicker", text: kicker });
      if (rightActionEl) head.appendChild(rightActionEl);
    }
    const body = card.createDiv({ cls: "at-set-card-body" });
    return { card, body };
  }

  _addDisclosureGroup(parentEl, opts = {}) {
    const {
      id,
      title = "More options",
      summary = "",
      defaultOpen = false,
      searchMode = false,
      evtOpts,
      extraCls = "",
      triggerAttr = null,
    } = opts;
    const key = String(id || title).trim();
    if (!this._disclosureInit.has(key)) {
      this._disclosureInit.add(key);
      if (defaultOpen) this._openDisclosures.add(key);
    }
    let isOpen = Boolean(searchMode || this._openDisclosures.has(key));

    const wrap = parentEl.createDiv({
      cls: `at-set-disclosure${isOpen ? " is-open" : ""}${searchMode ? " is-search-expanded" : ""}${extraCls ? ` ${extraCls}` : ""}`,
      attr: { "data-disclosure-id": key },
    });

    if (searchMode) {
      const inner = wrap.createDiv({ cls: "at-set-disclosure-inner" });
      return { el: wrap, body: inner, trigger: null, setSummary: () => {}, setOpen: () => {} };
    }

    const panelId = `at-set-disc-${key.replace(/[^a-z0-9_-]/gi, "-")}`;
    const btnAttr = Object.assign(
      {
        type: "button",
        "aria-expanded": String(isOpen),
        "aria-controls": panelId,
        "data-disclosure-toggle": key,
      },
      triggerAttr && typeof triggerAttr === "object" ? triggerAttr : {}
    );
    const trigger = wrap.createEl("button", {
      cls: "at-set-disclosure-trigger",
      attr: btnAttr,
    });
    const lead = trigger.createSpan({ cls: "at-set-disclosure-lead" });
    const chev = lead.createSpan({ cls: "at-set-disclosure-chev", attr: { "aria-hidden": "true" } });
    if (typeof mountAtIcon === "function") mountAtIcon(chev, "chevron-right", { size: 12 });
    else chev.setText("▸");
    lead.createSpan({ cls: "at-set-disclosure-title", text: title });

    const sumEl = trigger.createSpan({
      cls: `at-set-disclosure-summary${summary ? "" : " is-empty"}`,
      text: summary || "",
    });

    const panel = wrap.createDiv({
      cls: "at-set-disclosure-panel",
      attr: { id: panelId },
    });
    const inner = panel.createDiv({ cls: "at-set-disclosure-inner" });

    const setOpen = (next) => {
      isOpen = Boolean(next);
      if (isOpen) this._openDisclosures.add(key);
      else this._openDisclosures.delete(key);
      wrap.classList.toggle("is-open", isOpen);
      trigger.setAttribute("aria-expanded", String(isOpen));
    };

    const setSummary = (text) => {
      const clean = String(text || "").trim();
      sumEl.setText(clean);
      sumEl.classList.toggle("is-empty", !clean);
    };

    trigger.addEventListener(
      "click",
      () => {
        setOpen(!isOpen);
        this.plugin?.playSound?.("click");
      },
      evtOpts
    );

    return { el: wrap, body: inner, trigger, setSummary, setOpen };
  }

  _addSegmentedSetting(parent, opts) {
    const { name, desc, options, value, onSelect, category, keywords, evtOpts, extraCls } = opts;
    const setting = new Setting(parent).setName(name);
    if (desc) setting.setDesc(desc);
    if (extraCls && setting.settingEl) setting.settingEl.classList.add(extraCls);
    this._tagSearch(setting.settingEl, category, keywords || name);

    const group = setting.controlEl.createDiv({
      cls: "at-set-seg",
      attr: { role: "group", "aria-label": name },
    });
    const btns = [];
    for (const opt of options) {
      const active = String(opt.value) === String(value);
      const b = group.createEl("button", {
        cls: `at-set-seg-btn${active ? " is-active" : ""}`,
        attr: {
          type: "button",
          "aria-pressed": String(active),
          "data-seg-val": String(opt.value),
        },
      });
      if (opt.dot) {
        const dot = b.createSpan({ cls: "at-set-swatch-dot", attr: { "aria-hidden": "true" } });
        dot.style.backgroundColor = opt.dot;
      }
      b.createSpan({ text: opt.label });
      b.addEventListener(
        "click",
        async () => {
          for (const other of btns) {
            const on = other === b;
            other.classList.toggle("is-active", on);
            other.setAttribute("aria-pressed", String(on));
          }
          await onSelect(opt.value);
        },
        evtOpts
      );
      btns.push(b);
    }
    return setting;
  }

  _getArchetypeDisplayName(id) {
    const key = String(id || "creator").trim().toLowerCase();
    if (typeof CORE !== "undefined" && typeof CORE.getWorkspaceStyle === "function") {
      try {
        const hit = CORE.getWorkspaceStyle(key);
        if (hit && hit.id === key && hit.name) return hit.name;
      } catch (_) {}
    }
    const archMap = {
      creator: "Creator",
      builder: "Builder",
      writer: "Writer",
      scholar: "Scholar",
      focus: "Focus",
      minimal: "Minimal",
    };
    return archMap[key] || "Creator";
  }

  _getWorkspaceStylesCatalog() {
    const sanitizeRole = (st) =>
      st && st.role === "40k Vault" ? Object.assign({}, st, { role: "Plain & Fast" }) : st;
    if (typeof CORE !== "undefined" && CORE.WORKSPACE_STYLES) {
      if (Array.isArray(CORE.WORKSPACE_STYLES) && CORE.WORKSPACE_STYLES.length > 0) {
        return CORE.WORKSPACE_STYLES.map(sanitizeRole);
      }
      if (typeof CORE.WORKSPACE_STYLES === "object") {
        const vals = Object.values(CORE.WORKSPACE_STYLES).filter((v) => v && typeof v === "object" && v.id);
        if (vals.length > 0) return vals.map(sanitizeRole);
      }
    }
    return [
      { id: "creator", name: "Creator", role: "Filmmaker", heroLayout: "editorial", specChips: ["6 spaces", "Editorial", "Cards"] },
      { id: "builder", name: "Builder", role: "Engineer", heroLayout: "split", specChips: ["4 spaces", "Split", "Week + List"] },
      { id: "writer", name: "Writer", role: "Author", heroLayout: "minimal", specChips: ["5 spaces", "Minimal", "Drafts + Ledge"] },
      { id: "scholar", name: "Scholar", role: "Researcher", heroLayout: "minimal", specChips: ["5 spaces", "Minimal", "Books + Links"] },
      { id: "focus", name: "Focus", role: "ADHD Anchor", heroLayout: "split", specChips: ["4 spaces", "Split", "Day + Habits"] },
      { id: "minimal", name: "Minimal", role: "Plain & Fast", heroLayout: "focus", specChips: ["3 spaces", "Focus Bar", "Compact"] },
    ];
  }

  _getHeroLayoutsCatalog() {
    if (typeof CORE !== "undefined" && Array.isArray(CORE.HERO_LAYOUTS) && CORE.HERO_LAYOUTS.length > 0) {
      return CORE.HERO_LAYOUTS.map((h) => ({ value: h.id || h.value, label: h.label || h.name || h.id }));
    }
    return [
      { value: "editorial", label: "Editorial" },
      { value: "split", label: "Split" },
      { value: "minimal", label: "Minimal" },
      { value: "focus", label: "Focus" },
    ];
  }

  _formatStyleSpecChips(style) {
    if (Array.isArray(style?.specChips) && style.specChips.length > 0) {
      return style.specChips.map((x) => String(x || "").trim()).filter(Boolean);
    }
    if (typeof style?.specChips === "string" && style.specChips.trim()) {
      return style.specChips
        .split("·")
        .map((x) => x.trim())
        .filter(Boolean);
    }
    const parts = [];
    if (Array.isArray(style?.tabOrder) && style.tabOrder.length > 0) {
      parts.push(`${style.tabOrder.length} ${style.tabOrder.length === 1 ? "space" : "spaces"}`);
    }
    const heroMap = { editorial: "Editorial", split: "Split", minimal: "Minimal", focus: "Focus Bar" };
    if (style?.heroLayout) parts.push(heroMap[style.heroLayout] || style.heroLayout);
    if (style?.look?.uiDensity) {
      const d = String(style.look.uiDensity);
      parts.push(d.charAt(0).toUpperCase() + d.slice(1));
    }
    return parts;
  }

  _buildFallbackStylePreviewSvg(styleId) {
    const id = String(styleId || "creator").toLowerCase();
    const head = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 74" fill="none" aria-hidden="true" focusable="false">';
    const tail = "</svg>";
    const accent = "var(--at-set-accent, var(--at-accent, currentColor))";
    if (id === "builder") {
      return `${head}
        <rect x="4" y="4" width="60" height="17" rx="3" fill="currentColor" fill-opacity="0.11"/>
        <rect x="9" y="9" width="28" height="3" rx="1.5" fill="currentColor" fill-opacity="0.58"/>
        <rect x="9" y="14" width="18" height="2" rx="1" fill="currentColor" fill-opacity="0.28"/>
        <rect x="67" y="4" width="49" height="17" rx="3" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-opacity="0.45" stroke-width="0.9"/>
        <rect x="72" y="9" width="16" height="3" rx="1.5" fill="${accent}" fill-opacity="0.85"/>
        <rect x="72" y="14" width="32" height="2" rx="1" fill="currentColor" fill-opacity="0.28"/>
        <rect x="4" y="25" width="66" height="14" rx="2.5" fill="currentColor" fill-opacity="0.12"/>
        <rect x="73" y="25" width="43" height="14" rx="2.5" fill="currentColor" fill-opacity="0.08"/>
        <rect x="4" y="42" width="66" height="13" rx="2.5" fill="currentColor" fill-opacity="0.09"/>
        <rect x="73" y="42" width="43" height="13" rx="2.5" fill="currentColor" fill-opacity="0.07"/>
        <rect x="4" y="58" width="66" height="12" rx="2.5" fill="currentColor" fill-opacity="0.07"/>
        <rect x="73" y="58" width="43" height="12" rx="2.5" fill="currentColor" fill-opacity="0.07"/>
      ${tail}`;
    }
    if (id === "writer") {
      return `${head}
        <rect x="6" y="7" width="38" height="3.5" rx="1.75" fill="currentColor" fill-opacity="0.62"/>
        <rect x="6" y="13" width="22" height="2" rx="1" fill="currentColor" fill-opacity="0.28"/>
        <line x1="4" y1="19" x2="116" y2="19" stroke="currentColor" stroke-opacity="0.18" stroke-width="1"/>
        <rect x="4" y="24" width="66" height="14" rx="3" fill="currentColor" fill-opacity="0.09"/>
        <rect x="73" y="24" width="43" height="14" rx="3" fill="${accent}" fill-opacity="0.14"/>
        <rect x="4" y="41" width="112" height="14" rx="3" fill="currentColor" fill-opacity="0.11"/>
        <rect x="4" y="58" width="66" height="12" rx="3" fill="currentColor" fill-opacity="0.08"/>
        <rect x="73" y="58" width="43" height="12" rx="3" fill="currentColor" fill-opacity="0.07"/>
      ${tail}`;
    }
    if (id === "scholar") {
      return `${head}
        <rect x="6" y="7" width="34" height="3.5" rx="1.75" fill="currentColor" fill-opacity="0.6"/>
        <circle cx="111" cy="9" r="2.2" fill="${accent}" fill-opacity="0.82"/>
        <line x1="4" y1="16" x2="116" y2="16" stroke="currentColor" stroke-opacity="0.18" stroke-width="1"/>
        <rect x="4" y="21" width="66" height="15" rx="2.5" fill="${accent}" fill-opacity="0.14"/>
        <rect x="73" y="21" width="43" height="15" rx="2.5" fill="currentColor" fill-opacity="0.09"/>
        <rect x="4" y="39" width="66" height="15" rx="2.5" fill="currentColor" fill-opacity="0.11"/>
        <rect x="73" y="39" width="43" height="15" rx="2.5" fill="currentColor" fill-opacity="0.08"/>
        <rect x="4" y="57" width="66" height="13" rx="2.5" fill="currentColor" fill-opacity="0.08"/>
        <rect x="73" y="57" width="43" height="13" rx="2.5" fill="currentColor" fill-opacity="0.07"/>
      ${tail}`;
    }
    if (id === "focus") {
      return `${head}
        <rect x="4" y="4" width="62" height="16" rx="3.5" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-opacity="0.4" stroke-width="0.9"/>
        <rect x="69" y="4" width="47" height="16" rx="3.5" fill="currentColor" fill-opacity="0.1"/>
        <circle cx="107" cy="12" r="3.5" stroke="${accent}" stroke-width="1.3" stroke-opacity="0.85"/>
        <rect x="4" y="23" width="112" height="8" rx="3" fill="${accent}" fill-opacity="0.12"/>
        <rect x="4" y="34" width="66" height="18" rx="3" fill="currentColor" fill-opacity="0.12"/>
        <rect x="73" y="34" width="43" height="18" rx="3" fill="currentColor" fill-opacity="0.09"/>
        <rect x="4" y="55" width="66" height="15" rx="3" fill="currentColor" fill-opacity="0.08"/>
        <rect x="73" y="55" width="43" height="15" rx="3" fill="currentColor" fill-opacity="0.07"/>
      ${tail}`;
    }
    if (id === "minimal") {
      return `${head}
        <rect x="4" y="6" width="112" height="10" rx="5" fill="currentColor" fill-opacity="0.1"/>
        <circle cx="11" cy="11" r="2.2" fill="${accent}" fill-opacity="0.88"/>
        <rect x="17" y="9.8" width="28" height="2.4" rx="1.2" fill="currentColor" fill-opacity="0.55"/>
        <rect x="86" y="9.8" width="24" height="2.4" rx="1.2" fill="currentColor" fill-opacity="0.28"/>
        <rect x="4" y="23" width="54" height="26" rx="2.5" fill="currentColor" fill-opacity="0.09"/>
        <rect x="62" y="23" width="54" height="26" rx="2.5" fill="currentColor" fill-opacity="0.12"/>
      ${tail}`;
    }
    // creator (default): Editorial banner + brief + content + 2 bento rows
    return `${head}
      <rect x="4" y="4" width="112" height="19" rx="3.5" fill="${accent}" fill-opacity="0.18" stroke="${accent}" stroke-opacity="0.42" stroke-width="0.9"/>
      <rect x="10" y="10" width="36" height="3.2" rx="1.6" fill="currentColor" fill-opacity="0.65"/>
      <rect x="10" y="16" width="22" height="2" rx="1" fill="currentColor" fill-opacity="0.32"/>
      <rect x="4" y="26" width="112" height="7" rx="2.5" fill="currentColor" fill-opacity="0.08"/>
      <rect x="4" y="36" width="112" height="11" rx="2.5" fill="currentColor" fill-opacity="0.12"/>
      <rect x="4" y="50" width="66" height="10" rx="2.5" fill="currentColor" fill-opacity="0.1"/>
      <rect x="73" y="50" width="43" height="10" rx="2.5" fill="currentColor" fill-opacity="0.08"/>
      <rect x="4" y="63" width="66" height="7" rx="2" fill="currentColor" fill-opacity="0.07"/>
      <rect x="73" y="63" width="43" height="7" rx="2" fill="currentColor" fill-opacity="0.07"/>
    ${tail}`;
  }

  _mountStylePreviewSvg(host, styleId) {
    if (!host) return;
    let markup = "";
    if (typeof CORE !== "undefined" && typeof CORE.buildWorkspaceStylePreviewSvg === "function") {
      try {
        const res = CORE.buildWorkspaceStylePreviewSvg(styleId);
        if (typeof res === "string" && res.includes("<svg")) {
          markup = res;
        } else if (res && typeof res === "object") {
          const candidate = res.svg || res.markup || "";
          if (typeof candidate === "string" && candidate.includes("<svg")) markup = candidate;
        }
      } catch (_) {}
    }
    if (!markup) markup = this._buildFallbackStylePreviewSvg(styleId);
    if (typeof mountSvgMarkup === "function") {
      const node = mountSvgMarkup(host, markup);
      if (node) return;
    }
    // Safe fallback if mountSvgMarkup is unavailable
    try {
      const raw = String(markup).trim();
      const xml = /<svg\b[^>]*\bxmlns=/.test(raw) ? raw : raw.replace(/<svg\b/, '<svg xmlns="http://www.w3.org/2000/svg"');
      const doc = new DOMParser().parseFromString(xml, "image/svg+xml");
      if (doc?.documentElement?.nodeName?.toLowerCase() === "svg") {
        host.appendChild(document.importNode(doc.documentElement, true));
      }
    } catch (_) {}
  }

  _syncOpenStudioViews() {
    let syncedAny = false;
    try {
      const leaves = this.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER) || [];
      for (const leaf of leaves) {
        if (leaf?.view && typeof leaf.view.syncWorkspaceStyleState === "function") {
          leaf.view.syncWorkspaceStyleState();
          syncedAny = true;
        }
      }
    } catch (_) {}
    if (!syncedAny) {
      this.plugin.refreshOpenViews?.();
    }
  }

  _getUndoStyleMeta(s) {
    const snap = s?.workspaceStyleUndoSnapshot;
    if (!snap || typeof snap !== "object") return null;
    const fromId = snap.fromArchetype || snap.values?.workspaceArchetype || "";
    const prevLabel = fromId
      ? this._getArchetypeDisplayName(fromId)
      : String(snap.label || "").trim() || "Previous";
    return { snap, prevLabel };
  }

  _updateHeaderStatus() {
    if (!this._statusPillEl) return;
    const s = this.plugin.settings;
    const spaces = this._getSpacesCatalog();
    const enabledCount = spaces.filter((sp) => this._isSpaceOn(sp, s)).length;
    const archLabel = this._getArchetypeDisplayName(s.workspaceArchetype || "creator");
    this._statusPillEl.setText(`${enabledCount} ${enabledCount === 1 ? "space" : "spaces"} · ${archLabel}`);
  }

  _updateNavActive() {
    if (!this._navEl) return;
    const searching = Boolean(this._searchQuery.trim());
    this._navEl.classList.toggle("is-searching", searching);
    for (const btn of Array.from(this._navEl.querySelectorAll(".at-set-tab"))) {
      const active = !searching && btn.getAttribute("data-set-tab") === this._activeCategory;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
      btn.setAttribute("tabindex", active ? "0" : "-1");
    }
  }

  _switchCategory(catId, opts = {}) {
    if (!catId) return;
    this._activeCategory = catId;
    if (opts.clearSearch !== false && this._searchQuery) {
      this._searchQuery = "";
      if (this._searchInputEl) this._searchInputEl.value = "";
      if (this._searchClearEl) this._searchClearEl.classList.remove("is-visible");
    }
    this._updateNavActive();
    this._renderStage({ preserveScroll: Boolean(opts.preserveScroll) });
  }

  _getPalettePresets() {
    if (typeof CORE !== "undefined" && Array.isArray(CORE.PALETTE_PRESETS) && CORE.PALETTE_PRESETS.length > 0) {
      return CORE.PALETTE_PRESETS;
    }
    return [
      { id: "copper", name: "Copper", hex: "#d9844e", lightHex: "#b8622c" },
      { id: "gold", name: "Gold", hex: "#c9a25e", lightHex: "#9b742c" },
      { id: "sage", name: "Sage", hex: "#6fa68a", lightHex: "#3e7659" },
      { id: "mono", name: "Mono", hex: "#a1a1aa", lightHex: "#52525b" },
      { id: "crimson", name: "Crimson", hex: "#d15b6b", lightHex: "#a83847" },
      { id: "cobalt", name: "Cobalt", hex: "#6b96d6", lightHex: "#3b66a8" },
      { id: "plum", name: "Plum", hex: "#b382c8", lightHex: "#7c4c93" },
    ];
  }

  _normalizeHexInput(raw) {
    const clean = String(raw || "").trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{3}$/.test(clean)) {
      return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toLowerCase();
    }
    if (/^[0-9a-fA-F]{6}$/.test(clean)) {
      return `#${clean.toLowerCase()}`;
    }
    return "";
  }

  _resolveAccentHex(s) {
    if (typeof CORE !== "undefined" && typeof CORE.resolveActiveAccentHex === "function") {
      return CORE.resolveActiveAccentHex(s);
    }
    const custom = this._normalizeHexInput(s?.customAccentHex);
    if (custom) return custom;
    const rawId = s?.accentPreset === "obsidian" ? "mono" : s?.accentPreset || "copper";
    const hit = this._getPalettePresets().find((p) => p.id === rawId);
    return hit ? hit.hex : "#d9844e";
  }

  _derivePalette(hex, isLight) {
    if (typeof CORE !== "undefined" && typeof CORE.derivePaletteTokens === "function") {
      return CORE.derivePaletteTokens(hex, isLight);
    }
    const norm = this._normalizeHexInput(hex) || "#d9844e";
    const r = parseInt(norm.slice(1, 3), 16);
    const g = parseInt(norm.slice(3, 5), 16);
    const b = parseInt(norm.slice(5, 7), 16);
    const lin = [r, g, b].map((v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    });
    const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
    const mix = (c, t, amt) => Math.round(c + (t - c) * amt);
    const toHex = (rr, gg, bb) =>
      `#${[rr, gg, bb].map((n) => Math.max(0, Math.min(255, n)).toString(16).padStart(2, "0")).join("")}`;
    let ar = r, ag = g, ab = b;
    if (isLight && lum > 0.42) {
      ar = mix(r, 24, 0.36); ag = mix(g, 20, 0.36); ab = mix(b, 16, 0.36);
    } else if (!isLight && lum < 0.14) {
      ar = mix(r, 244, 0.42); ag = mix(g, 238, 0.42); ab = mix(b, 228, 0.42);
    }
    const accent = toHex(ar, ag, ab);
    const aLin = [ar, ag, ab].map((v) => {
      const n = v / 255;
      return n <= 0.03928 ? n / 12.92 : Math.pow((n + 0.055) / 1.055, 2.4);
    });
    const aLum = 0.2126 * aLin[0] + 0.7152 * aLin[1] + 0.0722 * aLin[2];
    const rgb = `${ar}, ${ag}, ${ab}`;
    const accent2 = isLight
      ? toHex(mix(ar, 18, 0.16), mix(ag, 15, 0.16), mix(ab, 12, 0.16))
      : toHex(mix(ar, 255, 0.18), mix(ag, 250, 0.18), mix(ab, 244, 0.18));
    const ink = isLight
      ? toHex(mix(ar, 18, 0.32), mix(ag, 14, 0.32), mix(ab, 10, 0.32))
      : toHex(mix(ar, 255, 0.48), mix(ag, 246, 0.48), mix(ab, 236, 0.48));
    return {
      hex: norm,
      accent,
      accent2,
      rgb,
      soft: `rgba(${rgb}, ${isLight ? 0.12 : 0.15})`,
      border: `rgba(${rgb}, ${isLight ? 0.34 : 0.38})`,
      ink,
      onAccent: aLum > 0.36 ? "#14110e" : "#ffffff",
      glow: `rgba(${rgb}, ${isLight ? 0.22 : 0.32})`,
    };
  }

  _syncAtelierLook() {
    const s = this.plugin?.settings;
    if (!s) return;
    const isLight = Boolean(typeof document !== "undefined" && document.body?.classList?.contains("theme-light"));
    const activeHex = this._resolveAccentHex(s);
    const tokens = this._derivePalette(activeHex, isLight);
    const surface = s.surfaceTone || "editorial";
    const radius = s.uiRadius || "balanced";
    const density = s.uiDensity || "comfortable";
    const auroraMode = ["subtle", "atmospheric", "off"].includes(s.ambientAurora) ? s.ambientAurora : "subtle";
    const auroraPalette = s.ambientAuroraPalette === "aurora" ? "aurora" : "accent";

    const root = this.containerEl;
    if (root) {
      root.style.setProperty("--at-set-accent", tokens.accent);
      root.style.setProperty("--at-set-accent-hover", tokens.accent2 || tokens.accent);
      root.style.setProperty("--at-set-accent-soft", tokens.soft);
      root.style.setProperty("--at-set-accent-border", tokens.border);
      root.style.setProperty("--at-set-accent-ink", tokens.ink);
      root.style.setProperty("--at-set-on-accent", tokens.onAccent);
      root.style.setProperty("--at-set-accent-glow", tokens.glow || tokens.soft);
      root.setAttribute("data-at-surface", surface);
      root.setAttribute("data-at-radius", radius);
      root.setAttribute("data-at-density", density);
    }

    const preview = this._lookPreviewRefs?.el;
    if (preview) {
      preview.style.setProperty("--at-prev-accent", tokens.accent);
      preview.style.setProperty("--at-prev-accent-2", tokens.accent2 || tokens.accent);
      preview.style.setProperty("--at-prev-soft", tokens.soft);
      preview.style.setProperty("--at-prev-border", tokens.border);
      preview.style.setProperty("--at-prev-ink", tokens.ink);
      preview.style.setProperty("--at-prev-on", tokens.onAccent);
      preview.style.setProperty("--at-prev-glow", tokens.glow || tokens.soft);
      preview.setAttribute("data-at-surface", surface);
      preview.setAttribute("data-at-radius", radius);
      preview.setAttribute("data-at-density", density);
      preview.setAttribute("data-at-aurora", auroraMode);
      preview.setAttribute("data-at-aurora-palette", auroraPalette);

      if (this._lookPreviewRefs.hexLabel) {
        const customOn = Boolean(this._normalizeHexInput(s.customAccentHex));
        const presetId = s.accentPreset === "obsidian" ? "mono" : s.accentPreset || "copper";
        const presetObj = this._getPalettePresets().find((p) => p.id === presetId);
        const namePart = customOn ? "Custom" : presetObj?.name || "Copper";
        this._lookPreviewRefs.hexLabel.textContent = `${namePart} · ${activeHex.toUpperCase()}`;
      }
    }

    if (this._lookPreviewRefs?.paletteRowEl) {
      this._lookPreviewRefs.paletteRowEl.classList.toggle("is-aurora-off", auroraMode === "off");
    }

    if (typeof document !== "undefined") {
      for (const studioEl of Array.from(document.querySelectorAll(".atelier-studio-root"))) {
        studioEl.setAttribute("data-at-aurora", auroraMode);
        studioEl.setAttribute("data-at-aurora-palette", auroraPalette);
      }
    }

    try {
      this.plugin.applyAtelierAppearance?.();
    } catch (_) {}
  }

  display() {
    const snaps = this._captureScrollSnapshots();
    this.hide();
    if (typeof document !== "undefined") {
      // Avoid full-window backdrop compositing over live views on Windows.
      if (!AT_IS_WIN) document.body?.classList?.toggle("at-atelier-settings-active", true);
    }
    this._displayAbortCtrl = typeof AbortController === "function" ? new AbortController() : null;
    const evtOpts = this._displayAbortCtrl ? { signal: this._displayAbortCtrl.signal } : undefined;
    const { containerEl } = this;
    containerEl.empty();
    containerEl.addClass("atelier-settings-root");
    // Opt out of 16-experience-layer.js's legacy DOM injection (we render .at-exp-setting natively)
    containerEl.dataset.atExpNative = "1";
    this._lookPreviewRefs = null;
    this._identityPreviewRefs = null;
    this._syncAtelierLook();

    // 1. Compact Editorial Header Bar
    const header = containerEl.createDiv({ cls: "at-set-header" });
    const headLeft = header.createDiv({ cls: "at-set-head-left" });
    const titleRow = headLeft.createDiv({ cls: "at-set-title-row" });
    titleRow.createSpan({ cls: "at-set-brand-dot", attr: { "aria-hidden": "true" } });
    titleRow.createEl("h2", { cls: "at-settings-heading", text: "Atelier" });
    this._statusPillEl = titleRow.createSpan({ cls: "at-set-status-pill" });
    this._updateHeaderStatus();

    const headRight = header.createDiv({ cls: "at-set-head-right" });
    const privBtn = headRight.createEl("button", {
      cls: "at-set-privacy-btn",
      text: "How it works",
      attr: { type: "button", title: "How Atelier handles speech, camera privacy & local files" },
    });
    privBtn.addEventListener("click", () => this.plugin.openHowItWorksModal?.(), evtOpts);
    const searchWrap = headRight.createDiv({ cls: "at-set-search-wrap" });
    const searchIco = searchWrap.createSpan({ cls: "at-set-search-ico", attr: { "aria-hidden": "true" } });
    if (typeof mountAtIcon === "function") mountAtIcon(searchIco, "search", { size: 12.5 });

    const searchInp = searchWrap.createEl("input", {
      cls: "at-set-search-inp",
      type: "search",
      placeholder: "Search settings…",
      value: this._searchQuery || "",
      attr: { "aria-label": "Search Atelier settings", spellcheck: "false" },
    });
    this._searchInputEl = searchInp;

    const clearBtn = searchWrap.createEl("button", {
      cls: `at-set-search-clear${this._searchQuery ? " is-visible" : ""}`,
      attr: { type: "button", "aria-label": "Clear search", title: "Clear" },
    });
    if (typeof mountAtIcon === "function") mountAtIcon(clearBtn, "close", { size: 11 });
    else clearBtn.setText("×");
    this._searchClearEl = clearBtn;

    searchInp.addEventListener(
      "input",
      () => {
        this._searchQuery = searchInp.value || "";
        clearBtn.classList.toggle("is-visible", Boolean(this._searchQuery.trim()));
        this._updateNavActive();
        this._renderStage({ preserveScroll: false });
      },
      evtOpts
    );
    searchInp.addEventListener(
      "keydown",
      (e) => {
        if (e.key === "Escape" && this._searchQuery) {
          e.preventDefault();
          e.stopPropagation();
          this._searchQuery = "";
          searchInp.value = "";
          clearBtn.classList.remove("is-visible");
          this._updateNavActive();
          this._renderStage({ preserveScroll: false });
        }
      },
      evtOpts
    );
    clearBtn.addEventListener(
      "click",
      () => {
        this._searchQuery = "";
        searchInp.value = "";
        clearBtn.classList.remove("is-visible");
        this._updateNavActive();
        this._renderStage({ preserveScroll: false });
        searchInp.focus();
      },
      evtOpts
    );

    const wizBtn = headRight.createEl("button", {
      cls: "at-set-head-btn",
      text: "Setup Wizard",
      attr: { type: "button", title: "Launch Setup Wizard" },
    });
    wizBtn.addEventListener(
      "click",
      () => {
        this.app.setting?.close?.();
        this.plugin.openOnboardingModal?.();
      },
      evtOpts
    );

    const tourBtn = headRight.createEl("button", {
      cls: "at-set-head-btn is-quiet",
      text: "Tour",
      attr: { type: "button", title: "Start Interactive Studio Tour" },
    });
    tourBtn.addEventListener(
      "click",
      () => {
        this.app.setting?.close?.();
        if (typeof startAtelierStudioTour === "function") {
          startAtelierStudioTour(this.plugin);
        } else {
          this.plugin.startGuidedTour?.();
        }
      },
      evtOpts
    );

    // 2. Segmented 5-Category Navigation Rail
    const categories = [
      { id: "spaces", label: "Spaces", icon: "layout-bento" },
      { id: "appearance", label: "Appearance", icon: "palette" },
      { id: "layouts", label: "Custom Layouts", icon: "layout-bento" },
      { id: "schedule", label: "Schedule", icon: "calendar" },
      { id: "vault", label: "Vault", icon: "folder" },
      { id: "integrations", label: "Integrations", icon: "server" },
    ];
    const navWrap = containerEl.createDiv({ cls: "at-set-nav-wrap" });
    const nav = navWrap.createDiv({
      cls: "at-set-nav",
      attr: { role: "tablist", "aria-label": "Atelier settings categories" },
    });
    this._navEl = nav;

    categories.forEach((cat, idx) => {
      const btn = nav.createEl("button", {
        cls: "at-set-tab",
        attr: {
          type: "button",
          role: "tab",
          "data-set-tab": cat.id,
          "aria-selected": "false",
        },
      });
      if (typeof mountAtIcon === "function") mountAtIcon(btn, cat.icon, { size: 12.5 });
      btn.createSpan({ cls: "at-set-tab-lbl", text: cat.label });
      btn.addEventListener("click", () => this._switchCategory(cat.id), evtOpts);
      btn.addEventListener(
        "keydown",
        (e) => {
          if (e.key !== "ArrowRight" && e.key !== "ArrowLeft" && e.key !== "Home" && e.key !== "End") return;
          e.preventDefault();
          let nextIdx = idx;
          if (e.key === "ArrowRight") nextIdx = (idx + 1) % categories.length;
          else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + categories.length) % categories.length;
          else if (e.key === "Home") nextIdx = 0;
          else if (e.key === "End") nextIdx = categories.length - 1;
          const nextCat = categories[nextIdx];
          this._switchCategory(nextCat.id);
          nav.querySelector(`.at-set-tab[data-set-tab="${nextCat.id}"]`)?.focus?.();
        },
        evtOpts
      );
    });
    this._updateNavActive();

    // 3. Active Stage (re-rendered independently so header/search focus stays unbroken)
    this._stageEl = containerEl.createDiv({ cls: "at-set-stage", attr: { role: "tabpanel" } });
    this._renderStage({ preserveScroll: false });

    this._restoreScrollSnapshots(snaps);
  }

  _makeSaveAndRefresh() {
    return async () => {
      if (this.plugin?._unloaded) return;
      await this.plugin.saveSettings();
      this.plugin.refreshOpenViews?.();
      this._updateHeaderStatus();
    };
  }

  _renderStage(opts = {}) {
    if (!this._stageEl || this._stageEl.parentElement !== this.containerEl) return;
    const snaps = opts.preserveScroll !== false ? this._captureScrollSnapshots() : [];
    if (this._stageAbortCtrl) {
      try {
        this._stageAbortCtrl.abort();
      } catch (_) {}
    }
    this._stageAbortCtrl = typeof AbortController === "function" ? new AbortController() : null;
    const evtOpts = this._stageAbortCtrl ? { signal: this._stageAbortCtrl.signal } : undefined;
    const stage = this._stageEl;
    stage.empty();

    const q = String(this._searchQuery || "").trim();
    if (q) {
      stage.setAttribute("data-active-pane", "search");
      this._renderSearchResults(stage, q, evtOpts);
    } else {
      stage.setAttribute("data-active-pane", this._activeCategory);
      const saveAndRefresh = this._makeSaveAndRefresh();
      if (this._activeCategory === "spaces") this._renderSpacesPane(stage, saveAndRefresh, evtOpts, false);
      else if (this._activeCategory === "appearance") this._renderAppearancePane(stage, saveAndRefresh, evtOpts, false);
      else if (this._activeCategory === "layouts") {
        const { body } = this._makeCard(stage, "Custom Layouts", "Store preview");
        const settings = this.plugin.settings;
        const sources = [
          ["Home", settings.homeCanvasLayout || CORE.buildDefaultHomeCanvasLayout(settings)],
          ...(settings.customCanvasTabs || []).map(tab => [tab.name || tab.label || "Custom tab", tab.layout]),
        ];
        body.createEl("p", { text: "Share a layout code now. Store publishing is not connected yet. Codes include widget types, order and sizes only." });
        for (const [name, layout] of sources) {
          if (!layout?.widgets?.length) continue;
          const widgets = layout.widgets.map(({ type, colSpan, rowSpan }, i) =>
            ({ id: "w-" + i, type, colSpan, rowSpan }));
          new Setting(body).setName(name).setDesc(widgets.map(w => w.type).join(" / "))
            .addButton(b => b.setButtonText("Copy share code").onClick(async () => {
              try {
                const code = CORE.encodeCanvasShareCode({ layout: { widgets } });
                if (!code) throw new Error("Empty layout");
                await navigator.clipboard.writeText(code);
                new Notice("Layout code copied");
              } catch { new Notice("Could not copy layout code"); }
            }));
        }
      }
      else if (this._activeCategory === "schedule") this._renderSchedulePane(stage, saveAndRefresh, evtOpts, false);
      else if (this._activeCategory === "vault") this._renderVaultPane(stage, saveAndRefresh, evtOpts, false);
      else if (this._activeCategory === "integrations") this._renderIntegrationsPane(stage, saveAndRefresh, evtOpts, false);
    }

    this._updateHeaderStatus();
    if (snaps.length > 0) this._restoreScrollSnapshots(snaps);
  }

  // ---------------------------------------------------------------------------
  // CROSS-CATEGORY LIVE SEARCH (Zero duplicate control definitions)
  // ---------------------------------------------------------------------------
  _renderSearchResults(stage, rawQuery, evtOpts) {
    const tokens = rawQuery.toLowerCase().split(/\s+/).filter(Boolean);
    const saveAndRefresh = this._makeSaveAndRefresh();
    const scratch = document.createElement("div");

    // Render all 5 panes in expanded search mode so conditional + legacy controls are searchable
    this._renderSpacesPane(scratch, saveAndRefresh, evtOpts, true);
    this._renderAppearancePane(scratch, saveAndRefresh, evtOpts, true);
    this._renderSchedulePane(scratch, saveAndRefresh, evtOpts, true);
    this._renderVaultPane(scratch, saveAndRefresh, evtOpts, true);
    this._renderIntegrationsPane(scratch, saveAndRefresh, evtOpts, true);

    const candidates = Array.from(scratch.querySelectorAll('[data-at-search-item="1"]'));
    const byCat = new Map();
    let matchCount = 0;

    for (const el of candidates) {
      // Skip nested search items if an ancestor already matched and will be moved
      const hay = `${el.textContent || ""} ${el.getAttribute("data-at-keywords") || ""} ${el.getAttribute("data-at-cat") || ""}`.toLowerCase();
      if (!tokens.every((tk) => hay.includes(tk))) continue;
      const cat = el.getAttribute("data-at-cat") || "Settings";
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(el);
      matchCount++;
    }

    const bar = stage.createDiv({ cls: "at-set-search-bar" });
    bar.createSpan({
      cls: "at-set-search-meta",
      text: matchCount > 0 ? `${matchCount} ${matchCount === 1 ? "match" : "matches"} across all categories` : `No matches for “${rawQuery}”`,
    });
    const clearLink = bar.createEl("button", {
      cls: "at-set-inline-link",
      text: "Clear",
      attr: { type: "button" },
    });
    clearLink.addEventListener(
      "click",
      () => {
        this._searchQuery = "";
        if (this._searchInputEl) this._searchInputEl.value = "";
        if (this._searchClearEl) this._searchClearEl.classList.remove("is-visible");
        this._updateNavActive();
        this._renderStage({ preserveScroll: false });
      },
      evtOpts
    );

    if (matchCount === 0) {
      const empty = stage.createDiv({ cls: "at-set-empty" });
      empty.createDiv({ cls: "at-set-empty-title", text: "Nothing matched" });
      empty.createDiv({ cls: "at-set-empty-hint", text: "Try spaces, theme, sound, reminders, folders, or homelab" });
      return;
    }

    for (const [cat, nodes] of byCat.entries()) {
      const { body } = this._makeCard(stage, cat);
      for (const node of nodes) {
        if (node.classList.contains("at-set-space-card")) {
          node.classList.add("is-search-row");
        }
        body.appendChild(node);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 1. SPACES PANE (Default Landing View)
  // ---------------------------------------------------------------------------
  _renderSpacesPane(parent, saveAndRefresh, evtOpts, searchMode = false) {
    const s = this.plugin.settings;
    const spaces = this._getSpacesCatalog();
    const counts = this._getVaultSpaceCounts(s);
    const enabledSpaces = spaces.filter((sp) => this._isSpaceOn(sp, s));
    const enabledCount = enabledSpaces.length;

    const headBadge = document.createElement("span");
    headBadge.className = "at-set-count-chip";
    headBadge.textContent = `${enabledCount} / ${spaces.length} active`;

    const { body: spacesBody } = this._makeCard(parent, "Workspace Spaces", headBadge);
    const grid = spacesBody.createDiv({ cls: "at-set-spaces-grid" });

    for (const sp of spaces) {
      const isOn = this._isSpaceOn(sp, s);
      const isLastActive = isOn && enabledCount <= 1;
      const label = this._spaceLabel(sp, s);
      const passive = !isOn ? this._formatPassiveSignal(sp.id, counts) : "";
      const isTrayOpen = !searchMode && this._openSpaceTray === sp.id;

      const card = grid.createDiv({
        cls: `at-set-space-card${isOn ? " is-on" : ""}${isTrayOpen ? " is-configuring" : ""}`,
        attr: { "data-space-id": sp.id },
      });
      this._tagSearch(
        card,
        "Spaces",
        `${label} ${sp.id} ${sp.desc || ""} ${sp.flag || ""} tab module space`
      );

      const top = card.createDiv({ cls: "at-set-space-top" });
      const info = top.createDiv({ cls: "at-set-space-info" });
      const icoWrap = info.createSpan({ cls: "at-set-space-ico", attr: { "aria-hidden": "true" } });
      if (typeof mountAtIcon === "function") mountAtIcon(icoWrap, sp.icon || "layout-bento", { size: 14, accent: isOn });

      const textCol = info.createDiv({ cls: "at-set-space-text" });
      const nameRow = textCol.createDiv({ cls: "at-set-space-name-row" });
      nameRow.createSpan({ cls: "at-set-space-name", text: label });
      if (passive) {
        nameRow.createSpan({ cls: "at-set-space-signal", text: passive });
      }
      if (sp.desc) {
        textCol.createDiv({ cls: "at-set-space-desc", text: sp.desc });
      }

      const controls = top.createDiv({ cls: "at-set-space-ctrls" });
      const toggle = controls.createEl("button", {
        cls: `checkbox-container at-set-space-toggle${isOn ? " is-enabled" : ""}${isLastActive ? " is-locked" : ""}`,
        attr: {
          type: "button",
          role: "switch",
          "aria-checked": String(isOn),
          "aria-label": `Toggle ${label} space`,
          title: isLastActive ? "Keep at least one space active" : `${isOn ? "Disable" : "Enable"} ${label}`,
        },
      });
      toggle.addEventListener(
        "click",
        async () => {
          const curOn = this._isSpaceOn(sp, s);
          const curEnabledCnt = spaces.filter((x) => this._isSpaceOn(x, s)).length;
          if (curOn && curEnabledCnt <= 1) {
            new Notice("Keep at least one space active.");
            return;
          }
          const nextVal = !curOn;
          s[sp.flag] = nextVal;
          if (sp.id === "email" && nextVal) {
            s.enableEmail = true;
          }
          // Ensure defaultTab stays pointed at an enabled space
          if (!nextVal && s.defaultTab === sp.id) {
            const resolved =
              typeof CORE !== "undefined" && typeof CORE.resolveLandingTab === "function"
                ? CORE.resolveLandingTab(s)
                : this._getEnabledTabs(s)[0]?.[0] || "overview";
            s.defaultTab = resolved;
          }
          await saveAndRefresh();
          this._renderStage({ preserveScroll: true });
        },
        evtOpts
      );

      if (!searchMode) {
        const foot = card.createDiv({ cls: "at-set-space-foot" });
        if (sp.chord) {
          foot.createSpan({ cls: "at-set-space-kbd", text: `g ${sp.chord}` });
        }
        const cfgBtn = foot.createEl("button", {
          cls: `at-set-space-cfg${isTrayOpen ? " is-open" : ""}`,
          attr: {
            type: "button",
            "aria-expanded": String(isTrayOpen),
            "data-space-cfg": sp.id,
          },
        });
        cfgBtn.createSpan({ text: "Configure" });
        const chv = cfgBtn.createSpan({ cls: "at-set-cfg-chev", attr: { "aria-hidden": "true" } });
        if (typeof mountAtIcon === "function") mountAtIcon(chv, "chevron-down", { size: 11 });
        else chv.setText("▾");
        cfgBtn.addEventListener(
          "click",
          () => {
            this._openSpaceTray = this._openSpaceTray === sp.id ? null : sp.id;
            this._renderStage({ preserveScroll: true });
          },
          evtOpts
        );
      }
    }

    // Inline Properties-style Space Configure Tray
    if (!searchMode && this._openSpaceTray) {
      const activeSpace = spaces.find((x) => x.id === this._openSpaceTray);
      if (activeSpace) {
        this._renderSpaceConfigureTray(spacesBody, activeSpace, saveAndRefresh, evtOpts, false);
      }
    } else if (searchMode) {
      // In search mode, render every space's tray settings so they can be discovered directly
      for (const sp of spaces) {
        this._renderSpaceConfigureTray(spacesBody, sp, saveAndRefresh, evtOpts, true);
      }
    }

    // Launch & Navigation Card
    const { body: launchBody } = this._makeCard(parent, "Launch & Navigation");
    const enabledTabs = this._getEnabledTabs(s);
    const resolvedDefault =
      typeof CORE !== "undefined" && typeof CORE.resolveLandingTab === "function"
        ? CORE.resolveLandingTab(s, s.defaultTab)
        : enabledTabs.some(([id]) => id === s.defaultTab)
        ? s.defaultTab
        : enabledTabs[0]?.[0] || "overview";

    const defTabSet = new Setting(launchBody)
      .setName("Starting space")
      .addDropdown((d) => {
        for (const [id, lbl] of enabledTabs) {
          d.addOption(id, lbl);
        }
        d.setValue(resolvedDefault).onChange(async (v) => {
          s.defaultTab = v;
          await saveAndRefresh();
        });
      });
    this._tagSearch(defTabSet.settingEl, "Spaces", "default tab starting space landing");

    const autoOpenSet = new Setting(launchBody)
      .setName("Auto-open on startup")
      .addToggle((t) =>
        t.setValue(Boolean(s.autoOpenOnStartup)).onChange(async (v) => {
          s.autoOpenOnStartup = v;
          await saveAndRefresh();
        })
      );
    this._tagSearch(autoOpenSet.settingEl, "Spaces", "startup open launch auto");

    const profBtnSet = new Setting(launchBody)
      .setName("Profile button in topbar")
      .addToggle((t) =>
        t.setValue(s.showProfileButton !== false).onChange(async (v) => {
          s.showProfileButton = v;
          await saveAndRefresh();
        })
      );
    this._tagSearch(profBtnSet.settingEl, "Spaces", "profile monogram topbar button");

    const guideCounts =
      typeof CORE !== "undefined" && typeof CORE.countSeenSpaceGuides === "function"
        ? CORE.countSeenSpaceGuides(s)
        : { seen: Object.keys(s.seenSpaceIntros || {}).filter((k) => s.seenSpaceIntros?.[k] === true).length, total: 11 };
    const wtNames = { overview: "Home", calendar: "Agenda", content: "Content", books: "Books", bookmarks: "Bookmarks", memos: "Jots", homelab: "Homelab", gallery: "Gallery" };
    const wtHasFn = typeof CORE !== "undefined" && typeof CORE.hasSpaceWalkthrough === "function" && typeof startAtelierSpaceWalkthrough === "function";
    const wtOrdered = wtHasFn ? Object.keys(wtNames).filter((id) => CORE.hasSpaceWalkthrough(id)) : [];
    const wtDoneMap = s.spaceWalkthroughsDone && typeof s.spaceWalkthroughsDone === "object" ? s.spaceWalkthroughsDone : {};
    const wtDoneCount = wtOrdered.filter((id) => wtDoneMap[id]).length;
    const guidesSummary = wtOrdered.length > 0
      ? `${wtDoneCount}/${wtOrdered.length} tours · Tips ${s.progressiveDiscovery !== false ? "on" : "off"}`
      : `Tips ${s.progressiveDiscovery !== false ? "on" : "off"}`;

    const { body: guidesDrawerBody, setSummary: setGuidesSummary } = this._addDisclosureGroup(launchBody, {
      id: "spaces-guides",
      title: "Guides, tours & walkthroughs",
      summary: guidesSummary,
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    const discSet = new Setting(guidesDrawerBody)
      .setName("Progressive feature discovery")
      .setDesc("Show gentle tips as you explore Atelier for the first time")
      .addToggle((t) =>
        t.setValue(s.progressiveDiscovery !== false).onChange(async (v) => {
          s.progressiveDiscovery = v;
          setGuidesSummary(
            wtOrdered.length > 0
              ? `${wtDoneCount}/${wtOrdered.length} tours · Tips ${v ? "on" : "off"}`
              : `Tips ${v ? "on" : "off"}`
          );
          await saveAndRefresh();
        })
      );
    this._tagSearch(discSet.settingEl, "Spaces", "progressive feature discovery tips guidance hints onboarding");

    const guidesDesc =
      guideCounts.seen > 0
        ? `Replay first-visit setup cards when entering Spaces (${guideCounts.seen} of ${guideCounts.total} seen)`
        : "First-visit setup cards will appear once as you visit each Space";
    const guidesSet = new Setting(guidesDrawerBody)
      .setName("Space setup guides & tour")
      .setDesc(guidesDesc)
      .addButton((b) =>
        b.setButtonText("Reset Space Guides").onClick(async () => {
          if (typeof CORE !== "undefined" && typeof CORE.resetSpaceGuidedSetups === "function") {
            CORE.resetSpaceGuidedSetups(s);
          } else {
            s.seenSpaceIntros = {};
          }
          this.plugin.playSound?.("click");
          await saveAndRefresh();
          guidesSet.setDesc("First-visit setup cards will appear once as you visit each Space");
          new Notice("Space setup guides reset — visit any Space to see its quick setup.");
        })
      )
      .addButton((b) =>
        b.setButtonText("Start Tour").onClick(() => {
          this.app.setting?.close?.();
          if (typeof startAtelierStudioTour === "function") {
            startAtelierStudioTour(this.plugin);
          } else {
            this.plugin.startGuidedTour?.();
          }
        })
      );
    this._tagSearch(
      guidesSet.settingEl,
      "Spaces",
      "tour setup reset space guides first visit intro onboarding walkthrough replay"
    );

    // Hands-on walkthroughs (16b): pick a Space, the tour opens it and spotlights the real controls.
    if (wtHasFn) {
      let pick = wtOrdered.find((id) => !wtDoneMap[id]) || wtOrdered[0];
      const wtSet = new Setting(guidesDrawerBody)
        .setName("Guided walkthroughs")
        .setDesc(`One-minute, hands-on tours that spotlight each Space's real controls (${wtDoneCount} of ${wtOrdered.length} taken)`)
        .addDropdown((d) => {
          for (const id of wtOrdered) d.addOption(id, `${wtNames[id]}${wtDoneMap[id] ? " ✓" : ""}`);
          d.setValue(pick);
          d.onChange((v) => (pick = v));
        })
        .addButton((b) =>
          b
            .setButtonText("Start")
            .setCta()
            .onClick(async () => {
              this.app.setting?.close?.();
              let leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0];
              if (!leaf && typeof this.plugin.activateStudioView === "function") {
                await this.plugin.activateStudioView(null, true).catch(() => {});
                leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0];
              }
              const view = leaf?.view;
              if (!view) return;
              this.app.workspace.revealLeaf?.(leaf);
              setTimeout(() => startAtelierSpaceWalkthrough(view, pick), 160);
            })
        );
      this._tagSearch(wtSet.settingEl, "Spaces", "guided walkthrough tour hands-on spotlight learn help how to");
    }

    // Custom Dashboard Tabs (only when user has created any)
    if (Array.isArray(s.customCanvasTabs) && s.customCanvasTabs.length > 0) {
      const ctBox = launchBody.createDiv({ cls: "at-order-box at-custom-tabs-settings-box" });
      this._tagSearch(ctBox, "Spaces", "custom dashboard tabs canvas");
      const ctHead = ctBox.createDiv({ cls: "at-order-head" });
      const ctTitleWrap = ctHead.createDiv();
      ctTitleWrap.createDiv({ cls: "at-order-title", text: "Custom Dashboard Tabs" });
      ctTitleWrap.createDiv({
        cls: "at-order-desc",
        text: `${s.customCanvasTabs.length} custom ${s.customCanvasTabs.length === 1 ? "tab" : "tabs"}`,
      });
      const ctList = ctBox.createDiv({ cls: "at-order-list" });
      s.customCanvasTabs.forEach((ct, idx) => {
        if (!ct || !ct.id) return;
        const wCount = Array.isArray(ct.layout?.widgets) ? ct.layout.widgets.length : 0;
        const row = ctList.createDiv({ cls: "at-order-row", attr: { "data-custom-tab-id": ct.id } });
        row.createSpan({ cls: "at-order-idx", text: String(idx + 1) });
        row.createSpan({
          cls: "at-order-name",
          text: `${ct.name || ct.id} · ${wCount} ${wCount === 1 ? "widget" : "widgets"}`,
        });
        const btns = row.createDiv({ cls: "at-order-btns" });
        const openBtn = btns.createEl("button", {
          cls: "at-order-reset-btn",
          text: "Open",
          attr: { type: "button", title: `Open ${ct.name || ct.id}` },
        });
        openBtn.addEventListener(
          "click",
          async () => {
            this.app.setting?.close?.();
            await this.plugin.activateStudioView(ct.id, true);
          },
          evtOpts
        );
        const delBtn = btns.createEl("button", {
          cls: "at-order-reset-btn",
          text: "Delete",
          attr: { type: "button", title: `Delete ${ct.name || ct.id}` },
        });
        delBtn.addEventListener(
          "click",
          async () => {
            const tabName = ct.name || ct.id;
            if (typeof CORE !== "undefined" && typeof CORE.deleteCustomCanvasTab === "function") {
              s.customCanvasTabs = CORE.deleteCustomCanvasTab(s.customCanvasTabs, ct.id);
            } else {
              s.customCanvasTabs = (s.customCanvasTabs || []).filter((t) => t && t.id !== ct.id);
            }
            if (Array.isArray(s.tabOrder)) {
              s.tabOrder = s.tabOrder.filter((id) => id !== ct.id);
            }
            await saveAndRefresh();
            new Notice(`Deleted custom tab "${tabName}".`);
            this._renderStage({ preserveScroll: true });
          },
          evtOpts
        );
      });
    }
  }

  _renderSpaceConfigureTray(parent, sp, saveAndRefresh, evtOpts, searchMode = false) {
    const s = this.plugin.settings;
    const label = this._spaceLabel(sp, s);
    const tray = parent.createDiv({
      cls: "at-set-space-tray is-open",
      attr: { "data-tray-space": sp.id },
    });

    if (!searchMode) {
      const head = tray.createDiv({ cls: "at-set-tray-head" });
      const left = head.createDiv({ cls: "at-set-tray-title-wrap" });
      if (typeof mountAtIcon === "function") mountAtIcon(left, sp.icon || "layout-bento", { size: 13, accent: true });
      left.createSpan({ cls: "at-set-tray-title", text: `${label} Settings` });
      const closeBtn = head.createEl("button", {
        cls: "at-set-tray-close",
        attr: { type: "button", "aria-label": `Close ${label} settings` },
      });
      if (typeof mountAtIcon === "function") mountAtIcon(closeBtn, "close", { size: 11.5 });
      else closeBtn.setText("×");
      closeBtn.addEventListener(
        "click",
        () => {
          this._openSpaceTray = null;
          this._renderStage({ preserveScroll: true });
        },
        evtOpts
      );
    }

    const body = tray.createDiv({ cls: "at-set-tray-body" });

    if (sp.id === "overview") {
      if (!searchMode) {
        new Setting(body)
          .setName("Canvas Studio")
          .addButton((b) =>
            b
              .setButtonText("Customize Canvas")
              .setCta()
              .onClick(async () => {
                this.app.setting?.close?.();
                await this.plugin.activateStudioView("overview", true);
                const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
                if (v) {
                  v.activeTab = "overview";
                  if (typeof v.toggleCanvasEditMode === "function") v.toggleCanvasEditMode(true);
                  else {
                    v.canvasEditMode = true;
                    v.render({ preserveScroll: false });
                  }
                }
              })
          )
          .addButton((b) =>
            b.setButtonText("+ Custom Tab").onClick(async () => {
              this.app.setting?.close?.();
              await this.plugin.activateStudioView(null, true);
              const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
              if (v && typeof v.openCreateCustomTabModal === "function") {
                v.openCreateCustomTabModal();
              }
            })
          );
        const jump = body.createEl("button", {
          cls: "at-set-inline-link at-set-tray-jump",
          text: "Home strips & section order →",
          attr: { type: "button" },
        });
        jump.addEventListener("click", () => this._switchCategory("schedule"), evtOpts);
      }
    } else if (sp.id === "calendar") {
      if (!searchMode) {
        new Setting(body)
          .setName("Default Agenda mode")
          .addDropdown((d) =>
            d
              .addOption("tasks", "Tasks")
              .addOption("day", "Day Timeline")
              .addOption("week", "Week Time-Grid")
              .addOption("month", "Month")
              .addOption("year", "Year")
              .setValue(s.defaultCalendarMode || "tasks")
              .onChange(async (v) => {
                s.defaultCalendarMode = v;
                await saveAndRefresh();
              })
          );
        const jump = body.createEl("button", {
          cls: "at-set-inline-link at-set-tray-jump",
          text: "Reminders, clock & folders →",
          attr: { type: "button" },
        });
        jump.addEventListener("click", () => this._switchCategory("schedule"), evtOpts);
      }
    } else if (sp.id === "studio") {
      if (!searchMode) {
        new Setting(body)
          .setName("Content strip on Home")
          .addToggle((t) =>
            t.setValue(Boolean(s.showStudioDesk)).onChange(async (v) => {
              s.showStudioDesk = v;
              await saveAndRefresh();
            })
          );
        const jump = body.createEl("button", {
          cls: "at-set-inline-link at-set-tray-jump",
          text: "Channels & thumbnails →",
          attr: { type: "button" },
        });
        jump.addEventListener("click", () => this._switchCategory("vault"), evtOpts);
      }
    } else if (sp.id === "library") {
      const goalRow = new Setting(body)
        .setName("Yearly reading goal")
        .addText((t) => {
          t.setPlaceholder("12").setValue(String(s.readingGoalYearly || 12));
          if (t.inputEl) {
            t.inputEl.type = "number";
            t.inputEl.min = "1";
            t.inputEl.max = "365";
          }
          t.onChange((v) => {
            const n = parseInt(String(v || "").trim(), 10);
            if (Number.isFinite(n) && n >= 1) {
              s.readingGoalYearly = Math.min(365, n);
              this.debounceSetting("readingGoalYearly", saveAndRefresh);
            }
          });
        });
      this._tagSearch(goalRow.settingEl, "Spaces", "books reading goal yearly target library");

      this._addSegmentedSetting(body, {
        name: "Bookshelf style",
        options: [
          { value: "gallery", label: "Gallery" },
          { value: "ledge", label: "Ledge" },
        ],
        value: s.booksShelfStyle === "ledge" ? "ledge" : "gallery",
        category: "Spaces",
        keywords: "books shelf style gallery ledge display library",
        evtOpts,
        onSelect: async (v) => {
          s.booksShelfStyle = v === "ledge" ? "ledge" : "gallery";
          await saveAndRefresh();
        },
      });

      this._addSegmentedSetting(body, {
        name: "Book color cue",
        options: [
          { value: "hover", label: "Hover tint" },
          { value: "rail", label: "Left rail" },
          { value: "off", label: "Off" },
        ],
        value: ["hover", "rail", "off"].includes(s.booksColorCue) ? s.booksColorCue : "hover",
        category: "Spaces",
        keywords: "books color cue hover highlight accent rail library",
        evtOpts,
        onSelect: async (v) => {
          s.booksColorCue = ["hover", "rail", "off"].includes(v) ? v : "hover";
          await saveAndRefresh();
        },
      });

      if (!searchMode) {
        new Setting(body)
          .setName("Online book metadata")
          .addToggle((t) =>
            t.setValue(s.libraryOnlineMetadata !== false).onChange(async (v) => {
              s.libraryOnlineMetadata = v;
              await saveAndRefresh();
              this._renderStage({ preserveScroll: true });
            })
          );
      }
    } else if (sp.id === "memos") {
      this._addSegmentedSetting(body, {
        name: "Jots layout",
        options: [
          { value: "stream", label: "Stream" },
          { value: "cards", label: "Cards" },
          { value: "journal", label: "Journal" },
        ],
        value: ["stream", "cards", "journal"].includes(s.memosLayout) ? s.memosLayout : "stream",
        category: "Spaces",
        keywords: "jots memos layout stream cards journal view",
        evtOpts,
        onSelect: async (v) => {
          s.memosLayout = ["stream", "cards", "journal"].includes(v) ? v : "stream";
          await saveAndRefresh();
        },
      });

      const flashRow = new Setting(body)
        .setName("On This Day flashbacks")
        .addToggle((t) =>
          t.setValue(s.memosShowFlashback !== false).onChange(async (v) => {
            s.memosShowFlashback = v;
            await saveAndRefresh();
          })
        );
      this._tagSearch(flashRow.settingEl, "Spaces", "jots memos flashback on this day memories");

      const smartRow = new Setting(body)
        .setName("Smart jot suggestions")
        .addToggle((t) =>
          t.setValue(s.memosSmartTagSuggestions !== false).onChange(async (v) => {
            s.memosSmartTagSuggestions = v;
            s.memosSmartIntentCues = v;
            s.memosSmartDuplicateCheck = v;
            await saveAndRefresh();
          })
        );
      this._tagSearch(smartRow.settingEl, "Spaces", "jots memos smart tag suggestions intent duplicate");

      const promRow = new Setting(body)
        .setName("Checklist & task jot on post")
        .addDropdown((d) =>
          d
            .addOption("ask", "Always ask")
            .addOption("auto", "Always promote (5s)")
            .addOption("manual", "Manual")
            .setValue(String(s.memosTaskPromoteMode || "ask"))
            .onChange(async (v) => {
              s.memosTaskPromoteMode = v;
              await saveAndRefresh();
            })
        );
      this._tagSearch(promRow.settingEl, "Spaces", "jots memos task promote checklist post");

      const autoDelRow = new Setting(body)
        .setName("Auto-delete expired jots")
        .setDesc(`${Math.max(1, Number(s.memosAutoDeleteDays) || 30)} day retention`)
        .addToggle((t) =>
          t.setValue(Boolean(s.memosAutoDeleteEnabled)).onChange(async (v) => {
            s.memosAutoDeleteEnabled = v;
            await saveAndRefresh();
          })
        );
      this._tagSearch(autoDelRow.settingEl, "Spaces", "jots memos auto delete expired retention");

      const ctrlRow = new Setting(body)
        .setName("Retention & feed rules")
        .addButton((b) =>
          b.setButtonText("Open Controls").onClick(() => {
            const leaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0];
            const view = leaf?.view || null;
            if (typeof AtelierJotsSettingsModal === "function") {
              new AtelierJotsSettingsModal(this.app, this.plugin, view, this.plugin.lastData || {}).open();
            }
          })
        );
      this._tagSearch(ctrlRow.settingEl, "Spaces", "jots controls rules auto delete protected tags");
    } else if (sp.id === "gallery") {
      this._addSegmentedSetting(body, {
        name: "Masonry columns",
        options: [
          { value: "3", label: "3 Wide" },
          { value: "4", label: "4 Balanced" },
          { value: "5", label: "5 Dense" },
        ],
        value: String(s.galleryColumns || 4),
        category: "Spaces",
        keywords: "gallery masonry columns moodboard density",
        evtOpts,
        onSelect: async (v) => {
          s.galleryColumns = Number(v) || 4;
          await saveAndRefresh();
        },
      });
      const autoPlayRow = new Setting(body)
        .setName("Autoplay video previews")
        .addToggle((t) =>
          t.setValue(Boolean(s.galleryMotionAutoplay)).onChange(async (v) => {
            s.galleryMotionAutoplay = v;
            await saveAndRefresh();
          })
        );
      this._tagSearch(autoPlayRow.settingEl, "Spaces", "gallery motion autoplay video gif preview");

      if (!searchMode) {
        const jump = body.createEl("button", {
          cls: "at-set-inline-link at-set-tray-jump",
          text: "Media folder path →",
          attr: { type: "button" },
        });
        jump.addEventListener("click", () => this._switchCategory("vault"), evtOpts);
      }
    } else if (sp.id === "bookmarks") {
      this._addSegmentedSetting(body, {
        name: "Bookmark Quick-Save mode",
        options: [
          { value: "instant", label: "Instant" },
          { value: "preview", label: "Preview modal" },
        ],
        value: s.bookmarkQuickSaveMode === "preview" ? "preview" : "instant",
        category: "Spaces",
        keywords: "bookmarks quick save mode instant preview",
        evtOpts,
        onSelect: async (v) => {
          s.bookmarkQuickSaveMode = v === "preview" ? "preview" : "instant";
          await saveAndRefresh();
        },
      });

      const fetchRow = new Setting(body)
        .setName("Auto-fetch bookmark covers")
        .addToggle((t) =>
          t.setValue(s.bookmarkAutoFetchMetadata !== false).onChange(async (v) => {
            s.bookmarkAutoFetchMetadata = v;
            await saveAndRefresh();
          })
        );
      this._tagSearch(fetchRow.settingEl, "Spaces", "bookmarks auto fetch covers metadata images");
    } else if (sp.id === "email") {
      if (!searchMode) {
        new Setting(body)
          .setName("Enable Email Triage")
          .addToggle((t) =>
            t.setValue(Boolean(s.enableEmail)).onChange(async (v) => {
              s.enableEmail = v;
              await saveAndRefresh();
              this._renderStage({ preserveScroll: true });
            })
          );
        const jump = body.createEl("button", {
          cls: "at-set-inline-link at-set-tray-jump",
          text: "Inbox path, save folder & VIPs →",
          attr: { type: "button" },
        });
        jump.addEventListener("click", () => this._switchCategory("integrations"), evtOpts);
      }
    } else if (sp.id === "ecosystem") {
      if (!searchMode) {
        new Setting(body)
          .setName("Server Vitals strip")
          .addToggle((t) =>
            t.setValue(s.showHomelabVitals !== false).onChange(async (v) => {
              s.showHomelabVitals = v;
              await saveAndRefresh();
            })
          );
        const jump = body.createEl("button", {
          cls: "at-set-inline-link at-set-tray-jump",
          text: "All connected services & URLs →",
          attr: { type: "button" },
        });
        jump.addEventListener("click", () => this._switchCategory("integrations"), evtOpts);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // VISUAL HERO BANNER / COVER GALLERY PICKER HELPERS
  // ---------------------------------------------------------------------------
  _resolveVaultImageSrc(rawPath) {
    const clean = String(rawPath || "").trim();
    if (!clean) return "";
    if (/^(https?:|app:|capacitor:|data:image\/)/i.test(clean)) return clean;
    try {
      const file = this.app?.vault?.getAbstractFileByPath?.(clean);
      if (file && typeof this.app?.vault?.getResourcePath === "function") {
        return this.app.vault.getResourcePath(file) || "";
      }
      if (typeof this.app?.vault?.adapter?.getResourcePath === "function") {
        return this.app.vault.adapter.getResourcePath(clean) || "";
      }
    } catch (_) {}
    return "";
  }

  _getVaultBannerImages(query = "", limit = 24) {
    const files = this.app?.vault?.getFiles?.() || [];
    const curSelected = String(this.plugin?.settings?.heroImage || "").trim();
    const imgExts = /\.(png|jpe?g|webp|avif|gif)$/i;
    const allImages = files.filter((f) => {
      const p = String(f?.path || "");
      if (!p || !imgExts.test(p)) return false;
      if (/^\.obsidian\//i.test(p)) return false;
      return true;
    });

    allImages.sort((a, b) => {
      if (a.path === curSelected && b.path !== curSelected) return -1;
      if (b.path === curSelected && a.path !== curSelected) return 1;
      const aBanner = /(?:^|\/)(?:hero|banner|cover|header|wall|assets\/images)/i.test(a.path) ? 1 : 0;
      const bBanner = /(?:^|\/)(?:hero|banner|cover|header|wall|assets\/images)/i.test(b.path) ? 1 : 0;
      if (aBanner !== bBanner) return bBanner - aBanner;
      const am = Number(a?.stat?.mtime) || 0;
      const bm = Number(b?.stat?.mtime) || 0;
      if (am !== bm) return bm - am;
      return String(a.path).localeCompare(String(b.path));
    });

    const q = String(query || "").trim().toLowerCase();
    const matched = q
      ? allImages.filter((f) => `${f.path || ""} ${f.name || ""}`.toLowerCase().includes(q))
      : allImages;

    return {
      items: matched.slice(0, Math.max(1, limit)),
      total: matched.length,
      allTotal: allImages.length,
    };
  }

  _resolveHeroCoverSettings(s = {}) {
    const clampY = (val, fb = 50) => {
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : fb;
    };
    const rawPos = String(s.heroCoverPosition || "center").trim().toLowerCase();
    const posMode = ["top", "center", "bottom", "custom"].includes(rawPos) ? rawPos : "center";
    const posY =
      posMode === "top"
        ? 0
        : posMode === "bottom"
        ? 100
        : posMode === "custom"
        ? clampY(s.heroCoverPositionY, 50)
        : 50;
    const rawScrim = String(s.heroCoverScrim || "adaptive").trim().toLowerCase();
    const scrimMode = ["adaptive", "soft", "deep", "clear"].includes(rawScrim) ? rawScrim : "adaptive";
    const rawHeight = String(s.heroCoverHeight || "auto").trim().toLowerCase();
    const heightMode = ["auto", "compact", "editorial", "cinema"].includes(rawHeight) ? rawHeight : "auto";
    const themeAdapt = s.heroCoverThemeAdapt !== false;
    return { posMode, posY, scrimMode, heightMode, themeAdapt };
  }

  _sampleIdentityPreviewTone(imgEl, posY, targetEl) {
    if (!targetEl) return;
    if (!imgEl || !imgEl.naturalWidth || !imgEl.naturalHeight) {
      targetEl.setAttribute("data-hero-tone", "balanced");
      return;
    }
    try {
      const canvas = document.createElement("canvas");
      canvas.width = 16;
      canvas.height = 16;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) {
        targetEl.setAttribute("data-hero-tone", "balanced");
        return;
      }
      const nw = imgEl.naturalWidth;
      const nh = imgEl.naturalHeight;
      const targetAspect = 3.2;
      let sx = 0;
      let sy = 0;
      let sw = nw;
      let sh = nh;
      if (nw / nh < targetAspect) {
        sh = Math.max(1, nw / targetAspect);
        sy = Math.max(0, (nh - sh) * (posY / 100));
      } else {
        sw = Math.max(1, nh * targetAspect);
        sx = Math.max(0, (nw - sw) * 0.5);
      }
      ctx.drawImage(imgEl, sx, sy, sw, sh, 0, 0, 16, 16);
      const pixels = ctx.getImageData(0, 0, 16, 16).data;
      let allSum = 0;
      let allW = 0;
      let zoneSum = 0;
      let zoneW = 0;
      for (let y = 0; y < 16; y++) {
        for (let x = 0; x < 16; x++) {
          const idx = (y * 16 + x) * 4;
          const a = pixels[idx + 3] / 255;
          if (a <= 0.02) continue;
          const lum = (0.2126 * pixels[idx] + 0.7152 * pixels[idx + 1] + 0.0722 * pixels[idx + 2]) / 255;
          allSum += lum * a;
          allW += a;
          if (y >= 7 && x <= 10) {
            zoneSum += lum * a;
            zoneW += a;
          }
        }
      }
      const avgLuma = allW > 0 ? allSum / allW : 0.45;
      const zoneLuma = zoneW > 0 ? zoneSum / zoneW : avgLuma;
      const effLuma = zoneLuma * 0.65 + avgLuma * 0.35;
      const tone = effLuma >= 0.6 ? "bright" : effLuma <= 0.28 ? "dark" : "balanced";
      targetEl.setAttribute("data-hero-tone", tone);
    } catch (_) {
      targetEl.setAttribute("data-hero-tone", "balanced");
    }
  }

  _syncLiveStudioHeroAttrs() {
    if (typeof document === "undefined") return;
    const s = this.plugin?.settings || {};
    const cover = this._resolveHeroCoverSettings(s);
    for (const heroEl of Array.from(document.querySelectorAll(".atelier-studio-root .at-hero"))) {
      heroEl.style.setProperty("--at-hero-cover-pos-y", `${cover.posY}%`);
      heroEl.setAttribute("data-hero-pos", cover.posMode);
      heroEl.setAttribute("data-hero-scrim", cover.scrimMode);
      heroEl.setAttribute("data-hero-height", cover.heightMode);
      heroEl.closest?.(".at-bento-widget")?.setAttribute("data-hero-height", cover.heightMode);
      heroEl.setAttribute("data-hero-theme-adapt", cover.themeAdapt ? "on" : "off");
      heroEl.classList.toggle("at-hero-compact", cover.heightMode === "compact");
      heroEl.classList.toggle("at-hero-editorial", cover.heightMode === "editorial");
      heroEl.classList.toggle("at-hero-cinema", cover.heightMode === "cinema");
    }
  }

  _syncIdentityPreview() {
    const refs = this._identityPreviewRefs;
    const s = this.plugin?.settings;
    if (!refs || !s || !refs.el?.isConnected) return;

    const hr = new Date().getHours();
    const greetWord = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
    const name = String(s.greetingName || "").trim();
    if (refs.titleEl) {
      refs.titleEl.textContent = name ? `${greetWord}, ${name}` : greetWord;
    }

    const cover = this._resolveHeroCoverSettings(s);
    refs.el.style.setProperty("--at-hero-cover-pos-y", `${cover.posY}%`);
    refs.el.setAttribute("data-hero-pos", cover.posMode);
    refs.el.setAttribute("data-hero-scrim", cover.scrimMode);
    refs.el.setAttribute("data-hero-height", cover.heightMode);
    refs.el.setAttribute("data-hero-theme-adapt", cover.themeAdapt ? "on" : "off");

    const wxCache = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
    const resolvedCover =
      typeof CORE !== "undefined" && typeof CORE.resolveAdaptiveHeroCover === "function"
        ? CORE.resolveAdaptiveHeroCover(s, {
            now: new Date(),
            visitSeq: 0,
            weatherCode: wxCache && wxCache.code !== undefined ? wxCache.code : undefined,
            weatherCondition: wxCache?.condition || "",
            favoriteImages: Array.isArray(s.galleryFavorites) ? s.galleryFavorites : [],
          })
        : {
            path: String(s.heroImage || "").trim(),
            mode: "single",
            reasonLabel: "Single cover",
            slotKey: "single",
            poolSize: s.heroImage ? 1 : 0,
            canShuffle: false,
          };

    refs.el.setAttribute("data-hero-cover-mode", resolvedCover.mode || "single");
    refs.el.setAttribute("data-hero-cover-slot", resolvedCover.slotKey || "");

    const heroPath = String(resolvedCover.path || "").trim();
    const resolvedSrc = this._resolveVaultImageSrc(heroPath);
    if (refs.mediaEl) {
      if (resolvedSrc) {
        if (refs.lastSrc === resolvedSrc && refs.imgEl && refs.imgEl.isConnected) {
          if (refs.imgEl.complete && refs.imgEl.naturalWidth > 0) {
            refs.el.classList.add("has-photo");
            this._sampleIdentityPreviewTone(refs.imgEl, cover.posY, refs.el);
          }
        } else {
          refs.mediaEl.empty();
          refs.lastSrc = resolvedSrc;
          const img = refs.mediaEl.createEl("img", {
            cls: "at-set-identity-prev-img",
            attr: { src: resolvedSrc, alt: "", decoding: "async" },
          });
          if (/^https?:\/\//i.test(resolvedSrc)) {
            img.crossOrigin = "anonymous";
          }
          refs.imgEl = img;
          img.addEventListener("load", () => {
            if (img.naturalWidth > 0) {
              refs.el.classList.add("has-photo");
              const latest = this._resolveHeroCoverSettings(this.plugin?.settings || {});
              this._sampleIdentityPreviewTone(img, latest.posY, refs.el);
            } else {
              img.remove();
              refs.imgEl = null;
            }
          });
          img.addEventListener("error", () => {
            img.remove();
            refs.imgEl = null;
            refs.lastSrc = "";
            refs.el.classList.remove("has-photo");
            refs.el.removeAttribute("data-hero-tone");
          });
        }
      } else {
        refs.mediaEl.empty();
        refs.imgEl = null;
        refs.lastSrc = "";
        refs.el.classList.remove("has-photo");
        refs.el.removeAttribute("data-hero-tone");
      }
    }

    if (refs.metaEl) {
      const scrimLbl = cover.scrimMode.charAt(0).toUpperCase() + cover.scrimMode.slice(1);
      if (heroPath) {
        const base = heroPath.split("/").pop() || heroPath;
        if (resolvedCover.mode === "single") {
          refs.metaEl.textContent = `${base} · ${cover.posY}% · ${scrimLbl}`;
          refs.metaEl.title = heroPath;
        } else {
          refs.metaEl.textContent = `${resolvedCover.reasonLabel} · ${cover.posY}% · ${scrimLbl}`;
          refs.metaEl.title = `${resolvedCover.reasonLabel} — ${heroPath}`;
        }
      } else if (resolvedCover.mode !== "single") {
        refs.metaEl.textContent = `${resolvedCover.reasonLabel} · Ambient gradient cover`;
        refs.metaEl.title = "";
      } else {
        refs.metaEl.textContent = "Ambient gradient cover";
        refs.metaEl.title = "";
      }
    }
    if (refs.clearBtn) {
      refs.clearBtn.classList.toggle("is-hidden", !String(s.heroImage || "").trim());
    }
    if (refs.coverControlsEl) {
      const hasAnyCover =
        typeof CORE !== "undefined" && typeof CORE.hasConfiguredHeroCover === "function"
          ? CORE.hasConfiguredHeroCover(s)
          : Boolean(heroPath);
      const showCtrls = Boolean(hasAnyCover || refs.searchMode);
      refs.coverControlsEl.hidden = !showCtrls;
      refs.coverControlsEl.classList.toggle("is-visible", showCtrls);
    }
  }

  _renderHeroBannerPicker(host, heroInputEl, saveAndRefresh, evtOpts) {
    if (!host) return;
    host.empty();
    const s = this.plugin.settings;
    const { items, total, allTotal } = this._getVaultBannerImages(this._heroPickerQuery, 24);

    const bar = host.createDiv({ cls: "at-set-hero-picker-bar" });
    const leftMeta = bar.createDiv({ cls: "at-set-hero-picker-meta" });
    const countTxt =
      allTotal === 0
        ? "No vault images found"
        : total > items.length
        ? `Showing ${items.length} of ${total} vault images`
        : `${total} vault ${total === 1 ? "image" : "images"}`;
    leftMeta.createSpan({ cls: "at-set-hero-picker-count", text: countTxt });

    const rightCtrls = bar.createDiv({ cls: "at-set-hero-picker-ctrls" });
    if (allTotal > 8) {
      const filtInp = rightCtrls.createEl("input", {
        cls: "at-set-hero-picker-filter",
        type: "search",
        placeholder: "Filter images…",
        value: this._heroPickerQuery || "",
        attr: { "aria-label": "Filter vault banner images", spellcheck: "false" },
      });
      filtInp.addEventListener(
        "input",
        () => {
          this._heroPickerQuery = filtInp.value || "";
          const gridHost = host.querySelector(".at-set-hero-picker-grid-host");
          if (gridHost) {
            this._renderHeroBannerThumbs(gridHost, heroInputEl, saveAndRefresh, evtOpts);
          }
          const cntEl = host.querySelector(".at-set-hero-picker-count");
          const next = this._getVaultBannerImages(this._heroPickerQuery, 24);
          if (cntEl) {
            cntEl.textContent =
              next.total > next.items.length
                ? `Showing ${next.items.length} of ${next.total} vault images`
                : `${next.total} matching ${next.total === 1 ? "image" : "images"}`;
          }
        },
        evtOpts
      );
    }

    const noneBtn = rightCtrls.createEl("button", {
      cls: `at-set-quiet-chip${!String(s.heroImage || "").trim() ? " is-active" : ""}`,
      text: "No photo",
      attr: { type: "button", title: "Use ambient gradient instead of a photo" },
    });
    noneBtn.addEventListener(
      "click",
      async () => {
        s.heroImage = "";
        if (heroInputEl) heroInputEl.value = "";
        this._syncIdentityPreview();
        host.querySelectorAll(".at-set-hero-thumb.is-selected").forEach((el) => {
          el.classList.remove("is-selected");
          el.setAttribute("aria-pressed", "false");
        });
        noneBtn.classList.add("is-active");
        this.plugin.playSound?.("click");
        await saveAndRefresh();
      },
      evtOpts
    );

    const gridHost = host.createDiv({ cls: "at-set-hero-picker-grid-host" });
    this._renderHeroBannerThumbs(gridHost, heroInputEl, saveAndRefresh, evtOpts, noneBtn);
  }

  _renderHeroBannerThumbs(gridHost, heroInputEl, saveAndRefresh, evtOpts, noneBtn = null) {
    if (!gridHost) return;
    gridHost.empty();
    const s = this.plugin.settings;
    const { items, allTotal } = this._getVaultBannerImages(this._heroPickerQuery, 24);

    if (items.length === 0) {
      gridHost.createDiv({
        cls: "at-set-hero-picker-empty",
        text:
          allTotal === 0
            ? "Drop a JPG, PNG, or WebP image anywhere in your vault to pick it as your Home cover."
            : `No images matched “${this._heroPickerQuery}”.`,
      });
      return;
    }

    const grid = gridHost.createDiv({
      cls: "at-set-hero-picker-grid",
      attr: { role: "group", "aria-label": "Vault cover images" },
    });

    const curHero = String(s.heroImage || "").trim();
    const thumbBtns = [];

    for (const file of items) {
      const isSelected = file.path === curHero;
      const src = this._resolveVaultImageSrc(file.path);
      const btn = grid.createEl("button", {
        cls: `at-set-hero-thumb${isSelected ? " is-selected" : ""}`,
        attr: {
          type: "button",
          "aria-pressed": String(isSelected),
          "data-hero-path": file.path,
          title: file.path,
        },
      });
      const mediaWrap = btn.createDiv({ cls: "at-set-hero-thumb-media" });
      if (src) {
        const img = mediaWrap.createEl("img", {
          cls: "at-set-hero-thumb-img",
          attr: { src, alt: file.basename || file.name, loading: "lazy", decoding: "async" },
        });
        img.addEventListener("error", () => {
          img.remove();
          btn.classList.add("is-broken");
        });
      }
      const checkBadge = mediaWrap.createSpan({ cls: "at-set-hero-thumb-check", attr: { "aria-hidden": "true" } });
      if (typeof mountAtIcon === "function") mountAtIcon(checkBadge, "check", { size: 10 });
      else checkBadge.setText("✓");

      const cap = btn.createDiv({ cls: "at-set-hero-thumb-cap", text: file.name });
      void cap;

      btn.addEventListener(
        "click",
        async () => {
          s.heroImage = file.path;
          if (heroInputEl) heroInputEl.value = file.path;
          for (const other of thumbBtns) {
            const on = other === btn;
            other.classList.toggle("is-selected", on);
            other.setAttribute("aria-pressed", String(on));
          }
          if (noneBtn) noneBtn.classList.remove("is-active");
          this._syncIdentityPreview();
          this.plugin.playSound?.("click");
          await saveAndRefresh();
        },
        evtOpts
      );
      thumbBtns.push(btn);
    }
  }

  _renderHeroPoolSection(host, saveAndRefresh, evtOpts, searchMode = false) {
    if (!host) return;
    host.empty();
    const s = this.plugin.settings;
    if (!Array.isArray(s.heroCoverPool)) s.heroCoverPool = [];

    const poolWrap = host.createDiv({
      cls: "at-set-hero-pool-panel",
      attr: { "data-hero-pool-panel": "1" },
    });

    const bar = poolWrap.createDiv({ cls: "at-set-hero-picker-bar" });
    const leftMeta = bar.createDiv({ cls: "at-set-hero-picker-meta" });
    const countEl = leftMeta.createSpan({ cls: "at-set-hero-picker-count" });

    const rightCtrls = bar.createDiv({ cls: "at-set-hero-picker-ctrls" });
    const { allTotal } = this._getVaultBannerImages("", 48);

    const gridHost = poolWrap.createDiv({ cls: "at-set-hero-picker-grid-host" });

    const clearPoolBtn = rightCtrls.createEl("button", {
      cls: `at-set-quiet-chip at-set-hero-pool-clear${s.heroCoverPool.length > 0 ? "" : " is-hidden"}`,
      text: "Clear pool",
      attr: { type: "button", "data-hero-pool-clear": "1", title: "Remove all images from the cover pool" },
    });

    const updatePoolSummary = () => {
      const n = Array.isArray(s.heroCoverPool) ? s.heroCoverPool.length : 0;
      countEl.textContent =
        n === 0
          ? "Click images below to build your cover pool"
          : `${n} ${n === 1 ? "cover" : "covers"} in pool`;
      clearPoolBtn.classList.toggle("is-hidden", n === 0);
    };

    const paintPoolThumbs = () => {
      gridHost.empty();
      const { items, allTotal: totalAll } = this._getVaultBannerImages(this._heroPoolQuery, 36);
      if (items.length === 0) {
        gridHost.createDiv({
          cls: "at-set-hero-picker-empty",
          text:
            totalAll === 0
              ? "Drop JPG, PNG, or WebP images anywhere in your vault to select covers for rotation."
              : `No images matched “${this._heroPoolQuery}”.`,
        });
        return;
      }
      const grid = gridHost.createDiv({
        cls: "at-set-hero-picker-grid is-pool-grid",
        attr: { role: "group", "aria-label": "Hero cover rotation pool" },
      });
      const poolSet = new Set(Array.isArray(s.heroCoverPool) ? s.heroCoverPool : []);
      for (const file of items) {
        const isSelected = poolSet.has(file.path);
        const src = this._resolveVaultImageSrc(file.path);
        const btn = grid.createEl("button", {
          cls: `at-set-hero-thumb${isSelected ? " is-selected" : ""}`,
          attr: {
            type: "button",
            "aria-pressed": String(isSelected),
            "data-hero-pool-path": file.path,
            title: file.path,
          },
        });
        const mediaWrap = btn.createDiv({ cls: "at-set-hero-thumb-media" });
        if (src) {
          const img = mediaWrap.createEl("img", {
            cls: "at-set-hero-thumb-img",
            attr: { src, alt: file.basename || file.name, loading: "lazy", decoding: "async" },
          });
          img.addEventListener("error", () => {
            img.remove();
            btn.classList.add("is-broken");
          });
        }
        const checkBadge = mediaWrap.createSpan({ cls: "at-set-hero-thumb-check", attr: { "aria-hidden": "true" } });
        if (typeof mountAtIcon === "function") mountAtIcon(checkBadge, "check", { size: 10 });
        else checkBadge.setText("✓");
        btn.createDiv({ cls: "at-set-hero-thumb-cap", text: file.name });

        btn.addEventListener(
          "click",
          async () => {
            if (!Array.isArray(s.heroCoverPool)) s.heroCoverPool = [];
            const idx = s.heroCoverPool.indexOf(file.path);
            let nowSelected = false;
            if (idx >= 0) {
              s.heroCoverPool.splice(idx, 1);
              nowSelected = false;
            } else {
              s.heroCoverPool.push(file.path);
              nowSelected = true;
            }
            btn.classList.toggle("is-selected", nowSelected);
            btn.setAttribute("aria-pressed", String(nowSelected));
            updatePoolSummary();
            this._syncIdentityPreview();
            this.plugin.playSound?.("click");
            await saveAndRefresh();
          },
          evtOpts
        );
      }
    };

    if (allTotal > 8 && !searchMode) {
      const filtInp = rightCtrls.createEl("input", {
        cls: "at-set-hero-picker-filter",
        type: "search",
        placeholder: "Filter images…",
        value: this._heroPoolQuery || "",
        attr: { "aria-label": "Filter vault cover pool images", spellcheck: "false" },
      });
      rightCtrls.insertBefore(filtInp, clearPoolBtn);
      filtInp.addEventListener(
        "input",
        () => {
          this._heroPoolQuery = filtInp.value || "";
          paintPoolThumbs();
        },
        evtOpts
      );
    }

    clearPoolBtn.addEventListener(
      "click",
      async () => {
        s.heroCoverPool = [];
        updatePoolSummary();
        paintPoolThumbs();
        this._syncIdentityPreview();
        this.plugin.playSound?.("click");
        await saveAndRefresh();
      },
      evtOpts
    );

    updatePoolSummary();
    if (!searchMode) {
      paintPoolThumbs();
    }

    const favCount = Array.isArray(s.galleryFavorites) ? s.galleryFavorites.filter((p) => typeof p === "string" && p.trim()).length : 0;
    const favRow = new Setting(host)
      .setName("Use Gallery favorites as fallback")
      .setDesc(
        favCount > 0
          ? `Rotates across your ${favCount} starred Gallery ${favCount === 1 ? "image" : "images"} when the pool is empty`
          : "Uses starred Gallery images automatically when the pool is empty"
      )
      .addToggle((t) =>
        t.setValue(Boolean(s.heroCoverPoolUseFavorites)).onChange(async (v) => {
          s.heroCoverPoolUseFavorites = Boolean(v);
          this._syncIdentityPreview();
          await saveAndRefresh();
        })
      );
    favRow.settingEl.classList.add("at-set-sub-row");
    favRow.settingEl.setAttribute("data-hero-pool-favs-row", "1");
    this._tagSearch(favRow.settingEl, "Appearance", "hero cover pool gallery favorites fallback rotation starred");
  }

  _renderHeroSlotsSection(host, kind, saveAndRefresh, evtOpts, searchMode = false) {
    if (!host) return;
    host.empty();
    const s = this.plugin.settings;
    const isWeather = kind === "weather";
    const slotDefs = isWeather
      ? [
          { key: "clear", label: "Clear", sub: "Sunny & fair", icon: "sun" },
          { key: "cloudy", label: "Cloudy", sub: "Partly & overcast", icon: "cloud" },
          { key: "rain", label: "Rain", sub: "Drizzle & showers", icon: "cloud-rain" },
          { key: "storm", label: "Storm", sub: "Thunder & squalls", icon: "cloud-lightning" },
          { key: "snow", label: "Snow / Fog", sub: "Frost, mist & snow", icon: "snowflake" },
        ]
      : [
          { key: "morning", label: "Morning", sub: "5:00 – 11:59", icon: "sunrise" },
          { key: "afternoon", label: "Afternoon", sub: "12:00 – 16:59", icon: "sun" },
          { key: "evening", label: "Evening", sub: "17:00 – 20:59", icon: "sunset" },
          { key: "night", label: "Night", sub: "21:00 – 4:59", icon: "moon" },
        ];

    const slotProp = isWeather ? "heroCoverWeatherSlots" : "heroCoverTimeSlots";
    if (!s[slotProp] || typeof s[slotProp] !== "object" || Array.isArray(s[slotProp])) {
      s[slotProp] = {};
    }

    const activeSlotKey = isWeather
      ? typeof CORE !== "undefined" && typeof CORE.resolveHeroWeatherSlot === "function"
        ? CORE.resolveHeroWeatherSlot(s.weatherCache?.code, s.weatherCache?.condition)
        : "clear"
      : typeof CORE !== "undefined" && typeof CORE.resolveHeroTimeSlot === "function"
      ? CORE.resolveHeroTimeSlot(new Date().getHours())
      : "morning";

    const section = host.createDiv({
      cls: `at-set-hero-slots-section is-${kind}`,
      attr: isWeather ? { "data-hero-weather-slots": "1" } : { "data-hero-time-slots": "1" },
    });

    if (isWeather) {
      const wxCity = String(s.weatherLocation || "").trim();
      const wxCache = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
      const wxLbl =
        typeof CORE !== "undefined" && typeof CORE.HERO_WEATHER_SLOT_LABELS === "object"
          ? CORE.HERO_WEATHER_SLOT_LABELS[activeSlotKey] || "Clear"
          : "Clear";
      const noteText =
        wxCity && wxCache && wxCache.code !== undefined
          ? `Matching live weather: ${wxLbl} · ${wxCache.resolvedName || wxCity}`
          : wxCity
          ? `Weather city set (${wxCity}) — empty slots fall back to Clear.`
          : "Set a Weather city in Home Hero below to match live conditions — empty slots fall back to Clear.";
      section.createDiv({ cls: "at-set-hero-slots-hint", text: noteText });
    }

    const grid = section.createDiv({
      cls: `at-set-hero-slots-grid is-${kind}`,
      attr: { role: "group", "aria-label": isWeather ? "Weather cover slots" : "Time of day cover slots" },
    });

    const slotPickerHost = section.createDiv({
      cls: "at-set-hero-picker at-set-hero-slot-picker",
      attr: { "data-hero-slot-picker": "1" },
    });
    slotPickerHost.hidden = true;

    const renderSlotPicker = () => {
      const activePick = this._activeHeroSlotPicker;
      if (!activePick || activePick.kind !== kind) {
        slotPickerHost.hidden = true;
        slotPickerHost.classList.remove("is-open");
        slotPickerHost.empty();
        return;
      }
      const def = slotDefs.find((d) => d.key === activePick.key);
      if (!def) {
        slotPickerHost.hidden = true;
        return;
      }
      slotPickerHost.hidden = false;
      slotPickerHost.classList.add("is-open");
      slotPickerHost.empty();

      const curVal = String(s[slotProp][def.key] || "").trim();
      const bar = slotPickerHost.createDiv({ cls: "at-set-hero-picker-bar" });
      const leftMeta = bar.createDiv({ cls: "at-set-hero-picker-meta" });
      leftMeta.createSpan({ cls: "at-set-hero-picker-count", text: `Choose cover for ${def.label}` });

      const rightCtrls = bar.createDiv({ cls: "at-set-hero-picker-ctrls" });
      const { allTotal } = this._getVaultBannerImages("", 36);
      const thumbsHost = slotPickerHost.createDiv({ cls: "at-set-hero-picker-grid-host" });

      const paintThumbs = () => {
        thumbsHost.empty();
        const { items, allTotal: totAll } = this._getVaultBannerImages(this._heroSlotPickerQuery, 30);
        if (items.length === 0) {
          thumbsHost.createDiv({
            cls: "at-set-hero-picker-empty",
            text:
              totAll === 0
                ? "Drop JPG, PNG, or WebP images anywhere in your vault to pick a slot cover."
                : `No images matched “${this._heroSlotPickerQuery}”.`,
          });
          return;
        }
        const tGrid = thumbsHost.createDiv({ cls: "at-set-hero-picker-grid" });
        const latestVal = String(s[slotProp][def.key] || "").trim();
        for (const file of items) {
          const isSel = file.path === latestVal;
          const src = this._resolveVaultImageSrc(file.path);
          const tb = tGrid.createEl("button", {
            cls: `at-set-hero-thumb${isSel ? " is-selected" : ""}`,
            attr: {
              type: "button",
              "aria-pressed": String(isSel),
              "data-hero-slot-thumb": file.path,
              title: file.path,
            },
          });
          const mw = tb.createDiv({ cls: "at-set-hero-thumb-media" });
          if (src) {
            const img = mw.createEl("img", {
              cls: "at-set-hero-thumb-img",
              attr: { src, alt: file.basename || file.name, loading: "lazy", decoding: "async" },
            });
            img.addEventListener("error", () => {
              img.remove();
              tb.classList.add("is-broken");
            });
          }
          const chk = mw.createSpan({ cls: "at-set-hero-thumb-check", attr: { "aria-hidden": "true" } });
          if (typeof mountAtIcon === "function") mountAtIcon(chk, "check", { size: 10 });
          else chk.setText("✓");
          tb.createDiv({ cls: "at-set-hero-thumb-cap", text: file.name });

          tb.addEventListener(
            "click",
            async () => {
              s[slotProp][def.key] = file.path;
              this._activeHeroSlotPicker = null;
              this._syncIdentityPreview();
              this.plugin.playSound?.("click");
              await saveAndRefresh();
              this._renderHeroSlotsSection(host, kind, saveAndRefresh, evtOpts, searchMode);
            },
            evtOpts
          );
        }
      };

      if (allTotal > 8) {
        const fInp = rightCtrls.createEl("input", {
          cls: "at-set-hero-picker-filter",
          type: "search",
          placeholder: "Filter images…",
          value: this._heroSlotPickerQuery || "",
          attr: { "aria-label": `Filter images for ${def.label}`, spellcheck: "false" },
        });
        fInp.addEventListener(
          "input",
          () => {
            this._heroSlotPickerQuery = fInp.value || "";
            paintThumbs();
          },
          evtOpts
        );
      }

      if (curVal) {
        const clr = rightCtrls.createEl("button", {
          cls: "at-set-quiet-chip",
          text: "Clear slot",
          attr: { type: "button" },
        });
        clr.addEventListener(
          "click",
          async () => {
            s[slotProp][def.key] = "";
            this._activeHeroSlotPicker = null;
            this._syncIdentityPreview();
            this.plugin.playSound?.("click");
            await saveAndRefresh();
            this._renderHeroSlotsSection(host, kind, saveAndRefresh, evtOpts, searchMode);
          },
          evtOpts
        );
      }

      const closeBtn = rightCtrls.createEl("button", {
        cls: "at-set-quiet-chip",
        text: "Done",
        attr: { type: "button" },
      });
      closeBtn.addEventListener(
        "click",
        () => {
          this._activeHeroSlotPicker = null;
          renderSlotPicker();
          grid.querySelectorAll(".at-set-hero-slot-card.is-picking").forEach((el) => el.classList.remove("is-picking"));
        },
        evtOpts
      );

      paintThumbs();
    };

    for (const def of slotDefs) {
      const assignedPath = String(s[slotProp][def.key] || "").trim();
      const thumbSrc = assignedPath ? this._resolveVaultImageSrc(assignedPath) : "";
      const isPicking = Boolean(this._activeHeroSlotPicker && this._activeHeroSlotPicker.kind === kind && this._activeHeroSlotPicker.key === def.key);
      const isNowActive = def.key === activeSlotKey;

      const card = grid.createDiv({
        cls: `at-set-hero-slot-card${assignedPath ? " has-photo" : ""}${isPicking ? " is-picking" : ""}${isNowActive ? " is-current-slot" : ""}`,
        attr: {
          "data-slot-kind": kind,
          "data-slot-key": def.key,
        },
      });

      const pickTrigger = card.createEl("button", {
        cls: "at-set-hero-slot-trigger",
        attr: {
          type: "button",
          "data-slot-pick": def.key,
          "aria-expanded": String(isPicking),
          title: assignedPath ? `${def.label}: ${assignedPath} — Click to change` : `Choose cover for ${def.label}`,
        },
      });

      const media = pickTrigger.createDiv({ cls: "at-set-hero-slot-media" });
      if (thumbSrc) {
        const img = media.createEl("img", {
          cls: "at-set-hero-slot-img",
          attr: { src: thumbSrc, alt: def.label, loading: "lazy", decoding: "async" },
        });
        img.addEventListener("error", () => img.remove());
      } else {
        const emptyIco = media.createSpan({ cls: "at-set-hero-slot-empty-ico", attr: { "aria-hidden": "true" } });
        if (typeof mountAtIcon === "function") mountAtIcon(emptyIco, def.icon, { size: 18 });
      }

      if (isNowActive) {
        media.createSpan({ cls: "at-set-hero-slot-live-pill", text: "Now" });
      }

      const foot = pickTrigger.createDiv({ cls: "at-set-hero-slot-foot" });
      const titleRow = foot.createDiv({ cls: "at-set-hero-slot-title-row" });
      const icoWrap = titleRow.createSpan({ cls: "at-set-hero-slot-ico", attr: { "aria-hidden": "true" } });
      if (typeof mountAtIcon === "function") mountAtIcon(icoWrap, def.icon, { size: 12, accent: isNowActive });
      titleRow.createSpan({ cls: "at-set-hero-slot-lbl", text: def.label });
      const fileLabel = assignedPath ? assignedPath.split("/").pop() || assignedPath : def.sub;
      foot.createDiv({ cls: "at-set-hero-slot-sub", text: fileLabel });

      pickTrigger.addEventListener(
        "click",
        () => {
          if (this._activeHeroSlotPicker && this._activeHeroSlotPicker.kind === kind && this._activeHeroSlotPicker.key === def.key) {
            this._activeHeroSlotPicker = null;
          } else {
            this._activeHeroSlotPicker = { kind, key: def.key };
          }
          grid.querySelectorAll(".at-set-hero-slot-card").forEach((el) => {
            const on = el === card && Boolean(this._activeHeroSlotPicker);
            el.classList.toggle("is-picking", on);
            el.querySelector(".at-set-hero-slot-trigger")?.setAttribute("aria-expanded", String(on));
          });
          renderSlotPicker();
        },
        evtOpts
      );

      if (assignedPath) {
        const clearBtn = card.createEl("button", {
          cls: "at-set-hero-slot-clear",
          text: "Clear",
          attr: {
            type: "button",
            "data-slot-clear": def.key,
            title: `Clear ${def.label} cover`,
            "aria-label": `Clear ${def.label} cover`,
          },
        });
        clearBtn.addEventListener(
          "click",
          async (ev) => {
            ev.stopPropagation();
            s[slotProp][def.key] = "";
            if (this._activeHeroSlotPicker && this._activeHeroSlotPicker.kind === kind && this._activeHeroSlotPicker.key === def.key) {
              this._activeHeroSlotPicker = null;
            }
            this._syncIdentityPreview();
            this.plugin.playSound?.("click");
            await saveAndRefresh();
            this._renderHeroSlotsSection(host, kind, saveAndRefresh, evtOpts, searchMode);
          },
          evtOpts
        );
      }
    }

    if (this._activeHeroSlotPicker && this._activeHeroSlotPicker.kind === kind) {
      renderSlotPicker();
    }
  }

  // ---------------------------------------------------------------------------
  // 2. APPEARANCE PANE
  // ---------------------------------------------------------------------------
  _renderAppearancePane(parent, saveAndRefresh, evtOpts, searchMode = false) {
    const s = this.plugin.settings;
    const presets = this._getPalettePresets();
    const customHex = this._normalizeHexInput(s.customAccentHex);
    const activePresetId = s.accentPreset === "obsidian" ? "mono" : s.accentPreset || "copper";
    const activeHex = this._resolveAccentHex(s);

    // 1. Greeting & Identity Card (VERY TOP — warm, personal, immediate!)
    const { body: idBody } = this._makeCard(parent, "Greeting & Identity");

    let clearHeroBtn = null;
    if (!searchMode) {
      const idPrev = idBody.createDiv({
        cls: "at-set-identity-preview",
        attr: { role: "region", "aria-label": "Live Home hero greeting preview" },
      });
      const idMedia = idPrev.createDiv({ cls: "at-set-identity-prev-media", attr: { "aria-hidden": "true" } });
      idPrev.createDiv({ cls: "at-set-identity-prev-scrim", attr: { "aria-hidden": "true" } });
      const idCopy = idPrev.createDiv({ cls: "at-set-identity-prev-copy" });
      idCopy.createSpan({ cls: "at-set-identity-prev-eyebrow", text: "HOME HERO PREVIEW" });
      const idTitle = idCopy.createDiv({ cls: "at-set-identity-prev-title" });
      const idMeta = idCopy.createSpan({ cls: "at-set-identity-prev-meta" });
      this._identityPreviewRefs = { el: idPrev, mediaEl: idMedia, titleEl: idTitle, metaEl: idMeta, clearBtn: null };
    }

    const greetRow = new Setting(idBody)
      .setName("Greeting name")
      .addText((t) =>
        t.setPlaceholder("Your name").setValue(s.greetingName || "").onChange((v) => {
          s.greetingName = v.trim();
          this._syncIdentityPreview();
          this.debounceSetting("greetingName", saveAndRefresh);
        })
      );
    this._tagSearch(greetRow.settingEl, "Appearance", "greeting name identity hero personal welcome");

    const validCoverModes = ["single", "every-visit", "interval", "time-of-day", "weather"];
    const curCoverMode = validCoverModes.includes(String(s.heroCoverMode || "").trim().toLowerCase())
      ? String(s.heroCoverMode).trim().toLowerCase()
      : "single";

    const modePanelHost = idBody.createDiv({
      cls: "at-set-hero-mode-panel",
      attr: { "data-hero-mode-panel": "1" },
    });

    const renderModeDisclosure = () => {
      modePanelHost.empty();
      const activeMode = validCoverModes.includes(String(s.heroCoverMode || "").trim().toLowerCase())
        ? String(s.heroCoverMode).trim().toLowerCase()
        : "single";
      modePanelHost.setAttribute("data-active-cover-mode", activeMode);

      if (activeMode === "single" || searchMode) {
        let heroInputEl = null;
        const heroRow = new Setting(modePanelHost)
          .setName("Hero banner image")
          .setDesc("Choose any image from your vault or paste a path")
          .addText((t) => {
            heroInputEl = t.inputEl;
            t.setPlaceholder("assets/images/hero.jpg")
              .setValue(s.heroImage || "")
              .onChange((v) => {
                s.heroImage = v.trim();
                this._syncIdentityPreview();
                this.debounceSetting("heroImage", saveAndRefresh);
              });
          });
        heroRow.settingEl.classList.add("at-set-hero-img-row");
        this._tagSearch(heroRow.settingEl, "Appearance", "hero background image banner cover photo gallery picker vault");

        if (!searchMode) {
          const pickToggleBtn = heroRow.controlEl.createEl("button", {
            cls: `at-set-hero-picker-toggle${this._showHeroPicker ? " is-active" : ""}`,
            attr: {
              type: "button",
              "aria-expanded": String(Boolean(this._showHeroPicker)),
              "data-hero-picker-toggle": "1",
              title: "Browse images in your vault",
            },
          });
          const paintPickerBtn = () => {
            const label = this._showHeroPicker ? "Hide Gallery" : "Choose Image";
            if (typeof setAtButtonContent === "function") {
              setAtButtonContent(pickToggleBtn, "image", label, { size: 12, accent: Boolean(this._showHeroPicker) });
            } else {
              pickToggleBtn.setText(label);
            }
            pickToggleBtn.classList.toggle("is-active", Boolean(this._showHeroPicker));
            pickToggleBtn.setAttribute("aria-expanded", String(Boolean(this._showHeroPicker)));
          };
          paintPickerBtn();

          clearHeroBtn = heroRow.controlEl.createEl("button", {
            cls: `at-set-quiet-chip at-set-hero-clear${String(s.heroImage || "").trim() ? "" : " is-hidden"}`,
            text: "Clear",
            attr: { type: "button", title: "Remove hero banner image" },
          });
          if (this._identityPreviewRefs) this._identityPreviewRefs.clearBtn = clearHeroBtn;

          const pickerHost = modePanelHost.createDiv({
            cls: `at-set-hero-picker${this._showHeroPicker ? " is-open" : ""}`,
            attr: { "data-hero-picker-panel": "1" },
          });
          if (!this._showHeroPicker) pickerHost.hidden = true;

          pickToggleBtn.addEventListener(
            "click",
            () => {
              this._showHeroPicker = !this._showHeroPicker;
              paintPickerBtn();
              pickerHost.hidden = !this._showHeroPicker;
              pickerHost.classList.toggle("is-open", this._showHeroPicker);
              if (this._showHeroPicker) {
                this._renderHeroBannerPicker(pickerHost, heroInputEl, saveAndRefresh, evtOpts);
              }
            },
            evtOpts
          );

          clearHeroBtn.addEventListener(
            "click",
            async () => {
              s.heroImage = "";
              if (heroInputEl) heroInputEl.value = "";
              this._syncIdentityPreview();
              if (this._showHeroPicker) {
                this._renderHeroBannerPicker(pickerHost, heroInputEl, saveAndRefresh, evtOpts);
              }
              this.plugin.playSound?.("click");
              await saveAndRefresh();
            },
            evtOpts
          );

          if (this._showHeroPicker) {
            this._renderHeroBannerPicker(pickerHost, heroInputEl, saveAndRefresh, evtOpts);
          }
        }
      }

      if (activeMode === "interval" || searchMode) {
        const curInterval = ["hourly", "3h", "6h", "daily", "weekly"].includes(String(s.heroCoverInterval || "").trim().toLowerCase())
          ? String(s.heroCoverInterval).trim().toLowerCase()
          : "daily";
        const intSetting = this._addSegmentedSetting(modePanelHost, {
          name: "Change every",
          desc: "Rotates automatically through your cover pool on a calm cadence",
          options: [
            { value: "hourly", label: "Hourly" },
            { value: "3h", label: "3h" },
            { value: "6h", label: "6h" },
            { value: "daily", label: "Daily" },
            { value: "weekly", label: "Weekly" },
          ],
          value: curInterval,
          extraCls: "at-set-hero-interval-row",
          category: "Appearance",
          keywords: "hero cover schedule interval change every hourly 3h 6h daily weekly rotate",
          evtOpts,
          onSelect: async (v) => {
            s.heroCoverInterval = ["hourly", "3h", "6h", "daily", "weekly"].includes(v) ? v : "daily";
            this._syncIdentityPreview();
            this.plugin.playSound?.("click");
            await saveAndRefresh();
          },
        });
        intSetting.settingEl.classList.add("at-set-sub-row");
      }

      if (activeMode === "every-visit" || activeMode === "interval" || searchMode) {
        const poolHost = modePanelHost.createDiv({ cls: "at-set-hero-pool-host" });
        this._renderHeroPoolSection(poolHost, saveAndRefresh, evtOpts, searchMode);
      }

      if (activeMode === "time-of-day" && !searchMode) {
        const timeHost = modePanelHost.createDiv({ cls: "at-set-hero-slots-host" });
        this._renderHeroSlotsSection(timeHost, "time", saveAndRefresh, evtOpts, false);
      }

      if (activeMode === "weather" && !searchMode) {
        const wxHost = modePanelHost.createDiv({ cls: "at-set-hero-slots-host" });
        this._renderHeroSlotsSection(wxHost, "weather", saveAndRefresh, evtOpts, false);
      }
    };

    const coverModeSetting = this._addSegmentedSetting(idBody, {
      name: "Cover mode",
      desc: "Pin a single image or adapt your Home cover automatically",
      options: [
        { value: "single", label: "Single" },
        { value: "every-visit", label: "Every Visit" },
        { value: "interval", label: "Schedule" },
        { value: "time-of-day", label: "Time of Day" },
        { value: "weather", label: "Weather" },
      ],
      value: curCoverMode,
      extraCls: "at-set-hero-mode-row",
      category: "Appearance",
      keywords: "cover mode hero banner rotation single every visit schedule interval time of day morning afternoon evening night weather clear rain storm snow",
      evtOpts,
      onSelect: async (v) => {
        s.heroCoverMode = validCoverModes.includes(v) ? v : "single";
        this._activeHeroSlotPicker = null;
        this._showHeroPicker = false;
        renderModeDisclosure();
        this._syncIdentityPreview();
        this.plugin.playSound?.("click");
        await saveAndRefresh();
      },
    });
    coverModeSetting.settingEl.setAttribute("data-hero-cover-mode-row", "1");
    // Ensure modePanelHost sits right below Cover mode
    idBody.appendChild(modePanelHost);
    renderModeDisclosure();

    // Progressive Live Hero Cover Controls (shown whenever ANY cover/pool/slot is configured OR in search mode)
    const hasHeroImg =
      typeof CORE !== "undefined" && typeof CORE.hasConfiguredHeroCover === "function"
        ? CORE.hasConfiguredHeroCover(s)
        : Boolean(String(s.heroImage || "").trim());
    const cover = this._resolveHeroCoverSettings(s);
    const coverCtrlsWrap = idBody.createDiv({
      cls: `at-set-hero-cover-controls${searchMode || hasHeroImg ? " is-visible" : ""}`,
      attr: { "data-hero-cover-controls": "1" },
    });
    if (!searchMode && !hasHeroImg) {
      coverCtrlsWrap.hidden = true;
    }
    if (this._identityPreviewRefs) {
      this._identityPreviewRefs.coverControlsEl = coverCtrlsWrap;
      this._identityPreviewRefs.searchMode = searchMode;
    }

    const capWord = (w) => {
      const str = String(w || "");
      return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
    };
    const buildCoverSummary = () => {
      const cur = this._resolveHeroCoverSettings(s);
      const posLbl = cur.posMode === "custom" ? `${cur.posY}%` : capWord(cur.posMode);
      return `${posLbl} · ${capWord(cur.scrimMode)} · ${capWord(cur.heightMode)}`;
    };
    const { body: coverFineBody, setSummary: setCoverFineSummary } = this._addDisclosureGroup(coverCtrlsWrap, {
      id: "hero-cover-fine-tune",
      title: "Fine-tune cover framing & contrast",
      summary: buildCoverSummary(),
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    // Cover framing: Segmented Top | Center | Bottom + smooth vertical focal slider (0%-100%)
    const framingRow = new Setting(coverFineBody)
      .setName("Cover framing")
      .setDesc("Shift the vertical focal point so subjects stay cleanly framed");
    framingRow.settingEl.classList.add("at-set-sub-row", "at-set-hero-framing-row");
    this._tagSearch(
      framingRow.settingEl,
      "Appearance",
      "cover framing hero banner position top center bottom vertical focal point slider crop portrait"
    );

    const framingStack = framingRow.controlEl.createDiv({ cls: "at-set-hero-framing-stack" });
    const framingSeg = framingStack.createDiv({
      cls: "at-set-seg",
      attr: { role: "group", "aria-label": "Cover framing preset" },
    });
    const framingBtns = [];
    const focalWrap = framingStack.createDiv({ cls: "at-set-hero-focal-wrap" });
    focalWrap.createSpan({ cls: "at-set-hero-focal-lbl", text: "Focal" });
    const focalSlider = focalWrap.createEl("input", {
      cls: "at-set-hero-focal-slider",
      type: "range",
      attr: {
        min: "0",
        max: "100",
        step: "1",
        value: String(cover.posY),
        "aria-label": "Vertical focal point percentage",
        "data-hero-focal-slider": "1",
      },
    });
    focalSlider.value = String(cover.posY);
    const focalValBadge = focalWrap.createSpan({
      cls: "at-slider-val at-set-hero-focal-val",
      text: `${cover.posY}%`,
    });

    const paintFramingPills = (activePos) => {
      for (const [val, btn] of framingBtns) {
        const isAct = val === activePos;
        btn.classList.toggle("is-active", isAct);
        btn.setAttribute("aria-pressed", String(isAct));
      }
    };

    for (const opt of [
      { value: "top", label: "Top", y: 0 },
      { value: "center", label: "Center", y: 50 },
      { value: "bottom", label: "Bottom", y: 100 },
    ]) {
      const active = cover.posMode === opt.value;
      const b = framingSeg.createEl("button", {
        cls: `at-set-seg-btn${active ? " is-active" : ""}`,
        attr: {
          type: "button",
          "aria-pressed": String(active),
          "data-seg-val": opt.value,
        },
      });
      b.createSpan({ text: opt.label });
      b.addEventListener(
        "click",
        async () => {
          s.heroCoverPosition = opt.value;
          s.heroCoverPositionY = opt.y;
          focalSlider.value = String(opt.y);
          focalValBadge.setText(`${opt.y}%`);
          paintFramingPills(opt.value);
          setCoverFineSummary(buildCoverSummary());
          this._syncIdentityPreview();
          this._syncLiveStudioHeroAttrs();
          this.plugin.playSound?.("click");
          await saveAndRefresh();
        },
        evtOpts
      );
      framingBtns.push([opt.value, b]);
    }

    focalSlider.addEventListener(
      "input",
      () => {
        const nextY = Math.max(0, Math.min(100, Math.round(Number(focalSlider.value) || 0)));
        const nextPos = nextY === 0 ? "top" : nextY === 50 ? "center" : nextY === 100 ? "bottom" : "custom";
        s.heroCoverPositionY = nextY;
        s.heroCoverPosition = nextPos;
        focalValBadge.setText(`${nextY}%`);
        paintFramingPills(nextPos);
        setCoverFineSummary(buildCoverSummary());
        this._syncIdentityPreview();
        this._syncLiveStudioHeroAttrs();
        this.debounceSetting("heroCoverPositionY", saveAndRefresh, 160);
      },
      evtOpts
    );

    // Contrast veil: Adaptive | Soft | Deep | Clear
    this._addSegmentedSetting(coverFineBody, {
      name: "Contrast veil",
      desc: "Balances photo contrast so greeting text stays legible",
      options: [
        { value: "adaptive", label: "Adaptive" },
        { value: "soft", label: "Soft" },
        { value: "deep", label: "Deep" },
        { value: "clear", label: "Clear" },
      ],
      value: cover.scrimMode,
      extraCls: "at-set-sub-row",
      category: "Appearance",
      keywords: "contrast veil hero cover scrim adaptive soft deep clear overlay readability brightness",
      evtOpts,
      onSelect: async (v) => {
        s.heroCoverScrim = ["adaptive", "soft", "deep", "clear"].includes(v) ? v : "adaptive";
        setCoverFineSummary(buildCoverSummary());
        this._syncIdentityPreview();
        this._syncLiveStudioHeroAttrs();
        this.plugin.playSound?.("click");
        await saveAndRefresh();
      },
    });

    // Banner height: Auto | Compact | Editorial | Cinema (resets custom dragged height)
    const customHeroH = Number(s.heroCoverCustomHeight) || 0;
    this._addSegmentedSetting(coverFineBody, {
      name: "Banner height",
      desc: customHeroH > 0 ? `Custom dragged height (${customHeroH}px) — pick a preset to reset` : "Adapts hero height across desktop and mobile",
      options: [
        { value: "auto", label: "Auto" },
        { value: "compact", label: "Compact" },
        { value: "editorial", label: "Editorial" },
        { value: "cinema", label: "Cinema" },
      ],
      value: cover.heightMode,
      extraCls: "at-set-sub-row",
      category: "Appearance",
      keywords: "banner height hero cover size auto compact editorial cinema widescreen custom drag",
      evtOpts,
      onSelect: async (v) => {
        s.heroCoverHeight = ["auto", "compact", "editorial", "cinema"].includes(v) ? v : "auto";
        s.heroCoverCustomHeight = 0;
        setCoverFineSummary(buildCoverSummary());
        this._syncIdentityPreview();
        this._syncLiveStudioHeroAttrs();
        this.plugin.playSound?.("click");
        await saveAndRefresh();
      },
    });

    // Adapt cover to light theme toggle
    const lightAdaptRow = new Setting(coverFineBody)
      .setName("Adapt cover to light theme")
      .setDesc("Blends dark covers gently into Warm Parchment light mode")
      .addToggle((t) =>
        t.setValue(cover.themeAdapt).onChange(async (v) => {
          s.heroCoverThemeAdapt = Boolean(v);
          this._syncIdentityPreview();
          this._syncLiveStudioHeroAttrs();
          await saveAndRefresh();
        })
      );
    lightAdaptRow.settingEl.classList.add("at-set-sub-row");
    this._tagSearch(
      lightAdaptRow.settingEl,
      "Appearance",
      "adapt cover light theme hero warm parchment blend contrast bright mode"
    );

    if (!searchMode) {
      this._syncIdentityPreview();
    }

    // 2. Palette & Look Studio Card
    const hexBadge = document.createElement("span");
    hexBadge.className = "at-set-count-chip at-set-hex-badge";
    const { body: lookBody } = this._makeCard(parent, "Palette & Look Studio", hexBadge);

    // Live Mini Atelier Preview Strip (updates in real time across Dark & Warm Parchment Light)
    if (!searchMode) {
      const prev = lookBody.createDiv({
        cls: "at-set-look-preview",
        attr: { role: "region", "aria-label": "Live Atelier palette preview" },
      });
      const prevAurora = prev.createDiv({ cls: "at-set-prev-aurora", attr: { "aria-hidden": "true" } });
      prevAurora.createDiv({ cls: "at-set-prev-ray at-set-prev-ray-1" });
      prevAurora.createDiv({ cls: "at-set-prev-ray at-set-prev-ray-2" });
      prevAurora.createDiv({ cls: "at-set-prev-ray at-set-prev-ray-3" });

      const prevBar = prev.createDiv({ cls: "at-set-prev-bar" });
      const prevBrand = prevBar.createDiv({ cls: "at-set-prev-brand" });
      prevBrand.createSpan({ cls: "at-set-prev-dot", attr: { "aria-hidden": "true" } });
      prevBrand.createSpan({ cls: "at-set-prev-word", text: "THE ATELIER" });

      const prevNav = prevBar.createDiv({ cls: "at-set-prev-tabs", attr: { "aria-hidden": "true" } });
      prevNav.createSpan({ cls: "at-set-prev-pill is-active", text: "Home" });
      prevNav.createSpan({ cls: "at-set-prev-pill", text: "Agenda" });
      prevNav.createSpan({ cls: "at-set-prev-pill", text: "Books" });

      prevBar.createSpan({ cls: "at-set-prev-cta", text: "+ Capture", attr: { "aria-hidden": "true" } });

      const prevCard = prev.createDiv({ cls: "at-set-prev-card", attr: { "aria-hidden": "true" } });
      const prevCardLeft = prevCard.createDiv({ cls: "at-set-prev-card-left" });
      prevCardLeft.createSpan({ cls: "at-set-prev-title", text: "Today's Focus" });
      prevCardLeft.createSpan({ cls: "at-set-prev-badge", text: "In focus" });
      const prevCardRight = prevCard.createDiv({ cls: "at-set-prev-card-right" });
      prevCardRight.createSpan({ cls: "at-set-prev-stat", text: "4 / 6" });
      prevCardRight.createSpan({ cls: "at-set-prev-track" }).createSpan({ cls: "at-set-prev-fill" });

      this._lookPreviewRefs = { el: prev, hexLabel: hexBadge };
    }

    // Accent Preset Swatches + Custom Color Picker
    const paletteRow = lookBody.createDiv({ cls: "at-set-palette-block" });
    this._tagSearch(
      paletteRow,
      "Appearance",
      "accent palette custom color hex theme copper gold sage mono obsidian crimson cobalt plum"
    );
    const palLabelRow = paletteRow.createDiv({ cls: "at-set-palette-head" });
    palLabelRow.createSpan({ cls: "at-set-palette-lbl", text: "Accent palette" });

    const customWrap = palLabelRow.createDiv({ cls: "at-set-custom-color" });
    const colorWell = customWrap.createEl("label", {
      cls: `at-set-color-well${customHex ? " is-active" : ""}`,
      attr: { title: "Pick custom accent color" },
    });
    const colorInp = colorWell.createEl("input", {
      cls: "at-set-color-inp",
      type: "color",
      value: activeHex,
      attr: { "aria-label": "Custom accent color" },
    });
    const hexInp = customWrap.createEl("input", {
      cls: "at-set-hex-inp",
      type: "text",
      value: activeHex.toUpperCase(),
      placeholder: "#D9844E",
      attr: { maxlength: "7", spellcheck: "false", "aria-label": "Custom accent hex color" },
    });
    const resetBtn = customWrap.createEl("button", {
      cls: `at-set-quiet-chip at-set-hex-reset${customHex ? "" : " is-hidden"}`,
      text: "Reset",
      attr: { type: "button", title: "Reset to preset color" },
    });

    const swatchRow = paletteRow.createDiv({
      cls: "at-set-palette-swatches",
      attr: { role: "group", "aria-label": "Curated accent presets" },
    });
    const swatchBtns = [];
    const paintPresetSelection = () => {
      const hasCustom = Boolean(this._normalizeHexInput(s.customAccentHex));
      const curPreset = s.accentPreset === "obsidian" ? "mono" : s.accentPreset || "copper";
      for (const { id, btn } of swatchBtns) {
        const on = !hasCustom && id === curPreset;
        btn.classList.toggle("is-active", on);
        btn.setAttribute("aria-pressed", String(on));
      }
      colorWell.classList.toggle("is-active", hasCustom);
      resetBtn.classList.toggle("is-hidden", !hasCustom);
    };

    for (const preset of presets) {
      const isOn = !customHex && activePresetId === preset.id;
      const btn = swatchRow.createEl("button", {
        cls: `at-set-swatch-btn${isOn ? " is-active" : ""}`,
        attr: {
          type: "button",
          "aria-pressed": String(isOn),
          "data-palette-id": preset.id,
        },
      });
      const dot = btn.createSpan({ cls: "at-set-swatch-dot", attr: { "aria-hidden": "true" } });
      dot.style.backgroundColor = preset.hex;
      btn.createSpan({ text: preset.name });
      btn.addEventListener(
        "click",
        async () => {
          s.accentPreset = preset.id;
          s.customAccentHex = "";
          const nextHex = this._resolveAccentHex(s);
          colorInp.value = nextHex;
          hexInp.value = nextHex.toUpperCase();
          paintPresetSelection();
          this._syncAtelierLook();
          await saveAndRefresh();
        },
        evtOpts
      );
      swatchBtns.push({ id: preset.id, btn });
    }

    colorInp.addEventListener(
      "input",
      () => {
        const norm = this._normalizeHexInput(colorInp.value);
        if (!norm) return;
        s.customAccentHex = norm;
        hexInp.value = norm.toUpperCase();
        paintPresetSelection();
        this._syncAtelierLook();
        this.debounceSetting("customAccentHex", saveAndRefresh, 160);
      },
      evtOpts
    );

    hexInp.addEventListener(
      "input",
      () => {
        const norm = this._normalizeHexInput(hexInp.value);
        if (!norm) return;
        s.customAccentHex = norm;
        colorInp.value = norm;
        paintPresetSelection();
        this._syncAtelierLook();
        this.debounceSetting("customAccentHex", saveAndRefresh, 220);
      },
      evtOpts
    );

    hexInp.addEventListener(
      "blur",
      () => {
        const cur = this._resolveAccentHex(s);
        hexInp.value = cur.toUpperCase();
        colorInp.value = cur;
      },
      evtOpts
    );

    resetBtn.addEventListener(
      "click",
      async () => {
        s.customAccentHex = "";
        const fallbackHex = this._resolveAccentHex(s);
        colorInp.value = fallbackHex;
        hexInp.value = fallbackHex.toUpperCase();
        paintPresetSelection();
        this._syncAtelierLook();
        await saveAndRefresh();
      },
      evtOpts
    );

    this._addSegmentedSetting(lookBody, {
      name: "Surface",
      options: [
        { value: "editorial", label: "Editorial" },
        { value: "obsidian", label: "Noir" },
        { value: "slate", label: "Slate" },
        { value: "warm", label: "Warm" },
      ],
      value: s.surfaceTone || "editorial",
      category: "Appearance",
      keywords: "surface tone background editorial noir obsidian slate warm",
      evtOpts,
      onSelect: async (v) => {
        s.surfaceTone = v;
        this._syncAtelierLook();
        await saveAndRefresh();
      },
    });

    const curAuroraMode = ["subtle", "atmospheric", "off"].includes(s.ambientAurora) ? s.ambientAurora : "subtle";
    const auroraModeSetting = this._addSegmentedSetting(lookBody, {
      name: "Ambient aurora",
      desc: "Soft top-cascading volumetric light rays behind Studio surfaces",
      options: [
        { value: "subtle", label: "Subtle" },
        { value: "atmospheric", label: "Atmospheric" },
        { value: "off", label: "Off" },
      ],
      value: curAuroraMode,
      extraCls: "at-set-aurora-mode-row",
      category: "Appearance",
      keywords: "ambient aurora lights rays background glow subtle atmospheric off",
      evtOpts,
      onSelect: async (v) => {
        s.ambientAurora = ["subtle", "atmospheric", "off"].includes(v) ? v : "subtle";
        this._syncAtelierLook();
        await saveAndRefresh();
      },
    });

    const curAuroraPalette = s.ambientAuroraPalette === "aurora" ? "aurora" : "accent";
    const auroraPalSetting = this._addSegmentedSetting(lookBody, {
      name: "Aurora palette",
      options: [
        { value: "accent", label: "Accent Harmony" },
        { value: "aurora", label: "Northern Lights", dot: "#74dd92" },
      ],
      value: curAuroraPalette,
      extraCls: "at-set-aurora-palette-row",
      category: "Appearance",
      keywords: "aurora palette accent harmony northern lights emerald sapphire",
      evtOpts,
      onSelect: async (v) => {
        s.ambientAuroraPalette = v === "aurora" ? "aurora" : "accent";
        if (s.ambientAurora === "off") {
          s.ambientAurora = "subtle";
          const modeRow = auroraModeSetting?.settingEl || lookBody.querySelector(".at-set-aurora-mode-row");
          modeRow?.querySelectorAll?.(".at-set-seg-btn")?.forEach?.((btn) => {
            const on = btn.getAttribute("data-seg-val") === "subtle";
            btn.classList.toggle("is-active", on);
            btn.setAttribute("aria-pressed", String(on));
          });
        }
        this._syncAtelierLook();
        await saveAndRefresh();
      },
    });
    if (this._lookPreviewRefs) {
      this._lookPreviewRefs.paletteRowEl =
        auroraPalSetting?.settingEl || lookBody.querySelector(".at-set-aurora-palette-row");
    }

    // Secondary look, breathing room, motion & sound tucked cleanly behind 1-click disclosure
    const XC = typeof AtelierHomePlugin !== "undefined" ? AtelierHomePlugin.experienceCore : null;
    const airPresets = (XC && XC.PAGE_AIR_PRESETS) || [
      { id: "snug", label: "Snug", px: 0 },
      { id: "airy", label: "Airy", px: 64 },
      { id: "guide", label: "Spacious", px: 120 },
      { id: "open", label: "Open sky", px: 184 },
    ];
    const resolveAir = (v) => (XC && XC.resolvePageAir ? XC.resolvePageAir(v) : Math.max(0, Math.min(240, Number(v) || 120)));
    const buildLookMoreSummary = () =>
      `${capWord(s.uiRadius || "balanced")} · ${capWord(s.uiDensity || "comfortable")} · Sound ${s.enableSounds !== false ? "on" : "off"}`;

    const { body: lookMoreBody, setSummary: setLookMoreSummary } = this._addDisclosureGroup(lookBody, {
      id: "look-more-options",
      title: "More look & motion options",
      summary: buildLookMoreSummary(),
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    this._addSegmentedSetting(lookMoreBody, {
      name: "Corners",
      options: [
        { value: "sharp", label: "Sharp" },
        { value: "balanced", label: "Balanced" },
        { value: "soft", label: "Soft" },
      ],
      value: s.uiRadius || "balanced",
      category: "Appearance",
      keywords: "corners radius rounded sharp balanced soft",
      evtOpts,
      onSelect: async (v) => {
        s.uiRadius = v;
        setLookMoreSummary(buildLookMoreSummary());
        this._syncAtelierLook();
        await saveAndRefresh();
      },
    });

    this._addSegmentedSetting(lookMoreBody, {
      name: "Density",
      options: [
        { value: "compact", label: "Compact" },
        { value: "comfortable", label: "Comfortable" },
        { value: "spacious", label: "Spacious" },
      ],
      value: s.uiDensity || "comfortable",
      category: "Appearance",
      keywords: "density spacing compact comfortable spacious",
      evtOpts,
      onSelect: async (v) => {
        s.uiDensity = v;
        setLookMoreSummary(buildLookMoreSummary());
        this._syncAtelierLook();
        await saveAndRefresh();
      },
    });

    this._addSegmentedSetting(lookMoreBody, {
      name: "Card surface style",
      options: [
        { value: "elevated", label: "Elevated" },
        { value: "hairline", label: "Hairline" },
        { value: "flat", label: "Flat" },
      ],
      value: ["elevated", "hairline", "flat"].includes(s.bentoCardStyle) ? s.bentoCardStyle : "elevated",
      category: "Appearance",
      keywords: "bento card style surface elevated hairline flat shadow border home canvas",
      evtOpts,
      onSelect: async (v) => {
        s.bentoCardStyle = ["elevated", "hairline", "flat"].includes(v) ? v : "elevated";
        this.plugin.playSound?.("click");
        await saveAndRefresh();
      },
    });

    {
      const currentAir = resolveAir(s.pageBreathingRoom);
      const previewAir = (px) => {
        for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER) || []) {
          leaf.view?.contentEl?.style?.setProperty?.("--at-page-air", `${px}px`);
        }
      };
      let sliderRef = null;
      let dropRef = null;
      const presetFor = (px) => (airPresets.find((p) => p.px === px) || { id: "custom" }).id;
      const airRow = new Setting(lookMoreBody)
        .setName("Page breathing room")
        .setDesc("Adjust the space between the top toolbar and each page. Narrow panes use a smaller gap.")
        .addDropdown((d) => {
          dropRef = d;
          for (const p of airPresets) d.addOption(p.id, `${p.label} · ${p.px}px`);
          d.addOption("custom", "Custom");
          d.setValue(presetFor(currentAir));
          d.onChange(async (id) => {
            const p = airPresets.find((x) => x.id === id);
            if (!p) return;
            s.pageBreathingRoom = p.px;
            sliderRef?.setValue(p.px);
            previewAir(p.px);
            await this.plugin.saveSettings();
          });
        })
        .addSlider((sl) => {
          sliderRef = sl;
          sl.setLimits(0, 240, 4)
            .setValue(currentAir)
            .setDynamicTooltip()
            .onChange(async (v) => {
              const px = resolveAir(v);
              s.pageBreathingRoom = px;
              previewAir(px);
              dropRef?.setValue(presetFor(px));
              await this.plugin.saveSettings();
            });
          sl.sliderEl?.addEventListener?.("input", () => previewAir(resolveAir(sl.sliderEl.value)));
        });
      airRow.settingEl.classList.add("at-exp-setting");
      this._tagSearch(airRow.settingEl, "Appearance", "page breathing room space spacing top gap header padding aurora layout");
    }

    const spatialRow = new Setting(lookMoreBody)
      .setName("Spatial transitions")
      .addToggle((t) =>
        t.setValue(s.spatialTransitions !== false).onChange(async (v) => {
          s.spatialTransitions = v;
          await saveAndRefresh();
        })
      );
    spatialRow.settingEl.classList.add("at-exp-setting");
    this._tagSearch(spatialRow.settingEl, "Appearance", "spatial transitions view motion glide reduce");

    const dayArcRow = new Setting(lookMoreBody)
      .setName("Today's timeline")
      .addToggle((t) =>
        t.setValue(s.showDayArc !== false).onChange(async (v) => {
          s.showDayArc = v;
          await saveAndRefresh();
        })
      );
    dayArcRow.settingEl.classList.add("at-exp-setting");
    this._tagSearch(dayArcRow.settingEl, "Appearance", "today timeline day arc home hero");

    const soundsOn = s.enableSounds !== false;
    const soundToggleRow = new Setting(lookMoreBody)
      .setName("Tactile sound effects")
      .addToggle((t) =>
        t.setValue(soundsOn).onChange(async (v) => {
          s.enableSounds = v;
          if (v) this.plugin.playSound?.("complete", { force: true });
          setLookMoreSummary(buildLookMoreSummary());
          await saveAndRefresh();
          if (!searchMode) this._renderStage({ preserveScroll: true });
        })
      );
    this._tagSearch(soundToggleRow.settingEl, "Appearance", "tactile sound effects audio chimes");

    if (searchMode || soundsOn) {
      this._addSegmentedSetting(lookMoreBody, {
        name: "Sound character",
        options: [
          { value: "atelier", label: "Warm" },
          { value: "crisp", label: "Crisp" },
          { value: "zen", label: "Zen" },
        ],
        value: s.soundProfile || "atelier",
        category: "Appearance",
        keywords: "sound character profile audio palette warm crisp zen",
        evtOpts,
        onSelect: async (v) => {
          s.soundProfile = v || "atelier";
          this.plugin.playSound?.("complete", { force: true, profile: s.soundProfile });
          await saveAndRefresh();
        },
      });

      const soundSetting = new Setting(lookMoreBody).setName("Sound volume");
      soundSetting.settingEl.classList.add("at-sound-setting");
      this._tagSearch(soundSetting.settingEl, "Appearance", "sound volume preview test slider audio");
      const curSoundPct = Math.round(Number(s.soundVolume ?? 0.35) * 100);
      const soundVolVal = soundSetting.controlEl.createSpan({ cls: "at-slider-val", text: `${curSoundPct}%` });
      soundSetting
        .addSlider((sl) =>
          sl
            .setLimits(5, 100, 5)
            .setValue(curSoundPct)
            .setDynamicTooltip()
            .onChange((v) => {
              soundVolVal.setText(`${v}%`);
              s.soundVolume = Math.max(0.05, Math.min(1, v / 100));
              this.debounceSetting(
                "soundVolume",
                async () => {
                  await this.plugin.saveSettings();
                  this.plugin.playSound?.("complete", { force: true });
                },
                220
              );
            })
        )
        .addButton((b) => {
          this._setTooltipSafe(b, "Preview sound");
          if (b.buttonEl && typeof setAtButtonContent === "function") {
            setAtButtonContent(b.buttonEl, "play", "Test", { size: 12 });
          } else {
            b.setButtonText("Test");
          }
          b.onClick(() => {
            this.plugin.playSound?.("timerEnd", { force: true });
          });
        });
    }

    this._syncAtelierLook();

    // Workspace Style 3x2 Visual Studio Gallery Card
    const styles = this._getWorkspaceStylesCatalog();
    const curArch = String(s.workspaceArchetype || "creator").toLowerCase();
    const undoMeta = this._getUndoStyleMeta(s);

    const buildStyleControls = (hostEl) => {
      if (undoMeta) {
        const undoBtn = hostEl.createEl("button", {
          cls: "at-set-style-undo",
          attr: {
            type: "button",
            "data-style-undo": "1",
            "aria-label": `Undo workspace style and restore ${undoMeta.prevLabel}`,
            title: `Restore ${undoMeta.prevLabel}`,
          },
        });
        if (typeof mountAtIcon === "function") mountAtIcon(undoBtn, "undo", { size: 11.5 });
        undoBtn.createSpan({ text: `Undo "${undoMeta.prevLabel}"` });
        undoBtn.addEventListener(
          "click",
          async () => {
            const labelToRestore = undoMeta.prevLabel;
            if (typeof CORE !== "undefined" && typeof CORE.restoreWorkspaceStyleSnapshot === "function") {
              CORE.restoreWorkspaceStyleSnapshot(s);
            } else if (undoMeta.snap?.values && typeof undoMeta.snap.values === "object") {
              Object.assign(s, undoMeta.snap.values);
              s.workspaceStyleUndoSnapshot = null;
            }
            this.plugin.playSound?.("click");
            await this.plugin.saveSettings();
            this._syncAtelierLook();
            this._syncOpenStudioViews();
            this._updateHeaderStatus();
            new Notice(`Restored ${labelToRestore} workspace.`);
            this._renderStage({ preserveScroll: true });
          },
          evtOpts
        );
      }

      const scopeSeg = hostEl.createDiv({
        cls: "at-set-seg at-set-style-scope",
        attr: { role: "group", "aria-label": "Workspace style scope" },
      });
      const scopeOpts = [
        { value: "full", label: "Full workspace" },
        { value: "layout-only", label: "Home & views only" },
      ];
      const scopeBtns = [];
      for (const opt of scopeOpts) {
        const isOn = (this._styleApplyScope === "layout-only" ? "layout-only" : "full") === opt.value;
        const sb = scopeSeg.createEl("button", {
          cls: `at-set-seg-btn${isOn ? " is-active" : ""}`,
          text: opt.label,
          attr: {
            type: "button",
            "aria-pressed": String(isOn),
            "data-style-scope": opt.value,
          },
        });
        sb.addEventListener(
          "click",
          () => {
            this._styleApplyScope = opt.value;
            for (const other of scopeBtns) {
              const active = other === sb;
              other.classList.toggle("is-active", active);
              other.setAttribute("aria-pressed", String(active));
            }
            this.plugin.playSound?.("click");
          },
          evtOpts
        );
        scopeBtns.push(sb);
      }
    };

    const styleHeadRight = document.createElement("div");
    styleHeadRight.className = "at-set-style-head-actions";
    if (!searchMode) buildStyleControls(styleHeadRight);

    const { body: styleBody } = this._makeCard(parent, "Workspace Style", !searchMode ? styleHeadRight : null);
    const styleWrap = styleBody.createDiv({ cls: "at-set-style-gallery-wrap" });
    this._tagSearch(
      styleWrap,
      "Appearance",
      "workspace style archetype preset layout undo style creator filmmaker builder engineer writer author scholar researcher focus adhd minimal 40k vault scope"
    );

    if (searchMode) {
      const searchHead = styleWrap.createDiv({ cls: "at-set-style-search-bar" });
      searchHead.createSpan({ cls: "at-set-palette-lbl", text: "Workspace Style" });
      const searchActs = searchHead.createDiv({ cls: "at-set-style-head-actions" });
      buildStyleControls(searchActs);
    }

    const styleGrid = styleWrap.createDiv({
      cls: "at-set-style-grid",
      attr: { role: "group", "aria-label": "Workspace styles" },
    });

    for (const style of styles) {
      const styleId = String(style.id || "creator").toLowerCase();
      const active = curArch === styleId;
      const specChips = this._formatStyleSpecChips(style);

      const card = styleGrid.createEl("button", {
        cls: `at-set-style-card${active ? " is-active" : ""}`,
        attr: {
          type: "button",
          "aria-pressed": String(active),
          "data-style-id": styleId,
          "aria-label": `${style.name}${style.role ? ` — ${style.role}` : ""}`,
        },
      });

      const prevEl = card.createDiv({ cls: "at-set-style-preview", attr: { "aria-hidden": "true" } });
      this._mountStylePreviewSvg(prevEl, styleId);

      const meta = card.createDiv({ cls: "at-set-style-meta" });
      const headRow = meta.createDiv({ cls: "at-set-style-head" });
      const idWrap = headRow.createDiv({ cls: "at-set-style-identity" });
      idWrap.createSpan({ cls: "at-set-style-name", text: style.name || this._getArchetypeDisplayName(styleId) });
      if (style.role) idWrap.createSpan({ cls: "at-set-style-role", text: style.role });
      if (active) {
        headRow.createSpan({ cls: "at-set-style-active-pill", text: "Active" });
      }

      if (specChips.length > 0) {
        const specsEl = meta.createDiv({ cls: "at-set-style-specs" });
        specChips.forEach((chip, idx) => {
          if (idx > 0) specsEl.createSpan({ cls: "at-set-style-spec-sep", text: "·", attr: { "aria-hidden": "true" } });
          specsEl.createSpan({ cls: "at-set-style-spec", text: chip });
        });
      }

      card.addEventListener(
        "click",
        async () => {
          const scope = this._styleApplyScope === "layout-only" ? "layout-only" : "full";
          const prevName = this._getArchetypeDisplayName(s.workspaceArchetype || "creator");
          let nextName = style.name || this._getArchetypeDisplayName(styleId);
          if (typeof CORE !== "undefined" && typeof CORE.applyWorkspaceStyle === "function") {
            const res = CORE.applyWorkspaceStyle(s, styleId, { scope });
            if (res?.style?.name) nextName = res.style.name;
          } else {
            s.workspaceArchetype = styleId;
            if (scope === "full") s.showContentTab = styleId !== "minimal";
            s.homeSectionOrder = null;
          }
          this.plugin.playSound?.("click");
          await this.plugin.saveSettings();
          this._syncAtelierLook();
          this._syncOpenStudioViews();
          this._updateHeaderStatus();
          const scopeNote = scope === "layout-only" ? " (Home & views)" : "";
          new Notice(`Workspace style: ${nextName}${scopeNote} — Undo "${prevName}" available.`);
          this._renderStage({ preserveScroll: true });
        },
        evtOpts
      );
    }

    // Profession & Life-Stage Craft Packs tucked cleanly inside Workspace Style disclosure
    const craftPacks =
      typeof CORE !== "undefined" && Array.isArray(CORE.CRAFT_PACKS) && CORE.CRAFT_PACKS.length > 0
        ? CORE.CRAFT_PACKS
        : [];
    if (craftPacks.length > 0) {
      const curPackId = String(s.activeCraftPack || "").trim().toLowerCase();
      const activePackPair =
        curPackId && typeof CORE.getCraftPackStage === "function"
          ? CORE.getCraftPackStage(curPackId, s.activeLifeStage || "")
          : null;
      const craftSummary = activePackPair?.pack
        ? `${activePackPair.pack.shortName || activePackPair.pack.name}${activePackPair.stage?.label ? ` · ${activePackPair.stage.label}` : ""}`
        : `${craftPacks.length} curated kits`;

      const { body: craftBody } = this._addDisclosureGroup(styleBody, {
        id: "appearance-craft-packs",
        title: "Profession & life-stage craft packs",
        summary: craftSummary,
        defaultOpen: Boolean(curPackId),
        searchMode,
        evtOpts,
      });

      const craftWrap = craftBody.createDiv({ cls: "at-set-craft-wrap" });
      this._tagSearch(
        craftWrap,
        "Appearance",
        "craft packs profession life stage medicine clinical usmle residency law bar prep counsel engineering software filmmaking director music producer grad phd thesis academia scaffold starter kit base templates"
      );

      if (!searchMode && activePackPair?.pack) {
        const craftHeadRight = craftWrap.createDiv({ cls: "at-set-craft-head-acts at-set-craft-inline-acts" });
        const scafHeadBtn = craftHeadRight.createEl("button", {
          cls: "at-set-hl-add-btn",
          attr: { type: "button", "data-craft-scaffold": "1" },
        });
        if (typeof setAtButtonContent === "function") {
          setAtButtonContent(scafHeadBtn, "folder", "Create Starter Notes…", { size: 11.5 });
        } else {
          scafHeadBtn.textContent = "Create Starter Notes…";
        }
        scafHeadBtn.addEventListener(
          "click",
          () => {
            if (typeof CraftPackScaffoldModal === "function") {
              new CraftPackScaffoldModal(
                this.app,
                this.plugin,
                activePackPair.pack.id,
                activePackPair.stage?.id || ""
              ).open();
            } else {
              new Notice("Starter notes setup is unavailable.");
            }
          },
          evtOpts
        );

        const clearPackBtn = craftHeadRight.createEl("button", {
          cls: "at-set-quiet-chip",
          text: "Clear",
          attr: { type: "button", title: "Clear active Craft Pack tag" },
        });
        clearPackBtn.addEventListener(
          "click",
          async () => {
            s.activeCraftPack = "";
            s.activeLifeStage = "";
            await saveAndRefresh();
            this._renderStage({ preserveScroll: true });
          },
          evtOpts
        );
      }

      const craftGrid = craftWrap.createDiv({
        cls: "at-set-craft-grid",
        attr: { role: "group", "aria-label": "Profession craft packs" },
      });

      const applyPackAndSync = async (packId, stageId = "") => {
        const scope = this._styleApplyScope === "layout-only" ? "layout-only" : "full";
        if (typeof CORE !== "undefined" && typeof CORE.applyCraftPack === "function") {
          const res = CORE.applyCraftPack(s, packId, stageId, { scope });
          if (!res?.applied) return;
          this.plugin.playSound?.("click");
          await this.plugin.saveSettings();
          this._syncAtelierLook();
          this._syncOpenStudioViews();
          this._updateHeaderStatus();
          new Notice(
            `Craft Pack: ${res.pack?.shortName || packId}${res.stage?.label ? ` · ${res.stage.label}` : ""} — Undo available.`
          );
          this._renderStage({ preserveScroll: true });
        }
      };

      for (const pack of craftPacks) {
        const isActive = curPackId === pack.id;
        const card = craftGrid.createEl("button", {
          cls: `at-set-craft-card${isActive ? " is-active" : ""}`,
          attr: {
            type: "button",
            "aria-pressed": String(isActive),
            "data-craft-pack-id": pack.id,
          },
        });
        const top = card.createDiv({ cls: "at-set-craft-top" });
        const icoWrap = top.createSpan({ cls: "at-set-craft-ico", attr: { "aria-hidden": "true" } });
        if (typeof mountAtIcon === "function") mountAtIcon(icoWrap, pack.icon || "compass", { size: 15, accent: isActive });
        if (isActive) {
          top.createSpan({ cls: "at-set-style-active-pill", text: "Active" });
        }

        card.createDiv({ cls: "at-set-craft-name", text: pack.shortName || pack.name });
        if (pack.role) card.createDiv({ cls: "at-set-craft-role", text: pack.role });
        const baseName = this._getArchetypeDisplayName(pack.baseStyle || "creator");
        card.createDiv({
          cls: "at-set-craft-specs",
          text: `${baseName}${pack.coverChip ? ` · ${pack.coverChip}` : ""}`,
        });

        card.addEventListener("click", () => applyPackAndSync(pack.id, isActive ? s.activeLifeStage || "" : ""), evtOpts);
      }

      if (activePackPair?.pack && Array.isArray(activePackPair.pack.lifeStages) && activePackPair.pack.lifeStages.length > 0) {
        const stageBar = craftWrap.createDiv({ cls: "at-set-craft-stage-bar" });
        const stageLeft = stageBar.createDiv({ cls: "at-set-craft-stage-left" });
        stageLeft.createSpan({ cls: "at-set-craft-stage-lbl", text: "Life stage" });
        const stageSeg = stageLeft.createDiv({
          cls: "at-set-seg at-set-craft-stage-seg",
          attr: { role: "group", "aria-label": `${activePackPair.pack.shortName} life stage` },
        });
        for (const st of activePackPair.pack.lifeStages) {
          const stOn = activePackPair.stage?.id === st.id;
          const stBtn = stageSeg.createEl("button", {
            cls: `at-set-seg-btn${stOn ? " is-active" : ""}`,
            text: st.label,
            attr: {
              type: "button",
              "aria-pressed": String(stOn),
              "data-craft-stage-id": st.id,
            },
          });
          stBtn.addEventListener("click", () => applyPackAndSync(activePackPair.pack.id, st.id), evtOpts);
        }
        if (activePackPair.stage?.summaryChip) {
          stageBar.createSpan({ cls: "at-set-craft-stage-chip", text: activePackPair.stage.summaryChip });
        }
      }
    }

    // Home Hero & Layout Card (everyday essentials visible; cover style, widgets & section order tucked cleanly)
    const { body: heroBody } = this._makeCard(parent, "Home Hero & Layout");
    const curHeroLayout = String(s.heroLayout || "editorial").toLowerCase();
    const isTypographicHero = curHeroLayout === "minimal" || curHeroLayout === "focus";

    this._addSegmentedSetting(heroBody, {
      name: "Hero layout",
      options: this._getHeroLayoutsCatalog(),
      value: curHeroLayout,
      category: "Appearance",
      keywords: "hero layout editorial split minimal focus banner masthead bar home",
      evtOpts,
      onSelect: async (v) => {
        s.heroLayout = v || "editorial";
        this.plugin.playSound?.("click");
        await saveAndRefresh();
        if (!searchMode) this._renderStage({ preserveScroll: true });
      },
    });

    const photoRow = new Setting(heroBody).setName("Banner photo");
    const hasAnyCoverConfigured =
      typeof CORE !== "undefined" && typeof CORE.hasConfiguredHeroCover === "function"
        ? CORE.hasConfiguredHeroCover(s)
        : Boolean(String(s.heroImage || "").trim());
    if (isTypographicHero && !searchMode && !hasAnyCoverConfigured) {
      photoRow.setDesc("Pick a cover image above to show behind Minimal or Focus");
    }
    photoRow.addToggle((t) =>
      t.setValue(s.heroShowPhoto !== false).onChange(async (v) => {
        s.heroShowPhoto = v;
        await saveAndRefresh();
      })
    );
    this._tagSearch(photoRow.settingEl, "Appearance", "banner photo hero background image cover editorial split minimal focus");

    const heroClockOn = Boolean(s.heroShowClock);
    const heroClockRow = new Setting(heroBody)
      .setName("Clock in Hero")
      .addToggle((t) =>
        t.setValue(heroClockOn).onChange(async (v) => {
          s.heroShowClock = v;
          await saveAndRefresh();
          if (!searchMode) this._renderStage({ preserveScroll: true });
        })
      );
    this._tagSearch(heroClockRow.settingEl, "Appearance", "hero clock ambient time tabular home header");

    if (heroClockOn || searchMode) {
      this._addSegmentedSetting(heroBody, {
        name: "Hero clock style",
        options: [
          { value: "editorial", label: "Editorial" },
          { value: "analog", label: "Analog" },
          { value: "minimal", label: "Minimal" },
        ],
        value: ["editorial", "analog", "minimal"].includes(s.clockStyle) ? s.clockStyle : "editorial",
        extraCls: "at-set-sub-row",
        category: "Appearance",
        keywords: "hero clock face style editorial analog minimal",
        evtOpts,
        onSelect: async (v) => {
          s.clockStyle = v;
          await saveAndRefresh();
        },
      });
      this._addSegmentedSetting(heroBody, {
        name: "Hero clock format",
        options: [
          { value: "auto", label: "Auto" },
          { value: "12h", label: "12h" },
          { value: "24h", label: "24h" },
        ],
        value: ["auto", "12h", "24h"].includes(s.clockFormat) ? s.clockFormat : "auto",
        extraCls: "at-set-sub-row",
        category: "Appearance",
        keywords: "hero clock format 12h 24h auto time",
        evtOpts,
        onSelect: async (v) => {
          s.clockFormat = v;
          await saveAndRefresh();
        },
      });
    }

    const heroWxOn = Boolean(s.heroShowWeather);
    const heroWxRow = new Setting(heroBody)
      .setName("Weather in Hero")
      .addToggle((t) =>
        t.setValue(heroWxOn).onChange(async (v) => {
          s.heroShowWeather = v;
          if (v && !String(s.weatherLocation || "").trim()) {
            this._editingHeroWeatherCity = true;
          } else if (!v) {
            this._editingHeroWeatherCity = false;
          }
          await saveAndRefresh();
          if (!searchMode) this._renderStage({ preserveScroll: true });
        })
      );
    this._tagSearch(heroWxRow.settingEl, "Appearance", "hero weather ambient temperature forecast home header");

    const needsHeroCity = heroWxOn && (!String(s.weatherLocation || "").trim() || this._editingHeroWeatherCity);
    if (needsHeroCity) {
      const heroCityRow = new Setting(heroBody)
        .setName("Weather city")
        .addText((t) =>
          t
            .setPlaceholder("e.g. Toronto, CA")
            .setValue(s.weatherLocation || "")
            .onChange((v) => {
              const next = v.trim();
              if (next !== (s.weatherLocation || "")) {
                s.weatherLocation = next;
                s.weatherLat = null;
                s.weatherLon = null;
                s.weatherCache = null;
              }
              this.debounceSetting("weatherLocation", saveAndRefresh, 480);
            })
        );
      heroCityRow.settingEl.classList.add("at-set-sub-row", "at-set-hero-weather-city");
      heroCityRow.settingEl.setAttribute("data-hero-weather-city", "1");
      this._tagSearch(heroCityRow.settingEl, "Appearance", "hero weather city location forecast ambient");
    }

    const homeOn = s.showHomeTab !== false;
    const coverStyleLbl = s.opticalCoverStyle === "halation" ? "Film Glow" : capWord(s.opticalCoverStyle || "editorial");
    const { body: homeMoreBody, setSummary: setHomeMoreSummary } = this._addDisclosureGroup(heroBody, {
      id: "appearance-home-widgets",
      title: "Home widgets, cover style & daily log",
      summary: `${coverStyleLbl} · ${s.maxOverviewTasks || 5} tasks`,
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    this._addSegmentedSetting(homeMoreBody, {
      name: "Home Daily Log style",
      desc: "Keep the classic inline strip or use an elevated card look on Home",
      options: [
        { value: "classic", label: "Classic" },
        { value: "editorial", label: "Editorial Card" },
      ],
      value: s.dailyLogHomeStyle === "editorial" ? "editorial" : "classic",
      extraCls: "at-set-daily-log-style-row",
      category: "Appearance",
      keywords: "home daily log style classic editorial card surface looks quick jot rhythm",
      evtOpts,
      onSelect: async (v) => {
        s.dailyLogHomeStyle = v === "editorial" ? "editorial" : "classic";
        this.plugin.playSound?.("click");
        await saveAndRefresh();
      },
    });

    this._addSegmentedSetting(homeMoreBody, {
      name: "Canvas grid spacing",
      options: [
        { value: "compact", label: "Compact" },
        { value: "cozy", label: "Cozy" },
        { value: "airy", label: "Airy" },
      ],
      value: ["compact", "cozy", "airy"].includes(s.homeCanvasGap) ? s.homeCanvasGap : "cozy",
      category: "Appearance",
      keywords: "home canvas gap spacing grid bento compact cozy airy",
      evtOpts,
      onSelect: async (v) => {
        s.homeCanvasGap = ["compact", "cozy", "airy"].includes(v) ? v : "cozy";
        this.plugin.playSound?.("click");
        await saveAndRefresh();
      },
    });

    this._addSegmentedSetting(homeMoreBody, {
      name: "Cover treatment",
      options: [
        { value: "editorial", label: "Editorial" },
        { value: "halation", label: "Film Glow" },
        { value: "minimal", label: "Minimal" },
        { value: "clean", label: "Clean" },
      ],
      value: s.opticalCoverStyle || "editorial",
      category: "Appearance",
      keywords: "optical cover studio treatment film halation bloom editorial minimal clean monograph",
      evtOpts,
      onSelect: async (v) => {
        s.opticalCoverStyle = v || "editorial";
        const lbl = s.opticalCoverStyle === "halation" ? "Film Glow" : capWord(s.opticalCoverStyle);
        setHomeMoreSummary(`${lbl} · ${s.maxOverviewTasks || 5} tasks`);
        this.plugin.playSound?.("click");
        this._syncAtelierLook();
        await saveAndRefresh();
      },
    });

    this._addSegmentedSetting(homeMoreBody, {
      name: "Cover aspect framing",
      options: [
        { value: "auto", label: "Auto" },
        { value: "book", label: "Book" },
        { value: "cinema", label: "Cinema" },
        { value: "square", label: "Square" },
      ],
      value: s.opticalAspectPreset || "auto",
      category: "Appearance",
      keywords: "optical cover studio aspect framing ratio auto book cinemascope vinyl square",
      evtOpts,
      onSelect: async (v) => {
        s.opticalAspectPreset = v || "auto";
        this.plugin.playSound?.("click");
        this._syncAtelierLook();
        await saveAndRefresh();
      },
    });

    const loupeNote = homeMoreBody.createDiv({
      cls: "at-set-quiet-notice",
      attr: { "data-aperture-loupe-note": "1" },
    });
    this._tagSearch(loupeNote, "Appearance", "optical loupe magnifier aperture covers images hover lens");
    loupeNote.createSpan({
      text: "Optical Loupe magnifier lives natively in Aperture (works on covers & images everywhere).",
    });
    if (this.app?.plugins?.plugins?.aperture) {
      const openApBtn = loupeNote.createEl("button", {
        cls: "at-set-inline-link",
        text: "Open Aperture",
        attr: { type: "button", "data-action": "open-aperture-settings" },
      });
      openApBtn.addEventListener(
        "click",
        () => {
          this.app.setting?.open?.();
          this.app.setting?.openTabById?.("aperture");
        },
        evtOpts
      );
    }

    if (!homeOn && !searchMode) {
      const offRow = homeMoreBody.createDiv({ cls: "at-set-quiet-notice" });
      offRow.createSpan({ text: "Home space is off" });
      const enBtn = offRow.createEl("button", { cls: "at-set-inline-link", text: "Enable Home", attr: { type: "button" } });
      enBtn.addEventListener(
        "click",
        async () => {
          s.showHomeTab = true;
          await saveAndRefresh();
          this._renderStage({ preserveScroll: true });
        },
        evtOpts
      );
    } else {
      const canvasSet = new Setting(homeMoreBody)
        .setName("Canvas Studio")
        .addButton((b) =>
          b
            .setButtonText("Customize Canvas")
            .setCta()
            .onClick(async () => {
              this.app.setting?.close?.();
              await this.plugin.activateStudioView("overview", true);
              const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
              if (v) {
                v.activeTab = "overview";
                if (typeof v.toggleCanvasEditMode === "function") v.toggleCanvasEditMode(true);
                else {
                  v.canvasEditMode = true;
                  v.render({ preserveScroll: false });
                }
              }
            })
        )
        .addButton((b) =>
          b.setButtonText("+ New Custom Tab").onClick(async () => {
            this.app.setting?.close?.();
            await this.plugin.activateStudioView(null, true);
            const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
            if (v && typeof v.openCreateCustomTabModal === "function") {
              v.openCreateCustomTabModal();
            }
          })
        );
      this._tagSearch(canvasSet.settingEl, "Appearance", "interactive canvas studio bento widgets custom tab home layout");

      const maxTasksSetting = new Setting(homeMoreBody).setName("Tasks shown on Home");
      this._tagSearch(maxTasksSetting.settingEl, "Appearance", "tasks shown on home max overview limit slider home layout");
      const maxTasksVal = maxTasksSetting.controlEl.createSpan({
        cls: "at-slider-val",
        text: String(s.maxOverviewTasks || 5),
      });
      maxTasksSetting.addSlider((sl) =>
        sl
          .setLimits(3, 12, 1)
          .setValue(s.maxOverviewTasks || 5)
          .setDynamicTooltip()
          .onChange((v) => {
            s.maxOverviewTasks = v;
            maxTasksVal.setText(String(v));
            const lbl = s.opticalCoverStyle === "halation" ? "Film Glow" : capWord(s.opticalCoverStyle || "editorial");
            setHomeMoreSummary(`${lbl} · ${v} tasks`);
            this.debounceSetting("maxOverviewTasks", saveAndRefresh, 160);
          })
      );

      const homeToggles = [
        ["showSmartBrief", "Next Up & Companion strip", "smart brief companion next up home layout"],
        ["showStudioDesk", "Content strip on Home", "studio desk content strip home layout"],
        ["showRhythmAndScratchpad", "Daily Log & Quick Jot", "rhythm scratchpad quick jot daily log home layout"],
        ["showHabits", "Habit Tracker", "habits tracker home layout agenda"],
        ["showBookshelfFooter", "Books & Areas footer", "bookshelf areas footer home layout"],
      ];
      for (const [key, title, kw] of homeToggles) {
        const row = new Setting(homeMoreBody).setName(title).addToggle((t) =>
          t.setValue(Boolean(s[key])).onChange(async (v) => {
            s[key] = v;
            await saveAndRefresh();
          })
        );
        this._tagSearch(row.settingEl, "Appearance", kw);
      }

      const sectionLabels = {
        today: "Today & Quick Jot",
        content:
          s.workspaceArchetype === "writer" || s.workspaceArchetype === "scholar"
            ? "Writing Pipeline"
            : s.workspaceArchetype === "builder"
            ? "Ship Log & Content"
            : "Content Studio",
        projects: "Active Projects",
        books: "Books & Areas",
      };
      const effectiveOrder =
        typeof CORE !== "undefined" && typeof CORE.getAdaptiveHomeOrder === "function"
          ? CORE.getAdaptiveHomeOrder(s.workspaceArchetype || "creator", { customOrder: s.homeSectionOrder })
          : Array.isArray(s.homeSectionOrder) && s.homeSectionOrder.length > 0
          ? s.homeSectionOrder
          : ["today", "content", "projects", "books"];

      const orderBox = homeMoreBody.createDiv({ cls: "at-order-box" });
      this._tagSearch(orderBox, "Appearance", "home section order reorder layout");
      const orderHead = orderBox.createDiv({ cls: "at-order-head" });
      const orderTitleWrap = orderHead.createDiv();
      orderTitleWrap.createDiv({ cls: "at-order-title", text: "Home Section Order" });
      orderTitleWrap.createDiv({
        cls: "at-order-desc",
        text: Array.isArray(s.homeSectionOrder) && s.homeSectionOrder.length > 0 ? "Custom order" : `${s.workspaceArchetype || "creator"} default`,
      });
      const resetOrderBtn = orderHead.createEl("button", {
        cls: "at-order-reset-btn",
        text: "Reset",
        attr: { type: "button", title: "Reset section order" },
      });
      resetOrderBtn.disabled = !(Array.isArray(s.homeSectionOrder) && s.homeSectionOrder.length > 0);
      resetOrderBtn.addEventListener(
        "click",
        async () => {
          s.homeSectionOrder = null;
          await saveAndRefresh();
          this._renderStage({ preserveScroll: true });
        },
        evtOpts
      );

      const orderList = orderBox.createDiv({ cls: "at-order-list" });
      effectiveOrder.forEach((secId, idx) => {
        const row = orderList.createDiv({ cls: "at-order-row", attr: { "data-section-id": secId } });
        row.createSpan({ cls: "at-order-idx", text: String(idx + 1) });
        row.createSpan({ cls: "at-order-name", text: sectionLabels[secId] || secId });
        const btns = row.createDiv({ cls: "at-order-btns" });
        const upBtn = btns.createEl("button", {
          cls: "at-order-move-btn",
          attr: { type: "button", "aria-label": `Move ${sectionLabels[secId] || secId} up`, title: "Move up" },
        });
        if (typeof mountAtIcon === "function") mountAtIcon(upBtn, "chevron-up", { size: 13 });
        else upBtn.setText("Up");
        upBtn.disabled = idx === 0;
        upBtn.addEventListener(
          "click",
          async () => {
            const next = effectiveOrder.slice();
            [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
            s.homeSectionOrder = next;
            await saveAndRefresh();
            this._renderStage({ preserveScroll: true });
          },
          evtOpts
        );
        const downBtn = btns.createEl("button", {
          cls: "at-order-move-btn",
          attr: { type: "button", "aria-label": `Move ${sectionLabels[secId] || secId} down`, title: "Move down" },
        });
        if (typeof mountAtIcon === "function") mountAtIcon(downBtn, "chevron-down", { size: 13 });
        else downBtn.setText("Down");
        downBtn.disabled = idx === effectiveOrder.length - 1;
        downBtn.addEventListener(
          "click",
          async () => {
            const next = effectiveOrder.slice();
            [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
            s.homeSectionOrder = next;
            await saveAndRefresh();
            this._renderStage({ preserveScroll: true });
          },
          evtOpts
        );
      });
    }

    // Obsidian & Notes Card
    const { body: notesBody } = this._makeCard(parent, "Obsidian & Notes");

    const syncStatusBarChrome = () => {
      try {
        this.plugin.applyGlobalChrome?.();
        this.plugin._statusBarOrchestrator?.sync?.(s);
      } catch (_) {}
    };
    const sbMode = String(s.statusBarMode || (s.autoHideStatusBar === false ? "obsidian" : "smart")).toLowerCase();

    this._addSegmentedSetting(notesBody, {
      name: "Status bar mode",
      options: [
        { value: "smart", label: "Smart" },
        { value: "hover", label: "Hover" },
        { value: "show", label: "Show" },
        { value: "hide", label: "Hide" },
        { value: "obsidian", label: "Obsidian" },
      ],
      value: sbMode,
      category: "Appearance",
      keywords: "status bar smart hover show hide obsidian auto hide overlap yield",
      evtOpts,
      onSelect: async (v) => {
        s.statusBarMode = v || "smart";
        s.autoHideStatusBar = s.statusBarMode === "smart" || s.statusBarMode === "hover";
        this.plugin.playSound?.("click");
        syncStatusBarChrome();
        await saveAndRefresh();
        if (!searchMode) this._renderStage({ preserveScroll: true });
      },
    });

    if (searchMode || (sbMode !== "obsidian" && sbMode !== "hide")) {
      const sbOpRaw = Number.isFinite(Number(s.statusBarOpacity)) ? Number(s.statusBarOpacity) : 0.78;
      const curSbPct = Math.max(5, Math.min(100, Math.round(sbOpRaw * 100)));
      const buildSbSummary = () => {
        const pct = Math.max(5, Math.min(100, Math.round((Number.isFinite(Number(s.statusBarOpacity)) ? Number(s.statusBarOpacity) : 0.78) * 100)));
        return sbMode === "smart" ? `${pct}% · ${capWord(s.statusBarYieldBehavior || "fade")}` : `${pct}% opacity`;
      };
      const { body: sbFineBody, setSummary: setSbSummary } = this._addDisclosureGroup(notesBody, {
        id: "status-bar-fine",
        title: "Status bar fine controls",
        summary: buildSbSummary(),
        defaultOpen: false,
        searchMode,
        evtOpts,
      });

      const sbOpSetting = new Setting(sbFineBody).setName("Status bar opacity");
      sbOpSetting.settingEl.classList.add("at-set-sub-row");
      this._tagSearch(sbOpSetting.settingEl, "Appearance", "status bar opacity transparency dim slider");
      const sbOpVal = sbOpSetting.controlEl.createSpan({ cls: "at-slider-val", text: `${curSbPct}%` });
      sbOpSetting.addSlider((sl) =>
        sl
          .setLimits(5, 100, 5)
          .setValue(curSbPct)
          .setDynamicTooltip()
          .onChange((v) => {
            const pct = Math.max(5, Math.min(100, Number(v) || 78));
            sbOpVal.setText(`${pct}%`);
            s.statusBarOpacity = Math.max(0.05, Math.min(1, pct / 100));
            setSbSummary(buildSbSummary());
            try {
              document.body?.style?.setProperty("--at-sb-opacity", String(s.statusBarOpacity));
            } catch (_) {}
            syncStatusBarChrome();
            this.debounceSetting("statusBarOpacity", saveAndRefresh, 180);
          })
      );

      if (searchMode || sbMode === "smart") {
        this._addSegmentedSetting(sbFineBody, {
          name: "Overlap behavior",
          options: [
            { value: "fade", label: "Fade" },
            { value: "lift", label: "Lift" },
            { value: "off", label: "Off" },
          ],
          value: s.statusBarYieldBehavior || "fade",
          category: "Appearance",
          keywords: "status bar overlap yield lift fade collision smart batch bar",
          extraCls: "at-set-sub-row",
          evtOpts,
          onSelect: async (v) => {
            s.statusBarYieldBehavior = v || "fade";
            setSbSummary(buildSbSummary());
            this.plugin.playSound?.("click");
            syncStatusBarChrome();
            await saveAndRefresh();
          },
        });
      }

      const sbHideStudioRow = new Setting(sbFineBody)
        .setName("Hide inside Atelier Studio")
        .addToggle((t) =>
          t.setValue(Boolean(s.statusBarHideInStudio)).onChange(async (v) => {
            s.statusBarHideInStudio = v;
            syncStatusBarChrome();
            await saveAndRefresh();
          })
        );
      sbHideStudioRow.settingEl.classList.add("at-set-sub-row");
      this._tagSearch(sbHideStudioRow.settingEl, "Appearance", "status bar hide inside atelier studio");

      const sbFloatRow = new Setting(sbFineBody)
        .setName("Floating pill style")
        .addToggle((t) =>
          t.setValue(Boolean(s.statusBarFloatStyle)).onChange(async (v) => {
            s.statusBarFloatStyle = v;
            syncStatusBarChrome();
            await saveAndRefresh();
          })
        );
      sbFloatRow.settingEl.classList.add("at-set-sub-row");
      this._tagSearch(sbFloatRow.settingEl, "Appearance", "status bar floating pill style obsidian");
    }

    const hasExternalSbHider = Boolean(
      typeof document !== "undefined" &&
        (document.body?.classList?.contains("hider-status") || document.body?.classList?.contains("status-bar-autohide"))
    );
    if (!searchMode && hasExternalSbHider) {
      notesBody.createDiv({
        cls: "at-set-sb-coex-note",
        text: "External status bar plugin detected — Atelier yields automatically.",
      });
    }

    const allNotesRow = new Setting(notesBody)
      .setName("Style all vault notes")
      .addToggle((t) =>
        t.setValue(Boolean(s.styleAllVaultNotes)).onChange(async (v) => {
          s.styleAllVaultNotes = v;
          await saveAndRefresh();
        })
      );
    this._tagSearch(allNotesRow.settingEl, "Appearance", "style all vault notes editorial typography");

    this._addSegmentedSetting(notesBody, {
      name: "Note Properties layout",
      options: [
        { value: "streamlined", label: "Streamlined" },
        { value: "compact", label: "Compact 2-col" },
        { value: "native", label: "Native" },
      ],
      value: s.notePropertiesMode || "streamlined",
      category: "Appearance",
      keywords: "note properties layout streamlined compact native yaml frontmatter",
      evtOpts,
      onSelect: async (v) => {
        s.notePropertiesMode = v;
        await saveAndRefresh();
        if (!searchMode) this._renderStage({ preserveScroll: true });
      },
    });

    const tagsPlacementRow = new Setting(notesBody)
      .setName("Note tags placement")
      .setDesc("Move noisy note tags into the quiet bottom card or hide them")
      .addDropdown((d) =>
        d
          .addOption("bottom-card", "Bottom card (Recommended)")
          .addOption("hidden", "Hidden")
          .addOption("inline", "Inline (Obsidian default)")
          .setValue(["bottom-card", "hidden", "inline"].includes(s.noteTagsPlacement) ? s.noteTagsPlacement : "bottom-card")
          .onChange(async (v) => {
            s.noteTagsPlacement = ["bottom-card", "hidden", "inline"].includes(v) ? v : "bottom-card";
            await saveAndRefresh();
            this.plugin.syncAllMarkdownLeaves?.();
            this.plugin.refreshMarkdownCloaking?.();
          })
      );
    this._tagSearch(tagsPlacementRow.settingEl, "Appearance", "note tags placement bottom card hide inline frontmatter markdown");

    const { body: notesFineBody } = this._addDisclosureGroup(notesBody, {
      id: "notes-markdown-fine",
      title: "Note clutter & properties options",
      summary: `${s.cloakMachineComments !== false ? "Clutter-free" : "Raw"} · ${s.showNoteActionBar !== false ? "Rich bar" : "Minimal"}`,
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    const cloakRow = new Setting(notesFineBody)
      .setName("Keep Markdown notes clutter-free")
      .setDesc("Hides internal sync comments while keeping plain Markdown untouched")
      .addToggle((t) =>
        t.setValue(s.cloakMachineComments !== false).onChange(async (v) => {
          s.cloakMachineComments = v;
          await saveAndRefresh();
          this.plugin.syncAllMarkdownLeaves?.();
        })
      );
    this._tagSearch(
      cloakRow.settingEl,
      "Appearance",
      "clean markdown hide comments metadata cloak raw plumbing html fields"
    );

    const actionBarRow = new Setting(notesFineBody)
      .setName("Note Rich View & Export bar")
      .addToggle((t) =>
        t.setValue(s.showNoteActionBar !== false).onChange(async (v) => {
          s.showNoteActionBar = v;
          await saveAndRefresh();
          this.plugin.syncAllMarkdownLeaves?.();
        })
      );
    this._tagSearch(
      actionBarRow.settingEl,
      "Appearance",
      "note rich view export bar clean markdown pdf png html toggle"
    );

    if (searchMode || (s.notePropertiesMode || "streamlined") !== "native") {
      const hideSysRow = new Setting(notesFineBody)
        .setName("Tuck system properties")
        .addToggle((t) =>
          t.setValue(s.hideSystemProperties !== false).onChange(async (v) => {
            s.hideSystemProperties = v;
            await saveAndRefresh();
          })
        );
      this._tagSearch(hideSysRow.settingEl, "Appearance", "hide tuck system properties frontmatter");

      const hideEmpRow = new Setting(notesFineBody)
        .setName("Tuck empty properties")
        .addToggle((t) =>
          t.setValue(s.hideEmptyProperties !== false).onChange(async (v) => {
            s.hideEmptyProperties = v;
            await saveAndRefresh();
          })
        );
      this._tagSearch(hideEmpRow.settingEl, "Appearance", "hide tuck empty properties frontmatter");
    }

    // Voice, Dictation & Accessibility Card
    const { body: voiceBody } = this._makeCard(parent, "Voice & accessibility");
    const pl = this.plugin;
    const sc = typeof CORE !== "undefined" ? CORE.voiceSidecar : null;
    const gc = typeof CORE !== "undefined" ? CORE.gesturesCore : null;
    const effOf = () => sc?.getEffectiveVoiceSettings?.(s) || s, effS = effOf();
    const curEng = ["moonshine", "parakeet", "whisper"].includes(effS.dictationSidecarEngine) ? effS.dictationSidecarEngine : "moonshine";
    const cat = sc?.MODEL_CATALOG?.[curEng] || [{ id: "moonshine-ai/moonshine-streaming-medium", label: "Moonshine Streaming Medium" }];
    const blogUrl = sc?.PRIVACY_BLOG_URL || "https://shop.irakozehornet.com/blog/how-atelier-works-and-privacy";
    const subC = "at-set-sub-row", tag = (el, kw) => this._tagSearch(el, "Appearance", kw), re = () => !searchMode && this._renderStage({ preserveScroll: true });
    const cd = (p, cls, text) => p.createDiv(text ? { cls, text } : { cls }), cs = (p, cls, text) => p.createSpan(text ? { cls, text } : { cls });
    const ov = (p) => !s.dictationSyncDeviceProfile && sc?.writeDeviceVoiceOverride?.(p), chg = (el, fn) => el.addEventListener("change", fn, evtOpts);

    const addVT = (h, name, key, kw, { sub, def, rr, sync } = {}) => {
      const r = new Setting(h).setName(name).addToggle((t) =>
        t.setValue(def ? s[key] !== false : !!s[key]).onChange(async (v) => { s[key] = !!v; await saveAndRefresh(); sync?.(); rr && re(); })
      );
      if (sub) r.settingEl.classList.add(subC);
      return tag(r.settingEl, kw);
    };
    const addVText = (h, name, key, ph, kw, sub, onVal) => {
      const r = new Setting(h).setName(name).addText((t) =>
        t.setPlaceholder(ph).setValue(String(s[key] ?? "")).onChange((v) => { const val = String(v || "").trim(); s[key] = onVal ? onVal(val) : val; this.debounceSetting(key, saveAndRefresh); })
      );
      if (sub) r.settingEl.classList.add(subC);
      return tag(r.settingEl, kw);
    };
    const addVSeg = (h, name, key, opts, kw, { sub, val, onSel } = {}) =>
      this._addSegmentedSetting(h, {
        name, options: opts.map(([value, label]) => ({ value, label })), value: val ?? s[key],
        extraCls: sub ? subC : undefined, category: "Appearance", keywords: kw, evtOpts,
        onSelect: onSel || (async (v) => { s[key] = v; await saveAndRefresh(); }),
      });

    addVT(voiceBody, "Dictation across Obsidian", "enableGlobalDictation", "dictation voice speech", {
      sync: async () => {
        pl.syncGlobalDictation?.();
        const eff = effOf();
        if (!s.enableGlobalDictation || s.dictationUseSidecar === false || String(s.dictationEndpoint || "").trim() || eff.mobileNoBridge) return;
        const eNow = eff.dictationSidecarEngine || "moonshine", h = await pl.checkVoiceSidecarHealth?.().catch(() => null);
        if (!h?.ok || !(h.ready || h.available_engines?.some((x) => (x.id === eNow || x.id === "mock") && x.installed))) pl.openVoiceInstallModal?.();
      },
    });

    addVT(voiceBody, "Voice commands", "enableVoiceCommands", "voice commands", { def: 1, sync: () => pl._dictCtrl?.syncSidecarUi?.() });

    // 1. Speech setup (progressive disclosure)
    const activeModLabel = sc?.resolveActiveModel?.(effS, curEng) || cat[0].id;
    const { body: modelBody, setSummary: setModelSum } = this._addDisclosureGroup(voiceBody, {
      id: "voice-model", title: "Speech setup",
      summary: effS.dictationUseCustomModel ? (effS.dictationCustomModel || "Custom") : activeModLabel.split("/").pop(),
      searchMode, evtOpts,
    });

    const strMount = sc?.mountStrengthWidget
      ? sc.mountStrengthWidget(modelBody, effS, pl, {
          onChange: async (t) => { t && setModelSum(t.model.split("/").pop()); await chkSt(); re(); },
        })
      : { wrap: cd(modelBody, "at-voice-strength-block") };
    tag(strMount.wrap, "model strength slider");

    // Collapsed controls and hidden search results should not contact the engine.
    const checkWhenVisible = (row, check) => {
      if (typeof IntersectionObserver !== "function") return check();
      const signal = evtOpts?.signal;
      const stop = () => {
        observer.disconnect();
        signal?.removeEventListener("abort", stop);
      };
      const observer = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        stop();
        if (row.isConnected && !signal?.aborted) check();
      });
      signal?.addEventListener("abort", stop, { once: true });
      observer.observe(row);
      return stop;
    };

    // Compact Sidecar Status & Install Row
    const mkBtn = (p, cls, text, fn) => { const b = p.createEl("button", { cls, text, attr: { type: "button" } }); b.addEventListener("click", fn, evtOpts); return b; };
    const stRow = cd(modelBody, "at-voice-status-row"), stPill = cs(stRow, "at-voice-status-pill is-offline", "Sidecar: Offline"), stAct = cd(stRow, "at-voice-status-actions");
    const paintSt = (res) => {
      if (!stRow.isConnected) return;
      const ok = !!res?.ok, eNow = effOf().dictationSidecarEngine || curEng, inst = !!(ok && (res?.ready || res?.available_engines?.some((x) => (x.id === eNow || x.id === "mock") && x.installed)));
      stPill.classList.toggle("is-online", ok && inst); stPill.classList.toggle("is-busy", ok && !inst); stPill.classList.toggle("is-offline", !ok);
      stPill.setText(ok ? (inst ? `Sidecar: Ready (${res?.engine || eNow})` : "Sidecar: Model needed") : "Sidecar: Offline");
      instBtn.setText(inst ? "Reinstall" : "Install Model");
    };
    const chkSt = async () => { if (!pl.checkVoiceSidecarHealth) return paintSt(0); stPill.setText("Checking..."); try { paintSt(await pl.checkVoiceSidecarHealth()); } catch (_) { paintSt(0); } };
    mkBtn(stAct, "at-voice-status-btn", "Check", chkSt);
    const goBtn = mkBtn(stAct, "at-voice-status-btn", "Start", async () => {
      if (!pl.startVoiceSidecar) return;
      stPill.setText("Starting..."); goBtn.disabled = true;
      try { paintSt((await pl.startVoiceSidecar()) || (await pl.checkVoiceSidecarHealth?.())); } catch (_) { paintSt(0); } finally { goBtn.disabled = false; }
    });
    const instBtn = mkBtn(stAct, "at-voice-status-btn is-primary", "Install Model", async () => {
      if (!pl.installVoiceModel) return;
      instBtn.disabled = true; progWrap.style.display = ""; progFill.style.width = "8%"; progMsg.setText("Preparing model…");
      const eff = effOf(), eNow = eff.dictationSidecarEngine || "moonshine";
      const res = await pl.installVoiceModel({
        engine: eNow, model: sc?.resolveActiveModel?.(eff, eNow) || "",
        onProgress: (j) => { if (progWrap.isConnected) { progFill.style.width = `${Math.max(0, Math.min(100, Number(j?.progress) || 0))}%`; progMsg.setText(String(j?.message || "Working…")); } },
      });
      instBtn.disabled = false;
      if (res?.ok) { progFill.style.width = "100%"; progMsg.setText(`Ready (${res.job?.model || eNow})`); paintSt(res.health || { ok: true, ready: true, engine: eNow }); }
      else progMsg.setText(String(res?.error || "Install failed."));
    });
    const progWrap = cd(modelBody, "at-voice-prog-wrap"); progWrap.style.display = "none";
    const progFill = cd(cd(progWrap, "at-voice-prog-track"), "at-voice-prog-fill"), progMsg = cd(progWrap, "at-voice-prog-msg");
    tag(stRow, "voice sidecar status install model");
    if (s.dictationUseSidecar !== false && pl.checkVoiceSidecarHealth) checkWhenVisible(stRow, chkSt);

    addVSeg(modelBody, "Local speech engine", "dictationSidecarEngine", [["moonshine", "Moonshine"], ["parakeet", "Parakeet"], ["whisper", "Whisper"]], "speech engine moonshine parakeet whisper", {
      val: curEng,
      onSel: async (v) => {
        s.dictationSidecarEngine = v;
        if (!s.dictationUseCustomModel) s.dictationModel = sc?.MODEL_CATALOG?.[v]?.[0]?.id || "";
        if (pl.setVoiceSidecarEngine) await pl.setVoiceSidecarEngine(v); else await saveAndRefresh();
        re();
      },
    });
    if (!s.dictationUseCustomModel || searchMode) {
      const mRow = new Setting(modelBody).setName("Speech model").addDropdown((d) => {
        for (const it of cat) d.addOption(it.id, it.label);
        d.setValue(sc?.resolveActiveModel?.({ ...s, dictationUseCustomModel: false }, curEng) || cat[0].id).onChange(async (v) => {
          s.dictationModel = String(v || "").trim();
          const t = sc?.MODEL_STRENGTH_TIERS?.find((x) => x.model === s.dictationModel);
          if (t) s.dictationModelStrength = t.level;
          ov({ dictationModel: s.dictationModel, dictationModelStrength: s.dictationModelStrength });
          await saveAndRefresh(); if (pl.setVoiceSidecarEngine) await pl.setVoiceSidecarEngine(curEng);
          re();
        });
      });
      mRow.settingEl.classList.add(subC); tag(mRow.settingEl, "speech model preset download");
    }
    addVT(modelBody, "Use custom model", "dictationUseCustomModel", "custom model huggingface", {
      sub: 1, rr: 1, sync: () => { ov({ dictationUseCustomModel: !!s.dictationUseCustomModel }); pl.setVoiceSidecarEngine?.(curEng); },
    });
    if (s.dictationUseCustomModel || searchMode) addVText(modelBody, "Custom model ID or path", "dictationCustomModel", "org/model-name or /path", "custom model path", 1);

    addVText(modelBody, "Dictation language", "dictationLanguage", "Auto (e.g. en-US)", "dictation language locale", 1);
    const tpRaw = String(s.teleprompterVoiceBackend || "auto");
    addVSeg(modelBody, "Teleprompter voice engine", "teleprompterVoiceBackend", [["auto", "Auto"], ["sidecar", "Local AI"], ["webspeech", "Web Speech"], ["pace", "Mic Pace"]], "teleprompter voice engine", {
      val: tpRaw === "endpoint" ? "sidecar" : ["auto", "sidecar", "webspeech", "pace"].includes(tpRaw) ? tpRaw : "auto",
    });
    addVT(modelBody, "Teleprompter Voice Follow", "teleprompterVoiceFollow", "teleprompter voice follow", { sub: 1 });

    // 2. Custom Voice Commands & Gestures (progressive disclosure)
    const custTotal = (s.customVoiceCommands?.length || 0) + Object.keys(s.customGestureBindings || {}).length;
    const { body: custBody, setSummary: setCustSum } = this._addDisclosureGroup(voiceBody, {
      id: "voice-custom", title: "Commands & gesture actions", summary: custTotal ? `${custTotal} custom` : "Defaults", searchMode, evtOpts,
    });
    const refreshCustSum = () => { const n = (s.customVoiceCommands?.length || 0) + Object.keys(s.customGestureBindings || {}).length; setCustSum(n ? `${n} custom` : "Defaults"); };
    const mkInp = (f, cls, ph) => f.createEl("input", { cls: `at-voice-custom-input ${cls}`, attr: { type: "text", placeholder: ph } });
    const mkSel = (f, cls, pairs) => { const el = f.createEl("select", { cls: `at-voice-custom-select ${cls}` }); for (const [v, l] of pairs) el.add(new Option(l, v)); return el; };
    const mkCustomList = (title, kw) => {
      const sec = cd(custBody, "at-voice-custom-sec"); cd(sec, "at-voice-pop-title", title);
      const list = cd(sec, "at-voice-custom-list"), form = cd(sec, "at-voice-custom-form"); tag(sec, kw);
      return { list, form };
    };
    const paintRows = (list, rows, emptyTxt, onDel) => {
      list.empty ? list.empty() : (list.innerHTML = "");
      if (!rows.length) return cd(list, "at-voice-device-sub", emptyTxt);
      rows.forEach(([lbl, tg, key], idx) => {
        const row = cd(list, "at-voice-custom-item"); cs(row, "at-voice-custom-phrase", lbl); cs(row, "at-voice-pop-badge", tg);
        mkBtn(row, "at-voice-custom-del", "×", () => onDel(key, idx));
      });
    };
    const CMD_PAIRS = "insert:Insert text;command:Run command;nav:Go to Space;scroll:Scroll;stop:Stop dictation".split(";").map((r) => r.split(":"));
    const CMD_ACT = Object.fromEntries(CMD_PAIRS), fmtG = (k) => k.replace(/[_-]/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
    const GEST_KEYS = [...Object.keys(gc?.MOUSE_GESTURE_ACTIONS || {}).map((k) => [k, `Mouse: ${fmtG(k)}`]), ...Object.keys(gc?.CAMERA_GESTURE_ACTIONS || {}).filter(k => AT_IS_WIN || gc.CAMERA_GESTURE_ACTIONS[k].kind !== "face").map((k) => [k, `Camera: ${fmtG(k)}`])];
    const ACT_OPTS = gc?.GESTURE_ACTION_OPTIONS || [];

    const { list: vcList, form: vcForm } = mkCustomList("Custom voice commands", "custom voice commands");
    const vcPhrase = mkInp(vcForm, "at-voice-cmd-phrase", "Phrase (e.g. beam me home)"), vcAct = mkSel(vcForm, "at-voice-cmd-action", CMD_PAIRS), vcVal = mkInp(vcForm, "at-voice-cmd-val", "Text to insert");
    const spaceChoices = this._getEnabledTabs(s).slice();
    if (s.showProfileButton !== false && !spaceChoices.some(([id]) => id === "profile")) spaceChoices.push(["profile","Profile"]);
    spaceChoices.push(["@settings","Settings"]);
    const destination = mkSel(vcForm,"at-voice-cmd-space",spaceChoices);
    const direction = mkSel(vcForm,"at-voice-cmd-direction",[["down","Down"],["up","Up"],["top","To top"],["bottom","To bottom"]]);
    const command = mkSel(vcForm,"at-voice-cmd-command",[]);
    for (const [field,label] of [[vcPhrase,"Spoken phrase"],[vcAct,"Action"],[destination,"Destination"],[direction,"Scroll direction"],[command,"Obsidian command"],[vcVal,"Text to insert"]]) field.setAttribute("aria-label",label);
    const commandNames = new Map();
    const valueField = () => ({nav:destination,scroll:direction,command:command.options.length ? command : vcVal,insert:vcVal})[vcAct.value];
    const syncCommandForm = () => {
      if (vcAct.value === "command" && !command.options.length) {
        const api = pl.app?.commands;
        const commands = api?.listCommands?.() || Object.values(api?.commands || {});
        for (const item of commands.filter(x=>x?.id && x.name).sort((a,b)=>a.name.localeCompare(b.name))) {
          if (!command.options.length) command.add(new Option("Choose a command...", ""));
          command.add(new Option(item.name,item.id));
          commandNames.set(item.id,item.name);
        }
      }
      const current = valueField();
      for (const el of [destination,direction,command,vcVal]) el.style.display = el === current ? "" : "none";
      vcVal.placeholder = vcAct.value === "command" ? "Command ID" : "Text to insert";
    };
    const valueLabel = it => it.action === "nav" ? spaceChoices.find(([id]) => id === it.value)?.[1] || it.value
      : it.action === "command" ? commandNames.get(it.value) || pl.app?.commands?.commands?.[it.value]?.name || it.value : it.value;
    const paintCustCmds = () => {
      const items = Array.isArray(s.customVoiceCommands) ? s.customVoiceCommands : [];
      paintRows(vcList, items.map((it) => [`“${it.phrase}”`, `${CMD_ACT[it.action] || it.action}${it.value ? ` · ${valueLabel(it)}` : ""}`, it]), "None yet.", async (_, idx) => {
        s.customVoiceCommands = items.filter((_, j) => j !== idx); await saveAndRefresh(); paintCustCmds(); refreshCustSum();
      });
    };
    chg(vcAct, syncCommandForm); syncCommandForm();
    mkBtn(vcForm, "at-voice-custom-btn is-primary at-voice-cmd-add", "Add", async () => {
      const phrase = String(vcPhrase.value || "").trim(), action = vcAct.value, value = String(valueField()?.value || "").trim();
      if (!phrase || (action !== "stop" && !value)) { (!phrase ? vcPhrase : valueField())?.focus(); return; }
      s.customVoiceCommands = [...(s.customVoiceCommands || []).filter((x) => String(x?.phrase || "").toLowerCase().trim() !== phrase.toLowerCase()), { id: `vc-${Date.now()}`, phrase, action, value }];
      vcPhrase.value = vcVal.value = ""; await saveAndRefresh(); paintCustCmds(); refreshCustSum();
    });
    paintCustCmds();

    const { list: gbList, form: gbForm } = mkCustomList("Custom gesture actions", "custom gesture mouse camera");
    const gbKey = mkSel(gbForm, "at-voice-gesture-key", GEST_KEYS), gbAct = mkSel(gbForm, "at-voice-gesture-action", [["default", "Default"], ...ACT_OPTS.map((o) => [o.id, o.label])]), gbVal = mkInp(gbForm, "at-voice-gesture-val", "Command ID, space, or text");
    const paintCustGests = () => {
      paintRows(gbList, Object.entries(s.customGestureBindings || {}).filter(([key])=>!key.startsWith("stroke-")).map(([gk, b]) => [GEST_KEYS.find(([k]) => k === gk)?.[1] || gk, `${ACT_OPTS.find((o) => o.id === b?.action)?.label || b?.action}${b?.value ? ` · ${b.value}` : ""}`, gk]), "Using defaults.", async (gk) => {
        const next = { ...(s.customGestureBindings || {}) }; delete next[gk]; s.customGestureBindings = next; await saveAndRefresh(); paintCustGests(); refreshCustSum(); refreshGestureGuide?.();
      });
    };
    const syncGbForm = () => { gbVal.style.display = /^(nav|command|insert)$/.test(gbAct.value) ? "" : "none"; };
    chg(gbKey, () => { const c = s.customGestureBindings?.[gbKey.value]; gbAct.value = c?.action || "default"; gbVal.value = String(c?.value || ""); syncGbForm(); });
    chg(gbAct, syncGbForm);
    mkBtn(gbForm, "at-voice-custom-btn is-primary at-voice-gesture-save", "Save", async () => {
      const k = gbKey.value, a = gbAct.value, v = String(gbVal.value || "").trim(), next = { ...(s.customGestureBindings || {}) };
      if (a === "default") delete next[k]; else next[k] = { action: a, value: v, label: ACT_OPTS.find((o) => o.id === a)?.label || a };
      s.customGestureBindings = next; await saveAndRefresh(); paintCustGests(); refreshCustSum(); refreshGestureGuide?.();
    });
    syncGbForm(); paintCustGests();

    // 3. Mouse, Dwell & Camera Accessibility (progressive disclosure)
    const a11yTags = [s.enableMouseGestures && "Mouse", s.enableDwellClick && "Dwell", s.enableCameraGestures && "Camera"].filter(Boolean);
    const { body: a11yBody, trigger: gestureTrigger, setSummary: setGestureSummary } = this._addDisclosureGroup(voiceBody, {
      id: "voice-a11y", title: "Mouse, dwell & camera", summary: a11yTags.length ? a11yTags.join(" · ") : "Off", searchMode, evtOpts,
    });
    let refreshGestureGuide;
    const mountGestureControls = () => {
      addVT(a11yBody, "Mouse stroke gestures", "enableMouseGestures", "mouse gestures", { rr: 1, sync: () => pl.syncMouseGestures?.() });

      if (s.enableMouseGestures || searchMode) {
        const mouseHelp = cd(a11yBody,"at-voice-device-sub");
        function showMouseHelp() {
          const button = s.mouseGestureButton === "middle" ? "middle" : "right";
          const mapped = Object.entries(gc?.MOUSE_GESTURE_ACTIONS || {}).map(([key,def]) =>
            def.symbol+" "+(gc.resolveGestureBinding(key,s.customGestureBindings)?.label || def.label));
          mouseHelp.setText("Hold the "+button+" mouse button, drag at least 28 pixels, then release. Press Esc to cancel.");
          cd(mouseHelp,"at-gesture-guide",mapped.join("   /   "));
        }
        refreshGestureGuide = showMouseHelp;
        showMouseHelp();
        const editor = cd(a11yBody,"at-stroke-editor");
        tag(editor,"custom mouse stroke draw gesture shortcut");
        const header = cd(editor,"at-stroke-head");
        cs(header,"at-voice-pop-title","Custom mouse strokes");
        const savedList = cd(editor,"at-stroke-list");
        const form = cd(editor,"at-stroke-form");
        form.hidden = true;
        const info = cd(form,"at-voice-device-sub","");
        const pad = cd(form,"at-stroke-pad");
        const svg = document.createElementNS("http://www.w3.org/2000/svg","svg");
        const line = document.createElementNS(svg.namespaceURI,"polyline");
        const dot = document.createElementNS(svg.namespaceURI,"circle");
        dot.setAttribute("r","4");
        svg.append(line,dot); pad.appendChild(svg);
        const hint = cs(pad,"at-stroke-hint","Draw here");
        const result = cd(form,"at-stroke-result");
        result.setAttribute("role","status");
        const fields = cd(form,"at-voice-custom-form");
        const name = mkInp(fields,"at-stroke-name","Name this stroke");
        const action = mkSel(fields,"at-stroke-action",ACT_OPTS.filter(o=>o.id!=="none").map(o=>[o.id,o.label]));
        const space = mkSel(fields,"at-stroke-space",spaceChoices);
        const commandSelect = mkSel(fields,"at-stroke-command",[["","Choose a command..."]]);
        const snippet = mkInp(fields,"at-stroke-snippet","Text to insert");
        for (const [field,label] of [[name,"Stroke name"],[action,"Gesture action"],[space,"Destination"],[commandSelect,"Obsidian command"],[snippet,"Text to insert"]]) field.setAttribute("aria-label",label);
        const syncFields = () => {
          if (action.value==="command" && commandSelect.options.length===1) {
            const api=pl.app?.commands;
            const list=api?.listCommands?.() || Object.values(api?.commands || {});
            for (const c of list.filter(c=>c?.id && c.name).sort((a,b)=>a.name.localeCompare(b.name))) commandSelect.add(new Option(c.name,c.id));
          }
          for (const [key,field] of [["nav",space],["command",commandSelect],["insert",snippet]]) field.style.display=action.value===key?"":"none";
        };
        chg(action,syncFields);
        const buttons=cd(form,"at-voice-custom-form");
        let editing="", template=null, points=[], pointer=null, testing=false;
        const draw = pts => {
          hint.hidden=!!pts.length;
          dot.style.display=pts.length?"":"none";
          if (pts.length) { dot.setAttribute("cx",pts[0][0]); dot.setAttribute("cy",pts[0][1]); }
          line.setAttribute("points",pts.map(p=>p.join(",")).join(" "));
        };
        const reset = () => { template=null; pointer=null; points=[]; draw([]); result.setText(""); };
        const open = (key="",test=false) => {
          form.hidden=false; editing=key; testing=test; reset();
          const binding=s.customGestureBindings?.[key];
          fields.hidden=saveStroke.hidden=test;
          info.setText(test ? "Practice any stroke here without running its action." : "Draw one continuous shape, like an L or Z. The dot marks the start. Use the same direction when you repeat it.");
          name.value=binding?.name || "";
          action.value=binding?.action || "nav";
          syncFields();
          space.value=action.value==="nav" && binding ? binding.value : spaceChoices[0]?.[0] || "";
          commandSelect.value=action.value==="command" ? binding.value : "";
          snippet.value=action.value==="insert" ? binding.value : "";
          if (binding?.stroke) {
            template=binding.stroke;
            draw(template.map(([x,y])=>[pad.clientWidth/2+(x-50)*1.1,24+y*1.1]));
          }
          form.scrollIntoView({block:"nearest"});
        };
        const labelFor = key => s.customGestureBindings?.[key]?.name || fmtG(key);
        const addPoint = e => {
          const r=pad.getBoundingClientRect();
          const p=[Math.round(e.clientX-r.left),Math.round(e.clientY-r.top)];
          const last=points[points.length-1];
          if (last && Math.hypot(last[0]-p[0],last[1]-p[1])<3) return;
          points.push(p);
          if(points.length>256) points=points.filter((_,i)=>i%2===0);
          draw(points);
        };
        pad.addEventListener("contextmenu",e=>e.preventDefault());
        pad.addEventListener("pointerdown",e=>{
          if (pointer!==null) return;
          e.preventDefault(); reset(); pointer=e.pointerId;
          pad.setPointerCapture(pointer); addPoint(e);
        });
        pad.addEventListener("pointermove",e=>{ if(e.pointerId===pointer) addPoint(e); });
        pad.addEventListener("pointercancel",reset);
        pad.addEventListener("pointerup",e=>{
          if (pointer!==e.pointerId) return;
          addPoint(e); pointer=null;
          template=gc.strokeTemplate(points);
          if (!template) return result.setText("Draw a larger stroke, at least 28 pixels long.");
          if (testing) {
            const key=gc.recognizeStroke(points,s.customGestureBindings);
            return result.setText(key ? labelFor(key)+" / "+gc.resolveGestureBinding(key,s.customGestureBindings).label : "No match");
          }
          const conflict=gc.strokeConflict(template,s.customGestureBindings,editing);
          if (conflict) { template=null; return result.setText("Too close to "+labelFor(conflict)+". Try a different shape."); }
          result.setText("Stroke captured. Draw again to replace it.");
        });
        const refreshStrokes = () => {
          savedList.empty();
          for (const [key,b] of Object.entries(s.customGestureBindings || {})) {
            if (!key.startsWith("stroke-") || !b?.stroke) continue;
            const row=cd(savedList,"at-voice-custom-item");
            const icon=svg.cloneNode(false);
            icon.setAttribute("viewBox","-8 -8 116 116");
            const path=line.cloneNode(false), start=dot.cloneNode(false);
            path.setAttribute("points",b.stroke.map(p=>p.join(",")).join(" "));
            start.style.display=""; start.setAttribute("cx",b.stroke[0][0]); start.setAttribute("cy",b.stroke[0][1]);
            icon.append(path,start); row.appendChild(icon);
            cs(row,"at-voice-custom-phrase",b.name);
            cs(row,"at-voice-pop-badge",b.label);
            mkBtn(row,"at-voice-custom-btn","Edit",()=>open(key));
            mkBtn(row,"at-voice-custom-del","Delete",async()=>{
              const next={...s.customGestureBindings}; delete next[key]; s.customGestureBindings=next;
              if(editing===key) form.hidden=true;
              await saveAndRefresh(); refreshStrokes(); refreshCustSum();
            });
          }
        };
        const saveStroke=mkBtn(buttons,"at-voice-custom-btn is-primary","Save stroke",async()=>{
          if (!template || pointer!==null) return result.setText("Draw a distinct stroke first.");
          const title=name.value.trim();
          if (!title) { name.focus(); return result.setText("Give your stroke a name."); }
          if (Object.entries(s.customGestureBindings || {}).some(([k,b])=>k!==editing && b?.name?.toLowerCase()===title.toLowerCase())) return result.setText("That name is taken.");
          const field={nav:space,command:commandSelect,insert:snippet}[action.value];
          const value=field?.value || "";
          if (field && !value.trim()) return result.setText("Choose a destination or enter the text to insert.");
          const key=editing || "stroke-"+Date.now();
          const label=field?.selectedOptions?.[0]?.text || action.selectedOptions[0].text;
          s.customGestureBindings={...s.customGestureBindings,[key]:{name:title,stroke:template,action:action.value,value,label}};
          form.hidden=true;
          await saveAndRefresh(); refreshStrokes(); refreshCustSum();
        });
        mkBtn(buttons,"at-voice-custom-btn","Clear",reset);
        mkBtn(buttons,"at-voice-custom-btn","Close",()=>{form.hidden=true;});
        mkBtn(header,"at-voice-custom-btn","Practice",()=>open("",true));
        mkBtn(header,"at-voice-custom-btn is-primary","New stroke",()=>open());
        refreshStrokes();
        addVSeg(a11yBody, "Trigger button", "mouseGestureButton", [["right", "Right-drag"], ["middle", "Middle-drag"]], "mouse button", {
          sub: 1, val: s.mouseGestureButton === "middle" ? "middle" : "right",
          onSel: async (v) => { s.mouseGestureButton = v; showMouseHelp(); await saveAndRefresh(); pl.syncMouseGestures?.(); },
        });
      }
      addVT(a11yBody, "Dwell-click", "enableDwellClick", "dwell click", { rr: 1, sync: () => pl.syncMouseGestures?.() });
      if (s.enableDwellClick || searchMode) {
        const dMs = Math.max(400, Math.min(1600, Math.round(Number(s.dwellClickMs || 900) / 50) * 50));
        const dRow = new Setting(a11yBody).setName("Dwell delay"); dRow.settingEl.classList.add(subC);
        const dVal = dRow.controlEl.createSpan({ cls: "at-slider-val", text: `${dMs} ms` });
        dRow.addSlider((sl) => sl.setLimits(400, 1600, 50).setValue(dMs).setDynamicTooltip().onChange((v) => {
          const ms = Math.max(400, Math.min(1600, Number(v) || 900)); dVal.setText(`${ms} ms`); s.dwellClickMs = ms;
          this.debounceSetting("dwellClickMs", async () => { await saveAndRefresh(); pl.syncMouseGestures?.(); }, 200);
        }));
        tag(dRow.settingEl, "dwell delay");
      }
      const cameraToggle = new Setting(a11yBody).setName("Camera gestures");
      const camBody = cd(a11yBody,"at-camera-options");
      let stopCameraCheck;
      const drawCameraSettings = () => {
        stopCameraCheck?.();
        camBody.empty();
        camBody.hidden = !s.enableCameraGestures && !searchMode;
        if (camBody.hidden) return;
        addVSeg(camBody, "Tracking mode", "cameraGestureMode", [["both", "Hand + Head"], ["hand", "Hand"], ["head", "Head"]], "camera mode", {
          sub: 1, val: ["both", "hand", "head"].includes(s.cameraGestureMode) ? s.cameraGestureMode : "both",
          onSel: async (v) => { s.cameraGestureMode = v; pl.syncCameraGestures?.(); drawCameraSettings(); await pl.saveSettings(); },
        });
        const mode = s.cameraGestureMode || "both";
        const hands = mode !== "head";
        const face = AT_IS_WIN && mode !== "hand";
        const models = [...(hands ? ["Hand"] : []), ...(face ? ["Face"] : [])];
        const smart = new Setting(camBody).setName("Smart Gestures (AI)")
          .setDesc(face ? (hands ? "Recognize hands, head movement and expressions." : "Recognize head movement and expressions.")
            : hands ? "Recognize hand gestures." : "Head tracking uses motion on this device.");
        smart.settingEl.classList.add(subC);
        tag(smart.settingEl,"smart gestures ai hand face head eyes wink mouth smile eyebrows");
        smart.addToggle(t => t.setValue(!!s.cameraSmartGestures && !!models.length).setDisabled(!models.length).onChange(async enabled => {
          s.cameraSmartGestures = enabled;
          pl.syncCameraGestures?.();
          drawCameraSettings();
          await pl.saveSettings();
        }));
        if (hands && (s.cameraSmartGestures || searchMode)) {
          const gsRow = new Setting(camBody).setName("Hand sensitivity").setDesc("Left: strict, fewer false triggers · Right: sensitive, reacts faster");
          const gsVal = gsRow.controlEl.createSpan({ cls: "at-set-val", text: String(Math.round(Number(s.cameraGestureStrength) || 3)) });
          gsRow.addSlider((sl) => sl.setLimits(1, 5, 1).setValue(Math.round(Number(s.cameraGestureStrength) || 3)).onChange((v) => {
            const k = Math.max(1, Math.min(5, Math.round(Number(v) || 3))); gsVal.setText(String(k)); s.cameraGestureStrength = k;
            this.debounceSetting("cameraGestureStrength", async () => { await pl.saveSettings(); pl.syncCameraGestures?.(); }, 200);
          }));
          gsRow.settingEl.classList.add(subC); tag(gsRow.settingEl, "gesture strength sensitivity");
        }
        if (models.length && (s.cameraSmartGestures || searchMode)) {
          const dlRow = new Setting(camBody).setName(models.join(" + ") + " AI");
          dlRow.settingEl.classList.add(subC);
          tag(dlRow.settingEl, "hand face ai model download");
          let button, timer, disposed = false, pendingModels = [];
          const signal = evtOpts?.signal;
          const dispose = () => {
            disposed = true;
            clearTimeout(timer);
            signal?.removeEventListener("abort", dispose);
          };
          stopCameraCheck = dispose;
          signal?.addEventListener("abort", dispose, { once: true });
          const paint = (message, label, busy = false) => {
            if (disposed) return;
            dlRow.setDesc(message);
            button.setButtonText(label).setDisabled(busy);
          };
          const run = async () => {
            const download = pendingModels.length > 0;
            const queue = pendingModels;
            pendingModels = [];
            try {
              if (download) {
                for (const name of queue) {
                  if (disposed) return;
                  paint("Preparing " + name + " AI...", "Installing...", true);
                  const result = await pl[name === "Face" ? "installFaceModel" : "installGestureModel"]({
                    notice: false, onProgress: job => paint(name + " AI · " + (job.message || "Downloading..."), job.progress ? job.progress + "%" : "Installing...", true)
                  });
                  if (!result?.ok) return paint(result?.error || "Installation failed.", "Check again");
                }
                return paint("Installed and ready to use.", "Check again");
              }
              paint("Checking model files...", "Checking...", true);
              const statuses = await Promise.race([
                Promise.all(models.map(name => name === "Face" ? pl.getFaceStatus() : pl.getGestureStatus())),
                new Promise(resolve => { timer = setTimeout(() => resolve(null), 3000); }),
              ]);
              if (disposed) return;
              if (!statuses || statuses.some(st => st?.error || typeof st?.installed !== "boolean")) return paint("Could not verify model files.", "Retry");
              if (statuses.some(st => st.job?.status === "running")) return paint("Download in progress.", "Check again");
              const missing = models.filter((name,index)=>!statuses[index].installed);
              if (!missing.length) return paint("Installed and ready to use.", "Check again");
              pendingModels = missing;
              paint("Only missing files will be downloaded.", "Download " + missing.join(" + ") + " AI");
            } catch {
              paint(download ? "Installation failed." : "Could not check model files.", "Retry");
            } finally { clearTimeout(timer); }
          };
          dlRow.addButton(b => { button = b; b.onClick(run); });
          if (searchMode) paint("Check whether the model is installed.", "Check");
          else void run();
        }
        if (face && (s.cameraSmartGestures || searchMode)) {
          cd(camBody, "at-voice-device-sub", "Look straight ahead to center. Hold a wink, smile, raised eyebrows or open mouth for half a second, then relax. Assign expressions under Commands & gesture actions.");
          mkBtn(camBody,"at-voice-status-btn","Recenter face",()=>pl._camCtrl?.recenter?.());
        }
        addVT(camBody, "Mini camera preview", "cameraShowPreview", "camera preview", { sub: 1, sync: () => pl.syncCameraGestures?.() });
        if (AT_IS_MAC && !obsidianMod.Platform?.isMobile) {
          const cbRow = new Setting(camBody).setName("Camera bridge").setDesc("Open your camera in a separate browser tab. Keep it open while using gestures.").addButton((b) =>
            b.setButtonText("Open in Browser ↗").onClick(() => pl.openCameraBridge?.())
          );
          cbRow.settingEl.classList.add(subC); tag(cbRow.settingEl, "macos camera bridge browser");
        }
      };
      cameraToggle.addToggle(t=>t.setValue(!!s.enableCameraGestures).onChange(async value=>{
        s.enableCameraGestures = value;
        setGestureSummary([s.enableMouseGestures && "Mouse", s.enableDwellClick && "Dwell", value && "Camera"].filter(Boolean).join(" · ") || "Off");
        pl.syncCameraGestures?.();
        drawCameraSettings();
        await pl.saveSettings();
        this._updateHeaderStatus();
      }));
      tag(cameraToggle.settingEl,"camera gestures");
      drawCameraSettings();
    };
    if (searchMode || this._openDisclosures.has("voice-a11y")) mountGestureControls();
    else gestureTrigger.addEventListener("click", mountGestureControls, { ...evtOpts, once: true });

    // 4. Advanced & Mobile Sync (progressive disclosure)
    const { body: advVBody } = this._addDisclosureGroup(voiceBody, {
      id: "voice-advanced", title: "Connection & mobile sync", summary: s.dictationRemoteHost ? "LAN bridge" : `Port ${s.dictationSidecarPort || 8178}`, searchMode, evtOpts,
    });
    for (const [n, k, kw, def] of [
      ["Use local sidecar", "dictationUseSidecar", "sidecar websocket", 1],
      ["Auto-start engine", "dictationAutoStartSidecar", "auto start sidecar"],
      ["Sync voice profile", "dictationSyncDeviceProfile", "sync voice desktop mobile"],
    ]) addVT(advVBody, n, k, kw, def ? { def: 1 } : {});
    for (const [n, k, ph, kw, fn] of [
      ["Sidecar port", "dictationSidecarPort", "8178", "sidecar port", (v) => { const p = parseInt(v, 10); return Number.isFinite(p) && p >= 1024 && p <= 65535 ? p : 8178; }],
      ["Speech endpoint URL", "dictationEndpoint", "http://127.0.0.1:8178/v1/audio/transcriptions", "speech endpoint url", (v) => (v && s.teleprompterVoiceBackend === "sidecar" && (s.teleprompterVoiceBackend = "endpoint"), v)],
      ["LAN sidecar URL", "dictationRemoteHost", "http://voice.example.com:8178", "mobile lan tailscale sidecar"],
      ["Access token", "dictationRemoteToken", "Bearer token", "sidecar token bearer"],
    ]) addVText(advVBody, n, k, ph, kw, 0, fn);

    const pStrip = cd(voiceBody, "at-voice-privacy-strip");
    cs(pStrip, "at-voice-privacy-text", "Local speech models; camera stays in RAM only.");
    const pActs = cd(pStrip, "at-voice-status-actions");
    mkBtn(pActs, "at-voice-status-btn", "Privacy & How It Works", () => pl.openHowItWorksModal?.());
    pActs.createEl("a", { cls: "at-voice-status-btn", text: "Blog ↗", attr: { href: blogUrl, target: "_blank", rel: "noopener noreferrer" } });
    tag(pStrip, "privacy camera local speech blog");
  }

  // ---------------------------------------------------------------------------
  // 3. SCHEDULE PANE (Calendar Workday Hours, Tasks, Focus, Reminders & Widgets)
  // ---------------------------------------------------------------------------
  _renderSchedulePane(parent, saveAndRefresh, evtOpts, searchMode = false) {
    const s = this.plugin.settings;
    const capWord = (w) => {
      const str = String(w || "");
      return str ? str.charAt(0).toUpperCase() + str.slice(1) : "";
    };

    // 1. Calendar & Workday Hours Card (everyday essentials up top)
    const { body: fmtBody } = this._makeCard(parent, "Calendar & Formats");

    const calModeRow = new Setting(fmtBody)
      .setName("Default Agenda mode")
      .addDropdown((d) =>
        d
          .addOption("tasks", "Tasks")
          .addOption("day", "Day Timeline")
          .addOption("week", "Week Time-Grid")
          .addOption("month", "Month")
          .addOption("year", "Year")
          .setValue(s.defaultCalendarMode || "tasks")
          .onChange(async (v) => {
            s.defaultCalendarMode = v;
            await saveAndRefresh();
          })
      );
    this._tagSearch(calModeRow.settingEl, "Schedule", "default agenda calendar mode tasks day week month year");

    // Calendar Workday Hours (Preset + Start/End hour selectors)
    const fallbackPresets = [
      { id: "standard", label: "Standard (6 AM–10 PM)", start: 6, end: 22 },
      { id: "early", label: "Early Bird (5 AM–9 PM)", start: 5, end: 21 },
      { id: "night-owl", label: "Night Owl (9 AM–1 AM)", start: 9, end: 25 },
      { id: "full-day", label: "Full 24h (12 AM–12 AM)", start: 0, end: 24 },
      { id: "custom", label: "Custom", start: null, end: null },
    ];
    const workdayPresets = fallbackPresets.map((p) => {
      const coreP = typeof CORE !== "undefined" && CORE.CALENDAR_HOURS_PRESETS ? CORE.CALENDAR_HOURS_PRESETS[p.id] : null;
      if (coreP && Number.isFinite(Number(coreP.startHour)) && Number.isFinite(Number(coreP.endHour))) {
        return { id: p.id, label: p.label, start: Number(coreP.startHour), end: Number(coreP.endHour) };
      }
      return p;
    });
    const formatHourOpt = (h) => {
      const use24 = s.timeFormat === "24h";
      if (h === 24) return use24 ? "24:00 (Midnight)" : "12:00 AM (Midnight)";
      if (h === 25) return use24 ? "01:00 (+1d)" : "1:00 AM (+1d)";
      const norm = ((h % 24) + 24) % 24;
      if (use24) return `${String(norm).padStart(2, "0")}:00`;
      const suffix = norm < 12 ? "AM" : "PM";
      const h12 = norm % 12 === 0 ? 12 : norm % 12;
      return `${h12}:00 ${suffix}`;
    };
    const matchWorkdayPreset = (sh, eh) => {
      const hit = workdayPresets.find((p) => p.start !== null && p.start === sh && p.end === eh);
      return hit ? hit.id : "custom";
    };
    const curStartH = Number.isFinite(Number(s.calendarStartHour)) ? Math.max(0, Math.min(23, Math.round(Number(s.calendarStartHour)))) : 6;
    const curEndH = Number.isFinite(Number(s.calendarEndHour)) ? Math.max(1, Math.min(25, Math.round(Number(s.calendarEndHour)))) : 22;
    const curPresetId =
      ["standard", "early", "night-owl", "full-day", "custom"].includes(s.calendarHoursPreset)
        ? s.calendarHoursPreset
        : matchWorkdayPreset(curStartH, curEndH);

    const workdayBlock = fmtBody.createDiv({
      cls: "at-set-workday-block",
      attr: { "data-setting-key": "calendarWorkdayHours" },
    });
    this._tagSearch(
      workdayBlock,
      "Schedule",
      "calendar workday hours start end preset standard early bird night owl full 24h custom timeline"
    );
    const wdHead = workdayBlock.createDiv({ cls: "at-set-workday-head" });
    const wdTitles = wdHead.createDiv({ cls: "at-set-workday-title-wrap" });
    wdTitles.createDiv({ cls: "at-set-workday-title", text: "Calendar workday hours" });
    wdTitles.createDiv({
      cls: "at-set-workday-desc",
      text: "Visible day grid range and adaptive Planning Time Frames",
    });

    const wdControls = workdayBlock.createDiv({ cls: "at-set-workday-controls" });
    const presetSel = wdControls.createEl("select", {
      cls: "dropdown at-set-workday-select",
      attr: { "aria-label": "Calendar workday hours preset", "data-workday-preset": "1" },
    });
    for (const p of workdayPresets) {
      const opt = presetSel.createEl("option", { value: p.id, text: p.label });
      if (p.id === curPresetId) opt.selected = true;
    }

    const rangeWrap = wdControls.createDiv({ cls: "at-set-workday-range" });
    const startSel = rangeWrap.createEl("select", {
      cls: "dropdown at-set-workday-select",
      attr: { "aria-label": "Calendar workday start hour", "data-workday-start": "1" },
    });
    for (let h = 0; h <= 23; h++) {
      const opt = startSel.createEl("option", { value: String(h), text: formatHourOpt(h) });
      if (h === curStartH) opt.selected = true;
    }
    rangeWrap.createSpan({ cls: "at-set-workday-sep", text: "to" });
    const endSel = rangeWrap.createEl("select", {
      cls: "dropdown at-set-workday-select",
      attr: { "aria-label": "Calendar workday end hour", "data-workday-end": "1" },
    });
    for (let h = 1; h <= 25; h++) {
      const opt = endSel.createEl("option", { value: String(h), text: formatHourOpt(h) });
      if (h === curEndH) opt.selected = true;
    }

    const commitWorkdayHours = async (sh, eh, presetOverride = null) => {
      const safeStart = Math.max(0, Math.min(23, Math.round(Number(sh))));
      const safeEnd = Math.max(safeStart + 1, Math.min(25, Math.round(Number(eh))));
      const nextPreset = presetOverride || matchWorkdayPreset(safeStart, safeEnd);
      s.calendarStartHour = safeStart;
      s.calendarEndHour = safeEnd;
      s.calendarHoursPreset = nextPreset;
      s.calendarHoursConfigured = true;
      startSel.value = String(safeStart);
      endSel.value = String(safeEnd);
      presetSel.value = nextPreset;
      this.plugin.playSound?.("click");
      await saveAndRefresh();
    };

    presetSel.addEventListener(
      "change",
      async () => {
        const picked = workdayPresets.find((p) => p.id === presetSel.value);
        if (picked && picked.start !== null && picked.end !== null) {
          await commitWorkdayHours(picked.start, picked.end, picked.id);
        } else {
          s.calendarHoursPreset = "custom";
          s.calendarHoursConfigured = true;
          await saveAndRefresh();
        }
      },
      evtOpts
    );

    startSel.addEventListener(
      "change",
      async () => {
        const sh = Number(startSel.value);
        let eh = Number(endSel.value);
        if (!Number.isFinite(eh) || eh <= sh) eh = Math.min(25, sh + 1);
        await commitWorkdayHours(sh, eh);
      },
      evtOpts
    );

    endSel.addEventListener(
      "change",
      async () => {
        let sh = Number(startSel.value);
        const eh = Number(endSel.value);
        if (!Number.isFinite(sh) || sh >= eh) sh = Math.max(0, eh - 1);
        await commitWorkdayHours(sh, eh);
      },
      evtOpts
    );

    const { body: calFormatMore } = this._addDisclosureGroup(fmtBody, {
      id: "schedule-date-time-formats",
      title: "Time, week start & date formats",
      summary: `${s.timeFormat === "24h" ? "24h" : "12h"} · ${s.weekStartsOn === "monday" ? "Mon" : "Sun"} · ${s.dateFormat || "MMM D"}`,
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    this._addSegmentedSetting(calFormatMore, {
      name: "Time format",
      options: [
        { value: "12h", label: "12-hour" },
        { value: "24h", label: "24-hour" },
      ],
      value: s.timeFormat === "24h" ? "24h" : "12h",
      category: "Schedule",
      keywords: "time format 12h 24h clock hour",
      evtOpts,
      onSelect: async (v) => {
        s.timeFormat = v === "24h" ? "24h" : "12h";
        this.plugin.playSound?.("click");
        await saveAndRefresh();
      },
    });

    this._addSegmentedSetting(calFormatMore, {
      name: "Week starts on",
      options: [
        { value: "sunday", label: "Sunday" },
        { value: "monday", label: "Monday" },
      ],
      value: s.weekStartsOn === "monday" ? "monday" : "sunday",
      category: "Schedule",
      keywords: "week starts on sunday monday calendar",
      evtOpts,
      onSelect: async (v) => {
        s.weekStartsOn = v === "monday" ? "monday" : "sunday";
        await saveAndRefresh();
      },
    });

    const dateFmtRow = new Setting(calFormatMore)
      .setName("Date display format")
      .addDropdown((d) =>
        d
          .addOption("MMM D", "Dec 4")
          .addOption("ddd, MMM D", "Fri, Dec 4")
          .addOption("MM/DD/YYYY", "12/04/2026")
          .addOption("DD/MM/YYYY", "04/12/2026")
          .addOption("YYYY-MM-DD", "2026-12-04")
          .setValue(s.dateFormat || "MMM D")
          .onChange(async (v) => {
            s.dateFormat = v || "MMM D";
            this.plugin.playSound?.("click");
            await saveAndRefresh();
          })
      );
    this._tagSearch(dateFmtRow.settingEl, "Schedule", "date display format");

    // 2. Tasks & Planning Card
    const { body: tasksPlanBody } = this._makeCard(parent, "Tasks & Planning");
    const syncTaskColorAttrs = () => {
      if (typeof document === "undefined") return;
      const priVal = s.taskColorPriority !== false ? "on" : "off";
      const secVal = s.taskColorSectionHeader !== false ? "on" : "off";
      const cueVal = ["hover", "rail", "board", "off"].includes(s.taskColorProjectCue) ? s.taskColorProjectCue : "hover";
      for (const el of Array.from(document.querySelectorAll(".at-tasks-view, .at-cal-wrap"))) {
        el.setAttribute("data-task-color-priority", priVal);
        el.setAttribute("data-task-color-section", secVal);
        el.setAttribute("data-task-color-project", cueVal);
      }
    };

    const tasksQuickJotRow = new Setting(tasksPlanBody)
      .setName("Show Quick Jot in Tasks")
      .setDesc("Display the collapsible quick-capture bar inside Tasks")
      .addToggle((t) =>
        t.setValue(s.showTasksQuickJot !== false).onChange(async (v) => {
          s.showTasksQuickJot = Boolean(v);
          await saveAndRefresh();
        })
      );
    this._tagSearch(
      tasksQuickJotRow.settingEl,
      "Schedule",
      "show quick jot tasks capture bar collapsible hide memo note planning"
    );

    const hideCalPaneRow = new Setting(tasksPlanBody)
      .setName("Hide Tasks side pane in Calendar")
      .setDesc("Gives Day & Week grids full horizontal width (toggle anytime with [)")
      .addToggle((t) =>
        t.setValue(Boolean(s.hideCalendarTasksPane)).onChange(async (v) => {
          s.hideCalendarTasksPane = Boolean(v);
          await saveAndRefresh();
        })
      );
    this._tagSearch(hideCalPaneRow.settingEl, "Schedule", "hide calendar tasks side pane full width day week");

    const curTaskCue = ["hover", "rail", "board", "off"].includes(s.taskColorProjectCue) ? s.taskColorProjectCue : "hover";
    const buildTaskColorSummary = () => {
      const cueLbl = curTaskCue === "hover" ? "Hover" : curTaskCue === "rail" ? "Left rail" : curTaskCue === "board" ? "Board" : "Off";
      return `${cueLbl} · Rollover ${s.enableSmartRollover !== false ? "on" : "off"}`;
    };
    const { body: taskRulesBody, setSummary: setTaskRulesSummary } = this._addDisclosureGroup(tasksPlanBody, {
      id: "task-color-rollover",
      title: "Task color rules & rollover",
      summary: buildTaskColorSummary(),
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    const priColorRow = new Setting(taskRulesBody)
      .setName("Priority colors")
      .setDesc("Tint checkbox rings and priority dots by urgency")
      .addToggle((t) =>
        t.setValue(s.taskColorPriority !== false).onChange(async (v) => {
          s.taskColorPriority = Boolean(v);
          syncTaskColorAttrs();
          await saveAndRefresh();
        })
      );
    this._tagSearch(priColorRow.settingEl, "Schedule", "priority colors task checkbox dot urgency agenda display");

    const secColorRow = new Setting(taskRulesBody)
      .setName("Section header colors")
      .setDesc("Show custom colors on task section headers")
      .addToggle((t) =>
        t.setValue(s.taskColorSectionHeader !== false).onChange(async (v) => {
          s.taskColorSectionHeader = Boolean(v);
          syncTaskColorAttrs();
          await saveAndRefresh();
        })
      );
    this._tagSearch(secColorRow.settingEl, "Schedule", "section header colors task groups agenda display");

    this._addSegmentedSetting(taskRulesBody, {
      name: "Project & schedule accent",
      desc: "Choose where project and scheduled task accents appear",
      options: [
        { value: "hover", label: "Hover only" },
        { value: "rail", label: "Left rail" },
        { value: "board", label: "Board only" },
        { value: "off", label: "Off" },
      ],
      value: curTaskCue,
      extraCls: "at-set-task-color-cue-row",
      category: "Schedule",
      keywords: "project schedule accent task color hover only left rail board monochrome off",
      evtOpts,
      onSelect: async (v) => {
        s.taskColorProjectCue = ["hover", "rail", "board", "off"].includes(v) ? v : "hover";
        s.taskBoardAccent = s.taskColorProjectCue !== "off";
        const cueLbl = s.taskColorProjectCue === "hover" ? "Hover" : s.taskColorProjectCue === "rail" ? "Left rail" : s.taskColorProjectCue === "board" ? "Board" : "Off";
        setTaskRulesSummary(`${cueLbl} · Rollover ${s.enableSmartRollover !== false ? "on" : "off"}`);
        this.plugin.playSound?.("click");
        syncTaskColorAttrs();
        await saveAndRefresh();
      },
    });

    const rolloverRow = new Setting(taskRulesBody)
      .setName("Smart unfinished-task suggestions")
      .setDesc("Gently offer to carry yesterday's unfinished tasks into today")
      .addToggle((t) =>
        t.setValue(s.enableSmartRollover !== false).onChange(async (v) => {
          s.enableSmartRollover = v;
          const cueLbl = (s.taskColorProjectCue || "hover") === "hover" ? "Hover" : s.taskColorProjectCue === "rail" ? "Left rail" : s.taskColorProjectCue === "board" ? "Board" : "Off";
          setTaskRulesSummary(`${cueLbl} · Rollover ${v ? "on" : "off"}`);
          await saveAndRefresh();
        })
      );
    this._tagSearch(
      rolloverRow.settingEl,
      "Schedule",
      "smart unfinished task suggestions rollover yesterday carry over agenda tasks"
    );

    // 3. Focus & Reminders Card
    const { body: focusBody } = this._makeCard(parent, "Focus & Reminders");

    this._addSegmentedSetting(focusBody, {
      name: "Focus timer duration",
      options: [
        { value: "15", label: "15m" },
        { value: "25", label: "25m" },
        { value: "45", label: "45m" },
        { value: "50", label: "50m" },
      ],
      value: String(s.focusMinutes || 25),
      category: "Schedule",
      keywords: "focus timer pomodoro duration minutes sprint",
      evtOpts,
      onSelect: async (v) => {
        s.focusMinutes = Number(v) || 25;
        if (!this.plugin.focusRunning) {
          this.plugin.focusTotalMinutes = s.focusMinutes;
          this.plugin.focusTotalSeconds = s.focusMinutes * 60;
          this.plugin.focusSecondsLeft = s.focusMinutes * 60;
        }
        this.plugin.updateTimerDom?.();
        await saveAndRefresh();
      },
    });

    this._addSegmentedSetting(focusBody, {
      name: "Focus soundscape",
      options: [
        { value: "off", label: "Off" },
        { value: "rain", label: "Rain" },
        { value: "brown", label: "Brown" },
        { value: "hum", label: "Hum" },
      ],
      value: ["off", "rain", "brown", "hum"].includes(s.timerSoundscape) ? s.timerSoundscape : "off",
      category: "Schedule",
      keywords: "focus timer soundscape ambient noise rain brown hum audio",
      evtOpts,
      onSelect: async (v) => {
        s.timerSoundscape = ["off", "rain", "brown", "hum"].includes(v) ? v : "off";
        await saveAndRefresh();
      },
    });

    const remOn = s.enableTaskNotifications !== false;
    const remRow = new Setting(focusBody)
      .setName("Calendar reminders")
      .addButton((b) => {
        b.setButtonText("Preview");
        this._setTooltipSafe(b, "Preview calendar reminder");
        b.onClick(() => {
          this.plugin.previewCalendarReminder?.({ forceMode: "zen" });
        });
      })
      .addToggle((t) =>
        t.setValue(remOn).onChange(async (v) => {
          s.enableTaskNotifications = v;
          if (v && typeof Notification !== "undefined" && Notification.permission === "default") {
            try {
              Notification.requestPermission().catch(() => {});
            } catch (_) {}
          }
          await saveAndRefresh();
          if (!searchMode) this._renderStage({ preserveScroll: true });
        })
      );
    this._tagSearch(remRow.settingEl, "Schedule", "calendar reminders notifications zen alerts preview");

    if (searchMode || remOn) {
      const { body: remFineBody } = this._addDisclosureGroup(focusBody, {
        id: "schedule-reminder-fine",
        title: "Reminder style & chime",
        summary: `${capWord(s.reminderPresentation || "zen")} · ${s.reminderChime !== false ? "Chime on" : "Muted"}`,
        defaultOpen: false,
        searchMode,
        evtOpts,
      });

      const styleRow = new Setting(remFineBody)
        .setName("Reminder style")
        .addDropdown((d) =>
          d
            .addOption("zen", "Zen stage (auto)")
            .addOption("zen-always", "Always Zen stage")
            .addOption("pill", "Floating pill")
            .addOption("notice", "Notice only")
            .setValue(s.reminderPresentation || "zen")
            .onChange(async (v) => {
              s.reminderPresentation = v || "zen";
              await saveAndRefresh();
            })
        );
      this._tagSearch(styleRow.settingEl, "Schedule", "reminder style presentation zen pill notice");

      const chimeRow = new Setting(remFineBody)
        .setName("Reminder chime")
        .addToggle((t) =>
          t.setValue(s.reminderChime !== false).onChange(async (v) => {
            s.reminderChime = v;
            if (v) this.plugin.playSound?.("reminder");
            await saveAndRefresh();
          })
        );
      this._tagSearch(chimeRow.settingEl, "Schedule", "reminder chime alert sound");
    }

    // 4. Clock & Weather Widgets Card
    const { body: cwBody } = this._makeCard(parent, "Clock & Weather Widgets");

    const wxCityRow = new Setting(cwBody)
      .setName("Weather city")
      .addText((t) =>
        t
          .setPlaceholder("e.g. Toronto, CA")
          .setValue(s.weatherLocation || "")
          .onChange((v) => {
            const next = v.trim();
            if (next !== (s.weatherLocation || "")) {
              s.weatherLocation = next;
              s.weatherLat = null;
              s.weatherLon = null;
              s.weatherCache = null;
            }
            this.debounceSetting("weatherLocation", saveAndRefresh, 480);
          })
      );
    this._tagSearch(wxCityRow.settingEl, "Schedule", "weather city location forecast widget");

    this._addSegmentedSetting(cwBody, {
      name: "Temperature units",
      options: [
        { value: "auto", label: "Auto" },
        { value: "C", label: "°C" },
        { value: "F", label: "°F" },
      ],
      value: s.weatherUnits || "auto",
      category: "Schedule",
      keywords: "weather temperature units celsius fahrenheit auto",
      evtOpts,
      onSelect: async (v) => {
        s.weatherUnits = v;
        await saveAndRefresh();
      },
    });

    const { body: clockMoreBody } = this._addDisclosureGroup(cwBody, {
      id: "schedule-clock-opts",
      title: "Clock face & world timezone",
      summary: `${capWord(s.clockStyle || "editorial")}${s.clockSecondLabel ? ` · ${s.clockSecondLabel}` : ""}`,
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    this._addSegmentedSetting(clockMoreBody, {
      name: "Clock face",
      options: [
        { value: "editorial", label: "Editorial" },
        { value: "analog", label: "Analog" },
        { value: "minimal", label: "Minimal" },
      ],
      value: s.clockStyle || "editorial",
      category: "Schedule",
      keywords: "clock face style editorial analog minimal widget",
      evtOpts,
      onSelect: async (v) => {
        s.clockStyle = v;
        await saveAndRefresh();
      },
    });

    this._addSegmentedSetting(clockMoreBody, {
      name: "Clock widget format",
      options: [
        { value: "auto", label: "Auto" },
        { value: "12h", label: "12h" },
        { value: "24h", label: "24h" },
      ],
      value: s.clockFormat || "auto",
      category: "Schedule",
      keywords: "clock format 12h 24h auto widget time",
      evtOpts,
      onSelect: async (v) => {
        s.clockFormat = v;
        await saveAndRefresh();
      },
    });

    const tzRow = new Setting(clockMoreBody)
      .setName("World clock")
      .addText((t) =>
        t
          .setPlaceholder("City label")
          .setValue(s.clockSecondLabel || "")
          .onChange((v) => {
            s.clockSecondLabel = v.trim();
            this.debounceSetting("clockSecondLabel", saveAndRefresh);
          })
      )
      .addText((t) =>
        t
          .setPlaceholder("Asia/Tokyo")
          .setValue(s.clockSecondZone || "")
          .onChange((v) => {
            s.clockSecondZone = v.trim();
            this.debounceSetting("clockSecondZone", saveAndRefresh);
          })
      );
    tzRow.settingEl.classList.add("at-set-channel-row");
    this._tagSearch(tzRow.settingEl, "Schedule", "clock world timezone second zone label");
  }

  // ---------------------------------------------------------------------------
  // 4. VAULT PANE (Folders Ledger, Channels & Vault Tools)
  // ---------------------------------------------------------------------------
  _renderVaultPane(parent, saveAndRefresh, evtOpts, searchMode = false) {
    const s = this.plugin.settings;

    const folderSpecs = [
      { key: "nativeTasksPath", label: "Tasks folder", ph: "0-planning/Tasks", active: s.showAgendaTab !== false, kw: "native markdown tasks folder path" },
      { key: "nativeBooksPath", label: "Books folder", ph: "3-resources/Books", active: s.showLibraryTab !== false, kw: "native vault books epub pdf folder path" },
      { key: "nativeMemosPath", label: "Jots folder", ph: "0-planning/Memos", active: s.showMemosTab !== false, kw: "native jots memos folder path" },
      { key: "nativeHabitsPath", label: "Habits note", ph: "0-planning/Habits.md", active: s.showHabits !== false, kw: "native habits tracker note path" },
      { key: "nativeBookmarksPath", label: "Bookmarks folder", ph: "3-resources/Bookmarks", active: Boolean(s.showBookmarksTab), kw: "native bookmarks folder path" },
      { key: "mediaRootFolder", label: "Media folder", ph: "assets", active: Boolean(s.showGalleryTab), kw: "default media gallery folder assets path" },
    ];
    const activeFolders = folderSpecs.filter((f) => f.active);
    const inactiveFolders = folderSpecs.filter((f) => !f.active);
    const primaryFolders = activeFolders.length > 0 ? activeFolders : folderSpecs;

    const { body: folderBody } = this._makeCard(parent, "Vault Folders");
    const pathGrid = folderBody.createDiv({ cls: "at-set-path-grid" });

    for (const f of primaryFolders) {
      const row = new Setting(pathGrid)
        .setName(f.label)
        .addText((t) =>
          t
            .setPlaceholder(f.ph)
            .setValue(String(s[f.key] || f.ph))
            .onChange((v) => {
              s[f.key] = String(v || "").trim().replace(/^\/+|\/+$/g, "") || f.ph;
              this.debounceSetting(f.key, saveAndRefresh);
            })
        );
      row.settingEl.classList.add("at-set-path-row");
      if (!f.active) row.settingEl.classList.add("is-muted-row");
      this._tagSearch(row.settingEl, "Vault", f.kw);
    }

    if (!Array.isArray(s.channels) || s.channels.length === 0) {
      s.channels = DEFAULT_CHANNELS.map((c) => Object.assign({}, c));
    }
    const contentOn = s.showContentTab !== false;
    const hasAdvFolders = (inactiveFolders.length > 0 && activeFolders.length > 0) || searchMode || contentOn || this._showChannelsMuted;
    if (hasAdvFolders) {
      const summaryBits = [];
      if (inactiveFolders.length > 0 && activeFolders.length > 0) {
        summaryBits.push(`${inactiveFolders.length} inactive`);
      }
      if (contentOn || this._showChannelsMuted) {
        summaryBits.push(`${s.channels.length} channels`);
      }
      const { body: advFoldersBody } = this._addDisclosureGroup(folderBody, {
        id: "vault-advanced-folders",
        title: "Advanced vault folders & channels",
        summary: summaryBits.join(" · "),
        defaultOpen: false,
        searchMode,
        evtOpts,
      });

      if (inactiveFolders.length > 0 && activeFolders.length > 0) {
        const inactiveGrid = advFoldersBody.createDiv({ cls: "at-set-path-grid" });
        for (const f of inactiveFolders) {
          const row = new Setting(inactiveGrid)
            .setName(f.label)
            .addText((t) =>
              t
                .setPlaceholder(f.ph)
                .setValue(String(s[f.key] || f.ph))
                .onChange((v) => {
                  s[f.key] = String(v || "").trim().replace(/^\/+|\/+$/g, "") || f.ph;
                  this.debounceSetting(f.key, saveAndRefresh);
                })
            );
          row.settingEl.classList.add("at-set-path-row", "is-muted-row");
          this._tagSearch(row.settingEl, "Vault", f.kw);
        }
      }

      if (searchMode || contentOn || this._showChannelsMuted) {
        if (!searchMode) {
          advFoldersBody.createDiv({ cls: "at-set-subhead", text: "Channels & Thumbnails" });
        }
        s.channels.forEach((ch, idx) => {
          const chRow = new Setting(advFoldersBody)
            .setName(ch.name || `Channel ${idx + 1}`)
            .addText((t) =>
              t
                .setPlaceholder("Channel name")
                .setValue(ch.name || "")
                .onChange((v) => {
                  ch.name = v.trim() || ch.id;
                  this.debounceSetting(`ch-name-${idx}`, saveAndRefresh);
                })
            )
            .addText((t) =>
              t
                .setPlaceholder("assets/images/...")
                .setValue(ch.avatar || "")
                .onChange((v) => {
                  ch.avatar = v.trim();
                  this.debounceSetting(`ch-av-${idx}`, saveAndRefresh);
                })
            );
          chRow.settingEl.classList.add("at-set-channel-row");
          this._tagSearch(chRow.settingEl, "Vault", `channel thumbnail avatar ${ch.name || ""}`);
        });
      }
    }

    // Vault Tools Card
    const { body: toolsBody } = this._makeCard(parent, "Vault Tools & Backups");

    const t1 = new Setting(toolsBody)
      .setName("Starter folders & templates")
      .setDesc("Adds helpful starter templates — your existing files stay untouched")
      .addButton((b) =>
        b
          .setButtonText("Create Starter Notes")
          .setCta()
          .onClick(async () => {
            const count = await this.plugin.scaffoldStarterVault();
            new Notice(
              count > 0
                ? `Created ${count} starter templates & notes (your existing files stay untouched).`
                : "Your starter folders & templates are already set up."
            );
          })
      );
    this._tagSearch(t1.settingEl, "Vault", "scaffold create starter vault notes folders templates");

    const t2 = new Setting(toolsBody)
      .setName("Note & Board Templates Studio")
      .addButton((b) =>
        b.setButtonText("Open Template Studio").onClick(async () => {
          this.app.setting?.close?.();
          await this.plugin.activateStudioView(null, true);
          const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
          if (v && typeof v.openTemplateStudio === "function") v.openTemplateStudio("project");
        })
      );
    this._tagSearch(t2.settingEl, "Vault", "native note board templates studio custom preview project goal daily");

    const { body: toolsMoreBody } = this._addDisclosureGroup(toolsBody, {
      id: "vault-migration-backups",
      title: "Advanced vault migration & backups",
      summary: "EPUB · Legacy notes · Tag health · JSON",
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    const t3 = new Setting(toolsMoreBody)
      .setName("Offline Starter EPUB")
      .addButton((b) =>
        b.setButtonText("Install & Open EPUB").onClick(async () => {
          this.app.setting?.close?.();
          await this.plugin.installStarterEpub(true);
        })
      );
    this._tagSearch(t3.settingEl, "Vault", "offline starter epub reader meditations");

    const t4 = new Setting(toolsMoreBody)
      .setName("Upgrade legacy notes")
      .setDesc("Converts legacy vault blocks so everything works in plain Markdown")
      .addButton((b) =>
        b.setButtonText("Scan & Upgrade…").onClick(async () => {
          this.app.setting?.close?.();
          await this.plugin.activateStudioView(null, true);
          const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
          if (v && typeof v.openObsiBrainMigratorModal === "function") v.openObsiBrainMigratorModal();
        })
      );
    this._tagSearch(t4.settingEl, "Vault", "upgrade legacy obsibrain notes migrator dataviewjs");

    const t5 = new Setting(toolsMoreBody)
      .setName("Fix invalid note tags")
      .setDesc("Cleans note properties with spaces or unsupported tag characters")
      .addButton((b) =>
        b.setButtonText("Scan Invalid Tags…").onClick(async () => {
          this.app.setting?.close?.();
          await this.plugin.activateStudioView(null, true);
          const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
          if (typeof AtelierObsiBrainMigratorModal === "function") {
            new AtelierObsiBrainMigratorModal(this.app, v || null, "tags").open();
          } else if (v && typeof v.openObsiBrainMigratorModal === "function") {
            v.openObsiBrainMigratorModal();
          }
        })
      );
    this._tagSearch(t5.settingEl, "Vault", "fix invalid obsidian tags vault health yaml properties");

    const t6 = new Setting(toolsMoreBody)
      .setName("Canvas layout backup")
      .addButton((b) =>
        b.setButtonText("Export JSON").onClick(async () => {
          this.app.setting?.close?.();
          await this.plugin.activateStudioView(null, true);
          const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
          if (v && typeof v.openCanvasJsonModal === "function") v.openCanvasJsonModal("export");
        })
      )
      .addButton((b) =>
        b.setButtonText("Import JSON").onClick(async () => {
          this.app.setting?.close?.();
          await this.plugin.activateStudioView(null, true);
          const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
          if (v && typeof v.openCanvasJsonModal === "function") v.openCanvasJsonModal("import");
        })
      )
      .addButton((b) =>
        b.setButtonText("Reset Splits").onClick(async () => {
          s.studioPaneSplits = {};
          await saveAndRefresh();
          new Notice("Split-pane widths reset.");
        })
      );
    this._tagSearch(t6.settingEl, "Vault", "export import layout json backup reset pane splits");

    // Plugin Compatibility & Coexistence Card
    const compatReport = this._getPluginCoexistenceReport();
    const detectedPlugins = Array.isArray(compatReport?.detected) ? compatReport.detected : [];
    const attentionCount = Number(compatReport?.attentionCount) || 0;
    let compatBadge = null;
    if (!searchMode && detectedPlugins.length > 0) {
      compatBadge = document.createElement("span");
      if (attentionCount > 0) {
        compatBadge.className = "at-set-compat-pill is-attention";
        compatBadge.textContent = `${attentionCount} attention`;
      } else {
        compatBadge.className = "at-set-count-chip";
        compatBadge.textContent = `${detectedPlugins.length} detected`;
      }
    }

    const { body: compatBody } = this._makeCard(parent, "Plugin Compatibility & Coexistence", compatBadge);

    const smartCoexRow = new Setting(compatBody)
      .setName("Smart plugin coexistence")
      .addToggle((t) =>
        t.setValue(s.smartPluginCoexistence !== false).onChange(async (v) => {
          s.smartPluginCoexistence = v;
          await saveAndRefresh();
          this.plugin.applyPluginCoexistence?.();
          this.plugin.syncAllMarkdownLeaves?.();
          if (!searchMode) this._renderStage({ preserveScroll: true });
        })
      );
    this._tagSearch(
      smartCoexRow.settingEl,
      "Vault",
      "plugin conflicts compatibility coexistence smart yield banners homepage aperture dataview templater linter tasks"
    );

    const compatSummary =
      detectedPlugins.length > 0
        ? `${detectedPlugins.length} detected${attentionCount > 0 ? ` · ${attentionCount} attention` : ""}`
        : "All clear";
    const { body: compatDiagBody } = this._addDisclosureGroup(compatBody, {
      id: "plugin-compat-diag",
      title: "Plugin compatibility & diagnostics",
      summary: compatSummary,
      defaultOpen: attentionCount > 0,
      searchMode,
      evtOpts,
    });

    const compatWrap = compatDiagBody.createDiv({ cls: "at-set-compat-wrap" });
    this._tagSearch(
      compatWrap,
      "Vault",
      "plugin conflicts compatibility coexistence bridged auto yielded attention homepage banners aperture clean markdown"
    );

    if (detectedPlugins.length === 0) {
      compatWrap.createDiv({
        cls: "at-set-compat-empty",
        text: "No overlapping community plugins active",
      });
    } else {
      const listEl = compatWrap.createDiv({ cls: "at-set-compat-list" });
      for (const item of detectedPlugins) {
        if (!item || typeof item !== "object") continue;
        const rawStatus = String(item.status || "compatible").trim().toLowerCase();
        const normStatus =
          rawStatus === "bridged"
            ? "bridged"
            : rawStatus === "auto-yielded" || rawStatus === "yielded"
            ? "auto-yielded"
            : rawStatus === "attention" || rawStatus === "conflict" || rawStatus === "warn"
            ? "attention"
            : "compatible";
        const statusLabels = {
          bridged: "Bridged",
          "auto-yielded": "Auto-yielded",
          compatible: "Compatible",
          attention: "Attention",
        };
        const pluginId = String(item.id || "").trim();
        const pluginName = String(item.name || pluginId || "Plugin").trim();
        const noteText = String(item.note || item.reason || item.summary || item.detail || "").trim();

        const row = listEl.createDiv({
          cls: `at-set-compat-row is-${normStatus}`,
          attr: {
            "data-compat-plugin": pluginId,
            "data-compat-status": normStatus,
          },
        });

        const info = row.createDiv({ cls: "at-set-compat-info" });
        info.createDiv({ cls: "at-set-compat-name", text: pluginName });
        if (noteText) {
          info.createDiv({ cls: "at-set-compat-note", text: noteText });
        }

        const acts = row.createDiv({ cls: "at-set-compat-acts" });

        const isStartupConflict =
          (pluginId === "homepage" || pluginId === "home-tab" || item.fixType === "yield-startup") &&
          Boolean(s.autoOpenOnStartup);
        const hasCustomFix = Boolean(item.fixSetting && item.fixValue !== undefined);
        if (isStartupConflict || hasCustomFix) {
          const fixLabel = String(
            item.fixLabel ||
              (isStartupConflict ? `Yield startup to ${pluginName}` : "Apply fix")
          );
          const fixBtn = acts.createEl("button", {
            cls: "at-set-compat-fix",
            text: fixLabel,
            attr: {
              type: "button",
              "data-compat-fix": pluginId || "startup",
            },
          });
          fixBtn.addEventListener(
            "click",
            async () => {
              if (hasCustomFix) {
                s[item.fixSetting] = item.fixValue;
              } else {
                s.autoOpenOnStartup = false;
              }
              await saveAndRefresh();
              this.plugin.applyPluginCoexistence?.();
              new Notice(isStartupConflict ? `Startup yielded to ${pluginName}.` : `Updated setting for ${pluginName}.`);
              this._renderStage({ preserveScroll: true });
            },
            evtOpts
          );
        }

        acts.createSpan({
          cls: `at-set-compat-pill is-${normStatus}`,
          text: statusLabels[normStatus] || "Compatible",
        });
      }
    }

    // Updates, What's New & Safe OTA Check Card
    const curVer = String(this.plugin?.manifest?.version || "1.0.0");
    const verBadge = document.createElement("span");
    verBadge.className = "at-set-count-chip";
    verBadge.textContent = `v${curVer} · Community`;
    const { body: otaBody } = this._makeCard(parent, "Updates & What's New", verBadge);

    const otaRow = new Setting(otaBody)
      .setName("Release notes")
      .setDesc("View changes and find new releases on GitHub.")
      .addButton(b => b.setButtonText("What's new").onClick(() => this.plugin.openUpdatesModal()));
    this._tagSearch(otaRow.settingEl, "Vault", "updates changelog version");
    const latestCl = Array.isArray(ATELIER_CHANGELOG) && ATELIER_CHANGELOG[0];
    if (latestCl && !searchMode) {
      const clList = otaBody.createDiv({ cls: "at-set-changelog-list" });
      const entry = clList.createDiv({ cls: "at-set-changelog-entry" });
      const head = entry.createDiv({ cls: "at-set-changelog-head" });
      head.createSpan({ cls: "at-set-changelog-ver", text: `v${latestCl.version}` });
      head.createSpan({ text: latestCl.title });
      head.createSpan({ cls: "at-set-changelog-date", text: latestCl.date });
      const ul = entry.createEl("ul", { cls: "at-set-changelog-ul" });
      for (const line of latestCl.items.slice(0, 3)) ul.createEl("li", { text: line });
    }

  }

  _getPluginCoexistenceReport() {
    try {
      if (typeof this.plugin?.getPluginCoexistenceReport === "function") {
        const rep = this.plugin.getPluginCoexistenceReport();
        if (rep && typeof rep === "object") return rep;
      }
      if (typeof CORE !== "undefined" && typeof CORE.detectPluginCoexistence === "function") {
        const rawEnabled = this.app?.plugins?.enabledPlugins;
        let ids = [];
        if (rawEnabled instanceof Set) ids = Array.from(rawEnabled);
        else if (Array.isArray(rawEnabled)) ids = rawEnabled.slice();
        else if (rawEnabled && typeof rawEnabled === "object") ids = Object.keys(rawEnabled).filter((k) => rawEnabled[k]);
        const activeTheme = String(this.app?.customCss?.theme || "");
        return CORE.detectPluginCoexistence(ids, this.plugin?.settings || {}, activeTheme) || {
          detected: [],
          attentionCount: 0,
          bodyClasses: [],
          recommendations: [],
        };
      }
    } catch (_) {}
    return { detected: [], attentionCount: 0, bodyClasses: [], recommendations: [] };
  }

  // ---------------------------------------------------------------------------
  // 5. INTEGRATIONS PANE (Connected Calendars, Metadata, Homelab & AI Toolkit)
  // ---------------------------------------------------------------------------
  _openHomelabConnectorModal(existingConn = null) {
    const onSaved = () => {
      if (this._stageEl && this._stageEl.isConnected) {
        this._renderStage({ preserveScroll: true });
      }
    };
    const studioView = this.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view || null;
    if (studioView && typeof studioView.openHomelabConnectorModal === "function") {
      studioView.openHomelabConnectorModal(existingConn || null, { onSaved });
      return;
    }
    if (typeof HomelabConnectorModal === "function") {
      new HomelabConnectorModal(this.app, this.plugin, studioView, {
        connector: existingConn || null,
        onSaved,
      }).open();
      return;
    }
    new Notice("Service setup dialog is unavailable.");
  }

  _formatCalSyncAgo(ts) {
    const n = Number(ts);
    if (!Number.isFinite(n) || n <= 0) return "not synced";
    const diffSec = Math.max(0, Math.round((Date.now() - n) / 1000));
    if (diffSec < 60) return "just now";
    const diffMin = Math.round(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.round(diffMin / 60);
    if (diffHr < 48) return `${diffHr}h ago`;
    return `${Math.round(diffHr / 24)}d ago`;
  }

  _renderIntegrationsPane(parent, saveAndRefresh, evtOpts, searchMode = false) {
    const s = this.plugin.settings;
    if (!Array.isArray(s.calendarFeeds)) s.calendarFeeds = [];
    if (!s.calendarFeedCache || typeof s.calendarFeedCache !== "object") s.calendarFeedCache = {};
    const feeds = s.calendarFeeds;
    const feedCache = s.calendarFeedCache;

    // 1. Connected Calendars Card (ICS / Webcal Feeds + Two-Way CalDAV)
    const calHeadRight = document.createElement("div");
    calHeadRight.className = "at-set-cal-head-acts";
    if (!searchMode) {
      if (feeds.length > 0) {
        const badge = document.createElement("span");
        badge.className = "at-set-count-chip";
        badge.textContent = `${feeds.length} ${feeds.length === 1 ? "feed" : "feeds"}`;
        calHeadRight.appendChild(badge);

        const syncAllBtn = document.createElement("button");
        syncAllBtn.type = "button";
        syncAllBtn.className = "at-set-quiet-chip";
        syncAllBtn.disabled = Boolean(this._calSyncAllBusy);
        if (typeof setAtButtonContent === "function") {
          setAtButtonContent(syncAllBtn, "sync", this._calSyncAllBusy ? "Syncing…" : "Sync all", { size: 11.5 });
        } else {
          syncAllBtn.textContent = this._calSyncAllBusy ? "Syncing…" : "Sync all";
        }
        syncAllBtn.addEventListener(
          "click",
          async () => {
            if (this._calSyncAllBusy) return;
            this._calSyncAllBusy = true;
            this._renderStage({ preserveScroll: true });
            try {
              const res = await this.plugin.refreshCalendarFeeds?.(true);
              if (res) {
                new Notice(
                  res.errors > 0
                    ? `Synced ${res.updated} feed(s) with ${res.errors} error(s).`
                    : `Synced ${res.totalEvents} calendar event${res.totalEvents === 1 ? "" : "s"}.`
                );
              }
            } finally {
              this._calSyncAllBusy = false;
              this._renderStage({ preserveScroll: true });
            }
          },
          evtOpts
        );
        calHeadRight.appendChild(syncAllBtn);
      }
    }

    const { body: calBody } = this._makeCard(
      parent,
      "Connected Calendars",
      !searchMode && calHeadRight.childElementCount > 0 ? calHeadRight : null
    );

    const providerLabels = {
      google: "Google",
      icloud: "iCloud",
      outlook: "Outlook",
      caldav: "CalDAV",
      ics: "ICS",
    };

    if (feeds.length > 0) {
      const feedList = calBody.createDiv({ cls: "at-set-cal-feed-list" });
      this._tagSearch(feedList, "Integrations", "connected calendars subscribed ics webcal feed google icloud outlook");
      feeds.forEach((feed, idx) => {
        if (!feed || typeof feed !== "object") return;
        const entry = feedCache[feed.id] || null;
        const evCount = Array.isArray(entry?.events) ? entry.events.length : 0;
        const hasErr = Boolean(entry?.error);
        const isBusy = this._calSyncBusyId === feed.id;
        const isEnabled = feed.enabled !== false;

        const row = feedList.createDiv({
          cls: `at-set-cal-feed-row${isEnabled ? "" : " is-off"}${hasErr ? " has-error" : ""}`,
          attr: { "data-cal-feed-id": feed.id || String(idx) },
        });
        const dot = row.createSpan({ cls: "at-set-cal-feed-dot", attr: { "aria-hidden": "true" } });
        dot.style.backgroundColor = feed.color || "#d9844e";

        const info = row.createDiv({ cls: "at-set-cal-feed-info" });
        const titleLine = info.createDiv({ cls: "at-set-cal-feed-title-line" });
        titleLine.createSpan({ cls: "at-set-cal-feed-name", text: feed.name || "Calendar" });
        titleLine.createSpan({
          cls: "at-set-cal-feed-badge",
          text: providerLabels[String(feed.provider || "ics").toLowerCase()] || "ICS",
        });

        const metaText = hasErr
          ? entry.error
          : `${evCount} ${evCount === 1 ? "event" : "events"} · ${this._formatCalSyncAgo(entry?.fetchedAt)}`;
        info.createDiv({ cls: `at-set-cal-feed-meta${hasErr ? " is-error" : ""}`, text: metaText });

        const acts = row.createDiv({ cls: "at-set-cal-feed-acts" });

        const syncBtn = acts.createEl("button", {
          cls: "at-set-cal-icon-btn",
          attr: {
            type: "button",
            title: "Sync feed now",
            "aria-label": `Sync ${feed.name || "calendar"}`,
          },
        });
        syncBtn.disabled = isBusy;
        if (typeof mountAtIcon === "function") mountAtIcon(syncBtn, "sync", { size: 12 });
        else syncBtn.setText("↻");
        syncBtn.addEventListener(
          "click",
          async () => {
            if (this._calSyncBusyId) return;
            this._calSyncBusyId = feed.id;
            this._renderStage({ preserveScroll: true });
            try {
              const res = await this.plugin.fetchCalendarFeed?.(feed);
              if (res?.ok) {
                s.calendarFeedCache[feed.id] = { fetchedAt: res.fetchedAt, error: "", events: res.events };
                new Notice(`${feed.name || "Calendar"}: ${res.events.length} events synced.`);
              } else {
                const prevEvents = Array.isArray(s.calendarFeedCache[feed.id]?.events) ? s.calendarFeedCache[feed.id].events : [];
                s.calendarFeedCache[feed.id] = {
                  fetchedAt: res?.fetchedAt || Date.now(),
                  error: res?.error || "Sync failed",
                  events: prevEvents,
                };
                new Notice(`Sync failed: ${res?.error || "Could not fetch feed"}`);
              }
              await saveAndRefresh();
            } finally {
              this._calSyncBusyId = "";
              this._renderStage({ preserveScroll: true });
            }
          },
          evtOpts
        );

        const tog = acts.createEl("button", {
          cls: `checkbox-container at-set-space-toggle${isEnabled ? " is-enabled" : ""}`,
          attr: {
            type: "button",
            role: "switch",
            "aria-checked": String(isEnabled),
            "aria-label": `Toggle ${feed.name || "calendar"} feed`,
            title: isEnabled ? "Pause feed" : "Enable feed",
          },
        });
        tog.addEventListener(
          "click",
          async () => {
            feed.enabled = !isEnabled;
            await saveAndRefresh();
            this._renderStage({ preserveScroll: true });
          },
          evtOpts
        );

        const rmBtn = acts.createEl("button", {
          cls: "at-set-cal-icon-btn is-danger",
          attr: {
            type: "button",
            title: "Remove feed",
            "aria-label": `Remove ${feed.name || "calendar"}`,
          },
        });
        if (typeof mountAtIcon === "function") mountAtIcon(rmBtn, "close", { size: 11.5 });
        else rmBtn.setText("×");
        rmBtn.addEventListener(
          "click",
          async () => {
            const removedName = feed.name || "Calendar";
            s.calendarFeeds = s.calendarFeeds.filter((f) => f && f.id !== feed.id);
            if (s.calendarFeedCache && feed.id) delete s.calendarFeedCache[feed.id];
            await saveAndRefresh();
            new Notice(`Removed ${removedName}.`);
            this._renderStage({ preserveScroll: true });
          },
          evtOpts
        );
      });
    }

    // 3-Provider Quick-Add (Google Calendar | Apple iCloud | Outlook / CalDAV) tucked when feeds exist
    const { body: calAddBody } = this._addDisclosureGroup(calBody, {
      id: "cal-subscribe-form",
      title: "Subscribe to external calendar (.ics / webcal)",
      summary: "Google · iCloud · Outlook",
      defaultOpen: feeds.length === 0,
      searchMode,
      evtOpts,
    });
    const connectBox = calAddBody.createDiv({ cls: "at-set-cal-connect" });
    this._tagSearch(
      connectBox,
      "Integrations",
      "connect calendar subscribe ics webcal google calendar apple icloud outlook caldav test feed"
    );

    const providerSpecs = [
      {
        id: "google",
        label: "Google Calendar",
        steps: '1. Google Calendar Settings → Integrate calendar → copy "Secret address in iCal format".  2. Paste URL below.',
        placeholder: "https://calendar.google.com/calendar/ical/.../basic.ics",
        defaultName: "Google Calendar",
      },
      {
        id: "icloud",
        label: "Apple iCloud",
        steps: "1. iCloud Calendar → Share icon next to calendar → turn on Public Calendar & copy link.  2. Paste webcal:// or https:// URL below.",
        placeholder: "webcal://p01-caldav.icloud.com/published/2/...",
        defaultName: "iCloud Calendar",
      },
      {
        id: "outlook",
        label: "Outlook / CalDAV",
        steps: "1. Outlook Web → Settings → Calendar → Shared calendars → Publish & copy ICS link.  2. Paste URL below.",
        placeholder: "https://outlook.live.com/owa/calendar/.../calendar.ics",
        defaultName: "Outlook Calendar",
      },
    ];
    const activeProv = providerSpecs.find((p) => p.id === this._calAddProvider) || providerSpecs[0];

    const provHead = connectBox.createDiv({ cls: "at-set-cal-connect-head" });
    const provLead = provHead.createDiv({ cls: "at-set-cal-connect-title" });
    if (typeof mountAtIcon === "function") mountAtIcon(provLead, "link-2", { size: 12.5, accent: true });
    provLead.createSpan({ text: "Subscribe to Calendar (.ics / webcal)" });

    const provSeg = provHead.createDiv({
      cls: "at-set-seg at-set-cal-prov-seg",
      attr: { role: "group", "aria-label": "Calendar provider" },
    });
    const provBtns = [];
    const stepsEl = connectBox.createDiv({ cls: "at-set-cal-steps", text: activeProv.steps });

    const formRow = connectBox.createDiv({ cls: "at-set-cal-form" });
    const urlInp = formRow.createEl("input", {
      cls: "at-set-cal-url-inp",
      type: "url",
      placeholder: activeProv.placeholder,
      value: this._calAddUrl || "",
      attr: { "aria-label": "Calendar ICS or webcal URL", spellcheck: "false" },
    });
    urlInp.addEventListener(
      "input",
      () => {
        this._calAddUrl = urlInp.value;
      },
      evtOpts
    );

    const nameInp = formRow.createEl("input", {
      cls: "at-set-cal-name-inp",
      type: "text",
      placeholder: activeProv.defaultName,
      value: this._calAddName || "",
      attr: { "aria-label": "Calendar label" },
    });
    nameInp.addEventListener(
      "input",
      () => {
        this._calAddName = nameInp.value;
      },
      evtOpts
    );

    const formFoot = connectBox.createDiv({ cls: "at-set-cal-form-foot" });
    const colorWrap = formFoot.createDiv({
      cls: "at-set-cal-colors",
      attr: { role: "group", "aria-label": "Calendar color" },
    });
    const calSwatches = ["#d9844e", "#6b96d6", "#6fa68a", "#b382c8", "#d15b6b"];
    const colorBtns = [];
    for (const hex of calSwatches) {
      const on = (this._calAddColor || "#d9844e").toLowerCase() === hex;
      const cb = colorWrap.createEl("button", {
        cls: `at-set-cal-color-dot${on ? " is-active" : ""}`,
        attr: {
          type: "button",
          "aria-label": `Calendar color ${hex}`,
          "aria-pressed": String(on),
          title: hex,
        },
      });
      cb.style.backgroundColor = hex;
      cb.addEventListener(
        "click",
        () => {
          this._calAddColor = hex;
          for (const other of colorBtns) {
            const active = other === cb;
            other.classList.toggle("is-active", active);
            other.setAttribute("aria-pressed", String(active));
          }
        },
        evtOpts
      );
      colorBtns.push(cb);
    }

    const connectBtn = formFoot.createEl("button", {
      cls: "at-set-cal-connect-btn",
      text: "Test & Connect",
      attr: { type: "button", "data-cal-test-connect": "1" },
    });

    const statusEl = connectBox.createDiv({
      cls: `at-set-cal-status${this._calAddStatus ? ` is-${this._calAddStatus.kind}` : " is-empty"}`,
      text: this._calAddStatus?.text || "",
    });

    for (const spec of providerSpecs) {
      const on = spec.id === activeProv.id;
      const pb = provSeg.createEl("button", {
        cls: `at-set-seg-btn${on ? " is-active" : ""}`,
        text: spec.label,
        attr: { type: "button", "aria-pressed": String(on), "data-cal-provider": spec.id },
      });
      pb.addEventListener(
        "click",
        () => {
          this._calAddProvider = spec.id;
          for (const other of provBtns) {
            const active = other === pb;
            other.classList.toggle("is-active", active);
            other.setAttribute("aria-pressed", String(active));
          }
          stepsEl.setText(spec.steps);
          urlInp.placeholder = spec.placeholder;
          nameInp.placeholder = spec.defaultName;
        },
        evtOpts
      );
      provBtns.push(pb);
    }

    connectBtn.addEventListener(
      "click",
      async () => {
        const rawUrl = String(urlInp.value || "").trim();
        const curProv = providerSpecs.find((p) => p.id === this._calAddProvider) || providerSpecs[0];
        if (!rawUrl) {
          this._calAddStatus = { kind: "err", text: "Paste an .ics or webcal:// URL first." };
          statusEl.className = "at-set-cal-status is-err";
          statusEl.setText(this._calAddStatus.text);
          urlInp.focus();
          return;
        }
        connectBtn.disabled = true;
        connectBtn.setText("Testing…");
        statusEl.className = "at-set-cal-status is-busy";
        statusEl.setText("Fetching calendar feed…");

        try {
          const norm =
            typeof CORE !== "undefined" && typeof CORE.normalizeCalendarFeedUrl === "function"
              ? CORE.normalizeCalendarFeedUrl(rawUrl)
              : this.plugin._normalizeCalendarFeedUrlSafe?.(rawUrl) || { ok: true, url: rawUrl, provider: curProv.id };
          if (!norm.ok) {
            this._calAddStatus = { kind: "err", text: norm.error || "Invalid calendar URL." };
            statusEl.className = "at-set-cal-status is-err";
            statusEl.setText(this._calAddStatus.text);
            return;
          }
          const detectedProv = norm.provider && norm.provider !== "ics" ? norm.provider : curProv.id;
          const cleanName = String(nameInp.value || "").trim() || curProv.defaultName;
          const feedId = `cal-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
          const newFeed = {
            id: feedId,
            name: cleanName,
            url: norm.url,
            color: this._calAddColor || "#d9844e",
            provider: detectedProv,
            enabled: true,
          };
          const res = await this.plugin.fetchCalendarFeed?.(newFeed);
          if (!res || !res.ok) {
            this._calAddStatus = { kind: "err", text: res?.error || "Could not connect calendar feed." };
            statusEl.className = "at-set-cal-status is-err";
            statusEl.setText(this._calAddStatus.text);
            return;
          }
          s.calendarFeeds.push(newFeed);
          s.calendarFeedCache[feedId] = {
            fetchedAt: res.fetchedAt,
            error: "",
            events: res.events,
          };
          s.calendarGuideDismissed = true;
          this._calAddUrl = "";
          this._calAddName = "";
          this._calAddStatus = {
            kind: "ok",
            text: `Connected "${cleanName}" (${res.events.length} ${res.events.length === 1 ? "event" : "events"}).`,
          };
          await saveAndRefresh();
          new Notice(this._calAddStatus.text);
          this._renderStage({ preserveScroll: true });
        } finally {
          if (connectBtn.isConnected) {
            connectBtn.disabled = false;
            connectBtn.setText("Test & Connect");
          }
        }
      },
      evtOpts
    );

    // Two-Way CalDAV (Nextcloud) cleanly tucked below Subscribed Feeds
    const ncOn = s.enableNextcloudCalendar !== false;
    const curRemMin = Number.isFinite(Number(s.calendarReminderMinutes)) ? Number(s.calendarReminderMinutes) : 15;
    const { body: calDavBody } = this._addDisclosureGroup(calBody, {
      id: "cal-caldav-opts",
      title: "Two-way CalDAV & event reminders",
      summary: `${ncOn ? "Nextcloud on" : "Off"} · ${curRemMin > 0 ? `${curRemMin}m` : "No alert"}`,
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    const ncRow = new Setting(calDavBody)
      .setName("Nextcloud Calendar")
      .setDesc("Two-way events & reminders")
      .addToggle((t) =>
        t.setValue(ncOn).onChange(async (v) => {
          s.enableNextcloudCalendar = v;
          await this.plugin.syncEnvKey?.("NEXTCLOUD_EVENTS_ONLY", "1");
          await saveAndRefresh();
          if (!searchMode) this._renderStage({ preserveScroll: true });
        })
      );
    this._tagSearch(ncRow.settingEl, "Integrations", "nextcloud calendar two-way events reminders caldav");

    if (searchMode || ncOn) {
      const phoneRemRow = new Setting(calDavBody)
        .setName("Default event reminder")
        .addDropdown((d) =>
          d
            .addOption("0", "None")
            .addOption("5", "5 min before")
            .addOption("10", "10 min before")
            .addOption("15", "15 min before")
            .addOption("30", "30 min before")
            .addOption("60", "60 min before")
            .setValue(String(curRemMin))
            .onChange(async (v) => {
              const parsed = Number(v);
              s.calendarReminderMinutes = Number.isFinite(parsed) ? parsed : 15;
              await saveAndRefresh();
            })
        );
      this._tagSearch(phoneRemRow.settingEl, "Integrations", "default event phone reminder valarm alert lead time");
    }

    // 2. Email Triage Card (Standalone Space, Local Inbox Note, Save Folder & VIPs)
    const emailOn = Boolean(s.enableEmail);
    const { body: emailBody } = this._makeCard(parent, "Email Triage");

    const enableEmailRow = new Setting(emailBody)
      .setName("Enable Email Triage")
      .setDesc("Inbox digest & action queue")
      .addToggle((t) =>
        t.setValue(emailOn).onChange(async (v) => {
          s.enableEmail = v;
          await saveAndRefresh();
          if (!searchMode) this._renderStage({ preserveScroll: true });
        })
      );
    enableEmailRow.settingEl.setAttribute("data-email-enable-row", "1");
    this._tagSearch(
      enableEmailRow.settingEl,
      "Integrations",
      "email triage inbox digest mail queue action needed snooze"
    );

    if (searchMode || emailOn) {
      const { body: emailFineBody } = this._addDisclosureGroup(emailBody, {
        id: "email-triage-paths",
        title: "Inbox space, note paths & VIP rules",
        summary: s.showEmailTab ? "Standalone Space" : "Homelab view",
        defaultOpen: false,
        searchMode,
        evtOpts,
      });

      const standaloneInboxRow = new Setting(emailFineBody)
        .setName("Standalone Inbox Space")
        .setDesc("Pin Inbox as a top-level Space")
        .addToggle((t) =>
          t.setValue(Boolean(s.showEmailTab)).onChange(async (v) => {
            s.showEmailTab = v;
            if (v) s.enableEmail = true;
            await saveAndRefresh();
            if (!searchMode) this._renderStage({ preserveScroll: true });
          })
        );
      standaloneInboxRow.settingEl.classList.add("at-set-sub-row");
      standaloneInboxRow.settingEl.setAttribute("data-email-standalone-row", "1");
      this._tagSearch(
        standaloneInboxRow.settingEl,
        "Integrations",
        "email triage standalone inbox space tab"
      );

      const inboxPathRow = new Setting(emailFineBody)
        .setName("Local inbox note path")
        .addText((t) =>
          t
            .setPlaceholder("0-planning/Email-Triage.md")
            .setValue(String(s.emailInboxPath || "0-planning/Email-Triage.md"))
            .onChange((v) => {
              s.emailInboxPath = String(v || "").trim().replace(/^\/+|\/+$/g, "") || "0-planning/Email-Triage.md";
              this.debounceSetting("emailInboxPath", saveAndRefresh);
            })
        )
        .addButton((b) => {
          b.setButtonText("Create note");
          if (b.buttonEl) b.buttonEl.setAttribute("data-email-create-inbox", "1");
          b.onClick(async () => {
            if (typeof this.plugin.createLocalEmailInboxNote === "function") {
              await this.plugin.createLocalEmailInboxNote();
              return;
            }
            const targetPath = String(s.emailInboxPath || "0-planning/Email-Triage.md").trim() || "0-planning/Email-Triage.md";
            let file = this.app.vault.getAbstractFileByPath(targetPath);
            if (!file) {
              const dir = targetPath.includes("/") ? targetPath.slice(0, targetPath.lastIndexOf("/")) : "";
              if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
              file = await this.app.vault.create(
                targetPath,
                "---\ntype: email-triage\n---\n\n# Email Triage\n\n- [ ] Example follow-up — Sender <sender@example.com> #action\n"
              );
              new Notice(`Created ${targetPath}`);
            } else {
              new Notice(`${targetPath} already exists.`);
            }
            if (file) {
              this.app.setting?.close?.();
              await this.app.workspace.getLeaf("tab").openFile(file);
            }
          });
        });
      inboxPathRow.settingEl.classList.add("at-set-sub-row", "at-set-email-path-row");
      this._tagSearch(
        inboxPathRow.settingEl,
        "Integrations",
        "email triage local inbox note path markdown template create"
      );

      const saveFolderRow = new Setting(emailFineBody)
        .setName("Save note folder")
        .addText((t) =>
          t
            .setPlaceholder("0-planning/Dump")
            .setValue(String(s.emailSaveNoteFolder || "0-planning/Dump"))
            .onChange((v) => {
              s.emailSaveNoteFolder = String(v || "").trim().replace(/^\/+|\/+$/g, "") || "0-planning/Dump";
              this.debounceSetting("emailSaveNoteFolder", saveAndRefresh);
            })
        );
      saveFolderRow.settingEl.classList.add("at-set-sub-row");
      this._tagSearch(
        saveFolderRow.settingEl,
        "Integrations",
        "email triage save note folder clip inbox dump"
      );

      const vipRow = new Setting(emailFineBody)
        .setName("Action keywords / VIPs")
        .addText((t) =>
          t
            .setPlaceholder("invoice, urgent, @client.com")
            .setValue(String(s.emailVipKeywords || ""))
            .onChange((v) => {
              s.emailVipKeywords = String(v || "").trim();
              this.debounceSetting("emailVipKeywords", saveAndRefresh);
            })
        );
      vipRow.settingEl.classList.add("at-set-sub-row");
      this._tagSearch(
        vipRow.settingEl,
        "Integrations",
        "email triage action keywords vip senders priority inbox"
      );
    }

    // 3. Homelab Service Connectors Card (Live CORS-free requestUrl() Connectors)
    if (!Array.isArray(s.homelabConnectors)) s.homelabConnectors = [];
    if (!s.homelabConnectorCache || typeof s.homelabConnectorCache !== "object") s.homelabConnectorCache = {};
    const connectors = s.homelabConnectors;
    const connCache = s.homelabConnectorCache;

    const hlHeadRight = document.createElement("div");
    hlHeadRight.className = "at-set-hl-head-acts";
    if (!searchMode) {
      if (connectors.length > 0) {
        const badge = document.createElement("span");
        badge.className = "at-set-count-chip";
        badge.textContent = `${connectors.length} connected`;
        hlHeadRight.appendChild(badge);

        const refBtn = document.createElement("button");
        refBtn.type = "button";
        refBtn.className = "at-set-quiet-chip";
        refBtn.setAttribute("data-hl-refresh-all", "1");
        refBtn.disabled = Boolean(this._hlRefreshAllBusy);
        if (typeof setAtButtonContent === "function") {
          setAtButtonContent(refBtn, "sync", this._hlRefreshAllBusy ? "Refreshing…" : "Refresh all", { size: 11.5 });
        } else {
          refBtn.textContent = this._hlRefreshAllBusy ? "Refreshing…" : "Refresh all";
        }
        refBtn.addEventListener(
          "click",
          async () => {
            if (this._hlRefreshAllBusy) return;
            this._hlRefreshAllBusy = true;
            this._renderStage({ preserveScroll: true });
            try {
              await this.plugin.refreshHomelabConnectors?.(true);
              new Notice(`Refreshed ${connectors.length} connected service${connectors.length === 1 ? "" : "s"}.`);
            } finally {
              this._hlRefreshAllBusy = false;
              this._renderStage({ preserveScroll: true });
            }
          },
          evtOpts
        );
        hlHeadRight.appendChild(refBtn);
      }

      const addConnBtn = document.createElement("button");
      addConnBtn.type = "button";
      addConnBtn.className = "at-set-hl-add-btn";
      addConnBtn.setAttribute("data-hl-add-connector", "1");
      if (typeof setAtButtonContent === "function") {
        setAtButtonContent(addConnBtn, "plus", "Add Service", { size: 11.5 });
      } else {
        addConnBtn.textContent = "+ Add Service";
      }
      addConnBtn.addEventListener("click", () => this._openHomelabConnectorModal(null), evtOpts);
      hlHeadRight.appendChild(addConnBtn);
    }

    const { body: hlConnBody } = this._makeCard(
      parent,
      "Connected Homelab Services",
      !searchMode ? hlHeadRight : null
    );

    const hlSearchWrap = hlConnBody.createDiv({ cls: "at-set-hl-wrap" });
    this._tagSearch(
      hlSearchWrap,
      "Integrations",
      "connectors homelab service connectors uptime kuma beszel netdata proxmox portainer truenas syncthing pihole adguard tailscale jellyfin plex immich audiobookshelf homeassistant sonarr radarr qbittorrent http ping"
    );

    if (searchMode) {
      const searchHead = hlSearchWrap.createDiv({ cls: "at-set-hl-search-bar" });
      searchHead.createSpan({ cls: "at-set-palette-lbl", text: "Connected Homelab Services" });
      const sAddBtn = searchHead.createEl("button", {
        cls: "at-set-hl-add-btn",
        text: "+ Add Service",
        attr: { type: "button", "data-hl-add-connector": "1" },
      });
      sAddBtn.addEventListener("click", () => this._openHomelabConnectorModal(null), evtOpts);
    }

    if (connectors.length === 0) {
      const emptyEl = hlSearchWrap.createDiv({ cls: "at-set-hl-empty" });
      emptyEl.createSpan({
        cls: "at-set-hl-empty-txt",
        text: "Uptime Kuma, Jellyfin, Immich, Proxmox, AdGuard, Pi-hole & 13 more",
      });
      const emptyAdd = emptyEl.createEl("button", {
        cls: "at-set-inline-link",
        text: "+ Add Service",
        attr: { type: "button" },
      });
      emptyAdd.addEventListener("click", () => this._openHomelabConnectorModal(null), evtOpts);
    } else {
      const connList = hlSearchWrap.createDiv({ cls: "at-set-hl-conn-list" });
      for (const conn of connectors) {
        if (!conn || typeof conn !== "object") continue;
        const def =
          typeof CORE !== "undefined" && typeof CORE.getHomelabConnectorDef === "function"
            ? CORE.getHomelabConnectorDef(conn.type)
            : null;
        const entry = connCache[conn.id] || null;
        const status = String(entry?.status || "idle").toLowerCase();
        const isEnabled = conn.enabled !== false;

        const row = connList.createDiv({
          cls: `at-set-hl-conn-row${isEnabled ? "" : " is-off"}${status === "down" || status === "error" ? " is-down" : ""}`,
          attr: {
            "data-hl-conn-id": conn.id || "",
            "data-hl-conn-type": conn.type || "",
            "data-hl-status": status,
          },
        });

        row.createSpan({
          cls: `at-set-hl-dot is-${status}`,
          attr: { "aria-hidden": "true", title: `Status: ${status}` },
        });

        const info = row.createDiv({ cls: "at-set-hl-conn-info" });
        const titleLine = info.createDiv({ cls: "at-set-hl-conn-title-line" });
        titleLine.createSpan({ cls: "at-set-hl-conn-name", text: conn.name || def?.name || conn.type || "Service" });
        titleLine.createSpan({ cls: "at-set-cal-feed-badge", text: def?.name || conn.type || "HTTP" });
        if (Number.isFinite(Number(entry?.latencyMs)) && Number(entry.latencyMs) >= 0) {
          titleLine.createSpan({ cls: "at-set-hl-latency", text: `${Math.round(Number(entry.latencyMs))}ms` });
        }

        let previewTxt = "";
        if (entry?.error) {
          previewTxt =
            typeof CORE !== "undefined" && typeof CORE.scrubConnectorSecrets === "function"
              ? CORE.scrubConnectorSecrets(entry.error, conn)
              : String(entry.error);
        } else if (Array.isArray(entry?.stats) && entry.stats.length > 0) {
          previewTxt = entry.stats
            .slice(0, 3)
            .map((st) => (st?.label ? `${st.label}: ${st.value}` : String(st?.value ?? "")))
            .filter(Boolean)
            .join(" · ");
        } else {
          try {
            previewTxt = new URL(conn.url).host;
          } catch (_) {
            previewTxt = String(conn.url || "");
          }
        }
        info.createDiv({
          cls: `at-set-hl-conn-meta${entry?.error ? " is-error" : ""}`,
          text: previewTxt,
        });

        const acts = row.createDiv({ cls: "at-set-hl-conn-acts" });

        const editBtn = acts.createEl("button", {
          cls: "at-set-quiet-chip",
          text: "Edit",
          attr: { type: "button", "data-hl-conn-edit": conn.id || "" },
        });
        editBtn.addEventListener("click", () => this._openHomelabConnectorModal(conn), evtOpts);

        const tog = acts.createEl("button", {
          cls: `checkbox-container at-set-space-toggle${isEnabled ? " is-enabled" : ""}`,
          attr: {
            type: "button",
            role: "switch",
            "aria-checked": String(isEnabled),
            "aria-label": `Toggle ${conn.name || "service"}`,
            title: isEnabled ? "Disable service" : "Enable service",
          },
        });
        tog.addEventListener(
          "click",
          async () => {
            conn.enabled = !isEnabled;
            await saveAndRefresh();
            this._renderStage({ preserveScroll: true });
          },
          evtOpts
        );

        const rmBtn = acts.createEl("button", {
          cls: "at-set-cal-icon-btn is-danger",
          attr: {
            type: "button",
            title: "Remove service",
            "aria-label": `Remove ${conn.name || "service"}`,
            "data-hl-conn-remove": conn.id || "",
          },
        });
        if (typeof mountAtIcon === "function") mountAtIcon(rmBtn, "close", { size: 11.5 });
        else rmBtn.setText("×");
        rmBtn.addEventListener(
          "click",
          async () => {
            const label = conn.name || def?.name || "Service";
            s.homelabConnectors = s.homelabConnectors.filter((c) => c && c.id !== conn.id);
            if (s.homelabConnectorCache && conn.id) delete s.homelabConnectorCache[conn.id];
            await saveAndRefresh();
            new Notice(`Removed ${label}.`);
            this._renderStage({ preserveScroll: true });
          },
          evtOpts
        );
      }
    }

    const curPoll = Number.isFinite(Number(s.homelabPollIntervalMin)) ? Number(s.homelabPollIntervalMin) : 5;
    this._addSegmentedSetting(hlConnBody, {
      name: "Refresh interval",
      options: [
        { value: "2", label: "2m" },
        { value: "5", label: "5m" },
        { value: "15", label: "15m" },
        { value: "0", label: "Manual" },
      ],
      value: String(curPoll),
      category: "Integrations",
      keywords: "homelab services connectors poll refresh interval minutes manual",
      evtOpts,
      onSelect: async (v) => {
        const parsed = Number(v);
        s.homelabPollIntervalMin = Number.isFinite(parsed) ? parsed : 5;
        await saveAndRefresh();
      },
    });

    // 4. Book Metadata & Self-Hosted Apps Card
    const { body: metaBody } = this._makeCard(parent, "Book Metadata & Self-Hosted");

    const metaOn = s.libraryOnlineMetadata !== false;
    const bookMetaRow = new Setting(metaBody)
      .setName("Online book metadata")
      .addToggle((t) =>
        t.setValue(metaOn).onChange(async (v) => {
          s.libraryOnlineMetadata = v;
          await saveAndRefresh();
          if (!searchMode) this._renderStage({ preserveScroll: true });
        })
      );
    this._tagSearch(bookMetaRow.settingEl, "Integrations", "online book metadata open library apple wikipedia");

    const { body: homeBody } = this._addDisclosureGroup(metaBody, {
      id: "self-hosted-legacy",
      title: "Google Books key & self-hosted URLs",
      summary: "API key · Store · Pi-hole · HA · Syncthing",
      defaultOpen: false,
      searchMode,
      evtOpts,
    });

    if (searchMode || metaOn) {
      const gbRow = new Setting(homeBody)
        .setName("Google Books API key")
        .addText((t) => {
          t.setPlaceholder("AIza… (optional)")
            .setValue(s.googleBooksApiKey || "")
            .onChange((v) => {
              s.googleBooksApiKey = String(v || "").trim();
              this.debounceSetting("googleBooksApiKey", saveAndRefresh);
            });
          if (t.inputEl) t.inputEl.type = "password";
        });
      this._tagSearch(gbRow.settingEl, "Integrations", "google books api key optional");
    }

    const addServiceToggle = (name, flag, urlKey, urlLabel, urlPh, envKey, kw) => {
      const enabled = Boolean(s[flag]);
      const row = new Setting(homeBody).setName(name).addToggle((t) =>
        t.setValue(enabled).onChange(async (v) => {
          s[flag] = v;
          await saveAndRefresh();
          if (!searchMode) this._renderStage({ preserveScroll: true });
        })
      );
      this._tagSearch(row.settingEl, "Integrations", kw);

      if (urlKey && (searchMode || enabled)) {
        const uRow = new Setting(homeBody)
          .setName(urlLabel)
          .addText((t) =>
            t
              .setPlaceholder(urlPh)
              .setValue(s[urlKey] || "")
              .onChange((v) => {
                s[urlKey] = v.trim();
                this.debounceSetting(`env-${urlKey}`, async () => {
                  if (envKey) await this.plugin.syncEnvKey?.(envKey, s[urlKey]);
                  await saveAndRefresh();
                });
              })
          );
        uRow.settingEl.classList.add("at-set-sub-row");
        this._tagSearch(uRow.settingEl, "Integrations", `${kw} url endpoint`);
      }
    };

    const vitalsSet = new Setting(homeBody)
      .setName("Server Vitals strip")
      .setDesc("Netdata, Scrutiny & Speedtest")
      .addToggle((t) =>
        t.setValue(s.showHomelabVitals !== false).onChange(async (v) => {
          s.showHomelabVitals = v;
          await saveAndRefresh();
        })
      );
    this._tagSearch(vitalsSet.settingEl, "Integrations", "server vitals netdata scrutiny smart speedtest homelab");

    addServiceToggle("Native Storefront", "enableStore", "storeUrl", "Storefront URL", "https://shop.example.com", "STORE_URL", "store storefront shop");
    addServiceToggle("Show Pi-hole view", "showPiholeView", "piholeUrl", "Pi-hole URL", "https://pihole.example.com", "PIHOLE_URL", "pihole pi-hole dns adblock homelab");
    addServiceToggle("Home Assistant", "enableHomeAssistant", "homeAssistantUrl", "Home Assistant URL", "https://homeassistant.example.com", "HA_URL", "home assistant smart home weather lights sensors");
    addServiceToggle("Audiobookshelf", "enableAudiobookshelf", "audiobookshelfUrl", "Audiobookshelf URL", "https://audiobooks.example.com", "ABS_URL", "audiobookshelf listening now audiobooks");
    addServiceToggle("Docker Server Apps", "showDockerApps", null, null, null, null, "docker server apps container launcher homelab");

    if (searchMode || s.showServerTab || s.syncthingUrl || (!IS_PUBLIC_RELEASE && s.homelabSshTarget)) {
      const stRow = new Setting(homeBody)
        .setName("Syncthing URL")
        .addText((t) =>
          t
            .setPlaceholder("http://homelab:8384")
            .setValue(s.syncthingUrl || "")
            .onChange((v) => {
              s.syncthingUrl = v.trim();
              this.debounceSetting("env-syncthingUrl", saveAndRefresh);
            })
        );
      this._tagSearch(stRow.settingEl, "Integrations", "syncthing url homelab sync");

      

    }

    // Quiet Collapsible Standalone Drawer: Advanced & AI Toolkit
    const { body: advBody } = this._addDisclosureGroup(parent, {
      id: "integrations-advanced-ai",
      title: "Advanced & AI Toolkit",
      summary: IS_PUBLIC_RELEASE ? "Community Edition" : "Prompts & customization",
      defaultOpen: Boolean(this._showAdvancedDrawer),
      searchMode,
      evtOpts,
      extraCls: "at-set-disclosure-standalone",
      triggerAttr: { "data-at-advanced-toggle": "1" },
    });
    {

      // Customize with AI / Community Edition Card
      if (IS_PUBLIC_RELEASE) {
        const hubCard = advBody.createDiv({ cls: "at-ai-guide-card" });
        this._tagSearch(hubCard, "Advanced & AI Toolkit", "atelier community edition plain text markdown");
        hubCard.createDiv({ cls: "at-ai-guide-kicker", text: "ATELIER COMMUNITY EDITION" });
        hubCard.createEl("h4", { cls: "at-ai-guide-title", text: "Updates & Plain-Text Ownership" });
        hubCard.createEl("p", {
          cls: "at-ai-guide-desc",
          text: "Updates are available on GitHub. Your notes, tasks, jots, and bookmarks stay standard Markdown.",
        });
      }
      

    }
  }
}
