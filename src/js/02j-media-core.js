/* ==========================================================================
   CLEAN MEDIA MANAGER PURE CORE (02j-media-core.js)
   Auto-globbed right after 02i-properties-core.js via build.mjs.
   Pure, deterministic, zero-DOM / zero-Node media asset intelligence:
   - Extension classification, byte formatting, safe filename & smart folder rules
   - Markdown + Frontmatter + Canvas media link extraction, rewriting, alias sync & unlinking
   - Folder tree aggregation, duplicate detection, storage analytics, filtering & sorting
   ========================================================================== */

(function extendCoreWithMediaManager() {
  const IMAGE_EXTS = new Set([
    "png", "jpg", "jpeg", "webp", "avif", "gif", "svg", "bmp", "heic", "heif", "tif", "tiff", "ico",
  ]);
  const VIDEO_EXTS = new Set([
    "mp4", "mov", "webm", "mkv", "m4v", "ogv", "avi",
  ]);
  const AUDIO_EXTS = new Set([
    "mp3", "m4a", "wav", "ogg", "flac", "aac", "opus", "aiff",
  ]);
  const DOCUMENT_EXTS = new Set([
    "docx", "doc", "pptx", "ppt", "xlsx", "xls", "csv", "rtf", "zip",
  ]);
  const FRONTMATTER_MEDIA_KEYS = new Set([
    "cover",
    "banner",
    "image",
    "thumbnail",
    "thumb",
    "localcoverimage",
    "avatar",
    "media",
    "poster",
    "hero",
  ]);

  const LARGE_FILE_THRESHOLD_BYTES = 5 * 1024 * 1024; // 5 MB

  function normalizePathSlashes(p = "") {
    return String(p || "")
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .replace(/\/{2,}/g, "/")
      .trim();
  }

  function pathBasename(p = "") {
    const clean = normalizePathSlashes(p);
    const idx = clean.lastIndexOf("/");
    return idx >= 0 ? clean.slice(idx + 1) : clean;
  }

  function pathDirname(p = "") {
    const clean = normalizePathSlashes(p);
    const idx = clean.lastIndexOf("/");
    return idx >= 0 ? clean.slice(0, idx) : "";
  }

  function pathExt(p = "") {
    const base = pathBasename(p);
    const dot = base.lastIndexOf(".");
    return dot > 0 ? base.slice(dot + 1).toLowerCase() : "";
  }

  function stripExt(p = "") {
    const clean = normalizePathSlashes(p);
    const slash = clean.lastIndexOf("/");
    const dot = clean.lastIndexOf(".");
    return dot > slash ? clean.slice(0, dot) : clean;
  }

  function classifyMediaAssetExtension(ext = "") {
    const e = String(ext || "").trim().toLowerCase().replace(/^\./, "");
    if (!e) return null;
    if (IMAGE_EXTS.has(e)) return "image";
    if (VIDEO_EXTS.has(e)) return "video";
    if (AUDIO_EXTS.has(e)) return "audio";
    if (e === "pdf") return "pdf";
    if (DOCUMENT_EXTS.has(e)) return "document";
    return null;
  }

  function formatMediaBytes(bytes = 0) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return "0 B";
    if (n < 1024) return `${Math.round(n)} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(n < 10 * 1024 ? 1 : 0)} KB`;
    if (n < 1024 * 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(n < 100 * 1024 * 1024 ? 1 : 0)} MB`;
    return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  function sanitizeMediaFilename(rawName = "", fallbackExt = "") {
    let raw = String(rawName || "").trim();
    const cleanFallbackExt = String(fallbackExt || "").trim().toLowerCase().replace(/^\./, "");
    if (!raw) return cleanFallbackExt ? `untitled.${cleanFallbackExt}` : "untitled";

    // Strip path segments if user accidentally typed slashes
    raw = raw.replace(/[\\/]+/g, "-");
    // Strip illegal filesystem characters
    raw = raw.replace(/[:*?"<>|#^\[\]]+/g, "").replace(/\s+/g, " ").trim();
    raw = raw.replace(/^\.+/, "").replace(/\.+$/, "");

    let base = raw;
    let ext = cleanFallbackExt;
    const lastDot = raw.lastIndexOf(".");
    if (lastDot > 0) {
      const maybeExt = raw.slice(lastDot + 1).toLowerCase();
      if (maybeExt && /^[a-z0-9]{1,8}$/.test(maybeExt)) {
        base = raw.slice(0, lastDot).trim();
        ext = maybeExt;
      }
    }
    if (!base) base = "untitled";
    if (base.length > 110) base = base.slice(0, 110).trim();
    // Avoid Windows reserved device names
    if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(base)) {
      base = `media-${base}`;
    }
    return ext ? `${base}.${ext}` : base;
  }

  function computeSmartMediaFolder(ext = "", rootFolder = "assets") {
    const root = normalizePathSlashes(rootFolder || "assets").replace(/\/+$/, "") || "assets";
    const e = String(ext || "").trim().toLowerCase().replace(/^\./, "");
    if (e === "gif") return `${root}/gifs`;
    const kind = classifyMediaAssetExtension(e);
    if (kind === "image") return `${root}/images`;
    if (kind === "video") return `${root}/video`;
    if (kind === "audio") return `${root}/audio`;
    if (kind === "pdf" || kind === "document") return `${root}/documents`;
    return `${root}/other`;
  }

  function buildMediaEmbedSnippet(mediaPath = "", opts = {}) {
    const cleanPath = normalizePathSlashes(mediaPath);
    if (!cleanPath) return "";
    const style = opts.style === "markdown" ? "markdown" : "wikilink";
    const embed = opts.embed !== false;
    const alt = String(opts.alt || "").replace(/[\|\[\]\r\n]+/g, " ").trim();
    const widthNum = Number(opts.width);
    const width = Number.isFinite(widthNum) && widthNum >= 40 && widthNum <= 4000 ? String(Math.round(widthNum)) : "";

    if (style === "markdown") {
      const encoded = cleanPath.replace(/\s/g, "%20");
      const label = alt && width ? `${alt}|${width}` : alt || (width ? width : pathBasename(cleanPath));
      return `${embed ? "!" : ""}[${label}](${encoded})`;
    }

    const suffixes = [];
    if (alt) suffixes.push(alt);
    if (width) suffixes.push(width);
    const suffixStr = suffixes.length > 0 ? `|${suffixes.join("|")}` : "";
    return `${embed ? "!" : ""}[[${cleanPath}${suffixStr}]]`;
  }

  function decodeMaybeUri(raw = "") {
    const s = String(raw || "").trim();
    if (!s) return "";
    try {
      return decodeURIComponent(s);
    } catch (_) {
      return s;
    }
  }

  function isExternalUrl(target = "") {
    return /^(?:https?:|data:|blob:|mailto:|obsidian:|app:)/i.test(String(target || "").trim());
  }

  function cleanLinkTarget(raw = "") {
    let t = String(raw || "").trim();
    if (!t) return "";
    if (t.startsWith("<") && t.endsWith(">")) t = t.slice(1, -1).trim();
    // Strip quotes
    if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
      t = t.slice(1, -1).trim();
    }
    // Strip optional wikilink brackets inside frontmatter
    const wikiM = /^!?\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/.exec(t);
    if (wikiM) t = wikiM[1].trim();
    // Strip anchor/subpath (#page=2, #^block)
    const hashIdx = t.indexOf("#");
    if (hashIdx >= 0) t = t.slice(0, hashIdx).trim();
    // Strip query string
    const qIdx = t.indexOf("?");
    if (qIdx >= 0) t = t.slice(0, qIdx).trim();
    t = decodeMaybeUri(t);
    return normalizePathSlashes(t.replace(/^\.\//, ""));
  }

  function parseWikiAliasParts(aliasStr = "") {
    const raw = String(aliasStr || "").trim();
    if (!raw) return { alt: "", width: "" };
    const parts = raw.split("|").map((p) => p.trim()).filter(Boolean);
    let alt = "";
    let width = "";
    for (const part of parts) {
      if (/^\d{2,4}(?:x\d{2,4})?$/i.test(part)) {
        width = part;
      } else if (!alt) {
        alt = part;
      }
    }
    return { alt, width };
  }

  function extractMediaRefsFromMarkdown(content = "") {
    const text = String(content || "");
    if (!text) return [];
    const refs = [];
    const lines = text.split(/\r?\n/);

    // 1. Frontmatter block
    let fmEndLine = -1;
    if (lines[0] && lines[0].trim() === "---") {
      for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === "---" || lines[i].trim() === "...") {
          fmEndLine = i;
          break;
        }
      }
    }
    if (fmEndLine > 0) {
      for (let i = 1; i < fmEndLine; i++) {
        const line = lines[i];
        const m = /^\s*([A-Za-z0-9_-]+)\s*:\s*(.+?)\s*$/.exec(line);
        if (!m) continue;
        const key = m[1];
        const keyLow = key.toLowerCase();
        if (!FRONTMATTER_MEDIA_KEYS.has(keyLow)) continue;
        const val = m[2].trim();
        if (!val || isExternalUrl(val)) continue;
        const target = cleanLinkTarget(val);
        const ext = pathExt(target);
        if (!target || !classifyMediaAssetExtension(ext)) continue;
        refs.push({
          raw: line,
          target,
          alt: "",
          width: "",
          isEmbed: false,
          isFrontmatter: true,
          frontmatterKey: key,
          lineIndex: i,
        });
      }
    }

    // 2. Body lines (skip fenced code blocks)
    let inFence = false;
    const startBody = fmEndLine > 0 ? fmEndLine + 1 : 0;
    const wikiRe = /(!?)\[\[([^\]]+)\]\]/g;
    const mdRe = /(!?)\[([^\]]*)\]\(([^)\r\n]+)\)/g;

    for (let i = startBody; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*(?:```|~~~)/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;

      wikiRe.lastIndex = 0;
      let wm;
      while ((wm = wikiRe.exec(line)) !== null) {
        const isEmbed = wm[1] === "!";
        const inner = wm[2];
        const pipeIdx = inner.indexOf("|");
        const rawTarget = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner;
        const rawAlias = pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : "";
        if (isExternalUrl(rawTarget)) continue;
        const target = cleanLinkTarget(rawTarget);
        const ext = pathExt(target);
        if (!target || !classifyMediaAssetExtension(ext)) continue;
        const { alt, width } = parseWikiAliasParts(rawAlias);
        refs.push({
          raw: wm[0],
          target,
          alt,
          width,
          isEmbed,
          isFrontmatter: false,
          frontmatterKey: "",
          lineIndex: i,
        });
      }

      mdRe.lastIndex = 0;
      let mm;
      while ((mm = mdRe.exec(line)) !== null) {
        const isEmbed = mm[1] === "!";
        const rawAlt = mm[2] || "";
        // Strip optional markdown title: (path "title")
        let rawUrl = mm[3].trim();
        const titleSplit = /^(\S+)\s+["'][^"']*["']$/.exec(rawUrl);
        if (titleSplit) rawUrl = titleSplit[1];
        if (isExternalUrl(rawUrl)) continue;
        const target = cleanLinkTarget(rawUrl);
        const ext = pathExt(target);
        if (!target || !classifyMediaAssetExtension(ext)) continue;
        const { alt, width } = parseWikiAliasParts(rawAlt);
        refs.push({
          raw: mm[0],
          target,
          alt,
          width,
          isEmbed,
          isFrontmatter: false,
          frontmatterKey: "",
          lineIndex: i,
        });
      }
    }

    return refs;
  }

  function mediaTargetMatchesPath(target = "", mediaPath = "") {
    const t = cleanLinkTarget(target).toLowerCase();
    const p = normalizePathSlashes(mediaPath).toLowerCase();
    if (!t || !p) return false;
    if (t === p) return true;
    const pBase = pathBasename(p);
    // Obsidian short wikilink `![[hero.png]]` matches `assets/images/hero.png`
    if (!t.includes("/") && t === pBase) return true;
    // Relative suffix match like `images/hero.png` matching `assets/images/hero.png`
    if (p.endsWith(`/${t}`)) return true;
    return false;
  }

  function rewriteMediaLinksInMarkdown(content = "", oldPath = "", newPath = "") {
    const text = String(content || "");
    const cleanOld = normalizePathSlashes(oldPath);
    const cleanNew = normalizePathSlashes(newPath);
    if (!text || !cleanOld || !cleanNew || cleanOld === cleanNew) {
      return { content: text, replacements: 0 };
    }

    let replacements = 0;
    const lines = text.split(/\r?\n/);
    const eol = text.includes("\r\n") ? "\r\n" : "\n";

    // 1. Frontmatter lines
    let fmEndLine = -1;
    if (lines[0] && lines[0].trim() === "---") {
      for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === "---" || lines[i].trim() === "...") {
          fmEndLine = i;
          break;
        }
      }
    }
    if (fmEndLine > 0) {
      for (let i = 1; i < fmEndLine; i++) {
        const m = /^(\s*)([A-Za-z0-9_-]+)(\s*:\s*)(.+?)(\s*)$/.exec(lines[i]);
        if (!m) continue;
        const keyLow = m[2].toLowerCase();
        if (!FRONTMATTER_MEDIA_KEYS.has(keyLow)) continue;
        const rawVal = m[4].trim();
        if (isExternalUrl(rawVal)) continue;
        if (!mediaTargetMatchesPath(rawVal, cleanOld)) continue;

        let nextVal = cleanNew;
        if (/^"\[\[.*\]\]"$/.test(rawVal)) {
          nextVal = `"[[${cleanNew}]]"`;
        } else if (/^'\[\[.*\]\]'$/.test(rawVal)) {
          nextVal = `'[[${cleanNew}]]'`;
        } else if (/^\[\[.*\]\]$/.test(rawVal)) {
          nextVal = `[[${cleanNew}]]`;
        } else if (rawVal.startsWith('"') && rawVal.endsWith('"')) {
          nextVal = `"${cleanNew}"`;
        } else if (rawVal.startsWith("'") && rawVal.endsWith("'")) {
          nextVal = `'${cleanNew}'`;
        }
        lines[i] = `${m[1]}${m[2]}${m[3]}${nextVal}${m[5]}`;
        replacements++;
      }
    }

    // 2. Body lines
    let inFence = false;
    const startBody = fmEndLine > 0 ? fmEndLine + 1 : 0;
    for (let i = startBody; i < lines.length; i++) {
      let line = lines[i];
      if (/^\s*(?:```|~~~)/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;

      // Wikilinks: ![[target#sub|alias]]
      line = line.replace(/(!?)\[\[([^\]]+)\]\]/g, (full, bang, inner) => {
        const pipeIdx = inner.indexOf("|");
        const targetPart = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner;
        const aliasPart = pipeIdx >= 0 ? inner.slice(pipeIdx) : "";
        const hashIdx = targetPart.indexOf("#");
        const pathOnly = hashIdx >= 0 ? targetPart.slice(0, hashIdx) : targetPart;
        const hashSuffix = hashIdx >= 0 ? targetPart.slice(hashIdx) : "";
        if (!mediaTargetMatchesPath(pathOnly, cleanOld)) return full;
        replacements++;
        return `${bang}[[${cleanNew}${hashSuffix}${aliasPart}]]`;
      });

      // Markdown links: ![alt](target)
      line = line.replace(/(!?)\[([^\]]*)\]\(([^)\r\n]+)\)/g, (full, bang, altText, rawUrl) => {
        const trimmed = rawUrl.trim();
        let urlPart = trimmed;
        let titleSuffix = "";
        const titleM = /^(\S+)(\s+["'][^"']*["'])$/.exec(trimmed);
        if (titleM) {
          urlPart = titleM[1];
          titleSuffix = titleM[2];
        }
        if (isExternalUrl(urlPart)) return full;
        const hadAngles = urlPart.startsWith("<") && urlPart.endsWith(">");
        const hashIdx = urlPart.indexOf("#");
        const basePart = hashIdx >= 0 ? urlPart.slice(0, hashIdx) : urlPart;
        const hashSuffix = hashIdx >= 0 ? urlPart.slice(hashIdx) : "";
        if (!mediaTargetMatchesPath(basePart, cleanOld)) return full;
        replacements++;
        const nextUrl = hadAngles ? `<${cleanNew}${hashSuffix}>` : `${cleanNew.replace(/\s/g, "%20")}${hashSuffix}`;
        return `${bang}[${altText}](${nextUrl}${titleSuffix})`;
      });

      lines[i] = line;
    }

    return { content: lines.join(eol), replacements };
  }

  function updateMediaEmbedAliasInMarkdown(content = "", mediaPath = "", opts = {}) {
    const text = String(content || "");
    const cleanPath = normalizePathSlashes(mediaPath);
    if (!text || !cleanPath) return { content: text, replacements: 0 };

    const nextAlt = String(opts.alt ?? "").replace(/[\|\[\]\r\n]+/g, " ").trim();
    const widthNum = Number(opts.width);
    const nextWidth =
      opts.width === "" || opts.width === null
        ? ""
        : Number.isFinite(widthNum) && widthNum >= 40 && widthNum <= 4000
        ? String(Math.round(widthNum))
        : "";
    const hasAltOpt = opts.alt !== undefined;
    const hasWidthOpt = opts.width !== undefined;

    let replacements = 0;
    const lines = text.split(/\r?\n/);
    const eol = text.includes("\r\n") ? "\r\n" : "\n";
    let inFence = false;

    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      if (/^\s*(?:```|~~~)/.test(line)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;

      line = line.replace(/!\[\[([^\]]+)\]\]/g, (full, inner) => {
        const pipeIdx = inner.indexOf("|");
        const targetPart = pipeIdx >= 0 ? inner.slice(0, pipeIdx) : inner;
        const existingAlias = pipeIdx >= 0 ? inner.slice(pipeIdx + 1) : "";
        if (!mediaTargetMatchesPath(targetPart, cleanPath)) return full;
        const parsed = parseWikiAliasParts(existingAlias);
        const finalAlt = hasAltOpt ? nextAlt : parsed.alt;
        const finalWidth = hasWidthOpt ? nextWidth : parsed.width;
        const parts = [];
        if (finalAlt) parts.push(finalAlt);
        if (finalWidth) parts.push(finalWidth);
        const updated = parts.length > 0 ? `![[${targetPart}|${parts.join("|")}]]` : `![[${targetPart}]]`;
        if (updated !== full) replacements++;
        return updated;
      });

      line = line.replace(/!\[([^\]]*)\]\(([^)\r\n]+)\)/g, (full, existingAlt, rawUrl) => {
        if (isExternalUrl(rawUrl)) return full;
        if (!mediaTargetMatchesPath(rawUrl, cleanPath)) return full;
        const parsed = parseWikiAliasParts(existingAlt);
        const finalAlt = hasAltOpt ? nextAlt : parsed.alt;
        const finalWidth = hasWidthOpt ? nextWidth : parsed.width;
        const parts = [];
        if (finalAlt) parts.push(finalAlt);
        if (finalWidth) parts.push(finalWidth);
        const updated = `![${parts.join("|")}](${rawUrl})`;
        if (updated !== full) replacements++;
        return updated;
      });

      lines[i] = line;
    }

    return { content: lines.join(eol), replacements };
  }

  function unlinkMediaFromMarkdown(content = "", mediaPath = "") {
    const text = String(content || "");
    const cleanPath = normalizePathSlashes(mediaPath);
    if (!text || !cleanPath) return { content: text, removals: 0 };

    let removals = 0;
    const lines = text.split(/\r?\n/);
    const eol = text.includes("\r\n") ? "\r\n" : "\n";

    let fmEndLine = -1;
    if (lines[0] && lines[0].trim() === "---") {
      for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === "---" || lines[i].trim() === "...") {
          fmEndLine = i;
          break;
        }
      }
    }

    const outLines = [];
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];

      if (fmEndLine > 0 && i > 0 && i < fmEndLine) {
        const m = /^(\s*)([A-Za-z0-9_-]+)(\s*:\s*)(.+?)(\s*)$/.exec(line);
        if (m && FRONTMATTER_MEDIA_KEYS.has(m[2].toLowerCase()) && mediaTargetMatchesPath(m[4], cleanPath)) {
          removals++;
          outLines.push(`${m[1]}${m[2]}: ""`);
          continue;
        }
        outLines.push(line);
        continue;
      }

      if (/^\s*(?:```|~~~)/.test(line)) {
        inFence = !inFence;
        outLines.push(line);
        continue;
      }
      if (inFence) {
        outLines.push(line);
        continue;
      }

      let lineRemoved = 0;
      const before = line;
      line = line.replace(/(!?)\[\[([^\]]+)\]\]/g, (full, _bang, inner) => {
        const targetPart = inner.split("|")[0];
        if (!mediaTargetMatchesPath(targetPart, cleanPath)) return full;
        lineRemoved++;
        return "";
      });
      line = line.replace(/(!?)\[([^\]]*)\]\(([^)\r\n]+)\)/g, (full, _bang, _alt, rawUrl) => {
        if (isExternalUrl(rawUrl)) return full;
        if (!mediaTargetMatchesPath(rawUrl, cleanPath)) return full;
        lineRemoved++;
        return "";
      });

      if (lineRemoved > 0) {
        removals += lineRemoved;
        // If removing the embed left the line completely blank (and it wasn't blank before), drop the empty line
        if (before.trim() !== "" && line.trim() === "") {
          continue;
        }
        outLines.push(line.replace(/\s{2,}/g, " ").trimEnd());
      } else {
        outLines.push(line);
      }
    }

    return { content: outLines.join(eol), removals };
  }

  function renameMediaInCanvasJson(jsonText = "", oldPath = "", newPath = "") {
    const raw = String(jsonText || "");
    const cleanOld = normalizePathSlashes(oldPath);
    const cleanNew = normalizePathSlashes(newPath);
    if (!raw || !cleanOld || !cleanNew || cleanOld === cleanNew) {
      return { jsonText: raw, changed: false, replacements: 0 };
    }
    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (_) {
      return { jsonText: raw, changed: false, replacements: 0 };
    }
    if (!parsed || !Array.isArray(parsed.nodes)) {
      return { jsonText: raw, changed: false, replacements: 0 };
    }
    let replacements = 0;
    for (const node of parsed.nodes) {
      if (!node || typeof node !== "object") continue;
      if (typeof node.file === "string" && mediaTargetMatchesPath(node.file, cleanOld)) {
        node.file = cleanNew;
        replacements++;
      } else if (typeof node.text === "string" && node.text.includes(pathBasename(cleanOld))) {
        const res = rewriteMediaLinksInMarkdown(node.text, cleanOld, cleanNew);
        if (res.replacements > 0) {
          node.text = res.content;
          replacements += res.replacements;
        }
      }
    }
    if (replacements === 0) return { jsonText: raw, changed: false, replacements: 0 };
    return { jsonText: JSON.stringify(parsed, null, 2), changed: true, replacements };
  }

  function migrateMediaSettingsOnRename(settings = null, oldPath = "", newPath = "") {
    if (!settings || typeof settings !== "object") return false;
    const cleanOld = normalizePathSlashes(oldPath);
    const cleanNew = normalizePathSlashes(newPath);
    if (!cleanOld || !cleanNew || cleanOld === cleanNew) return false;
    let changed = false;

    if (settings.mediaMeta && typeof settings.mediaMeta === "object" && settings.mediaMeta[cleanOld]) {
      settings.mediaMeta[cleanNew] = Object.assign({}, settings.mediaMeta[cleanOld], {
        updatedAt: new Date().toISOString(),
      });
      delete settings.mediaMeta[cleanOld];
      changed = true;
    }

    if (settings.galleryMeta && typeof settings.galleryMeta === "object" && settings.galleryMeta[cleanOld]) {
      settings.galleryMeta[cleanNew] = Object.assign({}, settings.galleryMeta[cleanOld]);
      delete settings.galleryMeta[cleanOld];
      changed = true;
    }

    if (Array.isArray(settings.galleryFavorites)) {
      const idx = settings.galleryFavorites.indexOf(cleanOld);
      if (idx >= 0) {
        settings.galleryFavorites[idx] = cleanNew;
        changed = true;
      }
    }

    if (settings.galleryBoards && typeof settings.galleryBoards === "object") {
      for (const boardKey of Object.keys(settings.galleryBoards)) {
        const arr = settings.galleryBoards[boardKey];
        if (Array.isArray(arr)) {
          const idx = arr.indexOf(cleanOld);
          if (idx >= 0) {
            arr[idx] = cleanNew;
            changed = true;
          }
        }
      }
    }

    return changed;
  }

  function buildMediaFolderTree(items = []) {
    const map = new Map();
    for (const item of items || []) {
      const folder = pathDirname(item.path || "") || "(Vault Root)";
      let entry = map.get(folder);
      if (!entry) {
        const parts = folder.split("/");
        entry = {
          folder,
          label: folder === "(Vault Root)" ? "Vault Root" : parts[parts.length - 1],
          depth: folder === "(Vault Root)" ? 0 : Math.max(0, parts.length - 1),
          count: 0,
          totalBytes: 0,
          unusedCount: 0,
        };
        map.set(folder, entry);
      }
      entry.count++;
      entry.totalBytes += Number(item.size) || 0;
      if ((Number(item.usageCount) || 0) === 0) entry.unusedCount++;
    }
    return Array.from(map.values()).sort((a, b) => {
      if (a.folder === "(Vault Root)") return 1;
      if (b.folder === "(Vault Root)") return -1;
      return a.folder.localeCompare(b.folder);
    });
  }

  function detectMediaDuplicates(items = []) {
    const byKey = new Map();
    for (const item of items || []) {
      const base = pathBasename(item.path || "").toLowerCase();
      const size = Number(item.size) || 0;
      if (!base) continue;
      // Group by normalized basename (stripping trailing " 1", " copy", "-1" suffix) + exact size
      const stem = stripExt(base).replace(/(?:[\s_-]+(?:copy|\d+))$/i, "").trim();
      const ext = pathExt(base);
      const exactKey = `${base}|${size}`;
      const fuzzyKey = size > 0 ? `${stem}.${ext}|${size}` : exactKey;
      if (!byKey.has(fuzzyKey)) byKey.set(fuzzyKey, []);
      byKey.get(fuzzyKey).push(item.path);
    }
    const duplicatePaths = new Set();
    const clusters = [];
    for (const [key, paths] of byKey.entries()) {
      if (paths.length > 1) {
        clusters.push({ key, paths: paths.slice() });
        for (const p of paths) duplicatePaths.add(p);
      }
    }
    return { duplicatePaths, clusters };
  }

  function computeMediaStorageStats(items = []) {
    const list = Array.isArray(items) ? items : [];
    const byKind = { image: 0, video: 0, audio: 0, pdf: 0, document: 0 };
    let totalBytes = 0;
    let linkedCount = 0;
    let unusedCount = 0;
    let unusedBytes = 0;
    let largeCount = 0;

    for (const item of list) {
      const sz = Number(item.size) || 0;
      totalBytes += sz;
      if (item.kind && byKind[item.kind] !== undefined) byKind[item.kind]++;
      if ((Number(item.usageCount) || 0) > 0) {
        linkedCount++;
      } else {
        unusedCount++;
        unusedBytes += sz;
      }
      if (sz >= LARGE_FILE_THRESHOLD_BYTES) largeCount++;
    }
    const { duplicatePaths, clusters } = detectMediaDuplicates(list);
    return {
      totalCount: list.length,
      totalBytes,
      linkedCount,
      unusedCount,
      unusedBytes,
      largeCount,
      duplicateCount: duplicatePaths.size,
      duplicateClusters: clusters.length,
      byKind,
    };
  }

  function filterAndSortMediaItems(items = [], opts = {}) {
    const list = Array.isArray(items) ? items : [];
    const scope = String(opts.scope || "all");
    const kind = String(opts.kind || "all");
    const folder = String(opts.folder || "all");
    const tag = String(opts.tag || "").trim().toLowerCase().replace(/^#/, "");
    const query = String(opts.query || "").trim().toLowerCase();
    const sort = String(opts.sort || "recent");
    const duplicatePaths = opts.duplicatePaths instanceof Set ? opts.duplicatePaths : null;

    const filtered = list.filter((item) => {
      if (kind !== "all" && item.kind !== kind) return false;
      if (scope === "linked" && (Number(item.usageCount) || 0) === 0) return false;
      if (scope === "unused" && (Number(item.usageCount) || 0) > 0) return false;
      if (scope === "large" && (Number(item.size) || 0) < LARGE_FILE_THRESHOLD_BYTES) return false;
      if (scope === "duplicates" && (!duplicatePaths || !duplicatePaths.has(item.path))) return false;

      if (folder !== "all") {
        const dir = pathDirname(item.path || "") || "(Vault Root)";
        if (opts.recursiveFolder) {
          if (dir !== folder && !dir.startsWith(`${folder}/`)) return false;
        } else if (dir !== folder) {
          return false;
        }
      }

      if (tag) {
        const itemTags = Array.isArray(item.tags) ? item.tags.map((t) => String(t).toLowerCase().replace(/^#/, "")) : [];
        if (!itemTags.includes(tag)) return false;
      }

      if (query) {
        const hay = [
          item.name || "",
          item.path || "",
          item.folder || "",
          item.ext || "",
          item.alt || "",
          ...(Array.isArray(item.tags) ? item.tags : []),
          ...(Array.isArray(item.usedBy) ? item.usedBy.map((u) => `${u.title || ""} ${u.path || ""}`) : []),
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      if (sort === "largest") return (b.size || 0) - (a.size || 0) || (b.mtime || 0) - (a.mtime || 0);
      if (sort === "smallest") return (a.size || 0) - (b.size || 0) || (b.mtime || 0) - (a.mtime || 0);
      if (sort === "name") return String(a.name || "").localeCompare(String(b.name || ""));
      if (sort === "most-used") return (b.usageCount || 0) - (a.usageCount || 0) || (b.mtime || 0) - (a.mtime || 0);
      if (sort === "unused-first") return (a.usageCount || 0) - (b.usageCount || 0) || (b.size || 0) - (a.size || 0);
      return (b.mtime || 0) - (a.mtime || 0);
    });

    return filtered;
  }

  Object.assign(CORE, {
    MEDIA_LARGE_THRESHOLD_BYTES: LARGE_FILE_THRESHOLD_BYTES,
    classifyMediaAssetExtension,
    formatMediaBytes,
    sanitizeMediaFilename,
    computeSmartMediaFolder,
    buildMediaEmbedSnippet,
    extractMediaRefsFromMarkdown,
    mediaTargetMatchesPath,
    rewriteMediaLinksInMarkdown,
    updateMediaEmbedAliasInMarkdown,
    unlinkMediaFromMarkdown,
    renameMediaInCanvasJson,
    migrateMediaSettingsOnRename,
    buildMediaFolderTree,
    detectMediaDuplicates,
    computeMediaStorageStats,
    filterAndSortMediaItems,
  });
})();
