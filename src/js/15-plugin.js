/**
 * ============================================================================
 * THE ATELIER — Core Plugin Lifecycle, Settings, Chrome & Workspace Hooks
 * File: src/js/15-plugin.js
 * ============================================================================
 *
 * Responsibility:
 *   Defines `class AtelierHomePlugin extends Plugin` and owns Obsidian plugin
 *   registration, lifecycle (`onload` / `onunload`), settings persistence,
 *   mutation/frontmatter write queues, Palette & Look Studio appearance tokens,
 *   global workspace chrome, URI protocol handlers (`atelier-bookmark`),
 *   Note <-> Canvas companion split-leaf synchronization, and the streamlined
 *   Note Properties bar.
 *
 * Concatenation Order (via build.mjs):
 *   15-plugin.js (base class + exports)
 *     -> 15b-living-notes.js              (Living Notes v2 prototype wrappers)
 *     -> 15c-plugin-sync-integrations.js  (Calendar ICS, Homelab, Email, Book APIs)
 *     -> 15d-plugin-note-craft-export.js  (Coexistence, CM6 cloaking, Exporters, Micro-blocks)
 *     -> 15e-plugin-focus-tasks-vault.js  (Focus timer, Reminders, Vault mutations, Covers)
 *     -> 16-experience-layer.js           (Studio view experience layer)
 *
 * Section Map:
 *   1. Constructor, DOM Event Lifecycle & Write/Mutation Queues
 *   2. Settings, Onboarding, Palette Appearance & Global Chrome
 *   3. Plugin Lifecycle (onload / onunload), Views & URI Protocol Handlers
 *   4. Workspace Leaf Hooks, Pre-15b Extension Entry Points & Note-Canvas Companion
 *   5. Streamlined Note Properties Bar & Frontmatter Hygiene
 *
 * Public & Key Methods:
 *   onload, onunload, loadSettings, saveSettings, dispatchMutation,
 *   applyAtelierAppearance, applyGlobalChrome, updateStatusBar,
 *   activateStudioView, refreshOpenViews, handleAtelierBookmarkProtocol,
 *   tagNoteContainer, syncAtelierLeaf, syncAtelierNoteLeaf, syncAtelierCanvasLeaf,
 *   linkNoteAndCanvas, openPairSideBySide, renderNotePropertiesBar
 *
 * Dependencies:
 *   - Obsidian API (`Plugin`, `Notice`, `TFile`, `MarkdownView`, `ItemView`)
 *   - Upstream Atelier cores (`01-constants.js` .. `14-settings.js`: `CORE`,
 *     `EPUB_CORE`, `DEFAULT_SETTINGS`, `STUDIO_VIEW_TYPE`, `READER_VIEW_TYPE`,
 *     `AtelierStudioView`, `AtelierReaderView`, `AtelierSettingTab`, modals)
 *   - Prototype extensions in `15b` / `15c` / `15d` / `15e` (pre-15b delegation stubs
 *     for `renderNoteCoverBanner` and `renderAtelierNoteBlock` preserve 15b wrappers)
 * ============================================================================
 */

class AtelierHomePlugin extends Plugin {
  // ==========================================================================
  // 1. CONSTRUCTOR, DOM EVENT LIFECYCLE & WRITE/MUTATION QUEUES
  // ==========================================================================

  constructor(app, manifest) {
    super(app, manifest);
    this.settings = Object.assign({}, DEFAULT_SETTINGS);
    this.focusTotalMinutes = 25;
    this.focusTotalSeconds = 25 * 60;
    this.focusSecondsLeft = 25 * 60;
    this.focusRunning = false;
    this.focusEndsAt = 0;
    this.focusLabel = "";
    this.focusTask = null;
    this.focusView = null;
    this.focusInterval = null;
    this.activeTimerTextEl = null;
    this.activeTimerBtnEl = null;
    this.statusBarEl = null;
    this._fmOverrides = new Map();
    this._selfWritePaths = new Map();
    this._readingStateQueue = Promise.resolve();
    this._fmSyncQueue = Promise.resolve();
    this._readingSyncTimer = null;
    this._vaultRefreshTimer = null;
    this._queuedVaultPaths = new Set();
    this._settingsSaveQueue = Promise.resolve();
    this._lastChromeSig = "";
    this._lastSecretSig = "";
    this._lastMutationAt = 0;
    this._viewRenderInFlight = new WeakMap();
    this._viewPendingRender = new WeakMap();
    this._reminderInterval = null;
    this._notifiedReminders = new Set();
    this._reminderOverlay = null;
    this._snoozeTimers = new Map();
    this._snoozedReminders = new Map();
    this._lastUserTypeAt = 0;
    this._reminderCheckBusy = false;
    this._recentPaletteIds = [];
    this._dismissedLegacyPaths = new Set();
    this._leafSyncSeq = new WeakMap();
    this._canvasLinkCache = new Map();
    this._propsExpandedMap = new Map();
    this._propsFilterMap = new Map();
    this._propsUndoSnapshots = new Map();
    this._propsObservers = new Set();
    this._propsObservedEls = new WeakMap();
    this._unloaded = false;
    this._pluginAbortCtrl = null;
    this._pluginDomCleanups = new Set();
    this._focusMiniBarAbortCtrl = null;
    this._startupTimers = [];
    this._atelierActivationBlocked = false;
    this._atelierSecurityResult = null;
    this._coexistenceBodyClasses = new Set();
    this._noteExportPopCleanup = null;
    this._lastRichViewSourcePath = "";
    this._lastCloakPref = undefined;
    this.platform = null;
    this._homelabRuntime = null;
    this._statusBarOrchestrator = null;
  }

  _bindPluginDomEvent(target, type, handler, options) {
    if (!target || typeof target.addEventListener !== "function") return () => {};
    if (!this._pluginDomCleanups) this._pluginDomCleanups = new Set();
    const signal = this._pluginAbortCtrl ? this._pluginAbortCtrl.signal : undefined;
    const bindOpts =
      signal
        ? typeof options === "boolean"
          ? { capture: options, signal }
          : Object.assign({}, options || {}, { signal })
        : options;
    if (typeof this.registerDomEvent === "function") {
      this.registerDomEvent(target, type, handler, bindOpts);
    } else {
      target.addEventListener(type, handler, bindOpts);
    }
    let removed = false;
    const cleanup = () => {
      if (removed) return;
      removed = true;
      try {
        target.removeEventListener(type, handler, options);
      } catch (_) {}
      this._pluginDomCleanups.delete(cleanup);
    };
    this._pluginDomCleanups.add(cleanup);
    return cleanup;
  }

  _runPluginDomCleanups() {
    if (!this._pluginDomCleanups || this._pluginDomCleanups.size === 0) return;
    const fns = Array.from(this._pluginDomCleanups);
    this._pluginDomCleanups.clear();
    for (const fn of fns) {
      try {
        fn();
      } catch (_) {}
    }
  }

  recordPaletteRecent(id) {
    if (!id) return;
    this._recentPaletteIds = [id, ...this._recentPaletteIds.filter((x) => x !== id)].slice(0, 6);
  }

  openShortcutsModal(context = "global") {
    new AtelierShortcutsModal(this.app, this, context).open();
  }

  openUpdatesModal(initialState = null) {
    if (typeof AtelierUpdatesModal === "function") {
      new AtelierUpdatesModal(this.app, this, initialState).open();
    }
  }

  _compareSemver(a, b) {
    const pa = String(a || "0.0.0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    const pb = String(b || "0.0.0").replace(/^v/i, "").split(".").map((n) => parseInt(n, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) > (pb[i] || 0)) return 1;
      if ((pa[i] || 0) < (pb[i] || 0)) return -1;
    }
    return 0;
  }

  recordSelfWrite(filePath) {
    if (!filePath) return;
    const now = Date.now();
    this._selfWritePaths.set(filePath, now);
    if (this._selfWritePaths.size > 80) {
      for (const [k, ts] of this._selfWritePaths.entries()) {
        if (now - ts > 5000) this._selfWritePaths.delete(k);
      }
    }
  }

  isRecentSelfWrite(filePath, windowMs = 2500) {
    if (!filePath) return false;
    const ts = this._selfWritePaths.get(filePath);
    return Boolean(ts && Date.now() - ts < windowMs);
  }

  getFmOverride(filePath) {
    const entry = this._fmOverrides.get(filePath);
    if (!entry) return null;
    if (Date.now() - entry.at > 6000) {
      this._fmOverrides.delete(filePath);
      return null;
    }
    return entry.patch;
  }

  serializeReadingStateWrite(fn) {
    const next = this._readingStateQueue.then(fn, fn);
    this._readingStateQueue = next.catch(() => {});
    return next;
  }

  queueFrontmatterSync(filePath, mutator) {
    if (!filePath || typeof mutator !== "function") return;
    this.recordSelfWrite(filePath);
    const run = async () => {
      try {
        const f = this.app.vault.getAbstractFileByPath(filePath);
        if (!f || !this.app.fileManager?.processFrontMatter) return;
        this.recordSelfWrite(filePath);
        await this.app.fileManager.processFrontMatter(f, mutator);
        this.recordSelfWrite(filePath);
      } catch (_) {}
    };
    this._fmSyncQueue = (this._fmSyncQueue || Promise.resolve()).then(run, run);
  }

  queueReadingStateSync() {
    if (this._readingSyncTimer) clearTimeout(this._readingSyncTimer);
    this._readingSyncTimer = setTimeout(() => {
      this._readingSyncTimer = null;
      this.refreshOpenViews(true, false, [READING_STATE_PATH]);
    }, 350);
  }

  _scheduleViewRender(view, opts = {}) {
    if (!view || typeof view.render !== "function") return Promise.resolve();
    if (!this._viewRenderInFlight) this._viewRenderInFlight = new WeakMap();
    if (!this._viewPendingRender) this._viewPendingRender = new WeakMap();

    const nextOpts = {
      preserveScroll: opts.preserveScroll !== false,
      force: Boolean(opts.force),
    };
    if (opts.pulseKey) view._pulseKey = opts.pulseKey;

    const inFlight = this._viewRenderInFlight.get(view);
    if (inFlight) {
      const prevPending = this._viewPendingRender.get(view);
      this._viewPendingRender.set(view, {
        preserveScroll: prevPending ? Boolean(prevPending.preserveScroll && nextOpts.preserveScroll) : nextOpts.preserveScroll,
        force: Boolean(prevPending?.force || nextOpts.force),
        pulseKey: opts.pulseKey || prevPending?.pulseKey || "",
      });
      return inFlight;
    }

    const runLoop = async (initialOpts) => {
      let current = initialOpts;
      while (current) {
        if (this._unloaded || !view.contentEl?.isConnected) break;
        if (current.pulseKey) view._pulseKey = current.pulseKey;
        try {
          await view.render({ preserveScroll: current.preserveScroll, force: current.force });
        } catch (_) {}
        const queued = this._viewPendingRender.get(view);
        if (queued) {
          this._viewPendingRender.delete(view);
          current = queued;
        } else {
          current = null;
        }
      }
    };

    const p = runLoop(nextOpts).finally(() => {
      if (this._viewRenderInFlight.get(view) === p) {
        this._viewRenderInFlight.delete(view);
      }
      const leftover = this._viewPendingRender.get(view);
      if (leftover && !this._unloaded && view.contentEl?.isConnected) {
        this._viewPendingRender.delete(view);
        this._scheduleViewRender(view, leftover);
      }
    });
    this._viewRenderInFlight.set(view, p);
    return p;
  }

  async dispatchMutation({
    paths = [],
    originView = null,
    force = false,
    clearFileCaches = false,
    settingsOnly = false,
    pulseKey = "",
    fmPatches = null,
    refreshReaders = false,
    bookUpdate = null,
  } = {}) {
    const now = Date.now();
    this._lastMutationAt = now;
    const cleanPaths = Array.isArray(paths) ? paths.filter(Boolean) : [];
    for (const p of cleanPaths) {
      this.recordSelfWrite(p);
      this._queuedVaultPaths?.delete(p);
    }
    if (this._queuedVaultPaths && this._queuedVaultPaths.size === 0 && this._vaultRefreshTimer) {
      clearTimeout(this._vaultRefreshTimer);
      this._vaultRefreshTimer = null;
    }
    if (fmPatches && typeof fmPatches === "object") {
      for (const [p, patch] of Object.entries(fmPatches)) {
        if (!p || !patch) continue;
        const prev = this._fmOverrides.get(p)?.patch || {};
        this._fmOverrides.set(p, { patch: Object.assign({}, prev, patch), at: now });
        this.recordSelfWrite(p);
        this._queuedVaultPaths?.delete(p);
      }
    }

    const wipeFileCaches = Boolean(clearFileCaches || force);
    const renders = [];
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)) {
      const view = leaf.view;
      if (!view || typeof view.render !== "function") continue;
      if (wipeFileCaches) {
        view.invalidateCache(false, "", true);
      } else if (cleanPaths.length > 0) {
        for (const p of cleanPaths) view.invalidateCache(true, p, false);
      } else if (!settingsOnly) {
        view.invalidateCache(true, "", false);
      }
      renders.push(
        this._scheduleViewRender(view, {
          preserveScroll: true,
          force: wipeFileCaches,
          pulseKey,
        })
      );
    }

    if (refreshReaders && bookUpdate && bookUpdate.slug) {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_READER)) {
        const rv = leaf.view;
        if (rv && rv.bookSlug === bookUpdate.slug) {
          if (rv.bookMeta) Object.assign(rv.bookMeta, bookUpdate);
          if (rv.bookTitleEl && bookUpdate.title) rv.bookTitleEl.setText(bookUpdate.title);
        }
      }
    }

    await Promise.all(renders);
  }

  // ==========================================================================
  // 2. SETTINGS, ONBOARDING, PALETTE APPEARANCE & GLOBAL CHROME
  // ==========================================================================

  async loadSettings() {
    const rawSaved = await this.loadData();
    const hasSaved = Boolean(rawSaved && typeof rawSaved === "object" && Object.keys(rawSaved).length > 0);
    // Gracefully ignore legacy external bookmark server keys in data.json (never touches vault files)
    const sanitizedSaved = {};
    if (rawSaved && typeof rawSaved === "object") {
      for (const [k, v] of Object.entries(rawSaved)) {
        if (/^grimoire|grimoire$/i.test(k) || /enableGrimoire/i.test(k)) continue;
        sanitizedSaved[k] = v;
      }
    }
    // Preserve enabled face tracking from the previous independent switches.
    if (sanitizedSaved.cameraFaceAI) sanitizedSaved.cameraSmartGestures = true;
    delete sanitizedSaved.cameraFaceAI;
    this.settings = Object.assign({}, DEFAULT_SETTINGS, sanitizedSaved);
    if (!Array.isArray(this.settings.discoveredFeatures)) {
      this.settings.discoveredFeatures = [];
    }
    if (typeof this.settings.progressiveDiscovery !== "boolean") {
      this.settings.progressiveDiscovery = true;
    }
    if (hasSaved && rawSaved.onboardingCompleted === undefined) {
      this.settings.onboardingCompleted = true;
    }
    if (typeof CORE?.migrateStatusBarSettings === "function") {
      CORE.migrateStatusBarSettings(rawSaved, this.settings);
    } else {
      if (hasSaved && rawSaved.statusBarMode === undefined && rawSaved.autoHideStatusBar === false) {
        this.settings.statusBarMode = "obsidian";
      }
      const op = Number(this.settings.statusBarOpacity);
      this.settings.statusBarOpacity = Number.isFinite(op) ? Math.max(0.05, Math.min(1.0, op >= 5 ? op / 100 : op)) : 0.78;
    }
    if (!this.settings.focusLog || typeof this.settings.focusLog !== "object" || Array.isArray(this.settings.focusLog)) {
      this.settings.focusLog = {};
    }
    this.settings.heroCoverPool = Array.isArray(this.settings.heroCoverPool)
      ? this.settings.heroCoverPool.filter((p) => typeof p === "string" && p.trim())
      : [];
    this.settings.heroCoverTimeSlots = Object.assign(
      { morning: "", afternoon: "", evening: "", night: "" },
      this.settings.heroCoverTimeSlots && typeof this.settings.heroCoverTimeSlots === "object" && !Array.isArray(this.settings.heroCoverTimeSlots)
        ? this.settings.heroCoverTimeSlots
        : {}
    );
    this.settings.heroCoverWeatherSlots = Object.assign(
      { clear: "", cloudy: "", rain: "", storm: "", snow: "" },
      this.settings.heroCoverWeatherSlots && typeof this.settings.heroCoverWeatherSlots === "object" && !Array.isArray(this.settings.heroCoverWeatherSlots)
        ? this.settings.heroCoverWeatherSlots
        : {}
    );
    this._ensureHomelabRuntime()?.hydrateCacheFromStorage?.();
    this.focusTotalMinutes = this.settings.focusMinutes || 25;
    this.focusTotalSeconds = this.focusTotalMinutes * 60;
    this.focusSecondsLeft = this.focusTotalSeconds;
    this.applyGlobalChrome();
  }

  openOnboardingModal(originView = null) {
    const view =
      originView ||
      this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view ||
      null;
    new AtelierOnboardingModal(this.app, this, view).open();
  }

  startGuidedTour(originView = null) {
    const view =
      originView ||
      this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view ||
      null;
    if (!view) {
      new Notice("Open The Atelier tab to start the guided tour.");
      return;
    }
    if (view._activeTour) view._activeTour.stop();
    const tour = new AtelierGuidedTour(view);
    view._activeTour = tour;
    tour.start();
  }

  _computeGlobalChromeSignature() {
    const s = this.settings || {};
    return JSON.stringify([
      Boolean(s.styleAllVaultNotes),
      s.statusBarMode || "",
      s.autoHideStatusBar,
      s.statusBarOpacity,
      s.statusBarHoverReveal,
      s.statusBarPosition || "",
      s.accentPreset || "",
      s.customAccentHex || "",
      s.surfaceTone || "",
      s.uiRadius || "",
      s.uiDensity || "",
      s.showAgendaTab,
      s.workspaceArchetype || "",
      s.cloakMachineComments,
      s.noteTagsPlacement || "bottom-card",
      Boolean(s.enableGlobalDictation),
      Boolean(s.enableVoiceCommands),
      s.dictationLanguage || "",
      Boolean(s.dictationUseSidecar),
      Number(s.dictationSidecarPort || 8178),
      s.dictationSidecarEngine || "moonshine",
      Boolean(s.enableMouseGestures),
      s.mouseGestureButton || "right",
      Boolean(s.enableDwellClick),
      Number(s.dwellClickMs || 900),
      s.yieldToBanners,
      s.yieldToStyleSettings,
      s.yieldToEditingToolbar,
      s.spacesConfig || null,
      s.enabledSpaces || null,
      s.disabledSpaces || null,
    ]);
  }

  async saveSettings(opts = {}) {
    const run = async () => {
      const cfgDir = String(this.app?.vault?.configDir || ".obsidian").replace(/^\/+|\/+$/g, "") || ".obsidian";
      const dataPath = `${cfgDir}/plugins/atelier-home/data.json`;
      const hlRt = this._ensureHomelabRuntime();
      if (hlRt) {
        const secretSig = JSON.stringify([
          this.settings?.homelabToken || "",
          this.settings?.haToken || "",
          this.settings?.piholePassword || "",
          this.settings?.piholeToken || "",
          this.settings?.plexToken || "",
          this.settings?.storeAdminToken || "",
        ]);
        if (secretSig !== this._lastSecretSig) {
          this._lastSecretSig = secretSig;
          await hlRt.migrateSecretsToKeychain(this.settings).catch(() => {});
        }
        hlRt.persistCacheToStorage();
      }
      const payload = hlRt ? hlRt.buildSanitizedSettingsForDisk(this.settings) : this.settings;
      this.recordSelfWrite(dataPath);
      await this.saveData(payload);
      this.recordSelfWrite(dataPath);
      const nextChromeSig = this._computeGlobalChromeSignature();
      if (opts?.forceChrome || !this._lastChromeSig || nextChromeSig !== this._lastChromeSig) {
        this._lastChromeSig = nextChromeSig;
        this.applyGlobalChrome();
      }
    };
    const next = (this._settingsSaveQueue || Promise.resolve()).then(run, run);
    this._settingsSaveQueue = next.catch(() => {});
    return next;
  }

  isLightTheme() {
    return Boolean(typeof document !== "undefined" && document.body?.classList?.contains("theme-light"));
  }

  getActivePaletteTokens(isLightOverride) {
    const isLight = typeof isLightOverride === "boolean" ? isLightOverride : this.isLightTheme();
    const hex =
      typeof CORE.resolveActiveAccentHex === "function"
        ? CORE.resolveActiveAccentHex(this.settings)
        : (ACCENT_PRESETS[this.settings?.accentPreset] || ACCENT_PRESETS.copper).accent;
    if (typeof CORE.derivePaletteTokens === "function") {
      return CORE.derivePaletteTokens(hex, isLight);
    }
    return {
      hex,
      accent: hex,
      accent2: hex,
      rgb: "217, 132, 78",
      soft: isLight ? "rgba(168, 86, 34, 0.12)" : "rgba(217, 132, 78, 0.15)",
      border: isLight ? "rgba(168, 86, 34, 0.34)" : "rgba(217, 132, 78, 0.38)",
      ink: isLight ? "#9a4e1e" : "#f2b88c",
      onAccent: isLight ? "#ffffff" : "#12100e",
      glow: isLight ? "rgba(168, 86, 34, 0.26)" : "rgba(217, 132, 78, 0.42)",
    };
  }

  _getNormalizedAppearanceAttrs() {
    const s = this.settings || {};
    const surf = String(s.surfaceTone || "editorial").trim().toLowerCase();
    const rad = String(s.uiRadius || "balanced").trim().toLowerCase();
    const den = String(s.uiDensity || "comfortable").trim().toLowerCase();
    return {
      surface: ["editorial", "obsidian", "slate", "warm"].includes(surf) ? surf : "editorial",
      radius: ["sharp", "balanced", "soft"].includes(rad) ? rad : "balanced",
      density: ["compact", "comfortable", "spacious"].includes(den) ? den : "comfortable",
    };
  }

  _applyPaletteVarsToEl(el, tokens, opts = {}) {
    if (!el || !el.style || !tokens) return;
    const st = el.style;
    st.setProperty("--at-accent", tokens.accent);
    st.setProperty("--at-accent-2", tokens.accent2);
    st.setProperty("--at-accent-rgb", tokens.rgb);
    st.setProperty("--at-accent-soft", tokens.soft);
    st.setProperty("--at-accent-border", tokens.border);
    st.setProperty("--at-accent-ink", tokens.ink);
    st.setProperty("--at-accent-on", tokens.onAccent);
    st.setProperty("--at-accent-glow", tokens.glow);

    const isAtelierRoot =
      Boolean(opts.root) ||
      Boolean(
        el.classList &&
          (el.classList.contains("atelier-studio-root") ||
            el.classList.contains("atelier-reader-root") ||
            el.classList.contains("atelier-settings-root") ||
            el.classList.contains("atelier-modal"))
      );
    if (isAtelierRoot) {
      const attrs = opts.attrs || this._getNormalizedAppearanceAttrs();
      st.setProperty("--interactive-accent", tokens.accent);
      st.setProperty("--interactive-accent-hover", tokens.accent2);
      st.setProperty("--text-accent", tokens.ink);
      st.setProperty("--text-accent-hover", tokens.accent2);
      el.setAttribute?.("data-at-surface", attrs.surface);
      el.setAttribute?.("data-at-radius", attrs.radius);
      el.setAttribute?.("data-at-density", attrs.density);
    }
    if (el.classList?.contains("atelier-settings-root")) {
      st.setProperty("--at-set-accent", tokens.accent);
      st.setProperty("--at-set-accent-hover", tokens.accent2);
      st.setProperty("--at-set-accent-soft", tokens.soft);
      st.setProperty("--at-set-accent-border", tokens.border);
      st.setProperty("--at-set-accent-ink", tokens.ink);
      st.setProperty("--at-set-on-accent", tokens.onAccent);
    }
  }

  _clearPaletteVarsFromEl(el, clearAttrs = false) {
    if (!el || !el.style) return;
    const props = [
      "--at-accent",
      "--at-accent-2",
      "--at-accent-rgb",
      "--at-accent-soft",
      "--at-accent-border",
      "--at-accent-ink",
      "--at-accent-on",
      "--at-accent-glow",
      "--interactive-accent",
      "--interactive-accent-hover",
      "--text-accent",
      "--text-accent-hover",
      "--at-set-accent",
      "--at-set-accent-hover",
      "--at-set-accent-soft",
      "--at-set-accent-border",
      "--at-set-accent-ink",
      "--at-set-on-accent",
    ];
    for (const p of props) el.style.removeProperty(p);
    if (clearAttrs && typeof el.removeAttribute === "function") {
      el.removeAttribute("data-at-surface");
      el.removeAttribute("data-at-radius");
      el.removeAttribute("data-at-density");
    }
  }

  /**
   * Apply derived Palette & Look Studio tokens strictly to Atelier surfaces
   * (.atelier-studio-root, .atelier-reader-root, .atelier-settings-root, .atelier-modal
   * and Atelier dialogs/floating overlays). Zero writes to document.body or Obsidian settings chrome.
   */
  applyAtelierAppearance(targetEl = null) {
    const tokens = this.getActivePaletteTokens();
    const attrs = this._getNormalizedAppearanceAttrs();
    this._lastAppearanceLight = this.isLightTheme();
    if (targetEl) {
      this._applyPaletteVarsToEl(targetEl, tokens, { attrs });
      return tokens;
    }
    if (typeof document === "undefined") return tokens;
    const selector = [
      ".atelier-studio-root",
      ".atelier-reader-root",
      ".atelier-settings-root",
      ".atelier-modal",
      'dialog[class*="at-"]',
      ".at-focus-mini-bar",
      ".at-reminder-pill-host",
      ".at-canvas-ctx-menu",
      ".at-undo-toast",
      ".at-exp-sync-pop",
      ".at-exp-chord-hud",
      ".at-cmd-pop",
      ".at-note-craft-bar",
      ".at-note-export-pop",
    ].join(", ");
    for (const el of Array.from(document.querySelectorAll(selector))) {
      this._applyPaletteVarsToEl(el, tokens, { attrs });
    }
    return tokens;
  }

  _installAppearanceObserver() {
    if (this._appearanceObserver) {
      try {
        this._appearanceObserver.disconnect();
      } catch (_) {}
      this._appearanceObserver = null;
    }
    if (typeof document === "undefined" || !document.body || typeof MutationObserver !== "function") return;
    this._lastAppearanceLight = this.isLightTheme();
    const stampNode = (node) => {
      if (!node || node.nodeType !== 1) return;
      const rootSel = '.atelier-studio-root, .atelier-reader-root, .atelier-settings-root, .atelier-modal, dialog[class*="at-"]';
      if (typeof node.matches === "function" && node.matches(rootSel)) {
        this.applyAtelierAppearance(node);
      }
      if (typeof node.querySelectorAll === "function") {
        for (const child of Array.from(node.querySelectorAll(rootSel))) {
          this.applyAtelierAppearance(child);
        }
      }
    };
    const obs = new MutationObserver((mutations) => {
      if (this._unloaded) return;
      let themeFlipped = false;
      for (const m of mutations) {
        if (m.type === "attributes" && m.target === document.body) {
          const isLight = this.isLightTheme();
          if (isLight !== this._lastAppearanceLight) {
            this._lastAppearanceLight = isLight;
            themeFlipped = true;
          }
        } else if (m.type === "childList" && m.addedNodes && m.addedNodes.length > 0) {
          for (const node of Array.from(m.addedNodes)) {
            stampNode(node);
            if (node?.nodeType === 1 && node.classList?.contains("modal-container")) {
              if (typeof queueMicrotask === "function") {
                queueMicrotask(() => {
                  if (!this._unloaded && node.isConnected) stampNode(node);
                });
              }
            }
          }
        }
      }
      if (themeFlipped) {
        this.applyAtelierAppearance();
        if (this.app?.workspace && typeof this.syncAllMarkdownLeaves === "function") {
          this.syncAllMarkdownLeaves();
        }
      }
    });
    obs.observe(document.body, {
      attributes: true,
      attributeFilter: ["class"],
      childList: true,
      subtree: false,
    });
    this._appearanceObserver = obs;
  }

  applyGlobalChrome() {
    this._lastChromeSig = this._computeGlobalChromeSignature();
    if (typeof document !== "undefined" && document.body) {
      document.body.classList.remove("at-autohide-statusbar");
      document.body.classList.toggle("at-style-all-notes", Boolean(this.settings.styleAllVaultNotes));
      // Strict scoping: never leak accent CSS vars onto document.body
      document.body.style.removeProperty("--at-accent");
      document.body.style.removeProperty("--at-accent-soft");
    }
    this._statusBarOrchestrator?.sync(this.settings);
    if (!this._atelierActivationBlocked) {
      this.syncGlobalDictation?.();
      this.syncMouseGestures?.();
      this.syncCameraGestures?.();
      this._syncStatusBarVoice?.();
    }
    this.applyPluginCoexistence();
    this.applyAtelierAppearance();
    if (this._calendarRibbonEl) {
      const calOn =
        typeof CORE.isSpaceEnabled === "function"
          ? CORE.isSpaceEnabled(this.settings, "calendar")
          : this.settings.showAgendaTab !== false;
      this._calendarRibbonEl.style.display = calOn ? "" : "none";
    }
    const nextCloak = this.settings.cloakMachineComments !== false;
    const cloakChanged = this._lastCloakPref !== undefined && this._lastCloakPref !== nextCloak;
    this._lastCloakPref = nextCloak;
    if (this.app?.workspace && typeof this.syncAllMarkdownLeaves === "function") {
      this.syncAllMarkdownLeaves();
      if (cloakChanged && typeof this.refreshMarkdownCloaking === "function") {
        this.refreshMarkdownCloaking();
      }
    }
  }

  /** Cheap passive vault file counts for Settings → Spaces cards (zero file content reads). */
  getSpaceVaultCounts(force = false) {
    const files = this.app?.vault?.getFiles?.() || [];
    const key = `${files.length}|${this.settings.nativeBookmarksPath || ""}|${this.settings.nativeBooksPath || ""}|${this.settings.nativeJotsPath || ""}|${this.settings.nativeTasksPath || ""}`;
    if (!force && this._spaceCountsCache && this._spaceCountsCache.key === key && Date.now() - this._spaceCountsCache.at < 10000) {
      return this._spaceCountsCache.counts;
    }
    const counts =
      typeof CORE.countSpaceVaultSignals === "function"
        ? CORE.countSpaceVaultSignals(files.map((f) => f.path), this.settings)
        : { bookmarks: 0, books: 0, jots: 0, gallery: 0, scripts: 0, tasks: 0, homelab: 0, notes: 0 };
    this._spaceCountsCache = { key, at: Date.now(), counts };
    return counts;
  }

  setStatusBarContent(iconName, label, opts = {}) {
    if (!this.statusBarEl) return;
    if (typeof this.statusBarEl.empty === "function") this.statusBarEl.empty();
    else this.statusBarEl.textContent = "";
    this.statusBarEl.style.display = "inline-flex";
    this.statusBarEl.style.alignItems = "center";
    this.statusBarEl.style.gap = "5px";
    if (iconName && typeof mountAtIcon === "function") {
      mountAtIcon(this.statusBarEl, iconName, { size: 12, accent: Boolean(opts.accent) });
    }
    const sp = document.createElement("span");
    sp.textContent = String(label || "");
    this.statusBarEl.appendChild(sp);
  }

  updateStatusBar(snapshots, conflictCount, syncState, dedupedTaskFeedCount = null) {
    if (!this.statusBarEl) return;
    if (conflictCount > 0) {
      this.setStatusBarContent("warning", `Sync: ${conflictCount} conflict(s)`, { accent: true });
      return;
    }
    const providers = syncState?.providers || {};
    const errs = Object.entries(providers).filter(([, p]) => p.status === "error");
    if (errs.length > 0) {
      this.setStatusBarContent("warning", `Sync: ${errs[0][0]} error`, { accent: true });
      return;
    }
    const last = syncState?.updated_at || snapshots?.["Imported-Tasks"]?.fm?.synced_at || "";
    const planCount = dedupedTaskFeedCount !== null ? dedupedTaskFeedCount : providers?.taskfeed?.count;
    const tag = planCount ? `${planCount} tasks` : "Synced";
    const timePart = last ? CORE.formatTimestampDisplay(last, this.settings.timeFormat || "12h", { timeOnly: true }) : "";
    this.setStatusBarContent("sync", timePart ? `Sync: ${tag} (${timePart})` : "Sync: Ready");
  }

  // ==========================================================================
  // 3. PLUGIN LIFECYCLE (onload / onunload), VIEWS & URI PROTOCOL HANDLERS
  // ==========================================================================

  onunload() {
    this._listening?.destroy();
    this._unloaded = true;
    if (this._pluginAbortCtrl) {
      try {
        this._pluginAbortCtrl.abort();
      } catch (_) {}
      this._pluginAbortCtrl = null;
    }
    if (this._focusMiniBarAbortCtrl) {
      try {
        this._focusMiniBarAbortCtrl.abort();
      } catch (_) {}
      this._focusMiniBarAbortCtrl = null;
    }
    this._runPluginDomCleanups();
    if (Array.isArray(this._startupTimers) && this._startupTimers.length > 0) {
      for (const tid of this._startupTimers) clearTimeout(tid);
      this._startupTimers = [];
    }
    if (this._overlayFadeObserver) {
      try {
        this._overlayFadeObserver.destroy();
      } catch (_) {}
      this._overlayFadeObserver = null;
    }
    if (this._appearanceObserver) {
      try {
        this._appearanceObserver.disconnect();
      } catch (_) {}
      this._appearanceObserver = null;
    }
    if (this.focusInterval) {
      clearInterval(this.focusInterval);
      this.focusInterval = null;
    }
    if (this._reminderInterval) {
      clearInterval(this._reminderInterval);
      this._reminderInterval = null;
    }
    if (this._calFeedInterval) {
      clearInterval(this._calFeedInterval);
      this._calFeedInterval = null;
    }
    if (this._homelabPollInterval) {
      clearInterval(this._homelabPollInterval);
      this._homelabPollInterval = null;
    }
    if (this._homelabRuntime) {
      try { this._homelabRuntime.destroy(); } catch (_) {}
      this._homelabRuntime = null;
    }
    if (this._statusBarOrchestrator) {
      try { this._statusBarOrchestrator.destroy(); } catch (_) {}
      this._statusBarOrchestrator = null;
    }
    try { this.destroyGlobalDictation?.(); } catch (_) {}
    try { this.destroyMouseGestures?.(); } catch (_) {}
    try { this.destroyCameraGestures?.(); } catch (_) {}
    this.dictationStatusEl = null;
    this._syncStatusBarVoice = null;
    try { this.closeStickyJotOverlay?.(); } catch (_) {}
    if (this._snoozeTimers) {
      for (const h of this._snoozeTimers.values()) {
        try { clearTimeout(h); } catch (_) {}
      }
      this._snoozeTimers.clear();
    }
    this._snoozedReminders?.clear?.();
    if (this._reminderOverlay) {
      try {
        this._reminderOverlay.closeAll?.();
      } catch (_) {}
      this._reminderOverlay = null;
    }
    if (this._readingSyncTimer) {
      clearTimeout(this._readingSyncTimer);
      this._readingSyncTimer = null;
    }
    if (this._vaultRefreshTimer) {
      clearTimeout(this._vaultRefreshTimer);
      this._vaultRefreshTimer = null;
    }
    this._queuedVaultPaths?.clear?.();
    this.activeTimerTextEl = null;
    this.activeTimerBtnEl = null;
    if (this._focusOverlay) {
      try {
        this._focusOverlay.close?.();
      } catch (_) {}
      this._focusOverlay = null;
    }
    if (this._audioCtx) {
      try {
        if (this._audioCtx.state !== "closed" && typeof this._audioCtx.close === "function") {
          this._audioCtx.close().catch(() => {});
        }
      } catch (_) {}
      this._audioCtx = null;
    }
    if (typeof document !== "undefined" && document.body) {
      this.closeNoteExportPopover();
      document.body.classList.remove(
        "at-autohide-statusbar",
        "at-sb-managed",
        "at-sb-float",
        "at-style-all-notes",
        "at-focus-running",
        "at-focus-minimized",
        "at-reminder-pill-open",
        "at-chord-hud-open",
        "at-yield-banners",
        "at-yield-style-settings",
        "at-yield-editing-toolbar"
      );
      delete document.body.dataset.atSbMode;
      delete document.body.dataset.atSbState;
      delete document.body.dataset.atSbExternal;
      document.documentElement.style.removeProperty("--at-sb-opacity");
      document.documentElement.style.removeProperty("--at-sb-lift-y");
      const sbEl = document.querySelector(".app-container > .status-bar, .status-bar");
      if (sbEl && sbEl.style) {
        sbEl.style.removeProperty("--at-sb-opacity");
        sbEl.style.removeProperty("--at-sb-lift-y");
      }
      if (this._coexistenceBodyClasses) {
        for (const cls of Array.from(this._coexistenceBodyClasses)) {
          document.body.classList.remove(cls);
        }
        this._coexistenceBodyClasses.clear();
      }
      document.body.querySelector(".at-focus-mini-bar")?.remove();
      document.body.querySelector(".at-reminder-pill-host")?.remove();
      document.body.querySelector(".at-rem-live-region")?.remove();
      document.body.querySelector(".at-dict-fab")?.remove();
      document.body.querySelector(".at-dict-pill")?.remove();
      document.body.querySelector(".at-cam-pill")?.remove();
      document.body.querySelector(".at-cam-preview")?.remove();
      document.body.querySelector(".at-mgest-overlay")?.remove();
      document.body.querySelector(".at-dwell-ring")?.remove();
      document.body.querySelector(".at-chord-hud")?.remove();
      document.documentElement.style.removeProperty("--at-rem-backdrop-tint");
      document.querySelector('[data-atelier-hub-gate="1"]')?.remove();
      for (const dlg of Array.from(document.querySelectorAll("dialog.at-reminder-overlay, dialog.at-gallery-lightbox, dialog.at-bm-peek-dialog, dialog.at-bm-flow-drawer, dialog.at-cover-picker-dialog, dialog.at-link-picker-dialog"))) {
        try { dlg.close?.(); } catch (_) {}
        dlg.remove();
      }
      document.body.style.removeProperty("--at-accent");
      document.body.style.removeProperty("--at-accent-soft");
      for (const ar of Array.from(document.querySelectorAll(".atelier-studio-root, .atelier-reader-root, .atelier-settings-root, .atelier-modal"))) {
        this._clearPaletteVarsFromEl(ar, true);
      }
      for (const b of Array.from(document.querySelectorAll(".at-legacy-banner, .at-note-cover-wrap, .at-note-cover-backdrop, .at-note-craft-bar, .at-note-bottom-card, .at-sticky-jot, .at-note-export-pop, .at-print-export-frame, .at-book-note-bar, .at-daily-scaffold-bar, .at-note-canvas-bar, .at-canvas-note-bar"))) {
        try { b._atCleanup?.(); } catch (_) {}
        b.remove();
      }
      this._clearNotePropertiesEnhancements(document);
      if (this._propsObservers) {
        for (const obs of Array.from(this._propsObservers)) {
          try { obs.disconnect(); } catch (_) {}
        }
        this._propsObservers.clear();
      }
      for (const vc of Array.from(document.querySelectorAll(".view-content.at-note-has-cover"))) vc.classList.remove("at-note-has-cover");
      for (const sz of Array.from(document.querySelectorAll(".cm-sizer.at-has-cover-pad, .markdown-preview-sizer.at-has-cover-pad"))) sz.classList.remove("at-has-cover-pad");
      for (const vc of Array.from(document.querySelectorAll(".view-content.at-note-leaf"))) {
        detachAtelierNoteScrollBlurs(vc);
        vc.classList.remove("at-note-leaf");
        this._clearPaletteVarsFromEl(vc, false);
      }
      for (const nv of Array.from(document.querySelectorAll('[data-at-tagged="1"]'))) {
        nv.classList.remove("atelier-note");
        delete nv.dataset.atTagged;
        delete nv.dataset.atelierMode;
        this._clearPaletteVarsFromEl(nv, false);
      }
    }
  }

  async onload() {
    this._unloaded = false;
    if (this._pluginAbortCtrl) {
      try { this._pluginAbortCtrl.abort(); } catch (_) {}
    }
    this._runPluginDomCleanups();
    if (Array.isArray(this._startupTimers) && this._startupTimers.length > 0) {
      for (const tid of this._startupTimers) clearTimeout(tid);
      this._startupTimers = [];
    }
    this._pluginAbortCtrl = typeof AbortController === "function" ? new AbortController() : null;
    if (typeof ATELIER_PLATFORM !== "undefined" && typeof ATELIER_PLATFORM.createObsidianAdapter === "function") {
      try {
        this.platform = ATELIER_PLATFORM.createObsidianAdapter(this.app, this);
      } catch (_) {
        this.platform = null;
      }
    }
    await this.loadSettings();
    const hlRt = this._ensureHomelabRuntime();
    if (hlRt) {
      hlRt.mount();
      const mig = await hlRt.migrateSecretsToKeychain(this.settings).catch(() => ({ migratedCount: 0, dirty: false }));
      if (mig && mig.migratedCount > 0) {
        await this.saveSettings().catch(() => {});
      }
    }

    this._atelierActivationBlocked = false;

    this._overlayFadeObserver = installAtelierOverlayFadeObserver();
    this._installAppearanceObserver();
    const SbCls =
      typeof AtelierStatusBarOrchestrator === "function"
        ? AtelierStatusBarOrchestrator
        : CORE?.AtelierStatusBarOrchestrator || null;
    if (SbCls) {
      this._statusBarOrchestrator = new SbCls(this);
      this._statusBarOrchestrator.mount();
    }
    this._settingTab = new AtelierSettingTab(this.app, this);
    this.addSettingTab(this._settingTab);
    this.registerView(VIEW_TYPE_ATELIER, (leaf) => new AtelierStudioView(leaf, this));
    this.registerView(VIEW_TYPE_READER, (leaf) => new AtelierReaderView(leaf, this));
    if (typeof atelierInitReaderAudioPill === "function") atelierInitReaderAudioPill(this);
    try {
      this.registerExtensions(["epub"], VIEW_TYPE_READER);
    } catch (_) {}
    if (typeof this.registerObsidianProtocolHandler === "function") {
      this.registerObsidianProtocolHandler("atelier-listen", params => {
        if (params.vault && params.vault !== this.app.vault.getName()) {
          new Notice("Open this listening link in " + params.vault + ".");
          return;
        }
        this._listening ??= createAtelierListening(this);
        this._listening.openLink(params);
      });
      this.registerObsidianProtocolHandler("atelier-bookmark", async (params) => {
        await this.handleAtelierBookmarkProtocol(params);
      });
    }
    if (typeof this.registerMarkdownCodeBlockProcessor === "function") {
      this.registerMarkdownCodeBlockProcessor("atelier", (source, el, ctx) => {
        const rawMode = String(source || "").trim().toLowerCase().split(/\s+/)[0] || "project";
        const isStandaloneMicro = rawMode === "day-arc" || rawMode === "focus-timer" || rawMode === "clock";
        const blockMode = rawMode === "daily-reflect" || rawMode === "daily-footer" ? "daily" : rawMode;
        if (!isStandaloneMicro) {
          const tagNoteView = () => {
            if (this._unloaded) return;
            const leafRoot = el.closest?.(".workspace-leaf-content");
            if (leafRoot) {
              this.tagNoteContainer(leafRoot, true, blockMode, true);
            } else {
              const viewEl = el.closest?.(".markdown-preview-view, .markdown-source-view");
              if (viewEl) {
                viewEl.classList.add("atelier-note");
                viewEl.dataset.atTagged = "1";
                viewEl.dataset.atelierMode = blockMode;
              }
            }
          };
          tagNoteView();
          setTimeout(tagNoteView, 0);
        }
        this.renderAtelierNoteBlock(source, el, ctx);
      });
    }

    // Wave 21: Clean Markdown Cloaking (CodeMirror 6 Live Preview + Reading View post-processor)
    if (typeof this.registerEditorExtension === "function") {
      const cloakExt = this._createMarkdownCloakExtension();
      if (cloakExt) this.registerEditorExtension(cloakExt);
    }
    if (typeof this.registerMarkdownPostProcessor === "function") {
      this.registerMarkdownPostProcessor((el, ctx) => {
        this._postProcessMarkdownCloak(el, ctx);
      });
    }

    this.statusBarEl = this.addStatusBarItem();
    this.setStatusBarContent("sync", "Atelier Sync: Checking...", { accent: true });
    this.statusBarEl.style.cursor = "pointer";
    this._bindPluginDomEvent(this.statusBarEl, "click", () => this.activateStudioView("ecosystem", true, { soft: true }));

    const sbV = (this.dictationStatusEl = this.addStatusBarItem());
    if (sbV && typeof document !== "undefined") {
      sbV.classList.add("at-sb-voice-pill");
      sbV.setAttribute("role", "button");
      sbV.setAttribute("tabindex", "0");
      sbV.setAttribute("title", "Toggle Global Voice Dictation");
      const vDot = sbV.appendChild(Object.assign(document.createElement("span"), { className: "at-sb-voice-dot" }));
      const vLabel = sbV.appendChild(Object.assign(document.createElement("span"), { className: "at-sb-voice-label", textContent: "Voice" }));
      void vDot;
      const togV = (e) => { e?.preventDefault?.(); this.toggleGlobalDictation?.(); };
      this._bindPluginDomEvent(sbV, "mousedown", e => e.preventDefault());
      this._bindPluginDomEvent(sbV, "click", togV);
      this._bindPluginDomEvent(sbV, "keydown", (e) => { if (e.key === "Enter" || e.key === " ") togV(e); });
      const syncV = (e) => {
        if (!this.dictationStatusEl) return;
        const ds = e?.type === "atelier:dictation-state" && e.detail ? e.detail : this.getDictationStatus?.() || {};
        const as = e?.type === "atelier:a11y-state" && e.detail ? e.detail : this.getAccessibilityStatus?.() || {};
        const s = this.settings || {};
        const l = Boolean(ds.active), cam = Boolean(as.cameraActive);
        const act = Boolean(ds.enabled || l || s.enableGlobalDictation || as.mouseEnabled || as.dwellEnabled || cam);
        sbV.classList.toggle("is-listening", l);
        sbV.classList.toggle("is-active", act);
        sbV.classList.toggle("is-busy", Boolean(ds.busy));
        sbV.classList.toggle("is-cam-on", cam);
        sbV.setAttribute("aria-pressed",String(l));
        vLabel.textContent = l ? (ds.commandsOnly ? "Commands" : "Dictating") : ds.busy ? "Working..." : cam ? "Voice + Cam" : "Voice";
      };
      this._syncStatusBarVoice = syncV;
      if (typeof window !== "undefined") {
        this._bindPluginDomEvent(window, "atelier:dictation-state", syncV);
        this._bindPluginDomEvent(window, "atelier:a11y-state", syncV);
      }
      syncV();
    }

    this.addRibbonIcon("layout-grid", "Open The Atelier Studio", () => {
      this.activateStudioView(null, true, { soft: true });
    });

    this._calendarRibbonEl = this.addRibbonIcon("calendar-days", "Open Atelier Full Calendar", async () => {
      const v = await this.activateStudioView("calendar", true);
      if (v) {
        if (v.calMode === "tasks") v.calMode = "month";
        v.calendarFullScreen = true;
        v.render({ preserveScroll: false });
      }
    });
    if (this._calendarRibbonEl) {
      const calOn =
        typeof CORE.isSpaceEnabled === "function"
          ? CORE.isSpaceEnabled(this.settings, "calendar")
          : this.settings.showAgendaTab !== false;
      this._calendarRibbonEl.style.display = calOn ? "" : "none";
    }

    const miniCalendarCommand = async (search = false) => {
        if (this.settings.showAgendaTab === false) return new Notice("Enable Agenda in Atelier settings first.");
        const workspace = this.app.workspace;
        let leaf = workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0];
        if (!leaf) {
          const previous = workspace.activeLeaf;
          leaf = workspace.getLeaf("tab");
          await leaf.setViewState({ type: VIEW_TYPE_ATELIER, active: false });
          if (previous && workspace.activeLeaf === leaf) workspace.setActiveLeaf(previous, { focus: true });
        }
        await leaf.loadIfDeferred?.();
        if (!search || !leaf.view._showCalendarCommands) leaf.view.toggleMiniCalendar(null, true);
        if (search) leaf.view._showCalendarCommands();
    };
    if (this.settings.showAgendaTab !== false) atelierCalendarStatus(this, miniCalendarCommand);
    this.addCommand({ id: "toggle-mini-calendar", name: "Toggle Mini Calendar", callback: () => miniCalendarCommand() });
    this.addCommand({ id: "calendar-command-bar", name: "Calendar command bar",
      hotkeys: [{ modifiers: ["Mod","Shift"], key: "k" }], callback: () => miniCalendarCommand(true) });
    this.addCommand({ id: "join-calendar-meeting", name: "Join current or upcoming meeting",
      hotkeys: [{ modifiers: ["Mod","Shift"], key: "j" }], callback: async () => {
        const active = atelierInviteLinks(this._reminderOverlay?.getActiveAlert()?.eventRef).find(l => l.provider);
        if (active) return atelierOpenInvite(active);
        const now = window.moment();
        const { events } = await this._getTodayReminderSources(now.format("YYYY-MM-DD"));
        const mins = now.hour() * 60 + now.minute();
        const candidates = events.map(ev => ({
          range: CORE.parseTimeRange(ev.startTime || ev.time, ev.endTime),
          meeting: atelierInviteLinks(ev).find(l => l.provider),
        })).filter(x => x.meeting && x.range && x.range.endMin > mins && x.range.startMin <= mins + 15);
        candidates.sort((a,b) => Math.abs(a.range.startMin - mins) - Math.abs(b.range.startMin - mins));
        if (candidates.length === 1) atelierOpenInvite(candidates[0].meeting);
        else if (candidates.length) {
          new Notice("Choose a meeting from today's agenda");
          await miniCalendarCommand(true);
          this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0]?.view?._showCalendarCommands?.("today");
        }
        else new Notice("No linked meeting in progress or starting within 15 minutes");
      } });

    this.addRibbonIcon("sticky-note", "Toggle Sticky Jot Overlay", () => {
      if (typeof this.toggleStickyJotOverlay === "function") this.toggleStickyJotOverlay();
      else this.activateStudioView("jots", true);
    });

    this.addCommand({
      id: "toggle-sticky-jot",
      name: "Toggle Sticky Jot Overlay",
      callback: () => {
        if (typeof this.toggleStickyJotOverlay === "function") this.toggleStickyJotOverlay();
        else this.activateStudioView("jots", true);
      },
    });

    this.addCommand({
      id: "atelier-updates-changelog",
      name: "Atelier: What's New & Check for Updates",
      callback: () => this.openUpdatesModal(),
    });

    for (const [id, name, fn] of [
      ["atelier-toggle-dictation", "Toggle Global Voice Dictation", () => this.toggleGlobalDictation?.()],
      ["atelier-toggle-mouse-gestures", "Toggle Mouse Stroke Gestures", () => this.toggleMouseGestures?.()],
      ["atelier-toggle-camera-gestures", "Toggle Camera Gestures", () => this.toggleCameraGestures?.()],
      ["atelier-start-voice-sidecar", "Start Local Voice Engine", () => this.startVoiceSidecar?.()],
      ["atelier-install-voice-model", "Install / Download Local Speech Model", () => this.openVoiceInstallModal?.()],
      ["atelier-how-it-works", "Atelier: How It Works & Privacy", () => this.openHowItWorksModal?.()],
    ]) this.addCommand({ id, name, callback: fn });

    this.addCommand({
      id: "toggle-note-properties",
      name: "Toggle Note Properties Drawer",
      callback: () => {
        const activeLeaf = this.app?.workspace?.activeLeaf;
        const root = activeLeaf?.view?.containerEl || document;
        const tog = root.querySelector?.(".metadata-container.at-props-enhanced .at-props-toggle");
        if (tog && typeof tog.click === "function") tog.click();
      },
    });

    this.addCommand({
      id: "quick-stage-note-property",
      name: "Quick-Change Note Stage / Shelf",
      callback: () => {
        const activeLeaf = this.app?.workspace?.activeLeaf;
        const root = activeLeaf?.view?.containerEl || document;
        const pill = root.querySelector?.('.metadata-container.at-props-enhanced .at-prop-pill[data-prop-id="status"], .metadata-container.at-props-enhanced .at-prop-pill[data-prop-id="shelf"]');
        if (pill && typeof pill.click === "function") {
          pill.click();
          const firstOpt = root.querySelector?.(".at-props-tray.is-open .at-props-tray-btn");
          if (firstOpt && typeof firstOpt.focus === "function") firstOpt.focus();
        }
      },
    });

    this.addCommand({
      id: "open-atelier-home",
      name: "Open Atelier Studio Dashboard",
      callback: () => this.activateStudioView("overview", true, { soft: true }),
    });

    this.addCommand({
      id: "open-atelier-calendar",
      name: "Open Atelier Calendar & Today",
      callback: () => this.activateStudioView("calendar", true),
    });

    this.addCommand({
      id: "preview-calendar-reminder",
      name: "Preview Calendar Reminder (Zen Stage)",
      callback: () => {
        this.previewCalendarReminder({ forceMode: "zen" });
      },
    });

    this.addCommand({
      id: "snooze-active-reminder",
      name: "Snooze Active Calendar Reminder (5m)",
      callback: () => {
        const active = this._reminderOverlay?.getActiveAlert?.();
        if (active) this._reminderOverlay._handleSnooze(5);
      },
    });

    this.addCommand({
      id: "dismiss-active-reminder",
      name: "Dismiss Active Calendar Reminder",
      callback: () => {
        if (this._reminderOverlay?.isOpen?.()) {
          this._reminderOverlay._handleDismissCurrent();
        }
      },
    });

    this.addCommand({
      id: "open-atelier-full-calendar",
      name: "Open Atelier Full Calendar (Edge-to-Edge)",
      callback: async () => {
        const v = await this.activateStudioView("calendar", true);
        if (v) {
          if (v.calMode === "tasks") v.calMode = "month";
          v.calendarFullScreen = true;
          v.render({ preserveScroll: false });
        }
      },
    });

    this.addCommand({
      id: "atelier-upgrade-obsibrain",
      name: "Upgrade Legacy Vault Notes to Native Atelier",
      callback: async () => {
        const v = await this.activateStudioView(null, true, { soft: true });
        if (v && typeof v.openObsiBrainMigratorModal === "function") v.openObsiBrainMigratorModal();
      },
    });

    this.addCommand({
      id: "atelier-upload-books",
      name: "Add Book (Upload EPUB / PDF to Atelier Library)",
      callback: async () => {
        const v = await this.activateStudioView("library", true);
        if (v && typeof v.openBookUploadModal === "function") v.openBookUploadModal();
      },
    });

    this.addCommand({
      id: "open-atelier-books",
      name: "Open Atelier Books & EPUB Library",
      callback: () => this.activateStudioView("library", true),
    });

    this.addCommand({
      id: "atelier-save-from-browser",
      name: "Bookmarks: Save from Any Browser (Bookmarklet & Extension)",
      callback: async () => {
        const v = await this.activateStudioView("bookmarks", true);
        if (v && typeof v.openSaveFromBrowserModal === "function") {
          v.openSaveFromBrowserModal();
        }
      },
    });

    this.addCommand({
      id: "open-atelier-habits",
      name: "Open Atelier Habits & Streaks",
      callback: async () => {
        const v = await this.activateStudioView("calendar", true);
        if (v) {
          v.calMode = "habits";
          v.render({ preserveScroll: false });
        }
      },
    });

    this.addCommand({
      id: "open-atelier-media",
      name: "Open Atelier Media Manager",
      callback: async () => {
        const target =
          typeof CORE.isSpaceEnabled === "function" && !CORE.isSpaceEnabled(this.settings, "gallery") && CORE.isSpaceEnabled(this.settings, "media")
            ? "media"
            : "gallery";
        const v = await this.activateStudioView(target, true);
        if (v) {
          if (target === "gallery") v._galleryManageMode = true;
          v.render({ preserveScroll: false });
        }
      },
    });

    this.addCommand({
      id: "atelier-quick-capture",
      name: "Atelier Quick Capture (Task / Idea)",
      callback: () => {
        const firstView = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0]?.view;
        new AtelierCaptureModal(
          this.app,
          (writtenPath, meta = {}) => {
            if (meta.title) {
              for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)) {
                leaf.view?._justAddedTexts?.add(String(meta.title).trim().toLowerCase());
              }
            }
            this.dispatchMutation({
              paths: writtenPath ? [writtenPath] : [],
              fmPatches: writtenPath && meta.fmPatch ? { [writtenPath]: meta.fmPatch } : null,
            });
          },
          {
            taskfeedLists: firstView?._cachedData?.taskfeedLists || [],
            recordSelfWrite: (p) => this.recordSelfWrite(p),
            accentPreset: this.settings.accentPreset || "copper",
          }
        ).open();
      },
    });

    this.addCommand({
      id: "atelier-command-palette",
      name: "Open Atelier Spotlight Command Palette",
      callback: async () => {
        await this.activateStudioView(null, true);
        const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0]?.view;
        if (v && typeof v.openCommandPalette === "function") v.openCommandPalette("");
      },
    });

    this.addCommand({
      id: "atelier-toggle-customize-canvas",
      name: "Toggle Customize Canvas Mode",
      callback: async () => {
        const v = await this.activateStudioView(null, true, { soft: true });
        if (!v) return;
        if (typeof v._enterCanvasCustomize === "function") {
          v._enterCanvasCustomize(true);
          return;
        }
        const onCanvas =
          typeof v.isCanvasTab === "function"
            ? v.isCanvasTab(v.activeTab)
            : v.activeTab === "overview" || String(v.activeTab || "").startsWith("canvas-");
        if (!onCanvas) {
          v.activeTab = typeof CORE.resolveLandingTab === "function" ? CORE.resolveLandingTab(this.settings, "overview") : "overview";
          if (typeof v.toggleCanvasEditMode === "function") v.toggleCanvasEditMode(true);
          else {
            v.canvasEditMode = true;
            v.render({ preserveScroll: false });
          }
        } else if (typeof v.toggleCanvasEditMode === "function") {
          v.toggleCanvasEditMode();
        } else {
          v.canvasEditMode = !v.canvasEditMode;
          v.render({ preserveScroll: true });
        }
      },
    });

    this.addCommand({
      id: "atelier-new-custom-canvas",
      name: "New Custom Dashboard Tab",
      callback: async () => {
        await this.activateStudioView(null, true);
        const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0]?.view;
        if (v && typeof v.openCreateCustomTabModal === "function") {
          v.openCreateCustomTabModal();
        }
      },
    });

    this.addCommand({
      id: "atelier-reset-pane-splits",
      name: "Reset All Resizable Split Panes",
      callback: async () => {
        this.settings.studioPaneSplits = {};
        await this.saveSettings();
        this.refreshOpenViews();
        new Notice("All split-pane widths reset to default.");
      },
    });

    this.addCommand({
      id: "open-atelier-today",
      name: "Open Today's Daily Note",
      callback: () => this.openTodayNote(),
    });

    this.addCommand({
      id: "atelier-set-note-cover",
      name: "Set or Change Note Cover / Banner",
      callback: () => {
        const activeFile =
          this.app.workspace.getActiveFile?.() ||
          (this._lastActiveMarkdownPath
            ? this.app.vault.getAbstractFileByPath(this._lastActiveMarkdownPath)
            : null);
        if (!activeFile || activeFile.extension !== "md") {
          new Notice("Open a Markdown note first to set or change its cover.");
          return;
        }
        this.openCoverPickerModal(activeFile);
      },
    });

    this.addCommand({
      id: "atelier-export-clean-markdown",
      name: "Export active note as Clean Markdown",
      callback: () => {
        this.exportNoteCleanMarkdown(null, { action: "both" });
      },
    });

    this.addCommand({
      id: "atelier-export-png",
      name: "Export active note as PNG image",
      callback: () => {
        this.exportNoteAsPng(null);
      },
    });

    this.addCommand({
      id: "atelier-export-pdf",
      name: "Export active note as PDF",
      callback: () => {
        this.exportNoteAsPdf(null);
      },
    });

    this.addCommand({
      id: "atelier-toggle-rich-view-markdown",
      name: "Toggle Rich View / Markdown for active note",
      callback: () => {
        this.toggleRichViewOrMarkdown();
      },
    });

    this.addCommand({
      id: "atelier-cycle-status-bar-mode",
      name: "Cycle Status Bar Mode (Smart / Hover / Show / Hide)",
      callback: async () => {
        const order = ["smart", "hover", "show", "hide"];
        const cur = String(this.settings.statusBarMode || "smart").toLowerCase();
        const next = order[(order.indexOf(cur) + 1) % order.length];
        this.settings.statusBarMode = next;
        this.settings.autoHideStatusBar = next === "smart" || next === "hover";
        await this.saveSettings();
        const labels = { smart: "Smart", hover: "Auto-Hide (Hover)", show: "Always Show", hide: "Always Hide" };
        new Notice(`Status Bar: ${labels[next] || next}`);
      },
    });

    this.addCommand({
      id: "atelier-toggle-status-bar-visibility",
      name: "Toggle Status Bar Visibility",
      callback: async () => {
        const cur = String(this.settings.statusBarMode || "smart").toLowerCase();
        if (cur === "hide") {
          this.settings.statusBarMode = this._prevStatusBarMode || "smart";
        } else {
          this._prevStatusBarMode = cur;
          this.settings.statusBarMode = "hide";
        }
        this.settings.autoHideStatusBar = this.settings.statusBarMode === "smart" || this.settings.statusBarMode === "hover";
        await this.saveSettings();
        new Notice(this.settings.statusBarMode === "hide" ? "Status Bar hidden" : `Status Bar restored (${this.settings.statusBarMode})`);
      },
    });

    this.addCommand({
      id: "atelier-insert-note-widget",
      name: "Insert Atelier Live Note Widget into Active Note",
      callback: async () => {
        const af = this.app.workspace.getActiveFile?.();
        if (!af || af.extension !== "md") {
          new Notice("Open a Markdown note first to insert an Atelier live widget.");
          return;
        }
        const fm = this.app.metadataCache?.getFileCache?.(af)?.frontmatter || {};
        const rawType = String(fm.type || "").toLowerCase();
        const kind = ["project", "goal", "area", "daily", "weekly", "monthly", "quarterly", "yearly"].includes(rawType)
          ? rawType
          : af.path.includes("1-daily")
          ? "daily"
          : af.path.includes("2-areas")
          ? "area"
          : "project";
        this.recordSelfWrite(af.path);
        let added = false;
        await this.app.vault.process(af, (content) => {
          if (/```atelier\b/i.test(content)) return content;
          const block = `\n\`\`\`atelier\n${kind}\n\`\`\`\n`;
          const h1Match = content.match(/^#\s+.+$/m);
          if (h1Match && h1Match.index !== undefined) {
            const pos = h1Match.index + h1Match[0].length;
            added = true;
            return `${content.slice(0, pos)}\n${block}${content.slice(pos)}`;
          }
          const fmEnd = content.match(/^---[\s\S]*?---\s*/);
          if (fmEnd) {
            const pos = fmEnd[0].length;
            added = true;
            return `${content.slice(0, pos)}${block}\n${content.slice(pos)}`;
          }
          added = true;
          return `${block.trimStart()}\n${content}`;
        });
        new Notice(added ? `Inserted live Atelier ${kind} widget ✓` : "This note already has an Atelier widget.");
      },
    });

    const queuedPaths = this._queuedVaultPaths || (this._queuedVaultPaths = new Set());
    queuedPaths.clear();
    const scheduleQueuedRefresh = () => {
      if (this._vaultRefreshTimer) clearTimeout(this._vaultRefreshTimer);
      this._vaultRefreshTimer = setTimeout(() => {
        this._vaultRefreshTimer = null;
        const paths = Array.from(queuedPaths);
        queuedPaths.clear();
        if (paths.length === 0) return;
        this.refreshOpenViews(true, true, paths);
      }, 650);
    };
    const cfgDir = String(this.app?.vault?.configDir || ".obsidian").replace(/^\/+|\/+$/g, "") || ".obsidian";
    const isInternalConfigPath = (p) =>
      typeof p === "string" && (p.startsWith(".obsidian/") || p.startsWith(`${cfgDir}/`));
    const queueRefresh = (file) => {
      if (!file || !file.path) return;
      if (isInternalConfigPath(file.path)) return;
      if (this.isRecentSelfWrite(file.path, 2500)) return;
      queuedPaths.add(file.path);
      scheduleQueuedRefresh();
    };
    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (file?.path && !isInternalConfigPath(file.path)) {
          if (String(file.extension || "").toLowerCase() === "canvas") {
            this._canvasLinkCache?.delete(file.path);
            this.syncAllCanvasLeaves(file.path);
            this.syncAllMarkdownLeaves();
          } else {
            this.syncAllMarkdownLeaves(file.path);
            this.syncAllCanvasLeaves();
          }
        }
        queueRefresh(file);
      })
    );
    this.registerEvent(this.app.vault.on("create", queueRefresh));
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        if (file?.path && String(file.extension || "").toLowerCase() === "canvas") {
          this._canvasLinkCache?.delete(file.path);
          this.syncAllMarkdownLeaves();
        } else if (file?.path) {
          this.syncAllCanvasLeaves();
        }
        queueRefresh(file);
      })
    );
    this.registerEvent(
      this.app.vault.on("rename", async (file, oldPath) => {
        if (oldPath && file?.path && (!file.extension || (this._listening && file.extension==="md") || /\.(mp3|m4b|m4a|wav|ogg|opus|flac|aac)$/i.test(oldPath))) {
          this._listening ??= createAtelierListening(this);
          this._listening.rename(oldPath, file.path);
        }
        const oldIsSelf = Boolean(oldPath && this.isRecentSelfWrite(oldPath, 1500));
        const newIsSelf = Boolean(file?.path && this.isRecentSelfWrite(file.path, 1500));
        if (oldPath) {
          this._canvasLinkCache?.delete(oldPath);
          if (this._fmOverrides.has(oldPath)) {
            const ov = this._fmOverrides.get(oldPath);
            this._fmOverrides.delete(oldPath);
            if (file && file.path) this._fmOverrides.set(file.path, ov);
          }
          if (Array.isArray(this.settings.pinnedContentPaths) && file && file.path) {
            const idx = this.settings.pinnedContentPaths.indexOf(oldPath);
            if (idx >= 0) {
              this.settings.pinnedContentPaths[idx] = file.path;
              this.saveSettings().catch(() => {});
            }
          }
          // Cross-sync dual links on rename so Canvas <-> Note links never break
          if (file?.path && !newIsSelf) {
            const ext = String(file.extension || "").toLowerCase();
            if (ext === "md" && typeof CORE.renameCanvasFileNode === "function") {
              const canvases = (this.app.vault.getFiles?.() || []).filter((f) => String(f.extension || "").toLowerCase() === "canvas");
              for (const cv of canvases) {
                const info = await this._readCanvasLinkInfo(cv);
                if (info.linkedFiles.includes(oldPath)) {
                  this.recordSelfWrite(cv.path);
                  await this.app.vault.process(cv, (raw) => {
                    const res = CORE.renameCanvasFileNode(raw, oldPath, file.path);
                    return res.changed ? res.jsonText : raw;
                  });
                  this._canvasLinkCache?.delete(cv.path);
                }
              }
              this.syncAllCanvasLeaves();
            } else if (ext === "canvas") {
              const oldBase = oldPath.split("/").pop()?.replace(/\.canvas$/i, "") || "";
              const nextWiki = `[[${file.basename}.canvas]]`;
              for (const mf of this.app.vault.getMarkdownFiles?.() || []) {
                const fm = this.app.metadataCache?.getFileCache?.(mf)?.frontmatter || {};
                const ref = this._cleanLinkRef(fm.storyboard || fm.canvas || "").toLowerCase();
                if (!ref) continue;
                const refNoExt = ref.replace(/\.canvas$/i, "");
                if (ref === oldPath.toLowerCase() || (oldBase && refNoExt === oldBase.toLowerCase())) {
                  this.recordSelfWrite(mf.path);
                  await this.app.fileManager?.processFrontMatter?.(mf, (fmm) => {
                    if (fmm.storyboard !== undefined) fmm.storyboard = nextWiki;
                    if (fmm.canvas !== undefined) fmm.canvas = nextWiki;
                  });
                }
              }
              this.syncAllMarkdownLeaves();
              this.syncAllCanvasLeaves(file.path);
            } else if (typeof CORE.classifyMediaAssetExtension === "function" && CORE.classifyMediaAssetExtension(ext)) {
              if (typeof CORE.migrateMediaSettingsOnRename === "function" && CORE.migrateMediaSettingsOnRename(this.settings, oldPath, file.path)) {
                this.saveSettings().catch(() => {});
              }
              if (typeof CORE.renameMediaInCanvasJson === "function") {
                const canvases = (this.app.vault.getFiles?.() || []).filter((f) => String(f.extension || "").toLowerCase() === "canvas");
                for (const cv of canvases) {
                  try {
                    const raw = await this.app.vault.cachedRead(cv);
                    const res = CORE.renameMediaInCanvasJson(raw, oldPath, file.path);
                    if (res.changed) {
                      this.recordSelfWrite(cv.path);
                      await this.app.vault.modify(cv, res.jsonText);
                      this._canvasLinkCache?.delete(cv.path);
                    }
                  } catch (_) {}
                }
              }
              this.syncAllMarkdownLeaves();
              this.syncAllCanvasLeaves();
            }
          }
        }
        if (oldIsSelf && newIsSelf) return;
        let added = false;
        if (oldPath && !oldIsSelf && oldPath !== SCRATCHPAD_PATH) {
          queuedPaths.add(oldPath);
          added = true;
        }
        if (file && file.path && !newIsSelf && file.path !== SCRATCHPAD_PATH) {
          queuedPaths.add(file.path);
          added = true;
        }
        if (added) scheduleQueuedRefresh();
      })
    );
    this.registerEvent(
      this.app.metadataCache.on("changed", (file) => {
        if (!file || !file.path) return;
        if (isInternalConfigPath(file.path)) return;
        this._fmOverrides.delete(file.path);
        this.syncAllMarkdownLeaves(file.path);
        this.syncAllCanvasLeaves();
        if (this.isRecentSelfWrite(file.path, 2500)) return;
        if (
          file.path.startsWith("1-projects/") ||
          file.path.startsWith("3-resources/Books/") ||
          file.path.startsWith("0-planning/0-goals/")
        ) {
          queueRefresh(file);
        }
      })
    );
    if (typeof this.app.workspace?.on === "function") {
      this.registerEvent(
        this.app.workspace.on("active-leaf-change", (leaf) => {
          if (leaf?.view?.file && leaf.view.file.extension === "md") {
            this._lastActiveMarkdownPath = leaf.view.file.path;
          }
          const prevLeaf = this._lastActiveLeaf;
          const isAtelierLeaf = leaf?.view?.getViewType?.() === VIEW_TYPE_ATELIER;
          const prevWasAtelier = prevLeaf?.view?.getViewType?.() === VIEW_TYPE_ATELIER;
          if (
            isAtelierLeaf &&
            prevLeaf &&
            prevLeaf !== leaf &&
            !prevWasAtelier &&
            leaf.view &&
            (leaf.view.activeTab === "overview" || String(leaf.view.activeTab || "").startsWith("canvas-")) &&
            typeof leaf.view._advanceHeroVisit === "function"
          ) {
            leaf.view._advanceHeroVisit({ rerender: true });
          }
          this._lastActiveLeaf = leaf;
          this.syncAtelierLeaf(leaf);
          this.refreshCompanionSplitButtons();
          this._statusBarOrchestrator?.refresh();
          this._homelabRuntime?.notifySurfaceChange("active-leaf-change");
        })
      );
      this.registerEvent(
        this.app.workspace.on("file-open", (openedFile) => {
          if (openedFile && openedFile.extension === "md") {
            this._lastActiveMarkdownPath = openedFile.path;
          }
          const leaf = this.app.workspace.getMostRecentLeaf?.() || this.app.workspace.activeLeaf;
          if (leaf) this.syncAtelierLeaf(leaf);
          this.refreshCompanionSplitButtons();
        })
      );
      this.registerEvent(
        this.app.workspace.on("layout-change", () => {
          this.applyPluginCoexistence();
          this.applyAtelierAppearance();
          this.syncAllMarkdownLeaves();
          this.syncAllCanvasLeaves();
          this.refreshCompanionSplitButtons();
          this._statusBarOrchestrator?.refresh();
          this._homelabRuntime?.notifySurfaceChange("layout-change");
        })
      );
      this.registerEvent(
        this.app.workspace.on("css-change", () => {
          this.applyPluginCoexistence();
          this.applyAtelierAppearance();
          this.syncAllMarkdownLeaves();
          this._statusBarOrchestrator?.refresh();
        })
      );
    }

    if (typeof document !== "undefined") {
      this._bindPluginDomEvent(
        document,
        "keydown",
        (ev) => {
          if (!ev || ev.ctrlKey || ev.metaKey || ev.altKey) return;
          const t = ev.target;
          if (!t || !(t instanceof Element)) return;
          if (t.closest(".at-reminder-overlay, .at-reminder-pill-host")) return;
          if (t.closest('.cm-content, input, textarea, [contenteditable="true"]')) {
            if (ev.key && (ev.key.length === 1 || ev.key === "Backspace" || ev.key === "Enter")) {
              this._lastUserTypeAt = Date.now();
            }
          }
        },
        true
      );
    }

    this.app.workspace.onLayoutReady(() => {
      if (this._unloaded) return;
      this.applyPluginCoexistence();
      this.syncAllMarkdownLeaves();
      this.syncAllCanvasLeaves();
      if (this._reminderInterval) clearInterval(this._reminderInterval);
      const reminderHandle = setInterval(() => {
        if (!this._unloaded) this.checkTaskReminders();
      }, 15000);
      this._reminderInterval =
        typeof this.registerInterval === "function" ? this.registerInterval(reminderHandle) : reminderHandle;
      const initialCheck = setTimeout(() => {
        if (!this._unloaded) this.checkTaskReminders();
      }, 4000);
      this._startupTimers.push(initialCheck);
      if (this._calFeedInterval) clearInterval(this._calFeedInterval);
      const calFeedHandle = setInterval(() => {
        if (!this._unloaded && Array.isArray(this.settings?.calendarFeeds) && this.settings.calendarFeeds.length > 0) {
          this.refreshCalendarFeeds(false).catch(() => {});
        }
      }, 15 * 60 * 1000);
      this._calFeedInterval =
        typeof this.registerInterval === "function" ? this.registerInterval(calFeedHandle) : calFeedHandle;
      if (Array.isArray(this.settings?.calendarFeeds) && this.settings.calendarFeeds.some((f) => f && f.enabled !== false && f.url)) {
        const calInitTimer = setTimeout(() => {
          if (!this._unloaded) this.refreshCalendarFeeds(false).catch(() => {});
        }, 2500);
        this._startupTimers.push(calInitTimer);
      }
      // Strict 3-tier lazy Homelab lifecycle: 0 active timers / 0 HTTP outside Homelab & pinned cards
      this._homelabRuntime?.syncPollLifecycle({ triggerPoll: false });
      this._statusBarOrchestrator?.refresh();
      if (!this._atelierActivationBlocked) {
        this.syncGlobalDictation?.();
        this.syncMouseGestures?.();
        this.syncCameraGestures?.();
        this._syncStatusBarVoice?.();
        if (this.settings.dictationAutoStartSidecar && this.settings.dictationUseSidecar !== false) {
          const scTimer = setTimeout(() => {
            if (!this._unloaded) Promise.resolve(this.startVoiceSidecar?.({ quiet: true })).catch(() => {});
          }, 1200);
          this._startupTimers.push(scTimer);
        }
      }
      if (this.settings.autoOpenOnStartup) {
        const landingTab =
          typeof CORE.resolveLandingTab === "function"
            ? CORE.resolveLandingTab(this.settings, this.settings.defaultTab)
            : this.settings.defaultTab || "overview";
        const t1 = setTimeout(() => {
          if (!this._unloaded) this.activateStudioView(landingTab, false, { soft: true });
        }, 150);
        const t2 = setTimeout(() => {
          if (!this._unloaded && this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER).length === 0) {
            this.activateStudioView(landingTab, false, { soft: true });
          }
        }, 850);
        this._startupTimers.push(t1, t2);
      }
    });
  }

  refreshOpenViews(invalidateCache = true, fromVaultEvent = false, changedPaths = [], clearFileCaches = false) {
    const paths = Array.isArray(changedPaths) ? changedPaths.filter(Boolean) : [];
    const externalPaths = fromVaultEvent && paths.length > 0
      ? paths.filter((p) => !this.isRecentSelfWrite(p, 2500))
      : paths;
    if (fromVaultEvent && paths.length > 0 && externalPaths.length === 0) {
      return Promise.resolve();
    }
    if (fromVaultEvent && paths.length === 0 && Date.now() - (this._lastMutationAt || 0) < 600) {
      return Promise.resolve();
    }

    const activeEl = typeof document !== "undefined" ? document.activeElement : null;
    const renders = [];
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)) {
      const view = leaf.view;
      if (view && typeof view.render === "function") {
        // Always invalidate changed paths BEFORE checking input focus so caches never stay stale
        if (invalidateCache && typeof view.invalidateCache === "function") {
          if (externalPaths.length > 0) {
            for (const cp of externalPaths) view.invalidateCache(false, cp, false);
          } else {
            view.invalidateCache(false, "", Boolean(clearFileCaches));
          }
        }
        if (fromVaultEvent) {
          if (paths.length === 0 && view._lastSelfWriteAt && Date.now() - view._lastSelfWriteAt < 2500) continue;
          if (
            view.contentEl?.querySelector?.(
              ".at-proj-ctx-popover, .at-view-popover, .at-tasks-view-popover.is-open, .at-lib-display-popover, .at-bm-display-popover, .at-gal-display-popover"
            )
          ) {
            continue;
          }
          if (activeEl && view.contentEl?.contains(activeEl) && /^(INPUT|TEXTAREA)$/.test(activeEl.tagName)) {
            if (!view._deferredRender) {
              view._deferredRender = true;
              const blurOpts = this._pluginAbortCtrl
                ? { once: true, signal: this._pluginAbortCtrl.signal }
                : { once: true };
              activeEl.addEventListener(
                "blur",
                () => {
                  if (!this._unloaded && view._deferredRender && view.contentEl?.isConnected) {
                    view._deferredRender = false;
                    this._scheduleViewRender(view, { preserveScroll: true });
                  }
                },
                blurOpts
              );
            }
            continue;
          }
        }
        view._deferredRender = false;
        renders.push(
          this._scheduleViewRender(view, {
            preserveScroll: true,
            force: Boolean(clearFileCaches),
          })
        );
      }
    }
    return Promise.all(renders);
  }

  async handleAtelierBookmarkProtocol(params = {}) {
    const parsed =
      typeof CORE?.parseAtelierBookmarkProtocol === "function"
        ? CORE.parseAtelierBookmarkProtocol(params)
        : { valid: false, error: "Bookmark protocol parser unavailable." };

    if (!parsed || !parsed.valid || !parsed.url) {
      new Notice(parsed?.error || "Blocked unsafe bookmark link — only http:// and https:// URLs are allowed.", 6000);
      return { ok: false, reason: "invalid-url" };
    }

    if (typeof CORE?.markFeatureDiscovered === "function" && this.settings) {
      const disc = CORE.markFeatureDiscovered(this.settings, "bookmarks-clipper");
      if (disc?.changed) await this.saveSettings().catch(() => {});
    }

    const activeLeafView = this.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view || null;

    // Preview mode (auto !== true): open Bookmarks tab & prefill the Save Bookmark modal
    if (!parsed.auto) {
      const view = (await this.activateStudioView("bookmarks", true)) || activeLeafView;
      if (view && typeof view.openBookmarkModal === "function") {
        const cols = parsed.collection ? [parsed.collection] : [];
        view.openBookmarkModal(null, {
          fromQuickSave: true,
          parsedDraft: {
            valid: true,
            url: parsed.url,
            domain: parsed.domain,
            title: parsed.title,
            titleIsAuto: parsed.titleIsAuto,
            note: parsed.notes,
            tags: parsed.tags,
            collections: cols,
            channels: cols,
            kind: parsed.kind,
            priority: parsed.priority,
            importance: parsed.importance,
          },
        });
      }
      return { ok: true, mode: "prefill", parsed };
    }

    // Instant 1-click save mode (auto=1)
    const nowIso =
      typeof window !== "undefined" && typeof window.moment === "function"
        ? window.moment().format("YYYY-MM-DDTHH:mm:ss")
        : new Date().toISOString().slice(0, 19);

    const colArr = parsed.collection ? [parsed.collection] : [];
    const entryObj = {
      title: parsed.title || parsed.domain || parsed.url,
      url: parsed.url,
      domain: parsed.domain,
      category: colArr[0] || "General",
      channels: colArr,
      collections: colArr,
      kind: parsed.kind || "article",
      starred: false,
      flagged: false,
      priority: parsed.priority || "",
      importance: parsed.importance || 0,
      status: "active",
      read: true,
      archived: false,
      tags: parsed.tags || [],
      note: parsed.notes || "",
      description: "",
      opens: 0,
      openedTimes: 0,
      created: nowIso,
      createdAt: nowIso,
      source: "vault",
    };

    const resolvedNative =
      typeof activeLeafView?.resolveNativeBookmarksPath === "function"
        ? activeLeafView.resolveNativeBookmarksPath()
        : (() => {
            const custom = String(this.settings?.nativeBookmarksPath || "").trim().replace(/^\/+|\/+$/g, "");
            if (custom) {
              if (/\.md$/i.test(custom)) {
                const slash = custom.lastIndexOf("/");
                return { dir: slash > 0 ? custom.slice(0, slash) : "", path: custom };
              }
              return { dir: custom, path: `${custom}/Atelier-Bookmarks.md` };
            }
            const mdFiles = (this.app?.vault?.getMarkdownFiles?.() || []).map((f) => f.path);
            const vp =
              typeof CORE?.detectVaultPaths === "function"
                ? CORE.detectVaultPaths(mdFiles, this.settings?.vaultPaths)
                : { mode: "para" };
            const p = vp.mode === "para" ? "3-resources/Bookmarks/Atelier-Bookmarks.md" : "Bookmarks/Atelier-Bookmarks.md";
            return { dir: p.slice(0, p.lastIndexOf("/")), path: p };
          })();

    const bmPath = resolvedNative.path;
    if (resolvedNative.dir) {
      await this.app.vault.adapter.mkdir(resolvedNative.dir).catch(() => {});
    }

    const entryLine =
      typeof CORE?.formatSingleNativeBookmarkEntry === "function"
        ? CORE.formatSingleNativeBookmarkEntry(entryObj)
        : CORE.buildBookmarkMarkdownLine(entryObj);

    const existingFile = this.app.vault.getAbstractFileByPath(bmPath);
    const createdFreshFile = !existingFile;
    let prevRaw = null;

    this.recordSelfWrite(bmPath);
    if (!existingFile) {
      const initContent =
        typeof CORE?.formatNativeBookmarksMarkdown === "function"
          ? CORE.formatNativeBookmarksMarkdown([entryObj])
          : `---\ntype: bookmarks\n---\n\n# Atelier Bookmarks\n\n${entryLine}\n`;
      await this.app.vault.create(bmPath, initContent);
      entryObj.line = initContent.split("\n").findIndex((ln) => ln.includes(`(${entryObj.url})`));
    } else {
      prevRaw = await this.app.vault.read(existingFile);
      await this.app.vault.process(existingFile, (raw) => {
        if (typeof activeLeafView?._replaceBookmarkEntryInMarkdown === "function") {
          const res = activeLeafView._replaceBookmarkEntryInMarkdown(raw, entryObj.url, entryLine, -1);
          entryObj.line = res.line;
          return res.text;
        }
        const normTarget =
          typeof CORE?.normalizeBookmarkUrl === "function" ? CORE.normalizeBookmarkUrl(entryObj.url) : entryObj.url.toLowerCase();
        const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
        const idx = lines.findIndex((ln) => {
          if (ln.includes(`(${entryObj.url})`)) return true;
          const m = ln.match(/\]\((https?:\/\/[^\s)]+)\)/i);
          return Boolean(
            m &&
              (typeof CORE?.normalizeBookmarkUrl === "function"
                ? CORE.normalizeBookmarkUrl(m[1]) === normTarget
                : m[1].toLowerCase() === normTarget)
          );
        });
        const replacementLines = entryLine.split("\n");
        if (idx >= 0) {
          let endIdx = idx + 1;
          while (endIdx < lines.length && /^\s{2,}>/.test(lines[endIdx])) endIdx += 1;
          lines.splice(idx, endIdx - idx, ...replacementLines);
          entryObj.line = idx;
          return `${lines.join("\n").replace(/\n+$/, "")}\n`;
        }
        while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
        entryObj.line = lines.length;
        lines.push(...replacementLines);
        return `${lines.join("\n")}\n`;
      });
    }
    entryObj.path = bmPath;

    let addedCollections = [];
    if (colArr.length > 0) {
      if (!this.settings.bookmarkCollections || typeof this.settings.bookmarkCollections !== "object") {
        this.settings.bookmarkCollections = {};
      }
      const normKey = (u) => (typeof CORE?.normalizeBookmarkUrl === "function" ? CORE.normalizeBookmarkUrl(u) : String(u || "").toLowerCase());
      const uk = normKey(entryObj.url);
      for (const colName of colArr) {
        const key = Object.keys(this.settings.bookmarkCollections).find((k) => k.toLowerCase() === colName.toLowerCase()) || colName;
        if (!Array.isArray(this.settings.bookmarkCollections[key])) this.settings.bookmarkCollections[key] = [];
        if (!this.settings.bookmarkCollections[key].some((u) => normKey(u) === uk)) {
          this.settings.bookmarkCollections[key].push(entryObj.url);
          addedCollections.push(key);
        }
      }
      if (addedCollections.length > 0) await this.saveSettings().catch(() => {});
    }

    this.playSound?.("complete");
    await this.dispatchMutation({ paths: [bmPath], force: true });

    const liveView = this.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view || activeLeafView;
    if (
      this.settings?.bookmarkAutoFetchMetadata !== false &&
      liveView &&
      typeof liveView.enrichBookmarkMetadataAsync === "function"
    ) {
      liveView
        .enrichBookmarkMetadataAsync(entryObj, { forceRefresh: false, overwriteTitle: Boolean(parsed.titleIsAuto) })
        .catch(() => {});
    }

    const undoFn = async () => {
      const fNow = this.app.vault.getAbstractFileByPath(bmPath);
      if (createdFreshFile && fNow && typeof this.app.vault.delete === "function") {
        this.recordSelfWrite(bmPath);
        await this.app.vault.delete(fNow).catch(() => {});
      } else if (fNow && prevRaw !== null) {
        this.recordSelfWrite(bmPath);
        await this.app.vault.modify(fNow, prevRaw);
      }
      if (addedCollections.length > 0 && this.settings?.bookmarkCollections) {
        const normKey = (u) => (typeof CORE?.normalizeBookmarkUrl === "function" ? CORE.normalizeBookmarkUrl(u) : String(u || "").toLowerCase());
        const uk = normKey(entryObj.url);
        for (const colKey of addedCollections) {
          if (Array.isArray(this.settings.bookmarkCollections[colKey])) {
            this.settings.bookmarkCollections[colKey] = this.settings.bookmarkCollections[colKey].filter((u) => normKey(u) !== uk);
          }
        }
        await this.saveSettings().catch(() => {});
      }
      await this.dispatchMutation({ paths: [bmPath], force: true });
      new Notice(`Undid saving "${entryObj.title}"`);
    };

    const shortTitle = entryObj.title.length > 44 ? `${entryObj.title.slice(0, 43)}…` : entryObj.title;
    if (liveView && typeof liveView.showUndoToast === "function") {
      liveView.showUndoToast(`Saved "${shortTitle}" ✓`, undoFn);
    } else if (typeof document !== "undefined" && typeof document.createDocumentFragment === "function") {
      const frag = document.createDocumentFragment();
      const wrap = document.createElement("div");
      wrap.className = "at-bm-protocol-notice";
      const txt = document.createElement("span");
      txt.textContent = `Saved "${shortTitle}" to Bookmarks ✓ `;
      wrap.appendChild(txt);
      const uBtn = document.createElement("button");
      uBtn.type = "button";
      uBtn.className = "at-mini-btn ghost";
      uBtn.textContent = "Undo";
      uBtn.addEventListener("click", async () => {
        uBtn.disabled = true;
        await undoFn();
      });
      wrap.appendChild(uBtn);
      frag.appendChild(wrap);
      new Notice(frag, 6500);
    } else {
      new Notice(`Saved "${shortTitle}" to Bookmarks ✓`, 5000);
    }

    return { ok: true, mode: "saved", path: bmPath, bookmark: entryObj, undo: undoFn };
  }

  async activateStudioView(tab = null, forceFocus = true, opts = {}) {
    const soft = Boolean(opts && opts.soft);
    const requested = typeof tab === "string" ? tab.trim() : "";
    const isEnabled = (id) =>
      typeof CORE.isSpaceEnabled === "function" ? CORE.isSpaceEnabled(this.settings, id) : true;
    const requestedDisabled = Boolean(requested && !isEnabled(requested));
    const resolvedTab =
      typeof CORE.resolveLandingTab === "function"
        ? CORE.resolveLandingTab(this.settings, requested || this.settings.defaultTab)
        : requested || this.settings.defaultTab || "overview";

    let targetLeaf = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0] || null;

    if (!targetLeaf) {
      // Reuse existing 00-Home.md leaf or open a clean tab
      let homeLeaf = null;
      this.app.workspace.iterateAllLeaves((leaf) => {
        if (leaf.view?.file?.path === HOME_MD_PATH) {
          homeLeaf = leaf;
        }
      });
      targetLeaf = homeLeaf || this.app.workspace.getLeaf("tab");
      await targetLeaf.setViewState({ type: VIEW_TYPE_ATELIER, active: true });
    }

    const view = targetLeaf?.view || null;
    if (view) {
      if (requestedDisabled && !soft) {
        if (!isEnabled(view.activeTab)) {
          view.activeTab = resolvedTab;
          await view.render();
        }
      } else if (requested || !isEnabled(view.activeTab)) {
        view.activeTab = resolvedTab;
        await view.render();
      }
    }
    targetLeaf.setPinned(true);
    if (forceFocus) {
      this.app.workspace.setActiveLeaf(targetLeaf, { focus: true });
    } else {
      this.app.workspace.revealLeaf(targetLeaf);
    }
    if (requestedDisabled && !soft) {
      if (view && typeof view._showSpaceOffToast === "function") {
        view._showSpaceOffToast(requested);
      } else {
        const lbl = typeof CORE.getSpaceLabel === "function" ? CORE.getSpaceLabel(this.settings, requested) || requested : requested;
        new Notice(`${lbl} space is off`);
      }
      return null;
    }
    return view;
  }

  // ==========================================================================
  // 4. WORKSPACE LEAF HOOKS, PRE-15b EXTENSION ENTRY POINTS & NOTE-CANVAS COMPANION
  // ==========================================================================

  tagNoteContainer(rootEl, shouldStyle, mode = "", forceFromBlock = false) {
    if (!rootEl) return;
    const preset = this.getActivePaletteTokens();
    const viewContent = rootEl.classList?.contains("view-content") ? rootEl : rootEl.querySelector?.(".view-content");
    const targets = [];
    const srcEl = rootEl.classList?.contains("markdown-source-view") ? rootEl : rootEl.querySelector?.(".markdown-source-view");
    const prevEl = rootEl.classList?.contains("markdown-preview-view") ? rootEl : rootEl.querySelector?.(".markdown-preview-view");
    if (srcEl) targets.push(srcEl);
    if (prevEl) targets.push(prevEl);

    if (shouldStyle) {
      if (viewContent) {
        viewContent.classList.add("at-note-leaf");
        this._applyPaletteVarsToEl(viewContent, preset, { root: false });
        attachAtelierNoteScrollBlurs(viewContent);
      }
      for (const el of targets) {
        el.classList.add("atelier-note");
        el.dataset.atTagged = "1";
        if (mode) el.dataset.atelierMode = mode;
        this._applyPaletteVarsToEl(el, preset, { root: false });
      }
    } else if (!forceFromBlock) {
      if (viewContent) {
        detachAtelierNoteScrollBlurs(viewContent);
        viewContent.classList.remove("at-note-leaf");
        this._clearPaletteVarsFromEl(viewContent, false);
      }
      for (const el of targets) {
        if (el.dataset.atTagged === "1") {
          el.classList.remove("atelier-note");
          delete el.dataset.atTagged;
          delete el.dataset.atelierMode;
          this._clearPaletteVarsFromEl(el, false);
        }
      }
    }
  }

  /**
   * Base note cover banner entry point.
   * Defined on `AtelierHomePlugin.prototype` before `15b-living-notes.js` wraps it with
   * Optical Cover Studio treatments; delegates to `_renderNoteCoverBannerCore` in `15e-plugin-focus-tasks-vault.js`.
   */
  renderNoteCoverBanner(containerEl, file, fm = {}, mode = "", retryDepth = 0) {
    return this._renderNoteCoverBannerCore(containerEl, file, fm, mode, retryDepth);
  }

  /**
   * Base `atelier` fenced code-block processor entry point.
   * Defined on `AtelierHomePlugin.prototype` before `15b-living-notes.js` wraps it with
   * Living Notes v2 lenses & reflections; delegates to `_renderAtelierNoteBlockCore` in `15d-plugin-note-craft-export.js`.
   */
  async renderAtelierNoteBlock(source, el, ctx) {
    return this._renderAtelierNoteBlockCore(source, el, ctx);
  }

  async _readCanvasLinkInfo(canvasFile) {
    if (!canvasFile || !canvasFile.path) return { nodeCount: 0, linkedFiles: [] };
    const mtime = Number(canvasFile.stat?.mtime || 0);
    const cached = this._canvasLinkCache?.get(canvasFile.path);
    if (cached && cached.mtime === mtime) return cached.info;
    const raw = await this.app.vault.cachedRead(canvasFile).catch(() => "");
    const info = typeof CORE.extractCanvasLinkedPaths === "function"
      ? CORE.extractCanvasLinkedPaths(raw)
      : { nodeCount: 0, linkedFiles: [] };
    this._canvasLinkCache?.set(canvasFile.path, { mtime, info });
    return info;
  }

  _cleanLinkRef(ref) {
    return String(ref || "")
      .replace(/^\[\[|\]\]$/g, "")
      .split("|")[0]
      .trim();
  }

  _resolveVaultCanvasByRef(ref) {
    const clean = this._cleanLinkRef(ref);
    if (!clean) return null;
    const files = (this.app.vault.getFiles?.() || []).filter((f) => String(f.extension || "").toLowerCase() === "canvas");
    const withExt = clean.toLowerCase().endsWith(".canvas") ? clean : `${clean}.canvas`;
    const lower = withExt.toLowerCase();
    return (
      files.find((f) => f.path.toLowerCase() === lower) ||
      files.find((f) => f.path.toLowerCase().endsWith(`/${lower}`)) ||
      files.find((f) => f.name.toLowerCase() === lower || f.basename.toLowerCase() === clean.toLowerCase()) ||
      null
    );
  }

  async resolveNoteCanvasLink(noteFile, fm = {}) {
    if (!noteFile || !noteFile.path) {
      return { linkedCanvas: null, nodeCount: 0, inCanvasJson: false, inNoteFm: false };
    }
    const rawRef = String(fm.storyboard || fm.canvas || "").trim();
    let linkedCanvas = this._resolveVaultCanvasByRef(rawRef);
    let inNoteFm = Boolean(linkedCanvas);
    let inCanvasJson = false;
    let nodeCount = 0;

    if (linkedCanvas) {
      const info = await this._readCanvasLinkInfo(linkedCanvas);
      nodeCount = info.nodeCount || 0;
      inCanvasJson = info.linkedFiles.some((lf) => lf === noteFile.path);
      return { linkedCanvas, nodeCount, inCanvasJson, inNoteFm };
    }

    // Reverse lookup: any .canvas in the vault containing a file node pointing to noteFile.path
    const canvases = (this.app.vault.getFiles?.() || []).filter((f) => String(f.extension || "").toLowerCase() === "canvas");
    for (const cv of canvases) {
      const info = await this._readCanvasLinkInfo(cv);
      if (info.linkedFiles.some((lf) => lf === noteFile.path)) {
        linkedCanvas = cv;
        nodeCount = info.nodeCount || 0;
        inCanvasJson = true;
        break;
      }
    }
    return { linkedCanvas, nodeCount, inCanvasJson, inNoteFm };
  }

  async resolveCanvasLinkedNotes(canvasFile) {
    if (!canvasFile || !canvasFile.path) return { nodeCount: 0, notes: [] };
    const info = await this._readCanvasLinkInfo(canvasFile);
    const byPath = new Map();

    for (const lf of info.linkedFiles) {
      const af = this.app.vault.getAbstractFileByPath(lf);
      if (af && String(af.extension || "").toLowerCase() === "md") {
        byPath.set(af.path, { file: af, inCanvasJson: true, inNoteFm: false });
      }
    }

    const mdFiles = this.app.vault.getMarkdownFiles?.() || [];
    const cvPathLower = canvasFile.path.toLowerCase();
    const cvNameLower = canvasFile.name.toLowerCase();
    const cvBaseLower = canvasFile.basename.toLowerCase();

    for (const mf of mdFiles) {
      const fm = this.app.metadataCache?.getFileCache?.(mf)?.frontmatter || {};
      const ref = this._cleanLinkRef(fm.storyboard || fm.canvas || "").toLowerCase();
      if (!ref) continue;
      const refWithExt = ref.endsWith(".canvas") ? ref : `${ref}.canvas`;
      const matches =
        ref === cvPathLower ||
        refWithExt === cvPathLower ||
        ref === cvNameLower ||
        refWithExt === cvNameLower ||
        ref === cvBaseLower ||
        cvPathLower.endsWith(`/${refWithExt}`);
      if (matches) {
        const existing = byPath.get(mf.path);
        if (existing) existing.inNoteFm = true;
        else byPath.set(mf.path, { file: mf, inCanvasJson: false, inNoteFm: true });
      }
    }

    return { nodeCount: info.nodeCount || 0, notes: Array.from(byPath.values()) };
  }

  async linkNoteAndCanvas(noteFile, canvasFile, opts = {}) {
    if (!noteFile || !noteFile.path || !canvasFile || !canvasFile.path) return false;
    const wikiTarget = `[[${canvasFile.basename}.canvas]]`;

    // 1. Update note frontmatter (storyboard)
    this.recordSelfWrite(noteFile.path);
    if (this.app.fileManager?.processFrontMatter) {
      await this.app.fileManager.processFrontMatter(noteFile, (fm) => {
        fm.storyboard = wikiTarget;
      });
    }

    // 2. Ensure file node exists inside .canvas JSON
    if (typeof CORE.upsertCanvasFileNode === "function") {
      this.recordSelfWrite(canvasFile.path);
      await this.app.vault.process(canvasFile, (raw) => {
        const res = CORE.upsertCanvasFileNode(raw, noteFile.path);
        return res.changed ? res.jsonText : raw;
      });
      this._canvasLinkCache?.delete(canvasFile.path);
    }

    await this.dispatchMutation({
      paths: [noteFile.path, canvasFile.path],
      originView: opts.originView || null,
      force: true,
      fmPatches: { [noteFile.path]: { storyboard: wikiTarget } },
    });
    this.syncAllMarkdownLeaves(noteFile.path);
    this.syncAllCanvasLeaves(canvasFile.path);
    if (!opts.silent && typeof Notice === "function") {
      new Notice(`Linked ${noteFile.basename} ↔ ${canvasFile.basename}.canvas`);
    }
    return true;
  }

  async unlinkNoteAndCanvas(noteFile, canvasFile, opts = {}) {
    if (!noteFile || !noteFile.path) return false;
    const prevFm = this.app.metadataCache?.getFileCache?.(noteFile)?.frontmatter || {};
    const prevStoryboard = prevFm.storyboard ? String(prevFm.storyboard) : "";

    this.recordSelfWrite(noteFile.path);
    if (this.app.fileManager?.processFrontMatter) {
      await this.app.fileManager.processFrontMatter(noteFile, (fm) => {
        delete fm.storyboard;
        if (fm.canvas) delete fm.canvas;
      });
    }

    const paths = [noteFile.path];
    if (canvasFile && canvasFile.path && typeof CORE.removeCanvasFileNode === "function") {
      this.recordSelfWrite(canvasFile.path);
      await this.app.vault.process(canvasFile, (raw) => {
        const res = CORE.removeCanvasFileNode(raw, noteFile.path);
        return res.changed ? res.jsonText : raw;
      });
      this._canvasLinkCache?.delete(canvasFile.path);
      paths.push(canvasFile.path);
    }

    await this.dispatchMutation({
      paths,
      originView: opts.originView || null,
      force: true,
      fmPatches: { [noteFile.path]: { storyboard: "" } },
    });
    this.syncAllMarkdownLeaves(noteFile.path);
    if (canvasFile?.path) this.syncAllCanvasLeaves(canvasFile.path);

    if (!opts.silent && typeof Notice === "function") {
      new Notice(
        canvasFile
          ? `Unlinked ${noteFile.basename} from ${canvasFile.basename}.canvas`
          : `Unlinked canvas from ${noteFile.basename}`
      );
    }
    if (!opts.silent && canvasFile && (prevStoryboard || canvasFile)) {
      const activeStudio = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)[0]?.view;
      activeStudio?.showUndoToast?.("Canvas unlinked", async () => {
        await this.linkNoteAndCanvas(noteFile, canvasFile, { silent: true });
      });
    }
    return true;
  }

  findCompanionSplitLeaf(sourceFile, targetFile, activeSide = "note", sourceContainerEl = null) {
    if (!targetFile || !targetFile.path) return { splitLeaf: null, anyOtherPaneLeaf: null, sourceLeaf: null };
    const sourceType = activeSide === "note" ? "markdown" : "canvas";
    const targetType = activeSide === "note" ? "canvas" : "markdown";
    const sourceLeaves = this.app.workspace.getLeavesOfType?.(sourceType) || [];
    const targetLeaves = this.app.workspace.getLeavesOfType?.(targetType) || [];

    const sourceLeaf =
      (sourceContainerEl &&
        sourceLeaves.find(
          (l) =>
            l?.view?.containerEl === sourceContainerEl ||
            l?.view?.contentEl === sourceContainerEl ||
            l?.view?.containerEl?.contains?.(sourceContainerEl)
        )) ||
      sourceLeaves.find((l) => l === this.app.workspace.activeLeaf && l?.view?.file?.path === sourceFile?.path) ||
      sourceLeaves.find((l) => l?.view?.file?.path === sourceFile?.path) ||
      null;

    if (targetLeaves.length === 0) return { splitLeaf: null, anyOtherPaneLeaf: null, sourceLeaf };

    const matchingTargets = targetLeaves.filter((l) => l && l !== sourceLeaf && l?.view?.file?.path === targetFile.path);
    if (matchingTargets.length === 0) return { splitLeaf: null, anyOtherPaneLeaf: null, sourceLeaf };

    const isDifferentTabGroup = (tl) => {
      if (!sourceLeaf || !sourceLeaf.parent || !tl.parent) return tl !== sourceLeaf;
      return tl.parent !== sourceLeaf.parent;
    };

    const isActiveTabInGroup = (tl) => {
      const p = tl?.parent;
      if (!p || !Array.isArray(p.children) || typeof p.currentTab !== "number") return true;
      return p.children[p.currentTab] === tl;
    };

    let anyOtherPaneLeaf = null;
    for (const tl of matchingTargets) {
      if (!isDifferentTabGroup(tl)) continue;
      if (!anyOtherPaneLeaf) anyOtherPaneLeaf = tl;
      if (isActiveTabInGroup(tl)) {
        return { splitLeaf: tl, anyOtherPaneLeaf: tl, sourceLeaf };
      }
    }
    return { splitLeaf: null, anyOtherPaneLeaf, sourceLeaf };
  }

  refreshCompanionSplitButtons() {
    const syncBar = (bar) => {
      const btn = bar?.querySelector?.("[data-action='toggle-companion-split']");
      if (!btn) return;
      const side = btn.dataset.splitSide || "note";
      const srcPath = btn.dataset.sourcePath || "";
      const tgtPath = btn.dataset.targetPath || "";
      const srcFile = srcPath ? this.app?.vault?.getAbstractFileByPath?.(srcPath) : null;
      const tgtFile = tgtPath ? this.app?.vault?.getAbstractFileByPath?.(tgtPath) : null;
      if (!tgtFile) return;
      const { splitLeaf } = this.findCompanionSplitLeaf(srcFile, tgtFile, side, bar.closest?.(".view-content") || bar);
      const isOpen = Boolean(splitLeaf);
      const closedLabel = side === "canvas" ? "Split Note" : "Split View";
      btn.classList.toggle("is-split-open", isOpen);
      btn.setAttribute("aria-pressed", isOpen ? "true" : "false");
      btn.title = isOpen ? `Close split view (${tgtFile.basename})` : `Open ${tgtFile.basename} in split view`;
      if (isOpen) {
        if (typeof setAtButtonContent === "function") setAtButtonContent(btn, "close", "Close Split", { size: 11 });
        else btn.textContent = "Close Split";
      } else {
        btn.replaceChildren();
        btn.textContent = closedLabel;
      }
    };
    for (const bar of Array.from(document.querySelectorAll(".at-note-canvas-bar, .at-canvas-note-bar"))) {
      syncBar(bar);
    }
  }

  async openPairSideBySide(noteFile, canvasFile, activeSide = "note", opts = {}) {
    const sourceFile = activeSide === "note" ? noteFile : canvasFile;
    const targetFile = activeSide === "note" ? canvasFile : noteFile;
    if (!targetFile) return;
    const { splitLeaf, anyOtherPaneLeaf, sourceLeaf } = this.findCompanionSplitLeaf(
      sourceFile,
      targetFile,
      activeSide,
      opts.sourceContainerEl || null
    );
    if (opts.toggle && splitLeaf) {
      try {
        splitLeaf.detach?.();
      } catch (_) {}
      if (sourceLeaf) {
        try { this.app.workspace.setActiveLeaf(sourceLeaf, { focus: true }); } catch (_) {}
      }
      this.refreshCompanionSplitButtons();
      return;
    }
    if (splitLeaf || anyOtherPaneLeaf) {
      const targetLeaf = splitLeaf || anyOtherPaneLeaf;
      this.app.workspace.setActiveLeaf(targetLeaf, { focus: true });
      this.app.workspace.revealLeaf(targetLeaf);
      this.refreshCompanionSplitButtons();
      return;
    }
    const newSplitLeaf = this.app.workspace.getLeaf("split", "vertical");
    await newSplitLeaf.openFile(targetFile);
    this.refreshCompanionSplitButtons();
  }

  async createPairedCanvasForNote(noteFile) {
    if (!noteFile || !noteFile.path) return null;
    const folder =
      this.settings.storyboardsFolder ||
      (noteFile.path.toLowerCase().includes("/scripts/") ? "1-projects/content/STORYBOARD" : noteFile.parent?.path || "");
    const cleanDir = String(folder || "").replace(/^\/+|\/+$/g, "");
    if (cleanDir && !this.app.vault.getAbstractFileByPath(cleanDir)) {
      await this.app.vault.createFolder(cleanDir).catch(() => {});
    }
    const baseName = noteFile.basename.replace(/[\\/:*?"<>|]/g, " ").trim() || "Untitled";
    let candidatePath = cleanDir ? `${cleanDir}/${baseName}.canvas` : `${baseName}.canvas`;
    let n = 2;
    while (this.app.vault.getAbstractFileByPath(candidatePath)) {
      candidatePath = cleanDir ? `${cleanDir}/${baseName} ${n}.canvas` : `${baseName} ${n}.canvas`;
      n++;
    }

    const canvasObj =
      typeof CORE.buildMilanoteTemplateCanvas === "function"
        ? CORE.buildMilanoteTemplateCanvas("storyboard", baseName, { scriptPath: noteFile.path })
        : {
            nodes: [
              {
                id: `at-note-${Date.now().toString(36)}`,
                type: "file",
                file: noteFile.path,
                x: 0,
                y: 0,
                width: 420,
                height: 520,
                color: "2",
              },
            ],
            edges: [],
          };
    const jsonBody = `${JSON.stringify(canvasObj, null, 2)}\n`;
    this.recordSelfWrite(candidatePath);
    const created = await this.app.vault.create(candidatePath, jsonBody);
    await this.linkNoteAndCanvas(noteFile, created, { silent: true });
    if (typeof Notice === "function") new Notice(`Created & linked ${created.basename}.canvas`);
    return created;
  }

  openCanvasNoteLinkPicker({ mode = "canvas", sourceFile }) {
    if (!sourceFile || !sourceFile.path) return;
    document.querySelectorAll("dialog.at-link-picker-dialog").forEach((d) => {
      try { d.close?.(); } catch (_) {}
      d.remove();
    });

    const isPickingCanvas = mode === "canvas";
    const candidates = isPickingCanvas
      ? (this.app.vault.getFiles?.() || [])
          .filter((f) => String(f.extension || "").toLowerCase() === "canvas")
          .sort((a, b) => (b.stat?.mtime || 0) - (a.stat?.mtime || 0))
      : (this.app.vault.getMarkdownFiles?.() || [])
          .filter((f) => !f.path.startsWith("4-archives/") && !f.path.startsWith("Templates/"))
          .sort((a, b) => (b.stat?.mtime || 0) - (a.stat?.mtime || 0));

    const dialog = document.createElement("dialog");
    dialog.className = "at-link-picker-dialog modal atelier-modal";
    const preset = this.getActivePaletteTokens();
    dialog.style.setProperty("--at-accent", preset.accent);
    dialog.style.setProperty("--at-accent-soft", preset.soft);

    const closeDlg = () => {
      try { dialog.close?.(); } catch (_) {}
      dialog.remove();
    };
    dialog.addEventListener("cancel", (e) => { e.preventDefault(); closeDlg(); });
    dialog.addEventListener("click", (e) => { if (e.target === dialog) closeDlg(); });

    const frame = document.createElement("div");
    frame.className = "at-lp-frame";
    dialog.appendChild(frame);

    const head = document.createElement("div");
    head.className = "at-lp-head";
    head.createDiv({
      cls: "at-lp-title",
      text: isPickingCanvas ? `Link Canvas to "${sourceFile.basename}"` : `Link Note to "${sourceFile.basename}.canvas"`,
    });
    const closeB = document.createElement("button");
    closeB.type = "button";
    closeB.className = "at-cp-close-btn";
    closeB.setAttribute("aria-label", "Close");
    if (typeof mountAtIcon === "function") mountAtIcon(closeB, "close", { size: 13 });
    else closeB.textContent = "×";
    closeB.addEventListener("click", closeDlg);
    head.appendChild(closeB);
    frame.appendChild(head);

    const searchRow = document.createElement("div");
    searchRow.className = "at-lp-search-row";
    const searchInp = document.createElement("input");
    searchInp.type = "search";
    searchInp.className = "at-cp-inp";
    searchInp.placeholder = isPickingCanvas ? "Filter vault .canvas boards…" : "Filter vault notes…";
    searchRow.appendChild(searchInp);

    if (isPickingCanvas) {
      const createBtn = document.createElement("button");
      createBtn.type = "button";
      createBtn.className = "at-action-btn accent";
      createBtn.textContent = "+ New Canvas";
      createBtn.addEventListener("click", async () => {
        createBtn.disabled = true;
        try {
          const cv = await this.createPairedCanvasForNote(sourceFile);
          closeDlg();
          if (cv) await this.openPairSideBySide(sourceFile, cv, "note");
        } finally {
          if (createBtn.isConnected) createBtn.disabled = false;
        }
      });
      searchRow.appendChild(createBtn);
    }
    frame.appendChild(searchRow);

    const listEl = document.createElement("div");
    listEl.className = "at-lp-list";
    frame.appendChild(listEl);

    const renderList = () => {
      listEl.replaceChildren();
      const q = searchInp.value.trim().toLowerCase();
      const matches = candidates
        .filter((f) => !q || f.basename.toLowerCase().includes(q) || f.path.toLowerCase().includes(q))
        .slice(0, 60);
      if (matches.length === 0) {
        listEl.createDiv({ cls: "at-lp-empty", text: isPickingCanvas ? "No matching .canvas boards." : "No matching notes." });
        return;
      }
      for (const target of matches) {
        const row = document.createElement("button");
        row.type = "button";
        row.className = "at-lp-row";
        row.createSpan({ cls: "at-lp-row-name", text: isPickingCanvas ? `${target.basename}.canvas` : target.basename });
        row.createSpan({ cls: "at-lp-row-path", text: target.parent?.path || "/" });
        row.addEventListener("click", async () => {
          row.disabled = true;
          try {
            if (isPickingCanvas) await this.linkNoteAndCanvas(sourceFile, target);
            else await this.linkNoteAndCanvas(target, sourceFile);
            closeDlg();
          } finally {
            if (row.isConnected) row.disabled = false;
          }
        });
        listEl.appendChild(row);
      }
    };
    searchInp.addEventListener("input", renderList);
    renderList();

    document.body.appendChild(dialog);
    try { dialog.showModal(); } catch (_) { dialog.setAttribute("open", "open"); }
    setTimeout(() => searchInp.focus(), 20);
  }

  async renderNoteCanvasCompanionBar(containerEl, file, fm = {}, inferredMode = "") {
    if (!containerEl) return;
    const removeExisting = () => {
      for (const el of Array.from(containerEl.querySelectorAll(".at-note-canvas-bar"))) el.remove();
    };
    if (!file || file.extension !== "md") {
      removeExisting();
      return;
    }
    const pLower = String(file.path || "").toLowerCase();
    if (
      pLower.startsWith("4-archives/") ||
      pLower.startsWith("templates/") ||
      pLower.startsWith("3-resources/integrations/")
    ) {
      removeExisting();
      return;
    }

    const linkInfo = await this.resolveNoteCanvasLink(file, fm);
    const showUnlinkedPrompt =
      !linkInfo.linkedCanvas &&
      ["script", "project", "concept", "goal"].includes(String(inferredMode || "").toLowerCase());

    if (!linkInfo.linkedCanvas && !showUnlinkedPrompt) {
      removeExisting();
      return;
    }

    const sig = linkInfo.linkedCanvas
      ? `linked:${file.path}:${linkInfo.linkedCanvas.path}:${linkInfo.nodeCount}:${linkInfo.inCanvasJson ? 1 : 0}:${linkInfo.inNoteFm ? 1 : 0}`
      : `unlinked:${file.path}:${inferredMode}`;

    const panes = [];
    const srcSizer = containerEl.querySelector?.(".markdown-source-view .cm-sizer");
    if (srcSizer) panes.push(srcSizer);
    const prevSizer = containerEl.querySelector?.(".markdown-preview-view .markdown-preview-sizer");
    if (prevSizer) panes.push(prevSizer);
    if (panes.length === 0) return;

    const preset = this.getActivePaletteTokens();

    for (const sizer of panes) {
      const existing = sizer.querySelector?.(":scope > .at-note-canvas-bar");
      if (existing && existing.dataset.canvasBarSig === sig) {
        this.refreshCompanionSplitButtons();
        continue;
      }
      if (existing) existing.remove();

      const bar = document.createElement("div");
      bar.className = `at-note-canvas-bar${linkInfo.linkedCanvas ? " is-linked" : " is-unlinked"}`;
      bar.dataset.canvasBarSig = sig;
      bar.style.setProperty("--at-accent", preset.accent);
      bar.style.setProperty("--at-accent-soft", preset.soft);

      const lead = document.createElement("div");
      lead.className = "at-ncb-lead";
      const iconHost = document.createElement("span");
      iconHost.className = "at-ncb-icon";
      if (typeof mountAtIcon === "function") mountAtIcon(iconHost, "canvas", { size: 13, accent: Boolean(linkInfo.linkedCanvas) });
      lead.appendChild(iconHost);

      if (linkInfo.linkedCanvas) {
        const cv = linkInfo.linkedCanvas;
        const lbl = document.createElement("span");
        lbl.className = "at-ncb-title";
        lbl.textContent = cv.basename;
        lead.appendChild(lbl);

        const meta = document.createElement("span");
        meta.className = "at-ncb-meta";
        const cardTxt = linkInfo.nodeCount > 0 ? `${linkInfo.nodeCount} cards` : "Blank canvas";
        meta.textContent = linkInfo.inCanvasJson && linkInfo.inNoteFm ? `${cardTxt} · Dual-linked` : cardTxt;
        lead.appendChild(meta);
        bar.appendChild(lead);

        const acts = document.createElement("div");
        acts.className = "at-ncb-acts";

        const openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = "at-ncb-btn is-accent";
        openBtn.textContent = "Open Canvas";
        openBtn.addEventListener("click", () => this.app.workspace.getLeaf("tab").openFile(cv));
        acts.appendChild(openBtn);

        const { splitLeaf: openCanvasSplit } = this.findCompanionSplitLeaf(file, cv, "note", containerEl);
        const isSplitOpen = Boolean(openCanvasSplit);
        const splitBtn = document.createElement("button");
        splitBtn.type = "button";
        splitBtn.className = `at-ncb-btn${isSplitOpen ? " is-split-open" : ""}`;
        splitBtn.dataset.action = "toggle-companion-split";
        splitBtn.dataset.splitSide = "note";
        splitBtn.dataset.sourcePath = file.path;
        splitBtn.dataset.targetPath = cv.path;
        splitBtn.setAttribute("aria-pressed", isSplitOpen ? "true" : "false");
        splitBtn.title = isSplitOpen ? `Close split view (${cv.basename})` : `Open ${cv.basename} in split view`;
        if (isSplitOpen) {
          if (typeof setAtButtonContent === "function") setAtButtonContent(splitBtn, "close", "Close Split", { size: 11 });
          else splitBtn.textContent = "Close Split";
        } else {
          splitBtn.textContent = "Split View";
        }
        splitBtn.addEventListener("click", () =>
          this.openPairSideBySide(file, cv, "note", { toggle: true, sourceContainerEl: containerEl })
        );
        acts.appendChild(splitBtn);

        if (!linkInfo.inCanvasJson || !linkInfo.inNoteFm) {
          const syncBtn = document.createElement("button");
          syncBtn.type = "button";
          syncBtn.className = "at-ncb-btn";
          syncBtn.textContent = "Sync Dual Link";
          syncBtn.addEventListener("click", () => this.linkNoteAndCanvas(file, cv));
          acts.appendChild(syncBtn);
        }

        const unlinkBtn = document.createElement("button");
        unlinkBtn.type = "button";
        unlinkBtn.className = "at-ncb-btn is-ghost";
        unlinkBtn.textContent = "Unlink";
        unlinkBtn.addEventListener("click", () => this.unlinkNoteAndCanvas(file, cv));
        acts.appendChild(unlinkBtn);

        bar.appendChild(acts);
      } else {
        const lbl = document.createElement("span");
        lbl.className = "at-ncb-meta";
        lbl.textContent = "No storyboard canvas linked";
        lead.appendChild(lbl);
        bar.appendChild(lead);

        const acts = document.createElement("div");
        acts.className = "at-ncb-acts";
        const linkBtn = document.createElement("button");
        linkBtn.type = "button";
        linkBtn.className = "at-ncb-btn";
        linkBtn.textContent = "+ Link Canvas";
        linkBtn.addEventListener("click", () => this.openCanvasNoteLinkPicker({ mode: "canvas", sourceFile: file }));
        acts.appendChild(linkBtn);

        const newBtn = document.createElement("button");
        newBtn.type = "button";
        newBtn.className = "at-ncb-btn is-accent";
        newBtn.textContent = "+ New Canvas";
        newBtn.addEventListener("click", async () => {
          const cv = await this.createPairedCanvasForNote(file);
          if (cv) await this.openPairSideBySide(file, cv, "note");
        });
        acts.appendChild(newBtn);
        bar.appendChild(acts);
      }

      const propsBar = sizer.querySelector?.(":scope > .at-note-properties-bar");
      const legacyMeta = sizer.querySelector?.(":scope > .metadata-container");
      if (propsBar && propsBar.nextSibling) sizer.insertBefore(bar, propsBar.nextSibling);
      else if (propsBar) sizer.appendChild(bar);
      else if (legacyMeta && legacyMeta.nextSibling) sizer.insertBefore(bar, legacyMeta.nextSibling);
      else sizer.prepend(bar);
    }
  }

  async renderCanvasNoteCompanionBar(containerEl, canvasFile) {
    if (!containerEl) return;
    const host =
      containerEl.querySelector?.(".canvas-wrapper") ||
      containerEl.querySelector?.(".view-content") ||
      containerEl;
    const existing = host.querySelector?.(":scope > .at-canvas-note-bar");
    if (!canvasFile || canvasFile.extension !== "canvas") {
      if (existing) existing.remove();
      return;
    }

    const { nodeCount, notes } = await this.resolveCanvasLinkedNotes(canvasFile);
    const sig = `${canvasFile.path}|${nodeCount}|${notes.map((n) => `${n.file.path}:${n.inCanvasJson ? 1 : 0}:${n.inNoteFm ? 1 : 0}`).join(",")}`;
    if (existing && existing.dataset.canvasNoteSig === sig) {
      this.refreshCompanionSplitButtons();
      return;
    }
    if (existing) existing.remove();

    const preset = this.getActivePaletteTokens();
    const bar = document.createElement("div");
    bar.className = "at-canvas-note-bar";
    bar.dataset.canvasNoteSig = sig;
    bar.style.setProperty("--at-accent", preset.accent);
    bar.style.setProperty("--at-accent-soft", preset.soft);

    const lead = document.createElement("div");
    lead.className = "at-cnb-lead";
    const iconHost = document.createElement("span");
    iconHost.className = "at-ncb-icon";
    if (typeof mountAtIcon === "function") mountAtIcon(iconHost, "note", { size: 13, accent: notes.length > 0 });
    lead.appendChild(iconHost);

    if (notes.length > 0) {
      const primary = notes[0];
      const titleBtn = document.createElement("button");
      titleBtn.type = "button";
      titleBtn.className = "at-cnb-note-pill";
      titleBtn.textContent = primary.file.basename;
      titleBtn.title = `Open ${primary.file.path}`;
      titleBtn.addEventListener("click", () => this.app.workspace.getLeaf("tab").openFile(primary.file));
      lead.appendChild(titleBtn);

      if (notes.length > 1) {
        lead.createSpan({ cls: "at-ncb-meta", text: `+${notes.length - 1} more` });
      } else {
        lead.createSpan({
          cls: "at-ncb-meta",
          text: primary.inCanvasJson && primary.inNoteFm ? "Dual-linked" : "Linked note",
        });
      }
      bar.appendChild(lead);

      const acts = document.createElement("div");
      acts.className = "at-ncb-acts";

      const { splitLeaf: openNoteSplit } = this.findCompanionSplitLeaf(canvasFile, primary.file, "canvas", containerEl);
      const isNoteSplitOpen = Boolean(openNoteSplit);
      const splitBtn = document.createElement("button");
      splitBtn.type = "button";
      splitBtn.className = `at-ncb-btn is-accent${isNoteSplitOpen ? " is-split-open" : ""}`;
      splitBtn.dataset.action = "toggle-companion-split";
      splitBtn.dataset.splitSide = "canvas";
      splitBtn.dataset.sourcePath = canvasFile.path;
      splitBtn.dataset.targetPath = primary.file.path;
      splitBtn.setAttribute("aria-pressed", isNoteSplitOpen ? "true" : "false");
      splitBtn.title = isNoteSplitOpen
        ? `Close split view (${primary.file.basename})`
        : `Open ${primary.file.basename} in split view`;
      if (isNoteSplitOpen) {
        if (typeof setAtButtonContent === "function") setAtButtonContent(splitBtn, "close", "Close Split", { size: 11 });
        else splitBtn.textContent = "Close Split";
      } else {
        splitBtn.textContent = "Split Note";
      }
      splitBtn.addEventListener("click", () =>
        this.openPairSideBySide(primary.file, canvasFile, "canvas", { toggle: true, sourceContainerEl: containerEl })
      );
      acts.appendChild(splitBtn);

      if (!primary.inCanvasJson || !primary.inNoteFm) {
        const syncBtn = document.createElement("button");
        syncBtn.type = "button";
        syncBtn.className = "at-ncb-btn";
        syncBtn.textContent = "Sync Dual Link";
        syncBtn.addEventListener("click", () => this.linkNoteAndCanvas(primary.file, canvasFile));
        acts.appendChild(syncBtn);
      }

      const linkMoreBtn = document.createElement("button");
      linkMoreBtn.type = "button";
      linkMoreBtn.className = "at-ncb-btn";
      linkMoreBtn.textContent = "+ Link";
      linkMoreBtn.addEventListener("click", () => this.openCanvasNoteLinkPicker({ mode: "note", sourceFile: canvasFile }));
      acts.appendChild(linkMoreBtn);

      const unlinkBtn = document.createElement("button");
      unlinkBtn.type = "button";
      unlinkBtn.className = "at-ncb-btn is-ghost";
      unlinkBtn.textContent = "Unlink";
      unlinkBtn.addEventListener("click", () => this.unlinkNoteAndCanvas(primary.file, canvasFile));
      acts.appendChild(unlinkBtn);

      bar.appendChild(acts);
    } else {
      lead.createSpan({ cls: "at-ncb-meta", text: "No linked note" });
      bar.appendChild(lead);
      const acts = document.createElement("div");
      acts.className = "at-ncb-acts";
      const linkBtn = document.createElement("button");
      linkBtn.type = "button";
      linkBtn.className = "at-ncb-btn is-accent";
      linkBtn.textContent = "+ Link Note";
      linkBtn.addEventListener("click", () => this.openCanvasNoteLinkPicker({ mode: "note", sourceFile: canvasFile }));
      acts.appendChild(linkBtn);
      bar.appendChild(acts);
    }

    host.appendChild(bar);
  }

  async syncAtelierCanvasLeaf(leaf) {
    if (!leaf || !leaf.view || typeof leaf.view.getViewType !== "function" || leaf.view.getViewType() !== "canvas") return;
    const container = leaf.view.containerEl || leaf.view.contentEl;
    if (!container) return;
    const file = leaf.view.file;
    if (!file || file.extension !== "canvas") {
      this.renderCanvasNoteCompanionBar(container, null);
      return;
    }
    await this.renderCanvasNoteCompanionBar(container, file);
  }

  syncAllCanvasLeaves(targetPath = "") {
    if (!this.app?.workspace?.getLeavesOfType) return;
    const leaves = this.app.workspace.getLeavesOfType("canvas") || [];
    for (const leaf of leaves) {
      if (targetPath && leaf?.view?.file?.path !== targetPath) continue;
      this.syncAtelierCanvasLeaf(leaf);
    }
  }

  syncAtelierLeaf(leaf) {
    if (!leaf || !leaf.view || typeof leaf.view.getViewType !== "function") return;
    const vt = leaf.view.getViewType();
    if (vt === "markdown") return this.syncAtelierNoteLeaf(leaf);
    if (vt === "canvas") return this.syncAtelierCanvasLeaf(leaf);
  }

  async syncAtelierNoteLeaf(leaf) {
    if (!leaf || !leaf.view || typeof leaf.view.getViewType !== "function" || leaf.view.getViewType() !== "markdown") return;
    const container = leaf.view.containerEl || leaf.view.contentEl;
    if (!container) return;
    const file = leaf.view.file;
    if (!file || file.extension !== "md") {
      this.tagNoteContainer(container, false);
      this.renderNoteCoverBanner(container, null, {});
      this.renderNoteCraftActionBar(container, null);
      this.renderLegacyUpgradeBanner(container, null, null);
      this.renderBookNoteCompanionBar(container, null, "", {});
      this.renderDailyScaffoldBar(container, null, "", "", false, false);
      this.renderNoteCanvasCompanionBar(container, null, {});
      this.renderNotePropertiesBar(container, null, {});
      return;
    }

    const fm = this.app.metadataCache?.getFileCache?.(file)?.frontmatter || {};
    const rawCss = fm.cssclasses ?? fm.cssclass ?? [];
    const fmCss = (Array.isArray(rawCss) ? rawCss : String(rawCss).split(/[,\s]+/))
      .map((s) => String(s || "").trim().toLowerCase())
      .filter(Boolean);

    if (file.path === HOME_MD_PATH || fmCss.includes("atelier-home")) {
      this.tagNoteContainer(container, false);
      this.renderNoteCoverBanner(container, null, {});
      this.renderNoteCraftActionBar(container, null);
      this.renderLegacyUpgradeBanner(container, null, null);
      this.renderBookNoteCompanionBar(container, null, "", {});
      this.renderDailyScaffoldBar(container, null, "", "", false, false);
      this.renderNoteCanvasCompanionBar(container, null, {});
      this.renderNotePropertiesBar(container, null, {});
      return;
    }

    const hasCssClass = fmCss.includes("atelier-note");
    const fmType = String(fm.type || "").toLowerCase().trim();
    const atelierTypes = new Set([
      "project",
      "goal",
      "area",
      "daily",
      "weekly",
      "monthly",
      "quarterly",
      "yearly",
      "script",
      "book",
      "concept",
      "jots",
    ]);
    const hasAtelierType = atelierTypes.has(fmType);
    const pLower = String(file.path || "").toLowerCase();
    const inferredMode = hasAtelierType
      ? fmType
      : pLower.includes("/scripts/")
      ? "script"
      : pLower.startsWith("0-planning/0-goals/")
      ? "goal"
      : pLower.startsWith("2-areas/")
      ? "area"
      : pLower.startsWith("0-planning/1-daily/")
      ? "daily"
      : pLower.startsWith("3-resources/books/")
      ? "book"
      : pLower.startsWith("1-projects/")
      ? "project"
      : "";

    const fastStyle = Boolean(hasCssClass || hasAtelierType || this.settings.styleAllVaultNotes);
    if (fastStyle) {
      this.tagNoteContainer(container, true, inferredMode);
    }

    const seq = (this._leafSyncSeq.get(leaf) || 0) + 1;
    this._leafSyncSeq.set(leaf, seq);
    const raw = await this.app.vault.cachedRead(file).catch(() => "");
    if (this._leafSyncSeq.get(leaf) !== seq || leaf.view?.file?.path !== file.path) return;

    const hasAtelierBlock = /```atelier\b/i.test(raw);
    const shouldStyle = Boolean(fastStyle || hasAtelierBlock);
    this.tagNoteContainer(container, shouldStyle, inferredMode || (hasAtelierBlock ? "note" : ""));

    const p = file.path || "";
    const skipLegacy =
      p.startsWith("4-archives/") ||
      p.startsWith("assets/") ||
      p.startsWith("scripts/") ||
      p.startsWith("3-resources/Books/") ||
      p.startsWith("3-resources/Integrations/Synced/");
    const maybeLegacy =
      !skipLegacy &&
      (raw.includes("scripts/dataview/views/") || raw.includes("meta-bind-button") || raw.includes("<js-todo-callout>"));
    const legacyInfo = maybeLegacy ? CORE.detectLegacyObsiBrainBlocks(raw, p) : { hasLegacy: false, count: 0, mode: "" };
    const parsedRawFm = raw && typeof CORE.parseFrontmatter === "function" ? CORE.parseFrontmatter(raw) : null;
    const parsedFm =
      fm && Object.keys(fm).filter((k) => k.toLowerCase() !== "position").length > 0
        ? fm
        : parsedRawFm || {};
    const coverFm =
      parsedRawFm && (Object.keys(parsedRawFm).length > 0 || /^---\r?\n/.test(raw))
        ? parsedRawFm
        : parsedFm;
    this.renderNoteCoverBanner(container, file, coverFm, inferredMode);
    this.renderNoteCraftActionBar(container, file, raw, parsedFm, inferredMode, hasAtelierBlock);
    this.renderLegacyUpgradeBanner(container, file, legacyInfo);
    if (inferredMode === "book") {
      this.renderBookNoteCompanionBar(container, file, raw, fm);
    } else {
      this.renderBookNoteCompanionBar(container, null, "", {});
    }
    if (shouldStyle) {
      this.renderNotePropertiesBar(container, file, parsedFm, inferredMode, 0, raw);
      this.renderNoteCanvasCompanionBar(container, file, parsedFm, inferredMode);
      this.renderDailyScaffoldBar(container, file, raw, inferredMode, hasAtelierBlock, legacyInfo.hasLegacy);
    } else {
      this._clearNotePropertiesEnhancements(container);
      this.renderNoteCanvasCompanionBar(container, file, fm, inferredMode);
      this.renderDailyScaffoldBar(container, file, raw, inferredMode, hasAtelierBlock, legacyInfo.hasLegacy);
    }
  }

  syncAllMarkdownLeaves(targetPath = "") {
    if (!this.app?.workspace?.getLeavesOfType) return;
    const leaves = this.app.workspace.getLeavesOfType("markdown") || [];
    for (const leaf of leaves) {
      if (targetPath && leaf?.view?.file?.path !== targetPath) continue;
      this.syncAtelierNoteLeaf(leaf);
    }
    const nextCloak = this.settings?.cloakMachineComments !== false;
    if (this._lastCloakPref !== undefined && this._lastCloakPref !== nextCloak) {
      this._lastCloakPref = nextCloak;
      this.refreshMarkdownCloaking(targetPath);
    }
  }

  // ==========================================================================
  // 5. STREAMLINED NOTE PROPERTIES BAR & FRONTMATTER HYGIENE
  // ==========================================================================

  async updateNoteFrontmatterFields(file, patch) {
    if (!file || !file.path || !patch || typeof patch !== "object") return;
    const prev = this._fmOverrides.get(file.path)?.patch || {};
    this._fmOverrides.set(file.path, { patch: Object.assign({}, prev, patch), at: Date.now() });
    this.recordSelfWrite(file.path);
    try {
      if (this.app?.fileManager?.processFrontMatter) {
        await this.app.fileManager.processFrontMatter(file, (fm) => {
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined) delete fm[k];
            else fm[k] = v;
          }
        });
      } else if (this.app?.vault?.process) {
        await this.app.vault.process(file, (raw) => {
          let next = raw;
          const scalars = {};
          for (const [k, v] of Object.entries(patch)) {
            if (Array.isArray(v) && typeof CORE.patchFrontmatterArrayKey === "function") {
              next = CORE.patchFrontmatterArrayKey(next, k, v);
            } else {
              scalars[k] = v;
            }
          }
          if (Object.keys(scalars).length > 0 && typeof CORE.patchFrontmatterScalarKeys === "function") {
            next = CORE.patchFrontmatterScalarKeys(next, scalars);
          }
          return next;
        });
      }
      this.recordSelfWrite(file.path);
      await this.dispatchMutation({
        paths: [file.path],
        fmPatches: { [file.path]: patch },
      });
    } catch (_) {}
  }

  async applyNoteHygieneCleanup(containerEl, file, fixOrList, inferredMode = "") {
    if (!file || !file.path || typeof CORE.applyNoteHygieneFix !== "function") return null;
    const prevMd = await this.app.vault.read(file).catch(() => "");
    if (!prevMd) return null;
    const res = CORE.applyNoteHygieneFix(prevMd, fixOrList, { path: file.path });
    if (!res || !res.changed) return res;

    this._propsUndoSnapshots.set(file.path, {
      prevMd,
      summary: res.summary || `Cleaned ${res.appliedCount} item(s)`,
      at: Date.now(),
    });
    this._fmOverrides.delete(file.path);
    this.recordSelfWrite(file.path);
    await this.app.vault.process(file, () => res.markdown);
    this.recordSelfWrite(file.path);

    const nextFm = typeof CORE.parseFrontmatter === "function" ? CORE.parseFrontmatter(res.markdown) : {};
    // Remove pruned native rows immediately in DOM before Obsidian re-renders metadata-container
    const fixes = Array.isArray(fixOrList) ? fixOrList : [fixOrList];
    const droppedKeys = new Set();
    for (const fx of fixes) {
      if ((fx?.kind === "dedupe-type" || fx?.kind === "prune-empty") && Array.isArray(fx.keys)) {
        for (const k of fx.keys) droppedKeys.add(String(k || "").toLowerCase());
      }
    }
    if (droppedKeys.size > 0 && containerEl) {
      for (const row of Array.from(containerEl.querySelectorAll(".metadata-property"))) {
        const rk = (
          row.getAttribute("data-property-key") ||
          row.querySelector(".metadata-property-key-input")?.value ||
          ""
        ).trim().toLowerCase();
        if (droppedKeys.has(rk)) row.remove();
      }
    }
    // Optimistic UI update immediately after vault.process (never wait on studio refresh)
    this.renderNotePropertiesBar(containerEl, file, nextFm, inferredMode, 0, res.markdown);
    if (typeof Notice === "function") new Notice(`Cleaned: ${res.summary}`);
    await this.dispatchMutation({ paths: [file.path], force: true });
    return res;
  }

  async undoNoteHygieneCleanup(containerEl, file, inferredMode = "") {
    if (!file || !file.path) return false;
    const snap = this._propsUndoSnapshots.get(file.path);
    if (!snap || !snap.prevMd) return false;
    this._propsUndoSnapshots.delete(file.path);
    this._fmOverrides.delete(file.path);
    this.recordSelfWrite(file.path);
    await this.app.vault.process(file, () => snap.prevMd);
    this.recordSelfWrite(file.path);
    const prevFm = typeof CORE.parseFrontmatter === "function" ? CORE.parseFrontmatter(snap.prevMd) : {};
    this.renderNotePropertiesBar(containerEl, file, prevFm, inferredMode, 0, snap.prevMd);
    if (typeof Notice === "function") new Notice("Restored previous frontmatter");
    await this.dispatchMutation({ paths: [file.path], force: true });
    return true;
  }

  _clearNotePropertiesEnhancements(rootEl) {
    if (!rootEl) return;
    for (const el of Array.from(rootEl.querySelectorAll(".at-props-bar, .at-props-footer"))) {
      el.remove();
    }
    for (const mc of Array.from(rootEl.querySelectorAll(".metadata-container.at-props-enhanced"))) {
      mc.classList.remove(
        "at-props-enhanced",
        "at-props-streamlined",
        "at-props-compact",
        "is-at-expanded",
        "is-at-quiet",
        "at-props-hide-empty",
        "at-props-hide-system",
        "is-at-show-empty",
        "is-at-show-system"
      );
      delete mc.dataset.atPropsPath;
      delete mc.dataset.atPropsSig;
      const obs = this._propsObservedEls?.get(mc);
      if (obs) {
        try { obs.disconnect(); } catch (_) {}
        this._propsObservers?.delete(obs);
        this._propsObservedEls.delete(mc);
      }
      for (const row of Array.from(mc.querySelectorAll(".metadata-property"))) {
        delete row.dataset.atPropTier;
        delete row.dataset.atPropSpan;
      }
    }
  }

  _stampMetadataPropertyRows(metaEl, analysis) {
    if (!metaEl || !analysis) return;
    const rows = Array.from(metaEl.querySelectorAll(".metadata-property"));
    const keyMeta = analysis.keyMeta || {};
    for (const row of rows) {
      const rawKey =
        row.getAttribute("data-property-key") ||
        row.querySelector(".metadata-property-key-input")?.value ||
        row.querySelector(".metadata-property-key")?.textContent ||
        "";
      const lk = String(rawKey || "").trim().toLowerCase();
      const info = lk ? keyMeta[lk] : null;
      if (info) {
        if (row.dataset.atPropTier !== info.tier) row.dataset.atPropTier = info.tier;
        if (row.dataset.atPropSpan !== info.span) row.dataset.atPropSpan = info.span;
      } else {
        // Newly added / unrecognized property stays immediately visible and editable
        if (row.dataset.atPropTier !== "active") row.dataset.atPropTier = "active";
        if (row.dataset.atPropSpan !== "half") row.dataset.atPropSpan = "half";
      }
    }
  }

  renderNotePropertiesBar(containerEl, file, fm = {}, inferredMode = "", retryDepth = 0, rawMd = "") {
    if (!containerEl) return;
    const modePref = this.settings?.notePropertiesMode || "streamlined";
    if (!file || modePref === "native" || typeof CORE.analyzeNoteProperties !== "function") {
      this._clearNotePropertiesEnhancements(containerEl);
      return;
    }

    const mergedFm = Object.assign({}, fm || {}, this.getFmOverride(file.path) || {});
    const todayStr =
      typeof window !== "undefined" && typeof window.moment === "function"
        ? window.moment().format("YYYY-MM-DD")
        : new Date().toISOString().slice(0, 10);
    const bookBarShowsAuthor =
      inferredMode === "book" && Boolean(containerEl.querySelector?.(":scope > .at-book-note-bar .at-bnb-kicker"));

    // Collect vault .canvas files once for smart storyboard linking on script notes
    const canvases =
      inferredMode === "script" && typeof this.app?.vault?.getFiles === "function"
        ? this.app.vault
            .getFiles()
            .filter((f) => f && f.extension === "canvas" && !String(f.path || "").startsWith("4-archives/"))
            .map((f) => ({ path: f.path, name: f.basename }))
        : [];

    const analysis = CORE.analyzeNoteProperties(mergedFm, {
      mode: inferredMode,
      basename: file.basename || "",
      path: file.path || "",
      todayStr,
      bookBarShowsAuthor,
      channels: this.settings?.channels || [],
      rawMd: typeof rawMd === "string" ? rawMd : "",
      canvases,
    });

    if (analysis.totalCount === 0) {
      this._clearNotePropertiesEnhancements(containerEl);
      return;
    }

    const metaContainers = Array.from(containerEl.querySelectorAll(".metadata-container"));
    if (metaContainers.length === 0) {
      // Obsidian may mount .metadata-container asynchronously one frame after leaf switch
      if (retryDepth < 2 && !this._unloaded) {
        setTimeout(() => {
          if (this._unloaded || !containerEl.isConnected) return;
          this.renderNotePropertiesBar(containerEl, file, fm, inferredMode, retryDepth + 1, rawMd);
        }, 90);
      }
      return;
    }

    const hideEmpty = this.settings?.hideEmptyProperties !== false;
    const hideSystem = this.settings?.hideSystemProperties !== false;
    const preset = this.getActivePaletteTokens();
    const isExpanded =
      modePref === "compact"
        ? this._propsExpandedMap.has(file.path)
          ? Boolean(this._propsExpandedMap.get(file.path))
          : true
        : Boolean(this._propsExpandedMap.get(file.path));
    const flt = this._propsFilterMap.get(file.path) || { showEmpty: false, showSystem: false };

    // Expire hygiene Undo banner cleanly after 20s
    const undoSnap = this._propsUndoSnapshots?.get(file.path);
    const hasActiveUndo = Boolean(undoSnap && Date.now() - undoSnap.at < 20000);
    if (undoSnap && !hasActiveUndo) this._propsUndoSnapshots.delete(file.path);

    const sig = [
      file.path,
      modePref,
      hideEmpty ? 1 : 0,
      hideSystem ? 1 : 0,
      analysis.mode,
      analysis.totalCount,
      analysis.emptyKeys.length,
      analysis.systemKeys.length,
      analysis.isQuiet ? 1 : 0,
      analysis.hygiene?.count || 0,
      hasActiveUndo ? undoSnap.at : 0,
      analysis.pills.map((p) => `${p.id}:${p.label}:${p.tone}`).join("|"),
    ].join("::");

    const applyStateToAll = () => {
      const expNow =
        modePref === "compact"
          ? this._propsExpandedMap.has(file.path)
            ? Boolean(this._propsExpandedMap.get(file.path))
            : true
          : Boolean(this._propsExpandedMap.get(file.path));
      const fltNow = this._propsFilterMap.get(file.path) || { showEmpty: false, showSystem: false };
      for (const mc of Array.from(containerEl.querySelectorAll(".metadata-container.at-props-enhanced"))) {
        mc.classList.toggle("is-at-expanded", expNow);
        mc.classList.toggle("is-at-show-empty", Boolean(fltNow.showEmpty));
        mc.classList.toggle("is-at-show-system", Boolean(fltNow.showSystem));
        const tog = mc.querySelector(":scope > .at-props-bar .at-props-toggle");
        if (tog) tog.setAttribute("aria-expanded", expNow ? "true" : "false");
        const empChip = mc.querySelector('.at-props-filter-chip[data-filter="empty"]');
        if (empChip) {
          empChip.classList.toggle("is-active", Boolean(fltNow.showEmpty));
          empChip.setAttribute("aria-pressed", fltNow.showEmpty ? "true" : "false");
          empChip.textContent = fltNow.showEmpty
            ? `Hide empty (${analysis.emptyKeys.length})`
            : `+ ${analysis.emptyKeys.length} empty`;
        }
        const sysChip = mc.querySelector('.at-props-filter-chip[data-filter="system"]');
        if (sysChip) {
          sysChip.classList.toggle("is-active", Boolean(fltNow.showSystem));
          sysChip.setAttribute("aria-pressed", fltNow.showSystem ? "true" : "false");
          sysChip.textContent = fltNow.showSystem
            ? `Hide system (${analysis.systemKeys.length})`
            : `+ ${analysis.systemKeys.length} system`;
        }
      }
    };

    for (const metaEl of metaContainers) {
      metaEl.style.setProperty("--at-accent", preset.accent);
      metaEl.style.setProperty("--at-accent-soft", preset.soft);
      metaEl.classList.add("at-props-enhanced");
      metaEl.classList.toggle("at-props-streamlined", modePref === "streamlined");
      metaEl.classList.toggle("at-props-compact", modePref === "compact");
      metaEl.classList.toggle("is-at-quiet", analysis.isQuiet);
      metaEl.classList.toggle("at-props-hide-empty", hideEmpty);
      metaEl.classList.toggle("at-props-hide-system", hideSystem);
      metaEl.classList.toggle("is-at-expanded", isExpanded);
      metaEl.classList.toggle("is-at-show-empty", Boolean(flt.showEmpty));
      metaEl.classList.toggle("is-at-show-system", Boolean(flt.showSystem));
      metaEl.dataset.atPropsPath = file.path;

      this._stampMetadataPropertyRows(metaEl, analysis);

      // Guard native "+ Add property" button so newly added empty rows are immediately visible
      const addBtn = metaEl.querySelector(".metadata-add-button");
      if (addBtn && !addBtn.dataset.atPropsAddBound) {
        addBtn.dataset.atPropsAddBound = "1";
        addBtn.addEventListener("click", () => {
          const cur = this._propsFilterMap.get(file.path) || { showEmpty: false, showSystem: false };
          cur.showEmpty = true;
          this._propsFilterMap.set(file.path, cur);
          applyStateToAll();
        });
      }

      // Attach lightweight MutationObserver once per container to keep row tiers stamped on Obsidian re-renders
      const propsListEl = metaEl.querySelector(".metadata-properties");
      if (propsListEl && typeof MutationObserver === "function" && !this._propsObservedEls.has(metaEl)) {
        let rafPending = false;
        const obs = new MutationObserver(() => {
          if (this._unloaded || rafPending) return;
          rafPending = true;
          const run = () => {
            rafPending = false;
            if (this._unloaded || !metaEl.isConnected) return;
            const latestAnalysis = metaEl._atPropsAnalysis;
            if (latestAnalysis) this._stampMetadataPropertyRows(metaEl, latestAnalysis);
          };
          if (typeof requestAnimationFrame === "function") requestAnimationFrame(run);
          else setTimeout(run, 16);
        });
        obs.observe(propsListEl, { childList: true });
        this._propsObservedEls.set(metaEl, obs);
        this._propsObservers.add(obs);
      }
      metaEl._atPropsAnalysis = analysis;

      // Skip DOM rebuild of bar/footer if signature unchanged (preserves active quick-edit tray!)
      const existingBar = metaEl.querySelector(":scope > .at-props-bar");
      if (existingBar && metaEl.dataset.atPropsSig === sig) {
        continue;
      }
      metaEl.dataset.atPropsSig = sig;
      if (existingBar) existingBar.remove();

      const bar = document.createElement("div");
      bar.className = "at-props-bar";
      bar.dataset.propsMode = analysis.mode;

      const rowEl = document.createElement("div");
      rowEl.className = "at-props-row";
      bar.appendChild(rowEl);

      const pillsWrap = document.createElement("div");
      pillsWrap.className = "at-props-pills";
      rowEl.appendChild(pillsWrap);

      const tray = document.createElement("div");
      tray.className = "at-props-tray";
      tray.setAttribute("role", "group");
      bar.appendChild(tray);

      let openTrayPillId = "";
      let activeTriggerBtn = null;
      const closeTray = (restoreFocus = false) => {
        const prevBtn = activeTriggerBtn;
        openTrayPillId = "";
        activeTriggerBtn = null;
        tray.classList.remove("is-open", "is-hygiene-tray");
        tray.replaceChildren();
        for (const btn of Array.from(bar.querySelectorAll(".is-tray-open"))) {
          btn.classList.remove("is-tray-open");
          btn.setAttribute("aria-expanded", "false");
        }
        if (restoreFocus && prevBtn && typeof prevBtn.focus === "function") {
          prevBtn.focus();
        }
      };

      const syncNativeRowText = (keyName, valStr) => {
        const nativeRow = Array.from(metaEl.querySelectorAll(".metadata-property")).find((r) => {
          const rk =
            r.getAttribute("data-property-key") ||
            r.querySelector(".metadata-property-key-input")?.value ||
            "";
          return rk.trim().toLowerCase() === String(keyName || "").toLowerCase();
        });
        if (!nativeRow) return;
        const nativeLong = nativeRow.querySelector(".metadata-input-longtext");
        if (nativeLong) {
          nativeLong.textContent = valStr ? String(valStr) : "Empty";
          nativeLong.style.opacity = valStr ? "" : "0.45";
        }
        const nativeInp = nativeRow.querySelector('.metadata-property-value input:not([type="checkbox"])');
        if (nativeInp) nativeInp.value = valStr ? String(valStr) : "";
      };

      tray.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          closeTray(true);
        }
      });

      const toggleExpand = () => {
        closeTray();
        const cur =
          modePref === "compact"
            ? this._propsExpandedMap.has(file.path)
              ? Boolean(this._propsExpandedMap.get(file.path))
              : true
            : Boolean(this._propsExpandedMap.get(file.path));
        this._propsExpandedMap.set(file.path, !cur);
        applyStateToAll();
      };

      const expandAndFocusKey = (targetKey) => {
        closeTray();
        this._propsExpandedMap.set(file.path, true);
        const info = analysis.keyMeta[String(targetKey || "").toLowerCase()];
        if (info) {
          const curFlt = this._propsFilterMap.get(file.path) || { showEmpty: false, showSystem: false };
          if (info.tier === "empty") curFlt.showEmpty = true;
          if (info.tier === "system") curFlt.showSystem = true;
          this._propsFilterMap.set(file.path, curFlt);
        }
        applyStateToAll();
        const lk = String(targetKey || "").toLowerCase();
        const targetRow = Array.from(metaEl.querySelectorAll(".metadata-property")).find((r) => {
          const rk =
            r.getAttribute("data-property-key") ||
            r.querySelector(".metadata-property-key-input")?.value ||
            "";
          return rk.trim().toLowerCase() === lk;
        });
        if (targetRow) {
          const focusable = targetRow.querySelector("input, [contenteditable='true'], .metadata-input-longtext");
          if (focusable && typeof focusable.focus === "function") focusable.focus();
          else if (typeof targetRow.scrollIntoView === "function") {
            targetRow.scrollIntoView({ block: "nearest", behavior: "smooth" });
          }
        }
      };

      if (analysis.isQuiet) {
        const qBtn = document.createElement("button");
        qBtn.type = "button";
        qBtn.className = "at-props-quiet-label";
        qBtn.dataset.action = "props-quiet-toggle";
        const modeSpan = document.createElement("span");
        modeSpan.textContent = analysis.modeLabel;
        const sep = document.createElement("span");
        sep.className = "at-props-quiet-sep";
        sep.textContent = "·";
        const cntSpan = document.createElement("span");
        cntSpan.textContent = `${analysis.totalCount} ${analysis.totalCount === 1 ? "property" : "properties"}`;
        qBtn.appendChild(modeSpan);
        qBtn.appendChild(sep);
        qBtn.appendChild(cntSpan);
        qBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleExpand();
        });
        pillsWrap.appendChild(qBtn);
      } else {
        for (const pill of analysis.pills) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = `at-prop-pill is-${pill.tone || "neutral"}`;
          btn.dataset.propId = pill.id;
          btn.dataset.propKey = pill.key;
          if (pill.title) btn.title = pill.title;

          if (pill.kind === "status" || pill.kind === "shelf" || pill.kind === "checklist" || pill.kind === "boolean") {
            const dot = document.createElement("span");
            dot.className = "at-prop-dot";
            btn.appendChild(dot);
          }

          const lbl = document.createElement("span");
          lbl.textContent = pill.label;
          btn.appendChild(lbl);

          if (pill.interactive && pill.showCaret) {
            btn.setAttribute("aria-expanded", "false");
            const caret = document.createElement("span");
            caret.className = "at-prop-pill-caret";
            if (typeof mountAtIcon === "function") mountAtIcon(caret, "chevron-down", { size: 10 });
            else caret.textContent = "▾";
            btn.appendChild(caret);
          } else if (pill.interactive) {
            btn.setAttribute("aria-expanded", "false");
            btn.classList.add("is-interactive");
          }

          btn.addEventListener("click", async (e) => {
            e.preventDefault();
            e.stopPropagation();

            if (!pill.interactive) {
              if (pill.key) expandAndFocusKey(pill.key);
              return;
            }

            // Single boolean pill (e.g., media `watched`) toggles immediately
            if (pill.kind === "boolean") {
              const nextVal = !pill.value;
              const nextFm = Object.assign({}, mergedFm, { [pill.key]: nextVal });
              await this.updateNoteFrontmatterFields(file, { [pill.key]: nextVal });
              this.renderNotePropertiesBar(containerEl, file, nextFm, inferredMode, 0, rawMd);
              return;
            }

            if (openTrayPillId === pill.id) {
              closeTray();
              return;
            }
            closeTray();
            openTrayPillId = pill.id;
            activeTriggerBtn = btn;
            btn.classList.add("is-tray-open");
            btn.setAttribute("aria-expanded", "true");
            tray.replaceChildren();

            // 1. Single-select option tray (Stage, Shelf, Channel, Format)
            if ((pill.kind === "status" || pill.kind === "shelf" || pill.kind === "select") && Array.isArray(pill.options)) {
              const tLbl = document.createElement("span");
              tLbl.className = "at-props-tray-label";
              tLbl.textContent = pill.trayLabel || (pill.kind === "shelf" ? "Shelf" : "Stage");
              tray.appendChild(tLbl);

              for (const opt of pill.options) {
                const oBtn = document.createElement("button");
                oBtn.type = "button";
                oBtn.className = `at-props-tray-btn${String(opt.value).toLowerCase() === String(pill.value || "").toLowerCase() ? " is-active" : ""}`;
                oBtn.dataset.optionValue = opt.value;
                oBtn.textContent = opt.label;
                oBtn.addEventListener("click", async (oe) => {
                  oe.preventDefault();
                  oe.stopPropagation();
                  closeTray();
                  syncNativeRowText(pill.key, opt.value);
                  const nextFm = Object.assign({}, mergedFm, { [pill.key]: opt.value });
                  await this.updateNoteFrontmatterFields(file, { [pill.key]: opt.value });
                  this.renderNotePropertiesBar(containerEl, file, nextFm, inferredMode, 0, rawMd);
                });
                tray.appendChild(oBtn);
              }
            // 2. Production Checklist toggle tray (Thumbnail / Captions / Exported)
            } else if (pill.kind === "checklist" && Array.isArray(pill.checks)) {
              const tLbl = document.createElement("span");
              tLbl.className = "at-props-tray-label";
              tLbl.textContent = "Checklist";
              tray.appendChild(tLbl);

              const liveChecks = pill.checks.map((c) => Object.assign({}, c));
              for (const item of liveChecks) {
                const cBtn = document.createElement("button");
                cBtn.type = "button";
                cBtn.className = `at-props-tray-btn${item.checked ? " is-checked" : ""}`;
                cBtn.dataset.checkKey = item.key;
                cBtn.setAttribute("aria-pressed", item.checked ? "true" : "false");

                const box = document.createElement("span");
                box.className = "at-props-tray-check";
                box.textContent = item.checked ? "✓" : "";
                cBtn.appendChild(box);

                const txt = document.createElement("span");
                txt.textContent = item.label;
                cBtn.appendChild(txt);

                cBtn.addEventListener("click", async (ce) => {
                  ce.preventDefault();
                  ce.stopPropagation();
                  item.checked = !item.checked;
                  cBtn.classList.toggle("is-checked", item.checked);
                  cBtn.setAttribute("aria-pressed", item.checked ? "true" : "false");
                  box.textContent = item.checked ? "✓" : "";

                  const doneCnt = liveChecks.filter((c) => c.checked).length;
                  lbl.textContent = `${doneCnt}/${liveChecks.length}`;
                  btn.classList.remove("is-ok", "is-accent", "is-muted");
                  btn.classList.add(doneCnt === liveChecks.length ? "is-ok" : doneCnt > 0 ? "is-accent" : "is-muted");

                  const nativeRow = Array.from(metaEl.querySelectorAll(".metadata-property")).find((r) => {
                    const rk =
                      r.getAttribute("data-property-key") ||
                      r.querySelector(".metadata-property-key-input")?.value ||
                      "";
                    return rk.trim().toLowerCase() === item.key.toLowerCase();
                  });
                  const nativeCb = nativeRow?.querySelector('input[type="checkbox"]');
                  if (nativeCb) nativeCb.checked = item.checked;

                  mergedFm[item.key] = item.checked;
                  await this.updateNoteFrontmatterFields(file, { [item.key]: item.checked });
                });
                tray.appendChild(cBtn);
              }
            // 3. 1-Click Smart Date Reschedule tray (Due / Deadline / Target)
            } else if (pill.kind === "date") {
              const tLbl = document.createElement("span");
              tLbl.className = "at-props-tray-label";
              tLbl.textContent = "Reschedule";
              tray.appendChild(tLbl);

              const applyDate = async (nextIso) => {
                closeTray();
                syncNativeRowText(pill.key, nextIso);
                const nextFm = Object.assign({}, mergedFm, { [pill.key]: nextIso });
                await this.updateNoteFrontmatterFields(file, { [pill.key]: nextIso });
                this.renderNotePropertiesBar(containerEl, file, nextFm, inferredMode, 0, rawMd);
              };

              for (const pr of pill.presets || []) {
                const pBtn = document.createElement("button");
                pBtn.type = "button";
                pBtn.className = `at-props-tray-btn${pr.iso === pill.value ? " is-active" : ""}`;
                pBtn.dataset.datePreset = pr.id;
                pBtn.dataset.dateIso = pr.iso;
                pBtn.textContent = pr.label;
                pBtn.title = pr.iso;
                pBtn.addEventListener("click", (pe) => {
                  pe.preventDefault();
                  pe.stopPropagation();
                  applyDate(pr.iso);
                });
                tray.appendChild(pBtn);
              }

              const dateInp = document.createElement("input");
              dateInp.type = "date";
              dateInp.className = "at-props-tray-input";
              dateInp.setAttribute("aria-label", `Pick ${pill.key} date`);
              if (/^\d{4}-\d{2}-\d{2}$/.test(pill.value || "")) dateInp.value = pill.value;
              dateInp.addEventListener("change", () => {
                if (dateInp.value) applyDate(dateInp.value);
              });
              tray.appendChild(dateInp);

              const clrBtn = document.createElement("button");
              clrBtn.type = "button";
              clrBtn.className = "at-props-tray-btn is-subtle";
              clrBtn.dataset.action = "clear-date";
              clrBtn.textContent = "Clear";
              clrBtn.addEventListener("click", (ce) => {
                ce.preventDefault();
                ce.stopPropagation();
                applyDate("");
              });
              tray.appendChild(clrBtn);
            // 4. Multi-Select Platforms toggle tray
            } else if (pill.kind === "multicheck" && Array.isArray(pill.options)) {
              const tLbl = document.createElement("span");
              tLbl.className = "at-props-tray-label";
              tLbl.textContent = pill.trayLabel || "Platforms";
              tray.appendChild(tLbl);

              const liveOpts = pill.options.map((o) => Object.assign({}, o));
              for (const item of liveOpts) {
                const mBtn = document.createElement("button");
                mBtn.type = "button";
                mBtn.className = `at-props-tray-btn${item.selected ? " is-checked" : ""}`;
                mBtn.dataset.multiValue = item.value;
                mBtn.setAttribute("aria-pressed", item.selected ? "true" : "false");

                const box = document.createElement("span");
                box.className = "at-props-tray-check";
                box.textContent = item.selected ? "✓" : "";
                mBtn.appendChild(box);

                const txt = document.createElement("span");
                txt.textContent = item.label;
                mBtn.appendChild(txt);

                mBtn.addEventListener("click", async (me) => {
                  me.preventDefault();
                  me.stopPropagation();
                  item.selected = !item.selected;
                  mBtn.classList.toggle("is-checked", item.selected);
                  mBtn.setAttribute("aria-pressed", item.selected ? "true" : "false");
                  box.textContent = item.selected ? "✓" : "";

                  const nextList = liveOpts.filter((o) => o.selected).map((o) => o.value);
                  lbl.textContent =
                    nextList.length === 0
                      ? "No platform"
                      : nextList.length === 1
                      ? nextList[0]
                      : `${nextList[0]} +${nextList.length - 1}`;
                  mergedFm[pill.key] = nextList;
                  await this.updateNoteFrontmatterFields(file, { [pill.key]: nextList });
                });
                tray.appendChild(mBtn);
              }
            // 5. Live Script Runtime, Readiness & Teleprompter / Storyboard Launcher Tray
            } else if (pill.kind === "script-runtime" && pill.telemetry) {
              const sc = pill.telemetry;
              const tLbl = document.createElement("span");
              tLbl.className = "at-props-tray-label";
              tLbl.textContent = "Pacing";
              tray.appendChild(tLbl);

              const metaSpan = document.createElement("span");
              metaSpan.className = "at-props-tray-meta";
              const targetHint = sc.manualDuration ? ` · target ${sc.manualDuration}` : "";
              metaSpan.textContent = `${sc.words} words · ~${sc.durationLabel} spoken${targetHint}`;
              tray.appendChild(metaSpan);

              const rChip = document.createElement("span");
              rChip.className = `at-props-tray-meta is-readiness${sc.overShortLimit ? " is-warn" : ""}`;
              rChip.textContent = sc.overShortLimit ? "Over 60s short limit" : sc.readinessSummary;
              tray.appendChild(rChip);

              const TpModalCtor =
                (typeof AtelierStudioView !== "undefined" && AtelierStudioView?.TeleprompterModal) ||
                (typeof AtelierTeleprompterModal === "function" ? AtelierTeleprompterModal : null);
              if (TpModalCtor) {
                const tpBtn = document.createElement("button");
                tpBtn.type = "button";
                tpBtn.className = "at-props-tray-btn is-active";
                tpBtn.dataset.action = "props-open-teleprompter";
                if (typeof setAtButtonContent === "function") {
                  setAtButtonContent(tpBtn, "play", "Teleprompter", { size: 11 });
                } else {
                  tpBtn.textContent = "Teleprompter";
                }
                tpBtn.addEventListener("click", (te) => {
                  te.preventDefault();
                  te.stopPropagation();
                  closeTray();
                  const studioView =
                    this.app.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view || {
                      app: this.app,
                      plugin: this,
                    };
                  const scriptItem = {
                    name: file.basename,
                    path: file.path,
                    file,
                    format: sc.format,
                    status: mergedFm.status || "script",
                    channel: mergedFm.channel || "",
                    wordCount: sc.words,
                    storyboard: sc.storyboardRef || "",
                  };
                  new TpModalCtor(this.app, studioView, scriptItem, "teleprompter").open();
                });
                tray.appendChild(tpBtn);
              }

              if (sc.storyboardRef) {
                const sbBtn = document.createElement("button");
                sbBtn.type = "button";
                sbBtn.className = "at-props-tray-btn";
                sbBtn.dataset.action = "props-open-storyboard";
                sbBtn.textContent = "Open Storyboard";
                sbBtn.addEventListener("click", async (se) => {
                  se.preventDefault();
                  se.stopPropagation();
                  closeTray();
                  const dest =
                    this.app.metadataCache?.getFirstLinkpathDest?.(sc.storyboardRef, file.path) ||
                    this.app.vault?.getAbstractFileByPath?.(sc.storyboardRef);
                  if (dest) await this.app.workspace.getLeaf("tab").openFile(dest);
                });
                tray.appendChild(sbBtn);
              } else if (sc.suggestedCanvas) {
                const linkBtn = document.createElement("button");
                linkBtn.type = "button";
                linkBtn.className = "at-props-tray-btn";
                linkBtn.dataset.action = "props-link-storyboard";
                linkBtn.textContent = `Link ${sc.suggestedCanvas.name}`;
                linkBtn.addEventListener("click", async (le) => {
                  le.preventDefault();
                  le.stopPropagation();
                  closeTray();
                  const val = `[[${sc.suggestedCanvas.name}.canvas]]`;
                  const nextFm = Object.assign({}, mergedFm, { storyboard: val });
                  await this.updateNoteFrontmatterFields(file, { storyboard: val });
                  this.renderNotePropertiesBar(containerEl, file, nextFm, inferredMode, 0, rawMd);
                });
                tray.appendChild(linkBtn);
              }
            // 6. Book Quick Page Logger tray (+10p / +25p / custom input / Mark Finished)
            } else if (pill.kind === "book-progress") {
              const tLbl = document.createElement("span");
              tLbl.className = "at-props-tray-label";
              tLbl.textContent = "Progress";
              tray.appendChild(tLbl);

              const totalP = pill.totalPages || 0;
              let curP = pill.pagesRead || 0;
              const savePages = async (nextPages, alsoFinish = false) => {
                const clamped = Math.max(0, totalP > 0 ? Math.min(totalP, Math.round(nextPages)) : Math.round(nextPages));
                const patch = { pagesRead: clamped };
                if (alsoFinish || (totalP > 0 && clamped >= totalP)) patch.shelf = "finished";
                else if (clamped > 0 && (!mergedFm.shelf || mergedFm.shelf === "toread" || mergedFm.shelf === "unread")) {
                  patch.shelf = "reading";
                }
                closeTray();
                syncNativeRowText("pagesRead", clamped);
                if (patch.shelf) syncNativeRowText("shelf", patch.shelf);
                const nextFm = Object.assign({}, mergedFm, patch);
                await this.updateNoteFrontmatterFields(file, patch);
                this.renderNotePropertiesBar(containerEl, file, nextFm, inferredMode, 0, rawMd);
              };

              for (const delta of [10, 25]) {
                const stepBtn = document.createElement("button");
                stepBtn.type = "button";
                stepBtn.className = "at-props-tray-btn";
                stepBtn.dataset.pageDelta = String(delta);
                stepBtn.textContent = `+${delta}p`;
                stepBtn.addEventListener("click", (pe) => {
                  pe.preventDefault();
                  pe.stopPropagation();
                  savePages(curP + delta);
                });
                tray.appendChild(stepBtn);
              }

              const numInp = document.createElement("input");
              numInp.type = "number";
              numInp.min = "0";
              if (totalP > 0) numInp.max = String(totalP);
              numInp.value = String(curP);
              numInp.className = "at-props-tray-input is-num";
              numInp.setAttribute("aria-label", "Pages read");
              numInp.addEventListener("keydown", (ke) => {
                if (ke.key === "Enter") {
                  ke.preventDefault();
                  const v = Number(numInp.value);
                  if (Number.isFinite(v)) savePages(v);
                }
              });
              tray.appendChild(numInp);

              const saveBtn = document.createElement("button");
              saveBtn.type = "button";
              saveBtn.className = "at-props-tray-btn is-active";
              saveBtn.dataset.action = "save-pages";
              saveBtn.textContent = "Save";
              saveBtn.addEventListener("click", (se) => {
                se.preventDefault();
                se.stopPropagation();
                const v = Number(numInp.value);
                if (Number.isFinite(v)) savePages(v);
              });
              tray.appendChild(saveBtn);

              if (totalP > 0 && curP < totalP) {
                const finBtn = document.createElement("button");
                finBtn.type = "button";
                finBtn.className = "at-props-tray-btn";
                finBtn.dataset.action = "finish-book";
                finBtn.textContent = "Finish";
                finBtn.addEventListener("click", (fe) => {
                  fe.preventDefault();
                  fe.stopPropagation();
                  savePages(totalP, true);
                });
                tray.appendChild(finBtn);
              }
            }

            tray.classList.add("is-open");
          });

          pillsWrap.appendChild(btn);
        }
      }

      // Trailing controls group: optional active Undo pill + subtle Hygiene spark (✦ N) + Properties toggle
      const trailWrap = document.createElement("div");
      trailWrap.className = "at-props-trail";

      if (hasActiveUndo) {
        const undoBtn = document.createElement("button");
        undoBtn.type = "button";
        undoBtn.className = "at-props-undo-btn";
        undoBtn.dataset.action = "props-hygiene-undo";
        undoBtn.title = `Undo: ${undoSnap.summary}`;
        undoBtn.textContent = "Undo";
        undoBtn.addEventListener("click", async (e) => {
          e.preventDefault();
          e.stopPropagation();
          await this.undoNoteHygieneCleanup(containerEl, file, inferredMode);
        });
        trailWrap.appendChild(undoBtn);
      }

      if (analysis.hygiene && analysis.hygiene.count > 0) {
        const hygBtn = document.createElement("button");
        hygBtn.type = "button";
        hygBtn.className = "at-props-hygiene-btn";
        hygBtn.dataset.action = "props-hygiene-toggle";
        hygBtn.setAttribute("aria-expanded", "false");
        hygBtn.title = `${analysis.hygiene.count} metadata ${analysis.hygiene.count === 1 ? "cleanup" : "cleanups"} available`;

        const hIco = document.createElement("span");
        hIco.className = "at-props-hygiene-ico";
        if (typeof mountAtIcon === "function") mountAtIcon(hIco, "hygiene", { size: 12, accent: true });
        else hIco.textContent = "✓";
        hygBtn.appendChild(hIco);

        const hCnt = document.createElement("span");
        hCnt.textContent = String(analysis.hygiene.count);
        hygBtn.appendChild(hCnt);

        hygBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (openTrayPillId === "__hygiene__") {
            closeTray();
            return;
          }
          closeTray();
          openTrayPillId = "__hygiene__";
          activeTriggerBtn = hygBtn;
          hygBtn.classList.add("is-tray-open");
          hygBtn.setAttribute("aria-expanded", "true");
          tray.replaceChildren();
          tray.classList.add("is-hygiene-tray");

          const head = document.createElement("div");
          head.className = "at-props-hygiene-head";
          const hTitle = document.createElement("span");
          hTitle.className = "at-props-tray-label";
          hTitle.textContent = `Metadata Cleanups (${analysis.hygiene.count})`;
          head.appendChild(hTitle);

          const fixAllBtn = document.createElement("button");
          fixAllBtn.type = "button";
          fixAllBtn.className = "at-props-tray-btn is-active";
          fixAllBtn.dataset.action = "props-hygiene-fix-all";
          fixAllBtn.textContent = analysis.hygiene.count > 1 ? `Fix All (${analysis.hygiene.count})` : "Fix";
          fixAllBtn.addEventListener("click", async (fe) => {
            fe.preventDefault();
            fe.stopPropagation();
            closeTray();
            await this.applyNoteHygieneCleanup(containerEl, file, analysis.hygiene.issues, inferredMode);
          });
          head.appendChild(fixAllBtn);
          tray.appendChild(head);

          const list = document.createElement("div");
          list.className = "at-props-hygiene-list";
          for (const issue of analysis.hygiene.issues) {
            const itemRow = document.createElement("div");
            itemRow.className = "at-props-hygiene-item";
            itemRow.dataset.hygieneKind = issue.kind;

            const textWrap = document.createElement("div");
            textWrap.className = "at-props-hygiene-copy";
            const iLbl = document.createElement("span");
            iLbl.className = "at-props-hygiene-lbl";
            iLbl.textContent = issue.label;
            textWrap.appendChild(iLbl);
            if (issue.detail) {
              const iDet = document.createElement("span");
              iDet.className = "at-props-hygiene-det";
              iDet.textContent = issue.detail;
              textWrap.appendChild(iDet);
            }
            itemRow.appendChild(textWrap);

            const oneBtn = document.createElement("button");
            oneBtn.type = "button";
            oneBtn.className = "at-props-tray-btn";
            oneBtn.dataset.hygieneApply = issue.kind;
            oneBtn.textContent = "Apply";
            oneBtn.addEventListener("click", async (ae) => {
              ae.preventDefault();
              ae.stopPropagation();
              closeTray();
              await this.applyNoteHygieneCleanup(containerEl, file, issue, inferredMode);
            });
            itemRow.appendChild(oneBtn);
            list.appendChild(itemRow);
          }
          tray.appendChild(list);
          tray.classList.add("is-open");
        });
        trailWrap.appendChild(hygBtn);
      }

      // Trailing Properties expand/collapse toggle button
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "at-props-toggle";
      toggleBtn.dataset.action = "props-toggle-expand";
      toggleBtn.setAttribute("aria-expanded", isExpanded ? "true" : "false");
      toggleBtn.title = isExpanded ? "Collapse properties" : "Expand properties";

      const tText = document.createElement("span");
      tText.className = "at-props-toggle-label";
      tText.textContent = "Properties";
      toggleBtn.appendChild(tText);

      const tCount = document.createElement("span");
      tCount.className = "at-props-count";
      tCount.textContent = String(analysis.totalCount);
      toggleBtn.appendChild(tCount);

      const chev = document.createElement("span");
      chev.className = "at-props-chevron";
      if (typeof mountAtIcon === "function") mountAtIcon(chev, "chevron-down", { size: 11.5 });
      else chev.textContent = "▾";
      toggleBtn.appendChild(chev);

      toggleBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        toggleExpand();
      });
      trailWrap.appendChild(toggleBtn);
      rowEl.appendChild(trailWrap);

      metaEl.insertBefore(bar, metaEl.firstChild);

      // Footer disclosure chips (+ N empty / + N system) inside .metadata-content (or directly in .metadata-container)
      const contentEl = metaEl.querySelector(":scope > .metadata-content") || metaEl;
      if (contentEl) {
        const oldFooter = contentEl.querySelector(":scope > .at-props-footer");
        if (oldFooter) oldFooter.remove();
        const showEmptyChip = hideEmpty && analysis.emptyKeys.length > 0;
        const showSystemChip = hideSystem && analysis.systemKeys.length > 0;
        if (showEmptyChip || showSystemChip) {
          const footer = document.createElement("div");
          footer.className = "at-props-footer";

          if (showEmptyChip) {
            const empBtn = document.createElement("button");
            empBtn.type = "button";
            empBtn.className = `at-props-filter-chip${flt.showEmpty ? " is-active" : ""}`;
            empBtn.dataset.filter = "empty";
            empBtn.setAttribute("aria-pressed", flt.showEmpty ? "true" : "false");
            empBtn.textContent = flt.showEmpty
              ? `Hide empty (${analysis.emptyKeys.length})`
              : `+ ${analysis.emptyKeys.length} empty`;
            empBtn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              const cur = this._propsFilterMap.get(file.path) || { showEmpty: false, showSystem: false };
              cur.showEmpty = !cur.showEmpty;
              this._propsFilterMap.set(file.path, cur);
              applyStateToAll();
            });
            footer.appendChild(empBtn);
          }

          if (showSystemChip) {
            const sysBtn = document.createElement("button");
            sysBtn.type = "button";
            sysBtn.className = `at-props-filter-chip${flt.showSystem ? " is-active" : ""}`;
            sysBtn.dataset.filter = "system";
            sysBtn.setAttribute("aria-pressed", flt.showSystem ? "true" : "false");
            sysBtn.textContent = flt.showSystem
              ? `Hide system (${analysis.systemKeys.length})`
              : `+ ${analysis.systemKeys.length} system`;
            sysBtn.addEventListener("click", (e) => {
              e.preventDefault();
              e.stopPropagation();
              const cur = this._propsFilterMap.get(file.path) || { showEmpty: false, showSystem: false };
              cur.showSystem = !cur.showSystem;
              this._propsFilterMap.set(file.path, cur);
              applyStateToAll();
            });
            footer.appendChild(sysBtn);
          }

          contentEl.appendChild(footer);
        }
      }
    }
  }
}

AtelierHomePlugin.core = CORE;
AtelierHomePlugin.epubCore = EPUB_CORE;
module.exports = AtelierHomePlugin;
