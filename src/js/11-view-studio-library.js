function openAtelierBookToMarkdownModal(app, plugin, opts = {}) {
  if (!app || !plugin) return;
  const book = opts.book && typeof opts.book === "object" ? opts.book : {};
  const sourcePath = String(opts.sourcePath || book.local_path || book.local_epub_path || book.epub_path || "").trim();
  const openedBook = opts.openedBook || null;
  const det =
    typeof EPUB_CORE !== "undefined" && typeof EPUB_CORE.detectBookFormat === "function"
      ? EPUB_CORE.detectBookFormat(sourcePath || (book.format ? `book.${String(book.format).toLowerCase()}` : ""))
      : { format: "epub", badge: "EPUB", supported: true, proprietary: false, convertible: true, message: "" };

  if (det.proprietary) {
    new Notice(det.message || "Proprietary Kindle formats cannot be converted directly. Convert to .epub first.", 7000);
    return;
  }
  if (det.format === "pdf") {
    new Notice("PDF text conversion isn't available yet — convert EPUB, TXT, HTML, FB2, or MD books to clean Markdown.", 5500);
    return;
  }
  if (!sourcePath && !openedBook) {
    new Notice("Attach a local book file first to convert it to Markdown.");
    return;
  }

  document.querySelectorAll("dialog.at-convert-md-dialog").forEach((d) => {
    try {
      if (d.open && typeof d.close === "function") d.close();
    } catch (_) {}
    if (d.isConnected) d.remove();
  });

  const bookTitle = String(book.title || openedBook?.title || (sourcePath.split("/").pop() || "Untitled Book").replace(/\.[^.]+$/, "")).trim() || "Untitled Book";
  const bookAuthor = String(book.author || openedBook?.author || "").trim();
  const formatBadge = det.badge || String(book.format || openedBook?.format || "BOOK").toUpperCase();
  const sourceFileName = sourcePath ? sourcePath.split("/").pop() : `${bookTitle}.${det.format || "epub"}`;
  const booksDir = String(
    opts.booksDir ||
      plugin.settings?.nativeBooksPath ||
      (typeof CORE !== "undefined" && typeof CORE.getVaultPaths === "function"
        ? CORE.getVaultPaths(app, plugin.settings || {})?.booksDir
        : "") ||
      "3-resources/Books"
  )
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");
  const convertedBase = `${booksDir}/Converted`;

  let selectedFlavor = "editorial";
  let selectedSplit = "single";
  let createdOpenPath = "";

  const dialog = document.createElement("dialog");
  dialog.className = "at-lib-dialog at-convert-md-dialog";
  dialog.setAttribute("aria-label", `Convert ${bookTitle} to Markdown`);

  const preset =
    (typeof ACCENT_PRESETS !== "undefined" && ACCENT_PRESETS[plugin.settings?.accentPreset]) ||
    (typeof ACCENT_PRESETS !== "undefined" && ACCENT_PRESETS.copper) || {
      accent: "#d9844e",
      soft: "rgba(217, 132, 78, 0.15)",
    };
  dialog.style.setProperty("--at-accent", preset.accent);
  dialog.style.setProperty("--at-accent-soft", preset.soft);

  const closeDialog = () => {
    try {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    } catch (_) {}
    if (dialog.isConnected) dialog.remove();
  };
  dialog.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      closeDialog();
      return;
    }
    e.stopPropagation();
  });
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) closeDialog();
  });
  dialog.addEventListener("close", () => {
    if (dialog.isConnected) dialog.remove();
  });

  const frame = dialog.createDiv({ cls: "at-lib-dlg-frame" });
  const head = frame.createDiv({ cls: "at-lib-dlg-head" });
  const titles = head.createDiv({ cls: "at-lib-dlg-titles" });
  titles.createDiv({ cls: "at-modal-eyebrow", text: `SAVE AS MARKDOWN · ${formatBadge}` });
  titles.createEl("h2", { cls: "at-lib-dlg-title", text: "Convert to Markdown" });
  const closeX = head.createEl("button", { cls: "at-lib-dlg-close", attr: { type: "button", "aria-label": "Close dialog" } });
  if (typeof mountAtIcon === "function") mountAtIcon(closeX, "close", { size: 14 });
  closeX.addEventListener("click", closeDialog);

  const body = frame.createDiv({ cls: "at-lib-dlg-body" });
  body.createDiv({
    cls: "at-panel-meta",
    text: `${bookTitle}${bookAuthor ? ` — ${bookAuthor}` : ""}`,
  });

  // Style selector: Styled Edition | Plain Markdown
  const styleField = body.createDiv({ cls: "at-lib-field" });
  styleField.createEl("label", { text: "Style" });
  const styleSeg = styleField.createDiv({
    cls: "at-seg-group",
    attr: { role: "radiogroup", "aria-label": "Markdown export style", "data-convert-opt": "flavor" },
  });
  const styleDesc = styleField.createDiv({ cls: "at-panel-meta" });
  const styleBtns = [];
  for (const item of [
    { id: "editorial", label: "Styled Edition" },
    { id: "minimal", label: "Plain Markdown" },
  ]) {
    const b = styleSeg.createEl("button", {
      cls: `at-seg-btn${selectedFlavor === item.id ? " active" : ""}`,
      text: item.label,
      attr: {
        type: "button",
        role: "radio",
        "aria-checked": selectedFlavor === item.id ? "true" : "false",
        "data-flavor": item.id,
      },
    });
    b.addEventListener("click", () => {
      selectedFlavor = item.id;
      syncOptionUi();
    });
    styleBtns.push([item.id, b]);
  }

  // Output selector: Single Note | Chapter Folder
  const splitField = body.createDiv({ cls: "at-lib-field" });
  splitField.createEl("label", { text: "Output" });
  const splitSeg = splitField.createDiv({
    cls: "at-seg-group",
    attr: { role: "radiogroup", "aria-label": "Markdown export output mode", "data-convert-opt": "split" },
  });
  const destPreview = splitField.createDiv({ cls: "at-panel-meta" });
  const splitBtns = [];
  for (const item of [
    { id: "single", label: "Single Note" },
    { id: "folder", label: "Chapter Folder" },
  ]) {
    const b = splitSeg.createEl("button", {
      cls: `at-seg-btn${selectedSplit === item.id ? " active" : ""}`,
      text: item.label,
      attr: {
        type: "button",
        role: "radio",
        "aria-checked": selectedSplit === item.id ? "true" : "false",
        "data-split": item.id,
      },
    });
    b.addEventListener("click", () => {
      selectedSplit = item.id;
      syncOptionUi();
    });
    splitBtns.push([item.id, b]);
  }

  const safePreviewStem =
    bookTitle
      .replace(/[\\/:*?"<>|#^\[\]]+/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 80) || "Untitled Book";

  const syncOptionUi = () => {
    for (const [id, btn] of styleBtns) {
      btn.toggleClass("active", id === selectedFlavor);
      btn.setAttribute("aria-checked", id === selectedFlavor ? "true" : "false");
    }
    for (const [id, btn] of splitBtns) {
      btn.toggleClass("active", id === selectedSplit);
      btn.setAttribute("aria-checked", id === selectedSplit ? "true" : "false");
    }
    styleDesc.setText(
      selectedFlavor === "editorial"
        ? "Clean chapters, table of contents & subtle breaks — ready for Obsidian."
        : "Simple headings and paragraphs, zero extras."
    );
    destPreview.setText(
      selectedSplit === "folder"
        ? `Saves to ${convertedBase}/${safePreviewStem}/00 - Index.md (+ chapters)`
        : `Saves to ${convertedBase}/${safePreviewStem}.md`
    );
  };
  syncOptionUi();

  // Warm reassurance banner
  const safeBanner = body.createDiv({ cls: "at-enrich-status is-info", attr: { "data-convert-invariant": "non-destructive" } });
  safeBanner.setText(
    `Original file stays untouched — never edited, moved, or deleted. Existing notes in "${convertedBase}" won't be overwritten.`
  );

  // Live conversion result status
  const statusEl = body.createDiv({ cls: "at-enrich-status", attr: { role: "status", "aria-live": "polite" } });
  statusEl.style.display = "none";

  const foot = frame.createDiv({ cls: "at-lib-dlg-foot split" });
  const cancelBtn = foot.createEl("button", { cls: "at-action-btn", text: "Close", attr: { type: "button" } });
  cancelBtn.addEventListener("click", closeDialog);

  const footRight = foot.createDiv({ cls: "at-top-actions" });
  const openNoteBtn = footRight.createEl("button", {
    cls: "mod-cta",
    text: "Open Note",
    attr: { type: "button", "data-action": "open-converted-note" },
  });
  openNoteBtn.style.display = "none";
  openNoteBtn.addEventListener("click", async () => {
    if (!createdOpenPath) return;
    closeDialog();
    for (let attempt = 0; attempt < 6; attempt++) {
      const f = app.vault.getAbstractFileByPath(createdOpenPath);
      if (f) {
        await app.workspace.getLeaf("tab").openFile(f);
        return;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    try {
      await app.workspace.openLinkText(createdOpenPath, "", true);
    } catch (_) {}
  });

  const convertBtn = footRight.createEl("button", {
    cls: "mod-cta",
    text: "Convert to Markdown",
    attr: { type: "button", "data-action": "commit-convert-markdown" },
  });

  const pathExistsSafe = async (relPath) => {
    if (!relPath) return false;
    if (app.vault.getAbstractFileByPath(relPath)) return true;
    try {
      return Boolean(await app.vault.adapter.exists(relPath));
    } catch (_) {
      return false;
    }
  };

  convertBtn.addEventListener("click", async () => {
    convertBtn.disabled = true;
    convertBtn.setText("Saving…");
    statusEl.style.display = "";
    statusEl.className = "at-enrich-status is-info";
    statusEl.setText("Reading chapters and building your Markdown copy…");

    try {
      let activeBook = openedBook;
      if (!activeBook) {
        let rawInput = null;
        try {
          rawInput = await app.vault.adapter.readBinary(sourcePath);
        } catch (_) {
          rawInput = await app.vault.adapter.read(sourcePath);
        }
        activeBook = await EPUB_CORE.openBook(rawInput, sourcePath);
      }

      const chapters = await EPUB_CORE.extractChaptersFromOpenedBook(activeBook);
      const converted = EPUB_CORE.convertBookToMarkdown(
        {
          title: bookTitle || activeBook.title,
          author: bookAuthor || activeBook.author || "",
          format: det.format || activeBook.format || "epub",
          source: sourcePath || sourceFileName,
        },
        chapters,
        {
          flavor: selectedFlavor,
          split: selectedSplit,
        }
      );

      await app.vault.adapter.mkdir(booksDir).catch(() => {});
      await app.vault.adapter.mkdir(convertedBase).catch(() => {});

      const writtenPaths = [];
      let primaryOpenPath = "";

      if (converted.mode === "folder") {
        let folderName = converted.folderName || safePreviewStem;
        let destFolder = `${convertedBase}/${folderName}`;
        let suffix = 2;
        while ((await pathExistsSafe(destFolder)) || (await pathExistsSafe(`${destFolder}/${converted.indexRelPath}`))) {
          folderName = `${converted.folderName || safePreviewStem} (${suffix++})`;
          destFolder = `${convertedBase}/${folderName}`;
        }
        await app.vault.adapter.mkdir(destFolder).catch(() => {});
        for (const fItem of converted.files) {
          const fullRel = `${destFolder}/${fItem.relPath}`;
          plugin.recordSelfWrite?.(fullRel);
          await app.vault.adapter.write(fullRel, fItem.content);
          writtenPaths.push(fullRel);
        }
        primaryOpenPath = `${destFolder}/${converted.indexRelPath}`;
      } else {
        const fItem = converted.files[0];
        const rawRel = fItem.relPath || `${safePreviewStem}.md`;
        const stem = rawRel.replace(/\.md$/i, "");
        let destPath = `${convertedBase}/${stem}.md`;
        let suffix = 2;
        while (await pathExistsSafe(destPath)) {
          destPath = `${convertedBase}/${stem} (${suffix++}).md`;
        }
        plugin.recordSelfWrite?.(destPath);
        await app.vault.adapter.write(destPath, fItem.content);
        writtenPaths.push(destPath);
        primaryOpenPath = destPath;
      }

      createdOpenPath = primaryOpenPath;
      statusEl.className = "at-enrich-status is-ok";
      statusEl.setText(
        `Saved ${writtenPaths.length} Markdown ${writtenPaths.length === 1 ? "note" : "files"} to "${primaryOpenPath}". Original file stays untouched.`
      );
      openNoteBtn.style.display = "";
      convertBtn.setText("Convert Again");
      convertBtn.disabled = false;
      new Notice(`Saved "${bookTitle}" as Markdown.`);
      if (typeof opts.onConverted === "function") {
        opts.onConverted({
          openPath: primaryOpenPath,
          files: writtenPaths,
          mode: converted.mode,
          flavor: converted.flavor,
        });
      }
    } catch (err) {
      statusEl.className = "at-enrich-status is-error";
      statusEl.setText(`Could not convert "${bookTitle}": ${err?.message || err}`);
      convertBtn.setText("Convert to Markdown");
      convertBtn.disabled = false;
    }
  });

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

(function registerStudioLibraryMethods() {
  const _AT_SVG_NS = "http://www.w3.org/2000/svg";
  const _BOOK_FILE_ACCEPT =
    ".epub,.pdf,.txt,.html,.htm,.fb2,.cbz,.md,application/epub+zip,application/pdf,text/plain,text/html,text/markdown";
  const _BOOK_FILE_EXT_RE = /\.(epub|pdf|txt|html?|fb2|cbz|md)$/i;
  const _MD_BOOK_SUBDIR_RE = /(?:^|\/)(?:md|markdown|ebooks|imports|epubs)\//i;

  const _HL_COLOR_DEFS = [
    { id: "amber", label: "Amber", hex: "#d9844e" },
    { id: "gold", label: "Gold", hex: "#e0a938" },
    { id: "yellow", label: "Yellow", hex: "#dfb93e" },
    { id: "orange", label: "Orange", hex: "#e07b39" },
    { id: "sage", label: "Sage", hex: "#52b788" },
    { id: "green", label: "Green", hex: "#4cae78" },
    { id: "blue", label: "Blue", hex: "#5b9bd5" },
    { id: "sky", label: "Sky", hex: "#56b3d9" },
    { id: "rose", label: "Rose", hex: "#d66a78" },
    { id: "pink", label: "Pink", hex: "#d96b98" },
    { id: "violet", label: "Violet", hex: "#9a74d8" },
    { id: "purple", label: "Purple", hex: "#8c66c9" },
    { id: "underline", label: "Underline", hex: "#9b948a" },
  ];
  const _HL_COLOR_MAP = new Map(_HL_COLOR_DEFS.map((c) => [c.id, c]));
  const _HL_COLOR_ALIASES = {
    copper: "amber",
    warm: "amber",
    ochre: "gold",
    mustard: "gold",
    lemon: "yellow",
    tangerine: "orange",
    coral: "orange",
    mint: "sage",
    teal: "sage",
    emerald: "green",
    olive: "green",
    cobalt: "blue",
    navy: "blue",
    cyan: "sky",
    azure: "sky",
    aqua: "sky",
    red: "rose",
    crimson: "rose",
    magenta: "pink",
    blush: "pink",
    lavender: "violet",
    indigo: "violet",
    plum: "purple",
    amethyst: "purple",
    gray: "underline",
    grey: "underline",
    neutral: "underline",
    none: "underline",
  };

  function _normalizeHlColor(raw) {
    const k = String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/^at-hl-/, "")
      .replace(/^hl-/, "");
    if (!k) return "amber";
    if (_HL_COLOR_MAP.has(k)) return k;
    if (_HL_COLOR_ALIASES[k]) return _HL_COLOR_ALIASES[k];
    if (/^#[0-9a-f]{3,6}$/i.test(k)) {
      const hex = k.length === 4 ? `#${k[1]}${k[1]}${k[2]}${k[2]}${k[3]}${k[3]}` : k;
      const r = parseInt(hex.slice(1, 3), 16);
      const g = parseInt(hex.slice(3, 5), 16);
      const b = parseInt(hex.slice(5, 7), 16);
      if (Math.abs(r - g) < 16 && Math.abs(g - b) < 16) return "underline";
      if (r >= g && r >= b) {
        if (g > 180 && b < 110) return "yellow";
        if (g > 145 && b < 100) return "gold";
        if (b > 135) return "pink";
        if (g < 120) return "rose";
        return g > 125 ? "amber" : "orange";
      }
      if (g >= r && g >= b) return b > 140 ? "sky" : r > 110 ? "sage" : "green";
      return r > 130 ? "violet" : g > 155 ? "sky" : "blue";
    }
    return "amber";
  }

  function _getHlColorMeta(raw) {
    const id = _normalizeHlColor(raw);
    return _HL_COLOR_MAP.get(id) || _HL_COLOR_DEFS[0];
  }

  function _resolveAddBookIconName() {
    if (typeof AT_ICONS !== "undefined") {
      if (AT_ICONS["book-plus"]) return "book-plus";
      if (AT_ICONS["book-open"]) return "book-open";
      if (AT_ICONS.book) return "book";
    }
    return "book";
  }

  function _formatHighlightsExportMarkdown(highlights = [], opts = {}) {
    const list = Array.isArray(highlights) ? highlights : [];
    const today =
      typeof window !== "undefined" && window.moment
        ? window.moment().format("YYYY-MM-DD")
        : new Date().toISOString().slice(0, 10);
    const titleBits = ["Book Highlights"];
    if (opts.bookFilter && opts.bookFilter !== "all") titleBits.push(opts.bookFilter);
    if (opts.colorFilter && opts.colorFilter !== "all") titleBits.push(_getHlColorMeta(opts.colorFilter).label);
    const lines = [
      `# ${titleBits.join(" — ")}`,
      "",
      `*Exported ${today} · ${list.length} ${list.length === 1 ? "highlight" : "highlights"}*`,
      "",
    ];
    let lastBook = "";
    for (const hl of list) {
      const bookLabel = hl.bookTitle || "Untitled Book";
      if (bookLabel !== lastBook) {
        if (lastBook) lines.push("");
        lines.push(`## ${bookLabel}${hl.author ? ` — ${hl.author}` : ""}`);
        lines.push("");
        lastBook = bookLabel;
      }
      const cMeta = _getHlColorMeta(hl.color);
      const chap = String(hl.chapterTitle || "").replace(/[,\s]+$/, "");
      const metaBits = [cMeta.label, chap, hl.created].filter(Boolean);
      lines.push(`> “${String(hl.text || "").trim()}”`);
      if (hl.note) lines.push(`> — *Note:* ${String(hl.note).trim()}`);
      if (metaBits.length > 0) lines.push(`> *${metaBits.join(" · ")}*`);
      lines.push("");
    }
    return lines.join("\n").trimEnd() + "\n";
  }

  if (typeof CORE !== "undefined" && CORE && typeof CORE === "object") {
    CORE.normalizeHighlightColor = _normalizeHlColor;
    CORE.HL_COLOR_DEFS = _HL_COLOR_DEFS;
  }

  function _detectLibBookFormat(pathOrName = "") {
    if (typeof EPUB_CORE !== "undefined" && typeof EPUB_CORE.detectBookFormat === "function") {
      return EPUB_CORE.detectBookFormat(pathOrName);
    }
    if (typeof CORE !== "undefined" && typeof CORE.getBookFormatInfo === "function") {
      return CORE.getBookFormatInfo(pathOrName);
    }
    const m = String(pathOrName || "").match(/\.([a-z0-9]+)$/i);
    const ext = m ? m[1].toLowerCase() : "";
    const canonical = ext === "htm" ? "html" : ext;
    return {
      ext,
      format: canonical,
      badge: canonical ? canonical.toUpperCase() : "BOOK",
      supported: ["epub", "pdf", "txt", "html", "htm", "fb2", "cbz", "md"].includes(ext),
      proprietary: ["mobi", "azw3", "kf8", "azw", "kfx"].includes(ext),
      convertible: ["epub", "txt", "html", "fb2", "md"].includes(canonical),
      message: "",
    };
  }

  function _isVaultDiscoverableBookFile(pathStr) {
    const p = String(pathStr || "").replace(/\\/g, "/");
    if (!p || !_BOOK_FILE_EXT_RE.test(p)) return false;
    const low = p.toLowerCase();
    if (low.startsWith(".obsidian/") || low.startsWith(".trash/") || low.startsWith("4-archives/")) return false;
    if (low.endsWith(".md")) {
      if (/(?:^|\/)converted\//i.test(low) || /(?:^|\/)my bookshelf\.md$/i.test(low)) return false;
      return _MD_BOOK_SUBDIR_RE.test(low);
    }
    return true;
  }

  function _createBookLockSvg(locked, size = 12) {
    const svg = document.createElementNS(_AT_SVG_NS, "svg");
    svg.setAttribute("xmlns", _AT_SVG_NS);
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("width", String(size));
    svg.setAttribute("height", String(size));
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.45");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    svg.setAttribute("class", `at-ico ${locked ? "at-ico-lock is-accent" : "at-ico-unlock"}`);

    const body = document.createElementNS(_AT_SVG_NS, "rect");
    body.setAttribute("x", "3.2");
    body.setAttribute("y", "7.2");
    body.setAttribute("width", "9.6");
    body.setAttribute("height", "6.4");
    body.setAttribute("rx", "1.5");
    svg.appendChild(body);

    const shackle = document.createElementNS(_AT_SVG_NS, "path");
    shackle.setAttribute("d", locked ? "M5.4 7.2V5.1a2.6 2.6 0 0 1 5.2 0v2.1" : "M5.4 7.2V5.1a2.6 2.6 0 0 1 4.9-1.2");
    if (locked) shackle.setAttribute("class", "at-ico-accent");
    svg.appendChild(shackle);

    if (locked) {
      const dot = document.createElementNS(_AT_SVG_NS, "circle");
      dot.setAttribute("cx", "8");
      dot.setAttribute("cy", "10.4");
      dot.setAttribute("r", "0.9");
      dot.setAttribute("fill", "currentColor");
      dot.setAttribute("stroke", "none");
      dot.setAttribute("class", "at-ico-accent");
      svg.appendChild(dot);
    }
    return svg;
  }

  function _applyDialogThemeVars(dialog, accentPreset) {
    const preset =
      (typeof ACCENT_PRESETS !== "undefined" && ACCENT_PRESETS[accentPreset]) ||
      (typeof ACCENT_PRESETS !== "undefined" && ACCENT_PRESETS.copper) || {
        accent: "#d9844e",
        soft: "rgba(217, 132, 78, 0.15)",
      };
    dialog.style.setProperty("--at-accent", preset.accent);
    dialog.style.setProperty("--at-accent-soft", preset.soft);
  }

  function _showModalDialog(dialog) {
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

  function _closeAndRemoveDialog(dialog) {
    if (!dialog) return;
    try {
      if (dialog.open && typeof dialog.close === "function") dialog.close();
    } catch (_) {}
    if (dialog.isConnected) dialog.remove();
  }

  function _attachDialogKeyAndBackdropGuards(dialog) {
    dialog.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        _closeAndRemoveDialog(dialog);
        return;
      }
      e.stopPropagation();
    });
    dialog.addEventListener("click", (e) => {
      if (e.target === dialog) _closeAndRemoveDialog(dialog);
    });
    dialog.addEventListener("close", () => {
      if (dialog.isConnected) dialog.remove();
    });
  }

  const _BOOK_STATUS_OPTIONS = [
    { id: "unread", label: "Unread" },
    { id: "reading", label: "Reading" },
    { id: "finished", label: "Finished" },
    { id: "paused", label: "Paused" },
    { id: "dropped", label: "Dropped" },
  ];

  const _BOOK_COLOR_PALETTE =
    (typeof CORE !== "undefined" && Array.isArray(CORE.BOOK_COLOR_PALETTE) && CORE.BOOK_COLOR_PALETTE) ||
    [["", "Auto (Shelf)"], ["#d9844e", "Copper"], ["#d4a853", "Amber"], ["#52b788", "Sage"], ["#6c9bd2", "Cobalt"], ["#a78bfa", "Violet"], ["#e07a6a", "Rose"]];

  const _sanitizeBookColor = (raw) => {
    if (typeof CORE !== "undefined" && typeof CORE.sanitizeBookColor === "function") return CORE.sanitizeBookColor(raw);
    const s = String(raw || "").trim();
    return /^#[0-9a-f]{3}$/i.test(s) ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase() : /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : "";
  };

  function _resolveLocalFileFsPath(file) {
    if (!file || typeof file !== "object") return "";
    try { if (typeof file.path === "string" && file.path.trim()) return file.path.trim(); } catch (_) {}
    try {
      const p = typeof require === "function" ? require("electron")?.webUtils?.getPathForFile?.(file) : "";
      if (typeof p === "string" && p.trim()) return p.trim();
    } catch (_) {}
    return "";
  }

  async function _readPickedFileBuffer(file) {
    if (!file) throw new Error("No file selected.");
    if (typeof file.arrayBuffer === "function") {
      try { const ab = await file.arrayBuffer(); if (ab) return ab; } catch (_) {}
    }
    if (typeof FileReader !== "undefined") {
      try {
        return await new Promise((res, rej) => {
          const fr = new FileReader();
          fr.onload = () => res(fr.result);
          fr.onerror = () => rej(fr.error || new Error("Read failed"));
          fr.readAsArrayBuffer(file);
        });
      } catch (_) {}
    }
    const localFs = _resolveLocalFileFsPath(file);
    if (localFs && typeof require === "function") {
      try {
        const b = require("fs").readFileSync(localFs);
        return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
      } catch (_) {}
    }
    throw new Error("Could not read file contents.");
  }

  function _createReliableFileInput(parentEl, opts = {}) {
    return parentEl.createEl("input", {
      cls: `at-file-inp-hidden${opts.cls ? ` ${opts.cls}` : ""}`,
      type: "file",
      attr: { accept: opts.accept || _BOOK_FILE_ACCEPT, tabindex: "-1", "aria-hidden": "true", ...(opts.multiple ? { multiple: "multiple" } : {}) },
    });
  }

  function _triggerReliableFileInput(inp) {
    if (!inp) return;
    try { inp.value = ""; } catch (_) {}
    inp.click();
  }

  const _MAGIC_RULE_FIELDS = [
    { id: "status", label: "Status", kind: "status" },
    { id: "format", label: "Format", kind: "format" },
    { id: "ratingMin", label: "Min Rating", kind: "rating" },
    { id: "tag", label: "Tag / Subject", kind: "text", placeholder: "e.g., stoicism" },
    { id: "category", label: "Shelf / Category", kind: "category", placeholder: "e.g., Strategy & Wealth" },
    { id: "series", label: "Series", kind: "text", placeholder: "Series name or * for any" },
    { id: "author", label: "Author", kind: "text", placeholder: "e.g., Ray Dalio" },
    { id: "progressMin", label: "Min Progress (%)", kind: "number", min: 0, max: 100 },
    { id: "progressMax", label: "Max Progress (%)", kind: "number", min: 0, max: 100 },
    { id: "hasHighlights", label: "Has Highlights", kind: "bool" },
    { id: "query", label: "Search Query", kind: "text", placeholder: "Keyword across title/notes" },
    { id: "chaptersMax", label: "Max Chapters", kind: "number", min: 1, max: 999 },
    { id: "downloaded", label: "Local / Offline", kind: "bool" },
  ];

  class _StudioLibraryMethods {
    _getBooksColorCue() {
      const r = String(this.plugin?.settings?.booksColorCue || "hover").trim().toLowerCase();
      return ["hover", "rail", "off"].includes(r) ? r : "hover";
    }

    async _ensureVaultDir(relDir) {
      let acc = "";
      for (const seg of String(relDir || "").replace(/\\/g, "/").split("/").filter(Boolean)) {
        acc = acc ? `${acc}/${seg}` : seg;
        try { if (!(await this.app.vault.adapter.exists(acc).catch(() => false))) await this.app.vault.adapter.mkdir(acc).catch(() => {}); } catch (_) {}
      }
    }

    _canDeleteOriginalDiskFiles() {
      try { return Boolean(this.app?.vault?.adapter?.basePath && typeof require === "function"); } catch (_) { return false; }
    }

    async _verifyVaultCopyAndMaybeDeleteOriginal(sourceFile, destRelPath, expectedBytes, shouldDelete = false) {
      if (!shouldDelete) return { deleted: false, reason: "opt-out" };
      const srcPath = _resolveLocalFileFsPath(sourceFile);
      const basePath = this.app?.vault?.adapter?.basePath;
      if (!srcPath || !basePath || typeof require !== "function") return { deleted: false, reason: "unavailable" };
      try {
        const fs = require("fs"), np = require("path");
        const destAbs = np.resolve(basePath, ...String(destRelPath || "").replace(/\\/g, "/").split("/").filter(Boolean));
        const srcAbs = np.resolve(srcPath);
        if (srcAbs.toLowerCase() === destAbs.toLowerCase()) return { deleted: false, reason: "same-path" };
        if (!fs.existsSync(destAbs)) return { deleted: false, reason: "copy-missing" };
        const st = fs.statSync(destAbs);
        if (!st?.isFile() || !(expectedBytes > 0) || st.size !== expectedBytes) return { deleted: false, reason: "size-mismatch" };
        try { if (fs.existsSync(srcAbs) && fs.realpathSync(srcAbs).toLowerCase() === fs.realpathSync(destAbs).toLowerCase()) return { deleted: false, reason: "same-path" }; } catch (_) {}
        if (!fs.existsSync(srcAbs)) return { deleted: false, reason: "source-missing" };
        let trashed = false;
        try {
          const tr = require("electron")?.shell?.trashItem;
          if (typeof tr === "function") { await tr(srcAbs); trashed = !fs.existsSync(srcAbs); }
        } catch (_) {}
        if (!trashed && fs.existsSync(srcAbs)) fs.unlinkSync(srcAbs);
        return { deleted: !fs.existsSync(srcAbs), trashed };
      } catch (_) { return { deleted: false, reason: "error" }; }
    }

    _getVaultFileLinkCandidates(probe, allFiles, q, limit = 8) {
      const ql = String(q || "").trim().toLowerCase();
      if (ql) {
        return allFiles
          .filter((x) => x.basename.toLowerCase().includes(ql) || x.path.toLowerCase().includes(ql))
          .slice(0, limit)
          .map((x) => ({ path: x.path, title: x.basename, subtitle: x.path, format: x.format || _detectLibBookFormat(x.path).badge || "BOOK", isMatch: false }));
      }
      const sug = typeof CORE.suggestMatchingBookFiles === "function" ? CORE.suggestMatchingBookFiles(probe, allFiles, limit) : [];
      const seen = new Set(sug.map((x) => x.path.toLowerCase()));
      return [
        ...sug.map((x) => ({ path: x.path, title: x.basename, subtitle: x.path, format: x.format, isMatch: true })),
        ...allFiles.filter((x) => !seen.has(x.path.toLowerCase())).slice(0, Math.max(0, limit - sug.length))
          .map((x) => ({ path: x.path, title: x.basename, subtitle: x.path, format: x.format || _detectLibBookFormat(x.path).badge || "BOOK", isMatch: false })),
      ];
    }

    _mountBookColorSwatches(parentEl, activeHex, onPick, opts = {}) {
      let cur = _sanitizeBookColor(activeHex);
      const wrap = parentEl.createDiv({ cls: `at-book-color-swatches${opts.compact ? " is-compact" : ""}`, attr: { role: "radiogroup", "aria-label": opts.ariaLabel || "Book accent color" } });
      const btns = [];
      let customInp = null, customBtn = null;
      const sync = () => {
        const isPreset = _BOOK_COLOR_PALETTE.some(([h]) => h === cur);
        btns.forEach(([h, b]) => { b.toggleClass("is-active", cur === h); b.setAttribute("aria-checked", cur === h ? "true" : "false"); });
        if (customBtn && customInp) {
          const on = Boolean(cur && !isPreset);
          customBtn.toggleClass("is-active", on);
          customBtn.style.background = on ? cur : "";
          customInp.value = cur || "#d9844e";
        }
      };
      for (const [hex, label] of _BOOK_COLOR_PALETTE) {
        const b = wrap.createEl("button", {
          cls: `at-book-color-swatch${!hex ? " is-none" : ""}`, text: hex ? "" : "×",
          attr: { type: "button", role: "radio", "aria-label": label, title: label, "data-book-swatch": hex || "auto" },
        });
        if (hex) b.style.background = hex;
        b.addEventListener("click", (e) => { e.stopPropagation(); cur = hex; sync(); onPick?.(cur); });
        btns.push([hex, b]);
      }
      if (opts.allowCustom !== false) {
        customBtn = wrap.createEl("label", { cls: "at-book-color-swatch is-custom", attr: { title: "Custom color", "aria-label": "Custom hex color" } });
        mountAtIcon(customBtn, "palette", { size: 10 });
        customInp = customBtn.createEl("input", { cls: "at-book-color-native", type: "color", attr: { value: cur || "#d9844e", "aria-label": "Pick custom book color" } });
        customBtn.addEventListener("click", (e) => e.stopPropagation());
        customInp.addEventListener("input", () => { const n = _sanitizeBookColor(customInp.value); if (n) { cur = n; sync(); onPick?.(cur); } });
      }
      sync();
      return { el: wrap, setColor: (n) => { cur = _sanitizeBookColor(n); sync(); } };
    }

    _mountLinkedNotePreviewCard(parentEl, notePath, opts = {}) {
      const cleanPath = String(notePath || "").replace(/\\/g, "/").trim();
      if (!cleanPath) return null;
      const fallbackTitle = opts.title || (cleanPath.split("/").pop() || cleanPath).replace(/\.md$/i, "");
      const card = parentEl.createDiv({ cls: `at-linked-note-preview${opts.compact ? " is-compact" : ""}`, attr: { "data-note-preview": cleanPath } });
      const head = card.createDiv({ cls: "at-lnp-head" });
      const lead = head.createDiv({ cls: "at-lnp-lead" });
      mountAtIcon(lead, "script", { size: 12.5, accent: true });
      const tc = lead.createDiv({ cls: "at-lnp-titles" });
      tc.createDiv({ cls: "at-lnp-title", text: fallbackTitle });
      const metaEl = tc.createDiv({ cls: "at-lnp-meta", text: cleanPath });
      if (opts.showOpen !== false) {
        const openB = head.createEl("button", { cls: "at-mini-btn", attr: { type: "button", "data-action": "open-preview-note" } });
        setAtButtonContent(openB, "arrow-up-right", "Open Note", { iconPos: "right", size: 11.5 });
        openB.addEventListener("click", async (e) => { e.stopPropagation(); opts.onBeforeOpen?.(); await this.openPath(cleanPath, true); });
      }
      const exEl = card.createDiv({ cls: "at-lnp-excerpt", text: "Loading note preview…" });
      const nf = this.app?.vault?.getAbstractFileByPath?.(cleanPath);
      if (nf && typeof this.app.vault.cachedRead === "function") {
        this.app.vault.cachedRead(nf).then((md) => {
          if (!card.isConnected) return;
          const info = CORE.extractNotePreviewMeta?.(md, fallbackTitle) || {};
          const bits = [info.author, info.shelf, info.quoteLines > 0 ? `${info.quoteLines} ${info.quoteLines === 1 ? "quote" : "quotes"}` : "", info.openActions > 0 ? `${info.openActions} open` : ""].filter(Boolean);
          if (!bits.length && info.wordCount > 0) bits.push(`${info.wordCount} words`);
          if (bits.length) metaEl.setText(bits.join(" · "));
          if (info.excerpt) exEl.setText(info.excerpt);
          else { exEl.addClass("is-empty"); exEl.setText("Linked note ready — attach a book file below or open note."); }
        }).catch(() => { if (card.isConnected) exEl.style.display = "none"; });
      } else exEl.style.display = "none";
      return card;
    }

    _mountGuidedBookUploadZone(parentEl, opts = {}) {
      const nativeBase = this.getNativeBooksPath(this._cachedData);
      const wrap = parentEl.createDiv({ cls: `at-guided-upload-wrap${opts.compact ? " is-compact" : ""}` });
      const dz = wrap.createDiv({ cls: `at-upload-dropzone at-add-import-dropzone${opts.compact ? " is-compact" : ""}`, attr: { "data-guided-upload": "1" } });
      mountAtIcon(dz, "arrow-up", { size: opts.compact ? 17 : 21, accent: true });
      dz.createDiv({ cls: "at-add-drop-title", text: opts.title || "Drop EPUB, PDF, TXT, HTML, FB2, CBZ, or MD" });
      dz.createDiv({ cls: "at-panel-meta", text: opts.subText || `Attaches a copy into ${nativeBase}/epubs/ · original stays untouched` });
      const pickBtn = dz.createEl("button", {
        cls: opts.compact ? "at-mini-btn active" : "at-action-btn accent", text: opts.buttonText || "Choose Book File…",
        attr: { type: "button", ...(opts.actionAttr ? { "data-action": opts.actionAttr } : {}) },
      });
      const fileInp = _createReliableFileInput(dz, { accept: opts.accept || _BOOK_FILE_ACCEPT, multiple: Boolean(opts.multiple) });
      let deleteOriginal = false;
      if (opts.showDeleteOriginal !== false && this._canDeleteOriginalDiskFiles()) {
        const delRow = wrap.createEl("label", { cls: "at-delete-orig-toggle", attr: { "data-opt-wrap": "delete-original" } });
        const cb = delRow.createEl("input", { type: "checkbox", attr: { "data-opt": "delete-original" } });
        cb.checked = false;
        delRow.createSpan({ text: "Move original source file to Trash after vault copy is verified" });
        delRow.addEventListener("click", (e) => e.stopPropagation());
        cb.addEventListener("change", () => { deleteOriginal = Boolean(cb.checked); });
      }
      pickBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); _triggerReliableFileInput(fileInp); });
      dz.addEventListener("click", (e) => { if (!e.target.closest("button,input,label,a")) _triggerReliableFileInput(fileInp); });
      fileInp.addEventListener("change", async () => { const p = Array.from(fileInp.files || []); fileInp.value = ""; if (p.length) await opts.onFiles?.(p, { deleteOriginal }); });
      dz.addEventListener("dragover", (e) => { e.preventDefault(); e.stopPropagation(); dz.addClass("drag-over"); });
      dz.addEventListener("dragleave", () => dz.removeClass("drag-over"));
      dz.addEventListener("drop", async (e) => { e.preventDefault(); e.stopPropagation(); dz.removeClass("drag-over"); const d = Array.from(e.dataTransfer?.files || []); if (d.length) await opts.onFiles?.(d, { deleteOriginal }); });
      return { el: wrap, fileInp, triggerBtn: pickBtn, getDeleteOriginal: () => deleteOriginal };
    }

    _mountSearchableCombobox(parentEl, opts = {}) {
      const box = parentEl.createDiv({ cls: "at-book-combobox", attr: { "data-combobox": opts.id || "picker" } });
      const listId = `at-cb-${Math.random().toString(36).slice(2, 8)}`;
      const selHost = box.createDiv({ cls: "at-cb-selected-host" });
      const inpWrap = box.createDiv({ cls: "at-cb-input-wrap" });
      const inp = inpWrap.createEl("input", {
        cls: "at-lib-dlg-inp at-cb-input", type: "text", placeholder: opts.placeholder || "Search…",
        attr: { role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": listId, "aria-label": opts.ariaLabel || opts.placeholder || "Search", autocomplete: "off" },
      });
      const togBtn = inpWrap.createEl("button", { cls: "at-cb-toggle", attr: { type: "button", tabindex: "-1", "aria-label": "Toggle suggestions" } });
      mountAtIcon(togBtn, "chevron-down", { size: 12 });
      const quickHost = box.createDiv({ cls: "at-cb-quick-match" });
      const listEl = box.createDiv({ cls: "at-cb-listbox", attr: { id: listId, role: "listbox" } });
      listEl.style.display = "none";
      let isOpen = false, activeIdx = -1, items = [], selected = opts.selectedItem || null;

      const close = () => { isOpen = false; activeIdx = -1; listEl.style.display = "none"; inp.setAttribute("aria-expanded", "false"); inp.removeAttribute("aria-activedescendant"); };
      const renderSel = () => {
        selHost.empty();
        const has = Boolean(selected);
        selHost.style.display = has ? "" : "none";
        inpWrap.style.display = has ? "none" : "";
        if (!has) return;
        quickHost.style.display = "none";
        const chip = selHost.createDiv({ cls: "at-link-selected-chip" });
        if (selected.format) chip.createSpan({ cls: "at-link-fmt-badge", text: selected.format });
        const mc = chip.createDiv({ cls: "at-cb-sel-meta" });
        mc.createSpan({ cls: "at-link-chip-name", text: selected.title || "" });
        if (selected.subtitle) mc.createSpan({ cls: "at-cb-item-sub", text: selected.subtitle });
        const clr = chip.createEl("button", { cls: "at-mini-btn ghost", text: "Clear", attr: { type: "button", "data-action": "clear-combobox" } });
        clr.addEventListener("click", (e) => { e.stopPropagation(); selected = null; inp.value = ""; opts.onClear?.(); renderSel(); refresh(false); setTimeout(() => inp.focus(), 15); });
      };
      const pick = (it) => { if (!it) return; selected = it; inp.value = ""; close(); renderSel(); opts.onSelect?.(it); };
      const syncKb = () => {
        listEl.querySelectorAll('[role="option"]').forEach((r, i) => {
          const on = i === activeIdx;
          r.classList.toggle("is-kb-active", on);
          r.setAttribute("aria-selected", on ? "true" : "false");
          if (on) { inp.setAttribute("aria-activedescendant", r.id); r.scrollIntoView({ block: "nearest" }); }
        });
      };
      const refresh = (openNow = isOpen) => {
        const q = inp.value.trim();
        items = Array.isArray(opts.getItems?.(q)) ? opts.getItems(q) : [];
        quickHost.empty();
        if (opts.showBestMatchPill && !selected && !q && items[0]?.isMatch) {
          quickHost.style.display = "flex";
          const pill = quickHost.createEl("button", { cls: "at-cb-best-pill", attr: { type: "button", "data-action": "pick-best-match" } });
          pill.createSpan({ cls: "at-link-picker-badge", text: "Best match" });
          pill.createSpan({ cls: "at-cb-best-title", text: items[0].title });
          if (items[0].unlinked) pill.createSpan({ cls: "at-cb-item-tag", text: "No file" });
          pill.addEventListener("click", (e) => { e.stopPropagation(); pick(items[0]); });
        } else quickHost.style.display = "none";
        if (!openNow || selected) { close(); return; }
        isOpen = true; listEl.empty(); listEl.style.display = "flex"; inp.setAttribute("aria-expanded", "true");
        if (!items.length) { listEl.createDiv({ cls: "at-panel-meta at-cb-empty", text: opts.emptyText?.(q) || `No matches for "${q}".` }); activeIdx = -1; return; }
        if (activeIdx >= items.length) activeIdx = 0;
        items.forEach((it, i) => {
          const r = listEl.createEl("button", {
            cls: `at-link-picker-item${i === activeIdx ? " is-kb-active" : ""}`,
            attr: { type: "button", role: "option", id: `${listId}-${i}`, "aria-selected": i === activeIdx ? "true" : "false", ...(it.notePath ? { "data-note-path": it.notePath } : {}), ...(it.path ? { "data-file-path": it.path } : {}), ...(it.slug ? { "data-book-slug": it.slug } : {}) },
          });
          if (it.format) r.createSpan({ cls: `at-link-fmt-badge${it.unlinked ? " is-unlinked" : ""}`, text: it.format });
          const tc = r.createDiv({ cls: "at-cb-item-txt" });
          tc.createSpan({ cls: "at-link-picker-name", text: it.title || "" });
          if (it.subtitle) tc.createSpan({ cls: "at-cb-item-sub", text: it.subtitle });
          if (it.isMatch) r.createSpan({ cls: "at-link-picker-badge", text: "Match" });
          r.addEventListener("pointerenter", () => { activeIdx = i; syncKb(); });
          r.addEventListener("mousedown", (e) => e.preventDefault());
          r.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); pick(it); });
        });
      };
      inp.addEventListener("focus", () => refresh(true));
      inp.addEventListener("input", () => { activeIdx = 0; refresh(true); });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
          e.preventDefault(); e.stopPropagation();
          if (!isOpen) refresh(true);
          if (items.length) { activeIdx = e.key === "ArrowDown" ? (activeIdx + 1) % items.length : (activeIdx <= 0 ? items.length - 1 : activeIdx - 1); syncKb(); }
        } else if (e.key === "Enter" && isOpen && items.length) { e.preventDefault(); e.stopPropagation(); pick(items[activeIdx >= 0 ? activeIdx : 0]); }
        else if (e.key === "Escape" && isOpen) { e.preventDefault(); e.stopPropagation(); close(); }
      });
      togBtn.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); if (isOpen) close(); else { inp.focus(); refresh(true); } });
      const onOut = (e) => { if (!box.isConnected) document.removeEventListener("pointerdown", onOut, true); else if (isOpen && !box.contains(e.target)) close(); };
      document.addEventListener("pointerdown", onOut, true);
      opts.dialogEl?.addEventListener("close", () => document.removeEventListener("pointerdown", onOut, true), { once: true });
      renderSel(); refresh(false);
      return { el: box, refresh: () => { renderSel(); refresh(isOpen); }, setSelected: (it) => { selected = it || null; renderSel(); refresh(false); }, focus: () => inp.focus() };
    }

    getNativeBooksPath(data = null) {
      const s = this.plugin.settings || {};
      const vp =
        data?.vp ||
        (typeof CORE.getVaultPaths === "function"
          ? CORE.getVaultPaths(this.app, s)
          : CORE.detectVaultPaths(this.app.vault.getMarkdownFiles().map((f) => f.path), s.vaultPaths));
      return String(s.nativeBooksPath || vp?.booksDir || "3-resources/Books")
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, "");
    }

    getActiveMagicShelves() {
      const saved = this.plugin?.settings?.libraryMagicShelves;
      const list =
        Array.isArray(saved) && saved.length > 0
          ? saved
          : typeof CORE.getDefaultMagicShelves === "function"
          ? CORE.getDefaultMagicShelves()
          : [];
      return list.map((ms) => {
        if (!ms || typeof ms !== "object") return ms;
        let next = ms;
        if (next.id === "magic-top-rated" && /4\u2605\+/.test(String(next.name || ""))) {
          next = Object.assign({}, next, { name: "Top Rated" });
        }
        // Keep Currently Reading ("book") and Unfinished Gems ("award") visually distinct
        if (next.id === "magic-unfinished-gems" && (!next.icon || next.icon === "book")) {
          next = Object.assign({}, next, { icon: "award" });
        }
        return next;
      });
    }

    getCustomShelvesMap() {
      const raw = this.plugin?.settings?.libraryCustomShelves;
      return raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};
    }

    async saveBookOverridesAtomic(ov) {
      const json = JSON.stringify(ov, null, 2);
      this.plugin.recordSelfWrite(BOOKS_OVERRIDES_PATH);
      await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
      let wroteAtomic = false;
      try {
        const basePath = this.app.vault.adapter?.basePath;
        if (basePath && typeof require === "function") {
          const fs = require("fs");
          const nodePath = require("path");
          if (fs && typeof fs.writeFileSync === "function" && typeof fs.renameSync === "function") {
            const dest = joinVaultFsPath(basePath, ...BOOKS_OVERRIDES_PATH.split("/"));
            fs.mkdirSync(nodePath.dirname(dest), { recursive: true });
            const tmp = `${dest}.tmp`;
            fs.writeFileSync(tmp, json, "utf8");
            fs.renameSync(tmp, dest);
            wroteAtomic = true;
          }
        }
      } catch (_) {}
      if (!wroteAtomic) {
        await this.app.vault.adapter.write(BOOKS_OVERRIDES_PATH, json);
      }
      this._storeCache?.delete?.(BOOKS_OVERRIDES_PATH);
    }

    getMergedLibraryBooks(data, opts = {}) {
      const nativeBooksPath = this.getNativeBooksPath(data);
      const vpBooksDir = data?.vp?.booksDir || "3-resources/Books";
      const catalog = data?.booksCatalog || { books: [], categories: [] };
      const catalogBooks = Array.isArray(catalog.books) && catalog.books.length > 0 ? catalog.books : data?.grimoireBooks || [];

      const vaultFiles = [];
      const seenPaths = new Set();
      for (const vf of this.app.vault.getFiles()) {
        if (!vf || !vf.path) continue;
        if (!_isVaultDiscoverableBookFile(vf.path)) continue;
        seenPaths.add(vf.path.toLowerCase());
        vaultFiles.push(vf);
      }
      for (const rf of Array.isArray(this._recentlyImportedBooks) ? this._recentlyImportedBooks : []) {
        if (rf?.path && !seenPaths.has(rf.path.toLowerCase())) {
          seenPaths.add(rf.path.toLowerCase());
          vaultFiles.push(rf);
        }
      }

      const parsedMetaByPath = {};
      if (this._localEpubMetaCache instanceof Map) {
        for (const [p, entry] of this._localEpubMetaCache.entries()) {
          if (entry && entry.meta) parsedMetaByPath[p] = entry.meta;
        }
      }

      let merged = [];
      if (typeof CORE.mergeVaultAndCatalogBooks === "function") {
        merged = CORE.mergeVaultAndCatalogBooks(vaultFiles, catalogBooks, data?.bookOverrides, data?.readingState, {
          nativeBooksPath,
          extraBooksDir: vpBooksDir !== nativeBooksPath ? vpBooksDir : "",
          customShelves: this.getCustomShelvesMap(),
          parsedMetaByPath,
          verifyLocalExists: true,
          includeHidden: Boolean(opts?.includeHidden),
        });
      } else {
        merged = catalogBooks.slice();
      }

      // Hydrate vault book note ratings (fm.rating) onto matched merged books when not explicitly overridden
      const vaultBookNotes = Array.isArray(data?.books) ? data.books : [];
      if (vaultBookNotes.length > 0 && Array.isArray(merged) && merged.length > 0) {
        const parseVaultRating = (rawVal) => {
          if (typeof rawVal === "number") {
            return Number.isFinite(rawVal) && rawVal > 0 ? Math.min(5, Math.max(0, rawVal)) : 0;
          }
          const m = String(rawVal ?? "").trim().match(/^([0-9]+(?:\.[0-9]+)?)/);
          if (!m) return 0;
          const n = Number(m[1]);
          return Number.isFinite(n) && n > 0 ? Math.min(5, Math.max(0, n)) : 0;
        };
        const byPath = new Map();
        const bySlug = new Map();
        const byTitle = new Map();
        for (const vb of vaultBookNotes) {
          if (!vb || typeof vb !== "object") continue;
          const fm = vb.file ? this.app?.metadataCache?.getFileCache?.(vb.file)?.frontmatter || vb.fm || null : vb.fm || null;
          const rating = parseVaultRating(vb.rating ?? fm?.rating);
          const vPath = String(vb.path || "").replace(/\\/g, "/").trim();
          const vSlug = String(vb.book_slug || vb.slug || fm?.book_slug || "").trim().toLowerCase();
          const vTitle = String(vb.title || fm?.title || "").trim().toLowerCase();
          const rec = { path: vPath, rating };
          if (vPath) byPath.set(vPath.toLowerCase(), rec);
          if (vSlug) bySlug.set(vSlug, rec);
          if (vTitle && !byTitle.has(vTitle)) byTitle.set(vTitle, rec);
        }
        const ovBooks = data?.bookOverrides?.books && typeof data.bookOverrides.books === "object" ? data.bookOverrides.books : {};
        for (const b of merged) {
          if (!b || typeof b !== "object") continue;
          const noteKey = String(b.vault_note_path || b.path || "").replace(/\\/g, "/").trim().toLowerCase();
          const slugKey = String(b.slug || b.id || "").trim().toLowerCase();
          const titleKey = String(b.title || "").trim().toLowerCase();
          const matched =
            (noteKey && byPath.get(noteKey)) ||
            (slugKey && bySlug.get(slugKey)) ||
            (titleKey && byTitle.get(titleKey)) ||
            null;
          if (!matched) continue;
          if (!b.vault_note_path && matched.path) b.vault_note_path = matched.path;
          const ov = ovBooks[b.slug];
          const hasExplicitRatingOv = Boolean(ov && ov.rating !== undefined && ov.rating !== null && ov.rating !== "");
          if (!hasExplicitRatingOv && !(Number(b.rating) > 0) && matched.rating > 0) {
            b.rating = matched.rating;
          }
        }
      }
      return merged;
    }

    getHiddenLibraryBooks(data = this._cachedData) {
      return this.getMergedLibraryBooks(data || {}, { includeHidden: true }).filter((b) => b && b.hidden === true);
    }

    getAllVaultBookFilePaths() {
      const seen = new Set();
      const out = [];
      for (const vf of this.app.vault.getFiles()) {
        if (!vf || !vf.path || !_isVaultDiscoverableBookFile(vf.path)) continue;
        const p = String(vf.path).replace(/\\/g, "/");
        const low = p.toLowerCase();
        if (low.startsWith(".obsidian/") || low.startsWith(".trash/") || seen.has(low)) continue;
        seen.add(low);
        const det = _detectLibBookFormat(p);
        out.push({
          path: p,
          basename: vf.basename || p.split("/").pop().replace(_BOOK_FILE_EXT_RE, ""),
          format: det.badge || "BOOK",
        });
      }
      for (const rf of Array.isArray(this._recentlyImportedBooks) ? this._recentlyImportedBooks : []) {
        if (!rf?.path || !_BOOK_FILE_EXT_RE.test(rf.path)) continue;
        const p = String(rf.path).replace(/\\/g, "/");
        const low = p.toLowerCase();
        if (seen.has(low)) continue;
        seen.add(low);
        const det = _detectLibBookFormat(p);
        out.push({
          path: p,
          basename: rf.basename || p.split("/").pop().replace(_BOOK_FILE_EXT_RE, ""),
          format: det.badge || "BOOK",
        });
      }
      return out.sort((a, b) => a.basename.localeCompare(b.basename));
    }

    getAllVaultMarkdownNotes() {
      const out = [];
      for (const f of this.app.vault.getMarkdownFiles()) {
        if (!f || !f.path) continue;
        const p = String(f.path).replace(/\\/g, "/");
        const low = p.toLowerCase();
        if (low.startsWith(".obsidian/") || low.startsWith(".trash/") || low.startsWith("3-resources/integrations/synced/")) {
          continue;
        }
        out.push({ path: p, basename: f.basename || p.split("/").pop().replace(/\.md$/i, "") });
      }
      return out.sort((a, b) => a.basename.localeCompare(b.basename));
    }

    getLibraryCategoryNames(data = this._cachedData) {
      const names = new Set();
      for (const c of data?.bookOverrides?.categories || []) {
        if (c) names.add(String(c));
      }
      for (const c of data?.booksCatalog?.categories || []) {
        if (c?.name) names.add(String(c.name));
      }
      for (const b of this.getMergedLibraryBooks(data || {})) {
        if (b?.category) names.add(String(b.category));
      }
      if (names.size === 0) {
        for (const fallback of [
          "Philosophy & Consciousness",
          "Strategy & Wealth",
          "Psychology & Mastery",
          "History & Culture",
          "Literature & Fiction",
          "Craft & Reference",
        ]) {
          names.add(fallback);
        }
      }
      return Array.from(names).sort((a, b) => a.localeCompare(b));
    }

    queueLocalEpubMetaScan(books = [], data = null) {
      if (this._scanningLocalEpubs) return;
      if (!this._localEpubMetaCache) this._localEpubMetaCache = new Map();
      const ovBooks = data?.bookOverrides?.books || {};
      const scannableFormats = new Set(["EPUB", "FB2", "HTML", "TXT", "CBZ", "MD"]);
      const candidates = (Array.isArray(books) ? books : []).filter((b) => {
        if (!b || b.source !== "vault" || !scannableFormats.has(String(b.format || "").toUpperCase()) || !b.local_path) return false;
        const cached = this._localEpubMetaCache.get(b.local_path);
        if (cached && cached.mtime === (b.mtime || 0)) return false;
        const ov = ovBooks[b.slug];
        if (ov && ov.title && ov.author && ov.cover_path) return false;
        return true;
      });
      if (candidates.length === 0) return;

      this._scanningLocalEpubs = true;
      (async () => {
        let updated = false;
        try {
          for (const b of candidates.slice(0, 6)) {
            const p = b.local_path;
            try {
              const f = this.app.vault.getAbstractFileByPath(p);
              if (!f) continue;
              const ab = await this.app.vault.readBinary(f);
              if (!ab || ab.byteLength < 16) {
                this._localEpubMetaCache.set(p, { mtime: b.mtime || 0, meta: {} });
                continue;
              }
              const parsed = await this._extractLocalBookMetadata(ab, p, b.slug);
              this._localEpubMetaCache.set(p, { mtime: b.mtime || 0, meta: parsed });
              updated = true;
            } catch (_) {
              this._localEpubMetaCache.set(p, { mtime: b.mtime || 0, meta: {} });
            }
          }
        } finally {
          this._scanningLocalEpubs = false;
        }
        if (updated && this.activeTab === "library" && this.contentEl?.isConnected) {
          if (document.querySelector(".at-lib-display-popover, .at-book-shelf-popover")) return;
          this.render({ preserveScroll: true });
        }
      })();
    }

    async _persistExtractedCoverBytes(covBytes, covMime = "image/jpeg", slugHint = "book") {
      if (!covBytes || covBytes.byteLength <= 16 || typeof this.app.vault.adapter.writeBinary !== "function") return "";
      try {
        const ext =
          /png/i.test(covMime) ? ".png" : /webp/i.test(covMime) ? ".webp" : /gif/i.test(covMime) ? ".gif" : ".jpg";
        const safeSlug = CORE.slugifyBookKey(slugHint || "book");
        await this.app.vault.adapter.mkdir("assets/book-covers").catch(() => {});
        const relCov = `assets/book-covers/book-${safeSlug}${ext}`;
        if (!(await this.app.vault.adapter.exists(relCov))) {
          const covBuf = covBytes.buffer.slice(covBytes.byteOffset, covBytes.byteOffset + covBytes.byteLength);
          this.plugin.recordSelfWrite(relCov);
          await this.app.vault.adapter.writeBinary(relCov, covBuf);
        }
        return relCov;
      } catch (_) {
        return "";
      }
    }

    async _extractLocalBookMetadata(arrayBuffer, pathOrName = "", slugHint = "") {
      const det = _detectLibBookFormat(pathOrName);
      if (det.format === "epub") {
        return await this._extractEpubBookMetadata(arrayBuffer, slugHint);
      }
      if (!det.supported || det.format === "pdf") return {};
      try {
        const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
        let parsed = null;
        if (det.format === "cbz") {
          parsed = EPUB_CORE.parseCbzBook(bytes, pathOrName);
        } else {
          const text = new TextDecoder("utf-8").decode(bytes);
          if (det.format === "fb2") parsed = EPUB_CORE.parseFb2Book(text, pathOrName);
          else if (det.format === "html") parsed = EPUB_CORE.parseHtmlBook(text, pathOrName);
          else if (det.format === "txt") parsed = EPUB_CORE.parseTxtBook(text, pathOrName);
          else if (det.format === "md") parsed = EPUB_CORE.parseMdBook(text, pathOrName);
        }
        if (!parsed) return {};
        let cover_path = "";
        if (parsed.coverBytes && parsed.coverBytes.byteLength > 16) {
          cover_path = await this._persistExtractedCoverBytes(
            parsed.coverBytes,
            parsed.coverMime || "image/jpeg",
            slugHint || parsed.meta?.title || "book"
          );
        }
        return {
          title: parsed.meta?.title && parsed.meta.title !== "Untitled Book" ? parsed.meta.title : "",
          author: parsed.meta?.author || "",
          description: parsed.meta?.description || "",
          chapters: Array.isArray(parsed.chapters) ? parsed.chapters.length : 0,
          cover_path,
        };
      } catch (_) {
        return {};
      }
    }

    async _extractEpubBookMetadata(arrayBuffer, slugHint = "") {
      const bytes = arrayBuffer instanceof Uint8Array ? arrayBuffer : new Uint8Array(arrayBuffer);
      const entries = EPUB_CORE.parseZipEntries(bytes);
      const containerXml = await EPUB_CORE.extractEntryText(bytes, entries, "META-INF/container.xml");
      let opfPath = EPUB_CORE.parseContainerXml(containerXml);
      if (!opfPath) {
        for (const k of entries.keys()) {
          if (k.toLowerCase().endsWith(".opf")) {
            opfPath = k;
            break;
          }
        }
      }
      if (!opfPath) return {};
      const opfXml = await EPUB_CORE.extractEntryText(bytes, entries, opfPath);
      const opf = EPUB_CORE.parseOpf(opfXml, opfPath);
      const ext = typeof CORE.parseOpfExtendedMeta === "function" ? CORE.parseOpfExtendedMeta(opfXml) : {};

      let cover_path = "";
      if (opf.coverPath && typeof this.app.vault.adapter.writeBinary === "function") {
        try {
          const covBytes = await EPUB_CORE.extractEntryBytes(bytes, entries, opf.coverPath);
          if (covBytes && covBytes.byteLength > 16) {
            const ce = (opf.coverPath.match(/\.(jpg|jpeg|png|webp|avif|gif)$/i)?.[0] || ".jpg").toLowerCase();
            const safeSlug = CORE.slugifyBookKey(slugHint || opf.title || "book");
            await this.app.vault.adapter.mkdir("assets/book-covers").catch(() => {});
            const relCov = `assets/book-covers/book-${safeSlug}${ce}`;
            if (!(await this.app.vault.adapter.exists(relCov))) {
              const covBuf = covBytes.buffer.slice(covBytes.byteOffset, covBytes.byteOffset + covBytes.byteLength);
              this.plugin.recordSelfWrite(relCov);
              await this.app.vault.adapter.writeBinary(relCov, covBuf);
            }
            cover_path = relCov;
          }
        } catch (_) {}
      }

      return {
        title: ext.title || (opf.title && opf.title !== "Untitled Book" ? opf.title : ""),
        author: ext.author || opf.author || "",
        description: ext.description || opf.description || "",
        subjects: Array.isArray(ext.subjects) ? ext.subjects : [],
        tags: Array.isArray(ext.tags) ? ext.tags : [],
        publisher: ext.publisher || "",
        isbn: ext.isbn || "",
        series: ext.series || "",
        seriesIndex: ext.seriesIndex !== undefined ? ext.seriesIndex : null,
        chapters: Array.isArray(opf.spine) ? opf.spine.length : 0,
        cover_path,
      };
    }

    async ingestBookDropFiles(fileList, opts = {}) {
      const incoming = Array.from(fileList || []).filter(Boolean);
      const files = [];
      const proprietaryMsgs = [];
      for (const f of incoming) {
        const det = _detectLibBookFormat(f.name || "");
        if (det.supported) {
          files.push({ file: f, det });
        } else if (det.proprietary && det.message) {
          proprietaryMsgs.push(det.message);
        }
      }
      if (proprietaryMsgs.length > 0) {
        new Notice(proprietaryMsgs[0], 7500);
      }
      if (files.length === 0) {
        if (proprietaryMsgs.length === 0) {
          new Notice("Drop or choose .epub, .pdf, .txt, .html, .fb2, .cbz, or .md files to add books.");
        }
        return [];
      }

      const nativeBase = this.getNativeBooksPath(this._cachedData);
      const epubDir = `${nativeBase}/epubs`;
      const pdfDir = `${nativeBase}/pdfs`;
      const mdDir = `${nativeBase}/md`;
      const booksSubDir = `${nativeBase}/books`;
      await this._ensureVaultDir(nativeBase);
      await this._ensureVaultDir("assets/book-covers");
      await this._ensureVaultDir("3-resources/Integrations/Synced");

      const ov = await this.plugin.loadBookOverrides().catch(() => ({ books: {}, categories: [], categoryRenames: {} }));
      if (!ov.books || typeof ov.books !== "object") ov.books = {};
      if (!Array.isArray(ov.categories)) ov.categories = [];

      let catalogExists = false;
      let catalog = null;
      try {
        if (await this.app.vault.adapter.exists(BOOKS_CATALOG_PATH)) {
          const parsedCat = JSON.parse(await this.app.vault.adapter.read(BOOKS_CATALOG_PATH));
          if (parsedCat && Array.isArray(parsedCat.books)) {
            catalog = parsedCat;
            catalogExists = true;
          }
        }
      } catch (_) {}

      const existingCats = Array.from(
        new Set([
          ...ov.categories,
          ...((catalog?.categories || []).map((c) => c?.name).filter(Boolean)),
        ])
      );

      if (!Array.isArray(this._recentlyImportedBooks)) this._recentlyImportedBooks = [];
      if (!this._localEpubMetaCache) this._localEpubMetaCache = new Map();

      const imported = [];
      const touchedPaths = [];
      let deletedOrigCount = 0;
      let trashedOrigCount = 0;
      const shouldDeleteOriginal = opts.deleteOriginal === true;

      for (const { file: f, det } of files) {
        try {
          const ext = det.ext || "epub";
          const fmtBadge = det.badge || ext.toUpperCase();
          const targetDir =
            det.format === "pdf"
              ? pdfDir
              : det.format === "epub"
              ? epubDir
              : det.format === "md"
              ? mdDir
              : booksSubDir;
          await this._ensureVaultDir(targetDir);

          const buf = await _readPickedFileBuffer(f);
          const fnMeta = CORE.parseBookFilenameMeta(f.name);
          let title = fnMeta.title || "Untitled Book";
          let author = fnMeta.author || "";
          let description = "";
          let subjects = [];
          let tags = [];
          let publisher = "";
          let isbn = "";
          let series = fnMeta.series || "";
          let seriesIndex = fnMeta.seriesIndex;
          let chapters = 0;
          let cover_path = "";

          const baseSlug = CORE.slugifyBookKey(f.name);
          if (det.format !== "pdf") {
            try {
              const extractedMeta = await this._extractLocalBookMetadata(buf, f.name, baseSlug);
              if (extractedMeta.title) title = extractedMeta.title;
              if (extractedMeta.author) author = extractedMeta.author;
              if (extractedMeta.description) description = extractedMeta.description;
              if (Array.isArray(extractedMeta.subjects) && extractedMeta.subjects.length) subjects = extractedMeta.subjects;
              if (Array.isArray(extractedMeta.tags) && extractedMeta.tags.length) tags = extractedMeta.tags;
              if (extractedMeta.publisher) publisher = extractedMeta.publisher;
              if (extractedMeta.isbn) isbn = extractedMeta.isbn;
              if (extractedMeta.series) series = extractedMeta.series;
              if (extractedMeta.seriesIndex !== null && extractedMeta.seriesIndex !== undefined) seriesIndex = extractedMeta.seriesIndex;
              if (extractedMeta.chapters) chapters = extractedMeta.chapters;
              if (extractedMeta.cover_path) cover_path = extractedMeta.cover_path;
            } catch (_) {}
          }

          const fileStem = CORE.slugifyBookKey(title !== "Untitled Book" ? (author ? `${title}-${author}` : title) : baseSlug);
          let destStem = fileStem;
          let destPath = `${targetDir}/${destStem}.${ext}`;
          let suffix = 2;
          while (
            (await this.app.vault.adapter.exists(destPath)) ||
            this.app.vault.getAbstractFileByPath(destPath)
          ) {
            destStem = `${fileStem}-${suffix++}`;
            destPath = `${targetDir}/${destStem}.${ext}`;
          }

          if (typeof this.app.vault.adapter.writeBinary !== "function") {
            new Notice("Binary file import requires Obsidian adapter writeBinary support.");
            continue;
          }
          this.plugin.recordSelfWrite(destPath);
          await this.app.vault.adapter.writeBinary(destPath, buf);
          touchedPaths.push(destPath);
          if (shouldDeleteOriginal) {
            const delRes = await this._verifyVaultCopyAndMaybeDeleteOriginal(f, destPath, buf.byteLength, true);
            if (delRes.deleted) {
              deletedOrigCount++;
              if (delRes.trashed) trashedOrigCount++;
            }
          }

          const slug = CORE.slugifyBookKey(destStem);
          const category =
            String(opts.categoryOverride || "").trim() ||
            CORE.inferBookShelfCategory(`${title} ${subjects.join(" ")}`, author, existingCats);
          const linkedNotePath =
            files.length === 1 && opts.vaultNotePath ? String(opts.vaultNotePath).replace(/\\/g, "/").trim() : "";
          const nowIso = new Date().toISOString();
          const bookRecord = {
            id: slug,
            slug,
            title,
            author,
            category,
            format: fmtBadge,
            local_epub_path: destPath,
            local_path: destPath,
            cover_path,
            downloaded: true,
            source: "vault",
            size_mb: Number((buf.byteLength / (1024 * 1024)).toFixed(2)),
            chapters,
            description,
            subjects,
            tags,
            publisher,
            isbn,
            series,
            seriesIndex,
            status: "unread",
            rating: 0,
            progress: 0,
            on_deck: false,
            last_opened: "",
            last_opened_ms: 0,
            added_at: nowIso.slice(0, 10),
            lockedFields: [],
            shelves: [],
            vault_note_path: linkedNotePath,
          };

          const mtime = Date.now();
          this._recentlyImportedBooks.unshift({
            path: destPath,
            basename: destStem,
            extension: ext,
            stat: { size: buf.byteLength, mtime },
          });
          this._localEpubMetaCache.set(destPath, { mtime, meta: bookRecord });

          const prevOv = ov.books[slug] && typeof ov.books[slug] === "object" ? ov.books[slug] : {};
          const mergedOv =
            typeof CORE.mergeEnrichedBookMetadata === "function"
              ? CORE.mergeEnrichedBookMetadata(prevOv, bookRecord, prevOv.lockedFields || [])
              : Object.assign({}, bookRecord, prevOv);
          ov.books[slug] = Object.assign({}, mergedOv, {
            local_epub_path: destPath,
            local_path: destPath,
            format: fmtBadge,
            chapters,
            added_at: prevOv.added_at || bookRecord.added_at,
            hidden: false,
            ...(linkedNotePath ? { vault_note_path: linkedNotePath } : {}),
          });
          if (category && !ov.categories.includes(category)) ov.categories.push(category);

          if (linkedNotePath && typeof this.plugin.queueFrontmatterSync === "function") {
            this.plugin.queueFrontmatterSync(linkedNotePath, (fm) => {
              fm.book_slug = slug;
              fm.epub_path = destPath;
              if (cover_path && !fm.cover) fm.cover = cover_path;
              if (category && !fm.category) fm.category = [category];
            });
            touchedPaths.push(linkedNotePath);
          }

          if (catalogExists && catalog) {
            if (!catalog.books.some((b) => b.slug === slug || b.local_epub_path === destPath)) {
              catalog.books.unshift(bookRecord);
            }
          }

          imported.push(bookRecord);
        } catch (err) {
          new Notice(`Could not import ${f.name}: ${err?.message || err}`);
        }
      }

      if (imported.length === 0) return [];

      await this.saveBookOverridesAtomic(ov);
      touchedPaths.push(BOOKS_OVERRIDES_PATH);

      if (catalogExists && catalog) {
        const counts = {};
        for (const b of catalog.books) {
          const c = b.category || "Craft & Reference";
          counts[c] = (counts[c] || 0) + 1;
        }
        catalog.categories = Object.entries(counts)
          .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
          .map(([name, count]) => ({ name, count }));
        this.plugin.recordSelfWrite(BOOKS_CATALOG_PATH);
        await this.app.vault.adapter.write(BOOKS_CATALOG_PATH, JSON.stringify(catalog, null, 2));
        this._storeCache?.delete?.(BOOKS_CATALOG_PATH);
        touchedPaths.push(BOOKS_CATALOG_PATH);
      }

      if (this.libFilter === "highlights" || this.libFilter === "vault") {
        this.libFilter = "kavita";
        this.libCategory = "all";
      }

      await this.plugin.dispatchMutation({
        paths: touchedPaths,
        originView: this,
        force: true,
      });

      const origSuffix =
        deletedOrigCount > 0
          ? trashedOrigCount === deletedOrigCount
            ? " · original moved to Trash"
            : " · original removed"
          : shouldDeleteOriginal
          ? " · original kept safely"
          : "";
      new Notice(
        imported.length === 1
          ? `Imported "${imported[0].title}" (${imported[0].format})${origSuffix}`
          : `Imported ${imported.length} books into ${nativeBase}/${origSuffix}`
      );
      if (opts.openFirst && imported[0]) {
        await this.openLibraryBook(imported[0]);
      }
      return imported;
    }

    async attachLocalBookFileToBook(book, file, opts = {}) {
      const det = _detectLibBookFormat(file?.name || "");
      if (!book || !book.slug || !file || !det.supported) {
        new Notice(
          det.proprietary && det.message
            ? det.message
            : "Choose an .epub, .pdf, .txt, .html, .fb2, .cbz, or .md file to attach.",
          det.proprietary ? 7500 : 4000
        );
        return null;
      }
      if (typeof this.app.vault.adapter.writeBinary !== "function") {
        new Notice("Attaching binary files requires Obsidian writeBinary support.");
        return null;
      }
      const nativeBase = this.getNativeBooksPath(this._cachedData);
      const ext = det.ext || "epub";
      const fmtBadge = det.badge || ext.toUpperCase();
      const targetDir =
        det.format === "pdf"
          ? `${nativeBase}/pdfs`
          : det.format === "epub"
          ? `${nativeBase}/epubs`
          : det.format === "md"
          ? `${nativeBase}/md`
          : `${nativeBase}/books`;
      await this._ensureVaultDir(targetDir);
      await this._ensureVaultDir("assets/book-covers");

      const buf = await _readPickedFileBuffer(file);
      const baseSlug = CORE.slugifyBookKey(book.slug || book.title || file.name);
      let destStem = baseSlug;
      let destPath = `${targetDir}/${destStem}.${ext}`;
      let suffix = 2;
      while (
        (await this.app.vault.adapter.exists(destPath)) ||
        this.app.vault.getAbstractFileByPath(destPath)
      ) {
        destStem = `${baseSlug}-${suffix++}`;
        destPath = `${targetDir}/${destStem}.${ext}`;
      }

      this.plugin.recordSelfWrite(destPath);
      await this.app.vault.adapter.writeBinary(destPath, buf);
      const delRes =
        opts && opts.deleteOriginal === true
          ? await this._verifyVaultCopyAndMaybeDeleteOriginal(file, destPath, buf.byteLength, true)
          : { deleted: false, trashed: false };

      let epubMeta = {};
      if (det.format !== "pdf") {
        try {
          epubMeta = await this._extractLocalBookMetadata(buf, file.name, book.slug);
        } catch (_) {}
      }

      if (!Array.isArray(this._recentlyImportedBooks)) this._recentlyImportedBooks = [];
      if (!this._localEpubMetaCache) this._localEpubMetaCache = new Map();
      const mtime = Date.now();
      this._recentlyImportedBooks.unshift({
        path: destPath,
        basename: destStem,
        extension: ext,
        stat: { size: buf.byteLength, mtime },
      });
      this._localEpubMetaCache.set(destPath, { mtime, meta: epubMeta });

      const lockedSet = new Set(Array.isArray(book.lockedFields) ? book.lockedFields : []);
      const updates = {
        local_epub_path: destPath,
        local_path: destPath,
        format: fmtBadge,
        hidden: false,
      };
      if (epubMeta.cover_path && !book.cover_path && !lockedSet.has("cover_path")) {
        updates.cover_path = epubMeta.cover_path;
      }
      if (epubMeta.chapters && !book.chapters) updates.chapters = epubMeta.chapters;
      if (epubMeta.description && !book.description && !lockedSet.has("description")) {
        updates.description = epubMeta.description;
      }
      if (epubMeta.publisher && !book.publisher && !lockedSet.has("publisher")) {
        updates.publisher = epubMeta.publisher;
      }
      if (epubMeta.isbn && !book.isbn && !lockedSet.has("isbn")) {
        updates.isbn = epubMeta.isbn;
      }

      await this.saveBookDetailUpdate(book, updates);
      return {
        path: destPath,
        format: fmtBadge,
        cover_path: updates.cover_path || book.cover_path || "",
        deletedOriginal: Boolean(delRes?.deleted),
        trashedOriginal: Boolean(delRes?.trashed),
      };
    }

    async addOnlineOrManualBook(item, opts = {}) {
      const title = String(item?.title || "").trim();
      if (!title) {
        new Notice("Enter a book title first.");
        return null;
      }
      const author = String(item?.author || "").trim();
      const existingBooks = this.getMergedLibraryBooks(this._cachedData || {}, { includeHidden: true });
      const existingSlugs = new Set(existingBooks.map((b) => b.slug));
      const baseSlug = CORE.slugifyBookKey(author ? `${title}-${author}` : title);
      let slug = baseSlug;
      let n = 2;
      while (existingSlugs.has(slug)) {
        const hit = existingBooks.find((b) => b.slug === slug);
        if (hit && hit.hidden) break; // Re-adding a hidden book restores & updates it cleanly
        slug = `${baseSlug}-${n++}`;
      }

      const existingCats = this.getLibraryCategoryNames();
      const chosenShelf = String(opts.shelf || "").trim();
      const category =
        chosenShelf && chosenShelf !== "__auto__"
          ? chosenShelf
          : typeof CORE.inferBookShelfCategory === "function"
          ? CORE.inferBookShelfCategory(`${title} ${(item.subjects || []).join(" ")}`, author, existingCats)
          : "Craft & Reference";

      const status = CORE.normalizeBookStatus(opts.status || "unread");
      const nowMs = Date.now();
      const nowStr =
        typeof window !== "undefined" && window.moment
          ? window.moment(nowMs).format("YYYY-MM-DD HH:mm:ss")
          : new Date(nowMs).toISOString();
      const todayStr = nowStr.slice(0, 10);
      const coverUrl = String(item.coverUrl || item.cover_path || "").trim();
      let coverPath = coverUrl;
      if (
        /^https?:\/\//i.test(coverUrl) &&
        typeof this.plugin.fetchBookCover === "function" &&
        this.app.vault.adapter?.basePath &&
        !(typeof window !== "undefined" && window.__harness)
      ) {
        const downloaded = await this.plugin
          .fetchBookCover(slug, { title, author, coverUrl })
          .catch(() => "");
        if (downloaded) coverPath = downloaded;
      }

      const subjects = Array.isArray(item.subjects) ? item.subjects.slice(0, 8) : [];
      const bookRecord = {
        id: slug,
        slug,
        title,
        author,
        year: Number(item.year) || null,
        isbn: String(item.isbn || "").trim(),
        publisher: String(item.publisher || "").trim(),
        pageCount: Math.max(0, Math.round(Number(item.pageCount) || 0)),
        description: String(item.description || "").trim().slice(0, 1000),
        subjects,
        tags: subjects.slice(0, 5),
        cover_path: coverPath,
        category,
        format: "BOOK",
        source: item.source ? "online" : "manual",
        downloaded: false,
        local_epub_path: "",
        local_path: "",
        vault_note_path: "",
        status,
        rating: 0,
        progress: 0,
        on_deck: status === "reading",
        last_opened: status === "reading" ? nowStr : "",
        last_opened_ms: status === "reading" ? nowMs : 0,
        added_at: todayStr,
        lockedFields: [],
        shelves: [],
        hidden: false,
      };

      const touchedPaths = [BOOKS_OVERRIDES_PATH];
      const ov = await this.plugin.loadBookOverrides().catch(() => ({ books: {}, categories: [], categoryRenames: {} }));
      if (!ov.books || typeof ov.books !== "object") ov.books = {};
      if (!Array.isArray(ov.categories)) ov.categories = [];

      if (opts.createNote !== false && typeof this.plugin.ensureSmartBookNote === "function") {
        const noteFile = await this.plugin.ensureSmartBookNote(bookRecord).catch(() => null);
        if (noteFile && noteFile.path) {
          bookRecord.vault_note_path = noteFile.path;
          touchedPaths.push(noteFile.path);
        }
      }

      ov.books[slug] = Object.assign({}, ov.books[slug] || {}, bookRecord, { hidden: false });
      if (category && !ov.categories.includes(category)) ov.categories.push(category);
      await this.saveBookOverridesAtomic(ov);

      if (typeof this.plugin.updateCatalogInPlace === "function") {
        await this.plugin.updateCatalogInPlace((cat) => {
          const idx = cat.books.findIndex((x) => x.slug === slug || x.id === slug);
          if (idx >= 0) cat.books[idx] = Object.assign({}, cat.books[idx], bookRecord);
          else cat.books.unshift(bookRecord);
        });
        this._storeCache?.delete?.(BOOKS_CATALOG_PATH);
        touchedPaths.push(BOOKS_CATALOG_PATH);
      }

      if (this.libFilter === "highlights" || this.libFilter === "vault") {
        this.libFilter = status === "reading" ? "reading" : "kavita";
        this.libCategory = "all";
      }

      await this.plugin.dispatchMutation({
        paths: touchedPaths,
        originView: this,
        force: true,
      });

      new Notice(
        bookRecord.vault_note_path
          ? `Added "${title}" + created Book Note.`
          : `Added "${title}" to your Library.`
      );
      return bookRecord;
    }

    async linkFileToVaultNote(noteBook, filePath) {
      if (!noteBook || !noteBook.path || !filePath) return null;
      const cleanFile = String(filePath).replace(/\\/g, "/").trim();
      const fmt = _detectLibBookFormat(cleanFile).badge || "EPUB";
      const allBooks = this.getMergedLibraryBooks(this._cachedData || {}, { includeHidden: true });
      const existingByFile = allBooks.find(
        (b) => String(b.local_path || b.local_epub_path || "").toLowerCase() === cleanFile.toLowerCase()
      );
      const existingByNote = allBooks.find(
        (b) => String(b.vault_note_path || "").toLowerCase() === String(noteBook.path).toLowerCase()
      );
      const targetBook = existingByFile || existingByNote || null;

      if (targetBook) {
        await this.saveBookDetailUpdate(targetBook, {
          local_epub_path: cleanFile,
          local_path: cleanFile,
          vault_note_path: noteBook.path,
          format: fmt,
          hidden: false,
        });
        if (typeof this.plugin.queueFrontmatterSync === "function") {
          this.plugin.queueFrontmatterSync(noteBook.path, (fm) => {
            fm.book_slug = targetBook.slug;
            fm.epub_path = cleanFile;
          });
        }
        new Notice(`Linked "${cleanFile.split("/").pop()}" ↔ "${noteBook.title}"`);
        return targetBook;
      }

      const fileStem = cleanFile.split("/").pop().replace(_BOOK_FILE_EXT_RE, "");
      const slug = CORE.slugifyBookKey(noteBook.title || fileStem);
      const ov = await this.plugin.loadBookOverrides().catch(() => ({ books: {}, categories: [], categoryRenames: {} }));
      if (!ov.books || typeof ov.books !== "object") ov.books = {};
      if (!Array.isArray(ov.categories)) ov.categories = [];
      const category = noteBook.category || CORE.inferBookShelfCategory(noteBook.title, noteBook.author || "");
      const newEntry = {
        id: slug,
        slug,
        title: noteBook.title || fileStem,
        author: noteBook.author || "",
        category,
        format: fmt,
        local_epub_path: cleanFile,
        local_path: cleanFile,
        vault_note_path: noteBook.path,
        cover_path: noteBook.cover || "",
        source: "vault",
        downloaded: true,
        status: noteBook.shelf === "finished" ? "finished" : noteBook.shelf === "reading" ? "reading" : "unread",
        hidden: false,
      };
      ov.books[slug] = Object.assign({}, ov.books[slug] || {}, newEntry);
      if (category && !ov.categories.includes(category)) ov.categories.push(category);
      await this.saveBookOverridesAtomic(ov);
      if (typeof this.plugin.queueFrontmatterSync === "function") {
        this.plugin.queueFrontmatterSync(noteBook.path, (fm) => {
          fm.book_slug = slug;
          fm.epub_path = cleanFile;
        });
      }
      await this.plugin.dispatchMutation({
        paths: [BOOKS_OVERRIDES_PATH, noteBook.path],
        originView: this,
        force: true,
      });
      new Notice(`Linked "${cleanFile.split("/").pop()}" ↔ "${noteBook.title}"`);
      return newEntry;
    }

    async hideLibraryBook(book) {
      if (!book || !book.slug) return;
      const slug = book.slug;
      const ov = await this.plugin.loadBookOverrides().catch(() => ({ books: {}, categories: [], categoryRenames: {} }));
      if (!ov.books || typeof ov.books !== "object") ov.books = {};
      const prevHidden = Boolean(ov.books[slug]?.hidden);
      ov.books[slug] = Object.assign({}, ov.books[slug] || {}, {
        title: ov.books[slug]?.title || book.title || slug,
        hidden: true,
      });
      await this.saveBookOverridesAtomic(ov);
      await this.plugin.dispatchMutation({
        paths: [BOOKS_OVERRIDES_PATH],
        originView: this,
        force: true,
      });
      this.showUndoToast(`Hidden "${String(book.title || "Book").slice(0, 28)}"`, async () => {
        if (!prevHidden) {
          await this.restoreHiddenLibraryBooks([slug]);
        }
      });
    }

    async restoreHiddenLibraryBooks(slugs = []) {
      const list = (Array.isArray(slugs) ? slugs : [slugs]).map((s) => String(s || "").trim()).filter(Boolean);
      if (list.length === 0) return;
      const ov = await this.plugin.loadBookOverrides().catch(() => ({ books: {}, categories: [], categoryRenames: {} }));
      if (!ov.books || typeof ov.books !== "object") ov.books = {};
      for (const slug of list) {
        if (ov.books[slug] && typeof ov.books[slug] === "object") {
          ov.books[slug].hidden = false;
        }
      }
      await this.saveBookOverridesAtomic(ov);
      await this.plugin.dispatchMutation({
        paths: [BOOKS_OVERRIDES_PATH],
        originView: this,
        force: true,
      });
      new Notice(list.length === 1 ? "Restored book to Library." : `Restored ${list.length} books to Library.`);
    }

    async trashLibraryBookFile(book, localPath) {
      if (!book || !book.slug || !localPath) return false;
      const cleanPath = String(localPath).replace(/\\/g, "/").trim();
      const fileName = cleanPath.split("/").pop() || cleanPath;
      const slug = book.slug;
      let trashed = false;
      const abstractFile = this.app.vault.getAbstractFileByPath(cleanPath);
      try {
        if (abstractFile && typeof this.app.vault.trash === "function") {
          await this.app.vault.trash(abstractFile, true);
          trashed = true;
        } else if (await this.app.vault.adapter.exists(cleanPath)) {
          await this.app.vault.adapter.remove(cleanPath);
          trashed = true;
        }
      } catch (err) {
        new Notice(`Could not trash "${fileName}": ${err?.message || err}`);
        return false;
      }

      if (Array.isArray(this._recentlyImportedBooks)) {
        this._recentlyImportedBooks = this._recentlyImportedBooks.filter(
          (rf) => String(rf?.path || "").toLowerCase() !== cleanPath.toLowerCase()
        );
      }
      this._localEpubMetaCache?.delete?.(cleanPath);

      const ov = await this.plugin.loadBookOverrides().catch(() => ({ books: {}, categories: [], categoryRenames: {} }));
      if (!ov.books || typeof ov.books !== "object") ov.books = {};
      delete ov.books[slug];
      await this.saveBookOverridesAtomic(ov);

      if (typeof this.plugin.updateCatalogInPlace === "function") {
        await this.plugin.updateCatalogInPlace((cat) => {
          cat.books = (cat.books || []).filter((x) => x.slug !== slug && x.id !== slug);
        });
        this._storeCache?.delete?.(BOOKS_CATALOG_PATH);
      }

      await this.plugin.dispatchMutation({
        paths: [cleanPath, BOOKS_OVERRIDES_PATH, BOOKS_CATALOG_PATH],
        originView: this,
        force: true,
      });
      new Notice(trashed ? `Moved "${fileName}" to Trash.` : `Removed "${book.title}" from Library.`);
      return true;
    }

    async stampBookLastOpened(kb, localPath = "") {
      if (!kb || !kb.slug) return;
      const nowMs = Date.now();
      const nowStr =
        typeof window !== "undefined" && window.moment
          ? window.moment(nowMs).format("YYYY-MM-DD HH:mm:ss")
          : new Date(nowMs).toISOString();
      const prevStatusLocal = CORE.normalizeBookStatus(kb.status);
      const nextStatusLocal = prevStatusLocal === "unread" ? "reading" : prevStatusLocal;
      kb.last_opened = nowStr;
      kb.last_opened_ms = nowMs;
      kb.status = nextStatusLocal;

      // Optimistic in-RAM cache update so Books & Home reflect the new Last Read timestamp immediately
      if (this._cachedData && typeof this._cachedData === "object") {
        if (!this._cachedData.readingState || typeof this._cachedData.readingState !== "object") {
          this._cachedData.readingState = { books: {} };
        }
        if (!this._cachedData.readingState.books || typeof this._cachedData.readingState.books !== "object") {
          this._cachedData.readingState.books = {};
        }
        const prevCached =
          this._cachedData.readingState.books[kb.slug] && typeof this._cachedData.readingState.books[kb.slug] === "object"
            ? this._cachedData.readingState.books[kb.slug]
            : {};
        this._cachedData.readingState.books[kb.slug] = Object.assign({}, prevCached, {
          slug: kb.slug,
          title: kb.title || prevCached.title || "",
          author: kb.author || prevCached.author || "",
          epub_path: localPath || prevCached.epub_path || kb.local_epub_path || "",
          cover_path: kb.cover_path || prevCached.cover_path || "",
          vault_note_path: kb.vault_note_path || prevCached.vault_note_path || "",
          status: nextStatusLocal,
          last_opened: nowStr,
          last_opened_ms: nowMs,
        });
        const catBooks = this._cachedData.booksCatalog?.books;
        if (Array.isArray(catBooks)) {
          const hit = catBooks.find((x) => x && (x.slug === kb.slug || x.id === kb.slug));
          if (hit) {
            hit.last_opened = nowStr;
            hit.last_opened_ms = nowMs;
          }
        }
      }
      this._storeCache?.delete?.(READING_STATE_PATH);

      if (typeof this.plugin.serializeReadingStateWrite !== "function") return;
      await this.plugin.serializeReadingStateWrite(async () => {
        try {
          let state = { books: {} };
          if (await this.app.vault.adapter.exists(READING_STATE_PATH)) {
            const parsed = JSON.parse(await this.app.vault.adapter.read(READING_STATE_PATH));
            if (parsed && typeof parsed === "object") state = parsed;
          }
          if (!state.books || typeof state.books !== "object") state.books = {};
          const prev = state.books[kb.slug] && typeof state.books[kb.slug] === "object" ? state.books[kb.slug] : {};
          const prevStatus = CORE.normalizeBookStatus(prev.status || kb.status);
          state.books[kb.slug] = Object.assign({}, prev, {
            slug: kb.slug,
            title: kb.title || prev.title || "",
            author: kb.author || prev.author || "",
            epub_path: localPath || prev.epub_path || kb.local_epub_path || "",
            cover_path: kb.cover_path || prev.cover_path || "",
            vault_note_path: kb.vault_note_path || prev.vault_note_path || "",
            status: prevStatus === "unread" ? "reading" : prevStatus,
            last_opened: nowStr,
            last_opened_ms: nowMs,
          });
          this.plugin.recordSelfWrite(READING_STATE_PATH);
          await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
          await this.app.vault.adapter.write(READING_STATE_PATH, JSON.stringify(state, null, 2));
          this._storeCache?.delete?.(READING_STATE_PATH);
        } catch (_) {}
      });
      if (typeof this.plugin.refreshStudioViews === "function") {
        this.plugin.refreshStudioViews();
      } else if (typeof this.plugin.refreshOpenViews === "function") {
        this.plugin.refreshOpenViews(true, false, [READING_STATE_PATH]);
      }
    }

    async openLibraryBook(kb, allCategoryNames = null, allBooks = null, opts = {}) {
      if (kb?.audioOnly) return this.plugin._listening?.listen(kb.audioId);
      if (!kb) return;
      const resumeListen = Boolean(opts?.resumeListen && kb.listen);
      const fmt = String(kb.format || "EPUB").toUpperCase();
      const localPath = String(kb.local_path || kb.local_epub_path || kb.epub_path || "").trim();
      const hasLocalFile = Boolean(
        localPath &&
          (this.app.vault.getAbstractFileByPath(localPath) ||
            (await this.app.vault.adapter.exists(localPath).catch(() => false)))
      );

      // 1. Local file exists on disk -> open directly in PDF viewer or Native EPUB Reader
      if (hasLocalFile) {
        await this.stampBookLastOpened(kb, localPath).catch(() => {});
        if (fmt === "PDF" || /\.pdf$/i.test(localPath)) {
          const f = this.app.vault.getAbstractFileByPath(localPath);
          if (f) {
            await this.app.workspace.getLeaf("tab").openFile(f);
            return;
          }
          try {
            await this.app.workspace.openLinkText(localPath, "", true);
            return;
          } catch (_) {}
        }
        await this.plugin.openEpubBook(Object.assign({}, kb, {
          local_epub_path: localPath,
          local_path: localPath,
          resumeListen,
        }));
        return;
      }

      // 2. Book without a remote Kavita file (online-searched or note-backed book)
      if (!kb.remote_path) {
        const cats = Array.isArray(allCategoryNames) ? allCategoryNames : this.getLibraryCategoryNames();
        const booksList = Array.isArray(allBooks) ? allBooks : this.getMergedLibraryBooks(this._cachedData || {});
        const hasNote = Boolean(
          kb.vault_note_path &&
            (this.app.vault.getAbstractFileByPath(kb.vault_note_path) ||
              (await this.app.vault.adapter.exists(kb.vault_note_path).catch(() => false)))
        );
        const msg = hasNote
          ? `Linked to "${kb.title}" note — preview it below or drop an EPUB/PDF to attach a vault copy.`
          : `No local EPUB/PDF attached to "${kb.title}" yet — attach or link one below.`;
        this.openBookDetailDialog(kb, cats, booksList, {
          focusSection: "attach-file",
          bannerMsg: msg,
          bannerTone: "info",
        });
        return;
      }

      // 3. Legacy remote Kavita book not cached locally -> attempt SSH pull with friendly non-traceback fallback!
      if (!kb.slug || !this.app.vault.adapter?.basePath || typeof this.plugin.fetchRemoteBookSlug !== "function") {
        const msg = `"${kb.title}" isn't downloaded on this device yet — attach or link a local EPUB/PDF in Book Details.`;
        new Notice(msg, 6000);
        const cats = Array.isArray(allCategoryNames) ? allCategoryNames : this.getLibraryCategoryNames();
        const booksList = Array.isArray(allBooks) ? allBooks : this.getMergedLibraryBooks(this._cachedData || {});
        this.openBookDetailDialog(kb, cats, booksList, {
          focusSection: "attach-file",
          bannerMsg: msg,
          bannerTone: "warn",
        });
        return;
      }

      try {
        new Notice(`Downloading "${String(kb.title || "Book").slice(0, 36)}" from homelab…`);
        const pulledPath = await this.plugin.fetchRemoteBookSlug(kb.slug);
        const updatedKb = Object.assign({}, kb, {
          local_epub_path: pulledPath,
          local_path: pulledPath,
          downloaded: true,
          resumeListen,
        });
        await this.stampBookLastOpened(updatedKb, pulledPath).catch(() => {});
        if (/\.pdf$/i.test(pulledPath)) {
          for (let attempt = 0; attempt < 6; attempt++) {
            const f = this.app.vault.getAbstractFileByPath(pulledPath);
            if (f) {
              await this.app.workspace.getLeaf("tab").openFile(f);
              return;
            }
            await new Promise((r) => setTimeout(r, 120));
          }
          await this.app.workspace.openLinkText(pulledPath, "", true).catch(() => {});
          return;
        }
        await this.plugin.openEpubBook(updatedKb);
      } catch (err) {
        const friendly =
          typeof CORE.formatBookDownloadError === "function"
            ? CORE.formatBookDownloadError(err?.message || String(err || ""), kb.title)
            : `Could not fetch "${kb.title}" from homelab — attach a local EPUB/PDF in Book Details instead.`;
        new Notice(friendly, 7500);
        const cats = Array.isArray(allCategoryNames) ? allCategoryNames : this.getLibraryCategoryNames();
        const booksList = Array.isArray(allBooks) ? allBooks : this.getMergedLibraryBooks(this._cachedData || {});
        this.openBookDetailDialog(kb, cats, booksList, {
          focusSection: "attach-file",
          bannerMsg: friendly,
          bannerTone: "warn",
        });
      }
    }

    async saveBookDetailUpdate(book, updates, selectedCustomShelves = null) {
      if (!book || !book.slug) return;
      const slug = book.slug;
      const ov = await this.plugin.loadBookOverrides().catch(() => ({ books: {}, categories: [], categoryRenames: {} }));
      if (!ov.books || typeof ov.books !== "object") ov.books = {};
      if (!Array.isArray(ov.categories)) ov.categories = [];

      ov.books[slug] = Object.assign({}, ov.books[slug] || {}, updates);
      if (updates.category && !ov.categories.includes(updates.category)) {
        ov.categories.push(updates.category);
      }
      await this.saveBookOverridesAtomic(ov);

      if (typeof this.plugin.updateCatalogInPlace === "function") {
        await this.plugin.updateCatalogInPlace((cat) => {
          const b = cat.books.find((x) => x.slug === slug || x.id === slug);
          if (!b) return;
          if (updates.title) b.title = updates.title;
          if (updates.author !== undefined) b.author = updates.author;
          if (updates.category) b.category = updates.category;
          if (updates.cover_path !== undefined) b.cover_path = updates.cover_path;
          if (updates.description !== undefined) b.description = updates.description;
          if (updates.series !== undefined) b.series = updates.series;
          if (updates.seriesIndex !== undefined) b.seriesIndex = updates.seriesIndex;
          if (updates.status !== undefined) b.status = updates.status;
          if (updates.rating !== undefined) b.rating = updates.rating;
          if (updates.tags !== undefined) b.tags = updates.tags;
          if (updates.finished_at !== undefined) b.finished_at = updates.finished_at;
          if (updates.vault_note_path !== undefined) b.vault_note_path = updates.vault_note_path;
          if (updates.local_epub_path !== undefined) {
            b.local_epub_path = updates.local_epub_path;
            b.local_path = updates.local_epub_path;
            b.downloaded = Boolean(updates.local_epub_path);
          }
          if (updates.format !== undefined) b.format = updates.format;
          if (updates.color !== undefined) b.color = _sanitizeBookColor(updates.color);
        });
        this._storeCache?.delete?.(BOOKS_CATALOG_PATH);
      }

      if (updates.status && typeof this.plugin.serializeReadingStateWrite === "function") {
        await this.plugin.serializeReadingStateWrite(async () => {
          try {
            let state = { books: {} };
            if (await this.app.vault.adapter.exists(READING_STATE_PATH)) {
              const parsed = JSON.parse(await this.app.vault.adapter.read(READING_STATE_PATH));
              if (parsed && typeof parsed === "object") state = parsed;
            }
            if (!state.books || typeof state.books !== "object") state.books = {};
            const prev = state.books[slug] || { slug, title: updates.title || book.title || "", highlights: [] };
            prev.status = updates.status;
            if (updates.local_epub_path !== undefined) prev.epub_path = updates.local_epub_path;
            if (updates.vault_note_path !== undefined) prev.vault_note_path = updates.vault_note_path;
            if (updates.status === "finished") {
              prev.finished_at = updates.finished_at || prev.finished_at || new Date().toISOString().slice(0, 10);
              if (!prev.progress || prev.progress < 100) prev.progress = 100;
            } else if (updates.status === "reading" && !CORE.parseBookLastOpenedMs(prev) && !CORE.parseBookLastOpenedMs(book)) {
              const nowMs = Date.now();
              prev.last_opened_ms = nowMs;
              prev.last_opened =
                typeof window !== "undefined" && window.moment
                  ? window.moment(nowMs).format("YYYY-MM-DD HH:mm:ss")
                  : new Date(nowMs).toISOString();
            } else if (updates.status === "unread" && updates.progress === 0) {
              prev.progress = 0;
            }
            state.books[slug] = prev;
            if (this._cachedData?.readingState) {
              if (!this._cachedData.readingState.books || typeof this._cachedData.readingState.books !== "object") {
                this._cachedData.readingState.books = {};
              }
              this._cachedData.readingState.books[slug] = Object.assign({}, prev);
            }
            this.plugin.recordSelfWrite(READING_STATE_PATH);
            await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
            await this.app.vault.adapter.write(READING_STATE_PATH, JSON.stringify(state, null, 2));
            this._storeCache?.delete?.(READING_STATE_PATH);
          } catch (_) {}
        });
      }

      if (Array.isArray(selectedCustomShelves)) {
        const shelvesMap = Object.assign({}, this.getCustomShelvesMap());
        const wantSet = new Set(selectedCustomShelves.map((x) => String(x || "").trim()).filter(Boolean));
        for (const shelfName of Object.keys(shelvesMap)) {
          const members = Array.isArray(shelvesMap[shelfName]) ? shelvesMap[shelfName].filter((s) => s !== slug) : [];
          if (wantSet.has(shelfName)) members.push(slug);
          shelvesMap[shelfName] = members;
        }
        for (const wanted of wantSet) {
          if (!Array.isArray(shelvesMap[wanted])) shelvesMap[wanted] = [slug];
          else if (!shelvesMap[wanted].includes(slug)) shelvesMap[wanted].push(slug);
        }
        this.plugin.settings.libraryCustomShelves = shelvesMap;
        await this.plugin.saveSettings();
      }

      const targetNotePath =
        updates.vault_note_path !== undefined ? updates.vault_note_path : book.vault_note_path;
      if (targetNotePath && typeof this.plugin.queueFrontmatterSync === "function") {
        this.plugin.queueFrontmatterSync(targetNotePath, (fm) => {
          if (updates.title) fm.title = updates.title;
          if (updates.author !== undefined) fm.author = updates.author ? [updates.author] : [];
          if (updates.category) fm.category = [updates.category];
          if (updates.cover_path !== undefined) {
            if (updates.cover_path) fm.cover = updates.cover_path;
            else delete fm.cover;
          }
          if (updates.local_epub_path !== undefined) {
            if (updates.local_epub_path) fm.epub_path = updates.local_epub_path;
            else delete fm.epub_path;
          }
          if (updates.series !== undefined) {
            if (updates.series) fm.series = updates.series;
            else delete fm.series;
          }
          if (updates.seriesIndex !== undefined) {
            if (updates.seriesIndex !== null) fm.series_index = updates.seriesIndex;
            else delete fm.series_index;
          }
          if (updates.rating !== undefined) {
            if (Number(updates.rating) > 0) fm.rating = Number(updates.rating);
            else delete fm.rating;
          }
          if (updates.status) fm.shelf = updates.status;
          if (updates.color !== undefined) {
            const cleanCol = _sanitizeBookColor(updates.color);
            if (cleanCol) fm.color = cleanCol;
            else delete fm.color;
          }
          if (slug) fm.book_slug = slug;
        });
      }

      await this.plugin.dispatchMutation({
        paths: [BOOKS_OVERRIDES_PATH, BOOKS_CATALOG_PATH, READING_STATE_PATH],
        originView: this,
        refreshReaders: true,
        bookUpdate: { slug, ...updates },
      });
    }

    _openBookCardOverflowMenu(anchorBtn, kb, ctx = {}) {
      document.querySelectorAll(".at-book-more-menu").forEach((el) => el.remove());
      if (typeof this._closeBookMoreMenuCleanup === "function") {
        try { this._closeBookMoreMenuCleanup(); } catch (_) {}
      }
      if (!anchorBtn || !kb) return;
      const menu = document.body.createDiv({
        cls: "at-jot-more-menu at-book-more-menu",
        attr: { role: "menu", "aria-label": `Actions for ${kb.title || "book"}` },
      });
      _applyDialogThemeVars(menu, this.plugin?.settings?.accentPreset);
      anchorBtn.setAttribute("aria-expanded", "true");

      let cleaned = false;
      const dismiss = (restoreFocus = false) => {
        if (cleaned) return;
        cleaned = true;
        if (menu.isConnected) menu.remove();
        if (anchorBtn.isConnected) {
          anchorBtn.setAttribute("aria-expanded", "false");
          if (restoreFocus) anchorBtn.focus({ preventScroll: true });
        }
        document.removeEventListener("pointerdown", onDocDown, true);
        document.removeEventListener("keydown", onKey, true);
        if (this._closeBookMoreMenuCleanup === dismiss) this._closeBookMoreMenuCleanup = null;
      };
      const onDocDown = (ev) => {
        if (!menu.isConnected || (!menu.contains(ev.target) && !anchorBtn.contains(ev.target))) dismiss(false);
      };
      const onKey = (ev) => {
        if (ev.key === "Escape") {
          ev.preventDefault();
          ev.stopPropagation();
          dismiss(true);
        }
      };
      const t = setTimeout(() => {
        if (!cleaned && menu.isConnected) {
          document.addEventListener("pointerdown", onDocDown, true);
          document.addEventListener("keydown", onKey, true);
        }
      }, 0);
      this._closeBookMoreMenuCleanup = () => {
        clearTimeout(t);
        dismiss(false);
      };
      this._registerCleanup?.(() => {
        clearTimeout(t);
        dismiss(false);
      });

      const addItem = (icon, label, onClick, opts = {}) => {
        const btn = menu.createEl("button", {
          cls: `at-jot-more-item${opts.accent ? " is-accent" : ""}`,
          attr: Object.assign({ type: "button", role: "menuitem" }, opts.attr || {}),
        });
        const icoWrap = btn.createSpan({ cls: "at-jot-more-ico", attr: { "aria-hidden": "true" } });
        mountAtIcon(icoWrap, icon, { size: 13.5, accent: Boolean(opts.accent) });
        btn.createSpan({ cls: "at-jot-more-lbl", text: label });
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          dismiss(false);
          onClick?.();
        });
        return btn;
      };

      addItem(
        "edit",
        kb.audioOnly ? "Audiobook Details…" : kb.audioId ? "Ebook Details…" : "Book Details & Edit…",
        () => this.openBookDetailDialog(kb, ctx.allCategoryNames || [], ctx.remoteBooks || []),
        { attr: { "data-action": "open-book-inspector" } }
      );

      if (kb.audioId && !kb.audioOnly) {
        addItem("headphones", "Audiobook Details…", () => this.openBookDetailDialog(kb, [], [], { audio: true }));
      }
      const localBookPath = kb.audioOnly ? "" : String(kb.local_path || kb.local_epub_path || "").trim();
      const fileDet =
        localBookPath && typeof EPUB_CORE !== "undefined" && typeof EPUB_CORE.detectBookFileType === "function"
          ? EPUB_CORE.detectBookFileType(localBookPath)
          : { convertible: Boolean(localBookPath && /\.(epub|pdf|txt|html?|fb2|md)$/i.test(localBookPath)) };
      if (localBookPath && fileDet.convertible) {
        addItem(
          "download",
          "Convert to Markdown…",
          () => {
            openAtelierBookToMarkdownModal(this.app, this.plugin, {
              book: kb,
              sourcePath: localBookPath,
              booksDir: this.getNativeBooksPath(this._cachedData),
            });
          },
          { accent: true, attr: { "data-action": "convert-book-to-markdown" } }
        );
      }

      if (typeof ctx.openNote === "function") {
        addItem("note", kb.vault_note_path ? "Open Book Note" : "Create Book Note", () => ctx.openNote(), {
          attr: { "data-action": "open-book-note" },
        });
      }

      addItem("bookmark", "Reading Lists…", () => this.openBookShelfQuickPopover(anchorBtn, kb), {
        attr: { "data-action": "open-book-shelves" },
      });

      // Inline 1-click Accent Color swatches (mirrors Tasks' editorial swatch strip)
      const colSec = menu.createDiv({ cls: "at-book-menu-color-sec" });
      colSec.createDiv({ cls: "at-book-menu-color-lbl", text: "Card Color" });
      this._mountBookColorSwatches(
        colSec,
        kb.color || "",
        async (hex) => {
          kb.color = hex;
          this.plugin.playSound?.("morph");
          await this.saveBookDetailUpdate(kb, { color: hex });
          dismiss(false);
        },
        { compact: true, ariaLabel: `Card color for ${kb.title || "book"}` }
      );

      const rect = anchorBtn.getBoundingClientRect();
      const mw = 224;
      const mh = menu.offsetHeight || 226;
      const left = Math.max(10, Math.min(window.innerWidth - mw - 10, rect.right - mw));
      const top = rect.bottom + mh + 12 > window.innerHeight ? Math.max(10, rect.top - mh - 6) : rect.bottom + 6;
      menu.style.left = `${Math.round(left)}px`;
      menu.style.top = `${Math.round(top)}px`;
    }

    openBookShelfQuickPopover(anchorBtn, kb) {
      document.querySelectorAll(".at-book-shelf-popover").forEach((el) => el.remove());
      const pop = document.body.createDiv({ cls: "at-book-shelf-popover", attr: { role: "dialog", "aria-label": `Reading lists for ${kb.title}` } });
      _applyDialogThemeVars(pop, this.plugin?.settings?.accentPreset);

      const head = pop.createDiv({ cls: "at-bsp-head" });
      head.createSpan({ cls: "at-bsp-title", text: "Reading Lists" });
      const closeB = head.createEl("button", { cls: "at-bsp-close", attr: { type: "button", "aria-label": "Close" } });
      mountAtIcon(closeB, "close", { size: 12 });

      const listEl = pop.createDiv({ cls: "at-bsp-list" });
      const renderItems = () => {
        listEl.empty();
        const shelvesMap = this.getCustomShelvesMap();
        const names = Object.keys(shelvesMap).sort((a, b) => a.localeCompare(b));
        if (names.length === 0) {
          listEl.createDiv({ cls: "at-bsp-empty", text: "No custom lists yet." });
        } else {
          for (const sname of names) {
            const members = Array.isArray(shelvesMap[sname]) ? shelvesMap[sname] : [];
            const isIn = members.includes(kb.slug);
            const row = listEl.createEl("label", { cls: `at-bsp-row${isIn ? " is-checked" : ""}` });
            const cb = row.createEl("input", { type: "checkbox" });
            cb.checked = isIn;
            row.createSpan({ cls: "at-bsp-name", text: sname });
            row.createSpan({ cls: "at-taskfeed-count", text: String(members.length) });
            cb.addEventListener("change", async () => {
              this.plugin.settings.libraryCustomShelves = CORE.toggleCustomShelfMembership(
                this.getCustomShelvesMap(),
                sname,
                kb.slug,
                cb.checked
              );
              await this.plugin.saveSettings();
              renderItems();
              await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
            });
          }
        }
      };
      renderItems();

      const addRow = pop.createDiv({ cls: "at-bsp-add" });
      const inp = addRow.createEl("input", {
        cls: "at-bsp-inp",
        type: "text",
        placeholder: "New list name…",
        attr: { "aria-label": "New reading list name" },
      });
      const addB = addRow.createEl("button", { cls: "at-mini-btn active", text: "Add", attr: { type: "button" } });
      const commitNew = async () => {
        const name = inp.value.trim();
        if (!name) return;
        this.plugin.settings.libraryCustomShelves = CORE.toggleCustomShelfMembership(
          this.getCustomShelvesMap(),
          name,
          kb.slug,
          true
        );
        inp.value = "";
        await this.plugin.saveSettings();
        renderItems();
        new Notice(`Added "${kb.title}" to ${name}`);
        await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
      };
      addB.addEventListener("click", commitNew);
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitNew();
        } else if (e.key === "Escape") {
          cleanup();
        }
      });

      const rect = anchorBtn.getBoundingClientRect();
      const popW = 248;
      const left = Math.max(10, Math.min(window.innerWidth - popW - 10, rect.right - popW));
      const top = Math.min(window.innerHeight - 240, rect.bottom + 6);
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.max(10, Math.round(top))}px`;

      const onDocClick = (e) => {
        if (!pop.contains(e.target) && e.target !== anchorBtn && !anchorBtn.contains(e.target)) cleanup();
      };
      const onEsc = (e) => {
        if (e.key === "Escape") cleanup();
      };
      const cleanup = () => {
        document.removeEventListener("mousedown", onDocClick);
        document.removeEventListener("keydown", onEsc);
        if (pop.isConnected) pop.remove();
      };
      closeB.addEventListener("click", cleanup);
      setTimeout(() => {
        document.addEventListener("mousedown", onDocClick);
        document.addEventListener("keydown", onEsc);
      }, 0);
      this._registerCleanup?.(cleanup);
    }

    openCustomShelvesDialog() {
      document.querySelectorAll("dialog.at-custom-shelf-dialog").forEach((d) => _closeAndRemoveDialog(d));
      const dialog = document.createElement("dialog");
      dialog.className = "at-lib-dialog at-custom-shelf-dialog";
      dialog.setAttribute("aria-label", "Custom Reading Lists");
      _applyDialogThemeVars(dialog, this.plugin?.settings?.accentPreset);
      _attachDialogKeyAndBackdropGuards(dialog);

      const frame = dialog.createDiv({ cls: "at-lib-dlg-frame" });
      const head = frame.createDiv({ cls: "at-lib-dlg-head" });
      const titles = head.createDiv({ cls: "at-lib-dlg-titles" });
      titles.createDiv({ cls: "at-modal-eyebrow", text: "READING LISTS" });
      titles.createEl("h2", { cls: "at-lib-dlg-title", text: "Custom shelves" });
      const closeX = head.createEl("button", { cls: "at-lib-dlg-close", attr: { type: "button", "aria-label": "Close dialog" } });
      mountAtIcon(closeX, "close", { size: 14 });
      closeX.addEventListener("click", () => _closeAndRemoveDialog(dialog));

      const body = frame.createDiv({ cls: "at-lib-dlg-body" });
      const listWrap = body.createDiv({ cls: "at-custom-shelves-list" });

      const renderRows = () => {
        listWrap.empty();
        const shelvesMap = this.getCustomShelvesMap();
        const entries = Object.entries(shelvesMap).sort((a, b) => a[0].localeCompare(b[0]));
        if (entries.length === 0) {
          listWrap.createDiv({ cls: "at-panel-meta", text: "No custom reading lists yet." });
          return;
        }
        for (const [name, slugs] of entries) {
          const count = Array.isArray(slugs) ? slugs.length : 0;
          const row = listWrap.createDiv({ cls: "at-custom-shelf-row" });
          const inp = row.createEl("input", { cls: "at-lib-dlg-inp", type: "text", attr: { "aria-label": `Rename ${name}` } });
          inp.value = name;
          row.createSpan({ cls: "at-taskfeed-count", text: String(count) });
          const renB = row.createEl("button", { cls: "at-mini-btn", text: "Rename", attr: { type: "button" } });
          const doRename = async () => {
            const nextName = inp.value.trim();
            if (!nextName || nextName === name) return;
            const map = Object.assign({}, this.getCustomShelvesMap());
            const merged = Array.from(new Set([...(Array.isArray(map[nextName]) ? map[nextName] : []), ...(Array.isArray(map[name]) ? map[name] : [])]));
            delete map[name];
            map[nextName] = merged;
            this.plugin.settings.libraryCustomShelves = map;
            if (this.libFilter === "custom-shelf" && this.libCustomShelf === name) this.libCustomShelf = nextName;
            await this.plugin.saveSettings();
            await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
            new Notice(`Renamed list: ${name} → ${nextName}`);
            renderRows();
          };
          renB.addEventListener("click", doRename);
          inp.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              doRename();
            }
          });
          const delB = row.createEl("button", {
            cls: "at-mini-btn ghost at-ico-btn",
            attr: { type: "button", title: `Delete ${name}`, "aria-label": `Delete ${name}` },
          });
          mountAtIcon(delB, "trash", { size: 12.5 });
          delB.addEventListener("click", async () => {
            const map = Object.assign({}, this.getCustomShelvesMap());
            delete map[name];
            this.plugin.settings.libraryCustomShelves = map;
            if (this.libFilter === "custom-shelf" && this.libCustomShelf === name) {
              this.libFilter = "kavita";
              this.libCustomShelf = "";
            }
            await this.plugin.saveSettings();
            await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
            new Notice(`Deleted list: ${name}`);
            renderRows();
          });
        }
      };
      renderRows();

      const addRow = body.createDiv({ cls: "at-custom-shelf-add-row" });
      const newInp = addRow.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "text",
        placeholder: "New reading list (e.g., Summer 2026)",
        attr: { "aria-label": "New reading list name" },
      });
      const addB = addRow.createEl("button", { cls: "at-action-btn accent", text: "+ Create List", attr: { type: "button" } });
      const createList = async () => {
        const val = newInp.value.trim();
        if (!val) {
          newInp.focus();
          return;
        }
        const map = Object.assign({}, this.getCustomShelvesMap());
        if (!Array.isArray(map[val])) map[val] = [];
        this.plugin.settings.libraryCustomShelves = map;
        newInp.value = "";
        this._libShelvesOpen = true;
        await this.plugin.saveSettings();
        await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
        new Notice(`Created reading list: ${val}`);
        renderRows();
      };
      addB.addEventListener("click", createList);
      newInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          createList();
        }
      });

      const foot = frame.createDiv({ cls: "at-lib-dlg-foot" });
      const doneB = foot.createEl("button", { cls: "mod-cta", text: "Done", attr: { type: "button" } });
      doneB.addEventListener("click", () => _closeAndRemoveDialog(dialog));

      _showModalDialog(dialog);
      setTimeout(() => newInp.focus(), 30);
    }

    openMagicShelfDialog(existingShelf = null, allBooks = [], allCategoryNames = [], evalCtx = {}) {
      document.querySelectorAll("dialog.at-magic-shelf-dialog").forEach((d) => _closeAndRemoveDialog(d));
      const isEdit = Boolean(existingShelf && existingShelf.id);
      const draft = {
        id: existingShelf?.id || `magic-${Date.now().toString(36)}`,
        name: existingShelf?.name || "",
        icon: existingShelf?.icon || "layers",
        match: existingShelf?.match === "any" ? "any" : "all",
        rules:
          Array.isArray(existingShelf?.rules) && existingShelf.rules.length > 0
            ? existingShelf.rules.map((r) => Object.assign({}, r))
            : [{ field: "ratingMin", value: 4 }],
      };

      const dialog = document.createElement("dialog");
      dialog.className = "at-lib-dialog at-magic-shelf-dialog";
      dialog.setAttribute("aria-label", isEdit ? `Edit Smart Shelf ${draft.name}` : "New Smart Shelf");
      _applyDialogThemeVars(dialog, this.plugin?.settings?.accentPreset);
      _attachDialogKeyAndBackdropGuards(dialog);

      const frame = dialog.createDiv({ cls: "at-lib-dlg-frame" });
      const head = frame.createDiv({ cls: "at-lib-dlg-head" });
      const titles = head.createDiv({ cls: "at-lib-dlg-titles" });
      titles.createDiv({ cls: "at-modal-eyebrow", text: "SMART SHELF" });
      titles.createEl("h2", { cls: "at-lib-dlg-title", text: isEdit ? "Edit Smart Shelf" : "New Smart Shelf" });
      const previewBadge = head.createSpan({ cls: "at-magic-preview-count" });
      const closeX = head.createEl("button", { cls: "at-lib-dlg-close", attr: { type: "button", "aria-label": "Close dialog" } });
      mountAtIcon(closeX, "close", { size: 14 });
      closeX.addEventListener("click", () => _closeAndRemoveDialog(dialog));

      const body = frame.createDiv({ cls: "at-lib-dlg-body" });

      const nameRow = body.createDiv({ cls: "at-lib-field" });
      nameRow.createEl("label", { text: "Shelf Name" });
      const nameInp = nameRow.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "text",
        placeholder: "e.g., Top Strategy Reads",
        attr: { "data-magic-field": "name" },
      });
      nameInp.value = draft.name;
      nameInp.addEventListener("input", () => {
        draft.name = nameInp.value;
      });

      const matchRow = body.createDiv({ cls: "at-magic-match-row" });
      matchRow.createSpan({ cls: "at-lib-field-lbl", text: "Rule Logic" });
      const matchSeg = matchRow.createDiv({ cls: "at-seg-group", attr: { role: "radiogroup", "aria-label": "Match mode" } });
      const matchBtns = [];
      for (const [mv, ml] of [
        ["all", "Match ALL"],
        ["any", "Match ANY"],
      ]) {
        const b = matchSeg.createEl("button", {
          cls: `at-seg-btn${draft.match === mv ? " active" : ""}`,
          text: ml,
          attr: { type: "button", role: "radio", "aria-checked": draft.match === mv ? "true" : "false", "data-match": mv },
        });
        b.addEventListener("click", () => {
          draft.match = mv;
          for (const [mval, mbtn] of matchBtns) {
            mbtn.toggleClass("active", mval === mv);
            mbtn.setAttribute("aria-checked", mval === mv ? "true" : "false");
          }
          updatePreview();
        });
        matchBtns.push([mv, b]);
      }

      const rulesList = body.createDiv({ cls: "at-magic-rules-list" });
      const updatePreview = () => {
        const count = (Array.isArray(allBooks) ? allBooks : []).filter((b) =>
          CORE.evaluateMagicShelf(b, draft, evalCtx)
        ).length;
        previewBadge.setText(`${count} ${count === 1 ? "book" : "books"}`);
      };

      const defaultValueForField = (fieldId) => {
        if (fieldId === "status") return "reading";
        if (fieldId === "format") return "EPUB";
        if (fieldId === "ratingMin") return 4;
        if (fieldId === "progressMin") return 1;
        if (fieldId === "progressMax") return 99;
        if (fieldId === "hasHighlights" || fieldId === "downloaded") return true;
        if (fieldId === "chaptersMax") return 25;
        if (fieldId === "category") return allCategoryNames[0] || "";
        return "";
      };

      const renderRules = () => {
        rulesList.empty();
        draft.rules.forEach((rule, idx) => {
          const row = rulesList.createDiv({ cls: "at-magic-rule-row" });
          const fieldSel = row.createEl("select", { cls: "at-lib-dlg-sel", attr: { "aria-label": `Rule ${idx + 1} field` } });
          for (const fdef of _MAGIC_RULE_FIELDS) {
            fieldSel.createEl("option", { value: fdef.id, text: fdef.label });
          }
          fieldSel.value = _MAGIC_RULE_FIELDS.some((f) => f.id === rule.field) ? rule.field : "status";

          const valHost = row.createDiv({ cls: "at-magic-rule-val" });
          const renderValControl = () => {
            valHost.empty();
            const fdef = _MAGIC_RULE_FIELDS.find((f) => f.id === rule.field) || _MAGIC_RULE_FIELDS[0];
            if (fdef.kind === "status") {
              const sel = valHost.createEl("select", { cls: "at-lib-dlg-sel", attr: { "aria-label": "Status value" } });
              for (const st of _BOOK_STATUS_OPTIONS) sel.createEl("option", { value: st.id, text: st.label });
              sel.value = CORE.normalizeBookStatus(rule.value);
              rule.value = sel.value;
              sel.addEventListener("change", () => {
                rule.value = sel.value;
                updatePreview();
              });
            } else if (fdef.kind === "format") {
              const sel = valHost.createEl("select", { cls: "at-lib-dlg-sel", attr: { "aria-label": "Format value" } });
              const fmtOpts = ["EPUB", "PDF", "TXT", "HTML", "FB2", "CBZ", "MD"];
              for (const fo of fmtOpts) sel.createEl("option", { value: fo, text: fo });
              const curVal = String(rule.value || "EPUB").toUpperCase();
              sel.value = fmtOpts.includes(curVal) ? curVal : "EPUB";
              rule.value = sel.value;
              sel.addEventListener("change", () => {
                rule.value = sel.value;
                updatePreview();
              });
            } else if (fdef.kind === "rating") {
              const sel = valHost.createEl("select", { cls: "at-lib-dlg-sel", attr: { "aria-label": "Minimum rating" } });
              for (let r = 1; r <= 5; r++) sel.createEl("option", { value: String(r), text: `${r}+ stars` });
              const num = Math.max(1, Math.min(5, Number(rule.value) || 4));
              sel.value = String(num);
              rule.value = num;
              sel.addEventListener("change", () => {
                rule.value = Number(sel.value);
                updatePreview();
              });
            } else if (fdef.kind === "bool") {
              const sel = valHost.createEl("select", { cls: "at-lib-dlg-sel", attr: { "aria-label": "Boolean value" } });
              sel.createEl("option", { value: "true", text: "Yes" });
              sel.createEl("option", { value: "false", text: "No" });
              const boolVal = rule.value !== false && String(rule.value) !== "false";
              sel.value = boolVal ? "true" : "false";
              rule.value = boolVal;
              sel.addEventListener("change", () => {
                rule.value = sel.value === "true";
                updatePreview();
              });
            } else if (fdef.kind === "number") {
              const inp = valHost.createEl("input", {
                cls: "at-lib-dlg-inp",
                type: "number",
                attr: { min: String(fdef.min ?? 0), max: String(fdef.max ?? 100), "aria-label": fdef.label },
              });
              inp.value = String(rule.value ?? 0);
              inp.addEventListener("input", () => {
                rule.value = Number(inp.value);
                updatePreview();
              });
            } else if (fdef.kind === "category" && allCategoryNames.length > 0) {
              const sel = valHost.createEl("select", { cls: "at-lib-dlg-sel", attr: { "aria-label": "Category value" } });
              for (const cn of allCategoryNames) sel.createEl("option", { value: cn, text: cn });
              if (rule.value && !allCategoryNames.includes(rule.value)) {
                sel.createEl("option", { value: String(rule.value), text: String(rule.value) });
              }
              sel.value = String(rule.value || allCategoryNames[0]);
              rule.value = sel.value;
              sel.addEventListener("change", () => {
                rule.value = sel.value;
                updatePreview();
              });
            } else {
              const inp = valHost.createEl("input", {
                cls: "at-lib-dlg-inp",
                type: "text",
                placeholder: fdef.placeholder || "Value…",
                attr: { "aria-label": fdef.label },
              });
              inp.value = String(rule.value ?? "");
              inp.addEventListener("input", () => {
                rule.value = inp.value;
                updatePreview();
              });
            }
          };
          renderValControl();

          fieldSel.addEventListener("change", () => {
            rule.field = fieldSel.value;
            rule.value = defaultValueForField(fieldSel.value);
            renderValControl();
            updatePreview();
          });

          const rmB = row.createEl("button", {
            cls: "at-mini-btn ghost at-ico-btn",
            attr: { type: "button", title: "Remove rule", "aria-label": `Remove rule ${idx + 1}` },
          });
          mountAtIcon(rmB, "close", { size: 12 });
          rmB.disabled = draft.rules.length <= 1;
          rmB.addEventListener("click", () => {
            if (draft.rules.length <= 1) return;
            draft.rules.splice(idx, 1);
            renderRules();
            updatePreview();
          });
        });
      };
      renderRules();
      updatePreview();

      const addRuleB = body.createEl("button", { cls: "at-action-btn", text: "+ Add Rule", attr: { type: "button" } });
      addRuleB.addEventListener("click", () => {
        draft.rules.push({ field: "tag", value: "" });
        renderRules();
        updatePreview();
      });

      const foot = frame.createDiv({ cls: "at-lib-dlg-foot split" });
      const footLeft = foot.createDiv({ cls: "at-top-actions" });
      if (isEdit) {
        const delB = footLeft.createEl("button", { cls: "at-sec-link at-link-danger", text: "Delete Shelf", attr: { type: "button" } });
        delB.addEventListener("click", async () => {
          const current = this.getActiveMagicShelves().map((x) => Object.assign({}, x));
          const next = current.filter((x) => x.id !== existingShelf.id);
          this.plugin.settings.libraryMagicShelves = next;
          if (this.libFilter === "magic" && this.libMagicId === existingShelf.id) {
            this.libFilter = "kavita";
            this.libMagicId = "";
          }
          await this.plugin.saveSettings();
          _closeAndRemoveDialog(dialog);
          await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
          new Notice(`Deleted Smart Shelf: ${existingShelf.name}`);
        });
      }
      const footRight = foot.createDiv({ cls: "at-top-actions" });
      const cancelB = footRight.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
      cancelB.addEventListener("click", () => _closeAndRemoveDialog(dialog));
      const saveB = footRight.createEl("button", { cls: "mod-cta", text: isEdit ? "Save Shelf" : "Create Magic Shelf", attr: { type: "button" } });
      saveB.addEventListener("click", async () => {
        const cleanName = String(nameInp.value || "").trim();
        if (!cleanName) {
          new Notice("Enter a Smart Shelf name.");
          nameInp.focus();
          return;
        }
        draft.name = cleanName;
        const cleanRules = draft.rules.filter((r) => r && r.field);
        if (cleanRules.length === 0) {
          new Notice("Add at least one rule.");
          return;
        }
        const shelfRecord = {
          id: draft.id,
          name: cleanName,
          icon: draft.icon || "layers",
          match: draft.match,
          rules: cleanRules,
        };
        const current = this.getActiveMagicShelves().map((x) => Object.assign({}, x));
        const existingIdx = current.findIndex((x) => x.id === shelfRecord.id);
        if (existingIdx >= 0) current[existingIdx] = shelfRecord;
        else current.push(shelfRecord);

        this.plugin.settings.libraryMagicShelves = current;
        this._libSmartOpen = true;
        this.libFilter = "magic";
        this.libMagicId = shelfRecord.id;
        this.libCategory = "all";
        this.libQuery = "";
        await this.plugin.saveSettings();
        _closeAndRemoveDialog(dialog);
        await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
        new Notice(isEdit ? `Updated Smart Shelf: ${cleanName}` : `Created Smart Shelf: ${cleanName}`);
      });

      _showModalDialog(dialog);
      setTimeout(() => nameInp.focus(), 30);
    }

    openLibraryDisplayPopover(anchorBtn, hiddenBooks = [], opts = {}) {
      const existing = document.querySelector(".at-lib-display-popover");
      if (existing && !opts.forceOpen) {
        this._libDisplayPopoverActive = false;
        if (typeof this._closeDisplayPopoverCleanup === "function") {
          try { this._closeDisplayPopoverCleanup(); } catch (_) {}
        } else {
          existing.remove();
          anchorBtn?.setAttribute?.("aria-expanded", "false");
        }
        return;
      }
      if (typeof this._closeDisplayPopoverCleanup === "function") {
        try { this._closeDisplayPopoverCleanup(); } catch (_) {}
      }
      document.querySelectorAll(".at-lib-display-popover").forEach((el) => el.remove());

      this._libDisplayPopoverActive = true;
      const s = this.plugin.settings;
      const pop = document.body.createDiv({
        cls: `at-lib-display-popover${opts.silent ? " no-anim" : ""}`,
        attr: { role: "dialog", "aria-label": "Library display options" },
      });
      _applyDialogThemeVars(pop, s?.accentPreset);
      anchorBtn?.setAttribute?.("aria-expanded", "true");

      const head = pop.createDiv({ cls: "at-bsp-head" });
      head.createSpan({ cls: "at-bsp-title", text: "Display" });
      const closeB = head.createEl("button", { cls: "at-bsp-close", attr: { type: "button", "aria-label": "Close display menu" } });
      mountAtIcon(closeB, "close", { size: 12 });
      if (opts.shelfNotePath) {
        this._dgMenuItem(pop, "arrow-right", "Bookshelf Note", () => {
          closeB.click();
          this.openPath(opts.shelfNotePath, true);
        });
      }

      const curLayout = s.booksLayout || "cards";
      const curDens = s.booksDensity || "cozy";
      const curShelfStyle = s.booksShelfStyle || "gallery";
      const curFmt = this.libFormat || "all";
      const curStatus = this.libStatus || "all";

      const refreshAndReanchor = async () => {
        this._libDisplayPopoverActive = true;
        await this.render({ preserveScroll: true });
      };

      // Row 1: Sort (Layout lives exclusively in the 3-icon switcher on the toolbar — zero duplication)
      const isContinueSortLocked = Boolean(
        opts.sortLocked ||
          this.libFilter === "reading" ||
          (this.libFilter === "magic" && this.libMagicShelfId === "magic-currently-reading")
      );
      if (this.libFilter !== "vault" && this.libFilter !== "series" && !isContinueSortLocked) {
        const sortRow = pop.createDiv({ cls: "at-ldp-section", attr: { "data-display-section": "sort" } });
        sortRow.createSpan({ cls: "at-ldp-label", text: "Sort" });
        const sortSel = sortRow.createEl("select", {
          cls: "at-lib-sort at-dg-select",
          attr: { "aria-label": "Sort books", "data-books-sort": s.booksSort || "recent" },
        });
        for (const [sv, sl] of [
          ["recent", "Last Read"],
          ["title", "Title"],
          ["author", "Author"],
          ["progress", "Progress"],
          ["notes", "Notes"],
          ["rating", "Rating"],
          ["series", "Series"],
        ]) {
          sortSel.createEl("option", { value: sv, text: sl });
        }
        sortSel.value = s.booksSort || "recent";
        sortSel.addEventListener("change", async () => {
          s.booksSort = sortSel.value || "recent";
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
          await refreshAndReanchor();
        });
      }

      // Row 2: Scale / Density (Compact | Cozy | Large) — context-aware hidden when List view is active
      if (curLayout !== "list") {
        const densRow = pop.createDiv({ cls: "at-ldp-section", attr: { "data-display-section": "density" } });
        densRow.createSpan({ cls: "at-ldp-label", text: curLayout === "grid" ? "Cover Size" : "Scale" });
        const densSeg = densRow.createDiv({ cls: "at-seg-group at-ldp-seg", attr: { role: "radiogroup", "aria-label": "Card scale" } });
        for (const item of [
          { id: "compact", label: "Compact" },
          { id: "cozy", label: "Cozy" },
          { id: "large", label: "Large" },
        ]) {
          const active = curDens === item.id;
          const b = densSeg.createEl("button", {
            cls: `at-seg-btn${active ? " active" : ""}`,
            text: item.label,
            attr: {
              type: "button",
              role: "radio",
              "aria-checked": active ? "true" : "false",
              "data-books-density": item.id,
              "data-density": item.id,
            },
          });
          b.addEventListener("click", async () => {
            if (s.booksDensity === item.id) return;
            s.booksDensity = item.id;
            this.plugin.playSound?.("morph");
            await this.plugin.saveSettings();
            await refreshAndReanchor();
          });
        }
      }

      // Row 2b: Shelf Style (Gallery | Shelf Ledge) — context-aware shown in Grid view only
      if (curLayout === "grid") {
        const shelfRow = pop.createDiv({ cls: "at-ldp-section", attr: { "data-display-section": "shelf-style" } });
        shelfRow.createSpan({ cls: "at-ldp-label", text: "Shelf Style" });
        const shelfSeg = shelfRow.createDiv({ cls: "at-seg-group at-ldp-seg", attr: { role: "radiogroup", "aria-label": "Grid shelf style" } });
        for (const item of [
          { id: "gallery", label: "Gallery" },
          { id: "ledge", label: "Bookshelf" },
        ]) {
          const active = curShelfStyle === item.id;
          const b = shelfSeg.createEl("button", {
            cls: `at-seg-btn${active ? " active" : ""}`,
            text: item.label,
            attr: {
              type: "button",
              role: "radio",
              "aria-checked": active ? "true" : "false",
              "data-books-shelf-style": item.id,
            },
          });
          b.addEventListener("click", async () => {
            if (s.booksShelfStyle === item.id) return;
            s.booksShelfStyle = item.id;
            this.plugin.playSound?.("morph");
            await this.plugin.saveSettings();
            await refreshAndReanchor();
          });
        }
      }

      // Row 2c: Card Hover & Color Accent Cue (mirrors Tasks' taskColorProjectCue)
      const curColorCue = this._getBooksColorCue();
      const cueRow = pop.createDiv({ cls: "at-ldp-section is-subtle", attr: { "data-display-section": "color-cue" } });
      cueRow.createSpan({ cls: "at-ldp-label", text: "Card Accent" });
      const cueSeg = cueRow.createDiv({
        cls: "at-seg-group at-ldp-seg is-subtle",
        attr: { role: "radiogroup", "aria-label": "Book card accent style" },
      });
      const cueBtns = [];
      for (const item of [
        { id: "hover", label: "Hover", title: "Calm at rest — book accent highlight on hover" },
        { id: "rail", label: "Rail", title: "Subtle 3px left accent rail at rest" },
        { id: "off", label: "Off", title: "Pure monochrome — no colored book highlights" },
      ]) {
        const active = curColorCue === item.id;
        const b = cueSeg.createEl("button", {
          cls: `at-seg-btn${active ? " active" : ""}`,
          text: item.label,
          attr: {
            type: "button",
            role: "radio",
            "aria-checked": active ? "true" : "false",
            "data-books-color-cue": item.id,
            title: item.title,
          },
        });
        b.addEventListener("click", async () => {
          if (this._getBooksColorCue() === item.id) return;
          s.booksColorCue = item.id;
          for (const [cid, btn] of cueBtns) {
            btn.toggleClass("active", cid === item.id);
            btn.setAttribute("aria-checked", cid === item.id ? "true" : "false");
          }
          const stageEl = this.contentEl?.querySelector?.(".at-books-stage");
          if (stageEl) stageEl.setAttribute("data-book-color-cue", item.id);
          anchorBtn?.setAttribute?.("data-books-color-cue", item.id);
          this.plugin.playSound?.("morph");
          await this.plugin.saveSettings();
        });
        cueBtns.push([item.id, b]);
      }

      // Row 3: Status filter (subtle secondary row, hidden on Reading Now & Vault Notes)
      if (this.libFilter !== "vault" && this.libFilter !== "reading" && this.libFilter !== "highlights") {
        const stRow = pop.createDiv({ cls: "at-ldp-section is-subtle", attr: { "data-display-section": "status" } });
        stRow.createSpan({ cls: "at-ldp-label", text: "Status" });
        const stSeg = stRow.createDiv({ cls: "at-seg-group at-ldp-seg is-subtle", attr: { role: "radiogroup", "aria-label": "Book status filter" } });
        for (const item of [
          { id: "all", label: "All" },
          { id: "unread", label: "Unread" },
          { id: "reading", label: "Reading" },
          { id: "finished", label: "Done" },
        ]) {
          const active = curStatus === item.id;
          const b = stSeg.createEl("button", {
            cls: `at-seg-btn${active ? " active" : ""}`,
            text: item.label,
            attr: {
              type: "button",
              role: "radio",
              "aria-checked": active ? "true" : "false",
              "data-books-status": item.id,
            },
          });
          b.addEventListener("click", async () => {
            if ((this.libStatus || "all") === item.id) return;
            this.libStatus = item.id;
            this.libLimit = 18;
            this.plugin.playSound?.("morph");
            await refreshAndReanchor();
          });
        }
      }

      // Row 4: Format (subtle secondary row inside popover only, hidden on Vault Notes)
      if (this.libFilter !== "vault") {
        const fmtRow = pop.createDiv({ cls: "at-ldp-section is-subtle", attr: { "data-display-section": "format" } });
        fmtRow.createSpan({ cls: "at-ldp-label", text: "Format" });
        const fmtSeg = fmtRow.createDiv({ cls: "at-seg-group at-ldp-seg is-subtle", attr: { role: "radiogroup", "aria-label": "Book format filter" } });
        const presentFmts = new Set(
          this.getMergedLibraryBooks(this._cachedData || {})
            .map((b) => String(b?.format || "").toUpperCase())
            .filter(Boolean)
        );
        const fmtItems = [
          { id: "all", label: "All" },
          { id: "ebook", label: "Ebooks" },
          { id: "audiobook", label: "Audiobooks" },
          { id: "epub", label: "EPUB" },
          { id: "pdf", label: "PDF" },
        ];
        for (const extraFmt of ["TXT", "HTML", "FB2", "CBZ", "MD"]) {
          if (presentFmts.has(extraFmt) || curFmt === extraFmt.toLowerCase()) {
            fmtItems.push({ id: extraFmt.toLowerCase(), label: extraFmt });
          }
        }
        for (const item of fmtItems) {
          const active = curFmt === item.id;
          const b = fmtSeg.createEl("button", {
            cls: `at-seg-btn${active ? " active" : ""}`,
            text: item.label,
            attr: {
              type: "button",
              role: "radio",
              "aria-checked": active ? "true" : "false",
              "data-books-format": item.id,
              "data-format": item.id,
            },
          });
          b.addEventListener("click", async () => {
            if ((this.libFormat || "all") === item.id) return;
            this.libFormat = item.id;
            this.libLimit = 18;
            this.plugin.playSound?.("morph");
            await refreshAndReanchor();
          });
        }
      }

      // Row 5: Hidden Books restore link (ONLY shown when hiddenCount > 0!)
      const hiddenList = Array.isArray(hiddenBooks) ? hiddenBooks : [];
      if (hiddenList.length > 0) {
        const hidRow = pop.createDiv({ cls: "at-ldp-hidden-row" });
        const hidBtn = hidRow.createEl("button", {
          cls: "at-lib-display-hidden-btn",
          attr: { type: "button", "data-action": "open-hidden-books" },
        });
        mountAtIcon(hidBtn, "restore", { size: 12.5, accent: true });
        hidBtn.createSpan({
          text: `Hidden Books (${hiddenList.length}) · Restore…`,
        });
        hidBtn.addEventListener("click", () => {
          dismiss();
          this.openHiddenBooksDialog(hiddenList);
        });
      }

      const rect = anchorBtn.getBoundingClientRect();
      const popW = 282;
      const estH = pop.offsetHeight || 290;
      const left = Math.max(10, Math.min(window.innerWidth - popW - 10, rect.right - popW));
      const top = Math.max(10, Math.min(window.innerHeight - estH - 12, rect.bottom + 6));
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;

      let disposed = false;
      const cleanup = () => {
        disposed = true;
        document.removeEventListener("mousedown", onDocClick);
        document.removeEventListener("keydown", onEsc);
        anchorBtn?.setAttribute?.("aria-expanded", "false");
        if (pop.isConnected) pop.remove();
        if (this._closeDisplayPopoverCleanup === cleanup) this._closeDisplayPopoverCleanup = null;
      };
      const dismiss = () => {
        this._libDisplayPopoverActive = false;
        cleanup();
      };
      const onDocClick = (e) => {
        if (!pop.contains(e.target) && e.target !== anchorBtn && !anchorBtn.contains(e.target)) dismiss();
      };
      const onEsc = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          dismiss();
        }
      };
      this._closeDisplayPopoverCleanup = cleanup;
      closeB.addEventListener("click", dismiss);
      setTimeout(() => {
        if (disposed) return;
        document.addEventListener("mousedown", onDocClick);
        document.addEventListener("keydown", onEsc);
      }, 0);
      this._registerCleanup?.(cleanup);
    }

    openHighlightsFilterExportPopover(anchorBtn, ctx = {}, opts = {}) {
      const existing = document.querySelector(".at-hl-filter-popover");
      if (existing && !opts.forceOpen) {
        this._hlPopoverActive = false;
        if (typeof this._closeHlPopoverCleanup === "function") {
          try { this._closeHlPopoverCleanup(); } catch (_) {}
        } else {
          existing.remove();
          anchorBtn?.setAttribute?.("aria-expanded", "false");
        }
        return;
      }
      if (typeof this._closeHlPopoverCleanup === "function") {
        try { this._closeHlPopoverCleanup(); } catch (_) {}
      }
      document.querySelectorAll(".at-hl-filter-popover").forEach((el) => el.remove());

      this._hlPopoverActive = true;
      const s = this.plugin.settings;
      const allHighlights = Array.isArray(ctx.allHighlights) ? ctx.allHighlights : [];
      const filteredHighlights = Array.isArray(ctx.filteredHighlights) ? ctx.filteredHighlights : allHighlights;
      const remoteBooks = Array.isArray(ctx.remoteBooks) ? ctx.remoteBooks : [];
      const curColor = this.libHlColor || "all";
      const curBook = this.libHlBook || "all";
      const curSort = this.libHlSort || "recent";
      const hasAnyFilter = curColor !== "all" || curBook !== "all" || Boolean((this.libQuery || "").trim());

      const pop = document.body.createDiv({
        cls: `at-lib-display-popover at-hl-filter-popover${opts.silent ? " no-anim" : ""}`,
        attr: { role: "dialog", "aria-label": "Filter and export highlights" },
      });
      _applyDialogThemeVars(pop, s?.accentPreset);
      anchorBtn?.setAttribute?.("aria-expanded", "true");

      const head = pop.createDiv({ cls: "at-bsp-head" });
      head.createSpan({ cls: "at-bsp-title", text: "Filter & Export" });
      const headRight = head.createDiv({ cls: "at-hl-pop-head-right" });
      if (hasAnyFilter) {
        const resetB = headRight.createEl("button", {
          cls: "at-sec-link at-hl-pop-reset",
          text: "Reset",
          attr: { type: "button", "data-action": "reset-hl-filters" },
        });
        resetB.addEventListener("click", async () => {
          this.libHlColor = "all";
          this.libHlBook = "all";
          this.libQuery = "";
          this._hlPopoverActive = true;
          await this.render({ preserveScroll: true });
        });
      }
      const closeB = headRight.createEl("button", {
        cls: "at-bsp-close",
        attr: { type: "button", "aria-label": "Close filter and export menu" },
      });
      mountAtIcon(closeB, "close", { size: 12 });

      const refreshAndReanchor = async () => {
        this._hlPopoverActive = true;
        await this.render({ preserveScroll: true });
      };

      // 1. Color Filter Swatches
      const colorCounts = new Map();
      for (const h of allHighlights) {
        const cid = _normalizeHlColor(h.color);
        colorCounts.set(cid, (colorCounts.get(cid) || 0) + 1);
      }
      const corePalette = ["amber", "gold", "sage", "blue", "rose", "violet", "underline"];
      const swatchIds = _HL_COLOR_DEFS.filter(
        (c) => colorCounts.has(c.id) || curColor === c.id || corePalette.includes(c.id)
      );

      const colSec = pop.createDiv({ cls: "at-ldp-section at-hl-pop-sec", attr: { "data-hl-pop-section": "color" } });
      colSec.createSpan({ cls: "at-ldp-label", text: "Highlight Color" });
      const swatchWrap = colSec.createDiv({ cls: "at-hl-swatch-grid", attr: { role: "radiogroup", "aria-label": "Filter by highlight color" } });

      const allSw = swatchWrap.createEl("button", {
        cls: `at-hl-swatch-pill${curColor === "all" ? " is-active" : ""}`,
        attr: { type: "button", role: "radio", "aria-checked": curColor === "all" ? "true" : "false", "data-hl-color": "all" },
      });
      allSw.createSpan({ cls: "at-hl-swatch-dot is-all", attr: { "aria-hidden": "true" } });
      allSw.createSpan({ text: "All" });
      allSw.addEventListener("click", async () => {
        if (curColor === "all") return;
        this.libHlColor = "all";
        this.libHlMode = "stream";
        this.plugin.playSound?.("morph");
        await refreshAndReanchor();
      });

      for (const cDef of swatchIds) {
        const cnt = colorCounts.get(cDef.id) || 0;
        const active = curColor === cDef.id;
        const sw = swatchWrap.createEl("button", {
          cls: `at-hl-swatch-pill hl-${cDef.id}${active ? " is-active" : ""}${cnt === 0 && !active ? " is-empty" : ""}`,
          attr: {
            type: "button",
            role: "radio",
            "aria-checked": active ? "true" : "false",
            "data-hl-color": cDef.id,
            title: cnt > 0 ? `${cDef.label} (${cnt})` : `${cDef.label} (none yet)`,
          },
        });
        sw.createSpan({ cls: `at-hl-swatch-dot hl-${cDef.id}`, attr: { "aria-hidden": "true" } });
        sw.createSpan({ text: cDef.label });
        if (cnt > 0) sw.createSpan({ cls: "at-hl-swatch-cnt", text: String(cnt) });
        sw.addEventListener("click", async () => {
          this.libHlColor = active ? "all" : cDef.id;
          this.libHlMode = "stream";
          this.plugin.playSound?.("morph");
          await refreshAndReanchor();
        });
      }

      // 2. Book Selector
      const bookCounts = new Map();
      for (const h of allHighlights) {
        const bTitle = String(h.bookTitle || "Untitled Book").trim();
        if (!bTitle) continue;
        bookCounts.set(bTitle, (bookCounts.get(bTitle) || 0) + 1);
      }
      const bookEntries = Array.from(bookCounts.entries()).sort((a, b) => a[0].localeCompare(b[0]));

      const bookSec = pop.createDiv({ cls: "at-ldp-section at-hl-pop-sec", attr: { "data-hl-pop-section": "book" } });
      bookSec.createSpan({ cls: "at-ldp-label", text: "Book" });
      const bookSel = bookSec.createEl("select", {
        cls: "at-hl-pop-select",
        attr: { "aria-label": "Filter highlights by book", "data-hl-book-select": "1" },
      });
      bookSel.createEl("option", { value: "all", text: `All Books (${allHighlights.length})` });
      for (const [bTitle, cnt] of bookEntries) {
        bookSel.createEl("option", { value: bTitle, text: `${bTitle} (${cnt})` });
      }
      if (curBook !== "all" && !bookCounts.has(curBook)) {
        bookSel.createEl("option", { value: curBook, text: curBook });
      }
      bookSel.value = curBook;
      bookSel.addEventListener("change", async () => {
        this.libHlBook = bookSel.value || "all";
        this.libHlMode = "stream";
        await refreshAndReanchor();
      });

      // 3. Sort Order
      const sortSec = pop.createDiv({ cls: "at-ldp-section at-hl-pop-sec is-subtle", attr: { "data-hl-pop-section": "sort" } });
      sortSec.createSpan({ cls: "at-ldp-label", text: "Sort" });
      const sortSeg = sortSec.createDiv({
        cls: "at-seg-group at-ldp-seg is-subtle",
        attr: { role: "radiogroup", "aria-label": "Sort highlights" },
      });
      for (const item of [
        { id: "recent", label: "Newest" },
        { id: "oldest", label: "Oldest" },
        { id: "book", label: "Book" },
        { id: "color", label: "Color" },
      ]) {
        const active = curSort === item.id;
        const b = sortSeg.createEl("button", {
          cls: `at-seg-btn${active ? " active" : ""}`,
          text: item.label,
          attr: {
            type: "button",
            role: "radio",
            "aria-checked": active ? "true" : "false",
            "data-hl-sort": item.id,
          },
        });
        b.addEventListener("click", async () => {
          if (curSort === item.id) return;
          this.libHlSort = item.id;
          this.libHlMode = "stream";
          this.plugin.playSound?.("morph");
          await refreshAndReanchor();
        });
      }

      // 4. Export & Capture Actions
      const expSec = pop.createDiv({ cls: "at-ldp-section at-hl-pop-sec at-hl-pop-actions", attr: { "data-hl-pop-section": "export" } });
      expSec.createSpan({ cls: "at-ldp-label", text: "Export & Capture" });
      const actList = expSec.createDiv({ cls: "at-hl-pop-act-list" });

      const saveMdBtn = actList.createEl("button", {
        cls: "at-hl-pop-act-btn",
        attr: { type: "button", "data-action": "export-hl-markdown" },
      });
      setAtButtonContent(
        saveMdBtn,
        "download",
        `Save to Markdown (${filteredHighlights.length})`,
        { size: 12.5, accent: true }
      );
      saveMdBtn.disabled = filteredHighlights.length === 0;
      saveMdBtn.addEventListener("click", async () => {
        if (filteredHighlights.length === 0) return;
        const md = _formatHighlightsExportMarkdown(filteredHighlights, {
          bookFilter: curBook,
          colorFilter: curColor,
        });
        const booksDir = this.getNativeBooksPath(this._cachedData);
        await this.app.vault.adapter.mkdir(booksDir).catch(() => {});
        const baseName =
          curBook !== "all"
            ? `${curBook.replace(/[\\/:*?"<>|#^\[\]]+/g, "").trim().slice(0, 52)} — Highlights`
            : "Highlights Export";
        let destPath = `${booksDir}/${baseName}.md`;
        let n = 2;
        while (
          this.app.vault.getAbstractFileByPath(destPath) ||
          (await this.app.vault.adapter.exists(destPath).catch(() => false))
        ) {
          destPath = `${booksDir}/${baseName} (${n++}).md`;
        }
        this.plugin.recordSelfWrite?.(destPath);
        await this.app.vault.adapter.write(destPath, md);
        dismiss();
        new Notice(`Saved ${filteredHighlights.length} highlights to ${destPath}`);
        await this.openPath(destPath, true).catch(() => {});
      });

      const copyMdBtn = actList.createEl("button", {
        cls: "at-hl-pop-act-btn",
        attr: { type: "button", "data-action": "copy-hl-markdown" },
      });
      setAtButtonContent(copyMdBtn, "copy", "Copy as Markdown", { size: 12.5 });
      copyMdBtn.disabled = filteredHighlights.length === 0;
      copyMdBtn.addEventListener("click", async () => {
        if (filteredHighlights.length === 0) return;
        const md = _formatHighlightsExportMarkdown(filteredHighlights, {
          bookFilter: curBook,
          colorFilter: curColor,
        });
        try {
          await navigator.clipboard?.writeText(md);
          new Notice(`Copied ${filteredHighlights.length} highlights as Markdown.`);
        } catch (_) {
          new Notice("Could not access clipboard.");
        }
        dismiss();
      });


      const rect = anchorBtn.getBoundingClientRect();
      const popW = 316;
      const estH = pop.offsetHeight || 360;
      const left = Math.max(10, Math.min(window.innerWidth - popW - 10, rect.right - popW));
      const top = Math.max(10, Math.min(window.innerHeight - estH - 12, rect.bottom + 6));
      pop.style.left = `${Math.round(left)}px`;
      pop.style.top = `${Math.round(top)}px`;

      let disposed = false;
      const cleanup = () => {
        disposed = true;
        document.removeEventListener("mousedown", onDocClick);
        document.removeEventListener("keydown", onEsc);
        anchorBtn?.setAttribute?.("aria-expanded", "false");
        if (pop.isConnected) pop.remove();
        if (this._closeHlPopoverCleanup === cleanup) this._closeHlPopoverCleanup = null;
      };
      const dismiss = () => {
        this._hlPopoverActive = false;
        cleanup();
      };
      const onDocClick = (e) => {
        if (!pop.contains(e.target) && e.target !== anchorBtn && !anchorBtn.contains(e.target)) dismiss();
      };
      const onEsc = (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          dismiss();
        }
      };
      this._closeHlPopoverCleanup = cleanup;
      closeB.addEventListener("click", dismiss);
      setTimeout(() => {
        if (disposed) return;
        document.addEventListener("mousedown", onDocClick);
        document.addEventListener("keydown", onEsc);
      }, 0);
      this._registerCleanup?.(cleanup);
    }

    openHiddenBooksDialog(hiddenBooks = []) {
      document.querySelectorAll("dialog.at-hidden-books-dialog").forEach((d) => _closeAndRemoveDialog(d));
      let list = Array.isArray(hiddenBooks) ? hiddenBooks.slice() : this.getHiddenLibraryBooks();

      const dialog = document.createElement("dialog");
      dialog.className = "at-lib-dialog at-hidden-books-dialog";
      dialog.setAttribute("aria-label", "Hidden Books");
      _applyDialogThemeVars(dialog, this.plugin?.settings?.accentPreset);
      _attachDialogKeyAndBackdropGuards(dialog);

      const frame = dialog.createDiv({ cls: "at-lib-dlg-frame" });
      const head = frame.createDiv({ cls: "at-lib-dlg-head" });
      const titles = head.createDiv({ cls: "at-lib-dlg-titles" });
      titles.createDiv({ cls: "at-modal-eyebrow", text: "HIDDEN FROM LIBRARY" });
      titles.createEl("h2", { cls: "at-lib-dlg-title", text: `Hidden Books (${list.length})` });
      const closeX = head.createEl("button", { cls: "at-lib-dlg-close", attr: { type: "button", "aria-label": "Close dialog" } });
      mountAtIcon(closeX, "close", { size: 14 });
      closeX.addEventListener("click", () => _closeAndRemoveDialog(dialog));

      const body = frame.createDiv({ cls: "at-lib-dlg-body" });
      const listWrap = body.createDiv({ cls: "at-hidden-books-list" });

      const renderHiddenRows = () => {
        listWrap.empty();
        if (list.length === 0) {
          listWrap.createDiv({ cls: "at-panel-meta", text: "All books are visible in your library." });
          return;
        }
        for (const bk of list) {
          const row = listWrap.createDiv({ cls: "at-hidden-book-row" });
          const meta = row.createDiv({ cls: "at-hidden-book-meta" });
          meta.createDiv({ cls: "at-hidden-book-title", text: bk.title || bk.slug });
          meta.createDiv({ cls: "at-panel-meta", text: [bk.author, bk.category].filter(Boolean).join(" · ") || bk.format || "Book" });
          const restB = row.createEl("button", {
            cls: "at-mini-btn active",
            text: "Restore",
            attr: { type: "button", "data-action": "restore-hidden-book", "data-book-slug": bk.slug },
          });
          restB.addEventListener("click", async () => {
            await this.restoreHiddenLibraryBooks([bk.slug]);
            list = list.filter((x) => x.slug !== bk.slug);
            renderHiddenRows();
            if (list.length === 0) _closeAndRemoveDialog(dialog);
          });
        }
      };
      renderHiddenRows();

      const foot = frame.createDiv({ cls: "at-lib-dlg-foot split" });
      const restoreAllB = foot.createEl("button", {
        cls: "at-action-btn",
        text: "Restore All",
        attr: { type: "button", "data-action": "restore-all-hidden" },
      });
      restoreAllB.disabled = list.length === 0;
      restoreAllB.addEventListener("click", async () => {
        const slugs = list.map((b) => b.slug);
        await this.restoreHiddenLibraryBooks(slugs);
        _closeAndRemoveDialog(dialog);
      });
      const doneB = foot.createEl("button", { cls: "mod-cta", text: "Done", attr: { type: "button" } });
      doneB.addEventListener("click", () => _closeAndRemoveDialog(dialog));

      _showModalDialog(dialog);
    }

    openBookUploadModal() {
      this.openAddBookDrawer("search");
    }

    openAddBookDrawer(initialTab = "search", opts = {}) {
      document.querySelectorAll("dialog.at-add-book-drawer").forEach((d) => _closeAndRemoveDialog(d));
      const allCategories = this.getLibraryCategoryNames();
      const allMdNotes = this.getAllVaultMarkdownNotes();
      const allLibBooks = this.getMergedLibraryBooks(this._cachedData || {});
      let activeTab = ["audio", "import"].includes(initialTab) ? initialTab : "search";
      let createNoteChecked = true;
      let chosenShelf = "__auto__";
      let chosenStatus = "unread";
      let selectedImportFiles = [];
      let selectedImportTarget = null;
      let importShelf = "__auto__";

      const dialog = document.createElement("dialog");
      dialog.className = "at-lib-dialog at-add-book-drawer";
      dialog.setAttribute("aria-label", "Add Book");
      _applyDialogThemeVars(dialog, this.plugin?.settings?.accentPreset);
      _attachDialogKeyAndBackdropGuards(dialog);

      const frame = dialog.createDiv({ cls: "at-lib-dlg-frame" });
      const head = frame.createDiv({ cls: "at-lib-dlg-head" });
      const titles = head.createDiv({ cls: "at-lib-dlg-titles" });
      titles.createDiv({ cls: "at-modal-eyebrow", text: "ADD TO LIBRARY" });
      titles.createEl("h2", { cls: "at-lib-dlg-title", text: "Add Book" });
      const closeX = head.createEl("button", { cls: "at-lib-dlg-close", attr: { type: "button", "aria-label": "Close add book drawer" } });
      mountAtIcon(closeX, "close", { size: 14 });
      closeX.addEventListener("click", () => _closeAndRemoveDialog(dialog));

      // Keep each mode mounted while switching between tabs.
      const tabBarWrap = frame.createDiv({ cls: "at-add-book-tabbar" });
      const tabSeg = tabBarWrap.createDiv({ cls: "at-seg-group at-add-book-tabs", attr: { role: "tablist", "aria-label": "Add book mode" } });
      const searchTabBtn = tabSeg.createEl("button", {
        cls: `at-seg-btn${activeTab === "search" ? " active" : ""}`,
        attr: { type: "button", role: "tab", "data-add-tab": "search", "aria-selected": activeTab === "search" ? "true" : "false" },
      });
      mountAtIcon(searchTabBtn, "search", { size: 12.5, accent: activeTab === "search" });
      searchTabBtn.createSpan({ text: "Search" });

      const importTabBtn = tabSeg.createEl("button", {
        cls: `at-seg-btn${activeTab === "import" ? " active" : ""}`,
        attr: { type: "button", role: "tab", "data-add-tab": "import", "aria-selected": activeTab === "import" ? "true" : "false" },
      });
      mountAtIcon(importTabBtn, "arrow-up", { size: 12.5, accent: activeTab === "import" });
      importTabBtn.createSpan({ text: "Import" });
      importTabBtn.title = "Import EPUB, PDF and other book files";
      const audioTabBtn = tabSeg.createEl("button", {
        cls: "at-seg-btn",
        attr: { type: "button", role: "tab", "data-add-tab": "audio" },
      });
      mountAtIcon(audioTabBtn, "headphones", { size: 12.5 });
      audioTabBtn.createSpan({ text: "Audiobook" });

      const body = frame.createDiv({ cls: "at-lib-dlg-body" });

      // ===== TAB 1: SEARCH BOOKS (OPEN LIBRARY + GOOGLE BOOKS + OFFLINE MANUAL FALLBACK) =====
      const searchPane = body.createDiv({ cls: "at-add-book-pane", attr: { "data-add-pane": "search" } });

      const searchBar = searchPane.createDiv({ cls: "at-add-search-row" });
      const searchInp = searchBar.createEl("input", {
        cls: "at-lib-dlg-inp at-add-book-search-inp",
        type: "text",
        placeholder: "Search title, author, or ISBN…",
        attr: { "aria-label": "Search books by title, author, or ISBN" },
      });
      if (opts.initialQuery) searchInp.value = String(opts.initialQuery);
      const searchBtn = searchBar.createEl("button", {
        cls: "at-action-btn accent at-add-book-search-btn",
        text: "Search",
        attr: { type: "button", "data-action": "search-books-online" },
      });

      // Compact add-options bar (Create Markdown Book Note checked by default, Shelf picker, Status Unread/Reading)
      const optBox = searchPane.createDiv({ cls: "at-add-opts-card" });
      const noteToggleRow = optBox.createEl("label", { cls: "at-add-check-row" });
      const createNoteCb = noteToggleRow.createEl("input", {
        type: "checkbox",
        attr: { "data-add-opt": "createNote" },
      });
      createNoteCb.checked = true;
      createNoteCb.addEventListener("change", () => {
        createNoteChecked = createNoteCb.checked;
      });
      noteToggleRow.createSpan({ text: "Create Markdown Book Note" });

      const optGrid = optBox.createDiv({ cls: "at-add-opts-grid" });
      const shelfOptWrap = optGrid.createDiv({ cls: "at-lib-field" });
      shelfOptWrap.createEl("label", { text: "Shelf" });
      const shelfOptSel = shelfOptWrap.createEl("select", { cls: "at-lib-dlg-sel", attr: { "data-add-opt": "shelf" } });
      shelfOptSel.createEl("option", { value: "__auto__", text: "Auto-detect Shelf" });
      for (const c of allCategories) shelfOptSel.createEl("option", { value: c, text: c });
      shelfOptSel.addEventListener("change", () => {
        chosenShelf = shelfOptSel.value;
      });

      const statusOptWrap = optGrid.createDiv({ cls: "at-lib-field" });
      statusOptWrap.createEl("label", { text: "Status" });
      const statusSeg = statusOptWrap.createDiv({ cls: "at-seg-group", attr: { role: "radiogroup", "aria-label": "Initial book status" } });
      const statusOptBtns = [];
      for (const [sv, sl] of [
        ["unread", "Unread"],
        ["reading", "Reading"],
      ]) {
        const sb = statusSeg.createEl("button", {
          cls: `at-seg-btn${chosenStatus === sv ? " active" : ""}`,
          text: sl,
          attr: { type: "button", role: "radio", "data-add-status": sv, "aria-checked": chosenStatus === sv ? "true" : "false" },
        });
        sb.addEventListener("click", () => {
          chosenStatus = sv;
          for (const [id, btn] of statusOptBtns) {
            btn.toggleClass("active", id === sv);
            btn.setAttribute("aria-checked", id === sv ? "true" : "false");
          }
        });
        statusOptBtns.push([sv, sb]);
      }

      const searchStatus = searchPane.createDiv({ cls: "at-enrich-status", attr: { role: "status", "aria-live": "polite" } });
      searchStatus.style.display = "none";
      const showSearchStatus = (msg, tone = "info") => {
        searchStatus.style.display = msg ? "" : "none";
        searchStatus.className = `at-enrich-status is-${tone}`;
        searchStatus.setText(msg || "");
      };

      const resultsWrap = searchPane.createDiv({ cls: "at-add-book-results" });
      resultsWrap.createDiv({
        cls: "at-add-book-placeholder",
        text: "Search Open Library & Apple Books (free, no API key needed) to add a book with cover art, synopsis, and an optional Markdown Book Note.",
      });

      // Manual Quick Entry fallback (auto-expands offline or on click)
      const manualDetails = searchPane.createEl("details", { cls: "at-book-advanced-details at-add-manual-details" });
      const manualSum = manualDetails.createEl("summary", { cls: "at-book-advanced-sum" });
      const manualSumLeft = manualSum.createDiv({ cls: "at-book-advanced-sum-left" });
      mountAtIcon(manualSumLeft, "chevron-right", { size: 12, cls: "at-book-adv-caret" });
      manualSumLeft.createSpan({ text: "Manual Quick Entry (Offline / Custom Book)" });
      const manualBody = manualDetails.createDiv({ cls: "at-book-advanced-body" });
      const manualGrid = manualBody.createDiv({ cls: "at-book-meta-grid" });

      const mTitleF = manualGrid.createDiv({ cls: "at-lib-field span-2" });
      mTitleF.createEl("label", { text: "Title" });
      const mTitleInp = mTitleF.createEl("input", { cls: "at-lib-dlg-inp", type: "text", placeholder: "e.g., The Art of Seeing", attr: { "data-manual-field": "title" } });

      const mAuthorF = manualGrid.createDiv({ cls: "at-lib-field" });
      mAuthorF.createEl("label", { text: "Author" });
      const mAuthorInp = mAuthorF.createEl("input", { cls: "at-lib-dlg-inp", type: "text", placeholder: "Author name", attr: { "data-manual-field": "author" } });

      const mYearF = manualGrid.createDiv({ cls: "at-lib-field" });
      mYearF.createEl("label", { text: "Year" });
      const mYearInp = mYearF.createEl("input", { cls: "at-lib-dlg-inp", type: "number", placeholder: "2024", attr: { "data-manual-field": "year" } });

      const mDescF = manualGrid.createDiv({ cls: "at-lib-field span-2" });
      mDescF.createEl("label", { text: "Description" });
      const mDescTa = mDescF.createEl("textarea", { cls: "at-lib-dlg-ta", attr: { rows: "2", placeholder: "Optional synopsis…", "data-manual-field": "description" } });

      const manualSubmitB = manualBody.createEl("button", {
        cls: "at-action-btn accent",
        text: "+ Add Book",
        attr: { type: "button", "data-action": "add-manual-book" },
      });

      const finalizeAddedBook = (bookRecord) => {
        if (!bookRecord) return;
        _closeAndRemoveDialog(dialog);
        const freshCats = this.getLibraryCategoryNames();
        const freshBooks = this.getMergedLibraryBooks(this._cachedData || {});
        this.openBookDetailDialog(bookRecord, freshCats, freshBooks);
      };

      manualSubmitB.addEventListener("click", async () => {
        const t = mTitleInp.value.trim();
        if (!t) {
          mTitleInp.focus();
          new Notice("Enter a book title first.");
          return;
        }
        manualSubmitB.disabled = true;
        try {
          const added = await this.addOnlineOrManualBook(
            {
              title: t,
              author: mAuthorInp.value.trim(),
              year: Number(mYearInp.value) || null,
              description: mDescTa.value.trim(),
              source: "",
            },
            { createNote: createNoteChecked, shelf: chosenShelf, status: chosenStatus }
          );
          finalizeAddedBook(added);
        } finally {
          manualSubmitB.disabled = false;
        }
      });

      let searchSeq = 0;
      let addingResultInFlight = false;
      const sourceBadgeText = (src) => {
        if (src === "applebooks") return "Apple";
        if (src === "googlebooks") return "Google";
        if (src === "crossref") return "Crossref";
        if (src === "wikipedia") return "Wiki";
        return "OpenLib";
      };

      const renderOnlineResultCards = (items) => {
        if (addingResultInFlight) return;
        resultsWrap.empty();
        for (const item of items.slice(0, 12)) {
          const card = resultsWrap.createDiv({ cls: "at-add-book-result-card", attr: { "data-source": item.source || "openlibrary" } });
          const covBox = card.createDiv({ cls: "at-add-res-cover" });
          const renderSpineFallback = () => {
            covBox.empty();
            const sp = covBox.createDiv({ cls: "at-book-spine" });
            sp.createSpan({ text: (item.title || "Book").slice(0, 22) });
          };
          if (item.coverUrl) {
            const img = covBox.createEl("img", {
              cls: "at-add-res-img",
              attr: { src: item.coverUrl, alt: item.title, loading: "lazy" },
            });
            img.addEventListener("error", renderSpineFallback);
          } else {
            renderSpineFallback();
          }

          const info = card.createDiv({ cls: "at-add-res-info" });
          info.createDiv({ cls: "at-add-res-title", text: item.title });
          const metaBits = [];
          if (item.author) metaBits.push(item.author);
          if (item.year) metaBits.push(String(item.year));
          if (item.pageCount > 0) metaBits.push(`${item.pageCount}p`);
          info.createDiv({ cls: "at-add-res-meta", text: metaBits.join(" · ") || "Book" });
          if (item.description) {
            info.createDiv({ cls: "at-add-res-desc", text: item.description.slice(0, 160) });
          }

          const actCol = card.createDiv({ cls: "at-add-res-act" });
          const addResBtn = actCol.createEl("button", {
            cls: "at-mini-btn active",
            text: "+ Add",
            attr: { type: "button", "data-action": "add-search-result" },
          });
          addResBtn.addEventListener("click", async () => {
            addingResultInFlight = true;
            addResBtn.disabled = true;
            addResBtn.setText("Adding…");
            try {
              const enrichedItem = Object.assign({}, item);
              const needsDesc = !enrichedItem.description || enrichedItem.description.length < 60;
              const isOfflineNow =
                (typeof window !== "undefined" && window.__harness?.offline) ||
                (typeof navigator !== "undefined" && navigator.onLine === false);
              if (needsDesc && !isOfflineNow && typeof this.plugin?.fetchBookMetadataFromApis === "function") {
                try {
                  const extra = await this.plugin.fetchBookMetadataFromApis({
                    title: enrichedItem.title,
                    author: enrichedItem.author,
                    isbn: enrichedItem.isbn,
                    workKey: enrichedItem.workKey || "",
                    timeoutMs: 4200,
                  });
                  if (extra?.metadata?.description && extra.metadata.description.length > (enrichedItem.description || "").length) {
                    enrichedItem.description = extra.metadata.description;
                  }
                } catch (_) {}
              }
              const added = await this.addOnlineOrManualBook(enrichedItem, {
                createNote: createNoteChecked,
                shelf: chosenShelf,
                status: chosenStatus,
              });
              finalizeAddedBook(added);
            } catch (err) {
              addingResultInFlight = false;
              addResBtn.disabled = false;
              addResBtn.setText("+ Add");
              new Notice(`Could not add book: ${err?.message || err}`);
            }
          });
          actCol.createSpan({
            cls: "at-add-res-src",
            text: sourceBadgeText(item.source),
          });
        }
      };

      const runOnlineSearch = async () => {
        const query = searchInp.value.trim();
        if (!query) {
          searchInp.focus();
          return;
        }
        const mySeq = ++searchSeq;
        addingResultInFlight = false;
        const isOffline =
          (typeof window !== "undefined" && window.__harness?.offline) ||
          (typeof navigator !== "undefined" && navigator.onLine === false);
        if (isOffline) {
          resultsWrap.empty();
          showSearchStatus("Offline — online book search unavailable. Use Manual Quick Entry below.", "warn");
          manualDetails.open = true;
          if (!mTitleInp.value.trim()) mTitleInp.value = query;
          return;
        }

        searchBtn.disabled = true;
        searchBtn.setText("Searching…");
        showSearchStatus("Searching Open Library & Apple Books…", "info");
        resultsWrap.empty();

        try {
          let searchOutcome = null;
          if (typeof this.plugin?.searchBooksOnline === "function") {
            searchOutcome = await this.plugin.searchBooksOnline(query, {
              onPartial: (partialItems) => {
                if (mySeq !== searchSeq || addingResultInFlight || !Array.isArray(partialItems) || partialItems.length === 0) {
                  return;
                }
                showSearchStatus("Showing results · checking remaining sources…", "info");
                renderOnlineResultCards(partialItems);
              },
            });
          } else {
            const fetchJson = async (url) => {
              const res = await fetch(url, { headers: { Accept: "application/json" } });
              if (!res.ok) throw new Error(`HTTP ${res.status}`);
              return JSON.parse(String(await res.text()).replace(/^\uFEFF/, "").trim() || "{}");
            };
            const olUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=10&fields=key,title,subtitle,author_name,first_publish_year,isbn,cover_i,first_sentence,subject,number_of_pages_median,publisher`;
            const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(query)}&media=ebook&limit=10`;
            const [olRes, itRes] = await Promise.allSettled([fetchJson(olUrl), fetchJson(itunesUrl)]);
            const olJson = olRes.status === "fulfilled" ? olRes.value : null;
            const itunesJson = itRes.status === "fulfilled" ? itRes.value : null;
            const parsedFallback =
              typeof CORE.parseBookApiSearchResults === "function"
                ? CORE.parseBookApiSearchResults(olJson, null, { itunesJson })
                : [];
            searchOutcome = {
              results: parsedFallback,
              anyReachable: Boolean(olJson || itunesJson),
              errors: {},
            };
          }

          if (mySeq !== searchSeq) return;

          const parsed = Array.isArray(searchOutcome?.results) ? searchOutcome.results : [];
          if (!searchOutcome?.anyReachable && parsed.length === 0) {
            const errEntries = Object.entries(searchOutcome?.errors || {})
              .slice(0, 2)
              .map(([k, v]) => `${k}: ${v}`)
              .join(" · ");
            const detail = errEntries ? ` (${errEntries})` : "";
            showSearchStatus(`Could not reach free book APIs${detail} — use Manual Quick Entry below.`, "warn");
            manualDetails.open = true;
            if (!mTitleInp.value.trim()) mTitleInp.value = query;
            return;
          }

          if (parsed.length === 0) {
            showSearchStatus(`No matches found for "${query}". Try a shorter title, author, or ISBN — or add manually below.`, "warn");
            manualDetails.open = true;
            if (!mTitleInp.value.trim()) mTitleInp.value = query;
            return;
          }

          showSearchStatus("", "info");
          renderOnlineResultCards(parsed);
        } catch (err) {
          if (mySeq !== searchSeq) return;
          showSearchStatus(`Book search failed (${err?.message || "network error"}) — use Manual Quick Entry below.`, "warn");
          manualDetails.open = true;
          if (!mTitleInp.value.trim()) mTitleInp.value = query;
        } finally {
          if (mySeq === searchSeq) {
            searchBtn.disabled = false;
            searchBtn.setText("Search");
          }
        }
      };

      searchBtn.addEventListener("click", runOnlineSearch);
      searchInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          runOnlineSearch();
        }
      });

      // ===== TAB 2: IMPORT MULTI-FORMAT BOOKS + SEARCHABLE BOOK / NOTE COMBOBOX =====
      const importPane = body.createDiv({ cls: "at-add-book-pane", attr: { "data-add-pane": "import" } });

      let uploadZoneRef = null;
      const fileListEl = importPane.createDiv({ cls: "at-add-import-files" });
      let impShelfField = null;
      let linkTargetSection = null;
      let linkTargetNotePreview = null;
      let targetCombobox = null;
      let importSubmitBtn = null;

      const acceptFiles = (flist) => {
        const arr = Array.from(flist || []).filter(Boolean);
        const valid = [];
        const propNotices = [];
        for (const f of arr) {
          const det = _detectLibBookFormat(f.name || "");
          if (det.supported) valid.push(f);
          else if (det.proprietary && det.message) propNotices.push(det.message);
        }
        if (propNotices.length > 0) new Notice(propNotices[0], 7500);
        if (valid.length === 0) {
          if (propNotices.length === 0) {
            new Notice("Choose .epub, .pdf, .txt, .html, .fb2, .cbz, or .md files.");
          }
          return;
        }
        selectedImportFiles = [...selectedImportFiles, ...valid];
        renderImportFiles();
      };

      uploadZoneRef = this._mountGuidedBookUploadZone(importPane, {
        multiple: true,
        title: "Drop EPUB, PDF, TXT, HTML, FB2, CBZ, or MD files",
        buttonText: "Choose Book File…",
        onFiles: (picked) => acceptFiles(picked),
      });
      importPane.appendChild(fileListEl);

      // Searchable / filterable Book & Vault Note Combobox (replaces sprawling long list!)
      linkTargetSection = importPane.createDiv({ cls: "at-lib-field at-add-link-note-box" });
      linkTargetSection.createEl("label", { text: "Attach to Existing Book or Vault Note (Optional)" });

      const renderSelectedTargetPreview = () => {
        if (!linkTargetNotePreview) return;
        linkTargetNotePreview.empty();
        const noteP = selectedImportTarget?.notePath || "";
        if (noteP) {
          linkTargetNotePreview.style.display = "";
          this._mountLinkedNotePreviewCard(linkTargetNotePreview, noteP, {
            compact: true,
            title: selectedImportTarget.title,
            onBeforeOpen: () => _closeAndRemoveDialog(dialog),
          });
        } else {
          linkTargetNotePreview.style.display = "none";
        }
      };

      targetCombobox = this._mountSearchableCombobox(linkTargetSection, {
        id: "import-target",
        dialogEl: dialog,
        placeholder: "Search existing books or notes… (leave empty for new book)",
        ariaLabel: "Attach uploaded file to an existing book or vault note",
        showBestMatchPill: true,
        getItems: (q) => {
          const probeFile = selectedImportFiles[0];
          const probeMeta = probeFile ? CORE.parseBookFilenameMeta(probeFile.name) : null;
          if (typeof CORE.rankBooksForFileLink === "function") {
            return CORE.rankBooksForFileLink(probeMeta, allLibBooks, allMdNotes, q, 8);
          }
          return [];
        },
        onSelect: (item) => {
          selectedImportTarget = item;
          renderSelectedTargetPreview();
          syncImportCta();
        },
        onClear: () => {
          selectedImportTarget = null;
          renderSelectedTargetPreview();
          syncImportCta();
        },
        emptyText: (q) => (q ? `No books or notes matching "${q}".` : "Type to search your library or vault notes…"),
      });
      linkTargetNotePreview = linkTargetSection.createDiv({ cls: "at-add-target-note-preview" });
      linkTargetNotePreview.style.display = "none";

      // Optional Shelf override for new book import
      impShelfField = importPane.createDiv({ cls: "at-lib-field" });
      impShelfField.createEl("label", { text: "Shelf" });
      const impShelfSel = impShelfField.createEl("select", { cls: "at-lib-dlg-sel", attr: { "data-import-opt": "shelf" } });
      impShelfSel.createEl("option", { value: "__auto__", text: "Auto-detect Shelf" });
      for (const c of allCategories) impShelfSel.createEl("option", { value: c, text: c });
      impShelfSel.addEventListener("change", () => {
        importShelf = impShelfSel.value;
      });

      importSubmitBtn = importPane.createEl("button", {
        cls: "mod-cta at-add-import-commit",
        text: "Import Copy to Library",
        attr: { type: "button", "data-action": "commit-import-books" },
      });
      importSubmitBtn.disabled = true;

      const syncImportCta = () => {
        const count = selectedImportFiles.length;
        const attachingToBook = count === 1 && selectedImportTarget?.kind === "book" && selectedImportTarget.book;
        if (impShelfField) impShelfField.style.display = attachingToBook ? "none" : "";
        importSubmitBtn.disabled = count === 0;
        if (attachingToBook) {
          const shortT = String(selectedImportTarget.title || "Book").slice(0, 26);
          importSubmitBtn.setText(`Attach Copy to “${shortT}”`);
        } else if (count > 1) {
          importSubmitBtn.setText(`Import ${count} Books`);
        } else {
          importSubmitBtn.setText("Import Copy to Library");
        }
      };

      const renderImportFiles = () => {
        fileListEl.empty();
        if (selectedImportFiles.length === 0) {
          fileListEl.style.display = "none";
        } else {
          fileListEl.style.display = "flex";
          selectedImportFiles.forEach((f, idx) => {
            const meta = CORE.parseBookFilenameMeta(f.name);
            const ext = _detectLibBookFormat(f.name).badge || "BOOK";
            const row = fileListEl.createDiv({ cls: "at-add-import-file-row" });
            row.createSpan({ cls: "at-link-fmt-badge", text: ext });
            const fMeta = row.createDiv({ cls: "at-add-import-file-meta" });
            fMeta.createDiv({ cls: "at-add-import-file-title", text: meta.title || f.name });
            fMeta.createDiv({
              cls: "at-panel-meta",
              text: [meta.author, `${(f.size / (1024 * 1024)).toFixed(1)} MB`].filter(Boolean).join(" · "),
            });
            const rm = row.createEl("button", { cls: "at-mini-btn ghost at-ico-btn", attr: { type: "button", "aria-label": `Remove ${f.name}` } });
            mountAtIcon(rm, "close", { size: 12 });
            rm.addEventListener("click", () => {
              selectedImportFiles.splice(idx, 1);
              renderImportFiles();
            });
          });
        }
        linkTargetSection.style.display = selectedImportFiles.length > 1 ? "none" : "";
        if (selectedImportFiles.length > 1 && selectedImportTarget) {
          selectedImportTarget = null;
          targetCombobox.setSelected(null);
          renderSelectedTargetPreview();
        }
        targetCombobox.refresh();
        syncImportCta();
      };

      importSubmitBtn.addEventListener("click", async () => {
        if (selectedImportFiles.length === 0) return;
        const deleteOriginal = Boolean(uploadZoneRef?.getDeleteOriginal?.());
        importSubmitBtn.disabled = true;
        importSubmitBtn.setText("Copying to vault…");
        try {
          if (selectedImportFiles.length === 1 && selectedImportTarget?.kind === "book" && selectedImportTarget.book) {
            const targetBook = selectedImportTarget.book;
            const res = await this.attachLocalBookFileToBook(targetBook, selectedImportFiles[0], { deleteOriginal });
            if (res && res.path) {
              const delNote = res.deletedOriginal
                ? res.trashedOriginal
                  ? " · original moved to Trash"
                  : " · original removed"
                : deleteOriginal
                ? " · original kept safely"
                : "";
              new Notice(`Attached "${res.path.split("/").pop()}" to "${targetBook.title}"${delNote}`);
              _closeAndRemoveDialog(dialog);
            }
          } else {
            const imported = await this.ingestBookDropFiles(selectedImportFiles, {
              categoryOverride: importShelf !== "__auto__" ? importShelf : "",
              vaultNotePath: selectedImportTarget?.notePath || "",
              deleteOriginal,
            });
            if (imported && imported.length > 0) {
              _closeAndRemoveDialog(dialog);
            }
          }
        } finally {
          syncImportCta();
        }
      });

      renderImportFiles();

      const audioPane = body.createDiv({ cls: "at-add-book-pane al-add", attr: { "data-add-pane": "audio" } });
      const modes = [
        ["search", searchTabBtn, searchPane],
        ["import", importTabBtn, importPane],
        ["audio", audioTabBtn, audioPane],
      ];
      const syncTabs = () => {
        for (const [mode, tab, pane] of modes) {
          const active = activeTab === mode;
          tab.toggleClass("active", active);
          tab.setAttribute("aria-selected", String(active));
          tab.tabIndex = active ? 0 : -1;
          pane.style.display = active ? "" : "none";
          pane.setAttribute("role", "tabpanel");
          pane.setAttribute("aria-label", tab.textContent);
        }
        body.scrollTop = 0;
        if (activeTab === "audio" && !audioPane.childElementCount) {
          mountAtelierAudioImport(this, audioPane, () => _closeAndRemoveDialog(dialog));
        }
      };
      modes.forEach(([mode, tab], index) => {
        tab.onclick = () => { activeTab = mode; syncTabs(); };
        tab.onkeydown = e => {
          const target = { ArrowRight: (index + 1) % 3, ArrowLeft: (index + 2) % 3, Home: 0, End: 2 }[e.key];
          if (typeof target !== "number") return;
          e.preventDefault();
          modes[target][1].click();
          modes[target][1].focus();
        };
      });
      syncTabs();

      _showModalDialog(dialog);
      if (activeTab === "search") {
        setTimeout(() => { if (activeTab === "search") searchInp.focus(); }, 30);
        if (opts.initialQuery) runOnlineSearch();
      }
    }

    openLinkFileToNoteDialog(noteBook, allBooks = []) {
      if (!noteBook || !noteBook.path) return;
      document.querySelectorAll("dialog.at-link-file-dialog").forEach((d) => _closeAndRemoveDialog(d));
      const vaultBookFiles = this.getAllVaultBookFilePaths();

      const dialog = document.createElement("dialog");
      dialog.className = "at-lib-dialog at-link-file-dialog";
      dialog.setAttribute("aria-label", `Link EPUB or PDF to ${noteBook.title}`);
      _applyDialogThemeVars(dialog, this.plugin?.settings?.accentPreset);
      _attachDialogKeyAndBackdropGuards(dialog);

      const frame = dialog.createDiv({ cls: "at-lib-dlg-frame" });
      const head = frame.createDiv({ cls: "at-lib-dlg-head" });
      const titles = head.createDiv({ cls: "at-lib-dlg-titles" });
      titles.createDiv({ cls: "at-modal-eyebrow", text: "LINK BOOK FILE TO NOTE" });
      titles.createEl("h2", { cls: "at-lib-dlg-title", text: noteBook.title || noteBook.basename });
      const closeX = head.createEl("button", { cls: "at-lib-dlg-close", attr: { type: "button", "aria-label": "Close dialog" } });
      mountAtIcon(closeX, "close", { size: 14 });
      closeX.addEventListener("click", () => _closeAndRemoveDialog(dialog));

      const body = frame.createDiv({ cls: "at-lib-dlg-body" });

      // 1. Linked Vault Note Preview Card (shows note context + 1-click Open Note!)
      this._mountLinkedNotePreviewCard(body, noteBook.path, {
        title: noteBook.title || noteBook.basename,
        onBeforeOpen: () => _closeAndRemoveDialog(dialog),
      });

      // 2. Same Guided User-Prompted Upload Step (Dropzone + Vault Copy + Opt-in Delete Original)
      const uploadField = body.createDiv({ cls: "at-lib-field" });
      uploadField.createEl("label", { text: "Attach Copy from Computer" });
      this._mountGuidedBookUploadZone(uploadField, {
        compact: true,
        actionAttr: "attach-book-file",
        title: "Drop EPUB, PDF, TXT, HTML, FB2, CBZ, or MD",
        buttonText: "Choose Book File…",
        onFiles: async (picked, { deleteOriginal }) => {
          const f = picked && picked[0];
          if (!f) return;
          const imported = await this.ingestBookDropFiles([f], {
            vaultNotePath: noteBook.path,
            deleteOriginal: Boolean(deleteOriginal),
          });
          if (imported && imported[0]) _closeAndRemoveDialog(dialog);
        },
      });

      // 3. Searchable Combobox for Existing Files Already in Vault
      const existingField = body.createDiv({ cls: "at-lib-field" });
      existingField.createEl("label", { text: "Or Link Existing Vault File" });
      const fileCombo = this._mountSearchableCombobox(existingField, {
        id: "link-vault-file",
        dialogEl: dialog,
        placeholder: "Search vault book files (.epub, .pdf, .txt, .html, .fb2, .cbz)…",
        ariaLabel: "Search vault book files",
        showBestMatchPill: true,
        getItems: (qf) => this._getVaultFileLinkCandidates(noteBook, vaultBookFiles, qf, 8),
        onSelect: async (item) => {
          if (!item?.path) return;
          await this.linkFileToVaultNote(noteBook, item.path);
          _closeAndRemoveDialog(dialog);
        },
        emptyText: (q) => (q ? `No vault book files matching "${q}".` : "No local book files in vault yet — drop one above."),
      });

      const foot = frame.createDiv({ cls: "at-lib-dlg-foot" });
      const cancelB = foot.createEl("button", { cls: "at-action-btn", text: "Close", attr: { type: "button" } });
      cancelB.addEventListener("click", () => _closeAndRemoveDialog(dialog));

      _showModalDialog(dialog);
      setTimeout(() => fileCombo.focus(), 30);
    }

    openQuickAddQuoteDialog(booksList = [], preselectedBook = null) {
      document.querySelectorAll("dialog.at-add-quote-dialog").forEach((d) => _closeAndRemoveDialog(d));
      const books = Array.isArray(booksList) ? booksList.filter((b) => b && b.title) : [];
      let selectedBook = preselectedBook || books[0] || null;

      const dialog = document.createElement("dialog");
      dialog.className = "at-lib-dialog at-add-quote-dialog";
      dialog.setAttribute("aria-label", "Add Quote");
      _applyDialogThemeVars(dialog, this.plugin?.settings?.accentPreset);
      _attachDialogKeyAndBackdropGuards(dialog);

      const frame = dialog.createDiv({ cls: "at-lib-dlg-frame" });
      const head = frame.createDiv({ cls: "at-lib-dlg-head" });
      const titles = head.createDiv({ cls: "at-lib-dlg-titles" });
      titles.createDiv({ cls: "at-modal-eyebrow", text: "HIGHLIGHTS" });
      titles.createEl("h2", { cls: "at-lib-dlg-title", text: "Add a quote" });
      const closeX = head.createEl("button", { cls: "at-lib-dlg-close", attr: { type: "button", "aria-label": "Close" } });
      mountAtIcon(closeX, "close", { size: 14 });
      closeX.addEventListener("click", () => _closeAndRemoveDialog(dialog));

      const body = frame.createDiv({ cls: "at-lib-dlg-body" });

      // Book Picker (searchable pills + custom title fallback — zero extra <select>!)
      const bookField = body.createDiv({ cls: "at-lib-field" });
      bookField.createEl("label", { text: "Book" });
      const bookFilterInp = bookField.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "text",
        placeholder: "Search your library or type any book title…",
        attr: { "aria-label": "Choose or type a book title" },
      });
      if (selectedBook?.title) bookFilterInp.value = selectedBook.title;

      const pickerList = bookField.createDiv({ cls: "at-quote-book-picker" });
      const renderBookChoices = () => {
        pickerList.empty();
        const q = bookFilterInp.value.trim().toLowerCase();
        const matches = q
          ? books.filter((b) => `${b.title} ${b.author || ""}`.toLowerCase().includes(q)).slice(0, 6)
          : books.slice(0, 6);
        for (const b of matches) {
          const isSel = selectedBook && selectedBook.slug === b.slug;
          const btn = pickerList.createEl("button", {
            cls: `at-quote-book-chip${isSel ? " is-selected" : ""}`,
            attr: { type: "button", "data-book-slug": b.slug },
          });
          btn.createSpan({ cls: "at-quote-book-chip-title", text: b.title });
          if (b.author) btn.createSpan({ cls: "at-quote-book-chip-author", text: b.author });
          btn.addEventListener("click", () => {
            selectedBook = b;
            bookFilterInp.value = b.title;
            renderBookChoices();
            quoteTa.focus();
          });
        }
      };
      bookFilterInp.addEventListener("input", () => {
        const q = bookFilterInp.value.trim().toLowerCase();
        if (selectedBook && selectedBook.title.toLowerCase() !== q) {
          selectedBook = books.find((b) => b.title.toLowerCase() === q) || null;
        }
        renderBookChoices();
      });

      const quoteField = body.createDiv({ cls: "at-lib-field" });
      quoteField.createEl("label", { text: "Quote" });
      const quoteTa = quoteField.createEl("textarea", {
        cls: "at-lib-dlg-ta",
        attr: { rows: "4", placeholder: "Paste or write a favorite passage… (Cmd/Ctrl+Enter to add)" },
      });

      const metaGrid = body.createDiv({ cls: "at-book-meta-grid" });
      const chField = metaGrid.createDiv({ cls: "at-lib-field" });
      chField.createEl("label", { text: "Chapter / Page" });
      const chInp = chField.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "text",
        placeholder: "e.g., Ch 3 · p. 42",
      });
      const noteField = metaGrid.createDiv({ cls: "at-lib-field" });
      noteField.createEl("label", { text: "Note / Reflection" });
      const noteInp = noteField.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "text",
        placeholder: "Why this resonated…",
      });

      // Highlight Color selector
      let selectedQuoteColor = "amber";
      const colorField = body.createDiv({ cls: "at-lib-field" });
      colorField.createEl("label", { text: "Highlight Color" });
      const colorSwatches = colorField.createDiv({
        cls: "at-hl-swatch-grid",
        attr: { role: "radiogroup", "aria-label": "Quote highlight color" },
      });
      const colorBtns = [];
      const applyComposerCardColor = (cid) => {
        const cMeta = _getHlColorMeta(cid);
        aqCard.className = `at-aq-card hl-${cMeta.id}`;
        aqCard.setAttribute("data-hl-color", cMeta.id);
        aqCard.style.setProperty("--aq-rail", cMeta.hex || "#d9844e");
      };
      for (const cid of ["amber", "gold", "sage", "blue", "rose", "violet", "underline"]) {
        const meta = _getHlColorMeta(cid);
        const cb = colorSwatches.createEl("button", {
          cls: `at-hl-swatch-pill hl-${meta.id}${selectedQuoteColor === meta.id ? " is-active" : ""}`,
          attr: {
            type: "button",
            role: "radio",
            "aria-checked": selectedQuoteColor === meta.id ? "true" : "false",
            "data-hl-color": meta.id,
          },
        });
        cb.createSpan({ cls: `at-hl-swatch-dot hl-${meta.id}`, attr: { "aria-hidden": "true" } });
        cb.createSpan({ text: meta.label });
        cb.setAttribute("aria-label", meta.label);
        cb.addEventListener("click", () => {
          selectedQuoteColor = meta.id;
          applyComposerCardColor(meta.id);
          for (const [id, bEl] of colorBtns) {
            bEl.toggleClass("is-active", id === selectedQuoteColor);
            bEl.setAttribute("aria-checked", id === selectedQuoteColor ? "true" : "false");
          }
        });
        colorBtns.push([meta.id, cb]);
      }

      // Compose on a card that looks like the highlight it becomes: quote + colour on the card, source under it,
      // chapter and note one tap away.
      const aqCard = document.createElement("div");
      applyComposerCardColor(selectedQuoteColor);
      quoteTa.setAttribute("aria-label", "Quote");
      quoteTa.setAttribute("placeholder", "Paste or write the passage…");
      aqCard.appendChild(quoteTa);
      colorSwatches.classList.add("is-dots");
      aqCard.appendChild(colorSwatches);
      body.prepend(aqCard);
      quoteField.remove();
      colorField.remove();
      const bookLbl = bookField.querySelector("label");
      if (bookLbl) bookLbl.setText("From");
      let detailsOpen = false;
      metaGrid.style.display = "none";
      const moreBtn = document.createElement("button");
      moreBtn.type = "button";
      moreBtn.className = "at-sec-link at-aq-more";
      moreBtn.setAttribute("aria-expanded", "false");
      moreBtn.textContent = "+ Chapter, page or note";
      moreBtn.addEventListener("click", () => {
        detailsOpen = !detailsOpen;
        metaGrid.style.display = detailsOpen ? "" : "none";
        moreBtn.setAttribute("aria-expanded", detailsOpen ? "true" : "false");
        moreBtn.textContent = detailsOpen ? "Hide chapter & note" : "+ Chapter, page or note";
        if (detailsOpen) chInp.focus();
      });
      metaGrid.before(moreBtn);

      const statusEl = body.createDiv({ cls: "at-enrich-status is-ok" });
      statusEl.style.display = "none";

      renderBookChoices();

      const foot = frame.createDiv({ cls: "at-lib-dlg-foot" });
      const doneBtn = foot.createEl("button", { cls: "at-action-btn", text: "Done", attr: { type: "button" } });
      doneBtn.addEventListener("click", () => _closeAndRemoveDialog(dialog));
      const addBtn = foot.createEl("button", { cls: "mod-cta", text: "Save quote", attr: { type: "button" } });
      foot.createEl("kbd", { cls: "at-aq-kbd", text: `${/Mac|iPhone|iPad/.test(navigator.platform || "") ? "⌘" : "Ctrl"} + Enter to save`, attr: { "aria-hidden": "true" } });

      let addedCount = 0;
      const submitQuote = async () => {
        const text = quoteTa.value.trim();
        if (!text) {
          quoteTa.focus();
          return;
        }
        const typedTitle = bookFilterInp.value.trim();
        const targetMeta =
          selectedBook ||
          (typedTitle
            ? { slug: CORE.slugifyBookKey(typedTitle), title: typedTitle, author: "" }
            : { slug: "general-quotes", title: "Book Quotes", author: "" });
        addBtn.disabled = true;
        try {
          await this.plugin.addQuoteToBook(targetMeta, {
            text,
            chapterTitle: chInp.value.trim(),
            note: noteInp.value.trim(),
            color: selectedQuoteColor,
          });
          addedCount++;
          quoteTa.value = "";
          noteInp.value = "";
          statusEl.style.display = "";
          statusEl.setText(`Saved to ${targetMeta.title}${addedCount > 1 ? ` · ${addedCount} this session` : ""}. Add another, or Done.`);
          if (quoteTa.isConnected) quoteTa.focus();
        } finally {
          addBtn.disabled = false;
        }
      };

      const onSaveShortcut = (e) => {
        if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
          e.preventDefault();
          submitQuote();
        }
      };
      addBtn.addEventListener("click", submitQuote);
      quoteTa.addEventListener("keydown", onSaveShortcut);
      bookFilterInp.addEventListener("keydown", onSaveShortcut);
      chInp.addEventListener("keydown", onSaveShortcut);
      noteInp.addEventListener("keydown", onSaveShortcut);

      _showModalDialog(dialog);
      setTimeout(() => {
        if (dialog.isConnected && quoteTa.isConnected) quoteTa.focus();
      }, 30);
    }

    openAudioDetails(recording) {
      const listening = this.plugin._listening;
      const drawer = document.createElement("dialog");
      drawer.className = "at-lib-dialog at-book-detail-dialog al-details";
      drawer.setAttribute("aria-label", "Audiobook details for " + recording.title);
      _applyDialogThemeVars(drawer, this.plugin.settings?.accentPreset);
      _attachDialogKeyAndBackdropGuards(drawer);
      mountAtelierAudioDetails(drawer, recording, listening, () => _closeAndRemoveDialog(drawer));
      _showModalDialog(drawer);
    }

    openBookDetailDialog(kb, allCategoryNames = [], allBooks = [], opts = {}) {
      document.querySelectorAll("dialog.at-book-detail-dialog").forEach((d) => _closeAndRemoveDialog(d));
      const listening = this.plugin._listening;
      const recording = listening?.items().find(b => b.linkId === kb.audioId ||
        (kb.slug && (b.id === kb.slug || "audio-" + b.linkId === kb.slug)));
      const hasText = kb.local_path || kb.local_epub_path || kb.epub_path || kb.remote_path;
      if (opts.audio || kb.audioOnly || (recording && !hasText && opts.focusSection !== "attach-file")) {
        if (!recording) return new Notice("This recording is no longer on your listening shelf.");
        this.openAudioDetails(recording);
        return;
      }
      const book = Object.assign({}, kb);
      const categories = Array.from(
        new Set([...(Array.isArray(allCategoryNames) ? allCategoryNames : []), book.category || "Craft & Reference"].filter(Boolean))
      );
      const lockedSet = new Set(Array.isArray(book.lockedFields) ? book.lockedFields : []);
      let currentStatus = CORE.normalizeBookStatus(book.status);
      let currentRating = Math.max(0, Math.min(5, Math.round(Number(book.rating) || 0)));
      let currentBookColor = _sanitizeBookColor(book.color || "");
      let currentCoverPath = book.cover_path || "";
      let currentFinishedAt = book.finished_at || "";
      let currentLocalPath = book.downloaded && (book.local_path || book.local_epub_path) ? String(book.local_path || book.local_epub_path) : "";
      let currentNotePath = String(book.vault_note_path || "").trim();
      let currentFormat = String(book.format || (currentLocalPath ? _detectLibBookFormat(currentLocalPath).badge : "EPUB")).toUpperCase();
      let localPathModified = false;
      let notePathModified = false;
      const selectedShelves = new Set(Array.isArray(book.shelves) ? book.shelves : []);

      // Calm right-docked Slide-Over Inspector Drawer (preserves .at-book-edit-modal + strictly 1 <select> for Pass 2!)
      const dialog = document.createElement("dialog");
      dialog.className = "at-lib-dialog at-book-edit-modal at-book-detail-dialog";
      dialog.setAttribute("aria-label", `Book inspector for ${book.title}`);
      _applyDialogThemeVars(dialog, this.plugin?.settings?.accentPreset);
      _attachDialogKeyAndBackdropGuards(dialog);

      const frame = dialog.createDiv({ cls: "at-lib-dlg-frame" });
      const head = frame.createDiv({ cls: "at-lib-dlg-head" });
      const titles = head.createDiv({ cls: "at-lib-dlg-titles" });
      const eyebrowEl = titles.createDiv({ cls: "at-modal-eyebrow" });
      const syncEyebrow = () => {
        const eyebrowBits = [currentFormat || "BOOK"];
        if (currentLocalPath) eyebrowBits.push("LOCAL");
        eyebrowEl.setText(eyebrowBits.join(" · "));
      };
      syncEyebrow();
      titles.createEl("h2", { cls: "at-lib-dlg-title", text: book.title || "Edit book" });

      const closeX = head.createEl("button", { cls: "at-lib-dlg-close", attr: { type: "button", "aria-label": "Close inspector" } });
      mountAtIcon(closeX, "close", { size: 14 });
      closeX.addEventListener("click", () => _closeAndRemoveDialog(dialog));

      const body = frame.createDiv({ cls: "at-lib-dlg-body" });

      // Status feedback banner for Open Library enrichment & friendly download fallback
      const enrichBanner = body.createDiv({ cls: "at-enrich-status", attr: { role: "status", "aria-live": "polite" } });
      enrichBanner.style.display = "none";
      const showEnrichStatus = (msg, tone = "info") => {
        enrichBanner.style.display = "";
        enrichBanner.className = `at-enrich-status is-${tone}`;
        enrichBanner.setText(msg);
      };
      if (opts && opts.bannerMsg) {
        showEnrichStatus(opts.bannerMsg, opts.bannerTone || "warn");
      }

      let syncAdvLockBadge = () => {};

      const makeFieldHead = (parent, labelText, fieldKey) => {
        const row = parent.createDiv({ cls: "at-lib-field-head" });
        row.createEl("label", { text: labelText });
        if (fieldKey) {
          const isLocked = lockedSet.has(fieldKey);
          const lb = row.createEl("button", {
            cls: `at-field-lock-btn${isLocked ? " is-locked" : ""}`,
            attr: {
              type: "button",
              "data-lock-field": fieldKey,
              "aria-pressed": isLocked ? "true" : "false",
              title: isLocked ? `${labelText} locked` : `Lock ${labelText}`,
            },
          });
          const renderLockBtn = () => {
            const on = lockedSet.has(fieldKey);
            lb.empty();
            lb.appendChild(_createBookLockSvg(on, 11.5));
            lb.createSpan({ text: on ? "Locked" : "Lock" });
            lb.toggleClass("is-locked", on);
            lb.setAttribute("aria-pressed", on ? "true" : "false");
            lb.setAttribute("title", on ? `${labelText} locked` : `Lock ${labelText}`);
          };
          renderLockBtn();
          lb.addEventListener("click", () => {
            if (lockedSet.has(fieldKey)) lockedSet.delete(fieldKey);
            else lockedSet.add(fieldKey);
            renderLockBtn();
            syncAdvLockBadge();
          });
        }
        return row;
      };

      // --- CALM ESSENTIALS (Always Visible) ---
      const heroRow = body.createDiv({ cls: "at-book-edit-cover-row at-book-drawer-hero" });
      const previewWrap = heroRow.createDiv({ cls: "at-book-edit-preview" });
      const resolveCover = (relPath) => {
        if (!relPath) return "";
        if (/^https?:\/\//i.test(relPath)) return relPath;
        return this.resolveAsset(relPath);
      };
      const renderPreview = () => {
        previewWrap.empty();
        const src = resolveCover(currentCoverPath);
        if (typeof this._stampOpticalCoverAttrs === "function") {
          this._stampOpticalCoverAttrs(previewWrap, { surface: "book", hasImage: Boolean(src), loupe: false });
        }
        const buildBookFallbackUri = () => {
          if (
            typeof CORE === "undefined" ||
            typeof CORE.buildOpticalFallbackCover !== "function" ||
            this.plugin?.settings?.opticalCoverStyle === "clean"
          ) {
            return "";
          }
          return CORE.buildOpticalFallbackCover(
            {
              title: book.title || "Untitled Book",
              author: book.author || "",
              category: book.category || "Library",
              badge: currentFormat || book.format || "BOOK",
              kind: "book",
            },
            { aspect: "book", accentHex: this.plugin?.getActivePaletteTokens?.()?.accent || "" }
          ).dataUri;
        };
        if (src) {
          const img = previewWrap.createEl("img", { cls: "at-book-edit-img", attr: { src, alt: book.title || "Cover" } });
          img.addEventListener("error", () => {
            const fbUri = buildBookFallbackUri();
            if (fbUri && img.dataset.atOpticalFallback !== "1") {
              img.dataset.atOpticalFallback = "1";
              img.classList.add("at-opt-fallback-img");
              img.src = fbUri;
              return;
            }
            previewWrap.empty();
            previewWrap.createDiv({ cls: "at-book-spine", text: (book.title || "Book").slice(0, 32) });
          });
        } else {
          const fbUri = buildBookFallbackUri();
          if (fbUri) {
            previewWrap.createEl("img", {
              cls: "at-book-edit-img at-opt-fallback-img",
              attr: { src: fbUri, alt: book.title || "Cover", "data-at-optical-fallback": "1" },
            });
          } else {
            const sp = previewWrap.createDiv({ cls: "at-book-spine" });
            sp.createSpan({ text: (book.title || "Book").slice(0, 32) });
            sp.createSpan({ text: book.format || "EPUB", attr: { style: "opacity:0.7; font-size:9px;" } });
          }
        }
      };
      renderPreview();

      const covCtrls = heroRow.createDiv({ cls: "at-book-edit-cover-ctrls" });
      const quickBar = covCtrls.createDiv({ cls: "at-top-actions" });
      const enrichBtn = quickBar.createEl("button", {
        cls: "at-mini-btn at-book-enrich-btn",
        attr: { type: "button", title: "Fetch unlocked metadata from Open Library" },
      });
      setAtButtonContent(enrichBtn, "download", "Fetch Metadata", { size: 12, accent: true });

      const noteLink = quickBar.createEl("button", { cls: "at-mini-btn", attr: { type: "button" } });
      setAtButtonContent(noteLink, "arrow-up-right", "Book Note", { iconPos: "right", size: 12 });
      noteLink.addEventListener("click", async () => {
        if (currentNotePath && this.app.vault.getAbstractFileByPath(currentNotePath)) {
          _closeAndRemoveDialog(dialog);
          await this.openPath(currentNotePath, true);
          return;
        }
        const f = await this.plugin.ensureSmartBookNote(
          Object.assign({}, book, { vault_note_path: currentNotePath || "" })
        );
        if (f) {
          _closeAndRemoveDialog(dialog);
          await this.app.workspace.getLeaf("tab").openFile(f);
        }
      });

      const covBtns = covCtrls.createDiv({ cls: "at-top-actions" });
      const uploadCoverBtn = covBtns.createEl("button", { cls: "at-mini-btn", text: "Upload Cover", attr: { type: "button" } });
      const covFileInp = _createReliableFileInput(covBtns, { accept: "image/*" });
      let covUrlInp = null;
      uploadCoverBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        _triggerReliableFileInput(covFileInp);
      });
      covFileInp.addEventListener("change", async () => {
        const f = covFileInp.files && covFileInp.files[0];
        covFileInp.value = "";
        if (!f) return;
        try {
          const buf = await _readPickedFileBuffer(f);
          const ext = (f.name.match(/\.(jpg|jpeg|png|webp|avif)$/i)?.[0] || ".jpg").toLowerCase();
          const rel = `assets/book-covers/book-${book.slug || Date.now()}${ext}`;
          await this._ensureVaultDir("assets/book-covers");
          if (typeof this.app.vault.adapter.writeBinary !== "function") {
            new Notice("Cover upload requires writeBinary support.");
            return;
          }
          this.plugin.recordSelfWrite(rel);
          await this.app.vault.adapter.writeBinary(rel, buf);
          currentCoverPath = rel;
          if (covUrlInp) covUrlInp.value = rel;
          renderPreview();
          new Notice("Cover saved to vault.");
        } catch (err) {
          new Notice(`Cover upload failed: ${err?.message || err}`);
        }
      });
      const clearCovB = covBtns.createEl("button", { cls: "at-mini-btn ghost", text: "Clear", attr: { type: "button" } });
      clearCovB.addEventListener("click", () => {
        currentCoverPath = "";
        if (covUrlInp) covUrlInp.value = "";
        renderPreview();
      });

      // Essential Fields: Title & Author
      const titleField = body.createDiv({ cls: "at-lib-field" });
      makeFieldHead(titleField, "Title", "title");
      const titleInp = titleField.createEl("input", { cls: "at-lib-dlg-inp", type: "text", attr: { "data-field": "title" } });
      titleInp.value = book.title || "";

      const authorField = body.createDiv({ cls: "at-lib-field" });
      makeFieldHead(authorField, "Author", "author");
      const authorInp = authorField.createEl("input", { cls: "at-lib-dlg-inp", type: "text", attr: { "data-field": "author" } });
      authorInp.value = book.author || "";

      // --- VISIBLE EDITORIAL SUMMARY CARD (Promoted out of Advanced with 1-click Fetch Summary!) ---
      let descTa = null;
      let isbnInp = null;
      let summaryExpanded = false;
      const summaryCard = body.createDiv({ cls: "at-book-summary-card", attr: { "data-book-section": "summary" } });
      const sumHead = summaryCard.createDiv({ cls: "at-book-sec-head" });
      sumHead.createSpan({ cls: "at-lib-field-lbl", text: "Summary" });
      const fetchSumBtn = sumHead.createEl("button", {
        cls: "at-mini-btn at-book-fetch-sum-btn",
        attr: {
          type: "button",
          "data-action": "fetch-summary",
          title: "Fetch book summary from Apple Books, Open Library & Wikipedia",
        },
      });
      const sumBody = summaryCard.createDiv({ cls: "at-book-summary-body" });

      const syncBookDescriptionToNote = async (nextDesc) => {
        const cleanDesc = String(nextDesc || "").trim();
        if (!cleanDesc || !currentNotePath) return;
        const nf = this.app.vault.getAbstractFileByPath(currentNotePath);
        if (!nf || typeof EPUB_CORE.upsertBookDescriptionInNote !== "function") return;
        this.plugin.recordSelfWrite(nf.path);
        await this.app.vault.process(nf, (md) => EPUB_CORE.upsertBookDescriptionInNote(md, cleanDesc)).catch(() => {});
        this.plugin.syncAllMarkdownLeaves?.(nf.path);
      };

      const renderSummaryCard = () => {
        const curText = (descTa ? descTa.value : book.description || "").trim();
        const hasText = curText.length > 0;
        fetchSumBtn.toggleClass("active", !hasText);
        fetchSumBtn.toggleClass("ghost", hasText);
        setAtButtonContent(fetchSumBtn, hasText ? "sync" : "download", hasText ? "Refresh" : "Fetch Summary", {
          size: 11.5,
          accent: !hasText,
        });
        sumBody.empty();
        if (!hasText) {
          sumBody.createDiv({
            cls: "at-book-summary-empty",
            text: "No summary yet — click Fetch Summary to pull from Apple Books, Open Library & Wikipedia.",
          });
          return;
        }
        const p = sumBody.createDiv({
          cls: `at-book-summary-text${summaryExpanded ? " is-expanded" : ""}`,
          text: curText,
        });
        if (curText.length > 230) {
          const toggleMore = sumBody.createEl("button", {
            cls: "at-sec-link at-book-summary-more",
            text: summaryExpanded ? "Show less" : "Read more",
            attr: { type: "button" },
          });
          toggleMore.addEventListener("click", () => {
            summaryExpanded = !summaryExpanded;
            p.toggleClass("is-expanded", summaryExpanded);
            toggleMore.setText(summaryExpanded ? "Show less" : "Read more");
          });
        }
      };
      renderSummaryCard();

      fetchSumBtn.addEventListener("click", async () => {
        if (lockedSet.has("description")) {
          showEnrichStatus("Description is locked — unlock it in Advanced to overwrite.", "warn");
          return;
        }
        const qTitle = titleInp.value.trim() || book.title || "";
        const qAuthor = authorInp.value.trim() || book.author || "";
        const qIsbn = (typeof isbnInp !== "undefined" && isbnInp ? isbnInp.value.trim() : book.isbn || "");
        fetchSumBtn.disabled = true;
        setAtButtonContent(fetchSumBtn, "sync", "Fetching…", { size: 11.5 });
        showEnrichStatus("Fetching book summary from Apple Books, Open Library & Wikipedia…", "info");
        try {
          const res = await this.plugin.fetchBookMetadataFromApis({
            title: qTitle,
            author: qAuthor,
            isbn: qIsbn,
          });
          const nextDesc = String(res?.metadata?.description || "").trim();
          if (!nextDesc) {
            const errMsg = res?.error || `No summary found for "${qTitle}".`;
            showEnrichStatus(errMsg, "warn");
            new Notice(errMsg);
            return;
          }
          book.description = nextDesc;
          if (descTa) descTa.value = nextDesc;
          renderSummaryCard();
          await this.saveBookDetailUpdate(book, {
            description: nextDesc,
            ...(res.metadata.publisher && !book.publisher ? { publisher: res.metadata.publisher } : {}),
            ...(res.metadata.isbn && !book.isbn ? { isbn: res.metadata.isbn } : {}),
          });
          await syncBookDescriptionToNote(nextDesc);
          const srcLbl = res.sources?.length ? ` (${res.sources.join(" + ")})` : "";
          showEnrichStatus(`Summary saved${srcLbl}.`, "ok");
          new Notice(`Summary saved for "${qTitle}".`);
        } catch (err) {
          const msg = `Could not fetch summary (${err?.message || "offline"}).`;
          showEnrichStatus(msg, "error");
          new Notice(msg);
        } finally {
          fetchSumBtn.disabled = false;
          renderSummaryCard();
        }
      });

      // Status Pills & 5-Star Rating (compact stacked block inside 440px drawer)
      const trackerBlock = body.createDiv({ cls: "at-book-tracker-row at-book-drawer-tracker" });

      const statusWrap = trackerBlock.createDiv({ cls: "at-lib-field" });
      statusWrap.createEl("label", { text: "Status" });
      const statusGroup = statusWrap.createDiv({
        cls: "at-book-status-group",
        attr: { role: "radiogroup", "aria-label": "Reading status", "data-field": "status" },
      });
      const finDateWrap = trackerBlock.createDiv({ cls: "at-lib-field at-book-fin-date-row" });
      finDateWrap.createEl("label", { text: "Finished Date" });
      const finDateInp = finDateWrap.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "date",
        attr: { "data-field": "finished_at" },
      });
      finDateInp.value = currentFinishedAt ? String(currentFinishedAt).slice(0, 10) : "";
      finDateInp.addEventListener("input", () => {
        currentFinishedAt = finDateInp.value;
      });
      const syncFinRow = () => {
        finDateWrap.style.display = currentStatus === "finished" ? "" : "none";
      };

      const statusBtnRefs = [];
      for (const opt of _BOOK_STATUS_OPTIONS) {
        const sb = statusGroup.createEl("button", {
          cls: `at-status-pill status-${opt.id}${currentStatus === opt.id ? " active" : ""}`,
          text: opt.label,
          attr: {
            type: "button",
            role: "radio",
            "data-status": opt.id,
            "aria-checked": currentStatus === opt.id ? "true" : "false",
          },
        });
        sb.addEventListener("click", () => {
          currentStatus = opt.id;
          if (currentStatus === "finished" && !finDateInp.value) {
            const today = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
            finDateInp.value = today;
            currentFinishedAt = today;
          }
          for (const [sid, btn] of statusBtnRefs) {
            btn.toggleClass("active", sid === currentStatus);
            btn.setAttribute("aria-checked", sid === currentStatus ? "true" : "false");
          }
          syncFinRow();
        });
        statusBtnRefs.push([opt.id, sb]);
      }
      syncFinRow();

      const ratingWrap = trackerBlock.createDiv({ cls: "at-lib-field" });
      ratingWrap.createEl("label", { text: "Rating" });
      const ratingRow = ratingWrap.createDiv({ cls: "at-star-rating-line" });
      const ratingBar = ratingRow.createDiv({
        cls: "at-star-rating-group",
        attr: { role: "radiogroup", "aria-label": "Book rating", "data-field": "rating" },
      });
      const ratingValLbl = ratingRow.createSpan({ cls: "at-rating-val-lbl" });
      const starBtns = [];
      const syncStars = () => {
        starBtns.forEach((btn, idx) => {
          const val = idx + 1;
          const active = val <= currentRating;
          btn.empty();
          mountAtIcon(btn, active ? "star-filled" : "star", { size: 16, filled: active, accent: active });
          btn.toggleClass("is-filled", active);
          btn.setAttribute("aria-checked", val === currentRating ? "true" : "false");
        });
        ratingValLbl.setText(currentRating > 0 ? `${currentRating} / 5` : "Unrated");
      };
      for (let i = 1; i <= 5; i++) {
        const starB = ratingBar.createEl("button", {
          cls: "at-star-btn",
          attr: {
            type: "button",
            role: "radio",
            "data-star": String(i),
            "aria-label": `${i} ${i === 1 ? "star" : "stars"}`,
            "aria-checked": i === currentRating ? "true" : "false",
          },
        });
        starB.addEventListener("click", () => {
          currentRating = currentRating === i ? 0 : i;
          syncStars();
        });
        starBtns.push(starB);
      }
      syncStars();

      // Customizable Book Accent Color Swatches (mirrors Tasks' editorial color picker — zero <select>!)
      const colorWrap = trackerBlock.createDiv({ cls: "at-lib-field at-book-color-field" });
      colorWrap.createEl("label", { text: "Card Accent Color" });
      if (currentBookColor) previewWrap.style.borderColor = currentBookColor;
      this._mountBookColorSwatches(
        colorWrap,
        currentBookColor,
        (hex) => {
          currentBookColor = hex;
          book.color = hex;
          previewWrap.style.borderColor = hex || "";
        },
        { ariaLabel: `Accent color for ${book.title || "book"}` }
      );

      // Crisp Last Read readout (relative + exact timestamp, or "Never read" if unread)
      const detailTimeFmt = this.plugin?.settings?.timeFormat || "12h";
      const detailLastReadMs = CORE.parseBookLastOpenedMs(book);
      const detailLastReadRel =
        detailLastReadMs > 0 && typeof CORE.formatLastReadLabel === "function"
          ? CORE.formatLastReadLabel(book)
          : "";
      const detailLastReadFull =
        detailLastReadMs > 0 && typeof CORE.formatLastReadTooltip === "function"
          ? CORE.formatLastReadTooltip(book, { timeFormat: detailTimeFmt })
          : "";
      const lastReadBlock = trackerBlock.createDiv({
        cls: "at-book-last-read-stat",
        attr: {
          "data-field": "last_read",
          ...(detailLastReadMs > 0 ? { "data-last-read-ms": String(detailLastReadMs), title: `Last read ${detailLastReadFull}` } : {}),
        },
      });
      const lastReadHead = lastReadBlock.createDiv({ cls: "at-book-last-read-head" });
      lastReadHead.createSpan({ cls: "at-lib-field-lbl", text: "Last Read" });
      lastReadHead.createSpan({
        cls: `at-book-last-read-rel${detailLastReadMs > 0 ? "" : " is-unread"}`,
        text: detailLastReadMs > 0 ? detailLastReadRel : "Never read",
      });
      if (detailLastReadFull) {
        lastReadBlock.createDiv({ cls: "at-book-last-read-exact", text: detailLastReadFull });
      }

      // Shelf / Category — THE ONLY <select> IN .at-book-edit-modal (Pass 2 E2E strict-mode compatibility!)
      const catField = body.createDiv({ cls: "at-lib-field" });
      makeFieldHead(catField, "Shelf / Category", "category");
      const catSel = catField.createEl("select", { cls: "at-lib-dlg-sel", attr: { "data-field": "category" } });
      for (const c of categories) catSel.createEl("option", { value: c, text: c });
      catSel.createEl("option", { value: "__new__", text: "+ Create new shelf..." });
      catSel.value = book.category || categories[0] || "Craft & Reference";

      const newCatInp = catField.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "text",
        placeholder: "New shelf name (e.g., Design & Taste)",
      });
      newCatInp.style.display = "none";
      catSel.addEventListener("change", () => {
        newCatInp.style.display = catSel.value === "__new__" ? "block" : "none";
        if (catSel.value === "__new__") setTimeout(() => newCatInp.focus(), 20);
      });

      // --- TWO-WAY FILES & LINKS SECTION (EPUB/PDF ↔ Vault Note — ZERO extra <select>!) ---
      const linksCard = body.createDiv({ cls: "at-book-links-card" });
      const audioRow = linksCard.createDiv({ cls: "at-book-link-row" });
      audioRow.createDiv({ cls: "at-lib-field-lbl", text: "Audiobook" });
      const listen = audioRow.createEl("button", { cls: "at-mini-btn", attr: { type: "button" } });
      setAtButtonContent(listen, "headphones", recording ? "Listen" : "Link audio or listen", { size: 13 });
      listen.onclick = () => openAtelierListening(this.plugin, book);
      if (recording) {
        const details = audioRow.createEl("button", { cls: "at-mini-btn", text: "Audio details", attr: { type: "button" } });
        details.onclick = () => this.openAudioDetails(recording);
      }
      let syncDeleteFileBtn = () => {};

      // Row 1: Linked File (EPUB / PDF / TXT / HTML / FB2 / CBZ / MD)
      const fileLinkRow = linksCard.createDiv({
        cls: `at-book-link-row${opts?.focusSection === "attach-file" ? " is-highlighted" : ""}`,
        attr: { "data-link-row": "file" },
      });
      fileLinkRow.createDiv({ cls: "at-lib-field-lbl", text: "Linked Book File" });
      const fileLinkHost = fileLinkRow.createDiv({ cls: "at-book-link-body" });
      let filePickerOpen = false;

      const renderFileLinkRow = () => {
        fileLinkHost.empty();
        syncEyebrow();
        syncDeleteFileBtn();
        if (currentLocalPath) {
          const fname = currentLocalPath.split("/").pop() || currentLocalPath;
          const fileDet = _detectLibBookFormat(currentLocalPath);
          const chip = fileLinkHost.createDiv({ cls: "at-book-linked-chip" });
          chip.createSpan({ cls: "at-link-fmt-badge", text: fileDet.badge || currentFormat || "BOOK" });
          chip.createSpan({ cls: "at-book-linked-name", text: fname, attr: { title: currentLocalPath } });
          const acts = chip.createDiv({ cls: "at-book-linked-acts" });
          const openF = acts.createEl("button", {
            cls: "at-mini-btn active",
            attr: { type: "button", "data-action": "open-linked-file" },
          });
          setAtButtonContent(openF, "arrow-up-right", "Open", { iconPos: "right", size: 11.5 });
          openF.addEventListener("click", async () => {
            const openTarget = Object.assign({}, book, {
              local_path: currentLocalPath,
              local_epub_path: currentLocalPath,
              format: currentFormat,
              downloaded: true,
              vault_note_path: currentNotePath,
            });
            _closeAndRemoveDialog(dialog);
            await this.openLibraryBook(openTarget, categories, allBooks);
          });
          if (fileDet.convertible) {
            const convBtn = acts.createEl("button", {
              cls: "at-mini-btn",
              attr: {
                type: "button",
                "data-action": "convert-book-to-markdown",
                title: "Save a clean Markdown copy (original file stays untouched)",
              },
            });
            setAtButtonContent(convBtn, "download", "Convert to Markdown…", { size: 11.5 });
            convBtn.addEventListener("click", () => {
              const liveMeta = Object.assign({}, book, {
                title: titleInp.value.trim() || book.title,
                author: authorInp.value.trim() || book.author,
                local_path: currentLocalPath,
                local_epub_path: currentLocalPath,
                format: fileDet.badge || currentFormat,
              });
              openAtelierBookToMarkdownModal(this.app, this.plugin, {
                book: liveMeta,
                sourcePath: currentLocalPath,
                booksDir: this.getNativeBooksPath(this._cachedData),
              });
            });
          }
          const unlinkF = acts.createEl("button", {
            cls: "at-mini-btn ghost",
            text: "Unlink",
            attr: { type: "button", "data-action": "unlink-book-file" },
          });
          unlinkF.addEventListener("click", async () => {
            currentLocalPath = "";
            localPathModified = true;
            book.local_path = "";
            book.local_epub_path = "";
            book.downloaded = false;
            await this.saveBookDetailUpdate(book, { local_epub_path: "", local_path: "" });
            renderFileLinkRow();
            new Notice("Unlinked local file from book.");
          });
          return;
        }

        // Guided User-Prompted EPUB/PDF Upload Step (Vault Copy + Opt-in Delete Original)
        this._mountGuidedBookUploadZone(fileLinkHost, {
          compact: true,
          actionAttr: "attach-book-file",
          title: "Drop EPUB, PDF, TXT, HTML, FB2, CBZ, or MD",
          buttonText: "Attach File…",
          onFiles: async (picked, { deleteOriginal }) => {
            const f = picked && picked[0];
            if (!f) return;
            const res = await this.attachLocalBookFileToBook(book, f, { deleteOriginal: Boolean(deleteOriginal) });
            if (res && res.path) {
              currentLocalPath = res.path;
              currentFormat = res.format;
              localPathModified = true;
              book.local_path = res.path;
              book.local_epub_path = res.path;
              book.downloaded = true;
              book.format = res.format;
              if (res.cover_path && !currentCoverPath) {
                currentCoverPath = res.cover_path;
                if (covUrlInp) covUrlInp.value = res.cover_path;
                renderPreview();
              }
              filePickerOpen = false;
              fileLinkRow.removeClass("is-highlighted");
              renderFileLinkRow();
              const delNote = res.deletedOriginal
                ? res.trashedOriginal
                  ? " · original moved to Trash"
                  : " · original removed"
                : deleteOriginal
                ? " · original kept safely"
                : "";
              const fname = res.path.split("/").pop();
              showEnrichStatus(`Attached copy "${fname}" cleanly${delNote}.`, "ok");
              new Notice(`Attached ${fname}${delNote}`);
            }
          },
        });

        const emptyActs = fileLinkHost.createDiv({ cls: "at-top-actions" });
        const pickVaultBtn = emptyActs.createEl("button", {
          cls: `at-mini-btn${filePickerOpen ? " active" : ""}`,
          text: "Link Vault File…",
          attr: { type: "button", "data-action": "toggle-vault-file-picker", "aria-expanded": filePickerOpen ? "true" : "false" },
        });
        pickVaultBtn.addEventListener("click", () => {
          filePickerOpen = !filePickerOpen;
          renderFileLinkRow();
        });

        if (filePickerOpen) {
          const panel = fileLinkHost.createDiv({ cls: "at-link-picker-panel", attr: { "data-picker": "file" } });
          const allVaultBookFiles = this.getAllVaultBookFilePaths();
          const fCombo = this._mountSearchableCombobox(panel, {
            id: "inspector-vault-file",
            dialogEl: dialog,
            placeholder: "Search vault book files…",
            ariaLabel: "Search vault book files",
            showBestMatchPill: true,
            getItems: (qf) =>
              this._getVaultFileLinkCandidates(
                { title: titleInp.value.trim() || book.title, author: authorInp.value.trim() || book.author, slug: book.slug },
                allVaultBookFiles,
                qf,
                6
              ),
            onSelect: async (it) => {
              if (!it?.path) return;
              currentLocalPath = it.path;
              currentFormat = it.format;
              localPathModified = true;
              book.local_path = it.path;
              book.local_epub_path = it.path;
              book.downloaded = true;
              book.format = it.format;
              filePickerOpen = false;
              fileLinkRow.removeClass("is-highlighted");
              await this.saveBookDetailUpdate(book, {
                local_epub_path: it.path,
                local_path: it.path,
                format: it.format,
                hidden: false,
              });
              renderFileLinkRow();
              showEnrichStatus(`Linked ${it.title} (${it.format}).`, "ok");
              new Notice(`Linked ${it.title}`);
            },
            emptyText: () => "No matching book files in vault.",
          });
          setTimeout(() => fCombo.focus(), 20);
        }
      };

      // Row 2: Linked Vault Note
      const noteLinkRow = linksCard.createDiv({ cls: "at-book-link-row", attr: { "data-link-row": "note" } });
      noteLinkRow.createDiv({ cls: "at-lib-field-lbl", text: "Linked Vault Note" });
      const noteLinkHost = noteLinkRow.createDiv({ cls: "at-book-link-body" });
      let notePickerOpen = false;

      const renderNoteLinkRow = () => {
        noteLinkHost.empty();
        if (currentNotePath) {
          const nname = currentNotePath.split("/").pop() || currentNotePath;
          const chip = noteLinkHost.createDiv({ cls: "at-book-linked-chip" });
          mountAtIcon(chip, "script", { size: 12.5, accent: true });
          chip.createSpan({ cls: "at-book-linked-name", text: nname, attr: { title: currentNotePath } });
          const acts = chip.createDiv({ cls: "at-book-linked-acts" });
          const openN = acts.createEl("button", {
            cls: "at-mini-btn",
            attr: { type: "button", "data-action": "open-linked-note" },
          });
          setAtButtonContent(openN, "arrow-up-right", "Open Note", { iconPos: "right", size: 11.5 });
          openN.addEventListener("click", async () => {
            _closeAndRemoveDialog(dialog);
            await this.openPath(currentNotePath, true);
          });
          const unlinkN = acts.createEl("button", {
            cls: "at-mini-btn ghost",
            text: "Unlink",
            attr: { type: "button", "data-action": "unlink-book-note" },
          });
          unlinkN.addEventListener("click", async () => {
            currentNotePath = "";
            notePathModified = true;
            book.vault_note_path = "";
            await this.saveBookDetailUpdate(book, { vault_note_path: "" });
            renderNoteLinkRow();
            new Notice("Unlinked Vault Note.");
          });
          this._mountLinkedNotePreviewCard(noteLinkHost, currentNotePath, {
            compact: true,
            showOpen: false,
            title: book.title || nname.replace(/\.md$/i, ""),
          });
          return;
        }

        const promptUploadAfterNoteLink = (noteLabel) => {
          if (!currentLocalPath) {
            fileLinkRow.addClass("is-highlighted");
            showEnrichStatus(`Linked "${noteLabel}" — drop or choose an EPUB/PDF above to attach a vault copy.`, "ok");
            setTimeout(() => {
              if (fileLinkRow.isConnected) fileLinkRow.scrollIntoView({ behavior: "smooth", block: "nearest" });
            }, 40);
          } else {
            showEnrichStatus(`Linked note ${noteLabel}.`, "ok");
          }
        };

        const emptyActs = noteLinkHost.createDiv({ cls: "at-top-actions" });
        const pickNoteBtn = emptyActs.createEl("button", {
          cls: `at-mini-btn${notePickerOpen ? " active" : ""}`,
          text: "Link Existing Note…",
          attr: { type: "button", "data-action": "toggle-vault-note-picker", "aria-expanded": notePickerOpen ? "true" : "false" },
        });
        pickNoteBtn.addEventListener("click", () => {
          notePickerOpen = !notePickerOpen;
          renderNoteLinkRow();
        });

        const createNoteBtn = emptyActs.createEl("button", {
          cls: "at-mini-btn",
          text: "Create Note",
          attr: { type: "button", "data-action": "create-book-note" },
        });
        createNoteBtn.addEventListener("click", async () => {
          const probeBook = Object.assign({}, book, {
            title: titleInp.value.trim() || book.title,
            author: authorInp.value.trim() || book.author,
            local_epub_path: currentLocalPath || book.local_epub_path || "",
            cover_path: currentCoverPath || book.cover_path || "",
            vault_note_path: "",
          });
          const f = await this.plugin.ensureSmartBookNote(probeBook);
          if (f && f.path) {
            currentNotePath = f.path;
            notePathModified = true;
            book.vault_note_path = f.path;
            notePickerOpen = false;
            await this.saveBookDetailUpdate(book, { vault_note_path: f.path });
            renderNoteLinkRow();
            promptUploadAfterNoteLink(f.basename);
            new Notice(`Created & linked ${f.basename}`);
          }
        });

        if (notePickerOpen) {
          const panel = noteLinkHost.createDiv({ cls: "at-link-picker-panel", attr: { "data-picker": "note" } });
          const allMdNotes = this.getAllVaultMarkdownNotes();
          const nCombo = this._mountSearchableCombobox(panel, {
            id: "inspector-vault-note",
            dialogEl: dialog,
            placeholder: "Search vault notes…",
            ariaLabel: "Search vault notes",
            showBestMatchPill: true,
            getItems: (qn) => {
              const ql = qn.toLowerCase();
              if (ql) {
                return allMdNotes
                  .filter((x) => x.basename.toLowerCase().includes(ql) || x.path.toLowerCase().includes(ql))
                  .slice(0, 8)
                  .map((x) => ({ notePath: x.path, title: x.basename, subtitle: x.path, format: "NOTE", isMatch: false }));
              }
              const probe = {
                title: titleInp.value.trim() || book.title,
                author: authorInp.value.trim() || book.author,
                slug: book.slug,
              };
              const suggested =
                typeof CORE.suggestMatchingVaultNotes === "function"
                  ? CORE.suggestMatchingVaultNotes(probe, allMdNotes, 6)
                  : [];
              const seen = new Set(suggested.map((x) => x.path.toLowerCase()));
              return [
                ...suggested.map((x) => ({ notePath: x.path, title: x.basename, subtitle: x.path, format: "NOTE", isMatch: true })),
                ...allMdNotes
                  .filter((x) => /(^|\/)books\//i.test(x.path) && !seen.has(x.path.toLowerCase()))
                  .slice(0, Math.max(0, 6 - suggested.length))
                  .map((x) => ({ notePath: x.path, title: x.basename, subtitle: x.path, format: "NOTE", isMatch: false })),
              ];
            },
            onSelect: async (it) => {
              if (!it?.notePath) return;
              currentNotePath = it.notePath;
              notePathModified = true;
              book.vault_note_path = it.notePath;
              notePickerOpen = false;
              await this.saveBookDetailUpdate(book, {
                vault_note_path: it.notePath,
                ...(currentLocalPath ? { local_epub_path: currentLocalPath } : {}),
              });
              renderNoteLinkRow();
              loadBookStudyState().then(() => {
                renderBookQuotesList();
                renderBookActionsList();
              });
              promptUploadAfterNoteLink(it.title);
              new Notice(`Linked note ${it.title}`);
            },
            emptyText: () => "No matching vault notes found.",
          });
          setTimeout(() => nCombo.focus(), 20);
        }
      };

      renderFileLinkRow();
      renderNoteLinkRow();

      // --- INFINITE QUOTES SECTION (+ Add Quote composer + tactile quote blocks!) ---
      const quotesSec = body.createDiv({ cls: "at-book-study-section at-book-quotes-section", attr: { "data-book-section": "quotes" } });
      const quotesHead = quotesSec.createDiv({ cls: "at-book-sec-head" });
      const quotesHeadLeft = quotesHead.createDiv({ cls: "at-book-sec-title-wrap" });
      quotesHeadLeft.createSpan({ cls: "at-lib-field-lbl", text: "Quotes" });
      const quotesCountBadge = quotesHeadLeft.createSpan({ cls: "at-taskfeed-count", text: "0" });
      const toggleAddQuoteBtn = quotesHead.createEl("button", {
        cls: "at-mini-btn active at-book-add-quote-btn",
        attr: { type: "button", "data-action": "toggle-add-quote", "aria-expanded": "false" },
      });
      setAtButtonContent(toggleAddQuoteBtn, "plus", "Add Quote", { size: 11.5 });

      const quoteComposerHost = quotesSec.createDiv({ cls: "at-book-quote-composer-host" });
      const quotesListHost = quotesSec.createDiv({ cls: "at-book-quotes-list" });

      // --- ACTION ITEMS SECTION (Synced with Book Note ### ⚡ Action Items & Today's Tasks!) ---
      const actionsSec = body.createDiv({ cls: "at-book-study-section at-book-actions-section", attr: { "data-book-section": "actions" } });
      const actionsHead = actionsSec.createDiv({ cls: "at-book-sec-head" });
      const actionsHeadLeft = actionsHead.createDiv({ cls: "at-book-sec-title-wrap" });
      actionsHeadLeft.createSpan({ cls: "at-lib-field-lbl", text: "Action Items" });
      const actionsCountBadge = actionsHeadLeft.createSpan({ cls: "at-taskfeed-count", text: "0" });
      const toggleAddActBtn = actionsHead.createEl("button", {
        cls: "at-mini-btn at-book-add-action-btn",
        attr: { type: "button", "data-action": "toggle-add-action", "aria-expanded": "false" },
      });
      setAtButtonContent(toggleAddActBtn, "task", "Add Action", { size: 11.5 });
      const actionComposerHost = actionsSec.createDiv({ cls: "at-book-action-composer-host" });
      const actionsListHost = actionsSec.createDiv({ cls: "at-book-actions-list" });

      const buildLiveBookMeta = () =>
        Object.assign({}, book, {
          title: titleInp.value.trim() || book.title,
          author: authorInp.value.trim() || book.author,
          local_path: currentLocalPath || book.local_path || "",
          local_epub_path: currentLocalPath || book.local_epub_path || "",
          vault_note_path: currentNotePath || book.vault_note_path || "",
        });

      let mergedBookQuotes = [];
      let mergedBookActions = [];

      const loadBookStudyState = async () => {
        const rsEntry = this._cachedData?.readingState?.books?.[book.slug] || {};
        const rsHls = Array.isArray(rsEntry.highlights) ? rsEntry.highlights : [];
        const rsActs = Array.isArray(rsEntry.actionItems) ? rsEntry.actionItems : [];
        let noteQuotes = [];
        let noteActions = [];
        let noteDesc = "";

        if (currentNotePath) {
          const nf = this.app.vault.getAbstractFileByPath(currentNotePath);
          if (nf) {
            const md = await this.app.vault.cachedRead(nf).catch(() => "");
            if (md) {
              if (typeof EPUB_CORE.parseBookNoteQuotes === "function") noteQuotes = EPUB_CORE.parseBookNoteQuotes(md);
              if (typeof EPUB_CORE.parseBookActionItems === "function") noteActions = EPUB_CORE.parseBookActionItems(md);
              const dm = md.match(/^##\s+Description[ \t]*(?:\n|$)([\s\S]*?)(?=^#{1,6}\s+|$(?![\s\S]))/m);
              if (dm) noteDesc = dm[1].trim();
            }
          }
        }
        // Hydrate summary from Book Note ## Description if book record description is empty
        if (noteDesc && descTa && !descTa.value.trim()) {
          descTa.value = noteDesc;
          book.description = noteDesc;
          renderSummaryCard();
        }

        // Merge & dedupe quotes (reading-state + Book Note — truly infinite!)
        const qList = [];
        const qSeen = new Set();
        const pushQ = (q) => {
          const clean = EPUB_CORE.cleanQuoteDisplayText(q?.text || "");
          if (!clean) return;
          const key = clean.toLowerCase();
          if (qSeen.has(key)) {
            const ex = qList.find((x) => x.normKey === key);
            if (ex) {
              if (!ex.note && q.note) ex.note = q.note;
              if (!ex.chapterLabel && (q.chapterLabel || q.chapterTitle)) ex.chapterLabel = q.chapterLabel || q.chapterTitle;
              if (q.isActionItem) {
                ex.isActionItem = true;
                ex.actionText = q.actionText || ex.actionText;
              }
            }
            return;
          }
          qSeen.add(key);
          qList.push({
            id: q.id || "",
            text: clean,
            normKey: key,
            chapterLabel: String(q.chapterTitle || q.chapterLabel || "").trim(),
            note: EPUB_CORE.cleanQuoteDisplayText(q.note || ""),
            color: q.color || "amber",
            isActionItem: Boolean(q.isActionItem),
            actionText: String(q.actionText || "").trim(),
          });
        };
        for (const h of rsHls) pushQ(h);
        for (const nq of noteQuotes) pushQ(nq);
        mergedBookQuotes = qList;

        // Merge & dedupe action items (Book Note + reading-state + promoted highlights)
        const aList = [];
        const aSeen = new Set();
        const pushA = (a) => {
          const clean = String(a?.cleanText || a?.text || "").trim();
          if (!clean) return;
          const key = clean.toLowerCase();
          if (aSeen.has(key)) {
            const ex = aList.find((x) => x.normKey === key);
            if (ex && a.lineIndex !== undefined && ex.lineIndex === undefined) {
              ex.lineIndex = a.lineIndex;
              ex.rawLine = a.rawLine;
              ex.done = Boolean(a.done);
            }
            return;
          }
          aSeen.add(key);
          aList.push({
            id: a.id || "",
            text: a.text || clean,
            cleanText: clean,
            normKey: key,
            done: Boolean(a.done),
            dueDate: a.dueDate || "",
            quoteSnippet: a.quoteSnippet || a.quoteText || "",
            highlightId: a.highlightId || "",
            lineIndex: a.lineIndex,
            rawLine: a.rawLine || "",
          });
        };
        for (const na of noteActions) pushA(na);
        for (const ra of rsActs) pushA(ra);
        for (const h of rsHls) {
          if (h && h.isActionItem) {
            pushA({
              text: h.actionText || h.text,
              cleanText: h.actionText || h.text,
              done: Boolean(h.actionDone),
              quoteText: h.text,
              highlightId: h.id,
            });
          }
        }
        mergedBookActions = aList;
      };

      const renderBookActionsList = () => {
        if (!actionsListHost.isConnected) return;
        actionsListHost.empty();
        const openCnt = mergedBookActions.filter((a) => !a.done).length;
        actionsCountBadge.setText(String(mergedBookActions.length));
        actionsCountBadge.setAttribute(
          "title",
          `${openCnt} open · ${mergedBookActions.length - openCnt} completed`
        );
        if (mergedBookActions.length === 0) {
          actionsListHost.createDiv({
            cls: "at-book-study-empty",
            text: "No action items yet — turn any quote into an action item or add one above.",
          });
          return;
        }
        for (const item of mergedBookActions) {
          const row = actionsListHost.createDiv({ cls: `at-book-action-item${item.done ? " is-done" : ""}` });
          const chk = row.createEl("button", {
            cls: `at-book-action-chk${item.done ? " is-checked" : ""}`,
            attr: {
              type: "button",
              role: "checkbox",
              "aria-checked": item.done ? "true" : "false",
              "aria-label": item.done ? "Mark action incomplete" : "Complete action item",
            },
          });
          if (item.done) mountAtIcon(chk, "check", { size: 10.5 });
          chk.addEventListener("click", async () => {
            const nextDone = await this.plugin.toggleBookActionItem(buildLiveBookMeta(), item);
            item.done = nextDone;
            renderBookActionsList();
          });
          const bodyCol = row.createDiv({ cls: "at-book-action-body" });
          bodyCol.createDiv({ cls: "at-book-action-text", text: item.cleanText });
          if (item.quoteSnippet || item.dueDate) {
            const metaLine = bodyCol.createDiv({ cls: "at-book-action-meta" });
            if (item.dueDate) metaLine.createSpan({ cls: "at-book-action-due-tag", text: `Due ${item.dueDate}` });
            if (item.quoteSnippet) metaLine.createSpan({ cls: "at-book-action-quote-ref", text: `“${item.quoteSnippet}”` });
          }
        }
      };

      const renderBookQuotesList = () => {
        if (!quotesListHost.isConnected) return;
        quotesListHost.empty();
        quotesCountBadge.setText(String(mergedBookQuotes.length));
        if (mergedBookQuotes.length === 0) {
          quotesListHost.createDiv({
            cls: "at-book-study-empty",
            text: "No quotes saved yet — click + Add Quote to start an infinite quote stream.",
          });
          return;
        }
        for (const qItem of mergedBookQuotes) {
          const qColor = _normalizeHlColor(qItem.color);
          const blk = quotesListHost.createDiv({
            cls: `at-book-quote-block hl-${qColor}`,
            attr: { "data-hl-color": qColor },
          });
          blk.createDiv({ cls: "at-book-quote-text", text: `“${qItem.text}”` });
          if (qItem.note) {
            blk.createDiv({ cls: "at-book-quote-note", text: qItem.note });
          }
          if (qItem.isActionItem) {
            const ab = blk.createDiv({ cls: "at-hl-action-badge" });
            mountAtIcon(ab, "task", { size: 10.5, accent: true });
            ab.createSpan({
              text: qItem.actionText && qItem.actionText !== qItem.text ? `Action: ${qItem.actionText}` : "Action Item",
            });
          }
          const foot = blk.createDiv({ cls: "at-book-quote-foot" });
          foot.createSpan({ cls: "at-book-quote-meta", text: qItem.chapterLabel || "Quote" });
          const acts = foot.createDiv({ cls: "at-book-quote-acts" });

          const inlineActHost = blk.createDiv({ cls: "at-book-quote-inline-act" });
          const actBtn = acts.createEl("button", {
            cls: "at-sec-link at-book-quote-act-btn is-accent",
            text: qItem.isActionItem ? "+ Action" : "Action Item",
            attr: { type: "button", "data-action": "quote-to-action", title: "Turn quote into a Book Action Item" },
          });
          actBtn.addEventListener("click", () => {
            if (inlineActHost.childElementCount > 0) {
              inlineActHost.empty();
              return;
            }
            const form = inlineActHost.createDiv({ cls: "at-hl-inline-action-form" });
            const inp = form.createEl("input", {
              cls: "at-lib-dlg-inp",
              type: "text",
              placeholder: "Action item from this quote…",
            });
            inp.value = qItem.text.length > 96 ? `${qItem.text.slice(0, 93).trim()}…` : qItem.text;
            const controls = form.createDiv({ cls: "at-hl-inline-action-ctrls" });
            let dueOn = true;
            const dueB = controls.createEl("button", {
              cls: "at-due-today-pill is-on",
              text: "Due Today",
              attr: { type: "button", "aria-pressed": "true" },
            });
            dueB.addEventListener("click", () => {
              dueOn = !dueOn;
              dueB.toggleClass("is-on", dueOn);
              dueB.setAttribute("aria-pressed", dueOn ? "true" : "false");
            });
            const saveB = controls.createEl("button", { cls: "at-mini-btn active", text: "Add", attr: { type: "button" } });
            const cancelB = controls.createEl("button", { cls: "at-sec-link", text: "Cancel", attr: { type: "button" } });
            cancelB.addEventListener("click", () => inlineActHost.empty());
            const commit = async () => {
              const val = inp.value.trim();
              if (!val) return;
              saveB.disabled = true;
              try {
                const res = await this.plugin.createActionItemFromHighlight(buildLiveBookMeta(), {
                  actionText: val,
                  quoteText: qItem.text,
                  chapterLabel: qItem.chapterLabel,
                  highlightId: qItem.id,
                  scheduleToday: dueOn,
                });
                if (res?.notePath && !currentNotePath) {
                  currentNotePath = res.notePath;
                  book.vault_note_path = res.notePath;
                  renderNoteLinkRow();
                }
                qItem.isActionItem = true;
                qItem.actionText = val;
                inlineActHost.empty();
                await loadBookStudyState();
                renderBookQuotesList();
                renderBookActionsList();
              } finally {
                saveB.disabled = false;
              }
            };
            saveB.addEventListener("click", commit);
            inp.addEventListener("keydown", (ev) => {
              if (ev.key === "Enter") {
                ev.preventDefault();
                commit();
              } else if (ev.key === "Escape") {
                inlineActHost.empty();
              }
            });
            setTimeout(() => {
              inp.focus();
              inp.select();
              inp.scrollLeft = 0;
            }, 20);
          });

          const copyBtn = acts.createEl("button", { cls: "at-sec-link at-book-quote-act-btn", text: "Copy", attr: { type: "button" } });
          copyBtn.addEventListener("click", async () => {
            try {
              await navigator.clipboard?.writeText(qItem.text);
              new Notice("Quote copied.");
            } catch (_) {}
          });

          const cardBtn = acts.createEl("button", { cls: "at-sec-link at-book-quote-act-btn", text: "Card", attr: { type: "button" } });
          cardBtn.addEventListener("click", () => {
            this.plugin.exportQuoteCardPng(qItem.text, book.title, book.author, book.slug);
          });

          const delBtn = acts.createEl("button", {
            cls: "at-sec-link at-link-danger at-book-quote-act-btn",
            text: "Delete",
            attr: { type: "button" },
          });
          delBtn.addEventListener("click", async () => {
            await this.plugin.removeQuoteFromBook(buildLiveBookMeta(), qItem);
            await loadBookStudyState();
            renderBookQuotesList();
            new Notice("Quote removed.");
          });
        }
      };

      // + Add Quote inline composer (infinite rapid entry)
      let quoteComposerOpen = false;
      toggleAddQuoteBtn.addEventListener("click", () => {
        quoteComposerOpen = !quoteComposerOpen;
        toggleAddQuoteBtn.setAttribute("aria-expanded", quoteComposerOpen ? "true" : "false");
        quoteComposerHost.empty();
        if (!quoteComposerOpen) return;

        const comp = quoteComposerHost.createDiv({ cls: "at-book-quote-composer" });
        const qTa = comp.createEl("textarea", {
          cls: "at-lib-dlg-ta",
          attr: { rows: "3", placeholder: "Paste or write a favorite quote… (Cmd/Ctrl+Enter to add)" },
        });
        const metaRow = comp.createDiv({ cls: "at-book-meta-grid" });
        const chInp = metaRow.createEl("input", {
          cls: "at-lib-dlg-inp",
          type: "text",
          placeholder: "Chapter / Page (optional)",
        });
        const noteInp = metaRow.createEl("input", {
          cls: "at-lib-dlg-inp",
          type: "text",
          placeholder: "Margin note (optional)",
        });
        const foot = comp.createDiv({ cls: "at-book-composer-foot" });
        const cancelB = foot.createEl("button", { cls: "at-sec-link", text: "Cancel", attr: { type: "button" } });
        cancelB.addEventListener("click", () => {
          quoteComposerOpen = false;
          toggleAddQuoteBtn.setAttribute("aria-expanded", "false");
          quoteComposerHost.empty();
        });
        const addQB = foot.createEl("button", {
          cls: "at-action-btn accent",
          text: "Add Quote",
          attr: { type: "button", "data-action": "submit-book-quote" },
        });
        const commitQuote = async () => {
          const txt = qTa.value.trim();
          if (!txt) {
            qTa.focus();
            return;
          }
          addQB.disabled = true;
          try {
            const added = await this.plugin.addQuoteToBook(buildLiveBookMeta(), {
              text: txt,
              chapterTitle: chInp.value.trim(),
              note: noteInp.value.trim(),
            });
            if (added?.notePath && !currentNotePath) {
              currentNotePath = added.notePath;
              book.vault_note_path = added.notePath;
              renderNoteLinkRow();
            }
            qTa.value = "";
            noteInp.value = "";
            await loadBookStudyState();
            renderBookQuotesList();
            new Notice("Quote block added.");
            qTa.focus();
          } finally {
            addQB.disabled = false;
          }
        };
        addQB.addEventListener("click", commitQuote);
        qTa.addEventListener("keydown", (ev) => {
          if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
            ev.preventDefault();
            commitQuote();
          }
        });
        setTimeout(() => qTa.focus(), 20);
      });

      // + Add Action Item inline composer
      let actionComposerOpen = false;
      toggleAddActBtn.addEventListener("click", () => {
        actionComposerOpen = !actionComposerOpen;
        toggleAddActBtn.setAttribute("aria-expanded", actionComposerOpen ? "true" : "false");
        actionComposerHost.empty();
        if (!actionComposerOpen) return;

        const comp = actionComposerHost.createDiv({ cls: "at-book-action-composer" });
        const inp = comp.createEl("input", {
          cls: "at-lib-dlg-inp",
          type: "text",
          placeholder: "Concrete action item to apply from this book…",
        });
        const foot = comp.createDiv({ cls: "at-book-composer-foot" });
        let dueToday = true;
        const dueBtn = foot.createEl("button", {
          cls: "at-due-today-pill is-on",
          text: "Due Today",
          attr: { type: "button", "aria-pressed": "true" },
        });
        dueBtn.addEventListener("click", () => {
          dueToday = !dueToday;
          dueBtn.toggleClass("is-on", dueToday);
          dueBtn.setAttribute("aria-pressed", dueToday ? "true" : "false");
        });
        const cancelB = foot.createEl("button", { cls: "at-sec-link", text: "Cancel", attr: { type: "button" } });
        cancelB.addEventListener("click", () => {
          actionComposerOpen = false;
          toggleAddActBtn.setAttribute("aria-expanded", "false");
          actionComposerHost.empty();
        });
        const addAB = foot.createEl("button", {
          cls: "at-action-btn accent",
          text: "Add",
          attr: { type: "button", "data-action": "submit-book-action" },
        });
        const commitAction = async () => {
          const val = inp.value.trim();
          if (!val) {
            inp.focus();
            return;
          }
          addAB.disabled = true;
          try {
            const res = await this.plugin.createActionItemFromHighlight(buildLiveBookMeta(), {
              actionText: val,
              scheduleToday: dueToday,
            });
            if (res?.notePath && !currentNotePath) {
              currentNotePath = res.notePath;
              book.vault_note_path = res.notePath;
              renderNoteLinkRow();
            }
            inp.value = "";
            await loadBookStudyState();
            renderBookActionsList();
            inp.focus();
          } finally {
            addAB.disabled = false;
          }
        };
        addAB.addEventListener("click", commitAction);
        inp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            commitAction();
          }
        });
        setTimeout(() => inp.focus(), 20);
      });

      // Async hydrate quotes & action items from reading-state + linked Book Note
      loadBookStudyState().then(() => {
        renderBookQuotesList();
        renderBookActionsList();
      });

      // Next in Series hint if book is in a series
      const nextInSeries = typeof CORE.getNextBookInSeries === "function" ? CORE.getNextBookInSeries(book, allBooks) : null;
      if (nextInSeries) {
        const nextRow = body.createDiv({ cls: "at-book-detail-next-row" });
        nextRow.createSpan({ cls: "at-panel-meta", text: "NEXT IN SERIES" });
        const openNextB = nextRow.createEl("button", {
          cls: "at-sec-link",
          text: `${nextInSeries.seriesIndex ? `#${nextInSeries.seriesIndex} · ` : ""}${nextInSeries.title} →`,
          attr: { type: "button" },
        });
        openNextB.addEventListener("click", () => {
          _closeAndRemoveDialog(dialog);
          this.openLibraryBook(nextInSeries);
        });
      }

      // --- PROGRESSIVE DISCLOSURE: Series, Tags, Description, Publisher, ISBN, Cover Path & Lists ---
      const advDetails = body.createEl("details", { cls: "at-book-advanced-details" });
      if (lockedSet.size > 0) advDetails.open = true;
      const advSum = advDetails.createEl("summary", { cls: "at-book-advanced-sum" });
      const advSumLeft = advSum.createDiv({ cls: "at-book-advanced-sum-left" });
      mountAtIcon(advSumLeft, "chevron-right", { size: 12, cls: "at-book-adv-caret" });
      advSumLeft.createSpan({ text: "Series, Tags & Field Locks" });
      const advLockBadge = advSum.createSpan({ cls: "at-taskfeed-count at-book-adv-lock-badge" });
      syncAdvLockBadge = () => {
        if (lockedSet.size > 0) {
          advLockBadge.style.display = "";
          advLockBadge.setText(`${lockedSet.size} locked`);
        } else {
          advLockBadge.style.display = "none";
          advLockBadge.setText("");
        }
      };
      syncAdvLockBadge();
      const advBody = advDetails.createDiv({ cls: "at-book-advanced-body" });

      const fieldsGrid = advBody.createDiv({ cls: "at-book-meta-grid" });

      const seriesField = fieldsGrid.createDiv({ cls: "at-lib-field" });
      makeFieldHead(seriesField, "Series", "series");
      const seriesInp = seriesField.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "text",
        placeholder: "e.g., Foundation",
        attr: { "data-field": "series" },
      });
      seriesInp.value = book.series || "";

      const idxField = fieldsGrid.createDiv({ cls: "at-lib-field" });
      makeFieldHead(idxField, "Book #", "seriesIndex");
      const idxInp = idxField.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "number",
        placeholder: "1",
        attr: { step: "0.5", min: "0", "data-field": "seriesIndex" },
      });
      idxInp.value = book.seriesIndex !== null && book.seriesIndex !== undefined ? String(book.seriesIndex) : "";

      const tagsField = fieldsGrid.createDiv({ cls: "at-lib-field span-2" });
      makeFieldHead(tagsField, "Tags", "tags");
      const tagsInp = tagsField.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "text",
        placeholder: "strategy, philosophy, classics",
        attr: { "data-field": "tags" },
      });
      tagsInp.value = Array.isArray(book.tags) ? book.tags.join(", ") : "";

      const pubField = fieldsGrid.createDiv({ cls: "at-lib-field" });
      makeFieldHead(pubField, "Publisher", "publisher");
      const pubInp = pubField.createEl("input", { cls: "at-lib-dlg-inp", type: "text", attr: { "data-field": "publisher" } });
      pubInp.value = book.publisher || "";

      const isbnField = fieldsGrid.createDiv({ cls: "at-lib-field" });
      makeFieldHead(isbnField, "ISBN", "isbn");
      isbnInp = isbnField.createEl("input", { cls: "at-lib-dlg-inp", type: "text", attr: { "data-field": "isbn" } });
      isbnInp.value = book.isbn || "";

      const descField = fieldsGrid.createDiv({ cls: "at-lib-field span-2" });
      makeFieldHead(descField, "Description", "description");
      descTa = descField.createEl("textarea", {
        cls: "at-lib-dlg-ta",
        attr: { rows: "3", placeholder: "Short synopsis or note…", "data-field": "description" },
      });
      descTa.value = book.description || "";
      descTa.addEventListener("input", () => {
        book.description = descTa.value;
        renderSummaryCard();
      });

      const covPathField = fieldsGrid.createDiv({ cls: "at-lib-field span-2" });
      makeFieldHead(covPathField, "Cover Path / URL", "cover_path");
      covUrlInp = covPathField.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "text",
        placeholder: "assets/book-covers/... or image URL",
        attr: { "data-field": "cover_path" },
      });
      covUrlInp.value = currentCoverPath;
      covUrlInp.addEventListener("input", () => {
        currentCoverPath = covUrlInp.value.trim();
        renderPreview();
      });

      // Custom Reading Lists Assignment Chips inside Advanced
      const shelvesField = advBody.createDiv({ cls: "at-lib-field" });
      shelvesField.createEl("label", { text: "Reading Lists" });
      const shelvesChips = shelvesField.createDiv({ cls: "at-book-shelves-chips" });
      const customShelfNames = Array.from(
        new Set([...Object.keys(this.getCustomShelvesMap()), ...Array.from(selectedShelves)])
      ).sort((a, b) => a.localeCompare(b));

      const renderShelfChips = () => {
        shelvesChips.empty();
        for (const sname of customShelfNames) {
          const active = selectedShelves.has(sname);
          const chip = shelvesChips.createEl("button", {
            cls: `at-shelf-assign-chip${active ? " active" : ""}`,
            text: sname,
            attr: { type: "button", "aria-pressed": active ? "true" : "false", "data-shelf-chip": sname },
          });
          chip.addEventListener("click", () => {
            if (selectedShelves.has(sname)) selectedShelves.delete(sname);
            else selectedShelves.add(sname);
            renderShelfChips();
          });
        }
      };
      renderShelfChips();

      const quickListRow = shelvesField.createDiv({ cls: "at-book-quick-list-row" });
      const quickListInp = quickListRow.createEl("input", {
        cls: "at-lib-dlg-inp",
        type: "text",
        placeholder: "Add to new reading list…",
        attr: { "aria-label": "Add book to new reading list" },
      });
      const quickListBtn = quickListRow.createEl("button", { cls: "at-mini-btn", text: "+ List", attr: { type: "button" } });
      const addQuickList = () => {
        const name = quickListInp.value.trim();
        if (!name) return;
        if (!customShelfNames.includes(name)) customShelfNames.push(name);
        selectedShelves.add(name);
        quickListInp.value = "";
        renderShelfChips();
      };
      quickListBtn.addEventListener("click", addQuickList);
      quickListInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          addQuickList();
        }
      });

      // Multi-Source Metadata Enrichment (Google Books + Open Library Search & Works + Wikipedia, honors lockedFields!)
      enrichBtn.addEventListener("click", async () => {
        if (this.plugin.settings?.libraryOnlineMetadata === false) {
          showEnrichStatus("Online metadata enrichment is off in Settings → Library.", "warn");
          new Notice("Online metadata enrichment is disabled in Settings.");
          return;
        }
        const qTitle = titleInp.value.trim() || book.title || "";
        const qAuthor = authorInp.value.trim() || book.author || "";
        const qIsbn = isbnInp.value.trim() || book.isbn || "";
        if (!qTitle && !qIsbn) {
          showEnrichStatus("Enter a book title before fetching metadata.", "warn");
          return;
        }
        if (typeof window !== "undefined" && window.__harness?.offline) {
          showEnrichStatus("Offline — book metadata APIs unavailable.", "error");
          new Notice("Offline — could not reach book metadata APIs.");
          return;
        }
        enrichBtn.disabled = true;
        setAtButtonContent(enrichBtn, "sync", "Fetching…", { size: 12 });
        showEnrichStatus("Searching Apple Books, Open Library & Wikipedia…", "info");

        try {
          const apiRes = await this.plugin.fetchBookMetadataFromApis({
            title: qTitle,
            author: qAuthor,
            isbn: qIsbn,
          });
          const parsed = apiRes?.metadata || null;
          if (!parsed) {
            const msg = apiRes?.error || "No online metadata match found.";
            showEnrichStatus(msg, "warn");
            new Notice(msg);
            return;
          }

          const currentDraft = {
            title: titleInp.value.trim(),
            author: authorInp.value.trim(),
            series: seriesInp.value.trim(),
            seriesIndex: idxInp.value !== "" ? Number(idxInp.value) : null,
            category: catSel.value === "__new__" ? newCatInp.value.trim() : catSel.value,
            tags: tagsInp.value.split(",").map((t) => t.trim()).filter(Boolean),
            publisher: pubInp.value.trim(),
            isbn: isbnInp.value.trim(),
            description: descTa.value.trim(),
            cover_path: covUrlInp.value.trim(),
            lockedFields: Array.from(lockedSet),
          };
          const diff = CORE.diffEnrichedBookMetadata(currentDraft, parsed, Array.from(lockedSet));
          const m = diff.merged;

          titleInp.value = m.title || "";
          authorInp.value = m.author || "";
          seriesInp.value = m.series || "";
          idxInp.value = m.seriesIndex !== null && m.seriesIndex !== undefined ? String(m.seriesIndex) : "";
          tagsInp.value = Array.isArray(m.tags) ? m.tags.join(", ") : "";
          pubInp.value = m.publisher || "";
          isbnInp.value = m.isbn || "";
          descTa.value = m.description || "";
          book.description = m.description || "";
          renderSummaryCard();
          if (m.category && !lockedSet.has("category")) {
            if (!Array.from(catSel.options).some((o) => o.value === m.category)) {
              const opt = document.createElement("option");
              opt.value = m.category;
              opt.textContent = m.category;
              catSel.insertBefore(opt, catSel.lastElementChild);
            }
            catSel.value = m.category;
          }
          if (m.cover_path && !lockedSet.has("cover_path")) {
            currentCoverPath = m.cover_path;
            covUrlInp.value = m.cover_path;
            renderPreview();
          }

          if (diff.updatedFields.includes("description") && m.description) {
            await syncBookDescriptionToNote(m.description);
          }

          if (diff.updatedFields.some((f) => ["series", "seriesIndex", "tags", "publisher", "isbn", "description"].includes(f))) {
            advDetails.open = true;
          }

          const parts = [];
          if (diff.updatedFields.length > 0) parts.push(`Updated ${diff.updatedFields.join(", ")}`);
          else parts.push("Already up to date");
          if (diff.skippedLocked.length > 0) parts.push(`Kept locked: ${diff.skippedLocked.join(", ")}`);
          const summary = parts.join(" · ");
          showEnrichStatus(summary, diff.updatedFields.length > 0 ? "ok" : "info");
          new Notice(summary);
        } catch (err) {
          const msg = err?.name === "AbortError" ? "Metadata lookup timed out." : `Metadata APIs unavailable (${err?.message || "offline"}).`;
          showEnrichStatus(msg, "error");
          new Notice(msg);
        } finally {
          enrichBtn.disabled = false;
          setAtButtonContent(enrichBtn, "download", "Fetch Metadata", { size: 12, accent: true });
        }
      });

      // Footer — Remove / Hide (left) + Cancel / Save Changes (right)
      const foot = frame.createDiv({ cls: "at-lib-dlg-foot split at-book-detail-foot" });
      const dangerLeft = foot.createDiv({ cls: "at-book-danger-actions" });

      const hideBtn = dangerLeft.createEl("button", {
        cls: "at-sec-link at-link-danger",
        text: "Hide from Library",
        attr: { type: "button", "data-action": "hide-book", title: "Hide this book from Library views (with Undo)" },
      });
      hideBtn.addEventListener("click", async () => {
        _closeAndRemoveDialog(dialog);
        await this.hideLibraryBook(book);
      });

      const deleteFileWrap = dangerLeft.createDiv({ cls: "at-book-del-confirm-wrap" });
      let delConfirmTimer = null;
      let delConfirming = false;
      syncDeleteFileBtn = () => {
        deleteFileWrap.empty();
        if (delConfirmTimer) {
          clearTimeout(delConfirmTimer);
          delConfirmTimer = null;
        }
        delConfirming = false;
        if (!currentLocalPath) {
          deleteFileWrap.style.display = "none";
          return;
        }
        deleteFileWrap.style.display = "inline-flex";
        const delBtn = deleteFileWrap.createEl("button", {
          cls: "at-sec-link at-link-danger",
          text: "Delete File",
          attr: { type: "button", "data-action": "delete-book-file", title: "Move local EPUB/PDF to system Trash" },
        });
        const cancelDel = deleteFileWrap.createEl("button", {
          cls: "at-sec-link at-book-del-abort",
          text: "Keep",
          attr: { type: "button" },
        });
        cancelDel.style.display = "none";
        const resetConfirm = () => {
          delConfirming = false;
          delBtn.removeClass("is-confirming");
          delBtn.setText("Delete File");
          cancelDel.style.display = "none";
          if (delConfirmTimer) {
            clearTimeout(delConfirmTimer);
            delConfirmTimer = null;
          }
        };
        cancelDel.addEventListener("click", resetConfirm);
        delBtn.addEventListener("click", async () => {
          if (!delConfirming) {
            delConfirming = true;
            delBtn.addClass("is-confirming");
            delBtn.setText("Confirm Trash?");
            cancelDel.style.display = "";
            delConfirmTimer = setTimeout(resetConfirm, 6000);
            return;
          }
          if (delConfirmTimer) clearTimeout(delConfirmTimer);
          delBtn.disabled = true;
          const ok = await this.trashLibraryBookFile(book, currentLocalPath);
          if (ok) _closeAndRemoveDialog(dialog);
          else {
            delBtn.disabled = false;
            resetConfirm();
          }
        });
      };
      syncDeleteFileBtn();

      const footRight = foot.createDiv({ cls: "at-top-actions" });
      const cancelB = footRight.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
      cancelB.addEventListener("click", () => _closeAndRemoveDialog(dialog));
      const saveB = footRight.createEl("button", { cls: "mod-cta", text: "Save Changes", attr: { type: "button" } });

      let saving = false;
      const commit = async () => {
        if (saving) return;
        saving = true;
        saveB.disabled = true;
        try {
          const nextTitle = titleInp.value.trim() || book.title;
          const nextAuthor = authorInp.value.trim();
          const chosenCat =
            catSel.value === "__new__"
              ? newCatInp.value.trim() || book.category || "Craft & Reference"
              : catSel.value;
          const nextTags = tagsInp.value
            .split(",")
            .map((t) => t.replace(/^#+/, "").trim())
            .filter(Boolean);
          const nextSeries = seriesInp.value.trim();
          const nextSeriesIdx = idxInp.value !== "" && Number.isFinite(Number(idxInp.value)) ? Number(idxInp.value) : null;
          let nextCover = covUrlInp.value.trim();
          if (/^https?:\/\//i.test(nextCover) && typeof this.plugin.fetchBookCover === "function" && this.app.vault.adapter?.basePath) {
            const downloaded = await this.plugin
              .fetchBookCover(book.slug, { title: nextTitle, author: nextAuthor, coverUrl: nextCover })
              .catch(() => "");
            if (downloaded) nextCover = downloaded;
          }
          const finDate =
            currentStatus === "finished"
              ? finDateInp.value || currentFinishedAt || (window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10))
              : currentFinishedAt;

          const updates = {
            title: nextTitle,
            author: nextAuthor,
            category: chosenCat,
            cover_path: nextCover,
            series: nextSeries,
            seriesIndex: nextSeriesIdx,
            tags: nextTags,
            publisher: pubInp.value.trim(),
            isbn: isbnInp.value.trim(),
            description: descTa.value.trim(),
            status: currentStatus,
            rating: currentRating,
            finished_at: finDate,
            color: currentBookColor,
            shelves: Array.from(selectedShelves),
            lockedFields: Array.from(lockedSet),
          };
          if (localPathModified) {
            updates.local_epub_path = currentLocalPath;
            updates.local_path = currentLocalPath;
            if (currentLocalPath) updates.format = currentFormat;
          }
          if (notePathModified) {
            updates.vault_note_path = currentNotePath;
          }

          await this.saveBookDetailUpdate(book, updates, Array.from(selectedShelves));
          _closeAndRemoveDialog(dialog);
          new Notice("Book updated.");
        } finally {
          saving = false;
          saveB.disabled = false;
        }
      };

      saveB.addEventListener("click", commit);
      for (const inp of [titleInp, authorInp, newCatInp]) {
        inp.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit();
          }
        });
      }

      _showModalDialog(dialog);
      setTimeout(() => {
        if (opts && opts.focusSection === "attach-file") {
          fileLinkRow.scrollIntoView({ behavior: "smooth", block: "center" });
          const attachTarget = fileLinkRow.querySelector('[data-action="attach-book-file"], [data-action="toggle-vault-file-picker"]');
          if (attachTarget && typeof attachTarget.focus === "function") attachTarget.focus();
        } else {
          titleInp.focus();
        }
      }, 30);
    }

    renderLibrary(shell, data) {
      const s = this.plugin.settings;
      const vp =
        typeof CORE.getVaultPaths === "function"
          ? CORE.getVaultPaths(this.app, s)
          : CORE.detectVaultPaths(this.app.vault.getMarkdownFiles().map((f) => f.path), s.vaultPaths);
      const nativeBooksPath = this.getNativeBooksPath(data);
      const booksDir = nativeBooksPath || vp.booksDir || "Books";
      const booksParent = booksDir.includes("/") ? booksDir.slice(0, booksDir.lastIndexOf("/")) : "";
      const shelfNotePath =
        (this.app.vault.getAbstractFileByPath(`${booksDir}/My Bookshelf.md`) && `${booksDir}/My Bookshelf.md`) ||
        (booksParent && this.app.vault.getAbstractFileByPath(`${booksParent}/My Bookshelf.md`) && `${booksParent}/My Bookshelf.md`) ||
        (this.app.vault.getAbstractFileByPath("My Bookshelf.md") && "My Bookshelf.md") ||
        `${booksDir}/My Bookshelf.md`;

      const bookSnap = data.snapshots["Books-Library"] || data.snapshots["Grimoire-Library"] || { fm: {}, body: "" };
      const catalog = data.booksCatalog || { books: [], categories: [] };

      // 100% Native Vault Discovery + Seamless Catalog Merge
      const listening = this.plugin._listening ??= createAtelierListening(this.plugin);
      const recordings = listening.items();
      const recordingMap = new Map(recordings.map(b=>[b.linkId,b]));
      const allBooksWithHidden = atelierAudioCatalog(this.getMergedLibraryBooks(data, { includeHidden: true }), recordings);
      const remoteBooks = allBooksWithHidden.filter((b) => !b.hidden);
      const hiddenBooks = allBooksWithHidden.filter((b) => b.hidden === true);
      this.queueLocalEpubMetaScan(remoteBooks.filter(b=>!b.audioOnly), data);

      const pinnedSlugs = new Set(Array.isArray(s.pinnedBookSlugs) ? s.pinnedBookSlugs : []);

      const curYear = window.moment ? window.moment().year() : new Date().getFullYear();
      const todayStr = window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
      const yearlyGoal = Math.max(1, Math.round(Number(s.readingGoalYearly) || 12));
      const rLog = atelierCombinedReadingLog(data.readingState?.readingLog, listening.seconds);
      const rStats = CORE.computeReadingStats(rLog,todayStr);
      const allHighlights = [...(data.allHighlights || []), ...atelierAudioHighlights(recordings)];

      const analytics =
        typeof CORE.computeReadingAnalytics === "function"
          ? CORE.computeReadingAnalytics(remoteBooks, { ...data.readingState, readingLog:rLog }, curYear, yearlyGoal, { todayStr })
          : {
              year: curYear,
              goal: yearlyGoal,
              finishedThisYear: 0,
              finishedTotal: 0,
              goalPct: 0,
              totalHighlights: allHighlights.length,
              totalMinutesYear: 0,
              streakDays: rStats.streakDays || 0,
              localCount: remoteBooks.filter((b) => b.downloaded).length,
              totalBooks: remoteBooks.length,
              seriesCount: 0,
              recentFinished: [],
            };

      // Calm Editorial Header + Single-Line Metrics Ribbon (zero chunky 90px box, zero duplicate buttons!)
      const sec = shell.createDiv({ cls: "at-sec-head at-books-head" });
      const titleGroup = sec.createDiv({ cls: "at-books-head-lead" });
      titleGroup.createEl("h2", { cls: "at-sec-title", text: "Books" });

      // Slim Single-Line Editorial Metrics Ribbon (Goal · Minutes · Streak · Local)

      const last7Vals = [];
      const last7Labels = [];
      for (let i = 6; i >= 0; i--) {
        const d = window.moment().subtract(i, "days");
        const k = d.format("YYYY-MM-DD");
        const m = Math.max(0, Math.round(Number(rLog[k] || 0)));
        last7Vals.push(m);
        last7Labels.push(`${d.format("ddd")}: ${m}m`);
      }
      const hasWeekActivity = last7Vals.some((v) => v > 0);

      if (remoteBooks.length > 0 || data.books.length > 0) {
        const ribbon = titleGroup.createDiv({
          cls: "at-lib-analytics-bar at-lib-metrics-ribbon",
          attr: { role: "region", "aria-label": "Reading metrics" },
        });

        // Inline Yearly Goal Pill (.at-lib-kpi-goal)
        const goalSeg = ribbon.createDiv({ cls: "at-lib-ribbon-item at-lib-kpi-goal" });
        goalSeg.createSpan({ cls: "at-lib-ribbon-val", text: `${analytics.finishedThisYear} / ${analytics.goal}` });
        const goalEditBtn = goalSeg.createEl("button", {
          cls: "at-lib-kpi-lbl is-editable",
          text: `${analytics.year} Goal`,
          attr: { type: "button", title: "Click to update yearly reading goal" },
        });
        const goalTrack = goalSeg.createDiv({ cls: "at-lib-goal-track" });
        const goalFill = goalTrack.createDiv({ cls: "at-lib-goal-fill" });
        goalFill.style.width = `${analytics.goalPct}%`;
        goalEditBtn.addEventListener("click", () => {
          if (goalSeg.querySelector(".at-lib-goal-inp")) return;
          const inp = goalSeg.createEl("input", {
            cls: "at-lib-goal-inp",
            type: "number",
            attr: { min: "1", max: "365", "aria-label": "Yearly reading goal" },
          });
          inp.value = String(analytics.goal);
          goalEditBtn.style.display = "none";
          const commitGoal = async () => {
            const val = Math.max(1, Math.min(365, Math.round(Number(inp.value) || analytics.goal)));
            s.readingGoalYearly = val;
            await this.plugin.saveSettings();
            this.render({ preserveScroll: true });
          };
          inp.addEventListener("keydown", (e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitGoal();
            } else if (e.key === "Escape") {
              inp.remove();
              goalEditBtn.style.display = "";
            }
          });
          inp.addEventListener("blur", commitGoal);
          inp.focus();
          inp.select();
        });

        if (rStats.todayMin > 0 || rStats.streakDays > 0 || hasWeekActivity || analytics.totalMinutesYear > 0) {
          ribbon.createSpan({ cls: "at-lib-ribbon-dot", text: "·", attr: { "aria-hidden": "true" } });
          const pill = ribbon.createSpan({ cls: "at-momentum-pill" });
          const bits = [];
          const timeLbl =
            analytics.totalMinutesYear >= 60
              ? `${(analytics.totalMinutesYear / 60).toFixed(1)}h`
              : `${Math.max(rStats.todayMin || 0, analytics.totalMinutesYear || 0)}m`;
          bits.push(timeLbl);
          const heard=Math.floor((listening.seconds[todayStr] || 0)/60);
          if(heard) bits.push(heard+"m listened today");
          if (rStats.streakDays > 0) bits.push(`${rStats.streakDays}d streak`);
          pill.createSpan({ text: bits.join(" · ") });
          const barSvg = CORE.buildSvgMiniBars(last7Vals, {
            width: 44,
            height: 12,
            maxVal: Math.max(30, ...last7Vals),
            labels: last7Labels,
          });
          mountSvgMarkup(pill, barSvg);
        }

        ribbon.createSpan({ cls: "at-lib-ribbon-dot", text: "·", attr: { "aria-hidden": "true" } });
        const localBtn = ribbon.createEl("button", {
          cls: "at-lib-ribbon-btn",
          text: `${analytics.localCount} Local`,
          attr: { type: "button" },
        });
        localBtn.addEventListener("click", () => {
          this.libFilter = "downloaded";
          this.libCategory = "all";
          this.libQuery = "";
          this.render({ preserveScroll: false });
        });
      } else if (rStats.todayMin > 0 || rStats.streakDays > 0 || hasWeekActivity) {
        const pill = titleGroup.createSpan({ cls: "at-momentum-pill" });
        const bits = [];
        if (rStats.todayMin > 0) bits.push(`${rStats.todayMin}m today`);
        if (rStats.streakDays > 0) bits.push(`${rStats.streakDays}d streak`);
        pill.createSpan({ text: bits.join(" · ") });
        mountSvgMarkup(pill, CORE.buildSvgMiniBars(last7Vals, { width: 44, height: 12, maxVal: Math.max(30, ...last7Vals), labels: last7Labels }));
      }

      // Header Actions — Quiet Bookshelf Note link (hidden direct BookDrop input preserved; + Add Book sits in canonical toolbar order on the stage bar)
      const headActs = sec.createDiv({ cls: "at-top-actions" });
      const directFileInp = _createReliableFileInput(headActs, {
        multiple: true,
        cls: "at-bookdrop-input",
      });
      directFileInp.addEventListener("change", async () => {
        if (directFileInp.files && directFileInp.files.length > 0) {
          await this.ingestBookDropFiles(directFileInp.files);
          directFileInp.value = "";
        }
      });

      const shelfBtn = headActs.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
      setAtButtonContent(shelfBtn, "arrow-right", "Bookshelf Note", { iconPos: "right", size: 12.5 });
      shelfBtn.addEventListener("click", () => this.openPath(shelfNotePath, true));

      // Helper: Bind external file BookDrop onto a container (ignores internal card drags)
      const bindBookDropZone = (containerEl) => {
        let dragDepth = 0;
        const isExternalFileDrag = (e) => {
          if (this._draggedBook) return false;
          const types = Array.from(e.dataTransfer?.types || []);
          return types.includes("Files");
        };
        const overlay = containerEl.createDiv({ cls: "at-bookdrop-overlay", attr: { "aria-hidden": "true" } });
        const ovBox = overlay.createDiv({ cls: "at-bookdrop-overlay-card" });
        mountAtIcon(ovBox, "arrow-down", { size: 22, accent: true });
        ovBox.createDiv({ cls: "at-bookdrop-overlay-title", text: "Drop book files to add" });

        containerEl.addEventListener("dragenter", (e) => {
          if (!isExternalFileDrag(e)) return;
          e.preventDefault();
          dragDepth++;
          containerEl.addClass("is-bookdrop-active");
        });
        containerEl.addEventListener("dragover", (e) => {
          if (!isExternalFileDrag(e)) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "copy";
          containerEl.addClass("is-bookdrop-active");
        });
        containerEl.addEventListener("dragleave", (e) => {
          if (!isExternalFileDrag(e)) return;
          dragDepth = Math.max(0, dragDepth - 1);
          if (dragDepth === 0) containerEl.removeClass("is-bookdrop-active");
        });
        containerEl.addEventListener("drop", async (e) => {
          if (!isExternalFileDrag(e)) return;
          e.preventDefault();
          e.stopPropagation();
          dragDepth = 0;
          containerEl.removeClass("is-bookdrop-active");
          const dropped = e.dataTransfer?.files;
          if (dropped && dropped.length > 0) {
            await this.ingestBookDropFiles(dropped);
          }
        });
      };

      // Empty vault fast-path — empowering starter reading room + BookDrop
      if (remoteBooks.length === 0 && data.books.length === 0 && hiddenBooks.length === 0) {
        const welcome = shell.createDiv({ cls: "at-books-welcome" });
        bindBookDropZone(welcome);
        welcome.createSpan({ cls: "at-ob-kicker", text: "START YOUR READING ROOM" });
        const startBook = welcome.createEl("button", { cls: "at-action-btn at-add-book-cta", attr: { type: "button", "data-action": "add-book" } });
        setAtButtonContent(startBook, _resolveAddBookIconName(), "+ Add Book", { size: 14, accent: true });
        startBook.onclick = () => this.openAddBookDrawer();
        mountAtelierListeningShelf(welcome, this.plugin);
        welcome.createEl("h3", { cls: "at-books-welcome-title", text: "Start anywhere — whatever format works." });
        welcome.createEl("p", {
          cls: "at-books-welcome-copy",
          text: "Drop any .epub, .pdf, .txt, .html, .fb2, .cbz, or .md directly here, or open the included public-domain edition below.",
        });

        const bkArt = welcome.createDiv({ cls: "at-motion-graphic" });
        mountSvgMarkup(bkArt, CORE.buildMotionGraphicSvg("books"));
        const starterGrid = welcome.createDiv({ cls: "at-books-starter-grid" });

        const alcCard = starterGrid.createDiv({ cls: "at-starter-book-card is-featured" });
        alcCard.createSpan({ cls: "at-starter-badge", text: "RECOMMENDED FIRST READ" });
        alcCard.createDiv({ cls: "at-starter-book-title", text: "The Alchemist" });
        alcCard.createDiv({ cls: "at-starter-book-author", text: "Paulo Coelho · Paperback, Audiobook, or Ebook" });
        alcCard.createDiv({
          cls: "at-starter-book-desc",
          text: "A short, timeless fable about following curiosity and taking the first step.",
        });
        const alcActs = alcCard.createDiv({ cls: "at-top-actions" });
        const trackAlcB = alcActs.createEl("button", { cls: "at-action-btn accent", text: "+ Track in My Library" });
        trackAlcB.addEventListener("click", async () => {
          const f = await this.plugin.ensureSmartBookNote({
            title: "The Alchemist",
            author: "Paulo Coelho",
            category: "Literature & Fiction",
            format: "Physical / Audiobook",
            source_url: "https://www.goodreads.com/en/book/show/18144590-the-alchemist",
            description: "A timeless fable about listening to your curiosity and taking the first step.",
          });
          if (f) {
            await this.plugin.dispatchMutation({ paths: [f.path], originView: this });
            new Notice("Added The Alchemist to your Book Notes!");
          }
        });
        const grLink = alcActs.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
        setAtButtonContent(grLink, "arrow-up-right", "Goodreads", { iconPos: "right", size: 12.5 });
        grLink.addEventListener("click", () => {
          window.open("https://www.goodreads.com/en/book/show/18144590-the-alchemist", "_blank", "noopener,noreferrer");
        });

        const freeCard = starterGrid.createDiv({ cls: "at-starter-book-card" });
        freeCard.createSpan({ cls: "at-starter-badge sage", text: "FREE INCLUDED EPUB · PUBLIC DOMAIN" });
        freeCard.createDiv({ cls: "at-starter-book-title", text: "Meditations (Selections)" });
        freeCard.createDiv({ cls: "at-starter-book-author", text: "Marcus Aurelius · Offline EPUB + Listen Mode" });
        freeCard.createDiv({
          cls: "at-starter-book-desc",
          text: "Included free in the public domain. Open immediately for spreads, highlights, and Listen mode.",
        });
        const freeActs = freeCard.createDiv({ cls: "at-top-actions" });
        const openFreeB = freeActs.createEl("button", { cls: "at-btn primary", attr: { type: "button" } });
        setAtButtonContent(openFreeB, "play", "Open Free Starter EPUB", { size: 13 });
        openFreeB.addEventListener("click", () => this.plugin.installStarterEpub(this));

        const emptyFoot = welcome.createDiv({ cls: "at-books-welcome-foot" });
        emptyFoot.createSpan({
          cls: "at-panel-meta",
          text: `Drop .epub, .pdf, .txt, .html, .fb2, .cbz, or .md files here — stored in ${booksDir}/`,
        });
        return;
      }

      // Build unified category counts
      const catCounts = new Map();
      for (const customCat of data.bookOverrides?.categories || []) {
        if (customCat && !catCounts.has(customCat)) catCounts.set(customCat, 0);
      }
      for (const b of remoteBooks) {
        const c = b.category || "Craft & Reference";
        catCounts.set(c, (catCounts.get(c) || 0) + 1);
      }
      const sortedCats = Array.from(catCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const allCategoryNames = sortedCats.map(([c]) => c);

      // Canonical Continue Reading order — strictly most recently opened/read first!
      const readingPool = remoteBooks.filter(
        (b) => b.audioActive || b.listen || pinnedSlugs.has(b.slug) || b.on_deck || b.status === "reading" || (b.progress && b.progress > 0 && b.progress < 100)
      );
      const readingBooks =
        typeof CORE.sortContinueReadingBooks === "function"
          ? CORE.sortContinueReadingBooks(readingPool)
          : readingPool;
      const downloadedBooks = remoteBooks.filter((b) => b.downloaded || b.audioId);

      const seriesGrouped =
        typeof CORE.groupBooksBySeries === "function"
          ? CORE.groupBooksBySeries(remoteBooks, { activeFirst: true })
          : { series: [], standalone: remoteBooks };
      const seriesCount = seriesGrouped.series.length;

      const customShelvesMap = this.getCustomShelvesMap();
      const evalCtx = { readingState: data.readingState, customShelves: customShelvesMap, pinnedSlugs };
      const magicShelves = this.getActiveMagicShelves();

      if (this.libFilter === "reading" && readingBooks.length === 0 && !this.libQuery.trim()) {
        this.libFilter = remoteBooks.length > 0 ? "kavita" : "vault";
        this.libCategory = "all";
      }

      // Unified 2-Pane Calm Layout
      const layout = shell.createDiv({ cls: "at-books-layout" });
      const sideOuter = layout.createDiv({ cls: "at-books-sidebar at-sidebar-shell" });
      const shelfToggle = headActs.createEl("button", {
        cls: "at-mini-btn ghost at-shelves-toggle",
        attr: { type: "button", "aria-expanded": "false" },
      });
      setAtButtonContent(shelfToggle, "chevron-down", "Shelves", { size: 12 });
      shelfToggle.addEventListener("click", () => {
        const expanded = sideOuter.classList.toggle("is-browsing");
        shelfToggle.setAttribute("aria-expanded", String(expanded));
        setAtButtonContent(shelfToggle, expanded ? "chevron-up" : "chevron-down", "Shelves", { size: 12 });
      });
      const { track: side } = createAtelierRail(sideOuter, {
        axis: "auto",
        size: "sidebar",
        shellCls: "at-sidebar-rail-shell",
        trackCls: "at-sidebar-track",
      });

      const addSideItemTo = (container, label, count, isAct, onClick, opts = {}) => {
        const b = container.createEl("button", {
          cls: `at-taskfeed-nav at-shelf-nav${isAct ? " active" : ""}${opts.extraCls ? ` ${opts.extraCls}` : ""}`,
          attr: { type: "button", ...(opts.attrs || {}) },
        });
        const left = b.createDiv({ cls: "at-taskfeed-nav-left" });
        if (opts.icon) {
          mountAtIcon(left, opts.icon, { size: 12.5, accent: isAct });
        } else if (opts.dotColor) {
          const dot = left.createSpan({ cls: "at-proj-dot" });
          dot.style.background = opts.dotColor;
        }
        left.createSpan({ cls: "at-taskfeed-nav-label", text: label });
        const rightWrap = b.createDiv({ cls: "at-shelf-nav-right" });
        if (typeof opts.onEdit === "function") {
          const ed = rightWrap.createSpan({
            cls: "at-shelf-inline-edit",
            attr: { role: "button", tabindex: "0", title: `Edit ${label}`, "aria-label": `Edit ${label}` },
          });
          mountAtIcon(ed, "edit", { size: 11 });
          ed.addEventListener("click", (e) => {
            e.stopPropagation();
            opts.onEdit();
          });
          ed.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              e.stopPropagation();
              opts.onEdit();
            }
          });
        }
        rightWrap.createSpan({ cls: "at-taskfeed-count", text: String(count) });
        b.addEventListener("click", onClick);

        if (opts.dropCategory) {
          b.dataset.shelfDrop = opts.dropCategory;
          b.addEventListener("dragover", (e) => {
            e.preventDefault();
            b.addClass("drag-over");
          });
          b.addEventListener("dragleave", () => b.removeClass("drag-over"));
          b.addEventListener("drop", async (e) => {
            e.preventDefault();
            b.removeClass("drag-over");
            const slug =
              e.dataTransfer?.getData("text/atelier-book-slug") ||
              e.dataTransfer?.getData("text/plain") ||
              this._draggedBook?.slug ||
              "";
            const prevCat = e.dataTransfer?.getData("text/atelier-book-cat") || this._draggedBook?.category || "";
            this._draggedBook = null;
            if (!slug || prevCat === opts.dropCategory) return;
            const targetCat = opts.dropCategory;
            await this.plugin.updateBookMetadata(slug, { category: targetCat });
            this.showUndoToast(`Moved to ${targetCat}`, async () => {
              if (prevCat) {
                await this.plugin.updateBookMetadata(slug, { category: prevCat });
                await this.plugin.dispatchMutation({
                  paths: [BOOKS_OVERRIDES_PATH, BOOKS_CATALOG_PATH],
                  originView: this,
                  refreshReaders: true,
                });
              }
            });
            await this.plugin.dispatchMutation({
              paths: [BOOKS_OVERRIDES_PATH, BOOKS_CATALOG_PATH],
              originView: this,
              refreshReaders: true,
            });
          });
        }

        if (opts.dropCustomShelf) {
          b.dataset.customShelfDrop = opts.dropCustomShelf;
          b.addEventListener("dragover", (e) => {
            e.preventDefault();
            b.addClass("drag-over");
          });
          b.addEventListener("dragleave", () => b.removeClass("drag-over"));
          b.addEventListener("drop", async (e) => {
            e.preventDefault();
            b.removeClass("drag-over");
            const slug =
              e.dataTransfer?.getData("text/atelier-book-slug") ||
              e.dataTransfer?.getData("text/plain") ||
              this._draggedBook?.slug ||
              "";
            this._draggedBook = null;
            if (!slug) return;
            const listName = opts.dropCustomShelf;
            const prev = this.getCustomShelvesMap();
            if (Array.isArray(prev[listName]) && prev[listName].includes(slug)) return;
            this.plugin.settings.libraryCustomShelves = CORE.toggleCustomShelfMembership(prev, listName, slug, true);
            await this.plugin.saveSettings();
            this.showUndoToast(`Added to ${listName}`, async () => {
              this.plugin.settings.libraryCustomShelves = CORE.toggleCustomShelfMembership(
                this.getCustomShelvesMap(),
                listName,
                slug,
                false
              );
              await this.plugin.saveSettings();
              await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
            });
            await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
          });
        }
        return b;
      };

      const q = this.libQuery.trim().toLowerCase();

      // GROUP 1: CORE (4 Calm Primary Views)
      const coreGroup = side.createDiv({ cls: "at-shelf-core-group" });
      if (remoteBooks.length > 0) {
        addSideItemTo(coreGroup, "Continue", readingBooks.length, !q && this.libFilter === "reading", () => {
          this.libFilter = "reading";
          this.libCategory = "all";
          this.libQuery = "";
          this.libLimit = 18;
          this.render({ preserveScroll: false });
        });
        addSideItemTo(coreGroup, "All Books", remoteBooks.length, !q && this.libFilter === "kavita" && this.libCategory === "all", () => {
          this.libFilter = "kavita";
          this.libCategory = "all";
          this.libQuery = "";
          this.libLimit = 18;
          this.render({ preserveScroll: false });
        });
        addSideItemTo(
          coreGroup,
          "Series",
          seriesCount,
          !q && this.libFilter === "series",
          () => {
            this.libFilter = "series";
            this.libCategory = "all";
            this.libQuery = "";
            this.render({ preserveScroll: false });
          },
          { attrs: { "data-nav-mode": "series" } }
        );
      }
      addSideItemTo(coreGroup, "Highlights", allHighlights.length, !q && this.libFilter === "highlights", () => {
        this.libFilter = "highlights";
        this.libCategory = "all";
        this.libQuery = "";
        this.libLimit = 24;
        this.render({ preserveScroll: false });
      });

      // GROUP 2: COLLAPSIBLE SMART SHELVES (<details>)
      if (remoteBooks.length > 0) {
        const smartDetails = side.createEl("details", { cls: "at-shelf-group at-shelf-group-smart" });
        const smartOpen = this._libSmartOpen === true || this.libFilter === "magic";
        if (smartOpen) smartDetails.open = true;
        smartDetails.addEventListener("toggle", () => {
          this._libSmartOpen = smartDetails.open;
        });

        const smartSum = smartDetails.createEl("summary", { cls: "at-shelf-group-sum" });
        const smartLeft = smartSum.createDiv({ cls: "at-shelf-group-sum-left" });
        mountAtIcon(smartLeft, "chevron-right", { size: 11, cls: "at-shelf-group-caret" });
        smartLeft.createSpan({ cls: "at-panel-meta", text: "SMART SHELVES" });
        const addMagB = smartSum.createEl("button", {
          cls: "at-sec-link at-magic-add-btn",
          text: "+ New",
          attr: { type: "button", title: "Create dynamic Smart Shelf" },
        });
        addMagB.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openMagicShelfDialog(null, remoteBooks, allCategoryNames, evalCtx);
        });

        const smartBody = smartDetails.createDiv({ cls: "at-shelf-group-body" });
        for (const ms of magicShelves) {
          const matchCount = remoteBooks.filter((b) => CORE.evaluateMagicShelf(b, ms, evalCtx)).length;
          addSideItemTo(
            smartBody,
            ms.name,
            matchCount,
            !q && this.libFilter === "magic" && this.libMagicId === ms.id,
            () => {
              this.libFilter = "magic";
              this.libMagicId = ms.id;
              this.libCategory = "all";
              this.libQuery = "";
              this.libLimit = 18;
              this._libSmartOpen = true;
              this.render({ preserveScroll: false });
            },
            {
              icon: ms.icon || "layers",
              extraCls: "at-magic-shelf-nav",
              attrs: { "data-magic-shelf": ms.id },
              onEdit: () => this.openMagicShelfDialog(ms, remoteBooks, allCategoryNames, evalCtx),
            }
          );
        }
      }

      // GROUP 3: COLLAPSIBLE SHELVES & LISTS (<details open> — Unifies Custom Lists, Categories, Offline & Vault Notes)
      const shelvesDetails = side.createEl("details", { cls: "at-shelf-group at-shelf-group-shelves" });
      const shelvesOpen = this._libShelvesOpen !== false || this.libFilter === "custom-shelf" || this.libFilter === "downloaded" || this.libFilter === "vault" || (this.libFilter === "kavita" && this.libCategory !== "all");
      if (shelvesOpen) shelvesDetails.open = true;
      shelvesDetails.addEventListener("toggle", () => {
        this._libShelvesOpen = shelvesDetails.open;
      });

      const shelvesSum = shelvesDetails.createEl("summary", { cls: "at-shelf-group-sum" });
      const shelvesLeft = shelvesSum.createDiv({ cls: "at-shelf-group-sum-left" });
      mountAtIcon(shelvesLeft, "chevron-right", { size: 11, cls: "at-shelf-group-caret" });
      shelvesLeft.createSpan({ cls: "at-panel-meta", text: "SHELVES & LISTS" });
      const shelvesActs = shelvesSum.createDiv({ cls: "at-shelf-group-acts" });
      if (remoteBooks.length > 0) {
        const addListB = shelvesActs.createEl("button", {
          cls: "at-sec-link at-custom-shelf-add-btn",
          text: "+ List",
          attr: { type: "button", title: "Create custom reading list" },
        });
        addListB.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          this.openCustomShelvesDialog();
        });
      }

      const shelvesBody = shelvesDetails.createDiv({ cls: "at-shelf-group-body" });
      // Custom Reading Lists
      const customEntries = Object.entries(customShelvesMap).sort((a, b) => a[0].localeCompare(b[0]));
      for (const [lname, slugArr] of customEntries) {
        const validSet = new Set(Array.isArray(slugArr) ? slugArr : []);
        const cnt = remoteBooks.filter((b) => validSet.has(b.slug)).length;
        addSideItemTo(
          shelvesBody,
          lname,
          cnt,
          !q && this.libFilter === "custom-shelf" && this.libCustomShelf === lname,
          () => {
            this.libFilter = "custom-shelf";
            this.libCustomShelf = lname;
            this.libCategory = "all";
            this.libQuery = "";
            this.libLimit = 18;
            this.render({ preserveScroll: false });
          },
          {
            icon: "bookmark",
            extraCls: "at-custom-shelf-nav",
            dropCustomShelf: lname,
            attrs: { "data-custom-shelf": lname },
          }
        );
      }

      // Categories
      for (const [cname, cnt] of sortedCats) {
        addSideItemTo(
          shelvesBody,
          cname,
          cnt,
          !q && this.libFilter === "kavita" && this.libCategory === cname,
          () => {
            this.libFilter = "kavita";
            this.libCategory = cname;
            this.libQuery = "";
            this.libLimit = 18;
            this.render({ preserveScroll: false });
          },
          { dotColor: CORE.projectColor(cname), dropCategory: cname }
        );
      }

      // Quiet Utility Divider: Offline Ready, Vault Notes & Manage Shelves
      const utilWrap = shelvesBody.createDiv({ cls: "at-shelf-util-group" });
      if (remoteBooks.length > 0) {
        addSideItemTo(utilWrap, "Offline Ready", downloadedBooks.length, !q && this.libFilter === "downloaded", () => {
          this.libFilter = "downloaded";
          this.libCategory = "all";
          this.libQuery = "";
          this.libLimit = 18;
          this.render({ preserveScroll: false });
        });
      }
      addSideItemTo(utilWrap, "Vault Notes", data.books.length, !q && this.libFilter === "vault", () => {
        this.libFilter = "vault";
        this.libCategory = "all";
        this.libQuery = "";
        this.libLimit = 18;
        this.render({ preserveScroll: false });
      });
      if (sortedCats.length > 0 || remoteBooks.length > 0) {
        const mgrRow = utilWrap.createDiv({ cls: "at-shelf-mgr-foot" });
        const mgrBtn = mgrRow.createEl("button", { cls: "at-sec-link", text: "Manage Shelves", attr: { type: "button" } });
        mgrBtn.addEventListener("click", () => {
          new AtelierShelvesModal(this.app, this.plugin, sortedCats, async (oldName, newName) => {
            if (this.libCategory === oldName && newName) this.libCategory = newName;
            await this.plugin.dispatchMutation({
              paths: [BOOKS_OVERRIDES_PATH, BOOKS_CATALOG_PATH],
              originView: this,
              refreshReaders: true,
            });
          }).open();
        });
      }

      // RIGHT UNIFIED STAGE + BookDrop Direct Drop Target
      const activeBookColorCue = this._getBooksColorCue();
      const stage = layout.createDiv({
        cls: "at-books-stage",
        attr: { "data-book-color-cue": activeBookColorCue },
      });
      bindBookDropZone(stage);

      const activeMagicShelf = this.libFilter === "magic" ? magicShelves.find((m) => m.id === this.libMagicId) || magicShelves[0] : null;
      const isHighlightsStage = this.libFilter === "highlights";
      const { remaining: reviewDeck, completed: reviewedToday } = isHighlightsStage
        ? CORE.dailyReviewProgress(allHighlights.filter(h=>!h.audioLink), data.readingState?.reviewState || {}, todayStr, 5)
        : { remaining: [], completed: 0 };
      this._activeReviewDeck = isHighlightsStage && this.libHlMode === "review" ? reviewDeck : [];

      // Pre-compute filtered & sorted Highlights so both the topbar count/popover and Stream share one source of truth
      const activeHlColor = this.libHlColor && this.libHlColor !== "all" ? _normalizeHlColor(this.libHlColor) : "all";
      const activeHlBook = this.libHlBook || "all";
      const activeHlSort = this.libHlSort || "recent";
      let filteredHlList = [];
      if (isHighlightsStage) {
        filteredHlList = allHighlights.filter((h) => {
          const normC = _normalizeHlColor(h.color);
          if (activeHlColor !== "all" && normC !== activeHlColor) return false;
          if (activeHlBook !== "all" && String(h.bookTitle || "").trim() !== activeHlBook) return false;
          if (q && !`${h.text} ${h.note} ${h.bookTitle} ${h.author} ${h.chapterTitle}`.toLowerCase().includes(q)) return false;
          return true;
        });
        if (activeHlSort === "oldest") {
          filteredHlList = filteredHlList.slice().sort((a, b) => String(a.created || "").localeCompare(String(b.created || "")));
        } else if (activeHlSort === "book") {
          filteredHlList = filteredHlList
            .slice()
            .sort((a, b) => String(a.bookTitle || "").localeCompare(String(b.bookTitle || "")) || String(b.created || "").localeCompare(String(a.created || "")));
        } else if (activeHlSort === "color") {
          const colorOrder = new Map(_HL_COLOR_DEFS.map((c, idx) => [c.id, idx]));
          filteredHlList = filteredHlList
            .slice()
            .sort(
              (a, b) =>
                (colorOrder.get(_normalizeHlColor(a.color)) ?? 99) - (colorOrder.get(_normalizeHlColor(b.color)) ?? 99) ||
                String(b.created || "").localeCompare(String(a.created || ""))
            );
        } else {
          filteredHlList = filteredHlList.slice().sort((a, b) => String(b.created || "").localeCompare(String(a.created || "")));
        }
      }

      const stageBar = stage.createDiv({ cls: `at-books-stage-bar${isHighlightsStage ? " is-highlights-bar" : ""}` });
      const stageTitle = q
        ? `Search: “${this.libQuery.trim()}”`
        : this.libFilter === "reading"
        ? "Continue"
        : this.libFilter === "downloaded"
        ? "Offline Ready"
        : this.libFilter === "series"
        ? "Series"
        : this.libFilter === "magic"
        ? activeMagicShelf?.name || "Smart Shelf"
        : this.libFilter === "custom-shelf"
        ? this.libCustomShelf || "Reading List"
        : this.libFilter === "highlights"
        ? "Highlights"
        : this.libFilter === "vault"
        ? "Vault Notes"
        : this.libCategory === "all"
        ? "All Books"
        : this.libCategory;
      const titleBarLeft = stageBar.createDiv({ cls: "at-books-stage-title-wrap" });
      let stageCountEl = null;

      if (isHighlightsStage) {
        // Calm, breathable single-row Highlights left zone: Stream | Review switcher + count badge
        const modeSeg = titleBarLeft.createDiv({
          cls: "at-seg-group at-hl-mode-seg",
          attr: { role: "tablist", "aria-label": "Highlights view" },
        });
        for (const [mid, mlbl, badgeNum] of [
          ["stream", "Stream", 0],
          ["review", "Review", reviewDeck.length],
        ]) {
          const isAct = this.libHlMode === mid;
          const mb = modeSeg.createEl("button", {
            cls: `at-seg-btn${isAct ? " active" : ""}`,
            attr: {
              type: "button",
              role: "tab",
              "aria-selected": isAct ? "true" : "false",
              "data-hl-mode": mid,
            },
          });
          mb.createSpan({ text: mlbl });
          if (badgeNum > 0) {
            mb.createSpan({ cls: "at-hl-seg-dot-cnt", text: String(badgeNum) });
          }
          mb.addEventListener("click", () => {
            if (this.libHlMode === mid) return;
            this.libHlMode = mid;
            this.reviewIdx = 0;
            this.render({ preserveScroll: false });
          });
        }
        stageCountEl = titleBarLeft.createSpan({
          cls: "at-stage-count at-hl-stage-count",
          text: String(this.libHlMode === "review" ? reviewDeck.length : filteredHlList.length),
        });
      } else {
        if (!q && this.libFilter === "kavita" && this.libCategory !== "all") {
          const shelfDot = titleBarLeft.createSpan({ cls: "at-stage-shelf-dot", attr: { "aria-hidden": "true" } });
          shelfDot.style.background = CORE.projectColor(this.libCategory);
        }
        titleBarLeft.createEl("h3", { cls: "at-panel-title at-books-stage-heading", text: stageTitle });
        stageCountEl = titleBarLeft.createSpan({ cls: "at-stage-count", text: "" });
      }
      const canStatusFilter =
        this.libFilter !== "vault" && this.libFilter !== "reading" && this.libFilter !== "highlights";
      const activeLibStatus = canStatusFilter ? this.libStatus || "all" : "all";
      if (this.libFormat && this.libFormat !== "all" && this.libFilter !== "highlights" && this.libFilter !== "vault") {
        const fmtChip = titleBarLeft.createEl("button", {
          cls: "at-lib-active-fmt-chip",
          text: `${String(this.libFormat).toUpperCase()} ×`,
          attr: { type: "button", title: "Clear format filter", "data-action": "clear-format-filter" },
        });
        fmtChip.addEventListener("click", () => {
          this.libFormat = "all";
          this.render({ preserveScroll: true });
        });
      }
      if (activeLibStatus !== "all") {
        const stLabels = { unread: "Unread", reading: "Reading", finished: "Finished", paused: "Paused" };
        const stChip = titleBarLeft.createEl("button", {
          cls: "at-lib-active-fmt-chip at-lib-active-status-chip",
          text: `${stLabels[activeLibStatus] || activeLibStatus} ×`,
          attr: { type: "button", title: "Clear status filter", "data-action": "clear-status-filter" },
        });
        stChip.addEventListener("click", () => {
          this.libStatus = "all";
          this.render({ preserveScroll: true });
        });
      }
      if (!q && this.libFilter === "magic" && activeMagicShelf) {
        const editMagB = titleBarLeft.createEl("button", {
          cls: "at-mini-btn ghost",
          text: "Edit Rules",
          attr: { type: "button" },
        });
        editMagB.addEventListener("click", () => this.openMagicShelfDialog(activeMagicShelf, remoteBooks, allCategoryNames, evalCtx));
      } else if (!q && this.libFilter === "custom-shelf" && this.libCustomShelf) {
        const editListB = titleBarLeft.createEl("button", {
          cls: "at-mini-btn ghost",
          text: "Manage Lists",
          attr: { type: "button" },
        });
        editListB.addEventListener("click", () => this.openCustomShelvesDialog());
      }

      const stageRight = stageBar.createDiv({ cls: "at-top-actions at-books-stage-controls" });

      const activeBooksLayout = s.booksLayout || "cards";
      const activeBooksDens = s.booksDensity || "cozy";
      const activeShelfStyle = s.booksShelfStyle || "gallery";

      if (isHighlightsStage) {
        this._libDisplayPopoverActive = false;
        // Right side: compact search input + ONE Filter & Export popover button (with active filter dot!)
        const searchWrap = stageRight.createDiv({ cls: "at-lib-search-wrap at-hl-search-wrap" });
        const searchInp = searchWrap.createEl("input", {
          cls: "at-lib-search at-hl-search",
          type: "text",
          placeholder: "Search highlights…",
          attr: { "aria-label": "Search highlights" },
        });
        searchInp.value = this.libQuery;
        if (this.libQuery.trim().length > 0) {
          const clrQ = searchWrap.createEl("button", {
            cls: "at-lib-search-clear",
            attr: { type: "button", "aria-label": "Clear search", title: "Clear search" },
          });
          mountAtIcon(clrQ, "close", { size: 11 });
          clrQ.addEventListener("click", () => {
            this.libQuery = "";
            this.render({ preserveScroll: true });
          });
        }
        let qHlTimer = null;
        this._registerCleanup?.(() => {
          if (qHlTimer) {
            clearTimeout(qHlTimer);
            qHlTimer = null;
          }
        });
        searchInp.addEventListener("input", () => {
          this.libQuery = searchInp.value;
          if (this.libHlMode === "review" && this.libQuery.trim().length > 0) {
            this.libHlMode = "stream";
          }
          const selStart = searchInp.selectionStart ?? searchInp.value.length;
          const selEnd = searchInp.selectionEnd ?? selStart;
          if (qHlTimer) clearTimeout(qHlTimer);
          qHlTimer = setTimeout(async () => {
            if (this.activeTab !== "library" || !this.contentEl?.isConnected) return;
            await this.render({ preserveScroll: true });
            if (this.activeTab !== "library") return;
            const fresh = this.contentEl.querySelector(".at-lib-search");
            if (fresh) {
              fresh.focus();
              const posS = Math.min(selStart, fresh.value.length);
              const posE = Math.min(selEnd, fresh.value.length);
              fresh.setSelectionRange(posS, posE);
            }
          }, 180);
        });

        const hasActiveHlFilter = activeHlColor !== "all" || activeHlBook !== "all";
        const filterExpBtn = stageRight.createEl("button", {
          cls: `at-lib-display-btn at-hl-filter-btn${hasActiveHlFilter ? " is-filtered" : ""}`,
          attr: {
            type: "button",
            "data-action": "toggle-hl-filter-export",
            "data-hl-color": activeHlColor,
            "data-hl-book": activeHlBook,
            "data-hl-sort": activeHlSort,
            "aria-haspopup": "dialog",
            "aria-expanded": "false",
            title: "Filter by color, book, sort order, or export highlights",
          },
        });
        mountAtIcon(filterExpBtn, "sliders-horizontal", { size: 13, accent: hasActiveHlFilter });
        filterExpBtn.createSpan({ cls: "at-hl-filter-lbl", text: "Filter & Export" });
        mountAtIcon(filterExpBtn, "chevron-down", { size: 11, cls: "at-hl-filter-caret" });
        if (hasActiveHlFilter) {
          filterExpBtn.createSpan({ cls: "at-hl-filter-dot", attr: { "aria-hidden": "true" } });
        }
        const hlPopoverCtx = {
          allHighlights,
          filteredHighlights: filteredHlList,
          remoteBooks,
        };
        filterExpBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openHighlightsFilterExportPopover(filterExpBtn, hlPopoverCtx);
        });
        const addQuoteBtn = stageRight.createEl("button", {
          cls: "at-action-btn at-hl-add-quote-btn",
          attr: { type: "button", "data-action": "add-stream-quote", "aria-label": "Add a quote by hand" },
        });
        setAtButtonContent(addQuoteBtn, "plus", "Quote", { size: 12.5 });
        addQuoteBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.openQuickAddQuoteDialog(remoteBooks);
        });
        if (this._hlPopoverActive) {
          queueMicrotask(() => {
            if (this._hlPopoverActive && this.activeTab === "library" && filterExpBtn.isConnected) {
              this.openHighlightsFilterExportPopover(filterExpBtn, hlPopoverCtx, { forceOpen: true, silent: true });
            }
          });
        }
      } else {
        this._hlPopoverActive = false;
        // Canonical Order (100% mirror of Bookmarks): [Search] -> [Cycling Layout Icon] -> [Display ▾] -> [+ Add Book]
        const searchWrap = stageRight.createDiv({ cls: "at-lib-search-wrap" });
        const searchInp = searchWrap.createEl("input", {
          cls: "at-lib-search",
          type: "text",
          placeholder: "Search library...",
          attr: { "aria-label": "Search library" },
        });
        searchInp.value = this.libQuery;
        if (this.libQuery.trim().length > 0) {
          const clrQ = searchWrap.createEl("button", {
            cls: "at-lib-search-clear",
            attr: { type: "button", "aria-label": "Clear search", title: "Clear search" },
          });
          mountAtIcon(clrQ, "close", { size: 11 });
          clrQ.addEventListener("click", () => {
            this.libQuery = "";
            this.render({ preserveScroll: true });
          });
        }
        let qTimer = null;
        searchInp.addEventListener("input", () => {
          this.libQuery = searchInp.value;
          const selStart = searchInp.selectionStart ?? searchInp.value.length;
          const selEnd = searchInp.selectionEnd ?? selStart;
          if (qTimer) clearTimeout(qTimer);
          qTimer = setTimeout(async () => {
            if (this.activeTab !== "library" || !this.contentEl?.isConnected) return;
            await this.render({ preserveScroll: true });
            if (this.activeTab !== "library") return;
            const fresh = this.contentEl.querySelector(".at-lib-search");
            if (fresh) {
              fresh.focus();
              const posS = Math.min(selStart, fresh.value.length);
              const posE = Math.min(selEnd, fresh.value.length);
              fresh.setSelectionRange(posS, posE);
            }
          }, 180);
        });

        if (remoteBooks.length > 0 || this.libFilter === "vault" || hiddenBooks.length > 0) {
          // One cycling icon replaces the former Cards | Grid | List bar.
          this._renderCyclingLayoutSwitch(
            stageRight,
            [
              { id: "cards", label: "Cards", icon: "layout-cards" },
              { id: "grid", label: "Grid", icon: "layout-grid" },
              { id: "list", label: "List", icon: "layout-list" },
            ],
            activeBooksLayout,
            async (lid) => {
              if (s.booksLayout === lid) return;
              s.booksLayout = lid;
              this.plugin.playSound?.("morph");
              await this.plugin.saveSettings?.();
              await this.render({ preserveScroll: true });
              this.contentEl?.querySelector(".at-books-layout-switch")?.focus({ preventScroll: true });
            },
            {
              cls: "at-books-layout-switch",
              dataAttr: ["data-books-layout", "data-quick-layout"],
              ariaLabel: "Books layout",
              morphKey: "books",
            }
          );

          const isContinueSortLocked =
            this.libFilter === "reading" ||
            (this.libFilter === "magic" && activeMagicShelf?.id === "magic-currently-reading");
          const hasSecondaryFilter = Boolean(
            (this.libFormat && this.libFormat !== "all" && this.libFilter !== "vault") || activeLibStatus !== "all"
          );
          const hasCustomSort = Boolean(s.booksSort && s.booksSort !== "recent" && !isContinueSortLocked);
          shelfBtn.hidden = true;
          const displayBtn = stageRight.createEl("button", {
            cls: `at-lib-display-btn at-display-btn${hasSecondaryFilter ? " is-filtered" : ""}`,
            attr: {
              type: "button",
              "data-action": "toggle-display-menu",
              "aria-label": "Books display options",
              "data-books-layout": activeBooksLayout,
              "data-books-density": activeBooksDens,
              "data-books-shelf-style": activeShelfStyle,
              "data-books-color-cue": activeBookColorCue,
              "data-books-sort": s.booksSort || "recent",
              "data-format": this.libFormat || "all",
              "data-status": activeLibStatus,
              "aria-haspopup": "dialog",
              "aria-expanded": "false",
              title: "Sort, cover size, filters & display options",
            },
          });
          mountAtIcon(displayBtn, "sliders", { size: 13, accent: hasSecondaryFilter || hasCustomSort });
          displayBtn.createSpan({ cls: "at-lib-display-lbl", text: "Display" });
          mountAtIcon(displayBtn, "chevron-down", { size: 11, cls: "at-lib-display-caret" });
          if (hasSecondaryFilter) {
            displayBtn.createSpan({ cls: "at-lib-display-badge", attr: { "aria-hidden": "true" } });
          }
          displayBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openLibraryDisplayPopover(displayBtn, hiddenBooks, { shelfNotePath, sortLocked: isContinueSortLocked });
          });
          if (this._libDisplayPopoverActive) {
            queueMicrotask(() => {
              if (this._libDisplayPopoverActive && this.activeTab === "library" && displayBtn.isConnected) {
                this.openLibraryDisplayPopover(displayBtn, hiddenBooks, {
                  forceOpen: true,
                  silent: true,
                  shelfNotePath,
                  sortLocked: isContinueSortLocked,
                });
              }
            });
          }
        }

        const addBookBtn = stageRight.createEl("button", {
          cls: "at-action-btn at-add-book-cta",
          attr: {
            type: "button",
            "data-action": "add-book",
            "aria-label": "Add Book",
            title: "Search for a book, import a file or add an audiobook",
          },
        });
        setAtButtonContent(addBookBtn, _resolveAddBookIconName(), "+ Add Book", { size: 13.5, accent: true });
        addBookBtn.addEventListener("click", () => this.openAddBookDrawer("search"));
      }

      if (!isHighlightsStage && this.libFilter !== "vault" && recordings.length) {
        const formats=stage.createDiv({cls:"al-formats",attr:{role:"group","aria-label":"Book formats"}});
        for(const [id,label] of [["all","All"],["ebook","Ebooks"],["audiobook","Audiobooks"]]){
          const active=(this.libFormat || "all")===id;
          const option=formats.createEl("button",{text:label,cls:"at-mini-btn"+(active?" active":""),attr:{type:"button","aria-pressed":String(active)}});
          option.onclick=()=>{this.libFormat=id;this.libLimit=18;this.render({preserveScroll:true});};
        }
        const shelf=formats.createEl("button",{text:"Player",cls:"at-sec-link",attr:{type:"button",title:"Open the listening shelf"}});
        shelf.onclick=()=>listening.open();
      }
      // Quiet Audiobookshelf "Listening Now" Strip
      if (s.enableAudiobookshelf !== false && this.libFilter !== "highlights") {
        const absState =
          typeof this.getSyncedHomelabBundle === "function" ? this.getSyncedHomelabBundle(data)?.audiobooks : data?.audiobooks;
        const inProg = Array.isArray(absState?.in_progress) ? absState.in_progress : [];
        if (inProg.length > 0) {
          const curA = inProg[0];
          const absBar = stage.createDiv({ cls: "at-abs-now-bar" });
          const absLead = absBar.createDiv({ cls: "at-abs-now-lead" });
          mountAtIcon(absLead, typeof AT_ICONS !== "undefined" && AT_ICONS.headphones ? "headphones" : "audio", {
            size: 14,
            accent: true,
          });
          const absMeta = absLead.createDiv({ cls: "at-abs-now-meta" });
          absMeta.createSpan({ cls: "at-abs-now-kicker", text: "LISTENING NOW" });
          absMeta.createSpan({
            cls: "at-abs-now-title",
            text: curA.author ? `${curA.title} · ${curA.author}` : curA.title || "Audiobook",
          });
          const pct = Math.max(0, Math.min(100, Math.round(Number(curA.progress_pct) || 0)));
          const absProg = absBar.createDiv({ cls: "at-abs-now-prog" });
          const tr = absProg.createDiv({ cls: "at-abs-progress-track" });
          const fl = tr.createDiv({ cls: "at-abs-progress-fill" });
          fl.style.width = `${pct}%`;
          absProg.createSpan({
            cls: "at-panel-meta",
            text: curA.remaining_min ? `${pct}% · ${Math.round(curA.remaining_min)}m left` : `${pct}%`,
          });
          const absUrl = curA.url || absState?.url || s.audiobookshelfUrl || "";
          if (absUrl) {
            const listenB = absBar.createEl("button", { cls: "at-mini-btn active", attr: { type: "button" } });
            setAtButtonContent(listenB, "arrow-up-right", "Listen", { iconPos: "right", size: 11.5 });
            listenB.addEventListener("click", () => window.open(absUrl, "_blank", "noopener,noreferrer"));
          }
        }
      }

      const seriesTotals = new Map();
      for (const grp of seriesGrouped.series) {
        seriesTotals.set(grp.key, grp.totalCount);
      }

      // Fast lookup of all highlights per book (newest-first) for the dynamic Reading Now Highlight Note
      const latestHighlightByBook = new Map();
      const highlightsByBook = new Map();
      const pushBookHl = (key, hl) => {
        if (!key) return;
        if (!latestHighlightByBook.has(key)) latestHighlightByBook.set(key, hl);
        let arr = highlightsByBook.get(key);
        if (!arr) {
          arr = [];
          highlightsByBook.set(key, arr);
        }
        const normT = String(hl.text || "").trim().toLowerCase();
        if (!arr.some((x) => String(x.text || "").trim().toLowerCase() === normT)) {
          arr.push(hl);
        }
      };
      for (const hl of allHighlights) {
        if (!hl || !hl.text || hl.audioLink) continue;
        const sk = String(hl.slug || "").toLowerCase();
        const tk = String(hl.bookTitle || "").toLowerCase();
        const pk = String(hl.bookPath || "").toLowerCase();
        pushBookHl(sk, hl);
        pushBookHl(tk, hl);
        pushBookHl(pk, hl);
      }

      // Render one tactile, mode-aware draggable book card
      const renderCatalogCard = (parent, kb, cardOpts = {}) => {
        const isLead = Boolean(cardOpts.isLead);
        const isSub = Boolean(cardOpts.isSub);
        const isPin = pinnedSlugs.has(kb.slug);
        const isGridCard = !isLead && activeBooksLayout === "grid";
        const isListCard = !isLead && activeBooksLayout === "list";
        const normStatus = CORE.normalizeBookStatus(kb.status);
        const shelfColor = CORE.projectColor(kb.category || "Craft & Reference");
        const customBookColor = _sanitizeBookColor(kb.color || "");
        const cardAccent = customBookColor || shelfColor;
        const hasProgress = Number(kb.progress) > 0;
        const liveNarration =
          typeof this.plugin.getReaderNarrationForSlug === "function"
            ? this.plugin.getReaderNarrationForSlug(kb.slug)
            : null;
        const listenInfo = liveNarration?.view?.listenState || kb.listen || null;
        const hasListenSession = Boolean(
          listenInfo && (listenInfo.active || listenInfo.resumable || listenInfo.paused)
        );
        const isListeningPlaying = Boolean(liveNarration?.view?.ttsActive && !liveNarration.view.ttsPaused);
        const listenMetaText = hasListenSession
          ? `${isListeningPlaying ? "Listening now" : "Listening paused"}${
              listenInfo.chapter_label ? " · " + listenInfo.chapter_label : ""
            }`
          : "";
        const cardCls = [
          "at-book-card",
          "has-book-accent",
          customBookColor ? "has-custom-color" : "",
          isLead ? "at-book-lead-card" : "",
          isSub ? "at-book-sub-card" : "",
          isGridCard ? "is-grid-card" : "",
          isListCard ? "is-list-card" : "",
          isPin ? "is-pinned" : "",
          normStatus === "finished" ? "is-finished" : "",
          hasProgress ? "has-progress" : "",
          hasListenSession ? (isListeningPlaying ? "is-listening" : "is-listening-paused") : "",
        ]
          .filter(Boolean)
          .join(" ");
        const card = parent.createDiv({ cls: cardCls, attr: { draggable: "true" } });
        card.dataset.bookSlug = kb.slug || "";
        if (customBookColor) card.dataset.bookColor = customBookColor;
        card.style.setProperty("--book-shelf-color", cardAccent);
        card.style.setProperty("--book-hover-accent", cardAccent);
        card.addEventListener("dragstart", (e) => {
          this._draggedBook = { slug: kb.slug || "", category: kb.category || "" };
          card.addClass("is-dragging");
          e.dataTransfer?.setData("text/atelier-book-slug", kb.slug || "");
          e.dataTransfer?.setData("text/atelier-book-cat", kb.category || "");
          e.dataTransfer?.setData("text/plain", kb.slug || "");
        });
        card.addEventListener("dragend", () => {
          card.removeClass("is-dragging");
          setTimeout(() => {
            if (this._draggedBook?.slug === (kb.slug || "")) this._draggedBook = null;
          }, 80);
        });

        const recording=recordingMap.get(kb.audioId);
        if (recording) card.classList.add("has-audio");
        const coverSrc = recording?.art || (kb.cover_path ? (/^https?:\/\//i.test(kb.cover_path) ? kb.cover_path : this.resolveAsset(kb.cover_path)) : "");
        const openBook = (opts) =>
          kb.audioOnly
            ? listening.listen(kb.audioId)
            : this.openLibraryBook(kb, allCategoryNames, remoteBooks, {
                resumeListen: Boolean(opts && opts.resumeListen === true),
              });
        const openNote = async () => {
          if (kb.vault_note_path && this.app.vault.getAbstractFileByPath(kb.vault_note_path)) {
            await this.openPath(kb.vault_note_path, true);
          } else {
            const f = await this.plugin.ensureSmartBookNote(kb);
            if (f) {
              await this.plugin.dispatchMutation({ paths: [f.path], originView: this });
              await this.app.workspace.getLeaf("tab").openFile(f);
            }
          }
        };

        // Atmospheric cover-tinted ambient backdrop for Reading Now Hero Spotlight
        let leadAmbientEl = null;
        if (isLead) {
          leadAmbientEl = card.createDiv({
            cls: `at-book-lead-ambient${coverSrc ? " has-cover-blur" : ""}`,
            attr: { "aria-hidden": "true" },
          });
          if (coverSrc) {
            leadAmbientEl.style.backgroundImage = `url("${String(coverSrc).replace(/"/g, '\\"')}")`;
          }
        }

        const coverFrame = this.createBookCoverEl(card, coverSrc, kb.title, kb.format || "EPUB", openBook, {
          framed: true,
          author: kb.author || "",
          category: kb.category || "",
          shelfColor: cardAccent,
          progress: kb.progress || 0,
          status: normStatus,
          onCoverError: () => {
            if (leadAmbientEl) {
              leadAmbientEl.removeClass("has-cover-blur");
              leadAmbientEl.style.backgroundImage = "";
            }
          },
        });

        // Build reusable quick icon tools (Pin, Reading Lists, Inspector)
        const mountCardTools = (targetParent) => {
          const cardTools = targetParent.createDiv({ cls: "at-book-card-tools" });
          const pinB = cardTools.createEl("button", {
            cls: `at-book-edit-btn${isPin ? " pinned" : ""}`,
            attr: {
              type: "button",
              "data-action": "pin",
              title: isPin ? "Unpin from Reading Now" : "Pin to Reading Now",
              "aria-label": `${isPin ? "Unpin" : "Pin"} ${kb.title}`,
            },
          });
          setAtButtonContent(pinB, isPin ? "star-filled" : "star", "", { size: 13.5, filled: isPin });
          pinB.addEventListener("click", async (e) => {
            e.stopPropagation();
            await this.plugin.togglePinBook(kb.slug);
            await this.plugin.dispatchMutation({ originView: this, settingsOnly: true });
          });

          const shelfMenuB = cardTools.createEl("button", {
            cls: `at-book-edit-btn${Array.isArray(kb.shelves) && kb.shelves.length > 0 ? " has-shelves" : ""}`,
            attr: {
              type: "button",
              "data-action": "shelves",
              title: "Add to reading lists",
              "aria-label": `Reading lists for ${kb.title}`,
            },
          });
          setAtButtonContent(
            shelfMenuB,
            Array.isArray(kb.shelves) && kb.shelves.length > 0 ? "bookmark-filled" : "bookmark",
            "",
            { size: 13, filled: Array.isArray(kb.shelves) && kb.shelves.length > 0 }
          );
          shelfMenuB.addEventListener("click", (e) => {
            e.stopPropagation();
            this.openBookShelfQuickPopover(shelfMenuB, kb);
          });

          const editB = cardTools.createEl("button", {
            cls: "at-book-edit-btn",
            attr: {
              type: "button",
              "data-action": "edit",
              "aria-haspopup": "menu",
              "aria-expanded": "false",
              title: kb.audioOnly ? "Audiobook details and actions" : "More book actions",
              "aria-label": `More actions for ${kb.title}`,
            },
          });
          setAtButtonContent(editB, "more", "", { size: 14 });
          editB.addEventListener("click", (e) => {
            e.stopPropagation();
            this._openBookCardOverflowMenu(editB, kb, {
              allCategoryNames,
              remoteBooks,
              openNote,
            });
          });
          return cardTools;
        };

        // Build reusable primary/secondary action controls
        const fmt = String(kb.format || "EPUB").toUpperCase();
        const hasLocal = Boolean(kb.downloaded || kb.local_path);
        const hasRemote = Boolean(kb.remote_path);
        const mountActions = (targetParent) => {
          const act = targetParent.createDiv({ cls: "at-book-actions" });
          const actMain = act.createDiv({ cls: "at-book-actions-main" });
          const readB = actMain.createEl("button", {
            cls: isLead ? "at-btn primary" : `at-mini-btn${!isSub && (hasLocal || hasProgress) ? " active" : ""}`,
            attr: { type: "button" },
          });
          if (isLead) {
            if (hasListenSession) {
              readB.setAttribute("data-book-listen-action", kb.slug || "");
              readB.setAttribute("data-book-listen-lead", "1");
              setAtButtonContent(
                readB,
                "headphones",
                isListeningPlaying ? "Back to Listening" : "Continue Listening",
                { size: 13 }
              );
            } else {
              const leadLbl =
                hasProgress
                  ? "Continue Reading"
                  : hasLocal && fmt === "PDF"
                  ? "Open PDF"
                  : hasLocal || hasRemote
                  ? "Start Reading"
                  : "Attach Book File";
              setAtButtonContent(readB, "arrow-right", leadLbl, { iconPos: "right", size: 13 });
            }
          } else if (hasLocal && hasProgress && fmt !== "PDF") {
            readB.setText("Continue");
          } else if (hasLocal && fmt === "PDF") {
            readB.setText("Open PDF");
          } else if (hasLocal) {
            readB.setText("Read");
          } else if (hasRemote) {
            setAtButtonContent(readB, "arrow-down", "Read", { size: 12 });
          } else {
            readB.setText("Attach File");
          }
          readB.addEventListener("click", (e) => {
            e.stopPropagation();
            openBook({ resumeListen: isLead && hasListenSession });
          });

          if(recording){
            if(kb.audioOnly) readB.remove();
            else if(hasLocal || hasRemote) readB.setText("Read");
            const listen=actMain.createEl("button",{cls:"at-mini-btn active",attr:{type:"button"}});
            setAtButtonContent(listen,"headphones","Listen",{size:12});
            listen.onclick=e=>{e.stopPropagation();listening.listen(kb.audioId);};
          }
          if (!recording && hasListenSession && !isLead) {
            const listenB = actMain.createEl("button", {
              cls: "at-mini-btn active",
              attr: { type: "button", title: isListeningPlaying ? "Back to listening" : "Resume listening" },
            });
            listenB.setAttribute("data-book-listen-action", kb.slug || "");
            setAtButtonContent(listenB, "headphones", isListeningPlaying ? "Listening" : "Resume", { size: 12 });
            listenB.addEventListener("click", (e) => {
              e.stopPropagation();
              openBook({ resumeListen: true });
            });
          }
          const noteB = actMain.createEl("button", {
            cls: isLead ? "at-mini-btn ghost at-book-note-pill" : "at-sec-link at-book-note-btn",
            text: isLead ? "Book Note" : "Note",
            attr: { type: "button", title: kb.vault_note_path ? "Open Book Note" : "Create Smart Book Note" },
          });
          noteB.addEventListener("click", async (e) => {
            e.stopPropagation();
            await openNote();
          });

          if (isLead) {
            const detB = actMain.createEl("button", {
              cls: "at-sec-link at-book-details-link",
              text: recording ? "Audio details" : "Details",
              attr: { type: "button", title: recording ? "Open audiobook details" : "Open book inspector" },
            });
            detB.addEventListener("click", (e) => {
              e.stopPropagation();
              this.openBookDetailDialog(kb, allCategoryNames, remoteBooks, { audio: !!recording });
            });
          } else if (!isGridCard && !isListCard) {
            const fmtMeta = [];
            if (fmt && fmt !== "BOOK") fmtMeta.push(fmt);
            if (kb.highlights_count > 0) fmtMeta.push(`${kb.highlights_count} ${kb.highlights_count === 1 ? "note" : "notes"}`);
            if (fmtMeta.length > 0) {
              act.createSpan({ cls: "at-book-fmt-tag", text: fmtMeta.join(" · ") });
            }
          }
          return act;
        };

        // In Grid (Cover Shelf) mode: float tools & frosted quick actions directly over the sculptural cover!
        if (isGridCard && coverFrame) {
          mountCardTools(coverFrame);
          const coverOverlay = coverFrame.createDiv({ cls: "at-book-cover-overlay" });
          mountActions(coverOverlay);
        }

        const info = card.createDiv({ cls: "at-book-info" });
        const top = info.createDiv({ cls: "at-book-top-block" });

        const timeFormat = s.timeFormat || "12h";
        const lastReadMs = CORE.parseBookLastOpenedMs(kb);
        const lastReadRel =
          lastReadMs > 0 && typeof CORE.formatLastReadLabel === "function"
            ? CORE.formatLastReadLabel(kb)
            : "";
        const lastReadPrefixed =
          recording?.lastPlayed && recording.lastPlayed >= lastReadMs ? "Listened " + lastReadRel : lastReadMs > 0 && typeof CORE.formatLastReadLabel === "function"
            ? CORE.formatLastReadLabel(kb, { withPrefix: true })
            : "";
        const lastReadTip =
          lastReadMs > 0 && typeof CORE.formatLastReadTooltip === "function"
            ? CORE.formatLastReadTooltip(kb, { timeFormat })
            : "";
        const secondaryMetaText = !isLead && listenMetaText ? listenMetaText : lastReadPrefixed;
        const secondaryMetaTitle = !isLead && listenMetaText
          ? isListeningPlaying
            ? "Narration is playing"
            : "Narration is paused"
          : lastReadTip
          ? `Last read ${lastReadTip}`
          : lastReadPrefixed;

        if (isLead) {
          const leadTopRow = top.createDiv({ cls: "at-book-lead-top" });
          const leadEyebrow = leadTopRow.createDiv({ cls: "at-book-lead-eyebrow" });
          leadEyebrow.createSpan({ cls: "at-book-lead-kicker", text: "CONTINUE" });
          if (kb.category) {
            leadEyebrow.createSpan({ cls: "at-book-lead-dot", text: "·", attr: { "aria-hidden": "true" } });
            const cDot = leadEyebrow.createSpan({ cls: "at-book-shelf-dot", attr: { "aria-hidden": "true" } });
            cDot.style.background = cardAccent;
            leadEyebrow.createSpan({ cls: "at-book-lead-cat", text: kb.category });
          }
          if (hasListenSession && !liveNarration?.view?.ttsActive) {
            const listenPill = leadEyebrow.createSpan({
              cls: `at-book-listen-pill${isListeningPlaying ? " is-playing" : " is-paused"}`,
              attr: { title: isListeningPlaying ? "Narration is playing" : "Narration is paused" },
            });
            const wave = listenPill.createSpan({ cls: "at-book-listen-wave", attr: { "aria-hidden": "true" } });
            for (let i = 0; i < 3; i++) wave.createSpan();
            listenPill.createSpan({ text: isListeningPlaying ? "Listening now" : "Listening paused" });
          }
          mountCardTools(leadTopRow);
        }

        const titleRow = top.createDiv({ cls: "at-book-title-row" });
        if(recording){
          const badge=titleRow.createSpan({cls:"al-badge",attr:{title:"Audiobook","aria-label":"Audiobook"}});
          mountAtIcon(badge,"headphones",{size:13,accent:true});
        }
        const tEl = titleRow.createDiv({ cls: "at-book-title", text: kb.title });
        if(recording && !isGridCard){
          top.createDiv({cls:"at-panel-meta",text:recording.done ? "Listening complete" :
            "Track "+kb.audioTrack+" · "+atelierAudioStamp(kb.audioTime)+(kb.audioProgress?" · "+kb.audioProgress+"% listened":"")});
        }
        tEl.addEventListener("click", openBook);
        if (!isLead && !isGridCard) {
          mountCardTools(titleRow);
        }

        const authorRow = top.createDiv({ cls: "at-book-author" });
        if (isLead) {
          let leadItems = 0;
          const pushLeadPart = (buildFn) => {
            if (leadItems > 0) {
              authorRow.createSpan({ cls: "at-book-meta-sep", text: "·", attr: { "aria-hidden": "true" } });
            }
            buildFn();
            leadItems++;
          };
          if (kb.author) {
            pushLeadPart(() => authorRow.createSpan({ cls: "at-book-author-name", text: kb.author }));
          }
          if (lastReadPrefixed) {
            pushLeadPart(() =>
              authorRow.createSpan({
                cls: "at-book-last-read is-lead",
                text: lastReadPrefixed,
                attr: {
                  title: lastReadTip ? `Last read ${lastReadTip}` : lastReadPrefixed,
                  "data-last-read-ms": String(lastReadMs),
                },
              })
            );
          }
          if (kb.highlights_count > 0) {
            pushLeadPart(() =>
              authorRow.createSpan({ text: `${kb.highlights_count} ${kb.highlights_count === 1 ? "note" : "notes"}` })
            );
          }
          if (fmt && fmt !== "BOOK") {
            pushLeadPart(() => authorRow.createSpan({ text: fmt }));
          }
          if (leadItems === 0) {
            authorRow.createSpan({ text: fmt || "EPUB" });
          }
        } else if (isGridCard) {
          authorRow.setText(kb.author || kb.category || fmt || "EPUB");
          if (secondaryMetaText) {
            top.createDiv({
              cls: `at-book-last-read is-grid${!isLead && listenMetaText ? " is-listening" : ""}`,
              text: secondaryMetaText,
              attr: {
                title: secondaryMetaTitle,
                "data-last-read-ms": String(lastReadMs),
              },
            });
          }
        } else {
          if (kb.author) authorRow.createSpan({ cls: "at-book-author-name", text: kb.author });
          if (kb.category && this.libCategory === "all") {
            if (kb.author) authorRow.createSpan({ cls: "at-book-meta-sep", text: "·", attr: { "aria-hidden": "true" } });
            const sDot = authorRow.createSpan({ cls: "at-book-shelf-dot", attr: { "aria-hidden": "true" } });
            sDot.style.background = cardAccent;
            authorRow.createSpan({ cls: "at-book-cat-name", text: kb.category });
          } else if (!kb.author) {
            authorRow.createSpan({ cls: "at-book-cat-name", text: kb.category || fmt || "EPUB" });
          }
          if (isListCard && kb.highlights_count > 0) {
            authorRow.createSpan({ cls: "at-book-meta-sep", text: "·", attr: { "aria-hidden": "true" } });
            authorRow.createSpan({ text: `${kb.highlights_count} ${kb.highlights_count === 1 ? "note" : "notes"}` });
          }
          if (isListCard && listenMetaText) {
            authorRow.createSpan({ cls: "at-book-meta-sep", text: "·", attr: { "aria-hidden": "true" } });
            authorRow.createSpan({ cls: "at-book-listen-inline", text: listenMetaText });
          }
          if (!isListCard && secondaryMetaText) {
            top.createDiv({
              cls: `at-book-last-read is-card${!isLead && listenMetaText ? " is-listening" : ""}`,
              text: secondaryMetaText,
              attr: {
                title: secondaryMetaTitle,
                "data-last-read-ms": String(lastReadMs),
              },
            });
          }
        }

        // Quiet Grimmory signals (SVG icons only — zero raw Unicode stars!)
        const hasSeries = Boolean(kb.series);
        const hasRating = Number(kb.rating) > 0;
        const showStatusPill = normStatus === "finished" || normStatus === "paused" || normStatus === "dropped";
        if (hasSeries || hasRating || showStatusPill) {
          const badges = top.createDiv({ cls: "at-book-meta-pills" });
          if (hasSeries) {
            const totalInSeries = seriesTotals.get(kb.series.toLowerCase()) || 0;
            const orderText =
              kb.seriesIndex !== null && kb.seriesIndex !== undefined
                ? totalInSeries > 1
                  ? isGridCard
                    ? `#${kb.seriesIndex} · ${kb.series}`
                    : `${kb.series} · Book ${kb.seriesIndex} of ${totalInSeries}`
                  : `${kb.series} #${kb.seriesIndex}`
                : kb.series;
            const serPill = badges.createEl("button", {
              cls: "at-book-series-pill",
              text: orderText,
              attr: { type: "button", title: `View ${kb.series} series` },
            });
            serPill.addEventListener("click", (e) => {
              e.stopPropagation();
              this.libFilter = "series";
              this.libQuery = "";
              this.render({ preserveScroll: false });
            });
          }
          if (hasRating) {
            const rPill = badges.createSpan({ cls: "at-book-rating-pill", attr: { "aria-label": `Rated ${kb.rating} out of 5` } });
            mountAtIcon(rPill, "star-filled", { size: 10, filled: true, accent: true });
            rPill.createSpan({ text: String(kb.rating) });
          }
          if (showStatusPill) {
            const lbl = normStatus === "finished" ? "Finished" : normStatus === "paused" ? "Paused" : "Dropped";
            badges.createSpan({ cls: `at-book-status-badge status-${normStatus}`, text: lbl });
          }
        }

        // Reading Now Spotlight: Dynamic Highlight Note (cycle quotes, edit margin note, or add highlight inline!)
        if (isLead) {
          const bookKey = String(kb.slug || kb.title || "lead").toLowerCase();
          const rawPool = [
            ...(highlightsByBook.get(String(kb.slug || "").toLowerCase()) || []),
            ...(highlightsByBook.get(String(kb.title || "").toLowerCase()) || []),
            ...(highlightsByBook.get(String(kb.vault_note_path || "").toLowerCase()) || []),
          ];
          const seenLeadTxt = new Set();
          const bookHls = [];
          for (const h of rawPool) {
            const nt = String(h?.text || "").trim().toLowerCase();
            if (!nt || seenLeadTxt.has(nt)) continue;
            seenLeadTxt.add(nt);
            bookHls.push({ ...h });
          }

          if (!this._leadHlIdxByBook) this._leadHlIdxByBook = new Map();
          let editingNote = false;
          let addingHighlight = false;
          let draftColor = "amber";

          const leadBookMeta = () => ({
            slug: kb.slug || CORE.slugifyBookKey(kb.title || "book"),
            title: kb.title || "",
            author: kb.author || "",
            category: kb.category || "",
            vault_note_path: kb.vault_note_path || "",
            local_epub_path: kb.local_epub_path || "",
            cover_path: kb.cover_path || "",
          });

          const hlRegion = top.createDiv({
            cls: "at-book-lead-hl-region",
            attr: { "data-book-lead-hl": bookKey },
          });

          const renderLeadHlRegion = () => {
            hlRegion.empty();
            const savedIdx = Number(this._leadHlIdxByBook.get(bookKey) || 0);
            const hlIdx = bookHls.length > 0 ? ((savedIdx % bookHls.length) + bookHls.length) % bookHls.length : 0;
            this._leadHlIdxByBook.set(bookKey, hlIdx);

            // Inline Highlight + Margin Note Composer
            if (addingHighlight) {
              const comp = hlRegion.createDiv({ cls: "at-book-lead-hl-composer" });
              comp.addEventListener("click", (e) => e.stopPropagation());
              const qTa = comp.createEl("textarea", {
                cls: "at-book-lead-hl-ta",
                attr: {
                  rows: "2",
                  placeholder: "Capture a quote, passage, or reading thought… (Cmd/Ctrl+Enter to save)",
                  "aria-label": "Highlight quote or passage",
                },
              });
              const nInp = comp.createEl("input", {
                cls: "at-book-lead-hl-inp",
                type: "text",
                placeholder: "Margin note (optional)…",
                attr: { "aria-label": "Margin note" },
              });
              const cFoot = comp.createDiv({ cls: "at-book-lead-hl-composer-foot" });
              const swatchRow = cFoot.createDiv({ cls: "at-book-lead-hl-swatches" });
              for (const sw of [
                ["amber", "Amber"],
                ["sage", "Sage"],
                ["sky", "Sky"],
                ["rose", "Rose"],
              ]) {
                const swB = swatchRow.createEl("button", {
                  cls: `at-book-lead-hl-swatch is-${sw[0]}${draftColor === sw[0] ? " is-active" : ""}`,
                  attr: { type: "button", title: sw[1], "aria-label": `${sw[1]} highlight` },
                });
                swB.addEventListener("click", (e) => {
                  e.stopPropagation();
                  draftColor = sw[0];
                  swatchRow.querySelectorAll(".at-book-lead-hl-swatch").forEach((el) => {
                    el.classList.toggle("is-active", el === swB);
                  });
                });
              }
              const cActs = cFoot.createDiv({ cls: "at-book-lead-hl-composer-acts" });
              const cancelB = cActs.createEl("button", {
                cls: "at-book-lead-hl-btn",
                text: "Cancel",
                attr: { type: "button" },
              });
              cancelB.addEventListener("click", (e) => {
                e.stopPropagation();
                addingHighlight = false;
                renderLeadHlRegion();
              });
              const saveB = cActs.createEl("button", {
                cls: "at-book-lead-hl-btn is-save",
                text: "Save Note",
                attr: { type: "button", "data-action": "lead-hl-save-new" },
              });
              const commitNew = async () => {
                const txt = qTa.value.trim();
                const noteTxt = nInp.value.trim();
                if (!txt) {
                  qTa.focus();
                  return;
                }
                saveB.disabled = true;
                try {
                  const res = await this.plugin.addQuoteToBook(leadBookMeta(), {
                    text: txt,
                    note: noteTxt,
                    color: draftColor,
                  });
                  if (res?.notePath && !kb.vault_note_path) kb.vault_note_path = res.notePath;
                  const createdHl = res?.highlight || {
                    id: `q_${Date.now()}`,
                    text: txt,
                    note: noteTxt,
                    color: draftColor,
                    chapterTitle: "",
                  };
                  bookHls.unshift({ ...createdHl });
                  kb.highlights_count = Math.max(bookHls.length, (kb.highlights_count || 0) + 1);
                  this._leadHlIdxByBook.set(bookKey, 0);
                  addingHighlight = false;
                  editingNote = false;
                  this.plugin.playSound?.("click");
                  new Notice("Highlight note saved to book.");
                  renderLeadHlRegion();
                } finally {
                  saveB.disabled = false;
                }
              };
              saveB.addEventListener("click", (e) => {
                e.stopPropagation();
                commitNew();
              });
              const onKey = (ev) => {
                ev.stopPropagation();
                if ((ev.metaKey || ev.ctrlKey) && ev.key === "Enter") {
                  ev.preventDefault();
                  commitNew();
                } else if (ev.key === "Escape") {
                  ev.preventDefault();
                  addingHighlight = false;
                  renderLeadHlRegion();
                }
              };
              qTa.addEventListener("keydown", onKey);
              nInp.addEventListener("keydown", (ev) => {
                ev.stopPropagation();
                if (ev.key === "Enter") {
                  ev.preventDefault();
                  commitNew();
                } else if (ev.key === "Escape") {
                  ev.preventDefault();
                  addingHighlight = false;
                  renderLeadHlRegion();
                }
              });
              setTimeout(() => qTa.focus(), 15);
              return;
            }

            // Live narration teleprompter: while this book is being read aloud,
            // the quote slot follows the current sentence instead of a saved highlight.
            const liveNarration =
              typeof this.plugin.getReaderNarrationForSlug === "function"
                ? this.plugin.getReaderNarrationForSlug(kb.slug)
                : null;
            const liveView = liveNarration?.view;
            if (liveView?.ttsActive && !editingNote) {
              const liveBox = hlRegion.createEl("button", {
                cls: "at-book-live-quote",
                attr: {
                  type: "button",
                  "data-book-live-quote": bookKey,
                  title: "Return to narration",
                },
              });
              liveBox.createSpan({ cls: "at-book-live-quote-text" });
              const liveMeta = liveBox.createSpan({ cls: "at-book-live-quote-meta" });
              const liveWave = liveMeta.createSpan({
                cls: "at-book-live-quote-wave",
                attr: { "aria-hidden": "true" },
              });
              for (let i = 0; i < 3; i++) liveWave.createSpan();
              liveMeta.createSpan({ cls: "at-book-live-quote-status" });
              liveMeta.createSpan({ cls: "at-book-live-quote-detail" });
              liveBox.createSpan({
                cls: "at-book-live-quote-arrow",
                text: "↗",
                attr: { "aria-hidden": "true" },
              });
              liveBox.addEventListener("click", (e) => {
                e.stopPropagation();
                const target = this.plugin.getReaderNarrationForSlug?.(kb.slug);
                if (target?.leaf) {
                  this.plugin.app?.workspace?.revealLeaf?.(target.leaf);
                  this.plugin.app?.workspace?.setActiveLeaf?.(target.leaf, { focus: true });
                  if (target.view?.ttsPaused) target.view.toggleListen?.();
                  this.plugin.syncReaderAudioPill?.();
                } else {
                  openBook({ resumeListen: true });
                }
              });
              this.plugin.syncReaderLiveQuoteElement?.(liveBox, kb.slug);
              return;
            }

            // Dynamic Highlight Note Card (book has >= 1 highlight)
            if (bookHls.length > 0) {
              const activeHl = bookHls[hlIdx];
              const activeHlCol = _normalizeHlColor(activeHl.color);
              const hlBox = hlRegion.createDiv({
                cls: `at-book-lead-hl-box hl-${activeHlCol}`,
                attr: { "data-hl-color": activeHlCol },
              });
              hlBox.addEventListener("click", (e) => e.stopPropagation());

              const quoteEl = hlBox.createDiv({
                cls: `at-book-lead-quote${bookHls.length > 1 ? " is-cyclable" : ""}`,
                text: `“${String(activeHl.text).trim()}”`,
                attr: bookHls.length > 1 ? { title: "Click to show next highlight" } : {},
              });
              if (bookHls.length > 1) {
                quoteEl.addEventListener("click", (e) => {
                  e.stopPropagation();
                  if (editingNote) return;
                  this._leadHlIdxByBook.set(bookKey, (hlIdx + 1) % bookHls.length);
                  this.plugin.playSound?.("click");
                  renderLeadHlRegion();
                });
              }

              if (editingNote) {
                const edRow = hlBox.createDiv({ cls: "at-book-lead-hl-edit-row" });
                const noteInp = edRow.createEl("input", {
                  cls: "at-book-lead-hl-inp",
                  type: "text",
                  value: activeHl.note || "",
                  placeholder: "Write a margin note… (Enter to save)",
                  attr: { "aria-label": "Edit margin note" },
                });
                const saveNoteB = edRow.createEl("button", {
                  cls: "at-book-lead-hl-btn is-save",
                  text: "Save",
                  attr: { type: "button", "data-action": "lead-hl-save-note" },
                });
                const cancelNoteB = edRow.createEl("button", {
                  cls: "at-book-lead-hl-btn",
                  text: "Cancel",
                  attr: { type: "button" },
                });
                const commitNote = async () => {
                  const nextNote = noteInp.value.trim();
                  saveNoteB.disabled = true;
                  try {
                    const res = await this.plugin.addQuoteToBook(leadBookMeta(), {
                      id: activeHl.id,
                      text: activeHl.text,
                      note: nextNote,
                      clearNote: !nextNote,
                      chapterTitle: activeHl.chapterTitle || "",
                      chapterIndex: Number.isInteger(activeHl.chapterIndex) ? activeHl.chapterIndex : 0,
                      color: activeHl.color || "amber",
                    });
                    if (res?.notePath && !kb.vault_note_path) kb.vault_note_path = res.notePath;
                    activeHl.note = nextNote;
                    editingNote = false;
                    this.plugin.playSound?.("click");
                    new Notice(nextNote ? "Margin note saved." : "Margin note cleared.");
                    renderLeadHlRegion();
                  } finally {
                    saveNoteB.disabled = false;
                  }
                };
                saveNoteB.addEventListener("click", (e) => {
                  e.stopPropagation();
                  commitNote();
                });
                cancelNoteB.addEventListener("click", (e) => {
                  e.stopPropagation();
                  editingNote = false;
                  renderLeadHlRegion();
                });
                noteInp.addEventListener("keydown", (ev) => {
                  ev.stopPropagation();
                  if (ev.key === "Enter") {
                    ev.preventDefault();
                    commitNote();
                  } else if (ev.key === "Escape") {
                    ev.preventDefault();
                    editingNote = false;
                    renderLeadHlRegion();
                  }
                });
                setTimeout(() => {
                  if (noteInp.isConnected) {
                    noteInp.focus();
                    noteInp.setSelectionRange(noteInp.value.length, noteInp.value.length);
                  }
                }, 15);
              } else if (activeHl.note && String(activeHl.note).trim()) {
                const noteEl = hlBox.createDiv({
                  cls: "at-book-lead-hl-note",
                  text: `— ${String(activeHl.note).trim()}`,
                  attr: { title: "Click to edit margin note" },
                });
                noteEl.addEventListener("click", (e) => {
                  e.stopPropagation();
                  editingNote = true;
                  renderLeadHlRegion();
                });
              }

              const metaBar = hlBox.createDiv({ cls: "at-book-lead-hl-bar" });
              const metaParts = [];
              if (activeHl.chapterTitle) metaParts.push(String(activeHl.chapterTitle).trim());
              if (bookHls.length > 1) metaParts.push(`${hlIdx + 1} / ${bookHls.length}`);
              else if (metaParts.length === 0) metaParts.push("Highlight Note");
              metaBar.createSpan({ cls: "at-book-lead-hl-meta", text: metaParts.join(" · ") });

              const hlActs = metaBar.createDiv({ cls: "at-book-lead-hl-acts" });
              if (bookHls.length > 1) {
                const prevB = hlActs.createEl("button", {
                  cls: "at-book-lead-hl-btn is-nav",
                  text: "‹",
                  attr: { type: "button", title: "Previous highlight", "aria-label": "Previous highlight", "data-action": "lead-hl-prev" },
                });
                prevB.addEventListener("click", (e) => {
                  e.stopPropagation();
                  editingNote = false;
                  this._leadHlIdxByBook.set(bookKey, (hlIdx - 1 + bookHls.length) % bookHls.length);
                  this.plugin.playSound?.("click");
                  renderLeadHlRegion();
                });
                const nextB = hlActs.createEl("button", {
                  cls: "at-book-lead-hl-btn is-nav",
                  text: "›",
                  attr: { type: "button", title: "Next highlight", "aria-label": "Next highlight", "data-action": "lead-hl-next" },
                });
                nextB.addEventListener("click", (e) => {
                  e.stopPropagation();
                  editingNote = false;
                  this._leadHlIdxByBook.set(bookKey, (hlIdx + 1) % bookHls.length);
                  this.plugin.playSound?.("click");
                  renderLeadHlRegion();
                });
              }

              if (!editingNote) {
                const editNoteB = hlActs.createEl("button", {
                  cls: "at-book-lead-hl-btn",
                  text: activeHl.note ? "Edit note" : "+ Note",
                  attr: { type: "button", "data-action": "lead-hl-edit-note" },
                });
                editNoteB.addEventListener("click", (e) => {
                  e.stopPropagation();
                  editingNote = true;
                  renderLeadHlRegion();
                });
              }

              const addHlB = hlActs.createEl("button", {
                cls: "at-book-lead-hl-btn is-accent",
                text: "+ Highlight",
                attr: { type: "button", "data-action": "lead-hl-add" },
              });
              addHlB.addEventListener("click", (e) => {
                e.stopPropagation();
                editingNote = false;
                addingHighlight = true;
                renderLeadHlRegion();
              });
              return;
            }

            // Fallback when #1 book has 0 highlights: quiet synopsis + inline "+ Highlight note" cue
            if (kb.description && String(kb.description).trim()) {
              const cleanSyn =
                typeof CORE.cleanBookSummaryText === "function"
                  ? CORE.cleanBookSummaryText(kb.description, 260)
                  : String(kb.description).trim().slice(0, 260);
              if (cleanSyn) {
                hlRegion.createDiv({
                  cls: "at-book-lead-summary",
                  text: cleanSyn,
                });
              }
            }
            const emptyAddB = hlRegion.createEl("button", {
              cls: "at-book-lead-hl-empty-btn",
              text: "+ Highlight note",
              attr: { type: "button", "data-action": "lead-hl-add", title: "Add a highlight & margin note to this book" },
            });
            emptyAddB.addEventListener("click", (e) => {
              e.stopPropagation();
              addingHighlight = true;
              renderLeadHlRegion();
            });
          };

          renderLeadHlRegion();
        }

        // Ledger List: clean dedicated tabular Last Read cue aligned before progress & actions
        if (isListCard && lastReadRel) {
          info.createSpan({
            cls: "at-book-list-last-read",
            text: lastReadRel,
            attr: {
              title: lastReadTip ? `Last read ${lastReadTip}` : `Last read ${lastReadRel}`,
              "aria-label": lastReadTip ? `Last read ${lastReadTip}` : `Last read ${lastReadRel}`,
              "data-last-read-ms": String(lastReadMs),
            },
          });
        }

        // Proportional progress bar + tabular percentage (shown on Lead, Cards, and List; Grid uses integrated cover progress bar)
        if (hasProgress && !isGridCard) {
          const progRow = info.createDiv({ cls: "at-book-prog-row" });
          const tr = progRow.createDiv({ cls: "at-thread" });
          tr.createDiv({ cls: "at-thread-fill", attr: { style: `width:${kb.progress}%` } });
          progRow.createSpan({ cls: "at-book-prog-pct", text: `${kb.progress}%` });
        }

        if (normStatus === "finished" && hasSeries && typeof CORE.getNextBookInSeries === "function") {
          const nextBk = CORE.getNextBookInSeries(kb, remoteBooks);
          if (nextBk) {
            const nextCue = info.createEl("button", {
              cls: "at-book-next-series",
              text: `Next in Series: ${nextBk.seriesIndex ? `#${nextBk.seriesIndex} ` : ""}${nextBk.title} →`,
              attr: { type: "button" },
            });
            nextCue.addEventListener("click", (e) => {
              e.stopPropagation();
              if(nextBk.audioOnly) listening.listen(nextBk.audioId);
              else this.openLibraryBook(nextBk);
            });
          }
        }

        if (!isGridCard) {
          mountActions(info);
        }
      };

      // Highlights Knowledge Stream & Daily Review Loop
      if (this.libFilter === "highlights") {
        const resolveHlActionState = (hlObj) => {
          const rsBooksMap = data.readingState?.books || {};
          const slugKey = hlObj.slug || CORE.slugifyBookKey(hlObj.bookTitle || "");
          const rsEntry = rsBooksMap[slugKey];
          const normT = EPUB_CORE.cleanQuoteDisplayText(hlObj.text || "").toLowerCase();
          if (rsEntry && Array.isArray(rsEntry.highlights)) {
            const match = rsEntry.highlights.find(
              (h) =>
                h &&
                ((hlObj.id && h.id === hlObj.id) ||
                  (normT && EPUB_CORE.cleanQuoteDisplayText(h.text || "").toLowerCase() === normT))
            );
            if (match && match.isActionItem) {
              return { isActionItem: true, actionText: match.actionText || "" };
            }
          }
          return { isActionItem: Boolean(hlObj.isActionItem), actionText: hlObj.actionText || "" };
        };

        const resolveHlBookMeta = (hlObj) => {
          const matchedBook =
            remoteBooks.find((b) => (hlObj.slug && b.slug === hlObj.slug) || (hlObj.bookPath && b.vault_note_path === hlObj.bookPath)) ||
            remoteBooks.find((b) => String(b.title || "").toLowerCase() === String(hlObj.bookTitle || "").toLowerCase());
          return (
            matchedBook || {
              slug: hlObj.slug || CORE.slugifyBookKey(hlObj.bookTitle || "book"),
              title: hlObj.bookTitle || "Book",
              author: hlObj.author || "",
              vault_note_path: hlObj.bookPath || "",
              local_epub_path: hlObj.epubPath || "",
            }
          );
        };

        const mountHighlightActionItemUi = (cardEl, actsEl, hlObj, opts = {}) => {
          const st = resolveHlActionState(hlObj);
          const badgeSlot = cardEl.createDiv({ cls: "at-hl-action-slot" });
          const renderBadge = (isAct, actTxt) => {
            badgeSlot.empty();
            if (!isAct) return;
            const ab = badgeSlot.createDiv({ cls: "at-hl-action-badge" });
            mountAtIcon(ab, "task", { size: 11, accent: true });
            ab.createSpan({
              text: actTxt && actTxt !== hlObj.text ? `Action: ${actTxt}` : "Action Item",
            });
          };
          renderBadge(st.isActionItem, st.actionText);

          const formHost = cardEl.createDiv({ cls: "at-hl-inline-action-host" });
          const actBtn = actsEl.createEl("button", {
            cls: `at-mini-btn ghost${opts.secCls ? " at-hl-sec-btn" : ""}`,
            attr: {
              type: "button",
              "data-action": "hl-action-item",
              title: "Turn highlight into a Book Action Item",
            },
          });
          setAtButtonContent(actBtn, "task", st.isActionItem ? "+ Action" : "Action Item", {
            size: 12,
            accent: st.isActionItem,
          });
          actBtn.addEventListener("click", () => {
            if (formHost.childElementCount > 0) {
              formHost.empty();
              return;
            }
            const form = formHost.createDiv({ cls: "at-hl-inline-action-form" });
            const inp = form.createEl("input", {
              cls: "at-inline-input",
              type: "text",
              placeholder: "Concrete action item from this highlight…",
            });
            inp.value = st.actionText || (hlObj.text.length > 96 ? `${hlObj.text.slice(0, 93).trim()}…` : hlObj.text);
            const ctrls = form.createDiv({ cls: "at-hl-inline-action-ctrls" });
            let dueOn = true;
            const dueB = ctrls.createEl("button", {
              cls: "at-due-today-pill is-on",
              text: "Due Today",
              attr: { type: "button", "aria-pressed": "true" },
            });
            dueB.addEventListener("click", () => {
              dueOn = !dueOn;
              dueB.toggleClass("is-on", dueOn);
              dueB.setAttribute("aria-pressed", dueOn ? "true" : "false");
            });
            const addB = ctrls.createEl("button", { cls: "at-mini-btn active", text: "Add", attr: { type: "button" } });
            const cancelB = ctrls.createEl("button", { cls: "at-sec-link", text: "Cancel", attr: { type: "button" } });
            cancelB.addEventListener("click", () => formHost.empty());
            const commit = async () => {
              const val = inp.value.trim();
              if (!val) return;
              addB.disabled = true;
              try {
                await this.plugin.createActionItemFromHighlight(resolveHlBookMeta(hlObj), {
                  actionText: val,
                  quoteText: hlObj.text,
                  chapterLabel: hlObj.chapterTitle || "",
                  highlightId: hlObj.id || "",
                  scheduleToday: dueOn,
                });
                st.isActionItem = true;
                st.actionText = val;
                hlObj.isActionItem = true;
                hlObj.actionText = val;
                renderBadge(true, val);
                setAtButtonContent(actBtn, "task", "+ Action", { size: 12, accent: true });
                formHost.empty();
              } finally {
                addB.disabled = false;
              }
            };
            addB.addEventListener("click", commit);
            inp.addEventListener("keydown", (ev) => {
              if (ev.key === "Enter") {
                ev.preventDefault();
                commit();
              } else if (ev.key === "Escape") {
                formHost.empty();
              }
            });
            setTimeout(() => {
              inp.focus();
              inp.select();
              inp.scrollLeft = 0;
            }, 20);
          });
        };

        if (this.libHlMode === "review") {
          stageCountEl.setText(String(reviewDeck.length));
          stageCountEl.style.display = "none"; // the Review tab already carries the count
          const deckWrap = stage.createDiv({ cls: "at-review-deck" });
          if (reviewDeck.length === 0) {
            const doneBox = deckWrap.createDiv({ cls: "at-review-done" });
            doneBox.createEl("h3", {
              cls: "at-review-done-title",
              text: allHighlights.length === 0 ? "No highlights yet" : "Daily review complete",
            });
            doneBox.createDiv({
              cls: "at-panel-meta",
              text:
                allHighlights.length === 0
                  ? "Highlight passages while reading to build your recall deck."
                  : "Today's highlights are reviewed. Fresh quotes return tomorrow.",
            });
            const backBtn = doneBox.createEl("button", { cls: "at-action-btn accent", text: "View Stream", attr: { type: "button" } });
            backBtn.addEventListener("click", () => {
              this.libHlMode = "stream";
              this.render({ preserveScroll: false });
            });
            return;
          }

          if (this.reviewIdx >= reviewDeck.length) this.reviewIdx = 0;
          const hl = reviewDeck[this.reviewIdx];
          const reviewNumber = reviewedToday + this.reviewIdx + 1;
          const reviewTotal = reviewedToday + reviewDeck.length;
          const progHead = deckWrap.createDiv({ cls: "at-review-progress" });
          progHead.createSpan({
            cls: "at-panel-meta",
            text: `DAILY REVIEW · ${reviewNumber} / ${reviewTotal}`,
          });
          const progRight = progHead.createDiv({ cls: "at-top-actions", attr: { style: "gap:8px;" } });
          if (this.reviewIdx > 0) {
            const prevB = progRight.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
            setAtButtonContent(prevB, "arrow-left", "Prev", { size: 12.5 });
            prevB.addEventListener("click", () => {
              this.reviewIdx = Math.max(0, this.reviewIdx - 1);
              this.render({ preserveScroll: true });
            });
          }

          const track = deckWrap.createDiv({ cls: "at-review-track" });
          const pct = Math.round((reviewNumber / reviewTotal) * 100);
          track.createDiv({ cls: "at-review-bar", attr: { style: `width:${pct}%` } });

          const revColor = _normalizeHlColor(hl.color);
          const revColorMeta = _getHlColorMeta(revColor);
          const card = deckWrap.createDiv({
            cls: `at-review-card hl-${revColor}`,
            attr: { "data-hl-color": revColor },
          });
          card.setAttribute("aria-label", `${revColorMeta.label} highlight. Swipe right to keep, left to snooze, up for mastered.`);
          card.createDiv({ cls: "at-review-quote", text: `“${hl.text}”` });
          if (hl.note) card.createDiv({ cls: "at-hl-stream-note", text: hl.note });

          const meta = card.createDiv({ cls: "at-review-meta" });
          meta.createSpan({ cls: "at-hl-stream-book", text: hl.bookTitle });
          const cleanChap = String(hl.chapterTitle || "").replace(/[,\s]+$/, "");
          const subBits = [hl.author, cleanChap].filter(Boolean);
          if (subBits.length) meta.createSpan({ cls: "at-panel-meta", text: subBits.join(" · ") });

          const primaryActs = card.createDiv({ cls: "at-review-actions" });
          const kbdBtn = (cls, icon, label, key, act) => {
            const b = primaryActs.createEl("button", { cls, attr: { type: "button", "aria-keyshortcuts": key.toLowerCase(), "data-review-act": act } });
            setAtButtonContent(b, icon, label, { size: 13 });
            b.createEl("kbd", { cls: "at-review-kbd", text: key, attr: { "aria-hidden": "true" } });
            b.addEventListener("click", () => this.handleReviewAction(hl, act));
            return b;
          };
          kbdBtn("at-action-btn accent", "check", "Keep", "K", "keep");
          kbdBtn("at-action-btn", "award", "Mastered", "M", "mastered");
          kbdBtn("at-action-btn", "clock", "Snooze", "S", "snooze");

          const subActs = primaryActs.createDiv({ cls: "at-review-sub-actions is-inline" });
          if (hl.epubPath || hl.bookPath) {
            const openB = subActs.createEl("button", { cls: "at-mini-btn", attr: { type: "button" } });
            setAtButtonContent(openB, "arrow-up-right", hl.epubPath ? "Jump" : "Note", { iconPos: "right", size: 12 });
            openB.addEventListener("click", () => {
              if (hl.epubPath) {
                this.plugin.openEpubBook({
                  slug: hl.slug,
                  title: hl.bookTitle,
                  author: hl.author,
                  local_epub_path: hl.epubPath,
                  vault_note_path: hl.bookPath,
                  chapterIndex: hl.chapterIndex,
                });
              } else if (hl.bookPath) {
                this.openPath(hl.bookPath, true);
              }
            });
          }
          mountHighlightActionItemUi(card, subActs, hl, { secCls: false });
          const ideaB = subActs.createEl("button", { cls: "at-mini-btn ghost", attr: { type: "button" } });
          setAtButtonContent(ideaB, "lightbulb", "Idea", { size: 12 });
          ideaB.addEventListener("click", () => this.plugin.createScriptIdeaFromQuote(hl.text, hl.bookTitle, hl.chapterTitle));
          const cardB = subActs.createEl("button", { cls: "at-mini-btn ghost", attr: { type: "button" } });
          setAtButtonContent(cardB, "card-export", "Card", { size: 12 });
          cardB.addEventListener("click", () => this.plugin.exportQuoteCardPng(hl.text, hl.bookTitle, hl.author, hl.slug));
          // Secondary tools: icon-only after Jump, named by aria-label (Obsidian shows it as the tooltip).
          subActs.querySelectorAll("button").forEach((b, bi) => {
            if (bi === 0 && (hl.epubPath || hl.bookPath)) return;
            const lbl = (b.innerText || "").trim();
            if (lbl && !b.getAttribute("aria-label")) b.setAttribute("aria-label", lbl);
            b.removeAttribute("title");
            b.classList.add("is-icon-only");
          });
          this._bindReviewSwipe?.(card, (act) => this.handleReviewAction(hl, act));
          return;
        }

        const filteredHl = filteredHlList;
        stageCountEl.setText(String(filteredHl.length));
        if (filteredHl.length === allHighlights.length) stageCountEl.style.display = "none"; // only meaningful when narrowed
        if (filteredHl.length === 0) {
          const emp = stage.createDiv({ cls: "at-panel at-home-empty-card" });
          const hasFilter = Boolean(q || activeHlColor !== "all" || activeHlBook !== "all");
          emp.createEl("h4", {
            cls: "at-panel-title",
            text: hasFilter ? "No matching highlights" : "No highlights captured yet",
          });
          const empActs = emp.createDiv({ cls: "at-top-actions", attr: { style: "margin-top:8px;" } });
          if (hasFilter) {
            const clrB = empActs.createEl("button", { cls: "at-action-btn accent", text: "Clear Filters", attr: { type: "button" } });
            clrB.addEventListener("click", () => {
              this.libQuery = "";
              this.libHlColor = "all";
              this.libHlBook = "all";
              this.render({ preserveScroll: false });
            });
          } else if (remoteBooks.length > 0) {
            const readB = empActs.createEl("button", { cls: "at-action-btn accent", text: "Browse Library", attr: { type: "button" } });
            readB.addEventListener("click", () => {
              this.libFilter = readingBooks.length > 0 ? "reading" : "kavita";
              this.render({ preserveScroll: false });
            });
          }
          return;
        }
        const stream = stage.createDiv({ cls: "at-hl-stream" });
        for (const hl of filteredHl.slice(0, this.libLimit)) {
          const hlColor = _normalizeHlColor(hl.color);
          const hlColorMeta = _getHlColorMeta(hlColor);
          const card = stream.createDiv({
            cls: `at-hl-stream-card hl-${hlColor}`,
            attr: { "data-hl-color": hlColor },
          });
          card.setAttribute("aria-label", `${hlColorMeta.label} highlight`);
          const createdFmt =
            hl.created && typeof CORE.formatDateDisplay === "function"
              ? CORE.formatDateDisplay(hl.created, s.dateFormat || "MMM D", todayStr)
              : hl.created;
          card.createDiv({ cls: "at-hl-stream-quote", text: `“${hl.text}”` });
          if (hl.note) card.createDiv({ cls: "at-hl-stream-note", text: hl.note });
          const foot = card.createDiv({ cls: "at-hl-stream-foot" });
          const meta = foot.createDiv({ cls: "at-hl-stream-meta" });
          meta.createSpan({ cls: "at-hl-stream-book", text: hl.bookTitle });
          const cleanChap = String(hl.chapterTitle || "").replace(/[,\s]+$/, "");
          const subBits = [hl.author, cleanChap, createdFmt].filter(Boolean);
          if (subBits.length) meta.createSpan({ cls: "at-panel-meta", text: subBits.join(" · ") });

          const acts = foot.createDiv({ cls: "at-top-actions at-hl-stream-acts" });
          if (hl.audioLink) {
            card.setAttribute("aria-label","Listening bookmark");
            const jump=acts.createEl("button",{cls:"at-mini-btn active",text:"Listen",attr:{type:"button"}});
            jump.onclick=()=>listening.openLink(hl.audioLink);
            continue;
          }
          if (hl.epubPath || hl.bookPath) {
            const openB = acts.createEl("button", { cls: "at-mini-btn", attr: { type: "button" } });
            setAtButtonContent(openB, "arrow-up-right", hl.epubPath ? "Jump" : "Note", { iconPos: "right", size: 12 });
            openB.addEventListener("click", () => {
              if (hl.epubPath) {
                this.plugin.openEpubBook({
                  slug: hl.slug,
                  title: hl.bookTitle,
                  author: hl.author,
                  local_epub_path: hl.epubPath,
                  vault_note_path: hl.bookPath,
                  chapterIndex: hl.chapterIndex,
                });
              } else if (hl.bookPath) {
                this.openPath(hl.bookPath, true);
              }
            });
          }
          mountHighlightActionItemUi(card, acts, hl, { secCls: true });
          const ideaB = acts.createEl("button", { cls: "at-mini-btn ghost at-hl-sec-btn", attr: { type: "button" } });
          setAtButtonContent(ideaB, "lightbulb", "Idea", { size: 12 });
          ideaB.addEventListener("click", () => this.plugin.createScriptIdeaFromQuote(hl.text, hl.bookTitle, hl.chapterTitle));
          const cardB = acts.createEl("button", { cls: "at-mini-btn ghost at-hl-sec-btn", attr: { type: "button" } });
          setAtButtonContent(cardB, "card-export", "Card", { size: 12 });
          cardB.addEventListener("click", () => this.plugin.exportQuoteCardPng(hl.text, hl.bookTitle, hl.author, hl.slug));
        }
        if (filteredHl.length > this.libLimit) {
          const moreWrap = stage.createDiv({ cls: "at-list-more-wrap" });
          const loadB = moreWrap.createEl("button", {
            cls: "at-action-btn accent",
            text: `Load more (${filteredHl.length - this.libLimit} remaining)`,
            attr: { type: "button" },
          });
          loadB.addEventListener("click", () => {
            this.libLimit += 24;
            this.render({ preserveScroll: true });
          });
        }
        return;
      }

      const booksLayoutCls = [
        `at-books-mode-${activeBooksLayout}`,
        activeBooksLayout !== "list" && activeBooksDens === "compact" ? "is-compact" : "",
        activeBooksLayout !== "list" && activeBooksDens === "large" ? "is-large" : "",
        activeBooksLayout === "grid" && activeShelfStyle === "ledge" ? "is-shelf-ledge" : "",
      ]
        .filter(Boolean)
        .join(" ");

      // Series Grouping & Reading Order View
      if (!q && this.libFilter === "series") {
        const filteredForSeries = remoteBooks.filter((g) => {
          if (!atelierBookFormat(g,this.libFormat)) return false;
          if (activeLibStatus !== "all" && CORE.normalizeBookStatus(g.status) !== activeLibStatus) return false;
          return true;
        });
        const { series } = CORE.groupBooksBySeries(filteredForSeries, { activeFirst: true });
        stageCountEl.setText(String(series.length));
        if (series.length === 0) {
          const emp = stage.createDiv({ cls: "at-panel at-home-empty-card" });
          emp.createEl("h4", { cls: "at-panel-title", text: "No series grouped yet" });
          const empActs = emp.createDiv({ cls: "at-top-actions", attr: { style: "margin-top:8px;" } });
          const allB = empActs.createEl("button", { cls: "at-action-btn accent", text: "Browse All Books", attr: { type: "button" } });
          allB.addEventListener("click", () => {
            this.libFilter = "kavita";
            this.libCategory = "all";
            this.libStatus = "all";
            this.render({ preserveScroll: false });
          });
          return;
        }
        const seriesWrap = stage.createDiv({ cls: "at-series-list" });
        for (const grp of series) {
          const grpEl = seriesWrap.createDiv({ cls: "at-series-group", attr: { "data-series-name": grp.name } });
          const gHead = grpEl.createDiv({ cls: "at-series-head" });
          const gMeta = gHead.createDiv({ cls: "at-series-head-meta" });
          gMeta.createEl("h4", { cls: "at-series-title", text: grp.name });
          gMeta.createSpan({
            cls: "at-panel-meta",
            text: `${grp.totalCount} ${grp.totalCount === 1 ? "book" : "books"} · ${grp.finishedCount}/${grp.totalCount} finished · ${grp.avgProgress}%`,
          });
          if (grp.nextBook) {
            const contB = gHead.createEl("button", {
              cls: "at-mini-btn active",
              text: `${grp.nextBook.progress > 0 ? "Continue" : "Read"} ${grp.nextBook.seriesIndex ? `#${grp.nextBook.seriesIndex}` : ""}`.trim(),
              attr: { type: "button" },
            });
            contB.addEventListener("click", () => this.openLibraryBook(grp.nextBook));
          }
          const gTrack = grpEl.createDiv({ cls: "at-thread at-series-track" });
          gTrack.createDiv({ cls: "at-thread-fill", attr: { style: `width:${grp.avgProgress}%` } });

          const gGrid = grpEl.createDiv({ cls: `at-book-grid at-books-grid-two ${booksLayoutCls}` });
          for (const bk of grp.books) renderCatalogCard(gGrid, bk);
        }
        return;
      }

      // Vault Notes mode
      if (!q && this.libFilter === "vault") {
        stageCountEl.setText(String(data.books.length));
        if (data.books.length === 0) {
          const emp = stage.createDiv({ cls: "at-panel at-home-empty-card" });
          emp.createEl("h4", { cls: "at-panel-title", text: "No book notes in your vault yet" });
          const empActs = emp.createDiv({ cls: "at-top-actions", attr: { style: "margin-top:8px;" } });
          if (remoteBooks.length > 0) {
            const allB = empActs.createEl("button", { cls: "at-action-btn accent", text: "Browse All Books", attr: { type: "button" } });
            allB.addEventListener("click", () => {
              this.libFilter = "kavita";
              this.libCategory = "all";
              this.render({ preserveScroll: false });
            });
          }
          const upB = empActs.createEl("button", { cls: "at-action-btn at-add-book-cta", attr: { type: "button" } });
          setAtButtonContent(upB, _resolveAddBookIconName(), "+ Add Book", { size: 13.5, accent: true });
          upB.addEventListener("click", () => this.openBookUploadModal());
          return;
        }
        const isVaultGrid = activeBooksLayout === "grid";
        const isVaultList = activeBooksLayout === "list";
        const bGrid = stage.createDiv({ cls: `at-book-grid at-books-grid-two ${booksLayoutCls}` });
        for (const book of data.books.slice(0, this.libLimit)) {
          const explicitMatch = remoteBooks.find(
            (b) => String(b.vault_note_path || "").toLowerCase() === String(book.path || "").toLowerCase()
          );
          const matched = explicitMatch || CORE.matchGrimoireBook(book.title, remoteBooks);
          const vShelfColor = _sanitizeBookColor(matched?.color || "") || CORE.projectColor(book.category || "Library");
          const card = bGrid.createDiv({
            cls: `at-book-card has-book-accent${isVaultGrid ? " is-grid-card" : ""}${isVaultList ? " is-list-card" : ""}`,
          });
          card.style.setProperty("--book-shelf-color", vShelfColor);
          card.style.setProperty("--book-hover-accent", vShelfColor);
          let coverSrc = this.resolveAsset(`assets/images/${book.basename}.jpg`);
          if (!coverSrc && book.cover && book.cover.startsWith("http")) coverSrc = book.cover;
          const vCover = this.createBookCoverEl(card, coverSrc, book.title, "NOTE", () => this.openPath(book.path, true), {
            framed: true,
            author: book.author || "",
            category: book.category || "Library",
            shelfColor: vShelfColor,
          });
          const mountVaultActs = (targetParent) => {
            const act = targetParent.createDiv({ cls: "at-book-actions" });
            const actMain = act.createDiv({ cls: "at-book-actions-main" });
            if (matched && (matched.downloaded || matched.local_path)) {
              const matchedFmt = String(matched.format || "").toUpperCase();
              const rB = actMain.createEl("button", {
                cls: "at-mini-btn active",
                text: matchedFmt === "PDF" ? "Open PDF" : `Read ${matchedFmt || "Book"}`,
                attr: { type: "button" },
              });
              rB.addEventListener("click", (e) => {
                e.stopPropagation();
                this.openLibraryBook(matched, allCategoryNames, remoteBooks);
              });
            } else {
              const linkFileB = actMain.createEl("button", {
                cls: "at-mini-btn",
                text: "Link Book File",
                attr: { type: "button", "data-action": "link-book-file", title: "Connect a local book file to this Vault Note" },
              });
              linkFileB.addEventListener("click", (e) => {
                e.stopPropagation();
                this.openLinkFileToNoteDialog(book, remoteBooks);
              });
            }
            const nextShelf = book.shelf === "reading" ? "finished" : "reading";
            const sBtn = actMain.createEl("button", { cls: "at-mini-btn ghost", attr: { type: "button" } });
            setAtButtonContent(sBtn, book.shelf === "reading" ? "check" : "play", book.shelf === "reading" ? "Finish" : "Reading", { size: 12 });
            sBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              this.setBookShelf(book, nextShelf);
            });
          };
          if (isVaultGrid && vCover) {
            const ov = vCover.createDiv({ cls: "at-book-cover-overlay" });
            mountVaultActs(ov);
          }
          const info = card.createDiv({ cls: "at-book-info" });
          const top = info.createDiv({ cls: "at-book-top-block" });
          const tEl = top.createDiv({ cls: "at-book-title", text: book.title });
          tEl.addEventListener("click", () => this.openPath(book.path, true));
          top.createDiv({ cls: "at-book-author", text: book.author || book.category || "Library" });
          if (!isVaultGrid) mountVaultActs(info);
        }
        if (data.books.length > this.libLimit) {
          const moreWrap = stage.createDiv({ cls: "at-list-more-wrap" });
          const loadB = moreWrap.createEl("button", {
            cls: "at-action-btn accent",
            text: `Load more (${data.books.length - this.libLimit} remaining)`,
            attr: { type: "button" },
          });
          loadB.addEventListener("click", () => {
            this.libLimit += 18;
            this.render({ preserveScroll: true });
          });
        }
        return;
      }

      // Filter & sort active catalog pool cleanly
      let basePool = remoteBooks;
      if (!q) {
        if (this.libFilter === "reading") {
          basePool = readingBooks;
        } else if (this.libFilter === "downloaded") {
          basePool = downloadedBooks;
        } else if (this.libFilter === "magic" && activeMagicShelf) {
          basePool = remoteBooks.filter((b) => CORE.evaluateMagicShelf(b, activeMagicShelf, evalCtx));
        } else if (this.libFilter === "custom-shelf" && this.libCustomShelf) {
          const listSlugs = new Set(Array.isArray(customShelvesMap[this.libCustomShelf]) ? customShelvesMap[this.libCustomShelf] : []);
          basePool = remoteBooks.filter((b) => listSlugs.has(b.slug));
        } else {
          basePool = remoteBooks.filter(
            (g) => this.libCategory === "all" || (g.category || "Craft & Reference") === this.libCategory
          );
        }
      }

      const filteredPool = basePool.filter((g) => {
        if (!atelierBookFormat(g,this.libFormat)) return false;
        if (activeLibStatus !== "all") {
          const ns = CORE.normalizeBookStatus(g.status);
          if (activeLibStatus === "reading") {
            const inProg = g.audioActive || ns === "reading" || (Number(g.progress) > 0 && Number(g.progress) < 100 && ns !== "finished");
            if (!inProg) return false;
          } else if (ns !== activeLibStatus) {
            return false;
          }
        }
        if (q) {
          const hay = `${g.title} ${g.author} ${g.narrator || ""} ${g.category || ""} ${g.series || ""} ${(g.tags || []).join(" ")}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const isContinueContext =
        !q &&
        (this.libFilter === "reading" ||
          (this.libFilter === "magic" && activeMagicShelf?.id === "magic-currently-reading"));
      const sortFn = typeof CORE.sortLibraryBooks === "function" ? CORE.sortLibraryBooks : CORE.sortBooksCatalog;
      const kFiltered =
        isContinueContext && typeof CORE.sortContinueReadingBooks === "function"
          ? CORE.sortContinueReadingBooks(filteredPool)
          : sortFn(filteredPool, s.booksSort || "recent", pinnedSlugs);

      stageCountEl.setText(String(kFiltered.length));

      if (kFiltered.length === 0) {
        const emp = stage.createDiv({ cls: "at-panel at-home-empty-card" });
        const hasSearchOrFmt = Boolean(q || this.libFormat !== "all" || activeLibStatus !== "all");
        emp.createEl("h4", {
          cls: "at-panel-title",
          text: hasSearchOrFmt
            ? "No matching books"
            : this.libFilter === "magic"
            ? "No books match this Smart Shelf"
            : this.libFilter === "downloaded"
            ? "No offline books ready yet"
            : "This shelf is empty",
        });
        const empActs = emp.createDiv({ cls: "at-top-actions", attr: { style: "margin-top:8px;" } });
        if (hasSearchOrFmt) {
          const clrB = empActs.createEl("button", { cls: "at-action-btn accent", text: "Clear Filters", attr: { type: "button" } });
          clrB.addEventListener("click", () => {
            this.libQuery = "";
            this.libFormat = "all";
            this.libStatus = "all";
            this.render({ preserveScroll: false });
          });
        }
        if (this.libFilter === "magic" && activeMagicShelf) {
          const edB = empActs.createEl("button", { cls: "at-action-btn accent", text: "Edit Rules", attr: { type: "button" } });
          edB.addEventListener("click", () => this.openMagicShelfDialog(activeMagicShelf, remoteBooks, allCategoryNames, evalCtx));
        }
        if (!q && (this.libFilter !== "kavita" || this.libCategory !== "all")) {
          const allB = empActs.createEl("button", { cls: "at-action-btn", text: "Browse All Books", attr: { type: "button" } });
          allB.addEventListener("click", () => {
            this.libFilter = "kavita";
            this.libCategory = "all";
            this.libStatus = "all";
            this.render({ preserveScroll: false });
          });
        }
        if (hiddenBooks.length > 0) {
          const restB = empActs.createEl("button", {
            cls: "at-action-btn",
            text: `Hidden Books (${hiddenBooks.length})`,
            attr: { type: "button" },
          });
          restB.addEventListener("click", () => this.openHiddenBooksDialog(hiddenBooks));
        }
        const addB = empActs.createEl("button", { cls: "at-action-btn at-add-book-cta", attr: { type: "button" } });
        setAtButtonContent(addB, _resolveAddBookIconName(), "+ Add Book", { size: 13.5, accent: true });
        addB.addEventListener("click", () => this.openAddBookDrawer("search"));
        return;
      }

      // Reading Now visual hierarchy: #1 Most Recently Read Lead Spotlight + subordinate On-Deck grid
      const useReadingHierarchy = !q && this.libFilter === "reading" && kFiltered.length > 0 && activeBooksLayout !== "list";
      if (useReadingHierarchy) {
        const leadWrap = stage.createDiv({ cls: "at-book-lead-wrap" });
        renderCatalogCard(leadWrap, kFiltered[0], { isLead: true });
        const secondary = kFiltered.slice(1, this.libLimit);
        if (secondary.length > 0) {
          const subHead = stage.createDiv({ cls: "at-book-sub-head" });
          const subTitle = subHead.createDiv({ cls: "at-book-sub-head-left" });
          subTitle.createSpan({ cls: "at-panel-meta", text: "ALSO ON DECK" });
          subTitle.createSpan({ cls: "at-stage-count is-sub", text: String(kFiltered.length - 1) });
          const subGrid = stage.createDiv({ cls: `at-book-grid at-books-grid-two at-book-sub-grid ${booksLayoutCls}` });
          for (const kb of secondary) renderCatalogCard(subGrid, kb, { isSub: true });
        }
      } else {
        const bGrid = stage.createDiv({ cls: `at-book-grid at-books-grid-two ${booksLayoutCls}` });
        for (const kb of kFiltered.slice(0, this.libLimit)) renderCatalogCard(bGrid, kb);
      }

      if (kFiltered.length > this.libLimit) {
        const moreWrap = stage.createDiv({ cls: "at-list-more-wrap" });
        const loadB = moreWrap.createEl("button", {
          cls: "at-action-btn accent",
          text: `Load more (${kFiltered.length - this.libLimit} remaining)`,
          attr: { type: "button" },
        });
        loadB.addEventListener("click", () => {
          this.libLimit += 18;
          this.render({ preserveScroll: true });
        });
      }
    }
  }

  for (const k of Object.getOwnPropertyNames(_StudioLibraryMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioLibraryMethods.prototype[k];
  }
})();
