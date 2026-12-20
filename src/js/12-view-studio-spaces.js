/* ==========================================================================
 * THE ATELIER — Studio Spaces: Shared Display Grammar & Gallery Moodboards
 * Module: src/js/12-view-studio-spaces.js
 * ==========================================================================
 *
 * Responsibility:
 *   1. Shared Display Grammar primitives (29f-display-grammar.css) reused across
 *      Gallery, Media Manager (12d), and Bookmarks (12f):
 *        _mountAtPopover, _dgSegRow, _dgMenuItem, _dgLayoutSwitch, _galleryModeSwitch
 *   2. Visual Gallery & Curated Moodboards space:
 *        - Gallery state, favorites, board membership, metadata, board rename & export
 *        - Batch selection & floating batch action bar (renderGalleryBatchBar)
 *        - Fullscreen Lightbox inspector (openGalleryLightbox) & drag-drop upload
 *        - Masonry / Grid / Cinema layouts & Moodboards / Manage views (renderGallery)
 *
 * Companion Space Modules (auto-concatenated in numeric order by build.mjs):
 *   - 12b-view-studio-memos.js         — Native Jots / Memos stream
 *   - 12c-view-studio-profile.js       — Unified User Profile & Atelier Wrapped
 *   - 12d-view-studio-media.js         — Clean Media Manager (Manage mode)
 *   - 12e-view-studio-habits.js        — Native Habit Tracker grid & Rest Mode
 *   - 12f-view-studio-bookmarks.js     — Bookmarks Cosmos & Browser Clipper modal
 *   - 12g-view-studio-homelab-email.js — Homelab Services Ops & Email Inbox Triage
 *
 * Dependencies:
 *   - AtelierStudioView (07-view-studio-shell.js)
 *   - CORE gallery helpers (02-core.js, 02b-gallery-core.js, 02t-optical-covers-core.js)
 *   - Icon & UI helpers (01b-icons.js, 03d-scroll-edge-fade.js, 03j-space-guided-setup.js)
 * ========================================================================== */

(function registerStudioSpacesGalleryMethods() {
  class _StudioSpacesGalleryMethods {
  /* ------------------------------------------------------------------
     Shared Display Grammar (29f-display-grammar.css)
     One calm popover, one cycling layout icon, one segmented row —
     reused by Gallery, Media Manager and Bookmarks (and collections-b).
     ------------------------------------------------------------------ */
  _mountAtPopover(host, opts = {}) {
    const key = String(opts.key || "pop");
    const stateKey = `_atPopOpen_${key}`;
    const open = Boolean(this[stateKey]);
    const wrap = host.createDiv({
      cls: `at-display-wrap at-dg-pop${opts.wrapCls ? ` ${opts.wrapCls}` : ""}${open ? " is-open" : ""}`,
      attr: { "data-dg-pop": key },
    });
    const btn = wrap.createEl("button", {
      cls: `at-action-btn at-dg-pop-btn${opts.label ? " at-display-btn" : " at-dg-icon-btn"}${opts.btnCls ? ` ${opts.btnCls}` : ""}${open ? " is-active" : ""}`,
      attr: Object.assign(
        {
          type: "button",
          "aria-haspopup": "dialog",
          "aria-expanded": String(open),
          "aria-label": opts.ariaLabel || opts.label || "More",
          title: opts.title || opts.ariaLabel || opts.label || "More",
        },
        opts.btnAttr || {}
      ),
    });
    if (opts.label) {
      setAtButtonContent(btn, opts.icon || "sliders", opts.label, { size: 12.5, accent: open || Boolean(opts.accent) });
    } else {
      mountAtIcon(btn, opts.icon || "more", { size: 15, accent: Boolean(opts.accent) });
    }
    if (opts.badge) btn.createSpan({ cls: "at-dg-pop-badge", attr: { "aria-hidden": "true" } });
    const menu = wrap.createDiv({
      cls: `at-display-menu at-dg-menu${opts.menuCls ? ` ${opts.menuCls}` : ""}`,
      attr: { role: "dialog", "aria-label": opts.ariaLabel || opts.label || "Options" },
    });

    let detach = null;
    const close = (restoreFocus = false) => {
      this[stateKey] = false;
      if (wrap.isConnected) {
        wrap.removeClass("is-open");
        btn.removeClass("is-active");
        btn.setAttribute("aria-expanded", "false");
      }
      if (typeof detach === "function") detach();
      if (restoreFocus) btn.focus?.({ preventScroll: true });
    };
    if (opts.label && opts.showClose !== false) {
      const mHead = menu.createDiv({ cls: "at-dg-menu-head" });
      mHead.createSpan({ cls: "at-dg-menu-title", text: opts.label });
      const mClose = mHead.createEl("button", {
        cls: "at-dg-menu-close",
        attr: { type: "button", "aria-label": `Close ${String(opts.label).toLowerCase()} menu`, title: "Close" },
      });
      mountAtIcon(mClose, "close", { size: 12 });
      mClose.addEventListener("click", (e) => {
        e.stopPropagation();
        close(true);
      });
    }
    const attach = () => {
      if (typeof detach === "function") detach();
      const onDoc = (ev) => {
        if (!wrap.isConnected || !wrap.contains(ev.target)) close();
      };
      const onKey = (ev) => {
        if (ev.key === "Escape") {
          close();
          btn.focus?.({ preventScroll: true });
        }
      };
      const t = setTimeout(() => {
        if (!wrap.isConnected || !wrap.hasClass("is-open")) return;
        document.addEventListener("click", onDoc);
        document.addEventListener("keydown", onKey);
      }, 0);
      let unreg = null;
      detach = () => {
        clearTimeout(t);
        document.removeEventListener("click", onDoc);
        document.removeEventListener("keydown", onKey);
        if (typeof unreg === "function") unreg();
        unreg = null;
        detach = null;
      };
      if (typeof this._registerCleanup === "function") unreg = this._registerCleanup(detach);
    };
    // keepOpen(): re-open this popover after the next render (segmented choices re-render the view)
    const keepOpen = () => {
      this[stateKey] = true;
    };
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !wrap.hasClass("is-open");
      this[stateKey] = willOpen;
      wrap.toggleClass("is-open", willOpen);
      btn.toggleClass("is-active", willOpen);
      btn.setAttribute("aria-expanded", String(willOpen));
      if (willOpen) attach();
      else close();
    });
    menu.addEventListener("click", (e) => e.stopPropagation());
    if (typeof opts.build === "function") opts.build(menu, close, keepOpen);
    if (open) attach();
    return { wrap, btn, menu, close, keepOpen };
  }

  _dgSegRow(menu, label, items = [], activeId = "", onPick = null, opts = {}) {
    const sec = menu.createDiv({ cls: "at-display-sec at-dg-sec" });
    if (label) sec.createDiv({ cls: "at-display-sec-lbl", text: label });
    const row = sec.createDiv({ cls: "at-display-seg-row at-dg-seg-row", attr: { role: "radiogroup", "aria-label": label || "Options" } });
    for (const it of items) {
      const active = String(activeId) === String(it.id);
      const b = row.createEl("button", {
        cls: `at-display-seg-btn${active ? " is-active" : ""}`,
        text: it.label,
        attr: Object.assign(
          { type: "button", role: "radio", "aria-checked": String(active), "aria-pressed": String(active) },
          opts.dataAttr ? { [opts.dataAttr]: String(it.id) } : {},
          it.attr || {}
        ),
      });
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        if (typeof onPick === "function") onPick(it.id, e);
      });
    }
    return sec;
  }

  _dgMenuItem(menu, icon, label, onClick, opts = {}) {
    const b = menu.createEl("button", {
      cls: `at-dg-item${opts.cls ? ` ${opts.cls}` : ""}${opts.active ? " is-active" : ""}`,
      attr: Object.assign({ type: "button", role: "menuitem" }, opts.attr || {}),
    });
    const ico = b.createSpan({ cls: "at-dg-item-ico", attr: { "aria-hidden": "true" } });
    mountAtIcon(ico, icon || "arrow-right", { size: 13, accent: Boolean(opts.active) });
    b.createSpan({ cls: "at-dg-item-lbl", text: label });
    if (opts.meta) b.createSpan({ cls: "at-dg-item-meta", text: String(opts.meta) });
    b.addEventListener("click", (e) => {
      e.stopPropagation();
      onClick?.(e);
    });
    return b;
  }

  /**
   * One quiet icon represents the active layout and advances to the next one
   * when activated. The icon morphs on the render that follows a pick, while
   * the space-specific class/data hooks keep walkthroughs and audits stable.
   */
  _renderCyclingLayoutSwitch(host, items = [], activeId = "", onPick = null, opts = {}) {
    const list = (Array.isArray(items) ? items : []).filter((it) => it && it.id != null);
    if (!list.length) return null;
    let idx = list.findIndex((it) => String(it.id) === String(activeId));
    if (idx < 0) idx = 0;
    const current = list[idx];
    const next = list[(idx + 1) % list.length];
    const morphKey = opts.morphKey || "layout";
    const morphToken = `${morphKey}:${String(current.id)}`;
    const morphing = this._layoutCycleMorph === morphToken;
    if (morphing) this._layoutCycleMorph = "";

    const isSwitch = opts.role === "switch";
    const labelFor =
      typeof opts.label === "function" ? opts.label : (it) => String(it.label || it.id);
    const currentLabel = labelFor(current, idx);
    const nextLabel = labelFor(next, (idx + 1) % list.length);
    const ariaLabel = isSwitch
      ? opts.ariaLabel || currentLabel
      : `${opts.ariaLabel || "Layout"}: ${currentLabel}. Switch to ${nextLabel}`;
    const title =
      typeof opts.title === "function"
        ? opts.title(current, next)
        : `Switch to ${nextLabel}`;
    const attrs = Object.assign(
      {
        type: "button",
        role: isSwitch ? "switch" : "button",
        "aria-label": ariaLabel,
        title,
        "data-current-layout": String(current.id),
        "data-next-layout": String(next.id),
      },
      opts.attr || {}
    );
    if (isSwitch) {
      attrs["aria-checked"] = String(
        typeof opts.checked === "function" ? Boolean(opts.checked(current)) : current.id === activeId
      );
    }
    const dataAttrs = Array.isArray(opts.dataAttr)
      ? opts.dataAttr
      : opts.dataAttr
      ? [opts.dataAttr]
      : [];
    for (const key of dataAttrs) attrs[key] = String(current.id);

    const btn = host.createEl("button", {
      cls: `at-layout-cycle${opts.compact ? " is-compact" : ""}${
        opts.cls ? ` ${opts.cls}` : ""
      }${morphing ? " is-morphing" : ""}`,
      attr: attrs,
    });
    const iconHost = btn.createSpan({
      cls: `at-layout-cycle-icon${opts.iconCls ? ` ${opts.iconCls}` : ""}`,
      attr: { "aria-hidden": "true" },
    });
    mountAtIcon(iconHost, current.icon || "layout-grid", {
      size: opts.compact ? 12.5 : opts.iconSize || 14,
      accent: true,
    });
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (list.length < 2 || typeof onPick !== "function") return;
      this._layoutCycleMorph = `${morphKey}:${String(next.id)}`;
      onPick(next.id, e, next);
    });
    return btn;
  }

  _dgLayoutSwitch(host, items = [], activeId = "", onPick = null, opts = {}) {
    return this._renderCyclingLayoutSwitch(host, items, activeId, onPick, {
      ...opts,
      morphKey: opts.morphKey || opts.dataAttr || opts.cls || "layout",
    });
  }

  _galleryModeSwitch(host, mode = "moodboard", opts = {}) {
    const seg = host.createDiv({ cls: "at-seg-group at-gal-mode-seg", attr: { role: "tablist", "aria-label": "Gallery mode" } });
    const mk = (id, label, extraCls, onClick) => {
      const on = mode === id;
      const b = seg.createEl("button", {
        cls: `at-seg-btn${extraCls ? ` ${extraCls}` : ""}${on ? " active" : ""}`,
        text: label,
        attr: { type: "button", role: "tab", "aria-selected": String(on), "data-gallery-mode": id },
      });
      b.addEventListener("click", () => {
        if (on) return;
        this.plugin.playSound?.("click");
        onClick();
      });
      return b;
    };
    mk("moodboard", "Moodboard", opts.moodboardCls || "", () => {
      this._galleryManageMode = false;
      this._mediaInspectorPath = "";
      this.invalidateCache?.(false, "", true);
      if (this.activeTab !== "gallery") {
        if (typeof this.navigateToTab === "function") {
          this.navigateToTab("gallery", { preserveScroll: false });
          return;
        }
        this.activeTab = "gallery";
      }
      this.render({ preserveScroll: false });
    });
    mk("manage", "Manage", "at-gal-manage-btn", () => {
      this._galleryManageMode = true;
      this.render({ preserveScroll: false });
    });
    return seg;
  }

  toggleGalleryFavorite(mediaPath) {
    const s = this.plugin.settings;
    if (!Array.isArray(s.galleryFavorites)) s.galleryFavorites = [];
    const idx = s.galleryFavorites.indexOf(mediaPath);
    let fav = false;
    if (idx >= 0) s.galleryFavorites.splice(idx, 1);
    else {
      s.galleryFavorites.push(mediaPath);
      fav = true;
    }
    this.plugin.saveSettings();
    return fav;
  }

  toggleGalleryBoardItem(boardName, mediaPath) {
    const s = this.plugin.settings;
    if (!s.galleryBoards || typeof s.galleryBoards !== "object") s.galleryBoards = {};
    if (!Array.isArray(s.galleryBoards[boardName])) s.galleryBoards[boardName] = [];
    const arr = s.galleryBoards[boardName];
    const idx = arr.indexOf(mediaPath);
    let added = false;
    if (idx >= 0) arr.splice(idx, 1);
    else {
      arr.push(mediaPath);
      added = true;
    }
    this.plugin.saveSettings();
    return added;
  }

  async toggleGalleryShelfPin(boardName) {
    const cleanName = String(boardName || "").trim();
    if (!cleanName || cleanName === "all" || cleanName === "favorites") {
      return { pinned: false, full: false };
    }
    const s = this.plugin.settings;
    const pins = CORE.getGalleryShelfPins(s.galleryMeta);
    const existingIdx = pins.indexOf(cleanName);
    if (existingIdx >= 0) {
      pins.splice(existingIdx, 1);
      s.galleryMeta = CORE.setGalleryShelfPins(s.galleryMeta, pins);
      await this.plugin.saveSettings();
      return { pinned: false, full: false };
    }
    if (pins.length >= 8) return { pinned: false, full: true };
    pins.push(cleanName);
    s.galleryMeta = CORE.setGalleryShelfPins(s.galleryMeta, pins);
    await this.plugin.saveSettings();
    return { pinned: true, full: false };
  }

  async moveGalleryBoardItem(boardName, fromPath, toPath, position = "before") {
    const s = this.plugin.settings;
    if (!s.galleryBoards || !Array.isArray(s.galleryBoards[boardName])) return false;
    const next = CORE.reorderGalleryBoardItems(s.galleryBoards[boardName], fromPath, toPath, position);
    if (JSON.stringify(next) === JSON.stringify(s.galleryBoards[boardName])) return false;
    s.galleryBoards[boardName] = next;
    await this.plugin.saveSettings();
    return true;
  }

  getGalleryItemMeta(mediaPath) {
    if (
      !mediaPath ||
      mediaPath === "__boards" ||
      String(mediaPath).startsWith("__") ||
      (typeof CORE.isGalleryReservedMetaKey === "function" && CORE.isGalleryReservedMetaKey(mediaPath))
    ) {
      return null;
    }
    const s = this.plugin.settings;
    if (!s.galleryMeta || typeof s.galleryMeta !== "object") return null;
    return s.galleryMeta[mediaPath] || null;
  }

  async updateGalleryItemMeta(mediaPath, patch = {}) {
    if (
      !mediaPath ||
      mediaPath === "__boards" ||
      String(mediaPath).startsWith("__") ||
      (typeof CORE.isGalleryReservedMetaKey === "function" && CORE.isGalleryReservedMetaKey(mediaPath))
    ) {
      return null;
    }
    const s = this.plugin.settings;
    if (!s.galleryMeta || typeof s.galleryMeta !== "object") s.galleryMeta = {};
    const prev = s.galleryMeta[mediaPath] || {};
    const next =
      typeof CORE.mergeGalleryItemMeta === "function"
        ? CORE.mergeGalleryItemMeta(prev, patch)
        : Object.assign({}, prev, patch);
    if (!next) delete s.galleryMeta[mediaPath];
    else s.galleryMeta[mediaPath] = next;
    await this.plugin.saveSettings();
    return next;
  }

  async renameGalleryBoard(oldName, newName) {
    const fromKey = String(oldName || "").trim();
    const toKey = String(newName || "").trim();
    if (!fromKey || !toKey || fromKey === toKey) {
      this._renamingGalleryBoard = false;
      this.render({ preserveScroll: true });
      return false;
    }
    const lowerTo = toKey.toLowerCase();
    if (lowerTo === "all" || lowerTo === "favorites") {
      new Notice(`"${toKey}" is a reserved board name.`);
      return false;
    }
    const s = this.plugin.settings;
    if (!s.galleryBoards || typeof s.galleryBoards !== "object") s.galleryBoards = {};
    if (
      Object.prototype.hasOwnProperty.call(s.galleryBoards, toKey) &&
      toKey !== fromKey
    ) {
      new Notice(`A board named "${toKey}" already exists.`);
      return false;
    }
    const nextBoards = {};
    for (const k of Object.keys(s.galleryBoards)) {
      if (k === fromKey) {
        nextBoards[toKey] = Array.isArray(s.galleryBoards[k]) ? s.galleryBoards[k].slice() : [];
      } else {
        nextBoards[k] = s.galleryBoards[k];
      }
    }
    if (!Object.prototype.hasOwnProperty.call(nextBoards, toKey)) {
      nextBoards[toKey] = [];
    }
    s.galleryBoards = nextBoards;
    if (typeof CORE.renameGalleryBoardMeta === "function") {
      s.galleryMeta = CORE.renameGalleryBoardMeta(s.galleryMeta, fromKey, toKey);
    }
    if (this.galleryBoard === fromKey) this.galleryBoard = toKey;
    this._renamingGalleryBoard = false;
    await this.plugin.saveSettings();
    new Notice(`Renamed board → "${toKey}"`);
    this.render({ preserveScroll: true });
    return true;
  }

  async exportGalleryCollection(format = "md", opts = {}) {
    const title = String(opts?.title || "Moodboard").trim() || "Moodboard";
    const items = Array.isArray(opts?.items) ? opts.items : [];
    const description = String(opts?.description || "").trim();
    if (items.length === 0) {
      new Notice("Add at least one item before exporting.");
      return "";
    }
    const s = this.plugin.settings;
    const vp =
      typeof this._getVaultPaths === "function"
        ? this._getVaultPaths()
        : typeof CORE.getVaultPaths === "function"
          ? CORE.getVaultPaths(this.app, s)
          : CORE.detectVaultPaths(this.app.vault.getMarkdownFiles().map((f) => f.path), s.vaultPaths);
    const boardsDir = vp.mode === "para" ? "3-resources/Moodboards" : "Moodboards";
    await this.app.vault.adapter.mkdir(boardsDir).catch(() => {});

    const slug =
      typeof CORE.sanitizeGalleryFileSlug === "function"
        ? CORE.sanitizeGalleryFileSlug(title)
        : title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "moodboard";
    const isCanvas = format === "canvas";
    const ext = isCanvas ? "canvas" : "md";
    let outPath = `${boardsDir}/${slug}.${ext}`;
    let suffix = 2;
    while (
      this.app.vault.getAbstractFileByPath(outPath) ||
      (await this.app.vault.adapter.exists(outPath).catch(() => false))
    ) {
      outPath = `${boardsDir}/${slug}-${suffix}.${ext}`;
      suffix += 1;
    }

    const todayStr =
      typeof window !== "undefined" && typeof window.moment === "function"
        ? window.moment().format("YYYY-MM-DD")
        : new Date().toISOString().slice(0, 10);
    const exportOpts = {
      description,
      created: todayStr,
      galleryMeta: s.galleryMeta && typeof s.galleryMeta === "object" ? s.galleryMeta : {},
    };
    const content = isCanvas
      ? `${JSON.stringify(CORE.buildGalleryBoardCanvas(title, items, exportOpts), null, 2)}\n`
      : CORE.buildGalleryBoardMarkdown(title, items, exportOpts);

    this.plugin.recordSelfWrite(outPath);
    let createdFile = null;
    try {
      createdFile = await this.app.vault.create(outPath, content);
    } catch (_) {
      await this.app.vault.adapter.write(outPath, content);
      createdFile = this.app.vault.getAbstractFileByPath(outPath);
    }
    this.invalidateCache(true, outPath, false);
    new Notice(`Exported ${isCanvas ? "Canvas" : "Note"} → ${outPath}`);
    try {
      if (createdFile) {
        const leaf = this.app.workspace.getLeaf("tab");
        await leaf.openFile(createdFile);
      } else {
        await this.openPath(outPath, true);
      }
    } catch (_) {}
    return outPath;
  }

  selectAllVisibleGallery() {
    if (!this._selectedGalleryPaths) this._selectedGalleryPaths = new Set();
    const list = Array.isArray(this._galleryFilteredItems) ? this._galleryFilteredItems : [];
    for (const m of list) {
      if (m && m.path) this._selectedGalleryPaths.add(m.path);
    }
    if (list.length > 0) this.gallerySelectMode = true;
    if (typeof this._syncGallerySelectionUi === "function") {
      this._syncGallerySelectionUi();
    } else {
      this.render({ preserveScroll: true });
    }
    if (list.length > 0) {
      this.announceGalleryStatus(`Selected all ${list.length} visible visuals`);
    }
  }

  clearGallerySelection() {
    if (this._selectedGalleryPaths) this._selectedGalleryPaths.clear();
    this.gallerySelectMode = false;
    this._galleryLastSelectIdx = -1;
    this._galleryBatchNewBoard = false;
    if (typeof this._syncGallerySelectionUi === "function") {
      this._syncGallerySelectionUi();
    } else {
      this.render({ preserveScroll: true });
    }
    this.announceGalleryStatus("Selection cleared");
  }

  renderGalleryBatchBar(hostEl, { filtered = [], allMedia = [], assetMetaByPath = new Map() } = {}) {
    if (!hostEl) return;
    hostEl.empty();
    const s = this.plugin.settings;
    const favSet = new Set(Array.isArray(s.galleryFavorites) ? s.galleryFavorites : []);
    const boards = s.galleryBoards && typeof s.galleryBoards === "object" ? s.galleryBoards : {};
    const byPath = new Map();
    for (const m of allMedia) {
      if (m && m.path) byPath.set(m.path, m);
    }

    const selSet = this._selectedGalleryPaths || new Set();
    const orderedSelected = [];
    const seenSel = new Set();
    for (const m of filtered) {
      if (m && m.path && selSet.has(m.path) && !seenSel.has(m.path)) {
        seenSel.add(m.path);
        orderedSelected.push(m);
      }
    }
    for (const p of selSet) {
      if (!seenSel.has(p) && byPath.has(p)) {
        seenSel.add(p);
        orderedSelected.push(byPath.get(p));
      }
    }

    if (orderedSelected.length === 0) {
      hostEl.hidden = true;
      hostEl.removeClass("is-open");
      this.contentEl?.removeClass?.("has-gal-batch-bar");
      return;
    }

    hostEl.hidden = false;
    hostEl.addClass("is-open");
    this.contentEl?.addClass?.("has-gal-batch-bar");
    const selectedPaths = orderedSelected.map((m) => m.path);
    const bar = hostEl.createDiv({
      cls: "at-gal-batch-bar",
      attr: {
        role: "toolbar",
        "aria-label": "Gallery batch actions",
        focusgroup: "toolbar wrap",
      },
    });

    // Lead cluster: count + All + Clear
    const lead = bar.createDiv({ cls: "at-gal-batch-lead" });
    lead.createSpan({
      cls: "at-gal-batch-count",
      text: `${selectedPaths.length} selected`,
    });

    const allBtn = lead.createEl("button", {
      cls: "at-mini-btn ghost at-gal-batch-all",
      text: "All",
      attr: { type: "button", "data-batch-action": "select-all", title: `Select all ${filtered.length} visible visuals` },
    });
    allBtn.addEventListener("click", () => this.selectAllVisibleGallery());

    const clrBtn = lead.createEl("button", {
      cls: "at-mini-btn ghost at-gal-batch-clear",
      text: "Clear",
      attr: { type: "button", "data-batch-action": "clear", title: "Clear selection (Esc)" },
    });
    clrBtn.addEventListener("click", () => this.clearGallerySelection());

    // Inline batch tagging cluster
    const tagWrap = bar.createDiv({ cls: "at-gal-batch-tags-wrap" });
    const tagInp = tagWrap.createEl("input", {
      cls: "at-inline-input at-gal-batch-tag-inp",
      type: "text",
      placeholder: "+ Tag",
      attr: { "aria-label": "Add tag to selected media" },
    });
    const tagAddBtn = tagWrap.createEl("button", {
      cls: "at-mini-btn at-gal-batch-tag-add",
      text: "Add",
      attr: { type: "button", "data-batch-action": "add-tag", title: "Apply tags to selected visuals" },
    });
    const commitBatchTag = async () => {
      const raw = tagInp.value.trim();
      if (!raw) return;
      const incoming =
        typeof CORE.normalizeObsidianTags === "function"
          ? CORE.normalizeObsidianTags(raw)
          : raw.split(/[,;\s]+/).map((t) => t.replace(/^#+/, "").trim()).filter(Boolean);
      if (incoming.length === 0) {
        new Notice("Enter a valid tag name.");
        return;
      }
      s.galleryMeta = CORE.applyGalleryBatchTags(s.galleryMeta, selectedPaths, { addTags: incoming });
      await this.plugin.saveSettings();
      tagInp.value = "";
      const tagMsg = `Tagged ${selectedPaths.length} item${selectedPaths.length === 1 ? "" : "s"} with ${incoming.map((t) => `#${t}`).join(" ")}`;
      this.announceGalleryStatus(tagMsg);
      new Notice(tagMsg);
      this.render({ preserveScroll: true });
    };
    tagAddBtn.addEventListener("click", commitBatchTag);
    tagInp.addEventListener("keydown", (e) => {
      e.stopPropagation();
      if (e.key === "Enter") {
        e.preventDefault();
        commitBatchTag();
      } else if (e.key === "Escape") {
        e.preventDefault();
        tagInp.blur();
      }
    });

    // Common-tag removal pills shared by all selected items
    let commonTags = [];
    if (orderedSelected.length > 0) {
      const getTagsFor = (m) => {
        const info = assetMetaByPath.get(m.path);
        if (info && Array.isArray(info.tags)) return info.tags;
        const rawMeta = this.getGalleryItemMeta(m.path);
        return Array.isArray(rawMeta?.tags) ? rawMeta.tags : [];
      };
      commonTags = getTagsFor(orderedSelected[0]).slice();
      for (let i = 1; i < orderedSelected.length && commonTags.length > 0; i++) {
        const nextSet = new Set(getTagsFor(orderedSelected[i]).map((t) => t.toLowerCase()));
        commonTags = commonTags.filter((t) => nextSet.has(t.toLowerCase()));
      }
    }
    if (commonTags.length > 0) {
      const commonWrap = bar.createDiv({ cls: "at-gal-batch-common-tags" });
      for (const tg of commonTags.slice(0, 5)) {
        const rmBtn = commonWrap.createEl("button", {
          cls: "at-gal-batch-tag-rm",
          attr: {
            type: "button",
            "data-remove-tag": tg,
            title: `Remove #${tg} from selected`,
            "aria-label": `Remove tag ${tg} from selected`,
          },
        });
        rmBtn.createSpan({ text: `#${tg}` });
        mountAtIcon(rmBtn, "close", { size: 9.5 });
        rmBtn.addEventListener("click", async () => {
          s.galleryMeta = CORE.applyGalleryBatchTags(s.galleryMeta, selectedPaths, { removeTags: [tg] });
          await this.plugin.saveSettings();
          const rmMsg = `Removed #${tg} from ${selectedPaths.length} item${selectedPaths.length === 1 ? "" : "s"}`;
          this.announceGalleryStatus(rmMsg);
          new Notice(rmMsg);
          this.render({ preserveScroll: true });
        });
      }
    }

    // Batch actions cluster: Favorite, Board picker, Remove from board, Copy, Export
    const acts = bar.createDiv({ cls: "at-gal-batch-acts" });

    const allFav = selectedPaths.every((p) => favSet.has(p));
    const favBtn = acts.createEl("button", {
      cls: `at-mini-btn${allFav ? " active" : " ghost"} at-gal-batch-fav`,
      attr: {
        type: "button",
        "data-batch-action": "favorite",
        "aria-pressed": allFav ? "true" : "false",
        title: allFav ? "Unfavorite selected visuals" : "Favorite selected visuals",
      },
    });
    setAtButtonContent(favBtn, allFav ? "star-filled" : "star", allFav ? "Unfavorite" : "Favorite", {
      size: 12,
      filled: allFav,
    });
    favBtn.addEventListener("click", async () => {
      if (!Array.isArray(s.galleryFavorites)) s.galleryFavorites = [];
      if (allFav) {
        const dropSet = new Set(selectedPaths);
        s.galleryFavorites = s.galleryFavorites.filter((p) => !dropSet.has(p));
      } else {
        const curSet = new Set(s.galleryFavorites);
        for (const p of selectedPaths) {
          if (!curSet.has(p)) {
            curSet.add(p);
            s.galleryFavorites.push(p);
          }
        }
      }
      await this.plugin.saveSettings();
      const favMsg = allFav
        ? `Removed ${selectedPaths.length} from Favorites`
        : `Favorited ${selectedPaths.length} visual${selectedPaths.length === 1 ? "" : "s"}`;
      this.announceGalleryStatus(favMsg);
      new Notice(favMsg);
      this.render({ preserveScroll: true });
    });

    // Board picker or inline new board creator
    const boardNames = Object.keys(boards);
    if (this._galleryBatchNewBoard) {
      const nbWrap = acts.createDiv({ cls: "at-gal-batch-nb-wrap" });
      const nbInp = nbWrap.createEl("input", {
        cls: "at-inline-input at-gal-batch-new-board-inp",
        type: "text",
        placeholder: "Board name...",
        attr: { "aria-label": "New board name" },
      });
      const nbSave = nbWrap.createEl("button", {
        cls: "at-mini-btn active",
        text: "Pin",
        attr: { type: "button" },
      });
      const nbCancel = nbWrap.createEl("button", {
        cls: "at-mini-btn ghost",
        attr: { type: "button", "aria-label": "Cancel new board" },
      });
      mountAtIcon(nbCancel, "close", { size: 10.5 });
      const commitNewBoardPin = async () => {
        const bn = nbInp.value.trim();
        this._galleryBatchNewBoard = false;
        if (!bn) {
          this.renderGalleryBatchBar(hostEl, { filtered, allMedia, assetMetaByPath });
          return;
        }
        const low = bn.toLowerCase();
        if (low === "all" || low === "favorites") {
          new Notice(`"${bn}" is a reserved board name.`);
          this.renderGalleryBatchBar(hostEl, { filtered, allMedia, assetMetaByPath });
          return;
        }
        if (!s.galleryBoards || typeof s.galleryBoards !== "object") s.galleryBoards = {};
        if (!Array.isArray(s.galleryBoards[bn])) s.galleryBoards[bn] = [];
        const existingSet = new Set(s.galleryBoards[bn]);
        for (const p of selectedPaths) {
          if (!existingSet.has(p)) {
            existingSet.add(p);
            s.galleryBoards[bn].push(p);
          }
        }
        await this.plugin.saveSettings();
        new Notice(`Pinned ${selectedPaths.length} item${selectedPaths.length === 1 ? "" : "s"} to "${bn}"`);
        this.render({ preserveScroll: true });
      };
      nbSave.addEventListener("click", commitNewBoardPin);
      nbCancel.addEventListener("click", () => {
        this._galleryBatchNewBoard = false;
        this.renderGalleryBatchBar(hostEl, { filtered, allMedia, assetMetaByPath });
      });
      nbInp.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          commitNewBoardPin();
        } else if (e.key === "Escape") {
          e.preventDefault();
          this._galleryBatchNewBoard = false;
          this.renderGalleryBatchBar(hostEl, { filtered, allMedia, assetMetaByPath });
        }
      });
    } else {
      const boardSel = acts.createEl("select", {
        cls: "at-lib-sort at-gal-batch-board-sel",
        attr: { "aria-label": "Add selected to board", "data-batch-action": "board-select" },
      });
      boardSel.createEl("option", { value: "", text: "Board..." });
      for (const bName of boardNames) {
        boardSel.createEl("option", { value: `pin:${bName}`, text: bName });
      }
      boardSel.createEl("option", { value: "__new__", text: "+ New board..." });
      boardSel.addEventListener("change", async () => {
        const v = boardSel.value;
        boardSel.value = "";
        if (!v) return;
        if (v === "__new__") {
          this._galleryBatchNewBoard = true;
          this.renderGalleryBatchBar(hostEl, { filtered, allMedia, assetMetaByPath });
          setTimeout(() => hostEl.querySelector(".at-gal-batch-new-board-inp")?.focus(), 20);
          return;
        }
        if (v.startsWith("pin:")) {
          const bName = v.slice(4);
          if (!s.galleryBoards || typeof s.galleryBoards !== "object") s.galleryBoards = {};
          if (!Array.isArray(s.galleryBoards[bName])) s.galleryBoards[bName] = [];
          const bSet = new Set(s.galleryBoards[bName]);
          let added = 0;
          for (const p of selectedPaths) {
            if (!bSet.has(p)) {
              bSet.add(p);
              s.galleryBoards[bName].push(p);
              added += 1;
            }
          }
          await this.plugin.saveSettings();
          new Notice(
            added > 0
              ? `Pinned ${added} item${added === 1 ? "" : "s"} to "${bName}"`
              : `All selected items are already in "${bName}"`
          );
          this.render({ preserveScroll: true });
        }
      });
    }

    if (this.galleryBoard !== "all" && this.galleryBoard !== "favorites" && Array.isArray(boards[this.galleryBoard])) {
      const activeBoardName = this.galleryBoard;
      const rmBoardBtn = acts.createEl("button", {
        cls: "at-mini-btn ghost at-gal-batch-board-rm",
        attr: {
          type: "button",
          "data-batch-action": "remove-from-board",
          title: `Remove selected from "${activeBoardName}"`,
          "aria-label": `Remove from ${activeBoardName}`,
        },
      });
      setAtButtonContent(rmBoardBtn, "close", `Remove from "${activeBoardName}"`, { size: 10.5 });
      rmBoardBtn.addEventListener("click", async () => {
        const dropSet = new Set(selectedPaths);
        s.galleryBoards[activeBoardName] = (s.galleryBoards[activeBoardName] || []).filter((p) => !dropSet.has(p));
        for (const p of selectedPaths) this._selectedGalleryPaths.delete(p);
        if (this._selectedGalleryPaths.size === 0) this.gallerySelectMode = false;
        await this.plugin.saveSettings();
        new Notice(`Removed ${selectedPaths.length} from "${activeBoardName}"`);
        this.render({ preserveScroll: true });
      });
    }

    // Copy Markdown embeds
    const copyBtn = acts.createEl("button", {
      cls: "at-mini-btn ghost at-gal-batch-copy",
      attr: {
        type: "button",
        "data-batch-action": "copy",
        title: "Copy newline-separated ![[...]] embeds",
      },
    });
    setAtButtonContent(copyBtn, "copy", "Copy ![[...]]", { size: 11.5 });
    copyBtn.addEventListener("click", async () => {
      const txt = selectedPaths.map((p) => `![[${p}]]`).join("\n");
      try {
        await navigator.clipboard.writeText(txt);
        new Notice(`Copied ${selectedPaths.length} Markdown embed${selectedPaths.length === 1 ? "" : "s"}`);
      } catch (_) {
        new Notice(`Prepared ${selectedPaths.length} embed${selectedPaths.length === 1 ? "" : "s"}`);
      }
    });

    // Export selection (.md and .canvas)
    const selTitle =
      this.galleryBoard === "favorites"
        ? "Favorites Selection"
        : this.galleryBoard !== "all"
          ? `${this.galleryBoard} Selection`
          : "Gallery Selection";
    const selDesc =
      this.galleryBoard !== "all" && typeof CORE.getGalleryBoardMeta === "function"
        ? CORE.getGalleryBoardMeta(s.galleryMeta, this.galleryBoard).description
        : "";

    const expMdBtn = acts.createEl("button", {
      cls: "at-mini-btn ghost at-gal-batch-export-md",
      attr: {
        type: "button",
        "data-batch-action": "export-md",
        title: "Export selection as Markdown note (.md)",
      },
    });
    setAtButtonContent(expMdBtn, "script", "Note", { size: 11.5 });
    expMdBtn.addEventListener("click", () =>
      this.exportGalleryCollection("md", { title: selTitle, items: orderedSelected, description: selDesc })
    );

    const expCanvasBtn = acts.createEl("button", {
      cls: "at-mini-btn at-gal-batch-export-canvas",
      attr: {
        type: "button",
        "data-batch-action": "export-canvas",
        title: "Export selection as Obsidian Canvas (.canvas)",
      },
    });
    setAtButtonContent(expCanvasBtn, "canvas", "Canvas", { size: 11.5 });
    expCanvasBtn.addEventListener("click", () =>
      this.exportGalleryCollection("canvas", { title: selTitle, items: orderedSelected, description: selDesc })
    );

    // Roving-tabindex toolbar fallback when native focusgroup is unavailable
    if (typeof HTMLElement !== "undefined" && !("focusGroup" in HTMLElement.prototype)) {
      const getToolbarControls = () =>
        Array.from(bar.querySelectorAll("button:not([disabled]), input:not([disabled]), select:not([disabled])"));
      const controls = getToolbarControls();
      controls.forEach((ctrl, ci) => {
        ctrl.setAttribute("tabindex", ci === 0 ? "0" : "-1");
      });
      bar.addEventListener("focusin", (e) => {
        const list = getToolbarControls();
        const active = list.find((c) => c === e.target);
        if (!active) return;
        list.forEach((c) => c.setAttribute("tabindex", c === active ? "0" : "-1"));
      });
      bar.addEventListener("keydown", (e) => {
        if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
        const target = e.target;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
          return;
        }
        const list = getToolbarControls();
        const cur = list.indexOf(document.activeElement);
        if (cur < 0 || list.length < 2) return;
        let next = -1;
        if (e.key === "ArrowRight") next = (cur + 1) % list.length;
        else if (e.key === "ArrowLeft") next = (cur - 1 + list.length) % list.length;
        else if (e.key === "Home") next = 0;
        else if (e.key === "End") next = list.length - 1;
        if (next >= 0 && list[next]) {
          e.preventDefault();
          e.stopPropagation();
          list.forEach((c, ci) => c.setAttribute("tabindex", ci === next ? "0" : "-1"));
          list[next].focus();
        }
      });
    }
  }

  announceGalleryStatus(msg = "") {
    const live = this.contentEl?.querySelector?.(".at-gal-live-status");
    if (!live) return;
    live.textContent = "";
    const text = String(msg || "").trim();
    if (!text) return;
    setTimeout(() => {
      if (live.isConnected) live.textContent = text;
    }, 16);
  }

  openGalleryLightbox(items, startIndex = 0, opts = {}) {
    if (!Array.isArray(items) || items.length === 0) return;
    if (typeof this._closeActiveLightbox === "function") {
      try { this._closeActiveLightbox(); } catch (_) {}
    }
    document.querySelectorAll("dialog.at-gallery-lightbox").forEach((d) => {
      try { d.close(); } catch (_) {}
      d.remove();
    });
    const list = items.slice();
    let idx = Math.max(0, Math.min(list.length - 1, startIndex));
    let zoomed = false;
    let renaming = false;
    let editingTitle = Boolean(opts && opts.focusTitle);
    let organizeOpen = Boolean(opts && (opts.focusBoards || opts.focusTags));
    const fmtSize = (b) => {
      const n = Number(b) || 0;
      if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
      if (n >= 1024) return `${Math.round(n / 1024)} KB`;
      return n > 0 ? `${n} B` : "";
    };
    const dlg = document.body.createEl("dialog", { cls: "at-gallery-lightbox", attr: { closedby: "any" } });
    const lbAbort = typeof AbortController === "function" ? new AbortController() : null;
    let closed = false;
    let onKey = null;
    let unregViewCleanup = null;
    const closeLightbox = () => {
      if (closed) return;
      closed = true;
      if (lbAbort) {
        try { lbAbort.abort(); } catch (_) {}
      }
      if (onKey) window.removeEventListener("keydown", onKey, true);
      if (typeof unregViewCleanup === "function") {
        unregViewCleanup();
        unregViewCleanup = null;
      }
      if (this._closeActiveLightbox === closeLightbox) this._closeActiveLightbox = null;
      try {
        if (dlg.open && typeof dlg.close === "function") dlg.close();
      } catch (_) {}
      dlg.remove();
    };
    this._closeActiveLightbox = closeLightbox;
    if (typeof this._registerViewCleanup === "function") {
      unregViewCleanup = this._registerViewCleanup(closeLightbox);
    }
    const renderItem = () => {
      if (list.length === 0) {
        closeLightbox();
        return;
      }
      if (idx >= list.length) idx = list.length - 1;
      dlg.empty();
      const s = this.plugin.settings;
      const favSet = new Set(Array.isArray(s.galleryFavorites) ? s.galleryFavorites : []);
      const boards = s.galleryBoards && typeof s.galleryBoards === "object" ? s.galleryBoards : {};
      const cur = list[idx];
      const isFav = favSet.has(cur.path);
      const src = this.resolveAsset(cur.path);
      const customMeta = this.getGalleryItemMeta(cur.path);
      const assetInfo =
        typeof CORE.classifyGalleryAsset === "function"
          ? CORE.classifyGalleryAsset(cur, customMeta)
          : {
              group: cur.kind === "video" ? "motion" : "stills",
              isMotion: cur.kind === "video",
              isAnimatedImage: false,
              isRawHash: false,
              hasCustomTitle: Boolean(customMeta?.title),
              displayTitle: customMeta?.title || cur.name,
              tags: Array.isArray(customMeta?.tags) ? customMeta.tags : [],
              description: String(customMeta?.description || ""),
              links: Array.isArray(customMeta?.links) ? customMeta.links : [],
              coverCrop: customMeta?.coverCrop || null,
              motionBadge: String(cur.ext || "").toUpperCase(),
            };
      const boardNames = Object.keys(boards);
      const assignedBoards = boardNames.filter((bn) => Array.isArray(boards[bn]) && boards[bn].includes(cur.path));
      const curateCount =
        assetInfo.tags.length +
        assignedBoards.length +
        (assetInfo.description ? 1 : 0) +
        (assetInfo.links.length > 0 ? 1 : 0) +
        (assetInfo.coverCrop ? 1 : 0);

      const wrap = dlg.createDiv({ cls: `at-gal-lb-frame${organizeOpen ? " is-organizing" : ""}` });
      const top = wrap.createDiv({ cls: "at-gal-lb-top" });
      const sz = fmtSize(cur.size);
      const groupLbl = assetInfo.group
        ? assetInfo.group.charAt(0).toUpperCase() + assetInfo.group.slice(1)
        : cur.folder;
      const metaSpan = top.createSpan({
        cls: "at-panel-meta at-gal-lb-meta",
        text: `${idx + 1} / ${list.length} · ${groupLbl}${sz ? ` · ${sz}` : ""}`,
      });

      const acts = top.createDiv({ cls: "at-top-actions at-gal-lb-acts" });
      const favB = acts.createEl("button", {
        cls: `at-mini-btn${isFav ? " active" : " ghost"} at-gal-lb-icon-btn`,
        attr: {
          type: "button",
          title: isFav ? "Remove favorite (F)" : "Favorite (F)",
          "aria-label": isFav ? "Remove favorite" : "Favorite",
          "aria-pressed": String(isFav),
        },
      });
      mountAtIcon(favB, isFav ? "star-filled" : "star", { size: 13, filled: isFav });
      favB.addEventListener("click", () => {
        const nowFav = this.toggleGalleryFavorite(cur.path);
        new Notice(nowFav ? "Added to Gallery Favorites" : "Removed from Favorites");
        renderItem();
        this.render({ preserveScroll: true });
      });

      if (cur.kind === "image") {
        const zoomB = acts.createEl("button", {
          cls: `at-mini-btn ghost${zoomed ? " active" : ""}`,
          attr: { type: "button", title: "Toggle 2× zoom (Z)" },
        });
        setAtButtonContent(zoomB, zoomed ? "zoom-out" : "zoom-in", zoomed ? "1× Fit" : "2× Zoom", { size: 12.5 });
        zoomB.addEventListener("click", () => {
          zoomed = !zoomed;
          renderItem();
        });
      }

      const orgB = acts.createEl("button", {
        cls: `at-mini-btn ghost${organizeOpen ? " active" : ""}`,
        attr: {
          type: "button",
          "data-action": "toggle-gal-organize",
          "aria-expanded": String(organizeOpen),
          title: "Notes, links, framing, tags & boards (I)",
        },
      });
      setAtButtonContent(
        orgB,
        "sliders",
        curateCount > 0 && !organizeOpen ? `Organize · ${curateCount}` : "Organize",
        { size: 12 }
      );
      orgB.addEventListener("click", () => {
        organizeOpen = !organizeOpen;
        renderItem();
      });

      // Progressive-disclosure More Actions menu (Hero, Embed, Rename, Open, Trash)
      const moreDet = acts.createEl("details", { cls: "at-gal-lb-more" });
      const moreSum = moreDet.createEl("summary", {
        cls: "at-mini-btn ghost at-gal-lb-more-trigger",
        attr: { title: "More actions", "aria-label": "More image actions" },
      });
      mountAtIcon(moreSum, "more", { size: 13.5 });
      const moreMenu = moreDet.createDiv({ cls: "at-gal-lb-more-menu" });

      if (cur.kind === "image") {
        const isHero = s.heroImage === cur.path;
        const heroB = moreMenu.createEl("button", {
          cls: `at-gal-lb-menu-item${isHero ? " is-active" : ""}`,
          attr: { type: "button", "data-action": "gal-set-hero" },
        });
        setAtButtonContent(heroB, isHero ? "check" : "image", isHero ? "Home Hero" : "Set as Hero", { size: 12.5 });
        heroB.addEventListener("click", async () => {
          s.heroImage = cur.path;
          await this.plugin.saveSettings();
          moreDet.open = false;
          new Notice("Home hero banner updated ✓");
          renderItem();
          this.render({ preserveScroll: true });
        });
      }

      const copyB = moreMenu.createEl("button", {
        cls: "at-gal-lb-menu-item",
        attr: { type: "button", "data-action": "gal-copy-embed" },
      });
      setAtButtonContent(copyB, "copy", "Copy ![[...]]", { size: 12.5 });
      copyB.addEventListener("click", async () => {
        moreDet.open = false;
        try {
          await navigator.clipboard.writeText(`![[${cur.path}]]`);
          new Notice("Copied Markdown embed!");
        } catch (_) {}
      });

      const renB = moreMenu.createEl("button", {
        cls: `at-gal-lb-menu-item${renaming ? " is-active" : ""}`,
        attr: { type: "button", "data-action": "gal-rename" },
      });
      setAtButtonContent(renB, "edit", "Rename file", { size: 12.5 });
      renB.addEventListener("click", () => {
        moreDet.open = false;
        renaming = !renaming;
        if (renaming) editingTitle = false;
        renderItem();
      });

      const openB = moreMenu.createEl("button", {
        cls: "at-gal-lb-menu-item",
        attr: { type: "button", "data-action": "gal-open-file" },
      });
      setAtButtonContent(openB, "arrow-up-right", "Open in Obsidian", { size: 12.5 });
      openB.addEventListener("click", () => {
        moreDet.open = false;
        closeLightbox();
        this.openPath(cur.path, true);
      });

      moreMenu.createDiv({ cls: "at-gal-lb-menu-sep" });

      let confirmTrash = false;
      const trashB = moreMenu.createEl("button", {
        cls: "at-gal-lb-menu-item is-danger",
        attr: { type: "button", "data-action": "gal-trash" },
      });
      setAtButtonContent(trashB, "trash", "Move to Trash", { size: 12.5 });
      trashB.addEventListener("click", async () => {
        if (!confirmTrash) {
          confirmTrash = true;
          setAtButtonContent(trashB, "trash", "Confirm Trash?", { size: 12.5 });
          trashB.addClass("at-btn-danger");
          setTimeout(() => {
            if (trashB.isConnected) {
              confirmTrash = false;
              setAtButtonContent(trashB, "trash", "Move to Trash", { size: 12.5 });
              trashB.removeClass("at-btn-danger");
            }
          }, 3000);
          return;
        }
        const f = this.app.vault.getAbstractFileByPath(cur.path);
        if (f) {
          this.plugin.recordSelfWrite(cur.path);
          await this.app.vault.trash(f, true);
          if (s.galleryMeta && !CORE.isGalleryReservedMetaKey(cur.path) && s.galleryMeta[cur.path]) {
            delete s.galleryMeta[cur.path];
            await this.plugin.saveSettings();
          }
          list.splice(idx, 1);
          await this.plugin.dispatchMutation({ paths: [cur.path], originView: this, force: true });
          new Notice(`Moved "${assetInfo.displayTitle}" to Trash`);
          renderItem();
        }
      });

      const closeB = acts.createEl("button", {
        cls: "at-mini-btn ghost at-gal-lb-icon-btn",
        attr: { type: "button", "aria-label": "Close", title: "Close (Esc)" },
      });
      mountAtIcon(closeB, "close", { size: 12.5 });
      closeB.addEventListener("click", () => closeLightbox());

      if (renaming) {
        const renRow = wrap.createDiv({ cls: "at-gal-lb-rename" });
        const renInp = renRow.createEl("input", {
          cls: "at-inline-input",
          type: "text",
          value: cur.name,
          placeholder: "New file name on disk...",
        });
        const renSave = renRow.createEl("button", { cls: "at-mini-btn active", text: "Save Name", attr: { type: "button" } });
        const commitRen = async () => {
          const cleanName = renInp.value.replace(/[\\/:*?"<>|]+/g, "").trim();
          if (!cleanName || cleanName === cur.name) {
            renaming = false;
            renderItem();
            return;
          }
          const f = this.app.vault.getAbstractFileByPath(cur.path);
          if (!f) return;
          const dir = cur.path.includes("/") ? cur.path.slice(0, cur.path.lastIndexOf("/")) : "";
          const nextPath = `${dir ? `${dir}/` : ""}${cleanName}.${cur.ext}`;
          if (this.app.vault.getAbstractFileByPath(nextPath)) {
            new Notice("A file with that name already exists.");
            return;
          }
          const oldPath = cur.path;
          this.plugin.recordSelfWrite(oldPath);
          this.plugin.recordSelfWrite(nextPath);
          if (this.app.fileManager?.renameFile) await this.app.fileManager.renameFile(f, nextPath);
          else await this.app.vault.rename(f, nextPath);
          if (Array.isArray(s.galleryFavorites)) {
            s.galleryFavorites = s.galleryFavorites.map((p) => (p === oldPath ? nextPath : p));
          }
          if (s.galleryBoards && typeof s.galleryBoards === "object") {
            for (const bk of Object.keys(s.galleryBoards)) {
              if (Array.isArray(s.galleryBoards[bk])) {
                s.galleryBoards[bk] = s.galleryBoards[bk].map((p) => (p === oldPath ? nextPath : p));
              }
            }
          }
          if (
            s.galleryMeta &&
            typeof s.galleryMeta === "object" &&
            !CORE.isGalleryReservedMetaKey(oldPath) &&
            s.galleryMeta[oldPath]
          ) {
            s.galleryMeta[nextPath] = s.galleryMeta[oldPath];
            delete s.galleryMeta[oldPath];
          }
          if (s.heroImage === oldPath) s.heroImage = nextPath;
          await this.plugin.saveSettings();
          cur.name = cleanName;
          cur.path = nextPath;
          renaming = false;
          await this.plugin.dispatchMutation({ paths: [oldPath, nextPath], originView: this, force: true });
          new Notice(`Renamed → ${cleanName}.${cur.ext}`);
          renderItem();
        };
        renSave.addEventListener("click", commitRen);
        renInp.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            commitRen();
          } else if (e.key === "Escape") {
            renaming = false;
            renderItem();
          }
        });
        setTimeout(() => renInp.focus(), 20);
      }

      const stage = wrap.createDiv({ cls: `at-gal-lb-media${zoomed ? " is-zoomed-stage" : ""}` });
      if (cur.kind === "video") {
        const vidEl = stage.createEl("video", {
          cls: "at-gal-lb-el",
          attr: { src, controls: "", autoplay: "", loop: "", playsinline: "" },
        });
        vidEl.addEventListener("loadedmetadata", () => {
          const dur = typeof CORE.formatMediaDuration === "function" ? CORE.formatMediaDuration(vidEl.duration) : "";
          const dims = vidEl.videoWidth && vidEl.videoHeight ? `${vidEl.videoWidth}×${vidEl.videoHeight}` : "";
          if (metaSpan.isConnected) {
            metaSpan.textContent = `${idx + 1} / ${list.length} · ${groupLbl}${dur ? ` · ${dur}` : ""}${dims ? ` · ${dims}` : ""}${sz ? ` · ${sz}` : ""}`;
          }
        });
      } else if (cur.kind === "audio") {
        const audWrap = stage.createDiv({
          cls: "at-masonry-audio-box at-gal-lb-audio-card",
          attr: { style: "width:min(520px, 100%); border-radius:14px; padding:24px 22px;" },
        });
        const aHead = audWrap.createDiv({ cls: "at-top-actions", attr: { style: "gap:8px; align-items:center;" } });
        mountAtIcon(aHead, "audio", { size: 18, accent: true });
        aHead.createSpan({ cls: "at-panel-meta", text: `${String(cur.ext || "AUDIO").toUpperCase()} AUDIO` });
        audWrap.createDiv({ cls: "at-masonry-audio-title", text: assetInfo.displayTitle });
        audWrap.createEl("audio", { cls: "at-gal-lb-audio", attr: { src, controls: "", autoplay: "", style: "width:100%;" } });
      } else {
        const imgEl = stage.createEl("img", {
          cls: `at-gal-lb-el${zoomed ? " is-zoomed" : ""}`,
          attr: { src, alt: assetInfo.displayTitle, title: "Click to toggle 2× zoom" },
        });
        imgEl.addEventListener("load", () => {
          if (imgEl.naturalWidth && imgEl.naturalHeight && metaSpan.isConnected) {
            metaSpan.textContent = `${idx + 1} / ${list.length} · ${groupLbl}${sz ? ` · ${sz}` : ""} · ${imgEl.naturalWidth}×${imgEl.naturalHeight}`;
          }
        });
        imgEl.addEventListener("click", () => {
          zoomed = !zoomed;
          renderItem();
        });
      }

      // Unified Caption + Quiet Chips + Compact Prev/Next Strip
      const bar = wrap.createDiv({ cls: "at-gal-lb-bar" });
      const barLeft = bar.createDiv({ cls: "at-gal-lb-bar-left" });
      if (editingTitle) {
        const titleRow = barLeft.createDiv({ cls: "at-gal-lb-title-row" });
        const tInp = titleRow.createEl("input", {
          cls: "at-inline-input at-gal-lb-title-inp",
          type: "text",
          value: customMeta?.title || (assetInfo.isRawHash ? "" : assetInfo.displayTitle),
          placeholder: "Display title (Enter to save)…",
        });
        const tSave = titleRow.createEl("button", { cls: "at-mini-btn active", text: "Save", attr: { type: "button" } });
        const tCancel = titleRow.createEl("button", { cls: "at-mini-btn ghost", text: "Cancel", attr: { type: "button" } });
        const commitTitle = async () => {
          const val = tInp.value.trim();
          await this.updateGalleryItemMeta(cur.path, { title: val });
          editingTitle = false;
          new Notice(val ? `Title saved: "${val}"` : "Cleared custom title");
          renderItem();
          this.render({ preserveScroll: true });
        };
        tSave.addEventListener("click", commitTitle);
        tCancel.addEventListener("click", () => {
          editingTitle = false;
          renderItem();
        });
        tInp.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            commitTitle();
          } else if (e.key === "Escape") {
            e.preventDefault();
            editingTitle = false;
            renderItem();
          }
        });
        setTimeout(() => {
          tInp.focus();
          tInp.select();
        }, 20);
      } else {
        const capBtn = barLeft.createEl("button", {
          cls: `at-gal-lb-title-btn${assetInfo.isRawHash && !assetInfo.hasCustomTitle ? " is-placeholder" : ""}`,
          attr: { type: "button", title: `${cur.path} · Click (or press T) to edit title` },
        });
        capBtn.createSpan({ cls: "at-gal-lb-cap-text", text: assetInfo.displayTitle });
        const editHint = capBtn.createSpan({ cls: "at-gal-lb-title-hint" });
        mountAtIcon(editHint, "edit", { size: 11 });
        capBtn.addEventListener("click", () => {
          editingTitle = true;
          renaming = false;
          renderItem();
        });

        if (assetInfo.description) {
          barLeft.createDiv({ cls: "at-gal-lb-desc", text: assetInfo.description });
        }

        // Quiet summary chips when Organize tray is closed (only if item already has tags or boards)
        if (!organizeOpen && curateCount > 0) {
          const sumChips = barLeft.createDiv({ cls: "at-gal-lb-summary-chips" });
          for (const bName of assignedBoards.slice(0, 2)) {
            const bChip = sumChips.createEl("button", {
              cls: "at-gal-lb-sum-chip is-board",
              text: bName,
              attr: { type: "button", title: "Manage boards & tags (I)" },
            });
            bChip.addEventListener("click", () => {
              organizeOpen = true;
              renderItem();
            });
          }
          if (assetInfo.links.length > 0) {
            const primary = assetInfo.links[0];
            const linkChip = sumChips.createEl("a", {
              cls: "at-gal-lb-sum-chip is-link",
              attr: {
                href: primary.url,
                target: "_blank",
                rel: "noopener noreferrer",
                title: primary.url,
              },
            });
            mountAtIcon(linkChip, "link-2", { size: 10.5, accent: true });
            linkChip.createSpan({ text: primary.label || CORE.formatGalleryLinkLabel(primary.url) });
          }
          for (const tg of assetInfo.tags.slice(0, 3)) {
            const tChip = sumChips.createEl("button", {
              cls: "at-gal-lb-sum-chip",
              text: `#${tg}`,
              attr: { type: "button", title: `Filter Gallery by #${tg}` },
            });
            tChip.addEventListener("click", () => {
              this.galleryTag = tg;
              this.galleryLimit = 36;
              closeLightbox();
              this.render({ preserveScroll: false });
            });
          }
        }
      }

      if (list.length > 1) {
        const nav = bar.createDiv({ cls: "at-gal-lb-nav" });
        const prevB = nav.createEl("button", {
          cls: "at-action-btn at-gal-lb-nav-btn",
          attr: { type: "button", "aria-label": "Previous item", title: "Previous (←)" },
        });
        mountAtIcon(prevB, "arrow-left", { size: 13 });
        prevB.addEventListener("click", () => {
          zoomed = false;
          renaming = false;
          editingTitle = false;
          idx = (idx - 1 + list.length) % list.length;
          renderItem();
        });
        const nextB = nav.createEl("button", {
          cls: "at-action-btn at-gal-lb-nav-btn",
          attr: { type: "button", "aria-label": "Next item", title: "Next (→)" },
        });
        mountAtIcon(nextB, "arrow-right", { size: 13 });
        nextB.addEventListener("click", () => {
          zoomed = false;
          renaming = false;
          editingTitle = false;
          idx = (idx + 1) % list.length;
          renderItem();
        });
      }

      // Progressive-Disclosure Curation Tray (Tags & Boards — only shown when Organize is open)
      if (organizeOpen) {
        const curate = wrap.createDiv({ cls: "at-gal-lb-curate" });

        const briefRow = curate.createDiv({ cls: "at-gal-lb-brief" });
        briefRow.createSpan({ cls: "at-panel-meta", text: "SHORT NOTE" });
        const briefEditor = briefRow.createDiv({ cls: "at-gal-lb-brief-editor" });
        const descInp = briefEditor.createEl("textarea", {
          cls: "at-inline-input at-gal-lb-desc-inp",
          attr: {
            rows: "2",
            maxlength: "320",
            placeholder: "Short context shown on the card face…",
            "aria-label": "Short description shown on the card",
          },
        });
        descInp.value = assetInfo.description || "";
        const descSave = briefEditor.createEl("button", {
          cls: "at-mini-btn active at-gal-lb-desc-save",
          text: "Save",
          attr: { type: "button" },
        });
        const commitDescription = async () => {
          const val = CORE.normalizeGalleryText(descInp.value, 320);
          if (val === (assetInfo.description || "")) return;
          await this.updateGalleryItemMeta(cur.path, { description: val });
          new Notice(val ? "Short note saved" : "Short note cleared");
          renderItem();
          this.render({ preserveScroll: true });
        };
        descSave.addEventListener("click", commitDescription);
        descInp.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            commitDescription();
          }
        });

        const linksRow = curate.createDiv({ cls: "at-gal-lb-links" });
        linksRow.createSpan({ cls: "at-panel-meta", text: "LINKS" });
        const linkList = linksRow.createDiv({ cls: "at-gal-lb-link-list" });
        if (assetInfo.links.length === 0) {
          linkList.createSpan({ cls: "at-gal-lb-link-empty", text: "No links attached" });
        }
        assetInfo.links.forEach((link, linkIdx) => {
          const pill = linkList.createDiv({ cls: "at-gal-link-pill" });
          const anchor = pill.createEl("a", {
            cls: "at-gal-link-pill-lbl",
            attr: {
              href: link.url,
              target: "_blank",
              rel: "noopener noreferrer",
              title: link.url,
            },
          });
          mountAtIcon(anchor, "link-2", { size: 10.5, accent: true });
          anchor.createSpan({ text: link.label || CORE.formatGalleryLinkLabel(link.url) });
          const rmLink = pill.createEl("button", {
            cls: "at-gal-tag-pill-x",
            attr: { type: "button", "aria-label": `Remove link ${link.label || link.url}` },
          });
          mountAtIcon(rmLink, "close", { size: 9.5 });
          rmLink.addEventListener("click", async () => {
            const nextLinks = assetInfo.links.filter((_, i) => i !== linkIdx);
            await this.updateGalleryItemMeta(cur.path, { links: nextLinks });
            renderItem();
            this.render({ preserveScroll: true });
          });
        });
        const linkAddRow = linksRow.createDiv({ cls: "at-gal-lb-link-add" });
        const linkUrlInp = linkAddRow.createEl("input", {
          cls: "at-inline-input at-gal-lb-link-url",
          type: "text",
          placeholder: "https://…",
          attr: { "aria-label": "Link URL", inputmode: "url" },
        });
        const linkLabelInp = linkAddRow.createEl("input", {
          cls: "at-inline-input at-gal-lb-link-label",
          type: "text",
          placeholder: "Label (optional)",
          attr: { "aria-label": "Link label" },
        });
        const linkAddBtn = linkAddRow.createEl("button", {
          cls: "at-mini-btn active",
          attr: { type: "button" },
        });
        setAtButtonContent(linkAddBtn, "plus", "Add", { size: 10.5 });
        const commitLink = async () => {
          const rawUrl = linkUrlInp.value.trim();
          if (!rawUrl) return;
          const added = CORE.normalizeGalleryLinks([{ url: rawUrl, label: linkLabelInp.value }]);
          if (added.length === 0) {
            new Notice("Enter a valid http(s) link.");
            linkUrlInp.focus();
            return;
          }
          const merged = CORE.normalizeGalleryLinks([...assetInfo.links, ...added]);
          await this.updateGalleryItemMeta(cur.path, { links: merged });
          new Notice("Link attached");
          renderItem();
          this.render({ preserveScroll: true });
        };
        linkAddBtn.addEventListener("click", commitLink);
        for (const inp of [linkUrlInp, linkLabelInp]) {
          inp.addEventListener("keydown", (e) => {
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              commitLink();
            }
          });
        }

        if (cur.kind === "image" || cur.kind === "video") {
          const cropRow = curate.createDiv({ cls: "at-gal-lb-crop" });
          cropRow.createSpan({ cls: "at-panel-meta", text: "COVER FRAMING" });
          const cropControls = cropRow.createDiv({ cls: "at-gal-lb-crop-controls" });
          const existingCrop = assetInfo.coverCrop;
          let zoom = existingCrop
            ? Math.max(1, Math.min(2.5, 1 / Math.max(0.0001, existingCrop[2], existingCrop[3])))
            : 1;
          zoom = Math.round(zoom * 20) / 20;
          const focusDefs = {
            center: [0.5, 0.5],
            left: [0, 0.5],
            right: [1, 0.5],
            top: [0.5, 0],
            bottom: [0.5, 1],
          };
          const deriveFocus = () => {
            if (!existingCrop) return "center";
            const fx = existingCrop[2] < 0.999 ? existingCrop[0] / Math.max(0.0001, 1 - existingCrop[2]) : 0.5;
            const fy = existingCrop[3] < 0.999 ? existingCrop[1] / Math.max(0.0001, 1 - existingCrop[3]) : 0.5;
            if (fy < 0.25) return "top";
            if (fy > 0.75) return "bottom";
            if (fx < 0.25) return "left";
            if (fx > 0.75) return "right";
            return "center";
          };
          const focusSel = cropControls.createEl("select", {
            cls: "at-lib-sort at-gal-lb-crop-focus",
            attr: { "aria-label": "Cover focal point" },
          });
          for (const [value, label] of [
            ["center", "Center"],
            ["left", "Left"],
            ["right", "Right"],
            ["top", "Top"],
            ["bottom", "Bottom"],
          ]) {
            focusSel.createEl("option", { text: label, value });
          }
          focusSel.value = deriveFocus();
          const zoomWrap = cropControls.createEl("label", { cls: "at-gal-lb-crop-zoom-wrap" });
          zoomWrap.createSpan({ cls: "at-panel-meta", text: "ZOOM" });
          const zoomInp = zoomWrap.createEl("input", {
            cls: "at-gal-lb-crop-zoom",
            type: "range",
            attr: { min: "1", max: "2.5", step: "0.05", "aria-label": "Cover zoom" },
          });
          zoomInp.value = String(zoom);
          const zoomVal = zoomWrap.createSpan({ cls: "at-gal-lb-crop-zoom-val", text: `${zoom.toFixed(1)}×` });
          zoomInp.addEventListener("input", () => {
            zoom = Number(zoomInp.value) || 1;
            zoomVal.textContent = `${zoom.toFixed(1)}×`;
          });
          const commitCrop = async () => {
            const focus = focusDefs[focusSel.value] || focusDefs.center;
            const nextCrop = zoom <= 1.001 ? null : CORE.buildGalleryCoverCrop(focus[0], focus[1], zoom);
            await this.updateGalleryItemMeta(cur.path, { coverCrop: nextCrop });
            renderItem();
            this.render({ preserveScroll: true });
          };
          zoomInp.addEventListener("change", commitCrop);
          focusSel.addEventListener("change", commitCrop);
          const cropReset = cropControls.createEl("button", {
            cls: "at-mini-btn ghost at-gal-lb-crop-reset",
            text: "Reset",
            attr: { type: "button", title: "Reset cover framing" },
          });
          cropReset.addEventListener("click", async () => {
            zoom = 1;
            focusSel.value = "center";
            await this.updateGalleryItemMeta(cur.path, { coverCrop: null });
            renderItem();
            this.render({ preserveScroll: true });
          });
        }

        const tRow = curate.createDiv({ cls: "at-gal-lb-tags" });
        tRow.createSpan({ cls: "at-panel-meta", text: "TAGS" });
        for (const tg of assetInfo.tags) {
          const pill = tRow.createDiv({ cls: "at-gal-tag-pill" });
          const filterBtn = pill.createEl("button", {
            cls: "at-gal-tag-pill-lbl",
            text: `#${tg}`,
            attr: { type: "button", title: `Filter Gallery by #${tg}` },
          });
          filterBtn.addEventListener("click", () => {
            this.galleryTag = tg;
            this.galleryLimit = 36;
            closeLightbox();
            this.render({ preserveScroll: false });
          });
          const rmBtn = pill.createEl("button", {
            cls: "at-gal-tag-pill-x",
            attr: { type: "button", "aria-label": `Remove tag ${tg}` },
          });
          mountAtIcon(rmBtn, "close", { size: 9.5 });
          rmBtn.addEventListener("click", async () => {
            const nextTags = assetInfo.tags.filter((x) => x !== tg);
            await this.updateGalleryItemMeta(cur.path, { tags: nextTags });
            renderItem();
            this.render({ preserveScroll: true });
          });
        }
        const addTagInp = tRow.createEl("input", {
          cls: "at-inline-input at-gal-lb-tag-inp",
          type: "text",
          placeholder: "+ Add tag…",
        });
        addTagInp.addEventListener("keydown", async (e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            const raw = addTagInp.value.trim();
            if (!raw) return;
            const incoming =
              typeof CORE.normalizeObsidianTags === "function"
                ? CORE.normalizeObsidianTags(raw.split(/[,]+/))
                : [raw];
            if (incoming.length === 0) return;
            const merged = Array.from(new Set([...assetInfo.tags, ...incoming]));
            await this.updateGalleryItemMeta(cur.path, { tags: merged });
            new Notice(`Tagged ${incoming.map((x) => `#${x}`).join(" ")}`);
            renderItem();
            this.render({ preserveScroll: true });
          }
        });

        const bRow = curate.createDiv({ cls: "at-gal-lb-boards" });
        bRow.createSpan({ cls: "at-panel-meta", text: "BOARDS" });
        for (const bName of boardNames) {
          const inBoard = Array.isArray(boards[bName]) && boards[bName].includes(cur.path);
          const bp = bRow.createEl("button", {
            cls: `at-mini-btn${inBoard ? " active" : " ghost"}`,
            attr: { type: "button" },
          });
          setAtButtonContent(bp, inBoard ? "check" : "plus", bName, { size: 10.5 });
          bp.addEventListener("click", () => {
            const added = this.toggleGalleryBoardItem(bName, cur.path);
            new Notice(added ? `Pinned to "${bName}"` : `Removed from "${bName}"`);
            renderItem();
            this.render({ preserveScroll: true });
          });
        }
        const addBoardInp = bRow.createEl("input", {
          cls: "at-inline-input at-gal-lb-board-inp",
          type: "text",
          placeholder: "+ New board…",
        });
        if (opts && opts.focusBoards) {
          opts.focusBoards = false;
          setTimeout(() => {
            if (addBoardInp.isConnected) addBoardInp.focus();
          }, 30);
        }
        addBoardInp.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            const bn = addBoardInp.value.trim();
            if (!bn) return;
            this.toggleGalleryBoardItem(bn, cur.path);
            new Notice(`Pinned to new board "${bn}"`);
            renderItem();
            this.render({ preserveScroll: true });
          }
        });
      }
    };
    onKey = (e) => {
      if (e.target?.tagName === "INPUT" || e.target?.tagName === "TEXTAREA") return;
      if (e.key === "Escape") {
        const openMenu = dlg.querySelector("details.at-gal-lb-more[open]");
        if (openMenu) {
          e.preventDefault();
          openMenu.open = false;
          return;
        }
        e.preventDefault();
        closeLightbox();
        return;
      }
      if (e.key === "ArrowRight" && list.length > 1) {
        e.preventDefault();
        zoomed = false;
        renaming = false;
        editingTitle = false;
        idx = (idx + 1) % list.length;
        renderItem();
      } else if (e.key === "ArrowLeft" && list.length > 1) {
        e.preventDefault();
        zoomed = false;
        renaming = false;
        editingTitle = false;
        idx = (idx - 1 + list.length) % list.length;
        renderItem();
      } else if (e.key === " " && list[idx]?.kind === "video") {
        e.preventDefault();
        const v = dlg.querySelector("video.at-gal-lb-el");
        if (v) {
          if (v.paused) v.play().catch(() => {});
          else v.pause();
        }
      } else if ((e.key === "f" || e.key === "F") && !e.metaKey && !e.ctrlKey && list[idx]) {
        e.preventDefault();
        const nowFav = this.toggleGalleryFavorite(list[idx].path);
        new Notice(nowFav ? "Added to Gallery Favorites" : "Removed from Favorites");
        renderItem();
        this.render({ preserveScroll: true });
      } else if ((e.key === "z" || e.key === "Z") && !e.metaKey && !e.ctrlKey && list[idx]?.kind === "image") {
        e.preventDefault();
        zoomed = !zoomed;
        renderItem();
      } else if ((e.key === "t" || e.key === "T") && !e.metaKey && !e.ctrlKey && list[idx]) {
        e.preventDefault();
        editingTitle = true;
        renaming = false;
        renderItem();
      } else if ((e.key === "i" || e.key === "I") && !e.metaKey && !e.ctrlKey && list[idx]) {
        e.preventDefault();
        organizeOpen = !organizeOpen;
        renderItem();
      }
    };
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) {
        closeLightbox();
        return;
      }
      const openMenu = dlg.querySelector("details.at-gal-lb-more[open]");
      if (openMenu && !openMenu.contains(e.target)) {
        openMenu.open = false;
      }
    });
    dlg.addEventListener("close", () => closeLightbox());
    window.addEventListener("keydown", onKey, lbAbort ? { capture: true, signal: lbAbort.signal } : true);
    renderItem();
    try {
      dlg.showModal();
    } catch (_) {
      dlg.setAttribute("open", "open");
    }
  }

  async uploadGalleryDroppedFiles(fileList) {
    const rawFiles = Array.from(fileList || []);
    if (rawFiles.length === 0) return;
    const s = this.plugin.settings;
    const vp =
      typeof CORE.getVaultPaths === "function"
        ? CORE.getVaultPaths(this.app, s)
        : CORE.detectVaultPaths(this.app.vault.getMarkdownFiles().map((f) => f.path), s.vaultPaths);
    const pickTargetDir = () => {
      for (const candidate of ["assets/images", "Media", "assets", vp.mode === "para" ? "3-resources/Media" : "Media"]) {
        if (this.app.vault.getAbstractFileByPath(candidate)) return candidate;
      }
      return vp.mode === "para" ? "3-resources/Media" : "Media";
    };
    const targetDir = pickTargetDir();
    const savedPaths = [];
    let skipped = 0;

    for (const fObj of rawFiles) {
      const origName = String(fObj.name || "media").trim();
      const dotIdx = origName.lastIndexOf(".");
      const ext = dotIdx > 0 ? origName.slice(dotIdx + 1).toLowerCase() : "";
      const kind = CORE.classifyMediaExtension(ext);
      if (!kind) {
        skipped += 1;
        continue;
      }
      const rawBase = (dotIdx > 0 ? origName.slice(0, dotIdx) : origName)
        .replace(/[\\/:*?"<>|]+/g, "-")
        .replace(/\s+/g, " ")
        .trim() || "media";
      await this.app.vault.adapter.mkdir(targetDir).catch(() => {});
      let destPath = `${targetDir}/${rawBase}.${ext}`;
      let suffix = 2;
      while (this.app.vault.getAbstractFileByPath(destPath)) {
        destPath = `${targetDir}/${rawBase}-${suffix}.${ext}`;
        suffix += 1;
      }
      try {
        const buf = await fObj.arrayBuffer();
        this.plugin.recordSelfWrite(destPath);
        if (typeof this.app.vault.createBinary === "function") {
          await this.app.vault.createBinary(destPath, buf);
        } else {
          await this.app.vault.adapter.writeBinary(destPath, buf);
        }
        savedPaths.push(destPath);
        if (this.galleryBoard === "favorites") {
          this.toggleGalleryFavorite(destPath);
        } else if (this.galleryBoard && this.galleryBoard !== "all") {
          this.toggleGalleryBoardItem(this.galleryBoard, destPath);
        }
      } catch (_) {
        skipped += 1;
      }
    }

    if (savedPaths.length > 0) {
      await this.plugin.dispatchMutation({ paths: savedPaths, originView: this, force: true });
      const suffixMsg = skipped > 0 ? ` (${skipped} unsupported skipped)` : "";
      new Notice(`Added ${savedPaths.length} media file${savedPaths.length === 1 ? "" : "s"} to ${targetDir}/${suffixMsg}`);
    } else if (skipped > 0) {
      new Notice("Drop image, video, or audio files to add them to Gallery.");
    }
  }

  renderGallery(shell, data) {
    if (typeof this._galleryVideoCleanup === "function") {
      try {
        this._galleryVideoCleanup();
      } catch (_) {}
      this._galleryVideoCleanup = null;
    }
    if (this._galleryVideoObserver) {
      try {
        this._galleryVideoObserver.disconnect();
      } catch (_) {}
      this._galleryVideoObserver = null;
    }

    const s = this.plugin.settings;
    const allMedia = Array.isArray(data.galleryMedia) ? data.galleryMedia : [];
    const allMediaByPath = new Map(allMedia.map((m) => [m.path, m]));
    const favSet = new Set(Array.isArray(s.galleryFavorites) ? s.galleryFavorites : []);
    const boards = s.galleryBoards && typeof s.galleryBoards === "object" ? s.galleryBoards : {};
    const galleryMeta = s.galleryMeta && typeof s.galleryMeta === "object" ? s.galleryMeta : {};
    const boardNames = Object.keys(boards);

    // Pre-classify every visual asset (smart groups, motion detection, human display title & tags)
    const assetMetaByPath = new Map();
    const groupCounts = { all: allMedia.length, motion: 0, stills: 0, screenshots: 0, quotes: 0, banners: 0, audio: 0 };
    let hasAnyVideo = false;
    for (const m of allMedia) {
      const info =
        typeof CORE.classifyGalleryAsset === "function"
          ? CORE.classifyGalleryAsset(m, galleryMeta[m.path] || null)
          : {
              group: m.kind === "video" ? "motion" : m.kind === "audio" ? "audio" : "stills",
              isMotion: m.kind === "video",
              isAnimatedImage: false,
              isRawHash: false,
              hasCustomTitle: false,
              displayTitle: m.name,
              tags: [],
              motionBadge: String(m.ext || "").toUpperCase(),
            };
      assetMetaByPath.set(m.path, info);
      if (groupCounts[info.group] !== undefined) groupCounts[info.group] += 1;
      if (m.kind === "video") hasAnyVideo = true;
    }

    // Drag-and-drop OS file upload onto Gallery stage (distinct from internal card drag-to-pin)
    let dragDepth = 0;
    const isExternalFileDrag = (ev) =>
      !this._draggedGalleryPath &&
      Array.from(ev.dataTransfer?.types || []).includes("Files");
    shell.addEventListener("dragenter", (ev) => {
      if (!isExternalFileDrag(ev)) return;
      ev.preventDefault();
      dragDepth += 1;
      shell.addClass("is-file-drop");
    });
    shell.addEventListener("dragover", (ev) => {
      if (!isExternalFileDrag(ev)) return;
      ev.preventDefault();
      if (ev.dataTransfer) ev.dataTransfer.dropEffect = "copy";
      shell.addClass("is-file-drop");
    });
    shell.addEventListener("dragleave", (ev) => {
      if (!isExternalFileDrag(ev)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (dragDepth === 0) shell.removeClass("is-file-drop");
    });
    shell.addEventListener("drop", async (ev) => {
      if (!isExternalFileDrag(ev)) return;
      ev.preventDefault();
      dragDepth = 0;
      shell.removeClass("is-file-drop");
      if (ev.dataTransfer?.files?.length) {
        await this.uploadGalleryDroppedFiles(ev.dataTransfer.files);
      }
    });

    const sec = shell.createDiv({ cls: "at-sec-head at-gal-head" });
    const galTitleWrap = sec.createDiv({ cls: "at-top-actions at-gal-title-wrap", attr: { style: "gap:10px;" } });
    galTitleWrap.createEl("h2", { cls: "at-sec-title", text: "Gallery" });
    this._galleryModeSwitch(galTitleWrap, "moodboard");
    const galCountPill = galTitleWrap.createSpan({
      cls: "at-panel-meta at-stage-count at-gal-count-pill",
      text: `${allMedia.length} MEDIA`,
    });
    const acts = sec.createDiv({ cls: "at-top-actions at-gal-header-acts" });

    const liveStatusEl = shell.createDiv({
      cls: "at-sr-only at-gal-live-status",
      attr: { role: "status", "aria-live": "polite", "aria-atomic": "true" },
    });
    let gt = null;
    if (typeof this._registerCleanup === "function") {
      this._registerCleanup(() => {
        if (gt) {
          clearTimeout(gt);
          gt = null;
        }
        this.contentEl?.removeClass?.("has-gal-batch-bar");
        if (typeof this._galDisplayCleanup === "function") this._galDisplayCleanup();
      });
    }

    // Integrated Pill Search in Editorial Header (keeps Display popover collision-free on right)
    const qInp = acts.createEl("input", {
      cls: "at-lib-search at-gal-search",
      type: "text",
      placeholder: "Search visuals, #tags...",
      attr: { "aria-label": "Search gallery titles, tags, and media" },
    });
    qInp.value = this.galleryQuery;
    qInp.addEventListener("input", () => {
      this.galleryQuery = qInp.value;
      const selStart = qInp.selectionStart ?? qInp.value.length;
      const selEnd = qInp.selectionEnd ?? selStart;
      if (gt) clearTimeout(gt);
      gt = setTimeout(async () => {
        gt = null;
        if (this.activeTab !== "gallery" || !this.contentEl?.isConnected) return;
        await this.render({ preserveScroll: true });
        if (this.activeTab !== "gallery") return;
        const fresh = this.contentEl.querySelector(".at-lib-search");
        if (fresh) {
          fresh.focus();
          const posS = Math.min(selStart, fresh.value.length);
          const posE = Math.min(selEnd, fresh.value.length);
          fresh.setSelectionRange(posS, posE);
        }
      }, 160);
    });

    const isSelectActive = Boolean(this.gallerySelectMode || (this._selectedGalleryPaths && this._selectedGalleryPaths.size > 0));

    const counts = {
      all: allMedia.length,
      image: allMedia.filter((m) => m.kind === "image").length,
      video: allMedia.filter((m) => m.kind === "video").length,
      audio: allMedia.filter((m) => m.kind === "audio").length,
    };
    const allKindDefs = [
      { id: "all", label: "All" },
      { id: "image", label: "Images" },
      { id: "video", label: "Video" },
      { id: "audio", label: "Audio" },
    ];
    const kindCycle = allKindDefs.filter((k) => k.id === "all" || counts[k.id] > 0 || this.galleryFilter === k.id);

    // Filter and Display share the toolbar. Keep media criteria out of Display.
    if (typeof this._galDisplayCleanup === "function") this._galDisplayCleanup();
    const motionAutoplay = Boolean(s.galleryMotionAutoplay);
    const isEdge = Boolean(this.galleryCompact);
    const colCycle = [3, 4, 5];
    const curCols = colCycle.includes(Number(s.galleryColumns)) ? Number(s.galleryColumns) : 4;
    const curLayout = ["masonry", "grid", "cards", "cinema"].includes(s.galleryLayout) ? s.galleryLayout : "masonry";
    const galDispOpen = Boolean(this._galDisplayOpen);
    const isActiveNamedBoard = this.galleryBoard !== "all" && this.galleryBoard !== "favorites";

    this._dgLayoutSwitch(
      acts,
      [
        { id: "masonry", label: "Masonry", icon: "layout-cards" },
        { id: "grid", label: "Grid", icon: "layout-grid" },
        { id: "cards", label: "Cards", icon: "image" },
        { id: "cinema", label: "Cinema", icon: "film" },
      ],
      curLayout,
      async (id) => {
        if (curLayout === id) return;
        s.galleryLayout = id;
        this.plugin.playSound?.("morph");
        await this.plugin.saveSettings();
        await this.render({ preserveScroll: true });
        this.contentEl?.querySelector(".at-gal-layout-switch")?.focus({ preventScroll: true });
      },
      {
        cls: "at-gal-layout-switch",
        dataAttr: "data-gallery-layout",
        ariaLabel: "Gallery layout",
        morphKey: "gallery",
      }
    );

    const dispWrap = acts.createDiv({ cls: `at-display-wrap at-gal-display-wrap${galDispOpen ? " is-open" : ""}` });
    const dispBtn = dispWrap.createEl("button", {
      cls: `at-action-btn at-display-btn at-gal-display-btn${galDispOpen ? " is-active" : ""}`,
      attr: {
        type: "button",
        "aria-label": "Gallery display options",
        "aria-expanded": String(galDispOpen),
        "data-gallery-layout": curLayout,
        "data-gallery-cols": String(curCols),
        "data-gallery-density": isEdge ? "edge" : "cozy",
        ...(hasAnyVideo ? { "data-autoplay": motionAutoplay ? "loop" : "hover" } : {}),
        title: `Display options (${curCols} col · ${isEdge ? "Edge" : "Cozy"}${hasAnyVideo ? ` · ${motionAutoplay ? "Live Loop" : "Hover Play"}` : ""})`,
      },
    });
    setAtButtonContent(dispBtn, "sliders", "Display", {
      size: 12.5,
      accent: galDispOpen || isEdge || motionAutoplay || this.gallerySort !== "newest" || isSelectActive,
    });

    const dispMenu = dispWrap.createDiv({
      cls: "at-display-menu at-gal-display-menu",
      attr: { role: "dialog", "aria-label": "Gallery display controls" },
    });

    const closeGalDisp = (restoreFocus = false) => {
      this._galDisplayOpen = false;
      if (dispWrap.isConnected) {
        dispWrap.removeClass("is-open");
        dispBtn.removeClass("is-active");
        dispBtn.setAttribute("aria-expanded", "false");
      }
      if (typeof this._galDisplayCleanup === "function") this._galDisplayCleanup();
      if (restoreFocus) dispBtn.focus?.({ preventScroll: true });
    };
    const galDispHead = dispMenu.createDiv({ cls: "at-dg-menu-head" });
    galDispHead.createSpan({ cls: "at-dg-menu-title", text: "Display" });
    const galDispClose = galDispHead.createEl("button", {
      cls: "at-dg-menu-close",
      attr: { type: "button", "aria-label": "Close display menu", title: "Close" },
    });
    mountAtIcon(galDispClose, "close", { size: 12 });
    galDispClose.addEventListener("click", (e) => {
      e.stopPropagation();
      closeGalDisp(true);
    });
    const attachGalDispListeners = () => {
      if (typeof this._galDisplayCleanup === "function") this._galDisplayCleanup();
      const ac = typeof AbortController === "function" ? new AbortController() : null;
      const onDocClick = (ev) => {
        if (!dispWrap.isConnected || !dispWrap.contains(ev.target)) closeGalDisp();
      };
      const onDocKey = (ev) => {
        if (!dispWrap.isConnected || ev.key === "Escape") closeGalDisp();
      };
      const t = setTimeout(() => {
        if (!dispWrap.isConnected || !dispWrap.hasClass("is-open") || ac?.signal?.aborted) return;
        const opts = ac ? { signal: ac.signal } : undefined;
        document.addEventListener("click", onDocClick, opts);
        document.addEventListener("keydown", onDocKey, opts);
      }, 0);
      let unreg = null;
      const cleanup = () => {
        clearTimeout(t);
        if (ac) {
          try { ac.abort(); } catch (_) {}
        }
        document.removeEventListener("click", onDocClick);
        document.removeEventListener("keydown", onDocKey);
        if (typeof unreg === "function") {
          unreg();
          unreg = null;
        }
        if (this._galDisplayCleanup === cleanup) this._galDisplayCleanup = null;
      };
      this._galDisplayCleanup = cleanup;
      if (typeof this._registerCleanup === "function") {
        unreg = this._registerCleanup(cleanup);
      }
    };
    if (galDispOpen) attachGalDispListeners();

    // Section: Columns (3 | 4 | 5)
    const colsSec = dispMenu.createDiv({ cls: "at-display-sec" });
    colsSec.createDiv({ cls: "at-display-sec-lbl", text: "COLUMNS" });
    const colsSeg = colsSec.createDiv({ cls: "at-display-seg-row" });
    for (const cVal of colCycle) {
      const b = colsSeg.createEl("button", {
        cls: `at-display-seg-btn${curCols === cVal ? " is-active" : ""}`,
        text: `${cVal} col`,
        attr: {
          type: "button",
          "data-gallery-cols": String(cVal),
          "aria-pressed": String(curCols === cVal),
        },
      });
      b.addEventListener("click", async (e) => {
        e.stopPropagation();
        s.galleryColumns = cVal;
        this._galDisplayOpen = true;
        this.plugin.playSound?.("morph");
        await this.plugin.saveSettings();
        this.render({ preserveScroll: true });
      });
    }

    // Section: Spacing (Cozy | Edge)
    const densSec = dispMenu.createDiv({ cls: "at-display-sec" });
    densSec.createDiv({ cls: "at-display-sec-lbl", text: "SPACING" });
    const densSeg = densSec.createDiv({ cls: "at-display-seg-row" });
    for (const [dKey, dLbl, dVal] of [
      ["cozy", "Cozy", false],
      ["edge", "Edge", true],
    ]) {
      const active = isEdge === dVal;
      const b = densSeg.createEl("button", {
        cls: `at-display-seg-btn${active ? " is-active" : ""}`,
        text: dLbl,
        attr: {
          type: "button",
          "data-gallery-density": dKey,
          "aria-pressed": String(active),
        },
      });
      b.addEventListener("click", (e) => {
        e.stopPropagation();
        this.galleryCompact = dVal;
        this._galDisplayOpen = true;
        this.plugin.playSound?.("morph");
        this.render({ preserveScroll: true });
      });
    }

    // Section: Motion (Hover Play | Live Loop) when videos exist
    if (hasAnyVideo) {
      const motSec = dispMenu.createDiv({ cls: "at-display-sec" });
      motSec.createDiv({ cls: "at-display-sec-lbl", text: "MOTION" });
      const motSeg = motSec.createDiv({ cls: "at-display-seg-row" });
      for (const [mKey, mLbl, mVal] of [
        ["hover", "Hover Play", false],
        ["loop", "Live Loop", true],
      ]) {
        const active = motionAutoplay === mVal;
        const b = motSeg.createEl("button", {
          cls: `at-display-seg-btn${active ? " is-active" : ""}`,
          text: mLbl,
          attr: {
            type: "button",
            "data-autoplay": mKey,
            "aria-pressed": String(active),
          },
        });
        b.addEventListener("click", async (e) => {
          e.stopPropagation();
          s.galleryMotionAutoplay = mVal;
          this._galDisplayOpen = true;
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
          this.render({ preserveScroll: true });
        });
      }
    }

    // Section: Sort (tucked — the header keeps one primary action)
    const gallerySortDefs = [
      { id: "newest", label: "Newest" },
      { id: "oldest", label: "Oldest" },
      { id: "name", label: "A–Z" },
      { id: "size", label: "Largest" },
    ];
    if (isActiveNamedBoard || this.gallerySort === "manual") {
      gallerySortDefs.push({ id: "manual", label: "Board order" });
    }
    this._dgSegRow(
      dispMenu,
      "SORT",
      gallerySortDefs,
      this.gallerySort || "newest",
      (id) => {
        this.gallerySort = id;
        this._galDisplayOpen = true;
        this.plugin.playSound?.("morph");
        this.render({ preserveScroll: true });
      },
      { dataAttr: "data-gallery-sort" }
    );

    // Section: Curate (Select — New Board lives directly on the header bar)
    const curateSec = dispMenu.createDiv({ cls: "at-display-sec at-dg-sec" });
    curateSec.createDiv({ cls: "at-display-sec-lbl", text: "CURATE" });
    this._dgMenuItem(
      curateSec,
      "select-check",
      isSelectActive ? "Done Selecting" : "Select",
      () => {
        this._galDisplayOpen = false;
        const liveOn = Boolean(this.gallerySelectMode || (this._selectedGalleryPaths && this._selectedGalleryPaths.size > 0));
        if (liveOn) {
          this.clearGallerySelection();
        } else {
          this.gallerySelectMode = true;
          this.render({ preserveScroll: true });
          this.announceGalleryStatus?.("Selection mode enabled");
        }
      },
      {
        cls: "at-gal-select-toggle",
        active: isSelectActive,
        attr: { "data-gallery-select": isSelectActive ? "on" : "off", "aria-pressed": String(isSelectActive) },
      }
    );

    dispBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const willOpen = !dispWrap.hasClass("is-open");
      this._galDisplayOpen = willOpen;
      dispWrap.toggleClass("is-open", willOpen);
      dispBtn.toggleClass("is-active", willOpen);
      dispBtn.setAttribute("aria-expanded", String(willOpen));
      if (willOpen) attachGalDispListeners();
      else if (typeof this._galDisplayCleanup === "function") this._galDisplayCleanup();
    });

    // Calm tonal New Board creation button (distinct from global solid + Capture)
    const galNewBoardBtn = acts.createEl("button", {
      cls: `at-action-btn at-gal-new-board-btn${this._creatingGalleryBoard ? " is-active" : ""}`,
      attr: {
        type: "button",
        title: "Create a new moodboard",
        "aria-label": "New Board",
        "data-action": "gallery-new-board",
      },
    });
    setAtButtonContent(galNewBoardBtn, "plus", "New Board", { size: 12.5, accent: true });
    galNewBoardBtn.addEventListener("click", () => {
      this._creatingGalleryBoard = true;
      this.render({ preserveScroll: true });
      setTimeout(() => this.contentEl.querySelector(".at-gal-new-board-inp")?.focus(), 25);
    });

    // Calm tonal Upload action (matches Homelab's + Add Service restraint)
    const galUploadInp = acts.createEl("input", {
      type: "file",
      cls: "at-gal-hidden-input",
      attr: { multiple: "multiple", accept: "image/*,video/*,audio/*", tabindex: "-1", "aria-hidden": "true", style: "display:none;" },
    });
    galUploadInp.addEventListener("change", async () => {
      if (galUploadInp.files && galUploadInp.files.length > 0) {
        await this.uploadGalleryDroppedFiles(galUploadInp.files);
        galUploadInp.value = "";
      }
    });
    const galAddBtn = acts.createEl("button", {
      cls: "at-action-btn at-gal-add-btn",
      attr: {
        type: "button",
        title: "Upload images, video or audio to Gallery",
        "aria-label": "Upload media",
        "data-action": "gallery-add",
        "data-at-primary-capture": "1",
      },
    });
    setAtButtonContent(galAddBtn, "upload", "Upload", { size: 12.5, accent: true });
    galAddBtn.addEventListener("click", () => galUploadInp.click());

    // Keep board navigation and removable filter chips above the grid.
    const isMultiBoardsDock =
      boardNames.length >= 2 ||
      (boardNames.length >= 1 && Boolean(this.galleryTag)) ||
      Boolean(this._creatingGalleryBoard);
    const navDock = shell.createDiv({
      cls: `at-gal-nav-dock${isMultiBoardsDock ? " is-multi-boards" : ""}`,
    });

    const boardsCluster = navDock.createDiv({ cls: "at-gal-boards-cluster" });

    // Moodboards & Favorites Strip (supports Drag-to-Pin!)
    const { track: boardBar } = createAtelierRail(boardsCluster, {
      axis: "x",
      size: "compact",
      shellCls: "at-strip-rail-shell at-gal-boards-rail-shell",
      trackCls: "at-gal-boards-strip",
    });
    const addBoardChip = (id, label, count, onDropPath, canDelete = false, iconName = "") => {
      const chip = boardBar.createDiv({
        cls: `at-channel-chip at-gal-board-chip${this.galleryBoard === id ? " active" : ""}`,
        attr: {
          "data-gallery-board": id,
          title: onDropPath ? `Click to filter · Drop media here to pin to ${label}` : `Filter: ${label}`,
        },
      });
      if (iconName) mountAtIcon(chip, iconName, { size: 12, filled: iconName === "star-filled", accent: true });
      chip.createSpan({ text: label });
      if (count !== null) chip.createSpan({ cls: "at-ch-count", text: String(count) });
      chip.addEventListener("click", () => {
        this.galleryBoard = id;
        if (id === "all" || id === "favorites") {
          if (this.gallerySort === "manual") this.gallerySort = "newest";
        } else if (this.gallerySort === "newest") {
          this.gallerySort = "manual";
        }
        this.galleryLimit = 36;
        this._renamingGalleryBoard = false;
        this._editingGalleryBoardNote = false;
        this.render({ preserveScroll: true });
      });
      if (canDelete) {
        const delX = chip.createEl("button", {
          cls: "at-gal-board-del",
          attr: { type: "button", title: `Delete board "${label}" (files stay safe in vault)`, "aria-label": `Delete board ${label}` },
        });
        mountAtIcon(delX, "close", { size: 10 });
        delX.addEventListener("click", async (e) => {
          e.stopPropagation();
          delete s.galleryBoards[id];
          if (typeof CORE.setGalleryBoardMeta === "function") {
            s.galleryMeta = CORE.setGalleryBoardMeta(s.galleryMeta, id, null);
          }
          if (this.galleryBoard === id) {
            this.galleryBoard = "all";
            if (this.gallerySort === "manual") this.gallerySort = "newest";
            this._renamingGalleryBoard = false;
            this._editingGalleryBoardNote = false;
          }
          await this.plugin.saveSettings();
          new Notice(`Removed moodboard "${label}"`);
          this.render({ preserveScroll: true });
        });
      }
      if (onDropPath) {
        chip.addEventListener("dragover", (e) => {
          if (!this._draggedGalleryPath) return;
          e.preventDefault();
          chip.addClass("is-drop");
        });
        chip.addEventListener("dragleave", () => chip.removeClass("is-drop"));
        chip.addEventListener("drop", (e) => {
          e.preventDefault();
          chip.removeClass("is-drop");
          const p = this._draggedGalleryPath;
          this._draggedGalleryPath = "";
          if (p) onDropPath(p);
        });
      }
    };

    const favCount = allMedia.filter((m) => favSet.has(m.path)).length;
    addBoardChip("all", "All Media", allMedia.length, null);
    addBoardChip(
      "favorites",
      "Favorites",
      favCount,
      (p) => {
        if (!favSet.has(p)) {
          this.toggleGalleryFavorite(p);
          new Notice("Pinned to Favorites");
          this.render({ preserveScroll: true });
        }
      },
      false,
      "star-filled"
    );
    for (const bName of boardNames) {
      const bSet = new Set(Array.isArray(boards[bName]) ? boards[bName] : []);
      const bCnt = allMedia.filter((m) => bSet.has(m.path)).length;
      addBoardChip(
        bName,
        bName,
        bCnt,
        (p) => {
          if (!bSet.has(p)) {
            this.toggleGalleryBoardItem(bName, p);
            new Notice(`Pinned to "${bName}"`);
            this.render({ preserveScroll: true });
          }
        },
        true
      );
    }

    // Tracecards-inspired Board Shelf: up to eight pinned boards with visual covers.
    const shelfPins = CORE.getGalleryShelfPins(galleryMeta).filter((name) =>
      Object.prototype.hasOwnProperty.call(boards, name)
    );
    if (shelfPins.length > 0) {
      const shelf = shell.createDiv({ cls: "at-gal-shelf", attr: { "aria-label": "Pinned boards" } });
      const shelfHead = shelf.createDiv({ cls: "at-gal-shelf-head" });
      shelfHead.createSpan({ cls: "at-gal-shelf-kicker", text: "BOARD SHELF" });
      shelfHead.createSpan({ cls: "at-gal-shelf-hint", text: `${shelfPins.length}/8 · drag to arrange` });
      const shelfTrack = shelf.createDiv({ cls: "at-gal-shelf-track" });

      for (const pinName of shelfPins) {
        const paths = Array.isArray(boards[pinName]) ? boards[pinName] : [];
        const livePaths = paths.filter((p) => allMediaByPath.has(p));
        const coverItem = livePaths.map((p) => allMediaByPath.get(p)).find((m) => m && m.kind === "image") || null;
        const shelfCard = shelfTrack.createDiv({
          cls: `at-gal-shelf-card${this.galleryBoard === pinName ? " is-active" : ""}`,
          attr: {
            draggable: "true",
            "data-shelf-board": pinName,
          },
        });
        const openShelfBoard = () => {
          this.galleryBoard = pinName;
          if (this.gallerySort === "newest") this.gallerySort = "manual";
          this.galleryLimit = 36;
          this._renamingGalleryBoard = false;
          this._editingGalleryBoardNote = false;
          this.render({ preserveScroll: true });
        };
        const openBtn = shelfCard.createEl("button", {
          cls: "at-gal-shelf-open",
          attr: {
            type: "button",
            "aria-label": `Open board ${pinName}, ${livePaths.length} item${livePaths.length === 1 ? "" : "s"}`,
            "aria-current": this.galleryBoard === pinName ? "page" : "false",
            title: `Open ${pinName}`,
          },
        });
        const cover = openBtn.createDiv({ cls: "at-gal-shelf-cover" });
        if (coverItem) {
          const coverImg = cover.createEl("img", {
            cls: "at-gal-shelf-img",
            attr: { src: this.resolveAsset(coverItem.path), alt: "", loading: "lazy", decoding: "async" },
          });
          coverImg.addEventListener(
            "error",
            () => {
              coverImg.remove();
              cover.addClass("is-fallback");
              cover.createSpan({ text: pinName.slice(0, 1).toUpperCase() });
            },
            { once: true }
          );
        } else {
          cover.addClass("is-fallback");
          cover.createSpan({ text: pinName.slice(0, 1).toUpperCase() });
        }
        const shelfInfo = openBtn.createDiv({ cls: "at-gal-shelf-info" });
        shelfInfo.createSpan({ cls: "at-gal-shelf-name", text: pinName });
        shelfInfo.createSpan({
          cls: "at-gal-shelf-count",
          text: `${livePaths.length} item${livePaths.length === 1 ? "" : "s"}`,
        });
        openBtn.addEventListener("click", openShelfBoard);

        const unpinBtn = shelfCard.createEl("button", {
          cls: "at-gal-shelf-unpin",
          attr: { type: "button", "aria-label": `Unpin ${pinName} from shelf`, title: "Remove from shelf" },
        });
        mountAtIcon(unpinBtn, "close", { size: 10.5 });
        unpinBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          await this.toggleGalleryShelfPin(pinName);
          new Notice(`Removed "${pinName}" from shelf`);
          this.render({ preserveScroll: true });
        });

        shelfCard.addEventListener("dragstart", (e) => {
          if (e.target?.closest?.(".at-gal-shelf-unpin")) {
            e.preventDefault();
            return;
          }
          this._draggedShelfBoard = pinName;
          shelfCard.addClass("is-dragging");
          e.dataTransfer?.setData("text/plain", pinName);
          if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
        });
        shelfCard.addEventListener("dragend", () => {
          shelfCard.removeClass("is-dragging");
          this._draggedShelfBoard = "";
          shelfTrack.querySelectorAll(".at-gal-shelf-card").forEach((el) => {
            el.removeClass("is-drop");
            el.removeClass("is-drop-after");
          });
        });
        shelfCard.addEventListener("dragover", (e) => {
          const dragged = this._draggedShelfBoard;
          if (!dragged || dragged === pinName) return;
          e.preventDefault();
          const rect = shelfCard.getBoundingClientRect();
          const after = e.clientX > rect.left + rect.width / 2;
          shelfCard.addClass("is-drop");
          shelfCard.toggleClass("is-drop-after", after);
        });
        shelfCard.addEventListener("dragleave", (e) => {
          if (e.relatedTarget && shelfCard.contains(e.relatedTarget)) return;
          shelfCard.removeClass("is-drop");
          shelfCard.removeClass("is-drop-after");
        });
        shelfCard.addEventListener("drop", async (e) => {
          const dragged = this._draggedShelfBoard;
          if (!dragged || dragged === pinName) return;
          e.preventDefault();
          const rect = shelfCard.getBoundingClientRect();
          const position = e.clientX > rect.left + rect.width / 2 ? "after" : "before";
          shelfCard.removeClass("is-drop");
          shelfCard.removeClass("is-drop-after");
          this._draggedShelfBoard = "";
          const sNow = this.plugin.settings;
          const pinsNow = CORE.getGalleryShelfPins(sNow.galleryMeta);
          if (!pinsNow.includes(dragged) || !pinsNow.includes(pinName)) return;
          const nextPins = CORE.reorderGalleryBoardItems(pinsNow, dragged, pinName, position);
          if (JSON.stringify(nextPins) === JSON.stringify(pinsNow)) return;
          sNow.galleryMeta = CORE.setGalleryShelfPins(sNow.galleryMeta, nextPins);
          await this.plugin.saveSettings();
          this.render({ preserveScroll: true });
        });
      }
    }

    if (this.galleryTag) {
      const activeTagChip = boardsCluster.createDiv({
        cls: "at-channel-chip active at-gal-active-tag-chip",
        attr: { title: `Filtering by #${this.galleryTag} · Click to clear` },
      });
      mountAtIcon(activeTagChip, "tag", { size: 11.5, accent: true });
      activeTagChip.createSpan({ text: `#${this.galleryTag}` });
      const clrX = activeTagChip.createEl("button", {
        cls: "at-gal-board-del",
        attr: { type: "button", "aria-label": "Clear tag filter" },
      });
      mountAtIcon(clrX, "close", { size: 10 });
      activeTagChip.addEventListener("click", () => {
        this.galleryTag = "";
        this.galleryLimit = 36;
        this.render({ preserveScroll: true });
      });
    }

    if (this._creatingGalleryBoard) {
      const nbWrap = boardBar.createDiv({ cls: "at-gal-new-board-wrap" });
      const nbInp = nbWrap.createEl("input", {
        cls: "at-inline-input at-gal-new-board-inp",
        type: "text",
        placeholder: "Moodboard name + Enter...",
      });
      const commitBoard = async () => {
        const name = nbInp.value.trim();
        this._creatingGalleryBoard = false;
        if (!name) {
          this.render({ preserveScroll: true });
          return;
        }
        const low = name.toLowerCase();
        if (low === "all" || low === "favorites") {
          new Notice(`"${name}" is a reserved board name.`);
          this.render({ preserveScroll: true });
          return;
        }
        if (!s.galleryBoards || typeof s.galleryBoards !== "object") s.galleryBoards = {};
        if (!Array.isArray(s.galleryBoards[name])) s.galleryBoards[name] = [];
        await this.plugin.saveSettings();
        this.galleryBoard = name;
        this.gallerySort = "manual";
        this._renamingGalleryBoard = false;
        this._editingGalleryBoardNote = false;
        new Notice(`Created moodboard "${name}"`);
        this.render({ preserveScroll: true });
      };
      nbInp.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          commitBoard();
        } else if (e.key === "Escape") {
          e.preventDefault();
          this._creatingGalleryBoard = false;
          this.render({ preserveScroll: true });
        }
      });
      const nbAdd = nbWrap.createEl("button", { cls: "at-mini-btn active", text: "Create", attr: { type: "button" } });
      nbAdd.addEventListener("click", commitBoard);
    }

    // Smart Visual Categories with Bespoke Architectural Gallery Icon Family
    const smartGroupDefs = [
      { id: "all", label: "All", icon: "gallery-all" },
      { id: "motion", label: "Motion", icon: "gallery-motion" },
      { id: "stills", label: "Stills", icon: "gallery-stills" },
      { id: "screenshots", label: "Captures", icon: "gallery-captures" },
      { id: "quotes", label: "Quotes", icon: "gallery-quotes" },
      { id: "banners", label: "Banners", icon: "gallery-banners" },
      { id: "audio", label: "Audio", icon: "gallery-audio" },
    ].filter((g) => g.id === "all" || (groupCounts[g.id] || 0) > 0 || this.galleryGroup === g.id);

    const folders = Array.from(new Set(allMedia.map((m) => m.folder).filter(Boolean)))
      .sort((a, b) => a.localeCompare(b));
    const filters = [
      ["galleryGroup", smartGroupDefs, "Group"],
      ["galleryFilter", kindCycle, "Media type"],
    ];
    const activeFilters = filters.filter(([key]) => this[key] && this[key] !== "all");
    const folderActive = this.galleryFolder && this.galleryFolder !== "all";
    const count = activeFilters.length + Number(Boolean(folderActive));
    const setFilter = (key, id) => {
      this[key] = id;
      this.galleryLimit = 36;
      this._galDisplayOpen = false;
      this.render({ preserveScroll: true });
    };
    if (count || folders.length > 1 || filters.some(([, items]) => items.length > 2)) {
      const picker = this._mountAtPopover(acts, {
        key: "gallery-filters", icon: "sliders-horizontal", label: "Filter",
        ariaLabel: count > 0 ? `Gallery filters (${count} active)` : "Gallery filters",
        title: count > 0 ? `Filter gallery (${count} active)` : "Filter gallery",
        badge: count > 0,
        accent: count > 0,
        btnCls: `at-gal-filter-btn${count > 0 ? " has-active-filter" : ""}`,
        menuCls: "at-gallery-filters",
        build: (menu, close) => {
          for (const [key, items, label] of filters) {
            if (items.length <= 2 && (!this[key] || this[key] === "all")) continue;
            const choices = key === "galleryGroup" ? items.map(g => ({
              ...g, label: g.id === "all" ? g.label : g.label + " (" + (groupCounts[g.id] || 0) + ")",
            })) : items;
            this._dgSegRow(menu, label, choices, this[key] || "all", id => {
              close();
              setFilter(key, id);
            }, { dataAttr: key === "galleryGroup" ? "data-gallery-group" : "data-gallery-kind" });
          }
          if (folders.length > 1 || folderActive) {
            const field = menu.createEl("label", { cls: "at-display-sec at-dg-sec" });
            field.createSpan({ cls: "at-display-sec-lbl", text: "Folder" });
            const select = field.createEl("select", {
              cls: "at-lib-sort at-gal-folder-select", attr: { "aria-label": "Filter gallery folder" },
            });
            for (const folder of ["all", ...folders]) {
              const option = select.createEl("option", { text: folder === "all" ? "All folders" : folder });
              option.value = folder;
            }
            select.value = this.galleryFolder || "all";
            select.addEventListener("change", () => {
              close();
              setFilter("galleryFolder", select.value);
            });
          }
        },
      });
      picker.btn.addEventListener("click", () => closeGalDisp());
      dispBtn.addEventListener("click", () => picker.close());
      acts.insertBefore(picker.wrap, dispWrap);
    }
    if (count) {
      const chips = navDock.createDiv({ cls: "at-gallery-applied" });
      const addChip = (key, label) => {
        const chip = chips.createEl("button", {
          cls: "at-channel-chip active", text: label + " ×",
          attr: { type: "button", title: label, "aria-label": "Clear " + label + " filter" },
        });
        chip.addEventListener("click", () => setFilter(key, "all"));
      };
      for (const [key, items] of activeFilters) addChip(key, items.find(g => g.id === this[key])?.label || this[key]);
      if (folderActive) addChip("galleryFolder", this.galleryFolder);
    }

    const gq = (this.galleryQuery || "").trim().toLowerCase();
    const isNamedBoard = this.galleryBoard !== "all" && this.galleryBoard !== "favorites";
    const activeBoardSet =
      isNamedBoard
        ? new Set(Array.isArray(boards[this.galleryBoard]) ? boards[this.galleryBoard] : [])
        : null;
    const activeBoardOrder =
      isNamedBoard && Array.isArray(boards[this.galleryBoard])
        ? new Map(boards[this.galleryBoard].map((path, index) => [path, index]))
        : null;

    const filtered = allMedia
      .filter((m) => {
        const info = assetMetaByPath.get(m.path);
        if (this.galleryBoard === "favorites" && !favSet.has(m.path)) return false;
        if (activeBoardSet && !activeBoardSet.has(m.path)) return false;
        if (this.galleryFilter !== "all" && m.kind !== this.galleryFilter) return false;
        if ((this.galleryGroup || "all") !== "all" && info?.group !== this.galleryGroup) return false;
        if (this.galleryFolder !== "all" && m.folder !== this.galleryFolder) return false;
        if (this.galleryTag && !(info?.tags || []).includes(this.galleryTag)) return false;
        if (gq) {
          const linkText = (info?.links || [])
            .map((link) => `${link.label || ""} ${link.url || ""}`)
            .join(" ");
          const hay = `${info?.displayTitle || ""} ${info?.description || ""} ${linkText} ${(info?.tags || []).map((t) => `#${t}`).join(" ")} ${info?.group || ""} ${m.name} ${m.folder} ${m.ext}`.toLowerCase();
          if (!hay.includes(gq)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (this.gallerySort === "manual" && activeBoardOrder) {
          const ai = activeBoardOrder.has(a.path) ? activeBoardOrder.get(a.path) : Number.MAX_SAFE_INTEGER;
          const bi = activeBoardOrder.has(b.path) ? activeBoardOrder.get(b.path) : Number.MAX_SAFE_INTEGER;
          return ai - bi;
        }
        if (this.gallerySort === "oldest") return (a.mtime || 0) - (b.mtime || 0);
        if (this.gallerySort === "name") {
          const at = assetMetaByPath.get(a.path)?.displayTitle || a.name || "";
          const bt = assetMetaByPath.get(b.path)?.displayTitle || b.name || "";
          return String(at).localeCompare(String(bt));
        }
        if (this.gallerySort === "size") return (b.size || 0) - (a.size || 0);
        return (b.mtime || 0) - (a.mtime || 0);
      });

    if (galCountPill.isConnected) {
      galCountPill.textContent =
        filtered.length !== allMedia.length ? `${filtered.length} / ${allMedia.length}` : `${allMedia.length} MEDIA`;
    }

    this._galleryFilteredItems = filtered;
    const isCuratedBoard = this.galleryBoard !== "all";
    const boardItems =
      this.galleryBoard === "favorites"
        ? allMedia.filter((m) => favSet.has(m.path))
        : activeBoardSet
          ? allMedia.filter((m) => activeBoardSet.has(m.path))
          : filtered;

    // Curated Board Header Bar (for named boards and Favorites)
    if (isCuratedBoard) {
      const boardKey = this.galleryBoard === "favorites" ? "favorites" : this.galleryBoard;
      const boardDisplayTitle = this.galleryBoard === "favorites" ? "Favorites" : this.galleryBoard;
      const boardMeta =
        typeof CORE.getGalleryBoardMeta === "function"
          ? CORE.getGalleryBoardMeta(galleryMeta, boardKey)
          : { description: "", updatedAt: "" };
      const exportItems = filtered.length > 0 ? filtered : boardItems;

      const boardHead = shell.createDiv({
        cls: "at-gal-board-header",
        attr: { "data-board-name": boardKey },
      });
      const headMain = boardHead.createDiv({ cls: "at-gal-board-head-main" });
      const titleRow = headMain.createDiv({ cls: "at-gal-board-title-row" });
      mountAtIcon(titleRow, this.galleryBoard === "favorites" ? "star-filled" : "layers", {
        size: 15,
        filled: this.galleryBoard === "favorites",
        accent: true,
      });

      if (isNamedBoard && this._renamingGalleryBoard) {
        const renInp = titleRow.createEl("input", {
          cls: "at-inline-input at-gal-board-rename-inp",
          type: "text",
          value: boardDisplayTitle,
          placeholder: "Board name...",
          attr: { "aria-label": "Rename board" },
        });
        const renSave = titleRow.createEl("button", {
          cls: "at-mini-btn active at-gal-board-rename-save",
          text: "Save",
          attr: { type: "button" },
        });
        const renCancel = titleRow.createEl("button", {
          cls: "at-mini-btn ghost",
          text: "Cancel",
          attr: { type: "button" },
        });
        const commitRen = () => this.renameGalleryBoard(boardDisplayTitle, renInp.value);
        renSave.addEventListener("click", commitRen);
        renCancel.addEventListener("click", () => {
          this._renamingGalleryBoard = false;
          this.render({ preserveScroll: true });
        });
        renInp.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            commitRen();
          } else if (e.key === "Escape") {
            e.preventDefault();
            this._renamingGalleryBoard = false;
            this.render({ preserveScroll: true });
          }
        });
        setTimeout(() => {
          if (renInp.isConnected) {
            renInp.focus();
            renInp.select();
          }
        }, 20);
      } else {
        titleRow.createEl("h3", { cls: "at-gal-board-title", text: boardDisplayTitle });
      }

      titleRow.createSpan({
        cls: "at-gal-board-count",
        text: `${boardItems.length} item${boardItems.length === 1 ? "" : "s"}`,
      });
      if (isNamedBoard && this.gallerySort === "manual" && filtered.length > 1) {
        titleRow.createSpan({
          cls: "at-gal-board-order-hint",
          text: "Drag cards or Alt+Arrow to reorder",
        });
      }

      // Inline editable Board Note / Description
      const noteRow = headMain.createDiv({ cls: "at-gal-board-note-row" });
      if (this._editingGalleryBoardNote) {
        let noteCancelled = false;
        let noteCommitted = false;
        const noteInp = noteRow.createEl("input", {
          cls: "at-inline-input at-gal-board-note-inp",
          type: "text",
          value: boardMeta.description || "",
          placeholder: "Board note...",
          attr: { "aria-label": "Board description" },
        });
        const commitNote = async () => {
          if (noteCancelled || noteCommitted) return;
          noteCommitted = true;
          const val = noteInp.value.trim();
          this._editingGalleryBoardNote = false;
          if (typeof CORE.setGalleryBoardMeta === "function") {
            s.galleryMeta = CORE.setGalleryBoardMeta(s.galleryMeta, boardKey, { description: val });
          }
          await this.plugin.saveSettings();
          this.render({ preserveScroll: true });
        };
        noteInp.addEventListener("blur", () => {
          commitNote();
        });
        noteInp.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            commitNote();
          } else if (e.key === "Escape") {
            e.preventDefault();
            noteCancelled = true;
            this._editingGalleryBoardNote = false;
            this.render({ preserveScroll: true });
          }
        });
        setTimeout(() => {
          if (noteInp.isConnected) {
            noteInp.focus();
            noteInp.select();
          }
        }, 20);
      } else {
        const noteBtn = noteRow.createEl("button", {
          cls: `at-gal-board-note-btn${boardMeta.description ? "" : " is-empty"}`,
          attr: {
            type: "button",
            title: "Click to edit board note",
            "data-board-action": "edit-note",
          },
        });
        noteBtn.createSpan({
          cls: "at-gal-board-note-text",
          text: boardMeta.description || "Add note...",
        });
        mountAtIcon(noteBtn, "edit", { size: 11, cls: "at-gal-board-note-ico" });
        noteBtn.addEventListener("click", () => {
          this._editingGalleryBoardNote = true;
          this._renamingGalleryBoard = false;
          this.render({ preserveScroll: true });
        });
      }

      const headActs = boardHead.createDiv({ cls: "at-gal-board-head-acts" });
      if (isNamedBoard) {
        const renBtn = headActs.createEl("button", {
          cls: `at-mini-btn ghost at-gal-board-rename-btn${this._renamingGalleryBoard ? " active" : ""}`,
          attr: { type: "button", "data-board-action": "rename", title: `Rename board "${boardDisplayTitle}"` },
        });
        setAtButtonContent(renBtn, "edit", "Rename", { size: 11.5 });
        renBtn.addEventListener("click", () => {
          this._renamingGalleryBoard = !this._renamingGalleryBoard;
          if (this._renamingGalleryBoard) this._editingGalleryBoardNote = false;
          this.render({ preserveScroll: true });
        });

        const shelfPinned = shelfPins.includes(this.galleryBoard);
        const shelfBtn = headActs.createEl("button", {
          cls: `at-mini-btn${shelfPinned ? " active" : " ghost"} at-gal-board-shelf-btn`,
          attr: {
            type: "button",
            "data-board-action": "toggle-shelf",
            "aria-pressed": String(shelfPinned),
            title: shelfPinned ? `Remove "${boardDisplayTitle}" from Board Shelf` : `Pin "${boardDisplayTitle}" to Board Shelf`,
          },
        });
        setAtButtonContent(shelfBtn, "pin", shelfPinned ? "On Shelf" : "Pin Shelf", { size: 11.5 });
        shelfBtn.addEventListener("click", async () => {
          const result = await this.toggleGalleryShelfPin(this.galleryBoard);
          if (result.full) {
            new Notice("Board Shelf is full (8 boards). Unpin one first.");
            return;
          }
          new Notice(result.pinned ? `Pinned "${boardDisplayTitle}" to Board Shelf` : `Removed "${boardDisplayTitle}" from Board Shelf`);
          this.render({ preserveScroll: true });
        });
      }

      const expMdB = headActs.createEl("button", {
        cls: "at-mini-btn ghost at-gal-board-export-md",
        attr: {
          type: "button",
          "data-board-action": "export-md",
          title: "Export curated board to Markdown note (.md)",
        },
      });
      setAtButtonContent(expMdB, "script", "Export Note", { size: 11.5 });
      if (exportItems.length === 0) expMdB.disabled = true;
      expMdB.addEventListener("click", () =>
        this.exportGalleryCollection("md", {
          title: boardDisplayTitle,
          items: exportItems,
          description: boardMeta.description,
        })
      );

      const expCanvasB = headActs.createEl("button", {
        cls: "at-mini-btn at-gal-board-export-canvas",
        attr: {
          type: "button",
          "data-board-action": "export-canvas",
          title: "Export curated board to Obsidian Canvas (.canvas)",
        },
      });
      setAtButtonContent(expCanvasB, "canvas", "Export Canvas", { size: 11.5 });
      if (exportItems.length === 0) expCanvasB.disabled = true;
      expCanvasB.addEventListener("click", () =>
        this.exportGalleryCollection("canvas", {
          title: boardDisplayTitle,
          items: exportItems,
          description: boardMeta.description,
        })
      );
    }

    if (filtered.length === 0) {
      const emp = shell.createDiv({ cls: "at-panel at-home-empty-card" });
      const galArt = emp.createDiv({ cls: "at-motion-graphic" });
      mountSvgMarkup(galArt, CORE.buildMotionGraphicSvg("gallery"));
      emp.createEl("h4", {
        cls: "at-panel-title",
        text:
          allMedia.length === 0
            ? "Your Inspiration Gallery is ready"
            : activeBoardSet
            ? `No pins in "${this.galleryBoard}" yet`
            : this.galleryBoard === "favorites"
            ? "No favorites pinned yet"
            : "No media matches this filter",
      });
      emp.createDiv({
        cls: "at-eco-desc",
        text:
          allMedia.length === 0
            ? "Drop images, motion clips, or audio references right onto this page — they'll save to your vault and arrange here automatically."
            : activeBoardSet
            ? `Switch to All Media and drag any card onto "${this.galleryBoard}", or drop new files here to pin them right in.`
            : this.galleryBoard === "favorites"
            ? "Click the star on any image, motion clip, or audio card to save it here."
            : "Try clearing your search or switching back to All visuals.",
      });
      if (
        this.galleryBoard !== "all" ||
        this.galleryFolder !== "all" ||
        this.galleryFilter !== "all" ||
        (this.galleryGroup || "all") !== "all" ||
        this.galleryTag ||
        gq
      ) {
        const backB = emp.createEl("button", {
          cls: "at-action-btn",
          text: this.galleryBoard !== "all" ? "Show All Media" : "Clear Filters",
          attr: { type: "button" },
        });
        backB.addEventListener("click", () => {
          this.galleryBoard = "all";
          if (this.gallerySort === "manual") this.gallerySort = "newest";
          this.galleryFolder = "all";
          this.galleryFilter = "all";
          this.galleryGroup = "all";
          this.galleryTag = "";
          this.galleryQuery = "";
          this._renamingGalleryBoard = false;
          this._editingGalleryBoardNote = false;
          this.render({ preserveScroll: true });
        });
      }
      const emptyBatchHost = shell.createDiv({ cls: "at-gal-batch-host" });
      this._syncGallerySelectionUi = () => {
        const on = Boolean(this.gallerySelectMode || (this._selectedGalleryPaths && this._selectedGalleryPaths.size > 0));
        const selectToggleBtn = this.contentEl?.querySelector?.(".at-gal-select-toggle");
        if (selectToggleBtn) {
          selectToggleBtn.toggleClass("is-active", on);
          selectToggleBtn.setAttribute("data-gallery-select", on ? "on" : "off");
          selectToggleBtn.setAttribute("aria-pressed", on ? "true" : "false");
          const lbl = selectToggleBtn.querySelector(".at-dg-item-lbl");
          if (lbl) lbl.textContent = on ? "Done Selecting" : "Select";
        }
        this.renderGalleryBatchBar(emptyBatchHost, { filtered, allMedia, assetMetaByPath });
      };
      this._syncGallerySelectionUi();
      return;
    }

    const shown = filtered.slice(0, this.galleryLimit);
    if (!this._selectedGalleryPaths) this._selectedGalleryPaths = new Set();
    const gridSelectOn = Boolean(this.gallerySelectMode || this._selectedGalleryPaths.size > 0);
    const grid = shell.createDiv({
      cls: `at-masonry-grid cols-${curCols}${this.galleryCompact ? " is-edge" : ""}${gridSelectOn ? " is-select-mode" : ""}`,
      attr: {
        role: "listbox",
        "aria-label": "Inspiration Gallery",
        "aria-multiselectable": "true",
        "data-at-gallery-layout": curLayout,
      },
    });

    const batchHost = shell.createDiv({ cls: "at-gal-batch-host" });
    const cardElsByPath = new Map();
    const longPressTimers = new Set();
    if (typeof this._registerCleanup === "function") {
      this._registerCleanup(() => {
        for (const tid of longPressTimers) clearTimeout(tid);
        longPressTimers.clear();
      });
    }

    const syncSelectionUi = () => {
      const on = Boolean(this.gallerySelectMode || this._selectedGalleryPaths.size > 0);
      grid.toggleClass("is-select-mode", on);
      const selectToggleBtn = this.contentEl?.querySelector?.(".at-gal-select-toggle");
      if (selectToggleBtn) {
        selectToggleBtn.toggleClass("is-active", on);
        selectToggleBtn.setAttribute("data-gallery-select", on ? "on" : "off");
        selectToggleBtn.setAttribute("aria-pressed", on ? "true" : "false");
        const lbl = selectToggleBtn.querySelector(".at-dg-item-lbl");
        if (lbl) lbl.textContent = on ? "Done Selecting" : "Select";
      }

      for (const [p, cardEl] of cardElsByPath.entries()) {
        const isSel = this._selectedGalleryPaths.has(p);
        cardEl.toggleClass("is-selected", isSel);
        cardEl.setAttribute("aria-selected", isSel ? "true" : "false");
        const chk = cardEl.querySelector(".at-gal-select-check");
        if (chk) {
          chk.classList.toggle("is-selected", isSel);
          chk.setAttribute("aria-pressed", isSel ? "true" : "false");
        }
      }

      this.renderGalleryBatchBar(batchHost, { filtered, allMedia, assetMetaByPath });
    };
    this._syncGallerySelectionUi = syncSelectionUi;

    const toggleCardSelection = (idx, path, { range = false, enterSelectMode = true } = {}) => {
      if (!path) return;
      if (enterSelectMode) this.gallerySelectMode = true;
      if (range && this._galleryLastSelectIdx >= 0 && this._galleryLastSelectIdx < shown.length) {
        const lo = Math.min(this._galleryLastSelectIdx, idx);
        const hi = Math.max(this._galleryLastSelectIdx, idx);
        const shouldSelect = !this._selectedGalleryPaths.has(path) || hi > lo;
        for (let k = lo; k <= hi; k++) {
          if (shown[k]?.path) {
            if (shouldSelect) this._selectedGalleryPaths.add(shown[k].path);
            else this._selectedGalleryPaths.delete(shown[k].path);
          }
        }
      } else if (this._selectedGalleryPaths.has(path)) {
        this._selectedGalleryPaths.delete(path);
      } else {
        this._selectedGalleryPaths.add(path);
      }
      this._galleryLastSelectIdx = idx;
      this._galleryFocusedPath = path;
      syncSelectionUi();
      this.announceGalleryStatus(
        this._selectedGalleryPaths.size > 0
          ? `${this._selectedGalleryPaths.size} visual${this._selectedGalleryPaths.size === 1 ? "" : "s"} selected`
          : "Selection cleared"
      );
    };

    const setRovingFocusCard = (targetCard) => {
      if (!targetCard) return;
      for (const cEl of grid.querySelectorAll(".at-masonry-card")) {
        cEl.setAttribute("tabindex", cEl === targetCard ? "0" : "-1");
      }
      const p = targetCard.getAttribute("data-gallery-path") || "";
      if (p) this._galleryFocusedPath = p;
    };

    // Determine initial roving tabindex card (restore focused path or default to first)
    let activeFocusIdx = 0;
    if (this._galleryFocusedPath) {
      const foundIdx = shown.findIndex((m) => m.path === this._galleryFocusedPath);
      if (foundIdx >= 0) activeFocusIdx = foundIdx;
    }

    // Bounded Video Preview Decode Queue + Capped Live Loop Playback (zero HTTP/1.1 socket starvation!)
    const videoEntries = [];
    const videoEntryByEl = new WeakMap();
    const priorityDecodeQueue = [];
    const offscreenDecodeQueue = [];
    const videoTimers = new Set();
    const intersectingVideoEntries = new Set();
    const playingVideoEntries = new Set();
    const MAX_CONCURRENT_VIDEO_LOADS_WHILE_IMGS = 2;
    const MAX_CONCURRENT_VIDEO_LOADS_IDLE = 4;
    const MAX_CONCURRENT_VIDEO_PLAY = 5;
    let pendingImageLoads = 0;
    let activeVideoLoads = 0;
    let videoQueueReady = false;
    let videoPipelineDestroyed = false;

    const cleanupVideoPipeline = () => {
      if (videoPipelineDestroyed) return;
      videoPipelineDestroyed = true;
      for (const tid of videoTimers) clearTimeout(tid);
      videoTimers.clear();
      priorityDecodeQueue.length = 0;
      offscreenDecodeQueue.length = 0;
      for (const ent of playingVideoEntries) {
        try { ent.vid.pause(); } catch (_) {}
      }
      playingVideoEntries.clear();
      intersectingVideoEntries.clear();
      if (this._galleryVideoObserver) {
        try { this._galleryVideoObserver.disconnect(); } catch (_) {}
        this._galleryVideoObserver = null;
      }
      if (this._galleryVideoCleanup === cleanupVideoPipeline) {
        this._galleryVideoCleanup = null;
      }
    };
    this._galleryVideoCleanup = cleanupVideoPipeline;
    if (typeof this._registerCleanup === "function") {
      this._registerCleanup(cleanupVideoPipeline);
    }

    const syncLiveLoopPlayback = () => {
      if (!motionAutoplay || videoPipelineDestroyed) return;
      for (const ent of Array.from(playingVideoEntries)) {
        if (!intersectingVideoEntries.has(ent) || !ent.vid.isConnected || ent.failed) {
          playingVideoEntries.delete(ent);
          try { ent.vid.pause(); } catch (_) {}
          ent.syncPlayBtnState(false);
        }
      }
      for (const ent of intersectingVideoEntries) {
        if (playingVideoEntries.size >= MAX_CONCURRENT_VIDEO_PLAY) break;
        if (playingVideoEntries.has(ent) || !ent.loaded || ent.failed || !ent.vid.isConnected) continue;
        playingVideoEntries.add(ent);
        ent.vid
          .play()
          .then(() => {
            if (videoPipelineDestroyed || !intersectingVideoEntries.has(ent) || ent.failed) {
              playingVideoEntries.delete(ent);
              try { ent.vid.pause(); } catch (_) {}
              ent.syncPlayBtnState(false);
              return;
            }
            ent.syncPlayBtnState(true);
          })
          .catch(() => {
            playingVideoEntries.delete(ent);
          });
      }
    };

    const pumpVideoQueue = () => {
      if (videoPipelineDestroyed || !videoQueueReady) return;
      const maxLoads =
        pendingImageLoads > 0 ? MAX_CONCURRENT_VIDEO_LOADS_WHILE_IMGS : MAX_CONCURRENT_VIDEO_LOADS_IDLE;
      while (activeVideoLoads < maxLoads && (priorityDecodeQueue.length > 0 || offscreenDecodeQueue.length > 0)) {
        const ent = priorityDecodeQueue.length > 0 ? priorityDecodeQueue.shift() : offscreenDecodeQueue.shift();
        if (!ent || ent.started || ent.loaded || ent.failed || !ent.vid.isConnected) continue;
        ent.started = true;
        activeVideoLoads += 1;
        let slotReleased = false;
        let slotTimer = null;
        const releaseSlot = () => {
          if (slotReleased) return;
          slotReleased = true;
          if (slotTimer !== null) {
            clearTimeout(slotTimer);
            videoTimers.delete(slotTimer);
            slotTimer = null;
          }
          activeVideoLoads = Math.max(0, activeVideoLoads - 1);
          pumpVideoQueue();
        };
        ent.releaseSlot = releaseSlot;
        slotTimer = setTimeout(() => {
          videoTimers.delete(slotTimer);
          slotTimer = null;
          releaseSlot();
        }, 2500);
        videoTimers.add(slotTimer);

        ent.vid.preload = "auto";
        ent.vid.src = ent.src;
        try { ent.vid.load(); } catch (_) {}
      }
    };

    const enqueueVideoDecode = (ent, { priority = false } = {}) => {
      if (videoPipelineDestroyed || !ent || ent.started || ent.loaded || ent.failed || !ent.vid.isConnected) return;
      if (priority) {
        if (ent.queuedPriority) return;
        ent.queuedPriority = true;
        ent.queued = true;
        priorityDecodeQueue.push(ent);
      } else {
        if (ent.queued) return;
        ent.queued = true;
        offscreenDecodeQueue.push(ent);
      }
      pumpVideoQueue();
    };

    const ensureVideoLoadedImmediate = (ent) => {
      if (videoPipelineDestroyed || !ent || ent.failed || !ent.vid.isConnected) return;
      if (!ent.vid.getAttribute("src")) {
        ent.started = true;
        ent.queued = true;
        ent.vid.preload = "auto";
        ent.vid.src = ent.src;
        try { ent.vid.load(); } catch (_) {}
      }
    };

    if (typeof IntersectionObserver === "function") {
      this._galleryVideoObserver = new IntersectionObserver(
        (entries) => {
          if (videoPipelineDestroyed) return;
          const vh = window.innerHeight || 900;
          for (const entry of entries) {
            const ent = videoEntryByEl.get(entry.target);
            if (!ent || ent.failed) continue;
            const inViewport =
              entry.isIntersecting &&
              entry.boundingClientRect.bottom > 0 &&
              entry.boundingClientRect.top < vh;
            if (entry.isIntersecting) {
              enqueueVideoDecode(ent, { priority: inViewport });
            }
            if (motionAutoplay) {
              if (inViewport) intersectingVideoEntries.add(ent);
              else intersectingVideoEntries.delete(ent);
            }
          }
          if (motionAutoplay) syncLiveLoopPlayback();
        },
        { rootMargin: "140px 0px", threshold: [0, 0.15] }
      );
    }

    shown.forEach((m, idx) => {
      const isFav = favSet.has(m.path);
      const isSel = this._selectedGalleryPaths.has(m.path);
      const info = assetMetaByPath.get(m.path) || {
        group: m.kind === "video" ? "motion" : "stills",
        isMotion: m.kind === "video",
        isAnimatedImage: false,
        isRawHash: false,
        hasCustomTitle: false,
        displayTitle: m.name,
        tags: [],
        motionBadge: String(m.ext || "").toUpperCase(),
      };
      const card = grid.createDiv({
        cls: `at-masonry-card kind-${m.kind}${info.isMotion ? " is-motion" : ""}${info.isRawHash && !info.hasCustomTitle ? " is-untitled-hash" : ""}${isFav ? " is-fav" : ""}${isSel ? " is-selected" : ""}`,
        attr: {
          draggable: "true",
          role: "option",
          "aria-label": info.displayTitle,
          "aria-selected": isSel ? "true" : "false",
          tabindex: idx === activeFocusIdx ? "0" : "-1",
          "data-gallery-group": info.group,
          "data-gallery-path": m.path,
          "data-gallery-idx": String(idx),
        },
      });
      cardElsByPath.set(m.path, card);
      const mediaWrap = card.createDiv({ cls: "at-gal-card-media" });

      card.addEventListener("focus", () => {
        setRovingFocusCard(card);
      });

      // Touch Long-Press (~480ms) enters select mode cleanly & suppresses trailing click
      let lpTimer = null;
      let lpStartX = 0;
      let lpStartY = 0;
      let lpFired = false;
      const cancelLongPress = () => {
        if (lpTimer !== null) {
          clearTimeout(lpTimer);
          longPressTimers.delete(lpTimer);
          lpTimer = null;
        }
      };
      card.addEventListener("pointerdown", (e) => {
        if (e.pointerType !== "touch") return;
        if (e.target?.closest?.("button, a, audio, input, select")) return;
        cancelLongPress();
        lpFired = false;
        lpStartX = e.clientX;
        lpStartY = e.clientY;
        lpTimer = setTimeout(() => {
          longPressTimers.delete(lpTimer);
          lpTimer = null;
          lpFired = true;
          card._suppressNextClick = true;
          this.gallerySelectMode = true;
          this._selectedGalleryPaths.add(m.path);
          this._galleryLastSelectIdx = idx;
          this._galleryFocusedPath = m.path;
          syncSelectionUi();
          this.announceGalleryStatus(`Selected ${info.displayTitle}`);
          const clearSuppress = setTimeout(() => {
            longPressTimers.delete(clearSuppress);
            card._suppressNextClick = false;
          }, 650);
          longPressTimers.add(clearSuppress);
        }, 480);
        longPressTimers.add(lpTimer);
      });
      card.addEventListener("pointermove", (e) => {
        if (lpTimer === null) return;
        if (Math.hypot(e.clientX - lpStartX, e.clientY - lpStartY) > 10) {
          cancelLongPress();
        }
      });
      card.addEventListener("pointerup", (e) => {
        cancelLongPress();
        if (lpFired) {
          e.preventDefault();
          lpFired = false;
        }
      });
      card.addEventListener("pointercancel", () => {
        cancelLongPress();
        lpFired = false;
      });
      card.addEventListener("contextmenu", (e) => {
        if (lpFired || card._suppressNextClick) {
          e.preventDefault();
        }
      });

      card.addEventListener("dragstart", (e) => {
        cancelLongPress();
        this._draggedGalleryPath = m.path;
        card.addClass("is-dragging");
        e.dataTransfer?.setData("text/plain", `![[${m.path}]]`);
      });
      card.addEventListener("dragend", () => {
        card.removeClass("is-dragging");
        card.removeClass("is-reorder-over");
        card.removeClass("is-reorder-after");
        this._draggedGalleryPath = "";
        document.querySelectorAll(".at-gal-board-chip.is-drop").forEach((el) => el.classList.remove("is-drop"));
      });

      if (isNamedBoard && this.gallerySort === "manual" && activeBoardSet) {
        card.addEventListener("dragover", (e) => {
          const dragged = this._draggedGalleryPath;
          if (!dragged || dragged === m.path) return;
          e.preventDefault();
          const rect = card.getBoundingClientRect();
          const after = e.clientX > rect.left + rect.width / 2;
          card.addClass("is-reorder-over");
          card.toggleClass("is-reorder-after", after);
          if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
        });
        card.addEventListener("dragleave", (e) => {
          if (e.relatedTarget && card.contains(e.relatedTarget)) return;
          card.removeClass("is-reorder-over");
          card.removeClass("is-reorder-after");
        });
        card.addEventListener("drop", async (e) => {
          const dragged = this._draggedGalleryPath;
          if (!dragged || dragged === m.path) return;
          e.preventDefault();
          e.stopPropagation();
          const rect = card.getBoundingClientRect();
          const position = e.clientX > rect.left + rect.width / 2 ? "after" : "before";
          card.removeClass("is-reorder-over");
          card.removeClass("is-reorder-after");
          this._draggedGalleryPath = "";
          const moved = await this.moveGalleryBoardItem(this.galleryBoard, dragged, m.path, position);
          if (moved) {
            this._galleryFocusedPath = dragged;
            new Notice(`Reordered "${this.galleryBoard}"`);
            await this.render({ preserveScroll: true });
            setTimeout(() => {
              const target = Array.from(this.contentEl?.querySelectorAll?.(".at-masonry-card") || []).find(
                (el) => el.getAttribute("data-gallery-path") === dragged
              );
              target?.focus?.({ preventScroll: true });
            }, 30);
          }
        });
      }

      // Top-left multi-select checkbox button
      const selCheck = mediaWrap.createEl("button", {
        cls: `at-gal-select-check${isSel ? " is-selected" : ""}`,
        attr: {
          type: "button",
          tabindex: "-1",
          "aria-label": `Select ${info.displayTitle}`,
          "aria-pressed": isSel ? "true" : "false",
          title: isSel ? "Deselect visual" : "Select visual (Shift+Click for range)",
        },
      });
      mountAtIcon(selCheck, "check", { size: 12, strokeWidth: 2 });
      selCheck.addEventListener("click", (e) => {
        e.stopPropagation();
        e.preventDefault();
        toggleCardSelection(idx, m.path, { range: e.shiftKey, enterSelectMode: true });
      });

      const src = this.resolveAsset(m.path);
      const applyCardCoverCrop = (mediaEl, naturalW, naturalH) => {
        if (curLayout !== "cards" || !info.coverCrop || !mediaEl) return;
        if (!(naturalW > 0) || !(naturalH > 0)) return;
        const fitted = CORE.fitGalleryCoverCrop(info.coverCrop, naturalW, naturalH, 3 / 2);
        if (!Array.isArray(fitted) || fitted.length !== 4) return;
        const [x, y, width, height] = fitted;
        if (!(width > 0) || !(height > 0)) return;
        mediaEl.style.position = "absolute";
        mediaEl.style.width = `${(100 / width).toFixed(3)}%`;
        mediaEl.style.height = `${(100 / height).toFixed(3)}%`;
        mediaEl.style.maxWidth = "none";
        mediaEl.style.left = `${((-x / width) * 100).toFixed(3)}%`;
        mediaEl.style.top = `${((-y / height) * 100).toFixed(3)}%`;
        mediaEl.style.right = "auto";
        mediaEl.style.bottom = "auto";
        mediaEl.style.objectFit = "fill";
        mediaWrap.addClass("has-custom-crop");
      };
      if (m.kind === "image") {
        const img = mediaWrap.createEl("img", {
          cls: "at-masonry-img",
          attr: { src, alt: info.displayTitle, decoding: "async" },
        });
        const applyImageCrop = () => applyCardCoverCrop(img, img.naturalWidth, img.naturalHeight);
        img.addEventListener("load", applyImageCrop, { once: true });
        if (img.complete) applyImageCrop();
        if (!img.complete) {
          pendingImageLoads += 1;
          let imgDone = false;
          const onImgSettled = () => {
            if (imgDone) return;
            imgDone = true;
            pendingImageLoads = Math.max(0, pendingImageLoads - 1);
            if (pendingImageLoads === 0 && !videoPipelineDestroyed) {
              videoQueueReady = true;
              pumpVideoQueue();
            }
          };
          img.addEventListener("load", onImgSettled, { once: true });
          img.addEventListener("error", () => {
            onImgSettled();
            card.remove();
          }, { once: true });
        } else {
          img.addEventListener("error", () => card.remove());
        }
        if (info.isAnimatedImage) {
          const mBadge = mediaWrap.createSpan({ cls: "at-masonry-badge is-motion is-animated-img" });
          mBadge.createSpan({ cls: "at-motion-pulse", attr: { "aria-hidden": "true" } });
          mBadge.createSpan({ text: info.motionBadge || "MOTION" });
        }
      } else if (m.kind === "video") {
        // Lazy-mounted <video>: yields HTTP/1.1 sockets to <img> cards first; decoded via bounded 2-slot queue
        const vid = mediaWrap.createEl("video", {
          cls: "at-masonry-video",
          attr: { "data-video-src": src, muted: "", loop: "", playsinline: "", preload: "none" },
        });
        vid.muted = true;
        const vBadge = mediaWrap.createSpan({ cls: "at-masonry-badge is-motion" });
        vBadge.createSpan({ cls: "at-motion-pulse", attr: { "aria-hidden": "true" } });
        mountAtIcon(vBadge, "play", { size: 9.5, filled: true });
        const vBadgeText = vBadge.createSpan({ text: info.motionBadge || m.ext.toUpperCase() });

        // Hover-free touch-accessible video Play/Pause toggle button
        const playToggleBtn = mediaWrap.createEl("button", {
          cls: "at-gal-vid-play-btn",
          attr: {
            type: "button",
            tabindex: "-1",
            "aria-label": `Play ${info.displayTitle}`,
            "aria-pressed": "false",
            "data-vid-playing": "false",
            title: "Play / Pause clip",
          },
        });
        const syncPlayBtnState = (playing) => {
          if (!playToggleBtn.isConnected) return;
          playToggleBtn.empty();
          mountAtIcon(playToggleBtn, playing ? "pause" : "play", { size: 15, filled: !playing });
          playToggleBtn.toggleClass("is-playing", playing);
          playToggleBtn.setAttribute("aria-pressed", playing ? "true" : "false");
          playToggleBtn.setAttribute("data-vid-playing", playing ? "true" : "false");
          playToggleBtn.setAttribute("aria-label", `${playing ? "Pause" : "Play"} ${info.displayTitle}`);
          card.toggleClass("is-playing", playing);
        };
        syncPlayBtnState(false);

        const vidEntry = {
          vid,
          card,
          src,
          queued: false,
          started: false,
          loaded: false,
          failed: false,
          didPreviewSeek: false,
          previewSeekTime: 0,
          releaseSlot: null,
          syncPlayBtnState,
        };
        videoEntries.push(vidEntry);
        videoEntryByEl.set(vid, vidEntry);

        playToggleBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          e.preventDefault();
          if (vid.paused) {
            ensureVideoLoadedImmediate(vidEntry);
            vid.play().then(() => syncPlayBtnState(true)).catch(() => {});
          } else {
            vid.pause();
            syncPlayBtnState(false);
          }
        });
        vid.addEventListener("playing", () => {
          if (vid.readyState >= 2) card.addClass("has-video-frame");
          syncPlayBtnState(true);
        });
        vid.addEventListener("pause", () => syncPlayBtnState(false));

        const progTrack = mediaWrap.createDiv({ cls: "at-gal-vid-progress", attr: { "aria-hidden": "true" } });
        const progFill = progTrack.createDiv({ cls: "at-gal-vid-progress-fill" });

        const onFrameDecoded = () => {
          if (!vid.isConnected || vidEntry.failed) return;
          if (vid.readyState >= 2) {
            card.addClass("has-video-frame");
            vidEntry.loaded = true;
            if (typeof vidEntry.releaseSlot === "function") vidEntry.releaseSlot();
            // Gently skip 0.00s black fade-in ONLY after Frame 1 is decoded & >=0.15s is seekable + buffered
            if (
              !vidEntry.didPreviewSeek &&
              !motionAutoplay &&
              vid.paused &&
              Number.isFinite(vid.duration) &&
              vid.duration > 0.3 &&
              vid.currentTime < 0.05 &&
              vid.seekable &&
              vid.seekable.length > 0 &&
              vid.seekable.end(0) >= 0.15 &&
              vid.buffered &&
              vid.buffered.length > 0 &&
              vid.buffered.end(0) >= 0.15
            ) {
              vidEntry.didPreviewSeek = true;
              const target = Math.min(0.15, Math.max(0.1, vid.duration - 0.1));
              vidEntry.previewSeekTime = target;
              try {
                vid.currentTime = target;
              } catch (_) {}
            }
            if (motionAutoplay) syncLiveLoopPlayback();
          }
        };

        vid.addEventListener("loadedmetadata", () => {
          const dur = typeof CORE.formatMediaDuration === "function" ? CORE.formatMediaDuration(vid.duration) : "";
          if (dur && vBadgeText.isConnected) vBadgeText.textContent = dur;
          applyCardCoverCrop(vid, vid.videoWidth, vid.videoHeight);
        });
        vid.addEventListener("loadeddata", onFrameDecoded);
        vid.addEventListener("canplay", onFrameDecoded);
        vid.addEventListener("seeked", () => {
          if (vid.isConnected && vid.readyState >= 2) card.addClass("has-video-frame");
        });
        vid.addEventListener("error", () => {
          vidEntry.failed = true;
          playingVideoEntries.delete(vidEntry);
          intersectingVideoEntries.delete(vidEntry);
          if (typeof vidEntry.releaseSlot === "function") vidEntry.releaseSlot();
          if (card.isConnected) card.remove();
          if (motionAutoplay) syncLiveLoopPlayback();
        });
        vid.addEventListener("timeupdate", () => {
          if (vid.duration > 0 && progFill.isConnected) {
            const pct = Math.min(100, Math.max(0, (vid.currentTime / vid.duration) * 100));
            progFill.style.width = `${pct.toFixed(1)}%`;
          }
        });

        if (!motionAutoplay) {
          card.addEventListener("mouseenter", () => {
            ensureVideoLoadedImmediate(vidEntry);
            vid.play().then(() => syncPlayBtnState(true)).catch(() => {});
          });
          card.addEventListener("mouseleave", () => {
            vid.pause();
            if (vid.readyState >= 2 && vid.seekable && vid.seekable.length > 0) {
              try {
                vid.currentTime = vidEntry.previewSeekTime > 0 ? vidEntry.previewSeekTime : 0;
              } catch (_) {}
            }
            progFill.style.width = "0%";
            syncPlayBtnState(false);
          });
        }
      } else {
        const aud = mediaWrap.createDiv({ cls: "at-masonry-audio-box" });
        const aBadge = aud.createSpan({ cls: "at-masonry-badge" });
        mountAtIcon(aBadge, "gallery-audio", { size: 12, accent: true });
        aBadge.createSpan({ text: m.ext.toUpperCase() });
        aud.createDiv({ cls: "at-masonry-audio-title", text: info.displayTitle });
        const audEl = aud.createEl("audio", { cls: "at-masonry-audio-el", attr: { src, controls: "", preload: "metadata" } });
        audEl.addEventListener("click", (e) => e.stopPropagation());
      }

      // Unified card click handler (supports Select Mode, Shift+Click range, Long-Press suppression, & Lightbox)
      card.addEventListener("click", (e) => {
        if (e.target?.closest?.("button, a, audio, input, select")) return;
        if (card._suppressNextClick) {
          card._suppressNextClick = false;
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (e.shiftKey || this.gallerySelectMode || this._selectedGalleryPaths.size > 0) {
          e.preventDefault();
          toggleCardSelection(idx, m.path, { range: e.shiftKey, enterSelectMode: true });
          setRovingFocusCard(card);
          return;
        }
        this._galleryFocusedPath = m.path;
        this.openGalleryLightbox(filtered, idx);
      });

      const starB = mediaWrap.createEl("button", {
        cls: `at-gal-star-btn${isFav ? " active" : ""}`,
        attr: {
          type: "button",
          tabindex: "-1",
          title: isFav ? "Remove favorite" : "Favorite media",
          "aria-label": `Favorite ${info.displayTitle}`,
          "aria-pressed": isFav ? "true" : "false",
        },
      });
      mountAtIcon(starB, isFav ? "star-filled" : "star", { size: 13.5, filled: isFav });
      starB.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggleGalleryFavorite(m.path);
        this.render({ preserveScroll: true });
      });

      const ov = mediaWrap.createDiv({ cls: "at-masonry-overlay" });
      const ovLeft = ov.createDiv({ cls: "at-masonry-ov-left" });
      ovLeft.createSpan({ cls: "at-masonry-cap", text: info.displayTitle });
      if (info.tags.length > 0) {
        const tagLine = ovLeft.createDiv({ cls: "at-gal-card-tags" });
        for (const tg of info.tags.slice(0, 2)) {
          const tBtn = tagLine.createEl("button", {
            cls: "at-gal-card-tag",
            text: `#${tg}`,
            attr: {
              type: "button",
              tabindex: "-1",
              "data-gallery-tag": tg,
              title: `Filter Gallery by #${tg}`,
            },
          });
          tBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            e.preventDefault();
            this.galleryTag = this.galleryTag === tg ? "" : tg;
            this.galleryLimit = 36;
            this.render({ preserveScroll: true });
          });
        }
        if (info.tags.length > 2) tagLine.createSpan({ cls: "at-gal-card-tag is-more", text: `+${info.tags.length - 2}` });
      }
      const ovActs = ov.createDiv({ cls: "at-masonry-ov-acts" });
      const boardPinB = ovActs.createEl("button", {
        cls: "at-mini-btn ghost at-gal-ov-board",
        attr: { type: "button", tabindex: "-1", title: "Pin to Moodboard", "aria-label": `Pin ${info.displayTitle} to board` },
      });
      mountAtIcon(boardPinB, "layers", { size: 11.5 });
      boardPinB.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openGalleryLightbox(filtered, idx, { focusBoards: true });
      });
      const titleEditB = ovActs.createEl("button", {
        cls: "at-mini-btn ghost at-gal-ov-edit",
        attr: { type: "button", tabindex: "-1", title: "Inspect & edit title or tags", "aria-label": `Edit title for ${info.displayTitle}` },
      });
      mountAtIcon(titleEditB, "edit", { size: 11.5 });
      titleEditB.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openGalleryLightbox(filtered, idx, { focusTitle: true });
      });
      const copyB = ovActs.createEl("button", {
        cls: "at-mini-btn",
        text: "Embed",
        attr: { type: "button", tabindex: "-1", title: `Copy ![[${m.path}]]` },
      });
      copyB.addEventListener("click", async (e) => {
        e.stopPropagation();
        try {
          await navigator.clipboard.writeText(`![[${m.path}]]`);
          new Notice(`Copied ![[${m.name}.${m.ext}]]`);
        } catch (_) {}
      });

      // Tracecards-style card face: title, short description, tags and a primary link.
      const body = card.createDiv({ cls: "at-gal-card-body" });
      body.createDiv({ cls: "at-gal-card-title", text: info.displayTitle });
      if (info.description) {
        body.createDiv({ cls: "at-gal-card-desc", text: info.description });
      }
      if (info.tags.length > 0) {
        const bodyTags = body.createDiv({ cls: "at-gal-card-body-tags" });
        for (const tg of info.tags.slice(0, 4)) {
          const tBtn = bodyTags.createEl("button", {
            cls: "at-gal-card-tag",
            text: `#${tg}`,
            attr: {
              type: "button",
              tabindex: "-1",
              "data-gallery-tag": tg,
              title: `Filter Gallery by #${tg}`,
            },
          });
          tBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            e.preventDefault();
            this.galleryTag = this.galleryTag === tg ? "" : tg;
            this.galleryLimit = 36;
            this.render({ preserveScroll: true });
          });
        }
        if (info.tags.length > 4) {
          bodyTags.createSpan({ cls: "at-gal-card-tag is-more", text: `+${info.tags.length - 4}` });
        }
      }
      if (info.links.length > 0) {
        const linkRow = body.createDiv({ cls: "at-gal-card-links" });
        const primary = info.links[0];
        const linkEl = linkRow.createEl("a", {
          cls: "at-gal-card-link",
          attr: {
            href: primary.url,
            target: "_blank",
            rel: "noopener noreferrer",
            tabindex: "-1",
            title: primary.url,
          },
        });
        mountAtIcon(linkEl, "link-2", { size: 11, accent: true });
        linkEl.createSpan({
          text: primary.label || CORE.formatGalleryLinkLabel(primary.url),
        });
        linkEl.addEventListener("click", (e) => e.stopPropagation());
        if (info.links.length > 1) {
          linkRow.createSpan({ cls: "at-gal-card-link-more", text: `+${info.links.length - 1}` });
        }
      }
    });

    // Scoped Spatial Keyboard Navigation on .at-masonry-grid (modern-web-guidance spatial-navigation + accessibility)
    const isEditableOrigin = (e) => {
      const origin = (typeof e.composedPath === "function" ? e.composedPath()[0] : e.target) || e.target;
      if (!origin) return false;
      if (typeof origin.matches === "function" && origin.matches(':read-write, select, input[type="range"], [role="slider"]')) {
        return true;
      }
      const tn = String(origin.tagName || "").toUpperCase();
      return tn === "INPUT" || tn === "TEXTAREA" || tn === "SELECT" || Boolean(origin.isContentEditable);
    };

    let spaceArmedPath = "";
    grid.addEventListener("keydown", (e) => {
      if (e.defaultPrevented || isEditableOrigin(e)) return;

      // Alt+Arrow reorders within the active curated board while Board order is active.
      if (
        e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.shiftKey &&
        isNamedBoard &&
        this.gallerySort === "manual" &&
        activeBoardSet
      ) {
        const deltaByKey = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 };
        const delta = deltaByKey[e.key];
        if (!delta) return;
        const activeEl = document.activeElement;
        const curCard =
          activeEl && activeEl.classList?.contains("at-masonry-card") && grid.contains(activeEl) ? activeEl : null;
        if (!curCard) return;
        const path = curCard.getAttribute("data-gallery-path") || "";
        const order = Array.isArray(boards[this.galleryBoard]) ? boards[this.galleryBoard] : [];
        const currentIdx = order.indexOf(path);
        const targetIdx = currentIdx + delta;
        if (currentIdx < 0 || targetIdx < 0 || targetIdx >= order.length) return;
        e.preventDefault();
        e.stopPropagation();
        const targetPath = order[targetIdx];
        const position = delta > 0 ? "after" : "before";
        void (async () => {
          const moved = await this.moveGalleryBoardItem(this.galleryBoard, path, targetPath, position);
          if (!moved) return;
          this._galleryFocusedPath = path;
          await this.render({ preserveScroll: true });
          this.announceGalleryStatus(`Moved to position ${targetIdx + 1} of ${order.length}`);
          setTimeout(() => {
            const fresh = Array.from(this.contentEl?.querySelectorAll?.(".at-masonry-card") || []).find(
              (el) => el.getAttribute("data-gallery-path") === path
            );
            fresh?.focus?.({ preventScroll: true });
          }, 30);
        })();
        return;
      }

      // Ctrl/Cmd+A selects all visible filtered visuals
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === "a") {
        e.preventDefault();
        e.stopPropagation();
        this.selectAllVisibleGallery();
        return;
      }

      // Ignore any other modifier combinations
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;

      if (e.key === "Escape") {
        if (this._selectedGalleryPaths.size > 0 || this.gallerySelectMode) {
          e.preventDefault();
          e.stopPropagation();
          this.clearGallerySelection();
        }
        return;
      }

      const activeEl = document.activeElement;
      const curCard =
        activeEl && activeEl.classList?.contains("at-masonry-card") && grid.contains(activeEl) ? activeEl : null;
      if (!curCard) return;

      const dirMap = {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "up",
        ArrowDown: "down",
      };
      const dir = dirMap[e.key];
      if (dir) {
        const visibleCards = Array.from(grid.querySelectorAll(".at-masonry-card")).filter((el) =>
          typeof el.checkVisibility === "function" ? el.checkVisibility() : el.offsetParent !== null
        );
        const curIdx = visibleCards.indexOf(curCard);
        if (curIdx >= 0 && typeof CORE.getGallerySpatialNeighbor === "function") {
          const rects = visibleCards.map((el) => el.getBoundingClientRect());
          const nextIdx = CORE.getGallerySpatialNeighbor(rects, curIdx, dir);
          if (nextIdx >= 0 && visibleCards[nextIdx]) {
            e.preventDefault();
            e.stopPropagation();
            const nextCard = visibleCards[nextIdx];
            setRovingFocusCard(nextCard);
            nextCard.focus({ preventScroll: true });
            if (typeof nextCard.scrollIntoView === "function") {
              nextCard.scrollIntoView({ block: "nearest", inline: "nearest" });
            }
          }
          // If nextIdx === -1: intentionally do NOT call preventDefault(), preserving native scroll
        }
        return;
      }

      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        const p = curCard.getAttribute("data-gallery-path") || "";
        const idxNum = Number(curCard.getAttribute("data-gallery-idx"));
        if (this.gallerySelectMode) {
          if (p) toggleCardSelection(Number.isFinite(idxNum) ? idxNum : 0, p, { enterSelectMode: true });
        } else if (Number.isFinite(idxNum) && filtered[idxNum]) {
          this.openGalleryLightbox(filtered, idxNum);
        }
        return;
      }

      // Space: prevent scroll on keydown, trigger selection toggle on keyup!
      if (e.key === " " || e.code === "Space") {
        e.preventDefault();
        e.stopPropagation();
        spaceArmedPath = curCard.getAttribute("data-gallery-path") || "";
      }
    });

    grid.addEventListener("keyup", (e) => {
      if (e.defaultPrevented || isEditableOrigin(e)) return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
      if (e.key === " " || e.code === "Space") {
        const activeEl = document.activeElement;
        const curCard =
          activeEl && activeEl.classList?.contains("at-masonry-card") && grid.contains(activeEl) ? activeEl : null;
        if (!curCard) {
          spaceArmedPath = "";
          return;
        }
        const p = curCard.getAttribute("data-gallery-path") || "";
        if (!p || (spaceArmedPath && spaceArmedPath !== p)) {
          spaceArmedPath = "";
          return;
        }
        spaceArmedPath = "";
        e.preventDefault();
        e.stopPropagation();
        const idxNum = Number(curCard.getAttribute("data-gallery-idx"));
        toggleCardSelection(Number.isFinite(idxNum) ? idxNum : 0, p, { enterSelectMode: true });
      }
    });

    if (videoEntries.length > 0) {
      if (this._galleryVideoObserver) {
        for (const ent of videoEntries) this._galleryVideoObserver.observe(ent.vid);
      }
      // Start video decode the instant <img> tiles finish (or after 60ms ceiling) so sockets prioritize images first
      const startVideoDecode = () => {
        if (videoPipelineDestroyed) return;
        videoQueueReady = true;
        if (!this._galleryVideoObserver) {
          for (const ent of videoEntries.slice(0, 8)) enqueueVideoDecode(ent);
        }
        pumpVideoQueue();
      };
      if (pendingImageLoads === 0) {
        const fastTimer = setTimeout(() => {
          videoTimers.delete(fastTimer);
          startVideoDecode();
        }, 16);
        videoTimers.add(fastTimer);
      } else {
        const startDecodeTimer = setTimeout(() => {
          videoTimers.delete(startDecodeTimer);
          startVideoDecode();
        }, 60);
        videoTimers.add(startDecodeTimer);
      }
    }

    if (filtered.length > shown.length) {
      const moreWrap = shell.createDiv({ cls: "at-list-more-wrap" });
      const moreB = moreWrap.createEl("button", {
        cls: "at-action-btn",
        text: `Load more (${filtered.length - shown.length} remaining)`,
      });
      moreB.addEventListener("click", () => {
        this.galleryLimit += 36;
        this.render({ preserveScroll: true });
      });
    }

    // Place sticky floating Batch Action Bar host as the last direct child of shell
    shell.appendChild(batchHost);
    syncSelectionUi();
    void liveStatusEl;
  }
  }
  for (const k of Object.getOwnPropertyNames(_StudioSpacesGalleryMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioSpacesGalleryMethods.prototype[k];
  }
})();
