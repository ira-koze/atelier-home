class AtelierStudioView extends ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.activeTab =
      typeof CORE.resolveLandingTab === "function"
        ? CORE.resolveLandingTab(plugin.settings, plugin.settings.defaultTab)
        : plugin.settings.defaultTab || "overview";
    this.profileSection = "overview"; // "overview" | "bookmarks" | "tasks" | "reading" | "creative"
    this.channelFilter = "all";
    this.formatFilter = "all"; // "all" | "longform" | "short"
    this.seriesFilter = "all";
    this.triageReasonFilter = "all";
    this._expandedSubtasks = new Set();
    this._addingSubtaskKey = "";
    this._addingProjTaskPath = "";
    this._draggedProjPath = "";
    this._draggedTabId = "";
    this._tabDragDidMove = false;
    this._draggedSubtask = null;
    this.gallerySort = "newest"; // "newest" | "oldest" | "name" | "size" | "manual"
    this.galleryBoard = "all"; // "all" | "favorites" | boardName
    this.galleryCompact = false;
    this.stageFilter = "active"; // "active" | "idea" | "script" | "ready-to-shoot" | "ongoing" | "published"
    this.scriptQuery = "";
    this.scriptLimit = 18;
    this.triageLimit = 25;
    this.canvasFilter = "all"; // "all" | "active" | "blank"
    this.expandedLanes = new Set();
    this.contentMode = "grid"; // "grid" | "canvases" | "board" | "triage"
    this.studioKbIdx = -1;
    this._visibleStudioItems = [];
    this.homelabSection = "sync"; // "sync" | "store" | "email" | "pihole" | "apps" | "social" | "homeassistant"
    this.planifyFilter = "all";
    this.taskListFilter = "today"; // "today" | "upcoming" | "overdue" | "projects" | "logbook" | "all" | "list:<name>" | "proj:<path>"
    this.taskSearchQuery = "";
    this.taskListLimit = 50;
    this._selectedTaskKeys = new Set();
    this.taskSelectMode = false;
    this.taskViewMode = "list"; // per-view modes live in settings.tasksViewModes (default "list")
    this.taskTagFilter = "";
    this.taskPriorityFilter = "all"; // "all" | "high" | "medium" | "low"
    this.taskActiveSavedFilterId = "";
    this._taskDrafts = new Map();
    this.calendarFullScreen = false;
    this.memoQuery = "";
    this.memoFilter = "all"; // "all" | "pinned" | "media" | "tasks" | "archived"
    this.memoTag = "";
    this.memoDate = "";
    this.memoSort = "newest"; // "newest" | "oldest"
    this._editingMemoId = "";
    this._memoReviewSeed = 0;
    this._memoDraftPinned = false;
    this._memoComposerDraft = "";
    this._memoLimit = 40;
    this.libFilter = "reading"; // "reading" | "kavita" | "downloaded" | "highlights" | "vault"
    this.libCategory = "all";
    this.galleryFilter = "all"; // "all" | "image" | "video" | "audio"
    this.galleryGroup = "all"; // "all" | "motion" | "stills" | "screenshots" | "quotes" | "banners" | "audio"
    this.galleryTag = "";
    this.galleryFolder = "all";
    this.galleryQuery = "";
    this.galleryLimit = 36;
    this._galleryVideoObserver = null;
    this.gallerySelectMode = false;
    this._selectedGalleryPaths = new Set();
    this._galleryLastSelectIdx = -1;
    this._galleryFocusedPath = "";
    this._renamingGalleryBoard = false;
    this._editingGalleryBoardNote = false;
    this._galleryBatchNewBoard = false;
    this._galleryFilteredItems = [];
    this._draggedGalleryPath = "";
    this._draggedShelfBoard = "";
    this._syncGallerySelectionUi = null;
    this.bmTagFilter = "all";
    this.bmQuery = "";
    this.bmView = "all"; // "all" | "starred" | "unread" | "archived"
    this.bmCategory = "all";
    this.bmKind = "all"; // "all" | "article" | "tool" | "design" | "video" | "code" | "shopping" | "reference"
    this.bmChannel = "all"; // "all" | <Are.na channel name>
    this.bmLayout = "cards"; // "cards" (Cosmos Visual Masonry) | "compact" | "list"
    this._bmAddingChannel = false;
    this._bmQuickSaveDraft = "";
    this._bmEnrichPending = new Set();
    this.libFormat = "all"; // "all" | "epub" | "pdf"
    this.libStatus = "all"; // "all" | "reading" | "unread" | "finished" | "paused"
    this.libHlColor = "all"; // "all" | "amber" | "sage" | "rose" | "underline"
    this.libHlMode = "stream"; // "stream" | "review"
    this.reviewIdx = 0;
    this._activeReviewDeck = [];
    this.libQuery = "";
    this.libLimit = 18;
    this.taskKbIdx = -1;
    this.showBooksCatalog = true;
    this.adaptiveSeedOffset = 0;
    this.showAllOverviewTasks = false;
    this.realignOpen = false;
    this.kbdHelpOpen = false;
    this.oneMoveSkipIdx = 0;
    this.calMode = plugin.settings.defaultCalendarMode || "tasks"; // "tasks" | "day" | "week" | "month" | "year"
    this.weekSubMode = "timeline"; // "timeline" | "agenda"
    this._weekGridScrollTop = null;
    this.calMonth = window.moment().startOf("month");
    this.selectedDate = window.moment().format("YYYY-MM-DD");
    this._cachedData = null;
    this.data = null;
    this._cacheAt = 0;
    this._dirtyPaths = new Set();
    this._justAddedTexts = new Set();
    this._fileTaskCache = new Map();
    this._scriptMetaCache = new Map();
    this._canvasMetaCache = new Map();
    this._bookQuoteCache = new Map();
    this._snapshotCache = new Map();
    this._nativeMemoCache = new Map();
    this._noteMetaCache = new Map();
    this._storeCache = new Map();
    this._studioDerivedCache = null;
    this._renderSeq = 0;
    this._heroVisitSeq = 0;
    this._heroPrevVisitPath = "";
    this._heroCurrentCoverPath = "";
    this._heroManualOffset = 0;
    this._lastSelfWriteAt = 0;
    this._lastRenderedTab = this.activeTab;
    this._lastRenderedCalMode = this.calMode;
    this._undoToastEl = null;
    this._undoTimer = null;
    this._undoTickTimer = null;
    this._togglingKeys = new Set();
    this._pulseKey = "";
    this._dayGridScrollTop = null;
    this._dayGridDate = "";
    this._nowLineTimer = null;
    this._onboardingTimer = null;
    this._homeJotDraft = "";
    this._homeJotPinned = false;
    try {
      this._homeJotDraft = window.localStorage?.getItem("atelier-home-jot-draft") || "";
    } catch (_) {}
    this._draggedBook = null;
    this._deferredRender = false;
    this._activeCleanupFns = new Set();
    this._viewCleanupFns = new Set();
    this._viewAbortCtrl = null;
    this._galDisplayCleanup = null;
    this._bmToolsCleanup = null;
    this._taskFilterTimer = null;
    this._studioSearchTimer = null;
    this.canvasEditMode = false;
    this.canvasCatalogOpen = false;
    this._canvasHistoryByTab = new Map();
    this._splitResizerCtrl = null;
    this._onKeyDown = (e) => this.handleKeyDown(e);
    if (this.plugin && typeof this.plugin.syncAllStudioViewsForStyle !== "function") {
      this.plugin.syncAllStudioViewsForStyle = (opts = {}) =>
        AtelierStudioView.syncAllForStyle(this.plugin.app, opts);
    }
  }

  static async syncAllForStyle(app, opts = {}) {
    const leaves = app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER) || [];
    const jobs = [];
    for (const leaf of leaves) {
      const v = leaf?.view;
      if (v && typeof v.syncWorkspaceStyleState === "function") {
        jobs.push(v.syncWorkspaceStyleState(opts));
      }
    }
    await Promise.all(jobs);
  }

  async syncWorkspaceStyleState(opts = {}) {
    const s = this.plugin?.settings || {};
    this.calMode = s.defaultCalendarMode || "tasks";
    this._bmLayoutInit = false;
    const savedBm = String(s.bookmarkViewMode || "").toLowerCase();
    if (savedBm === "masonry" || savedBm === "cards") this.bmLayout = "cards";
    else if (savedBm === "compact" || savedBm === "list") this.bmLayout = savedBm;
    this.memoDensity = s.memosDefaultDensity || "cozy";
    this.memoFilter = "all";
    this.adaptiveSeedOffset = 0;
    this.showAllOverviewTasks = false;
    if (this._expandedTaskWidgets && typeof this._expandedTaskWidgets.clear === "function") {
      this._expandedTaskWidgets.clear();
    }
    if (opts.keepActiveTab && this._isSpaceOn(this.activeTab)) {
      // Preserve active tab when explicitly requested and still enabled
    } else {
      this.activeTab =
        typeof CORE.resolveLandingTab === "function"
          ? CORE.resolveLandingTab(s, s.defaultTab)
          : s.defaultTab || "overview";
    }
    if (typeof this.invalidateCache === "function") {
      this.invalidateCache(false, "", false);
    }
    if (this.contentEl?.isConnected && typeof this.render === "function") {
      await this.render({ preserveScroll: Boolean(opts.preserveScroll) });
    }
  }

  getViewType() {
    return VIEW_TYPE_ATELIER;
  }

  getDisplayText() {
    return "The Atelier";
  }

  getIcon() {
    return "layout-grid";
  }

  _registerCleanup(fn) {
    if (typeof fn !== "function") return () => {};
    this._activeCleanupFns.add(fn);
    return () => this._activeCleanupFns.delete(fn);
  }

  _unregisterCleanup(fn) {
    if (typeof fn === "function") this._activeCleanupFns.delete(fn);
  }

  _runCleanupFns() {
    if (!this._activeCleanupFns || this._activeCleanupFns.size === 0) return;
    const fns = Array.from(this._activeCleanupFns);
    this._activeCleanupFns.clear();
    for (const fn of fns) {
      try {
        fn();
      } catch (_) {}
    }
  }

  _registerViewCleanup(fn) {
    if (typeof fn !== "function") return () => {};
    if (!this._viewCleanupFns) this._viewCleanupFns = new Set();
    this._viewCleanupFns.add(fn);
    return () => this._viewCleanupFns.delete(fn);
  }

  _unregisterViewCleanup(fn) {
    if (typeof fn === "function" && this._viewCleanupFns) this._viewCleanupFns.delete(fn);
  }

  _runViewCleanupFns() {
    if (!this._viewCleanupFns || this._viewCleanupFns.size === 0) return;
    const fns = Array.from(this._viewCleanupFns);
    this._viewCleanupFns.clear();
    for (const fn of fns) {
      try {
        fn();
      } catch (_) {}
    }
  }

  _bindViewDomEvent(target, type, handler, options) {
    if (!target || typeof target.addEventListener !== "function") return () => {};
    const signal = this._viewAbortCtrl ? this._viewAbortCtrl.signal : undefined;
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
      this._unregisterViewCleanup(cleanup);
    };
    this._registerViewCleanup(cleanup);
    return cleanup;
  }

  _getVaultPaths() {
    if (typeof CORE.getVaultPaths === "function") {
      return CORE.getVaultPaths(this.app, this.plugin.settings);
    }
    if (this._cachedData?.vp) return this._cachedData.vp;
    return CORE.detectVaultPaths(
      this.app.vault.getMarkdownFiles().map((f) => f.path),
      this.plugin.settings.vaultPaths
    );
  }

  _getDailyDir() {
    return this._getVaultPaths().dailyDir || "0-planning/1-daily";
  }

  _getDefaultChannelId() {
    if (typeof CORE.getDefaultChannelId === "function") {
      return CORE.getDefaultChannelId(this.plugin.settings);
    }
    const chs = Array.isArray(this.plugin.settings.channels) && this.plugin.settings.channels.length > 0
      ? this.plugin.settings.channels
      : DEFAULT_CHANNELS;
    return chs[0]?.id || "main";
  }

  invalidateCache(isSelfWrite = true, dirtyPath = "", clearFileCaches = false) {
    this._cachedData = null;
    this._cacheAt = 0;
    if (dirtyPath) {
      if (/\.(md|canvas)$/i.test(dirtyPath)) this._dirtyPaths.add(dirtyPath);
      this._fileTaskCache.delete(dirtyPath);
      this._scriptMetaCache.delete(dirtyPath);
      this._canvasMetaCache.delete(dirtyPath);
      this._bookQuoteCache.delete(dirtyPath);
      this._snapshotCache.delete(dirtyPath);
      this._nativeMemoCache.delete(dirtyPath);
      this._noteMetaCache.delete(dirtyPath);
      this._storeCache.delete(dirtyPath);
      if (dirtyPath.startsWith("3-resources/Integrations/Synced/")) this._syncedJsonCache = null;
      if (dirtyPath.startsWith("1-projects/content/")) this._studioDerivedCache = null;
      if (isSelfWrite) this.plugin?.recordSelfWrite?.(dirtyPath);
    } else if (clearFileCaches) {
      this._fileTaskCache.clear();
      this._scriptMetaCache.clear();
      this._canvasMetaCache.clear();
      this._bookQuoteCache.clear();
      this._snapshotCache.clear();
      this._nativeMemoCache.clear();
      this._noteMetaCache.clear();
      this._storeCache.clear();
      this._syncedJsonCache = null;
      this._studioDerivedCache = null;
    } else {
      this._storeCache.clear();
    }
    if (isSelfWrite) this._lastSelfWriteAt = Date.now();
  }

  async onOpen() {
    if (this._viewAbortCtrl) {
      try {
        this._viewAbortCtrl.abort();
      } catch (_) {}
    }
    this._runViewCleanupFns();
    this._viewAbortCtrl = typeof AbortController === "function" ? new AbortController() : null;
    this._bindViewDomEvent(window, "keydown", this._onKeyDown);
    await this.render();
    if (!this.plugin.settings.onboardingCompleted && !this.plugin._onboardingShownThisSession) {
      this.plugin._onboardingShownThisSession = true;
      if (this._onboardingTimer) clearTimeout(this._onboardingTimer);
      this._onboardingTimer = setTimeout(() => {
        this._onboardingTimer = null;
        if (this.contentEl?.isConnected) this.plugin.openOnboardingModal(this);
      }, 220);
    }
  }

  async onClose() {
    this._closeMiniCalendar?.();
    if (this._viewAbortCtrl) {
      try {
        this._viewAbortCtrl.abort();
      } catch (_) {}
      this._viewAbortCtrl = null;
    }
    this._runViewCleanupFns();
    this._runCleanupFns();
    if (this._onboardingTimer) {
      clearTimeout(this._onboardingTimer);
      this._onboardingTimer = null;
    }
    if (this._scrollFadeCtrl) {
      try {
        this._scrollFadeCtrl.destroy();
      } catch (_) {}
      this._scrollFadeCtrl = null;
    }
    if (this._viewportBlurCtrl) {
      try {
        this._viewportBlurCtrl.destroy();
      } catch (_) {}
      this._viewportBlurCtrl = null;
    }
    if (this._splitResizerCtrl) {
      try {
        this._splitResizerCtrl.destroy();
      } catch (_) {}
      this._splitResizerCtrl = null;
    }
    if (typeof this._galDisplayCleanup === "function") {
      try {
        this._galDisplayCleanup();
      } catch (_) {}
    }
    if (typeof this._bmToolsCleanup === "function") {
      try {
        this._bmToolsCleanup();
      } catch (_) {}
    }
    if (this._taskFilterTimer) {
      clearTimeout(this._taskFilterTimer);
      this._taskFilterTimer = null;
    }
    if (this._studioSearchTimer) {
      clearTimeout(this._studioSearchTimer);
      this._studioSearchTimer = null;
    }
    if (this._activeTour) this._activeTour.stop();
    if (this._galleryVideoObserver) {
      try {
        this._galleryVideoObserver.disconnect();
      } catch (_) {}
      this._galleryVideoObserver = null;
    }
    document.body?.classList?.remove("at-task-dragging");
    if (this._nowLineTimer) {
      clearInterval(this._nowLineTimer);
      this._nowLineTimer = null;
    }
    if (this._undoTimer) {
      clearTimeout(this._undoTimer);
      this._undoTimer = null;
    }
    if (this._undoTickTimer) {
      clearInterval(this._undoTickTimer);
      this._undoTickTimer = null;
    }
    if (this._undoToastEl) {
      this._undoToastEl.remove();
      this._undoToastEl = null;
    }
  }

  openCommandPalette(initialQuery = "") {
    new AtelierCommandModal(this.app, this, initialQuery).open();
  }

  // The narrow header uses the same actions as the wide bar. Only build the list on demand.
  _openWorkspaceTools(trigger) {
    if (this._closeWorkspaceTools) {
      this._closeWorkspaceTools();
      return;
    }
    const actions = trigger.parentElement;
    const doc = trigger.ownerDocument;
    const win = doc.defaultView;
    const panel = doc.body.createDiv({
      cls: "at-canvas-ctx-menu at-workspace-tools",
      attr: { role: "group", "aria-label": "Workspace tools" },
    });
    this.plugin.applyAtelierAppearance?.(panel);
    const abort = new win.AbortController();
    const close = (restore = false) => {
      abort.abort();
      panel.remove();
      trigger.setAttribute("aria-expanded", "false");
      this._closeWorkspaceTools = null;
      if (restore && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
    this._closeWorkspaceTools = close;
    const add = (selector, icon, label) => {
      const source = actions.querySelector(selector);
      if (!source) return;
      const item = panel.createEl("button", { cls: "at-ctx-item", attr: { type: "button" } });
      mountAtIcon(item.createSpan(), icon, { size: 15 });
      item.createSpan({ text: label });
      item.addEventListener("click", () => {
        close(true);
        source.click();
      });
    };
    add(".at-profile-btn", "activity", "Profile");
    add(".at-customize-btn:not(.is-active)", "sliders", "Customize canvas");
    add(".at-voice-bar-chev", "mic", "Voice & accessibility");
    add(".at-cfg-btn", "settings", "Settings");
    trigger.setAttribute("aria-expanded", "true");
    const rect = trigger.getBoundingClientRect();
    panel.style.right = Math.max(8, win.innerWidth - rect.right) + "px";
    panel.style.top = Math.max(8, Math.min(rect.bottom + 6, win.innerHeight - panel.offsetHeight - 8)) + "px";
    const items = Array.from(panel.querySelectorAll("button"));
    const outside = (e) => {
      if (!panel.contains(e.target) && !trigger.contains(e.target)) close();
    };
    const opts = { signal: abort.signal, capture: true };
    doc.addEventListener("pointerdown", outside, opts);
    doc.addEventListener("focusin", outside, opts);
    win.addEventListener("resize", () => close(), opts);
    panel.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Escape") {
        e.preventDefault();
        close(true);
      } else if (["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) {
        e.preventDefault();
        const index = items.indexOf(doc.activeElement);
        const next = e.key === "Home" ? 0 : e.key === "End" ? items.length - 1
          : (index + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        items[next].focus();
      }
    });
    items[0].focus({ preventScroll: true });
  }

  openProjectModal(existingProject = null, opts = {}) {
    new AtelierProjectModal(this.app, this, existingProject, opts).open();
  }

  openGoalModal(existingGoal = null, opts = {}) {
    new AtelierGoalModal(this.app, this, existingGoal, opts).open();
  }

  openAreaModal() {
    new AtelierAreaModal(this.app, this).open();
  }

  openBookmarkModal(existingBookmark = null, opts = {}) {
    new AtelierBookmarkModal(this.app, this, existingBookmark, opts).open();
  }

  openDailyWrapModal() {
    new AtelierDailyWrapModal(this.app, this, this._cachedData).open();
  }

  openTemplateStudio(initialKey = "project") {
    new AtelierTemplateStudioModal(this.app, this, initialKey).open();
  }

  openProfileDashboard(section = "overview") {
    const valid = ["overview", "bookmarks", "tasks", "reading", "creative"];
    const nextSec = String(section || "overview").toLowerCase();
    this.navigateToTab("profile", {
      beforeRender: () => {
        this.profileSection = valid.includes(nextSec) ? nextSec : "overview";
      },
    });
  }

  _isSpaceOn(tabId) {
    if (typeof CORE.isSpaceEnabled === "function") return CORE.isSpaceEnabled(this.plugin.settings, tabId);
    return true;
  }

  _spaceLabel(tabId) {
    const id = String(tabId || "");
    if (id === "profile") return "Profile";
    if (id === "media") return "Media";
    if (id.startsWith("canvas-")) {
      const ct = (this.plugin.settings.customCanvasTabs || []).find((t) => t && t.id === id);
      return ct?.name ? String(ct.name) : "Canvas";
    }
    const lbl = typeof CORE.getSpaceLabel === "function" ? CORE.getSpaceLabel(this.plugin.settings, id) : "";
    return lbl || id.charAt(0).toUpperCase() + id.slice(1);
  }

  /**
   * The one consent-respecting way to move between Studio spaces.
   * Enabled → switch (Wave 15 transitions intact). Disabled → never flip settings silently:
   * run opts.fallback() or show a calm "<Space> space is off" toast with an explicit Enable.
   */
  navigateToTab(tabId, opts = {}) {
    const id = String(tabId || "").trim();
    if (!id) return false;
    if (!this._isSpaceOn(id)) {
      if (typeof opts.fallback === "function") {
        try {
          opts.fallback();
        } catch (err) {
          console.error("[atelier] navigateToTab fallback:", err);
        }
      } else {
        this._showSpaceOffToast(id);
      }
      return false;
    }
    if (typeof opts.beforeRender === "function") {
      try {
        opts.beforeRender(this);
      } catch (err) {
        console.error("[atelier] navigateToTab beforeRender:", err);
      }
    }
    if (opts.calendarView && id === "calendar") this.calMode = String(opts.calendarView);
    if (this.activeTab !== id && opts.sound !== false) this.plugin.playSound?.("tab");
    if (opts.origin === "bar") this._expNavOrigin = "bar";
    this.activeTab = id;
    this.render({ preserveScroll: Boolean(opts.preserveScroll) });
    return true;
  }

  _showSpaceOffToast(tabId) {
    const id = String(tabId || "").trim();
    const def = typeof CORE.getSpaceDef === "function" ? CORE.getSpaceDef(id) : null;
    const label = this._spaceLabel(id);
    const flag = def?.flag || (id === "profile" ? "showProfileButton" : "");
    if (!flag || typeof this.showUndoToast !== "function") {
      new Notice(`${label} is off`);
      return;
    }
    this.showUndoToast(
      `${label} space is off`,
      async () => {
        const s = this.plugin.settings;
        s[flag] = true;
        await this.plugin.saveSettings();
        this.plugin.playSound?.("tab");
        this.activeTab = id;
        if (typeof this.plugin.refreshOpenViews === "function") await this.plugin.refreshOpenViews();
        else await this.render({ preserveScroll: false });
      },
      { actionLabel: "Enable", icon: def?.icon || "layers", durationMs: 6000 }
    );
  }

  /** Canvas tab Customize mode should open on: current canvas → Home → first custom canvas. */
  _canvasTabForCustomize() {
    const onCanvas =
      typeof this.isCanvasTab === "function"
        ? Boolean(this.isCanvasTab(this.activeTab))
        : this.activeTab === "overview" || String(this.activeTab || "").startsWith("canvas-");
    if (onCanvas) return this.activeTab;
    if (this._isSpaceOn("overview")) return "overview";
    const firstCustom = this._getOrderedStudioTabs().find(([id]) => String(id).startsWith("canvas-"));
    return firstCustom ? firstCustom[0] : "";
  }

  _enterCanvasCustomize(toggle = false) {
    const target = this._canvasTabForCustomize();
    if (!target) {
      this._showSpaceOffToast("overview");
      return;
    }
    if (target !== this.activeTab) {
      this.activeTab = target;
      if (typeof this.toggleCanvasEditMode === "function") this.toggleCanvasEditMode(true);
      else {
        this.canvasEditMode = true;
        this.render({ preserveScroll: false });
      }
      return;
    }
    if (typeof this.toggleCanvasEditMode === "function") {
      if (toggle) this.toggleCanvasEditMode();
      else this.toggleCanvasEditMode(true);
    } else {
      this.canvasEditMode = toggle ? !this.canvasEditMode : true;
      this.render({ preserveScroll: true });
    }
  }

  /** "single" when exactly one space is on, else "multi". */
  _getSpacesMode(tabs = null) {
    const list = Array.isArray(tabs) ? tabs : this._getOrderedStudioTabs();
    return list.length === 1 ? "single" : "multi";
  }

  /** Spaces with their own primary capture CTA: the topbar Capture steps aside for them. */
  _spaceOwnsCapture(tabId) {
    return ["bookmarks", "library", "gallery", "memos", "ecosystem"].includes(String(tabId || ""));
  }

  /** Native capture wins over Quick Capture when standalone, or when no task/idea space is on. */
  _shouldUseNativeCapture() {
    if (!this._spaceOwnsCapture(this.activeTab)) return false;
    if (this._getSpacesMode() === "single") return true;
    return typeof CORE.hasQuickCaptureSpace === "function" ? !CORE.hasQuickCaptureSpace(this.plugin.settings) : false;
  }

  /** n / c inside a space that captures natively (Bookmarks, Books, Gallery…). Returns true when handled. */
  _openNativeCapture() {
    const tab = String(this.activeTab || "");
    const primary = this.contentEl?.querySelector?.("[data-at-primary-capture]");
    if (primary && this._spaceOwnsCapture(tab)) {
      if (typeof primary.focus === "function" && /^(TEXTAREA|INPUT)$/.test(primary.tagName || "")) primary.focus();
      else if (typeof primary.click === "function") primary.click();
      return true;
    }
    if (tab === "bookmarks" && typeof this.openBookmarkModal === "function") {
      this.openBookmarkModal();
      return true;
    }
    if (tab === "library") {
      if (typeof this.openAddBookDrawer === "function") {
        this.openAddBookDrawer("search");
        return true;
      }
      if (typeof this.openBookUploadModal === "function") {
        this.openBookUploadModal();
        return true;
      }
    }
    return false;
  }

  _getOrderedStudioTabs() {
    const s = this.plugin.settings;
    if (typeof CORE.getEnabledStudioTabs === "function") return CORE.getEnabledStudioTabs(s);
    const archKey = String(s.workspaceArchetype || "creator").toLowerCase();
    const archStudioLabel =
      archKey === "builder"
        ? "Studio"
        : archKey === "writer" || archKey === "scholar"
        ? "Writing"
        : "Content";
    const baseTabs = [
      ["overview", "Home"],
      ["calendar", "Agenda"],
    ];
    if (s.showContentTab !== false) baseTabs.push(["studio", archStudioLabel]);
    if (s.showLibraryTab) baseTabs.push(["library", "Books"]);
    if (s.showGalleryTab) baseTabs.push(["gallery", "Gallery"]);
    if (s.showBookmarksTab) baseTabs.push(["bookmarks", "Bookmarks"]);
    if (s.showMemosTab !== false) baseTabs.push(["memos", "Jots"]);
    if (s.showEmailTab) baseTabs.push(["email", "Inbox"]);
    if (s.showServerTab) baseTabs.push(["ecosystem", "Homelab"]);
    const customTabs = Array.isArray(s.customCanvasTabs) ? s.customCanvasTabs : [];
    for (const ct of customTabs) {
      if (ct && typeof ct.id === "string" && ct.id.startsWith("canvas-") && ct.name) {
        baseTabs.push([ct.id, String(ct.name)]);
      }
    }
    return typeof CORE.orderStudioTabs === "function"
      ? CORE.orderStudioTabs(baseTabs, s.tabOrder)
      : baseTabs;
  }

  async reorderStudioTabs(draggedId, targetId, position = "before", opts = {}) {
    const s = this.plugin.settings;
    const visibleTabs = this._getOrderedStudioTabs();
    const visibleIds = visibleTabs.map(([id]) => id);
    const reorderedVisible =
      typeof CORE.reorderStudioTabIds === "function"
        ? CORE.reorderStudioTabIds(visibleIds, draggedId, targetId, position)
        : visibleIds;
    if (reorderedVisible.join("|") === visibleIds.join("|")) return false;

    const prevOrder = Array.isArray(s.tabOrder) ? s.tabOrder.slice() : null;
    const hiddenSaved = Array.isArray(s.tabOrder)
      ? s.tabOrder.filter((id) => id && !reorderedVisible.includes(id))
      : [];
    s.tabOrder = [...reorderedVisible, ...hiddenSaved];
    await this.plugin.saveSettings();
    this.plugin.playSound?.("click");
    this.showUndoToast("Tab order saved", async () => {
      s.tabOrder = prevOrder;
      await this.plugin.saveSettings();
      await this.render({ preserveScroll: true });
    });
    await this.render({ preserveScroll: true });
    if (opts.refocusTabId) {
      const movedEl = this.contentEl?.querySelector?.(`.at-nav-pill[data-tab-id="${CSS.escape(opts.refocusTabId)}"]`);
      movedEl?.focus?.();
    }
    return true;
  }

  _closeCustomTabContextMenu() {
    if (typeof this._tabCtxCleanup === "function") {
      try {
        this._tabCtxCleanup();
      } catch (_) {}
      this._tabCtxCleanup = null;
    }
    if (typeof document !== "undefined") {
      document.querySelectorAll(".at-canvas-ctx-menu[data-ctx-kind=\"custom-tab\"]").forEach((el) => el.remove());
    }
  }

  _openCustomTabContextMenu(e, customTab) {
    if (typeof document === "undefined" || !customTab || !customTab.id) return;
    this._closeCustomTabContextMenu();
    document.querySelectorAll(".at-canvas-ctx-menu").forEach((el) => el.remove());

    const s = this.plugin.settings;
    const menu = document.body.createDiv({
      cls: "at-canvas-ctx-menu",
      attr: {
        role: "menu",
        "data-ctx-kind": "custom-tab",
        "data-tab-id": customTab.id,
      },
    });
    if (typeof this.plugin?.applyAtelierAppearance === "function") {
      this.plugin.applyAtelierAppearance(menu);
    } else {
      const preset = ACCENT_PRESETS[s.accentPreset] || ACCENT_PRESETS.copper;
      menu.style.setProperty("--at-accent", preset.accent);
      menu.style.setProperty("--at-accent-soft", preset.soft);
    }

    const estW = 224;
    const estH = 228;
    const vw = typeof window !== "undefined" ? window.innerWidth : 1280;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;
    const initLeft = Math.max(8, Math.min(Number(e?.clientX) || 12, vw - estW - 8));
    const initTop = Math.max(8, Math.min(Number(e?.clientY) || 12, vh - estH - 8));
    menu.style.position = "fixed";
    menu.style.left = `${Math.round(initLeft)}px`;
    menu.style.top = `${Math.round(initTop)}px`;

    const closeMenu = () => this._closeCustomTabContextMenu();

    const addItem = (label, iconName, actionId, onSelect, opts = {}) => {
      const btn = menu.createEl("button", {
        cls: `at-ctx-item${opts.danger ? " danger" : ""}`,
        attr: {
          type: "button",
          role: "menuitem",
          "data-ctx-action": actionId,
        },
      });
      if (iconName && typeof mountAtIcon === "function") {
        const ico = btn.createSpan({ cls: "at-ctx-item-ico" });
        mountAtIcon(ico, iconName, { size: 13 });
      }
      btn.createSpan({ cls: "at-ctx-item-label", text: label });
      btn.addEventListener("click", async (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        closeMenu();
        await onSelect();
      });
      return btn;
    };

    addItem("Customize Canvas", "sliders", "customize-tab", async () => {
      this.activeTab = customTab.id;
      if (typeof this.toggleCanvasEditMode === "function") {
        this.toggleCanvasEditMode(true);
      } else {
        this.canvasEditMode = true;
        await this.render({ preserveScroll: false });
      }
    });

    addItem("Rename Tab…", "edit", "rename-tab", () => {
      if (typeof this.openCreateCustomTabModal === "function") {
        this.openCreateCustomTabModal(customTab);
      }
    });

    addItem("Duplicate Tab", "duplicate", "duplicate-tab", async () => {
      const prevTabs = Array.isArray(s.customCanvasTabs)
        ? JSON.parse(JSON.stringify(s.customCanvasTabs))
        : [];
      const prevOrder = Array.isArray(s.tabOrder) ? s.tabOrder.slice() : null;
      const prevActive = this.activeTab;

      let res = null;
      if (typeof CORE.duplicateCustomCanvasTab === "function") {
        res = CORE.duplicateCustomCanvasTab(s.customCanvasTabs, customTab.id, s);
      } else {
        const clone = JSON.parse(JSON.stringify(customTab));
        const suffix = Date.now().toString(36).slice(-4);
        clone.id = `${customTab.id}-copy-${suffix}`;
        clone.name = `${customTab.name || "Canvas"} Copy`;
        if (Array.isArray(clone.layout?.widgets)) {
          clone.layout.widgets = clone.layout.widgets.map((w, i) =>
            Object.assign({}, w, { id: `${w.type || "w"}-${suffix}-${i}` })
          );
        }
        res = { tabs: [...(s.customCanvasTabs || []), clone], tab: clone };
      }
      if (!res || !res.tab) return;

      s.customCanvasTabs = res.tabs;
      if (Array.isArray(s.tabOrder) && s.tabOrder.includes(customTab.id)) {
        const idx = s.tabOrder.indexOf(customTab.id);
        const nextOrder = s.tabOrder.filter((id) => id !== res.tab.id);
        nextOrder.splice(idx + 1, 0, res.tab.id);
        s.tabOrder = nextOrder;
      }
      this.activeTab = res.tab.id;
      await this.plugin.saveSettings();
      this.plugin.playSound?.("create");
      this.showUndoToast(`Duplicated "${customTab.name || customTab.id}"`, async () => {
        s.customCanvasTabs = prevTabs;
        s.tabOrder = prevOrder;
        this.activeTab = prevActive;
        await this.plugin.saveSettings();
        await this.render({ preserveScroll: false });
      });
      await this.render({ preserveScroll: false });
    });

    addItem("Export JSON", "download", "export-tab", () => {
      if (typeof this.openCanvasJsonModal === "function") {
        this.openCanvasJsonModal("export");
      }
    });

    menu.createDiv({ cls: "at-ctx-sep", attr: { role: "separator" } });

    addItem(
      "Delete Tab",
      "trash",
      "delete-tab",
      async () => {
        const prevTabs = Array.isArray(s.customCanvasTabs)
          ? JSON.parse(JSON.stringify(s.customCanvasTabs))
          : [];
        const prevOrder = Array.isArray(s.tabOrder) ? s.tabOrder.slice() : null;
        const tabName = customTab.name || customTab.id;
        if (typeof CORE.deleteCustomCanvasTab === "function") {
          s.customCanvasTabs = CORE.deleteCustomCanvasTab(s.customCanvasTabs, customTab.id);
        } else {
          s.customCanvasTabs = (s.customCanvasTabs || []).filter((t) => t && t.id !== customTab.id);
        }
        if (Array.isArray(s.tabOrder)) {
          s.tabOrder = s.tabOrder.filter((id) => id !== customTab.id);
        }
        if (this.activeTab === customTab.id) {
          this.activeTab =
            typeof CORE.resolveLandingTab === "function" ? CORE.resolveLandingTab(s, "overview") : "overview";
        }
        await this.plugin.saveSettings();
        this.plugin.playSound?.("undo");
        this.showUndoToast(`Deleted "${tabName}"`, async () => {
          s.customCanvasTabs = prevTabs;
          s.tabOrder = prevOrder;
          this.activeTab = customTab.id;
          await this.plugin.saveSettings();
          await this.render({ preserveScroll: false });
        });
        await this.render({ preserveScroll: false });
      },
      { danger: true }
    );

    const onOutside = (ev) => {
      if (!menu.contains(ev.target)) closeMenu();
    };
    const onKey = (ev) => {
      if (ev.key === "Escape") {
        ev.preventDefault();
        ev.stopPropagation();
        closeMenu();
      }
    };
    const onDismiss = () => closeMenu();

    setTimeout(() => {
      if (!menu.isConnected) return;
      document.addEventListener("pointerdown", onOutside, true);
      document.addEventListener("contextmenu", onOutside, true);
      window.addEventListener("keydown", onKey, true);
      window.addEventListener("resize", onDismiss);
      this.contentEl?.addEventListener("scroll", onDismiss, { passive: true });
    }, 0);

    requestAnimationFrame(() => {
      if (!menu.isConnected || typeof window === "undefined") return;
      const r = menu.getBoundingClientRect();
      if (r.right > window.innerWidth - 8) {
        menu.style.left = `${Math.max(8, Math.round(window.innerWidth - r.width - 8))}px`;
      }
      if (r.bottom > window.innerHeight - 8) {
        menu.style.top = `${Math.max(8, Math.round(window.innerHeight - r.height - 8))}px`;
      }
    });

    const cleanup = () => {
      document.removeEventListener("pointerdown", onOutside, true);
      document.removeEventListener("contextmenu", onOutside, true);
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("resize", onDismiss);
      this.contentEl?.removeEventListener("scroll", onDismiss);
      if (menu.parentNode) menu.remove();
    };
    this._tabCtxCleanup = cleanup;
    this._registerCleanup(() => {
      if (this._tabCtxCleanup === cleanup) {
        this._tabCtxCleanup = null;
        cleanup();
      }
    });
  }

  handleKeyDown(e) {
    if (this.app.workspace.activeLeaf?.view !== this) return;
    if (
      document.querySelector(
        ".modal-container, .at-focus-overlay, dialog[open]"
      )
    ) {
      return;
    }
    if ((e.metaKey || e.ctrlKey) && !e.altKey && e.key.toLowerCase() === "k") {
      e.preventDefault();
      this.openCommandPalette("");
      return;
    }
    if ((e.metaKey || e.ctrlKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === "e") {
      e.preventDefault();
      this._enterCanvasCustomize(true);
      return;
    }
    if (
      this.canvasEditMode &&
      (e.metaKey || e.ctrlKey) &&
      !e.altKey &&
      (e.key.toLowerCase() === "z" || (e.ctrlKey && !e.metaKey && !e.shiftKey && e.key.toLowerCase() === "y"))
    ) {
      const modTag = (e.target?.tagName || "").toUpperCase();
      const modEditable =
        modTag === "INPUT" || modTag === "TEXTAREA" || modTag === "SELECT" || Boolean(e.target?.isContentEditable);
      if (!modEditable) {
        e.preventDefault();
        if (e.key.toLowerCase() === "y" || e.shiftKey) {
          this.redoCanvasLayout?.();
        } else {
          this.undoCanvasLayout?.();
        }
        return;
      }
    }
    if (
      !e.defaultPrevented &&
      (e.metaKey || e.ctrlKey) &&
      !e.altKey &&
      !e.shiftKey &&
      e.key.toLowerCase() === "a" &&
      this.activeTab === "gallery"
    ) {
      const origin = (typeof e.composedPath === "function" ? e.composedPath()[0] : e.target) || e.target;
      const isEditable =
        origin &&
        ((origin.matches && origin.matches(':read-write, select, input[type="range"], [role="slider"]')) ||
          origin.tagName === "INPUT" ||
          origin.tagName === "TEXTAREA" ||
          origin.tagName === "SELECT" ||
          origin.isContentEditable);
      const gridEl = this.contentEl?.querySelector?.(".at-masonry-grid");
      const inGalleryGrid = Boolean(gridEl && document.activeElement && gridEl.contains(document.activeElement));
      if (!isEditable && (inGalleryGrid || this.gallerySelectMode || this._selectedGalleryPaths.size > 0)) {
        e.preventDefault();
        if (typeof this.selectAllVisibleGallery === "function") {
          this.selectAllVisibleGallery();
        }
        return;
      }
    }
    if (!e.defaultPrevented && this.canvasEditMode) {
      const onCanvasForKeys =
        typeof this.isCanvasTab === "function"
          ? Boolean(this.isCanvasTab(this.activeTab))
          : this.activeTab === "overview" || String(this.activeTab || "").startsWith("canvas-");
      if (onCanvasForKeys && typeof this._handleSelectedWidgetKeyDown === "function") {
        const keyOrigin = (typeof e.composedPath === "function" ? e.composedPath()[0] : e.target) || e.target;
        const keyTag = (keyOrigin?.tagName || "").toUpperCase();
        const keyEditable =
          keyTag === "INPUT" ||
          keyTag === "TEXTAREA" ||
          keyTag === "SELECT" ||
          Boolean(keyOrigin?.isContentEditable);
        if (!keyEditable) {
          const kLow = String(e.key || "").toLowerCase();
          const isDupKey = (e.metaKey || e.ctrlKey) && !e.altKey && !e.shiftKey && kLow === "d";
          const isAltArrow =
            e.altKey &&
            !e.metaKey &&
            !e.ctrlKey &&
            (e.key === "ArrowUp" || e.key === "ArrowDown" || e.key === "ArrowLeft" || e.key === "ArrowRight");
          const isPlainStudioKey =
            !e.metaKey &&
            !e.ctrlKey &&
            !e.altKey &&
            (e.key === "[" ||
              e.key === "]" ||
              e.key === "{" ||
              e.key === "}" ||
              e.code === "BracketLeft" ||
              e.code === "BracketRight" ||
              e.key === "Backspace" ||
              e.key === "Delete");
          if (isDupKey || isAltArrow || isPlainStudioKey) {
            const handled = this._handleSelectedWidgetKeyDown(e);
            if (handled || e.defaultPrevented) return;
          }
        }
      }
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target?.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) {
      if (e.key === "Escape") e.target.blur();
      return;
    }
    const tabs = this._getOrderedStudioTabs().map(([id]) => id);

    if (/^[1-9]$/.test(e.key) && tabs.length > 1 && Number(e.key) <= tabs.length) {
      e.preventDefault();
      this.navigateToTab(tabs[Number(e.key) - 1], { origin: "bar" });
      return;
    }
    if (e.key === "Escape") {
      if (this.canvasEditMode) {
        e.preventDefault();
        if (this.canvasCatalogOpen) {
          this.canvasCatalogOpen = false;
          this.render({ preserveScroll: true });
        } else if (typeof this.toggleCanvasEditMode === "function") {
          this.toggleCanvasEditMode(false);
        } else {
          this.canvasEditMode = false;
          this.render({ preserveScroll: true });
        }
        return;
      }
      if (this.calendarFullScreen && this.activeTab === "calendar") {
        e.preventDefault();
        this.calendarFullScreen = false;
        this.render({ preserveScroll: true });
        return;
      }
      if (this._selectedTaskKeys.size > 0 || this.taskSelectMode) {
        e.preventDefault();
        this._selectedTaskKeys.clear();
        this.taskSelectMode = false;
        this.render({ preserveScroll: true });
        return;
      }
      if (this.activeTab === "memos" && this._editingMemoId) {
        e.preventDefault();
        this._editingMemoId = "";
        this.render({ preserveScroll: true });
        return;
      }
      if (this.activeTab === "gallery" && this._galleryManageMode && (this._mediaInspectorPath || this._selectedMediaPaths?.size > 0 || this.mediaSelectMode)) {
        e.preventDefault();
        if (this._mediaInspectorPath) {
          this._mediaInspectorPath = "";
          this._mediaConfirmTrashPath = "";
        } else {
          this._selectedMediaPaths?.clear();
          this.mediaSelectMode = false;
        }
        this.render({ preserveScroll: true });
        return;
      }
      if (this.activeTab === "gallery" && (this._selectedGalleryPaths.size > 0 || this.gallerySelectMode)) {
        e.preventDefault();
        if (typeof this.clearGallerySelection === "function") {
          this.clearGallerySelection();
        } else {
          this._selectedGalleryPaths.clear();
          this.gallerySelectMode = false;
          this._galleryLastSelectIdx = -1;
          this.render({ preserveScroll: true });
        }
        return;
      }
    }
    if (e.key === "[" && this.activeTab === "calendar" && (this.calMode === "day" || this.calMode === "month")) {
      e.preventDefault();
      this.plugin.settings.hideCalendarTasksPane = !this.plugin.settings.hideCalendarTasksPane;
      this.plugin.saveSettings();
      this.render({ preserveScroll: true });
      return;
    }
    if (e.key === "/") {
      e.preventDefault();
      const si = this.contentEl.querySelector(".at-search-input");
      if (si?.getClientRects().length) si.focus();
      else this.openCommandPalette();
      return;
    }
    if (e.key === "n" || e.key === "c") {
      e.preventDefault();
      if (this.activeTab === "memos") {
        const memoTa = this.contentEl.querySelector(".at-memo-composer .at-memo-ta");
        if (memoTa) {
          memoTa.focus();
          return;
        }
      }
      const inline = this.contentEl.querySelector(".at-composer-title, .at-quickadd-wrap .at-inline-input")
        || this.contentEl.querySelector(".at-inline-input");
      if (inline && this.activeTab === "calendar") {
        inline.focus();
      } else if (this._shouldUseNativeCapture() && this._openNativeCapture()) {
        // handled by the space's own primary capture
      } else {
        this.openQuickCapture();
      }
      return;
    }
    if (e.key === "f") {
      e.preventDefault();
      if (this.activeTab === "calendar" && this.calMode === "tasks" && this.taskKbIdx >= 0 && this._visibleTaskRows?.[this.taskKbIdx]) {
        const ft = this._visibleTaskRows[this.taskKbIdx];
        this.plugin.startFocusOnTask(ft.text, ft, this);
      } else {
        this.plugin.toggleFocusTimer();
      }
      return;
    }
    if (this.activeTab === "calendar" && this.calMode === "tasks" && Array.isArray(this._visibleTaskRows) && this._visibleTaskRows.length > 0) {
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        this.taskKbIdx = Math.min(this._visibleTaskRows.length - 1, this.taskKbIdx + 1);
        this.syncTaskKbHighlight();
        return;
      }
      if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        this.taskKbIdx = Math.max(0, this.taskKbIdx <= 0 ? 0 : this.taskKbIdx - 1);
        this.syncTaskKbHighlight();
        return;
      }
      if (this.taskKbIdx >= 0 && this._visibleTaskRows[this.taskKbIdx]) {
        const focusedTask = this._visibleTaskRows[this.taskKbIdx];
        if (e.key === "x") {
          e.preventDefault();
          const rowEl = this.contentEl.querySelectorAll(".at-panel .at-focus-item")[this.taskKbIdx] || null;
          this.toggleTask(focusedTask, rowEl);
          return;
        }
        if (e.key === "e" || e.key === "Enter") {
          e.preventDefault();
          this.openTaskInspector(focusedTask);
          return;
        }
      }
    }
    if (
      this.activeTab === "studio" &&
      (this.contentMode === "grid" || this.contentMode === "triage") &&
      Array.isArray(this._visibleStudioItems) &&
      this._visibleStudioItems.length > 0
    ) {
      if (e.key === "j" || e.key === "ArrowDown") {
        e.preventDefault();
        this.studioKbIdx = Math.min(this._visibleStudioItems.length - 1, this.studioKbIdx + 1);
        this.syncStudioKbHighlight();
        return;
      }
      if (e.key === "k" || e.key === "ArrowUp") {
        e.preventDefault();
        this.studioKbIdx = Math.max(0, this.studioKbIdx <= 0 ? 0 : this.studioKbIdx - 1);
        this.syncStudioKbHighlight();
        return;
      }
      if (this.studioKbIdx >= 0 && this._visibleStudioItems[this.studioKbIdx]) {
        const focusedScript = this._visibleStudioItems[this.studioKbIdx];
        if (e.key === "e") {
          e.preventDefault();
          this.openScriptInspector(focusedScript);
          return;
        }
        if (e.key === "Enter") {
          e.preventDefault();
          if (e.shiftKey) this.openTeleprompterModal(focusedScript, "teleprompter");
          else if (this.contentMode === "triage") this.openScriptInspector(focusedScript);
          else this.openPath(focusedScript.path, true);
          return;
        }
      }
    }
    if (
      this.activeTab === "library" &&
      this.libFilter === "highlights" &&
      this.libHlMode === "review" &&
      Array.isArray(this._activeReviewDeck) &&
      this._activeReviewDeck.length > 0
    ) {
      const cur = this._activeReviewDeck[Math.min(this.reviewIdx, this._activeReviewDeck.length - 1)];
      if (e.key === "ArrowRight" || e.key === "k" || e.key === "K") {
        e.preventDefault();
        if (cur) this.handleReviewAction(cur, "keep");
        return;
      }
      if (e.key === "s" || e.key === "S") {
        e.preventDefault();
        if (cur) this.handleReviewAction(cur, "snooze");
        return;
      }
      if (e.key === "m" || e.key === "M") {
        e.preventDefault();
        if (cur) this.handleReviewAction(cur, "mastered");
        return;
      }
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        this.reviewIdx = Math.max(0, this.reviewIdx - 1);
        this.render({ preserveScroll: true });
        return;
      }
    }
    if (e.key === "t" && this.activeTab === "calendar") {
      e.preventDefault();
      this.selectedDate = window.moment().format("YYYY-MM-DD");
      this.calMonth = window.moment().startOf("month");
      this.render({ preserveScroll: true });
      return;
    }
    if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && this.activeTab === "calendar" && this.calMode !== "tasks") {
      e.preventDefault();
      const dir = e.key === "ArrowRight" ? 1 : -1;
      if (this.calMode === "day") {
        this.selectedDate = window.moment(this.selectedDate).add(dir, "days").format("YYYY-MM-DD");
        this.calMonth = window.moment(this.selectedDate).startOf("month");
      } else if (this.calMode === "week") {
        this.selectedDate = window.moment(this.selectedDate).add(dir * 7, "days").format("YYYY-MM-DD");
        this.calMonth = window.moment(this.selectedDate).startOf("month");
      } else if (this.calMode === "month") {
        this.calMonth = this.calMonth.clone().add(dir, "months");
        this.selectedDate = this.calMonth.format("YYYY-MM-DD");
      } else {
        this.calMonth = this.calMonth.clone().add(dir, "years");
        this.selectedDate = this.calMonth.format("YYYY-MM-DD");
      }
      this.render({ preserveScroll: true });
      return;
    }
    if (e.key === "?") {
      e.preventDefault();
      const ctx = this.activeTab === "studio" ? "studio" : this.activeTab === "calendar" ? "calendar" : "global";
      this.plugin.openShortcutsModal(ctx);
      return;
    }
    if (e.key === "Escape") {
      if (this.realignOpen || this.kbdHelpOpen) {
        this.realignOpen = false;
        this.kbdHelpOpen = false;
        this.render({ preserveScroll: true });
      }
    }
  }

  async openPath(filePath, newTab = false) {
    const clean = filePath.replace(/\.md$/, "");
    const vp =
      this._cachedData?.vp ||
      CORE.detectVaultPaths(this.app.vault.getMarkdownFiles().map((f) => f.path), this.plugin.settings.vaultPaths);
    const baseName = clean.split("/").pop() || "";
    const dirPath = clean.includes("/") ? clean.slice(0, clean.lastIndexOf("/")) : "";
    const isDailyTarget =
      /^\d{4}-\d{2}-\d{2}$/.test(baseName) &&
      (filePath.startsWith("0-planning/1-daily/") || filePath.startsWith(`${vp.dailyDir}/`));

    let file =
      this.app.vault.getAbstractFileByPath(filePath) ||
      this.app.vault.getAbstractFileByPath(`${clean}.md`) ||
      this.app.metadataCache.getFirstLinkpathDest(clean, "");

    if (isDailyTarget && typeof this.plugin?.ensureDailyNote === "function") {
      const res = await this.plugin.ensureDailyNote(baseName, {
        vp,
        dailyDir: dirPath || vp.dailyDir,
        hydrateIfStub: true,
      });
      file = res.file || file;
      if (res.created || res.hydrated) {
        this._dirtyPaths.add(res.path);
      }
    } else if (!file) {
      const todayStr = window.moment().format("YYYY-MM-DD");
      let templateBody = "";
      if (isDailyTarget) {
        const s = this.plugin.settings;
        templateBody = CORE.buildDailyNoteMarkdown(baseName, {
          vp,
          intention: s.dailyIntentionDate === baseName ? s.dailyIntention : "",
        });
      } else if (/^\d{4}-W\d{2}$/i.test(baseName)) {
        templateBody = CORE.buildPeriodicNoteMarkdown("weekly", baseName, { today: todayStr, title: `Week ${baseName.slice(-2)} · ${baseName.slice(0, 4)}` });
      } else if (/^\d{4}-\d{2}$/.test(baseName)) {
        const mm = window.moment(`${baseName}-01`, "YYYY-MM-DD");
        templateBody = CORE.buildPeriodicNoteMarkdown("monthly", baseName, { today: todayStr, title: mm.isValid() ? mm.format("MMMM YYYY") : baseName });
      } else if (/^\d{4}-Q[1-4]$/i.test(baseName)) {
        templateBody = CORE.buildPeriodicNoteMarkdown("quarterly", baseName, { today: todayStr, title: baseName.replace("-", " · ") });
      } else if (/^\d{4}$/.test(baseName) && (filePath.includes("yearly") || filePath.startsWith(vp.dailyDir))) {
        templateBody = CORE.buildPeriodicNoteMarkdown("yearly", baseName, { today: todayStr, title: `${baseName} Annual Review` });
      }
      if (templateBody) {
        this.plugin.recordSelfWrite(`${clean}.md`);
        if (dirPath) await this.app.vault.adapter.mkdir(dirPath).catch(() => {});
        file = await this.app.vault.create(`${clean}.md`, templateBody);
      }
    }
    if (!file) {
      new Notice(`Could not find ${filePath}`);
      return;
    }
    const leaf = newTab ? this.app.workspace.getLeaf("tab") : this.app.workspace.getLeaf("split");
    await leaf.openFile(file);
  }

  resolveAsset(relPath) {
    const f = this.app.vault.getAbstractFileByPath(relPath);
    return f ? this.app.vault.getResourcePath(f) : "";
  }

  pickCoverUrl(rawCover, usedSet) {
    const clean = rawCover ? String(rawCover).replace(/^[\[\]"]+/, "").replace(/[\[\]"]+$/, "").trim() : "";
    let isGeneric = !clean;
    

    if (!isGeneric) {
      for (const cand of [clean, `assets/images/${clean}`, `3-resources/Media/${clean}`]) {
        const u = this.resolveAsset(cand);
        if (u && !usedSet.has(u)) {
          usedSet.add(u);
          return u;
        }
      }
    }
    for (const fb of FALLBACK_STILLS) {
      const u = this.resolveAsset(fb);
      if (u && !usedSet.has(u)) {
        usedSet.add(u);
        return u;
      }
    }
    return this.resolveAsset(FALLBACK_STILLS[0]);
  }

  _stampOpticalCoverAttrs(el, item = {}) {
    if (!el || typeof CORE === "undefined" || typeof CORE.resolveOpticalCoverAttrs !== "function") return null;
    const resolved = CORE.resolveOpticalCoverAttrs(item, this.plugin?.settings || {});
    for (const cls of resolved.classes) el.classList.add(cls);
    for (const [k, v] of Object.entries(resolved.attrs)) el.setAttribute(k, String(v));
    return resolved;
  }

  _enhanceOpticalMediaCards(root) {
    if (!root || typeof CORE === "undefined" || typeof CORE.resolveOpticalCoverAttrs !== "function") return;
    const s = this.plugin?.settings || {};
    const bookFrames = root.querySelectorAll(".at-book-cover-frame");
    for (const frame of bookFrames) {
      if (frame.hasAttribute("data-at-optical-cover")) {
        if (!frame.getAttribute("data-at-optical-surface")) {
          frame.setAttribute("data-at-optical-surface", "books");
        }
        continue;
      }
      this._stampOpticalCoverAttrs(frame, {
        surface: "books",
        hasImage: frame.classList.contains("has-cover-img") || Boolean(frame.querySelector("img.at-book-thumb")),
      });
    }
    const galleryCards = root.querySelectorAll(".at-masonry-card.kind-image");
    for (const card of galleryCards) {
      if (card.hasAttribute("data-at-optical-cover")) continue;
      const isMotion = card.classList.contains("is-motion");
      this._stampOpticalCoverAttrs(card, {
        surface: "gallery",
        hasImage: true,
        isMotion,
      });
    }
    const bmStages = root.querySelectorAll(".at-bm-visual-stage");
    for (const stage of bmStages) {
      if (stage.hasAttribute("data-at-optical-cover")) continue;
      const hasCover = stage.classList.contains("has-cover") || Boolean(stage.querySelector("img.at-bm-cover-img"));
      this._stampOpticalCoverAttrs(stage, {
        surface: "bookmarks",
        hasImage: hasCover,
      });
      if (!hasCover && s.opticalCoverStyle !== "clean" && typeof CORE.buildOpticalFallbackCover === "function") {
        const domainTxt = stage.querySelector(".at-bm-poster-domain")?.textContent?.trim() || "";
        const cardTitle = stage.closest(".at-bm-card")?.querySelector(".at-bm-card-title")?.textContent?.trim() || domainTxt;
        if (cardTitle && !stage.dataset.atOpticalFallback) {
          stage.dataset.atOpticalFallback = "poster";
        }
      }
    }
  }

  applyCoverToEl(el, rawCover, usedSet, coverPosition = 50, opticalMeta = null) {
    if (!el) return;
    const clean = typeof CORE.cleanCoverValue === "function"
      ? CORE.cleanCoverValue(rawCover)
      : String(rawCover || "").trim();
    let isGeneric = !clean;
    

    const optSurface = opticalMeta?.surface || (el.classList?.contains("at-story-thumb") ? "script" : "");
    if (!isGeneric && typeof this.plugin?.resolveCoverSource === "function") {
      const resolved = this.plugin.resolveCoverSource(clean, coverPosition);
      if (resolved.kind === "gradient") {
        el.style.backgroundImage = resolved.cssBackground;
        el.style.backgroundPosition = "center";
        if (optSurface) this._stampOpticalCoverAttrs(el, { surface: optSurface, hasImage: false, loupe: false });
        return;
      }
      if (resolved.kind === "image" && resolved.cssBackground) {
        el.style.backgroundImage = resolved.cssBackground;
        el.style.backgroundPosition = `center ${resolved.position}%`;
        if (usedSet && resolved.imgUrl) usedSet.add(resolved.imgUrl);
        if (optSurface) this._stampOpticalCoverAttrs(el, { surface: optSurface, hasImage: true });
        return;
      }
    }
    const accentHex = this.plugin?.getActivePaletteTokens?.()?.accent || "";
    const hideEyebrow = opticalMeta?.hideEyebrow !== undefined ? Boolean(opticalMeta.hideEyebrow) : optSurface === "script";
    if (
      opticalMeta &&
      typeof CORE !== "undefined" &&
      typeof CORE.buildOpticalFallbackCover === "function" &&
      this.plugin?.settings?.opticalCoverStyle !== "clean"
    ) {
      const svgCov = CORE.buildOpticalFallbackCover(
        {
          title: opticalMeta.title || "Untitled",
          author: opticalMeta.author || "",
          category: opticalMeta.category || "",
          badge: opticalMeta.badge || "",
          kind: optSurface || "script",
          hideEyebrow,
        },
        { aspect: opticalMeta.aspect || "cinema", accentHex, hideEyebrow }
      );
      el.style.backgroundImage = svgCov.cssBackground;
      el.style.backgroundPosition = "center";
      el.dataset.atOpticalFallback = "1";
      if (optSurface) this._stampOpticalCoverAttrs(el, { surface: optSurface, hasImage: true });
      return;
    }
    const fb = this.pickCoverUrl("", usedSet || new Set());
    if (fb) {
      el.style.backgroundImage = `url("${fb}")`;
      el.style.backgroundPosition = "center";
      if (optSurface) this._stampOpticalCoverAttrs(el, { surface: optSurface, hasImage: true });
    } else if (typeof CORE !== "undefined" && typeof CORE.buildOpticalFallbackCover === "function") {
      const svgCov = CORE.buildOpticalFallbackCover(
        { title: opticalMeta?.title || "Atelier", badge: "", kind: optSurface || "script", hideEyebrow },
        { aspect: opticalMeta?.aspect || "cinema", accentHex, hideEyebrow }
      );
      el.style.backgroundImage = svgCov.cssBackground;
      el.style.backgroundPosition = "center";
      el.dataset.atOpticalFallback = "1";
      if (optSurface) this._stampOpticalCoverAttrs(el, { surface: optSurface, hasImage: true });
    }
  }

  _getActiveCanvasWidgetTypes() {
    const types = new Set();
    const s = this.plugin?.settings || {};
    let widgets = [];
    try {
      if (this.activeTab === "overview") {
        if (Array.isArray(s.homeCanvasLayout?.widgets)) {
          widgets = s.homeCanvasLayout.widgets;
        } else if (typeof CORE !== "undefined" && typeof CORE.buildDefaultHomeCanvasLayout === "function") {
          const defLayout = CORE.buildDefaultHomeCanvasLayout(s);
          if (Array.isArray(defLayout?.widgets)) widgets = defLayout.widgets;
        }
      } else if (String(this.activeTab || "").startsWith("canvas-")) {
        const ct = Array.isArray(s.customCanvasTabs)
          ? s.customCanvasTabs.find((t) => t && t.id === this.activeTab)
          : null;
        if (Array.isArray(ct?.layout?.widgets)) widgets = ct.layout.widgets;
      }
      if (typeof CORE.filterWidgetsForSpaces === "function") {
        widgets = CORE.filterWidgetsForSpaces(widgets, s);
      }
    } catch (_) {}
    for (const w of widgets) {
      if (w && w.type && !w.hidden) types.add(String(w.type));
    }
    return types;
  }

  /**
   * Which vault domains this render actually needs. A domain is scanned ONLY when its space is on
   * or a mounted Bento widget on the active canvas reads it. Navigating to Profile enforces strict
   * scan-gate purity and never scans disabled Spaces (using zero-I/O `vaultNoteStats` universally).
   */
  _getScanGates(activeCanvasTypes = null) {
    const types = activeCanvasTypes instanceof Set ? activeCanvasTypes : this._getActiveCanvasWidgetTypes();
    const on = (id) => this._isSpaceOn(id);
    const isProfile = this.activeTab === "profile";
    const any = (...keys) => keys.some((k) => types.has(k));
    return {
      tasks: isProfile
        ? on("calendar")
        : on("calendar") ||
          on("overview") ||
          any("tasks", "schedule", "projects", "smart-brief", "hero", "daily-momentum"),
      scripts: isProfile ? on("studio") : on("studio") || any("content-pipeline"),
      books: isProfile ? on("library") : on("library") || any("books-reading"),
      memos: isProfile ? on("memos") : on("memos") || any("quick-jot"),
    };
  }

  /**
   * Lightweight zero-I/O vault pulse telemetry from `vault.getMarkdownFiles()` + `metadataCache`.
   * Single O(N) pass safe at 40k+ files; powers Universal Profile even when all optional spaces are off.
   */
  _computeVaultNoteStats(mdFiles = []) {
    const nowMs = Date.now();
    const dayMs = 86400000;
    const cut7 = nowMs - 7 * dayMs;
    const cut30 = nowMs - 30 * dayMs;
    const cut90 = nowMs - 90 * dayMs;
    const cut365 = nowMs - 365 * dayMs;
    const fmtDate = (ms) => {
      if (!ms || !Number.isFinite(ms)) return "";
      if (typeof window !== "undefined" && window.moment) return window.moment(ms).format("YYYY-MM-DD");
      return new Date(ms).toISOString().slice(0, 10);
    };

    let totalNotes = 0;
    let created7d = 0;
    let created30d = 0;
    let created90d = 0;
    let edited7d = 0;
    let edited30d = 0;
    let edited90d = 0;
    let estimatedTotalWords = 0;
    let estimatedWords30d = 0;
    const dailyTouches = {};
    const dailyCreated = {};
    const folderCounts = new Map();
    const tagCounts = new Map();
    const recentPool = [];

    for (const f of Array.isArray(mdFiles) ? mdFiles : []) {
      const p = String(f?.path || "");
      if (
        !p ||
        p.includes(".sync-conflict-") ||
        p.startsWith(".obsidian/") ||
        p.startsWith(".trash/") ||
        p.startsWith("4-archives/") ||
        p.startsWith("3-resources/Integrations/Synced/")
      ) {
        continue;
      }
      totalNotes += 1;
      const mtime = Number(f.stat?.mtime) || 0;
      const ctime = Number(f.stat?.ctime) || 0;
      const size = Math.max(0, Number(f.stat?.size) || 0);
      const estWords = Math.round(size / 6);
      estimatedTotalWords += estWords;

      if (ctime >= cut90) {
        created90d += 1;
        if (ctime >= cut30) {
          created30d += 1;
          if (ctime >= cut7) created7d += 1;
        }
      }
      if (mtime >= cut90) {
        edited90d += 1;
        if (mtime >= cut30) {
          edited30d += 1;
          estimatedWords30d += estWords;
          if (mtime >= cut7) edited7d += 1;
        }
      }
      if (mtime >= cut365) {
        const dk = fmtDate(mtime);
        if (dk) dailyTouches[dk] = (dailyTouches[dk] || 0) + 1;
      }
      if (ctime >= cut365) {
        const ck = fmtDate(ctime);
        if (ck) dailyCreated[ck] = (dailyCreated[ck] || 0) + 1;
      }

      const slashIdx = p.lastIndexOf("/");
      const folderPath = slashIdx > 0 ? p.slice(0, slashIdx) : "";
      const folderName = folderPath ? folderPath.split("/").pop() : "Vault Root";
      const fKey = folderPath || "/";
      const fRec = folderCounts.get(fKey) || { name: folderName, path: folderPath, count: 0 };
      fRec.count += 1;
      folderCounts.set(fKey, fRec);

      const cache = this.app.metadataCache?.getFileCache?.(f);
      if (cache) {
        const seenFileTags = new Set();
        const addTag = (rawT) => {
          const clean = String(rawT || "").replace(/^#+/, "").trim().toLowerCase();
          if (!clean || clean.length > 40 || seenFileTags.has(clean)) return;
          seenFileTags.add(clean);
          tagCounts.set(clean, (tagCounts.get(clean) || 0) + 1);
        };
        if (Array.isArray(cache.tags)) {
          for (const t of cache.tags) if (t?.tag) addTag(t.tag);
        }
        const fmTags = cache.frontmatter?.tags ?? cache.frontmatter?.tag;
        if (Array.isArray(fmTags)) {
          for (const t of fmTags) addTag(t);
        } else if (typeof fmTags === "string") {
          for (const t of fmTags.split(/[\s,]+/)) addTag(t);
        }
      }

      if (mtime > 0) {
        recentPool.push({
          path: p,
          name: f.basename || p.split("/").pop().replace(/\.md$/i, ""),
          basename: f.basename || p.split("/").pop().replace(/\.md$/i, ""),
          folder: folderName,
          mtime,
          ctime,
          size,
          words: estWords,
        });
      }
    }

    recentPool.sort((a, b) => b.mtime - a.mtime);
    const topFolders = Array.from(folderCounts.values())
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
      .slice(0, 8);
    const topTags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 10)
      .map(([tag, count]) => ({ tag, count }));

    return {
      totalNotes,
      created7d,
      created30d,
      created90d,
      edited7d,
      edited30d,
      edited90d,
      recentEdits7d: edited7d,
      recentEdits30d: edited30d,
      estimatedTotalWords,
      estimatedWords30d,
      dailyTouches,
      dailyCreated,
      topFolders,
      topTags,
      recentEdited: recentPool.slice(0, 12),
    };
  }

  async collectVaultData(force = false) {
    const activeCanvasTypes = this._getActiveCanvasWidgetTypes();
    const scanGates = this._getScanGates(activeCanvasTypes);
    const needsCanvasGallery = activeCanvasTypes.has("gallery-pinboard") && !this.plugin.settings.showGalleryTab;
    const needsCanvasBookmarks = activeCanvasTypes.has("bookmarks") && !this.plugin.settings.showBookmarksTab;
    const needsCanvasHomelab = activeCanvasTypes.has("homelab-vitals");
    const needsEmailTriage = Boolean(
      this.plugin.settings.enableEmail ||
        this.plugin.settings.showEmailTab ||
        this.activeTab === "email" ||
        activeCanvasTypes.has("email-triage")
    );
    const cachedGates = this._cachedData?._scanGates || null;
    const needsWiderScan = Boolean(
      cachedGates && Object.keys(scanGates).some((k) => scanGates[k] && !cachedGates[k])
    );
    const needsExtraCanvasScan =
      (needsCanvasGallery && !this._cachedData?._galleryScanned) ||
      (needsCanvasBookmarks && !this._cachedData?._bookmarksScanned) ||
      (needsCanvasHomelab && !this._cachedData?._homelabVitalsScanned) ||
      (needsEmailTriage && !this._cachedData?._emailTriageScanned) ||
      (this.activeTab === "profile" && !this._cachedData?.vaultNoteStats) ||
      needsWiderScan;
    if (
      !force &&
      this._cachedData &&
      Date.now() - this._cacheAt < 12000 &&
      !needsExtraCanvasScan
    ) {
      return this._cachedData;
    }
    if (force) {
      this._fileTaskCache.clear();
      this._scriptMetaCache.clear();
      this._canvasMetaCache.clear();
      this._bookQuoteCache.clear();
      this._snapshotCache.clear();
      this._nativeMemoCache.clear();
      this._noteMetaCache.clear();
      this._storeCache.clear();
      this._syncedJsonCache = null;
      this._studioDerivedCache = null;
    }
    const freshReadCache = new Map();
    const readFreshOnce = (file) => {
      if (!freshReadCache.has(file.path)) {
        freshReadCache.set(file.path, this.app.vault.read(file));
      }
      return freshReadCache.get(file.path);
    };
    const files = this.app.vault.getMarkdownFiles();
    // A migration archive is durable evidence that native Markdown owns tasks.
    // Never allow a stale CalDAV snapshot to resurrect migrated/deleted tasks.
    const nativeTaskMigrationComplete = files.some((f) => /^4-archives\/Planify-Tasks-migrated-.*\.md$/i.test(f.path));
    const legacyPlanify = this.plugin.settings.enablePlanify === true && !nativeTaskMigrationComplete;
    const vp = CORE.detectVaultPaths(files.map((f) => f.path), this.plugin.settings.vaultPaths);
    const nativeTasksDir =
      String(this.plugin.settings.nativeTasksPath || "0-planning/Tasks")
        .trim()
        .replace(/^\/+|\/+$/g, "") || "0-planning/Tasks";
    const nativeMemosDir =
      String(this.plugin.settings.nativeMemosPath || "0-planning/Memos")
        .trim()
        .replace(/^\/+|\/+$/g, "") || "0-planning/Memos";
    const nativeBooksDir =
      String(this.plugin.settings.nativeBooksPath || vp.booksDir || "3-resources/Books")
        .trim()
        .replace(/^\/+|\/+$/g, "") || "3-resources/Books";
    const todayStr = window.moment().format("YYYY-MM-DD");

    const openTasks = [];
    const tasksByDate = {};
    const ongoingProjects = [];
    const goals = [];
    const areaFiles = [];
    const dailyNotes = new Set();
    const books = [];
    const extraBookCoverNotes = [];
    const syncConflicts = [];

    const taskScanQueue = [];
    const scriptScanQueue = [];
    const recentCandidates = [];
    const stubCandidates = [];
    const directFmFiles = new Map();
    const getEffectiveFm = (filePath, baseFm) => {
      const ov = this.plugin?.getFmOverride?.(filePath);
      if (!ov) return baseFm || {};
      return Object.assign({}, baseFm || {}, ov);
    };

    // Pre-read raw YAML frontmatter for dirty or freshly created files (gated by enabled domains)
    const fmScanFiles =
      scanGates.books || scanGates.tasks
        ? files.filter((f) => {
            const p = f.path;
            if (p.includes(".sync-conflict-") || p.startsWith("4-archives/") || p.startsWith("assets/")) return false;
            const isBookFm =
              scanGates.books &&
              (p.startsWith("3-resources/Books/") || p.startsWith(`${vp.booksDir}/`) || p.startsWith(`${nativeBooksDir}/`));
            const isTaskProjFm =
              scanGates.tasks &&
              (p.startsWith(`${nativeTasksDir}/`) ||
                (p.startsWith(`${vp.projectsDir}/`) && !p.startsWith(`${vp.contentDir}/scripts/`) && !p.startsWith(`${vp.contentDir}/channels/`)) ||
                p.startsWith("0-planning/0-goals/"));
            if (!isBookFm && !isTaskProjFm) return false;
            const hasCacheFm = Boolean(this.app.metadataCache.getFileCache(f)?.frontmatter);
            return this._dirtyPaths.has(p) || !hasCacheFm;
          })
        : [];
    if (fmScanFiles.length > 0) {
      await Promise.all(
        fmScanFiles.map(async (f) => {
          try {
            const raw = this._dirtyPaths.has(f.path)
              ? await readFreshOnce(f)
              : await this.app.vault.cachedRead(f);
            directFmFiles.set(f.path, CORE.parseFrontmatter(raw));
          } catch (_) {}
        })
      );
    }

    const dailyDirLow = String(vp.dailyDir || "0-planning/1-daily").toLowerCase().replace(/^\/+|\/+$/g, "");
    const tasksDirLow = nativeTasksDir.toLowerCase();
    const memosDirLow = nativeMemosDir.toLowerCase();

    for (const f of files) {
      const p = f.path;
      if (p.includes(".sync-conflict-")) {
        syncConflicts.push({ name: f.basename, path: p });
        continue;
      }
      if (!legacyPlanify && p === "3-resources/Integrations/Synced/Planify-Tasks.md") continue;
      if (p.startsWith("4-archives/") || p.startsWith("assets/")) continue;

      const cache = this.app.metadataCache.getFileCache(f) || {};
      const fm = getEffectiveFm(p, directFmFiles.has(p) ? Object.assign({}, cache.frontmatter || {}, directFmFiles.get(p)) : cache.frontmatter || {});
      const normLowPath = String(p || "").replace(/\\/g, "/").replace(/^\/+/, "").toLowerCase();
      const fmType = String(fm.type || "").toLowerCase();
      const fmStatus = String(fm.status || "").toLowerCase();

      // Lightweight candidate lists for Jump Back In (recentNotes) & Resurface (stubNotes) — stat-prefiltered, zero I/O here
      const isNoteSystemExcluded =
        fmType === "template" ||
        fm.template === true ||
        normLowPath.startsWith("templates/") ||
        normLowPath.includes("/templates/") ||
        normLowPath.startsWith("99-templates/") ||
        normLowPath.startsWith("obsidian-templates/") ||
        normLowPath.startsWith("3-resources/integrations/") ||
        normLowPath.startsWith(`${tasksDirLow}/`) ||
        normLowPath.startsWith("0-planning/tasks/") ||
        normLowPath.startsWith(`${memosDirLow}/`) ||
        normLowPath.startsWith("0-planning/memos/");
      if (!isNoteSystemExcluded) {
        const fSize = Number(f.stat?.size) || 0;
        const fMtime = Number(f.stat?.mtime) || 0;
        recentCandidates.push({ f, p, fm, mtime: fMtime, size: fSize });
        const isDailyNotePath =
          normLowPath.startsWith("0-planning/1-daily/") ||
          (dailyDirLow && normLowPath.startsWith(`${dailyDirLow}/`));
        if (!isDailyNotePath && fSize >= 1 && fSize <= 420) {
          stubCandidates.push({ f, p, fm, mtime: fMtime, size: fSize });
        }
      }

      if (scanGates.books) {
        const isBookFolderNote =
          p.startsWith("3-resources/Books/") || p.startsWith(`${vp.booksDir}/`) || p.startsWith(`${nativeBooksDir}/`);
        if (isBookFolderNote) {
          const rawAuthor = Array.isArray(fm.author) ? fm.author.join(", ") : fm.author || "";
          const rawCat = Array.isArray(fm.category) ? fm.category.join(" ") : fm.category || "";
          books.push({
            title: fm.title ? String(fm.title) : f.basename,
            basename: f.basename,
            author: String(rawAuthor).replace(/[\[\]"]/g, "").trim(),
            category: String(rawCat).replace(/[\[\]"]/g, "").trim(),
            shelf: String(fm.shelf || "toread").toLowerCase(),
            cover: fm.cover ? String(fm.cover) : "",
            localCoverImage: fm.localCoverImage ? String(fm.localCoverImage) : "",
            banner: fm.banner ? String(fm.banner) : "",
            path: p,
            file: f,
            mtime: f.stat.mtime,
          });
        } else if (fmType === "book") {
          extraBookCoverNotes.push({
            title: fm.title ? String(fm.title) : f.basename,
            basename: f.basename,
            cover: fm.cover ? String(fm.cover) : "",
            localCoverImage: fm.localCoverImage ? String(fm.localCoverImage) : "",
            banner: fm.banner ? String(fm.banner) : "",
            path: p,
          });
        }
      }

      if (p.startsWith("0-planning/1-daily/") || p.startsWith(`${vp.dailyDir}/`)) {
        dailyNotes.add(f.basename);
      }

      if (
        !p.toLowerCase().startsWith("templates/") &&
        !p.toLowerCase().includes("/templates/") &&
        (p.startsWith("0-planning/0-goals/") || p.startsWith("Goals/") || fmType === "goal")
      ) {
        goals.push({ name: f.basename, path: p, status: fm.status || "" });
      }

      if (p.startsWith(`${vp.areasDir}/`) && p.split("/").length === vp.areasDir.split("/").length + 1) {
        areaFiles.push({ name: f.basename, path: p, mtime: f.stat?.mtime || 0 });
      }

      if (scanGates.tasks) {
        // Smart Task Scanner guard: exclude Templates, Archives, Homelab/Integration docs & native memos
        const listItems = cache.listItems || [];
        const isNativeTaskFile = p.startsWith(`${nativeTasksDir}/`);
        const isNativeMemoFile = p.startsWith(`${nativeMemosDir}/`);
        const isExcludedDocOrTemplate =
          fmType === "template" ||
          fm.template === true ||
          normLowPath.startsWith("templates/") ||
          normLowPath.includes("/templates/") ||
          normLowPath.startsWith("99-templates/") ||
          normLowPath.startsWith("obsidian-templates/") ||
          normLowPath.startsWith("4-archives/") ||
          normLowPath.startsWith("assets/") ||
          /^3-resources\/integrations\/(?:homelab|docs|scripts|mcp|e2e|dist)\//.test(normLowPath) ||
          /(?:^|\/)(?:handoff|atelier-standards|mac-syncthing-setup)\.md$/.test(normLowPath) ||
          /(?:_template| template)\.md$/.test(normLowPath);
        const isCoreTaskEligible =
          typeof CORE.isTaskEligibleVaultFile === "function"
            ? CORE.isTaskEligibleVaultFile(p, { frontmatter: fm, nativeMemosPath: nativeMemosDir, allowPlanify: legacyPlanify })
            : true;
        const isTaskEligibleFile = !isNativeMemoFile && !isExcludedDocOrTemplate && isCoreTaskEligible;

        const shouldScanTasks =
          isTaskEligibleFile &&
          (isNativeTaskFile ||
            listItems.some((li) => li.task !== undefined) ||
            this._dirtyPaths.has(p) ||
            p.includes("Planify-Tasks") ||
            p.includes("Email-Snapshot") ||
            p.startsWith("0-planning/1-daily/") ||
            p.startsWith(`${vp.dailyDir}/`) ||
            p.startsWith(`${vp.projectsDir}/`) ||
            p.startsWith("1-projects/"));

        const projDirPrefix = `${vp.projectsDir}/`;
        const isOngoingProject =
          !isExcludedDocOrTemplate &&
          !p.startsWith(`${vp.contentDir}/`) &&
          (fmStatus === "ongoing" || fmStatus === "active") &&
          (p.startsWith(projDirPrefix) || fmType === "project");
        if (shouldScanTasks) {
          taskScanQueue.push({ f, p, fm, isOngoingProject, isNativeTaskFile });
        } else if (isOngoingProject) {
          const rawGoal = String(fm.goal || fm.parentgoals || "").replace(/[\[\]"]/g, "").split("|")[0].trim();
          ongoingProjects.push({
            name: f.basename,
            path: p,
            goal: rawGoal,
            deadline: String(fm.deadline || fm.target_date || "").slice(0, 10),
            done: 0,
            total: 0,
            mtime: f.stat.mtime,
          });
        }
      }

      if (scanGates.scripts && (p.startsWith("1-projects/content/scripts/") || p.startsWith("1-projects/content/channels/"))) {
        scriptScanQueue.push({ f, p, cacheFm: cache.frontmatter || {} });
      }
    }

    const fmtShortDate = (d) =>
      CORE.formatDateDisplay(d, this.plugin.settings.dateFormat || "MMM D", todayStr, { relative: false });
    const canvasFiles = scanGates.scripts
      ? this.app.vault
          .getFiles()
          .filter((f) => f.extension === "canvas" && f.path.startsWith("1-projects/content/") && !f.basename.startsWith("Untitled"))
      : [];
    const needsHomelabSnaps = Boolean(
      this._isSpaceOn("ecosystem") || this.activeTab === "ecosystem" || activeCanvasTypes.has("homelab-vitals")
    );
    const snapKeys = [
      ...(needsHomelabSnaps ? ["Store-Snapshot", "Social-Snapshot", "Pihole-Snapshot", "Homelab-Apps"] : []),
      ...(needsHomelabSnaps || needsEmailTriage ? ["Email-Snapshot"] : []),
      ...(scanGates.tasks ? [...(legacyPlanify ? ["Planify-Tasks"] : []), "Calendar-Events", "Nextcloud-Events"] : []),
      ...(scanGates.books ? ["Books-Library", "Grimoire-Library"] : []),
    ];
    const recentBookNotes = scanGates.books
      ? books.filter((b) => b.shelf === "reading" || b.shelf === "completed" || b.shelf === "finished").slice(0, 12)
      : [];

    // Hydrate up to 24 recentNotes + 20 stubNotes via mtime+size cache (reads only what changed)
    recentCandidates.sort((a, b) => b.mtime - a.mtime);
    const topRecent = recentCandidates.slice(0, 24);
    stubCandidates.sort((a, b) => a.size - b.size || b.mtime - a.mtime);
    const topStubs = stubCandidates.slice(0, 20);
    const noteHydrateMap = new Map();
    for (const c of topRecent) noteHydrateMap.set(c.p, c);
    for (const c of topStubs) if (!noteHydrateMap.has(c.p)) noteHydrateMap.set(c.p, c);
    const hydrateNoteEntry = async (cand) => {
      const { f, p, fm, mtime, size } = cand;
      const folder = p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "";
      const isDirty = this._dirtyPaths.has(p);
      const cached = !force && !isDirty ? this._noteMetaCache.get(p) : null;
      if (cached && cached.mtime === mtime && cached.size === size) {
        return cached.entry;
      }
      let snippet = "";
      let cover = "";
      const fmCoverRaw = fm?.cover || fm?.banner || fm?.image || fm?.localCoverImage || "";
      if (fmCoverRaw) {
        cover =
          typeof CORE.cleanCoverValue === "function"
            ? CORE.cleanCoverValue(fmCoverRaw)
            : String(fmCoverRaw).replace(/^[\[\]"]+/, "").replace(/[\[\]"]+$/, "").trim();
      }
      try {
        const raw = force || isDirty ? await readFreshOnce(f) : await this.app.vault.cachedRead(f);
        if (typeof CORE.extractCleanSnippet === "function") {
          snippet = CORE.extractCleanSnippet(raw, 140);
        }
        if (!cover && raw && raw.startsWith("---")) {
          const parsedFm = CORE.parseFrontmatter(raw) || {};
          const parsedCov = parsedFm.cover || parsedFm.banner || parsedFm.image || parsedFm.localCoverImage || "";
          if (parsedCov) {
            cover =
              typeof CORE.cleanCoverValue === "function"
                ? CORE.cleanCoverValue(parsedCov)
                : String(parsedCov).replace(/^[\[\]"]+/, "").replace(/[\[\]"]+$/, "").trim();
          }
        }
        if (!cover) {
          const embM = String(raw || "").match(/!\[\[([^\]]+\.(?:png|jpe?g|webp|gif|avif))(?:\|[^\]]*)?\]\]/i);
          if (embM && embM[1]) cover = embM[1].trim();
        }
      } catch (_) {}
      const entry = { path: p, basename: f.basename, folder, mtime, size, snippet, cover };
      this._noteMetaCache.set(p, { mtime, size, entry });
      return entry;
    };

    // Parallel I/O batch across task files, mtime-cached scripts & canvases, snapshots, JSON stores, book quotes, and recent/stub notes
    const needsSyncState = Boolean(
      needsHomelabSnaps || (typeof this._expHasConnector === "function" && this._expHasConnector())
    );
    const [taskResults, rawContentItems, rawCanvases, snapResults, booksCatalogRaw, readingStateRaw, bookOverrides, syncStateRaw, bookQuoteResults, hydratedNoteEntries] = await Promise.all([
      Promise.all(
        taskScanQueue.map(async ({ f, p, fm, isOngoingProject, isNativeTaskFile }) => {
          const mtime = f.stat?.mtime || 0;
          const isDirty = this._dirtyPaths.has(p);
          const cached = !force && !isDirty ? this._fileTaskCache.get(p) : null;
          if (cached && cached.mtime === mtime && cached.todayStr === todayStr) {
            return {
              f,
              p,
              fm,
              isOngoingProject,
              isNativeTaskFile: Boolean(isNativeTaskFile),
              nativeListName: cached.nativeListName || "",
              nativeSections: cached.nativeSections || [],
              fileOpenCount: cached.fileOpenCount,
              fileDoneCount: cached.fileDoneCount,
              fileTasks: cached.fileTasks,
              fileCompletedToday: cached.fileCompletedToday || [],
              fileCompletedAll: cached.fileCompletedAll || [],
              planifyListNames: cached.planifyListNames || [],
            };
          }
          let fileOpenCount = 0;
          let fileDoneCount = 0;
          const fileTasks = [];
          const fileCompletedToday = [];
          const fileCompletedAll = [];
          let planifyListNames = [];
          const nativeListName = isNativeTaskFile ? String(fm?.list || f.basename || "").trim() : "";
          let nativeSections = [];
          const isTodayDaily = p === `${vp.dailyDir}/${todayStr}.md` || p === `0-planning/1-daily/${todayStr}.md`;
          const dailyDateM = String(f.basename || "").match(/^(\d{4}-\d{2}-\d{2})(?:$|[^0-9])/);
          const validDailyDate =
            dailyDateM && window.moment(dailyDateM[1], "YYYY-MM-DD", true).isValid() ? dailyDateM[1] : "";
          const fallbackLogDate = validDailyDate
            ? validDailyDate
            : mtime
            ? window.moment(mtime).format("YYYY-MM-DD")
            : todayStr;
          try {
            const text = force || isDirty ? await readFreshOnce(f) : await this.app.vault.cachedRead(f);
            if (p.includes("Planify-Tasks")) {
              planifyListNames = CORE.parsePlanifyListNames(text);
            }
            if (isNativeTaskFile && typeof CORE.parseNativeTaskFileSections === "function") {
              nativeSections = CORE.parseNativeTaskFileSections(text);
            }
            if (text.includes("- [") || text.includes("* [")) {
              const lines = text.split("\n");
              let activeParentTask = null;
              let activeSection = "";
              const sectionBoundaries = isNativeTaskFile ? CORE.nativeSectionBoundaries(lines) : null;
              for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
                const rawLine = lines[lineIdx];
                if (sectionBoundaries?.has(lineIdx)) {
                  activeSection = sectionBoundaries.get(lineIdx);
                  activeParentTask = null;
                  continue;
                }
                const tm = rawLine.match(/^(\s*)[-*]\s*\[(.)\]\s+/);
                if (!tm) {
                  if (
                    activeParentTask &&
                    !p.includes("Email-Snapshot") &&
                    !(activeParentTask.subtasks && activeParentTask.subtasks.length > 0)
                  ) {
                    const noteM = rawLine.match(/^(\s+)>\s?(.*)$/);
                    if (noteM) {
                      const noteBody = String(noteM[2] || "").trim();
                      if (noteBody && !/^!\[\[[^\]]+\]\]$/.test(noteBody)) {
                        if (!Array.isArray(activeParentTask._noteLines)) activeParentTask._noteLines = [];
                        activeParentTask._noteLines.push(noteBody);
                        activeParentTask.note = activeParentTask._noteLines.join(" · ");
                      }
                      continue;
                    }
                  }
                  if (/^\s*#/.test(rawLine) || (rawLine.trim() && !/^\s+/.test(rawLine))) activeParentTask = null;
                  continue;
                }
                const isTemplatePlaceholder =
                  (typeof CORE.isTemplatePlaceholderTask === "function" && CORE.isTemplatePlaceholderTask(rawLine)) ||
                  /\{\{[^}]+\}\}|<%[\s\S]*?%>/.test(rawLine);
                if (isTemplatePlaceholder) {
                  activeParentTask = null;
                  continue;
                }
                const indentLen = (tm[1] || "").replace(/\t/g, "  ").length;
                const checkChar = tm[2];
                // Indented subtask attached cleanly to its parent top-level task
                if (indentLen >= 2 && activeParentTask && !p.includes("Email-Snapshot")) {
                  const subClean = rawLine
                    .replace(/^\s*[-*]\s*\[.\]\s+/, "")
                    .replace(/%%[\s\S]*?%%/g, "")
                    .replace(/\[[^\]]+::[^\]]+\]/g, "")
                    .replace(/\s+/g, " ")
                    .trim();
                  if (subClean) {
                    if (!Array.isArray(activeParentTask.subtasks)) activeParentTask.subtasks = [];
                    activeParentTask.subtasks.push({
                      text: subClean,
                      done: checkChar !== " ",
                      path: p,
                      file: f,
                      line: lineIdx,
                      rawLine,
                    });
                  }
                  if (checkChar !== " ") fileDoneCount++;
                  else fileOpenCount++;
                  continue;
                }
                if (checkChar !== " ") {
                  activeParentTask = null;
                  fileDoneCount++;
                  if (checkChar.toLowerCase() === "x" && !p.includes("Email-Snapshot")) {
                    const compMatch = rawLine.match(/\[completion::(\d{4}-\d{2}-\d{2})\]|✅\s*(\d{4}-\d{2}-\d{2})/i);
                    const compDate = compMatch ? (compMatch[1] || compMatch[2]) : "";
                    const logDate = compDate || (isTodayDaily ? todayStr : fallbackLogDate);
                    const listM = rawLine.match(/\[list::([^\]]+)\]/i);
                    const cleanDone = rawLine
                      .replace(/^\s*[-*]\s*\[[^\]]\]\s+/, "")
                      .replace(/\[[a-zA-Z0-9_-]+::[^\]]*\]/g, "")
                      .replace(/%%caldav:[^%]+%%/gi, "")
                      .replace(/[📅✅⏳🛫🔁]\s*\d{4}-\d{2}-\d{2}/g, "")
                      .replace(/#(planify|task|tasks)\b/gi, "")
                      .replace(/\s+/g, " ")
                      .trim();
                    if (cleanDone) {
                      const doneEntry = {
                        text: cleanDone,
                        path: p,
                        line: lineIdx,
                        file: f,
                        date: logDate,
                        rawLine,
                        source: p.includes("Planify-Tasks")
                          ? (listM ? listM[1].trim() : "Planify")
                          : isNativeTaskFile
                          ? (listM ? listM[1].trim() : nativeListName || f.basename)
                          : isTodayDaily
                          ? "Today"
                          : f.basename,
                        isFocus: /\b\d+m\s+Focus:/i.test(cleanDone),
                      };
                      fileCompletedAll.push(doneEntry);
                      if (compDate === todayStr || (isTodayDaily && !compDate)) {
                        fileCompletedToday.push(doneEntry);
                      }
                    }
                  }
                  continue;
                }
                let combinedLine = rawLine;
                if (p.includes("Email-Snapshot")) {
                  while (
                    lineIdx + 1 < lines.length &&
                    lines[lineIdx + 1].trim() &&
                    !/^\s*[-*]\s*\[(.)\]\s+/.test(lines[lineIdx + 1]) &&
                    !/^\s*#/.test(lines[lineIdx + 1])
                  ) {
                    lineIdx++;
                    combinedLine += ` ${lines[lineIdx].trim()}`;
                  }
                }
                fileOpenCount++;
                const taskObj = CORE.parseTaskLine(
                  combinedLine,
                  { path: p, file: f, line: lineIdx, basename: f.basename },
                  todayStr,
                  fmtShortDate
                );
                if (taskObj) {
                  taskObj.subtasks = [];
                  if (!Array.isArray(taskObj.tags)) {
                    taskObj.tags = typeof CORE.extractTaskTags === "function" ? CORE.extractTaskTags(combinedLine) : [];
                  }
                  if (isNativeTaskFile) {
                    taskObj.isNativeTask = true;
                    taskObj.section = activeSection;
                    if (!taskObj.listName && nativeListName) {
                      taskObj.listName = nativeListName;
                      if (!taskObj.due) taskObj.source = nativeListName;
                    }
                  } else {
                    taskObj.section = "";
                  }
                  fileTasks.push(taskObj);
                  activeParentTask = taskObj;
                } else {
                  activeParentTask = null;
                }
              }
            }
            this._fileTaskCache.set(p, { mtime, todayStr, nativeListName, nativeSections, fileOpenCount, fileDoneCount, fileTasks, fileCompletedToday, fileCompletedAll, planifyListNames });
            if (isDirty) this._dirtyPaths.delete(p);
          } catch (_) {}
          return { f, p, fm, isOngoingProject, isNativeTaskFile: Boolean(isNativeTaskFile), nativeListName, nativeSections, fileOpenCount, fileDoneCount, fileTasks, fileCompletedToday, fileCompletedAll, planifyListNames };
        })
      ),
      Promise.all(
        scriptScanQueue.map(async ({ f, p, cacheFm }) => {
          const mtime = f.stat?.mtime || 0;
          const isDirty = this._dirtyPaths.has(p);
          const cached = !force && !isDirty ? this._scriptMetaCache.get(p) : null;
          let parsedFm = cached && cached.mtime === mtime ? cached.parsedFm : null;
          let rawBody = cached && cached.mtime === mtime ? cached.rawBody : null;
          if (parsedFm === null || rawBody === null) {
            try {
              const text = force || isDirty ? await readFreshOnce(f) : await this.app.vault.cachedRead(f);
              parsedFm = CORE.parseFrontmatter(text);
              rawBody = text;
              this._scriptMetaCache.set(p, { mtime, parsedFm, rawBody });
              if (isDirty) this._dirtyPaths.delete(p);
            } catch (_) {
              parsedFm = cacheFm || {};
              rawBody = "";
            }
          }
          const effectiveFm = getEffectiveFm(p, Object.assign({}, cacheFm || {}, parsedFm || {}));
          const norm = CORE.normalizeScriptMeta(effectiveFm, p, rawBody, this.plugin.settings);
          return {
            ...norm,
            file: f,
            mtime,
          };
        })
      ),
      Promise.all(
        canvasFiles.map(async (f) => {
          const mtime = f.stat?.mtime || 0;
          const isDirty = this._dirtyPaths.has(f.path);
          const cached = !force && !isDirty ? this._canvasMetaCache.get(f.path) : null;
          const relDir = f.path.replace(/^1-projects\/content\//, "");
          const dirParts = relDir.split("/");
          dirParts.pop();
          const subfolder = dirParts.length > 1 ? dirParts.slice(1).join(" / ") : dirParts[0] === "scripts" ? "scripts" : "";
          if (cached && cached.mtime === mtime) {
            return {
              name: f.basename,
              path: f.path,
              file: f,
              nodeCount: cached.nodeCount,
              previewImg: cached.previewImg,
              linkedFiles: cached.linkedFiles || [],
              subfolder,
              mtime,
            };
          }
          let nodeCount = 0;
          let previewImg = "";
          const linkedFiles = [];
          try {
            const raw = force || isDirty ? await readFreshOnce(f) : await this.app.vault.cachedRead(f);
            const parsed = JSON.parse(raw);
            const nodes = Array.isArray(parsed.nodes) ? parsed.nodes : [];
            nodeCount = nodes.length;
            const imgNode = nodes.find((n) => n.type === "file" && /\.(png|jpe?g|webp|gif)$/i.test(n.file || ""));
            if (imgNode) previewImg = imgNode.file;
            for (const n of nodes) {
              if (n.type === "file" && typeof n.file === "string" && /\.md$/i.test(n.file)) {
                linkedFiles.push(n.file);
              }
            }
            if (isDirty) this._dirtyPaths.delete(f.path);
          } catch (_) {}
          this._canvasMetaCache.set(f.path, { mtime, nodeCount, previewImg, linkedFiles });
          return { name: f.basename, path: f.path, file: f, nodeCount, previewImg, linkedFiles, subfolder, mtime };
        })
      ),
      Promise.all(
        snapKeys.map(async (key) => {
          const sf = this.app.vault.getAbstractFileByPath(`3-resources/Integrations/Synced/${key}.md`);
          if (!sf) return null;
          const mtime = sf.stat?.mtime || 0;
          const isDirty = this._dirtyPaths.has(sf.path);
          const cached = !force && !isDirty ? this._snapshotCache.get(sf.path) : null;
          if (cached && cached.mtime === mtime) {
            return cached.entry;
          }
          const sc = this.app.metadataCache.getFileCache(sf) || {};
          const rawAll = force || isDirty ? await readFreshOnce(sf) : await this.app.vault.cachedRead(sf);
          const parsedFm = force || isDirty || !sc.frontmatter ? CORE.parseFrontmatter(rawAll) : {};
          const fm = Object.assign({}, sc.frontmatter || {}, parsedFm);
          const rawBody = rawAll.replace(/^---[\s\S]*?---\s*/, "").trim();
          const entry = { key, fm, body: rawBody };
          this._snapshotCache.set(sf.path, { mtime, entry });
          if (isDirty) this._dirtyPaths.delete(sf.path);
          return entry;
        })
      ),
      (async () => {
        if (!scanGates.books) return null;
        const cloneCatalog = (cat) =>
          cat && Array.isArray(cat.books) ? Object.assign({}, cat, { books: cat.books.map((b) => Object.assign({}, b)) }) : null;
        if (!force && this._storeCache.has(BOOKS_CATALOG_PATH)) {
          return cloneCatalog(this._storeCache.get(BOOKS_CATALOG_PATH));
        }
        try {
          if (await this.app.vault.adapter.exists(BOOKS_CATALOG_PATH)) {
            const parsed = JSON.parse(await this.app.vault.adapter.read(BOOKS_CATALOG_PATH));
            if (parsed && Array.isArray(parsed.books)) {
              this._storeCache.set(BOOKS_CATALOG_PATH, parsed);
              return cloneCatalog(parsed);
            }
          }
        } catch (_) {}
        this._storeCache.set(BOOKS_CATALOG_PATH, null);
        return null;
      })(),
      (async () => {
        if (!scanGates.books) return { books: {} };
        try {
          if (await this.app.vault.adapter.exists(READING_STATE_PATH)) {
            const parsed = JSON.parse(await this.app.vault.adapter.read(READING_STATE_PATH));
            if (parsed && parsed.books && typeof parsed.books === "object") {
              this._storeCache.set(READING_STATE_PATH, parsed);
              return parsed;
            }
          }
        } catch (_) {}
        const emptyState = { books: {} };
        this._storeCache.set(READING_STATE_PATH, emptyState);
        return emptyState;
      })(),
      (async () => {
        if (!scanGates.books) return { books: {}, categories: [], categoryRenames: {} };
        if (!force && this._storeCache.has(BOOKS_OVERRIDES_PATH)) {
          return this._storeCache.get(BOOKS_OVERRIDES_PATH);
        }
        const ov = await this.plugin.loadBookOverrides().catch(() => ({ books: {}, categories: [], categoryRenames: {} }));
        this._storeCache.set(BOOKS_OVERRIDES_PATH, ov);
        return ov;
      })(),
      (async () => {
        if (!needsSyncState) return { updated_at: "", host: "", providers: {} };
        if (!force && this._storeCache.has(SYNC_STATE_PATH)) {
          return this._storeCache.get(SYNC_STATE_PATH);
        }
        try {
          if (await this.app.vault.adapter.exists(SYNC_STATE_PATH)) {
            const parsed = JSON.parse(await this.app.vault.adapter.read(SYNC_STATE_PATH));
            if (parsed && typeof parsed === "object") {
              this._storeCache.set(SYNC_STATE_PATH, parsed);
              return parsed;
            }
          }
        } catch (_) {}
        const emptySync = { updated_at: "", host: "", providers: {} };
        this._storeCache.set(SYNC_STATE_PATH, emptySync);
        return emptySync;
      })(),
      Promise.all(
        recentBookNotes.map(async (bn) => {
          const mtime = bn.mtime || 0;
          const cached = this._bookQuoteCache.get(bn.path);
          if (cached && cached.mtime === mtime) return { bn, quotes: cached.quotes };
          try {
            const md = await this.app.vault.cachedRead(bn.file);
            const found = EPUB_CORE.extractQuotesFromMarkdown(md, bn.title, bn.path);
            this._bookQuoteCache.set(bn.path, { mtime, quotes: found });
            return { bn, quotes: found };
          } catch (_) {
            return { bn, quotes: [] };
          }
        })
      ),
      Promise.all(Array.from(noteHydrateMap.values()).map(hydrateNoteEntry)),
    ]);

    const noteEntryByPath = new Map((hydratedNoteEntries || []).map((e) => [e.path, e]));
    const recentNotes = topRecent.map((c) => noteEntryByPath.get(c.p)).filter(Boolean);
    const stubNotes = topStubs.map((c) => noteEntryByPath.get(c.p)).filter(Boolean);

    const planifyListSet = new Map();
    const registerPlanifyList = (name) => {
      const clean = String(name || "").trim();
      if (!clean) return;
      const k = clean.toLowerCase();
      if (!planifyListSet.has(k)) planifyListSet.set(k, clean);
    };
    const nativeListPaths = {};
    const nativeListSections = {};
    const nativeTaskLists = [];

    const completedToday = [];
    const seenDoneText = new Set();
    const completedLogRaw = [];
    const seenLogKey = new Set();
    for (const res of taskResults) {
      for (const taskObj of res.fileTasks) openTasks.push(taskObj);
      for (const doneObj of res.fileCompletedToday || []) {
        const key = String(doneObj.text || "").toLowerCase().trim();
        if (key && !seenDoneText.has(key)) {
          seenDoneText.add(key);
          completedToday.push(doneObj);
        }
      }
      for (const logObj of res.fileCompletedAll || []) {
        const lk = `${logObj.date || ""}|${String(logObj.text || "").toLowerCase().trim()}`;
        if (logObj.text && !seenLogKey.has(lk)) {
          seenLogKey.add(lk);
          completedLogRaw.push(logObj);
        }
      }
      for (const ln of res.planifyListNames || []) registerPlanifyList(ln);
      if (res.isNativeTaskFile && res.nativeListName) {
        registerPlanifyList(res.nativeListName);
        if (!nativeListPaths[res.nativeListName]) {
          nativeListPaths[res.nativeListName] = res.p;
          nativeTaskLists.push(res.nativeListName);
        }
        nativeListSections[res.nativeListName] = Array.isArray(res.nativeSections) ? res.nativeSections.slice() : [];
      }
      if (res.isOngoingProject) {
        const rawGoal = String(res.fm.goal || res.fm.parentgoals || "").replace(/[\[\]"]/g, "").split("|")[0].trim();
        ongoingProjects.push({
          name: res.f.basename,
          path: res.p,
          goal: rawGoal,
          deadline: String(res.fm.deadline || res.fm.target_date || "").slice(0, 10),
          done: res.fileDoneCount,
          total: res.fileDoneCount + res.fileOpenCount,
          mtime: res.f.stat.mtime,
        });
      }
    }
    completedLogRaw.sort((a, b) => {
      const dc = String(b.date || "").localeCompare(String(a.date || ""));
      if (dc !== 0) return dc;
      return (b.line || 0) - (a.line || 0);
    });
    const completedLog = completedLogRaw.slice(0, 60);
    for (const dp of Array.from(directFmFiles.keys())) this._dirtyPaths.delete(dp);

    const dedupedTasks = CORE.dedupeTasks(openTasks);
    dedupedTasks.sort((a, b) => CORE.scoreTask(b) - CORE.scoreTask(a));
    for (const taskObj of dedupedTasks) {
      const dateKey = taskObj.due || taskObj.scheduled;
      if (dateKey) {
        if (!tasksByDate[dateKey]) tasksByDate[dateKey] = [];
        tasksByDate[dateKey].push(taskObj);
      }
    }

    // Pair Scripts <-> Storyboards (Tier 1 explicit + Tier 2 suggestions) and classify Triage queue (cached unless scripts/canvases changed)
    const studioSig =
      rawContentItems
        .map((sc) => `${sc.path}:${sc.mtime}:${sc.status}:${sc.channel}:${sc.format}:${sc.due}:${sc.storyboard}:${sc.pinned ? 1 : 0}:${sc.series || ""}`)
        .join("|") +
      "||" +
      rawCanvases.map((cv) => `${cv.path}:${cv.mtime}:${cv.nodeCount}`).join("|");
    let studioDerived = !force && this._studioDerivedCache && this._studioDerivedCache.sig === studioSig ? this._studioDerivedCache : null;
    if (!studioDerived) {
      const paired = CORE.pairScriptsAndStoryboards(rawContentItems, rawCanvases);
      const triage = CORE.classifyScriptTriage(paired.scripts);
      const derivedContent = paired.scripts.map((sc) => triage.byPath.get(sc.path) || sc);
      const derivedCanvases = paired.canvases;

      // Populated storyboards first (highest shot count), then most recently modified
      derivedCanvases.sort((a, b) => {
        const ha = a.nodeCount > 0 ? 0 : 1;
        const hb = b.nodeCount > 0 ? 0 : 1;
        if (ha !== hb) return ha - hb;
        if (b.nodeCount !== a.nodeCount) return b.nodeCount - a.nodeCount;
        return b.mtime - a.mtime;
      });

      derivedContent.sort((a, b) => {
        const r = (CORE.STAGE_RANK[a.status] || 4) - (CORE.STAGE_RANK[b.status] || 4);
        return r !== 0 ? r : b.mtime - a.mtime;
      });

      studioDerived = {
        sig: studioSig,
        contentItems: derivedContent,
        canvases: derivedCanvases,
        triageItems: triage.triageItems,
        triageCounts: triage.counts,
      };
      this._studioDerivedCache = studioDerived;
    }
    const contentItems = studioDerived.contentItems;
    const canvases = studioDerived.canvases;
    const triage = { triageItems: studioDerived.triageItems, counts: studioDerived.triageCounts };

    ongoingProjects.sort((a, b) => b.mtime - a.mtime);

    const snapshots = {};
    const eventsByDate = {};
    const seenEvents = new Set();
    const mergeParsedEvents = (parsedMap) => {
      for (const [dStr, list] of Object.entries(parsedMap || {})) {
        if (!eventsByDate[dStr]) eventsByDate[dStr] = [];
        for (const ev of list || []) {
          const normTitle = String(ev.title || "").replace(/\s*_\([^)]+\)_\s*$/, "").trim().toLowerCase();
          const key = `${dStr}|${String(ev.time || "").trim().toLowerCase()}|${normTitle}`;
          if (seenEvents.has(key)) continue;
          seenEvents.add(key);
          eventsByDate[dStr].push(ev);
        }
      }
    };
    let homelabApps = [];
    let grimoireBooks = [];
    for (const item of snapResults) {
      if (!item) continue;
      snapshots[item.key] = { fm: item.fm, body: item.body };
      if (item.key === "Calendar-Events" || item.key === "Nextcloud-Events" || item.key === "Planify-Tasks") {
        mergeParsedEvents(CORE.parseEventsMarkdown(item.body, `3-resources/Integrations/Synced/${item.key}.md`));
      }
      if (item.key === "Homelab-Apps") homelabApps = CORE.parseHomelabAppsMarkdown(item.body);
      if ((item.key === "Books-Library" || item.key === "Grimoire-Library") && grimoireBooks.length === 0) {
        grimoireBooks = CORE.parseGrimoireBooksMarkdown(item.body);
      }
    }

    // Merge cached read-only ICS / Webcal calendar feeds (Google, iCloud, Outlook)
    if (typeof CORE.mergeCalendarFeedEvents === "function") {
      const mergedFeeds = CORE.mergeCalendarFeedEvents(
        eventsByDate,
        this.plugin.settings?.calendarFeedCache,
        this.plugin.settings?.calendarFeeds
      );
      if (mergedFeeds && mergedFeeds !== eventsByDate && typeof mergedFeeds === "object") {
        for (const [dStr, list] of Object.entries(mergedFeeds)) {
          eventsByDate[dStr] = list;
        }
      }
    } else if (typeof this.plugin.mergeCachedCalendarFeedEventsIntoMap === "function") {
      this.plugin.mergeCachedCalendarFeedEventsIntoMap(eventsByDate);
    }

    // Structured local EPUB / Library catalog + live Native Reader reading-state.json merge
    let booksCatalog = booksCatalogRaw || { url: "", home_url: "", mode: "local", categories: [], books: [] };
    if (booksCatalogRaw && booksCatalogRaw.books.length > 0) {
      grimoireBooks = booksCatalogRaw.books;
    }

    const readingState = readingStateRaw;
    const echoQuotes = [];

    // Merge live native-reader progress & highlights into catalog entries + gather Echo quotes & Highlights Stream
    const allHighlights = [];
    const seenHlText = new Set();
    const rsBooks = readingState.books || {};
    for (const [slug, st] of Object.entries(rsBooks)) {
      if (!st || typeof st !== "object") continue;
      for (const hl of st.highlights || []) {
        if (!hl || !hl.text) continue;
        const cleanedHl = EPUB_CORE.cleanQuoteDisplayText(hl.text);
        if (!cleanedHl) continue;
        const normTxt = cleanedHl.toLowerCase().trim();
        if (!seenHlText.has(normTxt)) {
          seenHlText.add(normTxt);
          allHighlights.push({
            id: hl.id || `${slug}-${allHighlights.length}`,
            text: cleanedHl,
            note: EPUB_CORE.cleanQuoteDisplayText(hl.note || ""),
            color: hl.color || "amber",
            chapterIndex: Number.isInteger(hl.chapterIndex) ? hl.chapterIndex : 0,
            chapterTitle: hl.chapterTitle || "",
            created: hl.created || st.last_opened?.slice(0, 10) || "",
            bookTitle: st.title || slug,
            author: st.author || "",
            bookPath: st.vault_note_path || "",
            epubPath: st.epub_path || "",
            slug,
          });
        }
        if (cleanedHl.length >= 20) {
          echoQuotes.push({
            text: cleanedHl,
            bookTitle: st.title || slug,
            bookPath: st.vault_note_path || "",
            epubPath: st.epub_path || "",
            slug,
          });
        }
      }
      const existing = (booksCatalog.books || []).find((b) => b.slug === slug || b.id === slug);
      if (existing) {
        if (typeof st.progress === "number" && st.progress > (existing.progress || 0)) existing.progress = st.progress;
        if (st.status) existing.status = st.status;
        if (st.status === "reading") existing.on_deck = true;
        existing.highlights_count = (st.highlights || []).length;
        if (st.last_opened) existing.last_opened = st.last_opened;
        if (st.last_opened_ms !== undefined && Number(st.last_opened_ms) > 0) {
          existing.last_opened_ms = Number(st.last_opened_ms);
        }
        if (st.epub_path) existing.local_epub_path = st.epub_path;
      } else if (st.title || st.epub_path) {
        if (!Array.isArray(booksCatalog.books)) booksCatalog.books = [];
        booksCatalog.books.push({
          id: slug,
          slug,
          title: st.title || slug,
          author: st.author || "",
          category: st.category || "Local Vault",
          cover_path: st.cover_path || "",
          local_epub_path: st.epub_path || "",
          vault_note_path: st.vault_note_path || "",
          progress: typeof st.progress === "number" ? st.progress : 0,
          status: st.status || "reading",
          on_deck: st.status === "reading",
          highlights_count: (st.highlights || []).length,
          last_opened: st.last_opened || "",
          last_opened_ms: st.last_opened_ms !== undefined ? Number(st.last_opened_ms) || 0 : 0,
          downloaded: Boolean(st.epub_path && this.app.vault.getAbstractFileByPath(st.epub_path)),
        });
      }
    }

    // Apply persistent overrides (edited title, author, shelf/category, custom cover)
    const ovBooks = bookOverrides.books || {};
    const catRenames = bookOverrides.categoryRenames || {};
    for (const b of booksCatalog.books || []) {
      if (b.category && catRenames[b.category]) b.category = catRenames[b.category];
      const ov = ovBooks[b.slug];
      if (ov && typeof ov === "object") {
        if (ov.title) b.title = ov.title;
        if (ov.author !== undefined) b.author = ov.author;
        if (ov.category) b.category = ov.category;
        if (ov.cover_path !== undefined) b.cover_path = ov.cover_path;
        if (ov.vault_note_path) b.vault_note_path = ov.vault_note_path;
      }
      if (b.local_epub_path) {
        b.downloaded = Boolean(this.app.vault.getAbstractFileByPath(b.local_epub_path));
      }
    }

    // Also harvest user > [!quote] highlights from mtime-cached 3-resources/Books/*.md
    for (const { bn, quotes } of bookQuoteResults) {
      for (const q of quotes.slice(0, 4)) {
        if (echoQuotes.length < 10) echoQuotes.push(q);
        const normTxt = q.text.toLowerCase().trim();
        if (!seenHlText.has(normTxt)) {
          seenHlText.add(normTxt);
          allHighlights.push({
            id: `note-${bn.basename}-${allHighlights.length}`,
            text: q.text,
            note: "",
            color: "amber",
            chapterIndex: 0,
            chapterTitle: "Book Note",
            created: "",
            bookTitle: bn.title,
            author: bn.author || "",
            bookPath: bn.path,
            epubPath: "",
            slug: "",
          });
        }
      }
    }

    const syncState = syncStateRaw;
    if (legacyPlanify && syncState?.providers?.calendar?.meta?.mode !== "events-only") {
      // Only current task files and headings define lists. Sync metadata can outlive deletions.
    }
    for (const t of dedupedTasks) {
      if (t.listName) registerPlanifyList(t.listName);
    }
    const planifyLists = Array.from(planifyListSet.values());

    books.sort((a, b) => {
      const r = (s) => (s === "reading" ? 1 : s === "toread" ? 2 : 3);
      const d = r(a.shelf) - r(b.shelf);
      return d !== 0 ? d : b.mtime - a.mtime;
    });

    const dedupedPlanifyCount = dedupedTasks.filter((t) => t.isPlanify).length;
    this.plugin.updateStatusBar(snapshots, syncConflicts.length, syncState, dedupedPlanifyCount);
    this.plugin._listening ??= createAtelierListening(this.plugin);
    const readingStats = CORE.computeReadingStats(atelierCombinedReadingLog(readingState.readingLog, this.plugin._listening.seconds), todayStr);

    areaFiles.sort((a, b) => a.name.localeCompare(b.name));

    // Opt-in Inspiration Gallery (zero scan cost when disabled unless Profile analytics or Canvas Gallery widget is open)
    const galleryMedia = [];
    const bookCoverIndex =
      typeof CORE.buildGalleryBookCoverIndex === "function"
        ? CORE.buildGalleryBookCoverIndex({
            books: extraBookCoverNotes.length > 0 ? books.concat(extraBookCoverNotes) : books,
            catalogBooks: booksCatalog?.books || [],
            bookOverrides,
            extraBookDirs: ["3-resources/Books", vp.booksDir, nativeBooksDir],
          })
        : null;
    const shouldScanGallery = Boolean(
      this._isSpaceOn("gallery") ||
        (this.activeTab !== "profile" && activeCanvasTypes.has("gallery-pinboard"))
    );
    if (shouldScanGallery) {
      const allVaultFiles = this.app.vault.getFiles();
      for (const vf of allVaultFiles) {
        const vpPath = vf.path || "";
        if (
          typeof CORE.shouldExcludeFromGallery === "function"
            ? CORE.shouldExcludeFromGallery(vpPath, { bookCoverIndex })
            : vpPath.startsWith(".obsidian/") ||
              vpPath.startsWith("4-archives/") ||
              vpPath.startsWith("3-resources/Integrations/") ||
              vpPath.includes("/covers/") ||
              vpPath.includes("book-covers/") ||
              vpPath.includes("bookmark-covers/") ||
              vpPath.includes("/epubs/") ||
              vpPath.includes("/Epubs/")
        ) {
          continue;
        }
        const kind = CORE.classifyMediaExtension(vf.extension);
        if (!kind) continue;
        const folderParts = vpPath.split("/");
        folderParts.pop();
        const folder = folderParts.length > 0 ? folderParts[folderParts.length - 1] : "Vault";
        galleryMedia.push({
          name: vf.basename,
          path: vpPath,
          ext: String(vf.extension || "").toLowerCase(),
          kind,
          folder,
          mtime: vf.stat?.mtime || 0,
          size: vf.stat?.size || 0,
        });
      }
      galleryMedia.sort((a, b) => b.mtime - a.mtime);
    }

    // Opt-in Bookmarks Manager (reads native 3-resources/Bookmarks/*.md, Bookmarks.md, Web Clipper notes & grimoire-bookmarks.json)
    let bookmarks = [];
    let grimoireBookmarksJson = null;
    const nativeBookmarksDir =
      String(this.plugin.settings.nativeBookmarksPath || "3-resources/Bookmarks")
        .trim()
        .replace(/^\/+|\/+$/g, "") || "3-resources/Bookmarks";
    const shouldScanBookmarks = Boolean(
      this._isSpaceOn("bookmarks") ||
        (this.activeTab !== "profile" && activeCanvasTypes.has("bookmarks"))
    );
    if (shouldScanBookmarks) {
      const seenBm = new Set();
      const rawBookmarks = [];
      const bmCandidates = files.filter((f) => {
        const fp = f.path;
        if (fp === "3-resources/Integrations/Synced/Grimoire-Bookmarks.md") return true;
        if (fp.startsWith("4-archives/") || fp.startsWith("3-resources/Integrations/Synced/")) return false;
        const cacheFm = this.app.metadataCache.getFileCache(f)?.frontmatter;
        const hasFmUrl = Boolean(cacheFm && (/^https?:\/\//i.test(String(cacheFm.url || cacheFm.source || cacheFm.link || ""))));
        return (
          hasFmUrl ||
          fp === "Bookmarks.md" ||
          fp === "3-resources/Bookmarks.md" ||
          fp.startsWith("Bookmarks/") ||
          fp.startsWith("3-resources/Bookmarks/") ||
          fp.startsWith(`${nativeBookmarksDir}/`)
        );
      });
      // Prioritize native 3-resources/Bookmarks/*.md & Bookmarks.md ahead of synced Grimoire-Bookmarks.md
      bmCandidates.sort((a, b) => {
        const rank = (fp) => {
          if (fp.startsWith(`${nativeBookmarksDir}/`) || fp.startsWith("3-resources/Bookmarks/")) return 0;
          if (fp === "3-resources/Bookmarks.md" || fp === "Bookmarks.md" || fp.startsWith("Bookmarks/")) return 1;
          if (fp === "3-resources/Integrations/Synced/Grimoire-Bookmarks.md") return 3;
          return 2;
        };
        return rank(a.path) - rank(b.path) || a.path.localeCompare(b.path);
      });
      const bmResults = await Promise.all(
        bmCandidates.slice(0, 140).map(async (bf) => {
          try {
            const isDirty = this._dirtyPaths.has(bf.path);
            const raw = force || isDirty ? await readFreshOnce(bf) : await this.app.vault.cachedRead(bf);
            if (isDirty) this._dirtyPaths.delete(bf.path);
            const fm = this.app.metadataCache.getFileCache(bf)?.frontmatter || CORE.parseFrontmatter(raw);
            if (typeof CORE.parseNativeBookmarksMarkdown === "function") {
              const rich = CORE.parseNativeBookmarksMarkdown(raw, bf.path);
              if (rich.length > 0) return rich;
            }
            return CORE.parseBookmarksMarkdown(raw, bf.path, fm);
          } catch (_) {
            return [];
          }
        })
      );
      for (const batch of bmResults) {
        for (const bm of batch) {
          const k =
            typeof CORE.normalizeBookmarkUrl === "function"
              ? CORE.normalizeBookmarkUrl(bm.url)
              : bm.url.replace(/\/+$/, "").toLowerCase();
          if (!k || seenBm.has(k)) continue;
          seenBm.add(k);
          rawBookmarks.push(bm);
        }
      }
      // Also read grimoire-bookmarks.json synchronously into payload so first render & Content tab see merged bookmarks immediately
      try {
        const grJsonPath = "3-resources/Integrations/Synced/grimoire-bookmarks.json";
        if (await this.app.vault.adapter.exists(grJsonPath)) {
          const rawGr = await this.app.vault.adapter.read(grJsonPath);
          if (rawGr && rawGr.trim()) grimoireBookmarksJson = JSON.parse(rawGr);
        }
      } catch (_) {}

      const localChannels = {};
      const mergeColMap = (src) => {
        if (!src || typeof src !== "object" || Array.isArray(src)) return;
        for (const [k, v] of Object.entries(src)) {
          if (!Array.isArray(v)) continue;
          if (!Array.isArray(localChannels[k])) localChannels[k] = [];
          for (const item of v) {
            if (item && !localChannels[k].includes(item)) localChannels[k].push(item);
          }
        }
      };
      mergeColMap(this.plugin.settings.bookmarkChannels);
      mergeColMap(this.plugin.settings.bookmarkCollections);
      if (typeof CORE.mergeBookmarkSources === "function") {
        bookmarks = CORE.mergeBookmarkSources(rawBookmarks, grimoireBookmarksJson, localChannels);
      } else {
        bookmarks = rawBookmarks;
      }
    }

    // 100% Native Obsidian Memos (0-planning/Memos/*.md) — mtime-cached, skipped when Jots & quick-jot are off
    const nativeMemoFiles = scanGates.memos
      ? files.filter((f) => f.path.startsWith(`${nativeMemosDir}/`) && !f.path.includes(".sync-conflict-"))
      : [];
    const nativeMemoBatches = await Promise.all(
      nativeMemoFiles.map(async (mf) => {
        const mp = mf.path;
        const mtime = mf.stat?.mtime || 0;
        const isDirty = this._dirtyPaths.has(mp);
        const cached = !force && !isDirty ? this._nativeMemoCache.get(mp) : null;
        if (cached && cached.mtime === mtime) {
          return cached.items;
        }
        try {
          const raw = force || isDirty ? await readFreshOnce(mf) : await this.app.vault.cachedRead(mf);
          const items =
            typeof CORE.parseNativeMemosMarkdown === "function"
              ? CORE.parseNativeMemosMarkdown(raw, mp)
              : [];
          this._nativeMemoCache.set(mp, { mtime, items });
          if (isDirty) this._dirtyPaths.delete(mp);
          return items;
        } catch (_) {
          return [];
        }
      })
    );
    const nativeMemos = [];
    const seenNativeIds = new Set();
    for (const batch of nativeMemoBatches) {
      for (const item of batch) {
        if (!item || !item.id || seenNativeIds.has(item.id)) continue;
        seenNativeIds.add(item.id);
        nativeMemos.push(item);
      }
    }
    nativeMemos.sort((a, b) => {
      const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
      if (pinDiff !== 0) return pinDiff;
      return String(b.timestamp || "").localeCompare(String(a.timestamp || ""));
    });

    // Read-only scan of optional legacy Memos snapshot files for explicit one-click migration (never mutated silently)
    const memos = [];
    const seenMemoKeys = new Set();
    const legacyChunks = [];
    const legacyMemosFiles = [];
    if (scanGates.memos) {
      for (const mp of [
        "3-resources/Integrations/Synced/Memos-Snapshot.md",
        "3-resources/Integrations/Synced/Memos-Stream.md",
        "Dump/Memos.md",
      ]) {
        const mf = this.app.vault.getAbstractFileByPath(mp);
        if (!mf) continue;
        try {
          const rawMemo = force || this._dirtyPaths.has(mp) ? await readFreshOnce(mf) : await this.app.vault.cachedRead(mf);
          this._dirtyPaths.delete(mp);
          if (rawMemo && rawMemo.trim()) {
            legacyChunks.push(rawMemo);
            legacyMemosFiles.push(mp);
          }
          for (const m of CORE.parseMemosMarkdown(rawMemo)) {
            const mk = `${m.ts}|${m.text.slice(0, 60).toLowerCase()}`;
            if (seenMemoKeys.has(mk)) continue;
            seenMemoKeys.add(mk);
            memos.push({ ...m, path: mp });
          }
        } catch (_) {}
      }
    }
    memos.sort((a, b) => String(b.ts || "").localeCompare(String(a.ts || "")));
    const legacyMemosRaw = legacyChunks.join("\n\n");

    const taskTagSet = new Map();
    for (const t of dedupedTasks) {
      for (const tg of t.tags || []) {
        const k = String(tg || "").toLowerCase();
        if (k && k !== "planify" && !taskTagSet.has(k)) taskTagSet.set(k, tg);
      }
    }
    const allTaskTags = Array.from(taskTagSet.values()).sort((a, b) => a.localeCompare(b));
    const hasActivePlanifyTasks = dedupedPlanifyCount;

    // Opt-in Homelab Vitals (ensure Canvas homelab-vitals widget has live data even if Homelab tab is hidden)
    let homelabVitals = null;
    const shouldScanHomelabVitals = Boolean(
      this.plugin.settings.showServerTab ||
        this.activeTab === "ecosystem" ||
        activeCanvasTypes.has("homelab-vitals")
    );
    if (shouldScanHomelabVitals) {
      let rawVitals = null;
      try {
        const vitalsPath = "3-resources/Integrations/Synced/homelab-vitals.json";
        if (await this.app.vault.adapter.exists(vitalsPath)) {
          const rawStr = await this.app.vault.adapter.read(vitalsPath);
          if (rawStr && rawStr.trim()) rawVitals = JSON.parse(rawStr);
        }
      } catch (_) {}
      homelabVitals =
        typeof CORE.normalizeHomelabVitals === "function"
          ? CORE.normalizeHomelabVitals(rawVitals, syncState)
          : rawVitals || syncState?.providers?.vitals?.meta || null;
      if (!homelabVitals && snapshots?.["Homelab-Vitals"]?.fm) {
        const fm = snapshots["Homelab-Vitals"].fm;
        if (fm.cpu_pct !== undefined || fm.ram_pct !== undefined || fm.disk_pct !== undefined) {
          homelabVitals = {
            synced_at: fm.synced_at || fm.updated || "",
            host: fm.host || "",
            uptime_seconds: Number(fm.uptime_seconds) || 0,
            cpu_pct: fm.cpu_pct !== undefined ? Number(fm.cpu_pct) : null,
            ram_used_gb: fm.ram_used_gb !== undefined ? Number(fm.ram_used_gb) : null,
            ram_total_gb: fm.ram_total_gb !== undefined ? Number(fm.ram_total_gb) : null,
            ram_pct: fm.ram_pct !== undefined ? Number(fm.ram_pct) : null,
            disk_used_gb: fm.disk_used_gb !== undefined ? Number(fm.disk_used_gb) : null,
            disk_total_gb: fm.disk_total_gb !== undefined ? Number(fm.disk_total_gb) : null,
            disk_pct: fm.disk_pct !== undefined ? Number(fm.disk_pct) : null,
            alarms: [],
            drives: [],
            speedtest: fm.download_mbps
              ? {
                  download_mbps: Number(fm.download_mbps),
                  upload_mbps: Number(fm.upload_mbps) || 0,
                  ping_ms: Number(fm.ping_ms) || 0,
                }
              : null,
            containers: fm.containers_running
              ? {
                  running: Number(fm.containers_running),
                  total: Number(fm.containers_total) || Number(fm.containers_running),
                }
              : null,
          };
        }
      }
    }

    // Opt-in Tri-Source Email Triage (decoupled from showServerTab: JSON + Email-Snapshot.md + local inbox note)
    let emailTriageJson = null;
    let emailTriageState = { dismissed: {}, snoozed: {}, triaged: {} };
    let emailTriageItems = [];
    let emailTriageMeta = {
      syncedAt: "",
      sourceLabel: "",
      totalCount: 0,
      actionableCount: 0,
      unreadCount: 0,
      snoozedCount: 0,
      triagedCount: 0,
      hasLocalInbox: false,
      inboxPath: String(this.plugin.settings.emailInboxPath || "0-planning/Email-Triage.md").trim() || "0-planning/Email-Triage.md",
    };
    if (needsEmailTriage) {
      const emailJsonPath =
        typeof EMAIL_TRIAGE_JSON_PATH === "string" && EMAIL_TRIAGE_JSON_PATH
          ? EMAIL_TRIAGE_JSON_PATH
          : "3-resources/Integrations/Synced/email-triage.json";
      const inboxPath = emailTriageMeta.inboxPath.replace(/^\/+/, "");
      const readOptAdapterText = async (relPath) => {
        try {
          if (await this.app.vault.adapter.exists(relPath)) {
            return await this.app.vault.adapter.read(relPath);
          }
        } catch (_) {}
        return "";
      };

      const [rawEmailJsonStr, localInboxMd, loadedState] = await Promise.all([
        readOptAdapterText(emailJsonPath),
        (async () => {
          const lf = this.app.vault.getAbstractFileByPath(inboxPath);
          if (lf) {
            try {
              return force || this._dirtyPaths.has(inboxPath) ? await readFreshOnce(lf) : await this.app.vault.cachedRead(lf);
            } catch (_) {}
          }
          return await readOptAdapterText(inboxPath);
        })(),
        typeof this.plugin.loadEmailTriageState === "function"
          ? this.plugin.loadEmailTriageState().catch(() => ({ dismissed: {}, snoozed: {}, triaged: {} }))
          : Promise.resolve(this.plugin.settings.emailTriageState || { dismissed: {}, snoozed: {}, triaged: {} }),
      ]);

      emailTriageState = loadedState || { dismissed: {}, snoozed: {}, triaged: {} };
      emailTriageMeta.hasLocalInbox = Boolean(
        this.app.vault.getAbstractFileByPath(inboxPath) || (localInboxMd && localInboxMd.trim().length > 0)
      );

      if (rawEmailJsonStr && rawEmailJsonStr.trim()) {
        try {
          emailTriageJson = JSON.parse(rawEmailJsonStr);
        } catch (_) {}
      }

      let snapBody = snapshots?.["Email-Snapshot"]?.body || "";
      if (!snapBody) {
        const rawSnap = await readOptAdapterText("3-resources/Integrations/Synced/Email-Snapshot.md");
        if (rawSnap) snapBody = rawSnap;
      }

      const jsonItems =
        emailTriageJson && typeof CORE.parseEmailTriageJson === "function"
          ? CORE.parseEmailTriageJson(emailTriageJson)
          : Array.isArray(emailTriageJson?.items)
          ? emailTriageJson.items
          : [];
      const snapItems =
        snapBody && typeof CORE.parseEmailSnapshotMarkdown === "function"
          ? CORE.parseEmailSnapshotMarkdown(snapBody, "snapshot")
          : [];
      const localItems =
        localInboxMd && typeof CORE.parseEmailSnapshotMarkdown === "function"
          ? CORE.parseEmailSnapshotMarkdown(localInboxMd, "local")
          : [];

      const nowMs = Date.now();
      if (typeof CORE.mergeEmailTriageItems === "function") {
        emailTriageItems = CORE.mergeEmailTriageItems([jsonItems, snapItems, localItems], emailTriageState, {
          vipKeywords: this.plugin.settings.emailVipKeywords || "",
          nowMs,
        });
      } else {
        const seen = new Set();
        const combined = [];
        for (const bucket of [jsonItems, snapItems, localItems]) {
          for (const it of Array.isArray(bucket) ? bucket : []) {
            if (!it || typeof it !== "object") continue;
            const id = String(it.id || "").trim();
            if (!id || seen.has(id)) continue;
            seen.add(id);
            const until = Number(emailTriageState?.snoozed?.[id]) || 0;
            const snoozed = until > nowMs;
            const triaged = emailTriageState?.triaged?.[id] || null;
            const dismissed = Boolean(emailTriageState?.dismissed?.[id]);
            combined.push(Object.assign({}, it, { snoozed, snoozeUntil: snoozed ? until : 0, triaged, dismissed }));
          }
        }
        emailTriageItems = combined;
      }

      emailTriageMeta.syncedAt = String(
        emailTriageJson?.synced_at || snapshots?.["Email-Snapshot"]?.fm?.synced_at || syncState?.providers?.email?.last_ok || ""
      );
      emailTriageMeta.sourceLabel = String(
        emailTriageJson?.source || (emailTriageMeta.hasLocalInbox && !emailTriageJson ? "Local Inbox" : "")
      );
      emailTriageMeta.totalCount = emailTriageItems.length;
      for (const it of emailTriageItems) {
        if (it.snoozed) emailTriageMeta.snoozedCount += 1;
        else if (it.triaged || it.dismissed) emailTriageMeta.triagedCount += 1;
        else {
          if (it.isActionNeeded) emailTriageMeta.actionableCount += 1;
          if (it.unread !== false) emailTriageMeta.unreadCount += 1;
        }
      }
    }

    // Load native Habits (`0-planning/Habits.md`) when enabled & needed
    let habits = [];
    if (
      this.plugin.settings.showHabits !== false &&
      (scanGates.tasks || activeCanvasTypes.has("habits") || this.activeTab === "profile") &&
      typeof CORE.parseHabitsMarkdown === "function"
    ) {
      const habitsPath =
        String(this.plugin.settings.nativeHabitsPath || "0-planning/Habits.md")
          .trim()
          .replace(/^\/+/, "") || "0-planning/Habits.md";
      const hf = this.app.vault.getAbstractFileByPath(habitsPath);
      if (hf) {
        try {
          const hRaw = await this.app.vault.cachedRead(hf);
          habits = CORE.parseHabitsMarkdown(hRaw, todayStr);
        } catch (_) {}
      }
    }

    // Lightweight zero-I/O vault pulse telemetry (TFile.stat + metadataCache only)
    const vaultNoteStats = this._computeVaultNoteStats(files);

    const payload = {
      openTasks: dedupedTasks,
      habits,
      vaultNoteStats,
      completedToday,
      completedLog,
      completedLogFull: completedLogRaw,
      _scanGates: scanGates,
      _profileScanned: Boolean(this.activeTab === "profile"),
      _galleryScanned: shouldScanGallery,
      _bookmarksScanned: shouldScanBookmarks,
      _homelabVitalsScanned: shouldScanHomelabVitals,
      _emailTriageScanned: needsEmailTriage,
      recentNotes,
      stubNotes,
      memos,
      nativeMemos,
      nativeMemosDir,
      legacyMemosRaw,
      legacyMemosFiles,
      planifyLists,
      nativeTaskLists,
      nativeListPaths,
      nativeListSections,
      allTaskTags,
      hasActivePlanifyTasks,
      tasksByDate,
      eventsByDate,
      contentItems,
      canvases,
      triageItems: triage.triageItems,
      triageCounts: triage.counts,
      ongoingProjects,
      goals,
      areaFiles,
      areas: areaFiles,
      galleryMedia,
      bookmarks,
      grimoireBookmarks: grimoireBookmarksJson,
      nativeBookmarksDir,
      vp,
      dailyNotes,
      snapshots,
      syncState,
      books,
      booksCatalog,
      bookOverrides,
      bookCoverIndex,
      readingState,
      readingStats,
      allHighlights,
      echoQuotes,
      grimoireBooks,
      syncConflicts,
      homelabApps,
      homelabVitals,
      emailTriageItems,
      emailTriageJson,
      emailTriageState,
      emailTriageMeta,
    };
    this._cachedData = payload;
    this.data = payload;
    this._refreshMiniCalendar?.();
    this.plugin._refreshCalendarStatus?.();
    this._cacheAt = Date.now();
    return payload;
  }

  syncTaskKbHighlight() {
    const rows = Array.from(this.contentEl.querySelectorAll(".at-panel .at-focus-item"));
    rows.forEach((r, i) => {
      const act = i === this.taskKbIdx;
      r.toggleClass("kb-active", act);
      if (act) r.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  syncStudioKbHighlight() {
    const sel = this.contentMode === "triage" ? ".at-triage-row" : ".at-visual-grid .at-story-card";
    const rows = Array.from(this.contentEl.querySelectorAll(sel));
    rows.forEach((r, i) => {
      const act = i === this.studioKbIdx;
      r.toggleClass("kb-active", act);
      if (act) r.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  }

  openQuickCapture(overrideOpts = {}) {
    const kind = CORE.getSpaceDef(this.activeTab)?.captureKind;
    const opts = {
      view: this,
      planifyLists: this._cachedData?.planifyLists || [],
      recordSelfWrite: (p) => this.plugin.recordSelfWrite(p),
      accentPreset: this.plugin.settings.accentPreset || "copper",
      ...(this.activeTab === "studio"
        ? {
            defaultKind: "idea",
            defaultChannel: this.channelFilter !== "all" ? this.channelFilter : this._getDefaultChannelId(),
            defaultFormat: this.formatFilter !== "all" ? this.formatFilter : undefined,
          }
        : this.activeTab === "calendar" && this.calMode === "tasks" && this.taskListFilter.startsWith("list:")
        ? { defaultKind: "task", defaultList: this.taskListFilter.slice(5) }
        : { defaultKind: kind }),
      ...(overrideOpts || {}),
    };
    new AtelierCaptureModal(
      this.app,
      async (writtenPath, meta = {}) => {
        if (meta.title) this._justAddedTexts.add(String(meta.title).trim().toLowerCase());
        await this.plugin.dispatchMutation({
          paths: writtenPath ? [writtenPath] : [],
          originView: this,
          pulseKey: writtenPath && writtenPath.startsWith("1-projects/content/") ? `script:${writtenPath}` : "",
          fmPatches: writtenPath && meta.fmPatch ? { [writtenPath]: meta.fmPatch } : null,
        });
      },
      opts
    ).open();
  }

  bindTaskDrag(el, task) {
    if (!el || !task) return;
    el.setAttribute("draggable", "true");
    el.addEventListener("dragstart", (e) => {
      if (e.target && e.target.closest && e.target.closest(".at-block-resize-handle")) {
        e.preventDefault();
        return;
      }
      this._draggedSubtask = null;
      this._draggedTask = task;
      el.addClass("is-dragging");
      e.dataTransfer?.setData("text/plain", task.text || "");
      requestAnimationFrame(() => {
        if (this._draggedTask === task) document.body?.classList?.add("at-task-dragging");
      });
    });
    el.addEventListener("dragend", () => {
      el.removeClass("is-dragging");
      document.body?.classList?.remove("at-task-dragging");
      document.querySelectorAll(".is-subtask-drop, .is-drop-before, .is-drop-after").forEach((n) => {
        n.classList.remove("is-subtask-drop", "is-drop-before", "is-drop-after");
      });
      setTimeout(() => {
        if (this._draggedTask === task) this._draggedTask = null;
      }, 80);
    });
  }

  bindSubtaskDrag(el, sub, parentTask) {
    if (!el || !sub) return;
    el.setAttribute("draggable", "true");
    el.addEventListener("dragstart", (e) => {
      e.stopPropagation();
      this._draggedTask = null;
      this._draggedSubtask = { sub, parentTask };
      el.addClass("is-dragging");
      e.dataTransfer?.setData("text/plain", sub.text || "");
      requestAnimationFrame(() => {
        if (this._draggedSubtask?.sub === sub) document.body?.classList?.add("at-task-dragging");
      });
    });
    el.addEventListener("dragend", () => {
      el.removeClass("is-dragging");
      document.body?.classList?.remove("at-task-dragging");
      document.querySelectorAll(".is-subtask-drop, .is-drop-before, .is-drop-after").forEach((n) => {
        n.classList.remove("is-subtask-drop", "is-drop-before", "is-drop-after");
      });
      setTimeout(() => {
        if (this._draggedSubtask?.sub === sub) this._draggedSubtask = null;
      }, 80);
    });
  }

  resolveSubtaskLineIndex(lines, sub) {
    const norm = (s) => CORE.unescapeIcsText(s || "").toLowerCase().replace(/\s+/g, " ").trim();
    const target = norm(sub?.text || "");
    const check = (idx) => {
      if (idx < 0 || idx >= lines.length) return false;
      const line = lines[idx] || "";
      if (!/^\s+[-*]\s*\[.\]\s+/.test(line)) return false;
      const parsed = CORE.parseTaskLine(line, { path: sub.path || "", line: idx, basename: "" }, "");
      return Boolean(parsed && norm(parsed.text) === target);
    };
    if (check(sub?.line)) return sub.line;
    for (let i = 0; i < lines.length; i++) {
      if (check(i)) return i;
    }
    return -1;
  }

  async addSubtaskToTask(parentTask, subText) {
    const clean = String(subText || "").trim();
    if (!parentTask || !clean) return;
    const file = parentTask.file || this.app.vault.getAbstractFileByPath(parentTask.path);
    if (!file) return;
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    let inserted = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      const pIdx = this.resolveTaskLineIndex(lines, parentTask);
      if (pIdx < 0) return data;
      const nextLines = CORE.insertSubtaskLine(lines, pIdx, clean, false);
      inserted = nextLines.length > lines.length;
      return nextLines.join("\n");
    });
    if (!inserted) return;
    this._expandedSubtasks.add(CORE.getTaskStableKey(parentTask));
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  async toggleSubtask(sub) {
    if (!sub) return;
    const file = sub.file || this.app.vault.getAbstractFileByPath(sub.path);
    if (!file) return;
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    const snapshot = [];
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      const idx = this.resolveSubtaskLineIndex(lines, sub);
      if (idx < 0) return data;
      const orig = lines[idx];
      const next = /^\s+[-*]\s*\[[xX]\]/.test(orig)
        ? orig.replace(/^(\s*[-*]\s*)\[[xX]\]/, "$1[ ]")
        : orig.replace(/^(\s*[-*]\s*)\[ \]/, "$1[x]");
      if (next === orig) return data;
      lines[idx] = next;
      snapshot.push([idx, orig, next]);
      return lines.join("\n");
    });
    if (snapshot.length === 0) return;
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  async editSubtask(sub, newText) {
    const clean = String(newText || "").trim();
    if (!sub || !clean || clean === sub.text) return;
    const file = sub.file || this.app.vault.getAbstractFileByPath(sub.path);
    if (!file) return;
    const prevContent = await this.app.vault.read(file);
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    let changed = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      const idx = this.resolveSubtaskLineIndex(lines, sub);
      if (idx < 0) return data;
      const m = lines[idx].match(/^(\s*[-*]\s*\[.\]\s+)/);
      if (!m) return data;
      lines[idx] = `${m[1]}${clean}`;
      changed = true;
      return lines.join("\n");
    });
    if (!changed) return;
    this.showUndoToast(`Updated subtask · ${clean.slice(0, 24)}`, async () => {
      this.plugin.recordSelfWrite(file.path);
      this._dirtyPaths.add(file.path);
      await this.app.vault.modify(file, prevContent);
      await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  async deleteSubtask(sub) {
    if (!sub) return;
    const file = sub.file || this.app.vault.getAbstractFileByPath(sub.path);
    if (!file) return;
    const prevContent = await this.app.vault.read(file);
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    let removed = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      const idx = this.resolveSubtaskLineIndex(lines, sub);
      if (idx < 0) return data;
      lines.splice(idx, 1);
      removed = true;
      return lines.join("\n");
    });
    if (!removed) return;
    this.showUndoToast(`Removed subtask · ${(sub.text || "Subtask").slice(0, 24)}`, async () => {
      this.plugin.recordSelfWrite(file.path);
      this._dirtyPaths.add(file.path);
      await this.app.vault.modify(file, prevContent);
      await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  async promoteSubtask(sub) {
    if (!sub) return;
    const file = sub.file || this.app.vault.getAbstractFileByPath(sub.path);
    if (!file) return;
    const prevContent = await this.app.vault.read(file);
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    let changed = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      const idx = this.resolveSubtaskLineIndex(lines, sub);
      if (idx < 0) return data;
      const raw = lines[idx];
      const m = raw.match(/^(\s*)/);
      const curIndent = (m ? m[1] : "").replace(/\t/g, "  ").length;
      if (curIndent < 2) return data;
      let promoted = CORE.promoteSubtaskLine(raw);
      if (file.path.includes("Planify-Tasks") && !/#planify\b/i.test(promoted)) {
        promoted = `${promoted.trimEnd()} #planify`;
      }
      lines.splice(idx, 1);
      let insertAt = idx;
      while (insertAt < lines.length) {
        const sm = lines[insertAt].match(/^(\s*)[-*]\s*\[.\]\s+/);
        if (!sm) break;
        const ind = sm[1].replace(/\t/g, "  ").length;
        if (ind < curIndent) break;
        insertAt++;
      }
      lines.splice(insertAt, 0, promoted);
      changed = true;
      return lines.join("\n");
    });
    if (!changed) return;
    this.showUndoToast(`Promoted "${(sub.text || "Subtask").slice(0, 26)}" to task`, async () => {
      this.plugin.recordSelfWrite(file.path);
      this._dirtyPaths.add(file.path);
      await this.app.vault.modify(file, prevContent);
      await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  async reparentSubtask(sub, parentTask) {
    if (!sub || !parentTask) return;
    const srcFile = sub.file || this.app.vault.getAbstractFileByPath(sub.path);
    const dstFile = parentTask.file || this.app.vault.getAbstractFileByPath(parentTask.path);
    if (!srcFile || !dstFile) return;
    const srcPrev = await this.app.vault.read(srcFile);
    const sameFile = srcFile.path === dstFile.path;
    const dstPrev = sameFile ? srcPrev : await this.app.vault.read(dstFile);

    if (sameFile) {
      this.plugin.recordSelfWrite(srcFile.path);
      this._dirtyPaths.add(srcFile.path);
      let moved = false;
      await this.app.vault.process(srcFile, (data) => {
        const lines = data.split("\n");
        const srcIdx = this.resolveSubtaskLineIndex(lines, sub);
        let dstIdx = this.resolveTaskLineIndex(lines, parentTask);
        if (srcIdx < 0 || dstIdx < 0 || srcIdx === dstIdx) return data;
        const blk = CORE.extractTaskBlock(lines, srcIdx);
        if (dstIdx >= blk.start && dstIdx < blk.end) return data;
        lines.splice(blk.start, blk.blockLines.length);
        if (dstIdx > blk.start) dstIdx -= blk.blockLines.length;
        const out = CORE.insertSubtaskBlock(lines, dstIdx, blk.blockLines);
        moved = true;
        return out.join("\n");
      });
      if (!moved) return;
      this._expandedSubtasks.add(CORE.getTaskStableKey(parentTask));
      this.showUndoToast(`Moved subtask under "${(parentTask.text || "Task").slice(0, 22)}"`, async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this._dirtyPaths.add(srcFile.path);
        await this.app.vault.modify(srcFile, srcPrev);
        await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      });
      await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      return;
    }

    let extractedBlock = [];
    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    await this.app.vault.process(srcFile, (data) => {
      const lines = data.split("\n");
      const srcIdx = this.resolveSubtaskLineIndex(lines, sub);
      if (srcIdx < 0) return data;
      const blk = CORE.extractTaskBlock(lines, srcIdx);
      extractedBlock = blk.blockLines;
      lines.splice(blk.start, blk.blockLines.length);
      return lines.join("\n");
    });
    if (extractedBlock.length === 0) return;

    this.plugin.recordSelfWrite(dstFile.path);
    this._dirtyPaths.add(dstFile.path);
    let inserted = false;
    await this.app.vault.process(dstFile, (data) => {
      const lines = data.split("\n");
      const dstIdx = this.resolveTaskLineIndex(lines, parentTask);
      if (dstIdx < 0) return data;
      const out = CORE.insertSubtaskBlock(lines, dstIdx, extractedBlock);
      inserted = out.length > lines.length;
      return out.join("\n");
    });
    if (!inserted) {
      await this.app.vault.modify(srcFile, srcPrev);
      return;
    }
    this._expandedSubtasks.add(CORE.getTaskStableKey(parentTask));
    this.showUndoToast(`Moved subtask under "${(parentTask.text || "Task").slice(0, 22)}"`, async () => {
      this.plugin.recordSelfWrite(srcFile.path);
      this.plugin.recordSelfWrite(dstFile.path);
      this._dirtyPaths.add(srcFile.path);
      this._dirtyPaths.add(dstFile.path);
      await this.app.vault.modify(srcFile, srcPrev);
      await this.app.vault.modify(dstFile, dstPrev);
      await this.plugin.dispatchMutation({ paths: [srcFile.path, dstFile.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [srcFile.path, dstFile.path], originView: this });
  }

  async nestTaskUnderParent(draggedTask, parentTask) {
    if (!draggedTask || !parentTask || draggedTask === parentTask) return;
    const norm = (s) => CORE.unescapeIcsText(s || "").toLowerCase().replace(/\s+/g, " ").trim();
    if (draggedTask.path === parentTask.path && (draggedTask.line === parentTask.line || norm(draggedTask.text) === norm(parentTask.text))) {
      return;
    }
    const srcFile = draggedTask.file || this.app.vault.getAbstractFileByPath(draggedTask.path);
    const dstFile = parentTask.file || this.app.vault.getAbstractFileByPath(parentTask.path);
    if (!srcFile || !dstFile) return;

    const srcPrev = await this.app.vault.read(srcFile);
    const sameFile = srcFile.path === dstFile.path;
    const dstPrev = sameFile ? srcPrev : await this.app.vault.read(dstFile);

    if (sameFile) {
      this.plugin.recordSelfWrite(srcFile.path);
      this._dirtyPaths.add(srcFile.path);
      let nested = false;
      await this.app.vault.process(srcFile, (data) => {
        const lines = data.split("\n");
        const dstIdxOrig = this.resolveTaskLineIndex(lines, parentTask);
        if (dstIdxOrig < 0) return data;
        // Remove ALL shadow mirrors of draggedTask so Planify duplicates never remain at top level!
        const mirrorIdxs = this.findShadowMirrorLines(lines, draggedTask).filter((i) => i !== dstIdxOrig);
        if (mirrorIdxs.length === 0) return data;
        const primaryIdx = mirrorIdxs[0];
        const primaryBlk = CORE.extractTaskBlock(lines, primaryIdx);
        // Gather any extra subtasks attached to secondary mirrors too
        const allBlockLines = primaryBlk.blockLines.slice();
        const extraSubsSeen = new Set(allBlockLines.slice(1).map((x) => x.trim().toLowerCase()));
        for (const mIdx of mirrorIdxs.slice(1)) {
          const mBlk = CORE.extractTaskBlock(lines, mIdx);
          for (const subL of mBlk.blockLines.slice(1)) {
            const k = subL.trim().toLowerCase();
            if (!extraSubsSeen.has(k)) {
              extraSubsSeen.add(k);
              allBlockLines.push(subL);
            }
          }
        }
        // Build removal ranges sorted descending so splices never shift earlier indices
        const ranges = mirrorIdxs
          .map((idx) => CORE.extractTaskBlock(lines, idx))
          .filter((b) => b.start >= 0 && !(dstIdxOrig >= b.start && dstIdxOrig < b.end))
          .sort((a, b) => b.start - a.start);
        if (ranges.length === 0) return data;
        let dstIdx = dstIdxOrig;
        for (const r of ranges) {
          lines.splice(r.start, r.blockLines.length);
          if (dstIdx > r.start) dstIdx -= r.blockLines.length;
        }
        const out = CORE.insertSubtaskBlock(lines, dstIdx, allBlockLines);
        nested = out.length > lines.length;
        return out.join("\n");
      });
      if (!nested) return;
      this._expandedSubtasks.add(CORE.getTaskStableKey(parentTask));
      this.showUndoToast(
        `Nested under "${(parentTask.text || "Task").slice(0, 22)}"`,
        async () => {
          this.plugin.recordSelfWrite(srcFile.path);
          this._dirtyPaths.add(srcFile.path);
          await this.app.vault.modify(srcFile, srcPrev);
          await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
        }
      );
      await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      return;
    }

    // Cross-file nesting: remove ALL shadow mirrors + subtask block from srcFile, insert under parentTask in dstFile
    let extractedBlock = [];
    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    await this.app.vault.process(srcFile, (data) => {
      const lines = data.split("\n");
      const mirrorIdxs = this.findShadowMirrorLines(lines, draggedTask);
      if (mirrorIdxs.length === 0) return data;
      const primaryBlk = CORE.extractTaskBlock(lines, mirrorIdxs[0]);
      extractedBlock = primaryBlk.blockLines.slice();
      const extraSubsSeen = new Set(extractedBlock.slice(1).map((x) => x.trim().toLowerCase()));
      for (const mIdx of mirrorIdxs.slice(1)) {
        const mBlk = CORE.extractTaskBlock(lines, mIdx);
        for (const subL of mBlk.blockLines.slice(1)) {
          const k = subL.trim().toLowerCase();
          if (!extraSubsSeen.has(k)) {
            extraSubsSeen.add(k);
            extractedBlock.push(subL);
          }
        }
      }
      const ranges = mirrorIdxs
        .map((idx) => CORE.extractTaskBlock(lines, idx))
        .filter((b) => b.start >= 0)
        .sort((a, b) => b.start - a.start);
      for (const r of ranges) lines.splice(r.start, r.blockLines.length);
      return lines.join("\n");
    });
    if (extractedBlock.length === 0) return;

    this.plugin.recordSelfWrite(dstFile.path);
    this._dirtyPaths.add(dstFile.path);
    let inserted = false;
    await this.app.vault.process(dstFile, (data) => {
      const lines = data.split("\n");
      const dstIdx = this.resolveTaskLineIndex(lines, parentTask);
      if (dstIdx < 0) return data;
      const out = CORE.insertSubtaskBlock(lines, dstIdx, extractedBlock);
      inserted = out.length > lines.length;
      return out.join("\n");
    });
    if (!inserted) {
      await this.app.vault.modify(srcFile, srcPrev);
      return;
    }
    this._expandedSubtasks.add(CORE.getTaskStableKey(parentTask));
    this.showUndoToast(
      `Nested under "${(parentTask.text || "Task").slice(0, 22)}"`,
      async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this.plugin.recordSelfWrite(dstFile.path);
        this._dirtyPaths.add(srcFile.path);
        this._dirtyPaths.add(dstFile.path);
        await this.app.vault.modify(srcFile, srcPrev);
        await this.app.vault.modify(dstFile, dstPrev);
        await this.plugin.dispatchMutation({ paths: [srcFile.path, dstFile.path], originView: this });
      }
    );
    await this.plugin.dispatchMutation({ paths: [srcFile.path, dstFile.path], originView: this });
  }

  async reorderTaskRelative(draggedTask, targetTask, position = "before") {
    if (!draggedTask || !targetTask || draggedTask === targetTask) return;
    if (draggedTask.path !== targetTask.path) {
      // Different file: move into target's file right next to targetTask
      if (targetTask.isPlanify && targetTask.listName) {
        await this.moveTaskToList(draggedTask, targetTask.listName);
      } else {
        await this.moveTaskToVaultFile(draggedTask, targetTask.path, targetTask.source || targetTask.path);
      }
      return;
    }
    const file = draggedTask.file || this.app.vault.getAbstractFileByPath(draggedTask.path);
    if (!file) return;
    const prevContent = await this.app.vault.read(file);
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    let moved = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      const srcIdx = this.resolveTaskLineIndex(lines, draggedTask);
      let dstIdx = this.resolveTaskLineIndex(lines, targetTask);
      if (srcIdx < 0 || dstIdx < 0 || srcIdx === dstIdx) return data;
      const srcBlk = CORE.extractTaskBlock(lines, srcIdx);
      if (dstIdx >= srcBlk.start && dstIdx < srcBlk.end) return data;
      const blockToInsert = srcBlk.blockLines.slice();
      if (targetTask.isPlanify && targetTask.listName && draggedTask.listName !== targetTask.listName) {
        blockToInsert[0] = CORE.rewriteTaskList(blockToInsert[0], targetTask.listName);
      }
      lines.splice(srcBlk.start, srcBlk.blockLines.length);
      if (dstIdx > srcBlk.start) dstIdx -= srcBlk.blockLines.length;
      const dstBlk = CORE.extractTaskBlock(lines, dstIdx);
      const insertAt = position === "after" ? dstBlk.end : dstBlk.start;
      lines.splice(insertAt, 0, ...blockToInsert);
      moved = true;
      return lines.join("\n");
    });
    if (!moved) return;
    this.showUndoToast(`Reordered · ${(draggedTask.text || "Task").slice(0, 24)}`, async () => {
      this.plugin.recordSelfWrite(file.path);
      this._dirtyPaths.add(file.path);
      await this.app.vault.modify(file, prevContent);
      await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  async moveTaskToVaultFile(task, targetPath, targetLabel = "") {
    if (!task || !targetPath || task.path === targetPath) return;
    const srcFile = task.file || this.app.vault.getAbstractFileByPath(task.path);
    if (!srcFile) return;
    let dstFile = this.app.vault.getAbstractFileByPath(targetPath);
    const dstBase = targetPath.split("/").pop()?.replace(/\.md$/i, "") || "";
    const dstIsDaily =
      /^\d{4}-\d{2}-\d{2}$/.test(dstBase) &&
      (targetPath.startsWith("0-planning/1-daily/") || targetPath.startsWith(`${this._getDailyDir()}/`));
    if (!dstFile) {
      if (dstIsDaily && typeof this.plugin?.ensureDailyNote === "function") {
        const res = await this.plugin.ensureDailyNote(dstBase, {
          dailyDir: targetPath.slice(0, targetPath.lastIndexOf("/")),
          skipPlaceholderTask: true,
        });
        dstFile = res.file;
      } else {
        const dir = targetPath.includes("/") ? targetPath.slice(0, targetPath.lastIndexOf("/")) : "";
        if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
        const today = window.moment().format("YYYY-MM-DD");
        dstFile = await this.app.vault.create(targetPath, `---\ncssclasses:\n  - atelier-note\ncreated: '[[${today}]]'\n---\n\n`);
      }
    }
    const srcPrev = await this.app.vault.read(srcFile);
    const dstPrev = await this.app.vault.read(dstFile);

    let extractedBlock = [];
    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    await this.app.vault.process(srcFile, (data) => {
      const lines = data.split("\n");
      const mirrorIdxs = this.findShadowMirrorLines(lines, task);
      if (mirrorIdxs.length === 0) return data;
      const primaryBlk = CORE.extractTaskBlock(lines, mirrorIdxs[0]);
      extractedBlock = primaryBlk.blockLines.map((l, idx) =>
        idx === 0 ? CORE.stripSubtaskSyncNoise(l).replace(/^\s*/, "") : CORE.stripSubtaskSyncNoise(l)
      );
      const ranges = mirrorIdxs
        .map((idx) => CORE.extractTaskBlock(lines, idx))
        .filter((b) => b.start >= 0)
        .sort((a, b) => b.start - a.start);
      for (const r of ranges) lines.splice(r.start, r.blockLines.length);
      return lines.join("\n");
    });
    if (extractedBlock.length === 0) return;

    this.plugin.recordSelfWrite(dstFile.path);
    this._dirtyPaths.add(dstFile.path);
    await this.app.vault.process(dstFile, (content) => {
      if (dstIsDaily && typeof CORE.insertTaskIntoDailyMarkdown === "function") {
        return CORE.insertTaskIntoDailyMarkdown(content, extractedBlock.join("\n"));
      }
      const lines = content.split("\n");
      const tIdx = lines.findIndex((l) => /^##\s+(?:Top 3 Focus|Next Actions|Tasks|Action Plan|Milestones|Today)/i.test(l.trim()));
      if (tIdx >= 0) {
        let ins = tIdx + 1;
        while (ins < lines.length && !/^##\s+/.test(lines[ins])) ins++;
        while (ins > tIdx + 1 && !lines[ins - 1].trim()) ins--;
        lines.splice(ins, 0, ...extractedBlock);
        return lines.join("\n").replace(/\n*$/, "\n");
      }
      const sep = content.endsWith("\n") || !content ? "" : "\n";
      return `${content}${sep}${extractedBlock.join("\n")}\n`;
    });

    const label = targetLabel || targetPath.split("/").pop().replace(/\.md$/, "");
    this.showUndoToast(`Moved to ${label}`, async () => {
      this.plugin.recordSelfWrite(srcFile.path);
      this.plugin.recordSelfWrite(dstFile.path);
      this._dirtyPaths.add(srcFile.path);
      this._dirtyPaths.add(dstFile.path);
      await this.app.vault.modify(srcFile, srcPrev);
      await this.app.vault.modify(dstFile, dstPrev);
      await this.plugin.dispatchMutation({ paths: [srcFile.path, dstFile.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [srcFile.path, dstFile.path], originView: this });
  }

  async promoteSubtaskToDestination(sub, dest = {}) {
    if (!sub) return;
    const srcFile = sub.file || this.app.vault.getAbstractFileByPath(sub.path);
    if (!srcFile) return;
    const todayStr = window.moment().format("YYYY-MM-DD");
    if (dest.kind === "today") {
      // Promote subtask to top-level in same file & set due today
      const prevContent = await this.app.vault.read(srcFile);
      this.plugin.recordSelfWrite(srcFile.path);
      this._dirtyPaths.add(srcFile.path);
      let changed = false;
      await this.app.vault.process(srcFile, (data) => {
        const lines = data.split("\n");
        const idx = this.resolveSubtaskLineIndex(lines, sub);
        if (idx < 0) return data;
        let promoted = CORE.rewriteTaskDueDate(CORE.promoteSubtaskLine(lines[idx]), dest.date || todayStr);
        if (srcFile.path.includes("Planify-Tasks") && !/#planify\b/i.test(promoted)) {
          promoted = `${promoted.trimEnd()} #planify`;
        }
        lines.splice(idx, 1);
        lines.splice(idx, 0, promoted);
        changed = true;
        return lines.join("\n");
      });
      if (!changed) return;
      this.showUndoToast(`Promoted to Today · ${(sub.text || "Subtask").slice(0, 22)}`, async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this._dirtyPaths.add(srcFile.path);
        await this.app.vault.modify(srcFile, prevContent);
        await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      });
      await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      return;
    }
    const syntheticTask = {
      text: sub.text,
      path: sub.path,
      file: srcFile,
      line: sub.line,
      isPlanify: srcFile.path.includes("Planify-Tasks"),
    };
    if (dest.kind === "list" && dest.listName) {
      await this.moveTaskToList(syntheticTask, dest.listName);
    } else if (dest.kind === "project" && dest.path) {
      await this.moveTaskToVaultFile(syntheticTask, dest.path, dest.name || "");
    }
  }

  async deleteTask(task) {
    if (!task) return;
    const file = task.file || this.app.vault.getAbstractFileByPath(task.path);
    if (!file) return;
    const prevContent = await this.app.vault.read(file);
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    let removed = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      const targets = this.findShadowMirrorLines(lines, task).sort((a, b) => b - a);
      if (targets.length === 0) return data;
      for (const idx of targets) {
        const raw = lines[idx] || "";
        const m = raw.match(/^(\s*)/);
        const parentInd = (m ? m[1] : "").replace(/\t/g, "  ").length;
        lines.splice(idx, 1);
        // Safely promote any direct subtasks so deleting a parent never orphans them
        let k = idx;
        while (k < lines.length) {
          const sm = lines[k].match(/^(\s*)[-*]\s*\[.\]\s+/);
          if (!sm) break;
          const ind = sm[1].replace(/\t/g, "  ").length;
          if (ind <= parentInd) break;
          lines[k] = CORE.promoteSubtaskLine(lines[k]);
          k++;
        }
        removed = true;
      }
      return lines.join("\n");
    });
    if (!removed) return;
    this.showUndoToast(`Deleted · ${(task.text || "Task").slice(0, 28)}`, async () => {
      this.plugin.recordSelfWrite(file.path);
      this._dirtyPaths.add(file.path);
      await this.app.vault.modify(file, prevContent);
      await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  makeTaskPulseKey(task, overrides = {}) {
    const title = String(overrides.text !== undefined ? overrides.text : task?.text || "").trim().toLowerCase();
    const due = overrides.due !== undefined ? overrides.due : task?.due || "";
    const start = overrides.startTime !== undefined ? overrides.startTime : task?.startTime || "";
    return `${task?.path || ""}|${title}|${due}|${start}`;
  }

  resolveTaskLineIndex(lines, task) {
    const norm = (s) => CORE.unescapeIcsText(s || "").toLowerCase().replace(/\s+/g, " ").trim();
    const targetTitle = norm(task?.text || "");
    const matchesLine = (idx) => {
      if (idx < 0 || idx >= lines.length) return false;
      const line = lines[idx] || "";
      if (!/^\s*[-*]\s*\[.\]\s+/.test(line)) return false;
      if (task.caldavHref && line.includes(`%%caldav:${task.caldavHref}%%`)) return true;
      const parsed = CORE.parseTaskLine(line, { path: task.path || "", line: idx, basename: "" }, "");
      return Boolean(parsed && norm(parsed.text) === targetTitle);
    };
    if (matchesLine(task.line)) return task.line;
    if (task.caldavHref) {
      const byHref = lines.findIndex((l) => l && l.includes(`%%caldav:${task.caldavHref}%%`));
      if (byHref >= 0) return byHref;
    }
    for (let i = 0; i < lines.length; i++) {
      if (!/^\s*[-*]\s*\[ \]\s+/.test(lines[i] || "")) continue;
      const parsed = CORE.parseTaskLine(lines[i], { path: task.path || "", line: i, basename: "" }, "");
      if (!parsed || norm(parsed.text) !== targetTitle) continue;
      if (task.listName && parsed.listName && parsed.listName.toLowerCase() !== task.listName.toLowerCase()) continue;
      if (task.due && parsed.due && parsed.due !== task.due) continue;
      return i;
    }
    for (let i = 0; i < lines.length; i++) {
      if (matchesLine(i)) return i;
    }
    return -1;
  }

  async restoreLineSnapshot(file, snapshotPairs) {
    if (!file || !Array.isArray(snapshotPairs) || snapshotPairs.length === 0) return;
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      for (const [origIdx, origLine, writtenLine] of snapshotPairs) {
        if (origIdx >= 0 && origIdx < lines.length && lines[origIdx] === writtenLine) {
          lines[origIdx] = origLine;
        } else {
          const shifted = lines.indexOf(writtenLine);
          if (shifted >= 0) lines[shifted] = origLine;
        }
      }
      return lines.join("\n");
    });
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  insertPlanifyTaskLine(data, listName, line) {
    if (listName) {
      const lines = data.split("\n");
      const targetLower = listName.toLowerCase();
      for (let i = 0; i < lines.length; i++) {
        const hm = lines[i].match(/^##\s+(.+?)(?:\s*\(\d+\))?\s*$/);
        if (hm && hm[1].trim().toLowerCase() === targetLower) {
          let ins = i + 1;
          while (ins < lines.length && !/^##\s+/.test(lines[ins])) ins++;
          while (ins > i + 1 && !lines[ins - 1].trim()) ins--;
          lines.splice(ins, 0, line);
          return lines.join("\n").replace(/\n*$/, "\n");
        }
      }
    }
    const sep = data.endsWith("\n") || data.length === 0 ? "" : "\n";
    return `${data}${sep}${line}\n`;
  }

  async rescheduleTaskTimeBlock(task, targetDate, startTime, endTime) {
    if (!task?.file) return;
    this.plugin.recordSelfWrite(task.file.path);
    this._dirtyPaths.add(task.file.path);
    const snapshot = [];
    await this.app.vault.process(task.file, (data) => {
      const lines = data.split("\n");
      const targets = this.findShadowMirrorLines(lines, task);
      for (const idx of targets) {
        const orig = lines[idx] || "";
        const next = CORE.updateTaskLine(orig, {
          due: targetDate,
          startTime,
          endTime,
        });
        lines[idx] = next;
        snapshot.push([idx, orig, next]);
      }
      return lines.join("\n");
    });
    if (snapshot.length === 0) return;
    const pulseKey = this.makeTaskPulseKey(task, { due: targetDate, startTime });
    const tf = this.plugin.settings.timeFormat || "12h";
    const timeLabel = CORE.formatTimeRangeDisplay(startTime, endTime || "", tf);
    this.plugin.playSound?.("click");
    this.showUndoToast(`Time-blocked ${timeLabel} · ${task.text.slice(0, 26)}`, async () => {
      await this.restoreLineSnapshot(task.file, snapshot);
    });
    await this.plugin.dispatchMutation({ paths: [task.file.path], originView: this, pulseKey });
  }

  openTaskInspector(task) {
    new AtelierTaskModal(this.app, this, task).open();
  }

  findShadowMirrorLines(lines, task) {
    const primaryIdx = this.resolveTaskLineIndex(lines, task);
    if (primaryIdx < 0) return [];
    const matched = [primaryIdx];
    if (!task.isPlanify || !task.path.includes("Planify-Tasks")) return matched;
    const norm = (s) => CORE.unescapeIcsText(s || "").toLowerCase().replace(/\s+/g, " ").trim();
    const targetTitle = norm(task.text);
    const targetKey = `${targetTitle}|${task.due || ""}`;
    for (let i = 0; i < lines.length; i++) {
      if (i === primaryIdx) continue;
      const line = lines[i] || "";
      if (!/^\s*[-*]\s*\[ \]\s+/.test(line)) continue;
      const lm = line.match(/\[list::\s*([^\]]+)\]/i);
      const ln = lm ? lm[1].trim() : "";
      const lineIsGeneric = CORE.isGenericTaskList(ln);
      if (!lineIsGeneric && ln.toLowerCase() !== (task.listName || "").toLowerCase()) continue;
      const parsed = CORE.parseTaskLine(line, { path: task.path, line: i, basename: "Planify-Tasks" }, "");
      if (!parsed) continue;
      const sameTitle = norm(parsed.text) === targetTitle;
      const exactMatch = `${norm(parsed.text)}|${parsed.due || ""}` === targetKey;
      if (exactMatch || (sameTitle && (lineIsGeneric || CORE.isGenericTaskList(task.listName)))) {
        matched.push(i);
      }
    }
    return matched;
  }

  async updateTaskDetails(task, updates) {
    if (!task?.file) return;
    this.plugin.recordSelfWrite(task.file.path);
    this._dirtyPaths.add(task.file.path);
    if (updates && updates.text) {
      this._justAddedTexts.add(String(updates.text).trim().toLowerCase());
    }
    const snapshot = [];
    await this.app.vault.process(task.file, (data) => {
      const lines = data.split("\n");
      const targets = this.findShadowMirrorLines(lines, task);
      for (const idx of targets) {
        const orig = lines[idx] || "";
        const next = CORE.updateTaskLine(orig, updates);
        lines[idx] = next;
        snapshot.push([idx, orig, next]);
      }
      return lines.join("\n");
    });
    if (snapshot.length === 0) return;
    const pulseKey = this.makeTaskPulseKey(task, updates);
    const lbl = (updates?.text || task.text || "Task").slice(0, 30);
    this.showUndoToast(`Updated · ${lbl}`, async () => {
      await this.restoreLineSnapshot(task.file, snapshot);
    });
    await this.plugin.dispatchMutation({ paths: [task.file.path], originView: this, pulseKey });
  }

  _joinVaultPath(basePath, ...segs) {
    if (typeof joinVaultFsPath === "function") return joinVaultFsPath(basePath, ...segs);
    const path = require("path");
    return path.join(String(basePath || ""), ...segs);
  }

  


  async _runLocalPython(scriptPath, scriptArgs = [], timeout = 25000) {
    if (IS_PUBLIC_RELEASE) {
      throw new Error("Local desktop Python execution is disabled in public release builds.");
    }
    

    throw new Error("Local desktop Python execution is disabled in public release builds.");
  }

  async _syncDirectoryWithHomelab(direction, target, localSyncedDir, opts = {}) {
    if (IS_PUBLIC_RELEASE) {
      throw new Error("Remote directory sync is disabled in public release builds.");
    }
    

    throw new Error("Remote directory sync is disabled in public release builds.");
  }

  async _fetchFileFromHomelab(target, remoteRelPath, localDestPath, timeout = 25000) {
    if (IS_PUBLIC_RELEASE) {
      throw new Error("Remote file fetch is disabled in public release builds.");
    }
    

    throw new Error("Remote file fetch is disabled in public release builds.");
  }

  async controlPihole(action) {
    const rawAct = String(action || "pause:300").trim().toLowerCase();
    const wantEnable = rawAct === "enable" || rawAct === "resume" || rawAct === "on";
    let timerSec = 300;
    if (rawAct.startsWith("pause:")) {
      const parsedSec = Number(rawAct.split(":")[1]);
      if (Number.isFinite(parsedSec) && parsedSec > 0) timerSec = parsedSec;
    }

    // Prefer direct CORS-free HTTP Pi-hole connector (works on Desktop, Mobile & Public Hub Release)
    const connectors = Array.isArray(this.plugin?.settings?.homelabConnectors)
      ? this.plugin.settings.homelabConnectors
      : [];
    const directPi = connectors.find(
      (c) => c && c.enabled !== false && String(c.type || "").toLowerCase() === "pihole" && c.url
    );
    if (directPi && typeof this.plugin.controlConnectorDns === "function") {
      new Notice(wantEnable ? "Enabling Pi-hole blocking..." : `Pausing Pi-hole for ${Math.max(1, Math.round(timerSec / 60))}m...`);
      const res = await this.plugin.controlConnectorDns(directPi, wantEnable ? "enable" : "pause", timerSec);
      if (res?.ok) {
        new Notice(wantEnable ? "Pi-hole blocking active." : `Pi-hole paused for ${Math.max(1, Math.round(timerSec / 60))}m.`);
        await this.plugin.dispatchMutation({ force: true, originView: this });
        return;
      }
      if (IS_PUBLIC_RELEASE) {
        new Notice(`Pi-hole control failed: ${res?.error || "Unreachable"}`);
        return;
      }
    }

    if (IS_PUBLIC_RELEASE) {
      new Notice("Configure a Pi-hole connector in Homelab to control DNS blocking.");
      return;
    }
    

  }

  showUndoToast(label, onUndo, opts = {}) {
    if (this._undoTimer) clearTimeout(this._undoTimer);
    if (this._undoTickTimer) clearInterval(this._undoTickTimer);
    this._undoTickTimer = null;
    if (this._undoToastEl) this._undoToastEl.remove();
    const durationMs = Number(opts.durationMs) > 0 ? Number(opts.durationMs) : 4500;
    const btnText = String(opts.actionLabel || "Undo");
    const toast = document.body.createDiv({
      cls: `at-undo-toast${opts.countdown ? " is-countdown" : ""}`,
      attr: { role: "status", "aria-live": "polite" },
    });
    if (typeof this.plugin?.applyAtelierAppearance === "function") {
      this.plugin.applyAtelierAppearance(toast);
    }
    if (opts.icon && typeof mountAtIcon === "function") {
      mountAtIcon(toast, opts.icon, { size: 13, accent: true });
    }
    const labelEl = toast.createSpan({ cls: "at-undo-toast-lbl", text: label });
    const closeToast = () => {
      if (this._undoTimer) clearTimeout(this._undoTimer);
      if (this._undoTickTimer) clearInterval(this._undoTickTimer);
      this._undoTimer = null;
      this._undoTickTimer = null;
      toast.remove();
      if (this._undoToastEl === toast) this._undoToastEl = null;
    };
    if (typeof opts.onSecondary === "function" && opts.secondaryLabel) {
      const secB = toast.createEl("button", {
        cls: "at-undo-sec-btn",
        text: String(opts.secondaryLabel),
        attr: { type: "button" },
      });
      secB.addEventListener("click", async () => {
        closeToast();
        await opts.onSecondary();
      });
    }
    const btn = toast.createEl("button", {
      cls: "at-undo-btn",
      text: btnText,
      attr: { type: "button" },
    });
    btn.addEventListener("click", async () => {
      closeToast();
      this.plugin.playSound?.("undo");
      if (typeof onUndo === "function") await onUndo();
    });
    if (opts.countdown) {
      const bar = toast.createDiv({ cls: "at-undo-countdown-bar" });
      bar.style.setProperty("--at-cd-ms", `${durationMs}ms`);
      const expiresAt = Date.now() + durationMs;
      if (typeof opts.formatCountdown === "function") {
        const updateLbl = () => {
          const secsLeft = Math.max(1, Math.ceil((expiresAt - Date.now()) / 1000));
          labelEl.textContent = opts.formatCountdown(secsLeft);
        };
        updateLbl();
        this._undoTickTimer = setInterval(() => {
          if (!toast.isConnected) {
            clearInterval(this._undoTickTimer);
            this._undoTickTimer = null;
            return;
          }
          updateLbl();
        }, 250);
      }
    }
    this._undoToastEl = toast;
    this._undoTimer = setTimeout(() => {
      if (this._undoTickTimer) {
        clearInterval(this._undoTickTimer);
        this._undoTickTimer = null;
      }
      toast.addClass("leaving");
      setTimeout(() => {
        toast.remove();
        if (this._undoToastEl === toast) this._undoToastEl = null;
      }, 220);
    }, durationMs);
    return { toast, close: closeToast, labelEl };
  }

  async toggleTask(task, rowEl = null) {
    if (!task?.file) return;
    const lockKey = `${task.path}:${task.line}:${task.text}`;
    if (this._togglingKeys.has(lockKey)) return;
    this._togglingKeys.add(lockKey);
    try {
      const today = window.moment().format("YYYY-MM-DD");
      this.plugin.playSound?.("complete");
      if (rowEl) {
        rowEl.addClass("at-completing");
        await new Promise((r) => setTimeout(r, 140));
      }
      const snapshot = [];
      let spawnedLine = "";
      let nextDueStr = "";
      this.plugin.recordSelfWrite(task.file.path);
      this._dirtyPaths.add(task.file.path);
      await this.app.vault.process(task.file, (data) => {
        const lines = data.split("\n");
        const toggledLines = this.findShadowMirrorLines(lines, task);
        const primaryIdx = toggledLines[0];
        let insertAfterIdx = primaryIdx;
        let completingParent = false;
        if (primaryIdx >= 0) {
          const blk = CORE.extractTaskBlock(lines, primaryIdx);
          if (blk && blk.end > primaryIdx) insertAfterIdx = blk.end - 1;
          completingParent = /^\s*[-*]\s*\[ \]/.test(lines[primaryIdx] || "");
        }
        for (const idx of toggledLines) {
          const orig = lines[idx] || "";
          if (idx === primaryIdx && /^\s*[-*]\s*\[ \]/.test(orig) && typeof CORE.completeRecurringTaskLine === "function") {
            const recRes = CORE.completeRecurringTaskLine(orig, today);
            const next = recRes.completedLine || CORE.toggleTaskLine(orig, today);
            lines[idx] = next;
            snapshot.push([idx, orig, next]);
            if (recRes.nextLine && recRes.nextDue) {
              spawnedLine = recRes.nextLine;
              nextDueStr = recRes.nextDue;
            }
          } else {
            const next = CORE.toggleTaskLine(orig, today);
            lines[idx] = next;
            snapshot.push([idx, orig, next]);
          }
        }
        // Completing a parent task completes every still-open nested checklist item too.
        // Keep completed children as-is when reopening the parent, and include child
        // changes in the same snapshot so Undo restores the entire task block.
        if (completingParent && primaryIdx >= 0) {
          const parentIndent = ((lines[primaryIdx] || "").match(/^(\s*)/) || ["", ""])[1]
            .replace(/\t/g, "  ").length;
          const blk = CORE.extractTaskBlock(lines, primaryIdx);
          for (let childIdx = primaryIdx + 1; childIdx < blk.end; childIdx++) {
            const child = lines[childIdx] || "";
            const childMatch = child.match(/^(\s*)([-*]\s*)\[ \](\s+.*)$/);
            if (!childMatch || childMatch[1].replace(/\t/g, "  ").length <= parentIndent) continue;
            const next = `${childMatch[1]}${childMatch[2]}[x]${childMatch[3]} [completion::${today}]`;
            lines[childIdx] = next;
            snapshot.push([childIdx, child, next]);
          }
        }
        if (spawnedLine && insertAfterIdx >= 0) {
          lines.splice(insertAfterIdx + 1, 0, spawnedLine);
        }
        return lines.join("\n");
      });
      if (snapshot.length === 0) return;
      const toastMsg = nextDueStr
        ? `Completed · Next due ${nextDueStr}`
        : `Completed · ${task.text.slice(0, 38)}`;
      this.showUndoToast(toastMsg, async () => {
        if (spawnedLine) {
          this.plugin.recordSelfWrite(task.file.path);
          this._dirtyPaths.add(task.file.path);
          await this.app.vault.process(task.file, (data) => {
            const lines = data.split("\n");
            const sIdx = lines.indexOf(spawnedLine);
            if (sIdx >= 0) lines.splice(sIdx, 1);
            for (const [origIdx, origLine, writtenLine] of snapshot) {
              if (origIdx >= 0 && origIdx < lines.length && lines[origIdx] === writtenLine) {
                lines[origIdx] = origLine;
              } else {
                const shifted = lines.indexOf(writtenLine);
                if (shifted >= 0) lines[shifted] = origLine;
              }
            }
            return lines.join("\n");
          });
          await this.plugin.dispatchMutation({ paths: [task.file.path], originView: this });
        } else {
          await this.restoreLineSnapshot(task.file, snapshot);
        }
      });
      await this.plugin.dispatchMutation({ paths: [task.file.path], originView: this });
    } finally {
      this._togglingKeys.delete(lockKey);
    }
  }

  async rolloverOverdueTasks(overdueTasks, todayStr) {
    const list = (Array.isArray(overdueTasks) ? overdueTasks : []).filter((t) => t && t.file && !t.isEmail && t.due && t.due < todayStr);
    if (list.length === 0) return;
    const byPath = new Map();
    for (const t of list) {
      if (!byPath.has(t.file.path)) byPath.set(t.file.path, { file: t.file, tasks: [] });
      byPath.get(t.file.path).tasks.push(t);
    }
    const allSnapshots = [];
    const touchedPaths = [];
    let movedCount = 0;

    for (const [fPath, bucket] of byPath.entries()) {
      this.plugin.recordSelfWrite(fPath);
      this._dirtyPaths.add(fPath);
      const fileSnap = [];
      const seenIdx = new Set();
      await this.app.vault.process(bucket.file, (data) => {
        const lines = data.split("\n");
        for (const t of bucket.tasks) {
          const targets = this.findShadowMirrorLines(lines, t);
          let counted = false;
          for (const idx of targets) {
            if (seenIdx.has(idx)) continue;
            seenIdx.add(idx);
            const orig = lines[idx] || "";
            const next = CORE.rewriteTaskDueDate(orig, todayStr);
            if (next !== orig) {
              lines[idx] = next;
              fileSnap.push([idx, orig, next]);
              if (!counted) {
                movedCount++;
                counted = true;
              }
            }
          }
        }
        return lines.join("\n");
      });
      if (fileSnap.length > 0) {
        allSnapshots.push([bucket.file, fileSnap]);
        touchedPaths.push(fPath);
      }
    }

    if (allSnapshots.length === 0) return;
    this.showUndoToast(`Rolled over ${movedCount} task${movedCount === 1 ? "" : "s"} → Today`, async () => {
      const undoPaths = [];
      for (const [f, snap] of allSnapshots) {
        this.plugin.recordSelfWrite(f.path);
        this._dirtyPaths.add(f.path);
        await this.app.vault.process(f, (data) => {
          const lines = data.split("\n");
          for (const [origIdx, origLine, writtenLine] of snap) {
            if (origIdx >= 0 && origIdx < lines.length && lines[origIdx] === writtenLine) {
              lines[origIdx] = origLine;
            } else {
              const shifted = lines.indexOf(writtenLine);
              if (shifted >= 0) lines[shifted] = origLine;
            }
          }
          return lines.join("\n");
        });
        undoPaths.push(f.path);
      }
      await this.plugin.dispatchMutation({ paths: undoPaths, originView: this });
    });
    await this.plugin.dispatchMutation({ paths: touchedPaths, originView: this });
  }

  async deferTasksToDate(tasks, targetDate, label = targetDate) {
    const list = (Array.isArray(tasks) ? tasks : []).filter((t) => t && t.file && !t.isEmail);
    if (list.length === 0 || !targetDate) return;
    const byPath = new Map();
    for (const t of list) {
      if (!byPath.has(t.file.path)) byPath.set(t.file.path, { file: t.file, tasks: [] });
      byPath.get(t.file.path).tasks.push(t);
    }
    const allSnapshots = [];
    const touchedPaths = [];
    let movedCount = 0;

    for (const [fPath, bucket] of byPath.entries()) {
      this.plugin.recordSelfWrite(fPath);
      this._dirtyPaths.add(fPath);
      const fileSnap = [];
      const seenIdx = new Set();
      await this.app.vault.process(bucket.file, (data) => {
        const lines = data.split("\n");
        for (const t of bucket.tasks) {
          const targets = this.findShadowMirrorLines(lines, t);
          let counted = false;
          for (const idx of targets) {
            if (seenIdx.has(idx)) continue;
            seenIdx.add(idx);
            const orig = lines[idx] || "";
            const next = CORE.rewriteTaskDueDate(orig, targetDate);
            if (next !== orig) {
              lines[idx] = next;
              fileSnap.push([idx, orig, next]);
              if (!counted) {
                movedCount++;
                counted = true;
              }
            }
          }
        }
        return lines.join("\n");
      });
      if (fileSnap.length > 0) {
        allSnapshots.push([bucket.file, fileSnap]);
        touchedPaths.push(fPath);
      }
    }

    if (allSnapshots.length === 0) return;
    this.showUndoToast(`Moved ${movedCount} task${movedCount === 1 ? "" : "s"} → ${label}`, async () => {
      const undoPaths = [];
      for (const [f, snap] of allSnapshots) {
        this.plugin.recordSelfWrite(f.path);
        this._dirtyPaths.add(f.path);
        await this.app.vault.process(f, (data) => {
          const lines = data.split("\n");
          for (const [origIdx, origLine, writtenLine] of snap) {
            if (origIdx >= 0 && origIdx < lines.length && lines[origIdx] === writtenLine) {
              lines[origIdx] = origLine;
            } else {
              const shifted = lines.indexOf(writtenLine);
              if (shifted >= 0) lines[shifted] = origLine;
            }
          }
          return lines.join("\n");
        });
        undoPaths.push(f.path);
      }
      await this.plugin.dispatchMutation({ paths: undoPaths, originView: this });
    });
    await this.plugin.dispatchMutation({ paths: touchedPaths, originView: this });
  }

  async addTaskToProjectNote(projectPath, rawText, details = {}) {
    const today = window.moment().format("YYYY-MM-DD");
    const parsed = details.parsed || CORE.parseQuickAddTask(rawText, today);
    const text = parsed.text;
    if (!text) throw new Error("Missing task title");
    const file = this.app.vault.getAbstractFileByPath(projectPath);
    if (!file) throw new Error("Project note not found: " + projectPath);
    const block = CORE.buildNativeTaskBlock({
      text, due: parsed.due, created: today, priority: parsed.priority, repeat: parsed.repeat,
      startTime: parsed.startTime, endTime: parsed.endTime,
      tags: [...(parsed.tags || []), ...(details.tags || [])], note: details.note,
    });
    if (!block) throw new Error("Missing task title");
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    this._justAddedTexts.add(text.toLowerCase());
    await this.app.vault.process(file, (data) => {
      const sep = data.endsWith("\n") || !data ? "" : "\n";
      return `${data}${sep}${block}\n`;
    });
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  async rescheduleTaskToDate(task, targetDate) {
    if (!task?.file) return;
    this.plugin.recordSelfWrite(task.file.path);
    this._dirtyPaths.add(task.file.path);
    const snapshot = [];
    await this.app.vault.process(task.file, (data) => {
      const lines = data.split("\n");
      const targets = this.findShadowMirrorLines(lines, task);
      for (const idx of targets) {
        const orig = lines[idx] || "";
        const next = CORE.rewriteTaskDueDate(orig, targetDate);
        lines[idx] = next;
        snapshot.push([idx, orig, next]);
      }
      return lines.join("\n");
    });
    if (snapshot.length === 0) return;
    const pulseKey = this.makeTaskPulseKey(task, { due: targetDate });
    this.showUndoToast(`Moved to ${targetDate} · ${task.text.slice(0, 30)}`, async () => {
      await this.restoreLineSnapshot(task.file, snapshot);
    });
    await this.plugin.dispatchMutation({ paths: [task.file.path], originView: this, pulseKey });
  }

  async moveTaskToList(task, targetListName) {
    const cleanTarget = String(targetListName || "").trim();
    const srcFile = task?.file || (task?.path ? this.app.vault.getAbstractFileByPath(task.path) : null);
    if (!srcFile || !cleanTarget || ((task.isPlanify || task.isNativeTask) && task.listName === cleanTarget)) return;

    const nativePaths = this._cachedData?.nativeListPaths || {};
    const nativeTargetPath =
      nativePaths[cleanTarget] ||
      Object.entries(nativePaths).find(([k]) => k.toLowerCase() === cleanTarget.toLowerCase())?.[1] ||
      "";
    const planPath = "3-resources/Integrations/Synced/Planify-Tasks.md";
    const isAlreadyInPlanify = srcFile.path.includes("Planify-Tasks");
    const useNativeTarget = Boolean(nativeTargetPath) || !isAlreadyInPlanify;

    if (useNativeTarget) {
      const nativeDir =
        String(this.plugin.settings.nativeTasksPath || "0-planning/Tasks")
          .trim()
          .replace(/^\/+|\/+$/g, "") || "0-planning/Tasks";
      const safeName =
        typeof CORE.sanitizeTaskListFileName === "function"
          ? CORE.sanitizeTaskListFileName(cleanTarget)
          : cleanTarget.replace(/[\\/:*?"<>|]/g, " ").trim() || "Inbox";
      const dstPath = nativeTargetPath || `${nativeDir}/${safeName}.md`;
      if (dstPath === srcFile.path) return;
      let dstFile = this.app.vault.getAbstractFileByPath(dstPath);
      const createdDst = !dstFile;
      if (!dstFile) {
        await this.app.vault.adapter.mkdir(nativeDir).catch(() => {});
        this.plugin.recordSelfWrite(dstPath);
        dstFile = await this.app.vault.create(
          dstPath,
          `---\ncssclasses:\n  - atelier-note\ntype: task-list\nlist: ${JSON.stringify(cleanTarget)}\n---\n\n# ${cleanTarget}\n\n`
        );
      }
      const srcPrev = await this.app.vault.read(srcFile);
      const dstPrev = await this.app.vault.read(dstFile);

      let extractedBlock = [];
      this.plugin.recordSelfWrite(srcFile.path);
      this._dirtyPaths.add(srcFile.path);
      await this.app.vault.process(srcFile, (data) => {
        const lines = data.split("\n");
        const mirrorIdxs = this.findShadowMirrorLines(lines, task);
        if (mirrorIdxs.length === 0) return data;
        const primaryBlk = CORE.extractTaskBlock(lines, mirrorIdxs[0]);
        extractedBlock = primaryBlk.blockLines.map((l, idx) =>
          idx === 0 ? CORE.stripSubtaskSyncNoise(l).replace(/^\s*/, "") : CORE.stripSubtaskSyncNoise(l)
        );
        const ranges = mirrorIdxs
          .map((idx) => CORE.extractTaskBlock(lines, idx))
          .filter((b) => b.start >= 0)
          .sort((a, b) => b.start - a.start);
        for (const r of ranges) lines.splice(r.start, r.blockLines.length);
        return lines.join("\n");
      });
      if (extractedBlock.length === 0) return;

      extractedBlock[0] = CORE.rewriteTaskList(extractedBlock[0], cleanTarget);
      this.plugin.recordSelfWrite(dstFile.path);
      this._dirtyPaths.add(dstFile.path);
      await this.app.vault.process(dstFile, (data) =>
        typeof CORE.insertTaskIntoNativeMarkdown === "function"
          ? CORE.insertTaskIntoNativeMarkdown(data, extractedBlock.join("\n"), "")
          : `${data.endsWith("\n") || !data ? "" : "\n"}${extractedBlock.join("\n")}\n`
      );

      this.showUndoToast(`Moved to ${cleanTarget}`, async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this.plugin.recordSelfWrite(dstFile.path);
        this._dirtyPaths.add(srcFile.path);
        this._dirtyPaths.add(dstFile.path);
        await this.app.vault.modify(srcFile, srcPrev);
        if (createdDst) {
          await this.app.vault.delete(dstFile).catch(() => this.app.vault.modify(dstFile, dstPrev));
        } else {
          await this.app.vault.modify(dstFile, dstPrev);
        }
        await this.plugin.dispatchMutation({ paths: [srcFile.path, dstFile.path], originView: this });
      });
      await this.plugin.dispatchMutation({ paths: [srcFile.path, dstFile.path], originView: this });
      return;
    }

    if (isAlreadyInPlanify) {
      const prevContent = await this.app.vault.read(srcFile);
      this.plugin.recordSelfWrite(srcFile.path);
      this._dirtyPaths.add(srcFile.path);
      let changed = false;
      await this.app.vault.process(srcFile, (data) => {
        const lines = data.split("\n");
        const targets = this.findShadowMirrorLines(lines, task);
        for (const idx of targets) {
          const orig = lines[idx] || "";
          const promoted = orig.replace(/^\s+/, "");
          let next = CORE.rewriteTaskList(promoted, cleanTarget);
          if (!/#planify\b/i.test(next)) next = `${next.trimEnd()} #planify`;
          lines[idx] = next;
          changed = true;
        }
        return lines.join("\n");
      });
      if (!changed) return;
      this.showUndoToast(`Moved to ${cleanTarget}`, async () => {
        this.plugin.recordSelfWrite(srcFile.path);
        this._dirtyPaths.add(srcFile.path);
        await this.app.vault.modify(srcFile, prevContent);
        await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      });
      await this.plugin.dispatchMutation({ paths: [srcFile.path], originView: this });
      return;
    }

    // Cross-file move from Daily Note or Vault Project -> Planify-Tasks.md under targetListName
    let planFile = this.app.vault.getAbstractFileByPath(planPath);
    if (!planFile) {
      await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
      planFile = await this.app.vault.create(planPath, `---\ncssclasses:\n  - atelier-note\nsynced_at: ""\nstatus: "Pending Push"\n---\n\n`);
    }
    const srcPrev = await this.app.vault.read(srcFile);
    const dstPrev = await this.app.vault.read(planFile);

    let extractedBlock = [];
    this.plugin.recordSelfWrite(srcFile.path);
    this._dirtyPaths.add(srcFile.path);
    await this.app.vault.process(srcFile, (data) => {
      const lines = data.split("\n");
      const srcIdx = this.resolveTaskLineIndex(lines, task);
      if (srcIdx < 0) return data;
      const blk = CORE.extractTaskBlock(lines, srcIdx);
      extractedBlock = blk.blockLines.slice();
      lines.splice(blk.start, blk.blockLines.length);
      return lines.join("\n");
    });
    if (extractedBlock.length === 0) return;

    let headLine = CORE.rewriteTaskList(extractedBlock[0].replace(/^\s+/, ""), cleanTarget);
    if (!/#planify\b/i.test(headLine)) headLine = `${headLine.trimEnd()} #planify`;
    extractedBlock[0] = headLine;

    this.plugin.recordSelfWrite(planFile.path);
    this._dirtyPaths.add(planFile.path);
    await this.app.vault.process(planFile, (data) => this.insertPlanifyTaskLine(data, cleanTarget, extractedBlock.join("\n")));

    this.showUndoToast(`Moved to ${cleanTarget}`, async () => {
      this.plugin.recordSelfWrite(srcFile.path);
      this.plugin.recordSelfWrite(planFile.path);
      this._dirtyPaths.add(srcFile.path);
      this._dirtyPaths.add(planFile.path);
      await this.app.vault.modify(srcFile, srcPrev);
      await this.app.vault.modify(planFile, dstPrev);
      await this.plugin.dispatchMutation({ paths: [srcFile.path, planFile.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [srcFile.path, planFile.path], originView: this });
  }

  async addPlanifyTask(rawText, dueDate = "", listName = "") {
    const today = window.moment().format("YYYY-MM-DD");
    const parsed = CORE.parseQuickTaskInput(rawText, today);
    const text = parsed.text;
    if (!text) return;
    const planPath = "3-resources/Integrations/Synced/Planify-Tasks.md";
    this.plugin.recordSelfWrite(planPath);
    let file = this.app.vault.getAbstractFileByPath(planPath);
    if (!file) {
      await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
      file = await this.app.vault.create(planPath, `---\nsynced_at: ""\nstatus: "Pending Push"\n---\n\n`);
    }
    this._dirtyPaths.add(planPath);
    this._justAddedTexts.add(text.toLowerCase());
    const finalDue = parsed.due || dueDate;
    const listTag = listName ? ` [list::${listName}]` : "";
    const priTag = parsed.priority ? ` [priority::${parsed.priority}]` : "";
    const dueTag = finalDue ? ` [due::${finalDue}]` : "";
    const timeTag = parsed.startTime ? (parsed.endTime ? ` [time::${parsed.startTime}-${parsed.endTime}]` : ` [time::${parsed.startTime}]`) : "";
    const repTag = parsed.repeat ? ` [repeat::${parsed.repeat}]` : "";
    const line = `- [ ] ${text}${listTag}${priTag}${dueTag}${timeTag}${repTag} #planify`;
    await this.app.vault.process(file, (data) => this.insertPlanifyTaskLine(data, listName, line));
    new Notice(listName ? `Added to ${listName}.` : "Added to Planify.");
    await this.plugin.dispatchMutation({ paths: [planPath], originView: this });
  }

  async advanceContentStage(item, nextStage) {
    const prevStage = item.status || "idea";
    if (prevStage === nextStage) return;
    const pulseKey = `script:${item.file.path}`;
    this.plugin.recordSelfWrite(item.file.path);
    await this.app.fileManager.processFrontMatter(item.file, (fm) => {
      fm.status = nextStage;
    });
    this.showUndoToast(`${normalizeTitle(item.name).slice(0, 26)} → ${nextStage.replace(/-/g, " ")}`, async () => {
      this.plugin.recordSelfWrite(item.file.path);
      await this.app.fileManager.processFrontMatter(item.file, (fm) => {
        fm.status = prevStage;
      });
      await this.plugin.dispatchMutation({
        paths: [item.file.path],
        originView: this,
        pulseKey,
        fmPatches: { [item.file.path]: { status: prevStage } },
      });
    });
    await this.plugin.dispatchMutation({
      paths: [item.file.path],
      originView: this,
      pulseKey,
      fmPatches: { [item.file.path]: { status: nextStage } },
    });
  }

  openScriptInspector(item) {
    if (!item) return;
    new AtelierScriptModal(this.app, this, item, this._cachedData?.canvases || []).open();
  }

  openTeleprompterModal(item, initialMode = "teleprompter") {
    if (!item) return;
    new AtelierTeleprompterModal(this.app, this, item, initialMode).open();
  }

  async handleReviewAction(hl, action) {
    if (!hl) return;
    const key = hl.id || `${hl.slug || ""}:${String(hl.text || "").slice(0, 32)}`;
    const todayStr = window.moment().format("YYYY-MM-DD");
    const patch = { lastReviewed: todayStr };
    if (action === "mastered") {
      patch.mastered = true;
    } else if (action === "snooze") {
      patch.snoozedUntil = window.moment().add(30, "days").format("YYYY-MM-DD");
    }
    await this.plugin.updateHighlightReviewState(key, patch, this);
    if (action === "mastered") new Notice("Highlight marked mastered.");
    else if (action === "snooze") new Notice("Snoozed for 30 days.");
  }

  openScriptReorgModal() {
    new AtelierScriptReorgModal(
      this.app,
      this,
      this._cachedData?.contentItems || [],
      this._cachedData?.canvases || []
    ).open();
  }

  async updateScriptMetadata(item, updates = {}) {
    if (!item?.file) return;
    const file = item.file;
    const oldPath = file.path;
    let prevFm = null;
    const prevPinned = Boolean(
      item.pinned || (this.plugin.settings.pinnedContentPaths || []).includes(oldPath)
    );

    const fmPatch = {};
    if (updates.channel !== undefined) fmPatch.channel = updates.channel;
    if (updates.format !== undefined) fmPatch.format = updates.format;
    if (updates.status !== undefined) fmPatch.status = updates.status;
    if (updates.due !== undefined) fmPatch.due = updates.due || "";
    if (updates.series !== undefined) fmPatch.series = updates.series || "";
    if (updates.storyboard !== undefined) fmPatch.storyboard = updates.storyboard || "";
    if (updates.pinned !== undefined) fmPatch.pinned = Boolean(updates.pinned);

    this.plugin.recordSelfWrite(oldPath);
    await this.app.fileManager.processFrontMatter(file, (fm) => {
      prevFm = Object.assign({}, fm);
      for (const [k, v] of Object.entries(fmPatch)) {
        fm[k] = v;
      }
      if (fmPatch.format && fm.type) {
        const rawT = Array.isArray(fm.type) ? fm.type.join(",") : String(fm.type);
        if (rawT.toLowerCase().includes("longfom")) fm.type = ["longform"];
      }
    });

    let targetPath = oldPath;
    const targetFolder = updates.moveToFolder || item.folder;
    const cleanTitle = updates.newTitle ? updates.newTitle.replace(/[\\/:*?"<>|]/g, "").trim() : item.name;
    const desiredPath = `${targetFolder}/${cleanTitle}.md`;
    if (desiredPath !== oldPath) {
      if (targetFolder) await this.app.vault.adapter.mkdir(targetFolder).catch(() => {});
      if (!this.app.vault.getAbstractFileByPath(desiredPath)) {
        this.plugin.recordSelfWrite(oldPath);
        this.plugin.recordSelfWrite(desiredPath);
        await this.app.fileManager.renameFile(file, desiredPath);
        targetPath = desiredPath;
      } else {
        new Notice(`Target already exists: ${desiredPath}`);
      }
    }

    const pinChanged = updates.pinned !== undefined && Boolean(updates.pinned) !== prevPinned;
    const pathMoved = targetPath !== oldPath;
    if (pinChanged || (pathMoved && Array.isArray(this.plugin.settings.pinnedContentPaths) && this.plugin.settings.pinnedContentPaths.includes(oldPath))) {
      if (!Array.isArray(this.plugin.settings.pinnedContentPaths)) this.plugin.settings.pinnedContentPaths = [];
      const shouldPin = updates.pinned !== undefined ? Boolean(updates.pinned) : prevPinned;
      this.plugin.settings.pinnedContentPaths = this.plugin.settings.pinnedContentPaths.filter(
        (p) => p !== oldPath && p !== targetPath
      );
      if (shouldPin) this.plugin.settings.pinnedContentPaths.unshift(targetPath);
      await this.plugin.saveSettings();
    }

    const pulseKey = `script:${targetPath}`;
    this.showUndoToast(`Updated ${cleanTitle.slice(0, 28)}`, async () => {
      const liveFile = this.app.vault.getAbstractFileByPath(targetPath) || file;
      if (targetPath !== oldPath && liveFile && !this.app.vault.getAbstractFileByPath(oldPath)) {
        this.plugin.recordSelfWrite(targetPath);
        this.plugin.recordSelfWrite(oldPath);
        await this.app.fileManager.renameFile(liveFile, oldPath);
      }
      const restoredFile = this.app.vault.getAbstractFileByPath(oldPath) || liveFile;
      if (prevFm && restoredFile) {
        this.plugin.recordSelfWrite(restoredFile.path);
        await this.app.fileManager.processFrontMatter(restoredFile, (fm) => {
          for (const k of Object.keys(fm)) delete fm[k];
          for (const [k, v] of Object.entries(prevFm)) fm[k] = v;
        });
      }
      if (pinChanged || (pathMoved && prevPinned)) {
        this.plugin.settings.pinnedContentPaths = (this.plugin.settings.pinnedContentPaths || []).filter(
          (p) => p !== oldPath && p !== targetPath
        );
        if (prevPinned) this.plugin.settings.pinnedContentPaths.unshift(oldPath);
        await this.plugin.saveSettings();
      }
      await this.plugin.dispatchMutation({
        paths: [oldPath, targetPath],
        originView: this,
        pulseKey: `script:${oldPath}`,
        fmPatches: prevFm ? { [oldPath]: prevFm } : null,
      });
    });

    await this.plugin.dispatchMutation({
      paths: [oldPath, targetPath],
      originView: this,
      pulseKey,
      fmPatches: { [targetPath]: fmPatch },
    });
  }

  async linkScriptStoryboard(item, canvasPath) {
    if (!item?.file) return;
    const prevSb = item.storyboard || "";
    const cvName = canvasPath ? canvasPath.split("/").pop() : "";
    const nextSb = cvName ? `[[${cvName}]]` : "";
    const pulseKey = `script:${item.file.path}`;
    this.plugin.recordSelfWrite(item.file.path);
    await this.app.fileManager.processFrontMatter(item.file, (fm) => {
      fm.storyboard = nextSb;
    });
    this.showUndoToast(
      nextSb ? `Linked ${cvName.replace(/\.canvas$/i, "").slice(0, 26)}` : "Unlinked storyboard",
      async () => {
        this.plugin.recordSelfWrite(item.file.path);
        await this.app.fileManager.processFrontMatter(item.file, (fm) => {
          fm.storyboard = prevSb;
        });
        await this.plugin.dispatchMutation({
          paths: [item.file.path],
          originView: this,
          pulseKey,
          fmPatches: { [item.file.path]: { storyboard: prevSb } },
        });
      }
    );
    await this.plugin.dispatchMutation({
      paths: [item.file.path],
      originView: this,
      pulseKey,
      fmPatches: { [item.file.path]: { storyboard: nextSb } },
    });
  }

  async moveScriptToCanonical(item) {
    if (!item?.file) return;
    const targetFolder = item.isNonScriptDoc
      ? "1-projects/content/docs"
      : CORE.resolveCanonicalScriptFolder(item.channel, item.format, this.plugin.settings);
    const nextTitle = item.isUntitled && item.firstHeading ? item.firstHeading.slice(0, 72) : "";
    await this.updateScriptMetadata(item, {
      newTitle: nextTitle,
      channel: item.isNonScriptDoc ? undefined : item.channel,
      format: item.isNonScriptDoc ? undefined : item.format,
      status: item.isNonScriptDoc ? undefined : item.status,
      due: item.dueIsPlaceholder ? "" : undefined,
      moveToFolder: targetFolder,
    });
  }

  async createScriptFromCanvas(cv) {
    if (!cv) return;
    const today = window.moment().format("YYYY-MM-DD");
    const cleanName = cv.name.replace(/[\\/:*?"<>|]/g, "").trim() || "Untitled Script";
    const defaultCh = this.channelFilter !== "all" ? this.channelFilter : this._getDefaultChannelId();
    const folder = CORE.resolveCanonicalScriptFolder(defaultCh, "longform", this.plugin.settings);
    await this.app.vault.adapter.mkdir(folder).catch(() => {});
    const notePath = `${folder}/${cleanName}.md`;
    const sbLink = `[[${cv.name}.canvas]]`;
    let file = this.app.vault.getAbstractFileByPath(notePath);
    if (!file) {
      const content = [
        "---",
        `channel: ${defaultCh}`,
        "status: script",
        "format: longform",
        'due: ""',
        `storyboard: "${sbLink}"`,
        "pinned: false",
        `created: ${today}`,
        "---",
        "",
        `# ${cleanName}`,
        "",
        "## Hook / Concept",
        "",
      ].join("\n");
      this.plugin.recordSelfWrite(notePath);
      file = await this.app.vault.create(notePath, content);
      await this.plugin.dispatchMutation({
        paths: [notePath, cv.path],
        originView: this,
        pulseKey: `script:${notePath}`,
        fmPatches: { [notePath]: { channel: defaultCh, status: "script", format: "longform", storyboard: sbLink, created: today } },
      });
      new Notice(`Script created & linked: ${cleanName}`);
    }
    await this.openPath(notePath, true);
  }

  async addScheduledTask({ text, date, startTime = "", endTime = "", remind = "", target = "daily", listName = "", priority = "low" }) {
    const rawClean = (text || "").trim();
    if (!rawClean) return;
    const today = window.moment().format("YYYY-MM-DD");
    const tf = this.plugin.settings.timeFormat || "12h";
    const df = this.plugin.settings.dateFormat || "MMM D";
    const parsed = CORE.parseQuickTaskInput(rawClean, today);
    const clean = parsed.text || rawClean;
    const targetDate = date || parsed.due || today;
    const finalStart = startTime || parsed.startTime || "";
    const finalEnd = startTime ? endTime : parsed.endTime || "";
    const finalPri = priority !== "low" ? priority : parsed.priority || "low";
    const priTag = finalPri === "high" || finalPri === "medium" ? ` [priority::${finalPri}]` : "";
    const timeTag = finalStart ? (finalEnd ? ` [time::${finalStart}-${finalEnd}]` : ` [time::${finalStart}]`) : "";
    const remindTok =
      finalStart && typeof CORE.formatReminderToken === "function" ? CORE.formatReminderToken(remind) : "";
    const remindTag = remindTok ? ` [remind::${remindTok}]` : "";
    const repTag = parsed.repeat ? ` [repeat::${parsed.repeat}]` : "";
    const prettyDate = CORE.formatDateDisplay(targetDate, df, today);
    const prettyTime = finalStart ? CORE.formatTimeRangeDisplay(finalStart, finalEnd, tf) : "";
    this._justAddedTexts.add(clean.toLowerCase());

    let editedPath = "";
    if (target === "planify") {
      const planPath = "3-resources/Integrations/Synced/Planify-Tasks.md";
      editedPath = planPath;
      this.plugin.recordSelfWrite(planPath);
      let file = this.app.vault.getAbstractFileByPath(planPath);
      if (!file) {
        await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
        file = await this.app.vault.create(planPath, `---\nsynced_at: ""\nstatus: "Pending Push"\n---\n\n`);
      }
      this._dirtyPaths.add(planPath);
      const listTag = listName ? ` [list::${listName}]` : "";
      const line = `- [ ] ${clean}${listTag}${priTag} [due::${targetDate}]${timeTag}${remindTag}${repTag} #planify`;
      await this.app.vault.process(file, (data) => this.insertPlanifyTaskLine(data, listName, line));
      new Notice(`Scheduled in Planify (${prettyDate}${prettyTime ? " · " + prettyTime : ""})`);
    } else {
      const dailyDir = this._getDailyDir();
      const { file, path: dailyPath } = await this.plugin.ensureDailyNote(targetDate, {
        dailyDir,
        skipPlaceholderTask: true,
      });
      editedPath = dailyPath;
      this.plugin.recordSelfWrite(dailyPath);
      this._dirtyPaths.add(dailyPath);
      const line = `- [ ] ${clean}${priTag} [due::${targetDate}]${timeTag}${remindTag}${repTag} [created::${today}]`;
      await this.app.vault.process(file, (data) =>
        typeof CORE.insertTaskIntoDailyMarkdown === "function"
          ? CORE.insertTaskIntoDailyMarkdown(data, line)
          : `${data}${data.endsWith("\n") || data.length === 0 ? "" : "\n"}${line}\n`
      );
      new Notice(`Scheduled for ${prettyDate}${prettyTime ? " at " + prettyTime : ""}`);
    }
    const pulseKey = `${editedPath}|${clean.toLowerCase()}|${targetDate}|${finalStart}`;
    await this.plugin.dispatchMutation({ paths: [editedPath], originView: this, pulseKey });
  }

  async createStoryboardCanvas(title, scriptItem = null) {
    const clean = (title || "New Storyboard").replace(/[\\/:*?"<>|]/g, "").trim();
    const folder = "1-projects/content/STORYBOARD";
    await this.app.vault.adapter.mkdir(folder).catch(() => {});
    const cPath = `${folder}/${clean}.canvas`;
    let file = this.app.vault.getAbstractFileByPath(cPath);
    if (!file) {
      const nodes = [
        { id: "hook-1", type: "text", text: `# ${clean}\n\n## Hook / Opening Shot`, x: -320, y: -120, width: 320, height: 160, color: "2" },
        { id: "scene-1", type: "text", text: "## Scene 1\nCamera angle · Motion · Beat", x: 80, y: -120, width: 320, height: 160 },
        { id: "scene-2", type: "text", text: "## Scene 2\nB-Roll · Transition · Audio", x: 480, y: -120, width: 320, height: 160 },
      ];
      if (scriptItem?.path) {
        nodes.push({ id: "script-ref", type: "file", file: scriptItem.path, x: -320, y: 80, width: 320, height: 220 });
      }
      const starter = {
        nodes,
        edges: [
          { id: "e1", fromNode: "hook-1", fromSide: "right", toNode: "scene-1", toSide: "left" },
          { id: "e2", fromNode: "scene-1", fromSide: "right", toNode: "scene-2", toSide: "left" },
        ],
      };
      this.plugin.recordSelfWrite(cPath);
      file = await this.app.vault.create(cPath, JSON.stringify(starter, null, 2));
    }
    const sbLink = `[[${clean}.canvas]]`;
    const touched = [cPath];
    let fmPatches = null;
    if (scriptItem?.file) {
      this.plugin.recordSelfWrite(scriptItem.file.path);
      await this.app.fileManager.processFrontMatter(scriptItem.file, (fm) => {
        fm.storyboard = sbLink;
      });
      touched.push(scriptItem.file.path);
      fmPatches = { [scriptItem.file.path]: { storyboard: sbLink } };
    }
    await this.plugin.dispatchMutation({
      paths: touched,
      originView: this,
      pulseKey: scriptItem?.file ? `script:${scriptItem.file.path}` : "",
      fmPatches,
    });
    await this.openPath(cPath, true);
  }

  openScheduleModal(opts) {
    new AtelierScheduleModal(this.app, this, opts).open();
  }

  openObsiBrainMigratorModal() {
    new AtelierObsiBrainMigratorModal(this.app, this).open();
  }

  openBookUploadModal() {
    const cats = (this._cachedData?.booksCatalog?.categories || []).map((c) => c.name).filter(Boolean);
    new AtelierBookUploadModal(this.app, this, cats).open();
  }

  async uncheckCompletedTask(item) {
    if (!item) return;
    const file = item.file || this.app.vault.getAbstractFileByPath(item.path);
    if (!file) return;
    const prevContent = await this.app.vault.read(file);
    this.plugin.recordSelfWrite(file.path);
    this._dirtyPaths.add(file.path);
    let restored = false;
    await this.app.vault.process(file, (data) => {
      const lines = data.split("\n");
      let idx = -1;
      if (item.line >= 0 && item.line < lines.length && lines[item.line] === item.rawLine) {
        idx = item.line;
      } else if (item.rawLine) {
        idx = lines.indexOf(item.rawLine);
      }
      if (idx < 0) {
        const needle = String(item.text || "").toLowerCase().trim();
        idx = lines.findIndex((l) => /^\s*[-*]\s*\[[xX]\]\s+/.test(l) && l.toLowerCase().includes(needle));
      }
      if (idx < 0) return data;
      lines[idx] = lines[idx]
        .replace(/^(\s*[-*]\s*)\[[xX]\]/, "$1[ ]")
        .replace(/\s*\[completion::\d{4}-\d{2}-\d{2}\]/gi, "")
        .replace(/\s*✅\s*\d{4}-\d{2}-\d{2}/g, "")
        .replace(/\s{2,}/g, " ")
        .trimEnd();
      restored = true;
      return lines.join("\n");
    });
    if (!restored) return;
    this.showUndoToast(`Restored · ${(item.text || "Task").slice(0, 28)}`, async () => {
      this.plugin.recordSelfWrite(file.path);
      this._dirtyPaths.add(file.path);
      await this.app.vault.modify(file, prevContent);
      await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
    });
    await this.plugin.dispatchMutation({ paths: [file.path], originView: this });
  }

  async batchMutateTasks(tasks, action, dateStr = "") {
    const list = (Array.isArray(tasks) ? tasks : []).filter((t) => t && t.file && !t.isEmail);
    if (list.length === 0) return;
    const todayStr = window.moment().format("YYYY-MM-DD");
    const tomorrowStr = window.moment(todayStr).add(1, "days").format("YYYY-MM-DD");
    this._selectedTaskKeys.clear();
    this.taskSelectMode = false;

    if (action === "schedule" && dateStr) {
      const lbl = dateStr === todayStr ? "Today" : dateStr === tomorrowStr ? "Tomorrow" : dateStr;
      await this.deferTasksToDate(list, dateStr, lbl);
      return;
    }

    const byPath = new Map();
    for (const t of list) {
      if (!byPath.has(t.file.path)) byPath.set(t.file.path, { file: t.file, tasks: [] });
      byPath.get(t.file.path).tasks.push(t);
    }

    const backups = [];
    const touchedPaths = [];
    let count = 0;

    for (const [fPath, bucket] of byPath.entries()) {
      const prevContent = await this.app.vault.read(bucket.file);
      this.plugin.recordSelfWrite(fPath);
      this._dirtyPaths.add(fPath);
      let fileChanged = false;
      await this.app.vault.process(bucket.file, (data) => {
        const lines = data.split("\n");
        const seenIdx = new Set();
        const targetEntries = [];
        for (const t of bucket.tasks) {
          const idxs = this.findShadowMirrorLines(lines, t);
          let counted = false;
          for (const idx of idxs) {
            if (seenIdx.has(idx)) continue;
            seenIdx.add(idx);
            targetEntries.push({ idx, task: t, isPrimary: !counted });
            if (!counted) counted = true;
          }
        }
        targetEntries.sort((a, b) => b.idx - a.idx);
        for (const { idx, task, isPrimary } of targetEntries) {
          if (idx < 0 || idx >= lines.length) continue;
          if (action === "complete") {
            const orig = lines[idx];
            if (!/^\s*[-*]\s*\[ \]/.test(orig)) continue;
            let next = orig.replace(/^(\s*[-*]\s*)\[ \]/, "$1[x]");
            if (!/\[completion::\d{4}-\d{2}-\d{2}\]/i.test(next)) {
              next = `${next.trimEnd()} [completion::${todayStr}]`;
            }
            lines[idx] = next;
            if (task.recurrence) {
              const nextDue = CORE.nextRecurrenceDate(task.due || todayStr, task.recurrence);
              const spawned = nextDue ? CORE.spawnRecurringTaskLine(orig, nextDue) : "";
              if (spawned) lines.splice(idx + 1, 0, spawned);
            }
            fileChanged = true;
            if (isPrimary) count++;
          } else if (action === "delete") {
            const raw = lines[idx] || "";
            const m = raw.match(/^(\s*)/);
            const parentInd = (m ? m[1] : "").replace(/\t/g, "  ").length;
            lines.splice(idx, 1);
            let k = idx;
            while (k < lines.length) {
              const sm = lines[k].match(/^(\s*)[-*]\s*\[.\]\s+/);
              if (!sm) break;
              const ind = sm[1].replace(/\t/g, "  ").length;
              if (ind <= parentInd) break;
              lines[k] = CORE.promoteSubtaskLine(lines[k]);
              k++;
            }
            fileChanged = true;
            if (isPrimary) count++;
          }
        }
        return lines.join("\n");
      });
      if (fileChanged) {
        backups.push([bucket.file, prevContent]);
        touchedPaths.push(fPath);
      }
    }

    if (backups.length === 0) {
      this.render({ preserveScroll: true });
      return;
    }
    const verb = action === "complete" ? "Completed" : "Deleted";
    this.showUndoToast(`${verb} ${count} task${count === 1 ? "" : "s"}`, async () => {
      const undoPaths = [];
      for (const [f, prev] of backups) {
        this.plugin.recordSelfWrite(f.path);
        this._dirtyPaths.add(f.path);
        await this.app.vault.modify(f, prev);
        undoPaths.push(f.path);
      }
      await this.plugin.dispatchMutation({ paths: undoPaths, originView: this });
    });
    await this.plugin.dispatchMutation({ paths: touchedPaths, originView: this });
  }

  async addQuickMemo(rawText, tags = []) {
    const clean = String(rawText || "").trim();
    if (!clean) return;
    if (typeof this.createNativeMemo === "function") {
      const extraTags =
        typeof CORE.normalizeObsidianTags === "function"
          ? CORE.normalizeObsidianTags(tags, { lowercase: true })
              .filter((t) => t && !new RegExp(`#${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w/-])`, "i").test(clean))
              .map((t) => `#${t}`)
              .join(" ")
          : "";
      return this.createNativeMemo(extraTags ? `${clean} ${extraTags}` : clean);
    }
    const memoPath = "3-resources/Integrations/Synced/Memos-Stream.md";
    const stamp = window.moment ? window.moment().format("YYYY-MM-DD HH:mm") : new Date().toISOString().slice(0, 16).replace("T", " ");
    const entry = CORE.formatMemoMarkdownEntry(clean, tags, stamp);
    if (!entry) return;
    this.plugin.recordSelfWrite(memoPath);
    let file = this.app.vault.getAbstractFileByPath(memoPath);
    if (!file) {
      await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
      const initial = `---\ncssclasses:\n  - atelier-note\ntype: memos\nstatus: Local Stream\nsynced_at: "${stamp}"\n---\n\n# Memos Stream\n\n${entry}`;
      file = await this.app.vault.create(memoPath, initial);
    } else {
      await this.app.vault.process(file, (data) => {
        const h1 = data.match(/^#\s+[^\n]*\n+/m);
        if (h1 && h1.index !== undefined) {
          const pos = h1.index + h1[0].length;
          return `${data.slice(0, pos)}${entry}\n${data.slice(pos).replace(/^\n+/, "")}`;
        }
        const fm = data.match(/^---[\s\S]*?---\n*/);
        if (fm) {
          const pos = fm[0].length;
          return `${data.slice(0, pos)}\n# Memos Stream\n\n${entry}\n${data.slice(pos).replace(/^\n+/, "")}`;
        }
        return `${entry}\n${data}`;
      });
    }
    this._dirtyPaths.add(memoPath);
    this.plugin.playSound?.("create");
    new Notice("Jot saved ✓");
    await this.plugin.dispatchMutation({ paths: [memoPath], originView: this });
  }

  async addQuickTaskForDate(dateStr, rawText, details = {}) {
    const today = window.moment().format("YYYY-MM-DD");
    const tf = this.plugin.settings.timeFormat || "12h";
    const df = this.plugin.settings.dateFormat || "MMM D";
    const parsed = details.parsed || (
      typeof CORE.parseQuickAddTask === "function"
        ? CORE.parseQuickAddTask(rawText, today)
        : CORE.parseQuickTaskInput(rawText, today));
    const text = parsed.text;
    if (!text) return;
    const targetDate = parsed.due || dateStr || today;
    const dailyDir = this._getDailyDir();
    const { file, path: dailyPath } = await this.plugin.ensureDailyNote(targetDate, {
      dailyDir,
      skipPlaceholderTask: true,
    });
    this.plugin.recordSelfWrite(dailyPath);
    this._dirtyPaths.add(dailyPath);
    this._justAddedTexts.add(text.toLowerCase());
    const taskLine = CORE.buildNativeTaskBlock({
      text, due: targetDate, created: today, priority: parsed.priority, repeat: parsed.repeat,
      startTime: parsed.startTime, endTime: parsed.endTime,
      tags: [...(parsed.tags || []), ...(details.tags || [])], note: details.note,
    });
    await this.app.vault.process(file, (data) =>
      typeof CORE.insertTaskIntoDailyMarkdown === "function"
        ? CORE.insertTaskIntoDailyMarkdown(data, taskLine)
        : `${data}${data.endsWith("\n") || data.length === 0 ? "" : "\n"}${taskLine}\n`
    );
    const pulseKey = `${dailyPath}|${text.toLowerCase()}|${targetDate}|${parsed.startTime || ""}`;
    const prettyDate = CORE.formatDateDisplay(targetDate, df, today);
    const prettyTime = parsed.startTime ? CORE.formatTimeRangeDisplay(parsed.startTime, parsed.endTime || "", tf) : "";
    new Notice(`Scheduled for ${prettyDate}${prettyTime ? " at " + prettyTime : ""}`);
    await this.plugin.dispatchMutation({ paths: [dailyPath], originView: this, pulseKey });
  }

  async setBookShelf(book, nextShelf) {
    this.plugin.recordSelfWrite(book.file.path);
    await this.app.fileManager.processFrontMatter(book.file, (fm) => {
      fm.shelf = nextShelf;
    });
    new Notice(`${book.title.slice(0, 32)} → ${nextShelf}`);
    await this.plugin.dispatchMutation({
      paths: [book.file.path],
      originView: this,
      fmPatches: { [book.file.path]: { shelf: nextShelf } },
    });
  }

  async openUrlInObsidian(url) {
    try {
      const leaf = this.app.workspace.getLeaf("tab");
      await leaf.setViewState({ type: "webviewer", state: { url }, active: true });
    } catch (e) {
      window.open(url, "_blank");
    }
  }

  async pullFromHomelab() {
    if (IS_PUBLIC_RELEASE) {
      new Notice("Use Obsidian Sync or Syncthing to keep your vault synced across devices.");
      return;
    }
    

  }

  async runSyncNow() {
    if (IS_PUBLIC_RELEASE) {
      new Notice("Local shell sync is available in developer mode only.");
      return;
    }
    

  }

  makePieRing(parent, done, total, color = "var(--at-accent)", size = 14) {
    const pct = total > 0 ? Math.max(0, Math.min(1, done / total)) : 0;
    const r = 5.5;
    const c = 2 * Math.PI * r;
    const dash = (c * pct).toFixed(2);
    const wrap = parent.createSpan({ cls: "at-pie-ring", attr: { title: total > 0 ? `${done}/${total} complete` : "Active" } });
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    const bg = document.createElementNS(ns, "circle");
    bg.setAttribute("cx", "8");
    bg.setAttribute("cy", "8");
    bg.setAttribute("r", String(r));
    bg.setAttribute("fill", "none");
    bg.setAttribute("stroke", "rgba(244,238,228,0.18)");
    bg.setAttribute("stroke-width", "1.6");
    svg.appendChild(bg);
    if (pct > 0) {
      const fg = document.createElementNS(ns, "circle");
      fg.setAttribute("cx", "8");
      fg.setAttribute("cy", "8");
      fg.setAttribute("r", String(r));
      fg.setAttribute("fill", "none");
      fg.setAttribute("stroke", color);
      fg.setAttribute("stroke-width", "1.8");
      fg.setAttribute("stroke-dasharray", `${dash} ${c.toFixed(2)}`);
      fg.setAttribute("transform", "rotate(-90 8 8)");
      svg.appendChild(fg);
    }
    wrap.appendChild(svg);
    return wrap;
  }

  renderCapacityHairline(parent, cap) {
    if (!parent || !cap || cap.blockedMin <= 0) return null;
    const wrap = parent.createDiv({
      cls: `at-cap-wrap${cap.overBudget ? " over" : ""}`,
      attr: { title: `${cap.label} scheduled (${cap.pct}% of ${CORE.formatDuration(cap.capacityMin)} daily budget)` },
    });
    wrap.createSpan({ cls: "at-cap-label", text: cap.label });
    const track = wrap.createDiv({ cls: "at-cap-track" });
    const fill = track.createDiv({ cls: "at-cap-fill" });
    fill.style.width = `${Math.min(100, Math.max(4, cap.pct))}%`;
    return wrap;
  }

  _advanceHeroVisit(opts = {}) {
    this._heroPrevVisitPath = this._heroCurrentCoverPath || this._heroPrevVisitPath || "";
    this._heroVisitSeq = (this._heroVisitSeq || 0) + 1;
    this._heroManualOffset = 0;
    if (opts.rerender && this.contentEl?.isConnected) {
      this.render({ preserveScroll: true });
    }
  }

  _cycleHeroCoverManual() {
    const mode = String(this.plugin?.settings?.heroCoverMode || "single").trim().toLowerCase();
    this._heroPrevVisitPath = this._heroCurrentCoverPath || "";
    if (mode === "interval") {
      this._heroManualOffset = (this._heroManualOffset || 0) + 1;
    } else {
      this._heroVisitSeq = (this._heroVisitSeq || 0) + 1;
    }
    this.plugin.playSound?.("click");
    this.render({ preserveScroll: true });
  }

  async render(opts = {}) {
    const renderSeq = ++this._renderSeq;
    const root = this.contentEl;
    const sInit = this.plugin.settings;
    if (!this._isSpaceOn(this.activeTab)) {
      this.activeTab =
        typeof CORE.resolveLandingTab === "function"
          ? CORE.resolveLandingTab(sInit)
          : this._getOrderedStudioTabs()[0]?.[0] || "overview";
    }
    const prevTab = this._lastRenderedTab;
    const sameTab = prevTab === this.activeTab;
    const isHomeHeroTab = (tabId) => tabId === "overview" || String(tabId || "").startsWith("canvas-");
    if (prevTab && !sameTab && isHomeHeroTab(this.activeTab)) {
      this._heroPrevVisitPath = this._heroCurrentCoverPath || this._heroPrevVisitPath || "";
      this._heroVisitSeq = (this._heroVisitSeq || 0) + 1;
      this._heroManualOffset = 0;
    }
    const sameCalMode = this.activeTab !== "calendar" || this._lastRenderedCalMode === this.calMode;
    if (!sameTab || !sameCalMode) {
      this._viewMenuOpen = false;
      this._viewMenuPreserving = false;
      this._viewMenuSilentReopen = false;
      this._viewMenuRestoreFocus = "";
    }
    const prevScroll = opts.preserveScroll !== false && sameTab && sameCalMode ? root.scrollTop : 0;
    this._runCleanupFns();
    if (this._scrollFadeCtrl) {
      try {
        this._scrollFadeCtrl.destroy();
      } catch (_) {}
      this._scrollFadeCtrl = null;
    }
    if (this._viewportBlurCtrl) {
      try {
        this._viewportBlurCtrl.destroy();
      } catch (_) {}
      this._viewportBlurCtrl = null;
    }
    if (this._splitResizerCtrl) {
      try {
        this._splitResizerCtrl.destroy();
      } catch (_) {}
      this._splitResizerCtrl = null;
    }
    if (typeof this._galDisplayCleanup === "function") {
      try {
        this._galDisplayCleanup();
      } catch (_) {}
    }
    if (typeof this._bmToolsCleanup === "function") {
      try {
        this._bmToolsCleanup();
      } catch (_) {}
    }
    document.body?.classList?.remove("at-task-dragging");
    const existingGridScroll = root.querySelector(".at-timegrid-scroll");
    if (existingGridScroll && this._dayGridDate === this.selectedDate) {
      this._dayGridScrollTop = existingGridScroll.scrollTop;
    }
    if (this._nowLineTimer) {
      clearInterval(this._nowLineTimer);
      this._nowLineTimer = null;
    }
    this._lastRenderedTab = this.activeTab;
    this._lastRenderedCalMode = this.calMode;

    const data = await this.collectVaultData(Boolean(opts.force));
    if (renderSeq !== this._renderSeq) return;
    const s = this.plugin.settings;

    const tabs = this._getOrderedStudioTabs();
    if (!this._isSpaceOn(this.activeTab)) {
      this.activeTab =
        typeof CORE.resolveLandingTab === "function"
          ? CORE.resolveLandingTab(s)
          : tabs[0]?.[0] || "overview";
    }
    const spacesMode = this._getSpacesMode(tabs);
    const isSingleSpace = spacesMode === "single";

    root.empty();
    root.addClass("atelier-studio-root");
    const activeSpaceKey =
      typeof CORE.resolveCanonicalSpaceId === "function"
        ? CORE.resolveCanonicalSpaceId(this.activeTab, "")
        : this.activeTab === "studio"
        ? "content"
        : this.activeTab === "library"
        ? "books"
        : this.activeTab === "ecosystem"
        ? "homelab"
        : String(this.activeTab || "").startsWith("canvas-")
        ? "overview"
        : String(this.activeTab || "overview");
    const auroraMode = ["subtle", "atmospheric", "off"].includes(s.ambientAurora) ? s.ambientAurora : "subtle";
    const auroraPalette = s.ambientAuroraPalette === "aurora" ? "aurora" : "accent";
    root.setAttribute("data-active-space", activeSpaceKey);
    root.setAttribute("data-at-aurora", auroraMode);
    root.setAttribute("data-at-aurora-palette", auroraPalette);
    root.setAttribute("data-at-spaces-mode", spacesMode);
    root.toggleClass("is-single-space", isSingleSpace);
    root.toggleClass("at-cal-fullscreen", this.activeTab === "calendar" && Boolean(this.calendarFullScreen));
    if (typeof this.plugin?.applyAtelierAppearance === "function") {
      this.plugin.applyAtelierAppearance(root);
    } else {
      const preset = ACCENT_PRESETS[s.accentPreset] || ACCENT_PRESETS.copper;
      root.style.setProperty("--at-accent", preset.accent);
      root.style.setProperty("--at-accent-soft", preset.soft);
    }
    const tabChanged = Boolean(prevTab && prevTab !== this.activeTab);
    this._lastRenderedTab = this.activeTab;

    // Signature Ambient Aurora Lights backdrop (zero pointer-events, GPU-only transform breathing)
    const auroraStage = root.createDiv({
      cls: "at-aurora-stage",
      attr: { "aria-hidden": "true" },
    });
    for (let r = 1; r <= 4; r++) {
      auroraStage.createDiv({ cls: `at-aurora-ray at-aurora-ray-${r}` });
    }

    // Subtle top scroll feather — invisible at scrollTop=0, gently blends scrolled content at top bezel
    const tsb = root.createDiv({
      cls: "at-top-scroll-blur",
      attr: { "aria-hidden": "true", "data-visible": "false" },
    });
    tsb.createDiv({ cls: "at-tsb-scrim" });

    const shell = root.createDiv({ cls: `atelier-studio-shell${tabChanged ? " at-tab-enter" : ""}` });

    // --- TOP NAVIGATION BAR ---
    const topbar = shell.createDiv({
      cls: `at-topbar${isSingleSpace ? " is-single-space" : ""}`,
      attr: { "data-at-spaces-mode": spacesMode, "data-mobile-header": "2row" },
    });
    const navLabelId =
      this._studioNavLabelId ||
      (this._studioNavLabelId = `at-studio-nav-label-${(AtelierStudioView._navLabelSeq = (AtelierStudioView._navLabelSeq || 0) + 1)}`);
    topbar.createSpan({
      cls: "at-sr-only",
      text: "Studio navigation",
      attr: { id: navLabelId },
    });
    const brand = topbar.createDiv({ cls: "at-brand" });
    brand.createSpan({ cls: "at-brand-mark" });
    brand.createSpan({ cls: "at-brand-name", text: "THE ATELIER" });
    if (isSingleSpace && tabs[0]?.[1]) {
      brand.createSpan({ cls: "at-brand-sep", text: "/", attr: { "aria-hidden": "true" } });
      brand.createSpan({ cls: "at-brand-space", text: tabs[0][1] });
    }

    const onCanvasTab =
      typeof this.isCanvasTab === "function"
        ? Boolean(this.isCanvasTab(this.activeTab))
        : this.activeTab === "overview" || String(this.activeTab || "").startsWith("canvas-");
    root.toggleClass("is-customizing", Boolean(this.canvasEditMode && onCanvasTab));

    if (!isSingleSpace) {
      const { track: tabsWrap } = createAtelierRail(topbar, {
        axis: "x",
        size: "tabs",
        shellCls: "at-tabs-shell",
        trackCls: "at-tabs at-nav",
        trackAttr: { role: "tablist", "aria-labelledby": navLabelId },
      });
      tabsWrap.toggleClass("is-compact", tabs.length >= 6);
      const clearTabDropMarkers = () => {
        tabsWrap.querySelectorAll(".at-nav-pill").forEach((el) => {
          el.classList.remove("is-drop-before", "is-drop-after", "is-dragging");
        });
      };
      const hasActiveNavTab = tabs.some(([id]) => this.activeTab === id);
      for (let ti = 0; ti < tabs.length; ti++) {
        const [id, label] = tabs[ti];
        const isSelected = this.activeTab === id;
        const customTab = String(id || "").startsWith("canvas-")
          ? (Array.isArray(s.customCanvasTabs) ? s.customCanvasTabs.find((t) => t && t.id === id) : null)
          : null;
        const isCustomTab = Boolean(customTab);
        const b = tabsWrap.createEl("button", {
          cls: `at-tab-btn at-nav-pill${isCustomTab ? " is-custom-tab" : ""}${isSelected ? " active" : ""}`,
          ...(isCustomTab ? {} : { text: label }),
          attr: {
            type: "button",
            role: "tab",
            tabindex: isSelected || (!hasActiveNavTab && ti === 0) ? "0" : "-1",
            "aria-selected": isSelected ? "true" : "false",
            draggable: "true",
            "data-tour-tab": id,
            "data-tab-id": id,
          },
        });
        if (isCustomTab) {
          if (typeof mountAtIcon === "function") {
            const icoSpan = b.createSpan({ cls: "at-nav-pill-ico" });
            mountAtIcon(icoSpan, customTab.icon || "layout-bento", { size: 12, accent: isSelected });
          }
          b.createSpan({ cls: "at-nav-pill-label", text: label });
          b.addEventListener("contextmenu", (e) => {
            e.preventDefault();
            e.stopPropagation();
            this._openCustomTabContextMenu(e, customTab);
          });
        }
        b.addEventListener("dragstart", (e) => {
          this._draggedTabId = id;
          this._tabDragDidMove = true;
          b.addClass("is-dragging");
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = "move";
            try {
              e.dataTransfer.setData("text/plain", id);
            } catch (_) {}
          }
        });
        b.addEventListener("dragover", (e) => {
          if (!this._draggedTabId || this._draggedTabId === id) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
          const rect = b.getBoundingClientRect();
          const fromIdx = tabs.findIndex(([tid]) => tid === this._draggedTabId);
          const relX = rect.width > 0 ? (e.clientX - rect.left) / rect.width : 0.5;
          const isAfter = fromIdx >= 0 && fromIdx < ti ? relX >= 0.35 : relX > 0.65;
          tabsWrap.querySelectorAll(".at-nav-pill").forEach((el) => {
            if (el !== b) el.classList.remove("is-drop-before", "is-drop-after");
          });
          b.toggleClass("is-drop-before", !isAfter);
          b.toggleClass("is-drop-after", isAfter);
        });
        b.addEventListener("dragleave", (e) => {
          if (!b.contains(e.relatedTarget)) {
            b.removeClass("is-drop-before");
            b.removeClass("is-drop-after");
          }
        });
        b.addEventListener("drop", async (e) => {
          e.preventDefault();
          const dragged = this._draggedTabId || e.dataTransfer?.getData("text/plain") || "";
          const hadAfter = b.hasClass("is-drop-after");
          const hadBefore = b.hasClass("is-drop-before");
          const fromIdx = tabs.findIndex(([tid]) => tid === dragged);
          const isAfter = hadAfter ? true : hadBefore ? false : fromIdx >= 0 && fromIdx < ti;
          clearTabDropMarkers();
          this._draggedTabId = "";
          this._tabDragDidMove = false;
          if (dragged && dragged !== id) {
            await this.reorderStudioTabs(dragged, id, isAfter ? "after" : "before");
          }
        });
        b.addEventListener("dragend", () => {
          clearTabDropMarkers();
          this._draggedTabId = "";
          setTimeout(() => {
            this._tabDragDidMove = false;
          }, 40);
        });
        b.addEventListener("keydown", async (e) => {
          if (e.altKey && (e.key === "ArrowLeft" || e.key === "ArrowRight")) {
            e.preventDefault();
            e.stopPropagation();
            const dir = e.key === "ArrowLeft" ? -1 : 1;
            const targetIdx = ti + dir;
            if (targetIdx < 0 || targetIdx >= tabs.length) return;
            const targetId = tabs[targetIdx][0];
            await this.reorderStudioTabs(id, targetId, dir < 0 ? "before" : "after", { refocusTabId: id });
            return;
          }
          if (e.altKey || e.metaKey || e.ctrlKey) return;
          let nextIdx = -1;
          if (e.key === "ArrowRight") nextIdx = (ti + 1) % tabs.length;
          else if (e.key === "ArrowLeft") nextIdx = (ti - 1 + tabs.length) % tabs.length;
          else if (e.key === "Home") nextIdx = 0;
          else if (e.key === "End") nextIdx = tabs.length - 1;
          if (nextIdx < 0 || nextIdx === ti) return;
          e.preventDefault();
          e.stopPropagation();
          const nextId = tabs[nextIdx][0];
          if (this.activeTab !== nextId) this.plugin.playSound?.("tab");
          this.activeTab = nextId;
          await this.render({ preserveScroll: false });
          const nextEl = this.contentEl?.querySelector?.(`.at-nav-pill[data-tab-id="${CSS.escape(nextId)}"]`);
          nextEl?.focus?.();
        });
        b.addEventListener("click", () => {
          if (this._tabDragDidMove) return;
          if (this.activeTab !== id) this.plugin.playSound?.("tab");
          this.activeTab = id;
          this.render({ preserveScroll: false });
        });
      }

      if (this.canvasEditMode && onCanvasTab) {
        const addTabBtn = tabsWrap.createEl("button", {
          cls: "at-nav-add-tab-btn",
          attr: {
            type: "button",
            "data-action": "new-custom-tab",
            title: "New Custom Dashboard Tab",
            "aria-label": "New Custom Dashboard Tab",
          },
        });
        if (typeof mountAtIcon === "function") {
          mountAtIcon(addTabBtn, "plus", { size: 12.5 });
        } else {
          addTabBtn.setText("+");
        }
        addTabBtn.addEventListener("click", () => {
          this.openCreateCustomTabModal?.();
        });
      }

      // Keep active tab scrolled into view on narrow/mobile horizontal pill rails
      requestAnimationFrame(() => {
        if (!tabsWrap.isConnected) return;
        if (tabsWrap.scrollWidth <= tabsWrap.clientWidth + 2) return;
        const activePill = tabsWrap.querySelector(".at-tab-btn.active");
        if (activePill) {
          const targetLeft = activePill.offsetLeft - Math.max(0, (tabsWrap.clientWidth - activePill.offsetWidth) / 2);
          tabsWrap.scrollLeft = Math.max(0, targetLeft);
        }
      });
    }

    const actions = topbar.createDiv({ cls: "at-top-actions" });

    // Live Keyboard-Navigable Omni-Jump ("/" inline + Spotlight Command Palette)
    const modPlus =
      typeof AT_MOD_PLUS !== "undefined"
        ? AT_MOD_PLUS
        : (typeof obsidianMod !== "undefined" && obsidianMod?.Platform?.isMacOS) || /mac/i.test(navigator?.platform || "")
        ? "⌘"
        : "Ctrl+";
    const searchWrap = actions.createDiv({ cls: "at-search-wrap" });
    const searchInput = searchWrap.createEl("input", {
      cls: "at-search-input",
      type: "text",
      placeholder: "Search…",
      attr: { "aria-label": "Search workspace" },
    });
    const cmdPill = searchWrap.createEl("button", {
      cls: "at-cmd-pill",
      text: `${modPlus}K`,
      attr: { type: "button", title: `Open Spotlight Command Palette (${modPlus}K)` },
    });
    cmdPill.addEventListener("click", (e) => {
      e.preventDefault();
      this.openCommandPalette(searchInput.value.trim());
    });
    const searchDrop = searchWrap.createDiv({ cls: "at-search-drop at-search-drop-framed" });
    searchDrop.style.display = "none";
    const { track: searchDropTrack } = createAtelierRail(searchDrop, {
      axis: "y",
      size: "compact",
      trackCls: "at-search-drop-track",
    });

    let searchResults = [];
    let searchSelIdx = -1;
    const highlightSearchRow = () => {
      const rows = Array.from(searchDrop.querySelectorAll(".at-search-hit"));
      rows.forEach((r, i) => r.toggleClass("active", i === searchSelIdx));
    };
    const todayForCmd = window.moment().format("YYYY-MM-DD");
    const hasAnyConnector = Boolean(!IS_PUBLIC_RELEASE && (s.enableStore || s.enableEmail || s.showServerTab));
    const hasHome = this._isSpaceOn("overview");
    const hasAgenda = this._isSpaceOn("calendar");
    const hasContent = this._isSpaceOn("studio");
    const hasBooks = this._isSpaceOn("library");
    const hasGallery = this._isSpaceOn("gallery");
    const hasBookmarks = this._isSpaceOn("bookmarks");
    const hasMemos = this._isSpaceOn("memos");
    const hasHomelab = this._isSpaceOn("ecosystem");
    const hasProfile = this._isSpaceOn("profile");
    const hasCanvas = hasHome || (Array.isArray(s.customCanvasTabs) && s.customCanvasTabs.length > 0);
    const hasTaskSurface = hasAgenda || hasHome;
    const overdueForCmd = hasTaskSurface ? (data.openTasks || []).filter((t) => !t.isEmail && t.due && t.due < todayForCmd) : [];
    const enableSpaceCmds = Array.isArray(CORE.ATELIER_SPACES)
      ? CORE.ATELIER_SPACES.filter((sp) => !this._isSpaceOn(sp.id)).map((sp) => {
          const spLbl = typeof CORE.getSpaceLabel === "function" ? CORE.getSpaceLabel(s, sp.id) : sp.label;
          return {
            title: `Enable Space: ${spLbl}`,
            sub: `Spaces · ${sp.desc || "Turn on in Atelier"}`,
            cmdOnly: true,
            run: async () => {
              s[sp.flag] = true;
              await this.plugin.saveSettings();
              this.plugin.playSound?.("tab");
              this.activeTab = sp.id;
              await this.plugin.refreshOpenViews?.();
            },
          };
        })
      : [];
    const quickCommands = [
      ...(overdueForCmd.length > 0
        ? [{ title: `Roll Over Overdue (${overdueForCmd.length}) → Today`, sub: "Command · Daily Ritual", run: () => this.rolloverOverdueTasks(overdueForCmd, todayForCmd) }]
        : []),
      ...(hasTaskSurface
        ? [
            { title: "Daily Wrap & Today's Wins", sub: "Command · Review Wins & Rollover", run: () => this.openDailyWrapModal() },
            { title: "New Project (Guided)", sub: "Command · Create Project with Outcomes & Milestones", run: () => this.openProjectModal() },
            { title: "New North Star Goal (Guided)", sub: "Command · Create Goal with Why & Milestones", run: () => this.openGoalModal() },
            { title: "New Life Area (Guided)", sub: "Command · Create Area with Standard & Habits", run: () => this.openAreaModal() },
          ]
        : []),
      { title: "Note Templates Studio", sub: "Command · Preview & Launch Native Templates", run: () => this.openTemplateStudio("project") },
      ...(typeof CORE.hasQuickCaptureSpace !== "function" || CORE.hasQuickCaptureSpace(s)
        ? [{ title: "New Task / Quick Capture", sub: "Command · n", run: () => this.openQuickCapture() }]
        : []),
      ...(hasBookmarks
        ? [{ title: "Save Bookmark", sub: "Command · Clip URL into Bookmarks", run: () => this.openBookmarkModal() }]
        : []),
      ...(hasBooks
        ? [{ title: "Add Book (Search / Import)", sub: "Command · Books", run: () => (typeof this.openAddBookDrawer === "function" ? this.openAddBookDrawer("search") : this.openBookUploadModal()) }]
        : []),
      { title: "Toggle Focus Timer", sub: "Command · f", run: () => this.plugin.toggleFocusTimer() },
      ...(hasCanvas
        ? [
            {
              title: "Customize Canvas Layout",
              sub: `Command · ${modPlus}⇧E`,
              run: () => this._enterCanvasCustomize(true),
            },
            {
              title: "New Custom Dashboard Tab",
              sub: "Command · Bento Studio",
              run: () => this.openCreateCustomTabModal?.(),
            },
          ]
        : []),
      ...(Array.isArray(s.customCanvasTabs)
        ? s.customCanvasTabs
            .filter((ct) => ct && ct.id && ct.name)
            .map((ct) => ({
              title: `Open ${ct.name}`,
              sub: "Jump · Custom Dashboard Tab",
              run: () => this.navigateToTab(ct.id),
            }))
        : []),
      ...(hasAnyConnector
        ? [{ title: "Sync Now", sub: "Command · Homelab", run: () => { this.invalidateCache(false, "", true); this.runSyncNow(); } }]
        : []),
      ...(hasContent
        ? [{ title: "Organize Scripts", sub: "Command · Content Studio", run: () => this.openScriptReorgModal() }]
        : []),
      ...(hasGallery
        ? [
            {
              title: "Manage Vault Media",
              sub: "Gallery · Organize, Link & Clean Unused Media",
              run: () =>
                this.navigateToTab("gallery", {
                  beforeRender: () => {
                    this._galleryManageMode = true;
                  },
                }),
            },
            {
              title: "Clean Unused Media",
              sub: "Gallery · Review & Trash Unlinked Assets",
              run: () =>
                this.navigateToTab("gallery", {
                  beforeRender: () => {
                    this._galleryManageMode = true;
                    this.mediaScope = "unused";
                  },
                }),
            },
          ]
        : []),
      ...(hasAgenda && s.showHabits !== false
        ? [
            {
              title: "Habits Matrix",
              sub: "Agenda · 14-Day Habit Rhythm & Streaks",
              run: () => this.navigateToTab("calendar", { calendarView: "habits" }),
            },
            {
              title: "New Habit",
              sub: "Agenda · Create Daily or Weekly Habit",
              run: () =>
                this.navigateToTab("calendar", {
                  calendarView: "habits",
                  beforeRender: () => {
                    this._editingHabitDraft = {
                      id: "",
                      title: "",
                      cadence: "daily",
                      timeOfDay: "morning",
                      color: CORE.HABIT_COLOR_SWATCHES?.[0]?.hex || "#d9844e",
                    };
                  },
                }),
            },
          ]
        : []),
      { title: "Keyboard Shortcuts", sub: "Command · ?", run: () => this.plugin.openShortcutsModal(this.activeTab === "studio" ? "studio" : this.activeTab === "calendar" ? "calendar" : "global") },
      ...(hasHome ? [{ title: "Open Home", sub: "Jump · Space", run: () => this.navigateToTab("overview") }] : []),
      ...(hasAgenda ? [{ title: "Open Agenda", sub: "Jump · Space", run: () => this.navigateToTab("calendar") }] : []),
      ...(hasContent ? [{ title: `Open ${this._spaceLabel("studio")}`, sub: "Jump · Space", run: () => this.navigateToTab("studio") }] : []),
      ...(hasBooks ? [{ title: "Open Books Library", sub: "Jump · Space", run: () => this.navigateToTab("library") }] : []),
      ...(hasGallery ? [{ title: "Open Gallery", sub: "Jump · Space", run: () => this.navigateToTab("gallery") }] : []),
      ...(hasBookmarks ? [{ title: "Open Bookmarks", sub: "Jump · Space", run: () => this.navigateToTab("bookmarks") }] : []),
      ...(hasMemos ? [{ title: "Open Jots", sub: "Jump · Space", run: () => this.navigateToTab("memos") }] : []),
      ...(hasHomelab ? [{ title: "Open Homelab", sub: "Jump · Space", run: () => this.navigateToTab("ecosystem") }] : []),
      ...(hasProfile ? [{ title: "Open Profile & Studio Insights", sub: "Jump · Unified Stats & Analytics", run: () => this.openProfileDashboard("overview") }] : []),
      { title: "Open Atelier Settings", sub: "Command · Spaces & Preferences", run: () => { this.app.setting.open(); this.app.setting.openTabById("atelier-home"); } },
      ...enableSpaceCmds,
    ];
    const runSearchResult = (hit) => {
      if (!hit) return;
      searchDrop.style.display = "none";
      searchInput.value = "";
      searchInput.blur();
      if (hit.kind === "cmd") {
        hit.run();
      } else if (hit.kind === "task") {
        this.openTaskInspector(hit.task);
      } else if (hit.kind === "book") {
        this.plugin.openEpubBook(hit.book);
      } else if (hit.kind === "bookmark") {
        if (typeof this.openBookmarkLink === "function") this.openBookmarkLink(hit.bookmark);
        else if (hit.bookmark?.url && /^https?:\/\//i.test(hit.bookmark.url)) window.open(hit.bookmark.url, "_blank", "noopener,noreferrer");
      } else if (hit.kind === "memo") {
        this.navigateToTab("memos", {
          beforeRender: () => {
            this.memoDate = hit.memo?.date || "";
            this.memoFilter = "all";
          },
          fallback: () => {
            if (hit.memo?.path) this.openPath(hit.memo.path, true);
          },
        });
      } else if (hit.kind === "quote") {
        if (hit.quote.epubPath) {
          this.plugin.openEpubBook({
            slug: hit.quote.slug,
            title: hit.quote.bookTitle,
            local_epub_path: hit.quote.epubPath,
            vault_note_path: hit.quote.bookPath,
          });
        } else if (hit.quote.bookPath) {
          this.openPath(hit.quote.bookPath, true);
        }
      } else if (hit.kind === "script") {
        this.openPath(hit.script.path, true);
      } else if (hit.kind === "list") {
        this.navigateToTab("calendar", {
          calendarView: "tasks",
          beforeRender: () => {
            this.taskListFilter = `list:${hit.name}`;
          },
        });
      } else {
        this.openPath(hit.path, true);
      }
    };

    searchInput.addEventListener("input", () => {
      const rawQ = searchInput.value.trim();
      const cmdMode = rawQ.startsWith(">");
      const q = (cmdMode ? rawQ.slice(1) : rawQ).trim();
      searchDropTrack.empty();
      searchResults = [];
      searchSelIdx = -1;
      if (!rawQ) {
        searchDrop.style.display = "none";
        return;
      }
      const rankFuzzy = (arr, getTitle, getSub, limit, mapFn, boost = 0) => {
        if (!q) return arr.slice(0, limit).map((x) => ({ ...mapFn(x), _score: boost }));
        const out = [];
        for (const x of arr) {
          const tHit = CORE.fuzzyScore(q, getTitle(x));
          const sHit = !tHit ? CORE.fuzzyScore(q, getSub(x)) : null;
          if (!tHit && !sHit) continue;
          const sc = (tHit ? tHit.score : sHit.score * 0.55) + boost;
          out.push({ ...mapFn(x), _score: sc });
        }
        out.sort((a, b) => b._score - a._score);
        return out.slice(0, limit);
      };

      const cmdPool = cmdMode ? quickCommands : quickCommands.filter((c) => !c.cmdOnly);
      const cmdHits = rankFuzzy(
        cmdPool,
        (c) => c.title,
        (c) => c.sub,
        cmdMode ? 10 : 2,
        (c) => ({ kind: "cmd", title: c.title, sub: c.sub, run: c.run }),
        14
      );

      if (cmdMode) {
        searchResults = cmdHits;
      } else {
        const tf = s.timeFormat || "12h";
        const df = s.dateFormat || "MMM D";
        const scriptHits = hasContent
          ? rankFuzzy(
              data.contentItems || [],
              (sc) => normalizeTitle(sc.isUntitled && sc.firstHeading ? sc.firstHeading : sc.name),
              (sc) => `${sc.channel || ""} ${sc.series || ""} ${sc.status || ""}`,
              3,
              (sc) => ({
                kind: "script",
                title: normalizeTitle(sc.isUntitled && sc.firstHeading ? sc.firstHeading : sc.name),
                sub: `Script · ${sc.channel.replace(/_/g, " ").toUpperCase()} · ${sc.status.replace(/-/g, " ")}${sc.format === "short" ? " · Short" : ""}`,
                script: sc,
                path: sc.path,
              }),
              8
            )
          : [];
        const scriptHitPaths = new Set(scriptHits.map((h) => h.path));
        const bookHits = hasBooks
          ? rankFuzzy(
              data.booksCatalog?.books || [],
              (b) => b.title || "",
              (b) => `${b.author || ""} ${b.category || ""}`,
              3,
              (b) => ({ kind: "book", title: b.title, sub: `${b.category || "Book"} · ${b.format || "EPUB"}`, book: b }),
              8
            )
          : [];
        const quoteHits = hasBooks
          ? rankFuzzy(
              data.echoQuotes || [],
              (eq) => eq.text || "",
              (eq) => eq.bookTitle || "",
              2,
              (eq) => ({ kind: "quote", title: `“${eq.text.slice(0, 56)}${eq.text.length > 56 ? "…" : ""}”`, sub: `Highlight · ${eq.bookTitle}`, quote: eq }),
              2
            )
          : [];
        const bookmarkHits = hasBookmarks
          ? rankFuzzy(
              (data.bookmarks || []).filter((b) => b && b.status !== "archived" && b.url),
              (b) => b.title || b.domain || b.url || "",
              (b) => `${b.domain || ""} ${b.category || ""} ${(b.tags || []).join(" ")}`,
              3,
              (b) => ({ kind: "bookmark", title: b.title || b.domain || b.url, sub: `Bookmark · ${b.domain || b.category || "Link"}`, bookmark: b }),
              8
            )
          : [];
        const memoHits = hasMemos
          ? rankFuzzy(
              (data.nativeMemos || []).filter((m) => m && !m.archived && m.body),
              (m) => String(m.body || "").split("\n")[0].slice(0, 80),
              (m) => `${m.date || ""} ${(m.tags || []).join(" ")}`,
              2,
              (m) => ({ kind: "memo", title: String(m.body || "").replace(/\s+/g, " ").trim().slice(0, 64), sub: `Jot · ${m.date || ""}`, memo: m }),
              5
            )
          : [];
        const listNames = hasAgenda
          ? Array.from(new Set([...(data.planifyLists || []), ...(data.openTasks || []).map((t) => t.listName).filter(Boolean)]))
          : [];
        const listHits = hasAgenda
          ? rankFuzzy(
              listNames,
              (l) => l,
              () => "project",
              2,
              (l) => ({ kind: "list", title: l, sub: "Project tasks", name: l }),
              12
            )
          : [];
        const taskHits = hasTaskSurface
          ? rankFuzzy(
              (data.openTasks || []).filter((t) => !t.isEmail),
              (t) => t.text || "",
              (t) => t.listName || t.source || "",
              3,
              (t) => {
                const duePart = t.due ? ` · ${CORE.formatDateDisplay(t.due, df, todayForCmd)}` : "";
                const timePart = t.startTime
                  ? ` · ${CORE.formatTimeRangeDisplay(t.startTime, t.endTime || "", tf)}`
                  : t.timeLabel
                  ? ` · ${CORE.formatTimeRangeDisplay(t.timeLabel, "", tf)}`
                  : "";
                return { kind: "task", title: t.text, sub: `Task · ${t.listName || t.source}${duePart}${timePart}`, task: t };
              },
              6
            )
          : [];
        const wantsInternalFiles = /\b(template|templates|asset|assets|synced|dataview)\b/i.test(q);
        const mdFiles = this.app.vault.getMarkdownFiles().filter((f) => {
          if (f.path.startsWith("4-archives/") || scriptHitPaths.has(f.path)) return false;
          if (
            !wantsInternalFiles &&
            (f.path.startsWith("assets/templates/") ||
              f.path.startsWith("assets/documents/") ||
              f.path.startsWith("scripts/dataview/") ||
              f.path.startsWith("3-resources/Integrations/Synced/"))
          ) {
            return false;
          }
          return true;
        });
        const fileHits = rankFuzzy(
          mdFiles,
          (f) => f.basename,
          (f) => f.path,
          3,
          (f) => ({ kind: "file", title: f.basename, sub: f.path, path: f.path }),
          0
        );

        searchResults = [
          ...listHits,
          ...scriptHits,
          ...bookHits,
          ...bookmarkHits,
          ...memoHits,
          ...taskHits,
          ...quoteHits,
          ...fileHits,
          ...cmdHits,
        ]
          .sort((a, b) => (b._score || 0) - (a._score || 0))
          .slice(0, 10);
      }

      if (searchResults.length === 0) {
        searchDrop.style.display = "none";
        return;
      }
      searchDrop.style.display = "flex";
      searchSelIdx = 0;
      searchResults.forEach((h, i) => {
        const item = searchDropTrack.createDiv({ cls: `at-search-hit${i === 0 ? " active" : ""}` });
        const icoName =
          h.kind === "cmd"
            ? "terminal"
            : h.kind === "script"
            ? "script"
            : h.kind === "task"
            ? "select-check"
            : h.kind === "book"
            ? "book"
            : h.kind === "bookmark"
            ? "bookmark"
            : h.kind === "memo"
            ? "memo"
            : h.kind === "quote"
            ? "card-export"
            : h.kind === "list"
            ? "folder"
            : "layers";
        const titleWrap = item.createSpan({ cls: "at-search-hit-title" });
        const icoSpan = titleWrap.createSpan({ cls: "at-search-hit-ico" });
        mountAtIcon(icoSpan, icoName, { size: 12.5 });
        titleWrap.createSpan({ text: h.title });
        item.createSpan({ cls: "at-search-hit-path", text: h.sub });
        item.addEventListener("mouseenter", () => {
          searchSelIdx = i;
          highlightSearchRow();
        });
        item.addEventListener("mousedown", (e) => {
          e.preventDefault();
          runSearchResult(h);
        });
      });
      this._scrollFadeCtrl?.refresh();
    });
    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" && searchResults.length > 0) {
        e.preventDefault();
        searchSelIdx = (searchSelIdx + 1) % searchResults.length;
        highlightSearchRow();
      } else if (e.key === "ArrowUp" && searchResults.length > 0) {
        e.preventDefault();
        searchSelIdx = (searchSelIdx - 1 + searchResults.length) % searchResults.length;
        highlightSearchRow();
      } else if (e.key === "Enter" && searchResults.length > 0) {
        e.preventDefault();
        runSearchResult(searchResults[Math.max(0, searchSelIdx)]);
      } else if (e.key === "Escape") {
        searchDrop.style.display = "none";
        searchInput.blur();
      }
    });
    searchInput.addEventListener("blur", () => {
      setTimeout(() => (searchDrop.style.display = "none"), 150);
    });

    // Live Deep-Work Focus Timer Pill (shown when a focus-oriented space is on or a sprint is live)
    const showTimerPill = Boolean(this.plugin.focusRunning || hasHome || hasAgenda || hasContent || hasBooks);
    if (showTimerPill) {
      const timerBtn = actions.createEl("button", {
        cls: `at-timer-pill at-live-timer${this.plugin.focusRunning ? " running" : ""}`,
        attr: {
          type: "button",
          "data-action": "open-timer-studio",
          "aria-label": "Focus timer",
          title: this.plugin.focusLabel
            ? `Focus: ${this.plugin.focusLabel} · Click for Timer Studio · Right-click to reset`
            : "Focus Timer Studio (f) · Right-click to reset",
        },
      });
      timerBtn.createSpan({ cls: "at-timer-dot" });
      const timerIcoName = "timer";
      const timerIco = timerBtn.createSpan({ cls: "at-live-timer-ico", attr: { style: "display:inline-flex;align-items:center;" } });
      timerIco.dataset.ico = timerIcoName;
      mountAtIcon(timerIco, timerIcoName, { size: 13.5, accent: true });
      const cleanFocusTxt = String(this.plugin.formatFocusText() || "").replace(/^[▶⏸]\s*/, "");
      const timerTxt = timerBtn.createSpan({ cls: "at-live-timer-text", text: cleanFocusTxt });
      this.plugin.activeTimerTextEl = timerTxt;
      this.plugin.activeTimerBtnEl = timerBtn;
      timerBtn.addEventListener("click", () => {
        if (typeof this.plugin.openTimerStudioModal === "function") {
          this.plugin.openTimerStudioModal({
            tasks: Array.isArray(data?.tasks) ? data.tasks : [],
            view: this,
          });
        } else {
          this.plugin.openFocusOverlay();
        }
      });
      timerBtn.addEventListener("contextmenu", (e) => {
        e.preventDefault();
        this.plugin.resetFocusTimer();
      });
    } else {
      this.plugin.activeTimerTextEl = null;
      this.plugin.activeTimerBtnEl = null;
    }

    // Calm compact Voice & Accessibility pill + popover
    {
      const pl = this.plugin;
      const w = actions.createDiv({ cls: "at-voice-bar-wrap" });
      const mkB = (p, cls, text, fn, attr = {}) => {
        const b = p.createEl("button", { cls, text, attr: { type: "button", ...attr } });
        if (fn) b.addEventListener("click", fn);
        return b;
      };
      const vBtn = mkB(w, "at-voice-bar-btn", "", () => { setOpen(false); pl.toggleGlobalDictation?.(); }, {
        "data-action": "voice-bar-toggle",
        title: "Global Voice Dictation · Right-click for menu",
        "aria-pressed": "false",
      });
      vBtn.addEventListener("mousedown", e => e.preventDefault());
      mountAtIcon(vBtn.createSpan({ cls: "at-voice-bar-ico", attr: { "aria-hidden": "true" } }), "mic", { size: 13 });
      const chev = mkB(
            w,
            "at-voice-bar-btn at-voice-bar-chev",
            "",
            (e) => {
              e.stopPropagation();
              setOpen(!open);
            },
            { "data-action": "voice-bar-menu", "aria-label": "Voice & Accessibility menu", "aria-expanded": "false" }
          );
      chev.addEventListener("mousedown",e=>e.preventDefault());
      chev.setAttribute("aria-label", "Voice & accessibility");
      mountAtIcon(chev, "chevron-down", { size: 11 });

      const pop = w.createDiv({ cls: "at-voice-pop", attr: { role: "dialog", "aria-label": "Voice & Accessibility" } });
      pop.hidden = true;
      const mkRow = (title) => {
        const r = pop.createDiv({ cls: "at-voice-pop-row" });
        r.createSpan({ cls: "at-voice-pop-title", text: title });
        return r;
      };

      const panelRow = mkRow("Listening panel");
      const panelButton = mkB(panelRow,"at-voice-pop-btn","Hide",e=>{
        e.stopPropagation();
        const ctrl = pl._dictCtrl;
        setOpen(false);
        ctrl?.setPanelHidden(!ctrl.panelHidden);
      });
      let typingField = null;
      if (typeof AT_IS_WIN !== "undefined" && AT_IS_WIN) {
        const nativeRow = mkRow("Windows voice typing");
        const handoff = mkB(nativeRow,"at-voice-pop-btn","Prepare for Win + H",e=>{
          e.stopPropagation();
          setOpen(false);
          pl.prepareWindowsVoiceTyping(typingField);
        });
        handoff.addEventListener("mousedown",e=>e.preventDefault());
        nativeRow.createSpan({cls:"at-voice-device-sub",text:"Stops Atelier listening. Press Win + H in a text field to use Microsoft online speech recognition."});
      }
      const stRow = mkRow("Local Speech");
      const badge = stRow.createSpan({ cls: "at-voice-pop-badge is-offline", text: "Offline" });
      const setHealth = (res) => {
        const ok = Boolean(res?.ok);
        badge.textContent = ok ? "Online" : "Offline";
        badge.classList.toggle("is-online", ok);
        badge.classList.toggle("is-offline", !ok);
      };
      const probe = async () => {
        if (typeof pl.checkVoiceSidecarHealth !== "function") return;
        badge.textContent = "Checking";
        try { setHealth(await pl.checkVoiceSidecarHealth()); } catch (_) { setHealth(0); }
      };
      mkB(stRow, "at-voice-pop-btn", "Check", (e) => { e.stopPropagation(); probe(); });
      mkB(stRow, "at-voice-pop-btn", "Start", async (e) => {
        e.stopPropagation();
        if (typeof pl.startVoiceSidecar !== "function") return;
        badge.textContent = "Starting";
        try { setHealth((await pl.startVoiceSidecar()) || (await pl.checkVoiceSidecarHealth?.())); } catch (_) { setHealth(0); }
      });
      mkB(stRow, "at-voice-pop-btn", "Install", (e) => { e.stopPropagation(); setOpen(false); pl.openVoiceInstallModal?.(); });


      const engRow = mkRow("Engine");
      const engBtns = {};
      for (const [id, lbl] of [["moonshine", "Moonshine"], ["parakeet", "Parakeet"], ["whisper", "Whisper"]]) {
        engBtns[id] = mkB(engRow, "at-voice-pop-btn", lbl, async (e) => {
          e.stopPropagation();
          if (pl.setVoiceSidecarEngine) await pl.setVoiceSidecarEngine(id);
          else { s.dictationSidecarEngine = id; await pl.saveSettings?.(); }
          sync();
        }, { "data-engine": id });
      }

      const togSyncs = [
        ["Voice Commands", () => s.enableVoiceCommands, async () => { s.enableVoiceCommands = !s.enableVoiceCommands; if (!s.enableVoiceCommands && pl.getDictationStatus?.().commandsOnly) pl._dictCtrl?.stop(); await pl.saveSettings?.(); }],
        ["Mouse Gestures", () => s.enableMouseGestures, () => pl.toggleMouseGestures?.()],
        ["Camera Gestures", () => s.enableCameraGestures, () => pl.toggleCameraGestures?.()],
      ].map(([lbl, get, fn]) => {
        const b = mkB(mkRow(lbl), "at-voice-pop-btn", "", async (e) => { e.stopPropagation(); await fn(); sync(); });
        return () => {
          const on = Boolean(get());
          b.textContent = on ? "On" : "Off";
          b.classList.toggle("is-active", on);
        };
      });
      mkB(mkRow("Privacy & Docs"), "at-voice-pop-btn", "How it works", (e) => { e.stopPropagation(); setOpen(false); pl.openHowItWorksModal?.(); });

      const sync = (ev) => {
        if (!w.isConnected) return;
        const ds = ev?.type === "atelier:dictation-state" && ev.detail ? ev.detail : pl.getDictationStatus?.() || {};
        const as = ev?.type === "atelier:a11y-state" && ev.detail ? ev.detail : pl.getAccessibilityStatus?.() || {};
        const listening = Boolean(ds.active);
        panelRow.style.display = listening ? "" : "none";
        panelButton.textContent = ds.panelHidden ? "Show" : "Hide";
        const camOn = Boolean(as.cameraActive);
        const active = Boolean(ds.enabled || listening || s.enableGlobalDictation || as.mouseEnabled || as.dwellEnabled || s.enableMouseGestures || s.enableDwellClick || camOn);
        for (const el of [w, vBtn]) {
          el.classList.toggle("is-listening", listening);
          el.classList.toggle("is-active", active);
          el.classList.toggle("is-cam-on", camOn);
          el.classList.toggle("is-busy", Boolean(ds.busy));
        }
        vBtn.setAttribute("aria-pressed", String(listening));
        const label = listening ? (ds.commandsOnly ? "Listening for commands. Click to stop" : "Dictating. Click to stop")
          : ds.busy ? "Speech in progress. Click to cancel" : s.enableVoiceCommands ? "Start voice commands or dictate in a text field" : "Start dictation in a text field";
        vBtn.title = label;
        vBtn.setAttribute("aria-label",label);
        vBtn.classList.toggle("is-active",listening);
        if (typeof ds.sidecarHealthy === "boolean") setHealth({ ok: ds.sidecarHealthy });
        const cur = String(ds.engine || s.dictationSidecarEngine || "moonshine");
        for (const [id, eb] of Object.entries(engBtns)) eb.classList.toggle("is-active", cur === id);
        togSyncs.forEach((f) => f());
      };

      const doc = w.ownerDocument;
      const dismissOutside = (e) => {
        if (!w.contains(e.target)) setOpen(false);
      };
      const dismissVoice = (e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        e.stopPropagation();
        setOpen(false);
        const target = chev.getClientRects().length ? chev : actions.querySelector(".at-tools-trigger");
        target?.focus({ preventScroll: true });
      };
      let open = false;
      const setOpen = (next) => {
        open = Boolean(next);
        pop.hidden = !open;
        pop.classList.toggle("is-open", open);
        chev?.setAttribute("aria-expanded", String(open));
        if (!open) {
          doc.removeEventListener("pointerdown", dismissOutside, true);
          doc.removeEventListener("focusin", dismissOutside, true);
          doc.removeEventListener("keydown", dismissVoice, true);
        } else {
          doc.addEventListener("pointerdown", dismissOutside, true);
          doc.addEventListener("focusin", dismissOutside, true);
          doc.addEventListener("keydown", dismissVoice, true);
          typingField = doc.activeElement;
          sync();
          probe();
          if (!chev.getClientRects().length) {
            Array.from(pop.querySelectorAll("button:not(:disabled)")).find(b => b.getClientRects().length)?.focus();
          }
        }
      };
      vBtn.addEventListener("contextmenu", (e) => { e.preventDefault(); setOpen(!open); });

      const ac = typeof AbortController === "function" ? new AbortController() : null;
      const sig = ac ? { signal: ac.signal } : undefined;
      window.addEventListener("atelier:dictation-state", sync, sig);
      window.addEventListener("atelier:a11y-state", sync, sig);
      this._registerCleanup(() => {
        if (open) setOpen(false);
        ac?.abort();
      });
      sync();
    }

    // Context-aware + Capture: steps aside when single-space owns its own primary CTA (Bookmarks, Books, Gallery, Jots, Homelab)
    const showTopCapture = Boolean(
      !(isSingleSpace && this._spaceOwnsCapture(this.activeTab)) &&
        (typeof CORE.hasQuickCaptureSpace !== "function" || CORE.hasQuickCaptureSpace(s))
    );
    if (showTopCapture) {
      const secondary = this._spaceOwnsCapture(this.activeTab) || ["studio", "calendar"].includes(this.activeTab);
      const capBtn = actions.createEl("button", {
        cls: "at-action-btn at-global-capture" + (secondary ? "" : " accent"),
        text: "+ Capture",
        attr: { title: secondary ? "Quick Capture" : "Quick Capture (n)" },
      });
      capBtn.addEventListener("click", () => this.openQuickCapture());
    }

    // Sync lives in the brand mark now (ambient status light + popover, see 16-experience-layer.js).

    // Profile monogram stays accessible even in single-space setups (#115 P1)
    if (hasProfile) {
      const profileName = String(s.greetingName || "").trim();
      const profileInitials =
        typeof CORE.getProfileInitials === "function"
          ? CORE.getProfileInitials(profileName)
          : profileName
          ? profileName
              .split(/[\s._-]+/)
              .filter(Boolean)
              .slice(0, 2)
              .map((w) => w[0].toUpperCase())
              .join("")
          : "AT";
      const profileBtn = actions.createEl("button", {
        cls: `at-action-btn at-profile-btn${this.activeTab === "profile" ? " active" : ""}`,
        attr: {
          type: "button",
          "data-action": "open-profile",
          "aria-label": profileName ? `${profileName} Profile & Studio Insights` : "Profile & Studio Insights",
          "aria-pressed": this.activeTab === "profile" ? "true" : "false",
          title: profileName ? `${profileName} · Profile & Studio Insights` : "Profile & Studio Insights",
        },
      });
      profileBtn.createSpan({ cls: "at-profile-avatar-glyph", text: profileInitials });
      profileBtn.addEventListener("click", () => {
        this.navigateToTab("profile", {
          origin: "bar",
          beforeRender: () => {
            this.profileSection = "overview";
          },
        });
      });
    }

    if (onCanvasTab) {
      const isCustomizing = Boolean(this.canvasEditMode);
      const custBtn = actions.createEl("button", {
        cls: `at-action-btn at-customize-btn${isCustomizing ? " is-active" : ""}`,
        attr: {
          type: "button",
          "data-action": "toggle-customize",
          title: `Customize Canvas Layout (${modPlus}⇧E)`,
          "aria-pressed": isCustomizing ? "true" : "false",
        },
      });
      if (typeof setAtButtonContent === "function") {
        setAtButtonContent(custBtn, "sliders", isCustomizing ? "Done" : "Customize", {
          size: 13,
          accent: isCustomizing,
        });
      } else {
        custBtn.setText(isCustomizing ? "Done" : "Customize");
      }
      custBtn.addEventListener("click", () => {
        if (typeof this.toggleCanvasEditMode === "function") {
          this.toggleCanvasEditMode();
        } else {
          this.canvasEditMode = !this.canvasEditMode;
          this.render({ preserveScroll: true });
        }
      });
    }

    const cfgBtn = actions.createEl("button", {
      cls: "at-action-btn at-cfg-btn",
      attr: {
        type: "button",
        title: isSingleSpace ? "Spaces & Settings · Press ? for shortcuts" : "Settings · Press ? for shortcuts",
        "aria-label": isSingleSpace ? "Spaces & Settings" : "Settings",
      },
    });
    mountAtIcon(cfgBtn, "settings", { size: 14.5 });
    cfgBtn.addEventListener("click", () => {
      this.app.setting.open();
      this.app.setting.openTabById("atelier-home");
    });

    const toolsBtn = actions.createEl("button", {
      cls: "at-action-btn at-tools-trigger",
      attr: { type: "button", "aria-expanded": "false", "aria-label": "Workspace tools", title: "Workspace tools" },
    });
    mountAtIcon(toolsBtn, "more", { size: 16 });
    toolsBtn.addEventListener("click", () => this._openWorkspaceTools(toolsBtn));
    this._registerCleanup(() => this._closeWorkspaceTools?.());

    // Per-Space first-visit guided setup banner (non-blocking, 1-click dismissible; never stacks behind active Tour)
    const showSetup = this._forceSpaceGuide || (s.onboardingCompleted &&
      (this.activeTab !== "calendar" || this.calMode === "tasks" || this.calMode === "habits"));
    if (!this._activeTour && showSetup && typeof renderSpaceGuidedSetupBanner === "function") {
      const guidedSpaceId =
        this.activeTab === "calendar" && this.calMode === "habits" ? "habits" : activeSpaceKey;
      const guideHost = shell.createDiv({ cls: "at-space-guide-host" });
      const mountedBanner = renderSpaceGuidedSetupBanner(guideHost, guidedSpaceId, this.plugin, this);
      if (!mountedBanner) guideHost.remove();
    }

    if (this.activeTab === "overview") this.renderOverview(shell, data);
    else if (String(this.activeTab || "").startsWith("canvas-")) {
      const ct = (s.customCanvasTabs || []).find((t) => t && t.id === this.activeTab);
      if (ct && typeof this.renderCustomCanvasTab === "function") this.renderCustomCanvasTab(shell, data, ct);
      else this.renderOverview(shell, data);
    } else if (this.activeTab === "calendar") this.renderCalendar(shell, data);
    else if (this.activeTab === "studio") this.renderStudio(shell, data);
    else if (this.activeTab === "library") this.renderLibrary(shell, data);
    else if (this.activeTab === "gallery") {
      if (this._galleryManageMode && typeof this.renderMediaManager === "function") {
        this.renderMediaManager(shell, data);
      } else {
        this.renderGallery(shell, data);
      }
    }
    else if (this.activeTab === "bookmarks") this.renderBookmarks(shell, data);
    else if (this.activeTab === "memos") this.renderMemos(shell, data);
    else if (this.activeTab === "profile") this.renderProfile?.(shell, data);
    else if (this.activeTab === "email") {
      if (typeof this.renderEmailTriage === "function") {
        this.renderEmailTriage(shell, { data, embedded: false });
      } else {
        this.renderEcosystem(shell, data);
      }
    } else if (this.activeTab === "ecosystem") this.renderEcosystem(shell, data);

    // Trigger background Homelab connector refresh ONLY when Homelab or homelab-vitals widget is active
    const shouldPollHomelab =
      this.activeTab === "ecosystem" ||
      (typeof this._getActiveCanvasWidgetTypes === "function" && this._getActiveCanvasWidgetTypes().has("homelab-vitals"));
    if (
      shouldPollHomelab &&
      Number(s.homelabPollIntervalMin ?? 5) > 0 &&
      Array.isArray(s.homelabConnectors) &&
      s.homelabConnectors.some((c) => c && c.enabled !== false && (c.url || c.type === "tailscale")) &&
      typeof this.plugin.refreshHomelabConnectors === "function"
    ) {
      this.plugin.refreshHomelabConnectors(false).catch(() => {});
    }
    this._pulseKey = "";

    // Shop-inspired compact-feather BottomScrollBlur scrim + subtle copper horizon hairline
    const bsb = root.createDiv({
      cls: "at-bottom-scroll-blur",
      attr: { "aria-hidden": "true", "data-visible": "false" },
    });
    bsb.createDiv({ cls: "at-bsb-scrim" });
    bsb.createDiv({ cls: "at-bsb-horizon" });

    // Bind Shop-grade directional alpha-mask scroll edge fades, viewport feathers, split resizers & semantic optical cover attrs (magnifier handled natively by Aperture)
    this._scrollFadeCtrl = bindAtelierScrollEdgeFades(root);
    this._viewportBlurCtrl = bindAtelierViewportEdgeBlurs(root, tsb, bsb);
    this._splitResizerCtrl =
      typeof bindAtelierSplitResizers === "function" ? bindAtelierSplitResizers(root, this) : null;
    this._enhanceOpticalMediaCards(root);

    if (prevScroll > 0) {
      requestAnimationFrame(() => {
        root.scrollTop = prevScroll;
        this._viewportBlurCtrl?.update();
      });
    } else if (opts.preserveScroll === false || !sameTab || !sameCalMode) {
      root.scrollTop = 0;
      this._viewportBlurCtrl?.update();
    }
  }
}
