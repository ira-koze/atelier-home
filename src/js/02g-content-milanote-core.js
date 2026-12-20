/* ==========================================================================
   CONTENT MILANOTE WAVE 13 PURE CORE — Visual Production Boards & Shot Lists
   100% Pure Obsidian JSON Canvas Generator (Video Production, Moodboard,
   Storyboard with directional edges, Creative Brief) + Script Shot-List
   Parser, Immutable Checklist Toggle & Non-Clobbering Canvas Path Builder
   ========================================================================== */

(function extendCoreWithContentMilanote() {
  const CODE_FENCE_RE = /^\s*(```|~~~)/;
  const CHECKLIST_LINE_RE = /^(\s*[-*]\s*)\[([ xX])\](\s+)(.+?)\s*$/;
  const HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/;
  const SHOT_SECTION_RE =
    /(?:shot\s*list|shot\s*plan|shots|b-?roll|visual\s*elements|visuals|checklist|production|deliverables|gear|filming)/i;
  const HTTP_URL_RE = /^https?:\/\/\S+/i;

  const MILANOTE_TEMPLATES = Object.freeze([
    {
      id: "video-production",
      name: "Video Production Board",
      shortName: "Video Production",
      badge: "Full Board",
      icon: "canvas",
      tagline: "Hook, shot list, visual moodboard, script & references arranged spatially.",
      description: "Hook & Concept, Shot List Checklist, Visual Moodboard group, Script Link, References & Gear",
      zones: ["Hook & Concept", "Shot List", "Visual Moodboard", "Script", "References & Gear"],
    },
    {
      id: "moodboard",
      name: "Visual Moodboard",
      shortName: "Visual Moodboard",
      badge: "Visual Grid",
      icon: "image",
      tagline: "Palette & art direction header paired with a Gallery reference grid & notes.",
      description: "Palette & Direction header, Visual Reference grid from Gallery Board, Notes & Quotes",
      zones: ["Palette & Direction", "Visual References", "Notes & Quotes"],
    },
    {
      id: "storyboard",
      name: "Shot-by-Shot Storyboard",
      shortName: "Storyboard",
      badge: "Sequenced",
      icon: "layers",
      tagline: "Sequenced Scene 1–4 visual beat cards wired with directional flow edges.",
      description: "Scene 1–4 sequenced visual beat cards connected with directional edges",
      zones: ["Opening Hook", "Scene 1–4 Beats", "Visual References"],
    },
    {
      id: "creative-brief",
      name: "Creative Brief",
      shortName: "Creative Brief",
      badge: "Strategy",
      icon: "compass",
      tagline: "Audience, core thesis, key visuals, deliverables checklist & curated links.",
      description: "Audience/Goal, Core Thesis, Key Visuals, Deliverables Checklist, Links",
      zones: ["Audience & Goal", "Core Thesis", "Key Visuals", "Deliverables", "Links"],
    },
  ]);

  function normalizeTemplateId(rawId = "") {
    const clean = String(rawId || "")
      .trim()
      .toLowerCase()
      .replace(/[_\s]+/g, "-");
    if (clean === "video" || clean === "production" || clean === "video-production") return "video-production";
    if (clean === "moodboard" || clean === "visual-moodboard" || clean === "mood") return "moodboard";
    if (clean === "storyboard" || clean === "shot-by-shot" || clean === "shots") return "storyboard";
    if (clean === "creative-brief" || clean === "brief" || clean === "strategy") return "creative-brief";
    return "video-production";
  }

  function sanitizeBoardTitle(title = "") {
    const clean = String(title || "")
      .replace(/[\r\n]+/g, " ")
      .replace(/\s{2,}/g, " ")
      .trim();
    return clean || "Untitled Creative Board";
  }

  function normalizeGalleryItems(rawItems = [], maxItems = 12) {
    const list = Array.isArray(rawItems) ? rawItems : [];
    const seen = new Set();
    const out = [];
    const limit = Math.max(1, Math.min(24, Number(maxItems) || 12));
    for (const entry of list) {
      if (out.length >= limit) break;
      const p =
        typeof entry === "string"
          ? entry.trim()
          : String(entry?.path || entry?.file || "").trim();
      if (!p) continue;
      const key = p.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const label =
        typeof entry === "object" && entry
          ? String(entry.displayTitle || entry.title || entry.name || "").trim()
          : "";
      const note = typeof entry === "object" && entry ? String(entry.note || "").trim() : "";
      const kind = typeof entry === "object" && entry ? String(entry.kind || "image").trim() : "image";
      out.push({ path: p, label, note, kind });
    }
    return out;
  }

  function normalizeBookmarkItems(rawItems = [], maxItems = 8) {
    const list = Array.isArray(rawItems) ? rawItems : [];
    const seen = new Set();
    const out = [];
    const limit = Math.max(1, Math.min(16, Number(maxItems) || 8));
    for (const entry of list) {
      if (out.length >= limit) break;
      const url =
        typeof entry === "string"
          ? entry.trim()
          : String(entry?.url || entry?.href || "").trim();
      if (!HTTP_URL_RE.test(url)) continue;
      const key = url.replace(/\/+$/, "").toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      const title =
        typeof entry === "object" && entry ? String(entry.title || entry.name || "").trim() : "";
      const domain =
        typeof entry === "object" && entry ? String(entry.domain || "").trim() : "";
      out.push({ url, title, domain });
    }
    return out;
  }

  function normalizeShotEntries(rawShots = [], mdBody = "") {
    if (Array.isArray(rawShots) && rawShots.length > 0) {
      return rawShots
        .map((s) => {
          if (typeof s === "string") {
            const clean = s.replace(/^\s*[-*]\s*(?:\[[ xX]\]\s*)?/, "").trim();
            return clean ? { text: clean, done: false } : null;
          }
          if (s && typeof s === "object") {
            const clean = String(s.text || "").trim();
            return clean ? { text: clean, done: Boolean(s.done) } : null;
          }
          return null;
        })
        .filter(Boolean);
    }
    if (typeof mdBody === "string" && mdBody.trim()) {
      const parsed = scanContentChecklist(mdBody);
      return parsed.items.map((it) => ({ text: it.text, done: it.done }));
    }
    return [];
  }

  function formatShotChecklistMarkdown(shots = [], fallbackLines = []) {
    if (Array.isArray(shots) && shots.length > 0) {
      return shots
        .slice(0, 14)
        .map((s) => `- [${s.done ? "x" : " "}] ${s.text}`)
        .join("\n");
    }
    return fallbackLines.join("\n");
  }

  function buildMetaLine(opts = {}) {
    const bits = [];
    if (opts.channel) bits.push(String(opts.channel).trim());
    if (opts.format) bits.push(String(opts.format).trim() === "short" ? "Short" : "Longform");
    if (opts.due) bits.push(`Shoot / Due ${String(opts.due).trim()}`);
    if (opts.created) bits.push(String(opts.created).trim());
    return bits.join(" · ");
  }

  function pushGroupForBounds(nodes, id, label, innerX, innerY, innerW, innerH, color = "") {
    const padX = 28;
    const padTop = 44;
    const padBottom = 28;
    const grp = {
      id,
      type: "group",
      label,
      x: Math.round(innerX - padX),
      y: Math.round(innerY - padTop),
      width: Math.round(innerW + padX * 2),
      height: Math.round(innerH + padTop + padBottom),
    };
    if (color) grp.color = color;
    nodes.push(grp);
    return grp;
  }

  function addGalleryGridNodes(nodes, items, startX, startY, opts = {}) {
    const cols = Math.max(1, Math.min(3, Number(opts.cols) || 2));
    const cardW = Math.round(Number(opts.cardW) || 300);
    const cardH = Math.round(Number(opts.cardH) || 240);
    const gapX = Math.round(Number(opts.gapX) || 24);
    const gapY = Math.round(Number(opts.gapY) || 24);
    const idPrefix = String(opts.idPrefix || "mood-ref");

    items.forEach((it, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = Math.round(startX + col * (cardW + gapX));
      const y = Math.round(startY + row * (cardH + gapY));
      nodes.push({
        id: `${idPrefix}-${idx + 1}`,
        type: "file",
        file: it.path,
        x,
        y,
        width: cardW,
        height: it.kind === "audio" ? Math.min(160, cardH) : cardH,
      });
    });

    const usedCols = Math.min(cols, Math.max(1, items.length));
    const usedRows = Math.max(1, Math.ceil(items.length / cols));
    return {
      width: usedCols * cardW + (usedCols - 1) * gapX,
      height: usedRows * cardH + (usedRows - 1) * gapY,
    };
  }

  function addBookmarkLinkNodes(nodes, bookmarks, startX, startY, opts = {}) {
    const cols = Math.max(1, Math.min(3, Number(opts.cols) || 2));
    const cardW = Math.round(Number(opts.cardW) || 300);
    const cardH = Math.round(Number(opts.cardH) || 190);
    const gapX = Math.round(Number(opts.gapX) || 24);
    const gapY = Math.round(Number(opts.gapY) || 24);
    const idPrefix = String(opts.idPrefix || "ref-link");

    bookmarks.forEach((bm, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      nodes.push({
        id: `${idPrefix}-${idx + 1}`,
        type: "link",
        url: bm.url,
        x: Math.round(startX + col * (cardW + gapX)),
        y: Math.round(startY + row * (cardH + gapY)),
        width: cardW,
        height: cardH,
      });
    });

    const usedCols = Math.min(cols, Math.max(1, bookmarks.length));
    const usedRows = Math.max(1, Math.ceil(bookmarks.length / cols));
    return {
      width: usedCols * cardW + (usedCols - 1) * gapX,
      height: usedRows * cardH + (usedRows - 1) * gapY,
    };
  }

  function buildVideoProductionCanvas(title, opts) {
    const nodes = [];
    const edges = [];
    const metaLine = buildMetaLine(opts);
    const scriptPath = String(opts.scriptPath || "").trim();
    const hookText = String(opts.hook || "").trim();
    const galleryItems = normalizeGalleryItems(opts.galleryBoardItems, opts.maxGalleryItems || 12);
    const bookmarkItems = normalizeBookmarkItems(opts.bookmarkItems, opts.maxBookmarkItems || 8);
    const shotEntries = normalizeShotEntries(opts.shotList, opts.mdBody);

    // Zone 1: Hook & Concept + Script (Left Column)
    const col1X = 0;
    const col1Y = 0;
    const col1W = 360;
    const hookH = 220;
    const scriptH = 260;
    const vGap = 28;
    pushGroupForBounds(nodes, "grp-concept", "Hook & Script", col1X, col1Y, col1W, hookH + vGap + scriptH, "2");

    const hookBody = [
      `# ${title}`,
      ...(metaLine ? [`_${metaLine}_`] : []),
      "",
      "## Hook & Concept",
      hookText || "- Opening 5-second visual + tension\n- Viewer promise & transformation",
    ].join("\n");
    nodes.push({
      id: "vp-hook",
      type: "text",
      text: hookBody,
      x: col1X,
      y: col1Y,
      width: col1W,
      height: hookH,
      color: "2",
    });

    if (scriptPath) {
      nodes.push({
        id: "vp-script",
        type: "file",
        file: scriptPath,
        x: col1X,
        y: col1Y + hookH + vGap,
        width: col1W,
        height: scriptH,
      });
    } else {
      nodes.push({
        id: "vp-script",
        type: "text",
        text: [
          "## Script Structure",
          "1. **Hook** — Pattern interrupt & stakes",
          "2. **Setup** — Context & core tension",
          "3. **Payoff** — Demonstration / reveal",
          "4. **Close** — Takeaway & call to action",
        ].join("\n"),
        x: col1X,
        y: col1Y + hookH + vGap,
        width: col1W,
        height: scriptH,
      });
    }

    // Zone 2: Shot List Checklist + References & Gear (Center Column)
    const col2X = 456;
    const col2Y = 0;
    const col2W = 360;
    const shotsH = Math.max(250, Math.min(400, 120 + Math.max(5, shotEntries.length) * 24));
    const gearH = 220;
    pushGroupForBounds(nodes, "grp-production", "Shot List & Production", col2X, col2Y, col2W, shotsH + vGap + gearH);

    const shotMd = formatShotChecklistMarkdown(shotEntries, [
      "- [ ] A-Roll hero talking head (key light + clean audio)",
      "- [ ] Establishing room / desk wide shot",
      "- [ ] Macro detail inserts & hands-on B-roll",
      "- [ ] Screen capture / UI walk-through",
      "- [ ] Thumbnail hero stills (3 expressions / angles)",
    ]);
    nodes.push({
      id: "vp-shotlist",
      type: "text",
      text: `## Shot List Checklist\n\n${shotMd}`,
      x: col2X,
      y: col2Y,
      width: col2W,
      height: shotsH,
    });

    const gearLines = [
      "## References & Gear",
      "- **Camera / Lens:** Main body + wide/detail prime",
      "- **Lighting:** Key + practical warm backlight",
      "- **Audio:** Lav / boom + 10s room tone",
      "- **Music / SFX:** Subtle bed + crisp transitions",
    ];
    if (bookmarkItems.length > 0 && opts.bookmarkChannelName) {
      gearLines.push(`- **Links:** ${bookmarkItems.length} curated in _${opts.bookmarkChannelName}_`);
    }
    nodes.push({
      id: "vp-gear",
      type: "text",
      text: gearLines.join("\n"),
      x: col2X,
      y: col2Y + shotsH + vGap,
      width: col2W,
      height: gearH,
    });

    // Zone 3: Visual Moodboard Group (Right Zone — embeds Gallery Board media if attached!)
    const col3X = 912;
    const col3Y = 0;
    const moodLabel = opts.galleryBoardName
      ? `Visual Moodboard · ${opts.galleryBoardName}`
      : "Visual Moodboard";

    let moodBottomY = col3Y;
    if (galleryItems.length > 0) {
      const cols = galleryItems.length <= 2 ? galleryItems.length : galleryItems.length <= 6 ? 2 : 3;
      const cardW = 290;
      const cardH = 230;
      const gap = 24;
      const rows = Math.ceil(galleryItems.length / cols);
      const innerW = cols * cardW + (cols - 1) * gap;
      const innerH = rows * cardH + (rows - 1) * gap;
      pushGroupForBounds(nodes, "grp-moodboard", moodLabel, col3X, col3Y, innerW, innerH);
      addGalleryGridNodes(nodes, galleryItems, col3X, col3Y, {
        cols,
        cardW,
        cardH,
        gapX: gap,
        gapY: gap,
        idPrefix: "vp-mood",
      });
      moodBottomY = col3Y + innerH + 28;
    } else {
      const phW = 300;
      const phH = 220;
      const phGap = 24;
      pushGroupForBounds(nodes, "grp-moodboard", moodLabel, col3X, col3Y, phW * 2 + phGap, phH);
      nodes.push(
        {
          id: "vp-mood-palette",
          type: "text",
          text: "## Color Palette & Lighting\nDrop reference stills, LUT frames, or lighting diagrams here.",
          x: col3X,
          y: col3Y,
          width: phW,
          height: phH,
        },
        {
          id: "vp-mood-framing",
          type: "text",
          text: "## Composition & Thumbnails\nPin framing references, visual motifs, and thumbnail sketches.",
          x: col3X + phW + phGap,
          y: col3Y,
          width: phW,
          height: phH,
        }
      );
      moodBottomY = col3Y + phH + 28;
    }

    // Zone 4: Bookmark Channel Reference Links (real `type: "link"` cards when attached!)
    if (bookmarkItems.length > 0) {
      const linkY = moodBottomY + 72;
      const linkCols = Math.min(2, bookmarkItems.length);
      const linkW = 300;
      const linkH = 190;
      const linkGap = 24;
      const linkRows = Math.ceil(bookmarkItems.length / linkCols);
      const innerW = linkCols * linkW + (linkCols - 1) * linkGap;
      const innerH = linkRows * linkH + (linkRows - 1) * linkGap;
      const bmLabel = opts.bookmarkChannelName
        ? `Reference Links · ${opts.bookmarkChannelName}`
        : "Reference Links";
      pushGroupForBounds(nodes, "grp-links", bmLabel, col3X, linkY, innerW, innerH);
      addBookmarkLinkNodes(nodes, bookmarkItems, col3X, linkY, {
        cols: linkCols,
        cardW: linkW,
        cardH: linkH,
        gapX: linkGap,
        gapY: linkGap,
        idPrefix: "vp-link",
      });
    }

    // Directional production flow edges
    edges.push(
      {
        id: "vp-edge-hook-shots",
        fromNode: "vp-hook",
        fromSide: "right",
        toNode: "vp-shotlist",
        toSide: "left",
        toEnd: "arrow",
        color: "2",
        label: "Shots",
      },
      {
        id: "vp-edge-script-shots",
        fromNode: "vp-script",
        fromSide: "right",
        toNode: "vp-shotlist",
        toSide: "left",
        toEnd: "arrow",
      }
    );

    return { nodes, edges };
  }

  function buildMoodboardCanvas(title, opts) {
    const nodes = [];
    const edges = [];
    const metaLine = buildMetaLine(opts);
    const scriptPath = String(opts.scriptPath || "").trim();
    const galleryItems = normalizeGalleryItems(opts.galleryBoardItems, opts.maxGalleryItems || 12);
    const bookmarkItems = normalizeBookmarkItems(opts.bookmarkItems, opts.maxBookmarkItems || 8);

    const cols = galleryItems.length <= 2 ? Math.max(2, galleryItems.length) : 3;
    const cardW = 320;
    const cardH = 260;
    const gap = 28;
    const gridInnerW = cols * cardW + (cols - 1) * gap;
    const notesColW = 340;
    const totalHeaderW = gridInnerW + 96 + notesColW;

    // Top Palette & Direction Header
    const dirLines = [
      `# ${title} — Visual Moodboard`,
      ...(metaLine ? [`_${metaLine}_`] : []),
      "",
      "**Palette & Direction:** Warm obsidian contrast · tactile light · intentional framing",
    ];
    if (opts.galleryBoardName) {
      dirLines.push(`**Gallery Source:** ${opts.galleryBoardName} (${galleryItems.length} visual${galleryItems.length === 1 ? "" : "s"})`);
    }
    nodes.push({
      id: "mb-header",
      type: "text",
      text: dirLines.join("\n"),
      x: -28,
      y: -196,
      width: totalHeaderW + 56,
      height: 132,
      color: "2",
    });

    // Visual Reference Grid Group
    const refLabel = opts.galleryBoardName
      ? `Visual References · ${opts.galleryBoardName}`
      : "Visual References";
    let gridInnerH = cardH;
    if (galleryItems.length > 0) {
      const rows = Math.ceil(galleryItems.length / cols);
      gridInnerH = rows * cardH + (rows - 1) * gap;
      pushGroupForBounds(nodes, "grp-visual-refs", refLabel, 0, 0, gridInnerW, gridInnerH);
      addGalleryGridNodes(nodes, galleryItems, 0, 0, {
        cols,
        cardW,
        cardH,
        gapX: gap,
        gapY: gap,
        idPrefix: "mb-ref",
      });
    } else {
      pushGroupForBounds(nodes, "grp-visual-refs", refLabel, 0, 0, gridInnerW, cardH);
      const placeholders = [
        ["Hero Frame", "Anchor composition, camera distance, and primary focal point."],
        ["Light & Texture", "Shadow roll-off, practical lights, color temperature, and grain."],
        ["Typography & Graphic", "Title card hierarchy, pacing cadence, and motion references."],
      ];
      placeholders.slice(0, cols).forEach(([heading, copy], idx) => {
        nodes.push({
          id: `mb-ph-${idx + 1}`,
          type: "text",
          text: `## ${heading}\n\n${copy}`,
          x: idx * (cardW + gap),
          y: 0,
          width: cardW,
          height: cardH,
        });
      });
    }

    // Notes & Quotes Sidebar Group
    const notesX = gridInnerW + 96;
    const notesH = 220;
    const quotesH = 220;
    const scriptH = scriptPath ? 230 : 0;
    const sidebarInnerH = notesH + gap + quotesH + (scriptPath ? gap + scriptH : 0);
    pushGroupForBounds(nodes, "grp-notes", "Notes & Quotes", notesX, 0, notesColW, sidebarInnerH, "2");

    nodes.push(
      {
        id: "mb-notes",
        type: "text",
        text: [
          "## Art Direction Notes",
          "- **Mood:** Calm, tactile, editorial",
          "- **Pacing:** Let hero frames breathe",
          "- **Avoid:** Visual clutter, harsh neon",
        ].join("\n"),
        x: notesX,
        y: 0,
        width: notesColW,
        height: notesH,
      },
      {
        id: "mb-quotes",
        type: "text",
        text: [
          "## Quotes & Copy Sparks",
          opts.hook ? `> ${opts.hook}` : "> Drop resonant lines, voiceover rhythms, or caption sparks here.",
        ].join("\n\n"),
        x: notesX,
        y: notesH + gap,
        width: notesColW,
        height: quotesH,
      }
    );

    if (scriptPath) {
      nodes.push({
        id: "mb-script",
        type: "file",
        file: scriptPath,
        x: notesX,
        y: notesH + gap + quotesH + gap,
        width: notesColW,
        height: scriptH,
      });
    }

    // Optional Bookmark Links Group underneath Visual References
    if (bookmarkItems.length > 0) {
      const linkY = Math.max(gridInnerH, sidebarInnerH) + 96;
      const linkCols = Math.min(3, bookmarkItems.length);
      const linkW = 320;
      const linkH = 190;
      const linkRows = Math.ceil(bookmarkItems.length / linkCols);
      const linkInnerW = linkCols * linkW + (linkCols - 1) * gap;
      const linkInnerH = linkRows * linkH + (linkRows - 1) * gap;
      const bmLabel = opts.bookmarkChannelName
        ? `Web References · ${opts.bookmarkChannelName}`
        : "Web References";
      pushGroupForBounds(nodes, "grp-web-refs", bmLabel, 0, linkY, linkInnerW, linkInnerH);
      addBookmarkLinkNodes(nodes, bookmarkItems, 0, linkY, {
        cols: linkCols,
        cardW: linkW,
        cardH: linkH,
        gapX: gap,
        gapY: gap,
        idPrefix: "mb-link",
      });
    }

    return { nodes, edges };
  }

  function buildStoryboardCanvas(title, opts) {
    const nodes = [];
    const edges = [];
    const metaLine = buildMetaLine(opts);
    const scriptPath = String(opts.scriptPath || "").trim();
    const hookText = String(opts.hook || "").trim();
    const galleryItems = normalizeGalleryItems(opts.galleryBoardItems, opts.maxGalleryItems || 12);
    const bookmarkItems = normalizeBookmarkItems(opts.bookmarkItems, opts.maxBookmarkItems || 8);
    const shotEntries = normalizeShotEntries(opts.shotList, opts.mdBody);

    const cardW = 320;
    const cardH = 240;
    const gapX = 64;
    const sceneY = 0;

    // Opening Hook card positioned cleanly above Scene 1
    nodes.push({
      id: "sb-hook",
      type: "text",
      text: [
        `# ${title}`,
        ...(metaLine ? [`_${metaLine}_`] : []),
        "",
        "## Opening Hook (0:00 – 0:05)",
        hookText || "Establish visual intrigue immediately + crisp sound design cue.",
      ].join("\n"),
      x: 0,
      y: -244,
      width: cardW + 100,
      height: 170,
      color: "2",
    });

    // Sequenced Scene 1–4 Group
    const seqInnerW = 4 * cardW + 3 * gapX;
    pushGroupForBounds(nodes, "grp-storyboard-seq", "Shot-by-Shot Storyboard (Scenes 1–4)", 0, sceneY, seqInnerW, cardH);

    const scenePrompts = [
      {
        id: "sb-scene-1",
        title: "Scene 1 · Setup & Hook",
        body: "- **Shot:** Wide establishing -> tight eye-line\n- **Motion:** Slow push-in\n- **Audio:** Clean voiceover + room ambience",
      },
      {
        id: "sb-scene-2",
        title: "Scene 2 · Context & Tension",
        body: "- **Shot:** Over-the-shoulder / desk B-roll\n- **Motion:** Cut on action\n- **Audio:** Subtle rhythmic bed enters",
      },
      {
        id: "sb-scene-3",
        title: "Scene 3 · Core Payoff / Demo",
        body: "- **Shot:** Macro detail + crisp walkthrough\n- **Motion:** Dynamic match-cut\n- **Audio:** Crisp Foley & SFX accents",
      },
      {
        id: "sb-scene-4",
        title: "Scene 4 · Resolution & CTA",
        body: "- **Shot:** Warm natural closing frame\n- **Motion:** Gentle pull-back\n- **Audio:** Music swell -> clean button ending",
      },
    ];

    scenePrompts.forEach((sc, idx) => {
      const matchedShot = shotEntries[idx];
      const shotLine = matchedShot ? `\n- **Pinned Shot:** ${matchedShot.text}` : "";
      nodes.push({
        id: sc.id,
        type: "text",
        text: `## ${sc.title}\n\n${sc.body}${shotLine}`,
        x: idx * (cardW + gapX),
        y: sceneY,
        width: cardW,
        height: cardH,
        ...(idx === 0 ? { color: "2" } : {}),
      });
    });

    // Directional flow edges wiring Opening Hook -> Scene 1 -> Scene 2 -> Scene 3 -> Scene 4
    edges.push(
      {
        id: "sb-edge-hook-1",
        fromNode: "sb-hook",
        fromSide: "bottom",
        toNode: "sb-scene-1",
        toSide: "top",
        toEnd: "arrow",
        color: "2",
        label: "Open",
      },
      {
        id: "sb-edge-1-2",
        fromNode: "sb-scene-1",
        fromSide: "right",
        toNode: "sb-scene-2",
        toSide: "left",
        toEnd: "arrow",
        label: "Cut to",
      },
      {
        id: "sb-edge-2-3",
        fromNode: "sb-scene-2",
        fromSide: "right",
        toNode: "sb-scene-3",
        toSide: "left",
        toEnd: "arrow",
        label: "Build",
      },
      {
        id: "sb-edge-3-4",
        fromNode: "sb-scene-3",
        fromSide: "right",
        toNode: "sb-scene-4",
        toSide: "left",
        toEnd: "arrow",
        label: "Resolve",
      }
    );

    // Lower row: Script Link + Optional Gallery Visual Refs + Optional Bookmark Links
    let lowerX = 0;
    const lowerY = cardH + 112;

    if (scriptPath) {
      const scW = 340;
      const scH = 260;
      pushGroupForBounds(nodes, "grp-sb-script", "Linked Script", lowerX, lowerY, scW, scH);
      nodes.push({
        id: "sb-script",
        type: "file",
        file: scriptPath,
        x: lowerX,
        y: lowerY,
        width: scW,
        height: scH,
      });
      lowerX += scW + 96;
    }

    if (galleryItems.length > 0) {
      const refCols = Math.min(3, galleryItems.length);
      const refW = 280;
      const refH = 220;
      const refGap = 24;
      const refRows = Math.ceil(galleryItems.length / refCols);
      const innerW = refCols * refW + (refCols - 1) * refGap;
      const innerH = refRows * refH + (refRows - 1) * refGap;
      const refLbl = opts.galleryBoardName
        ? `Visual Refs · ${opts.galleryBoardName}`
        : "Visual Reference Frames";
      pushGroupForBounds(nodes, "grp-sb-refs", refLbl, lowerX, lowerY, innerW, innerH);
      addGalleryGridNodes(nodes, galleryItems, lowerX, lowerY, {
        cols: refCols,
        cardW: refW,
        cardH: refH,
        gapX: refGap,
        gapY: refGap,
        idPrefix: "sb-ref",
      });
      lowerX += innerW + 96;
    }

    if (bookmarkItems.length > 0) {
      const bmCols = Math.min(2, bookmarkItems.length);
      const bmW = 290;
      const bmH = 185;
      const bmGap = 24;
      const bmRows = Math.ceil(bookmarkItems.length / bmCols);
      const innerW = bmCols * bmW + (bmCols - 1) * bmGap;
      const innerH = bmRows * bmH + (bmRows - 1) * bmGap;
      const bmLbl = opts.bookmarkChannelName
        ? `Reference Links · ${opts.bookmarkChannelName}`
        : "Reference Links";
      pushGroupForBounds(nodes, "grp-sb-links", bmLbl, lowerX, lowerY, innerW, innerH);
      addBookmarkLinkNodes(nodes, bookmarkItems, lowerX, lowerY, {
        cols: bmCols,
        cardW: bmW,
        cardH: bmH,
        gapX: bmGap,
        gapY: bmGap,
        idPrefix: "sb-link",
      });
    }

    return { nodes, edges };
  }

  function buildCreativeBriefCanvas(title, opts) {
    const nodes = [];
    const edges = [];
    const metaLine = buildMetaLine(opts);
    const scriptPath = String(opts.scriptPath || "").trim();
    const hookText = String(opts.hook || "").trim();
    const galleryItems = normalizeGalleryItems(opts.galleryBoardItems, opts.maxGalleryItems || 12);
    const bookmarkItems = normalizeBookmarkItems(opts.bookmarkItems, opts.maxBookmarkItems || 8);
    const shotEntries = normalizeShotEntries(opts.shotList, opts.mdBody);

    // Column 1: Audience & Goal + Core Thesis
    const col1X = 0;
    const col1W = 360;
    const audH = 220;
    const thesisH = 220;
    const vGap = 28;
    pushGroupForBounds(nodes, "grp-strategy", "Audience & Core Thesis", col1X, 0, col1W, audH + vGap + thesisH, "2");

    nodes.push(
      {
        id: "cb-audience",
        type: "text",
        text: [
          `# ${title} — Creative Brief`,
          ...(metaLine ? [`_${metaLine}_`] : []),
          "",
          "## Audience & Goal",
          "- **Who:** Target viewer & context",
          "- **Shift:** What they believe/feel after watching",
          "- **Goal:** Primary metric or action",
        ].join("\n"),
        x: col1X,
        y: 0,
        width: col1W,
        height: audH,
      },
      {
        id: "cb-thesis",
        type: "text",
        text: [
          "## Core Thesis",
          hookText || "- Single unforgettable sentence this piece proves.\n- Why it matters right now.",
        ].join("\n\n"),
        x: col1X,
        y: audH + vGap,
        width: col1W,
        height: thesisH,
        color: "2",
      }
    );

    // Column 2: Deliverables Checklist + Optional Script
    const col2X = 456;
    const col2W = 360;
    const delivH = Math.max(240, Math.min(380, 110 + Math.max(5, shotEntries.length) * 24));
    const scriptH = scriptPath ? 230 : 0;
    pushGroupForBounds(
      nodes,
      "grp-deliverables",
      "Deliverables",
      col2X,
      0,
      col2W,
      delivH + (scriptPath ? vGap + scriptH : 0)
    );

    const delivMd = formatShotChecklistMarkdown(shotEntries, [
      "- [ ] Concept & core thesis locked",
      "- [ ] Script & opening hook finalized",
      "- [ ] Principal filming & B-roll captured",
      "- [ ] Edit, sound design & color grade",
      "- [ ] Packaging: Title variants & thumbnail",
    ]);
    nodes.push({
      id: "cb-deliverables",
      type: "text",
      text: `## Deliverables Checklist\n\n${delivMd}`,
      x: col2X,
      y: 0,
      width: col2W,
      height: delivH,
    });

    if (scriptPath) {
      nodes.push({
        id: "cb-script",
        type: "file",
        file: scriptPath,
        x: col2X,
        y: delivH + vGap,
        width: col2W,
        height: scriptH,
      });
    }

    // Column 3: Key Visuals (embeds Gallery Moodboard if attached) + Links (embeds Bookmarks if attached)
    const col3X = 912;
    let col3BottomY = 0;
    const visLbl = opts.galleryBoardName ? `Key Visuals · ${opts.galleryBoardName}` : "Key Visuals";

    if (galleryItems.length > 0) {
      const cols = Math.min(2, galleryItems.length);
      const vW = 290;
      const vH = 220;
      const vG = 24;
      const rows = Math.ceil(galleryItems.length / cols);
      const innerW = cols * vW + (cols - 1) * vG;
      const innerH = rows * vH + (rows - 1) * vG;
      pushGroupForBounds(nodes, "grp-key-visuals", visLbl, col3X, 0, innerW, innerH);
      addGalleryGridNodes(nodes, galleryItems, col3X, 0, {
        cols,
        cardW: vW,
        cardH: vH,
        gapX: vG,
        gapY: vG,
        idPrefix: "cb-vis",
      });
      col3BottomY = innerH + 28;
    } else {
      const vW = 340;
      const vH = 220;
      pushGroupForBounds(nodes, "grp-key-visuals", visLbl, col3X, 0, vW, vH);
      nodes.push({
        id: "cb-visuals-note",
        type: "text",
        text: "## Key Visuals & Packaging\n- Thumbnail concept & focal contrast\n- Signature B-roll moment\n- Lighting / palette direction",
        x: col3X,
        y: 0,
        width: vW,
        height: vH,
      });
      col3BottomY = vH + 28;
    }

    const linkY = col3BottomY + 72;
    const linkLbl = opts.bookmarkChannelName ? `Links · ${opts.bookmarkChannelName}` : "Links & References";
    if (bookmarkItems.length > 0) {
      const bmCols = Math.min(2, bookmarkItems.length);
      const bmW = 290;
      const bmH = 185;
      const bmG = 24;
      const bmRows = Math.ceil(bookmarkItems.length / bmCols);
      const innerW = bmCols * bmW + (bmCols - 1) * bmG;
      const innerH = bmRows * bmH + (bmRows - 1) * bmG;
      pushGroupForBounds(nodes, "grp-brief-links", linkLbl, col3X, linkY, innerW, innerH);
      addBookmarkLinkNodes(nodes, bookmarkItems, col3X, linkY, {
        cols: bmCols,
        cardW: bmW,
        cardH: bmH,
        gapX: bmG,
        gapY: bmG,
        idPrefix: "cb-link",
      });
    } else {
      const lW = 340;
      const lH = 180;
      pushGroupForBounds(nodes, "grp-brief-links", linkLbl, col3X, linkY, lW, lH);
      nodes.push({
        id: "cb-links-note",
        type: "text",
        text: "## Curated Links & Sources\nAttach a Bookmark Channel or drop inspiration URLs here.",
        x: col3X,
        y: linkY,
        width: lW,
        height: lH,
      });
    }

    edges.push({
      id: "cb-edge-thesis-deliv",
      fromNode: "cb-thesis",
      fromSide: "right",
      toNode: "cb-deliverables",
      toSide: "left",
      toEnd: "arrow",
      color: "2",
      label: "Execute",
    });

    return { nodes, edges };
  }

  function scanContentChecklist(mdBody = "") {
    const raw = String(mdBody ?? "");
    const eol = raw.includes("\r\n") ? "\r\n" : "\n";
    const lines = raw.replace(/\r\n/g, "\n").split("\n");
    let startLine = 0;

    // Skip optional YAML frontmatter cleanly while preserving real line indices
    if (lines.length > 0 && lines[0].trim() === "---") {
      for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === "---" || lines[i].trim() === "...") {
          startLine = i + 1;
          break;
        }
      }
    }

    let inFence = false;
    let fenceMark = "";
    let currentSection = "";
    let inShotSection = false;
    const allItems = [];
    let shotSectionHeadingLine = -1;
    let shotSectionEndLine = -1;
    let shotSectionLevel = 0;

    for (let i = startLine; i < lines.length; i++) {
      const ln = lines[i];
      const fm = ln.match(CODE_FENCE_RE);
      if (fm) {
        if (!inFence) {
          inFence = true;
          fenceMark = fm[1];
        } else if (ln.trim().startsWith(fenceMark)) {
          inFence = false;
          fenceMark = "";
        }
        continue;
      }
      if (inFence) continue;

      const hm = ln.match(HEADING_RE);
      if (hm) {
        const level = hm[1].length;
        const headingText = hm[2].trim();
        if (shotSectionHeadingLine >= 0 && shotSectionEndLine === -1 && level <= shotSectionLevel) {
          shotSectionEndLine = i;
        }
        currentSection = headingText;
        inShotSection = SHOT_SECTION_RE.test(headingText);
        if (inShotSection && shotSectionHeadingLine === -1) {
          shotSectionHeadingLine = i;
          shotSectionLevel = level;
        }
        continue;
      }

      const cm = ln.match(CHECKLIST_LINE_RE);
      if (cm) {
        allItems.push({
          lineIndex: i,
          prefix: cm[1],
          done: cm[2].toLowerCase() === "x",
          spacer: cm[3],
          text: cm[4].trim(),
          section: currentSection,
          inShotSection,
        });
      }
    }

    if (shotSectionHeadingLine >= 0 && shotSectionEndLine === -1) {
      shotSectionEndLine = lines.length;
    }

    const shotOnly = allItems.filter((it) => it.inShotSection);
    const chosen = shotOnly.length > 0 ? shotOnly : allItems;
    const items = chosen.map((it, idx) => ({
      index: idx,
      text: it.text,
      done: it.done,
      lineIndex: it.lineIndex,
      section: it.section,
    }));
    const total = items.length;
    const done = items.filter((it) => it.done).length;
    const pct = total > 0 ? Math.round((done / total) * 100) : 0;

    return {
      lines,
      eol,
      total,
      done,
      pct,
      items,
      hasShotSection: shotOnly.length > 0,
      shotSectionHeadingLine,
      shotSectionEndLine,
    };
  }

  Object.assign(CORE, {
    getMilanoteTemplates() {
      return MILANOTE_TEMPLATES.map((t) => ({
        ...t,
        zones: Array.isArray(t.zones) ? t.zones.slice() : [],
      }));
    },

    buildMilanoteCanvas(title = "", templateId = "video-production", opts = {}) {
      const cleanTitle = sanitizeBoardTitle(title);
      const tpl = normalizeTemplateId(templateId);
      const safeOpts = opts && typeof opts === "object" ? opts : {};

      if (tpl === "moodboard") return buildMoodboardCanvas(cleanTitle, safeOpts);
      if (tpl === "storyboard") return buildStoryboardCanvas(cleanTitle, safeOpts);
      if (tpl === "creative-brief") return buildCreativeBriefCanvas(cleanTitle, safeOpts);
      return buildVideoProductionCanvas(cleanTitle, safeOpts);
    },

    parseContentShotList(mdBody = "") {
      const scanned = scanContentChecklist(mdBody);
      return {
        total: scanned.total,
        done: scanned.done,
        pct: scanned.pct,
        items: scanned.items,
        hasShotSection: scanned.hasShotSection,
      };
    },

    toggleContentChecklistItem(mdBody = "", itemIndex = 0) {
      const raw = String(mdBody ?? "");
      const idx = Number(itemIndex);
      if (!Number.isInteger(idx) || idx < 0) return raw;
      const scanned = scanContentChecklist(raw);
      const target = scanned.items[idx];
      if (!target) return raw;
      const lineIdx = target.lineIndex;
      if (lineIdx < 0 || lineIdx >= scanned.lines.length) return raw;

      const ln = scanned.lines[lineIdx];
      const cm = ln.match(CHECKLIST_LINE_RE);
      if (!cm) return raw;
      const nextMark = cm[2].toLowerCase() === "x" ? " " : "x";
      const nextLines = scanned.lines.slice();
      nextLines[lineIdx] = `${cm[1]}[${nextMark}]${cm[3]}${cm[4]}`;
      return nextLines.join(scanned.eol);
    },

    appendContentShotItem(mdBody = "", shotText = "") {
      const raw = String(mdBody ?? "");
      const cleanShot = String(shotText || "")
        .replace(/^\s*[-*]\s*(?:\[[ xX]\]\s*)?/, "")
        .replace(/[\r\n]+/g, " ")
        .trim();
      if (!cleanShot) return raw;

      const scanned = scanContentChecklist(raw);
      const nextLines = scanned.lines.slice();
      const newLine = `- [ ] ${cleanShot}`;

      if (scanned.shotSectionHeadingLine >= 0) {
        let insertAt = scanned.shotSectionEndLine;
        while (insertAt > scanned.shotSectionHeadingLine + 1 && nextLines[insertAt - 1].trim() === "") {
          insertAt -= 1;
        }
        nextLines.splice(insertAt, 0, newLine);
        return nextLines.join(scanned.eol);
      }

      const trimmedEnd = raw.replace(/\s*$/, "");
      if (!trimmedEnd) {
        return `## Shot List${scanned.eol}${scanned.eol}${newLine}${scanned.eol}`;
      }
      return `${trimmedEnd}${scanned.eol}${scanned.eol}## Shot List${scanned.eol}${scanned.eol}${newLine}${scanned.eol}`;
    },

    buildMilanoteCanvasFilePath(title = "", folder = "1-projects/content/STORYBOARD", existingPaths = []) {
      const cleanFolder = String(folder || "1-projects/content/STORYBOARD")
        .replace(/\\/g, "/")
        .replace(/^\/+|\/+$/g, "") || "1-projects/content/STORYBOARD";
      let baseName = String(title || "Creative Board")
        .replace(/[\\/:*?"<>|]/g, " ")
        .replace(/\s{2,}/g, " ")
        .trim();
      if (!baseName) baseName = "Creative Board";
      if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(baseName)) {
        baseName = `Board ${baseName}`;
      }
      if (baseName.length > 84) baseName = baseName.slice(0, 84).trim();

      const taken = new Set(
        (Array.isArray(existingPaths) ? existingPaths : [])
          .map((p) => String(p || "").replace(/\\/g, "/").toLowerCase())
          .filter(Boolean)
      );

      let candidateName = baseName;
      let candidatePath = `${cleanFolder}/${candidateName}.canvas`;
      let suffix = 2;
      while (taken.has(candidatePath.toLowerCase())) {
        candidateName = `${baseName} ${suffix}`;
        candidatePath = `${cleanFolder}/${candidateName}.canvas`;
        suffix += 1;
      }

      return {
        name: candidateName,
        fileName: `${candidateName}.canvas`,
        path: candidatePath,
      };
    },
  });
})();
