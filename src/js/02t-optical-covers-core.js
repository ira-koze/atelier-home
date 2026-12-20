/* ==========================================================================
   APERTURE-INSPIRED OPTICAL COVER STUDIO PURE CORE (02t-optical-covers-core.js)
   Extends CORE (auto-globbed right after 02s-craft-packs-core.js via build.mjs).
   Zero DOM / Node dependencies; 100% mobile-safe & unit-testable.
   ========================================================================== */

const AT_OPTICAL_COVER_STYLES = ["editorial", "halation", "minimal", "clean"];
const AT_OPTICAL_ASPECT_FRAMES = ["book", "cinema", "square", "auto"];
const AT_OPTICAL_SVG_STYLES = ["swiss", "linen", "duotone"];
const AT_OPTICAL_SURFACES = ["books", "gallery", "content", "bookmarks", "notes"];

const AT_OPTICAL_SURFACE_ALIASES = {
  book: "books",
  books: "books",
  library: "books",
  reading: "books",
  "book-cover": "books",
  gallery: "gallery",
  media: "gallery",
  masonry: "gallery",
  stills: "gallery",
  content: "content",
  script: "content",
  scripts: "content",
  studio: "content",
  production: "content",
  bookmark: "bookmarks",
  bookmarks: "bookmarks",
  cosmos: "bookmarks",
  links: "bookmarks",
  note: "notes",
  notes: "notes",
  "living-note": "notes",
  "living-notes": "notes",
  banner: "notes",
};

const AT_OPTICAL_SVG_STYLE_LABELS = {
  swiss: "Swiss Typographic",
  linen: "Linen Monograph",
  duotone: "Duotone Studio",
};

const AT_OPTICAL_PALETTES = [
  { id: "charcoal-copper", name: "Charcoal & Copper", bg: "#171618", bg2: "#241d1a", ink: "#f2ece4", muted: "#b7aca0", accent: "#d9844e", rule: "rgba(242,236,228,0.16)" },
  { id: "oxblood-bone", name: "Oxblood & Bone", bg: "#2b1619", bg2: "#411f24", ink: "#f5ede4", muted: "#cbbab4", accent: "#d97b66", rule: "rgba(245,237,228,0.18)" },
  { id: "prussian-vellum", name: "Prussian & Vellum", bg: "#14202d", bg2: "#1e3247", ink: "#f1eee8", muted: "#aebbc8", accent: "#7ea8d8", rule: "rgba(241,238,232,0.17)" },
  { id: "forest-linen", name: "Forest & Linen", bg: "#15231d", bg2: "#20362d", ink: "#f1efe8", muted: "#adc0b6", accent: "#7db596", rule: "rgba(241,239,232,0.17)" },
  { id: "ochre-slate", name: "Ochre & Slate", bg: "#22211e", bg2: "#332c21", ink: "#f6f0e4", muted: "#c2b8a3", accent: "#d4a65a", rule: "rgba(246,240,228,0.17)" },
  { id: "espresso-parchment", name: "Espresso & Parchment", bg: "#231a15", bg2: "#36271e", ink: "#f5ede2", muted: "#c6b3a4", accent: "#d98b57", rule: "rgba(245,237,226,0.18)" },
  { id: "indigo-sand", name: "Indigo & Sand", bg: "#1b1a2c", bg2: "#2a2742", ink: "#f2efe9", muted: "#b9b4cb", accent: "#a88fd4", rule: "rgba(242,239,233,0.17)" },
  { id: "burgundy-cream", name: "Burgundy & Cream", bg: "#2a1822", bg2: "#3e2232", ink: "#f6eef0", muted: "#c9b3be", accent: "#d47992", rule: "rgba(246,238,240,0.17)" },
  { id: "pine-amber", name: "Pine & Amber", bg: "#142224", bg2: "#1d3538", ink: "#eff2f0", muted: "#a6bec0", accent: "#d59b52", rule: "rgba(239,242,240,0.16)" },
  { id: "graphite-brass", name: "Graphite & Brass", bg: "#1a1b1f", bg2: "#282a31", ink: "#f0f0f2", muted: "#abaeb8", accent: "#c7a368", rule: "rgba(240,240,242,0.16)" },
];

const _atOpticalCoverCache = new Map();
const _AT_OPTICAL_CACHE_MAX = 200;

function _atOpticalCacheGet(key) {
  if (!_atOpticalCoverCache.has(key)) return null;
  const val = _atOpticalCoverCache.get(key);
  // Refresh LRU recency
  _atOpticalCoverCache.delete(key);
  _atOpticalCoverCache.set(key, val);
  return val;
}

function _atOpticalCacheSet(key, val) {
  if (_atOpticalCoverCache.has(key)) _atOpticalCoverCache.delete(key);
  _atOpticalCoverCache.set(key, val);
  if (_atOpticalCoverCache.size > _AT_OPTICAL_CACHE_MAX) {
    const oldest = _atOpticalCoverCache.keys().next().value;
    if (oldest !== undefined) _atOpticalCoverCache.delete(oldest);
  }
}

function _atNormalizeOpticalStyle(raw = "") {
  const k = String(raw || "").trim().toLowerCase();
  if (AT_OPTICAL_COVER_STYLES.includes(k)) return k;
  return "editorial";
}

function _atNormalizeOpticalAspect(raw = "") {
  const k = String(raw || "").trim().toLowerCase();
  if (AT_OPTICAL_ASPECT_FRAMES.includes(k)) return k;
  if (k === "cinemascope" || k === "2.39:1" || k === "16:9") return "cinema";
  if (k === "vinyl" || k === "1:1") return "square";
  if (k === "2:3" || k === "hardcover") return "book";
  return "auto";
}

function _atNormalizeSvgStyle(raw = "", hash = 0) {
  const k = String(raw || "").trim().toLowerCase();
  if (k === "swiss" || k === "swiss-typographic" || k === "swiss typographic") return "swiss";
  if (k === "linen" || k === "linen-monograph" || k === "linen monograph") return "linen";
  if (k === "duotone" || k === "duotone-studio" || k === "duotone studio") return "duotone";
  return AT_OPTICAL_SVG_STYLES[(hash >>> 8) % AT_OPTICAL_SVG_STYLES.length];
}

function _atNormalizeOpticalSurface(raw = "") {
  const k = String(raw || "").trim().toLowerCase();
  if (!k) return "";
  if (Object.prototype.hasOwnProperty.call(AT_OPTICAL_SURFACE_ALIASES, k)) {
    return AT_OPTICAL_SURFACE_ALIASES[k];
  }
  return AT_OPTICAL_SURFACES.includes(k) ? k : "";
}

function _atWrapCoverLines(text, maxCharsPerLine = 18, maxLines = 3) {
  const clean = String(text || "Untitled").replace(/\s+/g, " ").trim() || "Untitled";
  const words = clean.split(" ");
  const lines = [];
  let cur = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!cur) {
      cur = w.length > maxCharsPerLine ? `${w.slice(0, maxCharsPerLine - 1)}…` : w;
    } else if (cur.length + 1 + w.length <= maxCharsPerLine) {
      cur += ` ${w}`;
    } else {
      lines.push(cur);
      if (lines.length >= maxLines) {
        lines[maxLines - 1] = `${lines[maxLines - 1].replace(/…$/, "").slice(0, Math.max(1, maxCharsPerLine - 1))}…`;
        return lines;
      }
      cur = w.length > maxCharsPerLine ? `${w.slice(0, maxCharsPerLine - 1)}…` : w;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines.length > 0 ? lines : ["Untitled"];
}

function _atSafeHexColor(raw, fallback) {
  const s = String(raw || "").trim();
  if (/^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(s)) return s;
  return fallback;
}

Object.assign(CORE, {
  OPTICAL_COVER_STYLES: AT_OPTICAL_COVER_STYLES,
  OPTICAL_ASPECT_FRAMES: AT_OPTICAL_ASPECT_FRAMES,
  OPTICAL_SVG_STYLES: AT_OPTICAL_SVG_STYLES,
  OPTICAL_SVG_STYLE_LABELS: AT_OPTICAL_SVG_STYLE_LABELS,
  OPTICAL_PALETTES: AT_OPTICAL_PALETTES,

  /**
   * Normalize any cover/surface alias (`book`, `script`, `bookmark`, `living-note`, etc.)
   * into one of the canonical surfaces (`books | gallery | content | bookmarks | notes`).
   */
  normalizeOpticalSurface(raw = "") {
    return _atNormalizeOpticalSurface(raw);
  },

  /**
   * Deterministic 32-bit FNV-1a hash (unsigned uint32).
   */
  hashOpticalSeed(str = "") {
    const input = String(str || "");
    let hash = 0x811c9dc5;
    for (let i = 0; i < input.length; i++) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193) >>> 0;
    }
    return hash >>> 0;
  },

  /**
   * Strict XML/HTML character escaper for safe inline SVG text & attributes.
   */
  escapeOpticalXml(str = "") {
    return String(str || "")
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  /**
   * Resolve optical treatment classes, aspect frame, and semantic attributes for any card/banner.
   * Semantic `data-at-optical-cover` & `data-at-optical-surface` tags allow the standalone Aperture
   * plugin to enhance Atelier covers natively with its Optical Loupe magnifier.
   */
  resolveOpticalCoverAttrs(item = {}, settings = {}) {
    const it = item && typeof item === "object" ? item : {};
    const s = settings && typeof settings === "object" ? settings : {};

    const rawSurface = String(it.surface || it.kind || "books").trim().toLowerCase() || "books";
    const surface = _atNormalizeOpticalSurface(rawSurface) || "books";
    const treatment = _atNormalizeOpticalStyle(it.style || s.opticalCoverStyle || "editorial");
    const requestedAspect = _atNormalizeOpticalAspect(it.aspect || s.opticalAspectPreset || "auto");
    const craftPack = String(s.activeCraftPack || "").trim().toLowerCase();

    const isBannerSurface = Boolean(it.isBanner) || rawSurface === "living-note" || rawSurface === "banner";

    let effectiveAspect = requestedAspect;
    if (requestedAspect === "auto") {
      if (surface === "books") {
        effectiveAspect = "book";
      } else if (surface === "content" || isBannerSurface) {
        effectiveAspect = "cinema";
      } else if (craftPack === "music" && (surface === "gallery" || surface === "bookmarks")) {
        effectiveAspect = "square";
      } else {
        effectiveAspect = "auto";
      }
    }

    const hasCustomAspectOverride = requestedAspect !== "auto" && !isBannerSurface;
    const loupeBlocked = Boolean(
      it.loupe === false ||
        it.isAudio ||
        it.isMotion ||
        isBannerSurface ||
        treatment === "clean"
    );

    const treatmentClass = `is-optical-${treatment}`;
    const aspectClass = `at-opt-aspect-${effectiveAspect}`;
    const classes = [
      "at-opt-cover",
      treatmentClass,
      ...(hasCustomAspectOverride ? [aspectClass, "has-optical-aspect-override"] : [aspectClass]),
    ];

    const attrs = {
      "data-at-optical-cover": treatment,
      "data-at-optical-aspect": effectiveAspect,
      "data-at-optical-surface": surface,
      ...(hasCustomAspectOverride ? { "data-at-optical-aspect-override": "1" } : {}),
      ...(loupeBlocked ? { "data-at-optical-loupe": "0" } : {}),
    };

    return {
      surface,
      rawSurface,
      treatment,
      treatmentClass,
      aspect: requestedAspect,
      effectiveAspect,
      aspectClass,
      hasCustomAspectOverride,
      classes,
      attrs,
    };
  },

  /**
   * Deterministic FNV-1a procedural SVG editorial cover generator (3 styles:
   * `swiss` Swiss Typographic, `linen` Linen Monograph, `duotone` Duotone Studio).
   * Returns `{ svg, dataUri, cssBackground, style, styleLabel, paletteId, palette, hash, width, height }`.
   */
  buildOpticalFallbackCover(meta = {}, opts = {}) {
    const m = meta && typeof meta === "object" ? meta : { title: String(meta || "") };
    const o = opts && typeof opts === "object" ? opts : {};

    const hideEyebrow = Boolean(o.hideEyebrow || m.hideEyebrow);
    const rawTitle = String(m.title || m.name || "Untitled").replace(/\s+/g, " ").trim() || "Untitled";
    const rawAuthor = String(m.author || m.subtitle || "").replace(/\s+/g, " ").trim();
    const rawEyebrow = hideEyebrow
      ? ""
      : String(m.category || m.badge || m.format || m.kind || "ATELIER")
          .replace(/\s+/g, " ")
          .trim()
          .toUpperCase()
          .slice(0, 26);
    const rawBadge = String(m.badge || m.format || "").replace(/\s+/g, " ").trim().toUpperCase().slice(0, 12);
    const rawKind = String(m.kind || m.surface || "book").trim().toLowerCase();

    const aspectKey = _atNormalizeOpticalAspect(o.aspect || (rawKind === "book" ? "book" : rawKind === "script" || rawKind === "living-note" || rawKind === "banner" ? "cinema" : "book"));
    const dims =
      aspectKey === "cinema"
        ? { w: 480, h: 270 }
        : aspectKey === "square"
        ? { w: 360, h: 360 }
        : { w: 320, h: 480 };
    const width = Math.max(120, Math.round(Number(o.width) || dims.w));
    const height = Math.max(120, Math.round(Number(o.height) || dims.h));

    const seedInput = String(m.seed || `${rawTitle}|${rawAuthor}|${rawEyebrow}|${rawKind}`);
    const hash = CORE.hashOpticalSeed(seedInput);
    const style = _atNormalizeSvgStyle(o.style || m.style || "", hash);
    const basePal = AT_OPTICAL_PALETTES[hash % AT_OPTICAL_PALETTES.length];
    const accent = _atSafeHexColor(o.accentHex, basePal.accent);
    const pal = Object.assign({}, basePal, { accent });
    const serial = `AT·${String((hash % 899) + 100)}`;

    const cacheKey = `${hash}|${style}|${width}x${height}|${accent}|${rawTitle}|${rawAuthor}|${rawEyebrow}|${rawBadge}|${hideEyebrow ? 1 : 0}`;
    const cached = _atOpticalCacheGet(cacheKey);
    if (cached) return cached;

    const esc = CORE.escapeOpticalXml;
    const isWide = width > height;
    const isSquare = width === height;
    const maxChars = isWide ? 28 : isSquare ? 20 : 17;
    const maxLines = isWide ? 2 : 3;
    const titleLines = _atWrapCoverLines(rawTitle, maxChars, maxLines);
    const titleSize = isWide
      ? titleLines.length > 1 ? 26 : 32
      : isSquare
      ? titleLines.length > 2 ? 22 : 28
      : titleLines.length > 2 ? 24 : 29;
    const lineHeight = Math.round(titleSize * 1.2);
    const gradId = `g_${(hash & 0xffff).toString(16)}`;
    const glowId = `r_${((hash >>> 16) & 0xffff).toString(16)}`;

    let bodyMarkup = "";

    if (style === "swiss") {
      // Swiss Typographic — International Style asymmetric grid, crisp hairline rules & Aperture 6-blade iris mark
      const padX = Math.round(width * 0.09);
      const topY = Math.round(height * 0.11);
      const gridY = Math.round(height * (isWide ? 0.24 : 0.2));
      const titleStartY = Math.round(height * (isWide ? 0.44 : 0.36));
      const footY = Math.round(height * 0.9);
      const irisCx = width - padX - 10;
      const irisCy = topY - 4;
      const tSpans = titleLines
        .map((ln, idx) => `<tspan x="${padX}" dy="${idx === 0 ? 0 : lineHeight}">${esc(ln)}</tspan>`)
        .join("");

      bodyMarkup = [
        `<rect width="${width}" height="${height}" fill="url(#${gradId})" />`,
        `<rect x="0" y="0" width="${Math.max(4, Math.round(width * 0.018))}" height="${height}" fill="${esc(pal.accent)}" opacity="0.88" />`,
        `<line x1="${padX}" y1="${gridY}" x2="${width - padX}" y2="${gridY}" stroke="${esc(pal.rule)}" stroke-width="1" />`,
        `<line x1="${Math.round(width * 0.68)}" y1="${gridY}" x2="${Math.round(width * 0.68)}" y2="${footY - 24}" stroke="${esc(pal.rule)}" stroke-width="0.75" opacity="0.55" />`,
        rawEyebrow
          ? `<text x="${padX}" y="${topY}" fill="${esc(pal.accent)}" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="10" font-weight="600" letter-spacing="2.2">${esc(rawEyebrow)}</text>`
          : "",
        `<g transform="translate(${irisCx},${irisCy})" fill="none" stroke="${esc(pal.accent)}" stroke-width="1.2" opacity="0.75">`,
        `<circle cx="0" cy="0" r="8" /><circle cx="0" cy="0" r="3" />`,
        `<line x1="0" y1="-8" x2="3" y2="-3" /><line x1="7" y1="-4" x2="3" y2="0" /><line x1="7" y1="4" x2="0" y2="3" />`,
        `</g>`,
        `<text x="${padX}" y="${titleStartY}" fill="${esc(pal.ink)}" font-family="Georgia, 'Times New Roman', serif" font-size="${titleSize}" font-weight="600" letter-spacing="-0.4">${tSpans}</text>`,
        rawAuthor
          ? `<text x="${padX}" y="${titleStartY + titleLines.length * lineHeight + 14}" fill="${esc(pal.muted)}" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="12.5" letter-spacing="0.4">${esc(rawAuthor.slice(0, 38))}</text>`
          : "",
        `<line x1="${padX}" y1="${footY - 20}" x2="${width - padX}" y2="${footY - 20}" stroke="${esc(pal.rule)}" stroke-width="1" />`,
        `<text x="${padX}" y="${footY}" fill="${esc(pal.muted)}" font-family="'SF Mono', ui-monospace, monospace" font-size="9.5" letter-spacing="1.6">${esc(serial)}</text>`,
        rawBadge
          ? `<text x="${width - padX}" y="${footY}" text-anchor="end" fill="${esc(pal.accent)}" font-family="'SF Mono', ui-monospace, monospace" font-size="9.5" font-weight="600" letter-spacing="1.4">${esc(rawBadge)}</text>`
          : "",
      ].join("");
    } else if (style === "linen") {
      // Linen Monograph — Clothbound spine crease, debossed hairline foil rule & centered archival typography
      const spineW = Math.round(width * 0.085);
      const inset = Math.round(Math.min(width, height) * 0.065);
      const cx = Math.round(spineW + (width - spineW) / 2);
      const titleBlockH = titleLines.length * lineHeight;
      const titleStartY = Math.round(height * 0.48 - titleBlockH / 2 + titleSize * 0.35);
      const tSpans = titleLines
        .map((ln, idx) => `<tspan x="${cx}" dy="${idx === 0 ? 0 : lineHeight}">${esc(ln)}</tspan>`)
        .join("");

      bodyMarkup = [
        `<rect width="${width}" height="${height}" fill="url(#${gradId})" />`,
        `<rect x="0" y="0" width="${spineW}" height="${height}" fill="#000000" opacity="0.22" />`,
        `<line x1="${spineW}" y1="0" x2="${spineW}" y2="${height}" stroke="#ffffff" stroke-opacity="0.12" stroke-width="1" />`,
        `<line x1="${spineW + 3}" y1="0" x2="${spineW + 3}" y2="${height}" stroke="#000000" stroke-opacity="0.24" stroke-width="1" />`,
        `<rect x="${spineW + inset}" y="${inset}" width="${width - spineW - inset * 2}" height="${height - inset * 2}" rx="3" fill="none" stroke="${esc(pal.accent)}" stroke-opacity="0.42" stroke-width="1" />`,
        `<rect x="${spineW + inset + 5}" y="${inset + 5}" width="${width - spineW - (inset + 5) * 2}" height="${height - (inset + 5) * 2}" rx="2" fill="none" stroke="${esc(pal.rule)}" stroke-width="0.7" />`,
        rawEyebrow
          ? `<text x="${cx}" y="${inset + 28}" text-anchor="middle" fill="${esc(pal.accent)}" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="9.5" font-weight="600" letter-spacing="2.4">${esc(rawEyebrow)}</text>`
          : "",
        rawEyebrow
          ? `<line x1="${cx - 24}" y1="${inset + 38}" x2="${cx + 24}" y2="${inset + 38}" stroke="${esc(pal.accent)}" stroke-opacity="0.55" stroke-width="1" />`
          : "",
        `<text x="${cx}" y="${titleStartY}" text-anchor="middle" fill="${esc(pal.ink)}" font-family="Georgia, 'Times New Roman', serif" font-size="${titleSize}" font-weight="600">${tSpans}</text>`,
        rawAuthor
          ? `<text x="${cx}" y="${titleStartY + titleBlockH + 14}" text-anchor="middle" fill="${esc(pal.muted)}" font-family="Georgia, 'Times New Roman', serif" font-style="italic" font-size="13">${esc(rawAuthor.slice(0, 34))}</text>`
          : "",
        `<text x="${cx}" y="${height - inset - 16}" text-anchor="middle" fill="${esc(pal.muted)}" font-family="'SF Mono', ui-monospace, monospace" font-size="9" letter-spacing="2">${esc(rawBadge || serial)}</text>`,
      ].join("");
    } else {
      // Duotone Studio — Seeded geometric aperture arcs, warm halation bloom & bottom-anchored typography
      const padX = Math.round(width * 0.085);
      const arcX = Math.round(width * (0.28 + ((hash >>> 4) % 45) / 100));
      const arcY = Math.round(height * (0.22 + ((hash >>> 12) % 24) / 100));
      const r1 = Math.round(Math.min(width, height) * (0.26 + ((hash >>> 20) % 14) / 100));
      const r2 = Math.round(r1 * 0.62);
      const titleBlockH = titleLines.length * lineHeight;
      const titleStartY = Math.round(height - (rawAuthor ? 54 : 34) - titleBlockH + titleSize);
      const tSpans = titleLines
        .map((ln, idx) => `<tspan x="${padX}" dy="${idx === 0 ? 0 : lineHeight}">${esc(ln)}</tspan>`)
        .join("");

      bodyMarkup = [
        `<rect width="${width}" height="${height}" fill="url(#${gradId})" />`,
        `<circle cx="${arcX}" cy="${arcY}" r="${Math.round(r1 * 1.45)}" fill="url(#${glowId})" opacity="0.65" />`,
        `<circle cx="${arcX}" cy="${arcY}" r="${r1}" fill="none" stroke="${esc(pal.accent)}" stroke-opacity="0.48" stroke-width="1.4" />`,
        `<circle cx="${arcX}" cy="${arcY}" r="${r2}" fill="${esc(pal.accent)}" fill-opacity="0.16" stroke="${esc(pal.ink)}" stroke-opacity="0.22" stroke-width="1" />`,
        `<path d="M 0 ${Math.round(height * 0.56)} Q ${Math.round(width * 0.5)} ${Math.round(height * 0.44)} ${width} ${Math.round(height * 0.62)} L ${width} ${height} L 0 ${height} Z" fill="#000000" opacity="0.26" />`,
        rawEyebrow
          ? `<text x="${padX}" y="${Math.round(height * 0.11)}" fill="${esc(pal.accent)}" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="9.5" font-weight="600" letter-spacing="2.2">${esc(rawEyebrow)}</text>`
          : "",
        rawBadge
          ? `<text x="${width - padX}" y="${Math.round(height * 0.11)}" text-anchor="end" fill="${esc(pal.muted)}" font-family="'SF Mono', ui-monospace, monospace" font-size="9.5" letter-spacing="1.4">${esc(rawBadge)}</text>`
          : "",
        `<text x="${padX}" y="${titleStartY}" fill="${esc(pal.ink)}" font-family="Georgia, 'Times New Roman', serif" font-size="${titleSize}" font-weight="600" letter-spacing="-0.3">${tSpans}</text>`,
        rawAuthor
          ? `<text x="${padX}" y="${height - 26}" fill="${esc(pal.muted)}" font-family="-apple-system, BlinkMacSystemFont, 'Inter', sans-serif" font-size="12.5" letter-spacing="0.4">${esc(rawAuthor.slice(0, 38))}</text>`
          : "",
      ].join("");
    }

    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="${esc(rawTitle)}">`,
      "<defs>",
      `<linearGradient id="${gradId}" x1="0%" y1="0%" x2="100%" y2="100%">`,
      `<stop offset="0%" stop-color="${esc(pal.bg)}" />`,
      `<stop offset="100%" stop-color="${esc(pal.bg2)}" />`,
      "</linearGradient>",
      `<radialGradient id="${glowId}" cx="50%" cy="50%" r="50%">`,
      `<stop offset="0%" stop-color="${esc(pal.accent)}" stop-opacity="0.55" />`,
      `<stop offset="100%" stop-color="${esc(pal.accent)}" stop-opacity="0" />`,
      "</radialGradient>",
      "</defs>",
      bodyMarkup,
      "</svg>",
    ].join("");

    const dataUri = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
    const result = {
      svg,
      dataUri,
      cssBackground: `url("${dataUri}")`,
      style,
      styleLabel: AT_OPTICAL_SVG_STYLE_LABELS[style] || style,
      paletteId: pal.id,
      palette: pal,
      hash,
      width,
      height,
    };
    _atOpticalCacheSet(cacheKey, result);
    return result;
  },

  generateMonographCoverSvg(meta = {}, opts = {}) {
    return CORE.buildOpticalFallbackCover(meta, opts);
  },
});
