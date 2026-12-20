
/* ==========================================================================
   ATELIER NATIVE EPUB READER — Apple Books × Kavita × Foliate-js Canvas
   Supports .epub natively via FileView, 5 themes + Reading Profiles, 4 fonts,
   full-text Find in Book, Bookmarks, Chapter Scrubber, Paragraph Focus Spotlight,
   Highlights/Underlines/Margin Notes/Task/Script-Idea popover & vault note sync.
   ========================================================================== */
class AtelierReaderView extends BaseFileView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.epub = null;
    this.epubPath = "";
    this.bookSlug = "";
    this.bookMeta = null;
    this._loadedPath = "";
    this.chapterIndex = 0;
    this.drawerOpen = false;
    this.drawerTab = "toc"; // "toc" | "highlights" | "bookmarks" | "search"
    this.appearOpen = false;
    this.quietMode = false;
    this.highlights = [];
    this.actionItems = [];
    this.bookmarks = [];
    this.chapterNotes = {};
    this.searchQuery = "";
    this.searchHits = [];
    this.blobUrls = [];
    this.activePopoverEl = null;
    this.activeFootnoteEl = null;
    this.stageEl = null;
    this.bodyEl = null;
    this.scrollSaveTimer = null;
    this._selTimer = null;
    this._readTick = null;
    this._readSessionStart = 0;
    this._lastNavDir = "";
    this._swipeLockUntil = 0;
    this._lastSwipeAt = 0;
    this._dismissedOverlayAt = 0;
    this._tapFlashTimer = null;
    this._stagePointerStart = null;
    this.backdropEl = null;
    this.tapFlashEl = null;
    this._chNoteTimer = null;
    this._pendingChNote = null;
    this._resizeObserver = null;
    this._spotlightEl = null;
    this._spotlightRaf = 0;
    this.ttsActive = false;
    this.ttsPaused = false;
    this.ttsRate = 1.0;
    this.ttsVoice = window.localStorage.getItem("atelier.reader.voice") || "";
    if (obsidianMod.Platform?.isMobile) this.localNarration = new AtelierLocalNarration();
    if (this.ttsVoice.startsWith("local:") && !this.localNarration?.ready) this.ttsVoice = "";
    this.narratorHost = obsidianMod.Platform?.isMobile ? window.localStorage.getItem("atelier.reader.host") || "" : "";
    if (obsidianMod.Platform?.isMobile && !this.narratorHost && this.ttsVoice.startsWith("kokoro:")) this.ttsVoice = "";
    this.narratorChoices = [["af_heart","Heart · US"],["am_michael","Michael · US"],["bf_emma","Emma · UK"],["bm_george","George · UK"]];
    this.kokoroKnown = this.ttsVoice.startsWith("kokoro:") ||
      window.localStorage.getItem("atelier.reader.kokoroReady") === "1" ||
      Boolean(this._getKokoroVerifiedInstall?.());
    if (obsidianMod.Platform?.isMobile) this.kokoroKnown = !!this.narratorHost;
    this.refreshVoices = () => { if (this.ttsActive) this.renderTtsBar(); };
    this.ttsNodes = [];
    this.ttsIdx = 0;
    this.ttsSentences = [];
    this.ttsSentenceIndex = 0;
    this.ttsCharIndex = 0;
    this._ttsContinueNext = false;
    this.listenState = null;
    this._listenPersistTimer = null;
    this._pendingListenResume = null;
    this.kbdHelpOpen = false;
    this.ttsBarEl = null;
    this.ttsBtn = null;
    this.aaBtn = null;
    this.quietBtn = null;
    this.scrubTicksEl = null;
    this.scrubTooltipEl = null;
    this._scrubTipTimer = null;
    this._chapterWordCount = 0;
    this.kbdBarEl = null;
    this.readerTimerEl = null;
    this._onKeyDown = (e) => this.handleKeyDown(e);
    this._onDocMouseUp = (e) => {
      if (e.target && e.target.closest && e.target.closest(".at-hl-popover")) return;
      if (!this.bodyEl || this.app.workspace.activeLeaf?.view !== this) return;
      setTimeout(() => this.handleSelectionChange(), 20);
    };
    this._onSelectionChange = () => {
      if (!this.bodyEl || this.app.workspace.activeLeaf?.view !== this) return;
      if (this._selTimer) clearTimeout(this._selTimer);
      this._selTimer = setTimeout(() => {
        const sel = window.getSelection();
        if (!sel || sel.isCollapsed) return;
        if (this.bodyEl.contains(sel.anchorNode) && this.bodyEl.contains(sel.focusNode)) {
          this.handleSelectionChange();
        }
      }, 220);
    };
    this._onDocClick = (e) => {
      if (this.appearOpen && !e.target.closest(".at-reader-appear-pop") && !e.target.closest(".at-reader-aa-btn")) {
        this.appearOpen = false;
        this._dismissedOverlayAt = Date.now();
        this.aaBtn?.blur();
        this.renderChromeState();
      }
      if (this.activePopoverEl && !e.target.closest(".at-hl-popover") && !e.target.closest(".at-hl")) {
        this._dismissedOverlayAt = Date.now();
        this.dismissSelectionPopover();
      }
      if (this.activeFootnoteEl && !e.target.closest(".at-fn-popover")) {
        this._dismissedOverlayAt = Date.now();
        this.dismissFootnotePopover();
      }
    };
  }

  getViewType() {
    return VIEW_TYPE_READER;
  }

  getDisplayText() {
    return this.bookMeta?.title || this.epub?.title || this.file?.basename || "Reader";
  }

  getIcon() {
    return "book-open";
  }

  canAcceptExtension(ext) {
    const low = String(ext || "").toLowerCase();
    return ["epub", "txt", "html", "htm", "fb2", "cbz", "md"].includes(low);
  }

  async onOpen() {
    window.speechSynthesis?.addEventListener?.("voiceschanged", this.refreshVoices);
    window.addEventListener("keydown", this._onKeyDown);
    document.addEventListener("mousedown", this._onDocClick);
    document.addEventListener("mouseup", this._onDocMouseUp);
    document.addEventListener("selectionchange", this._onSelectionChange);
    this._readSessionStart = Date.now();
    if (typeof MutationObserver !== "undefined" && document.body) {
      this._apertureObserver = new MutationObserver(() => {
        if (this.rootEl && this.rootEl.isConnected) {
          this.applyThemeClasses(this.rootEl);
        }
      });
      this._apertureObserver.observe(document.body, {
        attributes: true,
        attributeFilter: ["data-ap-reader-spotlight"],
      });
    }
    this._readTick = setInterval(() => {
      if (!document.hidden && this.app.workspace.activeLeaf?.view === this && this.epub) {
        this.recordReadingMinutes(1);
      }
    }, 60000);
  }

  async onClose() {
    this.localNarration?.close();
    this.audioJob = null;
    window.speechSynthesis?.removeEventListener?.("voiceschanged", this.refreshVoices);
    await this.flushPendingChapterNote();
    if (this._listenPersistTimer) {
      clearTimeout(this._listenPersistTimer);
      this._listenPersistTimer = null;
    }
    if (this.ttsActive && this.listenState) {
      this.listenState = Object.assign({}, this.listenState, {
        active: false,
        paused: true,
        resumable: true,
        voice: this.ttsVoice || "",
        chapter_index: this.chapterIndex,
        chapter_label: this.currentChapterLabel?.() || this.listenState.chapter_label || "",
        paragraph_index: this.ttsIdx,
        paragraph_total: this.ttsNodes?.length || this.listenState.paragraph_total || 0,
        updated_ms: Date.now(),
      });
      if (this.bookMeta) this.bookMeta.listen = this.listenState;
    }
    if (this.scrollSaveTimer) {
      clearTimeout(this.scrollSaveTimer);
      this.scrollSaveTimer = null;
    }
    if (this.epub && this.bookSlug) {
      await this.saveReadingState(null, { immediateSync: true }).catch(() => {});
    }
    window.removeEventListener("keydown", this._onKeyDown);
    document.removeEventListener("mousedown", this._onDocClick);
    document.removeEventListener("mouseup", this._onDocMouseUp);
    document.removeEventListener("selectionchange", this._onSelectionChange);
    if (this._selTimer) clearTimeout(this._selTimer);
    if (this._scrubTipTimer) clearTimeout(this._scrubTipTimer);
    if (this._tapFlashTimer) {
      clearTimeout(this._tapFlashTimer);
      this._tapFlashTimer = null;
    }
    if (this._chNoteTimer) {
      clearTimeout(this._chNoteTimer);
      this._chNoteTimer = null;
    }
    if (this._spotlightRaf) {
      cancelAnimationFrame(this._spotlightRaf);
      this._spotlightRaf = 0;
    }
    if (this._scrollFadeCtrl) {
      try { this._scrollFadeCtrl.destroy(); } catch (_) {}
      this._scrollFadeCtrl = null;
    }
    if (this._resizeObserver) {
      try { this._resizeObserver.disconnect(); } catch (_) {}
      this._resizeObserver = null;
    }
    if (this._apertureObserver) {
      try { this._apertureObserver.disconnect(); } catch (_) {}
      this._apertureObserver = null;
    }
    if (this._readTick) {
      clearInterval(this._readTick);
      this._readTick = null;
    }
    if (this._readSessionStart && Date.now() - this._readSessionStart >= 30000 && this.epub) {
      this.recordReadingMinutes(1);
    }
    this.stopListen(false, { preserve: true, persist: false });
    this._syncAudioPill();
    this.revokeBlobs();
    this.dismissSelectionPopover();
    this.dismissFootnotePopover();
    this.closeImageLightbox();
  }

  _syncStudioReadingStateCache(slug, entry) {
    if (!slug || !entry || typeof this.app?.workspace?.getLeavesOfType !== "function") return;
    try {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)) {
        const view = leaf?.view;
        if (!view) continue;
        view._storeCache?.delete?.(READING_STATE_PATH);
        if (view._cachedData && typeof view._cachedData === "object") {
          if (!view._cachedData.readingState || typeof view._cachedData.readingState !== "object") {
            view._cachedData.readingState = { books: {} };
          }
          if (!view._cachedData.readingState.books || typeof view._cachedData.readingState.books !== "object") {
            view._cachedData.readingState.books = {};
          }
          view._cachedData.readingState.books[slug] = Object.assign({}, entry);
        }
      }
    } catch (_) {}
  }

  async recordReadingMinutes(deltaMin = 1) {
    if (!deltaMin || deltaMin <= 0) return;
    await this.plugin.serializeReadingStateWrite(async () => {
      try {
        const state = await this.loadReadingState();
        if (!state.readingLog || typeof state.readingLog !== "object") state.readingLog = {};
        const todayKey = window.moment().format("YYYY-MM-DD");
        state.readingLog[todayKey] = Math.round(Number(state.readingLog[todayKey] || 0) + deltaMin);
        if (this.bookSlug && state.books && state.books[this.bookSlug]) {
          const nowMs = Date.now();
          const nowStr =
            typeof window !== "undefined" && window.moment
              ? window.moment(nowMs).format("YYYY-MM-DD HH:mm:ss")
              : new Date(nowMs).toISOString();
          state.books[this.bookSlug].last_opened = nowStr;
          state.books[this.bookSlug].last_opened_ms = nowMs;
          if (this.bookMeta && typeof this.bookMeta === "object") {
            this.bookMeta.last_opened = nowStr;
            this.bookMeta.last_opened_ms = nowMs;
          }
          this._syncStudioReadingStateCache(this.bookSlug, state.books[this.bookSlug]);
        }
        this.plugin.recordSelfWrite(READING_STATE_PATH);
        await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
        await this.app.vault.adapter.write(READING_STATE_PATH, JSON.stringify(state, null, 2));
        this.plugin.queueReadingStateSync();
      } catch (_) {}
    });
  }

  revokeBlobs() {
    for (const u of this.blobUrls) {
      try {
        URL.revokeObjectURL(u);
      } catch (_) {}
    }
    this.blobUrls = [];
  }

  async onLoadFile(file) {
    this.file = file;
    this.epubPath = file.path;
    this.bookSlug = this.bookSlug || file.basename.replace(/\.(epub|txt|html?|fb2|cbz|md)$/i, "");
    if (this._loadedPath === file.path && this.epub) {
      if (Number.isInteger(this._requestedChapter) && this._requestedChapter !== this.chapterIndex) {
        await this.goToChapter(this._requestedChapter);
      } else {
        await this.saveReadingState(null, { immediateSync: true });
      }
      return;
    }
    await this.loadBookFromPath(file.path, {
      slug: this.bookSlug,
      ...(Number.isInteger(this._requestedChapter) ? { chapterIndex: this._requestedChapter } : {}),
    });
  }

  async setState(state, result) {
    if (state) {
      if (state.bookMeta) this.bookMeta = state.bookMeta;
      if (state.slug) this.bookSlug = state.slug;
      this._requestedChapter = Number.isInteger(state.chapterIndex) ? state.chapterIndex : undefined;
    }
    if (super.setState) await super.setState(state, result);
    if (state && (state.epubPath || state.file)) {
      const target = state.epubPath || state.file;
      this.epubPath = target;
      this.bookSlug = state.slug || this.bookSlug || target.split("/").pop().replace(/\.(epub|txt|html?|fb2|cbz|md)$/i, "");
      if (this._loadedPath !== target || !this.epub) {
        await this.loadBookFromPath(target, state);
      } else if (Number.isInteger(state.chapterIndex) && state.chapterIndex !== this.chapterIndex) {
        await this.goToChapter(state.chapterIndex);
      } else {
        await this.saveReadingState(null, { immediateSync: true });
      }
    }
    if (state?.resumeListen && this.epub) {
      await this.resumeListening();
    }
  }

  getState() {
    return {
      file: this.epubPath,
      epubPath: this.epubPath,
      slug: this.bookSlug,
      bookMeta: this.bookMeta,
    };
  }

  async loadReadingState() {
    try {
      if (await this.app.vault.adapter.exists(READING_STATE_PATH)) {
        const parsed = JSON.parse(await this.app.vault.adapter.read(READING_STATE_PATH));
        if (parsed && typeof parsed === "object") {
          if (!parsed.books || typeof parsed.books !== "object") parsed.books = {};
          return parsed;
        }
      }
    } catch (_) {}
    return { books: {} };
  }

  async saveReadingState(scrollRatio = null, opts = {}) {
    if (!this.bookSlug || !this.epub) return;
    const liveRatio =
      typeof scrollRatio === "number" && Number.isFinite(scrollRatio)
        ? Math.max(0, Math.min(1, scrollRatio))
        : this.getScrollRatio();
    const snapChapter = this.chapterIndex;
    await this.plugin.serializeReadingStateWrite(async () => {
      try {
        const state = await this.loadReadingState();
        const prev = state.books[this.bookSlug] && typeof state.books[this.bookSlug] === "object" ? state.books[this.bookSlug] : {};
        const total = Math.max(1, this.epub.spine.length);
        const pct = Math.max(1, Math.min(100, Math.round(((snapChapter + liveRatio) / total) * 100)));
        const nowMs = Date.now();
        const nowStr =
          typeof window !== "undefined" && window.moment
            ? window.moment(nowMs).format("YYYY-MM-DD HH:mm:ss")
            : new Date(nowMs).toISOString();
        const nextStatus = pct >= 99 ? "finished" : "reading";
        const finishedAt =
          nextStatus === "finished"
            ? prev.finished_at || (typeof window !== "undefined" && window.moment ? window.moment(nowMs).format("YYYY-MM-DD") : new Date(nowMs).toISOString().slice(0, 10))
            : prev.finished_at || "";
        const nextEntry = Object.assign({}, prev, {
          slug: this.bookSlug,
          title: this.bookMeta?.title || this.epub.title,
          author: this.bookMeta?.author || this.epub.author || "",
          epub_path: this.epubPath,
          cover_path: this.bookMeta?.cover_path || prev.cover_path || "",
          vault_note_path: this.bookMeta?.vault_note_path || prev.vault_note_path || "",
          chapter_index: snapChapter,
          scroll_ratio: Number(liveRatio.toFixed(3)),
          progress: pct,
          status: nextStatus,
          last_opened: nowStr,
          last_opened_ms: nowMs,
          ...(finishedAt ? { finished_at: finishedAt } : {}),
          highlights: this.highlights,
          actionItems: this.actionItems,
          bookmarks: this.bookmarks,
          chapter_notes: this.chapterNotes,
        });
        if (this.listenState) nextEntry.listen = this.listenState;
        else delete nextEntry.listen;
        state.books[this.bookSlug] = nextEntry;
        if (this.bookMeta && typeof this.bookMeta === "object") {
          this.bookMeta.last_opened = nowStr;
          this.bookMeta.last_opened_ms = nowMs;
          this.bookMeta.progress = pct;
          if (this.listenState) this.bookMeta.listen = this.listenState;
          else delete this.bookMeta.listen;
        }
        this._syncStudioReadingStateCache(this.bookSlug, state.books[this.bookSlug]);
        this.plugin.recordSelfWrite(READING_STATE_PATH);
        await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
        await this.app.vault.adapter.write(READING_STATE_PATH, JSON.stringify(state, null, 2));
        if (opts && opts.immediateSync) {
          if (typeof this.plugin.refreshStudioViews === "function") {
            this.plugin.refreshStudioViews();
          } else if (typeof this.plugin.refreshOpenViews === "function") {
            this.plugin.refreshOpenViews(true, false, [READING_STATE_PATH]);
          }
        } else if (!opts?.skipRefresh) {
          this.plugin.queueReadingStateSync?.();
        }
      } catch (_) {}
    });
  }

  async flushPendingChapterNote(opts = {}) {
    if (this._chNoteTimer) {
      clearTimeout(this._chNoteTimer);
      this._chNoteTimer = null;
    }
    const pending = this._pendingChNote;
    this._pendingChNote = null;
    if (!pending) return;
    const { chKey, chLbl, val, statusEl } = pending;
    if (val) this.chapterNotes[chKey] = val;
    else delete this.chapterNotes[chKey];
    await this.saveReadingState();
    if (val) await this.syncChapterNoteToVaultNote(chLbl, val);
    if (statusEl?.isConnected) {
      statusEl.setText(val ? "Synced" : "Cleared");
    }
    if (opts.showNotice && val) {
      new Notice(`Chapter note saved to Book Note (${chLbl}).`);
    }
  }

  async loadBookFromPath(epubPath, opts = {}) {
    const root = this.contentEl;
    root.empty();
    root.addClass("atelier-reader-root");
    root.createDiv({ cls: "at-reader-loading", text: "Opening book..." });

    try {
      const det =
        typeof EPUB_CORE.detectBookFormat === "function"
          ? EPUB_CORE.detectBookFormat(epubPath)
          : { format: "epub", supported: true, message: "" };
      if (!det.supported) {
        throw new Error(det.message || "Unsupported book format.");
      }
      let rawData = null;
      if (typeof this.app.vault.adapter.readBinary === "function") {
        try {
          rawData = await this.app.vault.adapter.readBinary(epubPath);
        } catch (binErr) {
          if (det.format === "epub" || det.format === "cbz") throw binErr;
        }
      }
      if (!rawData && typeof this.app.vault.adapter.read === "function") {
        rawData = await this.app.vault.adapter.read(epubPath);
      }
      this.epub =
        typeof EPUB_CORE.openBook === "function"
          ? await EPUB_CORE.openBook(rawData, epubPath)
          : await EPUB_CORE.openEpub(rawData);
      this._loadedPath = epubPath;

      if (!this.bookMeta) {
        try {
          const catPath = "3-resources/Integrations/Synced/books-catalog.json";
          if (await this.app.vault.adapter.exists(catPath)) {
            const cat = JSON.parse(await this.app.vault.adapter.read(catPath));
            const found = (cat.books || []).find((b) => b.slug === this.bookSlug || b.local_epub_path === epubPath);
            if (found) {
              this.bookMeta = found;
              if (found.slug) this.bookSlug = found.slug;
            }
          }
        } catch (_) {}
      }
      if (!this.bookMeta) {
        this.bookMeta = {
          slug: this.bookSlug,
          title: this.epub.title,
          author: this.epub.author,
          local_epub_path: epubPath,
          vault_note_path: "",
        };
      }

      const rstate = await this.loadReadingState();
      const h8 = this.bookSlug && this.bookSlug.includes("-") ? this.bookSlug.split("-").pop() : "";
      const h8Match = !rstate.books[this.bookSlug] && h8.length === 6
        ? Object.entries(rstate.books).find(([k]) => k.endsWith(`-${h8}`))
        : null;
      if (h8Match && h8Match[0]) this.bookSlug = h8Match[0];
      const saved = rstate.books[this.bookSlug] || (h8Match ? h8Match[1] : null) || {};
      this.highlights = Array.isArray(saved.highlights) ? saved.highlights : [];
      this.actionItems = Array.isArray(saved.actionItems) ? saved.actionItems : [];
      this.bookmarks = Array.isArray(saved.bookmarks) ? saved.bookmarks : [];
      this.chapterNotes = saved.chapter_notes && typeof saved.chapter_notes === "object" ? saved.chapter_notes : {};
      this.listenState = saved.listen && typeof saved.listen === "object" ? Object.assign({}, saved.listen) : null;
      if (this.bookMeta) {
        if (this.listenState) this.bookMeta.listen = this.listenState;
        else delete this.bookMeta.listen;
      }
      const savedListen =
        this.listenState && (this.listenState.active || this.listenState.resumable || this.listenState.paused)
          ? this.listenState
          : null;
      const resumeListen = Boolean(opts.resumeListen && savedListen);
      const savedListenChapter =
        savedListen && Number.isInteger(Number(savedListen.chapter_index)) ? Number(savedListen.chapter_index) : null;
      if (this.bookMeta && !this.bookMeta.vault_note_path && saved.vault_note_path) {
        this.bookMeta.vault_note_path = saved.vault_note_path;
      }
      const initialChapter = Number.isInteger(opts.chapterIndex)
        ? opts.chapterIndex
        : resumeListen && savedListenChapter != null
        ? savedListenChapter
        : Number.isInteger(saved.chapter_index)
        ? saved.chapter_index
        : Math.min(this.findFirstReadableSpineIndex(), Math.max(0, this.epub.spine.length - 1));
      this.chapterIndex = Math.max(0, Math.min(this.epub.spine.length - 1, initialChapter));
      this._pendingListenResume = savedListen
        ? { autoplay: resumeListen, paragraphIndex: Math.max(0, Number(savedListen.paragraph_index) || 0) }
        : null;

      // Stamp last_opened + last_opened_ms immediately on open so Continue Reading reflects this book right away
      await this.saveReadingState(saved.scroll_ratio || 0, { immediateSync: true });
      await this.renderReaderShell(saved.scroll_ratio || 0);
      await this.saveReadingState(saved.scroll_ratio || 0, { immediateSync: true });
      this._restoreListenSession();
    } catch (err) {
      root.empty();
      const box = root.createDiv({ cls: "at-reader-loading" });
      box.createEl("h3", { text: "Could not open book" });
      box.createEl("p", { text: String(err.message || err) });
      const back = box.createEl("button", { cls: "at-action-btn accent", attr: { type: "button" } });
      setAtButtonContent(back, "arrow-left", "Back to Books", { size: 13 });
      back.addEventListener("click", () => this.plugin.activateStudioView("library", true));
    }
  }

  findFirstReadableSpineIndex() {
    if (!this.epub || !this.epub.spine.length) return 0;
    if (this.epub.format === "cbz") return 0;
    const idx = this.epub.spine.findIndex((s) => !/cover|title|copyright|colophon|toc|nav/i.test(s.href || s.id || ""));
    return idx >= 0 ? idx : 0;
  }

  openConvertToMarkdownDialog() {
    if (!this.epub) return;
    if (this.appearOpen) {
      this.appearOpen = false;
      this.aaBtn?.blur();
      this.renderChromeState();
    }
    if (typeof openAtelierBookToMarkdownModal === "function") {
      openAtelierBookToMarkdownModal(this.app, this.plugin, {
        book: this.getEffectiveBookMeta(),
        sourcePath: this.epubPath,
        openedBook: this.epub,
      });
    } else {
      new Notice("Markdown converter unavailable in this build.");
    }
  }

  currentChapterLabel(idx = this.chapterIndex) {
    if (!this.epub) return "";
    const sp = this.epub.spine[idx];
    if (!sp) return "";
    const hit = this.epub.toc.find((t) => t.fullPath === sp.fullPath);
    return hit ? String(hit.label || "").replace(/[,\s]+$/, "") : `Section ${idx + 1}`;
  }

  isCurrentBookmarked() {
    return this.bookmarks.some((b) => b.chapterIndex === this.chapterIndex);
  }

  isApertureManagingReaderSpotlight() {
    return document.body?.getAttribute?.("data-ap-reader-spotlight") === "1";
  }

  supportsSpread() {
    const css = this.contentEl?.ownerDocument?.defaultView?.CSS;
    return css?.supports?.("column-count", "2") && css.supports("column-fill", "auto");
  }

  applyThemeClasses(root) {
    const s = this.plugin.settings;
    const paneW = root.clientWidth || 0;
    const effectiveLayout = s.readerLayout === "spread" && this.supportsSpread() && (paneW === 0 || paneW > 860) ? "spread" : "scroll";
    root.dataset.theme = s.readerTheme || "noir";
    root.dataset.font = s.readerFont || "serif";
    root.dataset.width = s.readerWidth || "classic";
    root.dataset.layout = effectiveLayout;
    root.dataset.align = s.readerAlign || "left";
    root.toggleClass("quiet", this.quietMode);
    const useNativeSpotlight = Boolean(s.readerFocusSpotlight) && !this.isApertureManagingReaderSpotlight();
    root.toggleClass("focus-spotlight", useNativeSpotlight);
    root.style.setProperty("--at-reader-size", `${s.readerFontSize || 18}px`);
    root.style.setProperty("--at-reader-lh", String(s.readerLineHeight || 1.75));
    this.updateParagraphSpotlight();
    if (this._scrollFadeCtrl) this._scrollFadeCtrl.refresh();
  }

  updateParagraphSpotlight(preferredEl = null) {
    if (this._spotlightEl) {
      this._spotlightEl.classList.remove("at-focus-active");
      this._spotlightEl.style.opacity = "";
      this._spotlightEl = null;
    }
    if (!this.plugin.settings.readerFocusSpotlight || this.isApertureManagingReaderSpotlight() || !this.bodyEl || !this.stageEl) return;
    let target = null;
    if (preferredEl && this.bodyEl.contains(preferredEl)) {
      target = preferredEl;
    } else {
      const blocks = Array.from(this.bodyEl.querySelectorAll("p, blockquote, li")).filter((el) => {
        if (el.parentElement?.closest("blockquote, li")) return false;
        return (el.textContent || "").trim().length > 0;
      });
      if (blocks.length === 0) return;
      const stageRect = this.stageEl.getBoundingClientRect();
      const focusY = stageRect.top + Math.min(180, Math.max(48, stageRect.height * 0.26));
      let bestDist = Infinity;
      for (const el of blocks) {
        const r = el.getBoundingClientRect();
        if (r.height === 0 && r.width === 0) continue;
        if (r.bottom < stageRect.top + 4 || r.top > stageRect.bottom - 4) continue;
        const midY = r.top + Math.min(r.height * 0.35, 60);
        const dist = Math.abs(midY - focusY);
        if (dist < bestDist) {
          bestDist = dist;
          target = el;
        }
      }
      if (!target) target = blocks[0];
    }
    if (target) {
      target.classList.add("at-focus-active");
      target.style.opacity = "1";
      this._spotlightEl = target;
    }
  }

  updateTopBarCounts() {
    if (this.tocBtn) {
      const n = this.highlights.length + this.bookmarks.length;
      const menuIco = typeof AT_ICONS !== "undefined" && AT_ICONS.menu ? "menu" : "layout-list";
      setAtButtonContent(this.tocBtn, menuIco, `Contents${n ? ` · ${n}` : ""}`, { size: 13 });
    }
    if (this.bmBtn) {
      const on = this.isCurrentBookmarked();
      this.bmBtn.toggleClass("active", on);
      setAtButtonContent(this.bmBtn, on ? "star-filled" : "star", on ? "Saved" : "Bookmark", {
        size: 13,
        filled: on,
      });
    }
    this.renderScrubberTicks();
  }

  _normalizeReaderHlColor(raw) {
    if (typeof CORE !== "undefined" && typeof CORE.normalizeHighlightColor === "function") {
      return CORE.normalizeHighlightColor(raw);
    }
    const k = String(raw || "").trim().toLowerCase().replace(/^at-hl-/, "").replace(/^hl-/, "");
    const allowed = new Set([
      "amber", "gold", "yellow", "orange", "sage", "green",
      "blue", "sky", "rose", "pink", "violet", "purple", "underline",
    ]);
    return allowed.has(k) ? k : "amber";
  }

  renderScrubberTicks() {
    if (!this.scrubTicksEl || !this.epub) return;
    this.scrubTicksEl.empty();
    const total = Math.max(1, this.epub.spine.length);
    const pctFor = (idx) => (total > 1 ? Math.max(0.5, Math.min(99.5, (idx / (total - 1)) * 100)) : 50);

    const hlByChap = new Map();
    for (const hl of this.highlights) {
      const ci = Number.isInteger(hl.chapterIndex) ? hl.chapterIndex : 0;
      const entry = hlByChap.get(ci) || { count: 0, colors: {} };
      entry.count += 1;
      const col = this._normalizeReaderHlColor(hl.color);
      entry.colors[col] = (entry.colors[col] || 0) + 1;
      hlByChap.set(ci, entry);
    }
    for (const [ci, info] of hlByChap.entries()) {
      const domColor = Object.entries(info.colors).sort((a, b) => b[1] - a[1])[0]?.[0] || "amber";
      const tick = this.scrubTicksEl.createSpan({
        cls: `at-scrub-tick hl-${domColor}`,
        attr: { "data-hl-color": domColor },
      });
      tick.style.left = `${pctFor(ci).toFixed(2)}%`;
      tick.style.height = info.count >= 4 ? "9px" : info.count >= 2 ? "7px" : "5px";
    }

    const bmChaps = new Set(this.bookmarks.map((b) => (Number.isInteger(b.chapterIndex) ? b.chapterIndex : 0)));
    for (const ci of bmChaps) {
      const notch = this.scrubTicksEl.createSpan({ cls: "at-scrub-bm" });
      notch.style.left = `${pctFor(ci).toFixed(2)}%`;
    }
  }

  showScrubPreview(idx) {
    if (!this.scrubTooltipEl || !this.epub) return;
    if (this._scrubTipTimer) {
      clearTimeout(this._scrubTipTimer);
      this._scrubTipTimer = null;
    }
    const total = Math.max(1, this.epub.spine.length);
    const clamped = Math.max(0, Math.min(total - 1, Number(idx) || 0));
    const railPct = total > 1 ? (clamped / (total - 1)) * 100 : 50;
    const bookPct = Math.max(1, Math.min(100, Math.round(((clamped + 1) / total) * 100)));
    const label = this.currentChapterLabel(clamped);
    this.scrubTooltipEl.setText(`Ch ${clamped + 1} · ${label} · ${bookPct}%`);
    this.scrubTooltipEl.style.left = `${Math.max(10, Math.min(90, railPct)).toFixed(1)}%`;
    this.scrubTooltipEl.addClass("visible");
  }

  hideScrubPreview(delayMs = 160) {
    if (!this.scrubTooltipEl) return;
    if (this._scrubTipTimer) clearTimeout(this._scrubTipTimer);
    this._scrubTipTimer = setTimeout(() => {
      this._scrubTipTimer = null;
      this.scrubTooltipEl?.removeClass("visible");
    }, delayMs);
  }

  renderChromeState() {
    if (this.drawerEl) {
      this.drawerEl.toggleClass("open", this.drawerOpen);
      this.drawerEl.inert = !this.drawerOpen;
      this.drawerEl.setAttribute("aria-hidden", String(!this.drawerOpen));
      if (!this.drawerOpen && this.drawerEl.contains(document.activeElement)) {
        document.activeElement?.blur?.();
      }
    }
    if (this.appearPopEl) {
      this.appearPopEl.toggleClass("open", this.appearOpen);
      this.appearPopEl.inert = !this.appearOpen;
      this.appearPopEl.setAttribute("aria-hidden", String(!this.appearOpen));
      if (!this.appearOpen && this.appearPopEl.contains(document.activeElement)) {
        document.activeElement?.blur?.();
      }
    }
    if (this.backdropEl) {
      const anyOverlay = Boolean(this.drawerOpen || this.appearOpen);
      this.backdropEl.toggleClass("open", anyOverlay);
      this.backdropEl.toggleClass("is-drawer", Boolean(this.drawerOpen));
      this.backdropEl.toggleClass("is-appear", Boolean(this.appearOpen && !this.drawerOpen));
      this.backdropEl.inert = !anyOverlay;
      this.backdropEl.setAttribute("aria-hidden", "true");
    }
    if (this.kbdBarEl) {
      this.kbdBarEl.toggleClass("open", this.kbdHelpOpen);
      this.kbdBarEl.setAttribute("aria-hidden", String(!this.kbdHelpOpen));
    }
    if (this.tocBtn) {
      this.tocBtn.toggleClass("active", this.drawerOpen);
      this.tocBtn.setAttribute("aria-expanded", String(this.drawerOpen));
    }
    if (this.aaBtn) {
      this.aaBtn.toggleClass("active", this.appearOpen);
      this.aaBtn.setAttribute("aria-expanded", String(this.appearOpen));
    }
    if (this.quietBtn) {
      this.quietBtn.toggleClass("active", this.quietMode);
      this.quietBtn.setText(this.quietMode ? "Exit Quiet" : "Quiet");
    }
    if (this.ttsBtn) {
      this.ttsBtn.toggleClass("active", this.ttsActive);
      this.ttsBtn.setText(this.ttsActive ? "Listening" : "Listen");
    }
    if (this.contentEl) this.applyThemeClasses(this.contentEl);
    this.updateTopBarCounts();
  }

  toggleListen() {
    if (this.comparison || this.narratorModal) return;
    if (this.narrationSearch) return this.stopListen();
    this.audioCheck = null;

    if (this.ttsActive) {
      if (this.ttsPaused) {
        this.ttsPaused = false;
        if (this.listenState) {
          this.listenState = this._listenSnapshot({ active: true, paused: false });
          this._persistListenState(true);
        }
        if (this.restartSpeech) return this.speakCurrentParagraph();
        if (this.voiceAudio) this.voiceAudio.play().catch(this.voiceAudio.onerror);
        else if (this.utterance) window.speechSynthesis.resume();
        this.renderTtsBar();
        this._syncAudioPill();
      } else {
        this.ttsPaused = true;
        if (this.utterance) window.speechSynthesis.pause();
        this.voiceAudio?.pause();
        if (this.listenState) {
          this.listenState = this._listenSnapshot({ active: true, paused: true });
          this._persistListenState(true);
        }
        this.renderTtsBar();
        this._syncAudioPill();
      }
      return;
    }
    this.startListen(0);
  }

  narrationBlocks(root, firstOnly = false) {
    const blocks = [];
    let buffer = "";
    const flush = el => {
      let text = buffer.replace(/\s+/g, " ").trim();
      buffer = "";
      while (text) {
        let end = text.length;
        if (end > 900) {
          const head = text.slice(0, 900);
          end = Math.max(head.lastIndexOf(". "), head.lastIndexOf("? "), head.lastIndexOf("! ")) + 1;
          if (end < 350) end = head.lastIndexOf(" ");
          if (end <= 0) end = /[\uD800-\uDBFF]/.test(head[899]) ? 899 : 900;
        }
        const part = text.slice(0, end).trim();
        if (/[\p{L}\p{N}]/u.test(part)) blocks.push({el, text: part});
        if (firstOnly && blocks.length) return;
        text = text.slice(end).trimStart();
      }
    };
    const walk = (node, owner) => {
      for (const child of node.childNodes) {
        if (firstOnly && blocks.length) return;
        if (child.nodeType === 3) { buffer += child.nodeValue; continue; }
        if (child.nodeType !== 1 || child.matches('script,style,noscript,template,svg,button,[hidden],[aria-hidden="true"]')) continue;
        if (child.matches("br,hr")) { flush(owner); continue; }
        if (child.matches("p,div,section,article,aside,header,footer,h1,h2,h3,h4,h5,h6,blockquote,li,dt,dd,figcaption,pre,td,th,figure,nav,main")) {
          flush(owner);
          walk(child, child);
          flush(child);
        } else walk(child, owner);
      }
    };
    walk(root, root);
    flush(root);
    return blocks;
  }

  async findNarration(continuing) {
    const book = this.epub, from = this.chapterIndex;
    const token = this.narrationSearch = {};
    if (this.ttsBtn) this.ttsBtn.setText("Finding text…");
    const current = () => this.narrationSearch === token && book === this.epub && from === this.chapterIndex;
    let failed = false;
    try {
      const preview = this.bodyEl.ownerDocument.createElement("article");
      for (let i = from + 1; i < (book?.spine.length || 0); i++) {
        let html;
        try { html = await book.getChapterHtml(i); }
        catch { if (!current()) return; failed = true; continue; }
        if (!current()) return;
        preview.replaceChildren();
        EPUB_CORE.renderSanitizedInto(preview, html);
        if (!this.narrationBlocks(preview, true).length) continue;
        this._ttsContinueNext = true;
        await this.goToChapter(i);
        return;
      }
      if (!current()) return;
      this.stopListen();
      if (failed) new Notice("Some sections couldn't be opened. Try reopening the book.");
      else if (!continuing) new Notice(from > 0
        ? "No text from here to the end. Try an earlier chapter."
        : "This book has no readable text layer. Scanned pages need text recognition (OCR) before listening.");
    } catch {
      if (this.epub === book) {
        this.stopListen();
        new Notice("Couldn't open the next section for narration.");
      }
    } finally {
      if (this.narrationSearch === token) this.narrationSearch = null;
    }
  }

  startListen(startIdx = 0, continuing = false, opts = {}) {
    if (!this.bodyEl || typeof window === "undefined") return;
    this.stopListen(false, { preserve: true, persist: false });
    if (typeof this.app?.workspace?.getLeavesOfType === "function") {
      for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE_READER)) {
        const other = leaf?.view;
        if (!other || other === this || !other.ttsActive) continue;
        other.ttsPaused = true;
        other.utterance && window.speechSynthesis?.pause?.();
        other.voiceAudio?.pause?.();
        if (other.listenState) {
          other.listenState = other._listenSnapshot({ active: false, paused: true, resumable: true });
          other._persistListenState(true);
        }
        other.renderTtsBar?.();
      }
    }
    const blocks = this.narrationBlocks(this.bodyEl);
    if (!blocks.length) return this.findNarration(continuing);
    this.ttsNodes = blocks;
    this.audioPrefix = this.chapterAudioPrefix();
    const saved = this.savedNarrators();
    const preference = window.localStorage.getItem("atelier.reader.voice") || "";
    if (preference.startsWith("saved:") || (!preference && (obsidianMod.Platform?.isMobile || !window.speechSynthesis))) {
      const match = saved.find(([id]) => preference === "saved:" + id) || saved[0];
      this.ttsVoice = match ? "saved:" + match[0] : "";
      if (!match && preference && !continuing && window.speechSynthesis) new Notice("No saved audio for this chapter. Using the device voice.");
    }
    this.ttsIdx = Math.max(0, Math.min(blocks.length - 1, startIdx));
    this.ttsActive = true;
    this.ttsPaused = opts.autoplay === false;
    this.restartSpeech = this.ttsPaused;
    this.listenState = this._listenSnapshot({ active: true, paused: this.ttsPaused, resumable: true });
    this.renderChromeState();
    this.renderTtsBar();
    this._persistListenState(true);
    if (!window.speechSynthesis && !this.ttsVoice && !continuing) {
      this.ttsPaused = true;
      this.restartSpeech = true;
      if (this.listenState) {
        this.listenState = this._listenSnapshot({ active: true, paused: true });
        this._persistListenState(true);
      }
      this.renderTtsBar();
      this.compareNarrators();
      return;
    }
    if (this.ttsPaused) {
      this.speakCurrentParagraph();
      return;
    }
    this.speakCurrentParagraph();
  }

  // Saved chapters are ordinary MP3 files. A private ID3v2.4 frame holds
  // paragraph sizes so playback can seek without a separate sync index.
  packNarration(parts) {
    const sync = n => [(n >> 21)&127, (n >> 14)&127, (n >> 7)&127, n&127];
    const info = new TextEncoder().encode("atelier.reader\0" + JSON.stringify(parts.map(p => p.byteLength)));
    return new Blob([new Uint8Array([73,68,51,4,0,0,...sync(info.length+10),
      80,82,73,86,...sync(info.length),0,0]), info, ...parts], {type:"audio/mpeg"});
  }

  unpackNarration(buffer, count) {
    const bytes = new Uint8Array(buffer);
    const size = offset => bytes.slice(offset, offset+4).reduce((n,v) => n*128+v,0);
    const start = 10 + size(6);
    const decoder = new TextDecoder();
    if (start > bytes.length || start > 1000000 || start !== 20 + size(14) ||
        decoder.decode(bytes.slice(0,4)) !== "ID3\x04" ||
        decoder.decode(bytes.slice(10,14)) !== "PRIV" ||
        decoder.decode(bytes.slice(20,35)) !== "atelier.reader\0") throw Error("Invalid narration index");
    const sizes = JSON.parse(decoder.decode(bytes.slice(35,start)));
    if (!Array.isArray(sizes) || sizes.length !== count ||
        !sizes.every(n => Number.isSafeInteger(n) && n > 0 && n <= buffer.byteLength) ||
        sizes.reduce((a,b) => a+b,start) !== buffer.byteLength) throw Error("Incomplete narration");
    let offset = start;
    return sizes.map(n => { const from = offset; offset += n; return [from,offset]; });
  }

  chapterAudioPrefix() {
    // Include the exact text and boundaries so edits can't misalign audio.
    let hash = 2166136261;
    for (const {text} of this.ttsNodes) {
      for (let i=0; i<text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
      hash = Math.imul(hash, 16777619);
    }
    const slug = (this.bookSlug || "Book").replace(/[^\p{L}\p{N}_-]/gu, "_").slice(0,60);
    return "Reader Audio/" + slug + "-" + (this.chapterIndex+1) + "-" + (hash>>>0).toString(16) + "-";
  }

  savedNarrators() {
    if (!this.audioPrefix) return [];
    return this.narratorChoices.filter(([id]) =>
      this.app.vault.getAbstractFileByPath(this.audioPrefix + id + ".mp3"));
  }

  async savedParagraph(id, index) {
    const path = this.audioPrefix + id + ".mp3";
    const file = this.app.vault.getAbstractFileByPath(path);
    if (!file || file.stat.size > 50*1024*1024) throw Error("Missing chapter");
    if (this.audioCache?.file !== file || this.audioCache.mtime !== file.stat.mtime) {
      const nodes = this.ttsNodes;
      const buffer = await this.app.vault.readBinary(file);
      if (nodes !== this.ttsNodes) throw Error("Chapter changed");
      this.audioCache = {file, mtime:file.stat.mtime, buffer, ranges:this.unpackNarration(buffer,nodes.length)};
    }
    return {arrayBuffer:this.audioCache.buffer.slice(...this.audioCache.ranges[index])};
  }

  async saveChapterAudio() {
    if (this.audioJob) {
      this.audioJob = null;
      this.renderTtsBar();
      return;
    }
    const nodes = this.ttsNodes, voice = this.ttsVoice;
    const vault = this.app.vault, path = this.audioPrefix + voice.slice(7) + ".mp3";
    if (!voice.startsWith("kokoro:") || vault.getAbstractFileByPath(path)) return;
    const job = this.audioJob = {done:0,total:nodes.length};
    this.renderTtsBar();
    try {
      const parts = [];
      let size = 0;
      for (const {text} of nodes) {
        const {arrayBuffer} = await this.requestNarration(voice, text);
        if (job !== this.audioJob) return;
        if (!arrayBuffer?.byteLength) throw Error("No audio received.");
        size += arrayBuffer.byteLength;
        if (size > 49*1024*1024) throw Error("This chapter exceeds the 49 MB offline limit.");
        parts.push(arrayBuffer);
        job.done++;
        this.updateAudioJob();
      }
      const data = await this.packNarration(parts).arrayBuffer();
      if (job !== this.audioJob) return;
      if (!vault.getAbstractFileByPath("Reader Audio")) await vault.createFolder("Reader Audio");
      if (job !== this.audioJob) return;
      await vault.createBinary(path,data);
      new Notice("Chapter saved in Reader Audio. Sync audio files to play it on other devices.");
    } catch (err) {
      if (job === this.audioJob) new Notice("Couldn't save this chapter. " + err.message);
    } finally {
      if (job === this.audioJob) {
        this.audioJob = null;
        if (this.ttsActive) this.renderTtsBar();
      }
    }
  }

  updateAudioJob() {
    if (this.audioJob && this.ttsActive) this.saveAudioButton?.setText("Cancel " + this.audioJob.done + "/" + this.audioJob.total);
  }

  heartClip() {
    return AT_KOKORO_BUNDLED_SAMPLE;
  }

  _listenSnapshot(overrides = {}) {
    return Object.assign({
      active: Boolean(this.ttsActive),
      paused: Boolean(this.ttsPaused),
      resumable: true,
      voice: this.ttsVoice || "",
      chapter_index: this.chapterIndex,
      chapter_label: this.currentChapterLabel?.() || "",
      paragraph_index: this.ttsIdx,
      paragraph_total: this.ttsNodes?.length || 0,
      updated_ms: Date.now(),
    }, overrides);
  }

  _syncListenCache() {
    if (!this.bookSlug || typeof this.app?.workspace?.getLeavesOfType !== "function") return;
    try {
      const leaves = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER);
      const first = leaves[0]?.view;
      const prev = first?._cachedData?.readingState?.books?.[this.bookSlug];
      if (prev && typeof prev === "object") {
        const next = Object.assign({}, prev);
        if (this.listenState) next.listen = Object.assign({}, this.listenState);
        else delete next.listen;
        this._syncStudioReadingStateCache(this.bookSlug, next);
      }
    } catch (_) {}
  }

  _syncAudioPill() {
    try { this.plugin?.syncReaderAudioPill?.(); } catch (_) {}
  }

  _persistListenState(immediate = false, opts = {}) {
    if (!this.bookSlug) { this._syncAudioPill(); return; }
    if (this.bookMeta) {
      if (this.listenState) this.bookMeta.listen = this.listenState;
      else delete this.bookMeta.listen;
    }
    this._syncListenCache();
    if (this._listenPersistTimer) {
      clearTimeout(this._listenPersistTimer);
      this._listenPersistTimer = null;
    }
    if (immediate) {
      this.saveReadingState(null, { immediateSync: true, skipRefresh: Boolean(opts?.skipRefresh) }).catch(() => {});
    } else if (!opts?.noSave) {
      this._listenPersistTimer = setTimeout(() => {
        this._listenPersistTimer = null;
        if (!this.bookSlug || !this.epub) return;
        this.saveReadingState(null, { immediateSync: false, skipRefresh: true }).catch(() => {});
      }, 1200);
    }
    this._syncAudioPill();
  }

  _restoreListenSession() {
    const pending = this._pendingListenResume;
    this._pendingListenResume = null;
    if (!pending || !this.bodyEl || !this.listenState) return;
    const blocks = this.narrationBlocks(this.bodyEl);
    if (!blocks.length) return;
    const idx = Math.max(0, Math.min(blocks.length - 1, Number(pending.paragraphIndex) || 0));
    this.startListen(idx, false, { autoplay: Boolean(pending.autoplay), restore: true });
  }

  async resumeListening() {
    if (this.ttsActive) {
      if (this.ttsPaused) this.toggleListen();
      this._syncAudioPill();
      return;
    }
    const saved = this.listenState && typeof this.listenState === "object" ? this.listenState : null;
    if (!saved || !this.bodyEl) { this.startListen(0); return; }
    const chapter = Number.isInteger(Number(saved.chapter_index)) ? Number(saved.chapter_index) : this.chapterIndex;
    const paragraph = Math.max(0, Number(saved.paragraph_index) || 0);
    if (chapter !== this.chapterIndex) {
      this._pendingListenResume = { autoplay: true, paragraphIndex: paragraph };
      this._ttsContinueNext = false;
      await this.goToChapter(chapter);
      this._restoreListenSession();
      return;
    }
    const blocks = this.narrationBlocks(this.bodyEl);
    if (!blocks.length) { this.startListen(0); return; }
    this.startListen(Math.min(paragraph, blocks.length - 1));
  }

  _getKokoroVerifiedInstall() {
    try {
      const raw = window.localStorage.getItem("atelier.reader.kokoroInstall.v1");
      const record = raw ? JSON.parse(raw) : null;
      return record?.verified ? record : null;
    } catch { return null; }
  }

  _markKokoroVerified(voice = this.ttsVoice) {
    const record = {
      verified: true,
      voice: voice?.startsWith("kokoro:") ? voice : "kokoro:af_heart",
      container: "atelier-kokoro",
      endpoint: "http://127.0.0.1:8880",
      verifiedAt: new Date().toISOString(),
    };
    this.kokoroKnown = true;
    this.kokoroOffline = false;
    try {
      window.localStorage.setItem("atelier.reader.kokoroInstall.v1", JSON.stringify(record));
      window.localStorage.setItem("atelier.reader.kokoroReady", "1");
    } catch {}
    return record;
  }

  compareNarrators() {
    if (this.comparison || this.narratorModal) return;
    const mobile = obsidianMod.Platform?.isMobile;
    const resume = !this.ttsPaused;
    if (resume) this.toggleListen();
    this.audioCheck = null;
    this.cancelNarration();
    this.restartSpeech = true;
    const modal = this.comparison = new Modal(this.app);
    let closed = false, active, clip, chosen = false;
    let deviceBtn, kokoroBtn, deviceStatus, kokoroStatus, kokoroWave;
    const audio = new Audio();
    const stop = () => {
      audio.pause();
      if (active) {
        active.onend = active.onerror = null;
        window.speechSynthesis.cancel();
        active = null;
      }
      if (deviceBtn?.isConnected) deviceBtn.setText("Play device voice");
      if (kokoroBtn?.isConnected) kokoroBtn.setText("Play bundled sample");
      kokoroWave?.classList.remove("is-playing");
    };
    modal.onClose = () => {
      closed = true;
      stop();
      this.comparison = null;
      if (resume && !chosen && this.ttsActive && this.ttsPaused) this.toggleListen();
    };
    modal.open();
    modal.modalEl.addClass("atelier-modal", "at-voice-compare-modal");
    const el = modal.contentEl;
    el.addClass("at-voice-demo");

    const head = el.createDiv({ cls: "at-vc-head" });
    head.createSpan({ cls: "at-ks-eyebrow", text: "VOICE PREVIEW" });
    head.createEl("h2", { text: "Hear the difference before you choose" });
    head.createEl("p", {
      cls: "at-vc-sub",
      text: "Same sentence, two voices. Play both, then choose how you want to listen.",
    });

    const sentence = "The sky above the port was the color of television, tuned to a dead channel.";
    const script = el.createDiv({ cls: "at-vc-script" });
    script.createSpan({ cls: "at-vc-script-label", text: "SAME PASSAGE" });
    script.createEl("blockquote", { text: sentence });

    const makeWave = (parent) => {
      const wave = parent.createSpan({ cls: "at-kokoro-wave", attr: { "aria-hidden": "true" } });
      for (let i = 0; i < 5; i++) wave.createSpan();
      return wave;
    };
    const addFact = (parent, label, value) => {
      const row = parent.createDiv({ cls: "at-voice-choice-fact" });
      row.createSpan({ cls: "at-voice-choice-fact-label", text: label });
      row.createSpan({ cls: "at-voice-choice-fact-value", text: value });
    };

    const grid = el.createDiv({ cls: "at-vc-grid" });
    const deviceCard = grid.createDiv({ cls: "at-voice-choice-card at-vc-card is-device" });
    const deviceHead = deviceCard.createDiv({ cls: "at-voice-choice-head" });
    deviceHead.createSpan({ cls: "at-voice-choice-badge", text: "Ready now" });
    deviceCard.createEl("h3", { cls: "at-voice-choice-title", text: "Device voice" });
    deviceCard.createEl("p", {
      cls: "at-voice-choice-desc",
      text: "Uses the speech voice already available on this device. It starts immediately and needs no setup.",
    });
    const deviceFacts = deviceCard.createDiv({ cls: "at-voice-choice-facts" });
    addFact(deviceFacts, "Setup", "None");
    addFact(deviceFacts, "Voice", "Provided by your device");
    addFact(deviceFacts, "Best for", "Listening right away");
    deviceStatus = deviceCard.createEl("p", {
      cls: "at-vc-card-status",
      attr: { role: "status", "aria-live": "polite" },
    });
    deviceBtn = deviceCard.createEl("button", {
      cls: "at-voice-status-btn at-vc-play",
      text: "Play device voice",
      attr: { type: "button" },
    });

    const kokoroCard = grid.createDiv({ cls: "at-voice-choice-card at-vc-card is-featured is-kokoro" });
    const kokoroHead = kokoroCard.createDiv({ cls: "at-voice-choice-head" });
    kokoroHead.createSpan({ cls: "at-voice-choice-badge is-featured", text: "Featured voice" });
    const kokoroTools = kokoroHead.createSpan({ cls: "at-voice-choice-head-tools" });
    kokoroWave = makeWave(kokoroTools);
    kokoroTools.createSpan({ cls: "at-voice-choice-badge is-ready", text: "Bundled preview" });
    kokoroCard.createEl("h3", { cls: "at-voice-choice-title", text: "Kokoro · Heart" });
    kokoroCard.createEl("p", {
      cls: "at-voice-choice-desc",
      text: "A warmer, more natural reading voice. This five-second sample is already inside Atelier, so you can hear it before setup.",
    });
    const kokoroFacts = kokoroCard.createDiv({ cls: "at-voice-choice-facts" });
    addFact(kokoroFacts, "Preview", "Bundled · no download");
    addFact(kokoroFacts, "Setup", "Docker Desktop on this computer");
    addFact(kokoroFacts, "Best for", "Long reading sessions");
    kokoroStatus = kokoroCard.createEl("p", {
      cls: "at-vc-card-status",
      attr: { role: "status", "aria-live": "polite" },
    });
    kokoroBtn = kokoroCard.createEl("button", {
      cls: "at-voice-status-btn is-primary at-vc-play",
      text: "Play bundled sample",
      attr: { type: "button" },
    });

    const voice = this.readerVoices().find(v => v.localService && "device:" + v.voiceURI === this.ttsVoice) ||
      this.autoReaderVoice(this.readerVoices());
    const deviceAvailable = Boolean(window.speechSynthesis && typeof SpeechSynthesisUtterance !== "undefined");
    if (!deviceAvailable) {
      deviceBtn.disabled = true;
      deviceBtn.setText("Device voice unavailable");
      deviceStatus.setText("This device has no system speech. You can still preview Heart.");
    } else {
      deviceStatus.setText("Uses " + (voice?.name || "your system voice") + ".");
    }
    deviceBtn.onclick = () => {
      if (!deviceAvailable) return;
      stop();
      deviceBtn.setText("Playing…");
      deviceStatus.setText("Playing " + (voice?.name || "your system voice") + "…");
      const utt = active = new SpeechSynthesisUtterance(sentence);
      if (voice) utt.voice = voice;
      utt.lang = voice?.lang || "en-US";
      const finish = (message) => {
        if (active === utt) active = null;
        if (closed) return;
        deviceBtn.setText("Play device voice");
        deviceStatus.setText(message);
      };
      utt.onend = () => finish("Finished. Play the bundled sample to compare.");
      utt.onerror = () => finish("This system voice could not play. You can still preview Heart.");
      window.speechSynthesis.resume();
      window.speechSynthesis.speak(utt);
    };
    kokoroBtn.onclick = async () => {
      stop();
      kokoroBtn.disabled = true;
      kokoroBtn.setText("Starting Heart…");
      kokoroStatus.setText("Loading the bundled preview…");
      try {
        if (!clip) {
          clip = this.heartClip();
          audio.src = clip;
        }
        audio.currentTime = 0;
        audio.onended = () => {
          if (closed) return;
          kokoroWave?.classList.remove("is-playing");
          kokoroBtn.setText("Play bundled sample");
          kokoroStatus.setText(mobile ? "Finished. Choose a phone path below." : "Finished. Continue with Kokoro to use Heart in your book.");
        };
        await audio.play();
        if (closed) return;
        kokoroBtn.setText("Playing Heart…");
        kokoroWave?.classList.add("is-playing");
        kokoroStatus.setText("Kokoro · Heart · bundled preview");
      } catch (err) {
        if (closed) return;
        kokoroWave?.classList.remove("is-playing");
        kokoroBtn.setText("Play bundled sample");
        kokoroStatus.setText(err?.name === "NotAllowedError" ? "Preview is ready. Press play again." : "The preview could not play on this device.");
      } finally {
        if (kokoroBtn.isConnected) kokoroBtn.disabled = false;
      }
    };

    const choiceActions = el.createDiv({ cls: "at-vc-actions" });
    choiceActions.createSpan({
      cls: "at-vc-actions-note",
      text: "Both choices keep your book inside Atelier. Kokoro setup needs Docker Desktop once.",
    });
    const useDevice = choiceActions.createEl("button", {
      cls: "at-voice-status-btn",
      text: "Use device voice",
      attr: { type: "button" },
    });
    useDevice.onclick = () => {
      chosen = true;
      modal.close();
      this.ttsPaused = false;
      this.selectNarrator("");
    };
    const useKokoro = choiceActions.createEl("button", {
      cls: "at-voice-status-btn is-primary",
      text: this.kokoroKnown && !this.kokoroOffline ? "Use Kokoro · Heart" : "Continue with Kokoro",
      attr: { type: "button" },
    });
    useKokoro.onclick = () => {
      chosen = true;
      modal.close();
      this.ttsPaused = false;
      if (this.kokoroKnown && !this.kokoroOffline) this.selectNarrator("kokoro:af_heart");
      else this.setupNarrator("kokoro:af_heart", {
        reconnect: Boolean(this.kokoroOffline && this._getKokoroVerifiedInstall?.()),
      });
    };

    if (mobile && this.localNarration) {
      const local = this.localNarration;
      const localCard = el.createDiv({ cls: "at-vc-mobile-card is-featured" });
      localCard.createEl("h3", { text: "On this phone · Beta" });
      localCard.createEl("p", {
        text: "Four English voices with no computer. Download about 110 MB from Hugging Face and jsDelivr, including the speech runtime. Keep this screen open. Older phones may run slowly or run out of RAM.",
      });
      const progress = localCard.createEl("p", { cls: "at-vc-card-status", attr: { role: "status" } });
      const download = localCard.createEl("button", {
        cls: "at-voice-status-btn is-primary",
        text: local.ready ? "Listen with Heart" : "Download & listen",
        attr: { type: "button" },
      });
      const remove = localCard.createEl("button", {
        cls: "at-voice-status-btn",
        text: "Remove download",
        attr: { type: "button" },
      });
      const closeDemo = modal.onClose;
      let controller;
      modal.onClose = () => {
        if (controller) {
          controller.abort();
          local.close();
        }
        closeDemo();
      };
      remove.onclick = async () => {
        if (controller) {
          controller.abort();
          local.close();
          remove.disabled = true;
          return;
        }
        try {
          await local.remove();
          if (this.ttsVoice.startsWith("local:")) this.selectNarrator("");
          download.setText("Download & listen");
          progress.setText("Voice pack removed from this device.");
          this.renderTtsBar();
        } catch { progress.setText("Could not clear device storage."); }
      };
      download.onclick = async () => {
        stop();
        download.disabled = true;
        try {
          if (!local.ready) {
            controller = new AbortController();
            remove.setText("Cancel download");
            await local.install(text => progress.setText(text), controller.signal);
            if (closed || controller.signal.aborted) return;
            controller = null;
          }
          chosen = true;
          modal.close();
          this.ttsPaused = false;
          this.selectNarrator("local:af_heart");
        } catch (err) {
          if (!closed && !controller?.signal.aborted) {
            progress.setText("Could not start on-device speech. " + err.message + " Retry or use saved audio.");
            download.setText("Retry download");
          }
        } finally {
          if (controller?.signal.aborted) progress.setText("Cancelled. Completed files are kept for retry.");
          controller = null;
          remove.disabled = download.disabled = false;
          remove.setText("Remove download");
        }
      };
    }
    if (mobile) {
      const mobilePaths = el.createDiv({ cls: "at-vc-mobile-paths" });
      mobilePaths.createEl("h3", { text: "Listen from your computer" });
      mobilePaths.createEl("p", {
        text: "On desktop, choose Kokoro and tap Save chapter. Sync Reader Audio and the book, then open this chapter on your phone. Saved voices appear in Listen.",
      });
      const details = mobilePaths.createEl("details", { cls: "at-vc-stream" });
      details.open = !!this.narratorHost;
      details.createEl("summary", { text: "Stream from my computer instead" });
      details.createEl("p", { text: "Keep Kokoro running on your computer. Use a private HTTPS connection such as Tailscale Serve. Only connect to a server you control. Each paragraph you play will be sent there." });
      details.createEl("p", { text: "Connect both devices to the same private Tailscale network. On your computer, run the command below and follow the prompts. Paste the HTTPS address it prints here. Keep the terminal open while listening." });
      details.createEl("code", { text: "tailscale serve 8880" });
      details.createEl("p", { text: "This shares the Kokoro service with devices allowed by your network rules. Use a trusted network and press Ctrl+C on the computer to stop sharing." });
      details.createEl("a", { text: "Private connection guide", attr: { href: "https://tailscale.com/kb/1242/tailscale-serve", target: "_blank", rel: "noopener" } });
      const input = details.createEl("input", { attr: { type: "url", placeholder: "https://computer.example.ts.net", "aria-label": "Private Kokoro server address" } });
      input.value = this.narratorHost || "";
      const connect = details.createEl("button", { cls: "at-voice-status-btn is-primary", text: "Test connection", attr: { type: "button" } });
      const message = details.createEl("p", { attr: { role: "status" } });
      let verified = "";
      input.oninput = () => { verified = ""; connect.setText("Test connection"); message.setText(""); };
      connect.onclick = async () => {
        let host;
        try {
          const url = new URL(input.value.trim());
          if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/") throw Error();
          host = url.origin;
        } catch { message.setText("Enter the HTTPS address only, without a path or login."); return; }
        if (host === verified) {
          window.localStorage.setItem("atelier.reader.host", host);
          this.narratorHost = host;
          this.kokoroKnown = true;
          this.kokoroOffline = false;
          chosen = true;
          modal.close();
          this.ttsPaused = false;
          this.selectNarrator("kokoro:af_heart");
          return;
        }
        stop();
        connect.disabled = input.disabled = true;
        message.setText("Checking with a short test phrase...");
        try {
          const result = await this.requestNarration("kokoro:af_heart", "Ready.", host);
          if (closed) return;
          const bytes = new Uint8Array(result.arrayBuffer);
          if (!(bytes[0] === 255 && (bytes[1] & 224) === 224 || String.fromCharCode(...bytes.slice(0, 3)) === "ID3")) throw Error();
          verified = host;
          message.setText("Ready. Start to send book text to " + host + " and remember this address on this device.");
          connect.setText("Start listening");
        } catch { message.setText("No audio received. Check your private connection and make sure Kokoro is running."); }
        finally { connect.disabled = input.disabled = false; }
      };
      if (this.narratorHost) details.createEl("button", { cls: "at-voice-status-btn", text: "Disconnect", attr: { type: "button" } }).onclick = () => {
        chosen = true;
        modal.close();
        window.localStorage.removeItem("atelier.reader.host");
        this.narratorHost = "";
        this.kokoroKnown = this.kokoroOffline = false;
        this.ttsPaused = true;
        this.selectNarrator("");
      };
    }

    const footer = el.createDiv({ cls: "at-vc-footer" });
    footer.createSpan({ cls: "at-vc-footer-note", text: "Nothing is downloaded until you choose a setup path." });
    footer.createEl("button", {
      cls: "at-voice-status-btn",
      text: resume ? "Keep listening" : "Back to reader",
      attr: { type: "button" },
    }).onclick = () => modal.close();
  }
  requestNarration(voice, input, host = this.narratorHost) {
    if (obsidianMod.Platform?.isMobile && !host) return Promise.reject(Error("Connect a computer first."));
    let timer;
    return Promise.race([obsidianMod.requestUrl({
      url: (host || "http://127.0.0.1:8880") + "/v1/audio/speech", method: "POST", contentType: "application/json",
      body: JSON.stringify({ model: "kokoro", voice: voice.slice(7), input, response_format: "mp3" })
    }), new Promise((_,reject) => { timer = setTimeout(() => reject(Error("Voice engine timed out.")), 90000); })]).finally(() => clearTimeout(timer));
  }

  selectNarrator(value) {
    if (this.audioCheck) this.audioCheck = null;
    if (!value.startsWith("local:")) this.localNarration?.close();
    this.ttsVoice = value;
    window.localStorage.setItem("atelier.reader.voice", value);
    this.restartSpeech = true;
    if (this.listenState && this.ttsActive) {
      this.listenState = this._listenSnapshot({ active: true, paused: Boolean(this.ttsPaused) });
      this._persistListenState(false);
    }
    this.renderTtsBar();
    if (!this.ttsPaused) this.speakCurrentParagraph();
  }

  async checkNarrator(value) {
    const resume = !this.ttsPaused;
    if (resume) this.toggleListen();
    const token = this.audioCheck = {};
    this.renderTtsBar();
    try {
      const sample = await this.requestNarration(value, "Ready.");
      if (this.audioCheck !== token) return;
      if (!sample.arrayBuffer?.byteLength) throw Error("No sample");
      this.kokoroKnown = true;
      window.localStorage.setItem("atelier.reader.kokoroReady","1");
      this.ttsPaused = !resume;
      this.selectNarrator(value);
    } catch {
      if (this.audioCheck === token) {
        this.audioCheck = null;
        this.renderTtsBar();
        this.setupNarrator(value, {
          reconnect: Boolean(this._getKokoroVerifiedInstall?.()),
        });
      }
    } finally {
      if (this.audioCheck === token) this.audioCheck = null;
    }
  }

  narrationHelp() {
    const modal = new Modal(this.app);
    modal.open();
    const el = modal.contentEl;
    el.createEl("h3", {text:"Listen on any device"});
    if (this.localNarration) el.createEl("p",{text:"For offline Kokoro on this phone, open Voice pack & connections and tap Download & listen. You can remove the voice pack there too."});
    el.createEl("h4", {text:"Without Docker"});
    el.createEl("p", {text:window.speechSynthesis
      ? "Choose Auto or an on-device voice. For more options, download a voice in your device's speech settings and reopen Obsidian. Available voices depend on the device."
      : "This app doesn't offer system speech on this device. You can still play saved chapters."});
    el.createEl("h4", {text:"Take Kokoro with you"});
    el.createEl("p", {text:"On a computer running Kokoro, choose a voice and tap Save chapter. Keep the reader open until it finishes. Each voice creates a separate MP3 in Reader Audio, up to 49 MB per chapter."});
    el.createEl("p", {text:"Sync the book and Reader Audio folder with audio files enabled. Open the same chapter on your other device and choose a saved voice. If it is missing, finish syncing and reopen Listen. You can remove the MP3 from your vault when done."});
    el.createEl("button",{text:"Done",cls:"mod-cta"}).onclick = () => modal.close();
  }

  setupNarrator(voice, options = {}) {
    if (obsidianMod.Platform?.isMobile) return this.compareNarrators();
    if (this.narratorModal) return;
    const resume = !this.ttsPaused;
    if (resume) this.toggleListen();
    if (this.voiceAudio && this.voiceAudio.paused) { this.cancelNarration(); this.restartSpeech = true; }
    const modal = this.narratorModal = new Modal(this.app);
    const el = modal.contentEl;
    const verifiedInstall = this._getKokoroVerifiedInstall?.();
    const reconnectMode = Boolean(options?.reconnect && verifiedInstall);
    let closed = false, sample = null, sampleUrl = "", approved = false;
    let currentStep = 1, manualOpen = false, busy = false;
    let previewBtn, previewStatus, previewWave, backBtn;
    const release = () => {
      if (sample) {
        sample.onended = null;
        sample.pause();
        sample = null;
      }
      if (sampleUrl) {
        URL.revokeObjectURL(sampleUrl);
        sampleUrl = "";
      }
      previewWave?.classList.remove("is-playing");
      if (previewBtn?.isConnected) previewBtn.setText("Play bundled sample");
    };
    modal.onClose = () => {
      closed = true;
      release();
      this.narratorModal = null;
      if (resume && !approved && this.ttsActive && this.ttsPaused) this.toggleListen();
    };
    modal.open();
    modal.modalEl.addClass("atelier-modal", "at-voice-setup-modal");

    const use = value => {
      approved = true;
      release();
      modal.close();
      if (!this.ttsActive) return;
      this.ttsPaused = false;
      this.selectNarrator(value);
    };
    const makeWave = (parent) => {
      const wave = parent.createSpan({ cls: "at-kokoro-wave", attr: { "aria-hidden": "true" } });
      for (let i = 0; i < 5; i++) wave.createSpan();
      return wave;
    };
    const addFact = (parent, label, value) => {
      const row = parent.createDiv({ cls: "at-voice-choice-fact" });
      row.createSpan({ cls: "at-voice-choice-fact-label", text: label });
      row.createSpan({ cls: "at-voice-choice-fact-value", text: value });
    };

    const shell = el.createDiv({ cls: "at-ks-shell" });
    const head = shell.createDiv({ cls: "at-ks-head" });
    const eyebrow = head.createSpan({ cls: "at-ks-eyebrow" });
    const headTitle = head.createEl("h3");
    const headSub = head.createEl("p", { cls: "at-ks-sub" });
    const progress = shell.createDiv({ cls: "at-ks-progress", attr: { "aria-label": "Setup progress" } });
    const progressItems = [
      ["1", "Choose a voice"],
      ["2", "Prepare Docker"],
      ["3", "Test Heart"],
    ].map(([number, label]) => {
      const item = progress.createDiv({ cls: "at-ks-progress-item" });
      const dot = item.createSpan({ cls: "at-ks-progress-dot", text: number });
      const text = item.createSpan({ cls: "at-ks-progress-label", text: label });
      return { item, dot, text };
    });
    if (reconnectMode) {
      progressItems[0].text.setText("Known install");
      progressItems[1].text.setText("Check engine");
      progressItems[2].text.setText("Test Heart");
    }
    const stage = shell.createDiv({ cls: "at-ks-stage" });
    const step1 = stage.createDiv({ cls: "at-ks-stage-panel at-ks-step-choice" });
    const step2 = stage.createDiv({ cls: "at-ks-stage-panel at-ks-step-docker", attr: { hidden: "true" } });
    const step3 = stage.createDiv({ cls: "at-ks-stage-panel at-ks-step-engine", attr: { hidden: "true" } });

    const preview = step1.createDiv({ cls: "at-ks-preview" });
    const previewCopy = preview.createDiv({ cls: "at-ks-preview-copy" });
    const previewMeta = previewCopy.createDiv({ cls: "at-ks-preview-meta" });
    previewMeta.createSpan({ cls: "at-voice-choice-badge is-featured", text: "Preloaded · 5 seconds" });
    previewWave = makeWave(previewMeta);
    previewCopy.createEl("h4", { text: "Kokoro · Heart" });
    previewCopy.createEl("p", {
      text: "Hear the bundled preview now. It is already inside Atelier and needs no setup or network request.",
    });
    const previewAction = preview.createDiv({ cls: "at-ks-preview-action" });
    previewBtn = previewAction.createEl("button", {
      cls: "at-voice-status-btn is-primary",
      text: "Play bundled sample",
      attr: { type: "button" },
    });
    previewStatus = previewAction.createEl("p", { cls: "at-ks-preview-status", attr: { role: "status", "aria-live": "polite" } });
    previewBtn.onclick = async () => {
      release();
      sample = new Audio(this.heartClip());
      previewBtn.disabled = true;
      previewBtn.setText("Starting preview…");
      previewStatus.setText("Playing the bundled sample.");
      sample.onended = () => {
        if (closed) return;
        previewWave?.classList.remove("is-playing");
        previewBtn.setText("Play bundled sample");
        previewStatus.setText("Finished. Choose a voice path below.");
      };
      try {
        await sample.play();
        if (closed) return;
        previewBtn.setText("Playing Heart…");
        previewWave?.classList.add("is-playing");
      } catch (err) {
        if (closed) return;
        previewWave?.classList.remove("is-playing");
        previewBtn.setText("Play bundled sample");
        previewStatus.setText(err?.name === "NotAllowedError" ? "The preview is ready. Press play again." : "This device could not play the bundled preview.");
      } finally {
        if (previewBtn.isConnected) previewBtn.disabled = false;
      }
    };

    const choices = step1.createDiv({ cls: "at-ks-choices" });
    const deviceCard = choices.createDiv({ cls: "at-voice-choice-card at-ks-choice is-device" });
    const deviceHead = deviceCard.createDiv({ cls: "at-voice-choice-head" });
    deviceHead.createSpan({ cls: "at-voice-choice-badge", text: "Fastest path" });
    deviceCard.createEl("h4", { cls: "at-voice-choice-title", text: "Use your device voice" });
    deviceCard.createEl("p", {
      cls: "at-voice-choice-desc",
      text: "Use the speech already available on this computer. Nothing to install, and you can start reading immediately.",
    });
    const deviceFacts = deviceCard.createDiv({ cls: "at-voice-choice-facts" });
    addFact(deviceFacts, "Setup", "None");
    addFact(deviceFacts, "Voice", "Your system voice");
    addFact(deviceFacts, "Best for", "Starting now");
    const deviceChoiceBtn = deviceCard.createEl("button", {
      cls: "at-voice-status-btn at-ks-choice-btn",
      text: "Use device voice",
      attr: { type: "button" },
    });
    deviceChoiceBtn.onclick = () => use("");

    const heartReady = Boolean(this.kokoroKnown && !this.kokoroOffline);
    const kokoroCard = choices.createDiv({ cls: "at-voice-choice-card at-ks-choice is-featured is-kokoro" });
    const kokoroHead = kokoroCard.createDiv({ cls: "at-voice-choice-head" });
    kokoroHead.createSpan({ cls: "at-voice-choice-badge is-featured", text: "Full Kokoro voice" });
    kokoroHead.createSpan({ cls: "at-voice-choice-badge is-ready", text: "Runs locally" });
    kokoroCard.createEl("h4", { cls: "at-voice-choice-title", text: "Kokoro · Heart" });
    kokoroCard.createEl("p", {
      cls: "at-voice-choice-desc",
      text: "Natural narration with four voices. Atelier runs the engine on this computer through Docker Desktop, so your book text stays local.",
    });
    const kokoroFacts = kokoroCard.createDiv({ cls: "at-voice-choice-facts" });
    addFact(kokoroFacts, "Preview", "Bundled · works now");
    addFact(kokoroFacts, "Install", "Docker Desktop once");
    addFact(kokoroFacts, "First setup", "Internet · several minutes");
    addFact(kokoroFacts, "Runs", "Only on this computer");
    const kokoroChoiceBtn = kokoroCard.createEl("button", {
      cls: "at-voice-status-btn is-primary at-ks-choice-btn",
      text: heartReady ? "Use Kokoro · Heart" : "Set up with Docker",
      attr: { type: "button" },
    });

    const dockerView = step2.createDiv({ cls: "at-ks-subview at-ks-docker-view" });
    dockerView.createEl("p", {
      cls: "at-ks-panel-lead",
      text: "Docker Desktop is a separate app that runs a sealed package called a container. Atelier starts one container for Kokoro on this computer, without changing your system Python or mounting your vault.",
    });
    const trustRow = dockerView.createDiv({ cls: "at-ks-trust-row" });
    for (const [label, text] of [
      ["Install once", "Docker Desktop"],
      ["Local only", "127.0.0.1:8880"],
      ["Vault access", "No folder mounted"],
    ]) {
      const fact = trustRow.createDiv({ cls: "at-ks-trust-fact" });
      fact.createSpan({ cls: "at-ks-trust-label", text: label });
      fact.createSpan({ cls: "at-ks-trust-value", text });
    }
    dockerView.createEl("h4", { cls: "at-ks-section-title", text: "What Atelier will do" });
    const plan = dockerView.createDiv({ cls: "at-ks-plan-grid" });
    for (const [number, title, detail] of [
      ["1", "Check Docker Desktop", "Installed and open"],
      ["2", "Download the Kokoro image", "Once, with internet"],
      ["3", "Start atelier-kokoro", "Bound to localhost only"],
      ["4", "Test Heart", "Before using it in your book"],
    ]) {
      const item = plan.createDiv({ cls: "at-ks-plan-item" });
      item.createSpan({ cls: "at-ks-plan-number", text: number });
      const copy = item.createDiv({ cls: "at-ks-plan-copy" });
      copy.createSpan({ cls: "at-ks-plan-title", text: title });
      copy.createSpan({ cls: "at-ks-plan-detail", text: detail });
    }
    dockerView.createEl("p", {
      cls: "at-ks-panel-note",
      text: "Keep Docker Desktop running while you listen. Atelier sends selected book text only to the local address 127.0.0.1:8880. You can stop or remove atelier-kokoro in Docker Desktop at any time.",
    });
    const dockerActions = dockerView.createDiv({ cls: "at-ks-step-actions" });
    const checkDockerBtn = dockerActions.createEl("button", {
      cls: "at-voice-status-btn is-primary",
      text: "Check Docker & continue",
      attr: { type: "button" },
    });
    const manualBtn = dockerActions.createEl("button", {
      cls: "at-voice-status-btn",
      text: "Use terminal commands instead",
      attr: { type: "button" },
    });
    const deviceFromDocker = dockerActions.createEl("button", {
      cls: "at-sec-link at-ks-text-action",
      text: "Use device voice instead",
      attr: { type: "button" },
    });
    deviceFromDocker.onclick = () => use("");

    const manualView = step2.createDiv({ cls: "at-ks-subview at-ks-manual-view", attr: { hidden: "true" } });
    manualView.createEl("p", {
      cls: "at-ks-panel-lead",
      text: "Open Docker Desktop first. Run Start only if Atelier has not already created atelier-kokoro, then let Atelier check the engine.",
    });
    const commandList = manualView.createDiv({ cls: "at-ks-command-list" });
    const manualStatus = manualView.createEl("p", { cls: "at-ks-manual-status", attr: { role: "status" } });
    const addCommand = (label, command) => {
      const row = commandList.createDiv({ cls: "at-ks-command-row" });
      const rowText = row.createDiv({ cls: "at-ks-command-text" });
      rowText.createSpan({ cls: "at-ks-command-label", text: label });
      rowText.createEl("code", { text: command });
      const copy = row.createEl("button", { cls: "at-voice-status-btn", text: "Copy", attr: { type: "button", "aria-label": "Copy " + label + " command" } });
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(command);
          copy.setText("Copied");
          manualStatus.setText("Copied " + label + " command.");
          setTimeout(() => { if (copy.isConnected) copy.setText("Copy"); }, 1200);
        } catch { manualStatus.setText("Select the command and copy it manually."); }
      };
    };
    addCommand("Start Kokoro", "docker run -d --name atelier-kokoro -p 127.0.0.1:8880:8880 ghcr.io/remsky/kokoro-fastapi-cpu:latest");
    addCommand("Stop Kokoro", "docker stop atelier-kokoro");
    addCommand("Remove Kokoro", "docker rm atelier-kokoro");
    const manualActions = manualView.createDiv({ cls: "at-ks-step-actions" });
    const manualCheck = manualActions.createEl("button", {
      cls: "at-voice-status-btn is-primary",
      text: "Check for Kokoro",
      attr: { type: "button" },
    });
    const manualBack = manualActions.createEl("button", {
      cls: "at-voice-status-btn",
      text: "Back to guided setup",
      attr: { type: "button" },
    });

    const knownState = step3.createDiv({ cls: "at-ks-known-state", attr: { hidden: "true" } });
    knownState.createSpan({ cls: "at-voice-choice-badge is-ready", text: "Verified before" });
    const knownEndpoint = knownState.createSpan({ cls: "at-ks-known-endpoint" });
    knownEndpoint.setText(`${verifiedInstall?.container || "atelier-kokoro"} · ${String(verifiedInstall?.endpoint || "http://127.0.0.1:8880").replace(/^https?:\/\//, "")}`);
    const runner = step3.createDiv({ cls: "at-ks-runner at-ks-wizard-runner" });
    const runnerHead = runner.createDiv({ cls: "at-ks-runner-head" });
    const runnerTitle = runnerHead.createEl("h4", { text: "Checking your computer" });
    const runnerSteps = runnerHead.createDiv({ cls: "at-voice-setup-steps" });
    const runnerChips = ["1. Check Docker", "2. Prepare Kokoro", "3. Test voice"].map(text =>
      runnerSteps.createSpan({ cls: "at-voice-setup-step", text }));
    const runnerMessage = runner.createEl("p", { cls: "at-ks-runner-message" });
    const runnerActions = runner.createDiv({ cls: "at-ks-runner-actions" });

    const footer = shell.createDiv({ cls: "at-ks-footer at-ks-wizard-footer" });
    backBtn = footer.createEl("button", { cls: "at-voice-status-btn", text: "← Back", attr: { type: "button" } });
    const footerNote = footer.createSpan({ cls: "at-ks-footer-note" });
    const closeBtn = footer.createEl("button", { cls: "at-voice-status-btn", text: "Close", attr: { type: "button" } });

    const setHeader = (kicker, title, subtitle) => {
      eyebrow.setText(kicker);
      headTitle.setText(title);
      headSub.setText(subtitle);
    };
    const setProgress = active => {
      progressItems.forEach(({ item, dot }, index) => {
        const number = index + 1;
        item.toggleClass("is-active", number === active);
        item.toggleClass("is-done", number < active);
        dot.setText(number < active ? "✓" : String(number));
      });
    };
    const setBusy = value => {
      busy = Boolean(value);
      backBtn.disabled = busy;
      shell.toggleClass("is-busy", busy);
    };
    const setFooter = (note, backLabel = "← Back", showBack = true) => {
      footerNote.setText(note);
      backBtn.setText(backLabel);
      backBtn.hidden = !showBack;
    };
    const showDocker = () => {
      manualOpen = false;
      dockerView.hidden = false;
      manualView.hidden = true;
      setHeader(
        "STEP 2 · DOCKER",
        "How Kokoro runs on this computer",
        "See the whole setup before anything downloads. Docker keeps the voice engine in one local container.",
      );
      setProgress(2);
      setFooter("Docker Desktop is the only separate app required.", "← Back to voices");
    };
    const showManual = () => {
      manualOpen = true;
      dockerView.hidden = true;
      manualView.hidden = false;
      setHeader(
        "STEP 2 · MANUAL DOCKER",
        "Run Kokoro yourself",
        "Prefer a terminal? These are the same local container settings Atelier uses.",
      );
      setProgress(2);
      setFooter("Run Start after Docker Desktop is open, then check the engine.", "← Guided setup");
    };
    const goStep = step => {
      currentStep = step;
      step1.hidden = step !== 1;
      step2.hidden = step !== 2;
      step3.hidden = step !== 3;
      if (step === 1) {
        setHeader(
          "LOCAL VOICE · HEART",
          "Set up Kokoro narration",
          "Hear the bundled preview first, then choose the simplest path for this computer.",
        );
        setProgress(1);
        setFooter("Nothing installs until you choose a setup path.", "← Back", false);
      } else if (step === 2) {
        showDocker();
      } else {
        setHeader(
          "STEP 3 · LOCAL ENGINE",
          "Checking your computer",
          "Atelier checks Docker, starts the local engine and tests Heart before using it in your book.",
        );
        setProgress(3);
        setFooter("No vault folder is mounted into Docker.", "← Back to Docker");
      }
    };

    const addButton = (label, fn, primary = false) => {
      const button = runnerActions.createEl("button", {
        cls: "at-voice-status-btn" + (primary ? " is-primary" : ""),
        text: label,
        attr: { type: "button" },
      });
      button.onclick = fn;
      return button;
    };
    const addDeviceFallback = () => addButton("Use device voice", () => use(""));
    const show = (step, message, { busy: keepBusy = false } = {}) => {
      goStep(3);
      setBusy(keepBusy);
      knownState.hidden = !reconnectMode;
      const titles = reconnectMode
        ? ["Reconnecting to Kokoro", "Starting Kokoro", "Kokoro reconnected"]
        : ["Checking your computer", "Preparing Kokoro", "Kokoro is ready"];
      runnerTitle.setText(titles[step] || "Kokoro setup");
      if (reconnectMode) {
        setHeader(
          "RECONNECT · HEART",
          titles[step] || "Reconnect Kokoro",
          "Atelier remembers the install that already worked on this computer. It will reuse atelier-kokoro and skip the setup choices.",
        );
        setProgress(step + 1);
        setFooter("Reusing the Kokoro install verified on this computer.", "← Back", false);
      } else {
        headTitle.setText(titles[step] || "Kokoro setup");
      }
      runner.classList.remove("is-attention");
      runnerMessage.setText(message);
      runnerChips.forEach((chip, index) => {
        chip.toggleClass("is-active", index === step);
        chip.toggleClass("is-done", index < step);
      });
      runnerActions.empty();
    };
    const retry = message => {
      show(0, message);
      runner.classList.add("is-attention");
      runnerTitle.setText("Needs attention");
      headTitle.setText(reconnectMode ? "Reconnect needs attention" : "Let’s get Kokoro connected");
      addButton("Check again", () => check(), true);
      addDeviceFallback();
    };
    const docker = (args, timeout = 15000) => new Promise((resolve, reject) => {
      require("child_process").execFile("docker", args, { windowsHide: true, timeout, maxBuffer: 4194304 },
        (err, out) => err ? reject(err) : resolve(out.trim()));
    });
    const wait = () => new Promise(resolve => setTimeout(resolve, 2000));

    const probeEngine = async () => {
      release();
      let timer;
      try {
        const response = await Promise.race([
          this.requestNarration(voice, "The sun slipped behind the hills, and the garden grew quiet."),
          new Promise((_, reject) => { timer = setTimeout(reject, 20000); }),
        ]);
        if (closed) return true;
        if (!response.arrayBuffer?.byteLength) return false;
        sampleUrl = URL.createObjectURL(new Blob([response.arrayBuffer], { type: "audio/mpeg" }));
        sample = new Audio(sampleUrl);
        show(2, "Kokoro answered. Play the test phrase to confirm that the voice sounds right.");
        addButton("Play test phrase", async () => {
          try {
            sample.currentTime = 0;
            await sample.play();
            if (closed) return;
            if (voice.startsWith("kokoro:")) this._markKokoroVerified(voice);
            runnerMessage.setText("Kokoro is ready. Choose Heart to start listening at the current paragraph.");
            runnerActions.empty();
            addButton("Replay test", () => { sample.currentTime = 0; sample.play().catch(() => {}); });
            addButton("Use Kokoro · Heart", () => use(voice), true);
          } catch {
            if (!closed) retry("The test phrase could not play. Check your audio output and try again.");
          }
        }, true);
        addDeviceFallback();
        return true;
      } catch { return false; }
      finally { clearTimeout(timer); }
    };

    const start = async (exists) => {
      show(1, exists ? "Starting Kokoro…" : "Downloading and starting Kokoro. You can follow the download in Docker Desktop. Closing this window leaves the installation running.", { busy: true });
      addDeviceFallback();
      try {
        await docker(exists ? ["start", "atelier-kokoro"] :
          ["run", "-d", "--name", "atelier-kokoro", "-p", "127.0.0.1:8880:8880", "ghcr.io/remsky/kokoro-fastapi-cpu:latest"], 1800000);
        for (let n = 0; n < 45 && !closed; n++) {
          runnerMessage.setText("Waiting for the voice engine to produce a test phrase…");
          if (await probeEngine()) return;
          await wait();
        }
        if (!closed) retry("Kokoro is taking longer than expected. Check atelier-kokoro in Docker Desktop, then try again.");
      } catch (err) {
        if (closed) return;
        retry(/port is already allocated|address already in use/i.test(err.message) ?
          "Port 8880 is busy. Check which app is using it before retrying." :
          "Docker couldn't start Kokoro. Check your connection, free disk space and Docker Desktop. " + err.message.slice(-220));
      }
    };

    async function check({ reconnect = reconnectMode } = {}) {
      show(0, reconnect ? "Checking the Kokoro install that already worked on this computer…" : "Checking for Kokoro on this computer…", { busy: true });
      addDeviceFallback();
      if (await probeEngine() || closed) return;
      try {
        await docker(["version", "--format", "{{.Server.Version}}"]);
      } catch (err) {
        if (closed) return;
        if (err.code === "ENOENT") {
          retry("Docker Desktop is not installed yet. Install it, open it and finish its setup. Then return here and check again.");
          addButton("Get Docker Desktop", () => window.open("https://www.docker.com/products/docker-desktop/"));
        } else {
          retry("Docker is installed, but Docker Desktop is not running. Open it and wait for startup to finish.");
          addButton("Start Docker Desktop", async () => {
            show(0, "Starting Docker Desktop. Accept any setup prompts in Docker.", { busy: true });
            addDeviceFallback();
            try { await docker(["desktop", "start"], 120000); if (!closed) check({ reconnect }); }
            catch { if (!closed) retry("Open Docker Desktop from your applications and wait for it to finish starting."); }
          });
        }
        return;
      }
      if (closed) return;
      try {
        const endpoint = (!process.env.DOCKER_CONTEXT && process.env.DOCKER_HOST) || await docker(["context", "inspect", "--format", "{{.Endpoints.docker.Host}}"]);
        if (!/^(npipe|unix):/.test(endpoint)) return retry("Select a local Docker Desktop context to run Kokoro on this computer.");
        const existing = await docker(["ps", "-a", "--filter", "name=^/atelier-kokoro$", "--format", "{{.Image}} {{.State}}"]);
        if (closed) return;
        if (existing && !existing.startsWith("ghcr.io/remsky/kokoro-fastapi-cpu:latest ")) return retry("Another container uses the name atelier-kokoro. Check Docker Desktop.");
        if (existing.endsWith(" running")) return retry("Kokoro is running but the test phrase failed. Wait for startup to finish and check again.");
        if (reconnect) {
          if (!existing) {
            show(1, "Docker is ready, but atelier-kokoro is missing. Atelier remembers that this install worked before, so it can restore it without repeating the voice choices.");
            addButton("Restore Kokoro", () => start(false), true);
            addDeviceFallback();
            return;
          }
          runnerMessage.setText("Kokoro was verified before. Starting the existing atelier-kokoro container…");
          await start(true);
          return;
        }
        show(1, existing ? "Kokoro is already installed. Start it to test the voice." :
          "Docker is ready. Atelier will download the Kokoro image once, start atelier-kokoro on localhost only, and test the voice.");
        addButton(existing ? "Start Kokoro" : "Download & start", () => start(Boolean(existing)), true);
        addDeviceFallback();
      } catch {
        if (!closed) retry("Check that Docker Desktop is running with Linux containers.");
      }
    }

    kokoroChoiceBtn.onclick = () => {
      if (heartReady) return use(voice);
      goStep(2);
    };
    checkDockerBtn.onclick = () => check();
    manualBtn.onclick = () => showManual();
    manualCheck.onclick = () => check();
    manualBack.onclick = () => showDocker();
    backBtn.onclick = () => {
      if (busy) return;
      if (currentStep === 3) goStep(2);
      else if (currentStep === 2 && manualOpen) showDocker();
      else if (currentStep === 2) goStep(1);
    };
    closeBtn.onclick = () => modal.close();

    if (reconnectMode) check({ reconnect: true });
    else goStep(1);
  }
  cancelNarration() {
    this.speechToken = null;
    this.restartSpeech = false;
    this.ttsSentences = [];
    this.ttsSentenceIndex = 0;
    this.ttsCharIndex = 0;
    if (this.voiceAudio) {
      this.voiceAudio.pause();
      URL.revokeObjectURL(this.voiceAudio.src);
      this.voiceAudio = null;
    }
    if (this.utterance) {
      this.utterance = null;
      window.speechSynthesis.cancel();
      window.speechSynthesis.resume();
    }
  }

  _splitNarrationSentences(text) {
    const raw = String(text || "");
    if (!raw.trim()) return [];
    try {
      if (typeof Intl !== "undefined" && Intl.Segmenter) {
        const segmenter = new Intl.Segmenter(undefined, { granularity: "sentence" });
        const out = [];
        for (const part of segmenter.segment(raw)) {
          const piece = String(part.segment || "");
          const clean = piece.trim();
          if (!clean) continue;
          const leading = piece.length - piece.trimStart().length;
          out.push({
            text: clean,
            start: part.index + leading,
            end: part.index + piece.length,
          });
        }
        if (out.length) return out;
      }
    } catch (_) {}
    return [{ text: raw.replace(/\s+/g, " ").trim(), start: 0, end: raw.length }];
  }

  _sentenceIndexForChar(charIndex) {
    const list = this.ttsSentences || [];
    if (!list.length) return 0;
    const idx = Math.max(0, Number(charIndex) || 0);
    for (let i = 0; i < list.length; i++) {
      if (idx < (list[i].end ?? Infinity)) return i;
    }
    return list.length - 1;
  }

  _sentenceIndexForProgress(progress) {
    const list = this.ttsSentences || [];
    if (list.length <= 1) return 0;
    const total = list.reduce((sum, item) => sum + Math.max(1, String(item.text || "").length), 0);
    const target = Math.max(0, Math.min(1, Number(progress) || 0)) * total;
    let cumulative = 0;
    for (let i = 0; i < list.length; i++) {
      cumulative += Math.max(1, String(list[i].text || "").length);
      if (target <= cumulative) return i;
    }
    return list.length - 1;
  }

  autoReaderVoice(voices) {
    return voices.find(v => v.localService && /^en[-_]/i.test(v.lang)) || voices.find(v => v.localService);
  }

  readerVoices() {
    const score = v => (/^en\b/i.test(v.lang.replace("_", "-")) ? 100 : 0)
      + (/natural|neural|premium|enhanced|online/i.test(v.name) ? 20 :
        /samantha|ava|daniel|karen|alex/i.test(v.name) ? 10 : 0)
      + Number(v.default);
    return [...(window.speechSynthesis?.getVoices?.() || [])].sort((a,b) => score(b) - score(a));
  }

  speakCurrentParagraph() {
    this.cancelNarration();
    if (!this.ttsActive || !this.ttsNodes.length) return;
    this.bodyEl?.classList.remove("at-tts-active");
    this.bodyEl?.querySelectorAll(".at-tts-active").forEach((el) => el.classList.remove("at-tts-active"));
    if (this.ttsIdx >= this.ttsNodes.length) {
      if (this.epub && this.chapterIndex < this.epub.spine.length - 1) {
        this.ttsPaused = true;
        this.findNarration(true);
      } else {
        this.stopListen();
      }
      return;
    }
    const {el, text: txt} = this.ttsNodes[this.ttsIdx];
    this.ttsSentences = this._splitNarrationSentences(txt);
    this.ttsSentenceIndex = 0;
    this.ttsCharIndex = 0;
    el.classList.add("at-tts-active");
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    if (this.listenState) {
      this.listenState = this._listenSnapshot({ active: true, paused: Boolean(this.ttsPaused) });
      this._persistListenState(false);
    }
    if (this.progressLabel && this.ttsBarEl && !this.ttsPaused && !this.barPaused)
      this.progressLabel.setText((this.ttsIdx + 1) + "/" + this.ttsNodes.length);
    else this.renderTtsBar();
    if (this.ttsPaused) {
      this.restartSpeech = true;
      this._syncAudioPill();
      return;
    }
    const token = this.speechToken = {};
    const finish = () => {
      if (this.speechToken !== token || !this.ttsActive || this.ttsPaused) return;
      this.ttsIdx++;
      if (this.listenState) {
        this.listenState = this._listenSnapshot({ active: true, paused: false });
        this._persistListenState(false);
      }
      this.speakCurrentParagraph();
    };
    const local = this.ttsVoice.startsWith("local:");
    const kokoro = this.ttsVoice.startsWith("kokoro:");
    const saved = this.ttsVoice.startsWith("saved:");
    const fail = () => {
      if (this.speechToken !== token) return;
      this.ttsPaused = true;
      this.cancelNarration();
      this.restartSpeech = true;
      if (this.listenState) {
        this.listenState = this._listenSnapshot({ active: true, paused: true });
        this._persistListenState(true);
      }
      this.renderTtsBar();
      this._syncAudioPill();
      if (local) return new Notice("On-device narration failed. Open Voice pack to reinstall, or choose another voice.");
      if (saved) return new Notice("Chapter audio is missing or incomplete. Finish syncing Reader Audio, then resume or pick a device voice.");
      if (kokoro) {
        if (!this.kokoroKnown) return this.setupNarrator(this.ttsVoice);
        this.kokoroOffline = true;
        this.renderTtsBar();
        return new Notice("Kokoro couldn't play. Choose Reconnect or switch to a device voice.");
      }
      if (!window.speechSynthesis) return new Notice("This device needs a saved chapter. Save it with Kokoro on desktop and sync Reader Audio.");
      new Notice("This voice couldn't play. Choose another voice and resume.");
    };
    try {
      if (kokoro || saved || local) {
        if (local) this.progressLabel?.setText("Preparing...");
        const source = local ? this.localNarration.render(txt,this.ttsVoice.slice(6),()=>this.speechToken === token) : saved ? this.savedParagraph(this.ttsVoice.slice(6),this.ttsIdx) : this.requestNarration(this.ttsVoice, txt);
        source.then(response => {
          if (this.speechToken !== token) return;
          if (local) this.progressLabel?.setText((this.ttsIdx+1) + "/" + this.ttsNodes.length);
          const audio = this.voiceAudio = new Audio();
          if (kokoro && (!this.kokoroKnown || this.kokoroOffline)) {
            this.kokoroKnown = true;
            this.kokoroOffline = false;
            window.localStorage.setItem("atelier.reader.kokoroReady","1");
            this.renderTtsBar();
          }
          audio.onerror = fail;
          audio.onended = finish;
          if (this.ttsSentences.length > 1) {
            audio.ontimeupdate = () => {
              if (this.speechToken !== token || !this.ttsActive || this.ttsPaused) return;
              const duration = Number(audio.duration);
              if (!Number.isFinite(duration) || duration <= 0) return;
              const nextIdx = this._sentenceIndexForProgress(audio.currentTime / duration);
              if (nextIdx !== this.ttsSentenceIndex) {
                this.ttsSentenceIndex = nextIdx;
                this._syncAudioPill();
              }
            };
          }
          audio.src = URL.createObjectURL(new Blob([response.arrayBuffer], {type:local ? "audio/wav" : "audio/mpeg"}));
          audio.playbackRate = this.ttsRate;
          if (!this.ttsPaused) return audio.play().then(() => {
            if (this.speechToken === token && kokoro) this._markKokoroVerified(this.ttsVoice);
          }).catch(err => {
            if (this.speechToken !== token) return;
            if (err.name !== "NotAllowedError") return fail();
            this.ttsPaused = true;
            this.renderTtsBar();
            new Notice("Tap Resume to allow audio on this device.");
          });
        }).catch(fail);
        return;
      }
      const voices = this.readerVoices();
      const preferred = voices.find(v => "device:" + v.voiceURI === this.ttsVoice) ||
        this.autoReaderVoice(voices);
      if (!window.speechSynthesis) return fail();
      const utt = this.utterance = new SpeechSynthesisUtterance(txt);
      utt.rate = this.ttsRate;
      if (preferred) {
        utt.voice = preferred;
        utt.lang = preferred.lang;
      }
      if (this.ttsSentences.length > 1) {
        utt.onboundary = (ev) => {
          if (this.speechToken !== token || !this.ttsActive || this.ttsPaused) return;
          const charIndex = Number(ev?.charIndex);
          if (!Number.isFinite(charIndex)) return;
          this.ttsCharIndex = charIndex;
          const nextIdx = this._sentenceIndexForChar(charIndex);
          if (nextIdx !== this.ttsSentenceIndex) {
            this.ttsSentenceIndex = nextIdx;
            this._syncAudioPill();
          }
        };
      }
      utt.onend = finish;
      utt.onerror = fail;
      window.speechSynthesis.speak(utt);
    } catch (_) { fail(); }
  }

  renderTtsBar() {
    if (!this.ttsActive) {
      if (this.ttsBarEl) {
        this.ttsBarEl.remove();
        this.ttsBarEl = null;
      }
      this._syncAudioPill();
      return;
    }
    if (!this.ttsBarEl && this.contentEl) {
      this.ttsBarEl = this.contentEl.createDiv({ cls: "at-tts-bar" });
    }
    if (!this.ttsBarEl) return;
    this.ttsBarEl.empty();
    const playPause = this.ttsBarEl.createEl("button", {
      cls: "at-hl-pop-btn accent",
      attr: { type: "button" },
    });
    const pauseIco = typeof AT_ICONS !== "undefined" && AT_ICONS.pause ? "pause" : "audio";
    setAtButtonContent(playPause, this.ttsPaused ? "play" : pauseIco, this.ttsPaused ? "Resume" : "Pause", { size: 12 });
    playPause.addEventListener("click", () => this.toggleListen());

    this.barPaused = this.ttsPaused;
    const picker = this.ttsBarEl.createEl("select", {
      cls: "at-reader-voice", attr: { "aria-label": "Narration voice" }
    });
    const voices = this.readerVoices();
    const auto = this.autoReaderVoice(voices);
    picker.createEl("option", {value: "", text: auto ? "Auto · " + auto.name : "System default"});
    for (const local of [true, false]) {
      const group = picker.createEl("optgroup", {attr:{label: local ? "On device" : "Online · sends text to provider"}});
      for (const v of voices.filter(v => v.localService === local))
        group.createEl("option", {value: "device:" + v.voiceURI, text: v.name + " · " + v.lang});
      if (!group.children.length) group.remove();
    }
    const saved = this.savedNarrators();
    if (saved.length) {
      const group = picker.createEl("optgroup", {attr:{label:"Saved on this device"}});
      for (const [id,name] of saved) group.createEl("option", {value:"saved:" + id, text:name + " · offline"});
    }
    if (this.localNarration?.ready) {
      const group = picker.createEl("optgroup",{attr:{label:"Kokoro on this phone"}});
      for (const [id,name] of this.narratorChoices)
        group.createEl("option",{value:"local:"+id,text:name+" (phone)"});
    }
    if (!obsidianMod.Platform?.isMobile || this.narratorHost) {
      const neural = picker.createEl("optgroup", {attr:{label:this.kokoroKnown ? "Kokoro" : "Kokoro · local engine"}});
      for (const [id,name] of this.narratorChoices)
        neural.createEl("option", {value:"kokoro:" + id, text:name});
      if (this.kokoroOffline) neural.createEl("option",{value:"setup", text:"Reconnect Kokoro…"});
    }
    picker.createEl("option", {value:"compare", text:obsidianMod.Platform?.isMobile ? "Voice pack & connections" : "Compare voices"});
    picker.createEl("option", {value:"help", text:"Voice & offline help..."});
    picker.value = this.ttsVoice;
    if (picker.selectedIndex < 0) picker.selectedIndex = 0;
    picker.title = picker.selectedOptions[0].text;
    picker.addEventListener("keydown", e => e.stopPropagation());
    picker.addEventListener("change", () => {
      const value = picker.value;
      if (value === "compare") {
        picker.value = this.ttsVoice;
        this.compareNarrators();
      } else if (value === "help") {
        picker.value = this.ttsVoice;
        this.narrationHelp();
      } else if (value === "setup") {
        picker.value = this.ttsVoice;
        this.setupNarrator(this.ttsVoice.startsWith("kokoro:") ? this.ttsVoice : "kokoro:af_heart", {
          reconnect: Boolean(this.kokoroOffline && this._getKokoroVerifiedInstall?.()),
        });
      } else if (value.startsWith("kokoro:") && !this.kokoroKnown) {
        picker.value = this.ttsVoice;
        this.checkNarrator(value);
      } else this.selectNarrator(value);
    });

    if (!this.localNarration?.ready && !this.kokoroKnown && !this.audioCheck && !this.ttsVoice.startsWith("saved:")) {
      const demo = this.ttsBarEl.createEl("button",{text:"Try Kokoro",cls:"at-hl-pop-btn accent",attr:{type:"button",title:"Compare a short sample with your device voice"}});
      demo.onclick = () => this.compareNarrators();
    }
    if (this.audioCheck) this.ttsBarEl.createSpan({cls:"at-panel-meta",text:"Checking voice..."});
    if (this.audioJob || (this.ttsVoice.startsWith("kokoro:") && this.kokoroKnown && !this.kokoroOffline &&
        !saved.some(([id]) => "kokoro:" + id === this.ttsVoice))) {
      this.saveAudioButton = this.ttsBarEl.createEl("button", {
        cls:"at-hl-pop-btn", text:"Save chapter", attr:{type:"button",title:"Save chapter audio in the vault for offline listening and mobile sync"}
      });
      this.saveAudioButton.onclick = () => this.saveChapterAudio();
      this.updateAudioJob();
    }
    if (this.kokoroOffline && this.ttsVoice.startsWith("kokoro:")) {
      const reconnect = this.ttsBarEl.createEl("button",{cls:"at-hl-pop-btn",text:"Reconnect"});
      reconnect.onclick = () => this.setupNarrator(this.ttsVoice, { reconnect: true });
    }

    const speedBtn = this.ttsBarEl.createEl("button", {
      cls: "at-hl-pop-btn",
      text: `${this.ttsRate.toFixed(2).replace(/\.00$/, ".0")}×`,
      attr: { type: "button", title: "Cycle playback speed" },
    });
    speedBtn.addEventListener("click", () => {
      const speeds = [0.85, 1.0, 1.25, 1.5, 1.75];
      const next = speeds[(speeds.indexOf(this.ttsRate) + 1) % speeds.length];
      this.ttsRate = next;
      this.restartSpeech = true;
      this.renderTtsBar();
      if (!this.ttsPaused) this.speakCurrentParagraph();
    });

    const nextB = this.ttsBarEl.createEl("button", {
      cls: "at-hl-pop-btn",
      attr: { type: "button", title: "Next paragraph", "aria-label": "Next paragraph" },
    });
    mountAtIcon(nextB, "chevron-right", { size: 13 });
    nextB.addEventListener("click", () => {
      this.ttsIdx += 1;
      this.ttsPaused = false;
      this.speakCurrentParagraph();
    });

    this.progressLabel = this.ttsBarEl.createSpan({
      cls: "at-panel-meta",
      text: `${Math.min(this.ttsIdx + 1, this.ttsNodes.length)}/${this.ttsNodes.length}`,
    });

    const stopB = this.ttsBarEl.createEl("button", {
      cls: "at-hl-pop-btn danger",
      attr: { type: "button", title: "Stop listening", "aria-label": "Stop listening" },
    });
    mountAtIcon(stopB, "close", { size: 12 });
    stopB.addEventListener("click", () => this.stopListen());
    this._syncAudioPill();
  }

  stopListen(clearChrome = true, opts = {}) {
    const preserve = Boolean(opts?.preserve);
    const wasActive = this.ttsActive;
    this.narrationSearch = null;
    this.audioCheck = this.audioCache = this.audioPrefix = null;
    this.ttsActive = false;
    this.comparison?.close();
    this.narratorModal?.close();
    this.ttsPaused = false;
    this._ttsContinueNext = false;
    this.ttsNodes = [];
    this.ttsSentences = [];
    this.ttsSentenceIndex = 0;
    this.ttsCharIndex = 0;
    this.bodyEl?.classList.remove("at-tts-active");
    this.bodyEl?.querySelectorAll(".at-tts-active").forEach((el) => el.classList.remove("at-tts-active"));
    try {
      this.cancelNarration();
    } catch (_) {}
    if (this.ttsBarEl) {
      this.ttsBarEl.remove();
      this.ttsBarEl = null;
    }
    if (!preserve) {
      this.listenState = null;
      if (this.bookMeta) delete this.bookMeta.listen;
      if (this._listenPersistTimer) {
        clearTimeout(this._listenPersistTimer);
        this._listenPersistTimer = null;
      }
      if (this.bookSlug) this._persistListenState(true);
    } else if (wasActive && this.listenState && opts?.persist !== false) {
      this.listenState = this._listenSnapshot({ active: false, paused: true, resumable: true });
      this._persistListenState(Boolean(opts?.refresh));
    }
    if (clearChrome) { this.localNarration?.close(); this.renderChromeState(); }
    this._syncAudioPill();
  }

  async toggleBookmark() {
    const existingIdx = this.bookmarks.findIndex((b) => b.chapterIndex === this.chapterIndex);
    const liveRatio = this.getScrollRatio();
    if (existingIdx >= 0) {
      this.bookmarks.splice(existingIdx, 1);
      new Notice("Bookmark removed.");
    } else {
      const preview = (this.bodyEl?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 110);
      this.bookmarks.unshift({
        id: `bm_${Date.now()}`,
        chapterIndex: this.chapterIndex,
        chapterTitle: this.currentChapterLabel(),
        scrollRatio: Number(liveRatio.toFixed(3)),
        excerpt: preview,
        created: window.moment().format("YYYY-MM-DD"),
      });
      new Notice(`Bookmarked: ${this.currentChapterLabel()}`);
    }
    this.updateTopBarCounts();
    if (this.drawerEl) this.buildDrawer(this.drawerEl);
    await this.saveReadingState(liveRatio);
  }

  async renderReaderShell(restoreScrollRatio = 0) {
    if (this._scrollFadeCtrl) {
      try { this._scrollFadeCtrl.destroy(); } catch (_) {}
      this._scrollFadeCtrl = null;
    }
    const root = this.contentEl;
    root.empty();
    root.addClass("atelier-reader-root");
    this.applyThemeClasses(root);

    // 1. Minimal Apple Books × Kavita Top Bar
    const bar = root.createDiv({ cls: "at-reader-bar" });
    const left = bar.createDiv({ cls: "at-reader-bar-group" });
    const backBtn = left.createEl("button", { cls: "at-reader-icon-btn", attr: { type: "button", "aria-label": "Back to Books" } });
    setAtButtonContent(backBtn, "arrow-left", "Books", { size: 13 });
    backBtn.addEventListener("click", async () => {
      await this.saveReadingState(null, { immediateSync: true });
      await this.plugin.activateStudioView("library", true);
    });

    const menuIco = typeof AT_ICONS !== "undefined" && AT_ICONS.menu ? "menu" : "layout-list";
    this.tocBtn = left.createEl("button", {
      cls: "at-reader-icon-btn",
      attr: { type: "button", "aria-label": "Contents", "aria-expanded": String(this.drawerOpen) },
    });
    setAtButtonContent(this.tocBtn, menuIco, "Contents", { size: 13 });
    this.tocBtn.addEventListener("click", () => {
      this.drawerOpen = !this.drawerOpen;
      if (this.drawerOpen) this.appearOpen = false;
      this.renderChromeState();
    });

    const findBtn = left.createEl("button", {
      cls: "at-reader-icon-btn",
      attr: { type: "button", title: "Find in book (/)", "aria-label": "Find in book" },
    });
    setAtButtonContent(findBtn, "search", "Find", { size: 13 });
    findBtn.addEventListener("click", () => {
      this.drawerTab = "search";
      this.drawerOpen = true;
      this.appearOpen = false;
      this.buildDrawer(this.drawerEl);
      this.renderChromeState();
      setTimeout(() => this.drawerEl?.querySelector(".at-reader-search-inp")?.focus(), 40);
    });

    const titleWrap = bar.createDiv({ cls: "at-reader-title-wrap" });
    this.bookTitleEl = titleWrap.createSpan({
      cls: "at-reader-book-title clickable",
      text: this.bookMeta?.title || this.epub.title,
      attr: { title: "Click to edit book title, shelf & cover" },
    });
    this.bookTitleEl.addEventListener("click", async () => {
      const ov = await this.plugin.loadBookOverrides();
      const cats = Array.from(new Set([...(ov.categories || []), this.bookMeta?.category || "Craft & Reference"]));
      new AtelierBookEditModal(this.app, this.plugin, this.bookMeta || { slug: this.bookSlug, title: this.epub.title, author: this.epub.author }, cats, (updated) => {
        if (this.bookMeta) Object.assign(this.bookMeta, updated);
        if (this.bookTitleEl && updated.title) this.bookTitleEl.setText(updated.title);
        this.plugin.refreshOpenViews(true, false, [BOOKS_OVERRIDES_PATH, BOOKS_CATALOG_PATH]);
      }).open();
    });
    this.chapterTitleEl = titleWrap.createSpan({ cls: "at-reader-chapter-sub", text: this.currentChapterLabel() });

    const right = bar.createDiv({ cls: "at-reader-bar-group" });
    // Live Focus Countdown Pill (visible while Deep-Work Focus Timer is active)
    this.readerTimerEl = right.createEl("button", {
      cls: `at-reader-icon-btn at-reader-focus-pill at-live-timer${this.plugin.focusRunning ? " running" : ""}`,
      attr: { type: "button", title: "Focus Timer (f)" },
    });
    if (typeof setAtButtonContent === "function") {
      setAtButtonContent(this.readerTimerEl, "timer", this.plugin.formatFocusText(), { size: 13.5, accent: true });
    } else {
      this.readerTimerEl.setText(this.plugin.formatFocusText());
    }
    this.readerTimerEl.addEventListener("click", () => this.plugin.toggleFocusTimer());

    // Reader narration
    if (typeof window !== "undefined") {
      this.ttsBtn = right.createEl("button", {
        cls: `at-reader-icon-btn at-reader-tts-btn${this.ttsActive ? " active" : ""}`,
        text: this.ttsActive ? "Listening" : "Listen",
        attr: { title: "Listen aloud (l)", "aria-label": "Listen aloud" },
      });
      this.ttsBtn.addEventListener("click", () => this.toggleListen());
    }

    this.bmBtn = right.createEl("button", {
      cls: "at-reader-icon-btn",
      attr: { type: "button", title: "Bookmark chapter (b)", "aria-label": "Bookmark chapter" },
    });
    setAtButtonContent(this.bmBtn, "star", "Bookmark", { size: 13 });
    this.bmBtn.addEventListener("click", () => this.toggleBookmark());

    this.aaBtn = right.createEl("button", {
      cls: `at-reader-icon-btn at-reader-aa-btn${this.appearOpen ? " active" : ""}`,
      text: "Aa",
      attr: {
        type: "button",
        title: "Typography & Profiles (a)",
        "aria-label": "Typography and appearance",
        "aria-expanded": String(this.appearOpen),
      },
    });
    this.aaBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this.appearOpen = !this.appearOpen;
      if (this.appearOpen) this.drawerOpen = false;
      if (!this.appearOpen) this.aaBtn?.blur();
      this.renderChromeState();
    });

    const noteBtn = right.createEl("button", {
      cls: "at-reader-icon-btn",
      attr: { type: "button", "aria-label": "Open Book Note" },
    });
    setAtButtonContent(noteBtn, "arrow-up-right", "Book Note", { iconPos: "right", size: 12.5 });
    noteBtn.addEventListener("click", () => this.openOrCreateBookNote());

    const curFmtDet =
      typeof EPUB_CORE.detectBookFormat === "function"
        ? EPUB_CORE.detectBookFormat(this.epubPath || `book.${this.epub?.format || "epub"}`)
        : { convertible: true };
    if (curFmtDet.convertible) {
      const convBtn = right.createEl("button", {
        cls: "at-reader-icon-btn",
        attr: {
          type: "button",
          "data-action": "reader-convert-markdown",
          title: "Convert to Markdown… (original file stays untouched)",
          "aria-label": "Convert to Markdown",
        },
      });
      setAtButtonContent(convBtn, "code-md", "To MD", { size: 12.5 });
      convBtn.addEventListener("click", () => this.openConvertToMarkdownDialog());
    }

    this.quietBtn = right.createEl("button", {
      cls: `at-reader-icon-btn${this.quietMode ? " active" : ""}`,
      text: this.quietMode ? "Exit Quiet" : "Quiet",
      attr: { type: "button", title: "Toggle Quiet Mode (q)", "aria-label": "Toggle Quiet Mode" },
    });
    this.quietBtn.addEventListener("click", () => {
      this.quietMode = !this.quietMode;
      this.renderChromeState();
    });

    // Subtle chapter reading progress hairline just beneath top bar
    const topProgTrack = root.createDiv({ cls: "at-reader-top-progress", attr: { "aria-hidden": "true" } });
    this.topProgressFillEl = topProgTrack.createDiv({ cls: "at-reader-top-progress-fill" });

    // 1.5 Reader Shortcuts Bar (toggled via '?')
    this.kbdBarEl = root.createDiv({ cls: `at-reader-kbd-bar${this.kbdHelpOpen ? " open" : ""}` });
    for (const [k, d] of [
      ["← →", "Turn page"],
      ["Space", "Next spread"],
      ["a", "Typography"],
      ["t", "Contents"],
      ["c", "Chapter Note"],
      ["/", "Find"],
      ["b", "Bookmark"],
      ["l", "Listen"],
      ["f", "Focus"],
      ["q", "Quiet"],
    ]) {
      const chip = this.kbdBarEl.createSpan({ cls: "at-kbd-item" });
      chip.createEl("kbd", { text: k });
      chip.createSpan({ text: d });
    }

    // 1.8 Mobile & Drawer Backdrop Scrim (inert when closed; dismisses drawer/Aa without turning page)
    this.backdropEl = root.createDiv({
      cls: `at-reader-overlay-backdrop${this.drawerOpen || this.appearOpen ? " open" : ""}${this.drawerOpen ? " is-drawer" : this.appearOpen ? " is-appear" : ""}`,
      attr: { "aria-hidden": "true" },
    });
    this.backdropEl.inert = !(this.drawerOpen || this.appearOpen);
    this.backdropEl.addEventListener("click", (e) => {
      e.stopPropagation();
      this._dismissedOverlayAt = Date.now();
      this.drawerOpen = false;
      this.appearOpen = false;
      this.aaBtn?.blur();
      this.renderChromeState();
    });

    // 2. Appearance & Reading Profiles Popover (adapts to docked bottom sheet on <= 640px)
    this.appearPopEl = root.createDiv({ cls: `at-reader-appear-pop${this.appearOpen ? " open" : ""}` });
    this.appearPopEl.inert = !this.appearOpen;
    this.appearPopEl.setAttribute("aria-hidden", String(!this.appearOpen));
    this.buildAppearancePopover(this.appearPopEl);

    // 3. Slide-Over Left Drawer (Contents | Highlights | Bookmarks | Find)
    this.drawerEl = root.createDiv({ cls: `at-reader-drawer${this.drawerOpen ? " open" : ""}` });
    this.drawerEl.inert = !this.drawerOpen;
    this.drawerEl.setAttribute("aria-hidden", String(!this.drawerOpen));
    this.buildDrawer(this.drawerEl);
    let drawerSwipeX = 0;
    let drawerSwipeY = 0;
    let drawerSwipeAt = 0;
    this.drawerEl.addEventListener(
      "touchstart",
      (e) => {
        if (e.touches && e.touches.length === 1) {
          drawerSwipeX = e.touches[0].clientX;
          drawerSwipeY = e.touches[0].clientY;
          drawerSwipeAt = Date.now();
        }
      },
      { passive: true }
    );
    this.drawerEl.addEventListener(
      "touchend",
      (e) => {
        if (!this.drawerOpen || !drawerSwipeAt) return;
        const t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        const dir = CORE.classifySwipeGesture(
          t.clientX - drawerSwipeX,
          t.clientY - drawerSwipeY,
          Date.now() - drawerSwipeAt
        );
        drawerSwipeAt = 0;
        if (dir === "left") {
          this._lastSwipeAt = Date.now();
          this._dismissedOverlayAt = Date.now();
          this.drawerOpen = false;
          this.renderChromeState();
        }
      },
      { passive: true }
    );

    // 4. Main Editorial Reading Stage (tap zones + tactile touch-swipe + horizontal trackpad turns)
    this.stageEl = root.createDiv({ cls: "at-reader-stage", attr: { "data-reader-tap-zones": "active" } });
    this.bodyEl = this.stageEl.createEl("article", { cls: "at-reader-body" });
    this.tapFlashEl = root.createDiv({ cls: "at-reader-tap-flash", attr: { "aria-hidden": "true" } });

    if (this._resizeObserver) {
      try { this._resizeObserver.disconnect(); } catch (_) {}
      this._resizeObserver = null;
    }
    if (typeof ResizeObserver !== "undefined") {
      let lastSpread = this.isSpreadMode();
      this._resizeObserver = new ResizeObserver(() => {
        if (!this.contentEl?.isConnected) return;
        const nextSpread = this.isSpreadMode();
        if (nextSpread !== lastSpread) {
          lastSpread = nextSpread;
          this.applyThemeClasses(this.contentEl);
          this.updateFooterProgress(this.getScrollRatio());
        }
      });
      this._resizeObserver.observe(root);
    }

    // Subtle floating edge page-turn buttons for 2-Column Spread mode
    const edgePrev = root.createEl("button", {
      cls: "at-reader-edge-btn prev",
      attr: { type: "button", title: "Previous page (←)", "aria-label": "Previous page" },
    });
    mountAtIcon(edgePrev, "chevron-left", { size: 16 });
    edgePrev.addEventListener("click", () => this.turnPage(-1));
    const edgeNext = root.createEl("button", {
      cls: "at-reader-edge-btn next",
      attr: { type: "button", title: "Next page (→)", "aria-label": "Next page" },
    });
    mountAtIcon(edgeNext, "chevron-right", { size: 16 });
    edgeNext.addEventListener("click", () => this.turnPage(1));

    const beginStageGesture = (x, y) => {
      this._stagePointerStart = {
        x,
        y,
        maxMovedPx: 0,
        ts: Date.now(),
        hadOpenChrome: Boolean(this.appearOpen || this.drawerOpen || this.activePopoverEl || this.activeFootnoteEl),
        hadSelection: Boolean(window.getSelection && window.getSelection().toString().trim()),
      };
    };

    const updateStageMove = (x, y) => {
      if (!this._stagePointerStart) return;
      const dist = Math.hypot(x - this._stagePointerStart.x, y - this._stagePointerStart.y);
      if (dist > this._stagePointerStart.maxMovedPx) {
        this._stagePointerStart.maxMovedPx = dist;
      }
    };

    this.stageEl.addEventListener(
      "pointerdown",
      (e) => {
        if (typeof e.button === "number" && e.button !== 0) return;
        beginStageGesture(e.clientX, e.clientY);
      },
      { passive: true }
    );
    this.stageEl.addEventListener(
      "pointermove",
      (e) => {
        if (!this._stagePointerStart) return;
        updateStageMove(e.clientX, e.clientY);
      },
      { passive: true }
    );

    let touchStartX = 0;
    let touchStartY = 0;
    let touchStartAt = 0;
    let touchMulti = false;
    let touchHadOpenChrome = false;
    this.stageEl.addEventListener(
      "touchstart",
      (e) => {
        if (!e.touches || e.touches.length !== 1) {
          touchMulti = true;
          touchStartAt = 0;
          return;
        }
        touchMulti = false;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
        touchStartAt = Date.now();
        touchHadOpenChrome = Boolean(this.appearOpen || this.drawerOpen || this.activePopoverEl || this.activeFootnoteEl);
        if (!this._stagePointerStart || Date.now() - this._stagePointerStart.ts > 60) {
          beginStageGesture(touchStartX, touchStartY);
        }
      },
      { passive: true }
    );
    this.stageEl.addEventListener(
      "touchmove",
      (e) => {
        if (touchMulti || !e.touches || e.touches.length !== 1) return;
        updateStageMove(e.touches[0].clientX, e.touches[0].clientY);
      },
      { passive: true }
    );
    this.stageEl.addEventListener(
      "touchend",
      (e) => {
        if (touchMulti || !touchStartAt) {
          touchMulti = false;
          touchStartAt = 0;
          return;
        }
        const elapsedMs = Date.now() - touchStartAt;
        touchStartAt = 0;
        const sel = window.getSelection();
        if (sel && !sel.isCollapsed) return;
        const t = e.changedTouches && e.changedTouches[0];
        if (!t) return;
        const dx = t.clientX - touchStartX;
        const dy = t.clientY - touchStartY;
        updateStageMove(t.clientX, t.clientY);
        const dir = CORE.classifySwipeGesture(dx, dy, elapsedMs);
        if (!dir) return;
        this._lastSwipeAt = Date.now();
        if (this.drawerOpen && dir === "left") {
          this._dismissedOverlayAt = Date.now();
          this.drawerOpen = false;
          this.renderChromeState();
          return;
        }
        if (touchHadOpenChrome || this.appearOpen || this.drawerOpen) {
          this._dismissedOverlayAt = Date.now();
          this.appearOpen = false;
          this.drawerOpen = false;
          this.aaBtn?.blur();
          this.renderChromeState();
          return;
        }
        this.triggerTapZoneFeedback(dir === "left" ? "next" : "prev");
        this.turnPage(dir === "left" ? 1 : -1);
      },
      { passive: true }
    );
    this.stageEl.addEventListener("click", (e) => {
      this.handleStageTap(e);
    });
    this.stageEl.addEventListener(
      "wheel",
      (e) => {
        if (this.isSpreadMode()) return; // Native smooth horizontal trackpad pagination in 2-Col spread!
        const nowTs = Date.now();
        if (nowTs < this._swipeLockUntil) return;
        if (Math.abs(e.deltaX) >= 62 && Math.abs(e.deltaX) > Math.abs(e.deltaY) * 2.4) {
          const sel = window.getSelection();
          if (sel && !sel.isCollapsed) return;
          this._swipeLockUntil = nowTs + 520;
          if (e.deltaX > 0) this.turnPage(1);
          else this.turnPage(-1);
        }
      },
      { passive: true }
    );

    this.stageEl.addEventListener("scroll", () => {
      if (this.plugin.settings.readerFocusSpotlight && !this.isApertureManagingReaderSpotlight() && !this._spotlightRaf) {
        this._spotlightRaf = requestAnimationFrame(() => {
          this._spotlightRaf = 0;
          this.updateParagraphSpotlight();
        });
      }
      if (this.scrollSaveTimer) clearTimeout(this.scrollSaveTimer);
      this.scrollSaveTimer = setTimeout(() => {
        const ratio = this.getScrollRatio();
        this.updateFooterProgress(ratio);
        this.saveReadingState(ratio);
      }, 240);
    });

    this.bodyEl.addEventListener("mouseup", () => {
      setTimeout(() => this.handleSelectionChange(), 20);
    });
    this.bodyEl.addEventListener("click", (e) => {
      if (this.plugin.settings.readerFocusSpotlight && !this.isApertureManagingReaderSpotlight()) {
        const blk = e.target.closest("p, blockquote, li");
        if (blk && this.bodyEl.contains(blk)) {
          const topBlk = blk.parentElement?.closest("blockquote, li") || blk;
          this.updateParagraphSpotlight(topBlk);
        }
      }
      const mark = e.target.closest("mark.at-hl");
      if (mark && mark.dataset.hlId) {
        const existing = this.highlights.find((h) => h.id === mark.dataset.hlId);
        if (existing) {
          e.stopPropagation();
          this.showExistingHighlightPopover(mark, existing);
        }
        return;
      }
      const epubLink = e.target.closest("a[data-epub-href]");
      if (epubLink) {
        e.preventDefault();
        const href = epubLink.getAttribute("data-epub-href") || "";
        if (this.isFootnoteLink(epubLink, href)) {
          this.previewFootnote(epubLink, href);
        } else {
          this.navigateToEpubHref(href);
        }
        return;
      }
      const img = e.target.closest("img");
      if (img && img.src) {
        const nw = img.naturalWidth || img.width || 0;
        const nh = img.naturalHeight || img.height || 0;
        if (Math.max(nw, nh) >= 64) {
          e.preventDefault();
          e.stopPropagation();
          const figCap = img.closest("figure")?.querySelector("figcaption")?.textContent?.trim() || "";
          this.openImageLightbox(img.src, figCap || img.alt || "");
        }
      }
    });

    // 5. Footer with Interactive Chapter Scrubber Slider + Hairline Progress Track
    const foot = root.createDiv({ cls: "at-reader-footer" });
    this.prevBtn = foot.createEl("button", { cls: "at-reader-nav-btn", attr: { type: "button" } });
    setAtButtonContent(this.prevBtn, "arrow-left", "Prev", { size: 13 });
    this.prevBtn.addEventListener("click", () => this.turnPage(-1));

    const scrubWrap = foot.createDiv({ cls: "at-reader-scrub-wrap" });
    const scrubRail = scrubWrap.createDiv({ cls: "at-scrub-rail" });
    this.scrubTicksEl = scrubRail.createDiv({ cls: "at-scrub-ticks", attr: { "aria-hidden": "true" } });
    this.scrubTooltipEl = scrubRail.createDiv({ cls: "at-scrub-tooltip", attr: { "aria-hidden": "true" } });
    this.scrubberEl = scrubRail.createEl("input", {
      cls: "at-reader-scrubber",
      type: "range",
      attr: {
        min: "0",
        max: String(Math.max(0, this.epub.spine.length - 1)),
        value: String(this.chapterIndex),
        "aria-label": "Chapter progress",
      },
    });
    this.footerMetaEl = scrubWrap.createSpan({ cls: "at-reader-footer-meta", text: "" });
    this.scrubberEl.addEventListener("input", () => {
      const idx = Number(this.scrubberEl.value);
      if (this.footerMetaEl) this.footerMetaEl.setText(`${this.currentChapterLabel(idx)} (${idx + 1}/${this.epub.spine.length})`);
      this.showScrubPreview(idx);
    });
    this.scrubberEl.addEventListener("pointermove", (ev) => {
      const rect = this.scrubberEl.getBoundingClientRect();
      if (!rect || rect.width <= 0) return;
      const frac = Math.max(0, Math.min(1, (ev.clientX - rect.left) / rect.width));
      const idx = Math.round(frac * Math.max(0, this.epub.spine.length - 1));
      this.showScrubPreview(idx);
    });
    this.scrubberEl.addEventListener("pointerleave", () => this.hideScrubPreview(160));
    this.scrubberEl.addEventListener("pointerup", () => this.hideScrubPreview(160));
    this.scrubberEl.addEventListener("blur", () => this.hideScrubPreview(100));
    this.scrubberEl.addEventListener("change", () => {
      this.hideScrubPreview(160);
      this.goToChapter(Number(this.scrubberEl.value));
    });

    this.nextBtn = foot.createEl("button", { cls: "at-reader-nav-btn", attr: { type: "button" } });
    setAtButtonContent(this.nextBtn, "arrow-right", "Next", { iconPos: "right", size: 13 });
    this.nextBtn.addEventListener("click", () => this.turnPage(1));

    const barTrack = root.createDiv({ cls: "at-reader-progress-track" });
    this.progressFillEl = barTrack.createDiv({ cls: "at-reader-progress-fill" });

    this.quietHudEl = root.createEl("button", {
      cls: "at-reader-quiet-hud",
      text: "",
      attr: { type: "button", title: "Quiet Mode · Click to show reader chrome (q)" },
    });
    this.quietHudEl.addEventListener("click", () => {
      this.quietMode = false;
      this.renderChromeState();
    });

    this.updateTopBarCounts();
    await this.renderChapter(restoreScrollRatio);
    this._scrollFadeCtrl = bindAtelierScrollEdgeFades(root);
  }

  triggerTapZoneFeedback(zone) {
    if (!this.stageEl || !zone) return;
    if (this._tapFlashTimer) {
      clearTimeout(this._tapFlashTimer);
      this._tapFlashTimer = null;
    }
    this.stageEl.dataset.tapZone = zone;
    if (this.tapFlashEl) {
      this.tapFlashEl.dataset.tapZone = zone;
      this.tapFlashEl.classList.remove("is-flashing");
      void this.tapFlashEl.offsetWidth;
      this.tapFlashEl.classList.add("is-flashing");
    }
    this._tapFlashTimer = setTimeout(() => {
      this._tapFlashTimer = null;
      if (this.stageEl) delete this.stageEl.dataset.tapZone;
      if (this.tapFlashEl) {
        this.tapFlashEl.classList.remove("is-flashing");
        delete this.tapFlashEl.dataset.tapZone;
      }
    }, 260);
  }

  async handleStageTap(e) {
    if (!this.stageEl || !this.epub || !e) return;
    if (e.defaultPrevented) return;
    if (typeof e.button === "number" && e.button !== 0) return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;

    const nowTs = Date.now();
    const start = this._stagePointerStart;
    this._stagePointerStart = null;
    if (nowTs - this._lastSwipeAt < 400) return;
    if (nowTs - this._dismissedOverlayAt < 350) return;

    const isFreshStart = Boolean(start && nowTs - start.ts < 1500);
    if (
      this.appearOpen ||
      this.drawerOpen ||
      this.activePopoverEl ||
      this.activeFootnoteEl ||
      (isFreshStart && start.hadOpenChrome)
    ) {
      let changed = false;
      if (this.appearOpen) {
        this.appearOpen = false;
        this.aaBtn?.blur();
        changed = true;
      }
      if (this.drawerOpen) {
        this.drawerOpen = false;
        changed = true;
      }
      if (this.activePopoverEl) this.dismissSelectionPopover();
      if (this.activeFootnoteEl) this.dismissFootnotePopover();
      this._dismissedOverlayAt = nowTs;
      if (changed) this.renderChromeState();
      return;
    }

    const endDist = isFreshStart ? Math.hypot((e.clientX || 0) - start.x, (e.clientY || 0) - start.y) : 0;
    const movedPx = isFreshStart ? Math.max(start.maxMovedPx || 0, endDist) : 0;
    const liveSel = Boolean(window.getSelection && window.getSelection().toString().trim());
    const hasTextSelection = liveSel || Boolean(isFreshStart && start.hadSelection);

    const target = e.target && e.target.nodeType === 1 ? e.target : e.target?.parentElement || null;
    const interactiveSel =
      'a, button, input, textarea, select, summary, label, img, video, audio, mark.at-hl, .at-hl, .at-hl-popover, .at-fn-popover, .at-reader-ch-note-card, .at-reader-chnote-box, .at-reader-appear-pop, .at-reader-drawer, .at-reader-topbar, .at-reader-bar, .at-reader-bottom, .at-reader-footer, .at-reader-edge-btn, .at-reader-quiet-hud, .at-tts-bar, [role="button"], [role="link"], [contenteditable]';
    const isInteractive = Boolean(target && typeof target.closest === "function" && target.closest(interactiveSel));

    if (
      CORE.shouldIgnoreReaderTapTarget({
        tagName: target?.tagName || "",
        role: target?.getAttribute?.("role") || "",
        className: typeof target?.className === "string" ? target.className : "",
        isInteractive,
        hasTextSelection,
        movedPx,
      })
    ) {
      return;
    }

    const rect = this.stageEl.getBoundingClientRect();
    const zone = CORE.classifyReaderTapZone(e.clientX, rect);
    this.triggerTapZoneFeedback(zone);

    if (zone === "center") {
      this.kbdHelpOpen = false;
      this.quietMode = !this.quietMode;
      this.renderChromeState();
      return;
    }

    const reducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (zone === "prev") {
      if (this.isSpreadMode()) {
        await this.turnPage(-1);
        return;
      }
      if (this.stageEl.scrollTop <= 16) {
        if (this.chapterIndex > 0) {
          await this.goToChapter(this.chapterIndex - 1);
        }
        return;
      }
      const step = Math.max(120, Math.round(this.stageEl.clientHeight * 0.85));
      const nextTop = Math.max(0, this.stageEl.scrollTop - step);
      this.stageEl.scrollTo({ top: nextTop, behavior: reducedMotion ? "auto" : "smooth" });
      return;
    }

    if (zone === "next") {
      if (this.isSpreadMode()) {
        await this.turnPage(1);
        return;
      }
      if (this.stageEl.scrollTop + this.stageEl.clientHeight >= this.stageEl.scrollHeight - 20) {
        if (this.chapterIndex < this.epub.spine.length - 1) {
          await this.goToChapter(this.chapterIndex + 1);
        }
        return;
      }
      const step = Math.max(120, Math.round(this.stageEl.clientHeight * 0.85));
      const maxTop = Math.max(0, this.stageEl.scrollHeight - this.stageEl.clientHeight);
      const nextTop = Math.min(maxTop, this.stageEl.scrollTop + step);
      this.stageEl.scrollTo({ top: nextTop, behavior: reducedMotion ? "auto" : "smooth" });
    }
  }

  buildAppearancePopover(pop) {
    pop.empty();
    const s = this.plugin.settings;
    const persist = async () => {
      await this.plugin.saveSettings();
      this.renderChromeState();
    };

    const sheetBar = pop.createDiv({ cls: "at-reader-sheet-bar" });
    sheetBar.createSpan({ cls: "at-reader-sheet-handle", attr: { "aria-hidden": "true" } });
    const sheetClose = sheetBar.createEl("button", {
      cls: "at-reader-sheet-close",
      text: "Done",
      attr: { type: "button", "aria-label": "Close typography settings" },
    });
    sheetClose.addEventListener("click", (e) => {
      e.stopPropagation();
      this._dismissedOverlayAt = Date.now();
      this.appearOpen = false;
      this.aaBtn?.blur();
      this.renderChromeState();
    });

    pop.createSpan({ cls: "at-reader-pop-label", text: "READING PROFILES" });
    const profRow = pop.createDiv({ cls: "at-reader-seg-row" });
    const applyProfile = async (cfg) => {
      Object.assign(s, cfg);
      await persist();
      this.buildAppearancePopover(pop);
    };
    for (const [lbl, cfg] of [
      ["Night Study", { readerTheme: "noir", readerFont: "serif", readerWidth: "classic", readerLayout: "scroll", readerAlign: "left", readerFocusSpotlight: false }],
      ["Day Paper", { readerTheme: "paper", readerFont: "serif", readerWidth: "classic", readerLayout: "scroll", readerAlign: "justify", readerFocusSpotlight: false }],
      ["Deep Speed", { readerTheme: "oled", readerFont: "readable", readerWidth: "compact", readerLayout: "scroll", readerAlign: "left", readerFocusSpotlight: true }],
    ]) {
      const isMatch =
        (s.readerTheme || "noir") === cfg.readerTheme &&
        (s.readerFont || "serif") === cfg.readerFont &&
        (s.readerWidth || "classic") === cfg.readerWidth &&
        (s.readerLayout || "scroll") === cfg.readerLayout &&
        (s.readerAlign || "left") === cfg.readerAlign &&
        Boolean(s.readerFocusSpotlight) === Boolean(cfg.readerFocusSpotlight);
      const pb = profRow.createEl("button", { cls: `at-reader-seg${isMatch ? " active" : ""}`, text: lbl });
      pb.addEventListener("click", () => applyProfile(cfg));
    }

    pop.createSpan({ cls: "at-reader-pop-label", text: "THEME" });
    const themesRow = pop.createDiv({ cls: "at-reader-theme-row five" });
    for (const [id, label] of [
      ["noir", "Noir"],
      ["oled", "OLED"],
      ["paper", "Paper"],
      ["sepia", "Sepia"],
      ["midnight", "Night"],
    ]) {
      const sw = themesRow.createEl("button", {
        cls: `at-reader-swatch sw-${id}${s.readerTheme === id ? " active" : ""}`,
        text: label,
      });
      sw.addEventListener("click", async () => {
        s.readerTheme = id;
        await persist();
        this.buildAppearancePopover(pop);
      });
    }

    pop.createSpan({ cls: "at-reader-pop-label", text: "FONT & SIZE" });
    const fontRow = pop.createDiv({ cls: "at-reader-seg-row" });
    for (const [id, lbl] of [
      ["serif", "Serif"],
      ["sans", "Sans"],
      ["readable", "Readable"],
      ["mono", "Mono"],
    ]) {
      const b = fontRow.createEl("button", {
        cls: `at-reader-seg${s.readerFont === id ? " active" : ""}`,
        text: lbl,
      });
      b.addEventListener("click", async () => {
        s.readerFont = id;
        await persist();
        this.buildAppearancePopover(pop);
      });
    }

    const sizeRow = pop.createDiv({ cls: "at-reader-seg-row" });
    const dec = sizeRow.createEl("button", { cls: "at-reader-seg", text: "A−" });
    sizeRow.createSpan({ cls: "at-reader-size-val", text: `${s.readerFontSize || 18}px` });
    const inc = sizeRow.createEl("button", { cls: "at-reader-seg", text: "A+" });
    dec.addEventListener("click", async () => {
      s.readerFontSize = Math.max(14, (s.readerFontSize || 18) - 1);
      await persist();
      this.buildAppearancePopover(pop);
    });
    inc.addEventListener("click", async () => {
      s.readerFontSize = Math.min(28, (s.readerFontSize || 18) + 1);
      await persist();
      this.buildAppearancePopover(pop);
    });

    const lhRow = pop.createDiv({ cls: "at-reader-seg-row" });
    for (const [val, lbl] of [[1.5, "Tight"], [1.75, "Balanced"], [2.0, "Airy"]]) {
      const b = lhRow.createEl("button", {
        cls: `at-reader-seg${Math.abs((s.readerLineHeight || 1.75) - val) < 0.06 ? " active" : ""}`,
        text: lbl,
      });
      b.addEventListener("click", async () => {
        s.readerLineHeight = val;
        await persist();
        this.buildAppearancePopover(pop);
      });
    }

    pop.createSpan({ cls: "at-reader-pop-label", text: "LAYOUT & FOCUS" });
    const widthRow = pop.createDiv({ cls: "at-reader-seg-row" });
    for (const [id, lbl] of [["compact", "Narrow"], ["classic", "Classic"], ["wide", "Wide"]]) {
      const b = widthRow.createEl("button", {
        cls: `at-reader-seg${s.readerWidth === id ? " active" : ""}`,
        text: lbl,
      });
      b.addEventListener("click", async () => {
        s.readerWidth = id;
        await persist();
        this.buildAppearancePopover(pop);
      });
    }

    const layRow = pop.createDiv({ cls: "at-reader-seg-row" });
    for (const [id, lbl] of [["scroll", "Scroll"], ["spread", "2-Col"]]) {
      const b = layRow.createEl("button", {
        cls: `at-reader-seg${s.readerLayout === id ? " active" : ""}`,
        text: lbl,
      });
      b.addEventListener("click", async () => {
        s.readerLayout = id;
        await persist();
        if (this.stageEl) {
          this.stageEl.scrollLeft = 0;
          this.stageEl.scrollTop = 0;
        }
        requestAnimationFrame(() => this.updateFooterProgress(0));
        this.buildAppearancePopover(pop);
      });
    }
    const alignB = layRow.createEl("button", {
      cls: `at-reader-seg${s.readerAlign === "justify" ? " active" : ""}`,
      text: "Justify",
    });
    alignB.addEventListener("click", async () => {
      s.readerAlign = s.readerAlign === "justify" ? "left" : "justify";
      await persist();
      this.buildAppearancePopover(pop);
    });

    const apertureManaged = this.isApertureManagingReaderSpotlight();
    const spotB = pop.createEl("button", {
      cls: `at-reader-seg${s.readerFocusSpotlight || apertureManaged ? " active" : ""}`,
      attr: {
        type: "button",
        title: apertureManaged
          ? "Aperture optical spotlight is managing Reader focus; native spotlight yields automatically."
          : "Dim surrounding paragraphs while reading",
      },
    });
    setAtButtonContent(
      spotB,
      "eye",
      apertureManaged
        ? "Paragraph Focus · Aperture"
        : s.readerFocusSpotlight
        ? "Paragraph Focus On"
        : "Paragraph Focus",
      { size: 12.5, accent: Boolean(s.readerFocusSpotlight || apertureManaged) }
    );
    spotB.addEventListener("click", async () => {
      s.readerFocusSpotlight = !s.readerFocusSpotlight;
      await persist();
      this.buildAppearancePopover(pop);
    });

    const aaFmtDet =
      typeof EPUB_CORE.detectBookFormat === "function"
        ? EPUB_CORE.detectBookFormat(this.epubPath || `book.${this.epub?.format || "epub"}`)
        : { convertible: true };
    if (aaFmtDet.convertible) {
      pop.createSpan({ cls: "at-reader-pop-label", text: "SAVE AS MARKDOWN" });
      const convAaBtn = pop.createEl("button", {
        cls: "at-reader-seg",
        attr: {
          type: "button",
          "data-action": "reader-convert-markdown-aa",
          title: "Save a clean Markdown copy (original file stays untouched)",
        },
      });
      setAtButtonContent(convAaBtn, "download", "Convert to Markdown…", { size: 12.5 });
      convAaBtn.addEventListener("click", () => this.openConvertToMarkdownDialog());
    }
  }

  buildDrawer(drawer) {
    drawer.empty();
    const head = drawer.createDiv({ cls: "at-reader-drawer-head" });
    const tabs = head.createDiv({ cls: "at-seg-group" });
    for (const [id, lbl] of [
      ["toc", "TOC"],
      ["highlights", `Notes (${this.highlights.length})`],
      ["bookmarks", `Marks (${this.bookmarks.length})`],
      ["search", "Find"],
    ]) {
      const b = tabs.createEl("button", {
        cls: `at-seg-btn${this.drawerTab === id ? " active" : ""}`,
        text: lbl,
      });
      b.addEventListener("click", async () => {
        await this.flushPendingChapterNote();
        this.drawerTab = id;
        this.buildDrawer(drawer);
      });
    }
    const closeB = head.createEl("button", {
      cls: "at-reader-icon-btn",
      attr: { type: "button", "aria-label": "Close contents", title: "Close (Esc)" },
    });
    mountAtIcon(closeB, "close", { size: 13 });
    closeB.addEventListener("click", () => {
      this.drawerOpen = false;
      this.renderChromeState();
    });

    const list = drawer.createDiv({ cls: "at-reader-drawer-list" });
    if (this.drawerTab === "toc") {
      const curPath = this.epub.spine[this.chapterIndex]?.fullPath || "";
      for (const item of this.epub.toc) {
        const isAct = item.fullPath === curPath;
        const btn = list.createEl("button", {
          cls: `at-reader-toc-item${isAct ? " active" : ""}`,
          text: item.label,
        });
        btn.addEventListener("click", () => {
          this.navigateToEpubHref(item.anchor ? `${item.fullPath}#${item.anchor}` : item.fullPath);
          this.drawerOpen = false;
          this.renderChromeState();
        });
      }
    } else if (this.drawerTab === "highlights") {
      // Current Chapter Note (auto-saves to reading-state.json AND syncs under ## Chapter Notes in the book's .md note!)
      const chKey = String(this.chapterIndex);
      const chLbl = this.currentChapterLabel();
      const chBox = list.createDiv({ cls: "at-reader-chnote-box" });
      const chHead = chBox.createDiv({ cls: "at-reader-chnote-head" });
      chHead.createSpan({ cls: "at-reader-pop-label", text: `CHAPTER NOTE · ${chLbl.toUpperCase().slice(0, 26)}` });
      const chStatus = chHead.createSpan({ cls: "at-reader-chnote-status", text: this.chapterNotes[chKey] ? "Saved" : "Auto-syncs" });
      const chTa = chBox.createEl("textarea", {
        cls: "at-reader-chnote-ta",
        attr: { rows: "3", placeholder: `Notes for ${chLbl}...` },
      });
      chTa.value = this.chapterNotes[chKey] || "";

      chTa.addEventListener("input", () => {
        chStatus.setText("Saving...");
        this._pendingChNote = {
          chKey,
          chLbl,
          val: chTa.value.trim(),
          statusEl: chStatus,
        };
        if (this._chNoteTimer) clearTimeout(this._chNoteTimer);
        this._chNoteTimer = setTimeout(() => {
          this.flushPendingChapterNote({ showNotice: false });
        }, 550);
      });
      const chFoot = chBox.createDiv({ cls: "at-reader-chnote-foot" });
      const saveChBtn = chFoot.createEl("button", { cls: "at-mini-btn active", attr: { type: "button" } });
      setAtButtonContent(saveChBtn, "arrow-right", "Save to Book Note", { iconPos: "right", size: 11.5 });
      saveChBtn.addEventListener("click", () => {
        this._pendingChNote = {
          chKey,
          chLbl,
          val: chTa.value.trim(),
          statusEl: chStatus,
        };
        this.flushPendingChapterNote({ showNotice: true });
      });

      // --- BOOK ACTION ITEMS SECTION (Synced with Book Note ### ⚡ Action Items & Today's Tasks!) ---
      const actBox = list.createDiv({ cls: "at-reader-actions-box", attr: { "data-reader-section": "actions" } });
      const actHead = actBox.createDiv({ cls: "at-reader-section-head" });
      const actHeadLeft = actHead.createDiv({ cls: "at-reader-section-title-wrap" });
      actHeadLeft.createSpan({ cls: "at-reader-pop-label", text: "ACTION ITEMS" });
      const actCountPill = actHeadLeft.createSpan({ cls: "at-taskfeed-count", text: "0" });
      const addActToggle = actHead.createEl("button", {
        cls: "at-sec-link at-reader-inline-add-btn",
        text: "+ Add Action",
        attr: { type: "button", "data-action": "reader-add-action" },
      });
      const actComposerHost = actBox.createDiv({ cls: "at-reader-action-composer-host" });
      const actListEl = actBox.createDiv({ cls: "at-reader-actions-list" });

      const mergeReaderActions = (noteItems = []) => {
        const merged = [];
        const seen = new Set();
        const pushItem = (it) => {
          const clean = String(it?.cleanText || it?.text || "").trim();
          if (!clean) return;
          const k = clean.toLowerCase();
          if (seen.has(k)) {
            const existing = merged.find((m) => m.cleanText.toLowerCase() === k);
            if (existing) {
              if (!existing.highlightId && it.highlightId) existing.highlightId = it.highlightId;
              if (it.lineIndex !== undefined && existing.lineIndex === undefined) {
                existing.lineIndex = it.lineIndex;
                existing.rawLine = it.rawLine;
              }
            }
            return;
          }
          seen.add(k);
          merged.push({
            id: it.id || "",
            text: it.text || clean,
            cleanText: clean,
            done: Boolean(it.done),
            dueDate: it.dueDate || "",
            quoteSnippet: it.quoteSnippet || it.quoteText || "",
            highlightId: it.highlightId || "",
            lineIndex: it.lineIndex,
            rawLine: it.rawLine || "",
          });
        };
        for (const ni of noteItems) pushItem(ni);
        for (const ai of this.actionItems || []) pushItem(ai);
        for (const h of this.highlights || []) {
          if (h && h.isActionItem) {
            pushItem({
              text: h.actionText || h.text,
              cleanText: h.actionText || h.text,
              done: Boolean(h.actionDone),
              quoteText: h.text,
              highlightId: h.id,
            });
          }
        }
        return merged;
      };

      const renderReaderActionItems = (items) => {
        actListEl.empty();
        const openCnt = items.filter((i) => !i.done).length;
        actCountPill.setText(String(openCnt || items.length));
        if (items.length === 0) {
          actListEl.createDiv({
            cls: "at-reader-empty-inline",
            text: "Highlight any passage and click Action Item, or add one here.",
          });
          return;
        }
        for (const item of items) {
          const r = actListEl.createDiv({ cls: `at-reader-action-row${item.done ? " is-done" : ""}` });
          const chk = r.createEl("button", {
            cls: `at-book-action-chk${item.done ? " is-checked" : ""}`,
            attr: {
              type: "button",
              role: "checkbox",
              "aria-checked": item.done ? "true" : "false",
              "aria-label": item.done ? "Mark action incomplete" : "Complete action item",
            },
          });
          if (item.done) mountAtIcon(chk, "check", { size: 10.5 });
          chk.addEventListener("click", async (e) => {
            e.stopPropagation();
            const nextDone = await this.plugin.toggleBookActionItem(this.getEffectiveBookMeta(), item);
            item.done = nextDone;
            for (const ai of this.actionItems) {
              if ((item.id && ai.id === item.id) || String(ai.text || "").trim().toLowerCase() === item.cleanText.toLowerCase()) {
                ai.done = nextDone;
              }
            }
            for (const h of this.highlights) {
              if (h.isActionItem && ((item.highlightId && h.id === item.highlightId) || String(h.actionText || "").trim().toLowerCase() === item.cleanText.toLowerCase())) {
                h.actionDone = nextDone;
              }
            }
            renderReaderActionItems(items);
          });

          const txtCol = r.createDiv({ cls: "at-reader-action-txt-col" });
          txtCol.createDiv({ cls: "at-reader-action-text", text: item.cleanText });
          if (item.dueDate) {
            txtCol.createSpan({ cls: "at-reader-action-due", text: item.dueDate });
          }

          if (item.highlightId) {
            const hlRef = this.highlights.find((h) => h.id === item.highlightId);
            if (hlRef) {
              const jmp = r.createEl("button", {
                cls: "at-sec-link at-reader-action-jump",
                text: "Jump",
                attr: { type: "button", title: "Jump to source highlight" },
              });
              jmp.addEventListener("click", async (e) => {
                e.stopPropagation();
                if (hlRef.chapterIndex !== this.chapterIndex) await this.goToChapter(hlRef.chapterIndex);
                this.drawerOpen = false;
                this.renderChromeState();
                const mk = this.bodyEl?.querySelector(`mark[data-hl-id="${hlRef.id}"]`);
                if (mk) mk.scrollIntoView({ behavior: "smooth", block: "center" });
              });
            }
          }
        }
      };

      const hydrateAndRenderActions = async () => {
        let noteItems = [];
        const np = this.bookMeta?.vault_note_path || "";
        const nf = np ? this.app.vault.getAbstractFileByPath(np) : null;
        if (nf && typeof EPUB_CORE.parseBookActionItems === "function") {
          const md = await this.app.vault.cachedRead(nf).catch(() => "");
          noteItems = EPUB_CORE.parseBookActionItems(md);
        }
        if (actListEl.isConnected) renderReaderActionItems(mergeReaderActions(noteItems));
      };
      renderReaderActionItems(mergeReaderActions([]));
      hydrateAndRenderActions();

      let actComposerOpen = false;
      addActToggle.addEventListener("click", () => {
        actComposerOpen = !actComposerOpen;
        actComposerHost.empty();
        if (!actComposerOpen) return;
        const form = actComposerHost.createDiv({ cls: "at-reader-inline-form" });
        const inp = form.createEl("input", {
          cls: "at-inline-input",
          type: "text",
          placeholder: "Concrete action from this book…",
        });
        const foot = form.createDiv({ cls: "at-reader-inline-form-foot" });
        let dueOn = true;
        const dueBtn = foot.createEl("button", {
          cls: "at-due-today-pill is-on",
          text: "Due Today",
          attr: { type: "button", "aria-pressed": "true" },
        });
        dueBtn.addEventListener("click", () => {
          dueOn = !dueOn;
          dueBtn.toggleClass("is-on", dueOn);
          dueBtn.setAttribute("aria-pressed", dueOn ? "true" : "false");
        });
        const addB = foot.createEl("button", { cls: "at-mini-btn active", text: "Add", attr: { type: "button" } });
        const commit = async () => {
          const v = inp.value.trim();
          if (!v) return;
          addB.disabled = true;
          try {
            const created = await this.plugin.createActionItemFromHighlight(this.getEffectiveBookMeta(), {
              actionText: v,
              chapterLabel: chLbl,
              scheduleToday: dueOn,
            });
            if (created) {
              this.actionItems.unshift({
                id: created.id,
                text: created.text,
                chapterLabel: chLbl,
                done: false,
                dueDate: created.dueDate,
                created: window.moment().format("YYYY-MM-DD"),
              });
              inp.value = "";
              await hydrateAndRenderActions();
            }
          } finally {
            addB.disabled = false;
          }
        };
        addB.addEventListener("click", commit);
        inp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            commit();
          }
        });
        setTimeout(() => inp.focus(), 20);
      });

      // --- HIGHLIGHTS & QUOTES HEADER WITH + ADD QUOTE ---
      const hlSecHead = list.createDiv({ cls: "at-reader-section-head is-hl-head" });
      const hlSecLeft = hlSecHead.createDiv({ cls: "at-reader-section-title-wrap" });
      hlSecLeft.createSpan({ cls: "at-reader-pop-label", text: "HIGHLIGHTS & QUOTES" });
      hlSecLeft.createSpan({ cls: "at-taskfeed-count", text: String(this.highlights.length) });
      const addQuoteToggle = hlSecHead.createEl("button", {
        cls: "at-sec-link at-reader-inline-add-btn",
        text: "+ Add Quote",
        attr: { type: "button", "data-action": "reader-add-quote" },
      });
      const qComposerHost = list.createDiv({ cls: "at-reader-quote-composer-host" });
      let qComposerOpen = false;
      addQuoteToggle.addEventListener("click", () => {
        qComposerOpen = !qComposerOpen;
        qComposerHost.empty();
        if (!qComposerOpen) return;
        const form = qComposerHost.createDiv({ cls: "at-reader-inline-form" });
        const qTa = form.createEl("textarea", {
          cls: "at-reader-chnote-ta",
          attr: { rows: "2", placeholder: "Paste or write a quote… (Cmd/Ctrl+Enter to save)" },
        });
        const noteInp = form.createEl("input", {
          cls: "at-inline-input",
          type: "text",
          placeholder: "Margin note (optional)",
        });
        const foot = form.createDiv({ cls: "at-reader-inline-form-foot" });
        const saveQB = foot.createEl("button", { cls: "at-mini-btn active", text: "Add Quote", attr: { type: "button" } });
        const cancelQB = foot.createEl("button", { cls: "at-sec-link", text: "Cancel", attr: { type: "button" } });
        cancelQB.addEventListener("click", () => {
          qComposerOpen = false;
          qComposerHost.empty();
        });
        const commitQ = async () => {
          const text = qTa.value.trim();
          if (!text) return;
          saveQB.disabled = true;
          try {
            const added = await this.plugin.addQuoteToBook(this.getEffectiveBookMeta(), {
              text,
              note: noteInp.value.trim(),
              chapterTitle: chLbl,
              chapterIndex: this.chapterIndex,
            });
            if (added?.highlight && !this.highlights.some((h) => h.id === added.highlight.id)) {
              this.highlights.unshift(added.highlight);
            }
            this.updateTopBarCounts();
            this.buildDrawer(drawer);
            new Notice("Quote added to Book Note.");
          } finally {
            saveQB.disabled = false;
          }
        };
        saveQB.addEventListener("click", commitQ);
        qTa.addEventListener("keydown", (ev) => {
          if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
            ev.preventDefault();
            commitQ();
          }
        });
        setTimeout(() => qTa.focus(), 20);
      });

      if (this.highlights.length === 0) {
        list.createDiv({ cls: "at-reader-empty-hl", text: "Select any sentence to highlight or underline." });
      } else {
        const expBtn = list.createEl("button", {
          cls: "at-action-btn accent",
          attr: { type: "button", style: "margin:4px 0 8px; width:100%;" },
        });
        setAtButtonContent(expBtn, "arrow-right", "Export All to Book Note", { iconPos: "right", size: 12.5 });
        expBtn.addEventListener("click", async () => {
          await this.flushPendingChapterNote();
          for (const hl of this.highlights) await this.syncHighlightToVaultNote(hl);
          for (const [k, txt] of Object.entries(this.chapterNotes)) {
            if (txt) await this.syncChapterNoteToVaultNote(this.currentChapterLabel(Number(k)), txt);
          }
          new Notice(`Synced ${this.highlights.length} highlight(s) & chapter notes to Book Note.`);
          await this.openOrCreateBookNote();
        });
        for (const hl of this.highlights) {
          const hlColor = this._normalizeReaderHlColor(hl.color);
          const card = list.createDiv({
            cls: `at-reader-hl-card hl-${hlColor}`,
            attr: { "data-hl-color": hlColor },
          });
          card.createDiv({ cls: "at-reader-hl-quote", text: `“${hl.text}”` });
          if (hl.note) card.createDiv({ cls: "at-reader-hl-note", text: hl.note });
          if (hl.isActionItem) {
            const actBadge = card.createDiv({ cls: "at-reader-hl-action-badge" });
            mountAtIcon(actBadge, "task", { size: 11, accent: true });
            actBadge.createSpan({
              text: hl.actionText && hl.actionText !== hl.text ? `Action: ${hl.actionText}` : "Action Item",
            });
          }
          const meta = card.createDiv({ cls: "at-reader-hl-meta" });
          meta.createSpan({ text: hl.chapterTitle || `Section ${(hl.chapterIndex || 0) + 1}` });
          const metaActs = meta.createDiv({ cls: "at-reader-hl-meta-acts" });
          if (!hl.isActionItem) {
            const promBtn = metaActs.createEl("button", {
              cls: "at-sec-link at-reader-promote-action",
              text: "→ Action",
              attr: { type: "button", "data-action": "promote-hl-action", title: "Turn highlight into a Book Action Item" },
            });
            promBtn.addEventListener("click", async (e) => {
              e.stopPropagation();
              const draft = hl.text.length > 96 ? `${hl.text.slice(0, 93).trim()}…` : hl.text;
              hl.isActionItem = true;
              hl.actionText = draft;
              hl.actionDone = false;
              this.setHighlightActionBadge(hl.id, true, draft);
              await this.plugin.createActionItemFromHighlight(this.getEffectiveBookMeta(), {
                actionText: draft,
                quoteText: hl.text,
                chapterLabel: hl.chapterTitle || chLbl,
                highlightId: hl.id,
                scheduleToday: true,
              });
              await this.saveReadingState();
              this.buildDrawer(drawer);
            });
          }
          const del = metaActs.createEl("button", { cls: "at-sec-link", text: "Remove" });
          del.addEventListener("click", (e) => {
            e.stopPropagation();
            this.removeHighlight(hl.id);
          });
          card.addEventListener("click", async () => {
            if (hl.chapterIndex !== this.chapterIndex) {
              await this.goToChapter(hl.chapterIndex);
            }
            this.drawerOpen = false;
            this.renderChromeState();
            const mark = this.bodyEl?.querySelector(`mark[data-hl-id="${hl.id}"]`);
            if (mark) mark.scrollIntoView({ behavior: "smooth", block: "center" });
          });
        }
      }
    } else if (this.drawerTab === "bookmarks") {
      if (this.bookmarks.length === 0) {
        list.createDiv({ cls: "at-reader-empty-hl", text: "No bookmarks yet." });
      } else {
        for (const bm of this.bookmarks) {
          const card = list.createDiv({ cls: "at-reader-hl-card hl-amber" });
          card.createDiv({ cls: "at-reader-hl-quote", text: bm.chapterTitle || `Section ${(bm.chapterIndex || 0) + 1}` });
          if (bm.excerpt) card.createDiv({ cls: "at-reader-hl-note", text: `${bm.excerpt}…` });
          const meta = card.createDiv({ cls: "at-reader-hl-meta" });
          const createdFmt =
            bm.created && typeof CORE.formatDateDisplay === "function"
              ? CORE.formatDateDisplay(bm.created, this.plugin.settings.dateFormat || "MMM D", window.moment().format("YYYY-MM-DD"))
              : bm.created || "";
          meta.createSpan({ text: createdFmt });
          const del = meta.createEl("button", { cls: "at-sec-link", text: "Remove" });
          del.addEventListener("click", async (e) => {
            e.stopPropagation();
            this.bookmarks = this.bookmarks.filter((x) => x.id !== bm.id);
            this.updateTopBarCounts();
            this.buildDrawer(drawer);
            await this.saveReadingState();
          });
          card.addEventListener("click", async () => {
            await this.flushPendingChapterNote();
            this.drawerOpen = false;
            this.renderChromeState();
            if (bm.chapterIndex !== this.chapterIndex) {
              this.chapterIndex = bm.chapterIndex;
              await this.renderChapter(bm.scrollRatio || 0);
              await this.saveReadingState(bm.scrollRatio || 0);
            }
          });
        }
      }
    } else {
      // Full-Text Find in Book
      const sRow = list.createDiv({ cls: "at-reader-search-row" });
      const sInp = sRow.createEl("input", {
        cls: "at-inline-input at-reader-search-inp",
        type: "text",
        placeholder: "Search inside book...",
      });
      sInp.value = this.searchQuery;
      const runBtn = sRow.createEl("button", { cls: "at-action-btn accent", text: "Go" });
      const resultsEl = list.createDiv({ cls: "at-reader-search-results" });

      const renderHits = () => {
        resultsEl.empty();
        if (!this.searchQuery.trim()) return;
        if (this.searchHits.length === 0) {
          resultsEl.createDiv({ cls: "at-reader-empty-hl", text: "No matches found." });
          return;
        }
        resultsEl.createSpan({ cls: "at-panel-meta", text: `${this.searchHits.length} matches`, attr: { style: "padding:4px 4px 8px; display:block;" } });
        for (const hit of this.searchHits) {
          const card = resultsEl.createDiv({ cls: "at-reader-hl-card hl-underline" });
          card.createDiv({ cls: "at-reader-hl-quote", text: hit.snippet });
          const meta = card.createDiv({ cls: "at-reader-hl-meta" });
          meta.createSpan({ text: hit.chapterLabel });
          card.addEventListener("click", async () => {
            this.drawerOpen = false;
            this.renderChromeState();
            await this.goToChapter(hit.chapterIndex);
            setTimeout(() => this.scrollToTextMatch(hit.matchText), 80);
          });
        }
      };

      const doSearch = async () => {
        this.searchQuery = sInp.value.trim();
        resultsEl.empty();
        if (this.searchQuery.length < 2) return;
        resultsEl.createDiv({ cls: "at-reader-empty-hl", text: "Searching..." });
        this.searchHits = await EPUB_CORE.searchBook(this.epub, this.searchQuery, 30);
        renderHits();
      };
      runBtn.addEventListener("click", doSearch);
      sInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") doSearch();
      });
      renderHits();
    }
  }

  scrollToTextMatch(needle) {
    if (!this.bodyEl || !needle) return;
    const low = needle.toLowerCase();
    const walker = document.createTreeWalker(this.bodyEl, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.toLowerCase().includes(low)) {
        const el = node.parentElement;
        if (el) {
          el.scrollIntoView({ behavior: "smooth", block: "center" });
          el.classList.add("at-reader-search-pulse");
          setTimeout(() => el.classList.remove("at-reader-search-pulse"), 1800);
        }
        return;
      }
    }
  }

  async renderChapter(restoreScrollRatio = 0, anchorId = "") {
    if (!this.epub || !this.bodyEl) return;
    const shouldResumeTts = this._ttsContinueNext;
    this.stopListen(false, { preserve: true, persist: false });
    this.revokeBlobs();
    this.dismissSelectionPopover();
    this.dismissFootnotePopover();

    const safeHtml = await this.epub.getChapterHtml(this.chapterIndex);
    EPUB_CORE.renderSanitizedInto(this.bodyEl, safeHtml);

    if (this._lastNavDir) {
      const cls = this._lastNavDir === "next" ? "at-slide-next" : "at-slide-prev";
      this._lastNavDir = "";
      this.bodyEl.classList.remove("at-slide-next", "at-slide-prev");
      void this.bodyEl.offsetWidth;
      this.bodyEl.classList.add(cls);
      setTimeout(() => this.bodyEl?.classList.remove(cls), 260);
    }

    const imgs = Array.from(this.bodyEl.querySelectorAll("img[data-epub-src]"));
    for (const img of imgs) {
      const zPath = img.getAttribute("data-epub-src") || "";
      try {
        const rawBytes = await this.epub.getResourceBytes(zPath);
        if (rawBytes && rawBytes.byteLength > 0) {
          const ext = zPath.split(".").pop().toLowerCase();
          const hintedMime = typeof this.epub.getResourceMime === "function" ? this.epub.getResourceMime(zPath) : "";
          const mime =
            hintedMime ||
            (ext === "png"
              ? "image/png"
              : ext === "webp"
              ? "image/webp"
              : ext === "gif"
              ? "image/gif"
              : ext === "svg"
              ? "image/svg+xml"
              : "image/jpeg");
          const url = URL.createObjectURL(new Blob([rawBytes], { type: mime }));
          this.blobUrls.push(url);
          const markZoomable = () => {
            if (Math.max(img.naturalWidth || 0, img.naturalHeight || 0) >= 64) {
              img.classList.add("at-epub-zoomable");
            }
          };
          img.addEventListener("load", markZoomable, { once: true });
          img.setAttribute("src", url);
          if (img.complete) markZoomable();
        }
      } catch (_) {}
    }

    this.applySavedHighlights();
    this._chapterWordCount = (this.bodyEl?.innerText || "").trim().split(/\s+/).filter(Boolean).length;

    if (this.chapterTitleEl) this.chapterTitleEl.setText(this.currentChapterLabel());
    if (this.prevBtn) this.prevBtn.disabled = this.chapterIndex <= 0;
    if (this.nextBtn) this.nextBtn.disabled = this.chapterIndex >= this.epub.spine.length - 1;
    if (this.scrubberEl) this.scrubberEl.value = String(this.chapterIndex);
    this.updateTopBarCounts();
    if (this.drawerEl) this.buildDrawer(this.drawerEl);

    requestAnimationFrame(() => {
      if (!this.stageEl) return;
      if (anchorId) {
        const target = this.bodyEl.querySelector(`[id="${CSS.escape(anchorId)}"]`);
        if (target) {
          target.scrollIntoView({ block: "start", inline: "start" });
          this.updateFooterProgress(this.getScrollRatio());
          return;
        }
      }
      if (this.isSpreadMode()) {
        const maxX = Math.max(0, this.stageEl.scrollWidth - this.stageEl.clientWidth);
        this.stageEl.scrollLeft = Math.round(maxX * Math.max(0, Math.min(1, restoreScrollRatio)));
        this.stageEl.scrollTop = 0;
      } else {
        this.stageEl.scrollLeft = 0;
        const maxS = Math.max(0, this.stageEl.scrollHeight - this.stageEl.clientHeight);
        this.stageEl.scrollTop = Math.round(maxS * Math.max(0, Math.min(1, restoreScrollRatio)));
      }
      this.updateFooterProgress(restoreScrollRatio);
      this.updateParagraphSpotlight();
      if (shouldResumeTts) this.startListen(0, true);
    });
  }

  isSpreadMode() {
    const paneW = this.contentEl?.clientWidth || 0;
    return (
      this.plugin.settings.readerLayout === "spread" && this.supportsSpread() &&
      (paneW > 0 ? paneW > 860 : window.innerWidth > 860) &&
      Boolean(this.stageEl)
    );
  }

  getSpreadMetrics(overrideLeft = null) {
    if (!this.stageEl || !this.bodyEl) return { step: 800, cur: 1, total: 1, maxScroll: 0 };
    const step = Math.max(320, Math.round(this.bodyEl.clientWidth + 64));
    const maxScroll = Math.max(0, this.stageEl.scrollWidth - this.stageEl.clientWidth);
    const total = maxScroll > 24 ? Math.max(1, Math.round(maxScroll / step) + 1) : 1;
    const leftVal = typeof overrideLeft === "number" ? overrideLeft : this.stageEl.scrollLeft;
    const cur = total > 1 ? Math.min(total, Math.max(1, Math.round(leftVal / step) + 1)) : 1;
    return { step, cur, total, maxScroll };
  }

  getScrollRatio(overrideLeft = null) {
    if (!this.stageEl) return 0;
    if (this.isSpreadMode()) {
      const maxX = Math.max(1, this.stageEl.scrollWidth - this.stageEl.clientWidth);
      const leftVal = typeof overrideLeft === "number" ? overrideLeft : this.stageEl.scrollLeft;
      return this.stageEl.scrollWidth > this.stageEl.clientWidth + 8
        ? Math.max(0, Math.min(1, leftVal / maxX))
        : 0;
    }
    const maxS = Math.max(1, this.stageEl.scrollHeight - this.stageEl.clientHeight);
    return Math.max(0, Math.min(1, this.stageEl.scrollTop / maxS));
  }

  async turnPage(dir) {
    if (!this.epub) return;
    if (this.isSpreadMode() && this.stageEl) {
      const { step, maxScroll } = this.getSpreadMetrics();
      if (dir > 0 && this.stageEl.scrollLeft < maxScroll - 24) {
        const nextLeft = Math.min(maxScroll, this.stageEl.scrollLeft + step);
        this.stageEl.scrollTo({ left: nextLeft, behavior: "smooth" });
        this.updateFooterProgress(this.getScrollRatio(nextLeft), nextLeft);
        return;
      }
      if (dir < 0 && this.stageEl.scrollLeft > 24) {
        const prevLeft = Math.max(0, this.stageEl.scrollLeft - step);
        this.stageEl.scrollTo({ left: prevLeft, behavior: "smooth" });
        this.updateFooterProgress(this.getScrollRatio(prevLeft), prevLeft);
        return;
      }
    }
    await this.goToChapter(this.chapterIndex + dir);
  }

  updateFooterProgress(scrollRatio = 0, overrideLeft = null) {
    if (!this.epub) return;
    const total = Math.max(1, this.epub.spine.length);
    const pct = Math.max(1, Math.min(100, Math.round(((this.chapterIndex + Math.max(0, Math.min(1, scrollRatio))) / total) * 100)));
    const words = this._chapterWordCount || 0;
    const minsLeft = Math.max(1, Math.round((words * (1 - scrollRatio)) / 240));
    const spreadPart = this.isSpreadMode() ? (() => {
      const { cur, total: spTotal } = this.getSpreadMetrics(overrideLeft);
      return spTotal > 1 ? ` · Spread ${cur}/${spTotal}` : "";
    })() : "";
    if (this.footerMetaEl) {
      this.footerMetaEl.setText(`Ch ${this.chapterIndex + 1}/${total}${spreadPart} · ${pct}% · ${minsLeft} min left`);
    }
    if (this.quietHudEl) {
      this.quietHudEl.setText(`Ch ${this.chapterIndex + 1}/${total} · ${pct}% · ${minsLeft}m left`);
    }
    if (this.progressFillEl) {
      this.progressFillEl.style.width = `${pct}%`;
    }
    if (this.topProgressFillEl) {
      const chPct = Math.max(0, Math.min(100, Math.round(Math.max(0, Math.min(1, scrollRatio)) * 100)));
      this.topProgressFillEl.style.width = `${chPct}%`;
    }
  }

  dismissFootnotePopover() {
    if (this.activeFootnoteEl) {
      this.activeFootnoteEl.remove();
      this.activeFootnoteEl = null;
    }
  }

  isFootnoteLink(linkEl, href) {
    if (!linkEl || !href || !href.includes("#")) return false;
    const txt = (linkEl.textContent || "").trim();
    if (linkEl.closest("sup, .footnote, .endnote")) return true;
    if (/^[\[\(\*†‡\d\s]{1,6}[\]\)]?$/.test(txt)) return true;
    const anchor = href.split("#")[1] || "";
    return /^(fn|ftn|note|endnote|ref|footnote|en)\b|[_-]?(fn|note|ftn)\d+/i.test(anchor);
  }

  async previewFootnote(linkEl, href) {
    this.dismissFootnotePopover();
    const [pathPart, anchor] = href.split("#");
    if (!anchor) {
      this.navigateToEpubHref(href);
      return;
    }
    let noteText = "";
    try {
      let targetEl = null;
      if (!pathPart) {
        targetEl = this.bodyEl?.querySelector(`[id="${CSS.escape(anchor)}"]`);
      } else {
        const idx = this.epub.spine.findIndex(
          (sp) => sp.fullPath === pathPart || sp.href === pathPart || sp.fullPath.endsWith("/" + pathPart)
        );
        if (idx >= 0) {
          const chHtml = await this.epub.getChapterHtml(idx);
          const doc = new DOMParser().parseFromString(`<div>${chHtml}</div>`, "text/html");
          targetEl = doc.getElementById(anchor);
        }
      }
      if (targetEl) {
        const block = targetEl.closest("p, li, aside, dd, div") || targetEl;
        noteText = (block.textContent || "").replace(/\s+/g, " ").trim();
      }
    } catch (_) {}

    if (!noteText || noteText.length < 4 || noteText.length > 900) {
      this.navigateToEpubHref(href);
      return;
    }

    const pop = document.body.createDiv({ cls: "at-fn-popover" });
    this.activeFootnoteEl = pop;
    const head = pop.createDiv({ cls: "at-fn-pop-head" });
    head.createSpan({ cls: "at-panel-meta", text: "FOOTNOTE" });
    const acts = head.createDiv({ cls: "at-top-actions", attr: { style: "gap:6px;" } });
    const jumpB = acts.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
    setAtButtonContent(jumpB, "arrow-right", "Jump", { iconPos: "right", size: 11.5 });
    jumpB.addEventListener("click", () => {
      this.dismissFootnotePopover();
      this.navigateToEpubHref(href);
    });
    const closeB = acts.createEl("button", {
      cls: "at-hl-pop-btn",
      attr: { type: "button", "aria-label": "Close footnote", title: "Close" },
    });
    mountAtIcon(closeB, "close", { size: 12 });
    closeB.addEventListener("click", () => this.dismissFootnotePopover());
    pop.createDiv({ cls: "at-fn-pop-body", text: noteText });
    this.positionPopover(pop, linkEl.getBoundingClientRect());
  }

  async exportQuoteCardPng(quoteText) {
    const title = this.bookMeta?.title || this.epub?.title || "Untitled";
    const author = this.bookMeta?.author || this.epub?.author || "";
    return this.plugin.exportQuoteCardPng(quoteText, title, author, this.bookSlug);
  }

  async goToChapter(idx, anchorId = "") {
    if (!this.epub) return;
    const clamped = Math.max(0, Math.min(this.epub.spine.length - 1, idx));
    if (clamped === this.chapterIndex && !anchorId) return;
    await this.flushPendingChapterNote();
    this._lastNavDir = clamped > this.chapterIndex ? "next" : clamped < this.chapterIndex ? "prev" : "";
    this.chapterIndex = clamped;
    await this.renderChapter(0, anchorId);
    await this.saveReadingState(0);
  }

  navigateToEpubHref(href) {
    if (!this.epub || !href) return;
    if (href.startsWith("#")) {
      const el = this.bodyEl?.querySelector(`[id="${CSS.escape(href.slice(1))}"]`);
      if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
      return;
    }
    const [pathPart, anchor] = href.split("#");
    const idx = this.epub.spine.findIndex((s) => s.fullPath === pathPart || s.href === pathPart || s.fullPath.endsWith("/" + pathPart));
    if (idx >= 0) this.goToChapter(idx, anchor || "");
  }

  getEffectiveBookMeta() {
    return Object.assign(
      {
        slug: this.bookSlug,
        title: this.epub?.title || "Untitled",
        author: this.epub?.author || "",
        local_epub_path: this.epubPath,
        local_path: this.epubPath,
      },
      this.bookMeta || {}
    );
  }

  applySavedHighlights() {
    if (!this.bodyEl) return;
    const chHighlights = this.highlights.filter((h) => h.chapterIndex === this.chapterIndex);
    for (const hl of chHighlights) {
      if (!hl.text || hl.text.length < 2) continue;
      this.wrapTextInDom(hl.text, this._normalizeReaderHlColor(hl.color), hl.id);
      if (hl.note) this.setHighlightNoteBadge(hl.id, hl.note);
      if (hl.isActionItem) this.setHighlightActionBadge(hl.id, true, hl.actionText || "");
    }
  }

  setHighlightNoteBadge(hlId, noteText) {
    if (!this.bodyEl || !hlId) return;
    const marks = Array.from(this.bodyEl.querySelectorAll(`mark[data-hl-id="${hlId}"]`));
    const clean = String(noteText || "").trim();
    marks.forEach((m, idx) => {
      if (clean && idx === marks.length - 1) m.dataset.hasNote = "1";
      else delete m.dataset.hasNote;
      if (clean) m.title = clean;
      else if (!m.dataset.hasAction) m.removeAttribute("title");
    });
  }

  setHighlightActionBadge(hlId, hasAction, actionText = "") {
    if (!this.bodyEl || !hlId) return;
    const marks = Array.from(this.bodyEl.querySelectorAll(`mark[data-hl-id="${hlId}"]`));
    const cleanAct = String(actionText || "").trim();
    marks.forEach((m, idx) => {
      if (hasAction && idx === marks.length - 1) m.dataset.hasAction = "1";
      else delete m.dataset.hasAction;
      if (hasAction && cleanAct) {
        m.title = m.title && !m.title.includes(cleanAct) ? `${m.title} · Action: ${cleanAct}` : `Action: ${cleanAct}`;
      }
    });
  }

  wrapRangeInDom(range, color, hlId) {
    if (!range || range.collapsed || !this.bodyEl) return false;
    const normColor = this._normalizeReaderHlColor(color);
    // Fast path: single text node selection
    if (range.startContainer === range.endContainer && range.startContainer.nodeType === Node.TEXT_NODE) {
      try {
        const mark = document.createElement("mark");
        mark.className = `at-hl at-hl-${normColor}`;
        mark.dataset.hlId = hlId;
        mark.dataset.hlColor = normColor;
        range.surroundContents(mark);
        return true;
      } catch (_) {}
    }
    // Multi-node / cross-inline (<em>, <span>, <a>, multi-paragraph) safe wrapper
    const root = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
      ? range.commonAncestorContainer.parentNode
      : range.commonAncestorContainer;
    if (!root) return false;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const segments = [];
    let node;
    while ((node = walker.nextNode())) {
      if (!node.nodeValue || !node.nodeValue.trim()) continue;
      if (!range.intersectsNode(node)) continue;
      const start = node === range.startContainer ? range.startOffset : 0;
      const end = node === range.endContainer ? range.endOffset : node.nodeValue.length;
      if (end > start) segments.push({ node, start, end });
    }
    if (segments.length === 0) return false;
    for (let i = segments.length - 1; i >= 0; i--) {
      const { node: tn, start, end } = segments[i];
      try {
        const sub = document.createRange();
        sub.setStart(tn, start);
        sub.setEnd(tn, end);
        const mark = document.createElement("mark");
        mark.className = `at-hl at-hl-${normColor}`;
        mark.dataset.hlId = hlId;
        mark.dataset.hlColor = normColor;
        sub.surroundContents(mark);
      } catch (_) {}
    }
    return true;
  }

  wrapTextInDom(needle, color, hlId) {
    const walker = document.createTreeWalker(this.bodyEl, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let cur;
    while ((cur = walker.nextNode())) {
      if (cur.parentElement && cur.parentElement.closest("mark.at-hl")) continue;
      if (cur.nodeValue && cur.nodeValue.length > 0) nodes.push(cur);
    }
    const cleanNeedle = needle.replace(/\s+/g, " ").trim();
    // 1. Exact or whitespace-normalized single text node match
    for (const node of nodes) {
      const idx = node.nodeValue.indexOf(needle);
      const fallbackIdx = idx >= 0 ? idx : node.nodeValue.indexOf(cleanNeedle);
      const matchLen = idx >= 0 ? needle.length : cleanNeedle.length;
      if (fallbackIdx >= 0) {
        try {
          const range = document.createRange();
          range.setStart(node, fallbackIdx);
          range.setEnd(node, Math.min(node.nodeValue.length, fallbackIdx + matchLen));
          if (this.wrapRangeInDom(range, color, hlId)) return true;
        } catch (_) {}
      }
    }
    // 2. Cross-node match (when highlight crossed <em>/<strong>/<span> tags)
    let flat = "";
    const map = [];
    for (const node of nodes) {
      const start = flat.length;
      flat += node.nodeValue;
      map.push({ node, start, end: flat.length });
    }
    const normFlat = flat.replace(/\s+/g, " ");
    const pos = flat.indexOf(needle) >= 0 ? flat.indexOf(needle) : flat.indexOf(cleanNeedle);
    let mStart = pos;
    let mEnd = pos >= 0 ? pos + (flat.indexOf(needle) >= 0 ? needle.length : cleanNeedle.length) : -1;
    if (mStart < 0 && cleanNeedle.length >= 10) {
      // Fallback: anchor first 24 chars if whitespace differed
      const prefix = cleanNeedle.slice(0, Math.min(24, cleanNeedle.length));
      const pIdx = flat.indexOf(prefix);
      if (pIdx >= 0) {
        mStart = pIdx;
        mEnd = Math.min(flat.length, pIdx + cleanNeedle.length);
      } else if (normFlat.includes(cleanNeedle)) {
        const w = cleanNeedle.split(" ").slice(0, 4).join(" ");
        const wIdx = flat.indexOf(w);
        if (wIdx >= 0) {
          mStart = wIdx;
          mEnd = Math.min(flat.length, wIdx + cleanNeedle.length);
        }
      }
    }
    if (mStart >= 0 && mEnd > mStart) {
      const startEntry = map.find((m) => mStart >= m.start && mStart < m.end);
      const endEntry = map.find((m) => mEnd > m.start && mEnd <= m.end);
      if (startEntry && endEntry) {
        try {
          const range = document.createRange();
          range.setStart(startEntry.node, mStart - startEntry.start);
          range.setEnd(endEntry.node, mEnd - endEntry.start);
          return this.wrapRangeInDom(range, color, hlId);
        } catch (_) {}
      }
    }
    return false;
  }

  dismissSelectionPopover() {
    if (this.activePopoverEl) {
      this.activePopoverEl.remove();
      this.activePopoverEl = null;
    }
  }

  handleSelectionChange() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !this.bodyEl) return;
    const text = sel.toString().replace(/\s+/g, " ").trim();
    if (text.length < 3) return;
    if (!this.bodyEl.contains(sel.anchorNode) || !this.bodyEl.contains(sel.focusNode)) return;
    // Never clobber an already-open popover for the same selection or while typing a margin note / action item!
    if (
      this.activePopoverEl &&
      (this.activePopoverEl.querySelector(".at-hl-note-row") ||
        this.activePopoverEl.querySelector(".at-hl-action-row") ||
        this.activePopoverEl.dataset.selText === text)
    ) {
      return;
    }
    const range = sel.getRangeAt(0);
    const rect = range.getBoundingClientRect();
    if (!rect || (rect.width === 0 && rect.height === 0)) return;
    this.showNewSelectionPopover(rect, range.cloneRange(), text);
  }

  positionPopover(pop, rect) {
    const pad = 12;
    const popW = Math.max(280, pop.offsetWidth || 390);
    const popH = Math.max(44, pop.offsetHeight || 48);
    const stageTop = this.stageEl ? Math.round(this.stageEl.getBoundingClientRect().top) : 56;
    const minTop = Math.max(56, stageTop + 8);
    const maxTop = Math.max(minTop, window.innerHeight - popH - 52);
    const left = Math.max(pad, Math.min(window.innerWidth - popW - pad, rect.left + rect.width / 2 - popW / 2));
    const aboveTop = rect.top - popH - 10;
    const desiredTop = aboveTop >= minTop ? aboveTop : rect.bottom + 10;
    const top = Math.max(minTop, Math.min(maxTop, desiredTop));
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
  }

  getVaultNoteIndex() {
    const files = this.app.vault.getMarkdownFiles() || [];
    const skipPath = this.bookMeta?.vault_note_path || "";
    const idx = [];
    for (const f of files) {
      if (!f || !f.path || f.path === skipPath) continue;
      if (f.path.startsWith("4-archives/") || f.path.startsWith("3-resources/Integrations/Synced/")) continue;
      const cache = this.app.metadataCache?.getFileCache?.(f);
      const fm = cache?.frontmatter || {};
      const aliases = [];
      const rawA = fm.aliases ?? fm.alias;
      if (Array.isArray(rawA)) aliases.push(...rawA);
      else if (typeof rawA === "string") aliases.push(...rawA.split(","));
      const tags = [];
      const rawT = fm.tags ?? fm.tag;
      if (Array.isArray(rawT)) tags.push(...rawT);
      else if (typeof rawT === "string") tags.push(...rawT.split(/[\s,]+/));
      if (Array.isArray(cache?.tags)) {
        for (const t of cache.tags) {
          if (t?.tag) tags.push(t.tag);
        }
      }
      idx.push({ basename: f.basename, path: f.path, aliases, tags });
    }
    return idx;
  }

  attachVaultConceptAction(pop, row, rect, quoteText, onBeforeCreate = null) {
    const matches = CORE.findVaultConceptMatches(quoteText, this.getVaultNoteIndex(), 5);
    const vaultBtn = row.createEl("button", {
      cls: `at-hl-pop-btn${matches.length > 0 ? " has-matches" : ""}`,
      attr: { type: "button", title: "Look up or create a concept note in your Vault" },
    });
    setAtButtonContent(vaultBtn, "arrow-up-right", matches.length > 0 ? `Vault (${matches.length})` : "Vault", { size: 12 });
    vaultBtn.addEventListener("mousedown", (e) => e.preventDefault());
    vaultBtn.addEventListener("click", () => {
      const existing = pop.querySelector(".at-hl-vault-panel");
      if (existing) {
        existing.remove();
        vaultBtn.removeClass("active");
        this.positionPopover(pop, rect);
        return;
      }
      vaultBtn.addClass("active");
      const panel = pop.createDiv({ cls: "at-hl-vault-panel" });
      if (matches.length > 0) {
        for (const m of matches) {
          const itemBtn = panel.createEl("button", { cls: "at-hl-vault-item" });
          itemBtn.addEventListener("mousedown", (e) => e.preventDefault());
          const left = itemBtn.createDiv({ cls: "at-hl-vault-left" });
          left.createSpan({ cls: "at-hl-vault-name", text: m.basename });
          const folder = m.path.includes("/") ? m.path.slice(0, m.path.lastIndexOf("/")) : "";
          if (folder) left.createSpan({ cls: "at-hl-vault-path", text: folder });
          itemBtn.createSpan({ cls: "at-hl-vault-badge", text: m.matchType });
          itemBtn.addEventListener("click", async () => {
            const f = this.app.vault.getAbstractFileByPath(m.path);
            this.dismissSelectionPopover();
            if (f) await this.app.workspace.getLeaf("tab").openFile(f);
          });
        }
      } else {
        panel.createDiv({ cls: "at-hl-vault-empty", text: "No matching vault notes yet." });
      }
      const createBtn = panel.createEl("button", {
        cls: "at-hl-vault-create",
        text: "+ Concept Note",
      });
      createBtn.addEventListener("mousedown", (e) => e.preventDefault());
      createBtn.addEventListener("click", async () => {
        if (typeof onBeforeCreate === "function") await onBeforeCreate();
        const meta = Object.assign(
          {
            slug: this.bookSlug,
            title: this.epub?.title || "Untitled",
            author: this.epub?.author || "",
            local_epub_path: this.epubPath,
          },
          this.bookMeta || {}
        );
        const term = String(quoteText || "").trim().split(/\s+/).slice(0, 5).join(" ");
        this.dismissSelectionPopover();
        await this.plugin.createConceptNoteFromQuote(term, quoteText, meta, this.currentChapterLabel());
      });
      this.positionPopover(pop, rect);
    });
  }

  openActionItemComposerInPopover(pop, rect, opts = {}) {
    const existingRow = pop.querySelector(".at-hl-action-row");
    if (existingRow) {
      const exInp = existingRow.querySelector("input");
      if (exInp) exInp.focus();
      return;
    }
    const rawQuote = String(opts.quoteText || "").replace(/\s+/g, " ").trim();
    const defaultDraft =
      String(opts.initialAction || "").trim() ||
      (rawQuote.length > 96 ? `${rawQuote.slice(0, 93).trim()}…` : rawQuote);

    const actRow = pop.createDiv({ cls: "at-hl-action-row" });
    const inp = actRow.createEl("input", {
      cls: "at-inline-input",
      type: "text",
      placeholder: "Turn highlight into a concrete action…",
      attr: { "aria-label": "Action item text" },
    });
    inp.value = defaultDraft;

    let scheduleToday = true;
    const dueBtn = actRow.createEl("button", {
      cls: "at-due-today-pill is-on",
      text: "Due Today",
      attr: { type: "button", "aria-pressed": "true", title: "Schedule action item for Today" },
    });
    dueBtn.addEventListener("mousedown", (e) => e.preventDefault());
    dueBtn.addEventListener("click", () => {
      scheduleToday = !scheduleToday;
      dueBtn.toggleClass("is-on", scheduleToday);
      dueBtn.setAttribute("aria-pressed", scheduleToday ? "true" : "false");
    });

    const addBtn = actRow.createEl("button", {
      cls: "at-action-btn accent",
      text: opts.existingHighlight?.isActionItem ? "Update" : "Add",
      attr: { type: "button", "data-action": "commit-highlight-action" },
    });

    const commit = async () => {
      const actionText = inp.value.trim() || defaultDraft;
      if (!actionText) return;
      addBtn.disabled = true;
      try {
        let targetHl = opts.existingHighlight || null;
        if (!targetHl && opts.range) {
          targetHl = await this.createHighlight(opts.range, rawQuote, "amber", "", {
            isActionItem: true,
            actionText,
            silentNotice: true,
          });
        } else if (targetHl) {
          targetHl.isActionItem = true;
          targetHl.actionText = actionText;
          targetHl.actionDone = false;
          this.setHighlightActionBadge(targetHl.id, true, actionText);
          await this.saveReadingState();
        }
        const created = await this.plugin.createActionItemFromHighlight(this.getEffectiveBookMeta(), {
          actionText,
          quoteText: rawQuote,
          chapterLabel: targetHl?.chapterTitle || this.currentChapterLabel(),
          highlightId: targetHl?.id || "",
          scheduleToday,
        });
        if (created && !this.actionItems.some((a) => a.id === created.id)) {
          this.actionItems.unshift({
            id: created.id,
            text: created.text,
            quoteText: rawQuote,
            chapterLabel: targetHl?.chapterTitle || this.currentChapterLabel(),
            highlightId: targetHl?.id || "",
            done: false,
            dueDate: created.dueDate,
            created: window.moment().format("YYYY-MM-DD"),
          });
        }
        if (this.drawerEl) this.buildDrawer(this.drawerEl);
        if (this.activePopoverEl === pop) this.dismissSelectionPopover();
      } finally {
        addBtn.disabled = false;
      }
    };

    addBtn.addEventListener("click", commit);
    inp.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter") {
        ev.preventDefault();
        commit();
      } else if (ev.key === "Escape") {
        ev.preventDefault();
        if (this.activePopoverEl === pop) this.dismissSelectionPopover();
      }
    });

    this.positionPopover(pop, rect);
    setTimeout(() => {
      inp.focus();
      inp.select();
      inp.scrollLeft = 0;
    }, 20);
  }

  showNewSelectionPopover(rect, range, selectedText) {
    this.dismissSelectionPopover();
    const pop = document.body.createDiv({ cls: "at-hl-popover" });
    pop.dataset.selText = selectedText;
    this.activePopoverEl = pop;

    const row = pop.createDiv({ cls: "at-hl-pop-row" });
    for (const [color, label] of [
      ["amber", "Amber"],
      ["gold", "Gold"],
      ["sage", "Sage"],
      ["blue", "Blue"],
      ["rose", "Rose"],
      ["violet", "Violet"],
    ]) {
      const dot = row.createEl("button", {
        cls: `at-hl-dot dot-${color}`,
        attr: { title: `Highlight ${label}`, "aria-label": `Highlight ${label}` },
      });
      dot.addEventListener("mousedown", (e) => e.preventDefault());
      dot.addEventListener("click", () => this.createHighlight(range, selectedText, color, ""));
    }

    const uBtn = row.createEl("button", { cls: "at-hl-pop-btn", text: "U", attr: { title: "Underline" } });
    uBtn.style.textDecoration = "underline";
    uBtn.addEventListener("mousedown", (e) => e.preventDefault());
    uBtn.addEventListener("click", () => this.createHighlight(range, selectedText, "underline", ""));

    const noteBtn = row.createEl("button", { cls: "at-hl-pop-btn", attr: { type: "button" } });
    setAtButtonContent(noteBtn, "edit", "Note", { size: 12 });
    noteBtn.addEventListener("mousedown", (e) => e.preventDefault());
    noteBtn.addEventListener("click", () => {
      if (pop.querySelector(".at-hl-note-row")) return;
      const noteRow = pop.createDiv({ cls: "at-hl-note-row" });
      const inp = noteRow.createEl("input", {
        cls: "at-inline-input",
        type: "text",
        placeholder: "Margin note...",
      });
      const saveB = noteRow.createEl("button", { cls: "at-action-btn accent", text: "Save" });
      const commit = () => this.createHighlight(range, selectedText, "amber", inp.value.trim());
      saveB.addEventListener("click", commit);
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") commit();
      });
      this.positionPopover(pop, rect);
      setTimeout(() => inp.focus(), 20);
    });

    const actionBtn = row.createEl("button", {
      cls: "at-hl-pop-btn accent",
      attr: {
        type: "button",
        "data-action": "highlight-action-item",
        title: "Turn highlight into a Book Action Item",
      },
    });
    setAtButtonContent(actionBtn, "task", "Action Item", { size: 12 });
    actionBtn.addEventListener("mousedown", (e) => e.preventDefault());
    actionBtn.addEventListener("click", () => {
      this.openActionItemComposerInPopover(pop, rect, {
        range,
        quoteText: selectedText,
      });
    });

    const ideaBtn = row.createEl("button", { cls: "at-hl-pop-btn", attr: { type: "button", title: "Seed a video script from this quote" } });
    setAtButtonContent(ideaBtn, "lightbulb", "Idea", { size: 12 });
    ideaBtn.addEventListener("mousedown", (e) => e.preventDefault());
    ideaBtn.addEventListener("click", async () => {
      await this.createHighlight(range, selectedText, "sage", "");
      await this.turnHighlightIntoScriptIdea(selectedText);
    });

    const cardBtn = row.createEl("button", { cls: "at-hl-pop-btn", attr: { type: "button", title: "Export editorial Quote Card PNG" } });
    setAtButtonContent(cardBtn, "card-export", "Card", { size: 12 });
    cardBtn.addEventListener("mousedown", (e) => e.preventDefault());
    cardBtn.addEventListener("click", async () => {
      await this.createHighlight(range, selectedText, "amber", "");
      await this.exportQuoteCardPng(selectedText);
    });

    const words = String(selectedText || "").trim().split(/\s+/).filter(Boolean);
    if (words.length >= 1 && words.length <= 3) {
      const lookupWord = words.join(" ").replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, "");
      if (lookupWord) {
        const defBtn = row.createEl("button", {
          cls: "at-hl-pop-btn",
          attr: { type: "button", title: `Look up "${lookupWord}" on Wiktionary` },
        });
        setAtButtonContent(defBtn, "arrow-up-right", "Define", { iconPos: "right", size: 11.5 });
        defBtn.addEventListener("mousedown", (e) => e.preventDefault());
        defBtn.addEventListener("click", () => {
          const url = `https://en.wiktionary.org/wiki/${encodeURIComponent(lookupWord.toLowerCase())}`;
          try {
            window.open(url, "_blank", "noopener,noreferrer");
          } catch (_) {}
          this.dismissSelectionPopover();
        });
      }
    }

    this.attachVaultConceptAction(pop, row, rect, selectedText, () =>
      this.createHighlight(range, selectedText, "amber", "")
    );

    this.positionPopover(pop, rect);
  }

  showExistingHighlightPopover(markEl, hl) {
    this.dismissSelectionPopover();
    const pop = document.body.createDiv({ cls: "at-hl-popover" });
    this.activePopoverEl = pop;
    const rect = markEl.getBoundingClientRect();

    const row = pop.createDiv({ cls: "at-hl-pop-row" });
    for (const color of ["amber", "gold", "sage", "blue", "rose", "violet", "underline"]) {
      const b = row.createEl("button", {
        cls: color === "underline" ? "at-hl-pop-btn" : `at-hl-dot dot-${color}`,
        text: color === "underline" ? "U" : "",
        attr: { title: color === "underline" ? "Underline" : `Change color to ${color}` },
      });
      b.addEventListener("click", async () => {
        hl.color = this._normalizeReaderHlColor(color);
        for (const m of Array.from(this.bodyEl?.querySelectorAll(`mark[data-hl-id="${hl.id}"]`) || [markEl])) {
          m.className = `at-hl at-hl-${hl.color}`;
          m.dataset.hlColor = hl.color;
        }
        if (this.activePopoverEl === pop) this.dismissSelectionPopover();
        this.renderScrubberTicks();
        if (this.drawerEl) this.buildDrawer(this.drawerEl);
        await this.saveReadingState();
      });
    }
    const editNoteB = row.createEl("button", {
      cls: "at-hl-pop-btn",
      attr: { type: "button", title: "Edit margin note", "aria-label": "Edit margin note" },
    });
    mountAtIcon(editNoteB, "edit", { size: 12.5 });
    editNoteB.addEventListener("click", () => {
      if (pop.querySelector(".at-hl-note-row")) return;
      const noteRow = pop.createDiv({ cls: "at-hl-note-row" });
      const inp = noteRow.createEl("input", { cls: "at-inline-input", type: "text", placeholder: "Margin note..." });
      inp.value = hl.note || "";
      const saveB = noteRow.createEl("button", { cls: "at-action-btn accent", text: "Save" });
      const commit = async () => {
        hl.note = inp.value.trim();
        this.setHighlightNoteBadge(hl.id, hl.note);
        if (this.activePopoverEl === pop) this.dismissSelectionPopover();
        await this.saveReadingState();
        if (this.drawerEl) this.buildDrawer(this.drawerEl);
        await this.syncHighlightToVaultNote(hl);
        new Notice("Margin note updated.");
      };
      saveB.addEventListener("click", commit);
      inp.addEventListener("keydown", (ev) => {
        if (ev.key === "Enter") commit();
      });
      this.positionPopover(pop, rect);
      setTimeout(() => inp.focus(), 20);
    });
    const copyB = row.createEl("button", {
      cls: "at-hl-pop-btn",
      attr: { type: "button", title: "Copy quote", "aria-label": "Copy quote" },
    });
    mountAtIcon(copyB, "copy", { size: 12.5 });
    copyB.addEventListener("click", async () => {
      if (this.activePopoverEl === pop) this.dismissSelectionPopover();
      try {
        await navigator.clipboard?.writeText(hl.text);
        new Notice("Quote copied.");
      } catch (_) {}
    });
    const actionB = row.createEl("button", {
      cls: "at-hl-pop-btn accent",
      attr: {
        type: "button",
        "data-action": "highlight-action-item",
        title: "Turn highlight into a Book Action Item",
      },
    });
    setAtButtonContent(actionB, "task", hl.isActionItem ? "Edit Action" : "Action Item", { size: 12 });
    actionB.addEventListener("click", () => {
      this.openActionItemComposerInPopover(pop, rect, {
        existingHighlight: hl,
        quoteText: hl.text,
        initialAction: hl.actionText || "",
      });
    });
    const taskB = row.createEl("button", {
      cls: "at-hl-pop-btn",
      attr: { type: "button", "data-action": "highlight-quick-task", title: "Quick-add straight to Today's Daily Note" },
    });
    setAtButtonContent(taskB, "check", "Task", { size: 11.5 });
    taskB.addEventListener("click", async () => {
      if (this.activePopoverEl === pop) this.dismissSelectionPopover();
      hl.isActionItem = true;
      hl.actionText = hl.actionText || (hl.text.length > 96 ? `${hl.text.slice(0, 93).trim()}…` : hl.text);
      hl.actionDone = false;
      this.setHighlightActionBadge(hl.id, true, hl.actionText);
      await this.turnHighlightIntoTask(hl.text, hl);
      await this.saveReadingState();
      if (this.drawerEl) this.buildDrawer(this.drawerEl);
    });
    const ideaB = row.createEl("button", { cls: "at-hl-pop-btn", attr: { type: "button" } });
    setAtButtonContent(ideaB, "lightbulb", "Idea", { size: 12 });
    ideaB.addEventListener("click", async () => {
      if (this.activePopoverEl === pop) this.dismissSelectionPopover();
      await this.turnHighlightIntoScriptIdea(hl.text);
    });
    const cardB = row.createEl("button", { cls: "at-hl-pop-btn", attr: { type: "button", title: "Export editorial Quote Card PNG" } });
    setAtButtonContent(cardB, "card-export", "Card", { size: 12 });
    cardB.addEventListener("click", async () => {
      if (this.activePopoverEl === pop) this.dismissSelectionPopover();
      await this.exportQuoteCardPng(hl.text);
    });
    this.attachVaultConceptAction(pop, row, rect, hl.text);
    const delB = row.createEl("button", {
      cls: "at-hl-pop-btn danger",
      attr: { type: "button", title: "Remove highlight", "aria-label": "Remove highlight" },
    });
    mountAtIcon(delB, "close", { size: 12 });
    delB.addEventListener("click", () => this.removeHighlight(hl.id));

    if (hl.note) {
      pop.createDiv({ cls: "at-hl-pop-note-preview", text: hl.note });
    }
    if (hl.isActionItem && hl.actionText) {
      const actPrev = pop.createDiv({ cls: "at-hl-pop-action-preview" });
      mountAtIcon(actPrev, "task", { size: 11.5, accent: true });
      actPrev.createSpan({ text: `Action: ${hl.actionText}` });
    }
    this.positionPopover(pop, rect);
  }

  async createHighlight(range, text, color, note, extra = null) {
    const normColor = this._normalizeReaderHlColor(color);
    const id = `hl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const hl = {
      id,
      chapterIndex: this.chapterIndex,
      chapterTitle: this.currentChapterLabel(),
      text,
      color: normColor,
      note: note || "",
      created: window.moment().format("YYYY-MM-DD"),
      ...(extra && extra.isActionItem
        ? { isActionItem: true, actionText: String(extra.actionText || "").trim(), actionDone: false }
        : {}),
    };
    this.highlights.unshift(hl);
    if (!this.wrapRangeInDom(range, normColor, id)) {
      this.wrapTextInDom(text, normColor, id);
    }
    if (note) this.setHighlightNoteBadge(id, note);
    if (hl.isActionItem) this.setHighlightActionBadge(id, true, hl.actionText);
    window.getSelection()?.removeAllRanges();
    this.dismissSelectionPopover();
    this.updateTopBarCounts();
    if (this.drawerEl) this.buildDrawer(this.drawerEl);
    await this.saveReadingState();
    await this.syncHighlightToVaultNote(hl);
    if (!extra?.silentNotice) {
      new Notice(color === "underline" ? "Underlined & saved to Book Note." : "Highlighted & saved to Book Note.");
    }
    return hl;
  }

  async removeHighlight(hlId) {
    this.highlights = this.highlights.filter((h) => h.id !== hlId);
    const marks = Array.from(this.bodyEl?.querySelectorAll(`mark[data-hl-id="${hlId}"]`) || []);
    for (const mark of marks) {
      if (mark.parentNode) {
        while (mark.firstChild) mark.parentNode.insertBefore(mark.firstChild, mark);
        mark.remove();
      }
    }
    this.dismissSelectionPopover();
    this.updateTopBarCounts();
    if (this.drawerEl) this.buildDrawer(this.drawerEl);
    await this.saveReadingState();
  }

  async syncHighlightToVaultNote(hl) {
    const meta = Object.assign(
      {
        slug: this.bookSlug,
        title: this.epub?.title || "Untitled",
        author: this.epub?.author || "",
        local_epub_path: this.epubPath,
      },
      this.bookMeta || {}
    );
    const file = await this.plugin.ensureSmartBookNote(meta);
    if (!file) return;
    if (this.bookMeta) this.bookMeta.vault_note_path = file.path;
    this.plugin.recordSelfWrite(file.path);
    await this.app.vault.process(file, (md) => EPUB_CORE.appendQuoteToBookNote(md, hl, hl.chapterTitle));
  }

  async syncChapterNoteToVaultNote(chapterLabel, noteText) {
    const meta = Object.assign(
      {
        slug: this.bookSlug,
        title: this.epub?.title || "Untitled",
        author: this.epub?.author || "",
        local_epub_path: this.epubPath,
      },
      this.bookMeta || {}
    );
    const file = await this.plugin.ensureSmartBookNote(meta);
    if (!file) return;
    if (this.bookMeta) this.bookMeta.vault_note_path = file.path;
    this.plugin.recordSelfWrite(file.path);
    await this.app.vault.process(file, (md) => EPUB_CORE.upsertChapterNoteToBookNote(md, chapterLabel, noteText));
  }

  async turnHighlightIntoTask(quoteText, hl = null) {
    const bookName = this.bookMeta?.title || this.epub?.title || "Book";
    return this.plugin.createTaskFromQuote(quoteText, bookName, {
      bookMeta: this.getEffectiveBookMeta(),
      highlightId: hl?.id || "",
      chapterLabel: hl?.chapterTitle || this.currentChapterLabel(),
    });
  }

  async turnHighlightIntoScriptIdea(quoteText) {
    const bookName = this.bookMeta?.title || this.epub?.title || "Book";
    return this.plugin.createScriptIdeaFromQuote(quoteText, bookName, this.currentChapterLabel());
  }

  async openOrCreateBookNote() {
    const meta = Object.assign(
      {
        slug: this.bookSlug,
        title: this.epub?.title || "Untitled",
        author: this.epub?.author || "",
        local_epub_path: this.epubPath,
      },
      this.bookMeta || {}
    );
    const file = await this.plugin.ensureSmartBookNote(meta);
    if (file) {
      if (this.bookMeta) this.bookMeta.vault_note_path = file.path;
      await this.app.workspace.getLeaf("tab").openFile(file);
    }
  }

  openImageLightbox(src, caption = "") {
    this.closeImageLightbox();
    if (!this.contentEl || !src) return;
    const dlg = this.contentEl.createEl("dialog", {
      cls: "at-epub-lightbox",
      attr: { closedby: "any", "aria-label": caption || "Image preview" },
    });
    const frame = dlg.createDiv({ cls: "at-epub-lb-frame" });
    const closeBtn = frame.createEl("button", {
      cls: "at-epub-lb-close",
      attr: { type: "button", "aria-label": "Close image", title: "Close (Esc)" },
    });
    mountAtIcon(closeBtn, "close", { size: 14 });
    closeBtn.addEventListener("click", () => this.closeImageLightbox());

    const imgEl = frame.createEl("img", {
      cls: "at-epub-lb-img",
      attr: { src, alt: caption || "" },
    });
    imgEl.addEventListener("click", (ev) => {
      ev.stopPropagation();
      imgEl.classList.toggle("is-zoomed");
    });

    if (caption && caption.trim() && !/^image$/i.test(caption.trim())) {
      frame.createDiv({ cls: "at-epub-lb-cap", text: caption.trim() });
    }

    dlg.addEventListener("click", (ev) => {
      if (ev.target === dlg) this.closeImageLightbox();
    });
    dlg.addEventListener("close", () => {
      if (this.lightboxEl === dlg) this.lightboxEl = null;
      dlg.remove();
    });

    this.lightboxEl = dlg;
    try {
      dlg.showModal();
    } catch (_) {
      dlg.setAttribute("open", "open");
    }
  }

  closeImageLightbox() {
    if (!this.lightboxEl) return;
    const dlg = this.lightboxEl;
    this.lightboxEl = null;
    try {
      if (dlg.open && typeof dlg.close === "function") dlg.close();
    } catch (_) {}
    dlg.remove();
  }

  handleKeyDown(e) {
    if (this.app.workspace.activeLeaf?.view !== this) return;
    if (this.lightboxEl?.open) {
      if (e.key === "Escape") {
        e.preventDefault();
        this.closeImageLightbox();
      }
      return;
    }
    if (document.querySelector(".modal-container, .at-focus-overlay, dialog[open]")) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA")) {
      if (e.key === "Escape") e.target.blur();
      return;
    }
    if (e.key === "ArrowRight") {
      e.preventDefault();
      this.turnPage(1);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      this.turnPage(-1);
    } else if (e.key === " " && this.isSpreadMode()) {
      e.preventDefault();
      this.turnPage(e.shiftKey ? -1 : 1);
    } else if (e.key === "l" || e.key === "L") {
      e.preventDefault();
      this.toggleListen();
    } else if (e.key === "?") {
      e.preventDefault();
      this.plugin.openShortcutsModal("reader");
    } else if (e.key === "q" || e.key === "Q") {
      e.preventDefault();
      this.quietMode = !this.quietMode;
      this.renderChromeState();
    } else if (e.key === "f" || e.key === "F") {
      e.preventDefault();
      this.plugin.startFocusOnTask(`Reading: ${this.bookMeta?.title || this.epub?.title || "Book"}`);
    } else if (e.key === "/") {
      e.preventDefault();
      this.drawerTab = "search";
      this.drawerOpen = true;
      this.buildDrawer(this.drawerEl);
      this.renderChromeState();
      setTimeout(() => this.drawerEl?.querySelector(".at-reader-search-inp")?.focus(), 40);
    } else if (e.key === "c" || e.key === "C") {
      e.preventDefault();
      this.drawerTab = "highlights";
      this.drawerOpen = true;
      this.buildDrawer(this.drawerEl);
      this.renderChromeState();
      setTimeout(() => this.drawerEl?.querySelector(".at-reader-chnote-ta")?.focus(), 40);
    } else if (e.key === "b" || e.key === "B") {
      e.preventDefault();
      this.toggleBookmark();
    } else if (e.key === "t" || e.key === "T") {
      e.preventDefault();
      this.drawerOpen = !this.drawerOpen;
      this.renderChromeState();
    } else if (e.key === "a" || e.key === "A") {
      e.preventDefault();
      this.appearOpen = !this.appearOpen;
      if (!this.appearOpen) this.aaBtn?.blur();
      this.renderChromeState();
    } else if (e.key === "Escape") {
      this.drawerOpen = false;
      this.appearOpen = false;
      this.kbdHelpOpen = false;
      this.quietMode = false;
      this.aaBtn?.blur();
      this.dismissSelectionPopover();
      this.dismissFootnotePopover();
      this.renderChromeState();
    }
  }
}
