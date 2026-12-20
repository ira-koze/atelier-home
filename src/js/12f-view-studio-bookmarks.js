/* ==========================================================================
 * THE ATELIER — Studio Space: Bookmarks Cosmos & Browser Clipper
 * Module: src/js/12f-view-studio-bookmarks.js
 * ==========================================================================
 *
 * Responsibility:
 *   1. AtelierBrowserClipperModal — One-click Bookmarklet & Chrome/Brave/Arc
 *      MV3 Browser Extension setup guide (reachable from Bookmarks toolbar and
 *      03j-space-guided-setup.js).
 *   2. Vault-native Bookmarks Collections, Channels & Flows CRUD:
 *        resolveVaultBookmarksPath, resolveNativeBookmarksPath,
 *        getBookmarkCollectionsMap, renameBookmarkCollection,
 *        toggleBookmarkCollectionConnection, deleteBookmarkCollection,
 *        getBookmarkFlows, saveBookmarkFlow, deleteBookmarkFlow
 *   3. Bookmark Capture, Enrichment & Cover Caching:
 *        quickSaveBookmark, mutateBookmarkItem, deleteBookmarkItem,
 *        fetchBookmarkMetadata, cacheBookmarkCoverLocally,
 *        enrichBookmarkMetadataAsync, applyBookmarkMetadataPatchesBatch,
 *        fetchMissingBookmarkCovers, cacheRemoteBookmarkCoversLocally,
 *        sendBookmarkCoverToGallery, mergeGrimoireBookmarks
 *   4. Bookmarks Cosmos Space UI & Modals:
 *        mountBookmarkBadge, mountBookmarkVisualStage, openBookmarkQuickPeek
 *        (inspector/detail modal with 4-color priority & progressive controls),
 *        openBookmarkFlowBuilder, renderBookmarks
 *
 * Load Order:
 *   Concatenated by build.mjs after 12e-view-studio-habits.js and before
 *   12g-view-studio-homelab-email.js. Attaches methods onto
 *   AtelierStudioView.prototype (defined in 07-view-studio-shell.js).
 *
 * Dependencies:
 *   - Modal, Notice, AtelierStudioView (01-constants.js, 07-view-studio-shell.js)
 *   - Shared Display Grammar (_mountAtPopover, _dgSegRow, _dgMenuItem, _dgLayoutSwitch)
 *     in 12-view-studio-spaces.js
 *   - CORE bookmarks engine (02f-bookmarks-core.js, 02u-progressive-discovery-core.js)
 * ========================================================================== */

class AtelierBrowserClipperModal extends Modal {
  constructor(app, plugin, view, opts = {}) {
    super(app);
    this.plugin = plugin;
    this.view = view || null;
    this.opts = opts || {};
    const detectedVault = typeof app?.vault?.getName === "function" ? String(app.vault.getName() || "").trim() : "";
    this.vaultName = detectedVault;
    this.autoSave = true;
    this.focusSection = String(opts.section || "").toLowerCase(); // "bookmarklet" | "extension" | ""
  }

  _getExtensionPaths() {
    const relPath = "3-resources/Integrations/browser-extension";
    let absPath = "";
    try {
      const base = this.app?.vault?.adapter?.getBasePath?.();
      if (base) {
        absPath =
          typeof joinVaultFsPath === "function"
            ? joinVaultFsPath(base, "3-resources", "Integrations", "browser-extension")
            : `${String(base).replace(/[\\/]+$/, "")}/${relPath}`;
      }
    } catch (_) {}
    return { relPath, absPath };
  }

  onOpen() {
    const { modalEl } = this;
    modalEl.addClass("atelier-modal", "at-modal-shell", "at-bm-browser-modal");
    CORE?.collapseMobileSidebarsForSetup?.(this.view || this.plugin || this);
    this._heldMobileSetup = Boolean(CORE?.setMobileSetupOpenState?.(true, this.view || this.plugin || this));
    if (typeof this.plugin?.applyAtelierAppearance === "function") {
      this.plugin.applyAtelierAppearance(modalEl);
    }
    if (typeof CORE?.markFeatureDiscovered === "function" && this.plugin?.settings) {
      const res = CORE.markFeatureDiscovered(this.plugin.settings, "bookmarks-clipper");
      if (res?.changed) this.plugin.saveSettings?.().catch?.(() => {});
    }
    this._render();
  }

  _render() {
    const { contentEl } = this;
    contentEl.empty();

    const head = contentEl.createDiv({ cls: "at-bm-browser-head" });
    const titleWrap = head.createDiv({ cls: "at-bm-browser-title-wrap" });
    const icoHost = titleWrap.createSpan({ cls: "at-bm-browser-head-ico", attr: { "aria-hidden": "true" } });
    if (typeof mountAtIcon === "function") mountAtIcon(icoHost, "external-link", { size: 16, accent: true });
    const titleText = titleWrap.createDiv({ cls: "at-bm-browser-title-col" });
    titleText.createEl("h3", { cls: "at-bm-browser-title", text: "Save from Any Browser" });
    titleText.createDiv({
      cls: "at-bm-browser-sub",
      text: "Clip any webpage straight into your local Atelier Bookmarks — no account, no cloud sync required.",
    });

    const cfgRow = contentEl.createDiv({ cls: "at-bm-browser-cfg" });
    const vaultWrap = cfgRow.createDiv({ cls: "at-bm-browser-cfg-field" });
    vaultWrap.createSpan({ cls: "at-bm-browser-cfg-lbl", text: "TARGET VAULT" });
    const vaultInp = vaultWrap.createEl("input", {
      cls: "at-inline-input at-bm-browser-vault-inp",
      type: "text",
      value: this.vaultName,
      placeholder: "Active Obsidian vault (auto)",
      attr: { "aria-label": "Target Obsidian vault name" },
    });

    const modeWrap = cfgRow.createEl("label", { cls: "at-bm-browser-mode-toggle" });
    const modeChk = modeWrap.createEl("input", { type: "checkbox" });
    modeChk.checked = this.autoSave;
    modeWrap.createSpan({ text: "Save immediately on click (auto-save)" });

    const cards = contentEl.createDiv({ cls: "at-bm-browser-grid" });

    // Option 1: Instant Bookmarklet (Zero Install)
    const bmCard = cards.createDiv({
      cls: `at-bm-browser-card${this.focusSection === "bookmarklet" ? " is-highlighted" : ""}`,
      attr: { "data-browser-option": "bookmarklet" },
    });
    const bmCardHead = bmCard.createDiv({ cls: "at-bm-browser-card-head" });
    bmCardHead.createSpan({ cls: "at-bm-browser-badge", text: "OPTION 1 · ZERO INSTALL" });
    bmCardHead.createEl("h4", { cls: "at-bm-browser-card-title", text: "Instant Bookmarklet" });
    bmCard.createDiv({
      cls: "at-bm-browser-card-desc",
      text: "Drag this button onto your bookmarks bar in Safari, Chrome, Arc, Brave, Edge, or Firefox. Click it on any page (even with text highlighted!) to save straight to Atelier.",
    });
    if (typeof CORE?.buildBookmarkBarStepSvg === "function" && typeof mountSvgMarkup === "function") {
      const bmMotion = bmCard.createDiv({ cls: "at-bm-bar-motion", attr: { "data-motion-kind": "drag-bar" } });
      mountSvgMarkup(bmMotion, CORE.buildBookmarkBarStepSvg("drag-bar"));
      bmMotion.createDiv({ cls: "at-bm-bar-motion-cap", text: "1. Drag pill  →  2. Drop on Bookmarks Bar  →  3. Click on any page" });
    }

    const pillRow = bmCard.createDiv({ cls: "at-bm-bookmarklet-row" });
    const getHref = () =>
      typeof CORE?.buildAtelierBookmarkletHref === "function"
        ? CORE.buildAtelierBookmarkletHref(this.vaultName, { auto: this.autoSave })
        : "javascript:void(0)";

    const dragPill = pillRow.createEl("a", {
      cls: "at-bm-bookmarklet-pill",
      attr: {
        href: getHref(),
        draggable: "true",
        title: "Drag this button onto your browser's Bookmarks Bar",
        "data-action": "drag-bookmarklet",
      },
    });
    if (typeof mountAtIcon === "function") mountAtIcon(dragPill, "bookmark-plus", { size: 14 });
    dragPill.createSpan({ text: "Save to Atelier" });
    dragPill.addEventListener("click", (e) => {
      e.preventDefault();
      new Notice("Drag 'Save to Atelier' to your browser's bookmarks bar — or use Copy Code.");
    });

    const copyCodeBtn = pillRow.createEl("button", {
      cls: "at-action-btn at-bm-browser-copy-btn",
      attr: { type: "button", "data-action": "copy-bookmarklet-code" },
    });
    if (typeof setAtButtonContent === "function") {
      setAtButtonContent(copyCodeBtn, "copy", "Copy Code", { size: 12.5 });
    } else {
      copyCodeBtn.setText("Copy Code");
    }
    copyCodeBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(getHref());
        new Notice("Bookmarklet code copied ✓ Paste it into any browser bookmark URL.");
      } catch (_) {
        new Notice("Could not access clipboard — expand the snippet below to copy manually.");
      }
    });

    const codeDet = bmCard.createEl("details", { cls: "at-bm-browser-code-det" });
    codeDet.createEl("summary", { cls: "at-bm-browser-code-sum", text: "View bookmarklet code (manual setup)" });
    const codePre = codeDet.createEl("code", { cls: "at-bm-browser-code-pre", text: getHref() });

    const syncBookmarklet = () => {
      const nextHref = getHref();
      dragPill.setAttribute("href", nextHref);
      codePre.textContent = nextHref;
    };
    vaultInp.addEventListener("input", () => {
      this.vaultName = vaultInp.value.trim();
      syncBookmarklet();
    });
    modeChk.addEventListener("change", () => {
      this.autoSave = modeChk.checked;
      syncBookmarklet();
    });

    // Option 2: Native Manifest V3 Browser Extension
    const extCard = cards.createDiv({
      cls: `at-bm-browser-card${this.focusSection === "extension" ? " is-highlighted" : ""}`,
      attr: { "data-browser-option": "extension" },
    });
    const extHead = extCard.createDiv({ cls: "at-bm-browser-card-head" });
    extHead.createSpan({ cls: "at-bm-browser-badge", text: "OPTION 2 · CHROME / ARC / BRAVE / EDGE / FIREFOX" });
    extHead.createEl("h4", { cls: "at-bm-browser-card-title", text: "Native Browser Extension" });
    extCard.createDiv({
      cls: "at-bm-browser-card-desc",
      text: "Zero-dependency Manifest V3 extension with minimal activeTab permissions, tags, unified priority colors, and quote capture.",
    });

    const { relPath, absPath } = this._getExtensionPaths();
    if (typeof CORE?.buildBookmarkBarStepSvg === "function" && typeof mountSvgMarkup === "function") {
      const extMotion = extCard.createDiv({ cls: "at-bm-bar-motion", attr: { "data-motion-kind": "extension" } });
      mountSvgMarkup(extMotion, CORE.buildBookmarkBarStepSvg("extension"));
      extMotion.createDiv({ cls: "at-bm-bar-motion-cap", text: "1. Developer mode  →  2. Load unpacked  →  3. Alt+Shift+B" });
    }
    const pathRow = extCard.createDiv({ cls: "at-bm-browser-path-row" });
    pathRow.createEl("code", {
      cls: "at-bm-browser-path",
      text: `${relPath}/`,
      attr: { title: absPath || `${relPath}/` },
    });
    const copyPathBtn = pathRow.createEl("button", {
      cls: "at-mini-btn ghost",
      attr: { type: "button", "data-action": "copy-extension-path", title: "Copy extension folder path" },
    });
    if (typeof setAtButtonContent === "function") {
      setAtButtonContent(copyPathBtn, "copy", "Copy Path", { size: 11.5 });
    } else {
      copyPathBtn.setText("Copy Path");
    }
    copyPathBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(absPath || relPath);
        new Notice("Extension folder path copied ✓");
      } catch (_) {}
    });

    const steps = extCard.createEl("ol", { cls: "at-bm-browser-steps" });
    const stepItems = [
      ["Open ", "chrome://extensions", " (or arc://, brave://, edge://extensions; about:debugging in Firefox)."],
      ["Turn on ", "Developer mode", " in the top-right corner."],
      ["Click ", "Load unpacked", " and choose the browser-extension folder above."],
    ];
    for (const [pre, hi, post] of stepItems) {
      const li = steps.createEl("li");
      li.appendChild(document.createTextNode(pre));
      li.createEl("strong", { text: hi });
      li.appendChild(document.createTextNode(post));
    }

    const shortcutRow = extCard.createDiv({ cls: "at-bm-browser-shortcut-row" });
    shortcutRow.createSpan({ cls: "at-bm-browser-shortcut-lbl", text: "Quick shortcut" });
    shortcutRow.createEl("kbd", { cls: "at-bm-browser-kbd", text: "Alt+Shift+B" });
    shortcutRow.createSpan({ cls: "at-bm-browser-shortcut-hint", text: "Grabs tab URL, title & selected quote" });

    const foot = contentEl.createDiv({ cls: "at-bm-browser-foot" });
    const doneBtn = foot.createEl("button", {
      cls: "at-action-btn",
      text: "Done",
      attr: { type: "button" },
    });
    doneBtn.addEventListener("click", () => this.close());
  }

  onClose() {
    if (this._heldMobileSetup) {
      this._heldMobileSetup = false;
      CORE?.setMobileSetupOpenState?.(false, this.view || this.plugin || this);
    }
    this.contentEl.empty();
  }
}

(function registerStudioBookmarksMethods() {
  class _StudioBookmarksMethods {
  resolveVaultBookmarksPath() {
    const s = this.plugin.settings;
    const vp =
      typeof CORE.getVaultPaths === "function"
        ? CORE.getVaultPaths(this.app, s)
        : CORE.detectVaultPaths(this.app.vault.getMarkdownFiles().map((f) => f.path), s.vaultPaths);
    const dir = vp.mode === "para" ? "3-resources" : "";
    return { dir, path: dir ? `${dir}/Bookmarks.md` : "Bookmarks.md" };
  }

  resolveNativeBookmarksPath() {
    const s = this.plugin.settings;
    const customDir = String(s.nativeBookmarksPath || "").trim().replace(/^\/+|\/+$/g, "");
    const vp =
      typeof CORE.getVaultPaths === "function"
        ? CORE.getVaultPaths(this.app, s)
        : CORE.detectVaultPaths(this.app.vault.getMarkdownFiles().map((f) => f.path), s.vaultPaths);
    const dir = customDir || (vp.mode === "para" ? "3-resources/Bookmarks" : "Bookmarks");
    return { dir, path: `${dir}/Atelier-Bookmarks.md` };
  }

  _normBookmarkUrlKey(u = "") {
    if (typeof CORE.normalizeBookmarkUrl === "function") return CORE.normalizeBookmarkUrl(u);
    return String(u || "").trim().replace(/\/+$/, "").toLowerCase();
  }

  getBookmarkCollectionsMap() {
    const s = this.plugin.settings;
    if (!s.bookmarkCollections || typeof s.bookmarkCollections !== "object" || Array.isArray(s.bookmarkCollections)) {
      s.bookmarkCollections = {};
    }
    if (!s.bookmarkChannels || typeof s.bookmarkChannels !== "object" || Array.isArray(s.bookmarkChannels)) {
      s.bookmarkChannels = {};
    }
    // Backwards-compatible mirror: ensure keys present in legacy bookmarkChannels also exist in bookmarkCollections
    for (const [k, v] of Object.entries(s.bookmarkChannels)) {
      if (!k || k.startsWith("__") || !Array.isArray(v)) continue;
      if (!Array.isArray(s.bookmarkCollections[k])) {
        s.bookmarkCollections[k] = v.slice();
      } else {
        const seen = new Set(s.bookmarkCollections[k].map((u) => this._normBookmarkUrlKey(u)));
        for (const u of v) {
          const uk = this._normBookmarkUrlKey(u);
          if (uk && !seen.has(uk)) {
            seen.add(uk);
            s.bookmarkCollections[k].push(u);
          }
        }
      }
    }
    return s.bookmarkCollections;
  }

  // Backwards-compatible alias for any callers referencing getBookmarkChannelsMap
  getBookmarkChannelsMap() {
    return this.getBookmarkCollectionsMap();
  }

  _syncCollectionsLegacyMirror() {
    const s = this.plugin.settings;
    // Read s.bookmarkCollections directly (NEVER call getBookmarkCollectionsMap(), which would re-merge stale keys from s.bookmarkChannels!)
    const cols =
      s.bookmarkCollections && typeof s.bookmarkCollections === "object" && !Array.isArray(s.bookmarkCollections)
        ? s.bookmarkCollections
        : {};
    const nextLegacy = {};
    for (const [k, v] of Object.entries(cols)) {
      if (!k || k.startsWith("__") || !Array.isArray(v)) continue;
      nextLegacy[k] = v.slice();
    }
    s.bookmarkChannels = nextLegacy;
  }

  getBookmarkCollectionColor(name = "") {
    const clean = String(name || "").trim();
    if (!clean) return "#d9844e";
    const meta = this.plugin.settings.bookmarkCollectionMeta;
    if (meta && typeof meta === "object") {
      const hit = Object.keys(meta).find((k) => k.toLowerCase() === clean.toLowerCase());
      if (hit && meta[hit]?.color) return String(meta[hit].color);
    }
    return CORE.projectColor(clean);
  }

  async setBookmarkCollectionColor(name = "", color = "") {
    const clean = String(name || "").trim();
    if (!clean || !color) return false;
    const s = this.plugin.settings;
    if (!s.bookmarkCollectionMeta || typeof s.bookmarkCollectionMeta !== "object") s.bookmarkCollectionMeta = {};
    const hit = Object.keys(s.bookmarkCollectionMeta).find((k) => k.toLowerCase() === clean.toLowerCase()) || clean;
    s.bookmarkCollectionMeta[hit] = Object.assign({}, s.bookmarkCollectionMeta[hit] || {}, { color });
    await this.plugin.saveSettings();
    this.plugin.playSound?.("morph");
    await this.render({ preserveScroll: true });
    return true;
  }

  async ensureBookmarkCollection(colName = "") {
    const clean = String(colName || "").replace(/[\[\]\r\n]/g, "").trim();
    if (!clean) return false;
    const low = clean.toLowerCase();
    if (["all", "starred", "unread", "read", "flagged", "archived", "important", "general"].includes(low)) {
      new Notice(`"${clean}" is a reserved view name.`);
      return false;
    }
    const colMap = this.getBookmarkCollectionsMap();
    const existingKey = Object.keys(colMap).find((k) => k.toLowerCase() === low);
    if (existingKey) return existingKey;
    colMap[clean] = [];
    this._syncCollectionsLegacyMirror();
    await this.plugin.saveSettings();
    return clean;
  }

  async ensureBookmarkChannel(channelName = "") {
    return this.ensureBookmarkCollection(channelName);
  }

  async renameBookmarkCollection(oldName = "", newName = "", allBookmarks = []) {
    const fromClean = String(oldName || "").trim();
    const toClean = String(newName || "").replace(/[\[\]\r\n]/g, "").trim();
    if (!fromClean || !toClean || fromClean === toClean) return false;
    const lowTo = toClean.toLowerCase();
    if (["all", "starred", "unread", "read", "flagged", "archived", "important", "general"].includes(lowTo)) {
      new Notice(`"${toClean}" is a reserved view name.`);
      return false;
    }
    const s = this.plugin.settings;
    const colMap = this.getBookmarkCollectionsMap();
    const fromKey = Object.keys(colMap).find((k) => k.toLowerCase() === fromClean.toLowerCase());
    const collision = Object.keys(colMap).find((k) => k.toLowerCase() === lowTo && k.toLowerCase() !== fromClean.toLowerCase());
    if (collision) {
      new Notice(`A collection named "${collision}" already exists.`);
      return false;
    }

    const prevUrls = fromKey && Array.isArray(colMap[fromKey]) ? colMap[fromKey].slice() : [];
    const nextMap = {};
    let placed = false;
    for (const [k, v] of Object.entries(colMap)) {
      if (fromKey && k === fromKey) {
        nextMap[toClean] = prevUrls.slice();
        placed = true;
      } else {
        nextMap[k] = v;
      }
    }
    if (!placed) nextMap[toClean] = prevUrls.slice();
    s.bookmarkCollections = nextMap;
    this._syncCollectionsLegacyMirror();

    // Preserve collection color meta
    const prevMeta = s.bookmarkCollectionMeta && typeof s.bookmarkCollectionMeta === "object"
      ? Object.assign({}, s.bookmarkCollectionMeta)
      : {};
    if (s.bookmarkCollectionMeta && typeof s.bookmarkCollectionMeta === "object") {
      const mHit = Object.keys(s.bookmarkCollectionMeta).find((k) => k.toLowerCase() === fromClean.toLowerCase());
      if (mHit) {
        s.bookmarkCollectionMeta[toClean] = Object.assign({}, s.bookmarkCollectionMeta[mHit]);
        if (mHit !== toClean) delete s.bookmarkCollectionMeta[mHit];
      }
    }

    // Update any saved Flows referencing this collection
    const prevFlows = Array.isArray(s.bookmarkFlows) ? s.bookmarkFlows.map((f) => Object.assign({}, f)) : [];
    if (Array.isArray(s.bookmarkFlows)) {
      for (const fl of s.bookmarkFlows) {
        if (fl && String(fl.collection || "").toLowerCase() === fromClean.toLowerCase()) {
          fl.collection = toClean;
        }
      }
    }

    // Update matching bookmarks that had this collection/category
    const affected = (Array.isArray(allBookmarks) ? allBookmarks : []).filter((bm) => {
      const cols = Array.isArray(bm.collections) ? bm.collections : Array.isArray(bm.channels) ? bm.channels : [];
      return (
        String(bm.category || "").toLowerCase() === fromClean.toLowerCase() ||
        cols.some((c) => String(c || "").toLowerCase() === fromClean.toLowerCase())
      );
    });
    for (const bm of affected) {
      const cols = Array.isArray(bm.collections) ? bm.collections.slice() : Array.isArray(bm.channels) ? bm.channels.slice() : [];
      const nextCols = Array.from(
        new Set(cols.map((c) => (String(c || "").toLowerCase() === fromClean.toLowerCase() ? toClean : c)))
      );
      const nextCat = String(bm.category || "").toLowerCase() === fromClean.toLowerCase() ? toClean : bm.category;
      if (!s.bookmarkCollections[toClean].some((u) => this._normBookmarkUrlKey(u) === this._normBookmarkUrlKey(bm.url))) {
        s.bookmarkCollections[toClean].push(bm.url);
      }
      await this.mutateBookmarkItem(bm, { category: nextCat, channels: nextCols }, { skipChannelSync: true, silent: true });
    }
    this._syncCollectionsLegacyMirror();

    if (this.bmChannel && this.bmChannel.toLowerCase() === fromClean.toLowerCase()) this.bmChannel = toClean;
    if (this.bmCategory && this.bmCategory.toLowerCase() === fromClean.toLowerCase()) this.bmCategory = toClean;
    this._bmOpenColMenu = "";
    await this.plugin.saveSettings();
    await this.plugin.dispatchMutation({ paths: [], originView: this, force: true });
    this.showUndoToast(`Renamed collection → "${toClean}"`, async () => {
      s.bookmarkCollections = Object.assign({}, colMap);
      this._syncCollectionsLegacyMirror();
      s.bookmarkCollectionMeta = prevMeta;
      s.bookmarkFlows = prevFlows;
      for (const bm of affected) {
        const cols = Array.isArray(bm.collections) ? bm.collections.slice() : [];
        const revertedCols = Array.from(
          new Set(cols.map((c) => (String(c || "").toLowerCase() === lowTo ? fromClean : c)))
        );
        const revertedCat = String(bm.category || "").toLowerCase() === lowTo ? fromClean : bm.category;
        await this.mutateBookmarkItem(bm, { category: revertedCat, channels: revertedCols }, { skipChannelSync: true, silent: true });
      }
      if (this.bmChannel && this.bmChannel.toLowerCase() === lowTo) this.bmChannel = fromClean;
      await this.plugin.saveSettings();
      await this.plugin.dispatchMutation({ paths: [], originView: this, force: true });
    });
    return true;
  }

  async toggleBookmarkCollectionConnection(bm, colName, forceConnect = null) {
    if (!bm || !bm.url) return false;
    const clean = String(colName || "").replace(/[\[\]\r\n]/g, "").trim();
    if (!clean) return false;
    const colMap = this.getBookmarkCollectionsMap();
    const existingKey = Object.keys(colMap).find((k) => k.toLowerCase() === clean.toLowerCase()) || clean;
    if (!Array.isArray(colMap[existingKey])) colMap[existingKey] = [];
    const key = this._normBookmarkUrlKey(bm.url);
    const arr = colMap[existingKey];
    const idx = arr.findIndex((u) => this._normBookmarkUrlKey(u) === key);
    let connected = false;
    if (forceConnect === true) {
      if (idx < 0) arr.push(bm.url);
      connected = true;
    } else if (forceConnect === false) {
      if (idx >= 0) arr.splice(idx, 1);
      connected = false;
    } else if (idx >= 0) {
      arr.splice(idx, 1);
      connected = false;
    } else {
      arr.push(bm.url);
      connected = true;
    }

    const baseCols = Array.isArray(bm.collections) ? bm.collections : Array.isArray(bm.channels) ? bm.channels : [];
    const nextCols = new Set(baseCols);
    if (connected) nextCols.add(existingKey);
    else {
      for (const c of Array.from(nextCols)) {
        if (String(c).toLowerCase() === existingKey.toLowerCase()) nextCols.delete(c);
      }
    }
    const finalCols = Array.from(nextCols);
    bm.channels = finalCols;
    bm.collections = finalCols;
    const nextCat =
      !connected && String(bm.category || "").toLowerCase() === existingKey.toLowerCase()
        ? (finalCols[0] || "General")
        : connected && (!bm.category || bm.category === "General")
          ? existingKey
          : bm.category;

    this._syncCollectionsLegacyMirror();
    await this.plugin.saveSettings();
    this.plugin.playSound?.("morph");
    await this.mutateBookmarkItem(bm, { category: nextCat, channels: finalCols }, { skipChannelSync: true });
    return connected;
  }

  async toggleBookmarkChannelConnection(bm, channelName, forceConnect = null) {
    return this.toggleBookmarkCollectionConnection(bm, channelName, forceConnect);
  }

  async deleteBookmarkCollection(colName = "", allBookmarks = []) {
    const clean = String(colName || "").trim();
    if (!clean) return false;
    const s = this.plugin.settings;
    const colMap = this.getBookmarkCollectionsMap();
    const targetKey = Object.keys(colMap).find((k) => k.toLowerCase() === clean.toLowerCase()) || clean;
    const prevUrls = Array.isArray(colMap[targetKey]) ? colMap[targetKey].slice() : [];
    const prevMeta = s.bookmarkCollectionMeta?.[targetKey] ? Object.assign({}, s.bookmarkCollectionMeta[targetKey]) : null;
    if (Object.prototype.hasOwnProperty.call(colMap, targetKey)) delete colMap[targetKey];
    if (s.bookmarkCollectionMeta && Object.prototype.hasOwnProperty.call(s.bookmarkCollectionMeta, targetKey)) {
      delete s.bookmarkCollectionMeta[targetKey];
    }
    this._syncCollectionsLegacyMirror();

    // Detach collection tag from bookmarks while preserving every bookmark safely
    const affected = (Array.isArray(allBookmarks) ? allBookmarks : []).filter((bm) => {
      const cols = Array.isArray(bm.collections) ? bm.collections : Array.isArray(bm.channels) ? bm.channels : [];
      return (
        String(bm.category || "").toLowerCase() === clean.toLowerCase() ||
        cols.some((c) => String(c || "").toLowerCase() === clean.toLowerCase())
      );
    });
    const prevSnapshots = affected.map((bm) => ({
      bm,
      category: bm.category || "General",
      channels: (Array.isArray(bm.collections) ? bm.collections : Array.isArray(bm.channels) ? bm.channels : []).slice(),
    }));
    for (const snap of prevSnapshots) {
      const nextCols = snap.channels.filter((c) => String(c || "").toLowerCase() !== clean.toLowerCase());
      const nextCat = String(snap.category).toLowerCase() === clean.toLowerCase() ? (nextCols[0] || "General") : snap.category;
      await this.mutateBookmarkItem(snap.bm, { category: nextCat, channels: nextCols }, { skipChannelSync: true, silent: true });
    }

    if (this.bmChannel && this.bmChannel.toLowerCase() === clean.toLowerCase()) this.bmChannel = "all";
    if (this.bmCategory && this.bmCategory.toLowerCase() === clean.toLowerCase()) this.bmCategory = "all";
    this._bmOpenColMenu = "";
    await this.plugin.saveSettings();
    await this.plugin.dispatchMutation({ paths: [], originView: this, force: true });
    this.showUndoToast(`Removed collection "${targetKey}"`, async () => {
      const m = this.getBookmarkCollectionsMap();
      m[targetKey] = prevUrls;
      if (prevMeta) {
        if (!s.bookmarkCollectionMeta || typeof s.bookmarkCollectionMeta !== "object") s.bookmarkCollectionMeta = {};
        s.bookmarkCollectionMeta[targetKey] = prevMeta;
      }
      this._syncCollectionsLegacyMirror();
      for (const snap of prevSnapshots) {
        await this.mutateBookmarkItem(snap.bm, { category: snap.category, channels: snap.channels }, { skipChannelSync: true, silent: true });
      }
      await this.plugin.saveSettings();
      await this.plugin.dispatchMutation({ paths: [], originView: this, force: true });
    });
    return true;
  }

  async deleteBookmarkChannel(channelName = "") {
    return this.deleteBookmarkCollection(channelName, this._cachedData?.bookmarks || []);
  }

  getBookmarkFlows() {
    const s = this.plugin.settings;
    if (!Array.isArray(s.bookmarkFlows)) s.bookmarkFlows = [];
    return s.bookmarkFlows.map((f) =>
      typeof CORE.normalizeBookmarkFlow === "function" ? CORE.normalizeBookmarkFlow(f) : f
    );
  }

  async saveBookmarkFlow(flowData = {}) {
    const s = this.plugin.settings;
    if (!Array.isArray(s.bookmarkFlows)) s.bookmarkFlows = [];
    const norm =
      typeof CORE.normalizeBookmarkFlow === "function"
        ? CORE.normalizeBookmarkFlow(flowData)
        : Object.assign({ id: `flow_${Date.now()}`, name: "Untitled Flow" }, flowData);
    const idx = s.bookmarkFlows.findIndex((f) => f && f.id === norm.id);
    if (idx >= 0) s.bookmarkFlows[idx] = norm;
    else s.bookmarkFlows.push(norm);
    await this.plugin.saveSettings();
    this.bmActiveFlowId = norm.id;
    this.plugin.playSound?.("complete");
    await this.render({ preserveScroll: false });
    return norm;
  }

  async deleteBookmarkFlow(flowId = "") {
    const s = this.plugin.settings;
    if (!Array.isArray(s.bookmarkFlows)) return false;
    const idx = s.bookmarkFlows.findIndex((f) => f && f.id === flowId);
    if (idx < 0) return false;
    const removed = Object.assign({}, s.bookmarkFlows[idx]);
    s.bookmarkFlows.splice(idx, 1);
    if (this.bmActiveFlowId === flowId) this.bmActiveFlowId = "";
    this._bmOpenFlowMenu = "";
    await this.plugin.saveSettings();
    this.showUndoToast(`Deleted flow "${removed.name}"`, async () => {
      if (!Array.isArray(s.bookmarkFlows)) s.bookmarkFlows = [];
      s.bookmarkFlows.splice(Math.min(idx, s.bookmarkFlows.length), 0, removed);
      await this.plugin.saveSettings();
      await this.render({ preserveScroll: true });
    });
    await this.render({ preserveScroll: true });
    return true;
  }

  async _recordBookmarkOpen(bm) {
    if (!bm || !bm.url) return;
    const todayIso =
      typeof window !== "undefined" && typeof window.moment === "function"
        ? window.moment().format("YYYY-MM-DD")
        : new Date().toISOString().slice(0, 10);
    const nextOpens = Math.max(0, Number(bm.opens ?? bm.openedTimes) || 0) + 1;
    const nextCreated = bm.createdAt || bm.created || todayIso;
    bm.opens = nextOpens;
    bm.openedTimes = nextOpens;
    bm.lastOpened = todayIso;
    bm.createdAt = nextCreated;
    bm.created = nextCreated;
    try {
      await this.mutateBookmarkItem(
        bm,
        { opens: nextOpens, lastOpened: todayIso, createdAt: nextCreated },
        { skipChannelSync: true }
      );
    } catch (_) {}
  }

  async openBookmarkLink(bm) {
    if (!bm || !bm.url) return;
    try {
      window.open(bm.url, "_blank", "noopener,noreferrer");
    } catch (_) {}
    await this._recordBookmarkOpen(bm);
  }

  async openBookmarkInWebViewer(bm) {
    if (!bm || !bm.url || !/^https?:\/\//i.test(bm.url)) {
      return this.openBookmarkLink(bm);
    }
    const ws = this.app?.workspace;
    const reg = this.app?.viewRegistry;
    const hasWebViewer = Boolean(
      ws &&
        typeof ws.getLeaf === "function" &&
        (reg?.viewByType?.webviewer ||
          reg?.getViewCreatorByType?.("webviewer") ||
          this.app?.internalPlugins?.plugins?.webviewer?.enabled)
    );
    if (hasWebViewer) {
      try {
        const leaf = ws.getLeaf("split", "vertical");
        if (leaf && typeof leaf.setViewState === "function") {
          await leaf.setViewState({
            type: "webviewer",
            state: { url: bm.url, navigate: true },
            active: true,
          });
          ws.revealLeaf?.(leaf);
          await this._recordBookmarkOpen(bm);
          return true;
        }
      } catch (_) {}
    }
    return this.openBookmarkLink(bm);
  }

  openSaveFromBrowserModal(opts = {}) {
    new AtelierBrowserClipperModal(this.app, this.plugin, this, opts).open();
  }

  async openBookmarksToolsMenu(expandGroup = "") {
    this["_atPopOpen_bm-tools"] = true;
    this._bmAutoExpandToolsGroup = String(expandGroup || "");
    await this.render({ preserveScroll: true });
    if (expandGroup) {
      const grp = this.contentEl?.querySelector?.(`.at-bm-tools-group[data-bm-tools-group="${expandGroup}"]`);
      if (grp) {
        grp.open = true;
        grp.scrollIntoView?.({ block: "nearest" });
      }
    }
  }

  openBookmarkCollectionPopover(bm, anchorEl, allCollections = []) {
    if (!bm || !bm.url) return;
    if (typeof this._closeActiveBmColPop === "function") {
      const same = this._activeBmColAnchor && this._activeBmColAnchor === anchorEl;
      try { this._closeActiveBmColPop(); } catch (_) {}
      if (same) return;
    }
    const doc = this.contentEl?.ownerDocument || document;
    const win = doc.defaultView || window;
    const pop = doc.body.createDiv({
      cls: "at-bm-quick-col-pop",
      attr: { role: "dialog", "aria-label": `Assign collections for ${bm.title || "bookmark"}` },
    });
    const accent = this.contentEl?.style?.getPropertyValue?.("--at-accent");
    if (accent) pop.style.setProperty("--at-accent", accent);

    let closed = false, unreg = null, query = "";
    const closePop = (restoreFocus = false) => {
      if (closed) return;
      closed = true;
      doc.removeEventListener("pointerdown", onOut, true);
      win.removeEventListener("keydown", onKey, true);
      win.removeEventListener("resize", pos);
      unreg?.();
      unreg = null;
      if (this._closeActiveBmColPop === closePop) {
        this._closeActiveBmColPop = null;
        this._activeBmColAnchor = null;
      }
      if (pop.isConnected) pop.remove();
      if (restoreFocus && anchorEl?.isConnected) anchorEl.focus?.({ preventScroll: true });
    };
    const onOut = (e) => { if (!pop.contains(e.target) && !anchorEl?.contains?.(e.target)) closePop(false); };
    const onKey = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePop(true); } };
    this._closeActiveBmColPop = closePop;
    this._activeBmColAnchor = anchorEl || null;
    if (typeof this._registerViewCleanup === "function") unreg = this._registerViewCleanup(() => closePop(false));

    const head = pop.createDiv({ cls: "at-bm-qcol-head" });
    head.createSpan({ cls: "at-bm-qcol-title", text: "Collections" });
    const closeB = head.createEl("button", { cls: "at-bm-qcol-close", attr: { type: "button", "aria-label": "Close collections picker", title: "Close (Esc)" } });
    mountAtIcon(closeB, "close", { size: 11.5 });
    closeB.addEventListener("click", () => closePop(true));

    const inp = pop.createEl("input", { cls: "at-inline-input at-bm-qcol-inp", type: "search", placeholder: "Search or create collection…", attr: { "aria-label": "Search or create bookmark collection" } });
    const listEl = pop.createDiv({ cls: "at-bm-qcol-list" });
    const bmCols = () => (Array.isArray(bm.collections) ? bm.collections : Array.isArray(bm.channels) ? bm.channels : []);
    const getCols = () => Array.from(new Set([...Object.keys(this.getBookmarkCollectionsMap()), ...allCollections, ...bmCols(), ...(bm.category && bm.category !== "General" ? [bm.category] : [])].filter((c) => c && !c.startsWith("__") && !/^general$/i.test(c))));
    const getAssigned = () => {
      const set = new Set(bmCols().map((c) => String(c || "").toLowerCase()));
      if (bm.category && bm.category !== "General") set.add(String(bm.category).toLowerCase());
      return set;
    };
    const pos = () => {
      if (closed || !pop.isConnected) return;
      const vw = win.innerWidth || 1280, vh = win.innerHeight || 800, narrow = vw <= 640;
      pop.toggleClass("is-sheet", narrow);
      if (narrow) { Object.assign(pop.style, { left: "", top: "", right: "", bottom: "" }); return; }
      const m = 10, pw = pop.offsetWidth || 268, ph = Math.min(pop.offsetHeight || 220, vh - m * 2);
      const r = anchorEl?.isConnected ? anchorEl.getBoundingClientRect() : null;
      let left = r ? r.left : (vw - pw) / 2, top = r ? r.bottom + 6 : (vh - ph) / 2;
      if (r && top + ph > vh - m && r.top - ph - 6 >= m) top = r.top - ph - 6;
      Object.assign(pop.style, { left: `${Math.round(Math.max(m, Math.min(vw - pw - m, left)))}px`, top: `${Math.round(Math.max(m, Math.min(vh - ph - m, top)))}px`, right: "auto", bottom: "auto" });
    };
    const createAndAssign = async (name) => {
      const created = await this.ensureBookmarkCollection(name);
      if (!created) return;
      query = "";
      inp.value = "";
      await this.toggleBookmarkCollectionConnection(bm, created, true);
      if (!closed && pop.isConnected) { renderList(); pos(); inp.focus({ preventScroll: true }); }
    };
    const renderList = () => {
      listEl.empty();
      const all = getCols(), assigned = getAssigned(), rawQ = query.trim(), q = rawQ.toLowerCase();
      const shown = q ? all.filter((c) => c.toLowerCase().includes(q)) : all;
      if (!shown.length && !q) listEl.createDiv({ cls: "at-bm-qcol-empty", text: "Type a name and press Enter to create one." });
      for (const colName of shown) {
        const isOn = assigned.has(colName.toLowerCase());
        const pill = listEl.createEl("button", { cls: `at-bm-qcol-pill${isOn ? " is-active" : ""}`, attr: { type: "button", "aria-pressed": String(isOn), "data-qcol-name": colName, title: isOn ? `Remove from "${colName}"` : `Assign to "${colName}"` } });
        pill.createSpan({ cls: "at-bm-side-dot" }).style.background = this.getBookmarkCollectionColor(colName);
        pill.createSpan({ cls: "at-bm-qcol-lbl", text: colName });
        const mark = pill.createSpan({ cls: "at-bm-qcol-mark", attr: { "aria-hidden": "true" } });
        if (isOn) mountAtIcon(mark, "check", { size: 11, accent: true });
        pill.addEventListener("click", async (e) => {
          e.stopPropagation();
          const next = !pill.hasClass("is-active");
          pill.toggleClass("is-active", next);
          pill.setAttribute("aria-pressed", String(next));
          mark.empty();
          if (next) mountAtIcon(mark, "check", { size: 11, accent: true });
          await this.toggleBookmarkCollectionConnection(bm, colName);
          if (!closed && pop.isConnected) renderList();
        });
      }
      if (rawQ && !all.some((c) => c.toLowerCase() === q)) {
        const cb = listEl.createEl("button", { cls: "at-bm-qcol-create", attr: { type: "button", "data-action": "quick-create-collection" } });
        mountAtIcon(cb, "plus", { size: 11.5, accent: true });
        cb.createSpan({ text: `Create "${rawQ}"` });
        cb.addEventListener("click", (e) => { e.stopPropagation(); createAndAssign(rawQ); });
      }
    };
    inp.addEventListener("input", () => { query = inp.value; renderList(); pos(); });
    inp.addEventListener("keydown", async (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); closePop(true); return; }
      if (e.key !== "Enter") return;
      e.preventDefault(); e.stopPropagation();
      const rawQ = inp.value.trim();
      if (!rawQ) return;
      const all = getCols(), q = rawQ.toLowerCase();
      const exact = all.find((c) => c.toLowerCase() === q);
      if (exact) {
        query = ""; inp.value = "";
        await this.toggleBookmarkCollectionConnection(bm, exact);
        if (!closed && pop.isConnected) { renderList(); inp.focus({ preventScroll: true }); }
      } else {
        await createAndAssign(rawQ);
      }
    });
    renderList(); pos();
    setTimeout(() => {
      if (closed || !pop.isConnected) return;
      doc.addEventListener("pointerdown", onOut, true);
      win.addEventListener("keydown", onKey, true);
      win.addEventListener("resize", pos);
      pos();
      inp.focus({ preventScroll: true });
    }, 0);
  }

  _downloadBookmarkExportFile(content, filename, mime = "text/plain;charset=utf-8") {
    try {
      const blob = new Blob([String(content || "")], { type: mime });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return true;
    } catch (_) {
      return false;
    }
  }

  _markBookmarkDiscovery(featureId) {
    if (typeof CORE?.markFeatureDiscovered !== "function" || !this.plugin?.settings) return;
    const res = CORE.markFeatureDiscovered(this.plugin.settings, featureId);
    if (res?.changed) this.plugin.saveSettings?.().catch?.(() => {});
  }

  _replaceBookmarkEntryInMarkdown(rawText = "", targetUrl = "", newEntryText = "", fallbackLine = -1) {
    const lines = String(rawText || "").replace(/\r\n/g, "\n").replace(/\r/g, " ").split("\n");
    const targetKey = this._normBookmarkUrlKey(targetUrl);
    const lineMatches = (ln) => {
      if (!ln) return false;
      if (ln.includes(`(${targetUrl})`)) return true;
      const m = ln.match(/\]\((https?:\/\/[^\s)]+)\)/i);
      return Boolean(m && this._normBookmarkUrlKey(m[1]) === targetKey);
    };

    let idx =
      Number.isInteger(fallbackLine) && fallbackLine >= 0 && fallbackLine < lines.length && lineMatches(lines[fallbackLine])
        ? fallbackLine
        : lines.findIndex(lineMatches);

    if (idx < 0) {
      while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
      if (newEntryText) {
        const entryLines = newEntryText.split("\n");
        idx = lines.length;
        lines.push(...entryLines);
      }
      return { text: `${lines.join("\n")}\n`, line: idx };
    }

    let endIdx = idx + 1;
    while (endIdx < lines.length && /^\s{2,}>/.test(lines[endIdx])) {
      endIdx += 1;
    }
    const replacementLines = newEntryText ? newEntryText.split("\n") : [];
    lines.splice(idx, endIdx - idx, ...replacementLines);
    return { text: `${lines.join("\n").replace(/\n+$/, "")}\n`, line: newEntryText ? idx : -1 };
  }

  async mutateBookmarkItem(bm, patch = {}, opts = {}) {
    if (!bm || !bm.url) return;
    const targetKey = this._normBookmarkUrlKey(bm.url);
    const todayIso =
      typeof window !== "undefined" && typeof window.moment === "function"
        ? window.moment().format("YYYY-MM-DD")
        : new Date().toISOString().slice(0, 10);

    const nextTitle = typeof patch.title === "string" && patch.title.trim() ? patch.title.trim() : (bm.title || bm.url);
    const nextStarred = typeof patch.starred === "boolean" ? patch.starred : Boolean(bm.starred);
    const nextFlagged = typeof patch.flagged === "boolean" ? patch.flagged : Boolean(bm.flagged);
    const nextStatus = patch.status !== undefined ? patch.status : (bm.status || "active");
    const nextCategory = patch.category !== undefined ? (String(patch.category || "").trim() || "General") : (bm.category || "General");
    const nextNote = typeof patch.note === "string" ? patch.note.trim() : (bm.note || "");
    const nextDescription = typeof patch.description === "string" ? patch.description.trim() : (bm.description || "");
    const nextTags = Array.isArray(patch.tags)
      ? (typeof CORE.normalizeObsidianTags === "function"
          ? CORE.normalizeObsidianTags(patch.tags, { lowercase: true })
          : patch.tags.slice())
      : (Array.isArray(bm.tags) ? bm.tags.slice() : []);
    const baseCols = Array.isArray(patch.channels)
      ? patch.channels
      : Array.isArray(patch.collections)
        ? patch.collections
        : Array.isArray(bm.collections)
          ? bm.collections
          : Array.isArray(bm.channels)
            ? bm.channels
            : [];
    const nextChannels = Array.from(new Set(baseCols.map((c) => String(c || "").trim()).filter((c) => c && !/^general$/i.test(c))));
    const nextImage = typeof patch.image === "string" ? patch.image.trim() : (bm.image || bm.imageUrl || "");
    const nextIcon = typeof patch.icon === "string" ? patch.icon.trim() : (bm.icon || bm.iconUrl || "");
    const nextOpens = typeof patch.opens === "number" ? Math.max(0, patch.opens) : Math.max(0, Number(bm.opens ?? bm.openedTimes) || 0);
    const nextLastOpened = typeof patch.lastOpened === "string" ? patch.lastOpened : (bm.lastOpened || "");
    const nextCreatedAt = typeof patch.createdAt === "string" && patch.createdAt ? patch.createdAt : (bm.createdAt || bm.created || todayIso);

    let nextPriority = String(bm.priority || "");
    let nextImportance = Math.max(0, Math.min(3, Number(bm.importance) || 0));
    if (patch.priority !== undefined) {
      const resolved = typeof CORE.resolveBookmarkPriority === "function" ? CORE.resolveBookmarkPriority(patch.priority) : null;
      nextPriority = resolved ? resolved.id : "";
      nextImportance = resolved ? resolved.importance : 0;
    } else if (patch.importance !== undefined) {
      const impNum = Math.max(0, Math.min(3, Number(patch.importance) || 0));
      const resolved = typeof CORE.resolveBookmarkPriority === "function" ? CORE.resolveBookmarkPriority(impNum) : null;
      nextPriority = resolved ? resolved.id : "";
      nextImportance = impNum;
    } else if (!nextPriority && nextImportance > 0 && typeof CORE.resolveBookmarkPriority === "function") {
      const resolved = CORE.resolveBookmarkPriority(nextImportance);
      if (resolved) nextPriority = resolved.id;
    }

    const nextKind =
      patch.kind ||
      (typeof CORE.classifyBookmarkKind === "function"
        ? CORE.classifyBookmarkKind(bm.url, nextTitle, nextTags)
        : bm.kind || "article");

    const updatedObj = {
      ...bm,
      title: nextTitle,
      category: nextCategory,
      channels: nextChannels,
      collections: nextChannels,
      kind: nextKind,
      starred: nextStarred,
      flagged: nextFlagged,
      priority: nextPriority,
      importance: nextImportance,
      important: Boolean(nextFlagged || nextImportance >= 2),
      status: nextStatus,
      read: nextStatus !== "unread",
      archived: nextStatus === "archived",
      note: nextNote,
      description: nextDescription,
      tags: nextTags,
      image: nextImage,
      imageUrl: nextImage,
      icon: nextIcon,
      iconUrl: nextIcon,
      opens: nextOpens,
      openedTimes: nextOpens,
      lastOpened: nextLastOpened,
      created: nextCreatedAt,
      createdAt: nextCreatedAt,
      updated: todayIso,
    };

    const touchedPaths = [];
    const existingFile = bm.path ? this.app.vault.getAbstractFileByPath(bm.path) : null;
    const needsNativeAdoption = !existingFile || !Number.isInteger(bm.line) || bm.line < 0;

    const entryLine =
      typeof CORE.formatSingleNativeBookmarkEntry === "function"
        ? CORE.formatSingleNativeBookmarkEntry(updatedObj)
        : CORE.buildBookmarkMarkdownLine(updatedObj);

    if ((bm.source === "clipper" || bm.line === 0) && existingFile) {
      this.plugin.recordSelfWrite(bm.path);
      if (this.app.fileManager?.processFrontMatter) {
        await this.app.fileManager.processFrontMatter(existingFile, (fm) => {
          if (typeof patch.title === "string" && patch.title.trim()) fm.title = nextTitle;
          if (typeof patch.starred === "boolean") fm.starred = nextStarred;
          if (typeof patch.flagged === "boolean") fm.flagged = nextFlagged;
          if (patch.priority !== undefined || patch.importance !== undefined) {
            if (nextPriority) fm.priority = nextPriority;
            else delete fm.priority;
            fm.importance = nextImportance;
          }
          if (patch.status !== undefined) fm.status = nextStatus;
          if (patch.category !== undefined) fm.category = nextCategory;
          if (typeof patch.note === "string") fm.note = nextNote;
          if (typeof patch.description === "string") fm.description = nextDescription;
          if (Array.isArray(patch.tags)) fm.tags = nextTags;
          if (Array.isArray(patch.channels) || Array.isArray(patch.collections)) fm.collections = nextChannels;
          if (typeof patch.image === "string") fm.image = nextImage;
          if (typeof patch.icon === "string") fm.icon = nextIcon;
          if (typeof patch.opens === "number") fm.opens = nextOpens;
          if (typeof patch.lastOpened === "string") fm.lastOpened = nextLastOpened;
        });
      }
      touchedPaths.push(bm.path);
    } else if (needsNativeAdoption) {
      const { dir, path: nativeBmPath } = this.resolveNativeBookmarksPath();
      if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
      this.plugin.recordSelfWrite(nativeBmPath);
      let vaultFile = this.app.vault.getAbstractFileByPath(nativeBmPath);
      let resultingLineIdx = -1;
      if (!vaultFile) {
        const initContent =
          typeof CORE.formatNativeBookmarksMarkdown === "function"
            ? CORE.formatNativeBookmarksMarkdown([updatedObj])
            : `---\ntype: bookmarks\n---\n\n# Atelier Bookmarks\n\n${entryLine}\n`;
        vaultFile = await this.app.vault.create(nativeBmPath, initContent);
        const createdLines = initContent.split("\n");
        resultingLineIdx = createdLines.findIndex((ln) => ln.includes(`(${bm.url})`));
      } else {
        await this.app.vault.process(vaultFile, (raw) => {
          const res = this._replaceBookmarkEntryInMarkdown(raw, bm.url, entryLine, -1);
          resultingLineIdx = res.line;
          return res.text;
        });
      }
      bm.path = nativeBmPath;
      bm.source = "vault";
      bm.line = resultingLineIdx;
      touchedPaths.push(nativeBmPath);
    } else if (existingFile && Number.isInteger(bm.line) && bm.line >= 0) {
      this.plugin.recordSelfWrite(bm.path);
      await this.app.vault.process(existingFile, (raw) => {
        const res = this._replaceBookmarkEntryInMarkdown(raw, bm.url, entryLine, bm.line);
        bm.line = res.line;
        return res.text;
      });
      touchedPaths.push(bm.path);
    }

    if ((Array.isArray(patch.channels) || Array.isArray(patch.collections)) && !opts.skipChannelSync) {
      const colMap = this.getBookmarkCollectionsMap();
      const wantedLow = new Set(nextChannels.map((c) => c.toLowerCase()));
      for (const chName of nextChannels) {
        const ex = Object.keys(colMap).find((k) => k.toLowerCase() === chName.toLowerCase()) || chName;
        if (!Array.isArray(colMap[ex])) colMap[ex] = [];
        if (!colMap[ex].some((u) => this._normBookmarkUrlKey(u) === targetKey)) {
          colMap[ex].push(bm.url);
        }
      }
      for (const ex of Object.keys(colMap)) {
        if (!wantedLow.has(ex.toLowerCase()) && Array.isArray(colMap[ex])) {
          colMap[ex] = colMap[ex].filter((u) => this._normBookmarkUrlKey(u) !== targetKey);
        }
      }
      this._syncCollectionsLegacyMirror();
      await this.plugin.saveSettings();
    }

    bm.title = nextTitle;
    bm.starred = nextStarred;
    bm.flagged = nextFlagged;
    bm.priority = nextPriority;
    bm.importance = nextImportance;
    bm.important = Boolean(nextFlagged || nextImportance >= 2);
    bm.status = nextStatus;
    bm.read = nextStatus !== "unread";
    bm.archived = nextStatus === "archived";
    bm.category = nextCategory;
    bm.note = nextNote;
    bm.description = nextDescription;
    bm.tags = nextTags;
    bm.channels = nextChannels;
    bm.collections = nextChannels;
    bm.kind = nextKind;
    bm.image = nextImage;
    bm.imageUrl = nextImage;
    bm.icon = nextIcon;
    bm.iconUrl = nextIcon;
    bm.opens = nextOpens;
    bm.openedTimes = nextOpens;
    bm.lastOpened = nextLastOpened;
    bm.created = nextCreatedAt;
    bm.createdAt = nextCreatedAt;

    if (touchedPaths.length > 0 && !opts.silent) {
      await this.plugin.dispatchMutation({ paths: touchedPaths, originView: this });
    }
  }

  async deleteBookmarkItem(bm) {
    if (!bm || !bm.url) return false;
    const targetKey = this._normBookmarkUrlKey(bm.url);
    const f = bm.path ? this.app.vault.getAbstractFileByPath(bm.path) : null;
    let prevRaw = null;
    const touchedPaths = [];

    if (f && bm.source !== "clipper") {
      prevRaw = await this.app.vault.read(f);
      this.plugin.recordSelfWrite(bm.path);
      await this.app.vault.process(f, (raw) => this._replaceBookmarkEntryInMarkdown(raw, bm.url, "", bm.line).text);
      touchedPaths.push(bm.path);
    }

    const colMap = this.getBookmarkCollectionsMap();
    const removedFromCollections = [];
    for (const [colName, urls] of Object.entries(colMap)) {
      if (!Array.isArray(urls)) continue;
      if (urls.some((u) => this._normBookmarkUrlKey(u) === targetKey)) {
        removedFromCollections.push(colName);
        colMap[colName] = urls.filter((u) => this._normBookmarkUrlKey(u) !== targetKey);
      }
    }
    if (removedFromCollections.length > 0) {
      this._syncCollectionsLegacyMirror();
      await this.plugin.saveSettings();
    }

    if (touchedPaths.length === 0) return false;
    await this.plugin.dispatchMutation({ paths: touchedPaths, originView: this, force: true });
    this.showUndoToast(`Removed "${bm.title}"`, async () => {
      if (f && prevRaw !== null) {
        this.plugin.recordSelfWrite(bm.path);
        await this.app.vault.modify(f, prevRaw);
      }
      if (removedFromCollections.length > 0) {
        const m = this.getBookmarkCollectionsMap();
        for (const colName of removedFromCollections) {
          if (!Array.isArray(m[colName])) m[colName] = [];
          m[colName].push(bm.url);
        }
        this._syncCollectionsLegacyMirror();
        await this.plugin.saveSettings();
      }
      await this.plugin.dispatchMutation({ paths: touchedPaths, originView: this, force: true });
    });
    return true;
  }

  async quickSaveBookmark(rawInput = "") {
    const parsed =
      typeof CORE.parseQuickSaveInput === "function"
        ? CORE.parseQuickSaveInput(rawInput)
        : { valid: /^https?:\/\//i.test(String(rawInput || "").trim()), url: String(rawInput || "").trim(), title: "", note: "", tags: [], collections: [], kind: "article" };

    if (!parsed.valid || !parsed.url) {
      new Notice("Paste a valid URL (e.g. https://cosmos.so #design @Inspiration)");
      return null;
    }

    const nowIso =
      typeof window !== "undefined" && typeof window.moment === "function"
        ? window.moment().format("YYYY-MM-DDTHH:mm:ss")
        : new Date().toISOString().slice(0, 19);

    const activeCols = new Set(parsed.collections || parsed.channels || []);
    if (this.bmChannel && this.bmChannel !== "all") activeCols.add(this.bmChannel);
    if (this.bmCategory && this.bmCategory !== "all") activeCols.add(this.bmCategory);
    const activeTags = new Set(parsed.tags || []);
    if (this.bmTagFilter && this.bmTagFilter !== "all") activeTags.add(this.bmTagFilter);
    const colArr = Array.from(activeCols);

    const newBm = {
      title: parsed.title || parsed.domain || parsed.url,
      url: parsed.url,
      domain: parsed.domain || (typeof CORE.extractBookmarkDomain === "function" ? CORE.extractBookmarkDomain(parsed.url) : ""),
      category: colArr[0] || "General",
      channels: colArr,
      collections: colArr,
      kind: parsed.kind || (typeof CORE.classifyBookmarkKind === "function" ? CORE.classifyBookmarkKind(parsed.url, parsed.title, Array.from(activeTags)) : "article"),
      starred: this.bmView === "starred",
      flagged: this.bmView === "flagged",
      status: this.bmView === "unread" ? "unread" : "active",
      read: this.bmView !== "unread",
      tags: Array.from(activeTags),
      note: parsed.note || "",
      opens: 0,
      openedTimes: 0,
      created: nowIso,
      createdAt: nowIso,
      source: "vault",
    };

    const { dir, path: nativePath } = this.resolveNativeBookmarksPath();
    if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
    this.plugin.recordSelfWrite(nativePath);

    let file = this.app.vault.getAbstractFileByPath(nativePath);
    const entryText =
      typeof CORE.formatSingleNativeBookmarkEntry === "function"
        ? CORE.formatSingleNativeBookmarkEntry(newBm)
        : CORE.buildBookmarkMarkdownLine(newBm);

    if (!file) {
      const content =
        typeof CORE.formatNativeBookmarksMarkdown === "function"
          ? CORE.formatNativeBookmarksMarkdown([newBm])
          : `---\ntype: bookmarks\n---\n\n# Atelier Bookmarks\n\n${entryText}\n`;
      file = await this.app.vault.create(nativePath, content);
      newBm.line = content.split("\n").findIndex((l) => l.includes(`(${newBm.url})`));
    } else {
      await this.app.vault.process(file, (raw) => {
        const res = this._replaceBookmarkEntryInMarkdown(raw, newBm.url, entryText, -1);
        newBm.line = res.line;
        return res.text;
      });
    }
    newBm.path = nativePath;

    if (colArr.length > 0) {
      const colMap = this.getBookmarkCollectionsMap();
      const uk = this._normBookmarkUrlKey(newBm.url);
      for (const colName of colArr) {
        const key = Object.keys(colMap).find((k) => k.toLowerCase() === colName.toLowerCase()) || colName;
        if (!Array.isArray(colMap[key])) colMap[key] = [];
        if (!colMap[key].some((u) => this._normBookmarkUrlKey(u) === uk)) {
          colMap[key].push(newBm.url);
        }
      }
      this._syncCollectionsLegacyMirror();
      await this.plugin.saveSettings();
    }

    if (this._bmQuickSaveDraft?.trim() === rawInput.trim()) this._bmQuickSaveDraft = "";
    this.plugin.playSound?.("complete");
    new Notice(`Saved "${newBm.title}" ✓`);

    // Kick off live cover & OG metadata fetch immediately if Auto-Fetch is enabled
    if (this.plugin?.settings?.bookmarkAutoFetchMetadata !== false) {
      this.enrichBookmarkMetadataAsync(newBm, {
        forceRefresh: false,
        overwriteTitle: parsed.titleIsAuto !== false,
      }).catch(() => {});
    }
    await this.plugin.dispatchMutation({ paths: [nativePath], originView: this });
    return newBm;
  }

  async fetchBookmarkMetadata(url = "", opts = {}) {
    const cleanUrl =
      typeof CORE.sanitizeBookmarkFetchUrl === "function"
        ? CORE.sanitizeBookmarkFetchUrl(url)
        : String(url || "").trim().split(/,(?=https?:\/\/)/i)[0].trim();
    if (!cleanUrl || !/^https?:\/\//i.test(cleanUrl)) return { ok: false };

    // Skip local/private hosts unless running with an explicit mock/test harness
    let parsedUrl = null;
    let originFavicon = "";
    try {
      parsedUrl = new URL(cleanUrl);
      const host = parsedUrl.hostname.toLowerCase();
      if (/^(?:localhost|127\.|10\.|192\.168\.|100\.|0\.0\.0\.0)/.test(host)) {
        return { ok: false, reason: "private-host" };
      }
      originFavicon = `${parsedUrl.origin}/favicon.ico`;
    } catch (_) {
      return { ok: false, reason: "invalid-url" };
    }

    // Direct image URLs (e.g. .jpg/.png/.webp) are already their own cover — zero round-trips needed
    if (/\.(?:jpe?g|png|webp|gif|avif)$/i.test(parsedUrl.pathname || "")) {
      return { ok: true, title: "", description: "", image: cleanUrl, icon: originFavicon, siteName: "" };
    }

    // YouTube thumbnail via CORE.extractYoutubeThumb before OG scraping (defensive fallback)
    const ytThumb =
      (typeof CORE.extractYoutubeThumb === "function" ? CORE.extractYoutubeThumb(cleanUrl) : null) || "";
    const directCover =
      ytThumb ||
      (typeof CORE.inferDirectBookmarkCover === "function" ? CORE.inferDirectBookmarkCover(cleanUrl) : "");

    if (ytThumb && opts.coverOnly) {
      return { ok: true, title: "", description: "", image: ytThumb, icon: originFavicon, siteName: "YouTube" };
    }

    const reqFn =
      typeof obsidianMod !== "undefined" && typeof obsidianMod.requestUrl === "function"
        ? obsidianMod.requestUrl
        : typeof window !== "undefined" && typeof window.requestUrl === "function"
          ? window.requestUrl
          : null;
    if (!reqFn) {
      if (directCover) {
        return { ok: true, title: "", description: "", image: directCover, icon: originFavicon, siteName: ytThumb ? "YouTube" : "" };
      }
      return { ok: false, reason: "unavailable" };
    }

    const APPLE_LINK_UA =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0";
    const CHROME_UA =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
    const DISCORD_UA = "Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)";

    const tryFetchHtml = async (targetUrl, ua, timeoutMs = 5500) => {
      let timeoutId = null;
      try {
        const resp = await Promise.race([
          reqFn({
            url: targetUrl,
            method: "GET",
            headers: {
              "User-Agent": ua,
              Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
              "Accept-Language": "en-US,en;q=0.9",
            },
            throw: false,
          }),
          new Promise((_, reject) => {
            timeoutId = setTimeout(() => reject(new Error("timeout")), timeoutMs);
          }),
        ]);
        const status = Number(resp?.status || 200);
        const html = typeof resp?.text === "string" ? resp.text.slice(0, 400000) : "";
        return { status, html, isSyntheticEmpty: status === 204 && !html, netErr: false };
      } catch (_) {
        return { status: 0, html: "", isSyntheticEmpty: false, netErr: true };
      } finally {
        if (timeoutId) clearTimeout(timeoutId);
      }
    };

    const parseMeta = (html, baseForParse) =>
      typeof CORE.parseHtmlBookmarkMetadata === "function"
        ? CORE.parseHtmlBookmarkMetadata(html, baseForParse)
        : { title: "", description: "", image: directCover, icon: originFavicon, siteName: "" };

    const mergeBest = (cur, inc) => {
      if (!inc) return cur;
      if (!cur) return { ...inc };
      return {
        title: cur.title || inc.title || "",
        description: cur.description || inc.description || "",
        image: cur.image || inc.image || "",
        icon: cur.icon || inc.icon || "",
        siteName: cur.siteName || inc.siteName || "",
      };
    };

    // Attempt 1: Link-preview unfurler UA (returns fast, tiny OG cards on YouTube, Reddit, Amazon, Etsy, eBay, Farfetch, AliExpress, DeviantArt)
    let activeUrl = cleanUrl;
    let r1 = await tryFetchHtml(activeUrl, APPLE_LINK_UA, 5500);
    if (r1.isSyntheticEmpty) {
      return { ok: false, status: 204, reason: "empty" };
    }
    if (r1.netErr && /^wwww\./i.test(parsedUrl.hostname)) {
      const fixedUrl = cleanUrl.replace(/^https?:\/\/wwww\./i, (m) => m.slice(0, -1));
      const rFixed = await tryFetchHtml(fixedUrl, APPLE_LINK_UA, 5000);
      if (!rFixed.netErr && !rFixed.isSyntheticEmpty) {
        activeUrl = fixedUrl;
        r1 = rFixed;
      }
    }

    let best = null;
    if (r1.status > 0 && r1.status < 400 && r1.html) {
      best = mergeBest(best, parseMeta(r1.html, activeUrl));
      if (best.image) return { ok: true, ...best };
    }

    // Attempt 2: Standard modern Chrome UA fallback (for sites that block social bots or render richer HTML to browsers)
    let r2 = { status: 0, html: "", isSyntheticEmpty: false, netErr: false };
    if (!r1.netErr) {
      r2 = await tryFetchHtml(activeUrl, CHROME_UA, 5500);
      if (r2.isSyntheticEmpty) {
        return best ? { ok: true, ...best } : { ok: false, status: 204, reason: "empty" };
      }
      if (r2.status > 0 && r2.status < 400 && r2.html) {
        best = mergeBest(best, parseMeta(r2.html, activeUrl));
        if (best.image) return { ok: true, ...best };
      }
    }

    // Attempt 3: Discordbot fallback only when both previous attempts hit 403/429 WAF blocks
    if ((r1.status === 403 || r1.status === 429) && (r2.status === 403 || r2.status === 429)) {
      const r3 = await tryFetchHtml(activeUrl, DISCORD_UA, 4500);
      if (r3.status > 0 && r3.status < 400 && r3.html) {
        best = mergeBest(best, parseMeta(r3.html, activeUrl));
        if (best.image) return { ok: true, ...best };
      }
    }

    // Attempt 4: Root-origin / apex-domain cover fallback for non-product subpages & app subdomains (e.g. app.simplelogin.io/auth/login -> simplelogin.io)
    const isSubpage = parsedUrl.pathname && parsedUrl.pathname !== "/";
    const isSpecificItemPage = /(?:\/dp\/|\/product|\/products\/|\/itm\/|\/item\/|\/listing\/|\/sku-|\/watch\b|\/shorts\/|\/comments\/)/i.test(
      parsedUrl.pathname || ""
    );
    const appSubMatch = parsedUrl.hostname.match(/^(?:app|auth|login|my|portal|dashboard)\.([a-z0-9-]+\.[a-z]{2,})$/i);
    if (!best?.image && !directCover && !isSpecificItemPage && !r1.netErr) {
      const rootCandidates = [];
      if (isSubpage) rootCandidates.push(`${parsedUrl.origin}/`);
      if (appSubMatch && appSubMatch[1]) rootCandidates.push(`${parsedUrl.protocol}//${appSubMatch[1]}/`);
      for (const rootUrl of rootCandidates) {
        const rRoot = await tryFetchHtml(rootUrl, APPLE_LINK_UA, 4000);
        if (rRoot.status > 0 && rRoot.status < 400 && rRoot.html) {
          const rootMeta = parseMeta(rRoot.html, rootUrl);
          if (rootMeta.image) {
            best = mergeBest(best || { title: "", description: "", image: "", icon: originFavicon, siteName: "" }, {
              title: "",
              description: "",
              image: rootMeta.image,
              icon: rootMeta.icon || "",
              siteName: rootMeta.siteName || "",
            });
            return { ok: true, ...best };
          }
        }
      }
    }

    if (best) {
      if (!best.image && directCover) best.image = directCover;
      return { ok: true, ...best };
    }
    if (directCover) {
      return { ok: true, title: "", description: "", image: directCover, icon: originFavicon, siteName: "" };
    }
    return { ok: false, status: r1.status || r2.status || 0, reason: r1.netErr ? "network" : "no-cover" };
  }

  _getBookmarkCoverMissCache() {
    const raw = this.plugin?.settings?.bookmarkCoverMissCache;
    if (typeof CORE.pruneBookmarkCoverMissCache === "function") {
      return CORE.pruneBookmarkCoverMissCache(raw || {});
    }
    return raw && typeof raw === "object" && !Array.isArray(raw) ? Object.assign({}, raw) : {};
  }

  async _persistBookmarkCoverMissCache(nextCache) {
    if (!this.plugin?.settings) return;
    const pruned =
      typeof CORE.pruneBookmarkCoverMissCache === "function"
        ? CORE.pruneBookmarkCoverMissCache(nextCache || {})
        : nextCache || {};
    this.plugin.settings.bookmarkCoverMissCache = pruned;
    await this.plugin.saveSettings().catch(() => {});
  }

  async cacheBookmarkCoverLocally(bmUrl = "", remoteImgUrl = "", opts = {}) {
    const imgUrl = String(remoteImgUrl || "").trim();
    if (!imgUrl) return "";
    if (typeof CORE.isLocalBookmarkCoverPath === "function" && CORE.isLocalBookmarkCoverPath(imgUrl)) {
      return imgUrl;
    }
    if (!/^https?:\/\//i.test(imgUrl)) return "";
    // Skip loopback / localhost test URLs (already local)
    if (/^https?:\/\/(?:localhost|127\.0\.0\.1)(?:[:/]|$)/i.test(imgUrl)) {
      return imgUrl;
    }

    const adapter = this.app?.vault?.adapter;
    const cacheDir =
      typeof CORE.BOOKMARK_COVER_CACHE_DIR === "string" ? CORE.BOOKMARK_COVER_CACHE_DIR : "assets/bookmark-covers";
    if (!adapter || typeof adapter.writeBinary !== "function" || typeof CORE.buildBookmarkCoverCachePath !== "function") {
      return opts.fallbackToRemote === false ? "" : imgUrl;
    }

    // Fast disk cache hit check — never re-download if deterministic local cover already exists!
    const exts = ["jpg", "webp", "png", "gif", "avif"];
    if (!opts.forceRefresh) {
      for (const ext of exts) {
        const cand = CORE.buildBookmarkCoverCachePath(bmUrl, ext, cacheDir);
        const exists =
          Boolean(this.app?.vault?.getAbstractFileByPath?.(cand)) ||
          (await adapter.exists(cand).catch(() => false));
        if (exists) return cand;
      }
    }

    const reqFn =
      typeof obsidianMod !== "undefined" && typeof obsidianMod.requestUrl === "function"
        ? obsidianMod.requestUrl
        : typeof window !== "undefined" && typeof window.requestUrl === "function"
          ? window.requestUrl
          : null;
    if (!reqFn) return opts.fallbackToRemote === false ? "" : imgUrl;

    const CHROME_UA =
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

    const downloadOnce = async (extraHeaders = {}) => {
      let tid = null;
      try {
        const res = await Promise.race([
          reqFn({
            url: imgUrl,
            method: "GET",
            headers: Object.assign(
              {
                "User-Agent": CHROME_UA,
                Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8",
              },
              extraHeaders
            ),
            throw: false,
          }),
          new Promise((_, reject) => {
            tid = setTimeout(() => reject(new Error("timeout")), 6500);
          }),
        ]);
        const status = Number(res?.status || 200);
        const buf = res?.arrayBuffer;
        const ct = String(res?.headers?.["content-type"] || res?.headers?.["Content-Type"] || "");
        return { status, buf, ct };
      } catch (_) {
        return { status: 0, buf: null, ct: "" };
      } finally {
        if (tid) clearTimeout(tid);
      }
    };

    try {
      let dl = await downloadOnce();
      if ((dl.status === 401 || dl.status === 403 || !dl.buf || dl.buf.byteLength < 400) && /^https?:\/\//i.test(bmUrl)) {
        try {
          const refOrigin = `${new URL(typeof CORE.sanitizeBookmarkFetchUrl === "function" ? CORE.sanitizeBookmarkFetchUrl(bmUrl) || bmUrl : bmUrl).origin}/`;
          const retry = await downloadOnce({ Referer: refOrigin });
          if (retry.status > 0 && retry.status < 400 && retry.buf && retry.buf.byteLength >= 400) {
            dl = retry;
          }
        } catch (_) {}
      }

      if (!dl.buf || dl.status >= 400 || dl.buf.byteLength < 400 || dl.buf.byteLength > 5 * 1024 * 1024) {
        return opts.fallbackToRemote === false ? "" : imgUrl;
      }

      const ext =
        typeof CORE.detectImageExtensionFromBytes === "function"
          ? CORE.detectImageExtensionFromBytes(dl.buf, dl.ct, imgUrl)
          : "";
      if (!ext) {
        return opts.fallbackToRemote === false ? "" : imgUrl;
      }

      await adapter.mkdir(cacheDir).catch(() => {});
      const outPath = CORE.buildBookmarkCoverCachePath(bmUrl, ext, cacheDir);
      this.plugin.recordSelfWrite(outPath);
      const existingFile = this.app?.vault?.getAbstractFileByPath?.(outPath);
      if (existingFile && typeof this.app.vault.modifyBinary === "function") {
        await this.app.vault.modifyBinary(existingFile, dl.buf);
      } else if (typeof this.app.vault.createBinary === "function" && !(await adapter.exists(outPath).catch(() => false))) {
        await this.app.vault.createBinary(outPath, dl.buf);
      } else {
        await adapter.writeBinary(outPath, dl.buf);
      }
      return outPath;
    } catch (_) {
      return opts.fallbackToRemote === false ? "" : imgUrl;
    }
  }

  _computeBookmarkMetadataPatch(bm, meta, opts = {}) {
    const patch = {};
    if (!bm || !meta || !meta.ok) return { patch, gotCover: false };
    const inferredFromUrl =
      typeof CORE.inferBookmarkTitleFromUrl === "function" ? CORE.inferBookmarkTitleFromUrl(bm.url) : "";
    const titleLow = String(bm.title || "").trim().toLowerCase();
    const isGenericTitle =
      !titleLow ||
      titleLow === String(bm.domain || "").toLowerCase() ||
      titleLow === String(bm.url || "").trim().toLowerCase() ||
      (Boolean(inferredFromUrl) && titleLow === inferredFromUrl.toLowerCase());
    if (meta.title && (opts.overwriteTitle || isGenericTitle)) {
      patch.title = meta.title.slice(0, 150);
    }
    if (meta.description && (opts.forceRefresh || !bm.description)) {
      patch.description = meta.description.slice(0, 300);
    }
    const existingImg = String(bm.image || bm.imageUrl || "").trim();
    const validImg =
      typeof CORE.isValidBookmarkImageRef === "function"
        ? CORE.isValidBookmarkImageRef(meta.image)
        : Boolean(meta.image && /^https?:\/\//i.test(meta.image));
    const gotCover = Boolean(validImg && (opts.forceRefresh || !existingImg));
    if (gotCover) {
      patch.image = meta.image;
    }
    const existingIcon = String(bm.icon || bm.iconUrl || "").trim();
    if (meta.icon && /^https?:\/\//i.test(meta.icon) && (opts.forceRefresh || !existingIcon)) {
      patch.icon = meta.icon;
    }
    return { patch, gotCover };
  }

  async enrichBookmarkMetadataAsync(bm, opts = {}) {
    if (!bm || !bm.url || !/^https?:\/\//i.test(bm.url)) return { updated: false, gotCover: false };
    const uk = this._normBookmarkUrlKey(bm.url);
    if (!opts.forceRefresh && this._bmEnrichPending?.has(uk)) return { updated: false, gotCover: false };
    if (!this._bmEnrichPending) this._bmEnrichPending = new Set();
    this._bmEnrichPending.add(uk);
    try {
      const meta = await this.fetchBookmarkMetadata(bm.url);
      if (!meta.ok) return { updated: false, gotCover: false };
      const { patch, gotCover } = this._computeBookmarkMetadataPatch(bm, meta, opts);
      if (gotCover && patch.image && /^https?:\/\//i.test(patch.image)) {
        const cachedPath = await this.cacheBookmarkCoverLocally(bm.url, patch.image, {
          forceRefresh: Boolean(opts.forceRefresh),
          fallbackToRemote: true,
        });
        if (cachedPath) patch.image = cachedPath;
      }
      if (Object.keys(patch).length > 0) {
        await this.mutateBookmarkItem(bm, patch, { silent: Boolean(opts.silent) });
        if (gotCover && uk) {
          const mc = this._getBookmarkCoverMissCache();
          if (mc[uk]) {
            delete mc[uk];
            this._persistBookmarkCoverMissCache(mc).catch(() => {});
          }
        }
        return { updated: true, gotCover, patch };
      }
      return { updated: false, gotCover: false };
    } catch (_) {
      return { updated: false, gotCover: false };
    } finally {
      this._bmEnrichPending.delete(uk);
    }
  }

  async applyBookmarkMetadataPatchesBatch(entries = [], opts = {}) {
    const valid = (Array.isArray(entries) ? entries : []).filter(
      (e) => e && e.bm && e.bm.url && e.patch && Object.keys(e.patch).length > 0
    );
    if (valid.length === 0) return { touchedPaths: [] };

    const todayIso =
      typeof window !== "undefined" && typeof window.moment === "function"
        ? window.moment().format("YYYY-MM-DD")
        : new Date().toISOString().slice(0, 10);
    const { dir: nativeDir, path: nativeBmPath } = this.resolveNativeBookmarksPath();

    const touchedSet = new Set();
    const mdByPath = new Map();
    const clipperEntries = [];

    const mergeMetaPatchOntoBm = (baseBm, patch) => {
      const nextTitle = typeof patch.title === "string" && patch.title.trim() ? patch.title.trim() : (baseBm.title || baseBm.url);
      const nextDesc =
        typeof patch.description === "string" && patch.description.trim() && !baseBm.description
          ? patch.description.trim()
          : (baseBm.description || "");
      const baseImg = String(baseBm.image || baseBm.imageUrl || "").trim();
      const nextImg =
        typeof patch.image === "string" && patch.image.trim() && (opts.allowOverwriteImage || !baseImg)
          ? patch.image.trim()
          : baseImg;
      const baseIcon = String(baseBm.icon || baseBm.iconUrl || "").trim();
      const nextIcon =
        typeof patch.icon === "string" && patch.icon.trim() && !baseIcon ? patch.icon.trim() : baseIcon;
      return {
        ...baseBm,
        title: nextTitle,
        description: nextDesc,
        image: nextImg,
        imageUrl: nextImg,
        icon: nextIcon,
        iconUrl: nextIcon,
        updated: todayIso,
      };
    };

    for (const ent of valid) {
      const { bm, patch } = ent;
      const existingFile = bm.path ? this.app.vault.getAbstractFileByPath(bm.path) : null;
      const needsNativeAdoption = !existingFile || !Number.isInteger(bm.line) || bm.line < 0;

      if ((bm.source === "clipper" || bm.line === 0) && existingFile) {
        clipperEntries.push({ bm, patch, file: existingFile });
      } else {
        const targetPath = needsNativeAdoption ? nativeBmPath : bm.path;
        if (!mdByPath.has(targetPath)) mdByPath.set(targetPath, []);
        mdByPath.get(targetPath).push({ bm, patch });
      }
    }

    for (const { bm, patch, file } of clipperEntries) {
      try {
        this.plugin.recordSelfWrite(bm.path);
        if (this.app.fileManager?.processFrontMatter) {
          await this.app.fileManager.processFrontMatter(file, (fm) => {
            if (typeof patch.title === "string" && patch.title.trim()) fm.title = patch.title.trim();
            if (typeof patch.description === "string" && patch.description.trim() && !fm.description) {
              fm.description = patch.description.trim();
            }
            if (typeof patch.image === "string" && patch.image.trim() && (opts.allowOverwriteImage || !fm.image)) {
              fm.image = patch.image.trim();
            }
            if (typeof patch.icon === "string" && patch.icon.trim() && !fm.icon) fm.icon = patch.icon.trim();
          });
        }
        const merged = mergeMetaPatchOntoBm(bm, patch);
        Object.assign(bm, {
          title: merged.title,
          description: merged.description,
          image: merged.image,
          imageUrl: merged.image,
          icon: merged.icon,
          iconUrl: merged.icon,
          updated: todayIso,
        });
        touchedSet.add(bm.path);
      } catch (_) {}
    }

    for (const [targetPath, fileEntries] of mdByPath.entries()) {
      if (targetPath === nativeBmPath && nativeDir) {
        await this.app.vault.adapter.mkdir(nativeDir).catch(() => {});
      }
      this.plugin.recordSelfWrite(targetPath);
      let file = this.app.vault.getAbstractFileByPath(targetPath);
      if (!file) {
        const seedItems = fileEntries.map(({ bm, patch }) => mergeMetaPatchOntoBm(bm, patch));
        const initContent =
          typeof CORE.formatNativeBookmarksMarkdown === "function"
            ? CORE.formatNativeBookmarksMarkdown(seedItems)
            : `---\ntype: bookmarks\n---\n\n# Atelier Bookmarks\n\n${seedItems
                .map((it) => CORE.buildBookmarkMarkdownLine(it))
                .join("\n")}\n`;
        file = await this.app.vault.create(targetPath, initContent);
        const createdLines = initContent.split("\n");
        for (let i = 0; i < fileEntries.length; i++) {
          const { bm } = fileEntries[i];
          const merged = seedItems[i];
          Object.assign(bm, {
            title: merged.title,
            description: merged.description,
            image: merged.image,
            imageUrl: merged.image,
            icon: merged.icon,
            iconUrl: merged.icon,
            updated: todayIso,
            path: targetPath,
            source: "vault",
            line: createdLines.findIndex((ln) => ln.includes(`(${bm.url})`)),
          });
        }
        touchedSet.add(targetPath);
        continue;
      }

      await this.app.vault.process(file, (raw) => {
        const lines = String(raw || "").replace(/\r\n/g, "\n").replace(/\r/g, " ").split("\n");

        const findHeadingAbove = (lineIdx) => {
          for (let h = lineIdx - 1; h >= 0; h--) {
            if (/^#{2,3}\s+/.test(lines[h])) return lines[h];
          }
          return "";
        };

        for (const { bm, patch } of fileEntries) {
          const targetKey = this._normBookmarkUrlKey(bm.url);
          const lineMatches = (ln) => {
            if (!ln) return false;
            if (ln.includes(`(${bm.url})`)) return true;
            const m = ln.match(/\]\((https?:\/\/[^\s)]+)\)/i);
            return Boolean(m && this._normBookmarkUrlKey(m[1]) === targetKey);
          };
          let idx =
            Number.isInteger(bm.line) && bm.line >= 0 && bm.line < lines.length && lineMatches(lines[bm.line])
              ? bm.line
              : lines.findIndex(lineMatches);

          let baseForFormat = bm;
          let endIdx = idx;
          if (idx >= 0) {
            endIdx = idx + 1;
            while (endIdx < lines.length && /^\s{2,}>/.test(lines[endIdx])) {
              endIdx += 1;
            }
            if (typeof CORE.parseNativeBookmarksMarkdown === "function") {
              const headingLine = findHeadingAbove(idx);
              const snippet = headingLine
                ? `${headingLine}\n${lines.slice(idx, endIdx).join("\n")}`
                : lines.slice(idx, endIdx).join("\n");
              const parsedFresh = CORE.parseNativeBookmarksMarkdown(snippet, targetPath);
              if (parsedFresh && parsedFresh.length > 0) {
                baseForFormat = parsedFresh[0];
              }
            }
          }

          const merged = mergeMetaPatchOntoBm(baseForFormat, patch);
          const entryLine =
            typeof CORE.formatSingleNativeBookmarkEntry === "function"
              ? CORE.formatSingleNativeBookmarkEntry(merged)
              : CORE.buildBookmarkMarkdownLine(merged);
          const replacementLines = entryLine ? entryLine.split("\n") : [];

          if (idx >= 0) {
            lines.splice(idx, endIdx - idx, ...replacementLines);
            bm.line = idx;
          } else {
            while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
            bm.line = lines.length;
            lines.push(...replacementLines);
          }
          Object.assign(bm, {
            title: merged.title,
            description: merged.description,
            image: merged.image,
            imageUrl: merged.image,
            icon: merged.icon,
            iconUrl: merged.icon,
            updated: todayIso,
            path: targetPath,
            source: "vault",
          });
        }

        return `${lines.join("\n").replace(/\n+$/, "")}\n`;
      });
      touchedSet.add(targetPath);
    }

    return { touchedPaths: Array.from(touchedSet) };
  }

  async fetchMissingBookmarkCovers(allBookmarks = []) {
    if (this._bmFetchingCovers) {
      this._bmFetchingCoversCancel = true;
      new Notice("Stopping cover fetch after active requests…");
      return 0;
    }

    const missCache = this._getBookmarkCoverMissCache();
    const plan =
      typeof CORE.planMissingBookmarkCoverQueue === "function"
        ? CORE.planMissingBookmarkCoverQueue(allBookmarks, missCache)
        : (() => {
            const missing = (Array.isArray(allBookmarks) ? allBookmarks : []).filter(
              (b) =>
                b &&
                b.status !== "archived" &&
                /^https?:\/\//i.test(String(b.url || "")) &&
                !String(b.image || b.imageUrl || "").trim()
            );
            return { queue: missing, totalMissing: missing.length, skippedChecked: 0, isRetryPass: false };
          })();

    if (plan.totalMissing === 0) {
      new Notice("All active bookmarks already have cover images ✓");
      return 0;
    }
    if (plan.isRetryPass) {
      for (const bm of plan.queue) {
        const uk = this._normBookmarkUrlKey(bm?.url);
        if (uk) delete missCache[uk];
      }
    }

    const queue = plan.queue;
    this._bmFetchingCovers = true;
    this._bmFetchingCoversCancel = false;
    this._bmFetchProgress = { done: 0, total: queue.length, covers: 0 };

    const supportsLiveNotice = typeof Notice !== "undefined" && typeof Notice.prototype?.setMessage === "function";
    const startMsg = plan.isRetryPass
      ? `Retrying covers for ${queue.length} bookmark${queue.length === 1 ? "" : "s"}…`
      : `Fetching covers for ${queue.length} bookmark${queue.length === 1 ? "" : "s"}…`;
    const progressNotice = supportsLiveNotice ? new Notice(startMsg, 0) : new Notice(startMsg);
    const updateProgressUi = () => {
      if (!this._bmFetchProgress) return;
      const { done, total, covers } = this._bmFetchProgress;
      const msg = `Fetching covers: ${done} / ${total} (${covers} found)…`;
      if (supportsLiveNotice && typeof progressNotice?.setMessage === "function") {
        try {
          progressNotice.setMessage(msg);
        } catch (_) {}
      }
      const btn = this.contentEl?.querySelector?.('[data-action="fetch-missing-covers"]');
      if (btn) {
        const lbl = btn.querySelector(".at-btn-lbl");
        if (lbl) lbl.textContent = `Stop Cover Fetch (${done}/${total})`;
      }
    };

    let processed = 0;
    let coversFound = 0;
    let metaUpdatedCount = 0;
    let pendingFlush = [];
    let flushChain = Promise.resolve();
    const FLUSH_SIZE = 18;

    const scheduleFlush = (forceRender = true) => {
      if (pendingFlush.length === 0) return flushChain;
      const chunk = pendingFlush;
      pendingFlush = [];
      flushChain = flushChain
        .catch(() => {})
        .then(async () => {
          const { touchedPaths } = await this.applyBookmarkMetadataPatchesBatch(chunk);
          if (forceRender && touchedPaths.length > 0) {
            await this.plugin.dispatchMutation({ paths: touchedPaths, originView: this });
          }
        });
      return flushChain;
    };

    try {
      const concurrency = Math.max(1, Math.min(6, queue.length));
      let nextIdx = 0;
      const worker = async () => {
        while (nextIdx < queue.length && !this._bmFetchingCoversCancel) {
          const idx = nextIdx++;
          const bm = queue[idx];
          if (!bm || !bm.url) continue;
          const uk = this._normBookmarkUrlKey(bm.url);
          try {
            const meta = await this.fetchBookmarkMetadata(bm.url, { coverOnly: true });
            if (meta && meta.ok) {
              const { patch, gotCover } = this._computeBookmarkMetadataPatch(bm, meta, { forceRefresh: false });
              if (gotCover) {
                if (patch.image && /^https?:\/\//i.test(patch.image)) {
                  const localCached = await this.cacheBookmarkCoverLocally(bm.url, patch.image, {
                    forceRefresh: false,
                    fallbackToRemote: true,
                  });
                  if (localCached) patch.image = localCached;
                }
                coversFound += 1;
                if (uk) delete missCache[uk];
              } else if (uk) {
                missCache[uk] = Date.now();
              }
              if (Object.keys(patch).length > 0) {
                metaUpdatedCount += 1;
                pendingFlush.push({ bm, patch, gotCover });
              }
            } else if (uk) {
              missCache[uk] = Date.now();
            }
          } catch (_) {
            if (uk) missCache[uk] = Date.now();
          }

          processed += 1;
          this._bmFetchProgress = { done: processed, total: queue.length, covers: coversFound };
          if (pendingFlush.length >= FLUSH_SIZE) {
            scheduleFlush(true);
          }
          if (processed % 6 === 0 || processed === queue.length) {
            updateProgressUi();
          }
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      await this._persistBookmarkCoverMissCache(missCache);
      await scheduleFlush(true);
      await flushChain;

      const wasCancelled = Boolean(this._bmFetchingCoversCancel);
      if (supportsLiveNotice && typeof progressNotice?.hide === "function") {
        try {
          progressNotice.hide();
        } catch (_) {}
      }

      const noCoverCount = Math.max(0, processed - coversFound);
      if (wasCancelled) {
        new Notice(
          `Stopped cover fetch (${processed}/${queue.length}): ${coversFound} cover${coversFound === 1 ? "" : "s"} saved ✓`,
          5000
        );
      } else if (coversFound > 0) {
        const extra = noCoverCount > 0 ? ` · ${noCoverCount} cached as no-cover` : "";
        new Notice(
          `Fetched & cached ${coversFound} cover${coversFound === 1 ? "" : "s"} across ${processed} bookmark${processed === 1 ? "" : "s"}${extra} ✓`,
          6000
        );
      } else if (metaUpdatedCount > 0) {
        new Notice(
          `Updated metadata for ${metaUpdatedCount} of ${processed} bookmarks (no new cover images found).`,
          5000
        );
      } else {
        new Notice(
          `No new cover images found across ${processed} bookmark${processed === 1 ? "" : "s"} (cached so future runs skip them).`,
          5000
        );
      }
    } finally {
      this._bmFetchingCovers = false;
      this._bmFetchingCoversCancel = false;
      this._bmFetchProgress = null;
      if (supportsLiveNotice && typeof progressNotice?.hide === "function") {
        try {
          progressNotice.hide();
        } catch (_) {}
      }
      const btn = this.contentEl?.querySelector?.('[data-action="fetch-missing-covers"]');
      if (btn) {
        const lbl = btn.querySelector(".at-btn-lbl");
        if (lbl) {
          const nextPlan =
            typeof CORE.planMissingBookmarkCoverQueue === "function"
              ? CORE.planMissingBookmarkCoverQueue(allBookmarks, this._getBookmarkCoverMissCache())
              : { queue: [], totalMissing: 0, isRetryPass: false };
          lbl.textContent =
            nextPlan.totalMissing === 0
              ? "Fetch Missing Covers"
              : nextPlan.isRetryPass
                ? `Retry Missing Covers (${nextPlan.totalMissing})`
                : `Fetch Missing Covers (${nextPlan.queue.length})`;
        }
      }
    }
    return coversFound;
  }

  async cacheRemoteBookmarkCoversLocally(allBookmarks = []) {
    if (this._bmCachingCovers) {
      this._bmCachingCoversCancel = true;
      new Notice("Stopping offline cover caching…");
      return 0;
    }

    const remoteTargets = (Array.isArray(allBookmarks) ? allBookmarks : []).filter((b) => {
      if (!b || b.status === "archived") return false;
      const img = String(b.image || b.imageUrl || "").trim();
      return /^https?:\/\//i.test(img) && !/^https?:\/\/(?:localhost|127\.0\.0\.1)(?:[:/]|$)/i.test(img);
    });
    if (remoteTargets.length === 0) {
      new Notice("All bookmark covers are already cached offline ✓");
      return 0;
    }

    this._bmCachingCovers = true;
    this._bmCachingCoversCancel = false;
    this._bmCacheProgress = { done: 0, total: remoteTargets.length, cached: 0 };

    const supportsLiveNotice = typeof Notice !== "undefined" && typeof Notice.prototype?.setMessage === "function";
    const startMsg = `Caching ${remoteTargets.length} bookmark cover${remoteTargets.length === 1 ? "" : "s"} offline…`;
    const progressNotice = supportsLiveNotice ? new Notice(startMsg, 0) : new Notice(startMsg);
    const updateProgressUi = () => {
      if (!this._bmCacheProgress) return;
      const { done, total, cached } = this._bmCacheProgress;
      const msg = `Caching covers offline: ${done} / ${total} (${cached} saved)…`;
      if (supportsLiveNotice && typeof progressNotice?.setMessage === "function") {
        try {
          progressNotice.setMessage(msg);
        } catch (_) {}
      }
      const btn = this.contentEl?.querySelector?.('[data-action="cache-covers-locally"]');
      if (btn) {
        const lbl = btn.querySelector(".at-btn-lbl");
        if (lbl) lbl.textContent = `Stop Caching Covers (${done}/${total})`;
      }
    };

    let processed = 0;
    let cachedCount = 0;
    let pendingFlush = [];
    let flushChain = Promise.resolve();
    const FLUSH_SIZE = 18;

    const scheduleFlush = (forceRender = true) => {
      if (pendingFlush.length === 0) return flushChain;
      const chunk = pendingFlush;
      pendingFlush = [];
      flushChain = flushChain
        .catch(() => {})
        .then(async () => {
          const { touchedPaths } = await this.applyBookmarkMetadataPatchesBatch(chunk, { allowOverwriteImage: true });
          if (forceRender && touchedPaths.length > 0) {
            await this.plugin.dispatchMutation({ paths: touchedPaths, originView: this });
          }
        });
      return flushChain;
    };

    try {
      const concurrency = Math.max(1, Math.min(6, remoteTargets.length));
      let nextIdx = 0;
      const worker = async () => {
        while (nextIdx < remoteTargets.length && !this._bmCachingCoversCancel) {
          const idx = nextIdx++;
          const bm = remoteTargets[idx];
          const remoteUrl = String(bm.image || bm.imageUrl || "").trim();
          try {
            const localPath = await this.cacheBookmarkCoverLocally(bm.url, remoteUrl, {
              forceRefresh: false,
              fallbackToRemote: false,
            });
            if (localPath && typeof CORE.isLocalBookmarkCoverPath === "function" && CORE.isLocalBookmarkCoverPath(localPath)) {
              cachedCount += 1;
              pendingFlush.push({ bm, patch: { image: localPath } });
            }
          } catch (_) {}

          processed += 1;
          this._bmCacheProgress = { done: processed, total: remoteTargets.length, cached: cachedCount };
          if (pendingFlush.length >= FLUSH_SIZE) scheduleFlush(true);
          if (processed % 6 === 0 || processed === remoteTargets.length) updateProgressUi();
        }
      };

      await Promise.all(Array.from({ length: concurrency }, () => worker()));
      await scheduleFlush(true);
      await flushChain;

      const wasCancelled = Boolean(this._bmCachingCoversCancel);
      if (supportsLiveNotice && typeof progressNotice?.hide === "function") {
        try {
          progressNotice.hide();
        } catch (_) {}
      }

      if (wasCancelled) {
        new Notice(`Stopped caching (${processed}/${remoteTargets.length}): ${cachedCount} saved to assets/bookmark-covers/ ✓`, 5000);
      } else if (cachedCount > 0) {
        const failed = Math.max(0, processed - cachedCount);
        const extra = failed > 0 ? ` · ${failed} kept remote` : "";
        new Notice(`Cached ${cachedCount} cover${cachedCount === 1 ? "" : "s"} offline in assets/bookmark-covers/${extra} ✓`, 6000);
      } else {
        new Notice("Could not cache remote covers locally (hosts blocked or offline).", 5000);
      }
    } finally {
      this._bmCachingCovers = false;
      this._bmCachingCoversCancel = false;
      this._bmCacheProgress = null;
      if (supportsLiveNotice && typeof progressNotice?.hide === "function") {
        try {
          progressNotice.hide();
        } catch (_) {}
      }
    }
    return cachedCount;
  }

  async sendBookmarkCoverToGallery(bm, boardName = "Bookmarks") {
    const imgUrl = String(bm?.image || bm?.imageUrl || "").trim();
    const isLocal = typeof CORE.isLocalBookmarkCoverPath === "function" && CORE.isLocalBookmarkCoverPath(imgUrl);
    if (!imgUrl || (!/^https?:\/\//i.test(imgUrl) && !isLocal)) {
      new Notice("This bookmark does not have a visual cover image to send to Gallery.");
      return false;
    }
    try {
      let buf = null;
      let contentType = "";
      if (isLocal && typeof this.app?.vault?.adapter?.readBinary === "function") {
        buf = await this.app.vault.adapter.readBinary(imgUrl);
        const extM = imgUrl.match(/\.([a-z0-9]+)$/i);
        contentType = extM ? `image/${extM[1].toLowerCase()}` : "image/jpeg";
      }
      if (!buf && /^https?:\/\//i.test(imgUrl) && typeof obsidianMod !== "undefined" && typeof obsidianMod.requestUrl === "function") {
        const res = await obsidianMod.requestUrl({ url: imgUrl, method: "GET", throw: false });
        if (res && res.arrayBuffer && res.arrayBuffer.byteLength > 256) {
          buf = res.arrayBuffer;
          contentType = String(res.headers?.["content-type"] || res.headers?.["Content-Type"] || "");
        }
      }
      if (!buf && /^https?:\/\//i.test(imgUrl) && typeof fetch === "function") {
        const res = await fetch(imgUrl);
        if (res.ok) {
          contentType = String(res.headers.get("content-type") || "");
          buf = await res.arrayBuffer();
        }
      }
      if (!buf || buf.byteLength < 128) {
        new Notice("Could not download remote cover image (blocked or offline).");
        return false;
      }
      const extFromCt = /png/i.test(contentType)
        ? "png"
        : /webp/i.test(contentType)
          ? "webp"
          : /gif/i.test(contentType)
            ? "gif"
            : "jpg";
      const slug =
        typeof CORE.sanitizeGalleryFileSlug === "function"
          ? CORE.sanitizeGalleryFileSlug(bm.title || bm.domain || "bookmark-cover")
          : String(bm.domain || "bookmark-cover").replace(/[^a-z0-9]+/gi, "-").toLowerCase();
      const mediaDir = "3-resources/Media/Bookmarks";
      await this.app.vault.adapter.mkdir(mediaDir).catch(() => {});
      let outPath = `${mediaDir}/${slug}.${extFromCt}`;
      let n = 2;
      while (await this.app.vault.adapter.exists(outPath).catch(() => false)) {
        outPath = `${mediaDir}/${slug}-${n}.${extFromCt}`;
        n += 1;
      }
      this.plugin.recordSelfWrite(outPath);
      await this.app.vault.adapter.writeBinary(outPath, buf);

      const s = this.plugin.settings;
      if (!s.galleryBoards || typeof s.galleryBoards !== "object") s.galleryBoards = {};
      if (!Array.isArray(s.galleryBoards[boardName])) s.galleryBoards[boardName] = [];
      if (!s.galleryBoards[boardName].includes(outPath)) s.galleryBoards[boardName].push(outPath);
      if (!s.galleryMeta || typeof s.galleryMeta !== "object") s.galleryMeta = {};
      s.galleryMeta[outPath] = {
        title: bm.title || bm.domain || slug,
        note: `From bookmark: ${bm.url}`,
        tags: Array.isArray(bm.tags) ? bm.tags.slice(0, 6) : [],
      };
      await this.plugin.saveSettings();
      this.invalidateCache(true, outPath, false);
      this.plugin.playSound?.("complete");
      new Notice(`Sent cover to Gallery Moodboard "${boardName}" ✓`);
      return true;
    } catch (_) {
      new Notice("Could not save cover image to Gallery (offline or CORS blocked).");
      return false;
    }
  }

  mergeGrimoireBookmarks(mdBookmarks) {
    const localChannels = this.getBookmarkChannelsMap();
    if (typeof CORE.mergeBookmarkSources === "function") {
      try {
        return CORE.mergeBookmarkSources(mdBookmarks, [], localChannels);
      } catch (_) {}
    }
    return Array.isArray(mdBookmarks) ? mdBookmarks.map((b) => ({ ...b })) : [];
  }

  _resolveSafeLocalBookmarkMediaSrc(rawUrl = "") {
    const u = String(rawUrl || "").trim();
    if (!u) return "";
    if (/^(data:image\/|app:\/\/|capacitor:\/\/|https?:\/\/(?:localhost|127\.0\.0\.1)(?:[:/]|$))/i.test(u)) {
      return u;
    }
    if (!/^[a-z][a-z0-9+.-]*:/i.test(u) && !u.startsWith("//")) {
      const f = this.app?.vault?.getAbstractFileByPath?.(u);
      if (f && typeof this.app?.vault?.getResourcePath === "function") {
        return this.app.vault.getResourcePath(f) || "";
      }
      if (typeof this.app?.vault?.adapter?.getResourcePath === "function") {
        return this.app.vault.adapter.getResourcePath(u) || "";
      }
    }
    return "";
  }

  mountBookmarkBadge(parent, bm) {
    if (!this._bmFailedImgUrls) this._bmFailedImgUrls = new Set();
    const wrap = parent.createSpan({ cls: "at-bm-monogram-wrap" });
    const seed =
      bm.accentSeed ||
      (typeof CORE.buildBookmarkAccentSeed === "function" ? CORE.buildBookmarkAccentSeed(bm.domain || bm.url || bm.title) : null);
    const mono = wrap.createSpan({
      cls: "at-bm-monogram",
      text: (bm.domain || bm.title || "?").charAt(0).toUpperCase(),
    });
    mono.style.background = seed?.accent || CORE.projectColor(bm.domain || bm.title);
    // Keep crisp zero-network warm monogram for remote third-party icon URLs; only mount <img> for safe local/data/localhost icons
    const iconUrl = this._resolveSafeLocalBookmarkMediaSrc(bm.icon || bm.iconUrl || bm.favicon || "");
    if (iconUrl && !this._bmFailedImgUrls.has(iconUrl)) {
      const img = wrap.createEl("img", {
        cls: "at-bm-favicon",
        attr: { src: iconUrl, alt: "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer" },
      });
      img.addEventListener("load", () => {
        if (img.naturalWidth > 0) {
          img.addClass("is-loaded");
          wrap.addClass("has-favicon");
        } else {
          this._bmFailedImgUrls.add(iconUrl);
          img.remove();
        }
      });
      img.addEventListener("error", () => {
        this._bmFailedImgUrls.add(iconUrl);
        img.remove();
      });
    }
    return wrap;
  }

  mountBookmarkVisualStage(parent, bm, opts = {}) {
    if (!this._bmFailedImgUrls) this._bmFailedImgUrls = new Set();
    const seed =
      bm.accentSeed ||
      (typeof CORE.buildBookmarkAccentSeed === "function"
        ? CORE.buildBookmarkAccentSeed(bm.domain || bm.url || bm.title)
        : { id: "copper", accent: "#d9844e", monogram: "A", domainLabel: bm.domain || "link", angle: 145 });
    const kindKey =
      bm.kind ||
      (typeof CORE.classifyBookmarkKind === "function" ? CORE.classifyBookmarkKind(bm.url, bm.title, bm.tags) : "article");
    const kindLabel =
      (CORE.BOOKMARK_KIND_SINGULAR && CORE.BOOKMARK_KIND_SINGULAR[kindKey]) ||
      (kindKey.charAt(0).toUpperCase() + kindKey.slice(1));

    const stage = parent.createDiv({
      cls: `at-bm-visual-stage${opts.inDrawer ? " is-drawer" : ""}`,
      attr: {
        "data-bm-accent": seed.id || "copper",
        "data-bm-kind": kindKey,
        "data-at-optical-surface": "bookmarks",
      },
    });
    stage.style.setProperty("--at-bm-poster-accent", seed.accent || "#d9844e");
    stage.style.setProperty("--at-bm-poster-angle", `${seed.angle || 145}deg`);

    // Bespoke editorial typographic domain poster (always rendered cleanly behind optional OG cover)
    const poster = stage.createDiv({ cls: "at-bm-poster" });
    const posterTop = poster.createDiv({ cls: "at-bm-poster-top" });
    posterTop.createSpan({ cls: "at-bm-poster-kind", text: kindLabel });
    posterTop.createSpan({ cls: "at-bm-poster-dot", attr: { "aria-hidden": "true" } });

    const posterCenter = poster.createDiv({ cls: "at-bm-poster-center" });
    posterCenter.createSpan({ cls: "at-bm-poster-mono", text: seed.monogram || (bm.domain || "?").slice(0, 2).toUpperCase() });
    posterCenter.createSpan({ cls: "at-bm-poster-domain", text: seed.domainLabel || bm.domain || "bookmark" });

    // Optional full-bleed cover image (YouTube thumb resolved before OG scraping; stays hidden until loaded)
    const explicitImg = String(bm.image || bm.imageUrl || bm.main_image || bm.thumbnail || "").trim();
    const fallbackYt =
      !explicitImg && bm.url
        ? (typeof CORE.extractYoutubeThumb === "function" ? CORE.extractYoutubeThumb(bm.url) : "") ||
          (typeof CORE.inferDirectBookmarkCover === "function" ? CORE.inferDirectBookmarkCover(bm.url) : "")
        : "";
    const rawImg = explicitImg || fallbackYt;
    const imgUrl = /^https?:\/\//i.test(rawImg) ? rawImg : this._resolveSafeLocalBookmarkMediaSrc(rawImg);
    if (imgUrl && !this._bmFailedImgUrls.has(imgUrl)) {
      const img = stage.createEl("img", {
        cls: "at-bm-cover-img",
        attr: { src: imgUrl, alt: bm.title || "", decoding: "async", referrerpolicy: "no-referrer" },
      });
      img.addEventListener("load", () => {
        if (img.naturalWidth > 0) {
          img.addClass("is-loaded");
          stage.addClass("has-cover");
        } else {
          this._bmFailedImgUrls.add(imgUrl);
          img.remove();
        }
      });
      img.addEventListener("error", () => {
        this._bmFailedImgUrls.add(imgUrl);
        img.remove();
      });
    }
    return stage;
  }

  _formatBookmarkDate(raw, opts = {}) {
    const s = String(raw || "").trim();
    if (!s) return "";
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (!m) return s.slice(0, 10);
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    const dt = new Date(y, mo, d);
    if (Number.isNaN(dt.getTime())) return s.slice(0, 10);
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const curYear = new Date().getFullYear();
    if (opts.compact && y === curYear) {
      return `${months[dt.getMonth()]} ${dt.getDate()}`;
    }
    return `${months[dt.getMonth()]} ${dt.getDate()}, ${y}`;
  }

  openBookmarkQuickPeek(bm, allCollections = [], opts = {}) {
    if (!bm) return;
    if (typeof this._closeActiveBmPeek === "function") {
      try { this._closeActiveBmPeek(); } catch (_) {}
    }
    document.querySelectorAll("dialog.at-bm-peek-dialog, dialog.at-bm-inspector-drawer").forEach((d) => {
      try { d.close(); } catch (_) {}
      d.remove();
    });

    const randomPool = Array.isArray(opts.randomPool) ? opts.randomPool : null;
    let curBm = bm;
    let tagEditorOpen = false;
    let detailsOpen = false;
    let colFilterQuery = "";

    const dlg = document.body.createEl("dialog", {
      cls: "at-bm-peek-dialog at-bm-inspector-drawer at-bm-drawer",
      attr: { closedby: "any", "aria-label": `Inspect bookmark ${curBm.title}` },
    });
    const peekAbort = typeof AbortController === "function" ? new AbortController() : null;
    let peekClosed = false;
    let unregPeekCleanup = null;
    const onPeekKey = (e) => {
      if (e.key === "Escape") {
        const openMenu = dlg.querySelector("details.at-bm-drawer-more[open]");
        if (openMenu) {
          e.preventDefault();
          openMenu.open = false;
          return;
        }
        e.preventDefault();
        closePeek();
      }
    };
    const closePeek = () => {
      if (peekClosed) return;
      peekClosed = true;
      if (peekAbort) {
        try { peekAbort.abort(); } catch (_) {}
      }
      window.removeEventListener("keydown", onPeekKey, true);
      if (typeof unregPeekCleanup === "function") {
        unregPeekCleanup();
        unregPeekCleanup = null;
      }
      if (this._closeActiveBmPeek === closePeek) this._closeActiveBmPeek = null;
      try {
        if (dlg.open && typeof dlg.close === "function") dlg.close();
      } catch (_) {}
      dlg.remove();
    };
    this._closeActiveBmPeek = closePeek;
    if (typeof this._registerViewCleanup === "function") {
      unregPeekCleanup = this._registerViewCleanup(closePeek);
    }

    const renderPeek = () => {
      const state = {
        starred: Boolean(curBm.starred),
        flagged: Boolean(curBm.flagged),
        status: curBm.status || "active",
        category: curBm.category || "General",
      };
      const kindKey =
        curBm.kind ||
        (typeof CORE.classifyBookmarkKind === "function"
          ? CORE.classifyBookmarkKind(curBm.url, curBm.title, curBm.tags)
          : "article");
      const kindLabel =
        (CORE.BOOKMARK_KIND_SINGULAR && CORE.BOOKMARK_KIND_SINGULAR[kindKey]) ||
        (kindKey.charAt(0).toUpperCase() + kindKey.slice(1));
      const flagIco = "flag";
      const rawDrawerImg = String(curBm.image || curBm.imageUrl || "").trim();
      const hasVisualCover =
        typeof CORE.isValidBookmarkImageRef === "function"
          ? CORE.isValidBookmarkImageRef(rawDrawerImg)
          : /^https?:\/\//i.test(rawDrawerImg);
      const hasVaultNote = Boolean(curBm.path && this.app.vault.getAbstractFileByPath(curBm.path));

      dlg.empty();
      const sheet = dlg.createDiv({ cls: "at-bm-peek-sheet" });

      // 1. Calm Header: Favicon + Domain + Kind + Optional Shuffle + ⋯ More Menu + Close
      const head = sheet.createDiv({ cls: "at-bm-peek-head" });
      const headMeta = head.createDiv({ cls: "at-bm-peek-meta" });
      this.mountBookmarkBadge(headMeta, curBm);
      headMeta.createSpan({ cls: "at-bm-domain", text: curBm.domain || "link" });
      headMeta.createSpan({ cls: "at-bm-peek-kind", text: kindLabel });
      const headBtns = head.createDiv({ cls: "at-top-actions", attr: { style: "gap:4px;" } });
      if (randomPool && randomPool.length > 1) {
        const shufB = headBtns.createEl("button", {
          cls: "at-mini-btn ghost at-bm-peek-close",
          attr: { type: "button", title: "Surprise me with another bookmark", "aria-label": "Another random bookmark" },
        });
        mountAtIcon(shufB, "repeat", { size: 12.5 });
        shufB.addEventListener("click", () => {
          const candidates = randomPool.filter((x) => x.url !== curBm.url);
          curBm = candidates[Math.floor(Math.random() * candidates.length)] || randomPool[0];
          colFilterQuery = "";
          tagEditorOpen = false;
          this.plugin.playSound?.("morph");
          renderPeek();
        });
      }

      // Progressive-disclosure ⋯ overflow menu (Cover refresh, Send to Gallery, Copy, Task, Note, Delete)
      const moreDet = headBtns.createEl("details", { cls: "at-bm-drawer-more" });
      const moreSum = moreDet.createEl("summary", {
        cls: "at-mini-btn ghost at-bm-peek-close at-bm-drawer-more-trigger",
        attr: { title: "More actions", "aria-label": "More bookmark actions" },
      });
      mountAtIcon(moreSum, "more", { size: 13.5 });
      const moreMenu = moreDet.createDiv({ cls: "at-bm-drawer-more-menu" });

      const copyMenuBtn = moreMenu.createEl("button", {
        cls: "at-bm-drawer-menu-item",
        attr: { type: "button", "data-action": "copy-bookmark-url" },
      });
      setAtButtonContent(copyMenuBtn, "copy", "Copy link", { size: 12.5 });
      copyMenuBtn.addEventListener("click", async () => {
        moreDet.open = false;
        try {
          await navigator.clipboard.writeText(curBm.url);
          new Notice("Link copied ✓");
        } catch (_) {}
      });

      const refreshMetaBtn = moreMenu.createEl("button", {
        cls: "at-bm-drawer-menu-item at-bm-refresh-meta-btn",
        attr: { type: "button", "data-action": "refresh-bookmark-meta" },
      });
      setAtButtonContent(refreshMetaBtn, "sync", "Refresh cover & metadata", { size: 12.5 });
      refreshMetaBtn.addEventListener("click", async () => {
        moreDet.open = false;
        refreshMetaBtn.disabled = true;
        const res = await this.enrichBookmarkMetadataAsync(curBm, { forceRefresh: true });
        if (refreshMetaBtn.isConnected) refreshMetaBtn.disabled = false;
        if (res && res.updated) {
          new Notice("Updated cover & metadata ✓");
          if (dlg.isConnected) renderPeek();
        } else {
          new Notice("No cover metadata found (offline or site blocked).");
        }
      });

      if (hasVisualCover) {
        const sendGalBtn = moreMenu.createEl("button", {
          cls: "at-bm-drawer-menu-item at-bm-send-gallery-btn",
          attr: { type: "button", "data-action": "send-bookmark-gallery" },
        });
        setAtButtonContent(sendGalBtn, "image", "Send cover to Gallery", { size: 12.5 });
        sendGalBtn.addEventListener("click", async () => {
          moreDet.open = false;
          sendGalBtn.disabled = true;
          await this.sendBookmarkCoverToGallery(curBm, "Bookmarks");
          if (sendGalBtn.isConnected) sendGalBtn.disabled = false;
        });
      }

      const taskMenuBtn = moreMenu.createEl("button", {
        cls: "at-bm-drawer-menu-item",
        attr: { type: "button", "data-action": "bookmark-to-task" },
      });
      setAtButtonContent(taskMenuBtn, "task", "Create task", { size: 12.5 });
      taskMenuBtn.addEventListener("click", async () => {
        moreDet.open = false;
        await this.plugin.createTaskFromQuote(`Check out [${curBm.title}](${curBm.url})`, curBm.category || "Bookmarks");
      });

      if (hasVaultNote) {
        const noteMenuBtn = moreMenu.createEl("button", {
          cls: "at-bm-drawer-menu-item",
          attr: { type: "button", "data-action": "open-bookmark-note" },
        });
        setAtButtonContent(noteMenuBtn, "script", "Open vault note", { size: 12.5 });
        noteMenuBtn.addEventListener("click", () => {
          moreDet.open = false;
          closePeek();
          this.openPath(curBm.path, true);
        });
      }

      moreMenu.createDiv({ cls: "at-bm-drawer-menu-sep" });

      const delMenuBtn = moreMenu.createEl("button", {
        cls: "at-bm-drawer-menu-item is-danger",
        attr: { type: "button", "data-action": "delete-bookmark" },
      });
      setAtButtonContent(delMenuBtn, "trash", "Delete bookmark", { size: 12.5 });
      delMenuBtn.addEventListener("click", async () => {
        moreDet.open = false;
        closePeek();
        await this.deleteBookmarkItem(curBm);
      });

      const closeB = headBtns.createEl("button", {
        cls: "at-mini-btn ghost at-bm-peek-close",
        attr: { type: "button", "aria-label": "Close inspector", title: "Close (Esc)" },
      });
      mountAtIcon(closeB, "close", { size: 13 });
      closeB.addEventListener("click", () => closePeek());

      const body = sheet.createDiv({ cls: "at-bm-peek-body" });

      // 2. Pure Visual Cover Preview (zero cluttered buttons hanging underneath)
      this.mountBookmarkVisualStage(body, curBm, { inDrawer: true });

      // 3. Editable Title + Quiet Single-Line Link
      const titleField = body.createDiv({ cls: "at-bm-drawer-title-wrap" });
      const titleInp = titleField.createEl("input", {
        cls: "at-bm-drawer-title-inp",
        type: "text",
        value: curBm.title || curBm.url,
        attr: { "aria-label": "Bookmark title", placeholder: "Bookmark title" },
      });
      const commitTitle = async () => {
        const nextVal = titleInp.value.trim();
        if (!nextVal || nextVal === curBm.title) return;
        curBm.title = nextVal;
        await this.mutateBookmarkItem(curBm, { title: nextVal });
        new Notice("Title updated ✓");
      };
      titleInp.addEventListener("blur", commitTitle);
      titleInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          titleInp.blur();
        }
      });

      const prettyUrl = String(curBm.url || "").replace(/^https?:\/\/(?:www\.)?/i, "").replace(/\/+$/, "");
      const linkLine = titleField.createDiv({ cls: "at-bm-drawer-link-line" });
      const urlLink = linkLine.createEl("a", {
        cls: "at-bm-drawer-clean-url",
        text: prettyUrl || curBm.url,
        attr: { href: curBm.url, target: "_blank", rel: "noopener noreferrer", title: curBm.url },
      });
      urlLink.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.openBookmarkLink(curBm);
        if (dlg.isConnected) renderPeek();
      });
      const urlCp = linkLine.createEl("button", {
        cls: "at-bm-drawer-copy-quiet",
        attr: { type: "button", title: "Copy link", "aria-label": "Copy link" },
      });
      mountAtIcon(urlCp, "copy", { size: 11.5 });
      urlCp.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(curBm.url);
          new Notice("Link copied ✓");
        } catch (_) {}
      });

      // 4. Calm Semantic Triage Row (Star · Read/Unread/Archived · Flag — zero blanket orange wash!)
      const prioLevels = CORE.BOOKMARK_PRIORITY_LEVELS || [
        { id: "urgent", label: "Must Read", importance: 3 },
        { id: "high", label: "High", importance: 2 },
        { id: "normal", label: "Medium", importance: 1 },
        { id: "low", label: "Someday", importance: 0 },
      ];
      const curPrio =
        typeof CORE.resolveBookmarkPriority === "function" ? CORE.resolveBookmarkPriority(curBm) : null;
      const orgRow = body.createDiv({ cls: "at-bm-peek-org" });
      const starB = orgRow.createEl("button", {
        cls: `at-bm-triage-pill is-star${state.starred ? " is-active" : ""}`,
        attr: {
          type: "button",
          "data-action": "toggle-star",
          "aria-pressed": String(state.starred),
          title: state.starred ? "Remove star" : "Star bookmark",
        },
      });
      mountAtIcon(starB, state.starred ? "star-filled" : "star", { size: 12.5, filled: state.starred });
      starB.createSpan({ text: state.starred ? "Starred" : "Star" });
      starB.addEventListener("click", async () => {
        const nextVal = !state.starred;
        curBm.starred = nextVal;
        this.plugin.playSound?.("morph");
        renderPeek();
        await this.mutateBookmarkItem(curBm, { starred: nextVal });
        if (dlg.isConnected) renderPeek();
      });

      const statusCycle = [
        { id: "read", label: "Read", icon: "check" },
        { id: "unread", label: "Unread", icon: typeof AT_ICONS !== "undefined" && AT_ICONS.eye ? "eye" : "compass" },
        { id: "archived", label: "Archived", icon: "archive" },
      ];
      const normStatusForCycle = state.status === "active" ? "read" : state.status;
      const sIdx = Math.max(0, statusCycle.findIndex((x) => x.id === normStatusForCycle));
      const curSt = statusCycle[sIdx];
      const nextSt = statusCycle[(sIdx + 1) % statusCycle.length];
      const stMorph = orgRow.createEl("button", {
        cls: `at-bm-triage-pill is-status is-status-${curSt.id}${curSt.id !== "read" ? " is-active" : ""}`,
        attr: {
          type: "button",
          "data-action": "toggle-status",
          title: `Status: ${curSt.label} · Click for ${nextSt.label}`,
        },
      });
      mountAtIcon(stMorph, curSt.icon, { size: 12.5 });
      stMorph.createSpan({ text: curSt.label });
      stMorph.addEventListener("click", async () => {
        curBm.status = nextSt.id;
        curBm.read = nextSt.id !== "unread";
        this.plugin.playSound?.("morph");
        renderPeek();
        await this.mutateBookmarkItem(curBm, { status: curBm.status });
        if (dlg.isConnected) renderPeek();
      });

      const flagB = orgRow.createEl("button", {
        cls: `at-bm-triage-pill is-flag${state.flagged ? " is-active" : ""}`,
        attr: {
          type: "button",
          "data-action": "toggle-flag",
          "aria-pressed": String(state.flagged),
          title: state.flagged ? "Remove flag" : "Flag bookmark for follow-up",
        },
      });
      mountAtIcon(flagB, flagIco, { size: 12 });
      flagB.createSpan({ text: state.flagged ? "Flagged" : "Flag" });
      flagB.addEventListener("click", async () => {
        const nextFlag = !state.flagged;
        curBm.flagged = nextFlag;
        this.plugin.playSound?.("morph");
        renderPeek();
        await this.mutateBookmarkItem(curBm, { flagged: nextFlag });
        if (dlg.isConnected) renderPeek();
      });

      // 4B. Unified Priority Selector (Coral-Red · Amber-Gold · Blue-Slate · Muted Sage)
      const prioSec = body.createDiv({ cls: "at-bm-peek-section at-bm-drawer-prio-sec" });
      const prioHdr = prioSec.createDiv({ cls: "at-bm-drawer-sec-row" });
      prioHdr.createDiv({ cls: "at-bm-peek-kicker", text: "PRIORITY" });
      if (curPrio) {
        const clrPrio = prioHdr.createEl("button", {
          cls: "at-mini-btn ghost at-bm-prio-clear-btn",
          text: "Clear",
          attr: { type: "button", "data-action": "clear-priority", title: "Clear priority" },
        });
        clrPrio.addEventListener("click", async () => {
          curBm.priority = "";
          curBm.importance = 0;
          this.plugin.playSound?.("morph");
          renderPeek();
          await this.mutateBookmarkItem(curBm, { priority: "", importance: 0 });
          if (dlg.isConnected) renderPeek();
        });
      }
      const prioGroup = prioSec.createDiv({
        cls: "at-bm-prio-group",
        attr: { role: "radiogroup", "aria-label": "Bookmark priority" },
      });
      for (const lvl of prioLevels) {
        const isSelected = Boolean(curPrio && curPrio.id === lvl.id);
        const pBtn = prioGroup.createEl("button", {
          cls: `at-bm-prio-opt is-prio-${lvl.id}${isSelected ? " is-active" : ""}`,
          attr: {
            type: "button",
            role: "radio",
            "aria-checked": String(isSelected),
            "data-action": "set-priority",
            "data-bm-prio": lvl.id,
            title: isSelected ? `Clear ${lvl.label} priority` : `Set priority to ${lvl.label}`,
          },
        });
        pBtn.createSpan({ cls: `at-bm-prio-dot is-prio-${lvl.id}`, attr: { "aria-hidden": "true" } });
        pBtn.createSpan({ cls: "at-bm-prio-lbl", text: lvl.label });
        pBtn.addEventListener("click", async () => {
          const nextId = isSelected ? "" : lvl.id;
          const nextImp = isSelected ? 0 : lvl.importance;
          curBm.priority = nextId;
          curBm.importance = nextImp;
          this.plugin.playSound?.("morph");
          renderPeek();
          await this.mutateBookmarkItem(curBm, { priority: nextId, importance: nextImp });
          if (dlg.isConnected) renderPeek();
        });
      }

      // 5. Seamless Borderless Personal Notes (quiet 1-line cue when empty, expands cleanly on focus/content)
      const noteText = String(curBm.note || "");
      const noteSec = body.createDiv({ cls: "at-bm-peek-section at-bm-drawer-note-sec" });
      const noteHdr = noteSec.createDiv({ cls: "at-bm-drawer-sec-row" });
      noteHdr.createDiv({ cls: "at-bm-peek-kicker", text: "NOTES" });
      const noteStatus = noteHdr.createSpan({ cls: "at-bm-drawer-saved-hint", text: "" });
      const noteTa = noteSec.createEl("textarea", {
        cls: `at-bm-drawer-note-ta${noteText.trim() ? " has-content" : ""}`,
        attr: {
          rows: noteText.trim() ? "3" : "1",
          placeholder: "Add a note…",
          "aria-label": "Personal notes",
        },
      });
      noteTa.value = noteText;
      const syncNoteHeight = () => {
        noteTa.style.height = "auto";
        noteTa.style.height = `${Math.max(noteTa.value.trim() ? 64 : 34, Math.min(220, noteTa.scrollHeight))}px`;
      };
      noteTa.addEventListener("input", () => {
        noteTa.classList.toggle("has-content", Boolean(noteTa.value.trim()));
        syncNoteHeight();
      });
      noteTa.addEventListener("focus", syncNoteHeight);
      const commitNote = async () => {
        const nextNote = noteTa.value.trim();
        noteTa.classList.toggle("has-content", Boolean(nextNote));
        syncNoteHeight();
        if (nextNote === String(curBm.note || "").trim()) return;
        curBm.note = nextNote;
        await this.mutateBookmarkItem(curBm, { note: nextNote });
        if (noteStatus.isConnected) {
          noteStatus.setText("Saved ✓");
          setTimeout(() => {
            if (noteStatus.isConnected) noteStatus.setText("");
          }, 1800);
        }
      };
      noteTa.addEventListener("blur", commitNote);
      noteTa.addEventListener("keydown", (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          commitNote();
        }
      });

      // Optional Source Excerpt (quiet editorial quote only when distinct from notes)
      const descText = String(curBm.description || "").trim();
      if (descText && descText !== noteText.trim()) {
        const descSec = body.createDiv({ cls: "at-bm-peek-section at-bm-drawer-excerpt-sec" });
        descSec.createDiv({ cls: "at-bm-peek-desc", text: descText });
      }

      // 6. Collections (instant 1-click toggle pills + unified search/create — zero scroll jump!)
      const colSec = body.createDiv({ cls: "at-bm-peek-section at-bm-drawer-collections" });
      const renderDrawerCollections = (refocusInput = false) => {
        colSec.empty();
        const colMap = this.getBookmarkCollectionsMap();
        const bmCols = Array.isArray(curBm.collections)
          ? curBm.collections
          : Array.isArray(curBm.channels)
            ? curBm.channels
            : [];
        const allColNames = Array.from(
          new Set(
            [
              ...Object.keys(colMap),
              ...allCollections,
              ...bmCols,
              ...(curBm.category && curBm.category !== "General" ? [curBm.category] : []),
            ].filter((c) => c && !c.startsWith("__") && !/^general$/i.test(c))
          )
        );
        const curColLow = new Set(bmCols.map((c) => c.toLowerCase()));
        if (curBm.category && curBm.category !== "General") curColLow.add(curBm.category.toLowerCase());
        const assignedCount = allColNames.filter((c) => curColLow.has(c.toLowerCase())).length;

        const colHdr = colSec.createDiv({ cls: "at-bm-drawer-sec-row" });
        colHdr.createDiv({
          cls: "at-bm-peek-kicker",
          text: assignedCount > 0 ? `COLLECTIONS (${assignedCount})` : "COLLECTIONS",
        });

        const pillWrap = colSec.createDiv({ cls: "at-bm-drawer-ch-list" });
        const q = colFilterQuery.trim().toLowerCase();
        const visibleCols = q ? allColNames.filter((c) => c.toLowerCase().includes(q)) : allColNames;

        if (visibleCols.length === 0 && !q) {
          pillWrap.createSpan({ cls: "at-bm-drawer-col-empty", text: "Type below to create your first collection" });
        }
        for (const colName of visibleCols) {
          const isOn = curColLow.has(colName.toLowerCase());
          const colBtn = pillWrap.createEl("button", {
            cls: `at-bm-drawer-ch-pill${isOn ? " is-connected is-calm" : ""}`,
            attr: {
              type: "button",
              "data-drawer-collection": colName,
              "data-drawer-channel": colName,
              "aria-pressed": String(isOn),
              title: isOn ? `Remove from "${colName}"` : `Assign to "${colName}"`,
            },
          });
          const dot = colBtn.createSpan({ cls: "at-bm-side-dot" });
          dot.style.background = this.getBookmarkCollectionColor(colName);
          colBtn.createSpan({ text: colName });
          if (isOn) mountAtIcon(colBtn, "check", { size: 10.5, accent: true });
          colBtn.addEventListener("click", async () => {
            await this.toggleBookmarkCollectionConnection(curBm, colName);
            if (dlg.isConnected) renderDrawerCollections(false);
          });
        }

        const colNewRow = colSec.createDiv({ cls: "at-bm-drawer-inline-add" });
        const colNewInp = colNewRow.createEl("input", {
          cls: "at-inline-input at-bm-drawer-ch-inp",
          type: "text",
          value: colFilterQuery,
          placeholder: allColNames.length > 0 ? "Filter or + new collection…" : "+ New collection…",
          attr: { "aria-label": "Filter or create bookmark collection" },
        });
        const exactMatch = colFilterQuery.trim()
          ? allColNames.find((c) => c.toLowerCase() === colFilterQuery.trim().toLowerCase())
          : null;
        const colNewBtn = colNewRow.createEl("button", {
          cls: "at-mini-btn ghost",
          text: exactMatch ? (curColLow.has(exactMatch.toLowerCase()) ? "Remove" : "Assign") : "Add",
          attr: { type: "button", "data-action": "drawer-collection-commit" },
        });
        const commitDrawerCol = async () => {
          const raw = colNewInp.value.trim();
          if (!raw) return;
          const exact = allColNames.find((c) => c.toLowerCase() === raw.toLowerCase());
          colFilterQuery = "";
          if (exact) {
            await this.toggleBookmarkCollectionConnection(curBm, exact);
            if (dlg.isConnected) renderDrawerCollections(true);
            return;
          }
          const created = await this.ensureBookmarkCollection(raw);
          if (!created) return;
          await this.toggleBookmarkCollectionConnection(curBm, created, true);
          if (dlg.isConnected) renderDrawerCollections(true);
        };
        colNewInp.addEventListener("input", () => {
          colFilterQuery = colNewInp.value;
          const caret = colNewInp.selectionStart ?? colNewInp.value.length;
          renderDrawerCollections(true);
          const fresh = colSec.querySelector(".at-bm-drawer-ch-inp");
          if (fresh) {
            fresh.focus({ preventScroll: true });
            fresh.setSelectionRange?.(caret, caret);
          }
        });
        colNewBtn.addEventListener("click", commitDrawerCol);
        colNewInp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitDrawerCol();
          } else if (e.key === "Escape" && colFilterQuery) {
            e.preventDefault();
            e.stopPropagation();
            colFilterQuery = "";
            renderDrawerCollections(true);
          }
        });
        if (refocusInput) colNewInp.focus({ preventScroll: true });
      };
      renderDrawerCollections(false);

      // 7. Tags (clean pill list + on-demand + Tag inline editor)
      const tags = Array.isArray(curBm.tags) ? curBm.tags.slice() : [];
      const tagSec = body.createDiv({ cls: "at-bm-peek-section at-bm-drawer-tags-edit" });
      const tagHdr = tagSec.createDiv({ cls: "at-bm-drawer-sec-row" });
      tagHdr.createDiv({ cls: "at-bm-peek-kicker", text: tags.length > 0 ? `TAGS (${tags.length})` : "TAGS" });
      const tagToggleBtn = tagHdr.createEl("button", {
        cls: `at-mini-btn ghost at-bm-drawer-col-toggle${tagEditorOpen ? " is-open" : ""}`,
        text: tagEditorOpen ? "Done" : "+ Tag",
        attr: {
          type: "button",
          "data-action": "toggle-tag-editor",
          "aria-expanded": String(tagEditorOpen),
        },
      });
      tagToggleBtn.addEventListener("click", () => {
        tagEditorOpen = !tagEditorOpen;
        renderPeek();
        if (tagEditorOpen) {
          setTimeout(() => dlg.querySelector(".at-bm-drawer-tag-inp")?.focus(), 20);
        }
      });

      if (tags.length > 0) {
        const tagList = tagSec.createDiv({ cls: "at-bm-tags at-bm-peek-tags" });
        for (const tg of tags) {
          const pillWrap = tagList.createSpan({ cls: "at-bm-drawer-tag-chip" });
          const tb = pillWrap.createEl("button", {
            cls: `at-bm-tag${this.bmTagFilter === tg ? " active" : ""}`,
            text: `#${tg}`,
            attr: { type: "button", title: `Filter bookmarks by #${tg}` },
          });
          tb.addEventListener("click", () => {
            this.bmTagFilter = this.bmTagFilter === tg ? "all" : tg;
            closePeek();
            this.render({ preserveScroll: true });
          });
          const rmB = pillWrap.createEl("button", {
            cls: "at-bm-drawer-tag-rm",
            attr: { type: "button", title: `Remove #${tg}`, "aria-label": `Remove tag ${tg}` },
          });
          mountAtIcon(rmB, "close", { size: 9 });
          rmB.addEventListener("click", async () => {
            const nextTags = tags.filter((x) => x !== tg);
            curBm.tags = nextTags;
            await this.mutateBookmarkItem(curBm, { tags: nextTags });
            if (dlg.isConnected) renderPeek();
          });
        }
      }

      if (tagEditorOpen) {
        const tagAddRow = tagSec.createDiv({ cls: "at-bm-drawer-inline-add" });
        const tagAddInp = tagAddRow.createEl("input", {
          cls: "at-inline-input at-bm-drawer-tag-inp",
          type: "text",
          placeholder: "+ Add #tags (Enter)…",
          attr: { "aria-label": "Add bookmark tags" },
        });
        const tagAddBtn = tagAddRow.createEl("button", {
          cls: "at-mini-btn ghost",
          text: "Add",
          attr: { type: "button" },
        });
        const commitDrawerTags = async () => {
          const raw = tagAddInp.value.trim();
          if (!raw) return;
          const incoming =
            typeof CORE.normalizeObsidianTags === "function"
              ? CORE.normalizeObsidianTags(raw, { lowercase: true })
              : raw.split(/[,;\s]+/).map((t) => t.replace(/^#+/, "").trim().toLowerCase()).filter(Boolean);
          if (incoming.length === 0) return;
          const nextTags = Array.from(new Set([...tags, ...incoming]));
          curBm.tags = nextTags;
          tagAddInp.value = "";
          await this.mutateBookmarkItem(curBm, { tags: nextTags });
          if (dlg.isConnected) renderPeek();
        };
        tagAddBtn.addEventListener("click", commitDrawerTags);
        tagAddInp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commitDrawerTags();
          }
        });
      }

      // 8. Collapsible Details (Added, Updated, Opens, Priority label — progressive disclosure!)
      const addedRaw = String(curBm.createdAt || curBm.created || "").trim();
      const updatedRaw = String(curBm.updated || "").trim();
      const addedIso = addedRaw.slice(0, 10);
      const updatedIso = updatedRaw.slice(0, 10);
      const opensCount = Math.max(0, Number(curBm.opens ?? curBm.openedTimes) || 0);
      const summaryBits = [
        addedIso ? `Added ${this._formatBookmarkDate(addedIso)}` : "",
        opensCount > 0 ? `${opensCount} open${opensCount === 1 ? "" : "s"}` : "",
      ].filter(Boolean);

      const det = body.createEl("details", { cls: "at-bm-drawer-details" });
      if (detailsOpen) det.open = true;
      det.addEventListener("toggle", () => {
        detailsOpen = det.open;
      });
      const detSum = det.createEl("summary", { cls: "at-bm-drawer-details-sum" });
      detSum.createSpan({ cls: "at-bm-drawer-details-lbl", text: "Details" });
      if (summaryBits.length > 0) {
        detSum.createSpan({ cls: "at-bm-drawer-details-meta", text: summaryBits.join(" · ") });
      }
      const detBody = det.createDiv({ cls: "at-bm-drawer-details-body" });
      const addDetailRow = (k, v, prioObj = null) => {
        if (!v && !prioObj) return;
        const row = detBody.createDiv({ cls: "at-bm-drawer-detail-row" });
        row.createSpan({ cls: "at-bm-drawer-detail-k", text: k });
        if (prioObj) {
          const valEl = row.createSpan({ cls: `at-bm-drawer-detail-v at-bm-prio-inline is-prio-${prioObj.id}` });
          valEl.createSpan({ cls: `at-bm-prio-dot is-prio-${prioObj.id}`, attr: { "aria-hidden": "true" } });
          valEl.createSpan({ text: prioObj.label });
        } else {
          row.createSpan({ cls: "at-bm-drawer-detail-v", text: v });
        }
      };
      addDetailRow("Added", addedIso ? this._formatBookmarkDate(addedIso) : "");
      if (updatedIso && updatedIso !== addedIso) addDetailRow("Updated", this._formatBookmarkDate(updatedIso));
      if (opensCount > 0) {
        addDetailRow(
          "Activity",
          `${opensCount} open${opensCount === 1 ? "" : "s"}${curBm.lastOpened ? ` · last ${this._formatBookmarkDate(curBm.lastOpened, { compact: true })}` : ""}`
        );
      }
      addDetailRow("Priority", curPrio ? "" : "None", curPrio);
      addDetailRow("Source", curBm.url);

      // 9. Serene Single-Primary Footer (calm tonal Open Link — zero orange slab)
      const foot = sheet.createDiv({ cls: "at-bm-peek-foot" });
      const openBtn = foot.createEl("button", { cls: "at-action-btn at-bm-foot-primary is-calm-primary", attr: { type: "button" } });
      setAtButtonContent(openBtn, "external-link", "Open Link", { iconPos: "right", size: 12.5 });
      openBtn.addEventListener("click", () => {
        this.openBookmarkLink(curBm);
        if (dlg.isConnected) renderPeek();
      });

      const footUtils = foot.createDiv({ cls: "at-bm-foot-utils" });
      const webViewBtn = footUtils.createEl("button", {
        cls: "at-mini-btn ghost",
        attr: { type: "button", title: "Open in Web Viewer", "data-action": "webviewer" },
      });
      setAtButtonContent(webViewBtn, "panel-left", "Web Viewer", { size: 12 });
      webViewBtn.addEventListener("click", () => {
        closePeek();
        this.openBookmarkInWebViewer(curBm);
      });

      const taskBtn = footUtils.createEl("button", {
        cls: "at-mini-btn ghost",
        attr: { type: "button", title: "Create task from bookmark" },
      });
      setAtButtonContent(taskBtn, "task", "Task", { size: 12 });
      taskBtn.addEventListener("click", async () => {
        await this.plugin.createTaskFromQuote(`Check out [${curBm.title}](${curBm.url})`, curBm.category || "Bookmarks");
      });

      if (hasVaultNote) {
        const noteBtn = footUtils.createEl("button", {
          cls: "at-mini-btn ghost",
          attr: { type: "button", title: "Open linked vault note" },
        });
        setAtButtonContent(noteBtn, "script", "Note", { size: 12 });
        noteBtn.addEventListener("click", () => {
          closePeek();
          this.openPath(curBm.path, true);
        });
      }

      if (opts.focusSection === "channels" || opts.focusSection === "collections") {
        opts.focusSection = "";
        setTimeout(() => {
          if (colSec.isConnected) colSec.scrollIntoView({ behavior: "smooth", block: "center" });
        }, 40);
      }
    };

    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) {
        closePeek();
        return;
      }
      const openMenu = dlg.querySelector("details.at-bm-drawer-more[open]");
      if (openMenu && !openMenu.contains(e.target)) {
        openMenu.open = false;
      }
    });
    dlg.addEventListener("close", () => closePeek());
    window.addEventListener("keydown", onPeekKey, peekAbort ? { capture: true, signal: peekAbort.signal } : true);
    renderPeek();
    try {
      dlg.showModal();
    } catch (_) {
      dlg.setAttribute("open", "open");
    }
  }

  openBookmarkFlowBuilder(existingFlow = null, allBookmarks = [], allCollections = []) {
    if (typeof this._closeActiveFlowDlg === "function") {
      try { this._closeActiveFlowDlg(); } catch (_) {}
    }
    document.querySelectorAll("dialog.at-bm-flow-drawer").forEach((d) => {
      try { d.close(); } catch (_) {}
      d.remove();
    });
    const isEdit = Boolean(existingFlow && existingFlow.id);
    const draft =
      typeof CORE.normalizeBookmarkFlow === "function"
        ? CORE.normalizeBookmarkFlow(existingFlow || { name: "" })
        : Object.assign(
            { id: "", name: "", collection: "", kind: "all", tags: [], status: "any", flaggedOnly: false, domain: "", query: "" },
            existingFlow || {}
          );
    if (!isEdit) draft.name = "";

    const dlg = document.body.createEl("dialog", {
      cls: "at-bm-peek-dialog at-bm-inspector-drawer at-bm-flow-drawer",
      attr: { closedby: "any", "aria-label": isEdit ? "Edit Bookmark Flow" : "Create Bookmark Flow" },
    });

    const flowAbort = typeof AbortController === "function" ? new AbortController() : null;
    let closed = false;
    let unregFlowCleanup = null;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        closeFlowDlg();
      }
    };
    const closeFlowDlg = () => {
      if (closed) return;
      closed = true;
      if (flowAbort) {
        try { flowAbort.abort(); } catch (_) {}
      }
      window.removeEventListener("keydown", onKey, true);
      if (typeof unregFlowCleanup === "function") {
        unregFlowCleanup();
        unregFlowCleanup = null;
      }
      if (this._closeActiveFlowDlg === closeFlowDlg) this._closeActiveFlowDlg = null;
      try {
        if (dlg.open && typeof dlg.close === "function") dlg.close();
      } catch (_) {}
      dlg.remove();
    };
    this._closeActiveFlowDlg = closeFlowDlg;
    if (typeof this._registerViewCleanup === "function") {
      unregFlowCleanup = this._registerViewCleanup(closeFlowDlg);
    }

    const sheet = dlg.createDiv({ cls: "at-bm-peek-sheet" });
    const head = sheet.createDiv({ cls: "at-bm-peek-head" });
    const headTitles = head.createDiv({ cls: "at-bm-peek-meta" });
    mountAtIcon(headTitles, "compass", { size: 14, accent: true });
    headTitles.createSpan({
      cls: "at-bm-flow-dlg-title",
      text: isEdit ? "Edit Flow" : "New Flow",
    });
    const closeB = head.createEl("button", {
      cls: "at-mini-btn ghost at-bm-peek-close",
      attr: { type: "button", "aria-label": "Close flow builder", title: "Close (Esc)" },
    });
    mountAtIcon(closeB, "close", { size: 13 });
    closeB.addEventListener("click", closeFlowDlg);

    const body = sheet.createDiv({ cls: "at-bm-peek-body at-bm-flow-form" });
    const previewPill = body.createDiv({ cls: "at-bm-flow-preview-pill" });

    const updatePreview = () => {
      const matches =
        typeof CORE.evaluateBookmarkFlow === "function"
          ? CORE.evaluateBookmarkFlow(allBookmarks, draft).length
          : 0;
      previewPill.setText(`Matches ${matches} bookmark${matches === 1 ? "" : "s"}`);
    };

    const addField = (labelText, buildEl) => {
      const sec = body.createDiv({ cls: "at-bm-peek-section" });
      sec.createDiv({ cls: "at-bm-peek-kicker", text: labelText });
      buildEl(sec);
    };

    let nameInp = null;
    addField("FLOW NAME", (sec) => {
      nameInp = sec.createEl("input", {
        cls: "at-inline-input at-bm-drawer-ch-inp",
        type: "text",
        value: draft.name,
        placeholder: "e.g. Unread Design, GitHub Tools…",
        attr: { "data-flow-field": "name", "aria-label": "Flow name" },
      });
      nameInp.addEventListener("input", () => {
        draft.name = nameInp.value;
      });
    });

    addField("COLLECTION", (sec) => {
      const sel = sec.createEl("select", {
        cls: "at-lib-sort at-bm-flow-sel",
        attr: { "data-flow-field": "collection", "aria-label": "Filter collection" },
      });
      sel.createEl("option", { value: "", text: "Any collection" });
      for (const c of allCollections) {
        const opt = sel.createEl("option", { value: c, text: c });
        if (draft.collection && draft.collection.toLowerCase() === c.toLowerCase()) opt.selected = true;
      }
      sel.addEventListener("change", () => {
        draft.collection = sel.value;
        updatePreview();
      });
    });

    addField("TYPE", (sec) => {
      const sel = sec.createEl("select", {
        cls: "at-lib-sort at-bm-flow-sel",
        attr: { "data-flow-field": "kind", "aria-label": "Filter type" },
      });
      sel.createEl("option", { value: "all", text: "Any type" });
      const kinds = CORE.BOOKMARK_KINDS || ["article", "tool", "design", "video", "code", "shopping", "reference"];
      for (const k of kinds) {
        const lbl = (CORE.BOOKMARK_KIND_LABELS && CORE.BOOKMARK_KIND_LABELS[k]) || k;
        const opt = sel.createEl("option", { value: k, text: lbl });
        if (draft.kind === k) opt.selected = true;
      }
      sel.addEventListener("change", () => {
        draft.kind = sel.value || "all";
        updatePreview();
      });
    });

    addField("READ STATUS", (sec) => {
      const sel = sec.createEl("select", {
        cls: "at-lib-sort at-bm-flow-sel",
        attr: { "data-flow-field": "status", "aria-label": "Filter read status" },
      });
      for (const [val, lbl] of [
        ["any", "Any (active)"],
        ["unread", "Unread only"],
        ["read", "Read only"],
        ["archived", "Archived only"],
      ]) {
        const opt = sel.createEl("option", { value: val, text: lbl });
        if (draft.status === val) opt.selected = true;
      }
      sel.addEventListener("change", () => {
        draft.status = sel.value || "any";
        updatePreview();
      });
    });

    const flagRow = body.createEl("label", { cls: "at-bm-flow-chk-row" });
    const flagChk = flagRow.createEl("input", {
      type: "checkbox",
      attr: { "data-flow-field": "flaggedOnly" },
    });
    flagChk.checked = Boolean(draft.flaggedOnly);
    flagRow.createSpan({ text: "Flagged bookmarks only" });
    flagChk.addEventListener("change", () => {
      draft.flaggedOnly = flagChk.checked;
      updatePreview();
    });

    addField("DOMAIN CONTAINS", (sec) => {
      const inp = sec.createEl("input", {
        cls: "at-inline-input at-bm-drawer-ch-inp",
        type: "text",
        value: draft.domain,
        placeholder: "e.g. github.com, cosmos.so",
        attr: { "data-flow-field": "domain", "aria-label": "Filter domain" },
      });
      inp.addEventListener("input", () => {
        draft.domain = inp.value.trim();
        updatePreview();
      });
    });

    addField("TAGS (ALL MUST MATCH)", (sec) => {
      const inp = sec.createEl("input", {
        cls: "at-inline-input at-bm-drawer-ch-inp",
        type: "text",
        value: (draft.tags || []).join(", "),
        placeholder: "e.g. design, typography",
        attr: { "data-flow-field": "tags", "aria-label": "Filter tags" },
      });
      inp.addEventListener("input", () => {
        draft.tags =
          typeof CORE.normalizeObsidianTags === "function"
            ? CORE.normalizeObsidianTags(inp.value, { lowercase: true })
            : inp.value.split(/[,;\s]+/).map((t) => t.replace(/^#+/, "").trim().toLowerCase()).filter(Boolean);
        updatePreview();
      });
    });

    addField("SEARCH QUERY", (sec) => {
      const inp = sec.createEl("input", {
        cls: "at-inline-input at-bm-drawer-ch-inp",
        type: "text",
        value: draft.query,
        placeholder: "Keywords in title, URL, or notes…",
        attr: { "data-flow-field": "query", "aria-label": "Filter query" },
      });
      inp.addEventListener("input", () => {
        draft.query = inp.value.trim();
        updatePreview();
      });
    });

    const foot = sheet.createDiv({ cls: "at-bm-peek-foot" });
    const saveBtn = foot.createEl("button", {
      cls: "at-action-btn accent",
      text: isEdit ? "Save Flow" : "Create Flow",
      attr: { type: "button", "data-action": "save-flow" },
    });
    const commitFlow = async () => {
      const cleanName = String(draft.name || "").trim();
      if (!cleanName) {
        new Notice("Give your Flow a short name first.");
        nameInp?.focus();
        return;
      }
      draft.name = cleanName;
      closeFlowDlg();
      await this.saveBookmarkFlow(draft);
      new Notice(`${isEdit ? "Updated" : "Created"} Flow "${cleanName}" ✓`);
    };
    saveBtn.addEventListener("click", commitFlow);

    const cancelBtn = foot.createEl("button", {
      cls: "at-action-btn",
      text: "Cancel",
      attr: { type: "button" },
    });
    cancelBtn.addEventListener("click", closeFlowDlg);

    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) closeFlowDlg();
    });
    dlg.addEventListener("close", closeFlowDlg);
    window.addEventListener("keydown", onKey, flowAbort ? { capture: true, signal: flowAbort.signal } : true);
    updatePreview();
    try {
      dlg.showModal();
    } catch (_) {
      dlg.setAttribute("open", "open");
    }
    setTimeout(() => nameInp?.focus(), 30);
  }

  renderBookmarks(shell, data) {
    if (typeof this._bmToolsCleanup === "function") this._bmToolsCleanup();
    const s = this.plugin.settings;
    const allBm = this.mergeGrimoireBookmarks(data.bookmarks);
    const activeBm = allBm.filter((b) => b.status !== "archived");
    const starredBm = allBm.filter((b) => b.starred && b.status !== "archived");
    const unreadBm = allBm.filter((b) => b.status === "unread");
    const flaggedBm = allBm.filter((b) => Boolean(b.flagged) && b.status !== "archived");
    const archivedBm = allBm.filter((b) => b.status === "archived");

    if (!this._bmLayoutInit) {
      this._bmLayoutInit = true;
      const savedLayout = String(s.bookmarkViewMode || "").toLowerCase();
      if (["masonry", "cards", "compact", "list"].includes(savedLayout)) this.bmLayout = savedLayout;
    }
    if (!this.bmSort) this.bmSort = "recent";
    if (this.bmLayout === "masonry") this.bmLayout = "cards";
    if (!["cards", "compact", "list"].includes(this.bmLayout)) this.bmLayout = "cards";
    if (!this.bmKind) this.bmKind = "all";
    if (!this.bmChannel) this.bmChannel = "all";
    if (!this.bmActiveFlowId) this.bmActiveFlowId = "";
    if (!this.bmDomainFilter) this.bmDomainFilter = "";

    const sec = shell.createDiv({ cls: "at-sec-head at-bm-head" });
    const titleWrap = sec.createDiv({ cls: "at-top-actions at-bm-title-wrap", attr: { style: "gap:10px;" } });
    titleWrap.createEl("h2", { cls: "at-sec-title", text: "Bookmarks" });
    const countMeta = titleWrap.createSpan({ cls: "at-panel-meta at-stage-count at-bm-count-pill", text: `${allBm.length} SAVED` });
    const acts = sec.createDiv({ cls: "at-top-actions at-bm-header-acts" });

    // Hidden Netscape HTML importer
    const importInp = acts.createEl("input", {
      type: "file",
      attr: { accept: ".html,.htm", style: "display:none" },
    });
    importInp.addEventListener("change", async () => {
      const fObj = importInp.files?.[0];
      if (!fObj) return;
      try {
        const html = await fObj.text();
        const parsed = CORE.parseNetscapeBookmarksHtml(html);
        if (parsed.length === 0) {
          new Notice("No valid links found in that bookmarks HTML file.");
          return;
        }
        const existingUrls = new Set(allBm.map((b) => this._normBookmarkUrlKey(b.url)));
        const fresh = parsed.filter((p) => !existingUrls.has(this._normBookmarkUrlKey(p.url)));
        if (fresh.length === 0) {
          new Notice(`All ${parsed.length} links are already in your Bookmarks.`);
          return;
        }
        const { dir: bmDir, path: bmPath } = this.resolveNativeBookmarksPath();
        if (bmDir) await this.app.vault.adapter.mkdir(bmDir).catch(() => {});
        let bmFile = this.app.vault.getAbstractFileByPath(bmPath);
        this.plugin.recordSelfWrite(bmPath);
        const linesToAdd = fresh.map((item) =>
          typeof CORE.formatSingleNativeBookmarkEntry === "function"
            ? CORE.formatSingleNativeBookmarkEntry({
                title: item.title,
                url: item.url,
                category: item.category,
                tags: item.tags || [],
              })
            : CORE.buildBookmarkMarkdownLine({
                title: item.title,
                url: item.url,
                category: item.category,
                tags: (item.tags || []).join(" "),
              })
        );
        if (!bmFile) {
          const md =
            typeof CORE.formatNativeBookmarksMarkdown === "function"
              ? CORE.formatNativeBookmarksMarkdown(fresh)
              : `# Atelier Bookmarks\n\n${linesToAdd.join("\n")}\n`;
          bmFile = await this.app.vault.create(bmPath, md);
        } else {
          await this.app.vault.process(bmFile, (raw) => {
            const sep = raw.endsWith("\n") || !raw ? "" : "\n";
            return `${raw}${sep}${linesToAdd.join("\n")}\n`;
          });
        }
        await this.plugin.dispatchMutation({ paths: [bmPath], originView: this, force: true });
        new Notice(`Imported ${fresh.length} bookmark${fresh.length === 1 ? "" : "s"} from HTML ✓`);
      } catch (e) {
        new Notice(`Import failed: ${e.message}`);
      } finally {
        importInp.value = "";
      }
    });

    // Canonical Order (100% mirror of Books): [Search] -> [Cycling Layout Icon] -> [Display ▾ (Sort · Density · Card Fields — zero duplicated Layout!)] -> [Save Bookmark] -> [⋯ Tools]
    const bmSearchWrap = acts.createDiv({ cls: "at-lib-search-wrap at-bm-search-group" });
    const bmQInp = bmSearchWrap.createEl("input", {
      cls: "at-lib-search at-bm-search",
      type: "text",
      placeholder: "Search bookmarks…",
      attr: { "aria-label": "Search bookmarks" },
    });
    bmQInp.value = this.bmQuery || "";
    if ((this.bmQuery || "").trim().length > 0) {
      const clrBmQ = bmSearchWrap.createEl("button", {
        cls: "at-lib-search-clear",
        attr: { type: "button", "aria-label": "Clear search", title: "Clear search" },
      });
      mountAtIcon(clrBmQ, "close", { size: 11 });
      clrBmQ.addEventListener("click", () => {
        this.bmQuery = "";
        this.render({ preserveScroll: true });
      });
    }
    let bmSearchTimer = null;
    if (typeof this._registerCleanup === "function") {
      this._registerCleanup(() => {
        if (bmSearchTimer) {
          clearTimeout(bmSearchTimer);
          bmSearchTimer = null;
        }
      });
    }
    bmQInp.addEventListener("input", () => {
      this.bmQuery = bmQInp.value;
      const selStart = bmQInp.selectionStart ?? bmQInp.value.length;
      const selEnd = bmQInp.selectionEnd ?? selStart;
      if (bmSearchTimer) clearTimeout(bmSearchTimer);
      bmSearchTimer = setTimeout(async () => {
        bmSearchTimer = null;
        if (this.activeTab !== "bookmarks" || !this.contentEl?.isConnected) return;
        await this.render({ preserveScroll: true });
        if (this.activeTab !== "bookmarks") return;
        const fresh = this.contentEl.querySelector(".at-bm-search, .at-lib-search");
        if (fresh) {
          fresh.focus();
          const posS = Math.min(selStart, fresh.value.length);
          const posE = Math.min(selEnd, fresh.value.length);
          fresh.setSelectionRange(posS, posE);
        }
      }, 160);
    });

    this._dgLayoutSwitch(
      acts,
      [
        { id: "cards", label: "Masonry", icon: "layout-cards" },
        { id: "compact", label: "Compact", icon: "layout-grid" },
        { id: "list", label: "List", icon: "layout-list" },
      ],
      this.bmLayout,
      async (lid) => {
        this.bmLayout = lid;
        s.bookmarkViewMode = lid === "cards" ? "masonry" : lid;
        this.plugin.playSound?.("morph");
        await this.plugin.saveSettings();
        await this.render({ preserveScroll: true });
        this.contentEl?.querySelector(".at-bm-layout-switch")?.focus({ preventScroll: true });
      },
      {
        cls: "at-bm-layout-switch",
        dataAttr: "data-bm-layout",
        ariaLabel: "Bookmark layout",
        morphKey: "bookmarks",
      }
    );

    // Display ▾ — Sort · Density · Card fields (Layout lives solely in the 3-icon bar switcher)
    const bmFields = Object.assign(
      { cover: true, excerpt: true, tags: true },
      s.bookmarkCardFields && typeof s.bookmarkCardFields === "object" ? s.bookmarkCardFields : {}
    );
    const bmDensity = s.bookmarkDensity === "compact" ? "compact" : "cozy";
    this._mountAtPopover(acts, {
      key: "bm-display",
      label: "Display",
      icon: "sliders",
      ariaLabel: "Bookmark display",
      wrapCls: "at-bm-display-wrap",
      btnCls: "at-bm-display-btn",
      menuCls: "at-bm-display-menu",
      accent: (this.bmSort && this.bmSort !== "recent") || bmDensity === "compact" || !bmFields.cover || !bmFields.excerpt || !bmFields.tags,
      btnAttr: { "data-bm-layout": this.bmLayout, "data-bm-density": bmDensity, "data-bm-sort": this.bmSort || "recent" },
      build: (menu, close, keepOpen) => {
        const sortSec = menu.createDiv({ cls: "at-display-sec at-dg-sec" });
        sortSec.createDiv({ cls: "at-display-sec-lbl", text: "SORT" });
        const bmSortSel = sortSec.createEl("select", {
          cls: "at-lib-sort at-bm-sort-sel at-dg-select",
          attr: { "aria-label": "Sort bookmarks", "data-bm-sort": this.bmSort || "recent" },
        });
        for (const [sv, sl] of [
          ["recent", "Recent"],
          ["starred", "Starred"],
          ["opened", "Most Opened"],
          ["alpha", "A–Z"],
          ["domain", "Domain"],
        ]) {
          const opt = bmSortSel.createEl("option", { value: sv, text: sl });
          if ((this.bmSort || "recent") === sv) opt.selected = true;
        }
        bmSortSel.addEventListener("change", () => {
          keepOpen();
          this.bmSort = bmSortSel.value || "recent";
          this.plugin.playSound?.("morph");
          this.render({ preserveScroll: true });
        });
        this._dgSegRow(
          menu,
          "DENSITY",
          [
            { id: "cozy", label: "Cozy" },
            { id: "compact", label: "Compact" },
          ],
          bmDensity,
          async (did) => {
            keepOpen();
            s.bookmarkDensity = did;
            this.plugin.playSound?.("morph");
            await this.plugin.saveSettings();
            this.render({ preserveScroll: true });
          },
          { dataAttr: "data-bm-density" }
        );
        const fSec = menu.createDiv({ cls: "at-display-sec at-dg-sec" });
        fSec.createDiv({ cls: "at-display-sec-lbl", text: "CARD FIELDS" });
        const fRow = fSec.createDiv({ cls: "at-dg-chip-row" });
        for (const [fid, flbl] of [
          ["cover", "Cover"],
          ["excerpt", "Excerpt"],
          ["tags", "Tags"],
        ]) {
          const on = bmFields[fid] !== false;
          const chip = fRow.createEl("button", {
            cls: `at-dg-chip${on ? " is-on" : ""}`,
            text: flbl,
            attr: { type: "button", role: "switch", "aria-checked": String(on), "data-bm-field": fid },
          });
          chip.addEventListener("click", async (e) => {
            e.stopPropagation();
            keepOpen();
            s.bookmarkCardFields = Object.assign({}, bmFields, { [fid]: !on });
            this.plugin.playSound?.("morph");
            await this.plugin.saveSettings();
            this.render({ preserveScroll: true });
          });
        }
      },
    });

    // Quiet ⋯ overflow LAST — Quick-Save Mode (Instant/Preview) + Everyday tools + Progressive Disclosure ("Save from Browser ▸" & "Export & Backup ▸")
    this._mountAtPopover(acts, {
      key: "bm-tools",
      icon: "more",
      ariaLabel: "Bookmark tools",
      wrapCls: "at-bm-tools-wrap",
      btnCls: "at-bm-tools-btn",
      menuCls: "at-bm-tools-menu",
      build: (menu, close, keepOpen) => {
        const addToolItem = (parent, icon, label, onClick, opts = {}) =>
          this._dgMenuItem(
            parent,
            icon,
            label,
            () => {
              close();
              onClick();
            },
            Object.assign({ cls: "at-bm-tools-item" }, opts)
          );

        const curQsMode = s.bookmarkQuickSaveMode === "preview" ? "preview" : "instant";
        this._dgSegRow(
          menu,
          "QUICK-SAVE",
          [
            { id: "instant", label: "Instant" },
            { id: "preview", label: "Preview" },
          ],
          curQsMode,
          async (mid) => {
            keepOpen();
            s.bookmarkQuickSaveMode = mid === "preview" ? "preview" : "instant";
            this.plugin.playSound?.("morph");
            await this.plugin.saveSettings();
            this.render({ preserveScroll: true });
          },
          { dataAttr: "data-bm-quicksave-mode" }
        );
        const autoFetchOn = s.bookmarkAutoFetchMetadata !== false;
        const afBtn = this._dgMenuItem(
          menu,
          "image",
          "Auto-fetch covers",
          async () => {
            keepOpen();
            s.bookmarkAutoFetchMetadata = !autoFetchOn;
            this.plugin.playSound?.("morph");
            await this.plugin.saveSettings();
            this.render({ preserveScroll: true });
          },
          {
            cls: "at-bm-tools-item at-bm-autofetch-toggle",
            attr: { "data-action": "toggle-bm-autofetch", "aria-pressed": String(autoFetchOn) },
          }
        );
        afBtn.createSpan({ cls: `at-bm-toggle-pill${autoFetchOn ? " is-on" : ""}`, text: autoFetchOn ? "On" : "Off" });

        menu.createDiv({ cls: "at-display-divider" });

        const profileEnabled =
          typeof CORE.isSpaceEnabled === "function" ? CORE.isSpaceEnabled(s, "profile") : true;
        if (profileEnabled) {
          addToolItem(
            menu,
            "activity",
            "Insights",
            () => {
              this.bmActiveFlowId = "";
              this.bmDomainFilter = "";
              if (typeof this.navigateToTab === "function") {
                this.navigateToTab("profile", {
                  preserveScroll: false,
                  beforeRender: () => {
                    this.profileSection = "bookmarks";
                  },
                });
              } else if (typeof this.openProfileDashboard === "function") {
                this.openProfileDashboard("bookmarks");
              } else {
                this.activeTab = "profile";
                this.profileSection = "bookmarks";
                this.render({ preserveScroll: false });
              }
            },
            { cls: "at-bm-tools-item at-bm-profile-btn", attr: { "data-action": "open-bookmarks-profile" } }
          );
        }
        if (activeBm.length > 0) {
          const coverPlan =
            typeof CORE.planMissingBookmarkCoverQueue === "function"
              ? CORE.planMissingBookmarkCoverQueue(activeBm, this._getBookmarkCoverMissCache())
              : { queue: [], totalMissing: 0, isRetryPass: false };
          const fetchLbl = this._bmFetchingCovers
            ? "Stop Cover Fetch"
            : coverPlan.isRetryPass && coverPlan.totalMissing > 0
              ? "Retry Missing Covers"
              : "Fetch Missing Covers";
          const fetchMeta = this._bmFetchingCovers && this._bmFetchProgress
            ? `${this._bmFetchProgress.done}/${this._bmFetchProgress.total}`
            : coverPlan.totalMissing > 0
              ? String(coverPlan.isRetryPass ? coverPlan.totalMissing : coverPlan.queue.length)
              : "";
          addToolItem(menu, "image", fetchLbl, () => this.fetchMissingBookmarkCovers(activeBm), {
            meta: fetchMeta,
            attr: { "data-action": "fetch-missing-covers" },
          });
          const remoteUncachedCount = activeBm.filter((b) => {
            if (!b || b.status === "archived") return false;
            const img = String(b.image || b.imageUrl || "").trim();
            return /^https?:\/\//i.test(img) && !/^https?:\/\/(?:localhost|127\.0\.0\.1)(?:[:/]|$)/i.test(img);
          }).length;
          if (this._bmCachingCovers || remoteUncachedCount > 0) {
            addToolItem(
              menu,
              "arrow-down",
              this._bmCachingCovers ? "Stop Saving Covers" : "Save Covers Offline",
              () => this.cacheRemoteBookmarkCoversLocally(activeBm),
              {
                meta: this._bmCachingCovers && this._bmCacheProgress
                  ? `${this._bmCacheProgress.done}/${this._bmCacheProgress.total}`
                  : String(remoteUncachedCount),
                attr: { "data-action": "cache-covers-locally" },
              }
            );
          }
        }
        addToolItem(menu, "upload", "Import Browser HTML…", () => importInp.click(), {
          attr: { "data-action": "import-browser-html" },
        });

        menu.createDiv({ cls: "at-display-divider" });

        const revealAllImmediately = s.progressiveDiscovery === false;
        const autoExpandGroup = this._bmAutoExpandToolsGroup || "";
        this._bmAutoExpandToolsGroup = "";
        const dateSlug =
          typeof window !== "undefined" && typeof window.moment === "function"
            ? window.moment().format("YYYY-MM-DD")
            : new Date().toISOString().slice(0, 10);

        // Collapsible Disclosure Group 1: Save from Browser ▸
        const clipGroup = menu.createEl("details", {
          cls: "at-bm-tools-group",
          attr: { "data-bm-tools-group": "browser-clipper" },
        });
        if (revealAllImmediately || autoExpandGroup === "browser-clipper") clipGroup.open = true;
        clipGroup.addEventListener("toggle", () => {
          if (clipGroup.open) this._markBookmarkDiscovery("bookmarks-clipper");
        });
        const clipSum = clipGroup.createEl("summary", {
          cls: "at-bm-tools-group-sum",
          attr: { "data-action": "toggle-browser-clipper-group" },
        });
        const clipLeft = clipSum.createSpan({ cls: "at-bm-tools-group-left" });
        mountAtIcon(clipLeft, "external-link", { size: 13 });
        clipLeft.createSpan({ text: "Save from Browser" });
        clipSum.createSpan({ cls: "at-bm-tools-group-caret", text: "▸", attr: { "aria-hidden": "true" } });

        const clipBody = clipGroup.createDiv({ cls: "at-bm-tools-group-body" });
        addToolItem(
          clipBody,
          "bookmark-plus",
          "Instant Bookmarklet…",
          () => this.openSaveFromBrowserModal({ section: "bookmarklet" }),
          { attr: { "data-action": "open-bookmarklet-modal" } }
        );
        addToolItem(
          clipBody,
          "globe",
          "Browser Extension (MV3)…",
          () => this.openSaveFromBrowserModal({ section: "extension" }),
          { attr: { "data-action": "open-extension-modal" } }
        );
        addToolItem(
          clipBody,
          "copy",
          "Copy Bookmarklet Code",
          async () => {
            this._markBookmarkDiscovery("bookmarks-clipper");
            const vName = typeof this.app?.vault?.getName === "function" ? this.app.vault.getName() : "";
            const href =
              typeof CORE.buildAtelierBookmarkletHref === "function"
                ? CORE.buildAtelierBookmarkletHref(vName, { auto: true })
                : "";
            if (!href) return;
            try {
              await navigator.clipboard.writeText(href);
              new Notice("Bookmarklet code copied ✓");
            } catch (_) {}
          },
          { attr: { "data-action": "copy-bookmarklet-quick" } }
        );

        // Collapsible Disclosure Group 2: Export & Backup ▸
        const expGroup = menu.createEl("details", {
          cls: "at-bm-tools-group",
          attr: { "data-bm-tools-group": "exports" },
        });
        if (revealAllImmediately || autoExpandGroup === "exports") expGroup.open = true;
        expGroup.addEventListener("toggle", () => {
          if (expGroup.open) this._markBookmarkDiscovery("bookmarks-exports");
        });
        const expSum = expGroup.createEl("summary", {
          cls: "at-bm-tools-group-sum",
          attr: { "data-action": "toggle-exports-group" },
        });
        const expLeft = expSum.createSpan({ cls: "at-bm-tools-group-left" });
        mountAtIcon(expLeft, "download", { size: 13 });
        expLeft.createSpan({ text: "Export & Backup" });
        expSum.createSpan({ cls: "at-bm-tools-group-caret", text: "▸", attr: { "aria-hidden": "true" } });

        const expBody = expGroup.createDiv({ cls: "at-bm-tools-group-body" });
        addToolItem(
          expBody,
          "script",
          "Clean Markdown (.md)",
          () => {
            this._markBookmarkDiscovery("bookmarks-exports");
            if (allBm.length === 0) {
              new Notice("No bookmarks to export yet.");
              return;
            }
            const md =
              typeof CORE.exportBookmarksCleanMarkdown === "function"
                ? CORE.exportBookmarksCleanMarkdown(allBm, { today: dateSlug })
                : CORE.formatNativeBookmarksMarkdown(allBm);
            this._downloadBookmarkExportFile(md, `atelier-bookmarks-${dateSlug}.md`, "text/markdown;charset=utf-8");
            new Notice(`Exported ${allBm.length} bookmarks as Clean Markdown ✓`);
          },
          { attr: { "data-action": "export-bookmarks-clean-md" } }
        );
        addToolItem(
          expBody,
          "code-md",
          "JSON Backup (.json)",
          () => {
            this._markBookmarkDiscovery("bookmarks-exports");
            if (allBm.length === 0) {
              new Notice("No bookmarks to export yet.");
              return;
            }
            const json =
              typeof CORE.exportBookmarksJson === "function"
                ? CORE.exportBookmarksJson(allBm)
                : JSON.stringify(allBm, null, 2);
            this._downloadBookmarkExportFile(json, `atelier-bookmarks-${dateSlug}.json`, "application/json;charset=utf-8");
            new Notice(`Exported ${allBm.length} bookmarks as JSON ✓`);
          },
          { attr: { "data-action": "export-bookmarks-json" } }
        );
        addToolItem(
          expBody,
          "layout-list",
          "Spreadsheet (.csv)",
          () => {
            this._markBookmarkDiscovery("bookmarks-exports");
            if (allBm.length === 0) {
              new Notice("No bookmarks to export yet.");
              return;
            }
            const csv = typeof CORE.exportBookmarksCsv === "function" ? CORE.exportBookmarksCsv(allBm) : "";
            this._downloadBookmarkExportFile(csv, `atelier-bookmarks-${dateSlug}.csv`, "text/csv;charset=utf-8");
            new Notice(`Exported ${allBm.length} bookmarks as CSV ✓`);
          },
          { attr: { "data-action": "export-bookmarks-csv" } }
        );
        addToolItem(
          expBody,
          "card-export",
          "Browser HTML (.html)",
          () => {
            this._markBookmarkDiscovery("bookmarks-exports");
            if (allBm.length === 0) {
              new Notice("No bookmarks to export yet.");
              return;
            }
            const html = CORE.exportBookmarksNetscapeHtml(allBm);
            this._downloadBookmarkExportFile(html, `atelier-bookmarks-${dateSlug}.html`, "text/html;charset=utf-8");
            new Notice(`Exported ${allBm.length} bookmarks as HTML ✓`);
          },
          { attr: { "data-action": "export-bookmarks-html" } }
        );
        if (allBm.length > 0) {
          addToolItem(
            expBody,
            "archive",
            "Sync Vault Archive (.md)",
            async () => {
              this._markBookmarkDiscovery("bookmarks-exports");
              const { dir, path: nativePath } = this.resolveNativeBookmarksPath();
              if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
              const md =
                typeof CORE.formatNativeBookmarksMarkdown === "function"
                  ? CORE.formatNativeBookmarksMarkdown(allBm)
                  : allBm.map((b) => CORE.buildBookmarkMarkdownLine(b)).join("\n") + "\n";
              this.plugin.recordSelfWrite(nativePath);
              const existing = this.app.vault.getAbstractFileByPath(nativePath);
              if (existing) await this.app.vault.modify(existing, md);
              else await this.app.vault.create(nativePath, md);
              await this.plugin.dispatchMutation({ paths: [nativePath], originView: this, force: true });
              new Notice(`Saved ${allBm.length} bookmarks to ${nativePath} ✓`);
            },
            { attr: { "data-action": "save-markdown-archive" } }
          );
        }

        menu.createDiv({ cls: "at-display-divider" });
        addToolItem(
          menu,
          "compass",
          "Show Setup Preview",
          async () => {
            CORE.resetSpaceGuidedSetupFor?.(s, "bookmarks");
            this._forceSpaceGuide = "bookmarks";
            await this.plugin.saveSettings();
            await this.render({ preserveScroll: false });
            new Notice("Bookmarks setup preview restored ✓");
          },
          { attr: { "data-action": "reset-bookmarks-preview" } }
        );
      },
    });

    // Unified Collections Map (merges bookmarkCollections + bookmarkChannels + non-General bookmark categories)
    const colMap = this.getBookmarkCollectionsMap();
    const colCounts = new Map();
    const colColors = new Map();
    for (const colName of Object.keys(colMap)) {
      if (!colName || colName.startsWith("__") || /^general$/i.test(colName)) continue;
      colCounts.set(colName, 0);
      colColors.set(colName, this.getBookmarkCollectionColor(colName));
    }
    for (const bm of activeBm) {
      const bmCols = new Set();
      for (const c of Array.isArray(bm.collections) ? bm.collections : Array.isArray(bm.channels) ? bm.channels : []) {
        if (c && !/^general$/i.test(c)) bmCols.add(c);
      }
      if (bm.category && !/^general$/i.test(bm.category)) bmCols.add(bm.category);
      for (const c of bmCols) {
        const key = Array.from(colCounts.keys()).find((k) => k.toLowerCase() === c.toLowerCase()) || c;
        colCounts.set(key, (colCounts.get(key) || 0) + 1);
        if (!colColors.has(key)) colColors.set(key, bm.categoryColor || this.getBookmarkCollectionColor(key));
      }
    }
    const explicitColSet = new Set(
      Object.keys(colMap)
        .filter((k) => k && !k.startsWith("__") && !/^general$/i.test(k))
        .map((k) => k.toLowerCase())
    );
    const activeColLow = String(
      this.bmChannel && this.bmChannel !== "all"
        ? this.bmChannel
        : this.bmCategory && this.bmCategory !== "all"
          ? this.bmCategory
          : ""
    ).toLowerCase();
    const sortedCollections = Array.from(colCounts.entries()).sort((a, b) => {
      const aLow = a[0].toLowerCase();
      const bLow = b[0].toLowerCase();
      const aAct = activeColLow && aLow === activeColLow ? 1 : 0;
      const bAct = activeColLow && bLow === activeColLow ? 1 : 0;
      if (aAct !== bAct) return bAct - aAct;
      const aExp = explicitColSet.has(aLow) ? 1 : 0;
      const bExp = explicitColSet.has(bLow) ? 1 : 0;
      if (aExp !== bExp) return bExp - aExp;
      return b[1] - a[1] || a[0].localeCompare(b[0]);
    });
    const allCollectionNames = sortedCollections.map(([c]) => c);

    // Saved Flows (if an external deep-link e.g. Profile set a view/collection/domain/kind/tag, yield to it)
    const savedFlows = this.getBookmarkFlows();
    const externalBmFilterActive =
      this.bmView !== "all" ||
      this.bmChannel !== "all" ||
      this.bmCategory !== "all" ||
      this.bmKind !== "all" ||
      this.bmTagFilter !== "all" ||
      Boolean((this.bmDomainFilter || "").trim());
    if (this.bmActiveFlowId && externalBmFilterActive) this.bmActiveFlowId = "";
    const activeFlow = this.bmActiveFlowId ? savedFlows.find((f) => f.id === this.bmActiveFlowId) || null : null;
    if (this.bmActiveFlowId && !activeFlow) this.bmActiveFlowId = "";

    // 2-Pane Quiet Workspace (Calm Structured Sidebar + Streamlined 1-Row Visual Stage)
    const layout = shell.createDiv({ cls: "at-bm-layout" });
    const sideOuter = layout.createEl("aside", { cls: "at-bm-sidebar at-sidebar-shell" });
    const { track: side } = createAtelierRail(sideOuter, {
      axis: "auto",
      size: "sidebar",
      shellCls: "at-sidebar-rail-shell",
      trackCls: "at-sidebar-track",
    });
    const bindDropTarget = (el, onDropBookmark) => {
      if (!onDropBookmark) return;
      el.addEventListener("dragover", (e) => {
        if (!this._draggedBookmark) return;
        e.preventDefault();
        el.addClass("is-drop");
      });
      el.addEventListener("dragleave", () => el.removeClass("is-drop"));
      el.addEventListener("drop", async (e) => {
        e.preventDefault();
        el.removeClass("is-drop");
        const dropped = this._draggedBookmark;
        this._draggedBookmark = null;
        if (dropped) await onDropBookmark(dropped);
      });
    };

    const addSideBtn = (parentEl, label, count, active, onClick, onDropBookmark = null, opts = {}) => {
      const btn = parentEl.createEl("button", {
        cls: `at-shelf-nav${active ? " active" : ""}`,
        attr: Object.assign({ type: "button", title: label }, opts.attrs || {}),
      });
      const lbl = btn.createSpan({ cls: "at-shelf-nav-label" });
      if (opts.dotColor) {
        const dot = lbl.createSpan({ cls: "at-bm-side-dot" });
        dot.style.background = opts.dotColor;
      } else if (opts.iconName) {
        mountAtIcon(lbl, opts.iconName, {
          size: 12.5,
          filled: opts.iconName === "star-filled",
          accent: active || opts.iconName === "star-filled",
        });
      }
      lbl.createSpan({ cls: "at-shelf-nav-text", text: label });
      btn.createSpan({ cls: "at-shelf-nav-count", text: String(count) });
      btn.addEventListener("click", onClick);
      bindDropTarget(btn, onDropBookmark);
      return btn;
    };

    const eyeIco = typeof AT_ICONS !== "undefined" && AT_ICONS.eye ? "eye" : "compass";
    const flagIco = "flag";

    // SIDEBAR SECTION 1: VIEWS (All, Starred, Unread, Flagged, Archived)
    side.createDiv({ cls: "at-shelf-section-hdr", text: "VIEWS" });
    const viewDefs = [
      ["all", "All", activeBm.length, { status: "active" }, "bookmark"],
      ["starred", "Starred", starredBm.length, { starred: true }, "star-filled"],
      ["unread", "Unread", unreadBm.length, { status: "unread" }, eyeIco],
      ["flagged", "Flagged", flaggedBm.length, { flagged: true }, flagIco],
      ["archived", "Archived", archivedBm.length, { status: "archived" }, "archive"],
    ];
    for (const [vid, vlbl, vcnt, dropPatch, vIco] of viewDefs) {
      addSideBtn(
        side,
        vlbl,
        vcnt,
        !activeFlow && this.bmView === vid && this.bmCategory === "all" && this.bmChannel === "all",
        () => {
          this.bmActiveFlowId = "";
          this.bmView = vid;
          this.bmCategory = "all";
          this.bmChannel = "all";
          this.render({ preserveScroll: false });
        },
        dropPatch
          ? async (bm) => {
              await this.mutateBookmarkItem(bm, dropPatch);
              new Notice(`Updated "${bm.title.slice(0, 28)}" → ${vlbl}`);
            }
          : null,
        { iconName: vIco, attrs: { "data-bm-view": vid } }
      );
    }

    // SIDEBAR SECTION 2: COLLECTIONS (with inline + creator & ⋯ Rename / Recolor / Delete popover!)
    const colHdr = side.createDiv({ cls: "at-shelf-section-hdr at-bm-side-hdr-row" });
    colHdr.createSpan({ text: "COLLECTIONS" });
    const sideAddCol = colHdr.createEl("button", {
      cls: "at-bm-side-add-btn",
      attr: { type: "button", "data-action": "new-collection", title: "New Collection", "aria-label": "New bookmark collection" },
    });
    mountAtIcon(sideAddCol, "folder-plus", { size: 12 });
    sideAddCol.addEventListener("click", () => {
      this._bmAddingChannel = !this._bmAddingChannel;
      this.render({ preserveScroll: true });
      if (this._bmAddingChannel) {
        setTimeout(() => this.contentEl?.querySelector?.(".at-bm-col-new-inp")?.focus(), 25);
      }
    });

    if (this._bmAddingChannel) {
      const addColWrap = side.createDiv({ cls: "at-bm-side-inline-create" });
      const newColInp = addColWrap.createEl("input", {
        cls: "at-inline-input at-bm-col-new-inp",
        type: "text",
        value: this._bmNewColDraft || "",
        placeholder: "Collection name…",
        attr: { "aria-label": "New collection name" },
      });
      newColInp.addEventListener("input", () => {
        this._bmNewColDraft = newColInp.value;
      });
      const newColOk = addColWrap.createEl("button", {
        cls: "at-mini-btn active",
        text: "Add",
        attr: { type: "button", "data-action": "confirm-new-collection" },
      });
      const commitNewCol = async () => {
        const name = (newColInp.value || this._bmNewColDraft || "").trim();
        this._bmAddingChannel = false;
        this._bmNewColDraft = "";
        if (!name) {
          this.render({ preserveScroll: true });
          return;
        }
        const created = await this.ensureBookmarkCollection(name);
        if (created) {
          this.bmActiveFlowId = "";
          this.bmChannel = created;
          this.bmCategory = "all";
          this.bmView = "all";
          new Notice(`Created collection "${created}" ✓`);
        }
        this.render({ preserveScroll: true });
      };
      newColOk.addEventListener("click", commitNewCol);
      newColInp.addEventListener("keydown", (e) => {
        e.stopPropagation();
        if (e.key === "Enter") {
          e.preventDefault();
          commitNewCol();
        } else if (e.key === "Escape") {
          e.preventDefault();
          this._bmAddingChannel = false;
          this._bmNewColDraft = "";
          this.render({ preserveScroll: true });
        }
      });
    }

    if (sortedCollections.length === 0 && !this._bmAddingChannel) {
      side.createDiv({ cls: "at-bm-side-empty-hint", text: "Group links into named collections" });
    }

    const colSwatches = CORE.BOOKMARK_COLLECTION_SWATCHES || [
      { id: "copper", label: "Copper", color: "#d9844e" },
      { id: "sage", label: "Sage", color: "#6fa884" },
      { id: "slate", label: "Slate", color: "#7b98c4" },
      { id: "terracotta", label: "Terracotta", color: "#d67a69" },
      { id: "ochre", label: "Ochre", color: "#cfa45b" },
      { id: "rose", label: "Rose", color: "#c47d92" },
    ];

    for (const [colName, cnt] of sortedCollections) {
      const isColActive =
        !activeFlow &&
        ((this.bmChannel !== "all" && this.bmChannel.toLowerCase() === colName.toLowerCase()) ||
          (this.bmCategory !== "all" && this.bmCategory.toLowerCase() === colName.toLowerCase()));
      const colColor = colColors.get(colName) || this.getBookmarkCollectionColor(colName);
      const isMenuOpen = this._bmOpenColMenu && this._bmOpenColMenu.toLowerCase() === colName.toLowerCase();

      const row = side.createDiv({
        cls: `at-bm-col-row${isMenuOpen ? " is-menu-open" : ""}`,
        attr: { "data-bm-collection-row": colName },
      });
      const rowMain = row.createDiv({ cls: "at-bm-col-row-main" });
      addSideBtn(
        rowMain,
        colName,
        cnt,
        isColActive,
        () => {
          this.bmActiveFlowId = "";
          this.bmView = "all";
          this.bmCategory = "all";
          this.bmChannel = isColActive ? "all" : colName;
          this.render({ preserveScroll: false });
        },
        async (bm) => {
          await this.toggleBookmarkCollectionConnection(bm, colName, true);
          new Notice(`Added "${bm.title.slice(0, 28)}" → ${colName}`);
        },
        { dotColor: colColor, attrs: { "data-bm-collection": colName } }
      );
      const moreBtn = rowMain.createEl("button", {
        cls: `at-bm-col-more-btn${isMenuOpen ? " is-open" : ""}`,
        attr: {
          type: "button",
          "data-col-menu": colName,
          "aria-label": `Manage collection ${colName}`,
          "aria-expanded": String(Boolean(isMenuOpen)),
          title: "Rename, recolor, or delete collection",
        },
      });
      mountAtIcon(moreBtn, "more", { size: 12 });
      moreBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this._bmOpenFlowMenu = "";
        this._bmOpenColMenu = isMenuOpen ? "" : colName;
        this._bmConfirmDelCol = "";
        this.render({ preserveScroll: true });
      });

      if (isMenuOpen) {
        const pop = row.createDiv({
          cls: "at-bm-col-popover",
          attr: { "data-col-popover": colName },
        });
        const renRow = pop.createDiv({ cls: "at-bm-col-pop-ren" });
        const renInp = renRow.createEl("input", {
          cls: "at-inline-input at-bm-col-rename-inp",
          type: "text",
          value: colName,
          attr: { "data-field": "col-rename", "aria-label": `Rename ${colName}` },
        });
        const renBtn = renRow.createEl("button", {
          cls: "at-mini-btn active",
          text: "Save",
          attr: { type: "button", "data-action": "confirm-col-rename" },
        });
        const doRename = async () => {
          const nextName = renInp.value.trim();
          if (!nextName || nextName === colName) {
            this._bmOpenColMenu = "";
            this.render({ preserveScroll: true });
            return;
          }
          await this.renameBookmarkCollection(colName, nextName, allBm);
        };
        renBtn.addEventListener("click", doRename);
        renInp.addEventListener("keydown", (e) => {
          e.stopPropagation();
          if (e.key === "Enter") {
            e.preventDefault();
            doRename();
          } else if (e.key === "Escape") {
            e.preventDefault();
            this._bmOpenColMenu = "";
            this.render({ preserveScroll: true });
          }
        });

        const swRow = pop.createDiv({ cls: "at-bm-col-swatches" });
        for (const sw of colSwatches) {
          const isCur = colColor.toLowerCase() === sw.color.toLowerCase();
          const swB = swRow.createEl("button", {
            cls: `at-bm-col-swatch${isCur ? " is-active" : ""}`,
            attr: {
              type: "button",
              "data-col-color": sw.color,
              title: sw.label,
              "aria-label": `Recolor ${colName} ${sw.label}`,
            },
          });
          swB.style.background = sw.color;
          swB.addEventListener("click", () => this.setBookmarkCollectionColor(colName, sw.color));
        }

        const isConfirming = this._bmConfirmDelCol === colName;
        const delBtn = pop.createEl("button", {
          cls: `at-mini-btn ghost at-bm-col-del-btn${isConfirming ? " is-confirming" : ""}`,
          text: isConfirming ? "Confirm Delete" : "Delete Collection",
          attr: { type: "button", "data-action": "delete-collection" },
        });
        delBtn.addEventListener("click", async () => {
          if (this._bmConfirmDelCol !== colName) {
            this._bmConfirmDelCol = colName;
            this.render({ preserveScroll: true });
            return;
          }
          this._bmConfirmDelCol = "";
          await this.deleteBookmarkCollection(colName, allBm);
        });
      }
    }

    // SIDEBAR SECTION 3: SAVED FLOWS (Saved Filter Searches)
    const flowHdr = side.createDiv({ cls: "at-shelf-section-hdr at-bm-side-hdr-row" });
    flowHdr.createSpan({ text: "FLOWS" });
    const addFlowBtn = flowHdr.createEl("button", {
      cls: "at-bm-side-add-btn",
      attr: { type: "button", "data-action": "new-flow", title: "Create a saved search Flow", "aria-label": "New bookmark Flow" },
    });
    mountAtIcon(addFlowBtn, "plus", { size: 11 });
    addFlowBtn.addEventListener("click", () => {
      this._markBookmarkDiscovery("bookmarks-flows");
      this.openBookmarkFlowBuilder(null, allBm, allCollectionNames);
    });

    if (savedFlows.length === 0) {
      side.createDiv({ cls: "at-bm-flows-empty", text: "Saved searches that filter your bookmarks" });
    } else {
      for (const fl of savedFlows) {
        const matchCnt =
          typeof CORE.evaluateBookmarkFlow === "function"
            ? CORE.evaluateBookmarkFlow(allBm, fl).length
            : 0;
        const isFlowAct = activeFlow && activeFlow.id === fl.id;
        const isFlMenuOpen = this._bmOpenFlowMenu === fl.id;

        const fRow = side.createDiv({
          cls: `at-bm-flow-row${isFlMenuOpen ? " is-menu-open" : ""}`,
          attr: { "data-bm-flow-row": fl.id },
        });
        const fMain = fRow.createDiv({ cls: "at-bm-col-row-main" });
        addSideBtn(
          fMain,
          fl.name,
          matchCnt,
          isFlowAct,
          () => {
            this.bmActiveFlowId = isFlowAct ? "" : fl.id;
            if (!isFlowAct) {
              this.bmView = "all";
              this.bmChannel = "all";
              this.bmCategory = "all";
              this.bmKind = "all";
              this.bmTagFilter = "all";
              this.bmDomainFilter = "";
            }
            this.render({ preserveScroll: false });
          },
          null,
          { iconName: "compass", attrs: { "data-bm-flow-id": fl.id } }
        );
        const fMore = fMain.createEl("button", {
          cls: `at-bm-col-more-btn at-bm-flow-more-btn${isFlMenuOpen ? " is-open" : ""}`,
          attr: {
            type: "button",
            "data-flow-menu": fl.id,
            "aria-label": `Manage flow ${fl.name}`,
            "aria-expanded": String(Boolean(isFlMenuOpen)),
            title: "Edit or delete Flow",
          },
        });
        mountAtIcon(fMore, "more", { size: 12 });
        fMore.addEventListener("click", (e) => {
          e.stopPropagation();
          this._bmOpenColMenu = "";
          this._bmOpenFlowMenu = isFlMenuOpen ? "" : fl.id;
          this._bmConfirmDelFlow = "";
          this.render({ preserveScroll: true });
        });

        if (isFlMenuOpen) {
          const fPop = fRow.createDiv({
            cls: "at-bm-col-popover at-bm-flow-popover",
            attr: { "data-flow-popover": fl.id },
          });
          const fActs = fPop.createDiv({ cls: "at-bm-flow-pop-acts" });
          const editFlBtn = fActs.createEl("button", {
            cls: "at-mini-btn ghost",
            text: "Edit Flow",
            attr: { type: "button", "data-action": "edit-flow" },
          });
          editFlBtn.addEventListener("click", () => {
            this._bmOpenFlowMenu = "";
            this.openBookmarkFlowBuilder(fl, allBm, allCollectionNames);
          });
          const isDelConf = this._bmConfirmDelFlow === fl.id;
          const delFlBtn = fActs.createEl("button", {
            cls: `at-mini-btn ghost at-bm-col-del-btn${isDelConf ? " is-confirming" : ""}`,
            text: isDelConf ? "Confirm Delete" : "Delete",
            attr: { type: "button", "data-action": "delete-flow" },
          });
          delFlBtn.addEventListener("click", async () => {
            if (this._bmConfirmDelFlow !== fl.id) {
              this._bmConfirmDelFlow = fl.id;
              this.render({ preserveScroll: true });
              return;
            }
            this._bmConfirmDelFlow = "";
            await this.deleteBookmarkFlow(fl.id);
          });
        }
      }
    }

    // SIDEBAR SECTION 4: SMART TYPES (Fabric / MyMind — ONLY populated kinds > 0)
    const kindPool = this.bmView === "archived" ? archivedBm : activeBm;
    const kindCounts = new Map();
    for (const bm of kindPool) {
      const k =
        bm.kind ||
        (typeof CORE.classifyBookmarkKind === "function" ? CORE.classifyBookmarkKind(bm.url, bm.title, bm.tags) : "article");
      kindCounts.set(k, (kindCounts.get(k) || 0) + 1);
    }
    const kindOrder = ["design", "tool", "article", "video", "code", "shopping", "reference"];
    const populatedKinds = kindOrder.filter((k) => (kindCounts.get(k) || 0) > 0);
    if (populatedKinds.length > 0) {
      const typeDet = side.createEl("details", {
        cls: "at-bm-side-group at-bm-side-types",
        attr: { open: "open" },
      });
      typeDet.createEl("summary", { cls: "at-shelf-section-hdr at-bm-side-summary", text: "TYPES" });
      const kindWrap = typeDet.createDiv({ cls: "at-bm-side-kind-list" });
      for (const k of populatedKinds) {
        const lbl = (CORE.BOOKMARK_KIND_LABELS && CORE.BOOKMARK_KIND_LABELS[k]) || (k.charAt(0).toUpperCase() + k.slice(1));
        const btn = kindWrap.createEl("button", {
          cls: `at-bm-kind-chip${this.bmKind === k ? " active" : ""}`,
          attr: { type: "button", "data-bm-kind": k },
        });
        btn.createSpan({ text: lbl });
        btn.createSpan({ cls: "at-bm-kind-cnt", text: String(kindCounts.get(k) || 0) });
        btn.addEventListener("click", () => {
          this.bmActiveFlowId = "";
          this.bmKind = this.bmKind === k ? "all" : k;
          this.render({ preserveScroll: true });
        });
      }
    }

    // SIDEBAR SECTION 5: TAGS (collapsible calm sidebar tags explorer)
    const tagCounts = new Map();
    for (const bm of allBm) {
      for (const t of bm.tags || []) tagCounts.set(t, (tagCounts.get(t) || 0) + 1);
    }
    const allSortedTags = Array.from(tagCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([t]) => t);
    if (allSortedTags.length > 0) {
      const tagDet = side.createEl("details", {
        cls: "at-bm-side-group at-bm-side-tags",
        attr: { open: "open" },
      });
      tagDet.createEl("summary", { cls: "at-shelf-section-hdr at-bm-side-summary", text: `TAGS (${allSortedTags.length})` });
      const maxCompactTags = 6;
      let visibleTags = this._bmTagsExpanded ? allSortedTags.slice(0, 24) : allSortedTags.slice(0, maxCompactTags);
      if (this.bmTagFilter !== "all" && !visibleTags.includes(this.bmTagFilter) && tagCounts.has(this.bmTagFilter)) {
        visibleTags = [...visibleTags.slice(0, Math.max(0, maxCompactTags - 1)), this.bmTagFilter];
      }
      const hiddenTagCount = Math.max(0, allSortedTags.length - visibleTags.length);
      const { track: tRow } = createAtelierRail(tagDet, {
        axis: "x",
        size: "compact",
        shellCls: "at-bm-tag-rail-shell",
        trackCls: "at-bm-side-tag-list at-bm-tag-strip",
      });
      for (const tag of visibleTags) {
        const chip = tRow.createEl("button", {
          cls: `at-bm-side-tag-pill${this.bmTagFilter === tag ? " active" : ""}`,
          text: `#${tag}`,
          attr: { type: "button", title: `Filter by #${tag}` },
        });
        chip.addEventListener("click", () => {
          this.bmActiveFlowId = "";
          this.bmTagFilter = this.bmTagFilter === tag ? "all" : tag;
          this.render({ preserveScroll: true });
        });
      }
      if (hiddenTagCount > 0 || (this._bmTagsExpanded && allSortedTags.length > maxCompactTags)) {
        const moreChip = tRow.createEl("button", {
          cls: "at-bm-side-tag-pill at-bm-tag-overflow",
          text: this._bmTagsExpanded ? "Less" : `+${hiddenTagCount}`,
          attr: {
            type: "button",
            title: this._bmTagsExpanded ? "Show fewer tags" : `Show ${hiddenTagCount} more tags`,
          },
        });
        moreChip.addEventListener("click", () => {
          this._bmTagsExpanded = !this._bmTagsExpanded;
          this.render({ preserveScroll: true });
        });
      }
    }

    // MAIN STAGE: STREAMLINED 1-ROW TOP BAR (Quick-Save URL + Search cleanly aligned!)
    const stage = layout.createDiv({ cls: "at-bm-stage" });

    const topRow = stage.createDiv({ cls: "at-bm-top-row" });

    // Left: Zero-Friction Quick-Save Bar (supports Instant auto-add OR Preview modal before adding)
    const isPreviewSaveMode = this.plugin.settings.bookmarkQuickSaveMode === "preview";
    const qsBar = topRow.createDiv({ cls: "at-bm-quicksave-bar" });
    const qsIco = qsBar.createSpan({ cls: "at-bm-quicksave-ico", attr: { "aria-hidden": "true" } });
    mountAtIcon(qsIco, "plus", { size: 13.5, accent: true });
    const activeColLabel = this.bmChannel !== "all" ? this.bmChannel : this.bmCategory !== "all" ? this.bmCategory : "";
    const qsInp = qsBar.createEl("input", {
      cls: "at-bm-quicksave-inp",
      type: "text",
      placeholder: activeColLabel
        ? `Paste URL into "${activeColLabel}" + #tags…`
        : "Paste URL + #tags",
      attr: { "aria-label": "Quick save bookmark URL and tags" },
    });
    qsInp.value = this._bmQuickSaveDraft || "";
    qsInp.addEventListener("input", () => {
      this._bmQuickSaveDraft = qsInp.value;
      syncQuickSave();
    });
    const commitQuickSave = async (preview = false) => {
      const val = qsInp.value.trim();
      if (!val || qsBtn.disabled) return;
      if (preview || this.plugin.settings.bookmarkQuickSaveMode === "preview") {
        const parsed =
          typeof CORE.parseQuickSaveInput === "function"
            ? CORE.parseQuickSaveInput(val)
            : { valid: /^https?:\/\//i.test(val), url: val, title: "", note: "", tags: [], collections: [], kind: "article" };
        if (!parsed.valid || !parsed.url) {
          new Notice("Paste a valid URL (e.g. https://cosmos.so #design @Inspiration)");
          return;
        }
        this.openBookmarkModal(null, {
          draftInput: val,
          parsedDraft: parsed,
          fromQuickSave: true,
          onSaved: () => {
            if (this._bmQuickSaveDraft?.trim() === val) this._bmQuickSaveDraft = "";
            if (qsInp.isConnected && qsInp.value.trim() === val) {
              qsInp.value = "";
              syncQuickSave();
            }
          },
        });
        return;
      }
      qsBtn.disabled = detailsBtn.disabled = true;
      try {
        const saved = await this.quickSaveBookmark(val);
        if (saved && qsInp.isConnected && qsInp.value.trim() === val) qsInp.value = "";
      } catch (error) {
        console.error("[atelier] Save bookmark", error);
        new Notice("Couldn’t save the bookmark. Check your vault and try again.");
      } finally {
        qsBtn.disabled = detailsBtn.disabled = false;
        syncQuickSave();
      }
    };
    qsInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.isComposing) {
        e.preventDefault();
        commitQuickSave();
      } else if (e.key === "Escape") {
        qsInp.blur();
      }
    });
    const qsBtn = qsBar.createEl("button", {
      cls: "at-mini-btn at-bm-quicksave-btn",
      text: isPreviewSaveMode ? "Preview" : "Save",
      attr: {
        type: "button",
        "data-save-mode": isPreviewSaveMode ? "preview" : "instant",
        title: isPreviewSaveMode
          ? "Preview & adjust before saving (switch back to Instant in Tools ⋯)"
          : "Save link directly to Atelier-Bookmarks.md (switch to Preview in Tools ⋯)",
      },
    });
    qsBtn.addEventListener("click", () => commitQuickSave());
    const detailsBtn = qsBar.createEl("button", {
      cls: "at-mini-btn ghost at-bm-details",
      attr: { type: "button", "data-action": "save-bookmark", "data-at-primary-capture": "1",
        title: "Open full bookmark editor", "aria-label": "Save Bookmark with details" },
    });
    mountAtIcon(detailsBtn, "edit", { size: 14 });
    const syncQuickSave = () => {
      const hasLink = Boolean(qsInp.value.trim());
      qsBtn.hidden = !hasLink;
      detailsBtn.hidden = hasLink && isPreviewSaveMode;
      qsBar.toggleClass("has-draft", hasLink);
    };
    syncQuickSave();
    detailsBtn.addEventListener("click", () => {
      if (qsInp.value.trim()) commitQuickSave(true);
      else this.openBookmarkModal();
    });

    // Apply either active Flow OR standard Cosmos filters
    let filtered = allBm;
    if (activeFlow && typeof CORE.evaluateBookmarkFlow === "function") {
      filtered = CORE.evaluateBookmarkFlow(allBm, activeFlow, { sort: this.bmSort });
      if ((this.bmQuery || "").trim() && typeof CORE.filterCosmosBookmarks === "function") {
        filtered = CORE.filterCosmosBookmarks(filtered, {
          view: activeFlow.status === "archived" ? "archived" : "all",
          query: this.bmQuery,
          sort: this.bmSort,
        });
      }
    } else if (typeof CORE.filterCosmosBookmarks === "function") {
      filtered = CORE.filterCosmosBookmarks(allBm, {
        view: this.bmView,
        kind: this.bmKind,
        collection: this.bmChannel !== "all" ? this.bmChannel : this.bmCategory,
        tag: this.bmTagFilter,
        domain: this.bmDomainFilter,
        query: this.bmQuery,
        sort: this.bmSort,
      });
    }

    // Surprise-Me random bookmark trigger beside Quick-Save bar when >=2 items
    if (filtered.length >= 2) {
      const randB = topRow.createEl("button", {
        cls: "at-action-btn at-bm-rand-btn",
        attr: { type: "button", title: "Surprise me — open a random bookmark in Quick Peek", "aria-label": "Random bookmark" },
      });
      mountAtIcon(randB, "compass", { size: 13.5, accent: true });
      randB.addEventListener("click", () => {
        const pick = filtered[Math.floor(Math.random() * filtered.length)];
        this.plugin.playSound?.("morph");
        this.openBookmarkQuickPeek(pick, allCollectionNames, { randomPool: filtered });
      });
    }

    // Organic Progressive Discovery Hint (shown only when natural threshold crossed & not dismissed/discovered)
    const discoveryHint =
      typeof CORE.getContextualDiscoveryHint === "function"
        ? CORE.getContextualDiscoveryHint(
            "bookmarks",
            { bookmarkCount: allBm.length, flowCount: savedFlows.length },
            s
          )
        : null;
    if (discoveryHint && !shell.querySelector('.at-space-guide-banner[data-space-guide="bookmarks"]')) {
      const hintBar = stage.createDiv({
        cls: "at-bm-discovery-hint",
        attr: { "data-discovery-feature": discoveryHint.featureId },
      });
      const hintLeft = hintBar.createDiv({ cls: "at-bm-discovery-hint-copy" });
      const hintIco = hintLeft.createSpan({ cls: "at-bm-discovery-hint-ico", attr: { "aria-hidden": "true" } });
      mountAtIcon(hintIco, discoveryHint.icon || "lightbulb", { size: 13.5, accent: true });
      hintLeft.createSpan({ cls: "at-bm-discovery-hint-title", text: discoveryHint.title });
      const hintActs = hintBar.createDiv({ cls: "at-bm-discovery-hint-acts" });
      const hintCta = hintActs.createEl("button", {
        cls: "at-mini-btn ghost at-bm-discovery-cta",
        text: discoveryHint.ctaLabel,
        attr: { type: "button", "data-action": "discovery-hint-cta" },
      });
      hintCta.addEventListener("click", async (e) => {
        e.stopPropagation();
        this._markBookmarkDiscovery(discoveryHint.featureId);
        if (discoveryHint.featureId === "bookmarks-clipper") {
          await this.render({ preserveScroll: true });
          this.openSaveFromBrowserModal();
        } else if (discoveryHint.featureId === "bookmarks-flows") {
          await this.render({ preserveScroll: true });
          this.openBookmarkFlowBuilder(null, allBm, allCollectionNames);
        } else if (discoveryHint.featureId === "bookmarks-exports") {
          await this.openBookmarksToolsMenu("exports");
        } else {
          await this.render({ preserveScroll: true });
        }
      });
      const hintDismiss = hintActs.createEl("button", {
        cls: "at-bm-discovery-dismiss",
        attr: { type: "button", title: "Dismiss hint", "aria-label": "Dismiss hint" },
      });
      mountAtIcon(hintDismiss, "close", { size: 11 });
      hintDismiss.addEventListener("click", async () => {
        if (!Array.isArray(s.dismissedTips)) s.dismissedTips = [];
        if (!s.dismissedTips.includes(discoveryHint.id)) s.dismissedTips.push(discoveryHint.id);
        await this.plugin.saveSettings();
        this.render({ preserveScroll: true });
      });
    }

    // Active Filter Breadcrumb Strip (ONLY shown when a filter / Flow / Collection / Domain / Query is active!)
    const hasActiveFilters = Boolean(
      activeFlow ||
        this.bmChannel !== "all" ||
        this.bmCategory !== "all" ||
        this.bmKind !== "all" ||
        this.bmTagFilter !== "all" ||
        Boolean((this.bmDomainFilter || "").trim()) ||
        Boolean((this.bmQuery || "").trim())
    );
    if (hasActiveFilters) {
      const afBar = stage.createDiv({ cls: "at-bm-active-filter-bar" });
      const addActiveChip = (label, onRemove, extraCls = "") => {
        const chip = afBar.createEl("button", {
          cls: `at-bm-active-chip${extraCls ? ` ${extraCls}` : ""}`,
          attr: { type: "button", title: `Clear ${label}` },
        });
        chip.createSpan({ text: label });
        mountAtIcon(chip, "close", { size: 9.5 });
        chip.addEventListener("click", onRemove);
      };
      if (activeFlow) {
        addActiveChip(`Flow: ${activeFlow.name}`, () => {
          this.bmActiveFlowId = "";
          this.render({ preserveScroll: true });
        });
      }
      if (this.bmChannel !== "all" || this.bmCategory !== "all") {
        const colLbl = this.bmChannel !== "all" ? this.bmChannel : this.bmCategory;
        addActiveChip(`Collection: ${colLbl}`, () => {
          this.bmChannel = "all";
          this.bmCategory = "all";
          this.render({ preserveScroll: true });
        });
      }
      if (this.bmKind !== "all") {
        const kLbl = (CORE.BOOKMARK_KIND_LABELS && CORE.BOOKMARK_KIND_LABELS[this.bmKind]) || this.bmKind;
        addActiveChip(`Type: ${kLbl}`, () => {
          this.bmKind = "all";
          this.render({ preserveScroll: true });
        });
      }
      if (this.bmTagFilter !== "all") {
        addActiveChip(`#${this.bmTagFilter}`, () => {
          this.bmTagFilter = "all";
          this.render({ preserveScroll: true });
        });
      }
      if ((this.bmDomainFilter || "").trim()) {
        addActiveChip(`Domain: ${this.bmDomainFilter}`, () => {
          this.bmDomainFilter = "";
          this.render({ preserveScroll: true });
        });
      }
      const clrBtn = afBar.createEl("button", {
        cls: "at-mini-btn ghost at-bm-clear-filter",
        attr: { type: "button", title: "Clear all active bookmark filters" },
      });
      setAtButtonContent(clrBtn, "close", "Reset", { size: 10.5 });
      clrBtn.addEventListener("click", () => {
        this.bmActiveFlowId = "";
        this.bmTagFilter = "all";
        this.bmQuery = "";
        this.bmKind = "all";
        this.bmChannel = "all";
        this.bmCategory = "all";
        this.bmDomainFilter = "";
        this.render({ preserveScroll: true });
      });
    }

    if (filtered.length !== allBm.length) {
      countMeta.setText(`${filtered.length} OF ${allBm.length}`);
    }

    if (filtered.length === 0) {
      const emp = stage.createDiv({ cls: "at-panel at-home-empty-card" });
      const bmArt = emp.createDiv({ cls: "at-motion-graphic" });
      mountSvgMarkup(bmArt, CORE.buildMotionGraphicSvg("bookmarks"));
      emp.createEl("h4", {
        cls: "at-panel-title",
        text: allBm.length === 0 ? "Your visual Bookmarks engine is ready" : "No bookmarks match this view",
      });
      emp.createDiv({
        cls: "at-eco-desc",
        text:
          allBm.length === 0
            ? "Paste any URL above, import Browser HTML from ⋯, or clip from any browser with the 1-click Bookmarklet or Browser Extension — stored locally in plain Markdown."
            : "Try clearing your active Flow, Collection, type, tag, or search filter — or paste a new URL above.",
      });
      const empActs = emp.createDiv({ cls: "at-top-actions", attr: { style: "margin-top:8px;" } });
      if (hasActiveFilters || this.bmView !== "all") {
        const clrB = empActs.createEl("button", { cls: "at-action-btn", text: "Show All Active", attr: { type: "button" } });
        clrB.addEventListener("click", () => {
          this.bmActiveFlowId = "";
          this.bmView = "all";
          this.bmCategory = "all";
          this.bmChannel = "all";
          this.bmKind = "all";
          this.bmTagFilter = "all";
          this.bmDomainFilter = "";
          this.bmQuery = "";
          this.render({ preserveScroll: false });
        });
      }
      if (allBm.length === 0) {
        const clipB = empActs.createEl("button", {
          cls: "at-action-btn",
          attr: { type: "button", "data-action": "open-browser-clipper-empty" },
        });
        setAtButtonContent(clipB, "external-link", "Save from Browser…", { size: 12.5 });
        clipB.addEventListener("click", () => this.openSaveFromBrowserModal());
      }
      const firstB = empActs.createEl("button", {
        cls: "at-action-btn at-bm-save-btn is-tonal",
        attr: { type: "button" },
      });
      setAtButtonContent(firstB, "bookmark-plus", allBm.length === 0 ? "Save First Bookmark" : "Save Bookmark", { size: 13 });
      firstB.addEventListener("click", () => this.openBookmarkModal());
      return;
    }

    // Visual Masonry (default "cards", left-to-right columns so #1/#2/#3 sit across the top row!), Compact Grid, or Calm List
    const isVisualMasonry = this.bmLayout === "cards";
    const layoutCls = this.bmLayout === "list" ? " is-list" : this.bmLayout === "compact" ? " is-compact" : " is-masonry";
    const grid = stage.createDiv({
      cls: `at-bookmarks-grid${layoutCls}${bmDensity === "compact" ? " is-dense" : ""}`,
      attr: { "data-bm-density": bmDensity },
    });
    const maxRailPills = 2;
    const modKeyLabel = typeof AT_MOD !== "undefined" ? AT_MOD : "⌘";

    let masonryCols = null;
    if (isVisualMasonry) {
      const studioW =
        this.contentEl?.clientWidth ||
        (typeof window !== "undefined" ? window.innerWidth : 1280) ||
        1280;
      const isMob = typeof document !== "undefined" && document.body?.classList?.contains("is-phone");
      const colCount = isMob || studioW <= 640 ? 1 : studioW <= 1080 ? 2 : 3;
      grid.style.setProperty("--bm-masonry-cols", String(colCount));
      grid.setAttribute("data-bm-cols", String(colCount));
      masonryCols = Array.from({ length: colCount }, () => grid.createDiv({ cls: "at-bm-masonry-col" }));
    }

    // Progressive rendering: a library of hundreds of cards paints the first screens at once and
    // streams the rest in as the reader nears the end. Re-renders of the same result set (star,
    // flag, archive…) keep everything already shown so the scroll position never jumps.
    const BM_BATCH = 36;
    const bmSig = `${this.bmLayout}|${filtered.length}|${filtered[0]?.url || ""}|${filtered[filtered.length - 1]?.url || ""}`;
    const bmPrevShown = this._bmShownSig === bmSig ? this._bmShown || 0 : 0;
    let bmShown = 0;
    let bmRenderUpTo = null;
    const renderBmCard = (bmIdx) => {
      const bm = filtered[bmIdx];
      const cardParent = masonryCols ? masonryCols[bmIdx % masonryCols.length] : grid;
      const isFlagged = Boolean(bm.flagged);
      const isUnread = bm.status === "unread";
      const cardPrio =
        typeof CORE.resolveBookmarkPriority === "function" ? CORE.resolveBookmarkPriority(bm) : null;
      const card = cardParent.createDiv({
        cls: `at-bm-card${bm.starred ? " is-starred" : ""}${isUnread ? " is-unread" : ""}${isFlagged ? " is-flagged" : ""}${isVisualMasonry ? " is-visual-card" : ""}${cardPrio ? ` has-prio is-prio-${cardPrio.id}` : ""}`,
        attr: Object.assign(
          {
            draggable: "true",
            tabindex: "0",
            "data-bm-url": bm.url || "",
            "data-bm-kind": bm.kind || "article",
            "data-bm-idx": String(bmIdx),
            title: `${bm.title || bm.url || ""}`,
          },
          cardPrio ? { "data-bm-priority": cardPrio.id } : {}
        ),
      });

      card.addEventListener("dragstart", (e) => {
        this._draggedBookmark = bm;
        card.addClass("is-dragging");
        e.dataTransfer?.setData("text/plain", bm.url || "");
      });
      card.addEventListener("dragend", () => {
        card.removeClass("is-dragging");
        this._draggedBookmark = null;
        document.querySelectorAll(".at-bm-sidebar .is-drop").forEach((el) => el.classList.remove("is-drop"));
      });
      card.addEventListener("click", (e) => {
        if (e.target.closest("button, a")) return;
        if (e.metaKey || e.ctrlKey) {
          this.openBookmarkLink(bm);
          return;
        }
        this.openBookmarkQuickPeek(bm, allCollectionNames);
      });
      card.addEventListener("keydown", (e) => {
        if (e.target !== card) return;
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          this.openBookmarkInWebViewer(bm);
        } else if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this.openBookmarkQuickPeek(bm, allCollectionNames);
        } else if (e.key === "o") {
          e.preventDefault();
          this.openBookmarkLink(bm);
        } else if (/^Arrow(Left|Right|Up|Down)$/.test(e.key) && !e.altKey && !e.metaKey && !e.ctrlKey) {
          const colStep = masonryCols ? masonryCols.length : 1;
          const step =
            e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "ArrowDown" ? colStep : -colStep;
          let next = grid.querySelector(`.at-bm-card[data-bm-idx="${bmIdx + step}"]`);
          if (!next && bmIdx + step >= 0 && bmIdx + step < filtered.length && bmRenderUpTo) {
            bmRenderUpTo(bmIdx + step + BM_BATCH);
            next = grid.querySelector(`.at-bm-card[data-bm-idx="${bmIdx + step}"]`);
          }
          if (next) {
            e.preventDefault();
            next.focus({ preventScroll: false });
          }
        }
      });

      // Full-Bleed Visual Cover OR Bespoke Editorial Typographic Domain Poster (Masonry mode)
      if (isVisualMasonry && bmFields.cover !== false) {
        this.mountBookmarkVisualStage(card, bm);
      }

      // Progressive Disclosure: Floating Frosted Hover / Focus-Within / Touch Dock (6 clean actions, ZERO resting chrome!)
      const dock = card.createDiv({
        cls: "at-bm-hover-dock",
        attr: { role: "toolbar", "aria-label": `Actions for ${bm.title}` },
      });

      const addDockBtn = (iconName, titleText, actionName, onClick, opts = {}) => {
        const b = dock.createEl("button", {
          cls: `at-bm-dock-btn${opts.active ? " active" : ""}${opts.primary ? " is-primary" : ""}`,
          attr: { type: "button", title: titleText, "aria-label": titleText, "data-action": actionName },
        });
        mountAtIcon(b, iconName, { size: opts.size || 12.5, filled: Boolean(opts.filled), accent: Boolean(opts.active) });
        b.addEventListener("click", (e) => {
          e.stopPropagation();
          onClick(e);
        });
        return b;
      };

      const openUrlBtn = addDockBtn(
        "arrow-up-right",
        "Open URL",
        "open",
        () => this.openBookmarkLink(bm),
        { primary: true }
      );
      openUrlBtn.addClass("is-labeled");
      openUrlBtn.createSpan({ cls: "at-bm-dock-lbl", text: "Open" });
      addDockBtn("panel-left", "Open in Web Viewer", "webviewer", () => this.openBookmarkInWebViewer(bm));
      addDockBtn(
        eyeIco,
        isUnread ? "Mark as Read" : "Mark as Unread",
        "unread",
        () => this.mutateBookmarkItem(bm, { status: isUnread ? "read" : "unread" }),
        { active: isUnread }
      );
      addDockBtn(
        flagIco,
        isFlagged ? "Remove flag" : "Flag bookmark",
        "flag",
        () => this.mutateBookmarkItem(bm, { flagged: !isFlagged }),
        { active: isFlagged }
      );
      addDockBtn(
        bm.starred ? "star-filled" : "star",
        bm.starred ? "Remove star" : "Star bookmark",
        "star",
        () => this.mutateBookmarkItem(bm, { starred: !bm.starred }),
        { active: Boolean(bm.starred), filled: Boolean(bm.starred) }
      );
      addDockBtn(
        "layers",
        "Assign to Collections",
        "collection",
        (ev) => this.openBookmarkCollectionPopover(bm, ev?.currentTarget || dock, allCollectionNames),
        { active: Array.isArray(bm.collections) && bm.collections.length > 0 }
      );
      addDockBtn("more", "Quick peek, notes & collections", "peek", () =>
        this.openBookmarkQuickPeek(bm, allCollectionNames)
      );

      // Card Body Wrapper
      const contentHost = isVisualMasonry ? card.createDiv({ cls: "at-bm-card-content" }) : card;

      // Quiet Resting Top Meta Strip (Favicon/Monogram + Uncrushed Domain + Collection Dot + Quiet Signals)
      const top = contentHost.createDiv({ cls: "at-bm-top" });
      this.mountBookmarkBadge(top, bm);
      top.createSpan({ cls: "at-bm-domain", text: bm.domain || "link" });
      const primaryCol =
        (Array.isArray(bm.collections) && bm.collections[0]) ||
        (bm.category && bm.category !== "General" ? bm.category : "");
      if (primaryCol) {
        const catChip = top.createEl("button", {
          cls: "at-bm-cat-chip is-quick-assign",
          attr: { type: "button", title: `Collection: ${primaryCol} · Click to reassign`, "data-action": "card-collection-chip" },
        });
        const catDot = catChip.createSpan({ cls: "at-bm-cat-dot" });
        catDot.style.background = colColors.get(primaryCol) || this.getBookmarkCollectionColor(primaryCol);
        catChip.createSpan({ cls: "at-bm-cat-lbl", text: primaryCol });
        catChip.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openBookmarkCollectionPopover(bm, catChip, allCollectionNames);
        });
      }

      // Quiet Resting Signals (Unified Priority Pill + Added date + unread/flagged/starred — ZERO resting buttons!)
      const signals = top.createDiv({ cls: "at-bm-rest-signals" });
      if (cardPrio) {
        const pPill = signals.createSpan({
          cls: `at-bm-prio-pill is-prio-${cardPrio.id}`,
          attr: { "data-bm-prio": cardPrio.id, title: `Priority: ${cardPrio.label}` },
        });
        pPill.createSpan({ cls: `at-bm-prio-dot is-prio-${cardPrio.id}`, attr: { "aria-hidden": "true" } });
        pPill.createSpan({ cls: "at-bm-prio-pill-lbl", text: cardPrio.label });
      }
      const cardAddedIso = String(bm.createdAt || bm.created || "").trim().slice(0, 10);
      if (cardAddedIso) {
        signals.createSpan({
          cls: "at-bm-card-date",
          text: this._formatBookmarkDate(cardAddedIso, { compact: true }),
          attr: { title: `Added ${cardAddedIso}` },
        });
      }
      if (isUnread) {
        signals.createSpan({ cls: "at-bm-unread-dot", attr: { title: "Unread" } });
      }
      if (isFlagged) {
        const flg = signals.createSpan({ cls: "at-bm-flag-sig", attr: { title: "Flagged" } });
        mountAtIcon(flg, flagIco, { size: 11.5 });
      }
      if (bm.starred) {
        const stSig = signals.createSpan({ cls: "at-bm-star-sig", attr: { title: "Starred" } });
        mountAtIcon(stSig, "star-filled", { size: 12.5, filled: true });
      }

      // Main Title + Optional Note/Description (Masonry/Cards mode)
      const bodyWrap = contentHost.createDiv({ cls: "at-bm-body" });
      const titleEl = bodyWrap.createDiv({
        cls: "at-bm-title",
        text: bm.title,
        attr: { title: `${bm.title} (${modKeyLabel}+Click to open externally)` },
      });
      titleEl.addEventListener("click", (e) => {
        if (e.metaKey || e.ctrlKey) {
          e.stopPropagation();
          this.openBookmarkLink(bm);
          return;
        }
        e.stopPropagation();
        this.openBookmarkQuickPeek(bm, allCollectionNames);
      });
      const rawExcerpt = String(bm.note || bm.description || "").trim();
      const cardExcerpt =
        rawExcerpt && typeof CORE.extractCleanSnippet === "function" ? CORE.extractCleanSnippet(rawExcerpt, 160) || rawExcerpt : rawExcerpt;
      if (isVisualMasonry && cardExcerpt && bmFields.excerpt !== false) {
        bodyWrap.createDiv({ cls: "at-bm-note at-dg-snippet", text: cardExcerpt });
      }

      // Single-line metadata rail (horizontally scrollable · max 2 pills · overflow → Quick Peek)
      const bmCols = Array.isArray(bm.collections) ? bm.collections.filter(Boolean) : [];
      const bmTags = bmFields.tags !== false && Array.isArray(bm.tags) ? bm.tags.filter(Boolean) : [];
      const railItems =
        typeof CORE.pickBookmarkCardPills === "function"
          ? CORE.pickBookmarkCardPills({ collections: bmCols.slice(1), tags: bmTags }, maxRailPills)
          : {
              pills: [
                ...bmCols.slice(1).map((v) => ({ kind: "collection", value: v })),
                ...bmTags.map((v) => ({ kind: "tag", value: v })),
              ].slice(0, maxRailPills),
              rest: Math.max(0, bmCols.slice(1).length + bmTags.length - maxRailPills),
            };
      if (railItems.pills.length > 0) {
        const foot = contentHost.createDiv({ cls: "at-bm-foot at-dg-rail", attr: { "data-fade-axis": "x" } });
        const tagWrap = foot.createDiv({ cls: "at-bm-tags at-dg-rail-track" });
        for (const pill of railItems.pills) {
          if (pill.kind === "collection") {
            const cSpan = tagWrap.createSpan({ cls: "at-bm-card-ch-pill at-dg-pill" });
            const cdot = cSpan.createSpan({ cls: "at-bm-side-dot" });
            cdot.style.background = colColors.get(pill.value) || this.getBookmarkCollectionColor(pill.value);
            cSpan.createSpan({ text: pill.value });
            continue;
          }
          const tg = pill.value;
          const tagBtn = tagWrap.createEl("button", {
            cls: `at-bm-tag at-dg-pill${this.bmTagFilter === tg ? " active" : ""}`,
            text: `#${tg}`,
            attr: { type: "button", title: `Filter by #${tg}` },
          });
          tagBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.bmActiveFlowId = "";
            this.bmTagFilter = this.bmTagFilter === tg ? "all" : tg;
            this.render({ preserveScroll: true });
          });
        }
        if (railItems.rest > 0) {
          const moreTag = tagWrap.createEl("button", {
            cls: "at-bm-tag at-bm-tag-more at-dg-pill is-more",
            text: `+${railItems.rest}`,
            attr: { type: "button", title: "More" },
          });
          moreTag.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openBookmarkQuickPeek(bm, allCollectionNames);
          });
        }
      }
    };

    bmRenderUpTo = (n) => {
      const end = Math.min(filtered.length, n);
      for (; bmShown < end; bmShown++) renderBmCard(bmShown);
      this._bmShown = bmShown;
      this._bmShownSig = bmSig;
      grid.setAttribute("data-bm-shown", String(bmShown));
    };
    bmRenderUpTo(Math.max(BM_BATCH, bmPrevShown));
    try {
      this._bmMoreIO?.disconnect();
    } catch (_) {}
    this._bmMoreIO = null;

    if (bmShown < filtered.length) {
      const more = stage.createDiv({
        cls: "at-bm-more-sentinel",
        attr: { "aria-hidden": "true", "data-bm-remaining": String(filtered.length - bmShown) },
      });
      const loadMore = () => {
        bmRenderUpTo(bmShown + BM_BATCH);
        if (bmShown >= filtered.length) {
          io?.disconnect();
          more.remove();
        } else {
          more.setAttribute("data-bm-remaining", String(filtered.length - bmShown));
        }
      };
      const scrollRoot = this.contentEl?.closest?.(".atelier-studio-root") || this.contentEl || null;
      const io =
        typeof IntersectionObserver === "function"
          ? new IntersectionObserver((entries) => entries.some((en) => en.isIntersecting) && loadMore(), {
              root: scrollRoot && scrollRoot.contains(more) ? scrollRoot : null,
              rootMargin: "0px 0px 1400px 0px",
            })
          : null;
      if (io) {
        io.observe(more);
        this._bmMoreIO = io;
      } else {
        bmRenderUpTo(filtered.length);
        more.remove();
      }
    }
  }
  }
  for (const k of Object.getOwnPropertyNames(_StudioBookmarksMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioBookmarksMethods.prototype[k];
  }
})();
