/**
 * ============================================================================
 * THE ATELIER — Note Craft, Cloaking, Exporters & Atelier Micro-Block Processor
 * File: src/js/15d-plugin-note-craft-export.js
 * ============================================================================
 *
 * Responsibility:
 *   Attaches Note Craft, coexistence, markdown cloaking, unified note exporting,
 *   and `atelier` fenced code-block rendering methods onto
 *   `AtelierHomePlugin.prototype` via `Object.assign`:
 *     - Smart Plugin Coexistence detection & graceful yielding helpers
 *     - Plain Markdown CM6 Live Preview cloaking `ViewPlugin` & Reading View
 *       post-processor (`_createMarkdownCloakExtension`, `_postProcessMarkdownCloak`)
 *     - Quiet `.at-note-craft-bar` (Rich View <-> Markdown switcher & export popover)
 *     - Unified Clean Markdown, HTML, PDF, PNG note & quote-card exporters
 *     - `atelier` fenced micro-block processor (`_renderAtelierNoteBlockCore`)
 *       plus Daily Brief, Daily Reflect, Day Arc, Focus Timer & Clock micro-blocks
 *
 * Section Map:
 *   1. Smart Plugin Coexistence Helpers
 *   2. Plain Markdown CM6 Live Preview Cloaking & Reading View Post-Processor
 *   3. Rich View <-> Markdown Switcher, .at-note-craft-bar & Unified Export Engine
 *   4. Atelier Fenced Micro-Block Processor & Daily Brief / Reflect Blocks
 *
 * Public & Key Methods:
 *   getEnabledCommunityPluginIds, getPluginCoexistenceReport, applyPluginCoexistence,
 *   shouldYieldNoteBanners, isMarkdownCloakingEnabled, refreshMarkdownCloaking,
 *   classifyAtelierNote, openRichViewForNote, toggleRichViewOrMarkdown,
 *   renderNoteCraftActionBar, openNoteExportPopover, exportNoteCleanMarkdown,
 *   exportNoteAsHtml, exportNoteAsPdf, exportNoteAsPng, exportQuoteCardPng,
 *   renderDailyScaffoldBar, collectDailyBriefSources, renderDailyBriefBlock,
 *   renderDailyReflectBlock, renderMicroDayArcBlock, renderMicroFocusTimerBlock,
 *   renderMicroClockBlock, _renderAtelierNoteBlockCore
 *
 * Dependencies:
 *   - `AtelierHomePlugin` base class (`15-plugin.js`) & `15b-living-notes.js`
 *     (`renderAtelierNoteBlock` stub in `15-plugin.js` preserves `15b`'s wrapper
 *     and delegates base blocks to `_renderAtelierNoteBlockCore`)
 *   - `02r-note-craft-coexistence-core.js`, `02l-daily-core.js`, `02n-living-notes-core.js`,
 *     CodeMirror 6 (`@codemirror/view`, `@codemirror/state`)
 * ============================================================================
 */

if (typeof AtelierHomePlugin !== "undefined" && AtelierHomePlugin.prototype)
Object.assign(AtelierHomePlugin.prototype, {
  // ==========================================================================
  // 1. SMART PLUGIN COEXISTENCE HELPERS
  // ==========================================================================

  getEnabledCommunityPluginIds() {
    const raw = this.app?.plugins?.enabledPlugins;
    if (!raw) return [];
    if (raw instanceof Set) return Array.from(raw).filter(Boolean).map((x) => String(x).trim().toLowerCase());
    if (Array.isArray(raw)) return raw.filter(Boolean).map((x) => String(x).trim().toLowerCase());
    if (typeof raw === "object") {
      return Object.keys(raw)
        .filter((k) => Boolean(raw[k]))
        .map((x) => String(x).trim().toLowerCase());
    }
    return [];
  },

  getPluginCoexistenceReport() {
    const ids = this.getEnabledCommunityPluginIds();
    const activeTheme = String(this.app?.customCss?.theme || "").trim();
    if (typeof CORE !== "undefined" && typeof CORE.detectPluginCoexistence === "function") {
      return CORE.detectPluginCoexistence(ids, this.settings || {}, activeTheme);
    }
    return {
      enabled: this.settings?.smartPluginCoexistence !== false,
      activeTheme,
      detected: [],
      attentionCount: 0,
      bodyClasses: [],
      recommendations: [],
    };
  },

  applyPluginCoexistence() {
    const report = this.getPluginCoexistenceReport();
    if (typeof document === "undefined" || !document.body) return report;
    if (!this._coexistenceBodyClasses) this._coexistenceBodyClasses = new Set();

    const knownManaged = new Set([
      "at-yield-banners",
      "at-yield-style-settings",
      "at-yield-editing-toolbar",
      ...Array.from(this._coexistenceBodyClasses),
    ]);
    const nextClasses = new Set(
      this.settings?.smartPluginCoexistence === false
        ? []
        : Array.isArray(report?.bodyClasses)
        ? report.bodyClasses.filter((c) => typeof c === "string" && /^at-yield-[a-z0-9-]+$/i.test(c))
        : []
    );

    for (const cls of knownManaged) {
      if (!nextClasses.has(cls)) {
        document.body.classList.remove(cls);
        this._coexistenceBodyClasses.delete(cls);
      }
    }
    for (const cls of nextClasses) {
      document.body.classList.add(cls);
      this._coexistenceBodyClasses.add(cls);
    }
    return report;
  },

  shouldYieldNoteBanners() {
    if (this.settings?.smartPluginCoexistence === false) return false;
    if (typeof document !== "undefined" && document.body?.classList?.contains("at-yield-banners")) return true;
    const ids = this.getEnabledCommunityPluginIds();
    return ids.includes("pixel-banner") || ids.includes("obsidian-banners");
  },

  // ==========================================================================
  // 2. PLAIN MARKDOWN CM6 LIVE PREVIEW CLOAKING & READING VIEW POST-PROCESSOR
  // ==========================================================================

  isMarkdownCloakingEnabled() {
    return this.settings?.cloakMachineComments !== false;
  },

  getNoteTagsPlacement() {
    const raw = String(this.settings?.noteTagsPlacement || "bottom-card").trim().toLowerCase();
    return raw === "hidden" || raw === "inline" ? raw : "bottom-card";
  },

  shouldSuppressInlineNoteTags() {
    const mode = this.getNoteTagsPlacement();
    return mode === "bottom-card" || mode === "hidden";
  },

  _findInlineNoteTagRanges(lineText) {
    if (!lineText || !lineText.includes("#")) return [];
    if (typeof CORE !== "undefined" && typeof CORE.findInlineNoteTagRanges === "function") {
      try {
        const res = CORE.findInlineNoteTagRanges(lineText);
        if (Array.isArray(res)) return res;
      } catch (_) {}
    }
    return [];
  },

  _extractAllNoteTags(raw = "", fm = {}) {
    if (typeof CORE !== "undefined" && typeof CORE.extractAllNoteTags === "function") {
      try {
        return CORE.extractAllNoteTags(raw, fm);
      } catch (_) {}
    }
    const fmTags = fm?.tags;
    return Array.isArray(fmTags) ? fmTags.map((t) => String(t || "").replace(/^#+/, "").trim()).filter(Boolean) : [];
  },

  _findCloakableRanges(lineText) {
    if (!lineText) return [];
    if (typeof CORE !== "undefined" && typeof CORE.findCloakableRanges === "function") {
      try {
        const res = CORE.findCloakableRanges(lineText);
        if (Array.isArray(res)) return res;
      } catch (_) {}
    }
    return [];
  },

  _createMarkdownCloakExtension() {
    try {
      const cmView = require("@codemirror/view");
      const cmState = require("@codemirror/state");
      const ViewPlugin = cmView?.ViewPlugin;
      const Decoration = cmView?.Decoration;
      const RangeSetBuilder = cmState?.RangeSetBuilder;
      if (!ViewPlugin || !Decoration || !RangeSetBuilder) return null;

      const plugin = this;
      const livePreviewField =
        typeof obsidianMod !== "undefined" && obsidianMod?.editorLivePreviewField
          ? obsidianMod.editorLivePreviewField
          : null;
      const replaceDeco = Decoration.replace({});
      const humanFieldDeco = Decoration.mark({ class: "at-cm-human-field" });

      const buildDecorations = (view) => {
        try {
          const cloakEnabled = plugin.isMarkdownCloakingEnabled();
          const hideInlineTags = plugin.shouldSuppressInlineNoteTags();
          if (plugin._unloaded || (!cloakEnabled && !hideInlineTags)) {
            return Decoration.none;
          }
          // Only cloak in Live Preview — keep raw Source Mode 100% transparent
          if (livePreviewField) {
            const isLive = view.state.field(livePreviewField, false);
            if (isLive === false) return Decoration.none;
          } else {
            const srcView = view.dom?.closest?.(".markdown-source-view");
            if (srcView && srcView.classList.contains("mod-cm6") && !srcView.classList.contains("is-live-preview")) {
              return Decoration.none;
            }
          }

          const doc = view.state.doc;
          const visibleRanges = view.visibleRanges || [];
          if (visibleRanges.length === 0) return Decoration.none;

          const firstVisLine = doc.lineAt(visibleRanges[0].from).number;
          const lastVisLine = doc.lineAt(visibleRanges[visibleRanges.length - 1].to).number;

          // Track fenced code blocks accurately up to visible range without heavy scans
          let inFence = false;
          let fenceChar = "";
          let fenceLen = 0;
          const scanStart = doc.lines <= 3000 ? 1 : Math.max(1, firstVisLine - 120);
          const updateFenceState = (text) => {
            const fm = text.match(/^[ \t]*(`{3,}|~{3,})/);
            if (!fm) return false;
            const ch = fm[1][0];
            const len = fm[1].length;
            if (!inFence) {
              inFence = true;
              fenceChar = ch;
              fenceLen = len;
              return true;
            }
            if (ch === fenceChar && len >= fenceLen && /^[ \t]*[`~]+[ \t]*$/.test(text)) {
              inFence = false;
              fenceChar = "";
              fenceLen = 0;
              return true;
            }
            return false;
          };

          for (let ln = scanStart; ln < firstVisLine; ln++) {
            updateFenceState(doc.line(ln).text);
          }

          const visibleLineNums = new Set();
          for (const vr of visibleRanges) {
            const startN = doc.lineAt(vr.from).number;
            const endN = doc.lineAt(vr.to).number;
            for (let n = startN; n <= endN; n++) visibleLineNums.add(n);
          }

          const selRanges = view.state.selection?.ranges || [];
          const builder = new RangeSetBuilder();
          let lastEnd = -1;

          for (let ln = firstVisLine; ln <= lastVisLine; ln++) {
            const line = doc.line(ln);
            const isFenceEdge = updateFenceState(line.text);
            if (isFenceEdge || inFence) continue;
            if (!visibleLineNums.has(ln)) continue;

            const cloakRanges = cloakEnabled ? plugin._findCloakableRanges(line.text) : [];
            const tagRanges = hideInlineTags ? plugin._findInlineNoteTagRanges(line.text) : [];
            if ((!cloakRanges || cloakRanges.length === 0) && (!tagRanges || tagRanges.length === 0)) continue;

            const combined = tagRanges.length === 0
              ? cloakRanges
              : cloakRanges.length === 0
              ? tagRanges
              : [...cloakRanges, ...tagRanges].sort((a, b) => a.from - b.from || b.to - a.to);

            let cursorOnLine = false;
            if (tagRanges.length > 0) {
              for (const sel of selRanges) {
                if (sel.from <= line.to && sel.to >= line.from) {
                  cursorOnLine = true;
                  break;
                }
              }
            }

            for (const r of combined) {
              if (!r || typeof r.from !== "number" || typeof r.to !== "number") continue;
              const absFrom = line.from + r.from;
              const absTo = line.from + r.to;
              if (absFrom < 0 || absTo > doc.length || absFrom >= absTo || absFrom < lastEnd) continue;

              // Reveal seamlessly whenever cursor/selection touches the range (or line for tags)
              if (r.kind === "note-tag" && cursorOnLine) continue;
              let cursorTouches = false;
              for (const sel of selRanges) {
                if (sel.from <= absTo && sel.to >= absFrom) {
                  cursorTouches = true;
                  break;
                }
              }
              if (cursorTouches) continue;

              if (r.kind === "comment" || r.kind === "obsidian-comment" || r.kind === "internal-field" || r.kind === "note-tag") {
                builder.add(absFrom, absTo, replaceDeco);
                lastEnd = absTo;
              } else if (r.kind === "human-field") {
                builder.add(absFrom, absTo, humanFieldDeco);
                lastEnd = absTo;
              }
            }
          }

          return builder.finish();
        } catch (_) {
          return Decoration.none;
        }
      };

      return ViewPlugin.fromClass(
        class AtelierMarkdownCloakPlugin {
          constructor(view) {
            this._lastEnabled = plugin.isMarkdownCloakingEnabled();
            this._lastTagMode = plugin.getNoteTagsPlacement();
            this.decorations = buildDecorations(view);
          }
          update(update) {
            const nowEnabled = plugin.isMarkdownCloakingEnabled();
            const nowTagMode = plugin.getNoteTagsPlacement();
            const toggled = nowEnabled !== this._lastEnabled || nowTagMode !== this._lastTagMode;
            if (update.docChanged || update.viewportChanged || update.selectionSet || toggled) {
              this._lastEnabled = nowEnabled;
              this._lastTagMode = nowTagMode;
              this.decorations = buildDecorations(update.view);
            }
          }
        },
        {
          decorations: (v) => v.decorations,
        }
      );
    } catch (_) {
      return null;
    }
  },

  _postProcessMarkdownCloak(el, ctx) {
    if (this._unloaded || !el) return;
    if (el.closest?.(".at-note-widget, .at-note-craft-bar, .at-note-bottom-card, .metadata-container")) return;

    const skipSelector = "pre, code, script, style, textarea, input, .at-note-widget, .at-note-craft-bar, .at-note-bottom-card, .at-md-pill, .metadata-container";

    // Mark tag-only paragraphs in Reading View so CSS collapses empty whitespace without :has()
    if (this.shouldSuppressInlineNoteTags()) {
      const paras = Array.from(el.querySelectorAll("p"));
      if (el.matches?.("p")) paras.unshift(el);
      for (const p of paras) {
        if (p.closest?.(skipSelector)) continue;
        const tagLinks = p.querySelectorAll("a.tag");
        if (tagLinks.length === 0) continue;
        let hasOther = false;
        for (const ch of Array.from(p.childNodes)) {
          if (ch.nodeType === 3) {
            if (String(ch.nodeValue || "").replace(/[\s,·|•/]+/g, "").length > 0) {
              hasOther = true;
              break;
            }
          } else if (ch.nodeType === 1) {
            if (!ch.matches?.("a.tag, br")) {
              hasOther = true;
              break;
            }
          }
        }
        p.classList.toggle("at-tag-only-line", !hasOther);
      }
    }

    if (!this.isMarkdownCloakingEnabled()) return;

    // Pass 1: Clean split-across-anchor internal tokens (e.g. `[img::` + `<a>https://...</a>` + `]`)
    const splitInternalRe = /[ \t]*\[(img|icon|desc|added|color|log|cadence|id|list|flow|pinned|archived|order|uid|source|synced)::\s*$/i;
    const blocks = Array.from(el.querySelectorAll("p, li, h1, h2, h3, h4, h5, h6, blockquote, td"));
    if (el.matches?.("p, li, h1, h2, h3, h4, h5, h6, blockquote, td")) blocks.unshift(el);
    for (const blk of blocks) {
      if (blk.closest?.(skipSelector)) continue;
      const children = Array.from(blk.childNodes);
      for (let i = 0; i < children.length - 2; i++) {
        const prev = children[i];
        const mid = children[i + 1];
        const next = children[i + 2];
        if (prev?.nodeType !== 3 || mid?.nodeType !== 1 || mid.tagName !== "A" || next?.nodeType !== 3) continue;
        const mPrev = String(prev.nodeValue || "").match(splitInternalRe);
        const nextTxt = String(next.nodeValue || "");
        if (!mPrev || !nextTxt.startsWith("]")) continue;
        prev.nodeValue = prev.nodeValue.slice(0, prev.nodeValue.length - mPrev[0].length);
        next.nodeValue = nextTxt.slice(1);
        mid.remove();
      }
    }

    // Pass 2: Walk text nodes and strip raw machine plumbing / render quiet human pills
    const doc = el.ownerDocument || document;
    if (!doc || typeof doc.createTreeWalker !== "function") return;
    const textNodes = [];
    const walker = doc.createTreeWalker(el, 4 /* NodeFilter.SHOW_TEXT */);
    let n;
    while ((n = walker.nextNode())) {
      if (!n.nodeValue) continue;
      const parent = n.parentElement;
      if (parent && parent.closest?.(skipSelector)) continue;
      textNodes.push(n);
    }

    for (const tn of textNodes) {
      const text = String(tn.nodeValue || "");
      const ranges = this._findCloakableRanges(text);
      if (!ranges || ranges.length === 0) continue;

      const frag = doc.createDocumentFragment();
      let cursor = 0;
      for (const r of ranges) {
        if (r.from > cursor) {
          frag.appendChild(doc.createTextNode(text.slice(cursor, r.from)));
        }
        if (r.kind === "human-field") {
          const safeKey = String(r.key || "").toLowerCase().replace(/[^a-z0-9_-]/g, "");
          const safeVal = String(r.value || "").trim();
          const pillText = String(r.displayPill || safeVal || "").trim();
          if (pillText) {
            const pill = doc.createElement("span");
            const valTone =
              safeKey === "priority"
                ? ` is-${safeVal.toLowerCase().replace(/[^a-z0-9_-]/g, "")}`
                : "";
            pill.className = `at-md-pill is-${safeKey}${valTone}`;
            pill.dataset.atField = safeKey;
            pill.textContent = pillText;
            frag.appendChild(pill);
          }
        }
        cursor = r.to;
      }
      if (cursor < text.length) {
        frag.appendChild(doc.createTextNode(text.slice(cursor)));
      }
      if (tn.parentNode) {
        tn.parentNode.replaceChild(frag, tn);
      }
    }
  },

  refreshMarkdownCloaking(targetPath = "") {
    if (!this.app?.workspace?.getLeavesOfType) return;
    const leaves = this.app.workspace.getLeavesOfType("markdown") || [];
    for (const leaf of leaves) {
      const view = leaf?.view;
      if (!view) continue;
      if (targetPath && view.file?.path !== targetPath) continue;
      try {
        const cm = view.editor?.cm;
        if (cm && typeof cm.dispatch === "function") cm.dispatch({});
      } catch (_) {}
      try {
        if (typeof view.previewMode?.rerender === "function") {
          view.previewMode.rerender(true);
        }
      } catch (_) {}
    }
  },

  // ==========================================================================
  // 3. RICH VIEW <-> MARKDOWN SWITCHER, .at-note-craft-bar & UNIFIED EXPORT ENGINE
  // ==========================================================================

  classifyAtelierNote(file, fm = {}, raw = "") {
    if (!file || !file.path) return null;
    if (typeof CORE !== "undefined" && typeof CORE.classifyAtelierNotePath === "function") {
      try {
        return CORE.classifyAtelierNotePath(file.path, this.settings || {}, { frontmatter: fm || {}, content: raw || "" });
      } catch (_) {}
    }
    return null;
  },

  async openRichViewForNote(file, classification = null) {
    if (!file || !file.path) return null;
    const raw = await this.app.vault.cachedRead(file).catch(() => "");
    const fm = this.app.metadataCache?.getFileCache?.(file)?.frontmatter || {};
    const cls = classification || this.classifyAtelierNote(file, fm, raw);
    this._lastRichViewSourcePath = file.path;

    if (!cls) {
      return this.activateStudioView(null, true, { soft: true });
    }

    const kind = String(cls.kind || "").toLowerCase();
    if (kind === "memos") {
      const v = await this.activateStudioView("memos", true);
      if (v) v.render?.({ preserveScroll: false });
      return v;
    }
    if (kind === "tasks") {
      const v = await this.activateStudioView("calendar", true);
      if (v) {
        v.calMode = "tasks";
        v.calendarFullScreen = false;
        if (cls.listName) v.taskListFilter = `list:${cls.listName}`;
        v.render?.({ preserveScroll: false });
      }
      return v;
    }
    if (kind === "habits") {
      const v = await this.activateStudioView("calendar", true);
      if (v) {
        v.calMode = "habits";
        v.calendarFullScreen = false;
        v.render?.({ preserveScroll: false });
      }
      return v;
    }
    if (kind === "bookmarks") {
      return this.activateStudioView("bookmarks", true);
    }
    if (kind === "email") {
      const targetTab = this.settings?.showEmailTab ? "email" : "ecosystem";
      const v = await this.activateStudioView(targetTab, true);
      if (v && targetTab === "ecosystem") {
        v.homelabSection = "email";
        v.render?.({ preserveScroll: false });
      }
      return v;
    }
    if (kind === "events") {
      const v = await this.activateStudioView("calendar", true);
      if (v) {
        if (v.calMode === "tasks" || v.calMode === "habits") v.calMode = "week";
        v.render?.({ preserveScroll: false });
      }
      return v;
    }
    if (kind === "book") {
      const v = await this.activateStudioView("library", true);
      if (v) {
        const books = Array.isArray(v._cachedData?.books) ? v._cachedData.books : [];
        const slugHint = String(fm.book_slug || "").trim().toLowerCase();
        const match = books.find(
          (b) =>
            b &&
            (b.vault_note_path === file.path ||
              (slugHint && String(b.slug || "").toLowerCase() === slugHint) ||
              String(b.title || "").toLowerCase() === String(fm.title || file.basename || "").toLowerCase())
        );
        if (match && typeof v.openBookDetailDialog === "function") {
          const cats = Array.isArray(v._cachedData?.categories)
            ? v._cachedData.categories.map((c) => (typeof c === "string" ? c : c.name)).filter(Boolean)
            : [];
          v.openBookDetailDialog(match, cats, books);
        }
      }
      return v;
    }
    if (kind === "script") {
      const v = await this.activateStudioView("studio", true);
      if (v) {
        const scripts = Array.isArray(v._cachedData?.scripts) ? v._cachedData.scripts : [];
        const match = scripts.find((s) => s && s.path === file.path);
        if (match && typeof v.openScriptInspector === "function") {
          v.openScriptInspector(match);
        }
      }
      return v;
    }
    if (kind === "project") {
      const v = await this.activateStudioView("calendar", true);
      if (v) {
        v.calMode = "tasks";
        v.taskListFilter = `proj:${file.path}`;
        v.render?.({ preserveScroll: false });
      }
      return v;
    }
    if (kind === "daily") {
      return this.activateStudioView("overview", true, { soft: true });
    }
    return this.activateStudioView(cls.spaceId || null, true, { soft: true });
  },

  async toggleRichViewOrMarkdown() {
    const activeLeaf = this.app?.workspace?.activeLeaf;
    const activeType = typeof activeLeaf?.view?.getViewType === "function" ? activeLeaf.view.getViewType() : "";

    if (activeType === VIEW_TYPE_ATELIER) {
      // Toggle back from Rich View -> Markdown note
      if (this._lastRichViewSourcePath) {
        const prevFile = this.app.vault.getAbstractFileByPath(this._lastRichViewSourcePath);
        if (prevFile && prevFile.extension === "md") {
          await this.app.workspace.getLeaf("tab").openFile(prevFile);
          return prevFile;
        }
      }
      const v = activeLeaf.view;
      const tab = String(v?.activeTab || "overview");
      const todayMonth = window.moment ? window.moment().format("YYYY-MM") : new Date().toISOString().slice(0, 7);
      let candidatePath = "";
      if (tab === "memos") {
        const dir = String(this.settings?.nativeMemosPath || "0-planning/Memos").replace(/^\/+|\/+$/g, "");
        candidatePath = `${dir}/${todayMonth}.md`;
      } else if (tab === "calendar" && v?.calMode === "habits") {
        candidatePath = String(this.settings?.nativeHabitsPath || "0-planning/Habits.md").replace(/^\/+/, "");
      } else if (tab === "calendar" && v?.calMode === "tasks") {
        const dir = String(this.settings?.nativeTasksPath || "0-planning/Tasks").replace(/^\/+|\/+$/g, "");
        const filter = String(v?.taskListFilter || "");
        if (filter.startsWith("list:")) candidatePath = `${dir}/${filter.slice(5)}.md`;
        else if (filter.startsWith("proj:")) candidatePath = filter.slice(5);
        else candidatePath = `${dir}/Inbox.md`;
      } else if (tab === "bookmarks") {
        candidatePath = "0-planning/Atelier-Bookmarks.md";
      } else if (tab === "email") {
        candidatePath = String(this.settings?.emailInboxPath || "0-planning/Email-Triage.md").replace(/^\/+/, "");
      } else if (tab === "overview") {
        await this.openTodayNote();
        return null;
      }
      const f = candidatePath ? this.app.vault.getAbstractFileByPath(candidatePath) : null;
      if (f) {
        await this.app.workspace.getLeaf("tab").openFile(f);
        return f;
      }
      await this.openTodayNote();
      return null;
    }

    const mdFile = this._getActiveMarkdownFile();
    if (!mdFile) {
      await this.activateStudioView(null, true, { soft: true });
      return null;
    }
    return this.openRichViewForNote(mdFile);
  },

  _getActiveMarkdownFile() {
    const active = this.app?.workspace?.getActiveFile?.();
    if (active && active.extension === "md") return active;
    if (this._lastActiveMarkdownPath) {
      const f = this.app?.vault?.getAbstractFileByPath?.(this._lastActiveMarkdownPath);
      if (f && f.extension === "md") return f;
    }
    return null;
  },

  createNoteExportButton(parentEl, file, opts = {}) {
    if (!parentEl || !file) return null;
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = opts.cls || "at-nc-btn is-export";
    btn.dataset.action = opts.actionAttr || "note-export-menu";
    btn.dataset.notePath = file.path;
    btn.setAttribute("aria-haspopup", "menu");
    btn.setAttribute("aria-expanded", "false");
    btn.title = "Export clean Markdown, PNG, PDF, or HTML";

    const label = opts.label || "Export";
    const iconSize = opts.iconSize || 11.5;
    if (typeof mountAtIcon === "function") {
      mountAtIcon(btn, "download", { size: iconSize });
    }
    const lblSpan = document.createElement("span");
    lblSpan.className = "at-nc-btn-lbl";
    lblSpan.textContent = label;
    btn.appendChild(lblSpan);

    const chev = document.createElement("span");
    chev.className = "at-nc-chev";
    chev.setAttribute("aria-hidden", "true");
    if (typeof mountAtIcon === "function") {
      mountAtIcon(chev, "chevron-down", { size: 10 });
    } else {
      chev.textContent = "▾";
    }
    btn.appendChild(chev);

    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.openNoteExportPopover(btn, file);
    });
    parentEl.appendChild(btn);
    return btn;
  },

  _normalizeVaultRelPath(rawPath = "") {
    return String(rawPath || "")
      .replace(/\\/g, "/")
      .replace(/^\/+|\/+$/g, "")
      .replace(/\/{2,}/g, "/")
      .trim();
  },

  async ensureVaultFolder(folderPath = "") {
    const clean = this._normalizeVaultRelPath(folderPath);
    if (!clean || clean === "(Vault Root)" || clean === ".") return "";
    const parts = clean.split("/").filter(Boolean);
    let acc = "";
    for (const seg of parts) {
      acc = acc ? `${acc}/${seg}` : seg;
      const existing = this.app?.vault?.getAbstractFileByPath?.(acc);
      if (!existing) {
        try {
          if (typeof this.app?.vault?.createFolder === "function") {
            await this.app.vault.createFolder(acc);
          }
        } catch (_) {}
      }
      try {
        if (typeof this.app?.vault?.adapter?.exists === "function") {
          const onDisk = await this.app.vault.adapter.exists(acc).catch(() => false);
          if (!onDisk && typeof this.app?.vault?.adapter?.mkdir === "function") {
            await this.app.vault.adapter.mkdir(acc);
          }
        }
      } catch (_) {}
    }
    return clean;
  },

  pickLocalFiles(opts = {}) {
    if (typeof document === "undefined" || !document.body) return Promise.resolve([]);
    return new Promise((resolve) => {
      const inp = document.createElement("input");
      inp.type = "file";
      inp.multiple = opts.multiple !== false;
      if (opts.accept) inp.accept = String(opts.accept);
      inp.tabIndex = -1;
      inp.setAttribute("aria-hidden", "true");
      inp.style.cssText = "position:fixed;left:-9999px;top:-9999px;width:1px;height:1px;opacity:0.001;";
      let settled = false;
      let focusTimer = null;
      const done = (files) => {
        if (settled) return;
        settled = true;
        if (focusTimer) clearTimeout(focusTimer);
        window.removeEventListener("focus", onFocus, true);
        inp.removeEventListener("change", onChange);
        inp.removeEventListener("cancel", onCancel);
        try { inp.remove(); } catch (_) {}
        resolve(files);
      };
      const onChange = () => done(Array.from(inp.files || []));
      const onCancel = () => done([]);
      const onFocus = () => {
        if (focusTimer) clearTimeout(focusTimer);
        focusTimer = setTimeout(() => done(Array.from(inp.files || [])), 1200);
      };
      inp.addEventListener("change", onChange);
      inp.addEventListener("cancel", onCancel);
      window.addEventListener("focus", onFocus, true);
      document.body.appendChild(inp);
      try {
        inp.click();
      } catch (_) {
        done([]);
      }
    });
  },

  async _readFileAsArrayBuffer(fileObj) {
    if (!fileObj) throw new Error("Missing file");
    if (typeof fileObj.arrayBuffer === "function") {
      try {
        return await fileObj.arrayBuffer();
      } catch (_) {}
    }
    if (typeof FileReader !== "undefined") {
      return await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error || new Error("Could not read file"));
        reader.readAsArrayBuffer(fileObj);
      });
    }
    throw new Error("File reading unavailable");
  },

  async saveAttachedFileToVault(fileObj, targetDir = "assets", opts = {}) {
    if (!fileObj) return null;
    const rawName = String(fileObj.name || opts.fallbackName || "attachment").trim();
    const lastDot = rawName.lastIndexOf(".");
    const rawExt = lastDot > 0 ? rawName.slice(lastDot + 1).toLowerCase().replace(/[^a-z0-9]/g, "") : "";
    const safeName =
      typeof CORE !== "undefined" && typeof CORE.sanitizeMediaFilename === "function"
        ? CORE.sanitizeMediaFilename(rawName, rawExt)
        : rawName.replace(/[\\/:*?"<>|#^[\]]+/g, "-").trim() || "attachment";

    const cleanDir = await this.ensureVaultFolder(targetDir);
    const buildPath = (name) => this._normalizeVaultRelPath(cleanDir ? `${cleanDir}/${name}` : name);

    const existingLower = new Set(
      (typeof this.app?.vault?.getFiles === "function" ? this.app.vault.getFiles() : [])
        .map((f) => this._normalizeVaultRelPath(f?.path || "").toLowerCase())
    );
    const pathExists = async (p) => {
      const low = p.toLowerCase();
      if (existingLower.has(low)) return true;
      if (this.app?.vault?.getAbstractFileByPath?.(p)) return true;
      if (typeof this.app?.vault?.adapter?.exists === "function") {
        if (await this.app.vault.adapter.exists(p).catch(() => false)) return true;
      }
      return false;
    };

    const dot = safeName.lastIndexOf(".");
    const stem = dot > 0 ? safeName.slice(0, dot) : safeName;
    const dotExt = dot > 0 ? safeName.slice(dot) : "";
    let destPath = buildPath(safeName);
    let suffix = 2;
    while (await pathExists(destPath)) {
      destPath = buildPath(`${stem}-${suffix}${dotExt}`);
      suffix += 1;
    }

    const buf = await this._readFileAsArrayBuffer(fileObj);
    this.recordSelfWrite?.(destPath);
    if (typeof this.app?.vault?.createBinary === "function") {
      try {
        await this.app.vault.createBinary(destPath, buf);
      } catch (err) {
        if (/exist/i.test(String(err?.message || err))) {
          destPath = buildPath(`${stem}-${Date.now().toString(36)}${dotExt}`);
          this.recordSelfWrite?.(destPath);
          await this.app.vault.createBinary(destPath, buf);
        } else if (typeof this.app?.vault?.adapter?.writeBinary === "function") {
          await this.app.vault.adapter.writeBinary(destPath, buf);
        } else {
          throw err;
        }
      }
    } else if (typeof this.app?.vault?.adapter?.writeBinary === "function") {
      await this.app.vault.adapter.writeBinary(destPath, buf);
    } else {
      throw new Error("Vault binary write unavailable");
    }

    return {
      path: destPath,
      name: destPath.split("/").pop() || safeName,
      ext: rawExt,
      size: Number(fileObj.size || buf?.byteLength || 0),
    };
  },

  async attachFilesToNote(file, rawFiles = null) {
    const target = file || this._getActiveMarkdownFile();
    if (!target || target.extension !== "md") {
      new Notice("Open a Markdown note first to attach files.");
      return [];
    }
    const picked = Array.isArray(rawFiles)
      ? rawFiles.filter(Boolean)
      : rawFiles && typeof rawFiles.length === "number"
      ? Array.from(rawFiles).filter(Boolean)
      : await this.pickLocalFiles({ multiple: true });
    if (picked.length === 0) return [];

    const vaultAttCfg = String(this.app?.vault?.getConfig?.("attachmentFolderPath") || "").trim();
    const cleanCfg = this._normalizeVaultRelPath(vaultAttCfg);
    let targetDir = "3-resources/Media/Notes";
    if (cleanCfg && !cleanCfg.startsWith(".")) {
      targetDir = cleanCfg;
    } else if (vaultAttCfg.startsWith("./") && target.parent?.path && target.parent.path !== "/") {
      targetDir = this._normalizeVaultRelPath(`${target.parent.path}/${vaultAttCfg.slice(2)}`);
    } else {
      const vp = typeof CORE?.getVaultPaths === "function" ? CORE.getVaultPaths(this.app, this.settings) : { mode: "para" };
      targetDir = vp.mode === "para" ? "3-resources/Media/Notes" : "Media/Notes";
    }

    const embeds = [];
    let failed = 0;
    for (const fObj of picked) {
      try {
        const saved = await this.saveAttachedFileToVault(fObj, targetDir);
        if (saved?.path) embeds.push(`![[${saved.path}]]`);
      } catch (_) {
        failed += 1;
      }
    }
    if (embeds.length === 0) {
      new Notice("Could not attach file to note.");
      return [];
    }

    const block = embeds.join("\n");
    this.recordSelfWrite?.(target.path);
    await this.app.vault.process(target, (content) => {
      const src = String(content || "");
      const reflectRe = /\n?```atelier\s*\n(?:[a-z]+-reflect|daily-footer|reflect)\b/i;
      const m = src.match(reflectRe);
      if (m && typeof m.index === "number") {
        const before = src.slice(0, m.index).replace(/\n*$/, "");
        const after = src.slice(m.index).replace(/^\n*/, "");
        return `${before}\n\n${block}\n\n${after}`;
      }
      const sep = src.endsWith("\n\n") ? "" : src.endsWith("\n") ? "\n" : "\n\n";
      return `${src}${sep}${block}\n`;
    });

    this.playSound?.("create");
    await this.dispatchMutation?.({ paths: [target.path] }).catch(() => {});
    this.syncAllMarkdownLeaves?.(target.path);
    new Notice(
      `Attached ${embeds.length} file${embeds.length === 1 ? "" : "s"}${failed > 0 ? ` (${failed} failed)` : ""} ✓`
    );
    return embeds;
  },

  async copyTextToClipboard(text = "") {
    const str = String(text ?? "");
    let copied = false;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(str);
        copied = true;
      }
    } catch (_) {}
    if (!copied && typeof document !== "undefined" && document.body) {
      try {
        const ta = document.createElement("textarea");
        ta.value = str;
        ta.setAttribute("readonly", "");
        ta.style.cssText = "position:fixed;left:-9999px;top:0;opacity:0;";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        copied = document.execCommand("copy");
        ta.remove();
      } catch (_) {}
    }
    return copied;
  },

  async copyNoteContentToClipboard(file) {
    const ctx = await this._getNoteExportContext(file);
    if (!ctx) return false;
    const clean = this._getCleanMarkdown(ctx.raw, { stripFrontmatter: true, convertHumanFields: true }).trim();
    const payload = clean || String(ctx.raw || "").trim();
    const copied = await this.copyTextToClipboard(payload);
    new Notice(copied ? "Copied note ✓" : "Could not access clipboard.");
    return copied;
  },

  openStickyJotOverlay(opts = {}) {
    if (typeof openAtelierStickyJotOverlay === "function") {
      return openAtelierStickyJotOverlay(this, opts);
    }
    return null;
  },

  toggleStickyJotOverlay(opts = {}) {
    if (typeof toggleAtelierStickyJotOverlay === "function") {
      return toggleAtelierStickyJotOverlay(this, opts);
    }
    return null;
  },

  closeStickyJotOverlay() {
    if (typeof closeAtelierStickyJotOverlay === "function") {
      closeAtelierStickyJotOverlay(this);
    }
  },

  renderNoteBottomCard(containerEl, file, raw = "", fm = {}, inferredMode = "") {
    if (!containerEl) return;
    const clearAll = () => {
      for (const el of Array.from(containerEl.querySelectorAll(".at-note-bottom-card"))) {
        try { el._atCleanup?.(); } catch (_) {}
        el.remove();
      }
    };
    if (!file || file.extension !== "md") {
      clearAll();
      return;
    }

    const tagMode = this.getNoteTagsPlacement();
    const tags = tagMode === "bottom-card" ? this._extractAllNoteTags(raw, fm) : [];
    const bodyOnly = String(raw || "").replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "").replace(/```[\s\S]*?```/g, " ");
    const wordCount = (bodyOnly.trim().match(/\S+/g) || []).length;
    const sig = [file.path, tagMode, tags.join(","), wordCount].join("|");

    const panes = [];
    const srcSizer = containerEl.querySelector?.(".markdown-source-view .cm-sizer");
    if (srcSizer) panes.push(srcSizer);
    const prevSizer = containerEl.querySelector?.(".markdown-preview-view .markdown-preview-sizer");
    if (prevSizer) panes.push(prevSizer);
    if (panes.length === 0) return;

    const tokens = this.getActivePaletteTokens();

    for (const sizer of panes) {
      const existingCards = Array.from(sizer.querySelectorAll(":scope > .at-note-bottom-card"));
      const existing = existingCards[0] || null;
      if (existingCards.length === 1 && existing.dataset.bottomCardSig === sig) {
        this._applyPaletteVarsToEl(existing, tokens, { root: false });
        continue;
      }
      for (const old of existingCards) {
        try { old._atCleanup?.(); } catch (_) {}
        old.remove();
      }

      const card = document.createElement("div");
      card.className = `at-note-bottom-card${tags.length > 0 ? " has-tags" : ""}`;
      card.setAttribute("contenteditable", "false");
      card.dataset.bottomCardSig = sig;
      card.dataset.notePath = file.path;
      card.dataset.tagMode = tagMode;
      this._applyPaletteVarsToEl(card, tokens, { root: false });

      const left = document.createElement("div");
      left.className = "at-nbc-left";

      if (tagMode === "bottom-card" && tags.length > 0) {
        const tagWrap = document.createElement("div");
        tagWrap.className = "at-nbc-tags";
        tagWrap.setAttribute("role", "list");
        tagWrap.setAttribute("aria-label", "Note tags");

        const maxVisible = 10;
        const appendPill = (tg) => {
          const pill = document.createElement("button");
          pill.type = "button";
          pill.className = "at-nbc-tag-pill";
          pill.setAttribute("role", "listitem");
          pill.dataset.noteTag = tg;
          pill.textContent = `#${tg}`;
          pill.title = `Search #${tg}`;
          pill.addEventListener("click", async (e) => {
            e.preventDefault();
            e.stopPropagation();
            const searchInst = this.app?.internalPlugins?.getPluginById?.("global-search")?.instance;
            if (searchInst && typeof searchInst.openGlobalSearch === "function") {
              searchInst.openGlobalSearch(`tag:#${tg}`);
            } else {
              await this.copyTextToClipboard(`#${tg}`);
              new Notice(`Copied #${tg}`);
            }
          });
          tagWrap.appendChild(pill);
        };

        for (const tg of tags.slice(0, maxVisible)) appendPill(tg);
        if (tags.length > maxVisible) {
          const moreBtn = document.createElement("button");
          moreBtn.type = "button";
          moreBtn.className = "at-nbc-tag-more";
          moreBtn.textContent = `+${tags.length - maxVisible}`;
          moreBtn.title = "Show all tags";
          moreBtn.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            moreBtn.remove();
            for (const tg of tags.slice(maxVisible)) appendPill(tg);
          });
          tagWrap.appendChild(moreBtn);
        }
        left.appendChild(tagWrap);
      } else {
        const metaEl = document.createElement("span");
        metaEl.className = "at-nbc-meta";
        metaEl.textContent = wordCount > 0 ? `${wordCount.toLocaleString()} ${wordCount === 1 ? "word" : "words"}` : file.basename;
        left.appendChild(metaEl);
      }
      card.appendChild(left);

      const acts = document.createElement("div");
      acts.className = "at-nbc-acts";

      const attachBtn = document.createElement("button");
      attachBtn.type = "button";
      attachBtn.className = "at-nbc-btn is-attach";
      attachBtn.dataset.action = "note-bottom-attach";
      attachBtn.title = "Attach image, PDF, or file to this note";
      if (typeof setAtButtonContent === "function") {
        setAtButtonContent(attachBtn, "paperclip", "Attach", { size: 11.5 });
      } else {
        attachBtn.textContent = "Attach";
      }
      attachBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        await this.attachFilesToNote(file);
      });
      acts.appendChild(attachBtn);

      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "at-nbc-btn is-copy";
      copyBtn.dataset.action = "note-bottom-copy";
      copyBtn.title = "Copy clean note content";
      const setCopyVisual = (copied) => {
        copyBtn.classList.toggle("is-copied", copied);
        if (typeof setAtButtonContent === "function") {
          setAtButtonContent(copyBtn, copied ? "check" : "copy", copied ? "Copied" : "Copy", { size: 11.5, accent: copied });
        } else {
          copyBtn.textContent = copied ? "Copied" : "Copy";
        }
      };
      setCopyVisual(false);
      let copyResetTimer = null;
      copyBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        const ok = await this.copyNoteContentToClipboard(file);
        if (ok && copyBtn.isConnected) {
          setCopyVisual(true);
          if (copyResetTimer) clearTimeout(copyResetTimer);
          copyResetTimer = setTimeout(() => {
            if (copyBtn.isConnected) setCopyVisual(false);
          }, 1800);
        }
      });
      card._atCleanup = () => {
        if (copyResetTimer) clearTimeout(copyResetTimer);
      };
      acts.appendChild(copyBtn);

      card.appendChild(acts);

      const backlinksEl = sizer.querySelector?.(":scope > .embedded-backlinks");
      if (backlinksEl) sizer.insertBefore(card, backlinksEl);
      else sizer.appendChild(card);
    }
  },

  renderNoteCraftActionBar(containerEl, file, raw = "", fm = {}, inferredMode = "", hasAtelierBlock = false) {
    if (!containerEl) return;
    const removeAll = () => {
      for (const el of Array.from(containerEl.querySelectorAll(".at-note-craft-bar"))) {
        try { el._atCleanup?.(); } catch (_) {}
        el.remove();
      }
    };

    if (!file || file.extension !== "md") {
      removeAll();
      this.renderNoteBottomCard(containerEl, null);
      delete containerEl.dataset.atNoteTags;
      return;
    }

    const tagMode = this.getNoteTagsPlacement();
    containerEl.dataset.atNoteTags = tagMode;
    this.renderNoteBottomCard(containerEl, file, raw, fm, inferredMode);

    if (this.settings?.showNoteActionBar === false) {
      removeAll();
      return;
    }

    const cls = this.classifyAtelierNote(file, fm, raw);
    const hasBookBar = Boolean(containerEl.querySelector?.(":scope > .at-book-note-bar"));
    const sig = [
      file.path,
      cls ? `${cls.kind}:${cls.spaceId}:${cls.label}:${cls.listName || ""}` : "plain",
      hasAtelierBlock ? 1 : 0,
      hasBookBar ? 1 : 0,
      this.shouldYieldNoteBanners() ? 1 : 0,
    ].join("|");

    const panes = [];
    const srcSizer = containerEl.querySelector?.(".markdown-source-view .cm-sizer");
    if (srcSizer) panes.push({ sizer: srcSizer, isPreview: false });
    const prevSizer = containerEl.querySelector?.(".markdown-preview-view .markdown-preview-sizer");
    if (prevSizer) panes.push({ sizer: prevSizer, isPreview: true });
    if (panes.length === 0) return;

    const tokens = this.getActivePaletteTokens();

    for (const { sizer, isPreview } of panes) {
      const emptyCoverAddBar = sizer.querySelector?.(":scope > .at-note-cover-wrap.is-empty > .at-note-cover-add-bar") || null;
      const useInlineSlot = Boolean(emptyCoverAddBar && !this.shouldYieldNoteBanners());
      const existingBars = Array.from(sizer.querySelectorAll(".at-note-craft-bar"));
      const existing = existingBars[0] || null;
      const inExpectedSlot = existing && (useInlineSlot ? existing.parentElement === emptyCoverAddBar : existing.parentElement === sizer);
      if (existingBars.length === 1 && inExpectedSlot && existing.dataset.craftBarSig === sig) {
        this._applyPaletteVarsToEl(existing, tokens, { root: false });
        continue;
      }
      for (const old of existingBars) {
        try { old._atCleanup?.(); } catch (_) {}
        old.remove();
      }

      const bar = document.createElement("div");
      const modeClasses = [
        "at-note-craft-bar",
        cls ? "is-atelier-backed" : "is-plain-note",
        useInlineSlot ? "is-inline-with-cover" : "is-standalone",
        hasAtelierBlock ? "is-has-masthead" : "",
        hasBookBar ? "is-compact" : "",
      ].filter(Boolean);
      bar.className = modeClasses.join(" ");
      bar.dataset.craftBarSig = sig;
      bar.dataset.notePath = file.path;
      if (cls) bar.dataset.atelierKind = cls.kind;
      this._applyPaletteVarsToEl(bar, tokens, { root: false });

      if (cls && !useInlineSlot && !hasBookBar) {
        const ctxEl = document.createElement("div");
        ctxEl.className = "at-nc-ctx";
        const dot = document.createElement("span");
        dot.className = "at-nc-ctx-dot";
        dot.setAttribute("aria-hidden", "true");
        ctxEl.appendChild(dot);
        const lbl = document.createElement("span");
        lbl.className = "at-nc-ctx-lbl";
        lbl.textContent = cls.listName && cls.kind === "tasks" ? `${cls.label} · ${cls.listName}` : `${cls.label} · Markdown`;
        ctxEl.appendChild(lbl);
        bar.appendChild(ctxEl);
      }

      const acts = document.createElement("div");
      acts.className = "at-nc-acts";

      if (cls) {
        const richBtn = document.createElement("button");
        richBtn.type = "button";
        richBtn.className = "at-nc-btn is-rich-view";
        richBtn.dataset.action = "open-rich-view";
        richBtn.dataset.atelierKind = cls.kind;
        richBtn.dataset.spaceId = cls.spaceId || "";
        richBtn.title = `Open ${cls.label} Rich View in Atelier Studio`;
        const richLabel = cls.label && cls.label !== "Daily Note" ? `Rich View · ${cls.label}` : "Rich View";
        if (typeof setAtButtonContent === "function") {
          setAtButtonContent(richBtn, "layout-bento", richLabel, { size: 11.5, accent: true });
        } else {
          richBtn.textContent = richLabel;
        }
        richBtn.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openRichViewForNote(file, cls);
        });
        acts.appendChild(richBtn);
      }

      this.createNoteExportButton(acts, file, {
        cls: "at-nc-btn is-export",
        iconSize: 11.5,
        label: "Export",
        actionAttr: "note-export-menu",
      });

      bar.appendChild(acts);

      if (useInlineSlot && emptyCoverAddBar) {
        emptyCoverAddBar.appendChild(bar);
      } else {
        const pusher = isPreview ? sizer.querySelector?.(":scope > .markdown-preview-pusher") : null;
        if (pusher && pusher.nextSibling) {
          sizer.insertBefore(bar, pusher.nextSibling);
        } else if (pusher) {
          sizer.appendChild(bar);
        } else if (sizer.firstChild) {
          sizer.insertBefore(bar, sizer.firstChild);
        } else {
          sizer.appendChild(bar);
        }
      }
    }
  },

  closeNoteExportPopover() {
    if (typeof this._noteExportPopCleanup === "function") {
      try {
        this._noteExportPopCleanup();
      } catch (_) {}
      this._noteExportPopCleanup = null;
    }
    if (typeof document !== "undefined") {
      for (const pop of Array.from(document.querySelectorAll(".at-note-export-pop"))) {
        pop.remove();
      }
      for (const btn of Array.from(document.querySelectorAll(".at-nc-btn.is-open, [aria-expanded='true'][data-action*='export-menu']"))) {
        btn.classList.remove("is-open");
        btn.setAttribute("aria-expanded", "false");
      }
    }
  },

  openNoteExportPopover(anchorEl, file) {
    if (!anchorEl || !file || typeof document === "undefined" || !document.body) return;
    const wasOpenOnSelf = anchorEl.classList.contains("is-open");
    this.closeNoteExportPopover();
    if (wasOpenOnSelf) return;

    const pop = document.createElement("div");
    pop.className = "at-note-export-pop";
    pop.setAttribute("role", "menu");
    pop.setAttribute("aria-label", `Export ${file.basename}`);
    pop.dataset.notePath = file.path;
    this.applyAtelierAppearance(pop);

    const head = document.createElement("div");
    head.className = "at-nep-head";
    const kicker = document.createElement("span");
    kicker.className = "at-nep-kicker";
    kicker.textContent = "EXPORT CLEAN NOTE";
    head.appendChild(kicker);
    pop.appendChild(head);

    const itemsSpec = [
      {
        id: "copy-md",
        icon: "copy",
        title: "Copy Clean Markdown",
        sub: "Strips hidden metadata & machine comments",
        run: () => this.exportNoteCleanMarkdown(file, { action: "copy" }),
      },
      {
        id: "save-md",
        icon: "code-md",
        title: "Save Clean .md",
        sub: "Portable standard Markdown file",
        run: () => this.exportNoteCleanMarkdown(file, { action: "save" }),
      },
      { sep: true },
      {
        id: "export-png",
        icon: "image",
        title: "Export PNG Image",
        sub: "2× high-DPI editorial card matching theme",
        run: () => this.exportNoteAsPng(file),
      },
      {
        id: "export-pdf",
        icon: "download",
        title: "Print / Save PDF",
        sub: "Self-contained clean print layout",
        run: () => this.exportNoteAsPdf(file),
      },
      {
        id: "save-html",
        icon: "globe",
        title: "Save HTML",
        sub: "Standalone offline web document",
        run: () => this.exportNoteAsHtml(file),
      },
    ];

    const menuButtons = [];
    for (const spec of itemsSpec) {
      if (spec.sep) {
        const sep = document.createElement("div");
        sep.className = "at-nep-sep";
        sep.setAttribute("role", "separator");
        pop.appendChild(sep);
        continue;
      }
      const itemBtn = document.createElement("button");
      itemBtn.type = "button";
      itemBtn.className = "at-nep-item";
      itemBtn.setAttribute("role", "menuitem");
      itemBtn.dataset.export = spec.id;

      const icoWrap = document.createElement("span");
      icoWrap.className = "at-nep-ico";
      if (typeof mountAtIcon === "function") {
        mountAtIcon(icoWrap, spec.icon, { size: 13.5, accent: spec.id === "export-png" || spec.id === "export-pdf" });
      }
      itemBtn.appendChild(icoWrap);

      const copy = document.createElement("span");
      copy.className = "at-nep-copy";
      const t = document.createElement("span");
      t.className = "at-nep-title";
      t.textContent = spec.title;
      copy.appendChild(t);
      const s = document.createElement("span");
      s.className = "at-nep-sub";
      s.textContent = spec.sub;
      copy.appendChild(s);
      itemBtn.appendChild(copy);

      itemBtn.addEventListener("click", async (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.closeNoteExportPopover();
        try {
          await spec.run();
        } catch (err) {
          new Notice(`Export failed: ${err?.message || err}`);
        }
      });

      pop.appendChild(itemBtn);
      menuButtons.push(itemBtn);
    }

    document.body.appendChild(pop);
    anchorEl.classList.add("is-open");
    anchorEl.setAttribute("aria-expanded", "true");

    // Position cleanly inside viewport bounds
    const rect = anchorEl.getBoundingClientRect();
    const popRect = pop.getBoundingClientRect();
    const vw = window.innerWidth || 1024;
    const vh = window.innerHeight || 768;
    const pad = 12;
    let left = Math.min(rect.right - popRect.width, vw - popRect.width - pad);
    left = Math.max(pad, left);
    let top = rect.bottom + 6;
    if (top + popRect.height > vh - pad && rect.top - popRect.height - 6 >= pad) {
      top = rect.top - popRect.height - 6;
    } else {
      top = Math.max(pad, Math.min(top, vh - popRect.height - pad));
    }
    pop.style.left = `${Math.round(left)}px`;
    pop.style.top = `${Math.round(top)}px`;
    pop.classList.add("is-visible");

    const onPointerDown = (e) => {
      if (!pop.contains(e.target) && !anchorEl.contains(e.target)) {
        this.closeNoteExportPopover();
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.closeNoteExportPopover();
        try { anchorEl.focus(); } catch (_) {}
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const curIdx = menuButtons.indexOf(document.activeElement);
        const delta = e.key === "ArrowDown" ? 1 : -1;
        const nextIdx = (curIdx + delta + menuButtons.length) % menuButtons.length;
        menuButtons[nextIdx]?.focus();
      }
    };
    const onResize = () => this.closeNoteExportPopover();

    document.addEventListener("pointerdown", onPointerDown, true);
    document.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onResize, { passive: true });

    this._noteExportPopCleanup = () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onResize);
      anchorEl.classList.remove("is-open");
      anchorEl.setAttribute("aria-expanded", "false");
      if (pop.isConnected) pop.remove();
    };
  },

  _sanitizeExportFilename(title, suffix = "", ext = "md") {
    const clean = String(title || "Untitled Note")
      .replace(/[\\/:*?"<>|\r\n]+/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "Untitled Note";
    return `${clean}${suffix}.${ext}`;
  },

  _triggerBrowserDownload(contentOrBlob, filename, mimeType = "text/plain;charset=utf-8") {
    if (typeof document === "undefined" || typeof URL === "undefined") return false;
    const blob = contentOrBlob instanceof Blob ? contentOrBlob : new Blob([contentOrBlob], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.style.display = "none";
    document.body.appendChild(a);
    try {
      a.click();
    } finally {
      a.remove();
      setTimeout(() => {
        try { URL.revokeObjectURL(url); } catch (_) {}
      }, 2500);
    }
    return true;
  },

  _getCleanMarkdown(raw, opts = {}) {
    if (typeof CORE !== "undefined" && typeof CORE.exportCleanMarkdown === "function") {
      try {
        return CORE.exportCleanMarkdown(raw, opts);
      } catch (_) {}
    }
    let text = String(raw || "").replace(/\r\n/g, "\n");
    if (opts.stripFrontmatter) text = text.replace(/^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/, "");
    return `${text.trim()}\n`;
  },

  _stripAtelierBlocksForVisualExport(cleanMd) {
    return String(cleanMd || "")
      .replace(/```atelier[^\n]*\n[\s\S]*?```\n?/gi, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  },

  _buildExportHtml(cleanMd, meta = {}) {
    if (typeof CORE !== "undefined" && typeof CORE.buildExportHtmlDocument === "function") {
      try {
        return CORE.buildExportHtmlDocument(cleanMd, meta);
      } catch (_) {}
    }
    const esc = (s) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const title = esc(meta.title || "Untitled Note");
    const body = esc(cleanMd).replace(/\n/g, "<br/>");
    return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><title>${title}</title><style>body{font-family:-apple-system,BlinkMacSystemFont,sans-serif;max-width:720px;margin:40px auto;padding:0 24px;line-height:1.65;color:#1c1917;background:#faf7f2;}@media print{body{background:#fff;margin:0;}}</style></head><body><h1>${title}</h1><div>${body}</div></body></html>`;
  },

  async _getNoteExportContext(file) {
    const target = file || this._getActiveMarkdownFile();
    if (!target || target.extension !== "md") {
      new Notice("Open a Markdown note first to export.");
      return null;
    }
    const raw = await this.app.vault.read(target).catch(() => "");
    const fm = Object.assign(
      {},
      this.app.metadataCache?.getFileCache?.(target)?.frontmatter || {},
      typeof CORE?.parseFrontmatter === "function" ? CORE.parseFrontmatter(raw) : {}
    );
    const title = String(fm.title || target.basename || "Untitled Note").trim() || "Untitled Note";
    const dateVal = String(fm.date || fm.updated || "").trim() ||
      (typeof window !== "undefined" && window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10));
    const authorVal = Array.isArray(fm.author) ? fm.author.filter(Boolean).join(", ") : String(fm.author || "").trim();
    const isLight = this.isLightTheme();
    const tokens = this.getActivePaletteTokens(isLight);
    return { file: target, raw, fm, title, date: dateVal, author: authorVal, isLight, tokens };
  },

  async exportNoteCleanMarkdown(file, opts = {}) {
    const ctx = await this._getNoteExportContext(file);
    if (!ctx) return false;
    const action = opts.action || "copy";
    const cleanMd = this._getCleanMarkdown(ctx.raw, {
      stripFrontmatter: Boolean(opts.stripFrontmatter),
      convertHumanFields: opts.convertHumanFields !== false,
    });

    if (action === "copy" || action === "both") {
      const copied = await this.copyTextToClipboard(cleanMd);
      if (action === "copy") {
        new Notice(copied ? "Copied clean Markdown ✓" : "Could not access clipboard.");
        return copied;
      }
    }

    const filename = this._sanitizeExportFilename(ctx.title, " (Clean)", "md");
    const saved = this._triggerBrowserDownload(cleanMd, filename, "text/markdown;charset=utf-8");
    new Notice(
      action === "both"
        ? `Exported ${filename} & copied clean Markdown ✓`
        : saved
        ? `Saved ${filename} ✓`
        : "Clean Markdown ready."
    );
    return saved;
  },

  async exportNoteAsHtml(file) {
    const ctx = await this._getNoteExportContext(file);
    if (!ctx) return false;
    const cleanMd = this._stripAtelierBlocksForVisualExport(
      this._getCleanMarkdown(ctx.raw, { stripFrontmatter: true, convertHumanFields: true })
    );
    const html = this._buildExportHtml(cleanMd, {
      theme: ctx.isLight ? "light" : "dark",
      title: ctx.title,
      date: ctx.date,
      author: ctx.author,
      accentHex: ctx.tokens.accent,
    });
    const filename = this._sanitizeExportFilename(ctx.title, "", "html");
    const ok = this._triggerBrowserDownload(html, filename, "text/html;charset=utf-8");
    new Notice(ok ? `Saved ${filename} ✓` : "HTML export unavailable.");
    return ok;
  },

  async exportNoteAsPdf(file) {
    const ctx = await this._getNoteExportContext(file);
    if (!ctx) return false;
    const cleanMd = this._stripAtelierBlocksForVisualExport(
      this._getCleanMarkdown(ctx.raw, { stripFrontmatter: true, convertHumanFields: true })
    );
    const html = this._buildExportHtml(cleanMd, {
      theme: ctx.isLight ? "light" : "dark",
      title: ctx.title,
      date: ctx.date,
      author: ctx.author,
      accentHex: ctx.tokens.accent,
    });

    if (typeof document === "undefined" || !document.body) return false;

    try {
      const iframe = document.createElement("iframe");
      iframe.className = "at-print-export-frame";
      iframe.setAttribute("aria-hidden", "true");
      iframe.style.position = "fixed";
      iframe.style.right = "0";
      iframe.style.bottom = "0";
      iframe.style.width = "0";
      iframe.style.height = "0";
      iframe.style.border = "0";
      iframe.style.opacity = "0";
      iframe.style.pointerEvents = "none";

      let printed = false;
      const cleanup = () => {
        if (iframe.isConnected) iframe.remove();
      };
      const triggerPrint = () => {
        if (printed || this._unloaded) return;
        printed = true;
        try {
          const win = iframe.contentWindow;
          if (!win || typeof win.print !== "function") throw new Error("Print unavailable");
          win.addEventListener?.("afterprint", cleanup, { once: true });
          win.focus();
          win.print();
          setTimeout(cleanup, 60000);
        } catch (_) {
          cleanup();
          const filename = this._sanitizeExportFilename(ctx.title, "", "html");
          this._triggerBrowserDownload(html, filename, "text/html;charset=utf-8");
          new Notice(`Saved print-ready ${filename} (open in browser to Save PDF).`);
        }
      };

      iframe.addEventListener("load", () => setTimeout(triggerPrint, 60), { once: true });
      iframe.srcdoc = html;
      document.body.appendChild(iframe);
      setTimeout(triggerPrint, 380);
      return true;
    } catch (_) {
      const filename = this._sanitizeExportFilename(ctx.title, "", "html");
      this._triggerBrowserDownload(html, filename, "text/html;charset=utf-8");
      new Notice(`Saved print-ready ${filename} (open in browser to Save PDF).`);
      return true;
    }
  },

  _canvasRoundRect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
    ctx.lineTo(x + rad, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
    ctx.lineTo(x, y + rad);
    ctx.quadraticCurveTo(x, y, x + rad, y);
    ctx.closePath();
  },

  async exportNoteAsPng(file) {
    const ctxData = await this._getNoteExportContext(file);
    if (!ctxData) return false;
    if (typeof document === "undefined") return false;

    const cleanMd = this._stripAtelierBlocksForVisualExport(
      this._getCleanMarkdown(ctxData.raw, { stripFrontmatter: true, convertHumanFields: true })
    );

    const stripInlineMd = (s) =>
      String(s || "")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
        .replace(/\[\[([^\]]+)\]\]/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/__([^_]+)__/g, "$1")
        .replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1$2")
        .replace(/~~([^~]+)~~/g, "$1")
        .trim();

    // Parse clean Markdown into structured editorial blocks
    const blocks = [];
    const lines = cleanMd.split("\n");
    let i = 0;
    let skipLeadingH1 = true;
    while (i < lines.length) {
      const ln = lines[i];
      const trimmed = ln.trim();
      if (!trimmed) {
        i++;
        continue;
      }
      const fenceM = trimmed.match(/^(`{3,}|~{3,})/);
      if (fenceM) {
        const ch = fenceM[1][0];
        const len = fenceM[1].length;
        const codeLines = [];
        i++;
        while (i < lines.length) {
          const endM = lines[i].trim().match(/^(`{3,}|~{3,})$/);
          if (endM && endM[1][0] === ch && endM[1].length >= len) {
            i++;
            break;
          }
          codeLines.push(lines[i]);
          i++;
        }
        if (codeLines.length > 0) blocks.push({ type: "code", lines: codeLines.slice(0, 28) });
        continue;
      }
      if (/^(?:---+|\*\*\*+|___+)$/.test(trimmed)) {
        blocks.push({ type: "hr" });
        i++;
        continue;
      }
      const hM = trimmed.match(/^(#{1,6})\s+(.+)$/);
      if (hM) {
        const lvl = Math.min(3, hM[1].length);
        const hText = stripInlineMd(hM[2]);
        // Avoid duplicating note title if first H1 matches title
        if (skipLeadingH1 && lvl === 1 && hText.toLowerCase() === ctxData.title.toLowerCase()) {
          skipLeadingH1 = false;
          i++;
          continue;
        }
        skipLeadingH1 = false;
        blocks.push({ type: `h${lvl}`, text: hText });
        i++;
        continue;
      }
      skipLeadingH1 = false;
      if (/^>\s?/.test(trimmed)) {
        const q = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          const ql = stripInlineMd(lines[i].replace(/^\s*>\s?/, ""));
          if (ql) q.push(ql);
          i++;
        }
        if (q.length > 0) blocks.push({ type: "quote", text: q.join(" ") });
        continue;
      }
      const taskM = trimmed.match(/^[-*+]\s+\[([ xX])\]\s+(.+)$/);
      if (taskM) {
        blocks.push({ type: "task", done: taskM[1].toLowerCase() === "x", text: stripInlineMd(taskM[2]) });
        i++;
        continue;
      }
      const ulM = trimmed.match(/^[-*+]\s+(.+)$/);
      if (ulM) {
        blocks.push({ type: "bullet", text: stripInlineMd(ulM[1]) });
        i++;
        continue;
      }
      const olM = trimmed.match(/^(\d+)\.\s+(.+)$/);
      if (olM) {
        blocks.push({ type: "ordered", num: olM[1], text: stripInlineMd(olM[2]) });
        i++;
        continue;
      }
      const para = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(?:#{1,6}\s|>\s?|[-*+]\s+|\d+\.\s+|```|~~~|---+|\*\*\*+|___+)/.test(lines[i].trim())
      ) {
        para.push(stripInlineMd(lines[i].trim()));
        i++;
      }
      if (para.length > 0) blocks.push({ type: "p", text: para.join(" ") });
    }

    const scale = 2;
    const W = 840;
    const outerPad = 42;
    const cardPadX = 48;
    const cardPadTop = 44;
    const cardPadBot = 36;
    const cardX = outerPad;
    const cardW = W - outerPad * 2;
    const textX = cardX + cardPadX;
    const maxTextW = cardW - cardPadX * 2;
    const maxCanvasLogicalH = 3400;

    const serifFont = '"New York", "Iowan Old Style", Georgia, serif';
    const sansFont = '-apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif';
    const monoFont = 'ui-monospace, "SF Mono", Menlo, monospace';

    const isLight = ctxData.isLight;
    const accent = ctxData.tokens.accent || (isLight ? "#b8622c" : "#d9844e");
    const palette = isLight
      ? {
          outerBg: "#efe9df",
          cardBg: "#fdfbf7",
          cardBorder: "rgba(34, 28, 22, 0.11)",
          ink: "#1c1917",
          inkBody: "#2c2824",
          muted: "rgba(28, 25, 23, 0.56)",
          rule: "rgba(34, 28, 22, 0.10)",
          codeBg: "#f4efe6",
          quoteBg: "rgba(184, 98, 44, 0.06)",
          checkInk: "#ffffff",
        }
      : {
          outerBg: "#0b0a09",
          cardBg: "#151311",
          cardBorder: "rgba(244, 238, 228, 0.10)",
          ink: "#f6f1e9",
          inkBody: "rgba(244, 238, 228, 0.86)",
          muted: "rgba(244, 238, 228, 0.50)",
          rule: "rgba(244, 238, 228, 0.09)",
          codeBg: "rgba(244, 238, 228, 0.045)",
          quoteBg: "rgba(217, 132, 78, 0.07)",
          checkInk: "#12100e",
        };

    const measureCanvas = document.createElement("canvas");
    const mCtx = measureCanvas.getContext("2d");
    if (!mCtx) {
      new Notice("Canvas 2D export is unavailable in this environment.");
      return false;
    }

    const wrapText = (ctx, text, maxW) => {
      const words = String(text || "").split(/\s+/).filter(Boolean);
      if (words.length === 0) return [""];
      const out = [];
      let line = "";
      for (const word of words) {
        const cand = line ? `${line} ${word}` : word;
        if (ctx.measureText(cand).width <= maxW) {
          line = cand;
        } else {
          if (line) out.push(line);
          if (ctx.measureText(word).width <= maxW) {
            line = word;
          } else {
            // Hard-wrap long unbroken token
            let chunk = "";
            for (const ch of word) {
              if (ctx.measureText(chunk + ch).width > maxW && chunk) {
                out.push(chunk);
                chunk = ch;
              } else {
                chunk += ch;
              }
            }
            line = chunk;
          }
        }
      }
      if (line) out.push(line);
      return out;
    };

    // Pass 1: Layout & measure
    const folderLabel =
      ctxData.file.parent?.path && ctxData.file.parent.path !== "/"
        ? ctxData.file.parent.path
        : "Note";
    const metaKicker = [folderLabel, ctxData.date].filter(Boolean).join("  ·  ").toUpperCase();

    mCtx.font = `600 30px ${serifFont}`;
    const titleLines = wrapText(mCtx, ctxData.title, maxTextW).slice(0, 3);

    let y = outerPad + cardPadTop;
    y += 18; // kicker
    y += titleLines.length * 38 + 14; // title
    y += 22; // header rule + gap

    const measuredBlocks = [];
    let truncated = false;
    const footerReserve = 62 + cardPadBot + outerPad;

    for (const b of blocks) {
      let blockH = 0;
      let item = null;
      if (b.type === "h1" || b.type === "h2" || b.type === "h3") {
        const sz = b.type === "h1" ? 22 : b.type === "h2" ? 19 : 16.5;
        const lh = b.type === "h1" ? 30 : b.type === "h2" ? 27 : 24;
        mCtx.font = `600 ${sz}px ${serifFont}`;
        const wLines = wrapText(mCtx, b.text, maxTextW);
        const topGap = measuredBlocks.length === 0 ? 4 : 16;
        blockH = topGap + wLines.length * lh + 6;
        item = { ...b, lines: wLines, sz, lh, topGap };
      } else if (b.type === "p") {
        mCtx.font = `400 15px ${sansFont}`;
        const wLines = wrapText(mCtx, b.text, maxTextW);
        blockH = wLines.length * 24 + 12;
        item = { ...b, lines: wLines, lh: 24 };
      } else if (b.type === "task" || b.type === "bullet" || b.type === "ordered") {
        mCtx.font = `400 15px ${sansFont}`;
        const indent = 24;
        const wLines = wrapText(mCtx, b.text, maxTextW - indent);
        blockH = wLines.length * 24 + 8;
        item = { ...b, lines: wLines, indent, lh: 24 };
      } else if (b.type === "quote") {
        mCtx.font = `italic 15px ${serifFont}`;
        const wLines = wrapText(mCtx, b.text, maxTextW - 28);
        blockH = wLines.length * 24 + 22;
        item = { ...b, lines: wLines, lh: 24 };
      } else if (b.type === "code") {
        mCtx.font = `400 12.5px ${monoFont}`;
        const codeWrapped = [];
        for (const cl of b.lines) {
          const trimmedCl = cl.replace(/\t/g, "  ");
          if (!trimmedCl) codeWrapped.push("");
          else codeWrapped.push(...wrapText(mCtx, trimmedCl, maxTextW - 28));
        }
        const clipped = codeWrapped.slice(0, 26);
        blockH = clipped.length * 19 + 26;
        item = { ...b, lines: clipped, lh: 19 };
      } else if (b.type === "hr") {
        blockH = 24;
        item = b;
      }

      if (y + blockH + footerReserve > maxCanvasLogicalH) {
        truncated = true;
        break;
      }
      measuredBlocks.push(item);
      y += blockH;
    }

    if (measuredBlocks.length === 0) {
      y += 28;
    }
    if (truncated) y += 26;

    const totalLogicalH = Math.max(460, Math.min(maxCanvasLogicalH, Math.ceil(y + footerReserve)));
    const cardH = totalLogicalH - outerPad * 2;

    // Pass 2: Paint high-DPI 2x Canvas
    const canvas = document.createElement("canvas");
    canvas.width = W * scale;
    canvas.height = totalLogicalH * scale;
    const c = canvas.getContext("2d");
    if (!c) return false;
    c.scale(scale, scale);
    c.textBaseline = "top";

    // Outer editorial backdrop
    c.fillStyle = palette.outerBg;
    c.fillRect(0, 0, W, totalLogicalH);

    // Card surface + hairline border
    this._canvasRoundRect(c, cardX, outerPad, cardW, cardH, 18);
    c.fillStyle = palette.cardBg;
    c.fill();
    c.strokeStyle = palette.cardBorder;
    c.lineWidth = 1;
    c.stroke();

    // Top accent hairline clipped inside card
    c.save();
    this._canvasRoundRect(c, cardX, outerPad, cardW, cardH, 18);
    c.clip();
    c.fillStyle = accent;
    c.fillRect(cardX, outerPad, cardW, 3);
    c.restore();

    let curY = outerPad + cardPadTop;

    // Kicker
    c.font = `600 10.5px ${sansFont}`;
    c.fillStyle = palette.muted;
    c.fillText(metaKicker, textX, curY);
    curY += 20;

    // Title
    c.font = `600 30px ${serifFont}`;
    c.fillStyle = palette.ink;
    for (const tl of titleLines) {
      c.fillText(tl, textX, curY);
      curY += 38;
    }
    curY += 10;

    // Header divider
    c.strokeStyle = palette.rule;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(textX, curY);
    c.lineTo(textX + maxTextW, curY);
    c.stroke();
    curY += 22;

    // Body blocks
    for (const b of measuredBlocks) {
      if (b.type === "h1" || b.type === "h2" || b.type === "h3") {
        curY += b.topGap;
        c.font = `600 ${b.sz}px ${serifFont}`;
        c.fillStyle = palette.ink;
        for (const line of b.lines) {
          c.fillText(line, textX, curY);
          curY += b.lh;
        }
        curY += 6;
      } else if (b.type === "p") {
        c.font = `400 15px ${sansFont}`;
        c.fillStyle = palette.inkBody;
        for (const line of b.lines) {
          c.fillText(line, textX, curY);
          curY += b.lh;
        }
        curY += 12;
      } else if (b.type === "task") {
        const boxY = curY + 3;
        this._canvasRoundRect(c, textX, boxY, 14, 14, 4);
        if (b.done) {
          c.fillStyle = accent;
          c.fill();
          c.strokeStyle = palette.checkInk;
          c.lineWidth = 1.8;
          c.beginPath();
          c.moveTo(textX + 3.4, boxY + 7.2);
          c.lineTo(textX + 6.1, boxY + 10.1);
          c.lineTo(textX + 10.8, boxY + 4.4);
          c.stroke();
        } else {
          c.strokeStyle = accent;
          c.lineWidth = 1.4;
          c.stroke();
        }
        c.font = `400 15px ${sansFont}`;
        c.fillStyle = b.done ? palette.muted : palette.inkBody;
        for (const line of b.lines) {
          c.fillText(line, textX + b.indent, curY);
          if (b.done) {
            const tw = c.measureText(line).width;
            c.strokeStyle = palette.muted;
            c.lineWidth = 1;
            c.beginPath();
            c.moveTo(textX + b.indent, curY + 9);
            c.lineTo(textX + b.indent + tw, curY + 9);
            c.stroke();
          }
          curY += b.lh;
        }
        curY += 8;
      } else if (b.type === "bullet") {
        c.fillStyle = accent;
        c.beginPath();
        c.arc(textX + 6, curY + 9, 2.7, 0, Math.PI * 2);
        c.fill();
        c.font = `400 15px ${sansFont}`;
        c.fillStyle = palette.inkBody;
        for (const line of b.lines) {
          c.fillText(line, textX + b.indent, curY);
          curY += b.lh;
        }
        curY += 8;
      } else if (b.type === "ordered") {
        c.font = `600 13.5px ${sansFont}`;
        c.fillStyle = accent;
        c.fillText(`${b.num}.`, textX, curY + 1);
        c.font = `400 15px ${sansFont}`;
        c.fillStyle = palette.inkBody;
        for (const line of b.lines) {
          c.fillText(line, textX + b.indent, curY);
          curY += b.lh;
        }
        curY += 8;
      } else if (b.type === "quote") {
        const qH = b.lines.length * b.lh + 12;
        this._canvasRoundRect(c, textX, curY, maxTextW, qH, 8);
        c.fillStyle = palette.quoteBg;
        c.fill();
        c.fillStyle = accent;
        c.fillRect(textX, curY + 4, 3, qH - 8);
        c.font = `italic 15px ${serifFont}`;
        c.fillStyle = palette.muted;
        let qY = curY + 6;
        for (const line of b.lines) {
          c.fillText(line, textX + 16, qY);
          qY += b.lh;
        }
        curY += qH + 10;
      } else if (b.type === "code") {
        const cH = b.lines.length * b.lh + 18;
        this._canvasRoundRect(c, textX, curY, maxTextW, cH, 9);
        c.fillStyle = palette.codeBg;
        c.fill();
        c.strokeStyle = palette.rule;
        c.lineWidth = 1;
        c.stroke();
        c.font = `400 12.5px ${monoFont}`;
        c.fillStyle = palette.inkBody;
        let cY = curY + 9;
        for (const line of b.lines) {
          c.fillText(line, textX + 14, cY);
          cY += b.lh;
        }
        curY += cH + 10;
      } else if (b.type === "hr") {
        c.strokeStyle = palette.rule;
        c.lineWidth = 1;
        c.beginPath();
        c.moveTo(textX, curY + 11);
        c.lineTo(textX + maxTextW, curY + 11);
        c.stroke();
        curY += 24;
      }
    }

    if (truncated) {
      c.font = `italic 13px ${sansFont}`;
      c.fillStyle = palette.muted;
      c.fillText("… continued in full note", textX, curY + 2);
    }

    // Editorial footer
    const footY = outerPad + cardH - cardPadBot - 16;
    c.strokeStyle = palette.rule;
    c.lineWidth = 1;
    c.beginPath();
    c.moveTo(textX, footY - 14);
    c.lineTo(textX + maxTextW, footY - 14);
    c.stroke();

    c.font = `500 11px ${sansFont}`;
    c.fillStyle = palette.muted;
    c.fillText(ctxData.author ? `${ctxData.author} · ${ctxData.date}` : ctxData.date, textX, footY);
    const brandTxt = "The Atelier";
    const bw = c.measureText(brandTxt).width;
    c.fillStyle = accent;
    c.fillText(brandTxt, textX + maxTextW - bw, footY);

    const filename = this._sanitizeExportFilename(ctxData.title, "", "png");
    const blob = await new Promise((resolve) => {
      if (typeof canvas.toBlob === "function") {
        canvas.toBlob((b) => resolve(b), "image/png");
      } else {
        resolve(null);
      }
    });

    if (blob) {
      this._triggerBrowserDownload(blob, filename, "image/png");
      new Notice(`Exported ${filename} ✓`);
      return true;
    }

    // Fallback dataURL download
    try {
      const dataUrl = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      new Notice(`Exported ${filename} ✓`);
      return true;
    } catch (_) {
      new Notice("Could not export PNG image.");
      return false;
    }
  },

  async exportQuoteCardPng(quoteText, title = "Untitled", author = "", bookSlug = "") {
    const cleanQuote = EPUB_CORE.cleanQuoteDisplayText(quoteText || "");
    if (!cleanQuote) return "";
    try {
      const W = 1080;
      const H = 1350;
      const canvas = document.createElement("canvas");
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext("2d");

      const grad = ctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, "#15151a");
      grad.addColorStop(1, "#0b0b0e");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = "rgba(244, 238, 228, 0.14)";
      ctx.lineWidth = 2;
      ctx.strokeRect(56, 56, W - 112, H - 112);

      ctx.fillStyle = "#d9844e";
      ctx.fillRect(112, 148, 72, 4);

      const fontSize = cleanQuote.length > 220 ? 38 : cleanQuote.length > 130 ? 44 : 52;
      const lineHeight = Math.round(fontSize * 1.48);
      ctx.font = `400 ${fontSize}px Georgia, "Cambria", "Constantia", "Times New Roman", serif`;
      ctx.fillStyle = "#f4f0e8";

      const maxW = W - 224;
      const words = `“${cleanQuote}”`.split(" ");
      const lines = [];
      let cur = "";
      for (const w of words) {
        const cand = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(cand).width > maxW && cur) {
          lines.push(cur);
          cur = w;
        } else {
          cur = cand;
        }
      }
      if (cur) lines.push(cur);

      const shownLines = lines.slice(0, 12);
      const totalH = shownLines.length * lineHeight;
      let y = Math.max(280, Math.round((H - totalH) / 2) - 40);
      for (const ln of shownLines) {
        ctx.fillText(ln, 112, y);
        y += lineHeight;
      }

      ctx.strokeStyle = "rgba(244, 238, 228, 0.12)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(112, H - 228);
      ctx.lineTo(W - 112, H - 228);
      ctx.stroke();

      ctx.font = `600 28px -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", sans-serif`;
      ctx.fillStyle = "#f4f0e8";
      ctx.fillText(String(title || "Untitled").slice(0, 56), 112, H - 172);

      ctx.font = `500 22px -apple-system, BlinkMacSystemFont, "Segoe UI", "Inter", sans-serif`;
      ctx.fillStyle = "#d9844e";
      ctx.fillText((author ? `${author} · ` : "") + "THE ATELIER", 112, H - 130);

      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("Canvas export failed");
      const buf = await blob.arrayBuffer();
      const folder = "3-resources/Media/Quotes";
      await this.app.vault.adapter.mkdir(folder).catch(() => {});
      const safeSlug = String(bookSlug || title).toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 32) || "quote";
      const outPath = `${folder}/${safeSlug}-${Date.now().toString(36)}.png`;
      await this.app.vault.adapter.writeBinary(outPath, buf);
      try {
        if (navigator.clipboard && window.ClipboardItem) {
          await navigator.clipboard.write([new window.ClipboardItem({ "image/png": blob })]);
        }
      } catch (_) {}
      new Notice(`Quote card saved → ${outPath}`);
      return outPath;
    } catch (e) {
      new Notice(`Quote card failed: ${e.message}`);
      return "";
    }
  },

  // ==========================================================================
  // 4. ATELIER FENCED MICRO-BLOCK PROCESSOR & DAILY BRIEF / REFLECT BLOCKS
  // ==========================================================================

  renderDailyScaffoldBar(containerEl, file, raw = "", inferredMode = "", hasAtelierBlock = false, hasLegacy = false) {
    if (!containerEl) return;
    const clearAll = () => {
      for (const el of Array.from(containerEl.querySelectorAll(".at-daily-scaffold-bar"))) el.remove();
    };
    const isIsoDaily = Boolean(
      file &&
        file.extension === "md" &&
        inferredMode === "daily" &&
        /^\d{4}-\d{2}-\d{2}$/.test(String(file.basename || "")) &&
        !hasAtelierBlock &&
        !hasLegacy
    );
    if (!isIsoDaily) {
      clearAll();
      return;
    }

    const panes = [];
    const srcSizer = containerEl.querySelector?.(".markdown-source-view .cm-sizer");
    if (srcSizer) panes.push(srcSizer);
    const prevSizer = containerEl.querySelector?.(".markdown-preview-view .markdown-preview-sizer");
    if (prevSizer) panes.push(prevSizer);
    if (panes.length === 0) return;

    const preset = this.getActivePaletteTokens();
    const dateStr = file.basename;
    const meta = typeof CORE.computeDailyDateMeta === "function" ? CORE.computeDailyDateMeta(dateStr) : null;
    const isStub = typeof CORE.isBareDailyNoteStub === "function" ? CORE.isBareDailyNoteStub(raw) : false;
    const sig = `daily-scaffold:${file.path}:${isStub ? 1 : 0}`;

    for (const sizer of panes) {
      const existing = sizer.querySelector?.(":scope > .at-daily-scaffold-bar");
      if (existing && existing.dataset.dailyScaffoldSig === sig) continue;
      if (existing) existing.remove();

      const bar = document.createElement("div");
      bar.className = "at-daily-scaffold-bar";
      bar.dataset.dailyScaffoldSig = sig;
      bar.style.setProperty("--at-accent", preset.accent);
      bar.style.setProperty("--at-accent-soft", preset.soft);

      const lead = document.createElement("div");
      lead.className = "at-dsb-lead";
      const ico = document.createElement("span");
      ico.className = "at-dsb-ico";
      if (typeof mountAtIcon === "function") mountAtIcon(ico, "calendar", { size: 13, accent: true });
      lead.appendChild(ico);
      const lbl = document.createElement("span");
      lbl.className = "at-dsb-title";
      lbl.textContent = meta?.valid ? meta.heading : dateStr;
      lead.appendChild(lbl);
      if (meta?.valid) {
        const metaSpan = document.createElement("span");
        metaSpan.className = "at-dsb-meta";
        metaSpan.textContent = `${meta.weekKey} · Day ${meta.dayOfYear}`;
        lead.appendChild(metaSpan);
      }
      bar.appendChild(lead);

      const acts = document.createElement("div");
      acts.className = "at-dsb-acts";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "at-dsb-btn is-accent";
      if (typeof setAtButtonContent === "function") {
        setAtButtonContent(btn, "sun-horizon", "Add Daily Brief", { size: 11.5, accent: true });
      } else {
        btn.textContent = "+ Add Daily Brief";
      }
      btn.addEventListener("click", async () => {
        btn.disabled = true;
        try {
          const cur = await this.app.vault.read(file);
          const vp = CORE.getVaultPaths(this.app, this.settings);
          const intention = this.settings.dailyIntentionDate === dateStr ? this.settings.dailyIntention : "";
          let nextMd = cur;
          if (typeof CORE.hydrateBareDailyNote === "function" && CORE.isBareDailyNoteStub(cur)) {
            const res = CORE.hydrateBareDailyNote(cur, dateStr, { vp, intention });
            nextMd = res.markdown;
          } else if (!/```atelier\b/i.test(cur)) {
            const block = `\n\`\`\`atelier\ndaily\n\`\`\`\n`;
            const h1M = cur.match(/^#\s+.+$/m);
            if (h1M && h1M.index !== undefined) {
              const pos = h1M.index + h1M[0].length;
              nextMd = `${cur.slice(0, pos)}\n${block}${cur.slice(pos)}`;
            } else {
              const fmEnd = cur.match(/^---[\s\S]*?---\s*/);
              if (fmEnd) {
                const pos = fmEnd[0].length;
                nextMd = `${cur.slice(0, pos)}${block}\n${cur.slice(pos)}`;
              } else {
                nextMd = `${block.trimStart()}\n${cur}`;
              }
            }
          }
          if (nextMd !== cur) {
            this.recordSelfWrite(file.path);
            await this.app.vault.modify(file, nextMd);
            await this.dispatchMutation({ paths: [file.path] });
            this.syncAllMarkdownLeaves(file.path);
            new Notice("Added Atelier Daily Brief ✓");
          }
        } finally {
          if (btn.isConnected) btn.disabled = false;
        }
      });
      acts.appendChild(btn);
      bar.appendChild(acts);

      const propsBar = sizer.querySelector?.(":scope > .at-note-properties-bar");
      const legacyMeta = sizer.querySelector?.(":scope > .metadata-container");
      if (propsBar && propsBar.nextSibling) sizer.insertBefore(bar, propsBar.nextSibling);
      else if (propsBar) sizer.appendChild(bar);
      else if (legacyMeta && legacyMeta.nextSibling) sizer.insertBefore(bar, legacyMeta.nextSibling);
      else sizer.prepend(bar);
    }
  },

  _getDailyLensState(notePath = "") {
    if (!this._dailyLensState) this._dailyLensState = new Map();
    return (
      this._dailyLensState.get(notePath) || {
        lens: "",
        collapsed: false,
        agendaExpanded: false,
        promptOffset: 0,
        echoOffset: 0,
      }
    );
  },

  _setDailyLensState(notePath = "", patch = {}) {
    if (!this._dailyLensState) this._dailyLensState = new Map();
    const cur = this._getDailyLensState(notePath);
    this._dailyLensState.set(notePath, Object.assign({}, cur, patch));
  },

  async _updateDailyFrontmatterFields(file, updates = {}) {
    if (!file) return;
    this.recordSelfWrite(file.path);
    const prevPatch = this._fmOverrides?.get?.(file.path)?.patch || {};
    this._fmOverrides?.set?.(file.path, { patch: Object.assign({}, prevPatch, updates), at: Date.now() });
    if (this.app.fileManager?.processFrontMatter) {
      await this.app.fileManager.processFrontMatter(file, (f) => {
        for (const [k, v] of Object.entries(updates)) {
          if (v === "" || v === null || v === undefined || v === 0) delete f[k];
          else f[k] = v;
        }
      });
    } else {
      await this.app.vault.process(file, (content) => {
        const m = content.match(/^---\n([\s\S]*?)\n---/);
        if (!m) return content;
        let fmLines = m[1].split("\n");
        for (const [k, v] of Object.entries(updates)) {
          const re = new RegExp(`^${k}\\s*:`, "i");
          fmLines = fmLines.filter((l) => !re.test(l));
          if (v !== "" && v !== null && v !== undefined && v !== 0) {
            fmLines.push(`${k}: ${typeof v === "number" ? v : JSON.stringify(String(v))}`);
          }
        }
        return `---\n${fmLines.join("\n")}\n---${content.slice(m[0].length)}`;
      });
    }
  },

  _collectDailyTouchedNotes(dateStr, excludePath = "") {
    const out = [];
    try {
      const files = this.app.vault.getFiles?.() || [];
      const localDateFromMs = (ms) => {
        if (!Number.isFinite(ms) || ms <= 0) return "";
        if (window.moment) return window.moment(ms).format("YYYY-MM-DD");
        const d = new Date(ms);
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      };
      const classifyKind = (p, ext) => {
        if (ext === "canvas") return "Canvas";
        const pl = p.toLowerCase();
        if (pl.includes("/scripts/") || pl.startsWith("1-projects/content/")) return "Content";
        if (pl.startsWith("1-projects/")) return "Project";
        if (pl.startsWith("3-resources/books/")) return "Book";
        if (pl.startsWith("0-planning/0-goals/")) return "Goal";
        if (pl.startsWith("2-areas/")) return "Area";
        if (pl.startsWith("5 - reference")) return "Reference";
        return "Note";
      };

      for (const f of files) {
        if (!f || !f.path || f.path === excludePath) continue;
        const ext = String(f.extension || "").toLowerCase();
        if (ext !== "md" && ext !== "canvas") continue;
        const p = f.path;
        if (
          p.startsWith("4-archives/") ||
          p.startsWith("Templates/") ||
          p.startsWith("assets/") ||
          p.startsWith("0-planning/1-daily/") ||
          p.startsWith("0-planning/Tasks/") ||
          p.startsWith("0-planning/Memos/") ||
          p === "0-planning/Habits.md" ||
          p.startsWith("3-resources/Integrations/")
        ) {
          continue;
        }
        const fm = ext === "md" ? this.app.metadataCache?.getFileCache?.(f)?.frontmatter || {} : {};
        const fmMod = String(fm.modified || fm.updated || "").slice(0, 10);
        const fmCre = String(fm.created || "").replace(/[\[\]'"]/g, "").slice(0, 10);
        const statM = localDateFromMs(f.stat?.mtime || 0);
        const statC = localDateFromMs(f.stat?.ctime || 0);
        const createdMatch = fmCre === dateStr || statC === dateStr;
        const modifiedMatch = fmMod === dateStr || statM === dateStr;
        if (!createdMatch && !modifiedMatch) continue;
        out.push({
          title: ext === "canvas" ? `${f.basename}.canvas` : f.basename,
          linkName: ext === "canvas" ? `${f.basename}.canvas` : f.basename,
          path: p,
          kind: classifyKind(p, ext),
          action: createdMatch ? "Created" : "Edited",
          mtime: f.stat?.mtime || 0,
        });
      }
      out.sort((a, b) => (b.mtime || 0) - (a.mtime || 0));
    } catch (_) {}
    return out.slice(0, 12);
  },

  async _collectDailyEchoes(dateStr) {
    const pastDailyEntries = [];
    const bookQuotes = [];
    try {
      const vp = CORE.getVaultPaths(this.app, this.settings);
      const dailyPrefix = `${vp.dailyDir}/`;
      const mdFiles = this.app.vault.getMarkdownFiles?.() || [];
      const dailyCandidates = mdFiles
        .filter((f) => f?.path?.startsWith(dailyPrefix) && /^\d{4}-\d{2}-\d{2}$/.test(f.basename || "") && f.basename !== dateStr)
        .sort((a, b) => {
          const mmdd = dateStr.slice(5);
          const aAnn = a.basename.slice(5) === mmdd ? 0 : 1;
          const bAnn = b.basename.slice(5) === mmdd ? 0 : 1;
          if (aAnn !== bAnn) return aAnn - bAnn;
          return b.basename.localeCompare(a.basename);
        })
        .slice(0, 18);

      for (const df of dailyCandidates) {
        const raw = await this.app.vault.cachedRead(df).catch(() => "");
        const snip = typeof CORE.extractDailyReflectionSnippet === "function" ? CORE.extractDailyReflectionSnippet(raw) : null;
        if (snip && snip.text) {
          pastDailyEntries.push({
            date: df.basename,
            path: df.path,
            text: snip.text,
            prompt: snip.prompt || "",
          });
        }
        if (pastDailyEntries.length >= 8) break;
      }

      // Also pull book quotes if cached on an open Studio view (zero extra disk scan!)
      const studioData = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view?._cachedData;
      if (Array.isArray(studioData?.bookQuotes) && studioData.bookQuotes.length > 0) {
        for (const q of studioData.bookQuotes.slice(0, 12)) {
          bookQuotes.push(q);
        }
      }
    } catch (_) {}
    return { pastDailyEntries, bookQuotes };
  },

  async collectDailyBriefSources(dateStr, file, noteRaw = "", fm = {}) {
    const cleanDate = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || "").trim())
      ? String(dateStr).trim()
      : window.moment
      ? window.moment().format("YYYY-MM-DD")
      : new Date().toISOString().slice(0, 10);
    const now = window.moment ? window.moment() : null;
    const todayStr = now ? now.format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const nowMin = now ? now.hour() * 60 + now.minute() : new Date().getHours() * 60 + new Date().getMinutes();
    const vp = CORE.getVaultPaths(this.app, this.settings);
    const nativeTasksDir = String(this.settings?.nativeTasksPath || "0-planning/Tasks").replace(/^\/+|\/+$/g, "");
    const habitsPath = String(this.settings?.nativeHabitsPath || "0-planning/Habits.md").replace(/^\/+/, "") || "0-planning/Habits.md";
    const memosDir = String(this.settings?.nativeMemosPath || "0-planning/Memos").replace(/^\/+|\/+$/g, "");

    const vaultTasks = [];
    const events = [];
    let habits = [];
    let memos = [];
    const dailyDates = new Set();

    try {
      const mdFiles = this.app.vault.getMarkdownFiles?.() || [];
      const dailyPrefix = `${vp.dailyDir}/`;

      for (const mf of mdFiles) {
        if (!mf?.path) continue;
        if (mf.path.startsWith(dailyPrefix) && /^\d{4}-\d{2}-\d{2}$/.test(mf.basename || "")) {
          dailyDates.add(mf.basename);
        }
      }

      // 1. Native task lists (`0-planning/Tasks/*.md`) — top-level tasks only
      const taskFiles = mdFiles.filter(
        (mf) => mf?.path && mf.path.startsWith(`${nativeTasksDir}/`) && mf.path !== file?.path
      );
      for (const tf of taskFiles) {
        const raw = await this.app.vault.cachedRead(tf).catch(() => "");
        const lines = String(raw || "").split(/\r?\n/);
        for (let i = 0; i < lines.length; i++) {
          const ln = lines[i];
          const isOpen = /^[-*]\s*\[ \]\s+/.test(ln);
          const isDone = !isOpen && /^[-*]\s*\[[xX]\]\s+/.test(ln);
          if (!isOpen && !isDone) continue;
          const compM = isDone ? ln.match(/\[completion::\s*(\d{4}-\d{2}-\d{2})\]/i) || ln.match(/✅\s*(\d{4}-\d{2}-\d{2})/) : null;
          const completion = compM ? compM[1] : "";
          if (isDone && completion !== cleanDate && !ln.includes(cleanDate)) continue;
          const parsed = CORE.parseTaskLine(ln, { path: tf.path, file: tf, line: i, basename: tf.basename || "" }, todayStr);
          if (!parsed || !parsed.text) continue;
          if (!parsed.listName) parsed.listName = tf.basename || "";
          vaultTasks.push({
            ...parsed,
            done: isDone,
            completion,
            rawLine: ln,
          });
        }
      }

      // 2. Synced calendar events + cached ICS feeds for `cleanDate`
      const seenEvKeys = new Set();
      const pushUniqueBriefEvents = (list) => {
        for (const ev of list || []) {
          const k = `${ev.time || ""}|${ev.cleanTitle || ev.title || ""}`.toLowerCase();
          if (seenEvKeys.has(k)) continue;
          seenEvKeys.add(k);
          events.push(ev);
        }
      };
      for (const ep of [
        "3-resources/Integrations/Synced/Calendar-Events.md",
        "3-resources/Integrations/Synced/Nextcloud-Events.md",
      ]) {
        const ef = this.app.vault.getAbstractFileByPath(ep);
        if (!ef) continue;
        const raw = await this.app.vault.cachedRead(ef).catch(() => "");
        const byDate = typeof CORE.parseEventsMarkdown === "function" ? CORE.parseEventsMarkdown(raw, ep) : {};
        pushUniqueBriefEvents(byDate[cleanDate]);
      }
      const feedBriefByDate = {};
      if (typeof CORE.mergeCalendarFeedEvents === "function") {
        const merged = CORE.mergeCalendarFeedEvents(
          feedBriefByDate,
          this.settings?.calendarFeedCache,
          this.settings?.calendarFeeds
        );
        pushUniqueBriefEvents((merged || feedBriefByDate)[cleanDate]);
      } else if (typeof this.mergeCachedCalendarFeedEventsIntoMap === "function") {
        this.mergeCachedCalendarFeedEventsIntoMap(feedBriefByDate);
        pushUniqueBriefEvents(feedBriefByDate[cleanDate]);
      }

      // 3. Habits (`0-planning/Habits.md`)
      if (this.settings?.showHabits !== false && typeof CORE.parseHabitsMarkdown === "function") {
        const hf = this.app.vault.getAbstractFileByPath(habitsPath);
        if (hf) {
          const hRaw = await this.app.vault.cachedRead(hf).catch(() => "");
          habits = CORE.parseHabitsMarkdown(hRaw, cleanDate);
        }
      }

      // 4. Native Memos for `YYYY-MM`
      const monthKey = cleanDate.slice(0, 7);
      const memoPath = `${memosDir}/${monthKey}.md`;
      const mf = this.app.vault.getAbstractFileByPath(memoPath);
      if (mf && typeof CORE.parseNativeMemosMarkdown === "function") {
        const mRaw = await this.app.vault.cachedRead(mf).catch(() => "");
        memos = CORE.parseNativeMemosMarkdown(mRaw, memoPath);
      }
    } catch (_) {}

    const touchedNotes = this._collectDailyTouchedNotes(cleanDate, file?.path || "");
    const fmIntention = String(fm?.intention || "").trim();
    const settingsIntention = this.settings?.dailyIntentionDate === cleanDate ? String(this.settings?.dailyIntention || "").trim() : "";
    const energyNum = Number(fm?.energy || 0);

    return {
      dateStr: cleanDate,
      todayStr,
      nowMin,
      vp,
      habitsPath,
      memosDir,
      notePath: file?.path || "",
      noteRaw,
      vaultTasks,
      events,
      habits,
      memos,
      touchedNotes,
      dailyDates,
      intention: fmIntention || settingsIntention,
      energy: Number.isFinite(energyNum) ? energyNum : 0,
      weekStartsOn: this.settings?.weekStartsOn || "sunday",
      projectMeta: this.settings?.projectMeta || {},
    };
  },

  async renderDailyBriefBlock(box, file, raw, fm, source, el, ctx) {
    const rawDate = /^\d{4}-\d{2}-\d{2}$/.test(String(file?.basename || ""))
      ? file.basename
      : /^\d{4}-\d{2}-\d{2}$/.test(String(fm?.date || "").slice(0, 10))
      ? String(fm.date).slice(0, 10)
      : window.moment
      ? window.moment().format("YYYY-MM-DD")
      : new Date().toISOString().slice(0, 10);

    const sources = await this.collectDailyBriefSources(rawDate, file, raw, fm);
    const model =
      typeof CORE.buildDailyBriefModel === "function"
        ? CORE.buildDailyBriefModel(sources.dateStr, sources)
        : null;
    if (!model) return;

    const { meta, vp } = { meta: model.meta, vp: sources.vp };
    const tf = this.settings?.timeFormat || "12h";
    const formatTimeShort = (hhmm) => {
      if (!hhmm) return "";
      if (typeof CORE.formatTimeDisplay === "function") return CORE.formatTimeDisplay(hhmm, tf);
      const m = String(hhmm).match(/^(\d{1,2}):(\d{2})/);
      if (!m) return hhmm;
      if (tf === "24h") return `${String(Number(m[1])).padStart(2, "0")}:${m[2]}`;
      const h = Number(m[1]);
      const suf = h >= 12 ? "PM" : "AM";
      const h12 = h % 12 || 12;
      return m[2] === "00" ? `${h12} ${suf}` : `${h12}:${m[2]} ${suf}`;
    };

    const getStudioView = () => this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view || { app: this.app, plugin: this };
    const openNote = async (path) => {
      const target = this.app.vault.getAbstractFileByPath(path);
      if (target) await this.app.workspace.getLeaf(false).openFile(target);
    };
    const rerenderSelf = () => this.renderAtelierNoteBlock(source, el, ctx);
    const applyBtnIcon = (btn, iconName, label, opts = {}) => {
      if (typeof setAtButtonContent === "function") {
        setAtButtonContent(btn, iconName, label, { size: opts.size || 12, ...opts });
      } else {
        btn.setText(opts.fallback || label);
      }
      return btn;
    };

    // 1. TOP ROW: 7-Day Interactive Week Strip + Quiet Utility Links
    const topBar = box.createDiv({ cls: "at-db-top" });
    if (model.weekStrip?.days?.length === 7) {
      const strip = topBar.createDiv({ cls: "at-db-week-strip", attr: { role: "navigation", "aria-label": "Week days" } });
      const prevW = strip.createEl("button", {
        cls: "at-db-wk-arrow",
        attr: { type: "button", title: "Previous week", "aria-label": "Previous week" },
      });
      if (typeof mountAtIcon === "function") mountAtIcon(prevW, "chevron-left", { size: 12 });
      else prevW.setText("‹");
      prevW.addEventListener("click", async () => {
        const { file: tf } = await this.ensureDailyNote(model.weekStrip.prevWeekDate, { vp, hydrateIfStub: true });
        if (tf) await openNote(tf.path);
      });

      for (const d of model.weekStrip.days) {
        const dayBtn = strip.createEl("button", {
          cls: `at-db-day${d.isSelected ? " is-selected" : ""}${d.isToday ? " is-today" : ""}${d.hasNote ? " has-note" : ""}`,
          attr: { type: "button", title: d.shortLabel, "aria-current": d.isSelected ? "date" : undefined },
        });
        dayBtn.createSpan({ cls: "at-db-day-let", text: d.dayLetter });
        dayBtn.createSpan({ cls: "at-db-day-num at-db-num", text: String(d.dayNum) });
        dayBtn.createSpan({ cls: "at-db-day-dot" });
        dayBtn.addEventListener("click", async () => {
          if (d.isSelected) return;
          const { file: tf } = await this.ensureDailyNote(d.dateStr, { vp, hydrateIfStub: true });
          if (tf) await openNote(tf.path);
        });
      }

      const nextW = strip.createEl("button", {
        cls: "at-db-wk-arrow",
        attr: { type: "button", title: "Next week", "aria-label": "Next week" },
      });
      if (typeof mountAtIcon === "function") mountAtIcon(nextW, "chevron-right", { size: 12 });
      else nextW.setText("›");
      nextW.addEventListener("click", async () => {
        const { file: tf } = await this.ensureDailyNote(model.weekStrip.nextWeekDate, { vp, hydrateIfStub: true });
        if (tf) await openNote(tf.path);
      });

      if (meta.valid) {
        const wDir = vp.mode === "para" ? "0-planning/2-weekly" : vp.dailyDir;
        const wPath = `${wDir}/${meta.weekKey}.md`;
        const wkBtn = strip.createEl("button", {
          cls: "at-db-wk-tag at-db-num",
          text: `W${String(meta.weekNum).padStart(2, "0")}`,
          attr: { type: "button", title: `Open ${meta.weekKey} weekly note` },
        });
        wkBtn.addEventListener("click", async () => {
          let wf = this.app.vault.getAbstractFileByPath(wPath);
          if (!wf && typeof CORE.buildPeriodicNoteMarkdown === "function") {
            await this.app.vault.adapter.mkdir(wDir).catch(() => {});
            this.recordSelfWrite(wPath);
            wf = await this.app.vault.create(
              wPath,
              CORE.buildPeriodicNoteMarkdown("weekly", meta.weekKey, {
                today: sources.todayStr,
                title: `Week ${String(meta.weekNum).padStart(2, "0")} · ${meta.year}`,
              })
            );
          }
          if (wf) await openNote(wf.path);
        });
      }

      if (!meta.isToday) {
        const todayB = strip.createEl("button", {
          cls: "at-db-wk-today",
          text: "Today",
          attr: { type: "button" },
        });
        todayB.addEventListener("click", async () => {
          const { file: tf } = await this.ensureDailyNote(sources.todayStr, { vp, hydrateIfStub: true });
          if (tf) await openNote(tf.path);
        });
      }
    }

    const util = topBar.createDiv({ cls: "at-db-util" });
    const calBtn = applyBtnIcon(
      util.createEl("button", {
        cls: "at-db-ghost-btn",
        attr: { type: "button", title: `Open ${meta.shortLabel || sources.dateStr} in Calendar` },
      }),
      "calendar",
      "Calendar",
      { size: 12, fallback: "Calendar" }
    );
    calBtn.addEventListener("click", async () => {
      const v = await this.activateStudioView("calendar", true);
      if (v) {
        v.selectedDate = sources.dateStr;
        v.calMode = "day";
        v.render({ preserveScroll: false });
      }
    });

    this.createCoverActionButton(util, file, fm, { cls: "at-db-ghost-btn", iconSize: 12 });

    if (this.settings?.showNoteActionBar !== false && typeof this.createNoteExportButton === "function") {
      this.createNoteExportButton(util, file, {
        cls: "at-db-ghost-btn",
        iconSize: 11.5,
        label: "Export",
        actionAttr: "daily-note-export-menu",
      });
    }

    const homeB = applyBtnIcon(
      util.createEl("button", { cls: "at-db-ghost-btn", attr: { type: "button", title: "Back to Atelier Studio" } }),
      "home",
      "Studio",
      { size: 12, fallback: "Studio" }
    );
    homeB.addEventListener("click", () => this.activateStudioView("overview", true, { soft: true }));

    // 2. INTENTION + ENERGY MICRO-CHECK-IN ROW (Stoic × Day One — zero empty callout boilerplate!)
    const intentRow = box.createDiv({ cls: "at-db-intent-row" });
    const intentInp = intentRow.createEl("input", {
      cls: "at-db-intent-inp",
      type: "text",
      placeholder: "Set today's intention…",
      attr: { "aria-label": "Daily intention" },
    });
    intentInp.value = model.intention || "";
    const saveIntention = async () => {
      const nextVal = intentInp.value.trim();
      if (nextVal === (model.intention || "")) return;
      await this._updateDailyFrontmatterFields(file, { intention: nextVal });
      if (nextVal && typeof CORE.insertIntentionIntoDailyMarkdown === "function" && raw.includes("[!INTENTION]")) {
        this.recordSelfWrite(file.path);
        await this.app.vault.process(file, (c) => CORE.insertIntentionIntoDailyMarkdown(c, nextVal));
      }
      if (meta.isToday) {
        this.settings.dailyIntention = nextVal;
        this.settings.dailyIntentionDate = sources.dateStr;
        await this.saveSettings?.().catch(() => {});
      }
      model.intention = nextVal;
      await this.dispatchMutation({ paths: [file.path] });
      new Notice(nextVal ? "Intention saved" : "Intention cleared");
    };
    intentInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        intentInp.blur();
      }
    });
    intentInp.addEventListener("blur", () => {
      saveIntention().catch(() => {});
    });

    const energyWrap = intentRow.createDiv({ cls: "at-db-energy", attr: { role: "group", "aria-label": "Energy level" } });
    energyWrap.createSpan({ cls: "at-db-energy-lbl", text: "Energy" });
    const energyLabels = ["", "Low", "Steady", "Clear", "Charged", "Peak"];
    for (let lv = 1; lv <= 5; lv++) {
      const dot = energyWrap.createEl("button", {
        cls: `at-db-energy-dot${lv <= model.energy ? " is-lit" : ""}`,
        attr: {
          type: "button",
          title: `Energy ${lv}/5 · ${energyLabels[lv]}`,
          "aria-label": `Energy ${lv} of 5 (${energyLabels[lv]})`,
          "aria-pressed": lv <= model.energy ? "true" : "false",
        },
      });
      dot.addEventListener("click", async () => {
        const nextEnergy = model.energy === lv ? 0 : lv;
        model.energy = nextEnergy;
        // Optimistic immediate UI update (<1ms) before async disk/studio sync
        const dots = Array.from(energyWrap.querySelectorAll(".at-db-energy-dot"));
        dots.forEach((dEl, idx) => {
          const lit = idx + 1 <= nextEnergy;
          dEl.classList.toggle("is-lit", lit);
          dEl.setAttribute("aria-pressed", lit ? "true" : "false");
        });
        this.playSound?.("click");
        await this._updateDailyFrontmatterFields(file, { energy: nextEnergy });
        this.dispatchMutation({ paths: [file.path] }).catch(() => {});
      });
    }

    // 3. SINGLE HORIZON LINE: Temporal Depth · Sleek 6px Day Arc · Compact Progress
    const horizon = box.createDiv({ cls: "at-db-horizon" });
    const hLeft = horizon.createDiv({ cls: "at-db-h-left at-db-num" });
    if (meta.valid) {
      hLeft.createSpan({ text: `Day ${meta.dayOfYear} · ${meta.daysLeftInYear}d left` });
    }
    if (model.streak >= 2) {
      hLeft.createSpan({ cls: "at-db-h-sep", text: "·" });
      const sEl = hLeft.createSpan({ cls: "at-db-h-streak" });
      if (typeof mountAtIcon === "function") mountAtIcon(sEl, "flame", { size: 10, accent: true });
      sEl.createSpan({ text: `${model.streak}d` });
    }
    if (meta.isToday && model.overdueCount > 0) {
      hLeft.createSpan({ cls: "at-db-h-sep", text: "·" });
      const ovB = hLeft.createEl("button", {
        cls: "at-db-h-overdue",
        text: `${model.overdueCount} overdue`,
        attr: { type: "button" },
      });
      ovB.addEventListener("click", async () => {
        const v = await this.activateStudioView("calendar", true);
        if (v) {
          v.calMode = "tasks";
          v.taskSmartView = "overdue";
          v.render({ preserveScroll: false });
        }
      });
    }

    // Sleek embedded Day Arc bar (hover segments for block time/title — no duplicate chip wall!)
    const expCore = typeof AtelierHomePlugin !== "undefined" ? AtelierHomePlugin.experienceCore : null;
    const arc =
      model.timelineBlocks.length > 0 && expCore && typeof expCore.buildDayArc === "function"
        ? expCore.buildDayArc(model.timelineBlocks, meta.isToday ? sources.nowMin : 9 * 60)
        : null;
    const arcTrack = horizon.createDiv({
      cls: `at-db-arc-line${arc ? "" : " is-empty"}`,
      attr: { title: arc ? `${model.timelineBlocks.length} scheduled block${model.timelineBlocks.length === 1 ? "" : "s"}` : "Open schedule" },
    });
    if (arc && arc.segments.length > 0) {
      if (meta.isToday) {
        const past = arcTrack.createDiv({ cls: "at-db-arc-past" });
        past.style.width = `${arc.nowPct}%`;
      }
      for (const seg of arc.segments) {
        const segEl = arcTrack.createDiv({
          cls: `at-db-arc-seg${seg.done ? " is-done" : ""}${meta.isToday && seg.state === "now" ? " is-now" : ""}`,
          attr: {
            title: `${formatTimeShort(seg.startTime)}${seg.endTime ? `–${formatTimeShort(seg.endTime)}` : ""} · ${seg.title}`,
          },
        });
        segEl.style.left = `${seg.leftPct}%`;
        segEl.style.width = `${Math.max(2.2, seg.widthPct)}%`;
        segEl.style.setProperty("--seg-color", seg.color || "#d9844e");
      }
      if (meta.isToday) {
        const needle = arcTrack.createDiv({ cls: "at-db-arc-now" });
        needle.style.left = `${arc.nowPct}%`;
      }
    }

    const hRight = horizon.createDiv({ cls: "at-db-h-right at-db-num" });
    if (model.totalTasks > 0) {
      mountSvgMarkup(hRight, CORE.buildSvgRing(model.pct, { size: 18, strokeWidth: 2.5, hideLabel: true }));
      hRight.createSpan({ text: `${model.completedTasks}/${model.totalTasks}` });
    } else {
      hRight.createSpan({ cls: "at-db-h-clear", text: "Open day" });
    }

    // 4. SEGMENTED LENS BAR (Capacities-inspired — ONE clean borderless lens at a time!)
    const agendaCount = model.allOpenTasks.length + model.allDayEvents.length + model.timelineBlocks.filter((b) => b.kind === "event").length;
    const lenses = [
      { id: "agenda", label: "Agenda", count: agendaCount > 0 ? String(agendaCount) : "" },
      ...(model.habitsTotalCount > 0
        ? [{ id: "habits", label: "Habits", count: `${model.habitsDoneCount}/${model.habitsTotalCount}` }]
        : []),
      { id: "jots", label: "Jots", count: model.jots.length > 0 ? String(model.jots.length) : "" },
      ...(model.touchedNotes.length > 0
        ? [{ id: "touched", label: "Touched", count: String(model.touchedNotes.length) }]
        : []),
      ...(model.allDoneTasks.length > 0
        ? [{ id: "done", label: "Done", count: String(model.allDoneTasks.length) }]
        : []),
    ];

    const saved = this._getDailyLensState(file.path);
    const curHour = window.moment ? window.moment().hour() : new Date().getHours();
    const defaultLens =
      meta.isToday && curHour >= 19 && model.allDoneTasks.length > 0 && agendaCount === 0
        ? "done"
        : "agenda";
    const activeLens = lenses.some((l) => l.id === saved.lens) ? saved.lens : defaultLens;
    const isCollapsed = Boolean(saved.collapsed);

    const lensBar = box.createDiv({ cls: "at-db-lens-bar", attr: { role: "tablist", "aria-label": "Daily context" } });
    const tabsWrap = lensBar.createDiv({ cls: "at-db-lens-tabs" });
    for (const ln of lenses) {
      const isAct = !isCollapsed && activeLens === ln.id;
      const tb = tabsWrap.createEl("button", {
        cls: `at-db-lens-tab${isAct ? " is-active" : ""}`,
        attr: { type: "button", role: "tab", "aria-selected": isAct ? "true" : "false", "data-lens": ln.id },
      });
      tb.createSpan({ text: ln.label });
      if (ln.count) tb.createSpan({ cls: "at-db-lens-cnt at-db-num", text: ln.count });
      tb.addEventListener("click", () => {
        if (!isCollapsed && activeLens === ln.id) {
          this._setDailyLensState(file.path, { lens: ln.id, collapsed: true });
        } else {
          this._setDailyLensState(file.path, { lens: ln.id, collapsed: false });
        }
        rerenderSelf();
      });
    }

    const foldBtn = lensBar.createEl("button", {
      cls: "at-db-lens-fold",
      attr: { type: "button", title: isCollapsed ? "Expand panel" : "Collapse for pure writing" },
    });
    if (typeof mountAtIcon === "function") mountAtIcon(foldBtn, isCollapsed ? "chevron-down" : "chevron-up", { size: 12 });
    else foldBtn.setText(isCollapsed ? "▾" : "▴");
    foldBtn.addEventListener("click", () => {
      this._setDailyLensState(file.path, { lens: activeLens, collapsed: !isCollapsed });
      rerenderSelf();
    });

    // 5. ACTIVE LENS BODY (Borderless Swiss typography — zero stacked boxes!)
    if (!isCollapsed) {
      const body = box.createDiv({ cls: "at-db-lens-body", attr: { "data-active-lens": activeLens } });

      if (activeLens === "agenda") {
        const list = body.createDiv({ cls: "at-db-stream" });
        const AGENDA_DEFAULT_CAP = 6;
        const agendaExpanded = Boolean(saved.agendaExpanded);
        const timedEvents = model.timelineBlocks.filter((b) => b.kind === "event");
        const agendaItems = [
          ...model.allDayEvents.map((ev) => ({ kind: "allday", ev })),
          ...timedEvents.map((ev) => ({ kind: "event", ev })),
          ...model.allOpenTasks.map((t) => ({ kind: "task", t })),
        ];
        const visibleItems = agendaExpanded ? agendaItems : agendaItems.slice(0, AGENDA_DEFAULT_CAP);
        const hiddenCount = Math.max(0, agendaItems.length - visibleItems.length);

        for (const item of visibleItems) {
          if (item.kind === "allday") {
            const ev = item.ev;
            const row = list.createDiv({ cls: "at-db-row is-event" });
            row.createSpan({ cls: "at-db-row-time", text: "All day" });
            const dot = row.createSpan({ cls: "at-db-ev-dot" });
            dot.style.setProperty("--dot-color", ev.color || "#6c9bd2");
            row.createSpan({ cls: "at-db-row-title", text: ev.title });
            if (ev.calendar) row.createSpan({ cls: "at-db-row-tag", text: ev.calendar });
            continue;
          }
          if (item.kind === "event") {
            const ev = item.ev;
            const row = list.createDiv({ cls: "at-db-row is-event" });
            row.createSpan({ cls: "at-db-row-time at-db-num", text: formatTimeShort(ev.startTime) });
            const dot = row.createSpan({ cls: "at-db-ev-dot" });
            dot.style.setProperty("--dot-color", ev.color || "#6c9bd2");
            row.createSpan({ cls: "at-db-row-title", text: ev.title });
            if (ev.calendar) row.createSpan({ cls: "at-db-row-tag", text: ev.calendar });
            continue;
          }

          // Open tasks for this day (unified: note-local + vault lists, zero duplication)
          const t = item.t;
          const row = list.createDiv({ cls: "at-db-row" });
          row.createSpan({
            cls: "at-db-row-time at-db-num",
            text: t.startTime ? formatTimeShort(t.startTime) : "—",
          });
          const chk = row.createEl("button", {
            cls: "at-db-chk",
            attr: { type: "button", "aria-label": `Complete ${t.text}`, title: "Mark completed" },
          });
          chk.style.setProperty("--tsk-color", t.accentColor || "#d9844e");
          chk.addEventListener("click", async (e) => {
            e.stopPropagation();
            const tf = t.file || this.app.vault.getAbstractFileByPath(t.path);
            if (!tf) return;
            chk.disabled = true;
            this.recordSelfWrite(tf.path);
            await this.app.vault.process(tf, (content) => {
              const ls = content.split("\n");
              let idx = t.line >= 0 && t.line < ls.length && ls[t.line] === t.rawLine ? t.line : ls.indexOf(t.rawLine);
              if (idx < 0) return content;
              const orig = ls[idx];
              if (!/^\s*[-*]\s*\[ \]/.test(orig)) return content;
              ls[idx] = CORE.toggleTaskLine(orig, sources.todayStr);
              if (t.recurrence && typeof CORE.nextRecurrenceDate === "function" && typeof CORE.spawnRecurringTaskLine === "function") {
                const nextDue = CORE.nextRecurrenceDate(t.due || sources.todayStr, t.recurrence);
                const spawned = nextDue ? CORE.spawnRecurringTaskLine(orig, nextDue) : "";
                if (spawned) ls.splice(idx + 1, 0, spawned);
              }
              return ls.join("\n");
            });
            this.playSound?.("complete");
            await this.dispatchMutation({ paths: [tf.path] });
            rerenderSelf();
          });

          const titleBtn = row.createEl("button", {
            cls: "at-db-row-title-btn",
            text: t.text,
            attr: { type: "button", title: t.inNote ? "In this note" : t.path },
          });
          titleBtn.addEventListener("click", () => {
            if (!t.inNote && t.path) openNote(t.path);
          });

          if (t.priority === "high") {
            row.createSpan({ cls: "at-db-pri-dot", attr: { title: "High priority" } });
          }

          const focusMini = row.createEl("button", {
            cls: "at-db-row-focus",
            attr: { type: "button", title: `Focus ${this.settings.focusMinutes || 25}m` },
          });
          if (typeof mountAtIcon === "function") mountAtIcon(focusMini, "timer", { size: 11.5 });
          else focusMini.setText("▶");
          focusMini.addEventListener("click", (e) => {
            e.stopPropagation();
            const v = getStudioView();
            const targetFile = t.file || this.app.vault.getAbstractFileByPath(t.path) || file;
            this.startFocusOnTask(t.text, { path: targetFile.path, file: targetFile, line: t.line, text: t.text }, v);
          });

          row.createSpan({
            cls: "at-db-row-tag",
            text: t.listName || (t.inNote ? "Note" : ""),
          });
        }

        if (agendaItems.length === 0) {
          list.createDiv({ cls: "at-db-empty", text: "Clear slate — nothing scheduled yet." });
        } else if (agendaItems.length > AGENDA_DEFAULT_CAP) {
          const moreBtn = list.createEl("button", {
            cls: "at-db-more-btn at-db-num",
            text: agendaExpanded ? "Show fewer" : `Show ${hiddenCount} more`,
            attr: {
              type: "button",
              "data-action": "daily-agenda-toggle-more",
              "aria-expanded": agendaExpanded ? "true" : "false",
            },
          });
          moreBtn.addEventListener("click", () => {
            this._setDailyLensState(file.path, { agendaExpanded: !agendaExpanded });
            rerenderSelf();
          });
        }

        // Borderless inline add
        const addLine = body.createDiv({ cls: "at-db-inline-add" });
        const addInp = addLine.createEl("input", {
          cls: "at-db-bare-inp",
          type: "text",
          placeholder: "+ Add a focus task and press Enter…",
        });
        addInp.addEventListener("keydown", async (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          const v = addInp.value.trim();
          if (!v) return;
          addInp.value = "";
          const taskLine = `- [ ] ${v} [due::${sources.dateStr}] [created::${sources.todayStr}]`;
          this.recordSelfWrite(file.path);
          await this.app.vault.process(file, (content) =>
            typeof CORE.insertTaskIntoDailyMarkdown === "function"
              ? CORE.insertTaskIntoDailyMarkdown(content, taskLine)
              : `${content}${content.endsWith("\n") || !content ? "" : "\n"}${taskLine}\n`
          );
          await this.dispatchMutation({ paths: [file.path] });
          new Notice(`Added to ${meta.shortLabel || sources.dateStr}`);
          rerenderSelf();
        });
      } else if (activeLens === "habits") {
        const hWrap = body.createDiv({ cls: "at-db-habits-row" });
        for (const h of model.habitsDue) {
          const pill = hWrap.createEl("button", {
            cls: `at-db-habit-pill${h.done ? " is-done" : ""}`,
            attr: { type: "button", "aria-pressed": h.done ? "true" : "false" },
          });
          pill.style.setProperty("--hab-color", h.color || "#d9844e");
          const dot = pill.createSpan({ cls: "at-db-habit-chk" });
          if (h.done && typeof mountAtIcon === "function") mountAtIcon(dot, "check", { size: 9.5 });
          pill.createSpan({ cls: "at-db-habit-title", text: h.title });
          if (h.streak > 0) pill.createSpan({ cls: "at-db-habit-streak at-db-num", text: `${h.streak}d` });
          pill.addEventListener("click", async () => {
            if (typeof CORE.toggleHabitLogDate !== "function" || typeof CORE.serializeHabitsMarkdown !== "function") return;
            const hf = this.app.vault.getAbstractFileByPath(sources.habitsPath);
            if (!hf) return;
            pill.disabled = true;
            try {
              const curRaw = await this.app.vault.read(hf);
              const parsedHabits = CORE.parseHabitsMarkdown(curRaw, sources.dateStr);
              const { habits: nextHabits, completed } = CORE.toggleHabitLogDate(parsedHabits, h.id, sources.dateStr, sources.todayStr);
              const nextMd = CORE.serializeHabitsMarkdown(nextHabits, sources.todayStr);
              this.recordSelfWrite(hf.path);
              await this.app.vault.modify(hf, nextMd);
              this.playSound?.(completed ? "complete" : "click");
              await this.dispatchMutation({ paths: [hf.path] });
              await rerenderSelf();
            } finally {
              if (pill.isConnected) pill.disabled = false;
            }
          });
        }
      } else if (activeLens === "jots") {
        const list = body.createDiv({ cls: "at-db-stream" });
        if (model.jots.length === 0) {
          list.createDiv({ cls: "at-db-empty", text: "No jots captured on this day." });
        } else {
          for (const j of model.jots.slice(0, 6)) {
            const row = list.createEl("button", { cls: "at-db-row is-clickable", attr: { type: "button" } });
            row.createSpan({ cls: "at-db-row-time at-db-num", text: j.time ? formatTimeShort(j.time) : "—" });
            row.createSpan({ cls: "at-db-row-title", text: j.preview });
            row.addEventListener("click", () => this.activateStudioView("memos", true));
          }
        }
        const addLine = body.createDiv({ cls: "at-db-inline-add" });
        const jotInp = addLine.createEl("input", {
          cls: "at-db-bare-inp",
          type: "text",
          placeholder: "+ Drop a quick jot to Memos and press Enter…",
        });
        jotInp.addEventListener("keydown", async (e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          const val = jotInp.value.trim();
          if (!val) return;
          jotInp.value = "";
          const monthKey = sources.dateStr.slice(0, 7);
          const memoPath = `${sources.memosDir}/${monthKey}.md`;
          const nowTime = window.moment ? window.moment().format("HH:mm") : new Date().toTimeString().slice(0, 5);
          const memoId = `m_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
          const entry = `## ${sources.dateStr} ${nowTime} <!-- memo:${memoId} pinned:false archived:false -->\n${val}\n`;
          this.recordSelfWrite(memoPath);
          let mf = this.app.vault.getAbstractFileByPath(memoPath);
          if (!mf) {
            await this.app.vault.adapter.mkdir(sources.memosDir).catch(() => {});
            mf = await this.app.vault.create(
              memoPath,
              `---\ncssclasses:\n  - atelier-note\ntype: memos\nmonth: "${monthKey}"\n---\n\n# Memos · ${monthKey}\n\n${entry}`
            );
          } else {
            await this.app.vault.process(mf, (d) => {
              const h1 = d.match(/^#\s+[^\n]*\n+/m);
              if (h1 && h1.index !== undefined) {
                const pos = h1.index + h1[0].length;
                return `${d.slice(0, pos)}${entry}\n${d.slice(pos).replace(/^\n+/, "")}`;
              }
              return `${d.trimEnd()}\n\n${entry}`;
            });
          }
          this.playSound?.("create");
          await this.dispatchMutation({ paths: [memoPath] });
          new Notice("Jot saved ✓");
          rerenderSelf();
        });
      } else if (activeLens === "touched") {
        const list = body.createDiv({ cls: "at-db-stream" });
        for (const item of model.touchedNotes) {
          const row = list.createDiv({ cls: "at-db-row" });
          row.createSpan({ cls: "at-db-row-time", text: item.kind });
          const openB = row.createEl("button", {
            cls: "at-db-row-title-btn",
            text: item.title,
            attr: { type: "button", title: item.path },
          });
          openB.addEventListener("click", () => openNote(item.path));

          const linkB = row.createEl("button", {
            cls: "at-db-row-focus",
            text: "+ Link",
            attr: { type: "button", title: `Insert [[${item.linkName}]] into today's notes` },
          });
          linkB.addEventListener("click", async (e) => {
            e.stopPropagation();
            const linkLine = `- [[${item.linkName}]]`;
            this.recordSelfWrite(file.path);
            await this.app.vault.process(file, (content) => {
              if (content.includes(`[[${item.linkName}]]`)) return content;
              const lines = content.split("\n");
              const nIdx = lines.findIndex((l) => /^##\s+(?:Notes|Stream)/i.test(l.trim()));
              if (nIdx >= 0) {
                let ins = nIdx + 1;
                while (ins < lines.length && !/^#{1,2}\s+/.test(lines[ins].trim()) && !/^\s*```atelier\s*$/i.test(lines[ins])) ins++;
                while (ins > nIdx + 1 && !lines[ins - 1].trim()) ins--;
                lines.splice(ins, 0, ins === nIdx + 1 ? `\n${linkLine}` : linkLine);
                return lines.join("\n").replace(/\n*$/, "\n");
              }
              return `${content.trimEnd()}\n${linkLine}\n`;
            });
            await this.dispatchMutation({ paths: [file.path] });
            new Notice(`Linked [[${item.linkName}]]`);
          });
          row.createSpan({ cls: "at-db-row-tag", text: item.action });
        }
      } else if (activeLens === "done") {
        const list = body.createDiv({ cls: "at-db-stream" });
        for (const dt of model.allDoneTasks.slice(0, 12)) {
          const row = list.createDiv({ cls: "at-db-row is-done" });
          const ico = row.createSpan({ cls: "at-db-done-ico" });
          if (typeof mountAtIcon === "function") mountAtIcon(ico, "check", { size: 11 });
          row.createSpan({ cls: "at-db-row-title", text: dt.text });
          if (dt.listName) row.createSpan({ cls: "at-db-row-tag", text: dt.listName });
        }
      }
    }
  },

  async renderDailyReflectBlock(box, file, raw, fm, source, el, ctx) {
    const rawDate = /^\d{4}-\d{2}-\d{2}$/.test(String(file?.basename || ""))
      ? file.basename
      : /^\d{4}-\d{2}-\d{2}$/.test(String(fm?.date || "").slice(0, 10))
      ? String(fm.date).slice(0, 10)
      : window.moment
      ? window.moment().format("YYYY-MM-DD")
      : new Date().toISOString().slice(0, 10);
    const todayStr = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const curHour = window.moment ? window.moment().hour() : new Date().getHours();
    const state = this._getDailyLensState(file.path);
    const rerenderSelf = () => this.renderAtelierNoteBlock(source, el, ctx);
    const openNote = async (path) => {
      const target = this.app.vault.getAbstractFileByPath(path);
      if (target) await this.app.workspace.getLeaf(false).openFile(target);
    };

    // 1. Guided Reflection Prompts (Stoic × Day One — 1-click inserts real ### heading above footer)
    const promptSec = box.createDiv({ cls: "at-dr-sec" });
    const pHead = promptSec.createDiv({ cls: "at-dr-head" });
    pHead.createSpan({ cls: "at-dr-kicker", text: "REFLECT" });
    const shufBtn = pHead.createEl("button", {
      cls: "at-dr-link",
      text: "Shuffle",
      attr: { type: "button", title: "Show different reflection prompts" },
    });
    shufBtn.addEventListener("click", () => {
      this._setDailyLensState(file.path, { promptOffset: (state.promptOffset || 0) + 1 });
      rerenderSelf();
    });

    const prompts =
      typeof CORE.getDailyReflectionPrompts === "function"
        ? CORE.getDailyReflectionPrompts(rawDate, curHour, state.promptOffset || 0)
        : ["What actually moved the needle today?", "What created friction — and what's the fix?", "First move tomorrow morning"];

    const pWrap = promptSec.createDiv({ cls: "at-dr-prompts" });
    for (const pr of prompts) {
      const btn = pWrap.createEl("button", {
        cls: "at-dr-prompt-btn",
        attr: { type: "button", title: "Insert prompt into this note" },
      });
      if (typeof mountAtIcon === "function") mountAtIcon(btn, "plus", { size: 11, accent: true });
      btn.createSpan({ text: pr });
      btn.addEventListener("click", async () => {
        this.recordSelfWrite(file.path);
        await this.app.vault.process(file, (content) =>
          typeof CORE.insertPromptIntoDailyMarkdown === "function"
            ? CORE.insertPromptIntoDailyMarkdown(content, pr)
            : `${content.trimEnd()}\n\n### ${pr}\n\n`
        );
        this.playSound?.("create");
        await this.dispatchMutation({ paths: [file.path] });
        new Notice("Prompt added to note");
      });
    }

    // 2. Personal Lore / Vault Echo (Past Journal Entry or Book Quote)
    const { pastDailyEntries, bookQuotes } = await this._collectDailyEchoes(rawDate);
    const echoRes =
      typeof CORE.selectDailyEcho === "function"
        ? CORE.selectDailyEcho(rawDate, pastDailyEntries, bookQuotes, state.echoOffset || 0)
        : { echo: null, total: 0 };

    if (echoRes.echo) {
      const eSec = box.createDiv({ cls: "at-dr-sec at-dr-echo-sec" });
      const eHead = eSec.createDiv({ cls: "at-dr-head" });
      eHead.createSpan({ cls: "at-dr-kicker", text: echoRes.echo.badge.toUpperCase() });
      if (echoRes.total > 1) {
        const nextEchoBtn = eHead.createEl("button", {
          cls: "at-dr-link",
          text: "Next echo",
          attr: { type: "button" },
        });
        nextEchoBtn.addEventListener("click", () => {
          this._setDailyLensState(file.path, { echoOffset: (state.echoOffset || 0) + 1 });
          rerenderSelf();
        });
      }
      const quoteBox = eSec.createDiv({ cls: "at-dr-echo-body" });
      if (echoRes.echo.prompt) {
        quoteBox.createDiv({ cls: "at-dr-echo-prompt", text: echoRes.echo.prompt });
      }
      quoteBox.createDiv({ cls: "at-dr-echo-text", text: `“${echoRes.echo.text}”` });
      if (echoRes.echo.sourcePath) {
        const srcBtn = quoteBox.createEl("button", {
          cls: "at-dr-echo-src",
          text: `— ${echoRes.echo.sourceLabel}`,
          attr: { type: "button" },
        });
        srcBtn.addEventListener("click", () => openNote(echoRes.echo.sourcePath));
      }
    }

    // 3. Quiet Win & Day Closure Row
    const closeRow = box.createDiv({ cls: "at-dr-close-row" });
    const winInp = closeRow.createEl("input", {
      cls: "at-db-bare-inp",
      type: "text",
      placeholder: "Log a win before closing the day…",
    });
    const commitWin = async () => {
      const val = winInp.value.trim();
      if (!val) return;
      winInp.value = "";
      this.recordSelfWrite(file.path);
      await this.app.vault.process(file, (content) =>
        typeof CORE.insertWinIntoDailyMarkdown === "function"
          ? CORE.insertWinIntoDailyMarkdown(content, val)
          : `${content.trimEnd()}\n\n> [!WIN] ${val}\n`
      );
      this.playSound?.("complete");
      await this.dispatchMutation({ paths: [file.path] });
      new Notice("Win logged ✓");
    };
    winInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitWin();
      }
    });
    const winBtn = closeRow.createEl("button", {
      cls: "at-dr-win-btn",
      text: "Log win",
      attr: { type: "button" },
    });
    winBtn.addEventListener("click", commitWin);

    if (rawDate === todayStr) {
      const wrapB = closeRow.createEl("button", {
        cls: "at-db-ghost-btn",
        attr: { type: "button", title: "Open Evening Wrap" },
      });
      if (typeof setAtButtonContent === "function") setAtButtonContent(wrapB, "moon", "Wrap", { size: 11.5 });
      else wrapB.setText("Wrap");
      wrapB.addEventListener("click", async () => {
        let v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
        if (!v) {
          v = await this.activateStudioView(null, true, { soft: true });
        }
        if (v) {
          if (!v._cachedData && typeof v.collectVaultData === "function") {
            v._cachedData = await v.collectVaultData().catch(() => null);
          }
          if (typeof v.openDailyWrapModal === "function") v.openDailyWrapModal();
        }
      });
    }
  },

  async renderMicroDayArcBlock(box, file) {
    const now = typeof window !== "undefined" && window.moment ? window.moment() : null;
    const todayStr = now ? now.format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const nowMin = now ? now.hour() * 60 + now.minute() : new Date().getHours() * 60 + new Date().getMinutes();
    const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(file?.basename || "")) ? file.basename : todayStr;
    const isToday = dateStr === todayStr;
    const tf = this.settings?.timeFormat || "12h";

    const parseMin = (hhmm) => {
      const m = String(hhmm || "").match(/(\d{1,2}):(\d{2})/);
      if (!m) return null;
      return Math.min(24 * 60, Math.max(0, Number(m[1]) * 60 + Number(m[2])));
    };
    const parseTimeSpan = (rawTime) => {
      const s = String(rawTime || "").trim();
      const rangeM = s.match(/(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})/);
      if (rangeM) {
        const a = parseMin(rangeM[1]);
        const b = parseMin(rangeM[2]);
        if (a !== null && b !== null && b > a) return { start: a, end: b, startStr: rangeM[1] };
      }
      const singleM = s.match(/(\d{1,2}:\d{2})/);
      if (singleM) {
        const a = parseMin(singleM[1]);
        if (a !== null) return { start: a, end: Math.min(24 * 60, a + 45), startStr: singleM[1] };
      }
      return null;
    };
    const fmtTime = (hhmm) => {
      if (!hhmm) return "";
      if (typeof CORE?.formatTimeDisplay === "function") return CORE.formatTimeDisplay(hhmm, tf);
      return hhmm;
    };
    const fmtRel = (deltaMin) => {
      if (deltaMin <= 0) return "now";
      if (deltaMin < 60) return `in ${deltaMin}m`;
      const h = Math.floor(deltaMin / 60);
      const m = deltaMin % 60;
      return m ? `in ${h}h ${m}m` : `in ${h}h`;
    };

    const rawNote = file ? await this.app.vault.cachedRead(file).catch(() => "") : "";
    const sources = await this.collectDailyBriefSources(dateStr, file, rawNote, {}).catch(() => ({
      events: [],
      vaultTasks: [],
    }));

    const items = [];
    for (const ev of sources.events || []) {
      const span = parseTimeSpan(ev.time || ev.startTime || "");
      if (!span) continue;
      items.push({
        kind: "event",
        title: String(ev.cleanTitle || ev.title || "Event").trim(),
        start: span.start,
        end: span.end,
        startStr: span.startStr,
        timeLabel: ev.time || span.startStr,
      });
    }
    for (const t of sources.vaultTasks || []) {
      if (t.done) continue;
      if (t.due && t.due !== dateStr && !(isToday && t.due < dateStr)) continue;
      const span = parseTimeSpan(t.time || t.scheduledTime || "");
      if (!span) continue;
      items.push({
        kind: "task",
        title: String(t.text || "Task").trim(),
        start: span.start,
        end: span.end,
        startStr: span.startStr,
        timeLabel: t.time || span.startStr,
      });
    }
    items.sort((a, b) => a.start - b.start || a.end - b.end);

    const activeItem = isToday ? items.find((it) => nowMin >= it.start && nowMin < it.end) : null;
    const nextItem = isToday ? items.find((it) => it.start > nowMin) : items[0] || null;
    const spotlight = activeItem || nextItem;

    const head = box.createDiv({ cls: "at-micro-head" });
    const left = head.createDiv({ cls: "at-micro-lead" });
    left.createSpan({ cls: "at-micro-kicker", text: isToday ? "TODAY'S TIMELINE" : `TIMELINE · ${dateStr}` });
    if (spotlight) {
      const badge = left.createSpan({ cls: `at-micro-next${activeItem ? " is-live" : ""}` });
      const prefix = activeItem ? "NOW" : "NEXT";
      const rel = isToday ? (activeItem ? `${Math.max(1, activeItem.end - nowMin)}m left` : fmtRel(spotlight.start - nowMin)) : "";
      const parts = [prefix, fmtTime(spotlight.startStr), spotlight.title.slice(0, 36), rel].filter(Boolean);
      badge.textContent = parts.join(" · ");
    } else {
      left.createSpan({ cls: "at-micro-muted", text: items.length > 0 ? "All scheduled blocks complete" : "Open day · no timed blocks" });
    }

    const openCalBtn = head.createEl("button", {
      cls: "at-micro-link-btn",
      attr: { type: "button", title: "Open Agenda in Atelier Studio" },
    });
    if (typeof setAtButtonContent === "function") setAtButtonContent(openCalBtn, "calendar", "Agenda", { size: 11 });
    else openCalBtn.setText("Agenda");
    openCalBtn.addEventListener("click", async () => {
      const v = await this.activateStudioView("calendar", true);
      if (v) {
        v.selectedDate = dateStr;
        v.calMode = "day";
        v.render?.({ preserveScroll: false });
      }
    });

    const minStart = items.length > 0 ? Math.min(6 * 60, ...items.map((x) => x.start)) : 6 * 60;
    const maxEnd = items.length > 0 ? Math.max(22 * 60, ...items.map((x) => x.end)) : 22 * 60;
    const spanMin = Math.max(60, maxEnd - minStart);

    const track = box.createDiv({ cls: "at-micro-arc-track", attr: { role: "img", "aria-label": `${items.length} scheduled blocks` } });
    for (const it of items) {
      const leftPct = Math.max(0, Math.min(98, ((it.start - minStart) / spanMin) * 100));
      const widthPct = Math.max(2.2, Math.min(100 - leftPct, ((it.end - it.start) / spanMin) * 100));
      const seg = track.createDiv({
        cls: `at-micro-arc-seg is-${it.kind}${it === spotlight ? " is-spotlight" : ""}${isToday && it.end <= nowMin ? " is-past" : ""}`,
        attr: { title: `${fmtTime(it.startStr)} · ${it.title}` },
      });
      seg.style.left = `${leftPct.toFixed(2)}%`;
      seg.style.width = `${widthPct.toFixed(2)}%`;
    }

    if (isToday && nowMin >= minStart && nowMin <= maxEnd) {
      const nowPct = ((nowMin - minStart) / spanMin) * 100;
      const needle = track.createDiv({ cls: "at-micro-arc-now", attr: { title: `Now · ${fmtTime(`${Math.floor(nowMin / 60)}:${String(nowMin % 60).padStart(2, "0")}`)}` } });
      needle.style.left = `${nowPct.toFixed(2)}%`;
    }

    const ticks = box.createDiv({ cls: "at-micro-arc-ticks" });
    const tickHours = [6, 10, 14, 18, 22];
    for (const hr of tickHours) {
      if (hr * 60 < minStart || hr * 60 > maxEnd) continue;
      ticks.createSpan({
        cls: "at-micro-arc-tick",
        text: tf === "24h" ? `${String(hr).padStart(2, "0")}:00` : hr === 12 ? "12p" : hr > 12 ? `${hr - 12}p` : `${hr}a`,
      });
    }
  },

  renderMicroFocusTimerBlock(box) {
    const row = box.createDiv({ cls: "at-micro-focus-row" });

    const lead = row.createDiv({ cls: "at-micro-focus-lead" });
    const timerPill = lead.createDiv({
      cls: `at-live-timer at-micro-focus-readout${this.focusRunning ? " running" : ""}`,
      attr: { role: "timer", "aria-live": "off" },
    });
    const icoWrap = timerPill.createSpan({ cls: "at-live-timer-ico" });
    icoWrap.dataset.ico = "timer";
    if (typeof mountAtIcon === "function") mountAtIcon(icoWrap, "timer", { size: 13.5, accent: true });
    timerPill.createSpan({ cls: "at-live-timer-text at-db-num", text: this.formatFocusText() });

    const acts = row.createDiv({ cls: "at-micro-focus-acts" });

    const toggleBtn = acts.createEl("button", {
      cls: `at-micro-btn is-accent at-micro-focus-toggle${this.focusRunning ? " is-running" : ""}`,
      attr: { type: "button", "aria-pressed": this.focusRunning ? "true" : "false" },
    });
    toggleBtn.createSpan({ cls: "at-mft-lbl", text: this.focusRunning ? "Pause" : "Start" });
    toggleBtn.addEventListener("click", () => {
      this.toggleFocusTimer();
    });

    const resetBtn = acts.createEl("button", {
      cls: "at-micro-btn",
      text: "Reset",
      attr: { type: "button", title: "Reset focus sprint" },
    });
    resetBtn.addEventListener("click", () => {
      this.resetFocusTimer();
    });

    const fullBtn = acts.createEl("button", {
      cls: "at-micro-btn is-icon",
      attr: { type: "button", title: "Open Zen Focus Overlay", "aria-label": "Open Zen Focus Overlay" },
    });
    if (typeof mountAtIcon === "function") mountAtIcon(fullBtn, "maximize", { size: 11.5 });
    else fullBtn.setText("⤢");
    fullBtn.addEventListener("click", () => this.openFocusOverlay());
  },

  renderMicroClockBlock(box, ctx) {
    const line = box.createDiv({ cls: "at-micro-clock-row" });
    const timeEl = line.createSpan({
      cls: "at-micro-clock-time at-db-num is-clickable",
      attr: {
        role: "button",
        tabindex: "0",
        title: "Open Time & World Clock Studio",
        "aria-label": "Open Time & World Clock Studio",
        "data-action": "open-time-studio",
      },
    });
    const openMicroTimeModal = (ev) => {
      ev?.stopPropagation?.();
      if (typeof AtelierTimeStudioModal === "function") {
        new AtelierTimeStudioModal(this.app, { plugin: this }).open();
      }
    };
    timeEl.addEventListener("click", openMicroTimeModal);
    timeEl.addEventListener("keydown", (ev) => {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        openMicroTimeModal(ev);
      }
    });
    const dateEl = line.createSpan({ cls: "at-micro-clock-date" });
    const tzEl = line.createSpan({ cls: "at-micro-clock-tz at-db-num" });
    const wxEl = line.createSpan({ cls: "at-micro-clock-wx" });

    const paint = () => {
      const s = this.settings || {};
      const now = new Date();
      const fmtPref = String(s.clockFormat || "auto").toLowerCase();
      const use24 = fmtPref === "24h" || (fmtPref === "auto" && String(s.timeFormat || "12h") === "24h");
      try {
        timeEl.textContent = now.toLocaleTimeString(undefined, {
          hour: "2-digit",
          minute: "2-digit",
          hour12: !use24,
        });
        dateEl.textContent = now.toLocaleDateString(undefined, {
          weekday: "short",
          month: "short",
          day: "numeric",
        });
      } catch (_) {
        timeEl.textContent = now.toTimeString().slice(0, 5);
        dateEl.textContent = now.toISOString().slice(0, 10);
      }

      const secZone = String(s.clockSecondZone || "").trim();
      if (secZone) {
        try {
          const secTime = now.toLocaleTimeString(undefined, {
            timeZone: secZone,
            hour: "2-digit",
            minute: "2-digit",
            hour12: !use24,
          });
          const secLbl = String(s.clockSecondLabel || secZone.split("/").pop()?.replace(/_/g, " ") || "").trim();
          tzEl.textContent = secLbl ? `${secLbl} ${secTime}` : secTime;
          tzEl.style.display = "";
        } catch (_) {
          tzEl.style.display = "none";
        }
      } else {
        tzEl.style.display = "none";
      }

      const wx = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
      if (wx && Number.isFinite(Number(wx.tempC))) {
        const u = String(s.weatherUnits || "auto").toUpperCase();
        const isF = u === "F" || (u === "AUTO" && /en-us/i.test(String(navigator?.language || "")));
        const tempTxt =
          typeof CORE?.formatWeatherTemp === "function"
            ? CORE.formatWeatherTemp(wx.tempC, isF ? "F" : "C")
            : `${Math.round(isF ? (Number(wx.tempC) * 9) / 5 + 32 : Number(wx.tempC))}°${isF ? "F" : "C"}`;
        const desc =
          typeof CORE?.describeWeatherCode === "function"
            ? CORE.describeWeatherCode(wx.code, wx.isDay)?.label || ""
            : "";
        const city = String(wx.resolvedName || s.weatherLocation || "").split(",")[0].trim();
        wxEl.textContent = [tempTxt, desc, city].filter(Boolean).join(" · ");
        wxEl.style.display = "";
      } else {
        wxEl.style.display = "none";
      }
    };

    paint();
    const timerId = setInterval(() => {
      if (this._unloaded || !box.isConnected) {
        clearInterval(timerId);
        return;
      }
      paint();
    }, 15000);
    if (ctx && typeof ctx.addChild === "function" && typeof obsidianMod !== "undefined" && obsidianMod?.MarkdownRenderChild) {
      const child = new obsidianMod.MarkdownRenderChild(box);
      child.onunload = () => clearInterval(timerId);
      ctx.addChild(child);
    }
  },

  async _renderAtelierNoteBlockCore(source, el, ctx) {
    const mode = String(source || "").trim().toLowerCase().split(/\s+/)[0] || "project";
    const preset = this.getActivePaletteTokens();

    // Wave 22 Standalone Composable Micro-Blocks (zero dashboard required!)
    if (mode === "day-arc" || mode === "focus-timer" || mode === "clock") {
      const box = document.createElement("div");
      box.className = `at-note-widget at-nw-micro at-nw-${mode}`;
      this._applyPaletteVarsToEl(box, preset, { root: false });
      const file = ctx?.sourcePath ? this.app.vault.getAbstractFileByPath(ctx.sourcePath) : null;
      if (mode === "day-arc") {
        await this.renderMicroDayArcBlock(box, file);
      } else if (mode === "focus-timer") {
        this.renderMicroFocusTimerBlock(box);
      } else {
        this.renderMicroClockBlock(box, ctx);
      }
      el.replaceChildren(box);
      return;
    }

    // Flicker-free atomic offscreen render for Living Daily Note bookends (`daily` & `daily-reflect`)
    if (mode === "daily" || mode === "daily-reflect" || mode === "daily-footer") {
      const file = ctx?.sourcePath ? this.app.vault.getAbstractFileByPath(ctx.sourcePath) : null;
      if (!file) {
        el.empty();
        const fallbackBox = el.createDiv({ cls: `at-note-widget at-nw-${mode}` });
        fallbackBox.style.setProperty("--at-accent", preset.accent);
        fallbackBox.style.setProperty("--at-accent-soft", preset.soft);
        fallbackBox.createSpan({ cls: "at-panel-meta", text: `ATELIER ${mode.toUpperCase()} WIDGET` });
        return;
      }
      const raw = await this.app.vault.read(file).catch(() => "");
      const fm = Object.assign(
        {},
        this.app.metadataCache?.getFileCache?.(file)?.frontmatter || {},
        CORE.parseFrontmatter(raw),
        this.getFmOverride?.(file.path) || {}
      );
      const box = document.createElement("div");
      box.className = `at-note-widget at-nw-${mode === "daily-footer" ? "daily-reflect" : mode}`;
      box.style.setProperty("--at-accent", preset.accent);
      box.style.setProperty("--at-accent-soft", preset.soft);
      if (mode === "daily") {
        await this.renderDailyBriefBlock(box, file, raw, fm, source, el, ctx);
      } else {
        await this.renderDailyReflectBlock(box, file, raw, fm, source, el, ctx);
      }
      el.replaceChildren(box);
      return;
    }

    el.empty();
    const box = el.createDiv({ cls: `at-note-widget at-nw-${mode}` });
    box.style.setProperty("--at-accent", preset.accent);
    box.style.setProperty("--at-accent-soft", preset.soft);

    const file = ctx?.sourcePath ? this.app.vault.getAbstractFileByPath(ctx.sourcePath) : null;
    if (!file) {
      box.createSpan({ cls: "at-panel-meta", text: `ATELIER ${mode.toUpperCase()} WIDGET` });
      return;
    }

    const raw = await this.app.vault.read(file).catch(() => "");
    const fm = this.app.metadataCache?.getFileCache?.(file)?.frontmatter || CORE.parseFrontmatter(raw);
    const lines = raw.split(/\r?\n/);

    // Parse open & done tasks inside this note (preserving line indices for live check-off!)
    let openCnt = 0;
    let doneCnt = 0;
    const openItems = [];
    lines.forEach((ln, idx) => {
      if (/^\s*[-*]\s*\[ \]\s+/.test(ln)) {
        const clean = ln.replace(/^\s*[-*]\s*\[ \]\s+/, "").replace(/\[[^\]]+::[^\]]+\]/g, "").trim();
        if (clean) {
          openCnt++;
          openItems.push({ line: idx, text: clean, raw: ln });
        }
      } else if (/^\s*[-*]\s*\[[xX]\]\s+/.test(ln)) {
        doneCnt++;
      }
    });
    const firstOpenText = openItems[0]?.text || "";
    const firstOpenLine = openItems[0]?.line ?? -1;

    const getStudioView = () => this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view || { app: this.app, plugin: this };
    const openNote = async (path) => {
      const tf = this.app.vault.getAbstractFileByPath(path);
      if (tf) await this.app.workspace.getLeaf(false).openFile(tf);
    };

    const completeNoteTaskLine = async (lineIdx) => {
      const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
      this.recordSelfWrite(file.path);
      await this.app.vault.process(file, (content) => {
        const ls = content.split("\n");
        if (lineIdx >= 0 && lineIdx < ls.length && /^\s*[-*]\s*\[ \]\s+/.test(ls[lineIdx])) {
          ls[lineIdx] = CORE.toggleTaskLine(ls[lineIdx], today);
        }
        return ls.join("\n");
      });
      await this.dispatchMutation({ paths: [file.path] });
      this.renderAtelierNoteBlock(source, el, ctx);
    };

    const appendDecisionLog = async (noteVal) => {
      const v = String(noteVal || "").trim();
      if (!v) return;
      const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
      const entry = `- ${today} — ${v}`;
      this.recordSelfWrite(file.path);
      await this.app.vault.process(file, (content) => {
        const ls = content.split("\n");
        const hIdx = ls.findIndex((l) => /^##\s+(?:Decisions|Working Log|Log|Updates)/i.test(l.trim()));
        if (hIdx >= 0) {
          let ins = hIdx + 1;
          while (ins < ls.length && !/^##\s+/.test(ls[ins])) ins++;
          while (ins > hIdx + 1 && !ls[ins - 1].trim()) ins--;
          ls.splice(ins, 0, entry);
          return ls.join("\n").replace(/\n*$/, "\n");
        }
        return `${content.trimEnd()}\n\n## Decisions & Working Log\n\n${entry}\n`;
      });
      await this.dispatchMutation({ paths: [file.path] });
      new Notice(`Logged entry to ${file.basename} ✓`);
      this.renderAtelierNoteBlock(source, el, ctx);
    };

    const appendTaskToNote = async (textVal) => {
      const v = String(textVal || "").trim();
      if (!v) return;
      const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
      const taskLine = mode === "daily" ? `- [ ] ${v} [due::${file.basename}]` : `- [ ] ${v} [created::${today}]`;
      this.recordSelfWrite(file.path);
      await this.app.vault.process(file, (content) => {
        const ls = content.split("\n");
        const hIdx = ls.findIndex((l) =>
          /^##\s+(?:Next Actions|Top 3 Focus|Key Milestones|Tasks|Primary Outcomes|Recurring Habits)/i.test(l.trim())
        );
        if (hIdx >= 0) {
          let ins = hIdx + 1;
          while (ins < ls.length && !/^##\s+/.test(ls[ins])) ins++;
          while (ins > hIdx + 1 && !ls[ins - 1].trim()) ins--;
          ls.splice(ins, 0, taskLine);
          return ls.join("\n").replace(/\n*$/, "\n");
        }
        const sep = content.endsWith("\n") || !content ? "" : "\n";
        return `${content}${sep}${taskLine}\n`;
      });
      await this.dispatchMutation({ paths: [file.path] });
      new Notice(`Added task to ${file.basename}`);
      this.renderAtelierNoteBlock(source, el, ctx);
    };

    const collectBacklinks = () => {
      const hits = [];
      const seen = new Set();
      const resLinks = this.app.metadataCache?.resolvedLinks || {};
      for (const [srcPath, targets] of Object.entries(resLinks)) {
        if (srcPath === file.path || !targets || !targets[file.path]) continue;
        if (!seen.has(srcPath)) {
          seen.add(srcPath);
          const sf = this.app.vault.getAbstractFileByPath(srcPath);
          if (sf) hits.push({ name: sf.basename, path: srcPath });
        }
      }
      return hits.slice(0, 8);
    };

    const applyBtnIcon = (btn, iconName, label, opts = {}) => {
      if (typeof setAtButtonContent === "function") {
        setAtButtonContent(btn, iconName, label, { size: opts.size || 12.5, ...opts });
      } else {
        btn.setText(opts.fallback || label);
      }
      return btn;
    };
    const appendRowTitle = (row, iconName, label, fallbackPrefix = "") => {
      const span = row.createSpan({ cls: "at-nw-rel-title" });
      if (typeof mountAtIcon === "function") {
        mountAtIcon(span, iconName, { size: 12.5, accent: iconName === "star" });
        span.createSpan({ cls: "at-nw-rel-title-txt", text: label });
      } else {
        span.setText(fallbackPrefix ? `${fallbackPrefix} ${label}` : label);
      }
      return span;
    };

    const head = box.createDiv({ cls: "at-nw-head" });
    const headLeft = head.createDiv({ cls: "at-nw-head-left" });
    const kickerMap = {
      project: "ATELIER PROJECT",
      goal: "NORTH STAR GOAL",
      area: "LIFE AREA",
      daily: "DAILY LOG",
      weekly: "WEEKLY REVIEW",
      monthly: "MONTHLY REVIEW",
      quarterly: "QUARTERLY REVIEW",
      yearly: "YEARLY REVIEW",
    };
    headLeft.createSpan({ cls: "at-nw-kicker", text: kickerMap[mode] || "ATELIER NOTE" });

    const curStatus = String(fm.status || (mode === "area" ? "active" : mode === "project" || mode === "goal" ? "ongoing" : "")).toLowerCase();
    if (curStatus && (mode === "project" || mode === "goal" || mode === "area")) {
      const cycle = mode === "area" ? ["active", "paused", "archived"] : ["ongoing", "paused", "completed"];
      const stBtn = applyBtnIcon(
        headLeft.createEl("button", {
          cls: `at-nw-pill status-${curStatus} is-status-btn`,
          attr: { type: "button", title: "Click to cycle status (updates YAML frontmatter & Dashboard live)" },
        }),
        "sync",
        curStatus,
        { iconPos: "right", size: 11.5, fallback: `${curStatus} ↻` }
      );
      stBtn.addEventListener("click", async () => {
        const nextSt = cycle[(cycle.indexOf(curStatus) + 1) % cycle.length];
        this.recordSelfWrite(file.path);
        if (this.app.fileManager?.processFrontMatter) {
          await this.app.fileManager.processFrontMatter(file, (f) => {
            f.status = nextSt;
          });
        }
        await this.dispatchMutation({ paths: [file.path], fmPatches: { [file.path]: { status: nextSt } } });
        new Notice(`${file.basename} → ${nextSt}`);
        this.renderAtelierNoteBlock(source, el, ctx);
      });
    } else if (curStatus) {
      headLeft.createSpan({ cls: `at-nw-pill status-${curStatus}`, text: curStatus });
    }
    const cleanGoal = String(fm.goal || fm.parentgoals || "").replace(/[\[\]"]/g, "").split("|")[0].trim();
    if (cleanGoal && mode === "project") {
      const gBtn = applyBtnIcon(
        headLeft.createEl("button", { cls: "at-nw-pill is-link", attr: { type: "button" } }),
        "arrow-right",
        cleanGoal,
        { size: 11.5, fallback: `→ ${cleanGoal}` }
      );
      gBtn.addEventListener("click", () => {
        const gf = this.app.vault.getMarkdownFiles().find((f) => f.basename.toLowerCase() === cleanGoal.toLowerCase());
        if (gf) openNote(gf.path);
        else new Notice(`Goal: ${cleanGoal}`);
      });
    }
    const dueVal = String(fm.due || fm.deadline || fm.target_date || "").slice(0, 10);
    if (dueVal) headLeft.createSpan({ cls: "at-nw-pill", text: `Due ${CORE.formatDateDisplay(dueVal, this.settings.dateFormat || "MMM D")}` });

    const headRight = head.createDiv({ cls: "at-nw-head-right" });
    if (mode === "project") {
      const editPB = applyBtnIcon(
        headRight.createEl("button", {
          cls: "at-nw-btn ghost",
          attr: { type: "button", title: "Edit project metadata, goal & target date" },
        }),
        "edit",
        "Edit",
        { size: 12.5, fallback: "✎ Edit" }
      );
      editPB.addEventListener("click", () => {
        new AtelierProjectModal(this.app, getStudioView(), { name: file.basename, path: file.path, goal: cleanGoal }).open();
      });
      const openTasksB = applyBtnIcon(
        headRight.createEl("button", {
          cls: "at-nw-btn",
          attr: { type: "button" },
        }),
        "arrow-up-right",
        "Tasks View",
        { iconPos: "right", size: 12.5, fallback: "Tasks View ↗" }
      );
      openTasksB.addEventListener("click", async () => {
        const v = await this.activateStudioView("calendar", true);
        if (v) {
          v.calMode = "tasks";
          v.taskListFilter = `proj:${file.path}`;
          v.render({ preserveScroll: false });
        }
      });
    } else if (mode === "goal") {
      const editGB = applyBtnIcon(
        headRight.createEl("button", {
          cls: "at-nw-btn ghost",
          attr: { type: "button", title: "Edit goal outcome, horizon, area & status" },
        }),
        "edit",
        "Edit Goal",
        { size: 12.5, fallback: "✎ Edit Goal" }
      );
      editGB.addEventListener("click", () => {
        new AtelierGoalModal(this.app, getStudioView(), { name: file.basename, path: file.path }).open();
      });
    }
    const homeB = applyBtnIcon(
      headRight.createEl("button", {
        cls: "at-nw-btn ghost",
        attr: { type: "button" },
      }),
      "arrow-left",
      "Atelier Home",
      { size: 12.5, fallback: "← Atelier Home" }
    );
    homeB.addEventListener("click", () => this.activateStudioView("overview", true, { soft: true }));

    // Mode-specific live progress + linked entities
    let totalTasks = openCnt + doneCnt;
    let completedTasks = doneCnt;
    let linkedProjects = [];
    let linkedGoals = [];

    if (mode === "goal" || mode === "area" || mode === "weekly" || mode === "monthly" || mode === "quarterly" || mode === "yearly") {
      const needle = file.basename.toLowerCase();
      const allMd = this.app.vault.getMarkdownFiles();
      for (const mf of allMd) {
        if (mf.path === file.path) continue;
        const mfm = this.app.metadataCache?.getFileCache?.(mf)?.frontmatter || {};
        const t = String(mfm.type || "").toLowerCase();
        const st = String(mfm.status || "ongoing").toLowerCase();
        const gRef = String(mfm.goal || mfm.parentgoals || "").toLowerCase();
        const aRef = String(mfm.area || mfm.parent || "").toLowerCase();
        if (mode === "goal") {
          if ((t === "project" || mf.path.startsWith("1-projects/")) && gRef.includes(needle)) {
            const pRaw = await this.app.vault.cachedRead(mf).catch(() => "");
            const pOpen = (pRaw.match(/^\s*[-*]\s*\[ \]\s+/gm) || []).length;
            const pDone = (pRaw.match(/^\s*[-*]\s*\[[xX]\]\s+/gm) || []).length;
            linkedProjects.push({ name: mf.basename, path: mf.path, status: st, done: pDone, total: pOpen + pDone });
            totalTasks += pOpen + pDone;
            completedTasks += pDone;
          }
        } else if (mode === "area") {
          if ((t === "goal" || mf.path.startsWith("0-planning/0-goals/")) && aRef.includes(needle)) {
            linkedGoals.push({ name: mf.basename, path: mf.path, status: st });
          }
          if ((t === "project" || mf.path.startsWith("1-projects/")) && (aRef.includes(needle) || mf.path.toLowerCase().includes(`/${needle}/`))) {
            const pRaw = await this.app.vault.cachedRead(mf).catch(() => "");
            const pOpen = (pRaw.match(/^\s*[-*]\s*\[ \]\s+/gm) || []).length;
            const pDone = (pRaw.match(/^\s*[-*]\s*\[[xX]\]\s+/gm) || []).length;
            linkedProjects.push({ name: mf.basename, path: mf.path, status: st, done: pDone, total: pOpen + pDone });
            totalTasks += pOpen + pDone;
            completedTasks += pDone;
          }
        } else {
          if (t === "goal" && st !== "completed" && st !== "archived") linkedGoals.push({ name: mf.basename, path: mf.path, status: st });
          if (t === "project" && st === "ongoing") linkedProjects.push({ name: mf.basename, path: mf.path, status: st, done: 0, total: 0 });
        }
      }
    }

    // Live SVG Progress Ring + Horizontal Progress Bar
    const pct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
    const ringRow = box.createDiv({ cls: "at-nw-ring-wrap" });
    mountSvgMarkup(ringRow, CORE.buildSvgRing(pct, { size: 42, strokeWidth: 4, label: `${pct}%` }));
    const ringMeta = ringRow.createDiv({ cls: "at-nw-ring-meta" });
    const progRow = ringMeta.createDiv({ cls: "at-nw-prog-row" });
    const track = progRow.createDiv({ cls: "at-nw-track" });
    const fill = track.createDiv({ cls: "at-nw-fill" });
    fill.style.width = `${pct}%`;
    progRow.createSpan({
      cls: "at-nw-prog-lbl",
      text: totalTasks > 0 ? `${completedTasks}/${totalTasks} completed · ${pct}%` : "Ready for first action",
    });

    // Keep note header calm & non-redundant: tasks live cleanly below under ## Next Actions!
    if (firstOpenText && (mode === "project" || mode === "daily" || mode === "goal")) {
      const nextHint = ringMeta.createDiv({ cls: "at-nw-next-cue" });
      nextHint.createSpan({ cls: "at-nw-next-k", text: "NEXT" });
      nextHint.createSpan({ cls: "at-nw-next-v", text: firstOpenText });
    }

    // Daily Date Navigation Ribbon
    if (mode === "daily" && /^\d{4}-\d{2}-\d{2}$/.test(file.basename) && window.moment) {
      const m = window.moment(file.basename, "YYYY-MM-DD");
      const vp = CORE.getVaultPaths(this.app, this.settings);
      const prevStr = m.clone().subtract(1, "day").format("YYYY-MM-DD");
      const nextStr = m.clone().add(1, "day").format("YYYY-MM-DD");
      const weekStr = m.format("GGGG-[W]WW");
      const navRow = box.createDiv({ cls: "at-nw-chips" });
      const mkJump = (label, targetPath, kind = "daily", key = "", iconName = "", iconPos = "left") => {
        const b = navRow.createEl("button", { cls: "at-nw-chip", attr: { type: "button" } });
        if (iconName) applyBtnIcon(b, iconName, label, { iconPos, size: 11.5, fallback: label });
        else b.setText(label);
        b.addEventListener("click", async () => {
          let tf = this.app.vault.getAbstractFileByPath(targetPath);
          if (!tf && kind === "daily") {
            const dir = targetPath.slice(0, targetPath.lastIndexOf("/"));
            await this.app.vault.adapter.mkdir(dir).catch(() => {});
            this.recordSelfWrite(targetPath);
            tf = await this.app.vault.create(targetPath, CORE.buildDailyNoteMarkdown(key, { vp }));
          }
          if (tf) await openNote(tf.path);
        });
      };
      mkJump(prevStr, `${vp.dailyDir}/${prevStr}.md`, "daily", prevStr, "arrow-left", "left");
      const wDir = vp.mode === "para" ? "0-planning/2-weekly" : vp.dailyDir;
      if (this.app.vault.getAbstractFileByPath(`${wDir}/${weekStr}.md`)) {
        mkJump(`Week ${weekStr}`, `${wDir}/${weekStr}.md`, "weekly", weekStr, "calendar", "left");
      }
      mkJump(nextStr, `${vp.dailyDir}/${nextStr}.md`, "daily", nextStr, "arrow-right", "right");
    }

    // Structured Related Projects & Linked Goals cards (replaces legacy ObsiBrain dataview tables natively!)
    if (mode === "goal" || mode === "area") {
      if (mode === "area" && linkedGoals.length > 0) {
        const gSec = box.createDiv({ cls: "at-nw-rel-section" });
        gSec.createDiv({ cls: "at-nw-rel-head", text: `LINKED GOALS (${linkedGoals.length})` });
        const gList = gSec.createDiv({ cls: "at-nw-rel-list" });
        for (const g of linkedGoals.slice(0, 6)) {
          const row = gList.createEl("button", { cls: "at-nw-rel-row", attr: { type: "button" } });
          appendRowTitle(row, "star", g.name, "★");
          row.createSpan({ cls: "at-nw-rel-meta", text: g.status || "ongoing" });
          row.addEventListener("click", () => openNote(g.path));
        }
      }
      const pSec = box.createDiv({ cls: "at-nw-rel-section" });
      const doneProjs = linkedProjects.filter((p) => p.status === "completed" || (p.total > 0 && p.done >= p.total)).length;
      pSec.createDiv({
        cls: "at-nw-rel-head",
        text: linkedProjects.length > 0 ? `RELATED PROJECTS · ${doneProjs}/${linkedProjects.length} COMPLETE` : "RELATED PROJECTS",
      });
      if (linkedProjects.length > 0) {
        const pList = pSec.createDiv({ cls: "at-nw-rel-list" });
        for (const p of linkedProjects.slice(0, 8)) {
          const pPct = p.total > 0 ? Math.round((p.done / p.total) * 100) : 0;
          const row = pList.createEl("button", { cls: "at-nw-rel-row", attr: { type: "button" } });
          appendRowTitle(row, "layers", p.name, "◫");
          row.createSpan({
            cls: "at-nw-rel-meta",
            text: p.total > 0 ? `${p.done}/${p.total} · ${pPct}%` : p.status || "active",
          });
          row.addEventListener("click", () => openNote(p.path));
        }
      } else {
        pSec.createDiv({ cls: "at-nw-rel-empty", text: "No linked projects yet — add one below to build momentum." });
      }
    } else if (linkedGoals.length > 0 || linkedProjects.length > 0) {
      const chipsWrap = box.createDiv({ cls: "at-nw-chips" });
      for (const g of linkedGoals.slice(0, 6)) {
        const b = applyBtnIcon(
          chipsWrap.createEl("button", { cls: "at-nw-chip is-goal", attr: { type: "button" } }),
          "star",
          g.name,
          { size: 11.5, accent: true, fallback: `★ ${g.name}` }
        );
        b.addEventListener("click", () => openNote(g.path));
      }
      for (const p of linkedProjects.slice(0, 8)) {
        const sub = p.total > 0 ? ` (${p.done}/${p.total})` : "";
        const b = applyBtnIcon(
          chipsWrap.createEl("button", { cls: "at-nw-chip", attr: { type: "button" } }),
          "layers",
          `${p.name}${sub}`,
          { size: 11.5, fallback: `◫ ${p.name}${sub}` }
        );
        b.addEventListener("click", () => openNote(p.path));
      }
    }

    // Backlinks for Project notes
    if (mode === "project") {
      const backlinks = collectBacklinks();
      if (backlinks.length > 0) {
        const blRow = box.createDiv({ cls: "at-nw-chips" });
        blRow.createSpan({ cls: "at-nw-chip-lbl", text: "LINKED NOTES" });
        for (const bl of backlinks) {
          const b = blRow.createEl("button", { cls: "at-nw-chip", text: bl.name, attr: { type: "button" } });
          b.addEventListener("click", () => openNote(bl.path));
        }
      }
    }

    // Interactive Action Bar (Inline + Add Task, Focus Next, + New Project / + New Goal)
    const actions = box.createDiv({ cls: "at-nw-actions" });
    if (mode === "project" || mode === "daily" || mode === "goal") {
      const inp = actions.createEl("input", {
        cls: "at-nw-input",
        type: "text",
        placeholder: mode === "goal" ? "+ Add milestone and press Enter…" : "+ Add task and press Enter…",
      });
      const addB = applyBtnIcon(
        actions.createEl("button", { cls: "at-nw-btn accent", attr: { type: "button" } }),
        "plus",
        "Add",
        { size: 12, fallback: "+ Add" }
      );
      const commit = () => {
        const v = inp.value.trim();
        if (!v) return;
        inp.value = "";
        appendTaskToNote(v);
      };
      addB.addEventListener("click", commit);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commit();
        }
      });
    }

    if (firstOpenText) {
      const focusLbl = `Focus: ${firstOpenText.slice(0, 26)}${firstOpenText.length > 26 ? "…" : ""}`;
      const focusB = applyBtnIcon(
        actions.createEl("button", {
          cls: "at-nw-btn",
          attr: { type: "button", title: `Start ${this.settings.focusMinutes || 25}m Deep Focus on next action` },
        }),
        "timer",
        focusLbl,
        { size: 13, accent: true, fallback: focusLbl }
      );
      focusB.addEventListener("click", () => {
        const v = getStudioView();
        this.startFocusOnTask(firstOpenText, { path: file.path, file, line: firstOpenLine, text: firstOpenText }, v);
      });
    }

    if (mode === "project") {
      const logBtn = applyBtnIcon(
        actions.createEl("button", {
          cls: "at-nw-btn ghost",
          attr: { type: "button", title: "Append a dated decision or progress note to Decisions & Working Log" },
        }),
        "plus",
        "Log Note",
        { size: 12, fallback: "+ Log Note" }
      );
      logBtn.addEventListener("click", () => {
        const existing = box.querySelector(".at-nw-log-row");
        if (existing) {
          existing.remove();
          return;
        }
        const logRow = box.createDiv({ cls: "at-nw-actions at-nw-log-row" });
        const lInp = logRow.createEl("input", {
          cls: "at-nw-input",
          type: "text",
          placeholder: "Log a dated decision or update + Enter…",
        });
        const lSave = logRow.createEl("button", { cls: "at-nw-btn accent", text: "Save Entry", attr: { type: "button" } });
        const commitLog = () => {
          const val = lInp.value.trim();
          if (!val) return;
          appendDecisionLog(val);
        };
        lSave.addEventListener("click", commitLog);
        lInp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitLog();
          } else if (e.key === "Escape") {
            logRow.remove();
          }
        });
        lInp.focus();
      });
    }

    if (mode === "goal" || mode === "area") {
      const newProjB = applyBtnIcon(
        actions.createEl("button", { cls: "at-nw-btn accent", attr: { type: "button" } }),
        "plus",
        "Add Project",
        { size: 12, fallback: "+ Add Project" }
      );
      newProjB.addEventListener("click", () => {
        new AtelierProjectModal(
          this.app,
          getStudioView(),
          null,
          mode === "goal" ? { prelinkGoal: file.basename } : { prelinkArea: file.basename }
        ).open();
      });
    }
    if (mode === "area") {
      const newGoalB = applyBtnIcon(
        actions.createEl("button", { cls: "at-nw-btn", attr: { type: "button" } }),
        "plus",
        "Add Goal",
        { size: 12, fallback: "+ Add Goal" }
      );
      newGoalB.addEventListener("click", () => {
        new AtelierGoalModal(this.app, getStudioView(), null, { prelinkArea: file.basename }).open();
      });
    }
  },
});
