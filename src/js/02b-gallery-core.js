/* ==========================================================================
   GALLERY WAVE 10 PURE CORE — Curated Boards, Batch Tagging,
   Markdown/Canvas Export & Edge-Based Spatial Navigation
   ========================================================================== */

Object.assign(CORE, {
  isGalleryReservedMetaKey(key = "") {
    const k = String(key || "");
    return !k || k === "__boards" || k.startsWith("__");
  },

  normalizeGalleryText(raw = "", maxLength = 320) {
    let text = String(raw ?? "")
      .replace(/\r\n?/g, "\n")
      .replace(/[ \t]+/g, " ")
      .trim();
    const limit = Number(maxLength) > 0 ? Math.round(Number(maxLength)) : 0;
    if (limit > 0 && text.length > limit) {
      text = `${text.slice(0, Math.max(0, limit - 1)).trimEnd()}…`;
    }
    return text;
  },

  normalizeGallerySafeUrl(raw = "") {
    let value = String(raw ?? "").trim();
    if (!value || value.length > 2048 || /[\u0000-\u001f\u007f]/.test(value)) return "";
    if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) value = `https://${value}`;
    let parsed = null;
    try {
      parsed = new URL(value);
    } catch (_) {
      return "";
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return "";
    const host = String(parsed.hostname || "").toLowerCase();
    if (!host) return "";
    const localOrIp = host === "localhost" || host.includes(".") || /^\[[0-9a-f:]+\]$/i.test(host);
    if (!localOrIp) return "";
    return value;
  },

  formatGalleryLinkLabel(rawUrl = "") {
    const url = CORE.normalizeGallerySafeUrl(rawUrl);
    if (!url) return "";
    try {
      const parsed = new URL(url);
      const host = parsed.hostname.replace(/^www\./i, "");
      const path = parsed.pathname && parsed.pathname !== "/" ? parsed.pathname.replace(/\/+$/, "") : "";
      const label = `${host}${path}`;
      return label.length > 64 ? `${label.slice(0, 63).trimEnd()}…` : label;
    } catch (_) {
      return url.length > 64 ? `${url.slice(0, 63).trimEnd()}…` : url;
    }
  },

  normalizeGalleryLinks(rawLinks = []) {
    const list = Array.isArray(rawLinks) ? rawLinks : rawLinks ? [rawLinks] : [];
    const out = [];
    const seen = new Set();
    for (const entry of list) {
      if (out.length >= 12) break;
      const rawUrl = typeof entry === "string" ? entry : entry && typeof entry === "object" ? entry.url : "";
      const rawLabel =
        entry && typeof entry === "object" ? entry.label ?? entry.title ?? "" : "";
      const url = CORE.normalizeGallerySafeUrl(rawUrl);
      if (!url) continue;
      let canonical = url.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "");
      try {
        const parsed = new URL(url);
        canonical = `${parsed.hostname.toLowerCase().replace(/^www\./, "")}${parsed.pathname.replace(/\/+$/, "")}${parsed.search}${parsed.hash}`;
      } catch (_) {}
      if (seen.has(canonical)) continue;
      seen.add(canonical);
      const label = CORE.normalizeGalleryText(rawLabel, 80);
      out.push(label ? { url, label } : { url });
    }
    return out;
  },

  parseGalleryCoverCrop(raw = null) {
    if (!Array.isArray(raw) || raw.length !== 4) return null;
    const nums = raw.map((v) => Number(v));
    if (!nums.every(Number.isFinite)) return null;
    const [x, y, width, height] = nums;
    if (x < 0 || y < 0 || width <= 0 || height <= 0) return null;
    if (x + width > 1 + 1e-6 || y + height > 1 + 1e-6) return null;
    const round = (v) => Math.round(Math.max(0, Math.min(1, v)) * 10000) / 10000;
    return [round(x), round(y), round(width), round(height)];
  },

  buildGalleryCoverCrop(focusX = 0.5, focusY = 0.5, zoom = 1) {
    const z = Math.max(1, Math.min(3, Number(zoom) || 1));
    if (z <= 1.001) return null;
    const fx = Math.max(0, Math.min(1, Number(focusX)));
    const fy = Math.max(0, Math.min(1, Number(focusY)));
    const safeFx = Number.isFinite(fx) ? fx : 0.5;
    const safeFy = Number.isFinite(fy) ? fy : 0.5;
    const round = (v) => Math.round(v * 10000) / 10000;
    const width = round(1 / z);
    const height = round(1 / z);
    const x = round(Math.max(0, Math.min(1 - width, safeFx * (1 - width))));
    const y = round(Math.max(0, Math.min(1 - height, safeFy * (1 - height))));
    return CORE.parseGalleryCoverCrop([x, y, width, height]);
  },

  fitGalleryCoverCrop(rawCrop = null, imageWidth = 0, imageHeight = 0, aspect = 3 / 2) {
    const crop = CORE.parseGalleryCoverCrop(rawCrop) || [0, 0, 1, 1];
    const iw = Number(imageWidth);
    const ih = Number(imageHeight);
    const targetAspect = Number(aspect);
    if (!(iw > 0) || !(ih > 0) || !(targetAspect > 0)) return crop;
    const [x, y, width, height] = crop;
    const regionAspect = (width * iw) / (height * ih);
    if (!Number.isFinite(regionAspect) || regionAspect <= 0) return crop;
    const round = (v) => Math.round(v * 10000) / 10000;
    if (regionAspect > targetAspect) {
      const fitted = (width * targetAspect) / regionAspect;
      return [round(x + (width - fitted) / 2), y, round(fitted), height];
    }
    const fitted = (height * regionAspect) / targetAspect;
    return [x, round(y + (height - fitted) / 2), width, round(fitted)];
  },

  mergeGalleryItemMeta(prev = {}, patch = {}) {
    const base = prev && typeof prev === "object" && !Array.isArray(prev) ? Object.assign({}, prev) : {};
    const changes = patch && typeof patch === "object" && !Array.isArray(patch) ? patch : {};
    for (const key of Object.keys(changes)) {
      if (key === "title" || key === "note" || key === "description") {
        base[key] = String(changes[key] ?? "").trim();
      } else if (key === "tags") {
        const rawTags = Array.isArray(changes.tags) ? changes.tags : changes.tags ? [changes.tags] : [];
        base.tags =
          typeof CORE.normalizeObsidianTags === "function"
            ? CORE.normalizeObsidianTags(rawTags)
            : rawTags.map((t) => String(t || "").trim()).filter(Boolean);
      } else if (key === "links") {
        base.links = CORE.normalizeGalleryLinks(changes.links);
      } else if (key === "coverCrop") {
        base.coverCrop = CORE.parseGalleryCoverCrop(changes.coverCrop);
      } else {
        base[key] = changes[key];
      }
    }

    const title = CORE.normalizeGalleryText(base.title, 160);
    const description = CORE.normalizeGalleryText(base.description, 320);
    const note = typeof base.note === "string" ? base.note.trim().slice(0, 10000) : "";
    const tags = Array.isArray(base.tags)
      ? typeof CORE.normalizeObsidianTags === "function"
        ? CORE.normalizeObsidianTags(base.tags)
        : base.tags.map((t) => String(t || "").trim()).filter(Boolean)
      : [];
    const links = CORE.normalizeGalleryLinks(base.links);
    const coverCrop = CORE.parseGalleryCoverCrop(base.coverCrop);

    if (title) base.title = title;
    else delete base.title;
    if (description) base.description = description;
    else delete base.description;
    if (note) base.note = note;
    else delete base.note;
    if (tags.length > 0) base.tags = tags;
    else delete base.tags;
    if (links.length > 0) base.links = links;
    else delete base.links;
    if (coverCrop) base.coverCrop = coverCrop;
    else delete base.coverCrop;

    return Object.keys(base).length > 0 ? base : null;
  },

  getGalleryShelfPins(galleryMeta = null) {
    const raw =
      galleryMeta && typeof galleryMeta === "object"
        ? Array.isArray(galleryMeta.__shelf)
          ? galleryMeta.__shelf
          : galleryMeta.__shelf && Array.isArray(galleryMeta.__shelf.pins)
            ? galleryMeta.__shelf.pins
            : []
        : [];
    const seen = new Set();
    const out = [];
    for (const item of raw) {
      const name = String(item || "").trim();
      const low = name.toLowerCase();
      if (!name || name.startsWith("__") || low === "all" || low === "favorites" || seen.has(name)) continue;
      seen.add(name);
      out.push(name);
      if (out.length >= 8) break;
    }
    return out;
  },

  setGalleryShelfPins(galleryMeta = null, pins = []) {
    const base = galleryMeta && typeof galleryMeta === "object" ? Object.assign({}, galleryMeta) : {};
    const clean = CORE.getGalleryShelfPins({ __shelf: Array.isArray(pins) ? pins : [] });
    if (clean.length > 0) base.__shelf = { pins: clean };
    else delete base.__shelf;
    return base;
  },

  reorderGalleryBoardItems(items = [], fromPath = "", toPath = "", position = "before") {
    const list = Array.isArray(items) ? items.slice() : [];
    const from = String(fromPath || "");
    const to = String(toPath || "");
    if (!from || !to || from === to) return list;
    const fromIdx = list.indexOf(from);
    if (fromIdx < 0 || !list.includes(to)) return list;
    list.splice(fromIdx, 1);
    const targetIdx = list.indexOf(to);
    if (targetIdx < 0) return Array.isArray(items) ? items.slice() : [];
    const insertAt = position === "after" ? targetIdx + 1 : targetIdx;
    list.splice(insertAt, 0, from);
    return list;
  },

  sanitizeGalleryFileSlug(name = "") {
    let raw = String(name ?? "").trim();
    if (!raw) return "moodboard";
    try {
      raw = raw.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    } catch (_) {}
    let slug = raw
      .toLowerCase()
      .replace(/['’]/g, "")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-+|-+$/g, "");
    if (slug.length > 64) {
      slug = slug.slice(0, 64).replace(/-+$/g, "");
    }
    if (!slug) return "moodboard";
    // Avoid Windows reserved device filenames (CON, PRN, AUX, NUL, COM1-9, LPT1-9)
    if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(slug)) {
      slug = `board-${slug}`;
    }
    return slug;
  },

  getGalleryBoardMeta(galleryMeta = null, boardName = "") {
    const cleanName = String(boardName || "").trim();
    if (!cleanName || !galleryMeta || typeof galleryMeta !== "object") {
      return { description: "", updatedAt: "" };
    }
    const boardsMap = galleryMeta.__boards;
    if (!boardsMap || typeof boardsMap !== "object") {
      return { description: "", updatedAt: "" };
    }
    const entry = boardsMap[boardName] || boardsMap[cleanName] || null;
    if (!entry || typeof entry !== "object") {
      return { description: "", updatedAt: "" };
    }
    return {
      description: typeof entry.description === "string" ? entry.description.trim() : "",
      updatedAt: typeof entry.updatedAt === "string" ? entry.updatedAt : "",
    };
  },

  setGalleryBoardMeta(galleryMeta = null, boardName = "", patch = {}) {
    const base = galleryMeta && typeof galleryMeta === "object" ? Object.assign({}, galleryMeta) : {};
    const cleanName = String(boardName || "").trim();
    if (!cleanName) return base;

    const prevBoards =
      base.__boards && typeof base.__boards === "object" && !Array.isArray(base.__boards)
        ? Object.assign({}, base.__boards)
        : {};

    if (patch === null || (patch && patch.delete === true)) {
      delete prevBoards[boardName];
      delete prevBoards[cleanName];
      if (Object.keys(prevBoards).length === 0) delete base.__boards;
      else base.__boards = prevBoards;
      const shelfPins = CORE.getGalleryShelfPins(base).filter((p) => p !== boardName && p !== cleanName);
      if (shelfPins.length > 0) base.__shelf = { pins: shelfPins };
      else delete base.__shelf;
      return base;
    }

    const prevEntry =
      (prevBoards[boardName] && typeof prevBoards[boardName] === "object" ? prevBoards[boardName] : null) ||
      (prevBoards[cleanName] && typeof prevBoards[cleanName] === "object" ? prevBoards[cleanName] : null) ||
      {};
    const nextDesc =
      patch && typeof patch.description === "string"
        ? patch.description.trim()
        : typeof prevEntry.description === "string"
          ? prevEntry.description.trim()
          : "";
    const nextUpdatedAt =
      patch && typeof patch.updatedAt === "string" && patch.updatedAt.trim()
        ? patch.updatedAt.trim()
        : new Date().toISOString();

    if (!nextDesc) {
      delete prevBoards[boardName];
      delete prevBoards[cleanName];
      if (Object.keys(prevBoards).length === 0) delete base.__boards;
      else base.__boards = prevBoards;
      return base;
    }

    prevBoards[cleanName] = {
      description: nextDesc,
      updatedAt: nextUpdatedAt,
    };
    if (boardName !== cleanName) delete prevBoards[boardName];
    base.__boards = prevBoards;
    return base;
  },

  renameGalleryBoardMeta(galleryMeta = null, oldName = "", newName = "") {
    let base = galleryMeta && typeof galleryMeta === "object" ? Object.assign({}, galleryMeta) : {};
    const fromKey = String(oldName || "").trim();
    const toKey = String(newName || "").trim();
    if (!fromKey || !toKey || fromKey === toKey) return base;
    const shelfPins = CORE.getGalleryShelfPins(base);
    if (shelfPins.some((p) => p === oldName || p === fromKey)) {
      base = CORE.setGalleryShelfPins(
        base,
        shelfPins.map((p) => (p === oldName || p === fromKey ? toKey : p))
      );
    }
    if (base.__boards && typeof base.__boards === "object") {
      const prevBoards = Object.assign({}, base.__boards);
      const existing = prevBoards[oldName] || prevBoards[fromKey];
      if (existing) {
        prevBoards[toKey] = Object.assign({}, existing, { updatedAt: new Date().toISOString() });
        delete prevBoards[oldName];
        delete prevBoards[fromKey];
        base.__boards = prevBoards;
      }
    }
    return base;
  },

  applyGalleryBatchTags(galleryMeta = null, paths = [], opts = {}) {
    const base = galleryMeta && typeof galleryMeta === "object" ? Object.assign({}, galleryMeta) : {};
    const targetPaths = Array.from(
      new Set(
        (Array.isArray(paths) ? paths : [paths])
          .map((p) => String(p || "").trim())
          .filter((p) => p && !CORE.isGalleryReservedMetaKey(p))
      )
    );
    if (targetPaths.length === 0) return base;

    const addRaw = opts && opts.addTags !== undefined ? opts.addTags : [];
    const remRaw = opts && opts.removeTags !== undefined ? opts.removeTags : [];
    const normAdd =
      typeof CORE.normalizeObsidianTags === "function"
        ? CORE.normalizeObsidianTags(addRaw)
        : (Array.isArray(addRaw) ? addRaw : [addRaw]).map((t) => String(t || "").trim()).filter(Boolean);
    const normRemove =
      typeof CORE.normalizeObsidianTags === "function"
        ? CORE.normalizeObsidianTags(remRaw)
        : (Array.isArray(remRaw) ? remRaw : [remRaw]).map((t) => String(t || "").trim()).filter(Boolean);

    if (normAdd.length === 0 && normRemove.length === 0) return base;
    const removeSet = new Set(normRemove.map((t) => t.toLowerCase()));

    for (const p of targetPaths) {
      const prev = base[p] && typeof base[p] === "object" ? base[p] : {};
      const prevTags =
        typeof CORE.normalizeObsidianTags === "function"
          ? CORE.normalizeObsidianTags(Array.isArray(prev.tags) ? prev.tags : [])
          : (Array.isArray(prev.tags) ? prev.tags : []).map((t) => String(t || "").trim()).filter(Boolean);

      const kept = prevTags.filter((t) => !removeSet.has(t.toLowerCase()));
      const seen = new Set(kept.map((t) => t.toLowerCase()));
      for (const t of normAdd) {
        const lk = t.toLowerCase();
        if (!seen.has(lk)) {
          seen.add(lk);
          kept.push(t);
        }
      }

      const nextEntry = CORE.mergeGalleryItemMeta(prev, { tags: kept });
      if (!nextEntry) {
        delete base[p];
      } else {
        base[p] = nextEntry;
      }
    }

    return base;
  },

  _resolveGalleryExportItem(item = {}, galleryMeta = null) {
    const p = String(item?.path || "").trim();
    const customMeta =
      galleryMeta && typeof galleryMeta === "object" && p && !CORE.isGalleryReservedMetaKey(p)
        ? galleryMeta[p] || null
        : null;
    const classified =
      typeof CORE.classifyGalleryAsset === "function"
        ? CORE.classifyGalleryAsset(item, customMeta)
        : {
            displayTitle: String(customMeta?.title || item?.displayTitle || item?.title || item?.name || p),
            hasCustomTitle: Boolean(customMeta?.title),
            tags: Array.isArray(customMeta?.tags) ? customMeta.tags : [],
            note: String(customMeta?.note || ""),
            description: String(customMeta?.description || ""),
            links: Array.isArray(customMeta?.links) ? customMeta.links : [],
            coverCrop: customMeta?.coverCrop || null,
          };
    const explicitTitle = typeof item?.displayTitle === "string" ? item.displayTitle.trim() : typeof item?.title === "string" ? item.title.trim() : "";
    const displayTitle = explicitTitle || classified.displayTitle || item?.name || p;
    const rawTags = [...(Array.isArray(classified.tags) ? classified.tags : []), ...(Array.isArray(item?.tags) ? item.tags : [])];
    const tags =
      typeof CORE.normalizeObsidianTags === "function"
        ? CORE.normalizeObsidianTags(rawTags)
        : Array.from(new Set(rawTags.map((t) => String(t || "").trim()).filter(Boolean)));
    const note = (typeof item?.note === "string" ? item.note.trim() : "") || classified.note || "";
    const description =
      (typeof item?.description === "string" ? item.description.trim() : "") || classified.description || "";
    const links = CORE.normalizeGalleryLinks([...(Array.isArray(classified.links) ? classified.links : []), ...(Array.isArray(item?.links) ? item.links : [])]);
    const coverCrop = CORE.parseGalleryCoverCrop(item?.coverCrop || classified.coverCrop || null);
    const kind = String(item?.kind || (typeof CORE.classifyMediaExtension === "function" ? CORE.classifyMediaExtension(item?.ext || p.split(".").pop() || "") : "") || "image");
    return {
      path: p,
      name: String(item?.name || p.split("/").pop()?.replace(/\.[^.]+$/, "") || ""),
      kind,
      displayTitle,
      hasCustomTitle: Boolean(explicitTitle || classified.hasCustomTitle),
      tags,
      note,
      description,
      links,
      coverCrop,
    };
  },

  buildGalleryBoardMarkdown(boardName = "", items = [], opts = {}) {
    const cleanBoard = String(boardName || "").trim() || "Untitled Moodboard";
    const description = String(opts?.description || "").trim();
    const created = String(opts?.created || opts?.today || new Date().toISOString().slice(0, 10)).trim();
    const galleryMeta = opts?.galleryMeta && typeof opts.galleryMeta === "object" ? opts.galleryMeta : null;
    const resolvedItems = (Array.isArray(items) ? items : [])
      .map((it) => CORE._resolveGalleryExportItem(it, galleryMeta))
      .filter((it) => Boolean(it.path));

    const allTagInputs = ["moodboard"];
    if (Array.isArray(opts?.tags)) allTagInputs.push(...opts.tags);
    for (const it of resolvedItems) {
      if (it.tags.length > 0) allTagInputs.push(...it.tags);
    }
    const fmTags =
      typeof CORE.normalizeObsidianTags === "function"
        ? CORE.normalizeObsidianTags(allTagInputs)
        : Array.from(new Set(allTagInputs));

    const lines = [
      "---",
      "type: moodboard",
      `board: ${JSON.stringify(cleanBoard)}`,
      `created: ${created}`,
      `items: ${resolvedItems.length}`,
      ...(fmTags.length > 0 ? ["tags:", ...fmTags.map((t) => `  - ${t}`)] : []),
      "---",
      "",
      `# ${cleanBoard}`,
    ];

    if (description) {
      lines.push("", `> ${description.replace(/\r?\n/g, "\n> ")}`);
    }

    if (resolvedItems.length > 0) {
      lines.push("");
      for (const it of resolvedItems) {
        lines.push(`### ${it.displayTitle}`);
        lines.push(`![[${it.path}]]`);
        if (it.description) {
          lines.push(it.description);
        }
        if (it.tags.length > 0) {
          lines.push(it.tags.map((t) => `#${t}`).join(" "));
        }
        if (it.note) {
          lines.push(`> ${it.note.replace(/\r?\n/g, "\n> ")}`);
        }
        for (const link of it.links) {
          const label = String(link.label || CORE.formatGalleryLinkLabel(link.url)).replace(/[\[\]]/g, "\\$&");
          lines.push(`- [${label}](${link.url})`);
        }
        lines.push("");
      }
    }

    return lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
  },

  buildGalleryBoardCanvas(boardName = "", items = [], opts = {}) {
    const cleanBoard = String(boardName || "").trim() || "Untitled Moodboard";
    const description = String(opts?.description || "").trim();
    const created = String(opts?.created || opts?.today || new Date().toISOString().slice(0, 10)).trim();
    const galleryMeta = opts?.galleryMeta && typeof opts.galleryMeta === "object" ? opts.galleryMeta : null;
    const resolvedItems = (Array.isArray(items) ? items : [])
      .map((it) => CORE._resolveGalleryExportItem(it, galleryMeta))
      .filter((it) => Boolean(it.path));

    const columns = Math.max(
      1,
      Math.min(
        4,
        Number(opts?.columns) > 0
          ? Math.round(Number(opts.columns))
          : resolvedItems.length <= 2
            ? Math.max(1, resolvedItems.length)
            : 3
      )
    );
    const cardWidth = Math.max(220, Math.round(Number(opts?.cardWidth) || 360));
    const cardHeight = Math.max(180, Math.round(Number(opts?.cardHeight) || 320));
    const gapX = Math.max(20, Math.round(Number(opts?.gapX) || 40));
    const gapY = Math.max(24, Math.round(Number(opts?.gapY) || 44));
    const includeCaptions = opts?.includeCaptions !== false;
    const captionHeight = 76;
    const captionGap = 12;

    const allTags = [];
    for (const it of resolvedItems) allTags.push(...it.tags);
    const uniqueTags =
      typeof CORE.normalizeObsidianTags === "function"
        ? CORE.normalizeObsidianTags(allTags)
        : Array.from(new Set(allTags));

    const totalGridW = Math.max(440, columns * cardWidth + (columns - 1) * gapX);
    const headerLines = [`# ${cleanBoard}`];
    if (description) headerLines.push("", description);
    headerLines.push("", `_${resolvedItems.length} visual${resolvedItems.length === 1 ? "" : "s"} · ${created}_`);
    if (uniqueTags.length > 0) headerLines.push(uniqueTags.map((t) => `#${t}`).join(" "));
    const headerHeight = description ? 170 : uniqueTags.length > 0 ? 136 : 112;

    const nodes = [
      {
        id: "board-header",
        type: "text",
        text: headerLines.join("\n"),
        x: 0,
        y: 0,
        width: totalGridW,
        height: headerHeight,
        color: "2",
      },
    ];

    const hasAnyCaption =
      includeCaptions &&
      resolvedItems.some(
        (it) =>
          it.hasCustomTitle ||
          it.tags.length > 0 ||
          Boolean(it.note) ||
          Boolean(it.description) ||
          it.links.length > 0
      );
    const rowPitch = cardHeight + (hasAnyCaption ? captionGap + captionHeight : 0) + gapY;
    const startY = headerHeight + gapY;

    resolvedItems.forEach((it, idx) => {
      const col = idx % columns;
      const row = Math.floor(idx / columns);
      const x = col * (cardWidth + gapX);
      const y = startY + row * rowPitch;
      const nodeH = it.kind === "audio" ? Math.min(180, cardHeight) : cardHeight;

      nodes.push({
        id: `media-${idx}`,
        type: "file",
        file: it.path,
        x,
        y,
        width: cardWidth,
        height: nodeH,
      });

      if (includeCaptions && (it.hasCustomTitle || it.tags.length > 0 || it.note || it.description || it.links.length > 0)) {
        const capParts = [`**${it.displayTitle}**`];
        if (it.description) capParts.push(it.description);
        if (it.tags.length > 0) capParts.push(it.tags.map((t) => `#${t}`).join(" "));
        if (it.note) capParts.push(it.note);
        for (const link of it.links.slice(0, 3)) {
          const label = String(link.label || CORE.formatGalleryLinkLabel(link.url)).replace(/[\[\]]/g, "\\$&");
          capParts.push(`[${label}](${link.url})`);
        }
        nodes.push({
          id: `caption-${idx}`,
          type: "text",
          text: capParts.join("\n"),
          x,
          y: y + nodeH + captionGap,
          width: cardWidth,
          height: captionHeight,
        });
      }
    });

    return {
      nodes,
      edges: [],
    };
  },

  getGallerySpatialNeighbor(rects = [], currentIdx = -1, direction = "", opts = {}) {
    if (!Array.isArray(rects) || rects.length < 2) return -1;
    if (!Number.isInteger(currentIdx) || currentIdx < 0 || currentIdx >= rects.length) return -1;
    const dir = String(direction || "").toLowerCase().trim();
    if (dir !== "left" && dir !== "right" && dir !== "up" && dir !== "down") return -1;

    const tol = typeof opts?.tolerance === "number" && Number.isFinite(opts.tolerance) ? opts.tolerance : 2;
    const perpWeight = typeof opts?.perpWeight === "number" && Number.isFinite(opts.perpWeight) ? opts.perpWeight : 2.5;

    const normRect = (r) => {
      if (!r || typeof r !== "object") return null;
      const left = Number(r.left);
      const top = Number(r.top);
      const right = r.right !== undefined ? Number(r.right) : left + Number(r.width || 0);
      const bottom = r.bottom !== undefined ? Number(r.bottom) : top + Number(r.height || 0);
      if (![left, top, right, bottom].every(Number.isFinite)) return null;
      if (right <= left || bottom <= top) return null;
      return {
        left,
        top,
        right,
        bottom,
        cx: (left + right) / 2,
        cy: (top + bottom) / 2,
      };
    };

    const cur = normRect(rects[currentIdx]);
    if (!cur) return -1;

    let bestOverlapIdx = -1;
    let bestOverlapGap = Infinity;
    let bestOverlapPerp = Infinity;

    let bestFallbackIdx = -1;
    let bestFallbackScore = Infinity;
    let bestFallbackGap = Infinity;
    let bestFallbackPerp = Infinity;

    const EPS = 0.5;

    for (let i = 0; i < rects.length; i++) {
      if (i === currentIdx) continue;
      const cand = normRect(rects[i]);
      if (!cand) continue;

      let gap = -1;
      let overlaps = false;
      let perpOffset = 0;

      if (dir === "right") {
        if (cand.left < cur.right - tol) continue;
        gap = Math.max(0, cand.left - cur.right);
        overlaps = Math.min(cand.bottom, cur.bottom) > Math.max(cand.top, cur.top);
        perpOffset = Math.abs(cand.cy - cur.cy);
      } else if (dir === "left") {
        if (cand.right > cur.left + tol) continue;
        gap = Math.max(0, cur.left - cand.right);
        overlaps = Math.min(cand.bottom, cur.bottom) > Math.max(cand.top, cur.top);
        perpOffset = Math.abs(cand.cy - cur.cy);
      } else if (dir === "down") {
        if (cand.top < cur.bottom - tol) continue;
        gap = Math.max(0, cand.top - cur.bottom);
        overlaps = Math.min(cand.right, cur.right) > Math.max(cand.left, cur.left);
        perpOffset = Math.abs(cand.cx - cur.cx);
      } else {
        // dir === "up"
        if (cand.bottom > cur.top + tol) continue;
        gap = Math.max(0, cur.top - cand.bottom);
        overlaps = Math.min(cand.right, cur.right) > Math.max(cand.left, cur.left);
        perpOffset = Math.abs(cand.cx - cur.cx);
      }

      if (overlaps) {
        const betterGap = gap < bestOverlapGap - EPS;
        const tiedGapBetterPerp = Math.abs(gap - bestOverlapGap) <= EPS && perpOffset < bestOverlapPerp;
        if (betterGap || tiedGapBetterPerp) {
          bestOverlapIdx = i;
          bestOverlapGap = gap;
          bestOverlapPerp = perpOffset;
        }
      } else {
        const score = gap + perpWeight * perpOffset;
        const betterScore = score < bestFallbackScore - EPS;
        const tiedScoreBetterGap =
          Math.abs(score - bestFallbackScore) <= EPS &&
          (gap < bestFallbackGap - EPS || (Math.abs(gap - bestFallbackGap) <= EPS && perpOffset < bestFallbackPerp));
        if (betterScore || tiedScoreBetterGap) {
          bestFallbackIdx = i;
          bestFallbackScore = score;
          bestFallbackGap = gap;
          bestFallbackPerp = perpOffset;
        }
      }
    }

    return bestOverlapIdx !== -1 ? bestOverlapIdx : bestFallbackIdx;
  },

  normalizeGalleryBookKey(raw = "") {
    let s = String(raw || "").trim();
    if (!s) return "";
    try {
      s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    } catch (_) {}
    return s
      .toLowerCase()
      .replace(/[\u2018\u2019\u201c\u201d'"\uA789:()[\]{},.?!;/_-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  },

  extractGalleryLocalRef(raw = "") {
    let v = String(raw || "").trim();
    if (!v) return "";
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1).trim();
    }
    const wikiM = /^!?\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/.exec(v);
    if (wikiM) v = wikiM[1].trim();
    if (!v || /^(?:https?:|data:|blob:|mailto:|obsidian:|app:)/i.test(v)) return "";
    const hashIdx = v.indexOf("#");
    if (hashIdx >= 0) v = v.slice(0, hashIdx).trim();
    const qIdx = v.indexOf("?");
    if (qIdx >= 0) v = v.slice(0, qIdx).trim();
    v = v.replace(/\\/g, "/").replace(/^\.\//, "").replace(/^\/+/, "").replace(/\/{2,}/g, "/").trim();
    if (!v || !/\.(?:jpe?g|png|webp|avif|gif|bmp|svg|tiff?|heic|heif)$/i.test(v)) return "";
    return v.toLowerCase();
  },

  buildGalleryBookCoverIndex(opts = {}) {
    const exactPaths = new Set();
    const exactFilenames = new Set();
    const bookBasenames = new Set();
    const bookTitles = new Set();
    const bookDirSet = new Set(["3-resources/books"]);

    const addDir = (d) => {
      const clean = String(d || "")
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, "")
        .toLowerCase();
      if (clean) bookDirSet.add(clean);
    };
    if (Array.isArray(opts?.extraBookDirs)) {
      for (const d of opts.extraBookDirs) addDir(d);
    } else if (typeof opts?.booksDir === "string") {
      addDir(opts.booksDir);
    }

    const addRef = (rawVal) => {
      const ref = CORE.extractGalleryLocalRef(rawVal);
      if (!ref) return;
      exactPaths.add(ref);
      const slashIdx = ref.lastIndexOf("/");
      const fname = slashIdx >= 0 ? ref.slice(slashIdx + 1) : ref;
      if (fname) exactFilenames.add(fname);
    };

    const addTitleVariants = (rawTitle) => {
      const raw = String(rawTitle || "").trim();
      if (!raw) return;
      const full = CORE.normalizeGalleryBookKey(raw);
      if (full.length >= 5) bookTitles.add(full);

      const noParens = raw.replace(/\s*\([^)]*\)\s*/g, " ").trim();
      const npNorm = CORE.normalizeGalleryBookKey(noParens);
      if (npNorm.length >= 5) bookTitles.add(npNorm);

      if (/[:\uA789]/.test(raw)) {
        const preColon = CORE.normalizeGalleryBookKey(raw.split(/[:\uA789]/)[0]);
        if (preColon.length >= 5) bookTitles.add(preColon);
      }
      if (/\s+[-–—]\s+/.test(raw)) {
        const preDash = CORE.normalizeGalleryBookKey(raw.split(/\s+[-–—]\s+/)[0]);
        if (preDash.length >= 5) bookTitles.add(preDash);
      }
    };

    const addBookBasename = (rawBase) => {
      const base = String(rawBase || "").trim();
      if (!base) return;
      const norm = CORE.normalizeGalleryBookKey(base);
      if (norm.length >= 4) bookBasenames.add(norm);
      if (/\s+[-–—]\s+/.test(base)) {
        addTitleVariants(base.split(/\s+[-–—]\s+/)[0]);
      } else {
        addTitleVariants(base);
      }
    };

    const books = Array.isArray(opts?.books) ? opts.books : [];
    for (const b of books) {
      if (!b || typeof b !== "object") continue;
      const bPath = String(b.path || "").replace(/\\/g, "/");
      const baseFromPath = bPath ? bPath.split("/").pop().replace(/\.md$/i, "") : "";
      addBookBasename(b.basename || baseFromPath);
      addTitleVariants(b.title);
      addRef(b.cover);
      addRef(b.localCoverImage);
      addRef(b.banner);
      addRef(b.cover_path);
    }

    const catalogBooks = Array.isArray(opts?.catalogBooks) ? opts.catalogBooks : [];
    for (const cb of catalogBooks) {
      if (!cb || typeof cb !== "object") continue;
      addTitleVariants(cb.title);
      addRef(cb.cover_path);
      addRef(cb.cover);
      if (cb.vault_note_path) {
        const noteBase = String(cb.vault_note_path).replace(/\\/g, "/").split("/").pop().replace(/\.md$/i, "");
        addBookBasename(noteBase);
      }
    }

    const rawOv = opts?.bookOverrides && typeof opts.bookOverrides === "object"
      ? (opts.bookOverrides.books && typeof opts.bookOverrides.books === "object" ? opts.bookOverrides.books : opts.bookOverrides)
      : null;
    if (rawOv && typeof rawOv === "object") {
      for (const ov of Object.values(rawOv)) {
        if (!ov || typeof ov !== "object") continue;
        addTitleVariants(ov.title);
        addRef(ov.cover_path);
        addRef(ov.cover);
      }
    }

    return {
      exactPaths,
      exactFilenames,
      bookBasenames,
      bookTitles,
      bookDirs: Array.from(bookDirSet),
    };
  },

  isExcludedSystemMediaPath(filePath = "") {
    const clean = String(filePath || "")
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .replace(/\/{2,}/g, "/")
      .trim();
    if (!clean) return true;
    const low = clean.toLowerCase();

    // Hidden dot-directories (.obsidian/, .git/, .trash/, .stversions/, etc.)
    if (/(?:^|\/)\.[^/]+\//.test(low)) return true;
    // Archives & Integrations (sync snapshots, scripts, E2E harness, browser extension & Raycast/macOS builds)
    if (low.startsWith("4-archives/") || low.startsWith("3-resources/integrations/")) return true;
    // Build, dependency, epub, favicon & app-icon directories anywhere in the vault
    if (/(?:^|\/)(?:node_modules|__pycache__|epubs|icons?|favicons?|appicon\.appiconset|icns)(?:\/|$)/i.test(low)) {
      return true;
    }
    if (/(?:^|\/)(?:browser-extension|atelier-os|atelier-raycast|macos-hub)(?:\/|$)/i.test(low)) {
      return true;
    }
    if (/(?:^|\/)(?:dist|build|packaging)\/(?:[^/]+\/)*(?:icons?|assets|resources)(?:\/|$)/i.test(low)) {
      return true;
    }
    // Native icon container extensions
    if (/\.(?:ico|icns)$/i.test(low)) return true;

    // App/browser/extension icon & favicon filenames even when stored loose
    const slashIdx = low.lastIndexOf("/");
    const fname = slashIdx >= 0 ? low.slice(slashIdx + 1) : low;
    const dotIdx = fname.lastIndexOf(".");
    const stem = dotIdx > 0 ? fname.slice(0, dotIdx) : fname;
    if (
      /^(?:(?:app[-_\s]?)?icon[-_\s]?(?:16|24|32|36|48|57|60|64|72|76|96|114|120|128|144|152|167|180|192|256|384|512|1024)(?:x\d+)?(?:@\dx)?|favicon(?:[-_\s]?\d+(?:x\d+)?)?|apple-touch-icon(?:[-_\s]?\d+x\d+|[-_\s]?precomposed)?|mstile[-_\s]?\d+x\d+|android-chrome[-_\s]?\d+x\d+|safari-pinned-tab|maskable[-_\s]?icon(?:[-_\s]?\d+(?:x\d+)?)?|command[-_\s]?icon|appicon|tray[-_\s]?icon(?:@\dx)?|menubar[-_\s]?icon(?:@\dx)?)$/i.test(
        stem
      )
    ) {
      return true;
    }
    return false;
  },

  isExcludedCoverMediaPath(filePath = "", bookCoverIndex = null, opts = {}) {
    const clean = String(filePath || "")
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .replace(/\/{2,}/g, "/")
      .trim();
    if (!clean) return false;
    const low = clean.toLowerCase();

    if (/(?:^|\/)(?:book-covers|bookmark-covers|book_covers|bookmark_covers|bookcovers)(?:\/|$)/i.test(low)) {
      return true;
    }
    if (opts?.includeGenericCoversDir !== false && /(?:^|\/)covers(?:\/|$)/i.test(low)) {
      return true;
    }

    if (!bookCoverIndex || typeof bookCoverIndex !== "object") return false;

    const slashIdx = clean.lastIndexOf("/");
    const origFilename = slashIdx >= 0 ? clean.slice(slashIdx + 1) : clean;
    const fnameLow = origFilename.toLowerCase();
    const dotIdx = origFilename.lastIndexOf(".");
    const origStem = dotIdx > 0 ? origFilename.slice(0, dotIdx) : origFilename;
    const ext = dotIdx > 0 ? origFilename.slice(dotIdx + 1).toLowerCase() : "";

    // Book covers are static raster images (never videos, audio, animated GIFs, or SVGs)
    if (!/^(?:jpe?g|png|webp|avif|bmp|heic|heif|tiff?)$/.test(ext)) return false;

    // Images living inside the Books directory itself
    if (Array.isArray(bookCoverIndex.bookDirs)) {
      for (const bd of bookCoverIndex.bookDirs) {
        if (bd && low.startsWith(`${bd}/`)) return true;
      }
    }

    // Explicitly referenced by a book note (cover / localCoverImage / banner) or book catalog/override
    if (bookCoverIndex.exactPaths instanceof Set && bookCoverIndex.exactPaths.has(low)) return true;
    if (bookCoverIndex.exactFilenames instanceof Set && bookCoverIndex.exactFilenames.has(fnameLow)) return true;

    // Never heuristically match Quote cards, channel banners, or raw captures/screenshots
    if (/(?:^|\/)quotes(?:\/|$)/i.test(low)) return false;
    if (/(?:^|[-_\s])banner$/i.test(origStem)) return false;
    if (/^(?:screenshot|screen\s*shot|cleanshot|pasted\s*image|img[_-]\d)/i.test(origStem)) return false;

    const dedupStem = origStem.replace(/\s+\(\d+\)$|\s+\d+$/, "").trim();
    const normStem = CORE.normalizeGalleryBookKey(origStem);
    const normDedup = dedupStem && dedupStem !== origStem ? CORE.normalizeGalleryBookKey(dedupStem) : "";

    if (bookCoverIndex.bookBasenames instanceof Set) {
      if (normStem.length >= 4 && bookCoverIndex.bookBasenames.has(normStem)) return true;
      if (normDedup.length >= 4 && bookCoverIndex.bookBasenames.has(normDedup)) return true;
    }

    if (bookCoverIndex.bookTitles instanceof Set) {
      if (/\s+[-–—]\s+/.test(origStem)) {
        const firstSeg = CORE.normalizeGalleryBookKey(origStem.split(/\s+[-–—]\s+/)[0]);
        if (firstSeg.length >= 5 && bookCoverIndex.bookTitles.has(firstSeg)) return true;
      }
      if (normStem.length >= 6 && normStem.includes(" ") && bookCoverIndex.bookTitles.has(normStem)) {
        return true;
      }
      if (normDedup.length >= 6 && normDedup.includes(" ") && bookCoverIndex.bookTitles.has(normDedup)) {
        return true;
      }
    }

    return false;
  },

  shouldExcludeFromGallery(filePath = "", opts = {}) {
    if (CORE.isExcludedSystemMediaPath(filePath)) return true;
    if (!opts?.includeCovers && CORE.isExcludedCoverMediaPath(filePath, opts?.bookCoverIndex || null, opts)) {
      return true;
    }
    return false;
  },
});
