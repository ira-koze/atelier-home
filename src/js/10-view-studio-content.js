(function registerStudioContentMethods() {
  const _AT_CONTENT_SVG_NS = "http://www.w3.org/2000/svg";

  const _CONTENT_STAGE_OPTIONS = [
    { id: "idea", label: "Idea", selectLabel: "Idea" },
    { id: "script", label: "Script", selectLabel: "Scripting" },
    { id: "ready-to-shoot", label: "Ready to Shoot", selectLabel: "Ready to Shoot" },
    { id: "ongoing", label: "Ongoing", selectLabel: "In Production" },
    { id: "published", label: "Published", selectLabel: "Published" },
  ];

  function _applyContentDialogTheme(dialog, accentPreset) {
    const preset =
      (typeof ACCENT_PRESETS !== "undefined" && ACCENT_PRESETS[accentPreset]) ||
      (typeof ACCENT_PRESETS !== "undefined" && ACCENT_PRESETS.copper) || {
        accent: "#d9844e",
        soft: "rgba(217, 132, 78, 0.15)",
      };
    dialog.style.setProperty("--at-accent", preset.accent);
    dialog.style.setProperty("--at-accent-soft", preset.soft);
  }

  function _showContentDialog(dialog) {
    document.body.appendChild(dialog);
    if (typeof dialog.showModal === "function") {
      try {
        dialog.showModal();
      } catch (_) {
        dialog.setAttribute("open", "");
      }
    } else {
      dialog.setAttribute("open", "");
    }
  }

  function _closeAndRemoveContentDialog(dialog) {
    if (!dialog) return;
    try {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    } catch (_) {}
    if (dialog.isConnected) dialog.remove();
  }

  function _attachContentDialogGuards(dialog) {
    dialog.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        _closeAndRemoveContentDialog(dialog);
        return;
      }
      e.stopPropagation();
    });
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) _closeAndRemoveContentDialog(dialog);
    });
    dialog.addEventListener("close", () => {
      if (dialog.isConnected) dialog.remove();
    });
  }

  function _svgEl(tag, attrs = {}) {
    const el = document.createElementNS(_AT_CONTENT_SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v !== undefined && v !== null) el.setAttribute(k, String(v));
    }
    return el;
  }

  /** Architectural miniature spatial board wireframe SVG for each Milanote template */
  function _createMilanoteThumbSvg(templateId = "video-production") {
    const svg = _svgEl("svg", {
      viewBox: "0 0 84 48",
      width: 84,
      height: 48,
      fill: "none",
      "aria-hidden": "true",
      focusable: "false",
      class: "at-milanote-tpl-svg",
    });

    if (templateId === "moodboard") {
      svg.appendChild(_svgEl("rect", { x: 4, y: 4, width: 76, height: 9, rx: 2, class: "at-mt-accent" }));
      svg.appendChild(_svgEl("rect", { x: 4, y: 17, width: 22, height: 13, rx: 2, class: "at-mt-card" }));
      svg.appendChild(_svgEl("rect", { x: 29, y: 17, width: 22, height: 13, rx: 2, class: "at-mt-card" }));
      svg.appendChild(_svgEl("rect", { x: 4, y: 33, width: 22, height: 11, rx: 2, class: "at-mt-card" }));
      svg.appendChild(_svgEl("rect", { x: 29, y: 33, width: 22, height: 11, rx: 2, class: "at-mt-card" }));
      svg.appendChild(_svgEl("rect", { x: 56, y: 17, width: 24, height: 27, rx: 2, class: "at-mt-group" }));
      svg.appendChild(_svgEl("line", { x1: 60, y1: 23, x2: 76, y2: 23, class: "at-mt-line" }));
      svg.appendChild(_svgEl("line", { x1: 60, y1: 28, x2: 73, y2: 28, class: "at-mt-line" }));
      svg.appendChild(_svgEl("line", { x1: 60, y1: 34, x2: 75, y2: 34, class: "at-mt-line" }));
      return svg;
    }

    if (templateId === "storyboard") {
      svg.appendChild(_svgEl("rect", { x: 4, y: 4, width: 28, height: 10, rx: 2, class: "at-mt-accent" }));
      svg.appendChild(_svgEl("path", { d: "M14 14v7", class: "at-mt-edge" }));
      const xs = [4, 24, 44, 64];
      xs.forEach((x, idx) => {
        svg.appendChild(
          _svgEl("rect", {
            x,
            y: 22,
            width: 16,
            height: 20,
            rx: 2,
            class: idx === 0 ? "at-mt-accent-soft" : "at-mt-card",
          })
        );
        if (idx < xs.length - 1) {
          svg.appendChild(_svgEl("path", { d: `M${x + 16} 32h4`, class: "at-mt-edge" }));
        }
      });
      return svg;
    }

    if (templateId === "creative-brief") {
      svg.appendChild(_svgEl("rect", { x: 4, y: 5, width: 24, height: 17, rx: 2, class: "at-mt-card" }));
      svg.appendChild(_svgEl("rect", { x: 4, y: 26, width: 24, height: 17, rx: 2, class: "at-mt-accent" }));
      svg.appendChild(_svgEl("path", { d: "M28 34h6", class: "at-mt-edge" }));
      svg.appendChild(_svgEl("rect", { x: 34, y: 5, width: 22, height: 38, rx: 2, class: "at-mt-group" }));
      svg.appendChild(_svgEl("line", { x1: 38, y1: 12, x2: 52, y2: 12, class: "at-mt-line" }));
      svg.appendChild(_svgEl("line", { x1: 38, y1: 18, x2: 50, y2: 18, class: "at-mt-line" }));
      svg.appendChild(_svgEl("line", { x1: 38, y1: 24, x2: 52, y2: 24, class: "at-mt-line" }));
      svg.appendChild(_svgEl("rect", { x: 60, y: 5, width: 20, height: 17, rx: 2, class: "at-mt-card" }));
      svg.appendChild(_svgEl("rect", { x: 60, y: 26, width: 20, height: 17, rx: 2, class: "at-mt-card" }));
      return svg;
    }

    // Default: video-production (3-zone Milanote production workspace)
    svg.appendChild(_svgEl("rect", { x: 4, y: 5, width: 22, height: 16, rx: 2, class: "at-mt-accent" }));
    svg.appendChild(_svgEl("rect", { x: 4, y: 25, width: 22, height: 18, rx: 2, class: "at-mt-card" }));
    svg.appendChild(_svgEl("path", { d: "M26 13h5", class: "at-mt-edge" }));
    svg.appendChild(_svgEl("rect", { x: 31, y: 5, width: 22, height: 38, rx: 2, class: "at-mt-group" }));
    svg.appendChild(_svgEl("line", { x1: 35, y1: 12, x2: 49, y2: 12, class: "at-mt-line" }));
    svg.appendChild(_svgEl("line", { x1: 35, y1: 18, x2: 47, y2: 18, class: "at-mt-line" }));
    svg.appendChild(_svgEl("line", { x1: 35, y1: 24, x2: 49, y2: 24, class: "at-mt-line" }));
    svg.appendChild(_svgEl("rect", { x: 57, y: 5, width: 23, height: 22, rx: 2, class: "at-mt-card" }));
    svg.appendChild(_svgEl("rect", { x: 57, y: 30, width: 23, height: 13, rx: 2, class: "at-mt-card" }));
    return svg;
  }

  class _StudioContentMethods {
  _getAvailableGalleryMoodboards() {
    const s = this.plugin?.settings || {};
    const boardsObj = s.galleryBoards && typeof s.galleryBoards === "object" ? s.galleryBoards : {};
    const metaObj = s.galleryMeta && typeof s.galleryMeta === "object" ? s.galleryMeta : {};
    const out = [];

    const resolvePaths = (rawPaths) =>
      (Array.isArray(rawPaths) ? rawPaths : [])
        .map((p) => String(p || "").trim())
        .filter(Boolean)
        .map((p) => {
          const m = metaObj[p] && typeof metaObj[p] === "object" ? metaObj[p] : null;
          return {
            path: p,
            displayTitle: m?.title || p.split("/").pop()?.replace(/\.[^.]+$/, "") || p,
            note: m?.note || "",
          };
        });

    for (const [boardName, rawPaths] of Object.entries(boardsObj)) {
      const cleanName = String(boardName || "").trim();
      if (!cleanName) continue;
      const items = resolvePaths(rawPaths);
      if (items.length > 0) {
        out.push({ id: `board:${cleanName}`, name: cleanName, items });
      }
    }

    const favItems = resolvePaths(s.galleryFavorites || []);
    if (favItems.length > 0) {
      out.push({ id: "favorites", name: "Gallery Favorites", items: favItems });
    }

    out.sort((a, b) => a.name.localeCompare(b.name));
    return out;
  }

  async _getAvailableBookmarkChannels() {
    const s = this.plugin?.settings || {};
    const loaded = [];
    const seenUrls = new Set();

    const addBm = (raw) => {
      if (!raw) return;
      const url = typeof raw === "string" ? raw.trim() : String(raw.url || raw.href || "").trim();
      if (!/^https?:\/\//i.test(url)) return;
      const key = url.replace(/\/+$/, "").toLowerCase();
      if (seenUrls.has(key)) return;
      seenUrls.add(key);
      let domain = typeof raw === "object" && raw.domain ? String(raw.domain).trim() : "";
      if (!domain) {
        try {
          domain = new URL(url).hostname.replace(/^www\./, "");
        } catch (_) {}
      }
      const channels = Array.isArray(raw?.channels)
        ? raw.channels.map((c) => String(c || "").trim()).filter(Boolean)
        : [];
      const cat = String(raw?.category || raw?.collection || raw?.folder || "").trim();
      if (cat && !channels.includes(cat)) channels.push(cat);
      loaded.push({
        url,
        title: (typeof raw === "object" && (raw.title || raw.name)) ? String(raw.title || raw.name).trim() : domain || url,
        domain,
        channels,
      });
    };

    for (const bm of this._cachedData?.bookmarks || []) addBm(bm);

    // On-demand lightweight fallback if Bookmarks tab wasn't preloaded into _cachedData
    if (loaded.length === 0) {
      const jsonPath =
        typeof GRIMOIRE_BOOKMARKS_JSON_PATH !== "undefined"
          ? GRIMOIRE_BOOKMARKS_JSON_PATH
          : "3-resources/Integrations/Synced/grimoire-bookmarks.json";
      try {
        if (await this.app.vault.adapter.exists(jsonPath)) {
          const rawJson = await this.app.vault.adapter.read(jsonPath);
          const parsed = JSON.parse(rawJson);
          const arr = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed?.bookmarks)
            ? parsed.bookmarks
            : Array.isArray(parsed?.items)
            ? parsed.items
            : [];
          for (const bm of arr) addBm(bm);
        }
      } catch (_) {}

      const nativeBmDir = String(s.nativeBookmarksPath || "3-resources/Bookmarks")
        .trim()
        .replace(/^\/+|\/+$/g, "");
      const mdCandidates = [
        `${nativeBmDir}/Atelier-Bookmarks.md`,
        "3-resources/Integrations/Synced/Grimoire-Bookmarks.md",
      ];
      for (const mp of mdCandidates) {
        const mf = this.app.vault.getAbstractFileByPath(mp);
        if (!mf) continue;
        try {
          const rawMd = await this.app.vault.cachedRead(mf);
          const fm = this.app.metadataCache?.getFileCache?.(mf)?.frontmatter || CORE.parseFrontmatter(rawMd);
          const parsedBms =
            typeof CORE.parseBookmarksMarkdown === "function"
              ? CORE.parseBookmarksMarkdown(rawMd, mf.path, fm)
              : [];
          for (const bm of parsedBms) addBm(bm);
        } catch (_) {}
      }
    }

    const byUrl = new Map(loaded.map((bm) => [bm.url.replace(/\/+$/, "").toLowerCase(), bm]));
    const channelMap = new Map();

    const ensureChannel = (name) => {
      const clean = String(name || "").trim();
      if (!clean) return null;
      const key = clean.toLowerCase();
      if (!channelMap.has(key)) channelMap.set(key, { id: `ch:${clean}`, name: clean, items: [], seen: new Set() });
      return channelMap.get(key);
    };

    const pushToChannel = (chObj, entry) => {
      if (!chObj || !entry) return;
      const rawUrl = typeof entry === "string" ? entry.trim() : String(entry.url || entry.href || "").trim();
      if (!/^https?:\/\//i.test(rawUrl)) return;
      const uKey = rawUrl.replace(/\/+$/, "").toLowerCase();
      if (chObj.seen.has(uKey)) return;
      chObj.seen.add(uKey);
      const rich = byUrl.get(uKey);
      chObj.items.push(
        rich || {
          url: rawUrl,
          title: typeof entry === "object" && entry.title ? String(entry.title).trim() : rawUrl,
          domain: typeof entry === "object" && entry.domain ? String(entry.domain).trim() : "",
        }
      );
    };

    // 1. User-curated Wave 13 settings.bookmarkChannels
    const cfgChannels = s.bookmarkChannels && typeof s.bookmarkChannels === "object" ? s.bookmarkChannels : {};
    for (const [chName, rawVal] of Object.entries(cfgChannels)) {
      const arr = Array.isArray(rawVal)
        ? rawVal
        : rawVal && typeof rawVal === "object"
        ? Array.isArray(rawVal.items)
          ? rawVal.items
          : Array.isArray(rawVal.urls)
          ? rawVal.urls
          : []
        : [];
      if (arr.length === 0) continue;
      const chObj = ensureChannel(chName);
      for (const entry of arr) pushToChannel(chObj, entry);
    }

    // 2. Implicit channels/categories present on bookmark records
    for (const bm of loaded) {
      for (const chName of bm.channels || []) {
        if (!chName || /^all$/i.test(chName)) continue;
        const chObj = ensureChannel(chName);
        pushToChannel(chObj, bm);
      }
    }

    const out = Array.from(channelMap.values())
      .filter((c) => c.items.length > 0)
      .map(({ id, name, items }) => ({ id, name, items }))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (loaded.length > 0) {
      out.push({
        id: "all-bookmarks",
        name: "Recent Bookmarks",
        items: loaded.slice(0, 8),
      });
    }

    return out;
  }

  async createMilanoteCanvas(opts = {}) {
    const templateId = String(opts.templateId || "video-production").trim() || "video-production";
    const templates = typeof CORE.getMilanoteTemplates === "function" ? CORE.getMilanoteTemplates() : [];
    const tplMeta = templates.find((t) => t.id === templateId) || templates[0] || { shortName: "Creative Board" };
    const scriptItem = opts.scriptItem || null;

    const stamp = typeof window !== "undefined" && window.moment ? window.moment().format("MMM D") : new Date().toISOString().slice(5, 10);
    const defaultTitle = scriptItem
      ? normalizeTitle(scriptItem.isUntitled && scriptItem.firstHeading ? scriptItem.firstHeading : scriptItem.name)
      : `${tplMeta.shortName || "Creative Board"} ${stamp}`;
    const desiredTitle = String(opts.title || "").trim() || defaultTitle;

    const folder = "1-projects/content/STORYBOARD";
    await this.app.vault.adapter.mkdir(folder).catch(() => {});

    const existingCanvasPaths = (this.app.vault.getFiles?.() || [])
      .filter((f) => String(f.extension || "").toLowerCase() === "canvas")
      .map((f) => f.path);

    const pathInfo =
      typeof CORE.buildMilanoteCanvasFilePath === "function"
        ? CORE.buildMilanoteCanvasFilePath(desiredTitle, folder, existingCanvasPaths)
        : {
            name: desiredTitle.replace(/[\\/:*?"<>|]/g, " ").trim() || "Creative Board",
            fileName: `${desiredTitle.replace(/[\\/:*?"<>|]/g, " ").trim() || "Creative Board"}.canvas`,
            path: `${folder}/${desiredTitle.replace(/[\\/:*?"<>|]/g, " ").trim() || "Creative Board"}.canvas`,
          };

    // Double-check filesystem existence to guarantee strict non-clobbering even for unindexed files
    let finalPath = pathInfo.path;
    let finalName = pathInfo.name;
    let finalFileName = pathInfo.fileName;
    let suffix = 2;
    while (
      this.app.vault.getAbstractFileByPath(finalPath) ||
      (await this.app.vault.adapter.exists(finalPath).catch(() => false))
    ) {
      finalName = `${pathInfo.name} ${suffix}`;
      finalFileName = `${finalName}.canvas`;
      finalPath = `${folder}/${finalFileName}`;
      suffix += 1;
    }

    let scriptMdBody = "";
    let shotList = [];
    if (scriptItem?.file) {
      try {
        scriptMdBody = await this.app.vault.read(scriptItem.file);
        if (typeof CORE.parseContentShotList === "function") {
          shotList = CORE.parseContentShotList(scriptMdBody).items || [];
        }
      } catch (_) {}
    }

    const galleryBoards = Array.isArray(opts.galleryBoards) ? opts.galleryBoards : this._getAvailableGalleryMoodboards();
    const chosenGallery = opts.galleryBoardId ? galleryBoards.find((b) => b.id === opts.galleryBoardId) || null : null;

    const bookmarkChannels = Array.isArray(opts.bookmarkChannels) ? opts.bookmarkChannels : [];
    const chosenBookmarks = opts.bookmarkChannelId ? bookmarkChannels.find((c) => c.id === opts.bookmarkChannelId) || null : null;

    const todayStr = typeof window !== "undefined" && window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    const canvasObj =
      typeof CORE.buildMilanoteCanvas === "function"
        ? CORE.buildMilanoteCanvas(desiredTitle, templateId, {
            scriptPath: scriptItem?.path || "",
            scriptTitle: scriptItem ? defaultTitle : "",
            hook: scriptItem?.hook || "",
            channel: scriptItem?.channel || "",
            format: scriptItem?.format || "",
            due: scriptItem?.due || "",
            shotList,
            mdBody: scriptMdBody,
            galleryBoardName: chosenGallery?.name || "",
            galleryBoardItems: chosenGallery?.items || [],
            bookmarkChannelName: chosenBookmarks?.name || "",
            bookmarkItems: chosenBookmarks?.items || [],
            created: todayStr,
          })
        : { nodes: [], edges: [] };

    const jsonBody = `${JSON.stringify(canvasObj, null, 2)}\n`;
    this.plugin.recordSelfWrite(finalPath);
    let createdFile = null;
    try {
      createdFile = await this.app.vault.create(finalPath, jsonBody);
    } catch (_) {
      await this.app.vault.adapter.write(finalPath, jsonBody);
      createdFile = this.app.vault.getAbstractFileByPath(finalPath);
    }

    const touched = [finalPath];
    let fmPatches = null;
    if (scriptItem?.file) {
      const sbLink = `[[${finalFileName}]]`;
      this.plugin.recordSelfWrite(scriptItem.file.path);
      await this.app.fileManager.processFrontMatter(scriptItem.file, (fm) => {
        fm.storyboard = sbLink;
      });
      touched.push(scriptItem.file.path);
      fmPatches = { [scriptItem.file.path]: { storyboard: sbLink } };
    }

    this.plugin.playSound?.("create");
    await this.plugin.dispatchMutation({
      paths: touched,
      originView: this,
      pulseKey: scriptItem?.file ? `script:${scriptItem.file.path}` : "",
      fmPatches,
    });

    const extras = [];
    if (chosenGallery?.items?.length) extras.push(`${chosenGallery.items.length} visuals`);
    if (chosenBookmarks?.items?.length) extras.push(`${chosenBookmarks.items.length} links`);
    new Notice(
      `Created ${tplMeta.shortName || "Creative Board"} → ${finalFileName}${extras.length ? ` (${extras.join(" · ")})` : ""}`
    );

    if (opts.openAfterCreate !== false) {
      try {
        if (createdFile) {
          await this.app.workspace.getLeaf("tab").openFile(createdFile);
        } else {
          await this.openPath(finalPath, true);
        }
      } catch (_) {
        await this.openPath(finalPath, true).catch(() => {});
      }
    }

    return { path: finalPath, name: finalName, fileName: finalFileName, canvasObj };
  }

  _mountMilanoteCreatorControls(host, opts = {}) {
    const templates = typeof CORE.getMilanoteTemplates === "function" ? CORE.getMilanoteTemplates() : [];
    const compact = Boolean(opts.compact);
    const scriptItem = opts.scriptItem || null;
    const allScripts = Array.isArray(opts.allScripts) ? opts.allScripts : [];
    const galleryBoards = this._getAvailableGalleryMoodboards();

    let selectedTemplate = String(opts.defaultTemplate || "video-production");
    let bookmarkChannels = [];
    let selectedGalleryId = "";
    let selectedBookmarkId = "";
    let selectedScriptPath = scriptItem?.path || "";
    let creating = false;

    const tplGrid = host.createDiv({ cls: `at-milanote-tpl-grid${compact ? " is-compact" : ""}`, attr: { role: "radiogroup", "aria-label": "Creative board template" } });
    const tplBtns = [];

    const syncTplState = () => {
      for (const [tid, btn] of tplBtns) {
        const active = tid === selectedTemplate;
        btn.toggleClass("active", active);
        btn.setAttribute("aria-checked", active ? "true" : "false");
      }
    };

    for (const tpl of templates) {
      const btn = tplGrid.createEl("button", {
        cls: `at-milanote-tpl-card${tpl.id === selectedTemplate ? " active" : ""}`,
        attr: {
          type: "button",
          role: "radio",
          "data-template-id": tpl.id,
          "aria-checked": tpl.id === selectedTemplate ? "true" : "false",
        },
      });
      if (!compact) {
        const thumbWrap = btn.createDiv({ cls: "at-milanote-tpl-thumb" });
        thumbWrap.appendChild(_createMilanoteThumbSvg(tpl.id));
      }
      const info = btn.createDiv({ cls: "at-milanote-tpl-info" });
      const topLine = info.createDiv({ cls: "at-milanote-tpl-top" });
      topLine.createSpan({ cls: "at-milanote-tpl-name", text: compact ? tpl.shortName : tpl.name });
      topLine.createSpan({ cls: "at-milanote-tpl-badge", text: tpl.badge });
      if (!compact) {
        info.createDiv({ cls: "at-milanote-tpl-desc", text: tpl.tagline });
      }
      btn.addEventListener("click", () => {
        selectedTemplate = tpl.id;
        this.plugin.playSound?.("click");
        syncTplState();
      });
      tplBtns.push([tpl.id, btn]);
    }

    const fieldsRow = host.createDiv({ cls: `at-milanote-fields${compact ? " is-compact" : ""}` });

    const titleWrap = fieldsRow.createDiv({ cls: "at-milanote-field at-milanote-field-title" });
    titleWrap.createEl("label", { text: "Board Title" });
    const titleInp = titleWrap.createEl("input", {
      cls: "at-milanote-title-inp",
      type: "text",
      placeholder: scriptItem ? normalizeTitle(scriptItem.name) : "e.g., Studio Desk Tour Board",
    });
    if (opts.defaultTitle) titleInp.value = String(opts.defaultTitle);

    const attachRow = fieldsRow.createDiv({ cls: "at-milanote-attach-grid" });

    // Gallery Moodboard attachment
    const galWrap = attachRow.createDiv({ cls: "at-milanote-field" });
    galWrap.createEl("label", { text: "Gallery Moodboard (Optional)" });
    const galSel = galWrap.createEl("select", { cls: "at-milanote-gallery-sel", attr: { "aria-label": "Attach Gallery Moodboard" } });
    galSel.createEl("option", { value: "", text: galleryBoards.length > 0 ? "None — starter cards" : "No Gallery boards yet" });
    for (const gb of galleryBoards) {
      galSel.createEl("option", { value: gb.id, text: `${gb.name} (${gb.items.length})` });
    }
    galSel.addEventListener("change", () => {
      selectedGalleryId = galSel.value;
      syncSummary();
    });

    // Bookmark Channel attachment
    const bmWrap = attachRow.createDiv({ cls: "at-milanote-field" });
    bmWrap.createEl("label", { text: "Bookmark Channel (Optional)" });
    const bmSel = bmWrap.createEl("select", { cls: "at-milanote-bookmark-sel", attr: { "aria-label": "Attach Bookmark Channel" } });
    bmSel.createEl("option", { value: "", text: "None" });
    bmSel.addEventListener("change", () => {
      selectedBookmarkId = bmSel.value;
      syncSummary();
    });

    // Optional Script Link selector (only when not already locked inside a script inspector)
    let scriptSel = null;
    if (!scriptItem && allScripts.length > 0 && !compact) {
      const scWrap = fieldsRow.createDiv({ cls: "at-milanote-field" });
      scWrap.createEl("label", { text: "Pair with Script (Optional)" });
      scriptSel = scWrap.createEl("select", { cls: "at-milanote-script-sel", attr: { "aria-label": "Pair with Script" } });
      scriptSel.createEl("option", { value: "", text: "Standalone Creative Board" });
      const activePool = allScripts
        .filter((s) => !s.isNonScriptDoc && !(s.isUntitled && s.isEmptyBody))
        .slice(0, 60);
      for (const sc of activePool) {
        const scName = normalizeTitle(sc.isUntitled && sc.firstHeading ? sc.firstHeading : sc.name);
        scriptSel.createEl("option", { value: sc.path, text: scName });
      }
      scriptSel.addEventListener("change", () => {
        selectedScriptPath = scriptSel.value;
        if (selectedScriptPath && !titleInp.value.trim()) {
          const found = activePool.find((s) => s.path === selectedScriptPath);
          if (found) titleInp.placeholder = normalizeTitle(found.name);
        }
        syncSummary();
      });
    }

    const actionBar = host.createDiv({ cls: "at-milanote-action-bar" });
    const summaryEl = actionBar.createSpan({ cls: "at-milanote-summary" });
    const btnsWrap = actionBar.createDiv({ cls: "at-top-actions" });

    if (typeof opts.onCancel === "function") {
      const cancelB = btnsWrap.createEl("button", { cls: "at-mini-btn ghost", text: "Cancel", attr: { type: "button" } });
      cancelB.addEventListener("click", () => opts.onCancel());
    }

    const submitBtn = btnsWrap.createEl("button", {
      cls: "at-action-btn accent at-milanote-submit-btn",
      attr: { type: "button" },
    });
    setAtButtonContent(submitBtn, "canvas", opts.submitLabel || "Create & Open Board", { size: 12.5 });

    const syncSummary = () => {
      const parts = [];
      const chosenGal = galleryBoards.find((b) => b.id === selectedGalleryId);
      const chosenBm = bookmarkChannels.find((c) => c.id === selectedBookmarkId);
      if (scriptItem || selectedScriptPath) parts.push("Script linked");
      if (chosenGal) parts.push(`${chosenGal.items.length} visual${chosenGal.items.length === 1 ? "" : "s"}`);
      if (chosenBm) parts.push(`${chosenBm.items.length} link${chosenBm.items.length === 1 ? "" : "s"}`);
      summaryEl.setText(parts.length > 0 ? `Includes: ${parts.join(" · ")}` : "Native Obsidian .canvas · non-clobbering");
    };
    syncSummary();

    // Hydrate Bookmark Channels asynchronously without blocking initial paint
    this._getAvailableBookmarkChannels()
      .then((chs) => {
        if (!bmSel.isConnected) return;
        bookmarkChannels = chs;
        bmSel.empty();
        bmSel.createEl("option", { value: "", text: chs.length > 0 ? "None" : "No bookmark channels yet" });
        for (const ch of chs) {
          bmSel.createEl("option", { value: ch.id, text: `${ch.name} (${ch.items.length})` });
        }
        syncSummary();
      })
      .catch(() => {});

    const doCreate = async () => {
      if (creating) return;
      creating = true;
      submitBtn.disabled = true;
      try {
        const pairedScript =
          scriptItem ||
          (selectedScriptPath ? allScripts.find((s) => s.path === selectedScriptPath) || null : null);
        const res = await this.createMilanoteCanvas({
          title: titleInp.value.trim(),
          templateId: selectedTemplate,
          scriptItem: pairedScript,
          galleryBoardId: selectedGalleryId,
          bookmarkChannelId: selectedBookmarkId,
          galleryBoards,
          bookmarkChannels,
          openAfterCreate: true,
        });
        if (typeof opts.onCreated === "function") opts.onCreated(res);
      } finally {
        creating = false;
        if (submitBtn.isConnected) submitBtn.disabled = false;
      }
    };

    submitBtn.addEventListener("click", doCreate);
    titleInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        doCreate();
      }
    });

    return { titleInp, submitBtn };
  }

  openMilanoteBoardCreator(opts = {}) {
    document.querySelectorAll("dialog.at-milanote-creator-drawer").forEach((d) => _closeAndRemoveContentDialog(d));
    const scriptItem = opts.scriptItem || null;
    const allScripts = this._cachedData?.contentItems || [];
    const defaultTitle =
      opts.defaultTitle ||
      (scriptItem ? normalizeTitle(scriptItem.isUntitled && scriptItem.firstHeading ? scriptItem.firstHeading : scriptItem.name) : "");

    const dialog = document.createElement("dialog");
    dialog.className = "at-content-inspector-drawer at-milanote-creator-drawer";
    dialog.setAttribute("aria-label", "Create Milanote Creative Board");
    _applyContentDialogTheme(dialog, this.plugin?.settings?.accentPreset);
    _attachContentDialogGuards(dialog);

    const frame = dialog.createDiv({ cls: "at-ci-frame" });
    const head = frame.createDiv({ cls: "at-ci-head" });
    const headRow = head.createDiv({ cls: "at-ci-head-top" });
    const titles = headRow.createDiv({ cls: "at-ci-titles" });
    titles.createDiv({ cls: "at-modal-eyebrow", text: "MILANOTE STUDIO · .CANVAS" });
    titles.createEl("h2", { cls: "at-ci-title", text: "New Creative Board" });
    const closeX = headRow.createEl("button", {
      cls: "at-ci-close-btn",
      attr: { type: "button", "aria-label": "Close creative board creator" },
    });
    mountAtIcon(closeX, "close", { size: 14 });
    closeX.addEventListener("click", () => _closeAndRemoveContentDialog(dialog));

    const body = frame.createDiv({ cls: "at-ci-body" });
    body.createDiv({
      cls: "at-milanote-lead",
      text: "Start from a visual workspace instead of a blank canvas. Optionally embed a Gallery Moodboard and Bookmark Channel straight into the .canvas.",
    });

    const controls = this._mountMilanoteCreatorControls(body, {
      scriptItem,
      allScripts,
      defaultTitle,
      defaultTemplate: opts.defaultTemplate || "video-production",
      submitLabel: scriptItem ? "Create & Link Board" : "Create & Open Board",
      onCancel: () => _closeAndRemoveContentDialog(dialog),
      onCreated: () => _closeAndRemoveContentDialog(dialog),
    });

    _showContentDialog(dialog);
    setTimeout(() => controls?.titleInp?.focus?.(), 35);
  }

  _renderCardShotHairline(parent, item) {
    if (!item || !item.path || typeof CORE.parseContentShotList !== "function") return;
    const rawBody = this._scriptMetaCache?.get(item.path)?.rawBody || "";
    if (!rawBody) return;
    const shots = CORE.parseContentShotList(rawBody);
    if (!shots || shots.total <= 0) return;

    const wrap = parent.createDiv({
      cls: `at-card-shot-progress${shots.pct === 100 ? " is-complete" : ""}`,
      attr: {
        "data-shots-done": String(shots.done),
        "data-shots-total": String(shots.total),
        title: `Shot list: ${shots.done}/${shots.total} completed (${shots.pct}%) · Click to inspect`,
      },
    });
    const track = wrap.createDiv({ cls: "at-card-shot-track" });
    const fill = track.createDiv({ cls: "at-card-shot-fill" });
    fill.style.width = `${shots.pct}%`;
    wrap.createSpan({
      cls: "at-card-shot-label",
      text: `${shots.done}/${shots.total} shots`,
    });
    wrap.addEventListener("click", (e) => {
      e.stopPropagation();
      this.openScriptInspector(item, { focusSection: "shots" });
    });
  }

  /**
   * Right-Docked 440px Slide-Over Script Inspector Drawer (Wave 13 — replaces center modal clutter).
   * Preserves `.modal .at-script-modal`, Mini Calendar trigger (0 raw date inputs),
   * exact <select> ordering (0: Channel, 1: Format, 2: Stage), checkbox bounds (<=16px),
   * Undo toast, and immediate cache-free updates for 100% Pass 1 E2E compatibility!
   */
  openScriptInspector(item, opts = {}) {
    if (!item) return;
    document.querySelectorAll("dialog.at-content-inspector-drawer").forEach((d) => _closeAndRemoveContentDialog(d));

    const canvases = Array.isArray(this._cachedData?.canvases) ? this._cachedData.canvases : [];
    const displayTitle = normalizeTitle(item.isUntitled && item.firstHeading ? item.firstHeading : item.name);
    const configuredChannels =
      Array.isArray(this.plugin.settings.channels) && this.plugin.settings.channels.length > 0
        ? this.plugin.settings.channels
        : DEFAULT_CHANNELS;
    const df = this.plugin?.settings?.dateFormat || "MMM D";
    const weekStartsOn = this.plugin?.settings?.weekStartsOn || "sunday";
    const shiftEnter =
      typeof AT_SHIFT_ENTER !== "undefined"
        ? AT_SHIFT_ENTER
        : (typeof obsidianMod !== "undefined" && obsidianMod?.Platform?.isMacOS) || /mac/i.test(navigator?.platform || "")
        ? "⇧↵"
        : "Shift+Enter";

    const dialog = document.createElement("dialog");
    dialog.className = "at-content-inspector-drawer modal atelier-modal";
    dialog.setAttribute("aria-label", `Script inspector for ${displayTitle}`);
    _applyContentDialogTheme(dialog, this.plugin?.settings?.accentPreset);
    _attachContentDialogGuards(dialog);

    const frame = dialog.createDiv({ cls: "at-ci-frame at-script-modal" });

    // 1. Sticky Drawer Header
    const head = frame.createDiv({ cls: "at-ci-head" });
    const headTop = head.createDiv({ cls: "at-ci-head-top" });
    const headTitles = headTop.createDiv({ cls: "at-ci-titles" });
    headTitles.createDiv({ cls: "at-modal-eyebrow", text: "CONTENT STUDIO · INSPECTOR" });
    const titleHeading = headTitles.createEl("h2", { cls: "at-ci-title", text: displayTitle });
    const closeBtn = headTop.createEl("button", {
      cls: "at-ci-close-btn",
      attr: { type: "button", "aria-label": "Close script inspector" },
    });
    mountAtIcon(closeBtn, "close", { size: 14 });
    closeBtn.addEventListener("click", () => _closeAndRemoveContentDialog(dialog));

    const headSub = head.createDiv({ cls: "at-ci-head-sub" });
    const dur = CORE.estimateSpeakDuration(item.wordCount, item.format);
    const readiness = CORE.computeScriptReadiness(item);
    const metaStrip = headSub.createDiv({ cls: "at-ci-meta-strip" });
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

    const quickBtns = headSub.createDiv({ cls: "at-ci-quick-acts" });
    const tpBtn = quickBtns.createEl("button", {
      cls: "at-mini-btn at-ci-teleprompter-btn",
      attr: { type: "button", title: `Open Teleprompter (${shiftEnter})` },
    });
    setAtButtonContent(tpBtn, "play", "Teleprompter", { size: 11.5 });
    tpBtn.addEventListener("click", () => {
      _closeAndRemoveContentDialog(dialog);
      this.openTeleprompterModal(item, "teleprompter");
    });

    const openNoteBtn = quickBtns.createEl("button", {
      cls: "at-mini-btn at-ci-open-note-btn",
      attr: { type: "button", title: "Open Script Note in Obsidian" },
    });
    setAtButtonContent(openNoteBtn, "arrow-up-right", "Open Note", { iconPos: "right", size: 11.5 });
    openNoteBtn.addEventListener("click", () => {
      _closeAndRemoveContentDialog(dialog);
      this.openPath(item.path, true);
    });

    // 2. Scrollable Drawer Body
    const body = frame.createDiv({ cls: "at-ci-body" });

    // Custom Cover Preview & Quick Picker Strip
    let liveCover = String(item.cover || "").trim();
    let liveCoverPos = typeof CORE.parseCoverPosition === "function"
      ? CORE.parseCoverPosition(item.coverPosition)
      : 50;
    const coverBox = body.createDiv({ cls: "at-ci-cover-box" });
    const renderInspectorCover = () => {
      coverBox.empty();
      const resolved = this.plugin?.resolveCoverSource?.(liveCover, liveCoverPos) || { kind: "none" };
      const hasCustom = resolved.kind !== "none";
      coverBox.toggleClass("has-cover", hasCustom);
      if (typeof this._stampOpticalCoverAttrs === "function") {
        this._stampOpticalCoverAttrs(coverBox, { surface: "script", hasImage: hasCustom, loupe: false });
      }
      if (resolved.kind === "gradient") {
        coverBox.style.backgroundImage = resolved.cssBackground;
        coverBox.style.backgroundPosition = "center";
      } else if (resolved.kind === "image") {
        coverBox.style.backgroundImage = resolved.cssBackground;
        coverBox.style.backgroundPosition = `center ${resolved.position}%`;
      } else if (
        typeof CORE !== "undefined" &&
        typeof CORE.buildOpticalFallbackCover === "function" &&
        this.plugin?.settings?.opticalCoverStyle !== "clean"
      ) {
        const fbSvg = CORE.buildOpticalFallbackCover(
          {
            title: normalizeTitle(displayTitle),
            category: String(item.status || "script").replace(/-/g, " "),
            badge: "",
            kind: "script",
          },
          { aspect: "cinema", accentHex: this.plugin?.getActivePaletteTokens?.()?.accent || "" }
        );
        coverBox.style.backgroundImage = fbSvg.cssBackground;
        coverBox.style.backgroundPosition = "center";
        coverBox.dataset.atOpticalFallback = "1";
      } else {
        coverBox.style.backgroundImage = "";
        coverBox.style.backgroundPosition = "center";
      }
      const overlay = coverBox.createDiv({ cls: "at-ci-cover-overlay" });
      const chgB = overlay.createEl("button", {
        cls: "at-ci-cover-btn",
        attr: { type: "button", "data-action": "ci-change-cover" },
      });
      setAtButtonContent(chgB, "image", hasCustom ? "Change cover" : "Add custom cover", { size: 12 });
      chgB.addEventListener("click", () => {
        const targetF = this.app.vault.getAbstractFileByPath(item.path) || item.file;
        if (!targetF) return;
        this.plugin.openCoverPickerModal(targetF, {
          title: normalizeTitle(titleInp?.value?.trim() || displayTitle),
          currentCover: liveCover,
          currentPosition: liveCoverPos,
          originView: this,
          pulseKey: `script:${targetF.path}`,
          onSaved: ({ cover, coverPosition }) => {
            liveCover = cover || "";
            liveCoverPos = coverPosition ?? 50;
            item.cover = liveCover;
            item.coverPosition = liveCoverPos;
            if (coverBox.isConnected) renderInspectorCover();
          },
        });
      });
      if (hasCustom) {
        const rmB = overlay.createEl("button", {
          cls: "at-ci-cover-btn is-danger",
          text: "Remove",
          attr: { type: "button", "data-action": "ci-remove-cover" },
        });
        rmB.addEventListener("click", async () => {
          const targetF = this.app.vault.getAbstractFileByPath(item.path) || item.file;
          if (!targetF) return;
          await this.plugin.setNoteCover(targetF, "", 50, {
            originView: this,
            pulseKey: `script:${targetF.path}`,
          });
          liveCover = "";
          liveCoverPos = 50;
          item.cover = "";
          item.coverPosition = 50;
          new Notice("Cover removed.");
          if (coverBox.isConnected) renderInspectorCover();
        });
      }
    };
    renderInspectorCover();

    // Editable Title
    const titleField = body.createDiv({ cls: "at-ci-field" });
    titleField.createEl("label", { text: "Title" });
    const titleInp = titleField.createEl("input", {
      cls: "at-ci-inp at-ci-title-inp",
      type: "text",
      attr: { "data-field": "title" },
    });
    titleInp.value = item.isUntitled && item.firstHeading ? item.firstHeading : item.name;
    titleInp.addEventListener("input", () => {
      titleHeading.setText(normalizeTitle(titleInp.value.trim() || item.name));
    });

    // Channel (select #0) + Format (select #1)
    const rowChFmt = body.createDiv({ cls: "at-ci-grid-2" });
    const chCol = rowChFmt.createDiv({ cls: "at-ci-field" });
    chCol.createEl("label", { text: "Channel" });
    const chSel = chCol.createEl("select", { cls: "at-ci-sel", attr: { "data-field": "channel", "aria-label": "Channel" } });
    for (const ch of configuredChannels) {
      chSel.createEl("option", { value: ch.id, text: ch.name });
    }
    chSel.value = configuredChannels.some((c) => c.id === item.channel) ? item.channel : configuredChannels[0].id;

    const fmtCol = rowChFmt.createDiv({ cls: "at-ci-field" });
    fmtCol.createEl("label", { text: "Format" });
    const fmtSel = fmtCol.createEl("select", { cls: "at-ci-sel", attr: { "data-field": "format", "aria-label": "Format" } });
    fmtSel.createEl("option", { value: "longform", text: "Longform" });
    fmtSel.createEl("option", { value: "short", text: "Short" });
    fmtSel.value = item.format === "short" ? "short" : "longform";

    // Stage Pills + Synced Stage Select (select #2 — 100% Pass 1 selectOption compatible!)
    const stageCard = body.createDiv({ cls: "at-ci-card at-ci-stage-block" });
    const stageHead = stageCard.createDiv({ cls: "at-ci-stage-head" });
    stageHead.createEl("label", { cls: "at-ci-card-label", text: "Production Stage" });
    const stageSel = stageHead.createEl("select", {
      cls: "at-ci-stage-sync-sel",
      attr: { "data-field": "stage", "aria-label": "Production Stage" },
    });
    for (const st of _CONTENT_STAGE_OPTIONS) {
      stageSel.createEl("option", { value: st.id, text: st.selectLabel });
    }
    stageSel.value = CORE.CANONICAL_STAGES.includes(item.status) ? item.status : "idea";

    const stagePillsWrap = stageCard.createDiv({
      cls: "at-ci-stage-pills",
      attr: { role: "radiogroup", "aria-label": "Content stage" },
    });
    const stagePillRefs = [];
    const syncStagePills = () => {
      const curVal = stageSel.value;
      for (const [sid, pillBtn] of stagePillRefs) {
        const active = sid === curVal;
        pillBtn.toggleClass("active", active);
        pillBtn.setAttribute("aria-checked", active ? "true" : "false");
      }
    };
    for (const st of _CONTENT_STAGE_OPTIONS) {
      const pill = stagePillsWrap.createEl("button", {
        cls: `at-ci-stage-pill stage-${st.id}${stageSel.value === st.id ? " active" : ""}`,
        text: st.label,
        attr: {
          type: "button",
          role: "radio",
          "data-stage": st.id,
          "aria-checked": stageSel.value === st.id ? "true" : "false",
        },
      });
      pill.addEventListener("click", () => {
        if (stageSel.value === st.id) return;
        stageSel.value = st.id;
        this.plugin.playSound?.("click");
        syncStagePills();
        stageSel.dispatchEvent(new Event("change"));
      });
      stagePillRefs.push([st.id, pill]);
    }
    stageSel.addEventListener("change", syncStagePills);

    // Shoot / Publish Date (Mini Calendar Trigger — 0 raw visible <input type="date">!)
    const dateSection = body.createDiv({ cls: "at-ci-date-section" });
    const dueField = dateSection.createDiv({ cls: "at-ed-field at-ci-field" });
    const scriptCalHost = dateSection.createDiv({ cls: "at-ed-cal-host" });
    let dueInp = null;
    if (typeof buildAtelierDateControl === "function") {
      const dueCtrl = buildAtelierDateControl(dueField, scriptCalHost, {
        label: "Shoot / Publish Date",
        placeholder: "No date",
        value: item.due || "",
        fieldKey: "due",
        dateFormat: df,
        weekStartsOn,
      });
      dueInp = dueCtrl.input;
    } else {
      dueField.createEl("label", { text: "Shoot / Publish Date" });
      dueInp = dueField.createEl("input", { cls: "at-ci-inp", type: "text", placeholder: "YYYY-MM-DD" });
      dueInp.value = item.due || "";
    }

    // 3. Inline Shot List / Production Checklist (live Markdown sync without leaving Studio!)
    const shotCard = body.createDiv({ cls: "at-ci-card at-ci-shotlist-section" });
    const shotHead = shotCard.createDiv({ cls: "at-ci-card-head" });
    shotHead.createSpan({ cls: "at-ci-card-label", text: "Shot List" });
    const shotBadge = shotHead.createSpan({ cls: "at-ci-shot-count", text: "0 shots" });

    const shotTrack = shotCard.createDiv({ cls: "at-ci-shot-track" });
    const shotFill = shotTrack.createDiv({ cls: "at-ci-shot-fill" });

    const shotListEl = shotCard.createDiv({ cls: "at-ci-shot-list" });
    const shotAddRow = shotCard.createDiv({ cls: "at-ci-shot-add-row" });
    const shotAddInp = shotAddRow.createEl("input", {
      cls: "at-ci-inp at-ci-shot-add-inp",
      type: "text",
      placeholder: "Add shot or B-roll cue…",
      attr: { "aria-label": "Add shot list item" },
    });
    const shotAddBtn = shotAddRow.createEl("button", {
      cls: "at-mini-btn at-ci-shot-add-btn",
      text: "+ Add",
      attr: { type: "button" },
    });

    const scriptFileRef = item.file || (item.path ? this.app.vault.getAbstractFileByPath(item.path) : null);
    let liveMdBody = this._scriptMetaCache?.get(item.path)?.rawBody || "";
    let shotMutating = false;

    const updateScriptBodyCache = (nextMd) => {
      liveMdBody = nextMd;
      if (item.path && this._scriptMetaCache) {
        const prev = this._scriptMetaCache.get(item.path);
        const mtime = scriptFileRef?.stat?.mtime || prev?.mtime || Date.now();
        this._scriptMetaCache.set(item.path, {
          mtime,
          parsedFm: prev?.parsedFm || CORE.parseFrontmatter(nextMd),
          rawBody: nextMd,
        });
      }
    };

    const renderShotList = () => {
      shotListEl.empty();
      const parsed =
        typeof CORE.parseContentShotList === "function"
          ? CORE.parseContentShotList(liveMdBody)
          : { total: 0, done: 0, pct: 0, items: [] };

      shotBadge.setText(parsed.total > 0 ? `${parsed.done}/${parsed.total} · ${parsed.pct}%` : "No shots yet");
      shotTrack.style.display = parsed.total > 0 ? "" : "none";
      shotFill.style.width = `${parsed.pct}%`;
      shotFill.toggleClass("is-complete", parsed.total > 0 && parsed.pct === 100);

      if (parsed.items.length === 0) {
        shotListEl.createDiv({
          cls: "at-ci-shot-empty",
          text: "Capture A-roll, B-roll, or cutaway cues directly into this script.",
        });
        return;
      }

      for (const shot of parsed.items) {
        const row = shotListEl.createEl("label", {
          cls: `at-ci-shot-row${shot.done ? " is-done" : ""}`,
        });
        const cb = row.createEl("input", {
          cls: "at-ci-shot-chk",
          type: "checkbox",
          attr: { "data-shot-index": String(shot.index) },
        });
        cb.checked = Boolean(shot.done);
        row.createSpan({ cls: "at-ci-shot-text", text: shot.text });
        cb.addEventListener("change", async () => {
          if (shotMutating || !scriptFileRef) return;
          shotMutating = true;
          try {
            let nextMd = liveMdBody;
            this.plugin.recordSelfWrite(scriptFileRef.path);
            await this.app.vault.process(scriptFileRef, (content) => {
              nextMd = CORE.toggleContentChecklistItem(content, shot.index);
              return nextMd;
            });
            updateScriptBodyCache(nextMd);
            this.plugin.playSound?.(cb.checked ? "complete" : "click");
            renderShotList();
            await this.plugin.dispatchMutation({
              paths: [scriptFileRef.path],
              originView: this,
              pulseKey: `script:${scriptFileRef.path}`,
            });
          } finally {
            shotMutating = false;
          }
        });
      }
    };

    const handleAddShot = async () => {
      const val = shotAddInp.value.trim();
      if (!val || shotMutating || !scriptFileRef) return;
      shotMutating = true;
      shotAddBtn.disabled = true;
      try {
        let nextMd = liveMdBody;
        this.plugin.recordSelfWrite(scriptFileRef.path);
        await this.app.vault.process(scriptFileRef, (content) => {
          nextMd = CORE.appendContentShotItem(content, val);
          return nextMd;
        });
        updateScriptBodyCache(nextMd);
        shotAddInp.value = "";
        this.plugin.playSound?.("create");
        renderShotList();
        await this.plugin.dispatchMutation({
          paths: [scriptFileRef.path],
          originView: this,
          pulseKey: `script:${scriptFileRef.path}`,
        });
      } finally {
        shotMutating = false;
        if (shotAddBtn.isConnected) shotAddBtn.disabled = false;
      }
    };

    shotAddBtn.addEventListener("click", handleAddShot);
    shotAddInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        handleAddShot();
      }
    });

    renderShotList();
    if (scriptFileRef) {
      this.app.vault
        .read(scriptFileRef)
        .then((fresh) => {
          if (!dialog.isConnected) return;
          if (typeof fresh === "string" && fresh !== liveMdBody) {
            updateScriptBodyCache(fresh);
            renderShotList();
          }
        })
        .catch(() => {});
    }

    // 4. Milanote Production Canvas Section (all <select>s here are index 3+!)
    const canvasCard = body.createDiv({ cls: "at-ci-card at-ci-canvas-section" });
    const cvHead = canvasCard.createDiv({ cls: "at-ci-card-head" });
    cvHead.createSpan({ cls: "at-ci-card-label", text: "Production Canvas · Milanote" });

    let milanoteBuilderOpen = !item.linkedCanvas;
    const toggleBuilderBtn = cvHead.createEl("button", {
      cls: "at-sec-link at-ci-milanote-toggle",
      text: milanoteBuilderOpen ? "Hide Templates" : "+ Creative Board",
      attr: { type: "button" },
    });

    if (item.linkedCanvas) {
      const pairedBar = canvasCard.createDiv({ cls: "at-ci-paired-canvas" });
      const pInfo = pairedBar.createDiv({ cls: "at-ci-paired-info" });
      pInfo.createSpan({ cls: "at-ci-paired-name", text: normalizeTitle(item.linkedCanvas.name) });
      pInfo.createSpan({
        cls: "at-panel-meta",
        text: item.linkedCanvas.nodeCount > 0 ? `${item.linkedCanvas.nodeCount} cards` : "Blank canvas",
      });
      const openCvBtn = pairedBar.createEl("button", {
        cls: "at-action-btn accent at-ci-open-canvas-btn",
        attr: { type: "button" },
      });
      setAtButtonContent(openCvBtn, "arrow-up-right", "Open Canvas", { iconPos: "right", size: 12 });
      openCvBtn.addEventListener("click", () => {
        _closeAndRemoveContentDialog(dialog);
        this.openPath(item.linkedCanvas.path, true);
      });
    }

    const milanoteHost = canvasCard.createDiv({ cls: "at-ci-milanote-host" });
    milanoteHost.style.display = milanoteBuilderOpen ? "flex" : "none";
    this._mountMilanoteCreatorControls(milanoteHost, {
      compact: true,
      scriptItem: item,
      defaultTitle: displayTitle,
      defaultTemplate: "video-production",
      submitLabel: item.linkedCanvas ? "Generate New Board" : "Create Production Canvas",
      onCreated: () => _closeAndRemoveContentDialog(dialog),
    });

    toggleBuilderBtn.addEventListener("click", () => {
      milanoteBuilderOpen = !milanoteBuilderOpen;
      milanoteHost.style.display = milanoteBuilderOpen ? "flex" : "none";
      toggleBuilderBtn.setText(milanoteBuilderOpen ? "Hide Templates" : "+ Creative Board");
    });

    // Existing Canvas pairing selector (select index 5+, keeps manual re-link / unlink clean)
    const linkExistingRow = canvasCard.createDiv({ cls: "at-ci-link-existing" });
    linkExistingRow.createEl("label", { text: "Linked .canvas" });
    const sbWrap = linkExistingRow.createDiv({ cls: "at-script-inline-ctrl" });
    const sbSel = sbWrap.createEl("select", { cls: "at-ci-sel", attr: { "aria-label": "Linked storyboard canvas" } });
    sbSel.createEl("option", { value: "", text: "None" });
    const sortedCanvases = canvases.slice().sort((a, b) => {
      const aSug = item.suggestedCanvas && a.path === item.suggestedCanvas.path ? -1 : 0;
      const bSug = item.suggestedCanvas && b.path === item.suggestedCanvas.path ? -1 : 0;
      if (aSug !== bSug) return aSug - bSug;
      return (b.nodeCount || 0) - (a.nodeCount || 0) || a.name.localeCompare(b.name);
    });
    for (const cv of sortedCanvases) {
      const isSug = !item.linkedCanvas && item.suggestedCanvas && cv.path === item.suggestedCanvas.path;
      const shotsTxt = cv.nodeCount > 0 ? ` · ${cv.nodeCount} cards` : " · Blank";
      sbSel.createEl("option", {
        value: cv.path,
        text: `${isSug ? "★ " : ""}${cv.name}${shotsTxt}`,
      });
    }
    if (item.linkedCanvas?.path) sbSel.value = item.linkedCanvas.path;

    // 5. Pin + Canonical Folder Bar
    const pinRow = body.createEl("label", { cls: "at-ci-pin-row" });
    const pinChk = pinRow.createEl("input", { cls: "at-ci-chk", type: "checkbox" });
    const pinnedList = Array.isArray(this.plugin.settings.pinnedContentPaths)
      ? this.plugin.settings.pinnedContentPaths
      : [];
    pinChk.checked = Boolean(item.pinned || item.isPinned || pinnedList.includes(item.path));
    pinRow.createSpan({ text: "Pin to Home Studio" });

    const locBar = body.createDiv({ cls: "at-script-loc-bar at-ci-loc-bar" });
    const locText = locBar.createSpan({ cls: "at-script-loc-path" });
    const moveChkWrap = locBar.createEl("label", { cls: "at-script-move-toggle" });
    const moveChk = moveChkWrap.createEl("input", { cls: "at-ci-chk", type: "checkbox" });
    const moveLbl = moveChkWrap.createSpan({ text: "Move to canonical folder" });

    const normFolder = (dir) => String(dir || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
    const rawItemFolder =
      item.folder || (item.path && item.path.includes("/") ? item.path.slice(0, item.path.lastIndexOf("/")) : "");
    const curFolder = normFolder(rawItemFolder);
    const curFolderLower = curFolder.toLowerCase();
    const curParentLeafLower = curFolderLower.includes("/") ? curFolderLower.slice(curFolderLower.lastIndexOf("/") + 1) : curFolderLower;

    const syncLocBar = () => {
      const targetFolder = normFolder(
        CORE.resolveCanonicalScriptFolder(chSel.value, fmtSel.value, this.plugin?.settings)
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

    // 6. Progressive Disclosure: Series & Obsidian-Safe Tags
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

    const metaDetails = body.createEl("details", { cls: "at-ci-details" });
    if (hadInvalidScriptTags || item.series) metaDetails.open = true;
    const metaSum = metaDetails.createEl("summary", { cls: "at-ci-details-sum" });
    const sumLeft = metaSum.createDiv({ cls: "at-ci-details-left" });
    mountAtIcon(sumLeft, "chevron-right", { size: 12, cls: "at-ci-details-caret" });
    sumLeft.createSpan({ text: "Series & Tags" });
    if (initialRawTags.length > 0) {
      metaSum.createSpan({ cls: "at-ci-shot-count", text: `${initialRawTags.length} tag${initialRawTags.length === 1 ? "" : "s"}` });
    }
    const metaBody = metaDetails.createDiv({ cls: "at-ci-details-body" });

    const seriesField = metaBody.createDiv({ cls: "at-ci-field" });
    seriesField.createEl("label", { text: "Series" });
    const seriesInp = seriesField.createEl("input", {
      cls: "at-ci-inp",
      type: "text",
      placeholder: "Optional (e.g., Studio Lab, Deep Dives)",
    });
    seriesInp.value = item.series || "";

    let scriptTagsCtrl = null;
    if (typeof mountAtelierTagInput === "function") {
      scriptTagsCtrl = mountAtelierTagInput(metaBody, {
        label: hadInvalidScriptTags ? "Tags (auto-cleaning invalid tags on save)" : "Tags (comma-separated)",
        placeholder: "edc, minimal-tech, sony-a7cii",
        value: initialRawTags,
        inputCls: "at-ci-inp",
        numericPrefix: "tag-",
        ariaLabel: "Script Tags",
        onEnter: () => commit(),
      });
    }

    // 7. Sticky Drawer Footer (Safe 2-step Trash + Cancel + Save Changes)
    const foot = frame.createDiv({ cls: "at-ci-foot" });
    const leftActs = foot.createDiv({ cls: "at-top-actions" });
    let confirmTrash = false;
    const trashBtn = leftActs.createEl("button", {
      cls: "at-action-btn at-btn-danger",
      text: "Trash",
      attr: { type: "button", title: "Move script note safely to Trash" },
    });
    trashBtn.addEventListener("click", async () => {
      if (!confirmTrash) {
        confirmTrash = true;
        trashBtn.setText("Confirm Trash?");
        setTimeout(() => {
          if (trashBtn.isConnected) {
            confirmTrash = false;
            trashBtn.setText("Trash");
          }
        }, 3500);
        return;
      }
      const f = this.app.vault.getAbstractFileByPath(item.path);
      if (f) {
        this.plugin.recordSelfWrite(item.path);
        await this.app.vault.trash(f, true);
        _closeAndRemoveContentDialog(dialog);
        await this.plugin.dispatchMutation({ paths: [item.path], originView: this, force: true });
        new Notice(`Moved "${item.name}" to Trash.`);
      }
    });

    const rightActs = foot.createDiv({ cls: "at-top-actions" });
    const cancelBtn = rightActs.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
    cancelBtn.addEventListener("click", () => _closeAndRemoveContentDialog(dialog));
    const saveBtn = rightActs.createEl("button", { cls: "mod-cta", text: "Save Changes", attr: { type: "button" } });

    let saving = false;
    const commit = async () => {
      if (saving) return;
      saving = true;
      saveBtn.disabled = true;
      try {
        const nextTitle = titleInp.value.trim();
        const selectedCv = canvases.find((c) => c.path === sbSel.value) || null;
        const targetFolder = moveChk.checked
          ? CORE.resolveCanonicalScriptFolder(chSel.value, fmtSel.value, this.plugin?.settings)
          : "";
        const nextTags = scriptTagsCtrl ? scriptTagsCtrl.getTags() : initialRawTags;
        const tagsChanged =
          Boolean(scriptTagsCtrl) &&
          (hadInvalidScriptTags || nextTags.join("|") !== initialRawTags.join("|"));

        await this.updateScriptMetadata(item, {
          newTitle: nextTitle && nextTitle !== item.name ? nextTitle : "",
          channel: chSel.value,
          format: fmtSel.value,
          status: stageSel.value,
          due: dueInp ? dueInp.value.trim() : item.due || "",
          series: seriesInp.value.trim(),
          storyboard: selectedCv ? `[[${selectedCv.name}.canvas]]` : "",
          pinned: pinChk.checked,
          moveToFolder: targetFolder,
        });

        // Dual-sync the .canvas JSON file node so Note <-> Canvas stay bidirectionally linked
        const resolvedNotePath = targetFolder
          ? `${targetFolder}/${(nextTitle || item.name).replace(/[\\/:*?"<>|]/g, "").trim()}.md`
          : nextTitle && nextTitle !== item.name
          ? `${item.folder ? `${item.folder}/` : ""}${nextTitle.replace(/[\\/:*?"<>|]/g, "").trim()}.md`
          : item.path;
        const noteAf = this.app.vault.getAbstractFileByPath(resolvedNotePath) || this.app.vault.getAbstractFileByPath(item.path) || item.file;
        const prevCvFile = item.linkedCanvas?.path ? this.app.vault.getAbstractFileByPath(item.linkedCanvas.path) : null;
        const nextCvFile = selectedCv?.path ? this.app.vault.getAbstractFileByPath(selectedCv.path) : null;
        if (noteAf && nextCvFile && typeof this.plugin?.linkNoteAndCanvas === "function") {
          await this.plugin.linkNoteAndCanvas(noteAf, nextCvFile, { originView: this, silent: true });
        } else if (noteAf && prevCvFile && !nextCvFile && typeof this.plugin?.unlinkNoteAndCanvas === "function") {
          await this.plugin.unlinkNoteAndCanvas(noteAf, prevCvFile, { originView: this, silent: true });
        }

        if (tagsChanged) {
          const cleanName = nextTitle ? nextTitle.replace(/[\\/:*?"<>|]/g, "").trim() : item.name;
          const destFolder = targetFolder || item.folder;
          const resolvedPath = destFolder ? `${destFolder}/${cleanName}.md` : `${cleanName}.md`;
          const targetFile =
            this.app.vault.getAbstractFileByPath(resolvedPath) ||
            this.app.vault.getAbstractFileByPath(item.path) ||
            item.file;
          if (targetFile && this.app.fileManager?.processFrontMatter) {
            this.plugin.recordSelfWrite(targetFile.path);
            await this.app.fileManager.processFrontMatter(targetFile, (fm) => {
              if (nextTags.length > 0) fm.tags = nextTags;
              else delete fm.tags;
            });
            await this.plugin.dispatchMutation({
              paths: [targetFile.path],
              originView: this,
              force: true,
              fmPatches: { [targetFile.path]: { tags: nextTags } },
            });
          }
        }
        _closeAndRemoveContentDialog(dialog);
      } finally {
        saving = false;
        if (saveBtn.isConnected) saveBtn.disabled = false;
      }
    };

    saveBtn.addEventListener("click", commit);
    titleInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
      }
    });
    seriesInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commit();
      }
    });

    _showContentDialog(dialog);
    setTimeout(() => {
      if (opts.focusSection === "shots") shotAddInp.focus();
      else titleInp.focus();
    }, 35);
  }

  _closeContentPopovers() {
    if (typeof this._contentPopoverCleanup === "function") {
      try {
        this._contentPopoverCleanup();
      } catch (_) {}
      this._contentPopoverCleanup = null;
    }
    document.querySelectorAll(".at-content-popover").forEach((el) => el.remove());
    this._contentPopoverAnchor = null;
  }

  _openContentPopover(anchorBtn, cls, ariaLabel, buildBody, opts = {}) {
    const wasSame = this._contentPopoverAnchor === anchorBtn && document.querySelector(`.at-content-popover.${cls}`);
    this._closeContentPopovers();
    if (wasSame) return null;

    const pop = document.body.createDiv({
      cls: `at-content-popover ${cls}`,
      attr: { role: "dialog", "aria-label": ariaLabel },
    });
    _applyContentDialogTheme(pop, this.plugin?.settings?.accentPreset);
    anchorBtn?.setAttribute?.("aria-expanded", "true");
    this._contentPopoverAnchor = anchorBtn;

    const close = () => {
      this._closeContentPopovers();
      anchorBtn?.setAttribute?.("aria-expanded", "false");
    };

    buildBody(pop, close);

    const place = () => {
      if (!pop.isConnected || !anchorBtn?.isConnected) return;
      const r = anchorBtn.getBoundingClientRect();
      const pw = pop.offsetWidth || 220;
      const ph = pop.offsetHeight || 180;
      const margin = 10;
      let left = opts.align === "right" ? r.right - pw : r.left;
      left = Math.max(margin, Math.min(left, window.innerWidth - pw - margin));
      let top = r.bottom + 6;
      if (top + ph > window.innerHeight - margin && r.top - ph - 6 > margin) {
        top = r.top - ph - 6;
      }
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;
    };
    place();
    requestAnimationFrame(place);

    const onPointerDown = (e) => {
      if (!pop.isConnected) return close();
      if (pop.contains(e.target) || anchorBtn.contains(e.target)) return;
      close();
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        close();
        anchorBtn?.focus?.();
      }
    };
    const onResize = () => place();

    const attachTimer = setTimeout(() => {
      if (!pop.isConnected) return;
      document.addEventListener("pointerdown", onPointerDown, true);
      document.addEventListener("keydown", onKeyDown, true);
      window.addEventListener("resize", onResize);
    }, 0);

    this._contentPopoverCleanup = () => {
      clearTimeout(attachTimer);
      document.removeEventListener("pointerdown", onPointerDown, true);
      document.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onResize);
      anchorBtn?.setAttribute?.("aria-expanded", "false");
      if (pop.isConnected) pop.remove();
    };
    return pop;
  }

  // Clean 1–2 line editorial snippet from a script's hook (CORE.extractCleanSnippet when available).
  _contentSnippet(item) {
    const raw = String(item?.hook || "").trim();
    if (!raw || item?.isTemplateStub) return "";
    let out = "";
    if (typeof CORE.extractCleanSnippet === "function") {
      try {
        out = String(CORE.extractCleanSnippet(raw, 140) || "").trim();
      } catch (_) {
        out = "";
      }
    }
    if (!out) {
      out = raw
        .replace(/^---[\s\S]*?---\s*/, "")
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/!?\[\[([^\]|]+)(?:\|([^\]]*))?\]\]/g, (_m, a, b) => b || a)
        .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
        .replace(/<[^>]+>/g, " ")
        .replace(/^\s*#+\s+/gm, "")
        .replace(/\s\^[\w-]+\s*$/gm, "")
        .replace(/[*_`>~]+/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (out.length > 140) out = `${out.slice(0, 137).trimEnd()}…`;
    }
    const title = String(item?.name || "").trim().toLowerCase();
    return out && out.toLowerCase() !== title ? out : "";
  }

  // Scannable 1-line ledger rows for Studio → List (title, channel, stage, duration, storyboard, hover actions).
  _renderContentLedgerRows(host, items, ctx = {}) {
    const { chById = {}, displayTitleFor = null, nextStageMap = {}, shiftEnter = "" } = ctx;
    items.forEach((item, idx) => {
      const title = typeof displayTitleFor === "function" ? displayTitleFor(item) : normalizeTitle(item.name);
      const stage = String(item.status || "idea");
      const dur = CORE.estimateSpeakDuration(item.wordCount, item.format);
      const isPulsed = this._pulseKey === `script:${item.path}`;
      const row = host.createDiv({
        cls: `at-ledger-row${idx === this.studioKbIdx ? " kb-active" : ""}${isPulsed ? " at-pulse-copper" : ""}`,
        attr: { role: "listitem", tabindex: "0", "data-card-kind": "script", "data-stage": stage, title: item.path },
      });

      const stageCell = row.createSpan({ cls: "at-ledger-stage", attr: { "data-stage": stage } });
      stageCell.createSpan({ cls: "at-ledger-stage-dot", attr: { "aria-hidden": "true" } });
      stageCell.createSpan({ cls: "at-ledger-stage-lbl", text: stage.replace(/-/g, " ") });

      const main = row.createDiv({ cls: "at-ledger-main" });
      main.createSpan({ cls: "at-ledger-title", text: title });
      const snip = this._contentSnippet(item);
      if (snip) main.createSpan({ cls: "at-ledger-snippet", text: snip });

      const chCfg = chById[item.channel] || null;
      const chCell = row.createSpan({ cls: "at-ledger-channel" });
      chCell.createSpan({ text: chCfg ? chCfg.name : String(item.channel || "").replace(/_/g, " ") });
      if (item.format === "short" && item.channel !== "shorts") {
        chCell.createSpan({ cls: "at-format-badge short", text: "SHORT" });
      }

      row.createSpan({
        cls: `at-ledger-dur${dur.overShortLimit ? " warn" : ""}`,
        text: dur.label && !item.isTemplateStub ? dur.label : "—",
        attr: item.wordCount > 0 ? { title: `${item.wordCount.toLocaleString()} words` } : {},
      });

      const boardCell = row.createSpan({ cls: "at-ledger-board" });
      if (item.linkedCanvas) {
        const shots = item.linkedCanvas.nodeCount > 0 ? ` · ${item.linkedCanvas.nodeCount}` : "";
        const cvBtn = boardCell.createEl("button", {
          cls: "at-ledger-board-btn",
          text: `Canvas${shots}`,
          attr: { type: "button", title: `Open ${item.linkedCanvas.name}.canvas` },
        });
        cvBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openPath(item.linkedCanvas.path, true);
        });
      }

      const acts = row.createDiv({ cls: "at-ledger-acts" });
      const tpBtn = acts.createEl("button", {
        cls: "at-ledger-act at-ledger-tp",
        attr: { type: "button", title: `Teleprompter${shiftEnter ? ` (${shiftEnter})` : ""}`, "aria-label": `Teleprompter for ${title}` },
      });
      mountAtIcon(tpBtn, "play", { size: 11, filled: true });
      tpBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openTeleprompterModal(item, "teleprompter");
      });
      const [nxt, nxtIco, nxtLbl] = nextStageMap[stage] || ["script", "arrow-right", "Script"];
      const advBtn = acts.createEl("button", { cls: "at-ledger-act at-ledger-adv", attr: { type: "button", title: `Move to ${nxtLbl}` } });
      setAtButtonContent(advBtn, nxtIco, nxtLbl, { size: 11 });
      advBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.advanceContentStage(item, nxt);
      });
      const editBtn = acts.createEl("button", {
        cls: "at-ledger-act at-ledger-edit",
        attr: { type: "button", title: "Inspect / Edit Script", "aria-label": `Edit ${title}` },
      });
      mountAtIcon(editBtn, "edit", { size: 11.5 });
      editBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openScriptInspector(item);
      });

      row.addEventListener("click", () => this.openPath(item.path, true));
      row.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" || e.target !== row) return;
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) this.openTeleprompterModal(item, "teleprompter");
        else this.openPath(item.path, true);
      });
    });
  }

  renderStudio(shell, data) {
    this._closeContentPopovers();
    const allScripts = data.contentItems || [];
    const canvases = data.canvases || [];
    const triageItems = data.triageItems || [];
    const triageCount = triageItems.length;
    if (this.contentMode === "triage" && triageCount === 0) {
      this.contentMode = "grid";
    }
    this._visibleStudioItems = [];
    // Ledger mode installs an instance-level keyboard highlighter; every other mode uses the shared one.
    if (Object.prototype.hasOwnProperty.call(this, "syncStudioKbHighlight")) delete this.syncStudioKbHighlight;

    // Core script pool (excludes non-script strategy docs & blank untitled stubs from Studio/Pipeline)
    const studioScripts = allScripts.filter((c) => !c.isNonScriptDoc && !(c.isUntitled && c.isEmptyBody));

    const contentStage = shell.createDiv({
      cls: `at-content-stage at-content-mode-${this.contentMode}`,
      attr: { "data-content-mode": this.contentMode },
    });

    // ROW 1: Single-line Editorial Header — Title | Mode Tabs  ···  One Primary CTA + Quiet Overflow Menu
    const controls = contentStage.createDiv({ cls: "at-content-controls" });
    const sec = controls.createDiv({ cls: "at-sec-head at-content-stage-head" });
    const titleWrap = sec.createDiv({ cls: "at-content-title-wrap" });
    titleWrap.createEl("h2", { cls: "at-sec-title", text: "Content" });

    const seg = titleWrap.createDiv({ cls: "at-seg-group at-content-mode-seg" });
    const modes = [
      ["grid", "Studio", null],
      ["board", "Pipeline", null],
      ["canvases", "Storyboards", canvases.length > 0 ? canvases.length : null],
    ];
    if (triageCount > 0) modes.push(["triage", "Triage", triageCount]);

    for (const [m, label, badge] of modes) {
      const b = seg.createEl("button", {
        cls: `at-seg-btn${this.contentMode === m ? " active" : ""}`,
        attr: { type: "button", "data-content-mode-btn": m },
      });
      b.createSpan({ text: label });
      if (badge !== null) {
        b.createSpan({ cls: "at-mode-count", text: String(badge) });
      }
      b.addEventListener("click", () => {
        this.contentMode = m;
        this.studioKbIdx = -1;
        this.triageLimit = 25;
        this.render({ preserveScroll: false });
      });
    }

    const headActs = sec.createDiv({ cls: "at-top-actions" });
    const isCanvasesMode = this.contentMode === "canvases";
    const isTriageMode = this.contentMode === "triage";
    const allContentBasePath = "1-projects/content/channels/All Content.base";
    const hasAllContentBase = Boolean(this.app.vault.getAbstractFileByPath(allContentBasePath));

    if (isCanvasesMode) {
      const newBoardBtn = headActs.createEl("button", {
        cls: `at-action-btn accent at-milanote-create-btn at-milanote-strip-toggle`,
        attr: {
          type: "button",
          title: "Create a Milanote-inspired visual .canvas board",
          "aria-expanded": this._milanoteStripOpen ? "true" : "false",
          "data-at-primary-capture": "studio",
        },
      });
      if (this._milanoteStripOpen) {
        setAtButtonContent(newBoardBtn, "close", "Close Templates", { size: 12.5, accent: false });
      } else {
        newBoardBtn.setText("+ Creative Board");
      }
      newBoardBtn.addEventListener("click", () => {
        this._milanoteStripOpen = !this._milanoteStripOpen;
        this.plugin.playSound?.("click");
        this.render({ preserveScroll: true });
      });
    } else if (isTriageMode) {
      const organizeBtn = headActs.createEl("button", {
        cls: "at-action-btn accent",
        text: "Organize Scripts",
        attr: { type: "button", "data-at-primary-action": "organize-scripts" },
      });
      organizeBtn.addEventListener("click", () => this.openScriptReorgModal());
    } else {
      const newScriptBtn = headActs.createEl("button", {
        cls: "at-action-btn accent",
        text: "+ New Script",
        attr: { type: "button", "data-at-primary-capture": "studio" },
      });
      newScriptBtn.addEventListener("click", () => this.openQuickCapture({ defaultKind: "idea" }));
    }

    const moreBtn = headActs.createEl("button", {
      cls: `at-content-more-btn${triageCount > 0 ? " has-triage" : ""}`,
      attr: {
        type: "button",
        "aria-label": "More content actions",
        "aria-haspopup": "dialog",
        "aria-expanded": "false",
        title: triageCount > 0 ? `More actions (${triageCount} to organize)` : "More actions",
      },
    });
    headActs.prepend(moreBtn);
    mountAtIcon(moreBtn, "more", { size: 15 });
    moreBtn.createSpan({ cls: "at-content-more-lbl", text: "More" });
    if (triageCount > 0) moreBtn.createSpan({ cls: "at-triage-dot" });
    moreBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this._openContentPopover(
        moreBtn,
        "at-content-more-popover",
        "More content actions",
        (pop, close) => {
          const addItem = (icon, label, onClick, opts = {}) => {
            const btn = pop.createEl("button", {
              cls: `at-cpop-item${opts.cls ? ` ${opts.cls}` : ""}`,
              attr: { type: "button" },
            });
            const icoWrap = btn.createSpan({ cls: "at-cpop-ico" });
            mountAtIcon(icoWrap, icon, { size: 13.5 });
            btn.createSpan({ cls: "at-cpop-lbl", text: label });
            if (opts.meta) btn.createSpan({ cls: "at-cpop-meta", text: opts.meta });
            btn.addEventListener("click", () => {
              close();
              onClick();
            });
          };

          if (isCanvasesMode || isTriageMode) {
            addItem("script", "New Script", () => this.openQuickCapture({ defaultKind: "idea" }));
          } else {
            addItem("canvas", "New Creative Board", () => this.openMilanoteBoardCreator(), {
              cls: "at-milanote-create-btn",
            });
          }
          if (!isTriageMode) {
            addItem("hygiene", "Organize Scripts", () => this.openScriptReorgModal(), {
              meta: triageCount > 0 ? String(triageCount) : "",
            });
          }
          if (hasAllContentBase) {
            addItem("arrow-up-right", "All Content Base", () => this.openPath(allContentBasePath, true));
          }
        },
        { align: "right" }
      );
    });

    const mountContentSearch = (host) => {
      const isExpanded = Boolean(this._contentSearchOpen || (this.scriptQuery && this.scriptQuery.length > 0));
      if (!isExpanded) {
        const trigger = host.createEl("button", {
          cls: "at-content-search-trigger",
          attr: {
            type: "button",
            "aria-label": this.contentMode === "canvases" ? "Search storyboards" : "Search scripts",
            title: this.contentMode === "canvases" ? "Search storyboards" : "Search scripts",
          },
        });
        mountAtIcon(trigger, "search", { size: 13.5 });
        trigger.addEventListener("click", async () => {
          this._contentSearchOpen = true;
          await this.render({ preserveScroll: true });
          const inp = this.contentEl.querySelector(".at-studio-search");
          if (inp) inp.focus();
        });
        return;
      }

      const searchWrap = host.createDiv({ cls: "at-content-search-wrap is-expanded" });
      const searchInp = searchWrap.createEl("input", {
        cls: "at-lib-search at-studio-search",
        type: "search",
        placeholder: this.contentMode === "canvases" ? "Search storyboards..." : "Search scripts...",
        value: this.scriptQuery || "",
      });
      const clearBtn = searchWrap.createEl("button", {
        cls: "at-content-search-clear",
        attr: { type: "button", "aria-label": "Clear and close search", title: "Clear search" },
      });
      mountAtIcon(clearBtn, "close", { size: 11 });
      clearBtn.addEventListener("click", () => {
        this.scriptQuery = "";
        this._contentSearchOpen = false;
        this.scriptLimit = 18;
        this.triageLimit = 25;
        this.render({ preserveScroll: true });
      });
      searchInp.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.preventDefault();
          this.scriptQuery = "";
          this._contentSearchOpen = false;
          this.scriptLimit = 18;
          this.triageLimit = 25;
          this.render({ preserveScroll: true });
        }
      });
      searchInp.addEventListener("blur", () => {
        if (!searchInp.value.trim()) {
          setTimeout(() => {
            if (this._contentSearchOpen && !this.scriptQuery) {
              this._contentSearchOpen = false;
              this.render({ preserveScroll: true });
            }
          }, 140);
        }
      });
      searchInp.addEventListener("input", () => {
        this.scriptQuery = searchInp.value;
        this.scriptLimit = 18;
        this.triageLimit = 25;
        const selStart = searchInp.selectionStart ?? searchInp.value.length;
        const selEnd = searchInp.selectionEnd ?? selStart;
        const expectedTab = this.activeTab;
        const expectedMode = this.contentMode;
        if (this._studioSearchTimer) clearTimeout(this._studioSearchTimer);
        this._studioSearchTimer = setTimeout(async () => {
          this._studioSearchTimer = null;
          if (this.activeTab !== expectedTab || this.contentMode !== expectedMode) return;
          await this.render({ preserveScroll: true });
          const fresh = this.contentEl.querySelector(".at-studio-search");
          if (fresh) {
            fresh.focus();
            try {
              fresh.setSelectionRange(selStart, selEnd);
            } catch (_) {}
          }
        }, 180);
      });
    };

    const configuredChannels =
      Array.isArray(this.plugin.settings.channels) && this.plugin.settings.channels.length > 0
        ? this.plugin.settings.channels
        : DEFAULT_CHANNELS;
    const chById = Object.fromEntries(configuredChannels.map((c) => [c.id, c]));
    const qLower = (this.scriptQuery || "").trim().toLowerCase();
    const contentSearchExpanded = Boolean(this._contentSearchOpen || (this.scriptQuery && this.scriptQuery.length > 0));
    const displayTitleFor = (item) =>
      normalizeTitle(item.isUntitled && item.firstHeading ? item.firstHeading : item.name);

    // MODE 1: STORYBOARD CANVASES (.canvas visual boards + Milanote 1-Click Creative Board Strip)
    if (this.contentMode === "canvases") {
      const activeCount = canvases.filter((c) => (c.nodeCount || 0) > 0).length;
      const blankCount = canvases.length - activeCount;

      if (canvases.length > 0) {
        const cvBar = sec.createDiv({
          cls: `at-content-bar at-canvases-bar${contentSearchExpanded ? " has-expanded-search" : ""}`,
        });
        sec.insertBefore(cvBar, headActs);
        const cvLeft = cvBar.createDiv({ cls: "at-content-bar-left" });
        const { track: cvStrip } = createAtelierRail(cvLeft, {
          axis: "x",
          size: "compact",
          shellCls: "at-strip-rail-shell",
          trackCls: "at-stage-strip",
        });
        const selectCanvasFilter = (cid) => {
          this.canvasFilter = cid;
          this.render({ preserveScroll: true });
        };
        const canvasFilterSelect = cvLeft.createEl("select", {
          cls: "at-stage-select at-canvas-filter-select",
          attr: { "aria-label": "Filter storyboards" },
        });
        for (const [cid, clbl, ccnt] of [
          ["all", "All Boards", canvases.length],
          ["active", "Active", activeCount],
          ["blank", "Blank", blankCount],
        ]) {
          const isAct = (this.canvasFilter || "all") === cid;
          const option = canvasFilterSelect.createEl("option", {
            text: ccnt ? `${clbl} (${ccnt})` : clbl,
          });
          option.value = cid;
          option.selected = isAct;
          const tab = cvStrip.createEl("button", {
            cls: `at-stage-chip${isAct ? " active" : ""}${ccnt === 0 ? " is-empty" : ""}`,
            attr: { type: "button", "data-canvas-filter": cid },
          });
          tab.createSpan({ text: clbl });
          if (ccnt > 0) tab.createSpan({ cls: "at-stage-cnt", text: String(ccnt) });
          tab.addEventListener("click", () => selectCanvasFilter(cid));
        }
        canvasFilterSelect.addEventListener("change", () => selectCanvasFilter(canvasFilterSelect.value));
        const cvRight = cvBar.createDiv({ cls: "at-content-bar-right" });
        mountContentSearch(cvRight);
      }

      if (this._milanoteStripOpen) {
        const strip = contentStage.createDiv({ cls: "at-milanote-creator-strip" });
        const stripHead = strip.createDiv({ cls: "at-milanote-strip-head" });
        const stripTitles = stripHead.createDiv({ cls: "at-milanote-strip-titles" });
        stripTitles.createSpan({ cls: "at-modal-eyebrow", text: "MILANOTE CREATIVE BOARDS" });
        stripTitles.createSpan({
          cls: "at-panel-meta",
          text: "Pick a visual blueprint · optionally embed a Gallery Moodboard & Bookmark Channel",
        });
        this._mountMilanoteCreatorControls(strip, {
          allScripts: studioScripts,
          submitLabel: "Create & Open Board",
          onCancel: () => {
            this._milanoteStripOpen = false;
            this.render({ preserveScroll: true });
          },
          onCreated: () => {
            this._milanoteStripOpen = false;
          },
        });
      }

      const visibleCanvases = canvases.filter((cv) => {
        if (this.canvasFilter === "active" && !(cv.nodeCount > 0)) return false;
        if (this.canvasFilter === "blank" && cv.nodeCount > 0) return false;
        if (qLower) {
          const hay = `${cv.name} ${cv.subfolder || ""} ${(cv.linkedScripts || []).map((s) => s.name).join(" ")}`.toLowerCase();
          if (!hay.includes(qLower)) return false;
        }
        return true;
      });

      const usedC = new Set();
      const cGrid = contentStage.createDiv({ cls: "at-visual-grid" });
      const scriptByPath = new Map(allScripts.map((s) => [s.path, s]));
      for (const cv of visibleCanvases) {
        const card = cGrid.createDiv({
          cls: "at-story-card at-storyboard-card",
          attr: { "data-card-kind": "storyboard", "data-stage": cv.nodeCount > 0 ? "active" : "blank" },
        });
        const thumb = card.createDiv({ cls: "at-story-thumb" });
        const realPreview = cv.previewImg ? this.resolveAsset(cv.previewImg) : "";
        if (realPreview) {
          thumb.style.backgroundImage = `url("${realPreview}")`;
          if (typeof this._stampOpticalCoverAttrs === "function") {
            this._stampOpticalCoverAttrs(thumb, { surface: "script", hasImage: true });
          }
        } else {
          this.applyCoverToEl(thumb, "", usedC, 50, {
            title: normalizeTitle(cv.name),
            category: cv.subfolder || "Storyboard",
            badge: "",
            hideEyebrow: true,
            surface: "script",
            aspect: "cinema",
          });
        }
        thumb.createSpan({
          cls: `at-stage-pill${cv.nodeCount > 0 ? " accent" : ""}`,
          text: cv.nodeCount > 0 ? `${cv.nodeCount} shots` : "Blank",
        });
        thumb.addEventListener("click", () => this.openPath(cv.path, true));

        const body = card.createDiv({ cls: "at-story-body" });
        body.createDiv({
          cls: "at-story-channel",
          text: cv.subfolder ? `STORYBOARD · ${cv.subfolder.toUpperCase()}` : "STORYBOARD · CANVAS",
        });
        const tEl = body.createDiv({ cls: "at-story-title", text: normalizeTitle(cv.name) });
        tEl.addEventListener("click", () => this.openPath(cv.path, true));

        const foot = body.createDiv({ cls: "at-board-item-foot at-story-foot" });
        const linked = (cv.linkedScripts || [])[0] || null;
        const suggested = !linked ? (cv.suggestedScripts || [])[0] || null : null;
        if (linked) {
          const scBtn = foot.createEl("button", {
            cls: "at-canvas-pair-btn linked",
            attr: { type: "button", title: `Open paired script: ${linked.name}` },
          });
          setAtButtonContent(scBtn, "arrow-up-right", "Script", { iconPos: "right", size: 11.5 });
          scBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openPath(linked.path, true);
          });
        } else if (suggested && scriptByPath.has(suggested.path)) {
          const linkBtn = foot.createEl("button", {
            cls: "at-canvas-pair-btn suggested",
            text: "Link Script",
            attr: { title: `Pair with ${suggested.name}` },
          });
          linkBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.linkScriptStoryboard(scriptByPath.get(suggested.path), cv.path);
          });
        } else {
          const mkBtn = foot.createEl("button", {
            cls: "at-sec-link at-story-foot-link",
            text: "+ Script",
            attr: { title: `Create script linked to ${cv.name}.canvas` },
          });
          mkBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.createScriptFromCanvas(cv);
          });
        }

        const openB = foot.createEl("button", { cls: "at-mini-btn", attr: { type: "button" } });
        setAtButtonContent(openB, "arrow-right", "Open Canvas", { iconPos: "right", size: 11.5 });
        openB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openPath(cv.path, true);
        });
      }
      if (visibleCanvases.length === 0) {
        const hasFilter = Boolean(qLower || (this.canvasFilter && this.canvasFilter !== "all"));
        const emp = contentStage.createDiv({ cls: "at-panel at-home-empty-card", attr: { style: "margin-top:12px;" } });
        const empInfo = emp.createDiv({ attr: { style: "display:flex;flex-direction:column;gap:3px;" } });
        empInfo.createEl("strong", {
          text: hasFilter ? "No matching storyboards" : "No creative boards yet",
          attr: { style: "font-size:14px;color:var(--at-ink);" },
        });
        empInfo.createSpan({
          cls: "at-panel-meta",
          text: hasFilter
            ? "Try broadening your search or clearing the storyboard filter."
            : "Start with a Milanote-inspired Video Production, Moodboard, Storyboard, or Creative Brief canvas.",
        });
        if (hasFilter) {
          const empActs = emp.createDiv({ cls: "at-top-actions", attr: { style: "gap:6px;" } });
          const resetB = empActs.createEl("button", { cls: "at-action-btn", text: "Clear Filters", attr: { type: "button" } });
          resetB.addEventListener("click", () => {
            this.scriptQuery = "";
            this.canvasFilter = "all";
            this.render({ preserveScroll: true });
          });
        }
      }
      return;
    }

    // ROW 2: Single Unified View Bar — [Channel ▾] | [Stage Tabs (Studio)]  ···  [Filter] [Q]
    const seriesPool = this.contentMode === "triage" ? triageItems : studioScripts;
    const uniqueSeries = Array.from(
      new Set(seriesPool.map((c) => String(c.series || "").trim()).filter(Boolean))
    ).sort((a, b) => a.localeCompare(b));
    if (this.seriesFilter !== "all" && !uniqueSeries.includes(this.seriesFilter)) {
      this.seriesFilter = "all";
    }
    const countPool = seriesPool.filter(
      (c) =>
        (this.formatFilter === "all" || c.format === this.formatFilter) &&
        (this.seriesFilter === "all" || String(c.series || "").trim() === this.seriesFilter)
    );
    const channelOptions = [{ id: "all", name: "All Channels", shortName: "All", avatar: "" }, ...configuredChannels];
    const activeChannelObj = channelOptions.find((c) => c.id === this.channelFilter) || channelOptions[0];

    const matchesQueryAndFacet = (c) => {
      if (this.channelFilter !== "all" && c.channel !== this.channelFilter) return false;
      if (this.formatFilter !== "all" && c.format !== this.formatFilter) return false;
      if (this.seriesFilter !== "all" && String(c.series || "").trim() !== this.seriesFilter) return false;
      if (qLower) {
        const hay = `${c.name} ${c.firstHeading || ""} ${c.channel} ${c.series || ""} ${c.status} ${c.path}`.toLowerCase();
        if (!hay.includes(qLower)) return false;
      }
      return true;
    };

    const filtered = studioScripts.filter(matchesQueryAndFacet);
    if (this.contentMode === "grid" && this.stageFilter === "all") {
      this.stageFilter = "active";
    }
    const stageOptions = [
      ["active", "Active"],
      ["idea", "Idea"],
      ["script", "Scripting"],
      ["ready-to-shoot", "Ready"],
      ["ongoing", "In Prod"],
      ["published", "Published"],
    ];
    const selectStage = (stage) => {
      this.stageFilter = stage;
      this.scriptLimit = 18;
      this.studioKbIdx = -1;
      this.render({ preserveScroll: true });
    };
    const activeFacetCount = (this.formatFilter !== "all" ? 1 : 0) + (this.seriesFilter !== "all" ? 1 : 0);

    const viewBar = sec.createDiv({
      cls: `at-content-bar${contentSearchExpanded ? " has-expanded-search" : ""}`,
    });
    sec.insertBefore(viewBar, headActs);
    const barLeft = viewBar.createDiv({ cls: "at-content-bar-left" });

    // Compact Channel Picker button + popover
    const chPickerBtn = barLeft.createEl("button", {
      cls: `at-ch-picker-btn${this.channelFilter !== "all" ? " is-filtered" : ""}`,
      attr: {
        type: "button",
        "aria-label": `Channel: ${activeChannelObj.name}`,
        "aria-haspopup": "dialog",
        "aria-expanded": "false",
        title: "Switch channel",
      },
    });
    const activeAvSrc = activeChannelObj.avatar ? this.resolveAsset(activeChannelObj.avatar) : "";
    if (activeAvSrc) {
      chPickerBtn.createEl("img", { cls: "at-ch-avatar", attr: { src: activeAvSrc, alt: activeChannelObj.name, width: "16", height: "16", decoding: "async" } });
    } else {
      chPickerBtn.createSpan({ cls: "at-dot" });
    }
    chPickerBtn.createSpan({ cls: "at-ch-picker-lbl", text: activeChannelObj.name });
    const chChev = chPickerBtn.createSpan({ cls: "at-ch-picker-chev" });
    mountAtIcon(chChev, "chevron-down", { size: 12 });
    chPickerBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      this._openContentPopover(
        chPickerBtn,
        "at-content-channel-popover",
        "Filter by channel",
        (pop, close) => {
          for (const ch of channelOptions) {
            const cnt =
              ch.id === "all"
                ? countPool.length
                : countPool.filter((c) => c.channel === ch.id).length;
            const isAct = this.channelFilter === ch.id;
            const item = pop.createEl("button", {
              cls: `at-cpop-item${isAct ? " is-active" : ""}`,
              attr: { type: "button", "data-channel-id": ch.id },
            });
            const avSrc = ch.avatar ? this.resolveAsset(ch.avatar) : "";
            if (avSrc) {
              item.createEl("img", { cls: "at-ch-avatar", attr: { src: avSrc, alt: ch.name, width: "18", height: "18", decoding: "async" } });
            } else {
              item.createSpan({ cls: "at-dot" });
            }
            item.createSpan({ cls: "at-cpop-lbl", text: ch.name });
            if (cnt > 0) item.createSpan({ cls: "at-cpop-meta", text: String(cnt) });
            if (isAct) {
              const chk = item.createSpan({ cls: "at-cpop-check" });
              mountAtIcon(chk, "check", { size: 12.5 });
            }
            item.addEventListener("click", () => {
              this.channelFilter = ch.id;
              this.scriptLimit = 18;
              this.triageLimit = 25;
              this.studioKbIdx = -1;
              close();
              this.render({ preserveScroll: true });
            });
          }
        },
        { align: "left" }
      );
    });

    // Keep stage choices accessible when the toolbar shares the title row.
    if (this.contentMode === "grid") {
      barLeft.createSpan({ cls: "at-bar-sep", attr: { "aria-hidden": "true" } });
      const stageSelect = barLeft.createEl("select", {
        cls: "at-stage-select at-grid-stage-select", attr: { "aria-label": "Filter by production stage" },
      });
      stageSelect.addEventListener("change", () => selectStage(stageSelect.value));
      const { track: stageBar } = createAtelierRail(barLeft, {
        axis: "x",
        size: "compact",
        shellCls: "at-strip-rail-shell",
        trackCls: "at-stage-strip",
      });
      for (const [sk, slbl] of stageOptions) {
        const cnt =
          sk === "active"
            ? filtered.filter((c) => c.status !== "published").length
            : filtered.filter((c) => c.status === sk).length;
        const isAct = this.stageFilter === sk;
        const option = stageSelect.createEl("option", { text: cnt ? slbl + " (" + cnt + ")" : slbl });
        option.value = sk;
        option.selected = isAct;
        const sb = stageBar.createEl("button", {
          cls: `at-stage-chip${isAct ? " active" : ""}${cnt === 0 ? " is-empty" : ""}`,
          attr: { type: "button", "data-stage-filter": sk, "aria-pressed": String(isAct) },
        });
        sb.createSpan({ text: slbl });
        if (cnt > 0) {
          sb.createSpan({ cls: "at-stage-cnt", text: String(cnt) });
        }
        sb.addEventListener("click", () => selectStage(sk));
      }
    }

    const compactStageLabel =
      this.contentMode === "grid"
        ? (stageOptions.find(([id]) => id === this.stageFilter) || stageOptions[0])[1]
        : "";
    const compactScopeLabel = compactStageLabel
      ? `${activeChannelObj.name} · ${compactStageLabel}`
      : activeChannelObj.name;
    const compactScopeActive =
      this.channelFilter !== "all" ||
      (this.contentMode === "grid" && this.stageFilter !== "active") ||
      activeFacetCount > 0;
    const compactScopeBtn = barLeft.createEl("button", {
      cls: `at-content-compact-scope-btn${compactScopeActive ? " is-active" : ""}`,
      attr: {
        type: "button",
        "aria-label": `Filter content: ${compactScopeLabel}${activeFacetCount ? `, ${activeFacetCount} more active` : ""}`,
        "aria-haspopup": "dialog",
        "aria-expanded": "false",
        title: `Filter channel${this.contentMode === "grid" ? ", stage" : ""}, format, and series`,
      },
    });
    mountAtIcon(compactScopeBtn, "sliders-horizontal", { size: 13, accent: compactScopeActive });
    compactScopeBtn.createSpan({ cls: "at-content-scope-lbl", text: compactScopeLabel });
    if (activeFacetCount > 0) {
      compactScopeBtn.createSpan({ cls: "at-filter-badge", text: String(activeFacetCount) });
    }
    const scopeChev = compactScopeBtn.createSpan({ cls: "at-content-scope-chev", attr: { "aria-hidden": "true" } });
    mountAtIcon(scopeChev, "chevron-down", { size: 11 });
    compactScopeBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openContentFilterPopover(compactScopeBtn, true);
    });

    const barRight = viewBar.createDiv({ cls: "at-content-bar-right" });

    // Canonical Order: [Search] -> [Layout Toggle] -> [Filter]
    mountContentSearch(barRight);

    // One quiet icon shows the current layout and morphs into the other on click.
    if (this.contentMode === "grid") {
      const curLayout = this.plugin.settings.contentViewMode === "list" ? "list" : "cards";
      this._renderCyclingLayoutSwitch(
        barRight,
        [
          { id: "cards", label: "cards", icon: "layout-cards" },
          { id: "list", label: "list", icon: "layout-list" },
        ],
        curLayout,
        async (nextLayout) => {
          this.plugin.settings.contentViewMode = nextLayout;
          this.studioKbIdx = -1;
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
          await this.render({ preserveScroll: true });
          this.contentEl.querySelector(".at-content-layout-switch")?.focus({ preventScroll: true });
        },
        {
          cls: "at-content-layout-switch at-content-layout-toggle",
          iconCls: "at-content-layout-icon",
          dataAttr: "data-content-layout",
          ariaLabel: "List layout",
          role: "switch",
          morphKey: "content",
          checked: (it) => it.id === "list",
          title: (_cur, next) => `Switch to ${next.label} view`,
        }
      );
    }

    // Filter popover: desktop exposes Format + Series, while compact screens
    // fold Channel + Stage into the same disclosure to keep one toolbar row.
    const filterBtn = barRight.createEl("button", {
      cls: `at-content-filter-btn${activeFacetCount > 0 ? " is-active" : ""}`,
      attr: {
        type: "button",
        "aria-label": activeFacetCount > 0 ? `Filters (${activeFacetCount} active)` : "Filter by format or series",
        "aria-haspopup": "dialog",
        "aria-expanded": "false",
        title: "Filter by format or series",
      },
    });
    mountAtIcon(filterBtn, "sliders-horizontal", { size: 13, accent: activeFacetCount > 0 });
    filterBtn.createSpan({ cls: "at-filter-btn-lbl", text: "Filter" });
    if (activeFacetCount > 0) {
      filterBtn.createSpan({ cls: "at-filter-badge", text: String(activeFacetCount) });
    }
    const openContentFilterPopover = (anchorBtn, includeScope = false) => {
      this._openContentPopover(
        anchorBtn,
        "at-content-filter-popover",
        includeScope ? "Filter content" : "Filter scripts",
        (pop, close) => {
          if (includeScope) {
            pop.addClass("at-content-scope-popover");

            const channelSec = pop.createDiv({ cls: "at-cpop-section" });
            channelSec.createSpan({ cls: "at-cpop-label", text: "Channel" });
            const channelSel = channelSec.createEl("select", {
              cls: "at-cpop-select at-content-scope-select",
              attr: { "aria-label": "Filter by channel", "data-content-scope": "channel" },
            });
            for (const ch of channelOptions) {
              const cnt = ch.id === "all" ? countPool.length : countPool.filter((c) => c.channel === ch.id).length;
              const opt = channelSel.createEl("option", {
                text: cnt ? `${ch.name} (${cnt})` : ch.name,
              });
              opt.value = ch.id;
            }
            channelSel.value = this.channelFilter;
            channelSel.addEventListener("change", () => {
              this.channelFilter = channelSel.value || "all";
              this.scriptLimit = 18;
              this.triageLimit = 25;
              this.studioKbIdx = -1;
              close();
              this.render({ preserveScroll: true });
            });

            if (this.contentMode === "grid") {
              const stageSec = pop.createDiv({ cls: "at-cpop-section" });
              stageSec.createSpan({ cls: "at-cpop-label", text: "Stage" });
              const stageSel = stageSec.createEl("select", {
                cls: "at-cpop-select at-content-scope-select",
                attr: { "aria-label": "Filter by production stage", "data-content-scope": "stage" },
              });
              for (const [sk, slbl] of stageOptions) {
                const cnt =
                  sk === "active"
                    ? filtered.filter((c) => c.status !== "published").length
                    : filtered.filter((c) => c.status === sk).length;
                const opt = stageSel.createEl("option", { text: cnt ? `${slbl} (${cnt})` : slbl });
                opt.value = sk;
              }
              stageSel.value = this.stageFilter;
              stageSel.addEventListener("change", () => {
                const nextStage = stageSel.value || "active";
                close();
                selectStage(nextStage);
              });
            }
          }

          const fmtSec = pop.createDiv({ cls: "at-cpop-section" });
          fmtSec.createSpan({ cls: "at-cpop-label", text: "Format" });
          const fmtRow = fmtSec.createDiv({ cls: "at-cpop-seg" });
          for (const [fid, flbl] of [
            ["all", "All"],
            ["longform", "Longform"],
            ["short", "Short"],
          ]) {
            const fb = fmtRow.createEl("button", {
              cls: `at-cpop-seg-btn${(this.formatFilter || "all") === fid ? " is-active" : ""}`,
              text: flbl,
              attr: { type: "button", "data-format": fid },
            });
            fb.addEventListener("click", () => {
              this.formatFilter = fid;
              this.scriptLimit = 18;
              this.triageLimit = 25;
              this.studioKbIdx = -1;
              this.plugin.playSound?.("morph");
              close();
              this.render({ preserveScroll: true });
            });
          }

          if (uniqueSeries.length >= 1) {
            const serSec = pop.createDiv({ cls: "at-cpop-section" });
            serSec.createSpan({ cls: "at-cpop-label", text: "Series" });
            const serSel = serSec.createEl("select", {
              cls: `at-series-select at-cpop-select${this.seriesFilter !== "all" ? " active" : ""}`,
              attr: { "aria-label": "Filter by series" },
            });
            serSel.createEl("option", { value: "all", text: "All Series" });
            for (const ser of uniqueSeries) {
              serSel.createEl("option", { value: ser, text: ser });
            }
            serSel.value = this.seriesFilter;
            serSel.addEventListener("change", () => {
              this.seriesFilter = serSel.value || "all";
              this.scriptLimit = 18;
              this.triageLimit = 25;
              this.studioKbIdx = -1;
              close();
              this.render({ preserveScroll: true });
            });
          }

          const resetCount = activeFacetCount +
            (includeScope && this.channelFilter !== "all" ? 1 : 0) +
            (includeScope && this.contentMode === "grid" && this.stageFilter !== "active" ? 1 : 0);
          if (resetCount > 0) {
            const foot = pop.createDiv({ cls: "at-cpop-foot" });
            const resetBtn = foot.createEl("button", {
              cls: "at-cpop-reset",
              text: "Reset filters",
              attr: { type: "button", "data-action": "reset-content-filters" },
            });
            resetBtn.addEventListener("click", () => {
              if (includeScope) {
                this.channelFilter = "all";
                if (this.contentMode === "grid") this.stageFilter = "active";
              }
              this.formatFilter = "all";
              this.seriesFilter = "all";
              this.scriptLimit = 18;
              this.triageLimit = 25;
              this.studioKbIdx = -1;
              close();
              this.render({ preserveScroll: true });
            });
          }
        },
        { align: includeScope ? "left" : "right" }
      );
    };
    filterBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      openContentFilterPopover(filterBtn, false);
    });

    // MODE 4: TRIAGE QUEUE (Linear-style unsorted/messy script queue with issue filters, hook preview & safe Trash)
    if (this.contentMode === "triage") {
      const baseTriage = triageItems.filter(matchesQueryAndFacet);
      const reasonBucket = (item) => {
        const labels = (item.triageReasons || []).map((r) => String(r.label || "").toLowerCase());
        const buckets = new Set();
        if (labels.some((l) => l.includes("dup"))) buckets.add("duplicate");
        if (labels.some((l) => l.includes("folder") || l.includes("reference"))) buckets.add("folder");
        if (item.isUntitled || labels.some((l) => l.includes("untitled"))) buckets.add("untitled");
        if (item.isEmptyBody || item.isTemplateStub || (item.wordCount || 0) < 25) buckets.add("stub");
        if (labels.some((l) => l.includes("channel") || l.includes("due") || l.includes("typo") || l.includes("status"))) buckets.add("meta");
        return buckets;
      };
      const filteredTriage =
        this.triageReasonFilter === "all"
          ? baseTriage
          : baseTriage.filter((it) => reasonBucket(it).has(this.triageReasonFilter));
      const shownTriage = filteredTriage.slice(0, this.triageLimit);
      this._visibleStudioItems = shownTriage;

      const tHead = contentStage.createDiv({ cls: "at-triage-head" });
      const tPills = tHead.createDiv({ cls: "at-channel-strip" });
      const reasonCounts = { all: baseTriage.length, duplicate: 0, folder: 0, untitled: 0, stub: 0, meta: 0 };
      for (const it of baseTriage) {
        for (const b of reasonBucket(it)) reasonCounts[b] = (reasonCounts[b] || 0) + 1;
      }
      for (const [rk, rlbl] of [
        ["all", "All"],
        ["duplicate", "Duplicates"],
        ["folder", "Wrong Folder"],
        ["untitled", "Untitled"],
        ["stub", "Empty / Stubs"],
        ["meta", "Metadata"],
      ]) {
        if (rk !== "all" && reasonCounts[rk] === 0) continue;
        const chip = tPills.createDiv({ cls: `at-channel-chip${this.triageReasonFilter === rk ? " active" : ""}` });
        chip.createSpan({ text: rlbl });
        chip.createSpan({ cls: "at-ch-count", text: String(reasonCounts[rk]) });
        chip.addEventListener("click", () => {
          this.triageReasonFilter = rk;
          this.triageLimit = 25;
          this.render({ preserveScroll: true });
        });
      }
      tHead.createSpan({
        cls: "at-panel-meta",
        text: `${filteredTriage.length} item${filteredTriage.length === 1 ? "" : "s"}`,
      });

      if (filteredTriage.length === 0) {
        contentStage.createDiv({ cls: "at-empty-lane", text: "Clean queue — no untriaged scripts in this filter." });
        return;
      }

      const listEl = contentStage.createDiv({ cls: "at-triage-list" });
      const usedTriageThumbs = new Set();
      shownTriage.forEach((item, idx) => {
        const isPulsed = this._pulseKey === `script:${item.path}`;
        const row = listEl.createDiv({
          cls: `at-triage-row${idx === this.studioKbIdx ? " kb-active" : ""}${isPulsed ? " at-pulse-copper" : ""}`,
        });
        const thumbEl = row.createDiv({ cls: "at-triage-thumb" });
        const thumbBg =
          (item.linkedCanvas?.previewImg && this.resolveAsset(item.linkedCanvas.previewImg)) ||
          this.pickCoverUrl(item.cover, usedTriageThumbs);
        if (thumbBg) {
          thumbEl.style.backgroundImage = `url("${thumbBg}")`;
        } else {
          const gSpan = thumbEl.createSpan({ cls: "at-triage-thumb-glyph" });
          mountAtIcon(gSpan, "script", { size: 15 });
        }
        thumbEl.addEventListener("click", () => this.openPath(item.path, true));

        const left = row.createDiv({ cls: "at-triage-main" });
        const titleRow = left.createDiv({ cls: "at-triage-title-row" });
        const titleBtn = titleRow.createSpan({
          cls: "at-triage-title",
          text: displayTitleFor(item),
        });
        titleBtn.addEventListener("click", () => this.openPath(item.path, true));
        const spDur = CORE.estimateSpeakDuration(item.wordCount || 0, item.format);
        if (item.wordCount > 0 && spDur.label) {
          titleRow.createSpan({ cls: "at-triage-dur", text: `${spDur.label} · ${item.wordCount.toLocaleString()}w` });
        } else {
          titleRow.createSpan({ cls: "at-triage-dur is-empty", text: "Empty stub" });
        }
        const shortDir = item.path.split("/").slice(-2, -1)[0] || "";
        const subText = item.isDuplicate
          ? `${shortDir ? `${shortDir}/ · ` : ""}${item.hook || item.path}`
          : item.hook
          ? item.hook
          : item.path;
        left.createDiv({
          cls: item.hook && !item.isDuplicate ? "at-triage-sub" : "at-triage-path",
          text: subText,
          attr: { title: item.path },
        });

        const reasons = item.triageReasons || [];
        const pills = row.createDiv({ cls: "at-triage-pills" });
        for (const r of reasons.slice(0, 2)) {
          pills.createSpan({ cls: `at-triage-pill sev-${r.severity}`, text: r.label });
        }
        if (reasons.length > 2) {
          pills.createSpan({
            cls: "at-triage-pill sev-low",
            text: `+${reasons.length - 2}`,
            attr: { title: reasons.slice(2).map((r) => r.label).join(", ") },
          });
        }

        const acts = row.createDiv({ cls: "at-triage-actions" });
        if (!item.isInCanonicalFolder || (item.isUntitled && item.firstHeading)) {
          const mvBtn = acts.createEl("button", {
            cls: "at-mini-btn",
            attr: { type: "button", title: `Move to ${item.isNonScriptDoc ? "1-projects/content/docs" : item.canonicalFolder}` },
          });
          setAtButtonContent(mvBtn, "arrow-right", item.isNonScriptDoc ? "docs/" : `${item.canonicalFolder.split("/").pop()}/`, { size: 11.5 });
          mvBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.moveScriptToCanonical(item);
          });
        }
        const canQuickTrash =
          item.isEmptyBody ||
          item.isTemplateStub ||
          (item.triageReasons || []).some((r) => /dup/i.test(r.label || ""));
        if (canQuickTrash) {
          let confirmDel = false;
          const delBtn = acts.createEl("button", {
            cls: "at-mini-btn ghost",
            text: item.isDuplicate && !item.isDuplicateKeeper ? "Trash Copy" : "Trash",
            attr: {
              type: "button",
              title: item.isDuplicate
                ? "Safely move this copy to system Trash — surviving copy remains intact in Studio"
                : "Safely move empty stub to system Trash",
            },
          });
          delBtn.addEventListener("click", async (e) => {
            e.stopPropagation();
            if (!confirmDel) {
              confirmDel = true;
              delBtn.setText("Confirm?");
              delBtn.addClass("at-btn-danger");
              setTimeout(() => {
                if (delBtn.isConnected) {
                  confirmDel = false;
                  delBtn.setText(item.isDuplicate && !item.isDuplicateKeeper ? "Trash Copy" : "Trash");
                  delBtn.removeClass("at-btn-danger");
                }
              }, 3000);
              return;
            }
            const f = this.app.vault.getAbstractFileByPath(item.path);
            if (f) {
              this.plugin.recordSelfWrite(item.path);
              await this.app.vault.trash(f, true);
              await this.plugin.dispatchMutation({ paths: [item.path], originView: this, force: true });
              const survivorPath =
                (item.duplicateKeeperPath && item.duplicateKeeperPath !== item.path
                  ? item.duplicateKeeperPath
                  : (item.duplicateSiblings || [])[0]) || "";
              if (item.isDuplicate && survivorPath) {
                const survFolder = survivorPath.split("/").slice(-2, -1)[0] || survivorPath;
                new Notice(
                  `Trashed duplicate "${displayTitleFor(item)}" (in ${shortDir || "vault"}/). Surviving copy kept safe in ${survFolder}/ ✓`,
                  6500
                );
              } else {
                new Notice(`Moved "${displayTitleFor(item)}" to Trash.`);
              }
            }
          });
        }
        const editBtn = acts.createEl("button", { cls: "at-sec-link", text: "Inspect" });
        editBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openScriptInspector(item);
        });
      });

      if (filteredTriage.length > this.triageLimit) {
        const moreWrap = contentStage.createDiv({ cls: "at-load-more-wrap" });
        const rem = filteredTriage.length - this.triageLimit;
        const moreBtn = moreWrap.createEl("button", {
          cls: "at-action-btn",
          text: `Load more (${rem})`,
        });
        moreBtn.addEventListener("click", () => {
          this.triageLimit += 25;
          this.render({ preserveScroll: true });
        });
      }
      return;
    }

    const shiftEnter =
      typeof AT_SHIFT_ENTER !== "undefined"
        ? AT_SHIFT_ENTER
        : (typeof obsidianMod !== "undefined" && obsidianMod?.Platform?.isMacOS) || /mac/i.test(navigator?.platform || "")
        ? "⇧↵"
        : "Shift+Enter";
    // MODE 2: STUDIO VISUAL GRID (Default — 16:9 visual cards + pagination + pairing + inspector)
    if (this.contentMode === "grid") {
      const stageFiltered = filtered.filter((c) => {
        if (this.stageFilter === "active") return c.status !== "published";
        return c.status === this.stageFilter;
      });

      const s = this.plugin.settings;
      const todayStr = window.moment().format("YYYY-MM-DD");
      let ordered;
      if (this.stageFilter === "published") {
        const pinnedSet = new Set(s.pinnedContentPaths || []);
        ordered = stageFiltered
          .map((item) => ({ ...item, isPinned: Boolean(item.pinned || pinnedSet.has(item.path)) }))
          .sort((a, b) => (b.isPinned ? 1 : 0) - (a.isPinned ? 1 : 0) || (b.mtime || 0) - (a.mtime || 0));
      } else {
        ordered = CORE.rankAdaptiveContent(stageFiltered, {
          pinnedPaths: s.pinnedContentPaths || [],
          canvasNames: canvases.map((c) => c.name),
          todayStr,
          nowMs: Date.now(),
          daySeed: window.moment().dayOfYear(),
        });
      }

      const activeItems = ordered.slice(0, this.scriptLimit);
      this._visibleStudioItems = activeItems;
      const usedCovers = new Set();
      const isLedger = s.contentViewMode === "list";
      const vGrid = contentStage.createDiv(
        isLedger
          ? { cls: "at-content-ledger", attr: { role: "list", "aria-label": "Scripts" } }
          : { cls: "at-visual-grid" }
      );
      const nextStageMap = {
        idea: ["script", "arrow-right", "Script"],
        script: ["ready-to-shoot", "arrow-right", "Shoot"],
        "ready-to-shoot": ["ongoing", "arrow-right", "In Prod"],
        ongoing: ["published", "check", "Publish"],
        published: ["script", "restore", "Reopen"],
      };

      if (isLedger) {
        this._renderContentLedgerRows(vGrid, activeItems, { chById, displayTitleFor, nextStageMap, shiftEnter });
        this.syncStudioKbHighlight = () => {
          const rows = Array.from(this.contentEl.querySelectorAll(".at-content-ledger .at-ledger-row"));
          rows.forEach((r, i) => {
            const act = i === this.studioKbIdx;
            r.toggleClass("kb-active", act);
            if (act) r.scrollIntoView({ behavior: "smooth", block: "nearest" });
          });
        };
      }

      (isLedger ? [] : activeItems).forEach((item, idx) => {
        const isPulsed = this._pulseKey === `script:${item.path}`;
        const dur = CORE.estimateSpeakDuration(item.wordCount, item.format);
        const ready = CORE.computeScriptReadiness(item);
        const card = vGrid.createDiv({
          cls: `at-story-card${idx === this.studioKbIdx ? " kb-active" : ""}${isPulsed ? " at-pulse-copper" : ""}`,
          attr: { "data-card-kind": "script", "data-stage": item.status || "idea" },
        });
        const thumb = card.createDiv({ cls: "at-story-thumb" });
        const stageLabel = item.status.replace(/-/g, " ");
        const chCfgForThumb = chById[item.channel] || null;
        this.applyCoverToEl(thumb, item.cover, usedCovers, item.coverPosition, {
          title: displayTitleFor(item),
          author: chCfgForThumb ? chCfgForThumb.name : item.channel.replace(/_/g, " "),
          category: stageLabel,
          badge: "",
          hideEyebrow: true,
          surface: "script",
          aspect: "cinema",
        });
        const isHot = item.isPinned || stageLabel.includes("shoot") || stageLabel.includes("ongoing");
        thumb.createSpan({
          cls: `at-stage-pill${isHot ? " accent" : ""}`,
          text: stageLabel,
          attr: { "data-stage": item.status || "idea" },
        });

        const coverB = thumb.createEl("button", {
          cls: "at-card-cover-btn",
          attr: { type: "button", title: "Customize Cover", "aria-label": `Customize cover for ${item.name}`, "data-action": "change-cover" },
        });
        mountAtIcon(coverB, "image", { size: 12.5 });
        coverB.addEventListener("click", (e) => {
          e.stopPropagation();
          const targetF = this.app.vault.getAbstractFileByPath(item.path) || item.file;
          if (!targetF) return;
          this.plugin.openCoverPickerModal(targetF, {
            title: displayTitleFor(item),
            currentCover: item.cover || "",
            currentPosition: item.coverPosition ?? 50,
            originView: this,
            pulseKey: `script:${item.path}`,
          });
        });

        const editB = thumb.createEl("button", {
          cls: "at-card-edit-btn",
          attr: { type: "button", title: "Inspect / Edit Script", "aria-label": `Edit ${item.name}` },
        });
        mountAtIcon(editB, "edit", { size: 12.5 });
        editB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openScriptInspector(item);
        });

        const pinB = thumb.createEl("button", {
          cls: `at-pin-thumb-btn${item.isPinned ? " pinned" : ""}`,
          attr: { type: "button", title: item.isPinned ? "Unpin from Home" : "Pin to Home", "aria-label": `Pin ${item.name}` },
        });
        mountAtIcon(pinB, item.isPinned ? "star-filled" : "star", { size: 13, filled: item.isPinned });
        pinB.addEventListener("click", async (e) => {
          e.stopPropagation();
          e.preventDefault();
          if (this._pinToggleBusy) return;
          this._pinToggleBusy = true;
          pinB.disabled = true;
          try {
            const nowPinned = await this.plugin.togglePinContent(item.path);
            if (pinB.isConnected) {
              pinB.classList.toggle("pinned", Boolean(nowPinned));
              pinB.setAttribute("title", nowPinned ? "Unpin from Home" : "Pin to Home");
            }
            await this.plugin.dispatchMutation({ originView: this, settingsOnly: true, pulseKey: `script:${item.path}` });
          } finally {
            this._pinToggleBusy = false;
            if (pinB.isConnected) pinB.disabled = false;
          }
        });
        thumb.addEventListener("click", () => this.openPath(item.path, true));

        const body = card.createDiv({ cls: "at-story-body" });
        const chRowEl = body.createDiv({ cls: "at-story-meta-row" });
        const chLeft = chRowEl.createDiv({ attr: { style: "display:flex; align-items:center; gap:6px; min-width:0;" } });
        const chCfg = chById[item.channel] || null;
        const avSrc = chCfg && chCfg.avatar ? this.resolveAsset(chCfg.avatar) : "";
        if (avSrc) chLeft.createEl("img", { cls: "at-ch-avatar", attr: { src: avSrc, alt: chCfg.name, width: "16", height: "16", decoding: "async", style: "width:16px; height:16px;" } });
        chLeft.createDiv({ cls: "at-story-channel", text: (chCfg ? chCfg.name : item.channel.replace(/_/g, " ")).toUpperCase() });
        if (!(item.channel === "shorts" && item.format === "short")) {
          chLeft.createSpan({ cls: `at-format-badge${item.format === "short" ? " short" : ""}`, text: item.format === "short" ? "SHORT" : "LONG" });
        }

        const chRight = chRowEl.createDiv({ cls: "at-story-meta-right" });
        const dots = chRight.createSpan({ cls: "at-ready-dots", attr: { title: ready.summary, "aria-label": ready.summary } });
        dots.createSpan({ cls: `at-ready-dot${ready.hook ? " on" : ""}`, attr: { "data-readiness": "hook", title: `Hook: ${ready.hook ? "Ready" : "Pending"}` } });
        dots.createSpan({ cls: `at-ready-dot${ready.length ? " on" : ""}`, attr: { "data-readiness": "length", title: `Length: ${ready.length ? "Ready" : "Pending"}` } });
        dots.createSpan({ cls: `at-ready-dot${ready.canvas ? " on" : ""}`, attr: { "data-readiness": "canvas", title: `Canvas: ${ready.canvas ? "Ready" : "Pending"}` } });
        if (dur.label && !item.isTemplateStub) {
          chRight.createSpan({
            cls: `at-speak-badge${dur.overShortLimit ? " warn" : ""}`,
            text: dur.label,
            attr: { title: `${item.wordCount.toLocaleString()} words · ~150 wpm${dur.overShortLimit ? " (over 60s Short target)" : ""}` },
          });
        }
        if (item.due) {
          const df = s.dateFormat || "MMM D";
          const tf = s.timeFormat || "12h";
          const rawDue = String(item.due).trim();
          const dtM = rawDue.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s]+(\d{1,2}:\d{2}))?/);
          const dueLabel =
            dtM && dtM[2]
              ? typeof CORE.formatTimestampDisplay === "function"
                ? CORE.formatTimestampDisplay(rawDue, tf, { dateFormat: df, todayStr })
                : `${CORE.formatDateDisplay(dtM[1], df, todayStr)} ${CORE.formatTimeDisplay(dtM[2], tf)}`
              : CORE.formatDateDisplay(rawDue, df, todayStr);
          chRight.createSpan({ cls: "at-panel-meta", text: dueLabel });
        }

        const displayTitle = displayTitleFor(item);
        const titleEl = body.createDiv({ cls: "at-story-title", text: displayTitle });
        titleEl.addEventListener("click", () => this.openPath(item.path, true));
        const cardSnippet = this._contentSnippet(item);
        if (cardSnippet) body.createDiv({ cls: "at-story-snippet", text: cardSnippet });

        // Calm Shot-List Progress Hairline (renders ONLY when script has >= 1 shot checklist items)
        this._renderCardShotHairline(body, item);

        const foot = body.createDiv({ cls: "at-board-item-foot at-story-foot" });
        if (item.linkedCanvas) {
          const shots = item.linkedCanvas.nodeCount > 0 ? ` · ${item.linkedCanvas.nodeCount}` : "";
          const cvBtn = foot.createEl("button", {
            cls: "at-canvas-pair-btn linked",
            attr: { type: "button", title: `Open ${item.linkedCanvas.name}.canvas` },
          });
          setAtButtonContent(cvBtn, "arrow-up-right", `Canvas${shots}`, { iconPos: "right", size: 11.5 });
          cvBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openPath(item.linkedCanvas.path, true);
          });
        } else if (item.suggestedCanvas) {
          const sugBtn = foot.createEl("button", {
            cls: "at-canvas-pair-btn suggested",
            text: "Link Canvas",
            attr: { title: `Link ${item.suggestedCanvas.name}.canvas` },
          });
          sugBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.linkScriptStoryboard(item, item.suggestedCanvas.path);
          });
        } else {
          const cvBtn = foot.createEl("button", {
            cls: "at-sec-link at-story-foot-link",
            text: "+ Board",
            attr: { title: `Create & link Milanote production board for ${displayTitle}` },
          });
          cvBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openMilanoteBoardCreator({ scriptItem: item, defaultTitle: displayTitle });
          });
        }

        const footActs = foot.createDiv({ cls: "at-card-foot-acts" });
        const tpBtn = footActs.createEl("button", {
          cls: "at-card-tp-btn",
          attr: { type: "button", title: `Script Peek / Teleprompter (${shiftEnter})`, "aria-label": `Teleprompter for ${displayTitle}` },
        });
        mountAtIcon(tpBtn, "play", { size: 11, filled: true });
        tpBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openTeleprompterModal(item, "teleprompter");
        });

        const [nxt, nxtIco, nxtLbl] = nextStageMap[item.status] || ["script", "arrow-right", "Script"];
        const advBtn = footActs.createEl("button", { cls: "at-mini-btn", attr: { type: "button" } });
        setAtButtonContent(advBtn, nxtIco, nxtLbl, { size: 11.5 });
        advBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.advanceContentStage(item, nxt);
        });
      });

      if (ordered.length === 0) {
        const hasFilters = Boolean(
          qLower ||
            this.channelFilter !== "all" ||
            this.formatFilter !== "all" ||
            this.seriesFilter !== "all" ||
            this.stageFilter !== "active"
        );
        const emp = contentStage.createDiv({ cls: "at-panel at-home-empty-card", attr: { style: "margin-top:12px;" } });
        const empInfo = emp.createDiv({ attr: { style: "display:flex;flex-direction:column;gap:3px;" } });
        empInfo.createEl("strong", {
          text: hasFilters ? "No matching scripts" : "Ready for your next script",
          attr: { style: "font-size:14px;color:var(--at-ink);" },
        });
        empInfo.createSpan({
          cls: "at-panel-meta",
          text: hasFilters
            ? "No scripts match the active channel, stage, or search filters."
            : "Start a fresh idea or outline and track it from concept to publish.",
        });
        if (hasFilters) {
          const empActs = emp.createDiv({ cls: "at-top-actions", attr: { style: "gap:6px;" } });
          const resetB = empActs.createEl("button", { cls: "at-action-btn", text: "Reset Filters", attr: { type: "button" } });
          resetB.addEventListener("click", () => {
            this.scriptQuery = "";
            this.channelFilter = "all";
            this.formatFilter = "all";
            this.seriesFilter = "all";
            this.stageFilter = "active";
            this.render({ preserveScroll: true });
          });
        }
      } else if (ordered.length > this.scriptLimit) {
        const moreWrap = contentStage.createDiv({ cls: "at-load-more-wrap" });
        const rem = ordered.length - this.scriptLimit;
        const moreBtn = moreWrap.createEl("button", {
          cls: "at-action-btn",
          text: `Load more (${rem})`,
        });
        moreBtn.addEventListener("click", () => {
          this.scriptLimit += 18;
          this.render({ preserveScroll: true });
        });
      }
      return;
    }

    // MODE 3: PIPELINE BOARD (Left-to-right Kanban: Ideas → Scripting → Ready to Shoot → In Production)
    const cols = contentStage.createDiv({ cls: "at-board-cols" });
    const lanes = [
      ["idea", "Ideas", "script", "arrow-right", "Script"],
      ["script", "Scripting", "ready-to-shoot", "arrow-right", "Shoot"],
      ["ready-to-shoot", "Ready to Shoot", "ongoing", "arrow-right", "In Prod"],
      ["ongoing", "In Production", "published", "check", "Publish"],
    ];

    for (const [stage, title, nextStage, nextIcon, nextLabel] of lanes) {
      const col = cols.createDiv({ cls: "at-board-col" });
      col.dataset.stageDrop = stage;
      col.addEventListener("dragover", (e) => {
        if (!this._draggedContent) return;
        e.preventDefault();
        col.addClass("drag-over");
      });
      col.addEventListener("dragleave", () => col.removeClass("drag-over"));
      col.addEventListener("drop", async (e) => {
        e.preventDefault();
        col.removeClass("drag-over");
        const item = this._draggedContent;
        this._draggedContent = null;
        if (item && item.status !== stage) await this.advanceContentStage(item, stage);
      });
      const items = filtered.filter((c) => c.status === stage);
      const wrap = col.createDiv({ cls: "at-board-items" });
      const h = wrap.createDiv({ cls: "at-panel-head at-lane-head" });
      const hLeft = h.createDiv({ cls: "at-lane-title-wrap" });
      hLeft.createSpan({ cls: `at-lane-stage-dot stage-${stage}`, attr: { "aria-hidden": "true" } });
      hLeft.createEl("h3", { cls: "at-panel-title", text: title });
      const laneRight = h.createDiv({ cls: "at-top-actions", attr: { style: "gap:6px;" } });
      laneRight.createSpan({ cls: "at-panel-meta at-stage-count is-sub", text: String(items.length) });
      const laneAddBtn = laneRight.createEl("button", {
        cls: "at-lane-add-btn",
        text: "+",
        attr: { type: "button", title: `New script in ${title}`, "aria-label": `Add script to ${title}` },
      });
      laneAddBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        this.openQuickCapture({ defaultKind: "idea", defaultStatus: stage });
      });

      if (items.length === 0) {
        const empLane = wrap.createDiv({
          cls: "at-empty-lane",
          attr: { style: "display:flex;flex-direction:column;align-items:center;gap:8px;padding:18px 12px;" },
        });
        empLane.createSpan({ cls: "at-panel-meta", text: `No scripts in ${title}` });
        const addLaneB = empLane.createEl("button", {
          cls: "at-mini-btn ghost",
          text: `+ Add to ${title}`,
          attr: { type: "button" },
        });
        addLaneB.addEventListener("click", () => this.openQuickCapture({ defaultKind: "idea", defaultStatus: stage }));
      }

      const isExpanded = this.expandedLanes.has(stage);
      const shownItems = isExpanded ? items : items.slice(0, 7);
      for (const item of shownItems) {
        const isPulsed = this._pulseKey === `script:${item.path}`;
        const dur = CORE.estimateSpeakDuration(item.wordCount, item.format);
        const ready = CORE.computeScriptReadiness(item);
        const card = wrap.createDiv({
          cls: `at-board-item${isPulsed ? " at-pulse-copper" : ""}`,
          attr: { draggable: "true" },
        });
        card.addEventListener("dragstart", (e) => {
          this._draggedContent = item;
          card.addClass("is-dragging");
          e.dataTransfer?.setData("text/plain", item.path || "");
        });
        card.addEventListener("dragend", () => {
          card.removeClass("is-dragging");
          setTimeout(() => {
            if (this._draggedContent === item) this._draggedContent = null;
          }, 80);
        });

        const titleRow = card.createDiv({ cls: "at-board-item-head" });
        const t = titleRow.createDiv({ cls: "at-board-item-title", text: displayTitleFor(item) });
        t.addEventListener("click", () => this.openPath(item.path, true));
        const headBtns = titleRow.createDiv({ cls: "at-board-head-acts" });
        const tpB = headBtns.createEl("button", {
          cls: "at-board-edit-btn",
          attr: { type: "button", title: `Script Peek / Teleprompter (${shiftEnter})`, "aria-label": "Teleprompter" },
        });
        mountAtIcon(tpB, "play", { size: 10.5, filled: true });
        tpB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openTeleprompterModal(item, "teleprompter");
        });
        const editB = headBtns.createEl("button", {
          cls: "at-board-edit-btn",
          attr: { type: "button", title: "Inspect / Edit Script", "aria-label": "Inspect Script" },
        });
        mountAtIcon(editB, "edit", { size: 12 });
        editB.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openScriptInspector(item);
        });

        // Calm Shot-List Progress Hairline on Kanban cards when shots > 0
        this._renderCardShotHairline(card, item);

        const metaRow = card.createDiv({ cls: "at-board-item-meta" });
        metaRow.createSpan({ cls: "at-story-channel", text: item.channel.replace(/_/g, " ").toUpperCase() });
        if (!(item.channel === "shorts" && item.format === "short")) {
          metaRow.createSpan({ cls: `at-format-badge${item.format === "short" ? " short" : ""}`, text: item.format === "short" ? "S" : "L" });
        }
        if (dur.label && !item.isTemplateStub) {
          metaRow.createSpan({
            cls: `at-speak-badge compact${dur.overShortLimit ? " warn" : ""}`,
            text: dur.label,
            attr: { title: `${item.wordCount.toLocaleString()} words · ~150 wpm${dur.overShortLimit ? " (over 60s Short target)" : ""}` },
          });
        }
        const dots = metaRow.createSpan({ cls: "at-ready-dots", attr: { title: ready.summary } });
        dots.createSpan({ cls: `at-ready-dot${ready.hook ? " on" : ""}` });
        dots.createSpan({ cls: `at-ready-dot${ready.length ? " on" : ""}` });
        dots.createSpan({ cls: `at-ready-dot${ready.canvas ? " on" : ""}` });

        const foot = card.createDiv({ cls: "at-board-item-foot at-board-card-foot" });
        const footLeft = foot.createDiv({ cls: "at-board-foot-left" });
        if (item.linkedCanvas) {
          const sbDot = footLeft.createEl("button", {
            cls: "at-board-sb-dot",
            attr: { type: "button", title: `Open storyboard: ${item.linkedCanvas.name}.canvas`, "aria-label": "Open storyboard" },
          });
          mountAtIcon(sbDot, "canvas", { size: 11.5, accent: true });
          sbDot.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openPath(item.linkedCanvas.path, true);
          });
        }

        const footRight = foot.createDiv({ cls: "at-board-foot-acts" });
        if (stage === "script" || stage === "ready-to-shoot") {
          const tpFootBtn = footRight.createEl("button", {
            cls: "at-mini-btn ghost at-board-tp-foot",
            attr: { type: "button", title: "Open Teleprompter rehearsal", "aria-label": `Teleprompter for ${displayTitleFor(item)}` },
          });
          mountAtIcon(tpFootBtn, "play", { size: 10.5, filled: true });
          tpFootBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openTeleprompterModal(item, "teleprompter");
          });
        }
        const btn = footRight.createEl("button", { cls: "at-mini-btn", attr: { type: "button" } });
        setAtButtonContent(btn, nextIcon, nextLabel, { size: 11.5 });
        btn.addEventListener("click", () => this.advanceContentStage(item, nextStage));
      }

      if (items.length > 7) {
        const more = col.createEl("button", {
          cls: "at-board-more",
          attr: { type: "button" },
        });
        setAtButtonContent(more, isExpanded ? "collapse" : "chevron-down", isExpanded ? "Show less" : `+ ${items.length - 7} more`, { iconPos: "right", size: 11.5 });
        more.addEventListener("click", () => {
          if (isExpanded) this.expandedLanes.delete(stage);
          else this.expandedLanes.add(stage);
          this.render({ preserveScroll: true });
        });
      }
    }
  }

  createBookCoverEl(parent, coverSrc, title, badgeText, onClick, opts = null) {
    const isFramed = Boolean(opts && opts.framed);
    const authorText = opts && opts.author ? String(opts.author) : "";
    const categoryText = opts && opts.category ? String(opts.category) : "";
    const shelfColor = opts && opts.shelfColor ? String(opts.shelfColor) : "";
    const progress = opts && Number(opts.progress) > 0 ? Math.max(0, Math.min(100, Math.round(Number(opts.progress)))) : 0;
    const status = opts && opts.status ? String(opts.status) : "";
    const s = this.plugin?.settings || {};
    const optResolved =
      typeof CORE !== "undefined" && typeof CORE.resolveOpticalCoverAttrs === "function"
        ? CORE.resolveOpticalCoverAttrs({ surface: "book", hasImage: Boolean(coverSrc) }, s)
        : null;
    const canSvgFallback = Boolean(
      typeof CORE !== "undefined" &&
        typeof CORE.buildOpticalFallbackCover === "function" &&
        (!optResolved || optResolved.treatment !== "clean")
    );
    const buildSvgFallbackDataUri = () => {
      if (!canSvgFallback) return "";
      const accentHex = this.plugin?.getActivePaletteTokens?.()?.accent || shelfColor || "";
      return CORE.buildOpticalFallbackCover(
        {
          title: String(title || "Untitled Book"),
          author: authorText,
          category: categoryText || badgeText || "Library",
          badge: badgeText || "",
          kind: "book",
        },
        { aspect: optResolved?.effectiveAspect === "square" ? "square" : "book", accentHex }
      ).dataUri;
    };

    const buildSpineNode = (targetParent) => {
      const spine = targetParent.createDiv({ cls: "at-book-spine" });
      if (shelfColor) spine.style.setProperty("--book-shelf-color", shelfColor);
      if (isFramed) {
        spine.createSpan({ cls: "at-book-spine-rule", attr: { "aria-hidden": "true" } });
        const body = spine.createDiv({ cls: "at-book-spine-body" });
        body.createSpan({ cls: "at-book-spine-title", text: String(title || "Book").slice(0, 52) });
        if (authorText) body.createSpan({ cls: "at-book-spine-author", text: authorText.slice(0, 32) });
        if (badgeText) spine.createSpan({ cls: "at-book-spine-fmt", text: badgeText });
      } else {
        spine.createSpan({ text: String(title || "Book").slice(0, 36) });
        if (badgeText) spine.createSpan({ text: badgeText, attr: { style: "opacity:0.7; font-size:9px;" } });
      }
      spine.addEventListener("click", onClick);
      return spine;
    };

    if (!isFramed) {
      if (!coverSrc) {
        const fbUri = buildSvgFallbackDataUri();
        if (fbUri) {
          const fbImg = parent.createEl("img", {
            cls: "at-book-thumb at-opt-fallback-img",
            attr: { src: fbUri, alt: title, draggable: "false", "data-at-optical-fallback": "1" },
          });
          fbImg.addEventListener("click", onClick);
          return fbImg;
        }
        return buildSpineNode(parent);
      }
      const img = parent.createEl("img", { cls: "at-book-thumb", attr: { src: coverSrc, alt: title, draggable: "false", decoding: "async", width: "92", height: "138" } });
      img.addEventListener("click", onClick);
      img.addEventListener("error", () => {
        const fbUri = buildSvgFallbackDataUri();
        if (fbUri && img.dataset.atOpticalFallback !== "1") {
          img.dataset.atOpticalFallback = "1";
          img.classList.add("at-opt-fallback-img");
          img.src = fbUri;
          return;
        }
        const spine = document.createElement("div");
        spine.className = "at-book-spine";
        const s1 = document.createElement("span");
        s1.textContent = String(title || "Book").slice(0, 36);
        spine.appendChild(s1);
        if (badgeText) {
          const s2 = document.createElement("span");
          s2.textContent = badgeText;
          s2.style.cssText = "opacity:0.7; font-size:9px;";
          spine.appendChild(s2);
        }
        spine.addEventListener("click", onClick);
        img.replaceWith(spine);
      });
      return img;
    }

    const useFallbackSvg = !coverSrc && canSvgFallback;
    const frame = parent.createDiv({
      cls: `at-book-cover-frame${coverSrc || useFallbackSvg ? " has-cover-img" : " is-cloth-spine"}${useFallbackSvg ? " is-optical-fallback" : ""}${progress > 0 ? " has-cover-prog" : ""}${status === "finished" ? " is-cover-finished" : ""}`,
    });
    if (shelfColor) frame.style.setProperty("--book-shelf-color", shelfColor);
    if (optResolved) {
      for (const cls of optResolved.classes) frame.classList.add(cls);
      for (const [k, v] of Object.entries(optResolved.attrs)) frame.setAttribute(k, String(v));
    }
    // Tag library book covers for Books-only default Optical Loupe matching
    frame.setAttribute("data-at-optical-surface", "books");

    if (!coverSrc) {
      if (useFallbackSvg) {
        const fbUri = buildSvgFallbackDataUri();
        const fbImg = frame.createEl("img", {
          cls: "at-book-thumb at-opt-fallback-img",
          attr: { src: fbUri, alt: title, draggable: "false", "data-at-optical-fallback": "1" },
        });
        frame.dataset.atOpticalFallback = "1";
        fbImg.addEventListener("click", onClick);
      } else {
        buildSpineNode(frame);
      }
    } else {
      const img = frame.createEl("img", {
        cls: "at-book-thumb",
        attr: { src: coverSrc, alt: title, draggable: "false", decoding: "async", width: "92", height: "138" },
      });
      img.addEventListener("click", onClick);
      img.addEventListener("error", () => {
        if (typeof opts?.onCoverError === "function") {
          try { opts.onCoverError(); } catch (_) {}
        }
        const fbUri = buildSvgFallbackDataUri();
        if (fbUri && img.dataset.atOpticalFallback !== "1") {
          img.dataset.atOpticalFallback = "1";
          img.classList.add("at-opt-fallback-img");
          frame.classList.add("is-optical-fallback");
          frame.dataset.atOpticalFallback = "1";
          img.src = fbUri;
          return;
        }
        frame.removeClass("has-cover-img");
        frame.addClass("is-cloth-spine");
        const spine = document.createElement("div");
        spine.className = "at-book-spine";
        if (shelfColor) spine.style.setProperty("--book-shelf-color", shelfColor);
        const rule = document.createElement("span");
        rule.className = "at-book-spine-rule";
        rule.setAttribute("aria-hidden", "true");
        spine.appendChild(rule);
        const body = document.createElement("div");
        body.className = "at-book-spine-body";
        const s1 = document.createElement("span");
        s1.className = "at-book-spine-title";
        s1.textContent = String(title || "Book").slice(0, 52);
        body.appendChild(s1);
        if (authorText) {
          const sa = document.createElement("span");
          sa.className = "at-book-spine-author";
          sa.textContent = authorText.slice(0, 32);
          body.appendChild(sa);
        }
        spine.appendChild(body);
        if (badgeText) {
          const s2 = document.createElement("span");
          s2.className = "at-book-spine-fmt";
          s2.textContent = badgeText;
          spine.appendChild(s2);
        }
        spine.addEventListener("click", onClick);
        img.replaceWith(spine);
      });
    }

    if (status === "finished") {
      const donePill = frame.createSpan({ cls: "at-book-cover-badge is-done", attr: { "aria-hidden": "true" } });
      mountAtIcon(donePill, "check", { size: 10 });
    } else if (progress > 0) {
      frame.createSpan({ cls: "at-book-cover-badge", text: `${progress}%`, attr: { "aria-hidden": "true" } });
    }

    if (progress > 0) {
      const progTrack = frame.createDiv({ cls: "at-book-cover-prog", attr: { "aria-hidden": "true" } });
      progTrack.createDiv({ cls: "at-book-cover-prog-fill", attr: { style: `width:${progress}%` } });
    }

    return frame;
  }

  openTeleprompterModal(item, initialMode = "teleprompter") {
    if (!item) return;
    new AtelierSmartTeleprompterModal(this.app, this, item, initialMode).open();
  }
  }

  /* ==========================================================================
     WAVE 24 — SMART VOICE-FOLLOW & ACTIVE-WORD TELEPROMPTER ENGINE
     Pure tokenizer + forward sliding-window fuzzy speech matcher + Modal UI
     ========================================================================== */
  const _TP_CUE_RE =
    /(\[(?:B-?ROLL|PAUSE|CUT|SFX|MUSIC|GFX|ZOOM|BEAT|TITLE|NOTE|SHOT|TRANSITION|CAMERA|HOLD|SMILE|SLOW|FAST)[^\]]*\])/gi;

  const _TP_FILLER_WORDS = new Set([
    "um", "uh", "uhh", "umm", "erm", "er", "hmm", "hm", "ah", "ahh", "mm", "mhm",
  ]);

  const _TP_STOP_WORDS = new Set([
    "the", "a", "an", "to", "of", "in", "on", "is", "it", "and", "or", "for",
    "at", "by", "be", "as", "we", "i", "you", "that", "this", "with", "are",
    "was", "so", "if", "do", "my", "me", "he", "she", "they", "but", "not",
  ]);

  const _TP_NUM_ALIASES = {
    "0": "zero", "1": "one", "2": "two", "3": "three", "4": "four",
    "5": "five", "6": "six", "7": "seven", "8": "eight", "9": "nine",
    "10": "ten", "11": "eleven", "12": "twelve", "13": "thirteen",
    "14": "fourteen", "15": "fifteen", "16": "sixteen", "17": "seventeen",
    "18": "eighteen", "19": "nineteen", "20": "twenty", "30": "thirty",
    "40": "forty", "50": "fifty", "60": "sixty", "100": "hundred",
  };

  const _TP_ABBREV_RE = /\b(?:mr|mrs|ms|dr|prof|sr|jr|st|vs|etc|e\.g|i\.e|fig|no)\.?$/i;

  function _tpNormalizeWord(raw) {
    let s = String(raw || "")
      .toLowerCase()
      .replace(/[\u2018\u2019\u02bc]/g, "'")
      .replace(/^[^a-z0-9']+|[^a-z0-9']+$/g, "")
      .replace(/'+/g, "'");
    if (!s) return "";
    if (_TP_NUM_ALIASES[s]) return _TP_NUM_ALIASES[s];
    return s;
  }

  function _tpStripApos(s) {
    return String(s || "").replace(/'/g, "");
  }

  function _tpLevenshtein(a, b, maxDist = 2) {
    if (a === b) return 0;
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > maxDist) return maxDist + 1;
    if (la === 0) return lb;
    if (lb === 0) return la;
    let prev = new Array(lb + 1);
    let curr = new Array(lb + 1);
    for (let j = 0; j <= lb; j++) prev[j] = j;
    for (let i = 1; i <= la; i++) {
      curr[0] = i;
      let rowMin = i;
      const ca = a.charCodeAt(i - 1);
      for (let j = 1; j <= lb; j++) {
        const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
        const v = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
        curr[j] = v;
        if (v < rowMin) rowMin = v;
      }
      if (rowMin > maxDist) return maxDist + 1;
      const tmp = prev;
      prev = curr;
      curr = tmp;
    }
    return prev[lb];
  }

  function _tpWordSimilarity(rawA, rawB) {
    const a = _tpNormalizeWord(rawA);
    const b = _tpNormalizeWord(rawB);
    if (!a || !b) return 0;
    if (a === b) return 1.0;
    const aa = _tpStripApos(a);
    const bb = _tpStripApos(b);
    if (!aa || !bb) return 0;
    if (aa === bb) return 0.98;
    const minLen = Math.min(aa.length, bb.length);
    const maxLen = Math.max(aa.length, bb.length);
    if (minLen >= 4 && maxLen - minLen <= 3 && (aa.startsWith(bb) || bb.startsWith(aa))) {
      return 0.88;
    }
    // Shared root prefix for inflections ("creating"/"create", "walked"/"walking")
    if (minLen >= 4 && maxLen - minLen <= 3) {
      let pref = 0;
      while (pref < minLen && aa.charCodeAt(pref) === bb.charCodeAt(pref)) pref++;
      if (pref >= 4 && pref / minLen >= 0.72) return 0.84;
    }
    const maxEdit = maxLen >= 6 ? 2 : 1;
    const dist = _tpLevenshtein(aa, bb, maxEdit);
    if (dist === 1) {
      if (minLen >= 4) return 0.86;
      if (minLen === 3) return 0.72;
      return 0;
    }
    if (dist === 2 && minLen >= 6) return 0.74;
    return 0;
  }

  function _tpCleanLineText(lineText) {
    return String(lineText || "")
      .replace(/!\[\[[^\]]+\]\]/g, "")
      .replace(/!\[[^\]]*\]\([^)]+\)/g, "")
      .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
      .replace(/\[\[([^\]]+)\]\]/g, "$1")
      .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
      .replace(/[*_`~]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function _tpSplitRawSegments(cleanText) {
    const segs = [];
    _TP_CUE_RE.lastIndex = 0;
    const parts = cleanText.split(_TP_CUE_RE);
    for (const part of parts) {
      if (!part) continue;
      _TP_CUE_RE.lastIndex = 0;
      if (_TP_CUE_RE.test(part)) {
        segs.push({ kind: "cue", text: part.trim() });
      } else {
        const words = part.trim().split(/\s+/).filter(Boolean);
        for (const w of words) {
          segs.push({ kind: "word", raw: w });
        }
      }
    }
    _TP_CUE_RE.lastIndex = 0;
    return segs;
  }

  function _tpTokenizeParagraphIntoLines(cleanText, state) {
    const segs = _tpSplitRawSegments(cleanText);
    if (segs.length === 0) return [];
    const lines = [];
    let curTokens = [];
    let wordsInLine = 0;
    const MAX_LINE_WORDS = 14;
    const SOFT_BREAK_MIN = 8;

    const flushLine = (advanceSentence) => {
      if (curTokens.length === 0) return;
      lines.push({
        lineIdx: state.nextLineIdx++,
        sentIdx: state.curSentIdx,
        tokens: curTokens,
      });
      curTokens = [];
      wordsInLine = 0;
      if (advanceSentence) {
        state.curSentIdx += 1;
        state.sentStarted = false;
      }
    };

    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      if (seg.kind === "cue") {
        curTokens.push({ kind: "cue", text: seg.text });
        if (/\[PAUSE\b|\[BEAT\b|\[HOLD\b/i.test(seg.text) && state.words.length > 0) {
          state.words[state.words.length - 1].hasPauseCueAfter = true;
        }
        continue;
      }

      const norm = _tpNormalizeWord(seg.raw);
      if (!norm) {
        // Standalone punctuation/dash token — attach to previous word visually or keep as non-spoken punct
        curTokens.push({ kind: "punct", raw: seg.raw });
        continue;
      }

      const wordIdx = state.words.length;
      if (!state.sentStarted) {
        state.sentenceStarts.push(wordIdx);
        state.sentStarted = true;
      }
      const lineIdx = state.nextLineIdx;
      const sentIdx = state.curSentIdx;
      const strippedTail = seg.raw.replace(/["'”’)\]]+$/, "");
      const isSentenceEnd =
        /[.!?]$/.test(strippedTail) &&
        !_TP_ABBREV_RE.test(strippedTail) &&
        !/\d+\.\d+$/.test(strippedTail);
      const isSoftClauseEnd = /[,;:—–]$/.test(strippedTail);

      const wordRec = {
        idx: wordIdx,
        raw: seg.raw,
        norm,
        lineIdx,
        sentIdx,
        isSentenceEnd,
        hasPauseCueAfter: false,
      };
      state.words.push(wordRec);
      curTokens.push({
        kind: "word",
        wordIdx,
        lineIdx,
        sentIdx,
        raw: seg.raw,
        norm,
        isSentenceEnd,
      });
      wordsInLine++;

      // Keep trailing inline cue right after a sentence-end word on the same line
      if (isSentenceEnd) {
        while (i + 1 < segs.length && segs[i + 1].kind === "cue") {
          const nextCue = segs[++i];
          curTokens.push({ kind: "cue", text: nextCue.text });
          if (/\[PAUSE\b|\[BEAT\b|\[HOLD\b/i.test(nextCue.text)) {
            wordRec.hasPauseCueAfter = true;
          }
        }
        flushLine(true);
      } else if (wordsInLine >= MAX_LINE_WORDS || (wordsInLine >= SOFT_BREAK_MIN && isSoftClauseEnd)) {
        flushLine(false);
      }
    }

    if (curTokens.length > 0) {
      flushLine(true);
    }
    return lines;
  }

  function tokenizeTeleprompterScript(bodyText = "", hookText = "") {
    const rawBlocks =
      typeof CORE !== "undefined" && typeof CORE.cleanScriptForTeleprompter === "function"
        ? CORE.cleanScriptForTeleprompter(bodyText || "")
        : String(bodyText || "")
            .split(/\n+/)
            .map((l) => l.trim())
            .filter(Boolean)
            .map((l) =>
              /^#{1,4}\s+/.test(l)
                ? { kind: "heading", text: l.replace(/^#{1,4}\s+/, "").trim() }
                : { kind: "para", text: l }
            );

    const state = {
      words: [],
      sentenceStarts: [],
      nextLineIdx: 0,
      curSentIdx: 0,
      sentStarted: false,
    };

    const blocks = [];
    const cleanHook = _tpCleanLineText(hookText || "");
    if (cleanHook) {
      const hookLines = _tpTokenizeParagraphIntoLines(cleanHook, state);
      if (hookLines.length > 0) {
        blocks.push({ kind: "hook", lines: hookLines });
      }
    }

    const normHook = cleanHook ? cleanHook.toLowerCase().replace(/…$/, "").trim() : "";
    let skippedDupHook = false;
    for (const blk of rawBlocks) {
      if (!blk || !blk.text) continue;
      if (blk.kind === "heading") {
        blocks.push({ kind: "heading", text: _tpCleanLineText(blk.text) || blk.text });
        continue;
      }
      const cleanPara = _tpCleanLineText(blk.text);
      if (!cleanPara) continue;
      let paraText = cleanPara;
      if (
        !skippedDupHook &&
        normHook &&
        normHook.length >= 16 &&
        paraText.toLowerCase().startsWith(normHook.slice(0, Math.min(36, normHook.length)))
      ) {
        skippedDupHook = true;
        const remainder = paraText.slice(cleanHook.length).trim();
        if (!remainder || remainder.length < 12) continue;
        paraText = remainder;
      }
      const paraLines = _tpTokenizeParagraphIntoLines(paraText, state);
      if (paraLines.length > 0) {
        blocks.push({ kind: "para", lines: paraLines });
      }
    }

    return {
      blocks,
      words: state.words,
      sentenceStarts: state.sentenceStarts,
      lineCount: state.nextLineIdx,
    };
  }

  /**
   * Resilient forward sliding-window fuzzy word matcher for Voice-Follow mode.
   * Searches up to `windowAhead` (default 18) words ahead from `cursorIdx`,
   * ignores spoken filler words & punctuation, and tolerates minor stumbles/skips.
   */
  function matchTeleprompterSpeech(transcript, words, cursorIdx = 0, opts = {}) {
    const list = Array.isArray(words) ? words : [];
    const total = list.length;
    if (total === 0) {
      return { matched: false, nextIdx: 0, confidence: 0, matchedWord: "", reason: "empty-script" };
    }
    const cur = Math.max(0, Math.min(total - 1, Math.floor(Number(cursorIdx) || 0)));
    const windowAhead = Math.max(4, Math.min(36, Number(opts.windowAhead) || 18));
    const winEnd = Math.min(total - 1, cur + windowAhead);

    const spoken = String(transcript || "")
      .split(/\s+/)
      .map(_tpNormalizeWord)
      .filter((w) => w && !_TP_FILLER_WORDS.has(w));

    if (spoken.length === 0) {
      return { matched: false, nextIdx: cur, confidence: 0, matchedWord: "", reason: "no-spoken-tokens" };
    }

    const tail = spoken.slice(-12);
    const tLen = tail.length;
    const lastTok = tail[tLen - 1];
    const prevTok = tLen >= 2 ? tail[tLen - 2] : "";
    const prev2Tok = tLen >= 3 ? tail[tLen - 3] : "";
    const isContentWord = (w) => Boolean(w && w.length >= 4 && !_TP_STOP_WORDS.has(w));

    // Pass 1: Bigram / Trigram forward anchor (tolerates 1 skipped or stumbled word)
    let bestAnchor = null;
    if (tLen >= 2) {
      for (let j = cur; j <= winEnd; j++) {
        const wLast = list[j].norm;
        const simLast = _tpWordSimilarity(lastTok, wLast);
        if (simLast < 0.72) continue;

        let pairBest = 0;
        let hasContentAnchor = isContentWord(lastTok) || isContentWord(wLast);

        // Adjacent script bigram (j-1, j) vs spoken (prevTok, lastTok)
        if (j - 1 >= Math.max(0, cur - 1)) {
          const simPrev = _tpWordSimilarity(prevTok, list[j - 1].norm);
          if (simPrev >= 0.72) {
            let s = simLast + simPrev;
            if (isContentWord(prevTok) || isContentWord(list[j - 1].norm)) hasContentAnchor = true;
            // Trigram confirmation bonus
            if (prev2Tok && j - 2 >= Math.max(0, cur - 2)) {
              const simPrev2 = _tpWordSimilarity(prev2Tok, list[j - 2].norm);
              if (simPrev2 >= 0.72) s += simPrev2 * 0.65;
            }
            if (s > pairBest) pairBest = s;
          }
        }

        // Tolerate 1 skipped script word: (j-2, j) vs spoken (prevTok, lastTok)
        if (j - 2 >= Math.max(0, cur - 1)) {
          const simSkipScript = _tpWordSimilarity(prevTok, list[j - 2].norm);
          if (simSkipScript >= 0.78) {
            if (isContentWord(prevTok) || isContentWord(list[j - 2].norm)) hasContentAnchor = true;
            const s = simLast + simSkipScript - 0.08;
            if (s > pairBest) pairBest = s;
          }
        }

        // Tolerate 1 stumbled/extra spoken word: script (j-1, j) vs spoken (prev2Tok, lastTok)
        if (prev2Tok && j - 1 >= Math.max(0, cur - 1)) {
          const simStumbleSpeech = _tpWordSimilarity(prev2Tok, list[j - 1].norm);
          if (simStumbleSpeech >= 0.78) {
            if (isContentWord(prev2Tok) || isContentWord(list[j - 1].norm)) hasContentAnchor = true;
            const s = simLast + simStumbleSpeech - 0.1;
            if (s > pairBest) pairBest = s;
          }
        }

        if (pairBest >= 1.5) {
          const dist = j - cur;
          // Require at least one content word or trigram if jumping far (> 8 words)
          if (dist > 8 && !hasContentAnchor && pairBest < 2.15) continue;
          const rankScore = pairBest - dist * 0.032;
          if (!bestAnchor || rankScore > bestAnchor.rankScore) {
            bestAnchor = { idx: j, score: pairBest, rankScore, word: list[j].raw };
          }
        }
      }
    }

    if (bestAnchor) {
      return {
        matched: true,
        nextIdx: bestAnchor.idx,
        confidence: Math.min(1, Number((bestAnchor.score / 2).toFixed(2))),
        matchedWord: bestAnchor.word,
        reason: bestAnchor.idx > cur + 2 ? "sliding-anchor-recovery" : "sliding-anchor",
      };
    }

    // Pass 2: Immediate forward word progression (0..2 words ahead — handles stop words smoothly)
    const nearEnd = Math.min(winEnd, cur + 2);
    for (let j = cur; j <= nearEnd; j++) {
      const sim = _tpWordSimilarity(lastTok, list[j].norm);
      if (sim >= 0.78) {
        return {
          matched: true,
          nextIdx: j,
          confidence: Number(sim.toFixed(2)),
          matchedWord: list[j].raw,
          reason: "immediate-word",
        };
      }
    }

    // Pass 3: Single content-word stumble recovery within short forward lookahead (+3..+6)
    if (isContentWord(lastTok)) {
      const contentEnd = Math.min(winEnd, cur + 6);
      for (let j = cur + 3; j <= contentEnd; j++) {
        const sim = _tpWordSimilarity(lastTok, list[j].norm);
        if (sim >= 0.84) {
          return {
            matched: true,
            nextIdx: j,
            confidence: Number(sim.toFixed(2)),
            matchedWord: list[j].raw,
            reason: "content-stumble-skip",
          };
        }
      }
    }

    // Pass 4: Check second-to-last spoken word in case trailing interim token is half-formed
    if (prevTok && isContentWord(prevTok)) {
      const fallbackEnd = Math.min(winEnd, cur + 4);
      for (let j = cur; j <= fallbackEnd; j++) {
        const sim = _tpWordSimilarity(prevTok, list[j].norm);
        if (sim >= 0.86) {
          return {
            matched: true,
            nextIdx: j,
            confidence: Number((sim * 0.9).toFixed(2)),
            matchedWord: list[j].raw,
            reason: "trailing-interim-fallback",
          };
        }
      }
    }

    return { matched: false, nextIdx: cur, confidence: 0, matchedWord: "", reason: "no-match" };
  }

  if (typeof CORE !== "undefined" && CORE && typeof CORE === "object") {
    CORE.tokenizeTeleprompterScript = tokenizeTeleprompterScript;
    CORE.matchTeleprompterSpeech = matchTeleprompterSpeech;
    CORE.tpWordSimilarity = _tpWordSimilarity;
  }
  if (typeof globalThis !== "undefined") {
    globalThis.AT_TELEPROMPTER_ENGINE = {
      tokenizeTeleprompterScript,
      matchTeleprompterSpeech,
      wordSimilarity: _tpWordSimilarity,
      normalizeWord: _tpNormalizeWord,
    };
  }

  const _TP_PACE_PRESETS = [
    { id: "slow", label: "Slow", wpm: 115 },
    { id: "natural", label: "Natural", wpm: 150 },
    { id: "crisp", label: "Crisp", wpm: 180 },
  ];

  class AtelierSmartTeleprompterModal extends Modal {
    constructor(app, view, item, initialMode = "teleprompter") {
      super(app);
      this.view = view;
      this.item = item;
      this.mode = initialMode === "peek" ? "peek" : "teleprompter";
      const savedWpm = Number(this.view?.plugin?.settings?.teleprompterWpm);
      // Preserve 150 wpm conversational Natural default (and Wave 13 parity); honor explicit user customization
      this.wpm = Number.isFinite(savedWpm) && savedWpm >= 90 && savedWpm <= 220 && savedWpm !== 145 ? savedWpm : 150;
      this.fontSize = 34;
      this.mirrored = false;
      this.playing = false;
      this.voiceFollowActive = false;
      this.voiceStatus = "auto"; // "auto" | "listening" | "locked" | "fallback"
      this.voiceStatusText = "Auto-pace mode";
      this.voiceStatusTitle = "Opt-in Voice Follow uses your microphone to pace the script as you speak";
      this._countdownActive = false;
      this._countdownTimer = null;
      this._rafId = 0;
      this._voiceScrollRaf = 0;
      this._manualScrollRaf = 0;
      this._lastTs = 0;
      this._scrollCarry = 0;
      this._wordFloat = 0;
      this._targetScrollTop = null;
      this._isProgrammaticScroll = false;
      this._bodyText = "";
      this._scriptData = { blocks: [], words: [], sentenceStarts: [], lineCount: 0 };
      this._wordEls = [];
      this._lineEls = new Map();
      this._currentWordIdx = 0;
      this._prevWordIdx = -1;
      this._prevLineIdx = -1;
      this._recognition = null;
      this._heardSnippet = "";
      this._stageEl = null;
      this._stageWrapEl = null;
      this._countdownEl = null;
      this._progressFillEl = null;
      this._progressMetaEl = null;
      this._playBtn = null;
      this._voiceBtn = null;
      this._statusPillEl = null;
      this._heardEl = null;
      this._wpmLbl = null;
      this._wpmSliderEl = null;
      this._presetBtns = [];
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
      this.cancelCountdown();
      this.stopVoiceFollow(true);
      this.stopScroll();
      if (this._voiceScrollRaf) {
        cancelAnimationFrame(this._voiceScrollRaf);
        this._voiceScrollRaf = 0;
      }
      if (this._manualScrollRaf) {
        cancelAnimationFrame(this._manualScrollRaf);
        this._manualScrollRaf = 0;
      }
      if (this._kbAbortCtrl) {
        try { this._kbAbortCtrl.abort(); } catch (_) {}
        this._kbAbortCtrl = null;
      }
      window.removeEventListener("keydown", this._onKeyDown, true);
    }

    _getSpeechRecognitionCtor() {
      if (typeof window === "undefined") return null;
      return window.SpeechRecognition || window.webkitSpeechRecognition || null;
    }

    _setStatusPill(mode, label, title = "") {
      this.voiceStatus = mode;
      this.voiceStatusText = label;
      if (title) this.voiceStatusTitle = title;
      if (this._statusPillEl) {
        this._statusPillEl.setText(label);
        this._statusPillEl.dataset.tpStatus = mode;
        this._statusPillEl.toggleClass("is-listening", mode === "listening" || mode === "locked");
        this._statusPillEl.toggleClass("is-locked", mode === "locked");
        this._statusPillEl.toggleClass("is-fallback", mode === "fallback");
        if (this.voiceStatusTitle) this._statusPillEl.setAttribute("title", this.voiceStatusTitle);
      }
      if (this._voiceBtn) {
        const active = this.voiceFollowActive;
        this._voiceBtn.toggleClass("active", active);
        this._voiceBtn.toggleClass("is-voice-live", active);
        this._voiceBtn.setAttribute("aria-pressed", active ? "true" : "false");
        applyModalBtnIcon(this._voiceBtn, "mic", active ? "Voice On" : "Voice Follow", { size: 12.5, accent: active });
      }
      if (this._heardEl) {
        this._heardEl.style.display = this.voiceFollowActive && this._heardSnippet ? "" : "none";
        this._heardEl.setText(this._heardSnippet ? `“${this._heardSnippet}”` : "");
      }
    }

    _persistWpm() {
      if (this.view?.plugin?.settings) {
        this.view.plugin.settings.teleprompterWpm = this.wpm;
        this.view.plugin.saveSettings?.().catch?.(() => {});
      }
    }

    setWpm(nextWpm, persist = false) {
      this.wpm = Math.max(90, Math.min(220, Math.round(Number(nextWpm) || 150)));
      this.updateWpmUi();
      if (persist) this._persistWpm();
    }

    updateWpmUi() {
      if (this._wpmLbl) this._wpmLbl.setText(`${this.wpm} wpm`);
      if (this._wpmSliderEl && Number(this._wpmSliderEl.value) !== this.wpm) {
        this._wpmSliderEl.value = String(this.wpm);
      }
      for (const [presetWpm, btn] of this._presetBtns) {
        const isMatch = Math.abs(this.wpm - presetWpm) <= 5;
        btn.toggleClass("active", isMatch);
        btn.setAttribute("aria-pressed", isMatch ? "true" : "false");
      }
      if (this._durBadgeEl && this.item) {
        const totalWords = this._scriptData.words.length || this.item.wordCount || 0;
        const dur = CORE.estimateSpeakDuration(totalWords, this.item.format, this.wpm);
        const txt = dur.label
          ? `${dur.label}${dur.overShortLimit ? " · >60s" : ""} · ${totalWords.toLocaleString()}w`
          : totalWords > 0
          ? `${totalWords.toLocaleString()}w`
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
      this._updateProgressUi();
    }

    adjustFontSize(delta) {
      this.fontSize = Math.max(22, Math.min(54, this.fontSize + delta));
      if (this._sizeLbl) this._sizeLbl.setText(`${this.fontSize}px`);
      if (this._stageEl) {
        this._stageEl.style.setProperty("--at-tp-size", `${this.fontSize}px`);
        this._scrollToWord(this._currentWordIdx, true);
      }
    }

    _updateProgressUi() {
      const total = this._scriptData.words.length;
      if (total <= 0) return;
      const pct = Math.max(0, Math.min(100, Math.round(((this._currentWordIdx + 1) / total) * 100)));
      if (this._progressFillEl) this._progressFillEl.style.width = `${pct}%`;
      if (this._progressMetaEl) {
        const remWords = Math.max(0, total - (this._currentWordIdx + 1));
        const remSec = Math.round((remWords / Math.max(60, this.wpm)) * 60);
        const remStr = remSec >= 60 ? `${Math.floor(remSec / 60)}m ${remSec % 60}s left` : `${remSec}s left`;
        this._progressMetaEl.setText(`${this._currentWordIdx + 1}/${total}w · ${remStr}`);
      }
    }

    _applyWordHighlight(nextIdx) {
      const total = this._wordEls.length;
      if (total === 0) return;
      const clamped = Math.max(0, Math.min(total - 1, Math.floor(nextIdx)));
      const prev = this._prevWordIdx;
      this._currentWordIdx = clamped;

      if (prev === clamped) return;

      if (prev < 0) {
        for (let i = 0; i < total; i++) {
          const el = this._wordEls[i];
          el.classList.toggle("is-tp-spoken", i < clamped);
          el.classList.toggle("is-tp-current-word", i === clamped);
        }
      } else if (clamped > prev) {
        for (let i = prev; i < clamped; i++) {
          const el = this._wordEls[i];
          if (el) {
            el.classList.remove("is-tp-current-word");
            el.classList.add("is-tp-spoken");
          }
        }
        const curEl = this._wordEls[clamped];
        if (curEl) {
          curEl.classList.remove("is-tp-spoken");
          curEl.classList.add("is-tp-current-word");
        }
      } else {
        for (let i = clamped + 1; i <= prev; i++) {
          const el = this._wordEls[i];
          if (el) {
            el.classList.remove("is-tp-spoken");
            el.classList.remove("is-tp-current-word");
          }
        }
        const curEl = this._wordEls[clamped];
        if (curEl) {
          curEl.classList.remove("is-tp-spoken");
          curEl.classList.add("is-tp-current-word");
        }
      }

      const nextLineIdx = this._scriptData.words[clamped]?.lineIdx ?? -1;
      if (nextLineIdx !== this._prevLineIdx) {
        if (this._prevLineIdx >= 0) {
          const oldLine = this._lineEls.get(this._prevLineIdx);
          if (oldLine) oldLine.classList.remove("is-tp-active-line");
        }
        const newLine = this._lineEls.get(nextLineIdx);
        if (newLine) newLine.classList.add("is-tp-active-line");
        this._prevLineIdx = nextLineIdx;
      }

      this._prevWordIdx = clamped;
      this._updateProgressUi();
    }

    _computeWordTargetScrollTop(wordIdx) {
      if (!this._stageEl || this._wordEls.length === 0) return 0;
      const el = this._wordEls[Math.max(0, Math.min(this._wordEls.length - 1, wordIdx))];
      if (!el) return 0;
      const stageRect = this._stageEl.getBoundingClientRect();
      const elRect = el.getBoundingClientRect();
      const eyelineOffset = stageRect.height * 0.34;
      const deltaY = elRect.top + elRect.height * 0.5 - (stageRect.top + eyelineOffset);
      const maxScroll = Math.max(0, this._stageEl.scrollHeight - this._stageEl.clientHeight);
      return Math.max(0, Math.min(maxScroll, this._stageEl.scrollTop + deltaY));
    }

    _scrollToWord(wordIdx, immediate = false) {
      if (!this._stageEl || this._wordEls.length === 0) return;
      const target = this._computeWordTargetScrollTop(wordIdx);
      if (immediate) {
        this._targetScrollTop = null;
        this._isProgrammaticScroll = true;
        this._stageEl.scrollTop = target;
        requestAnimationFrame(() => {
          this._isProgrammaticScroll = false;
        });
        return;
      }
      this._targetScrollTop = target;
      this._ensureSmoothScrollLoop();
    }

    _ensureSmoothScrollLoop() {
      if (this._voiceScrollRaf) return;
      const tick = () => {
        if (this._closed || !this._stageEl || this._targetScrollTop === null) {
          this._voiceScrollRaf = 0;
          return;
        }
        const cur = this._stageEl.scrollTop;
        const diff = this._targetScrollTop - cur;
        if (Math.abs(diff) <= 0.75) {
          this._isProgrammaticScroll = true;
          this._stageEl.scrollTop = this._targetScrollTop;
          this._targetScrollTop = null;
          this._voiceScrollRaf = 0;
          requestAnimationFrame(() => {
            this._isProgrammaticScroll = false;
          });
          return;
        }
        this._isProgrammaticScroll = true;
        this._stageEl.scrollTop = cur + diff * 0.16;
        requestAnimationFrame(() => {
          this._isProgrammaticScroll = false;
        });
        this._voiceScrollRaf = requestAnimationFrame(tick);
      };
      this._voiceScrollRaf = requestAnimationFrame(tick);
    }

    _syncActiveWordFromViewport() {
      if (!this._stageEl || this._wordEls.length === 0) return;
      const stageRect = this._stageEl.getBoundingClientRect();
      if (stageRect.height <= 0) return;
      const bandY = stageRect.top + stageRect.height * 0.34;
      let bestIdx = this._currentWordIdx;
      let bestDist = Infinity;
      // Find first word on the line closest to the optical reading band
      for (let i = 0; i < this._wordEls.length; i++) {
        const r = this._wordEls[i].getBoundingClientRect();
        if (r.height === 0 && r.width === 0) continue;
        if (r.bottom < stageRect.top - 40) continue;
        if (r.top > stageRect.bottom + 40) break;
        const midY = r.top + r.height * 0.5;
        const dist = Math.abs(midY - bandY);
        if (dist + 0.5 < bestDist) {
          bestDist = dist;
          bestIdx = i;
        }
      }
      this._wordFloat = bestIdx;
      this._applyWordHighlight(bestIdx);
    }

    jumpSentence(delta) {
      const starts = this._scriptData.sentenceStarts || [];
      if (starts.length === 0) return;
      let curSentIdx = 0;
      for (let i = 0; i < starts.length; i++) {
        if (starts[i] <= this._currentWordIdx) curSentIdx = i;
        else break;
      }
      // If pressing ← mid-sentence (> 2 words in), snap to current sentence start first; else go previous sentence
      let targetSentIdx = curSentIdx + delta;
      if (delta < 0 && this._currentWordIdx > starts[curSentIdx] + 2) {
        targetSentIdx = curSentIdx;
      }
      targetSentIdx = Math.max(0, Math.min(starts.length - 1, targetSentIdx));
      const targetWord = starts[targetSentIdx];
      this._wordFloat = targetWord;
      this._applyWordHighlight(targetWord);
      this._scrollToWord(targetWord, false);
    }

    resetToTop() {
      this.cancelCountdown();
      this.stopScroll();
      this._wordFloat = 0;
      this._prevWordIdx = -1;
      this._prevLineIdx = -1;
      if (this._wordEls.length > 0) this._applyWordHighlight(0);
      this._targetScrollTop = null;
      if (this._stageEl) {
        this._isProgrammaticScroll = true;
        this._stageEl.scrollTop = 0;
        requestAnimationFrame(() => {
          this._isProgrammaticScroll = false;
        });
      }
    }

    cancelCountdown() {
      this._countdownActive = false;
      if (this._countdownTimer) {
        clearInterval(this._countdownTimer);
        this._countdownTimer = null;
      }
      if (this._countdownEl) {
        this._countdownEl.classList.remove("is-open");
        this._countdownEl.setAttribute("aria-hidden", "true");
      }
    }

    startCountdownAndPlay() {
      if (this.mode !== "teleprompter") {
        this.mode = "teleprompter";
        this.renderUi();
      }
      this.stopScroll();
      this.cancelCountdown();
      if (!this._countdownEl) {
        this.togglePlay();
        return;
      }
      this._countdownActive = true;
      let count = 3;
      const numEl = this._countdownEl.querySelector(".at-tp-cd-num");
      const updateNum = (n) => {
        if (numEl) {
          numEl.setText(String(n));
          numEl.classList.remove("is-pop");
          void numEl.offsetWidth;
          numEl.classList.add("is-pop");
        }
      };
      this._countdownEl.classList.add("is-open");
      this._countdownEl.setAttribute("aria-hidden", "false");
      updateNum(count);
      this.view?.plugin?.playSound?.("click");

      this._countdownTimer = setInterval(() => {
        if (this._closed || !this._countdownActive) {
          this.cancelCountdown();
          return;
        }
        count -= 1;
        if (count <= 0) {
          this.cancelCountdown();
          this.startAutoPlay();
        } else {
          updateNum(count);
          this.view?.plugin?.playSound?.("click");
        }
      }, 800);
    }

    stopVoiceFollow(silent = false) {
      this.voiceFollowActive = false;
      this._heardSnippet = "";
      if (this._recognition) {
        const rec = this._recognition;
        this._recognition = null;
        try { rec.onresult = null; } catch (_) {}
        try { rec.onerror = null; } catch (_) {}
        try { rec.onend = null; } catch (_) {}
        try { rec.onstart = null; } catch (_) {}
        try { rec.abort(); } catch (_) {}
        try { rec.stop(); } catch (_) {}
      }
      if (!silent) {
        this._setStatusPill(
          "auto",
          "Auto-pace mode",
          "Auto-pace mode active — click Voice Follow to track your microphone"
        );
      }
    }

    toggleVoiceFollow() {
      if (this.mode !== "teleprompter") {
        this.mode = "teleprompter";
        this.renderUi();
      }
      if (this.voiceFollowActive) {
        this.stopVoiceFollow(false);
        return;
      }
      if (this._scriptData.words.length === 0) {
        this._setStatusPill("fallback", "Auto-pace mode", "Add spoken lines to use Voice Follow");
        return;
      }
      const RecCtor = this._getSpeechRecognitionCtor();
      if (!RecCtor) {
        this.voiceFollowActive = false;
        this._setStatusPill(
          "fallback",
          "Auto-pace mode",
          "Voice recognition isn't available in this environment — continuing in Smart Auto-pace mode"
        );
        if (!this.playing) this.startAutoPlay();
        return;
      }

      // Pause blind auto-scroll when Voice Follow takes over so the prompter waits on your cadence
      this.cancelCountdown();
      this.stopScroll();
      this.voiceFollowActive = true;
      this._heardSnippet = "";
      this._setStatusPill("listening", "Listening…", "Speak naturally — Voice Follow tracks your live pace");

      try {
        const rec = new RecCtor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 2;
        rec.lang = (typeof navigator !== "undefined" && navigator.language) || "en-US";
        this._recognition = rec;

        rec.onstart = () => {
          if (this._closed || !this.voiceFollowActive || this._recognition !== rec) return;
          this._setStatusPill("listening", "Listening…", "Microphone active — start speaking");
        };

        rec.onresult = (event) => {
          if (this._closed || !this.voiceFollowActive || this._recognition !== rec) return;
          const results = event?.results;
          if (!results || results.length === 0) return;
          // Gather recent speech tail from last 2 recognition results for low-latency sliding match
          const startRes = Math.max(0, results.length - 2);
          const chunks = [];
          for (let r = startRes; r < results.length; r++) {
            const alt = results[r]?.[0]?.transcript;
            if (alt) chunks.push(alt.trim());
          }
          const combined = chunks.join(" ").trim();
          if (!combined) return;
          const heardWords = combined.split(/\s+/).filter(Boolean);
          this._heardSnippet = heardWords.slice(-4).join(" ");

          const match = matchTeleprompterSpeech(combined, this._scriptData.words, this._currentWordIdx, {
            windowAhead: 18,
          });
          if (match.matched) {
            this._wordFloat = match.nextIdx;
            this._applyWordHighlight(match.nextIdx);
            this._scrollToWord(match.nextIdx, false);
            this._setStatusPill("locked", "Voice follow", `Tracking your voice (${Math.round(match.confidence * 100)}% match)`);
          } else if (this._heardEl) {
            this._heardEl.style.display = "";
            this._heardEl.setText(`“${this._heardSnippet}”`);
          }
        };

        rec.onerror = (ev) => {
          if (this._closed || this._recognition !== rec) return;
          const errCode = String(ev?.error || "");
          if (errCode === "no-speech") return; // Calmly stay listening through natural pauses
          if (errCode === "aborted") return;
          this.stopVoiceFollow(true);
          const why =
            errCode === "not-allowed" || errCode === "service-not-allowed"
              ? "Microphone permission denied — continuing in Auto-pace mode"
              : "Voice recognition unavailable — continuing in Auto-pace mode";
          this._setStatusPill("fallback", "Auto-pace mode", why);
          if (!this.playing) this.startAutoPlay();
        };

        rec.onend = () => {
          if (this._closed || !this.voiceFollowActive || this._recognition !== rec) return;
          // Gracefully restart continuous session after silence timeout
          setTimeout(() => {
            if (this._closed || !this.voiceFollowActive || this._recognition !== rec) return;
            try {
              rec.start();
            } catch (_) {
              this.stopVoiceFollow(true);
              this._setStatusPill("fallback", "Auto-pace mode", "Voice session ended — switched to Auto-pace mode");
            }
          }, 180);
        };

        rec.start();
      } catch (_) {
        this.stopVoiceFollow(true);
        this._setStatusPill("fallback", "Auto-pace mode", "Microphone unavailable — continuing in Auto-pace mode");
        if (!this.playing) this.startAutoPlay();
      }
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

    startAutoPlay() {
      if (this.mode !== "teleprompter") {
        this.mode = "teleprompter";
        this.renderUi();
      }
      this.cancelCountdown();
      if (this.voiceFollowActive) {
        this.stopVoiceFollow(false);
      }
      const totalWords = this._scriptData.words.length;
      if (totalWords > 0 && this._currentWordIdx >= totalWords - 1) {
        this._wordFloat = 0;
        this._prevWordIdx = -1;
        this._prevLineIdx = -1;
        this._applyWordHighlight(0);
        if (this._stageEl) this._stageEl.scrollTop = 0;
      } else if (totalWords === 0 && this._stageEl) {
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
      this._wordFloat = this._currentWordIdx;
      if (this._playBtn) {
        applyModalBtnIcon(this._playBtn, "pause", "Pause", { size: 12 });
        this._playBtn.toggleClass("active", true);
      }

      const step = (ts) => {
        if (!this.playing || this._closed || !this._stageEl) return;
        if (!this._lastTs) this._lastTs = ts;
        const dt = Math.min(0.1, (ts - this._lastTs) / 1000);
        this._lastTs = ts;

        if (this._wordEls.length > 0) {
          const curRec = this._scriptData.words[Math.min(this._wordEls.length - 1, Math.floor(this._wordFloat))];
          // Natural breathing cadence: slight deceleration at sentence ends & [PAUSE] cues
          const cadenceFactor = curRec?.hasPauseCueAfter ? 0.45 : curRec?.isSentenceEnd ? 0.68 : 1.0;
          const wordsPerSec = (this.wpm / 60) * cadenceFactor;
          this._wordFloat += wordsPerSec * dt;
          const nextIdx = Math.min(this._wordEls.length - 1, Math.floor(this._wordFloat));
          if (nextIdx !== this._currentWordIdx) {
            this._applyWordHighlight(nextIdx);
          }
          // Smoothly ease optical reading band onto current active line
          const targetTop = this._computeWordTargetScrollTop(nextIdx);
          const diff = targetTop - this._stageEl.scrollTop;
          if (Math.abs(diff) > 0.4) {
            this._isProgrammaticScroll = true;
            this._stageEl.scrollTop += diff * Math.min(1, dt * 6.5);
            this._isProgrammaticScroll = false;
          }
          if (this._wordFloat >= this._wordEls.length - 0.05) {
            this._applyWordHighlight(this._wordEls.length - 1);
            this.stopScroll();
            return;
          }
        } else {
          // Fallback pixel scroll when script has no tokenized words
          const maxScroll = this._stageEl.scrollHeight - this._stageEl.clientHeight;
          if (maxScroll <= 0 || this._stageEl.scrollTop >= maxScroll - 2) {
            this.stopScroll();
            return;
          }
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
        }
        this._rafId = requestAnimationFrame(step);
      };
      this._rafId = requestAnimationFrame(step);
    }

    togglePlay() {
      if (this._countdownActive) {
        this.cancelCountdown();
        return;
      }
      if (this.playing) {
        this.stopScroll();
        return;
      }
      this.startAutoPlay();
    }

    handleKey(e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        if (this._countdownActive) {
          this.cancelCountdown();
          return;
        }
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
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        this.jumpSentence(-1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        this.jumpSentence(1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        this.setWpm(this.wpm + 10, true);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        this.setWpm(this.wpm - 10, true);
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
      } else if (e.key === "v" || e.key === "V") {
        e.preventDefault();
        this.toggleVoiceFollow();
      } else if (e.key === "c" || e.key === "C") {
        e.preventDefault();
        this.startCountdownAndPlay();
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        this.resetToTop();
      }
    }

    _mountTokenizedLines(parentEl, lines) {
      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        const lineSpan = parentEl.createSpan({
          cls: "at-tp-line",
          attr: {
            "data-tp-line-idx": String(line.lineIdx),
            "data-tp-sent-idx": String(line.sentIdx),
          },
        });
        this._lineEls.set(line.lineIdx, lineSpan);
        for (let ti = 0; ti < line.tokens.length; ti++) {
          const tok = line.tokens[ti];
          if (ti > 0) lineSpan.appendChild(document.createTextNode(" "));
          if (tok.kind === "cue") {
            lineSpan.createSpan({ cls: "at-tp-cue", text: tok.text });
          } else if (tok.kind === "punct") {
            lineSpan.createSpan({ cls: "at-tp-punct", text: tok.raw });
          } else {
            const wSpan = lineSpan.createSpan({
              cls: "at-tp-word",
              text: tok.raw,
              attr: {
                "data-tp-word-idx": String(tok.wordIdx),
                "data-tp-line-idx": String(tok.lineIdx),
                "data-tp-sent-idx": String(tok.sentIdx),
              },
            });
            this._wordEls[tok.wordIdx] = wSpan;
          }
        }
        if (li < lines.length - 1) parentEl.appendChild(document.createTextNode(" "));
      }
    }

    renderUi() {
      const { contentEl } = this;
      this.cancelCountdown();
      this.stopVoiceFollow(true);
      this.stopScroll();
      contentEl.empty();
      this._durBadgeEl = null;
      this._wordEls = [];
      this._lineEls = new Map();
      this._prevWordIdx = -1;
      this._prevLineIdx = -1;
      this._currentWordIdx = 0;
      this._wordFloat = 0;
      this._presetBtns = [];

      const item = this.item || {};
      const title = normalizeTitle(item.isUntitled && item.firstHeading ? item.firstHeading : item.name || "Untitled Script");
      const hook = item.hook || CORE.extractScriptHook(this._bodyText);
      const outline = Array.isArray(item.outline) && item.outline.length > 0 ? item.outline : CORE.extractScriptOutline(this._bodyText);
      this._scriptData = tokenizeTeleprompterScript(this._bodyText || "", hook);
      const totalWords = this._scriptData.words.length || item.wordCount || 0;
      const dur = CORE.estimateSpeakDuration(totalWords, item.format, this.wpm);
      const readiness = CORE.computeScriptReadiness(item);

      const head = contentEl.createDiv({ cls: "at-panel-head at-modal-head at-tp-head" });
      const titleBox = head.createDiv({ cls: "at-tp-title-box" });
      titleBox.createEl("h2", { text: title });
      const subRow = titleBox.createDiv({ cls: "at-tp-sub-row" });
      if (dur.label || totalWords > 0) {
        this._durBadgeEl = subRow.createSpan({
          cls: `at-speak-badge${dur.overShortLimit ? " warn" : ""}`,
          text: dur.label
            ? `${dur.label}${dur.overShortLimit ? " · >60s" : ""} · ${totalWords.toLocaleString()}w`
            : `${totalWords.toLocaleString()}w`,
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
      if (this.mode === "teleprompter") {
        this._statusPillEl = subRow.createSpan({
          cls: "at-tp-status-pill",
          text: "Auto-pace mode",
          attr: {
            "data-tp-status": "auto",
            role: "status",
            "aria-live": "polite",
            title: this.voiceStatusTitle,
          },
        });
        this._heardEl = subRow.createSpan({ cls: "at-tp-heard-pill" });
        this._heardEl.style.display = "none";
      } else {
        this._statusPillEl = null;
        this._heardEl = null;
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

      // SMART TELEPROMPTER STAGE
      const stageWrap = contentEl.createDiv({ cls: "at-tp-stage-wrap is-smart-tp" });
      this._stageWrapEl = stageWrap;

      // Top hairline spoken-progress rail
      const progBar = stageWrap.createDiv({ cls: "at-tp-prog-track", attr: { "aria-hidden": "true" } });
      this._progressFillEl = progBar.createDiv({ cls: "at-tp-prog-fill" });

      // Upper-third optical reading band + reticle markers
      const readingBand = stageWrap.createDiv({ cls: "at-tp-reading-band", attr: { "aria-hidden": "true" } });
      readingBand.createSpan({ cls: "at-tp-reticle is-left" });
      readingBand.createSpan({ cls: "at-tp-reticle is-right" });
      stageWrap.createDiv({ cls: "at-tp-eyeline", attr: { "aria-hidden": "true" } });

      // 3·2·1 Countdown overlay
      const cdOverlay = stageWrap.createDiv({ cls: "at-tp-countdown-overlay", attr: { "aria-hidden": "true" } });
      cdOverlay.createSpan({ cls: "at-tp-cd-eyebrow", text: "GET READY" });
      cdOverlay.createSpan({ cls: "at-tp-cd-num", text: "3" });
      const cdCancel = cdOverlay.createEl("button", {
        cls: "at-mini-btn ghost at-tp-cd-cancel",
        text: "Cancel (Esc)",
        attr: { type: "button" },
      });
      cdCancel.addEventListener("click", () => this.cancelCountdown());
      this._countdownEl = cdOverlay;

      const stage = stageWrap.createDiv({ cls: `at-tp-stage${this.mirrored ? " mirrored" : ""}` });
      stage.style.setProperty("--at-tp-size", `${this.fontSize}px`);
      this._stageEl = stage;

      const inner = stage.createDiv({ cls: "at-tp-content" });
      let renderedCount = 0;
      for (const blk of this._scriptData.blocks) {
        if (blk.kind === "hook") {
          const hk = inner.createDiv({ cls: "at-tp-hook-lead" });
          hk.createSpan({ cls: "at-panel-meta", text: "HOOK" });
          const hkP = hk.createEl("p");
          this._mountTokenizedLines(hkP, blk.lines);
          renderedCount++;
        } else if (blk.kind === "heading") {
          inner.createEl("h3", { cls: "at-tp-section", text: blk.text });
          renderedCount++;
        } else if (blk.kind === "para") {
          const p = inner.createEl("p", { cls: "at-tp-para" });
          this._mountTokenizedLines(p, blk.lines);
          renderedCount++;
        }
      }
      if (renderedCount === 0) {
        inner.createEl("p", {
          cls: "at-tp-para at-tp-empty",
          text: "No spoken lines drafted yet — click Edit Note to start writing.",
        });
      }

      // Click any word to jump reading cursor straight to it
      inner.addEventListener("click", (e) => {
        const wEl = e.target?.closest?.(".at-tp-word[data-tp-word-idx]");
        if (!wEl) return;
        const idx = Number(wEl.getAttribute("data-tp-word-idx"));
        if (!Number.isFinite(idx)) return;
        this._wordFloat = idx;
        this._applyWordHighlight(idx);
        this._scrollToWord(idx, false);
      });

      // Always-on active focal highlighting on manual trackpad/wheel scroll too
      stage.addEventListener(
        "scroll",
        () => {
          if (this._isProgrammaticScroll || this.playing || this.voiceFollowActive) return;
          if (this._manualScrollRaf) return;
          this._manualScrollRaf = requestAnimationFrame(() => {
            this._manualScrollRaf = 0;
            if (!this._closed && !this.playing && !this.voiceFollowActive) {
              this._syncActiveWordFromViewport();
            }
          });
        },
        { passive: true }
      );

      // Highlight word 0 immediately so the optical focal cue is live from frame 1
      if (this._wordEls.length > 0) {
        this._applyWordHighlight(0);
      }

      // BOTTOM CONTROL DOCK (preserves Play as 1st button & WPM as 1st .at-tp-val for E2E parity!)
      const dock = contentEl.createDiv({ cls: "at-tp-dock is-smart-dock" });

      // Row 1: Primary Transport + Voice Follow + WPM + Display
      const rowMain = dock.createDiv({ cls: "at-tp-dock-row" });

      const transportGroup = rowMain.createDiv({ cls: "at-top-actions at-tp-transport" });
      this._playBtn = transportGroup.createEl("button", {
        cls: "at-action-btn accent",
        attr: { type: "button", title: "Play / Pause (Space)" },
      });
      applyModalBtnIcon(this._playBtn, "play", "Play", { size: 12 });
      this._playBtn.addEventListener("click", () => {
        this._playBtn.blur();
        this.togglePlay();
      });

      const cdBtn = transportGroup.createEl("button", {
        cls: "at-mini-btn ghost at-tp-cd-btn",
        text: "3·2·1",
        attr: { type: "button", title: "3-second countdown then Play (C)" },
      });
      cdBtn.addEventListener("click", () => {
        cdBtn.blur();
        this.startCountdownAndPlay();
      });

      const prevSentBtn = transportGroup.createEl("button", {
        cls: "at-mini-btn ghost at-tp-jump-btn",
        attr: { type: "button", "aria-label": "Previous sentence", title: "Previous sentence (←)" },
      });
      mountAtIcon(prevSentBtn, "chevron-left", { size: 12.5 });
      prevSentBtn.addEventListener("click", () => {
        prevSentBtn.blur();
        this.jumpSentence(-1);
      });

      const nextSentBtn = transportGroup.createEl("button", {
        cls: "at-mini-btn ghost at-tp-jump-btn",
        attr: { type: "button", "aria-label": "Next sentence", title: "Next sentence (→)" },
      });
      mountAtIcon(nextSentBtn, "chevron-right", { size: 12.5 });
      nextSentBtn.addEventListener("click", () => {
        nextSentBtn.blur();
        this.jumpSentence(1);
      });

      const resetBtn = transportGroup.createEl("button", {
        cls: "at-mini-btn ghost",
        attr: { type: "button", title: "Reset to top (R)" },
      });
      applyModalBtnIcon(resetBtn, "restore", "Top", { size: 12 });
      resetBtn.addEventListener("click", () => {
        resetBtn.blur();
        this.resetToTop();
      });

      // Opt-In Voice Follow Toggle
      this._voiceBtn = rowMain.createEl("button", {
        cls: "at-action-btn at-tp-voice-btn",
        attr: {
          type: "button",
          "data-action": "tp-voice-follow",
          "aria-pressed": "false",
          title: "Voice Follow — paces the script as you speak (V)",
        },
      });
      applyModalBtnIcon(this._voiceBtn, "mic", "Voice Follow", { size: 12.5 });
      this._voiceBtn.addEventListener("click", () => {
        this._voiceBtn.blur();
        this.toggleVoiceFollow();
      });

      // WPM Stepper + Range Slider (1st .at-tp-val in .at-tp-dock = "${this.wpm} wpm")
      const wpmWrap = rowMain.createDiv({ cls: "at-tp-stepper at-tp-pace-group" });
      const wpmDec = wpmWrap.createEl("button", { cls: "at-mini-btn ghost", text: "−", attr: { type: "button", title: "Slower (↓)" } });
      this._wpmLbl = wpmWrap.createSpan({ cls: "at-tp-val", text: `${this.wpm} wpm` });
      const wpmInc = wpmWrap.createEl("button", { cls: "at-mini-btn ghost", text: "+", attr: { type: "button", title: "Faster (↑)" } });
      this._wpmSliderEl = wpmWrap.createEl("input", {
        cls: "at-tp-wpm-slider",
        type: "range",
        attr: { min: "90", max: "220", step: "5", value: String(this.wpm), "aria-label": "Speaking pace in words per minute" },
      });
      wpmDec.addEventListener("click", () => {
        wpmDec.blur();
        this.setWpm(this.wpm - 10, true);
      });
      wpmInc.addEventListener("click", () => {
        wpmInc.blur();
        this.setWpm(this.wpm + 10, true);
      });
      this._wpmSliderEl.addEventListener("input", () => {
        this.setWpm(Number(this._wpmSliderEl.value), false);
      });
      this._wpmSliderEl.addEventListener("change", () => {
        this._persistWpm();
      });

      // Right controls: Text Size + Mirror
      const displayGroup = rowMain.createDiv({ cls: "at-top-actions at-tp-display-group" });
      const sizeWrap = displayGroup.createDiv({ cls: "at-tp-stepper" });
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

      this._mirrorBtn = displayGroup.createEl("button", {
        cls: `at-mini-btn ghost at-tp-mirror-btn${this.mirrored ? " active" : ""}`,
        text: "Mirror",
        attr: { type: "button", title: "Mirror horizontally for beam-splitter glass (M)" },
      });
      this._mirrorBtn.addEventListener("click", () => {
        this._mirrorBtn.blur();
        this.mirrored = !this.mirrored;
        stage.toggleClass("mirrored", this.mirrored);
        this._mirrorBtn.toggleClass("active", this.mirrored);
      });

      // Row 2: Smart Pace Presets (Slow / Natural / Crisp) + live word/time readout
      const rowSub = dock.createDiv({ cls: "at-tp-dock-sub" });
      const presetWrap = rowSub.createDiv({ cls: "at-tp-presets", attr: { role: "group", "aria-label": "Speaking pace presets" } });
      presetWrap.createSpan({ cls: "at-tp-presets-lbl", text: "Pace" });
      for (const preset of _TP_PACE_PRESETS) {
        const pb = presetWrap.createEl("button", {
          cls: `at-tp-preset-btn${Math.abs(this.wpm - preset.wpm) <= 5 ? " active" : ""}`,
          text: preset.label,
          attr: {
            type: "button",
            "data-tp-preset": preset.id,
            "aria-pressed": Math.abs(this.wpm - preset.wpm) <= 5 ? "true" : "false",
            title: `${preset.label} pace (${preset.wpm} wpm)`,
          },
        });
        pb.addEventListener("click", () => {
          pb.blur();
          this.setWpm(preset.wpm, true);
        });
        this._presetBtns.push([preset.wpm, pb]);
      }

      this._progressMetaEl = rowSub.createSpan({ cls: "at-tp-progress-meta" });
      this.updateWpmUi();

      // Subtle keyboard shortcut hint bar
      const hintBar = contentEl.createDiv({ cls: "at-tp-shortcuts-hint" });
      for (const [k, lbl] of [
        ["Space", "Play"],
        ["←/→", "Sentence"],
        ["↑/↓", "Pace"],
        ["C", "3·2·1"],
        ["V", "Voice"],
        ["M", "Mirror"],
        ["R", "Top"],
        ["Esc", "Close"],
      ]) {
        const itemEl = hintBar.createSpan({ cls: "at-tp-hint-item" });
        itemEl.createEl("kbd", { text: k });
        itemEl.appendChild(document.createTextNode(` ${lbl}`));
      }
    }
  }

  for (const k of Object.getOwnPropertyNames(_StudioContentMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioContentMethods.prototype[k];
  }
  // Exposed for the immersive stage layer (10t-teleprompter-stage.js).
  AtelierStudioView.TeleprompterModal = AtelierSmartTeleprompterModal;
  AtelierStudioView.TeleprompterPacePresets = _TP_PACE_PRESETS;
})();
