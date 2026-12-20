/* ==========================================================================
   NATIVE BOOKSHELF PURE CORE (Kavita × Grimmory — Wave 11)
   Extends CORE (auto-globbed right after 03b-mobile-core.js via build.mjs).
   Zero DOM / Node dependencies; 100% mobile-safe & unit-testable.
   ========================================================================== */

const AT_BOOK_STATUS_ALIASES = {
  unread: "unread",
  toread: "unread",
  "to-read": "unread",
  to_read: "unread",
  "to read": "unread",
  want: "unread",
  "want-to-read": "unread",
  want_to_read: "unread",
  tbr: "unread",
  queued: "unread",
  new: "unread",
  reading: "reading",
  "in-progress": "reading",
  in_progress: "reading",
  inprogress: "reading",
  current: "reading",
  "currently-reading": "reading",
  currently_reading: "reading",
  active: "reading",
  "on-deck": "reading",
  on_deck: "reading",
  finished: "finished",
  completed: "finished",
  complete: "finished",
  done: "finished",
  read: "finished",
  paused: "paused",
  "on-hold": "paused",
  on_hold: "paused",
  hold: "paused",
  stalled: "paused",
  dropped: "dropped",
  abandoned: "dropped",
  dnf: "dropped",
  quit: "dropped",
  "did-not-finish": "dropped",
};

const AT_BOOK_LOCK_FIELD_ALIASES = {
  cover: "cover_path",
  coverpath: "cover_path",
  cover_path: "cover_path",
  seriesindex: "seriesIndex",
  series_index: "seriesIndex",
  booknumber: "seriesIndex",
  title: "title",
  author: "author",
  series: "series",
  category: "category",
  tags: "tags",
  subjects: "subjects",
  description: "description",
  publisher: "publisher",
  isbn: "isbn",
  status: "status",
  rating: "rating",
  shelves: "shelves",
  color: "color",
};

const AT_BOOK_COLOR_PALETTE = [
  ["", "Auto (Shelf)"],
  ["#d9844e", "Copper"],
  ["#d4a853", "Amber"],
  ["#52b788", "Sage"],
  ["#6c9bd2", "Cobalt"],
  ["#a78bfa", "Violet"],
  ["#e07a6a", "Rose"],
];

function _atSanitizeBookColor(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^#[0-9a-f]{3}$/i.test(s)) {
    return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`.toLowerCase();
  }
  return /^#[0-9a-f]{6}$/i.test(s) ? s.toLowerCase() : "";
}

function _atNormalizeLockFieldName(field) {
  const raw = String(field || "").trim();
  if (!raw) return "";
  const compact = raw.toLowerCase().replace(/[\s-]+/g, "");
  return AT_BOOK_LOCK_FIELD_ALIASES[raw.toLowerCase()] || AT_BOOK_LOCK_FIELD_ALIASES[compact] || raw;
}

function _atNormalizeBookTags(rawTags) {
  const list = Array.isArray(rawTags)
    ? rawTags
    : typeof rawTags === "string"
    ? rawTags.split(/[,;]+/)
    : [];
  const out = [];
  const seen = new Set();
  for (const entry of list) {
    const clean = String(entry || "")
      .replace(/^#+/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
  }
  return out;
}

function _atNormalizeVaultPath(p) {
  return String(p || "")
    .replace(/\\/g, "/")
    .replace(/^\/+/, "")
    .replace(/\/+/g, "/")
    .trim();
}

function _atCleanSeriesIndex(val) {
  if (val === null || val === undefined || val === "") return null;
  const num = Number(String(val).replace(/^#/, "").trim());
  if (!Number.isFinite(num) || num < 0) return null;
  return Math.round(num * 100) / 100;
}

function _atDecodeBasicXml(str) {
  return String(str || "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

const _AT_BOOK_MATCH_STOPWORDS = new Set([
  "a", "an", "and", "are", "as", "at", "be", "book", "by", "edition", "for",
  "from", "in", "into", "is", "it", "note", "notes", "of", "on", "or", "pdf",
  "epub", "the", "this", "that", "to", "vol", "volume", "with",
]);

function _atNormalizeBookCompare(raw = "") {
  let s = String(raw || "").trim();
  try {
    s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  } catch (_) {}
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function _atBookSimilarityTokens(raw = "") {
  let s = String(raw || "").trim();
  try {
    s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  } catch (_) {}
  const all = s
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((w) => w.length >= 2);
  const filtered = all.filter((w) => !_AT_BOOK_MATCH_STOPWORDS.has(w));
  return Array.from(new Set(filtered.length > 0 ? filtered : all));
}

function _atCleanIsbn(raw = "") {
  const digits = String(raw || "").replace(/[^0-9xX]/g, "").toUpperCase();
  return digits.length === 13 || digits.length === 10 ? digits : "";
}

function _atIsValidIsbn13(digits = "") {
  const s = String(digits || "").trim();
  if (!/^97[89]\d{10}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    sum += Number(s[i]) * (i % 2 === 0 ? 1 : 3);
  }
  const check = (10 - (sum % 10)) % 10;
  return check === Number(s[12]);
}

function _atPrimaryBookTitleKey(title = "") {
  const main = String(title || "").split(/\s*[:|]\s*/)[0] || "";
  return _atNormalizeBookCompare(main);
}

const _AT_BOOK_FILE_EXT_RE = /\.(epub|pdf|txt|html?|fb2|cbz|md)$/i;
const _AT_MD_BOOK_SUBDIR_RE = /(?:^|\/)(?:md|markdown|ebooks|imports|epubs)\//i;

function _atNormalizeBookFormatBadge(raw = "") {
  const clean = String(raw || "").trim().replace(/^\./, "").toUpperCase();
  if (!clean) return "";
  if (clean === "HTM") return "HTML";
  return clean;
}

function _atDetectBookFormat(pathOrFormat = "") {
  const raw = String(pathOrFormat || "").trim();
  if (!raw) {
    return {
      ext: "",
      format: "",
      badge: "BOOK",
      label: "Book",
      supported: false,
      proprietary: false,
      openIn: "unsupported",
      convertible: false,
      message: "",
    };
  }
  const hasDot = /\.[a-z0-9]+(?:[?#]|$)/i.test(raw);
  const probe = hasDot ? raw : `book.${raw.toLowerCase()}`;
  if (typeof EPUB_CORE !== "undefined" && typeof EPUB_CORE.detectBookFormat === "function") {
    return EPUB_CORE.detectBookFormat(probe);
  }
  const m = probe.split(/[\\/]/).pop().match(/\.([a-z0-9]+)$/i);
  const ext = m ? m[1].toLowerCase() : "";
  const canonical = ext === "htm" ? "html" : ext;
  const supported = ["epub", "pdf", "txt", "html", "htm", "fb2", "cbz", "md"].includes(ext);
  const proprietary = ["mobi", "azw3", "kf8", "azw", "kfx"].includes(ext);
  return {
    ext,
    format: supported || proprietary ? canonical : "",
    badge: supported || proprietary ? canonical.toUpperCase() : "BOOK",
    label: canonical ? canonical.toUpperCase() : "Book",
    supported,
    proprietary,
    openIn: !supported ? "unsupported" : canonical === "pdf" ? "obsidian-pdf" : "atelier-reader",
    convertible: ["epub", "txt", "html", "fb2", "md"].includes(canonical),
    message: proprietary ? `.${ext} is a proprietary Kindle format. Convert to .epub first.` : "",
  };
}

function _atIsDiscoverableMarkdownBook(fPath, rawFile = null, opts = {}) {
  const lower = String(fPath || "").toLowerCase();
  if (!lower.endsWith(".md")) return false;
  if (opts && opts.includeMarkdownBooks === true) return true;
  if (rawFile && typeof rawFile === "object") {
    if (rawFile.isBookText === true) return true;
    const fmType = String(rawFile.frontmatter?.type || rawFile.fm?.type || "").toLowerCase();
    if (fmType === "book-text") return true;
  }
  if (/(?:^|\/)converted\//i.test(lower)) return false;
  if (/(?:^|\/)my bookshelf\.md$/i.test(lower)) return false;
  return _AT_MD_BOOK_SUBDIR_RE.test(lower);
}

const _AT_SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function _atIsDateOnlyLastRead(entry) {
  if (typeof entry === "string") return /^\d{4}-\d{2}-\d{2}$/.test(entry.trim());
  if (entry && typeof entry === "object") {
    const explicitMs = Number(entry.last_opened_ms ?? entry.lastOpenedMs ?? 0);
    if (Number.isFinite(explicitMs) && explicitMs > 0) return false;
    const raw = entry.last_opened ?? entry.lastOpened ?? "";
    return typeof raw === "string" && /^\d{4}-\d{2}-\d{2}$/.test(raw.trim());
  }
  return false;
}

Object.assign(CORE, {
  parseBookLastOpenedMs(entry) {
    if (entry === null || entry === undefined || entry === "") return 0;
    if (typeof entry === "number") {
      if (!Number.isFinite(entry) || entry <= 0) return 0;
      return entry < 1e11 ? Math.round(entry * 1000) : Math.round(entry);
    }

    let raw = entry;
    if (typeof entry === "object") {
      const explicitMs = Number(entry.last_opened_ms ?? entry.lastOpenedMs ?? 0);
      if (Number.isFinite(explicitMs) && explicitMs > 0) {
        return explicitMs < 1e11 ? Math.round(explicitMs * 1000) : Math.round(explicitMs);
      }
      raw = entry.last_opened ?? entry.lastOpened ?? "";
    }

    if (typeof raw === "number") {
      if (!Number.isFinite(raw) || raw <= 0) return 0;
      return raw < 1e11 ? Math.round(raw * 1000) : Math.round(raw);
    }

    const str = String(raw || "").trim();
    if (!str) return 0;
    if (/^\d{10,13}$/.test(str)) {
      const n = Number(str);
      return Number.isFinite(n) && n > 0 ? (str.length === 10 ? n * 1000 : n) : 0;
    }

    const m = str.match(
      /^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?(Z|[+-]\d{2}:?\d{2})?$/i
    );
    if (m) {
      const year = Number(m[1]);
      const month = Number(m[2]);
      const day = Number(m[3]);
      const hour = m[4] !== undefined ? Number(m[4]) : 0;
      const minute = m[5] !== undefined ? Number(m[5]) : 0;
      const second = m[6] !== undefined ? Number(m[6]) : 0;
      const millis = m[7] !== undefined ? Number(m[7].padEnd(3, "0")) : 0;
      const tz = m[8] || "";
      if (tz) {
        const iso = `${m[1]}-${m[2]}-${m[3]}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:${String(second).padStart(2, "0")}.${String(millis).padStart(3, "0")}${tz}`;
        const parsed = Date.parse(iso);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
      }
      const localMs = new Date(year, month - 1, day, hour, minute, second, millis).getTime();
      return Number.isFinite(localMs) && localMs > 0 ? localMs : 0;
    }

    const fallback = Date.parse(str);
    return Number.isFinite(fallback) && fallback > 0 ? fallback : 0;
  },

  formatLastReadLabel(input, opts = {}) {
    const ms = CORE.parseBookLastOpenedMs(input);
    if (!ms) return String(opts?.emptyLabel || "");
    const nowMs =
      opts && Number.isFinite(Number(opts.nowMs)) && Number(opts.nowMs) > 0
        ? Number(opts.nowMs)
        : Date.now();
    const diffMs = nowMs - ms;
    const tsDate = new Date(ms);
    const nowDate = new Date(nowMs);
    if (!Number.isFinite(tsDate.getTime()) || !Number.isFinite(nowDate.getTime())) {
      return String(opts?.emptyLabel || "");
    }

    const tsDayStart = new Date(tsDate.getFullYear(), tsDate.getMonth(), tsDate.getDate()).getTime();
    const nowDayStart = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
    const dayDiff = Math.round((nowDayStart - tsDayStart) / 86400000);
    const shortDate =
      tsDate.getFullYear() === nowDate.getFullYear()
        ? `${_AT_SHORT_MONTHS[tsDate.getMonth()]} ${tsDate.getDate()}`
        : `${_AT_SHORT_MONTHS[tsDate.getMonth()]} ${tsDate.getDate()}, ${tsDate.getFullYear()}`;

    let label = "";
    if (_atIsDateOnlyLastRead(input)) {
      if (dayDiff === 0) label = "Today";
      else if (dayDiff === 1) label = "Yesterday";
      else if (dayDiff >= 2 && dayDiff <= 6) label = `${dayDiff}d ago`;
      else label = shortDate;
    } else if (diffMs >= -120000 && diffMs < 60000) {
      label = "Just now";
    } else if (diffMs >= 60000 && diffMs < 3600000) {
      label = `${Math.floor(diffMs / 60000)}m ago`;
    } else if (diffMs >= 3600000 && (diffMs < 6 * 3600000 || dayDiff === 0)) {
      label = `${Math.floor(diffMs / 3600000)}h ago`;
    } else if (dayDiff === 1) {
      label = "Yesterday";
    } else if (dayDiff >= 2 && dayDiff <= 6) {
      label = `${dayDiff}d ago`;
    } else {
      label = shortDate;
    }

    if (opts && opts.withPrefix) {
      const pref = typeof opts.prefix === "string" ? opts.prefix : "Last read ";
      const body = label === "Just now" || label === "Yesterday" || label === "Today" ? label.toLowerCase() : label;
      return `${pref}${body}`;
    }
    if (opts && typeof opts.prefix === "string" && opts.prefix) {
      return `${opts.prefix}${label}`;
    }
    return label;
  },

  formatLastReadTooltip(input, opts = {}) {
    const ms = CORE.parseBookLastOpenedMs(input);
    if (!ms) return String(opts?.emptyLabel || "");
    const d = new Date(ms);
    if (!Number.isFinite(d.getTime())) return String(opts?.emptyLabel || "");
    const datePart = `${_AT_SHORT_MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
    if (_atIsDateOnlyLastRead(input)) return datePart;
    const h = d.getHours();
    const m = String(d.getMinutes()).padStart(2, "0");
    const is24h = String(opts?.timeFormat || "12h").toLowerCase() === "24h";
    const timePart = is24h
      ? `${String(h).padStart(2, "0")}:${m}`
      : `${h % 12 || 12}:${m} ${h >= 12 ? "PM" : "AM"}`;
    return `${datePart} · ${timePart}`;
  },

  sortContinueReadingBooks(books = []) {
    const list = (Array.isArray(books) ? books : []).filter((b) => b && typeof b === "object").slice();
    return list.sort((a, b) => {
      const ta = CORE.parseBookLastOpenedMs(a);
      const tb = CORE.parseBookLastOpenedMs(b);
      if (tb !== ta) return tb - ta;
      const pa = Math.max(0, Math.min(100, Number(a.progress) || 0));
      const pb = Math.max(0, Math.min(100, Number(b.progress) || 0));
      if (pb !== pa) return pb - pa;
      return String(a.title || "").localeCompare(String(b.title || ""));
    });
  },

  normalizeBookStatus(status) {
    const key = String(status || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
    if (!key) return "unread";
    return AT_BOOK_STATUS_ALIASES[key] || "unread";
  },

  getBookFormatInfo(pathOrFormat = "") {
    return _atDetectBookFormat(pathOrFormat);
  },

  getBookFormatBadge(pathOrFormat = "") {
    const info = _atDetectBookFormat(pathOrFormat);
    return info.badge || _atNormalizeBookFormatBadge(pathOrFormat) || "BOOK";
  },

  isSupportedBookFilePath(pathOrName = "") {
    return _atDetectBookFormat(pathOrName).supported;
  },

  slugifyBookKey(raw = "") {
    let s = String(raw || "").trim();
    try {
      s = s.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
    } catch (_) {}
    s = s
      .toLowerCase()
      .replace(_AT_BOOK_FILE_EXT_RE, "")
      .replace(/['’]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/-{2,}/g, "-")
      .replace(/^-+|-+$/g, "");
    return s.slice(0, 64) || "untitled-book";
  },

  parseBookFilenameMeta(filename = "") {
    const rawName = String(filename || "")
      .split(/[\\/]/)
      .pop()
      .replace(_AT_BOOK_FILE_EXT_RE, "")
      .trim();
    if (!rawName) return { title: "Untitled Book", author: "", series: "", seriesIndex: null };

    // Remove trailing short hex/base36 hash suffixes like "-b9db6f" from Atelier slugs
    const withoutHash = rawName.replace(/-[0-9a-f]{6}$/i, "");
    const spaced = /[_]/.test(withoutHash) || (!/\s/.test(withoutHash) && /-/.test(withoutHash))
      ? withoutHash.replace(/[_]+/g, " ").replace(/-/g, " ")
      : withoutHash;

    let working = spaced.replace(/\s+/g, " ").trim();
    let series = "";
    let seriesIndex = null;

    // Detect "(Series Name #2)" or "[Series Name, Book 2]"
    const seriesRe = /\s*[\(\[]([^)\]]+?)(?:\s*(?:#|book\s+|vol\.?\s+|part\s+|,\s*#?)\s*(\d+(?:\.\d+)?))[\)\]]/i;
    const sm = working.match(seriesRe);
    if (sm) {
      series = String(sm[1] || "").replace(/[,\-–—]+$/, "").trim();
      seriesIndex = _atCleanSeriesIndex(sm[2]);
      working = working.replace(seriesRe, " ").replace(/\s+/g, " ").trim();
    }

    let title = working;
    let author = "";
    // Split "Title - Author" or "Title — Author" (only when clear separator with spaces)
    const dashParts = working.split(/\s+[—–-]\s+/);
    if (dashParts.length >= 2) {
      const candidateAuthor = dashParts[dashParts.length - 1].trim();
      const candidateTitle = dashParts.slice(0, -1).join(" — ").trim();
      if (candidateTitle && candidateAuthor && candidateAuthor.length <= 64 && !/^\d+$/.test(candidateAuthor)) {
        title = candidateTitle;
        author = candidateAuthor;
      }
    }

    // Capitalize slug-derived all-lowercase titles nicely
    if (title && title === title.toLowerCase() && /[a-z]/.test(title)) {
      const smallWords = new Set(["a", "an", "and", "as", "at", "by", "for", "in", "of", "on", "or", "the", "to", "with"]);
      title = title
        .split(" ")
        .map((w, idx) => (idx > 0 && smallWords.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
        .join(" ");
    }

    return {
      title: title || "Untitled Book",
      author,
      series,
      seriesIndex,
    };
  },

  parseOpfExtendedMeta(opfXml = "") {
    const xml = String(opfXml || "");
    if (!xml.trim()) {
      return {
        title: "",
        author: "",
        description: "",
        subjects: [],
        tags: [],
        publisher: "",
        isbn: "",
        series: "",
        seriesIndex: null,
        language: "",
      };
    }

    const firstTag = (name) => {
      const m = xml.match(new RegExp(`<(?:[a-z0-9_-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?${name}>`, "i"));
      return m ? _atDecodeBasicXml(m[1].replace(/<[^>]+>/g, " ")) : "";
    };

    const allTag = (name) => {
      const re = new RegExp(`<(?:[a-z0-9_-]+:)?${name}\\b([^>]*)>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?${name}>`, "gi");
      const out = [];
      let m;
      while ((m = re.exec(xml)) !== null) {
        out.push({ attrs: m[1] || "", text: _atDecodeBasicXml(m[2].replace(/<[^>]+>/g, " ")) });
      }
      return out;
    };

    const parseAttrMap = (str) => {
      const map = {};
      const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
      let m;
      while ((m = re.exec(String(str || ""))) !== null) {
        map[m[1].toLowerCase()] = _atDecodeBasicXml(m[2] !== undefined ? m[2] : m[3]);
      }
      return map;
    };

    const title = firstTag("title");
    const author = firstTag("creator");
    const language = firstTag("language");
    const publisher = firstTag("publisher");
    const description = firstTag("description").slice(0, 1200);

    const rawSubjects = allTag("subject")
      .map((s) => s.text)
      .filter(Boolean);
    const subjects = _atNormalizeBookTags(rawSubjects).slice(0, 12);

    // Extract ISBN from dc:identifier (explicit ISBN scheme or 10/13-digit pattern)
    let isbn = "";
    for (const idItem of allTag("identifier")) {
      const attrs = parseAttrMap(idItem.attrs);
      const val = idItem.text.replace(/^urn:isbn:/i, "").trim();
      const digits = val.replace(/[^0-9xX]/g, "");
      const isIsbnScheme =
        /isbn/i.test(attrs["opf:scheme"] || "") ||
        /isbn/i.test(attrs.scheme || "") ||
        /isbn/i.test(attrs.id || "") ||
        /^urn:isbn:/i.test(idItem.text);
      if (isIsbnScheme && (digits.length === 10 || digits.length === 13)) {
        isbn = digits.toUpperCase();
        break;
      }
      if (!isbn && (digits.length === 13 && (digits.startsWith("978") || digits.startsWith("979")))) {
        isbn = digits;
      }
    }

    // Series extraction: EPUB 2 Calibre meta + EPUB 3 belongs-to-collection / group-position
    let series = "";
    let seriesIndex = null;
    let collectionId = "";

    // EPUB 2 <meta name="calibre:series" content="..." />
    const selfMetaRe = /<meta\b([^>]*?)\/?\s*>/gi;
    let mm;
    while ((mm = selfMetaRe.exec(xml)) !== null) {
      const a = parseAttrMap(mm[1]);
      const mName = (a.name || "").toLowerCase();
      if (mName === "calibre:series" && a.content && !series) {
        series = a.content.trim();
      } else if (mName === "calibre:series_index" && a.content && seriesIndex === null) {
        seriesIndex = _atCleanSeriesIndex(a.content);
      }
    }

    // EPUB 3 <meta property="belongs-to-collection" id="c01">Series</meta>
    const pairedMetaRe = /<meta\b([^>]*)>([\s\S]*?)<\/meta>/gi;
    const epub3Metas = [];
    while ((mm = pairedMetaRe.exec(xml)) !== null) {
      const a = parseAttrMap(mm[1]);
      epub3Metas.push({ attrs: a, text: _atDecodeBasicXml(mm[2].replace(/<[^>]+>/g, " ")) });
    }
    for (const em of epub3Metas) {
      if ((em.attrs.property || "").toLowerCase() === "belongs-to-collection" && em.text) {
        if (!series) {
          series = em.text;
          collectionId = em.attrs.id || "";
        }
      }
    }
    for (const em of epub3Metas) {
      if ((em.attrs.property || "").toLowerCase() === "group-position" && em.text) {
        const ref = String(em.attrs.refines || "").replace(/^#/, "");
        if (!collectionId || !ref || ref === collectionId) {
          if (seriesIndex === null) seriesIndex = _atCleanSeriesIndex(em.text);
        }
      }
    }

    return {
      title,
      author,
      description,
      subjects,
      tags: subjects.slice(),
      publisher,
      isbn,
      series,
      seriesIndex,
      language,
    };
  },

  getDefaultMagicShelves() {
    return [
      {
        id: "magic-currently-reading",
        name: "Currently Reading",
        icon: "book",
        match: "all",
        builtIn: true,
        rules: [{ field: "status", value: "reading" }],
      },
      {
        id: "magic-unfinished-gems",
        name: "Unfinished Gems",
        icon: "book",
        match: "all",
        builtIn: true,
        rules: [
          { field: "progressMin", value: 1 },
          { field: "progressMax", value: 99 },
        ],
      },
      {
        id: "magic-top-rated",
        name: "Top Rated",
        icon: "star",
        match: "all",
        builtIn: true,
        rules: [{ field: "ratingMin", value: 4 }],
      },
      {
        id: "magic-annotated",
        name: "Annotated",
        icon: "bookmark",
        match: "all",
        builtIn: true,
        rules: [{ field: "hasHighlights", value: true }],
      },
      {
        id: "magic-quick-reads",
        name: "Quick Reads",
        icon: "clock",
        match: "all",
        builtIn: true,
        rules: [
          { field: "format", value: "EPUB" },
          { field: "chaptersMax", value: 25 },
        ],
      },
    ];
  },

  evaluateMagicShelf(book, shelf, ctx = {}) {
    if (!book || typeof book !== "object" || !shelf || typeof shelf !== "object") return false;

    let rules = [];
    if (Array.isArray(shelf.rules)) {
      rules = shelf.rules.filter((r) => r && typeof r === "object" && r.field);
    } else if (shelf.rules && typeof shelf.rules === "object") {
      for (const [field, value] of Object.entries(shelf.rules)) {
        if (value !== undefined && value !== null && value !== "") {
          rules.push({ field, value });
        }
      }
    }
    if (rules.length === 0) return false;

    const matchMode = String(shelf.match || "all").toLowerCase() === "any" ? "any" : "all";
    const progress = Math.max(0, Math.min(100, Number(book.progress) || 0));
    const status = CORE.normalizeBookStatus(
      book.status || (progress >= 100 ? "finished" : progress > 0 ? "reading" : "unread")
    );
    const format = String(book.format || "").trim().toUpperCase();
    const rating = Math.max(0, Math.min(5, Number(book.rating) || 0));
    const category = String(book.category || "").trim().toLowerCase();
    const series = String(book.series || "").trim().toLowerCase();
    const author = String(book.author || "").trim().toLowerCase();
    const chapters = Math.max(0, Number(book.chapters) || 0);
    const sizeMb = Math.max(0, Number(book.size_mb) || 0);
    const downloaded = Boolean(book.downloaded || book.local_path || (book.local_epub_path && !book.remote_path));

    const slug = String(book.slug || book.id || "");
    const rsHighlights = slug && ctx?.readingState?.books?.[slug]?.highlights;
    const ctxHighlights = slug && ctx?.highlightsBySlug?.[slug];
    const hlCount = Math.max(
      Number(book.highlights_count) || 0,
      Array.isArray(rsHighlights) ? rsHighlights.length : 0,
      Array.isArray(ctxHighlights) ? ctxHighlights.length : 0
    );

    const tags = _atNormalizeBookTags([
      ...(Array.isArray(book.tags) ? book.tags : []),
      ...(Array.isArray(book.subjects) ? book.subjects : []),
    ]).map((t) => t.toLowerCase());

    const bookShelves = new Set(
      (Array.isArray(book.shelves) ? book.shelves : []).map((s) => String(s || "").trim().toLowerCase()).filter(Boolean)
    );
    if (slug && ctx?.customShelves && typeof ctx.customShelves === "object") {
      for (const [sname, slugs] of Object.entries(ctx.customShelves)) {
        if (Array.isArray(slugs) && slugs.includes(slug)) {
          bookShelves.add(String(sname || "").trim().toLowerCase());
        }
      }
    }

    const evalOne = (rule) => {
      const field = String(rule.field || "").trim();
      const op = String(rule.op || "").trim().toLowerCase();
      const val = rule.value;

      switch (field) {
        case "status": {
          const targets = (Array.isArray(val) ? val : String(val || "").split(","))
            .map((v) => String(v || "").trim())
            .filter(Boolean)
            .map((v) => CORE.normalizeBookStatus(v));
          if (targets.length === 0) return true;
          const hit = targets.includes(status);
          return op === "neq" || op === "not" ? !hit : hit;
        }
        case "format": {
          const target = _atNormalizeBookFormatBadge(val || "");
          if (!target || target === "ALL") return true;
          const hit = _atNormalizeBookFormatBadge(format) === target;
          return op === "neq" || op === "not" ? !hit : hit;
        }
        case "ratingMin": {
          const minR = Number(val);
          if (!Number.isFinite(minR)) return true;
          return rating >= minR;
        }
        case "ratingMax": {
          const maxR = Number(val);
          if (!Number.isFinite(maxR)) return true;
          return maxR === 0 ? rating === 0 : rating > 0 && rating <= maxR;
        }
        case "tag": {
          const needle = String(val || "").replace(/^#+/, "").trim().toLowerCase();
          if (!needle) return true;
          const hit = tags.some((t) => t === needle || t.includes(needle));
          return op === "neq" || op === "not" ? !hit : hit;
        }
        case "category": {
          const needle = String(val || "").trim().toLowerCase();
          if (!needle || needle === "all") return true;
          const hit = category === needle || category.includes(needle);
          return op === "neq" || op === "not" ? !hit : hit;
        }
        case "series": {
          if (val === true || val === "*") return Boolean(series);
          if (val === false) return !series;
          const needle = String(val || "").trim().toLowerCase();
          if (!needle) return Boolean(series);
          const hit = Boolean(series) && series.includes(needle);
          return op === "neq" || op === "not" ? !hit : hit;
        }
        case "author": {
          const needle = String(val || "").trim().toLowerCase();
          if (!needle) return true;
          const hit = author.includes(needle);
          return op === "neq" || op === "not" ? !hit : hit;
        }
        case "progressMin": {
          const minP = Number(val);
          if (!Number.isFinite(minP)) return true;
          return progress >= minP;
        }
        case "progressMax": {
          const maxP = Number(val);
          if (!Number.isFinite(maxP)) return true;
          return progress <= maxP;
        }
        case "hasHighlights": {
          const want = val === true || val === 1 || String(val || "").trim().toLowerCase() === "true" || String(val || "").trim().toLowerCase() === "yes";
          return want ? hlCount > 0 : hlCount === 0;
        }
        case "chaptersMax": {
          const maxC = Number(val);
          if (!Number.isFinite(maxC) || maxC <= 0) return true;
          if (chapters > 0) return chapters <= maxC;
          return sizeMb > 0 && sizeMb <= 2;
        }
        case "chaptersMin": {
          const minC = Number(val);
          if (!Number.isFinite(minC)) return true;
          return chapters >= minC;
        }
        case "downloaded": {
          const want = val === true || val === 1 || String(val || "").trim().toLowerCase() === "true" || String(val || "").trim().toLowerCase() === "yes";
          return want ? downloaded : !downloaded;
        }
        case "shelf": {
          const needle = String(val || "").trim().toLowerCase();
          if (!needle) return true;
          const hit = bookShelves.has(needle);
          return op === "neq" || op === "not" ? !hit : hit;
        }
        case "query": {
          const rawQ = String(val || "").trim().toLowerCase();
          if (!rawQ) return true;
          const hay = [
            book.title || "",
            book.author || "",
            book.series || "",
            book.category || "",
            book.description || "",
            book.publisher || "",
            book.isbn || "",
            tags.join(" "),
          ]
            .join(" ")
            .toLowerCase();
          if (hay.includes(rawQ)) return true;
          const tokens = rawQ.split(/\s+/).filter(Boolean);
          return tokens.length > 0 && tokens.every((tk) => hay.includes(tk));
        }
        default:
          return true;
      }
    };

    return matchMode === "any" ? rules.some(evalOne) : rules.every(evalOne);
  },

  groupBooksBySeries(books = [], opts = {}) {
    const list = Array.isArray(books) ? books : [];
    const map = new Map();
    const standalone = [];

    for (const raw of list) {
      if (!raw || typeof raw !== "object") continue;
      const seriesName = String(raw.series || "").trim();
      if (!seriesName) {
        standalone.push(raw);
        continue;
      }
      const key = seriesName.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { name: seriesName, key, books: [] });
      }
      map.get(key).books.push(raw);
    }

    const series = [];
    for (const grp of map.values()) {
      grp.books.sort((a, b) => {
        const ia = _atCleanSeriesIndex(a.seriesIndex);
        const ib = _atCleanSeriesIndex(b.seriesIndex);
        if (ia !== null && ib !== null && ia !== ib) return ia - ib;
        if (ia !== null && ib === null) return -1;
        if (ia === null && ib !== null) return 1;
        return String(a.title || "").localeCompare(String(b.title || ""));
      });

      let finishedCount = 0;
      let readingCount = 0;
      let progSum = 0;
      let coverPath = "";
      let nextBook = null;

      for (const b of grp.books) {
        const st = CORE.normalizeBookStatus(b.status);
        const pr = st === "finished" ? 100 : Math.max(0, Math.min(100, Number(b.progress) || 0));
        progSum += pr;
        if (st === "finished") finishedCount++;
        if (st === "reading") readingCount++;
        if (!coverPath && b.cover_path) coverPath = b.cover_path;
        if (!nextBook && st !== "finished" && st !== "dropped") nextBook = b;
      }

      series.push({
        name: grp.name,
        key: grp.key,
        books: grp.books,
        count: grp.books.length,
        totalCount: grp.books.length,
        finishedCount,
        readingCount,
        avgProgress: grp.books.length > 0 ? Math.round(progSum / grp.books.length) : 0,
        coverPath,
        nextBook,
      });
    }

    series.sort((a, b) => {
      if (opts && opts.activeFirst) {
        if ((b.readingCount > 0 ? 1 : 0) !== (a.readingCount > 0 ? 1 : 0)) {
          return (b.readingCount > 0 ? 1 : 0) - (a.readingCount > 0 ? 1 : 0);
        }
      }
      return a.name.localeCompare(b.name);
    });

    return { series, standalone };
  },

  getNextBookInSeries(book, allBooks = []) {
    if (!book || !book.series) return null;
    const targetSeries = String(book.series || "").trim().toLowerCase();
    if (!targetSeries) return null;
    const { series } = CORE.groupBooksBySeries(
      (Array.isArray(allBooks) ? allBooks : []).filter(
        (b) => b && String(b.series || "").trim().toLowerCase() === targetSeries
      )
    );
    const grp = series[0];
    if (!grp || grp.books.length < 2) return null;
    const curSlug = String(book.slug || book.id || "");
    const curIdx = grp.books.findIndex(
      (b) => (curSlug && (b.slug === curSlug || b.id === curSlug)) || b.title === book.title
    );
    if (curIdx < 0) return null;
    for (let i = curIdx + 1; i < grp.books.length; i++) {
      const cand = grp.books[i];
      const st = CORE.normalizeBookStatus(cand.status);
      if (st !== "finished" && st !== "dropped") return cand;
    }
    return null;
  },

  mergeVaultAndCatalogBooks(vaultFiles = [], catalogBooks = [], overrides = null, readingState = null, opts = {}) {
    const nativeBase = _atNormalizeVaultPath(opts?.nativeBooksPath || opts?.booksDir || "3-resources/Books").replace(/\/+$/, "");
    const nativePrefix = nativeBase ? `${nativeBase.toLowerCase()}/` : "";
    const extraPrefix = opts?.extraBooksDir
      ? `${_atNormalizeVaultPath(opts.extraBooksDir).replace(/\/+$/, "").toLowerCase()}/`
      : "";
    const scanAllVault = Boolean(opts?.scanAllVault || !nativeBase);
    const verifyLocalExists = opts?.verifyLocalExists !== false;
    const includeHidden = Boolean(opts?.includeHidden);
    const parsedMetaByPath = opts?.parsedMetaByPath && typeof opts.parsedMetaByPath === "object" ? opts.parsedMetaByPath : {};
    const customShelves = opts?.customShelves && typeof opts.customShelves === "object" ? opts.customShelves : {};

    const ovBooks = overrides && overrides.books && typeof overrides.books === "object" ? overrides.books : {};
    const catRenames =
      overrides && overrides.categoryRenames && typeof overrides.categoryRenames === "object"
        ? overrides.categoryRenames
        : {};
    const rsBooks = readingState && readingState.books && typeof readingState.books === "object" ? readingState.books : {};
    const rsByEpubPath = new Map();
    for (const entry of Object.values(rsBooks)) {
      if (!entry || typeof entry !== "object") continue;
      const ep = _atNormalizeVaultPath(entry.epub_path || "").toLowerCase();
      if (!ep) continue;
      const prev = rsByEpubPath.get(ep);
      if (!prev || CORE.parseBookLastOpenedMs(entry) >= CORE.parseBookLastOpenedMs(prev)) {
        rsByEpubPath.set(ep, entry);
      }
    }

    // Normalize & index local vault supported book files (.epub, .pdf, .txt, .html, .htm, .fb2, .cbz, and book-folder .md)
    // allLocalByPath tracks EVERY supported vault book file so explicit override.local_epub_path links anywhere resolve!
    const localEntries = [];
    const localByPath = new Map();
    const allLocalByPath = new Map();
    const localBySlug = new Map();
    const matchedPaths = new Set();

    for (const rawFile of Array.isArray(vaultFiles) ? vaultFiles : []) {
      const fPath = _atNormalizeVaultPath(typeof rawFile === "string" ? rawFile : rawFile?.path || "");
      if (!fPath) continue;
      const lower = fPath.toLowerCase();
      if (lower.startsWith(".obsidian/") || lower.startsWith("4-archives/") || lower.startsWith(".trash/")) continue;
      const extMatch = fPath.match(_AT_BOOK_FILE_EXT_RE);
      if (!extMatch) continue;
      const rawExt = extMatch[1].toLowerCase();
      const formatBadge = _atNormalizeBookFormatBadge(rawExt);
      const fileName = fPath.split("/").pop() || "";
      const basename =
        typeof rawFile === "object" && rawFile?.basename
          ? String(rawFile.basename)
          : fileName.replace(_AT_BOOK_FILE_EXT_RE, "");
      const size = Number(typeof rawFile === "object" ? rawFile?.stat?.size ?? rawFile?.size : 0) || 0;
      const mtime = Number(typeof rawFile === "object" ? rawFile?.stat?.mtime ?? rawFile?.mtime : 0) || 0;
      const slug = CORE.slugifyBookKey(basename);
      const entry = { path: fPath, lower, basename, ext: rawExt, format: formatBadge, size, mtime, slug };
      allLocalByPath.set(lower, entry);

      // Guard .md files so regular Obsidian book notes in 3-resources/Books/*.md are not duplicated as raw MD ebooks
      if (rawExt === "md" && !_atIsDiscoverableMarkdownBook(fPath, rawFile, opts)) continue;

      if (!scanAllVault) {
        const inPrimary = nativePrefix && lower.startsWith(nativePrefix);
        const inExtra = extraPrefix && lower.startsWith(extraPrefix);
        if (!inPrimary && !inExtra) continue;
      }
      localEntries.push(entry);
      localByPath.set(lower, entry);
      if (!localBySlug.has(slug)) localBySlug.set(slug, entry);
    }

    // Build reverse index of custom shelves: slug -> [shelfName, ...]
    const shelvesBySlug = new Map();
    for (const [shelfName, slugList] of Object.entries(customShelves)) {
      const cleanName = String(shelfName || "").trim();
      if (!cleanName || !Array.isArray(slugList)) continue;
      for (const s of slugList) {
        const key = String(s || "").trim();
        if (!key) continue;
        if (!shelvesBySlug.has(key)) shelvesBySlug.set(key, []);
        if (!shelvesBySlug.get(key).includes(cleanName)) shelvesBySlug.get(key).push(cleanName);
      }
    }

    const mergedBySlug = new Map();
    const mergedList = [];

    const registerBook = (rawBook) => {
      const b = Object.assign({}, rawBook);
      const slug = String(b.slug || b.id || CORE.slugifyBookKey(b.title || b.local_epub_path || "book")).trim();
      b.slug = slug;
      b.id = b.id || slug;

      const ov = ovBooks[slug] && typeof ovBooks[slug] === "object" ? ovBooks[slug] : null;
      const isHidden = Boolean(ov && ov.hidden === true);
      b.hidden = isHidden;

      // Resolve local file linkage (explicit override.local_epub_path / local_path wins, including "" to unlink!)
      const hasExplicitLocalOv = Boolean(ov && (ov.local_epub_path !== undefined || ov.local_path !== undefined));
      const explicitLocalRaw = hasExplicitLocalOv
        ? _atNormalizeVaultPath(ov.local_epub_path !== undefined ? ov.local_epub_path : ov.local_path)
        : "";
      const rawLocal = hasExplicitLocalOv
        ? explicitLocalRaw
        : _atNormalizeVaultPath(b.local_path || b.local_epub_path || b.epub_path || "");

      let matchedLocal = null;
      if (hasExplicitLocalOv) {
        if (explicitLocalRaw) {
          matchedLocal = allLocalByPath.get(explicitLocalRaw.toLowerCase()) || localByPath.get(explicitLocalRaw.toLowerCase()) || null;
          if (!matchedLocal) {
            const rawBase = explicitLocalRaw.split("/").pop()?.replace(_AT_BOOK_FILE_EXT_RE, "") || "";
            if (rawBase) matchedLocal = localBySlug.get(CORE.slugifyBookKey(rawBase)) || null;
          }
        }
      } else {
        matchedLocal = rawLocal ? allLocalByPath.get(rawLocal.toLowerCase()) || localByPath.get(rawLocal.toLowerCase()) || null : null;
        if (!matchedLocal && slug) {
          matchedLocal = localBySlug.get(slug.toLowerCase()) || null;
        }
        if (!matchedLocal && rawLocal) {
          const rawBase = rawLocal.split("/").pop()?.replace(_AT_BOOK_FILE_EXT_RE, "") || "";
          if (rawBase) matchedLocal = localBySlug.get(CORE.slugifyBookKey(rawBase)) || null;
        }
      }

      if (matchedLocal) {
        matchedPaths.add(matchedLocal.lower);
        b.local_epub_path = matchedLocal.path;
        b.local_path = matchedLocal.path;
        b.downloaded = true;
        b.format = hasExplicitLocalOv
          ? matchedLocal.format
          : _atNormalizeBookFormatBadge(b.format && b.format !== "BOOK" ? b.format : matchedLocal.format);
        if (!b.size_mb && matchedLocal.size) b.size_mb = Number((matchedLocal.size / (1024 * 1024)).toFixed(2));
        if (!b.mtime && matchedLocal.mtime) b.mtime = matchedLocal.mtime;
        b.source = b.remote_path ? "hybrid" : b.source === "online" ? "vault" : b.source || "vault";
      } else if (hasExplicitLocalOv && !explicitLocalRaw) {
        b.local_epub_path = "";
        b.local_path = "";
        b.downloaded = false;
      } else if (hasExplicitLocalOv && explicitLocalRaw && !verifyLocalExists) {
        b.local_epub_path = explicitLocalRaw;
        b.local_path = explicitLocalRaw;
        b.downloaded = true;
        const detExp = _atDetectBookFormat(explicitLocalRaw);
        if (detExp.supported) b.format = detExp.badge;
      } else if (verifyLocalExists && rawLocal) {
        b.downloaded = false;
      } else {
        b.downloaded = Boolean(b.downloaded);
      }

      // Attach any parsed local OPF metadata without clobbering richer existing fields
      const parsedMeta = (b.local_path && parsedMetaByPath[b.local_path]) || null;
      if (parsedMeta && typeof parsedMeta === "object") {
        if (!b.title || b.title === "Untitled Book") b.title = parsedMeta.title || b.title;
        if (!b.author && parsedMeta.author) b.author = parsedMeta.author;
        if (!b.description && parsedMeta.description) b.description = parsedMeta.description;
        if (!b.publisher && parsedMeta.publisher) b.publisher = parsedMeta.publisher;
        if (!b.isbn && parsedMeta.isbn) b.isbn = parsedMeta.isbn;
        if (!b.series && parsedMeta.series) b.series = parsedMeta.series;
        if (b.seriesIndex === undefined || b.seriesIndex === null) {
          b.seriesIndex = _atCleanSeriesIndex(parsedMeta.seriesIndex);
        }
        if (!b.chapters && Number(parsedMeta.chapters) > 0) b.chapters = Number(parsedMeta.chapters);
        if (!b.cover_path && parsedMeta.cover_path) b.cover_path = parsedMeta.cover_path;
        if ((!Array.isArray(b.subjects) || b.subjects.length === 0) && Array.isArray(parsedMeta.subjects)) {
          b.subjects = parsedMeta.subjects.slice();
        }
      }

      // Apply reading-state.json live progress, highlights & canonical timestamps
      const localKeyForRs = _atNormalizeVaultPath(b.local_path || b.local_epub_path || b.epub_path || "").toLowerCase();
      const rs = rsBooks[slug] || (localKeyForRs ? rsByEpubPath.get(localKeyForRs) : null);
      if (rs && typeof rs === "object") {
        const rsProg = Math.max(0, Math.min(100, Number(rs.progress) || 0));
        if (rsProg > (Number(b.progress) || 0)) b.progress = rsProg;
        if (rs.status) b.status = rs.status;
        if (CORE.normalizeBookStatus(rs.status) === "reading") b.on_deck = true;
        if (Array.isArray(rs.highlights)) b.highlights_count = rs.highlights.length;
        const rsMs = CORE.parseBookLastOpenedMs(rs);
        const curMs = CORE.parseBookLastOpenedMs(b);
        if (rsMs > curMs) {
          b.last_opened_ms = rsMs;
          if (rs.last_opened) b.last_opened = String(rs.last_opened);
        } else if (curMs > 0 && !b.last_opened_ms) {
          b.last_opened_ms = curMs;
        }
        if ((rs.finished_at || rs.finishedAt) && !b.finished_at) {
          b.finished_at = String(rs.finished_at || rs.finishedAt);
        }
        if (rs.listen && typeof rs.listen === "object") {
          b.listen = Object.assign({}, rs.listen);
          const listenMs = Number(rs.listen.updated_ms) || 0;
          if (listenMs > (Number(b.last_opened_ms) || 0)) {
            b.last_opened_ms = listenMs;
            if (typeof window !== "undefined" && window.moment) {
              b.last_opened = window.moment(listenMs).format("YYYY-MM-DD HH:mm:ss");
            }
          }
        }
        if (rs.vault_note_path && !b.vault_note_path) b.vault_note_path = rs.vault_note_path;
        if (!hasExplicitLocalOv && rs.epub_path && !b.local_epub_path) {
          const rsLocal =
            allLocalByPath.get(_atNormalizeVaultPath(rs.epub_path).toLowerCase()) ||
            localByPath.get(_atNormalizeVaultPath(rs.epub_path).toLowerCase());
          if (rsLocal) {
            matchedPaths.add(rsLocal.lower);
            b.local_epub_path = rsLocal.path;
            b.local_path = rsLocal.path;
            b.downloaded = true;
          }
        }
      }

      // Apply category renames before per-book overrides
      if (b.category && catRenames[b.category]) b.category = catRenames[b.category];

      // Apply persistent books-overrides.json edits (highest authority)
      if (ov) {
        if (ov.title) b.title = String(ov.title);
        if (ov.author !== undefined) b.author = String(ov.author || "");
        if (ov.category) b.category = String(ov.category);
        if (ov.cover_path !== undefined) b.cover_path = String(ov.cover_path || "");
        if (ov.vault_note_path !== undefined) b.vault_note_path = _atNormalizeVaultPath(ov.vault_note_path || "");
        if (ov.description !== undefined) b.description = String(ov.description || "");
        if (ov.publisher !== undefined) b.publisher = String(ov.publisher || "");
        if (ov.isbn !== undefined) b.isbn = String(ov.isbn || "");
        if (ov.year !== undefined) b.year = Number(ov.year) || null;
        if (ov.pageCount !== undefined) b.pageCount = Math.max(0, Math.round(Number(ov.pageCount) || 0));
        if (ov.added_at !== undefined && !b.added_at) b.added_at = String(ov.added_at || "");
        if (ov.series !== undefined) b.series = String(ov.series || "").trim();
        if (ov.seriesIndex !== undefined) b.seriesIndex = _atCleanSeriesIndex(ov.seriesIndex);
        if (ov.status !== undefined && ov.status !== "") b.status = ov.status;
        if (ov.rating !== undefined) b.rating = Number(ov.rating) || 0;
        if (ov.progress !== undefined && Number.isFinite(Number(ov.progress))) b.progress = Number(ov.progress);
        if (ov.chapters !== undefined && Number.isFinite(Number(ov.chapters))) b.chapters = Number(ov.chapters);
        if (ov.tags !== undefined) b.tags = _atNormalizeBookTags(ov.tags);
        if (ov.subjects !== undefined) b.subjects = _atNormalizeBookTags(ov.subjects);
        if (Array.isArray(ov.shelves)) b.shelves = ov.shelves.map((s) => String(s || "").trim()).filter(Boolean);
        if (Array.isArray(ov.lockedFields)) {
          b.lockedFields = Array.from(new Set(ov.lockedFields.map(_atNormalizeLockFieldName).filter(Boolean)));
        }
        if (ov.finished_at !== undefined || ov.finishedAt !== undefined) {
          b.finished_at = String(ov.finished_at ?? ov.finishedAt ?? "");
        }
        const ovMs = CORE.parseBookLastOpenedMs(ov);
        const curMsAfterRs = CORE.parseBookLastOpenedMs(b);
        if (ovMs > curMsAfterRs) {
          b.last_opened_ms = ovMs;
          if (ov.last_opened) b.last_opened = String(ov.last_opened);
        }
        if (ov.format && !matchedLocal) {
          b.format = String(ov.format).toUpperCase();
        }
        if (ov.color !== undefined) b.color = _atSanitizeBookColor(ov.color);
      }
      if (b.category && catRenames[b.category]) b.category = catRenames[b.category];

      // Exclude hidden books from normal views (while preserving matchedPaths so local files don't re-appear)
      if (isHidden && !includeHidden) {
        mergedBySlug.set(slug, b);
        return;
      }

      // Normalize canonical fields
      b.title = String(b.title || "Untitled Book").trim() || "Untitled Book";
      b.author = String(b.author || "").trim();
      b.category = String(b.category || "Craft & Reference").trim() || "Craft & Reference";
      const pathForFmt = String(b.local_path || b.local_epub_path || b.remote_path || "");
      const detFmt = pathForFmt ? _atDetectBookFormat(pathForFmt) : null;
      const inferredFmt = detFmt && detFmt.supported ? detFmt.badge : b.remote_path ? "EPUB" : "BOOK";
      b.format = _atNormalizeBookFormatBadge(b.format || inferredFmt) || "BOOK";
      b.progress = Math.max(0, Math.min(100, Math.round(Number(b.progress) || 0)));
      b.status = CORE.normalizeBookStatus(
        ov && ov.status ? ov.status : b.status || (b.progress >= 100 ? "finished" : b.progress > 0 ? "reading" : "unread")
      );
      if (b.status === "reading") b.on_deck = true;
      b.rating = Math.max(0, Math.min(5, Math.round(Number(b.rating) || 0)));
      b.series = String(b.series || "").trim();
      b.seriesIndex = _atCleanSeriesIndex(b.seriesIndex);
      b.tags = _atNormalizeBookTags(Array.isArray(b.tags) ? b.tags : b.subjects || []);
      b.subjects = _atNormalizeBookTags(b.subjects || []);
      b.lockedFields = Array.isArray(b.lockedFields)
        ? Array.from(new Set(b.lockedFields.map(_atNormalizeLockFieldName).filter(Boolean)))
        : [];
      b.highlights_count = Math.max(0, Number(b.highlights_count) || 0);
      b.chapters = Math.max(0, Number(b.chapters) || 0);
      b.finished_at = String(b.finished_at || b.finishedAt || "").trim();
      b.last_opened = String(b.last_opened || "").trim();
      b.last_opened_ms = CORE.parseBookLastOpenedMs(b);
      b.vault_note_path = _atNormalizeVaultPath(b.vault_note_path || "");
      b.color = _atSanitizeBookColor(b.color || "");

      // Merge per-book shelves + settings.libraryCustomShelves cleanly
      const combinedShelves = new Set([
        ...(Array.isArray(b.shelves) ? b.shelves : []),
        ...(shelvesBySlug.get(slug) || []),
      ]);
      b.shelves = Array.from(combinedShelves).filter(Boolean);

      if (mergedBySlug.has(slug)) return;
      mergedBySlug.set(slug, b);
      mergedList.push(b);
    };

    // 1. Existing catalog books first (preserves 100% compatibility for all existing books!)
    for (const cb of Array.isArray(catalogBooks) ? catalogBooks : []) {
      if (cb && typeof cb === "object") registerBook(cb);
    }

    // 2. Auto-discovered local vault .epub & .pdf files not already in catalog
    for (const lf of localEntries) {
      if (matchedPaths.has(lf.lower)) continue;
      const parsedMeta = parsedMetaByPath[lf.path] || null;
      const fnMeta = CORE.parseBookFilenameMeta(lf.basename);
      const title = (parsedMeta && parsedMeta.title) || fnMeta.title;
      const author = (parsedMeta && parsedMeta.author) || fnMeta.author;
      const category =
        (parsedMeta && parsedMeta.category) ||
        (typeof CORE.inferBookShelfCategory === "function" ? CORE.inferBookShelfCategory(title, author) : "Craft & Reference");

      registerBook({
        id: lf.slug,
        slug: lf.slug,
        title,
        author,
        category,
        format: lf.format,
        local_epub_path: lf.path,
        local_path: lf.path,
        cover_path: (parsedMeta && parsedMeta.cover_path) || "",
        downloaded: true,
        source: "vault",
        size_mb: lf.size ? Number((lf.size / (1024 * 1024)).toFixed(2)) : 0,
        mtime: lf.mtime || 0,
        chapters: (parsedMeta && Number(parsedMeta.chapters)) || 0,
        description: (parsedMeta && parsedMeta.description) || "",
        subjects: (parsedMeta && Array.isArray(parsedMeta.subjects) ? parsedMeta.subjects : []) || [],
        tags: (parsedMeta && Array.isArray(parsedMeta.tags) ? parsedMeta.tags : []) || [],
        publisher: (parsedMeta && parsedMeta.publisher) || "",
        isbn: (parsedMeta && parsedMeta.isbn) || "",
        series: (parsedMeta && parsedMeta.series) || fnMeta.series || "",
        seriesIndex: parsedMeta && parsedMeta.seriesIndex !== undefined ? parsedMeta.seriesIndex : fnMeta.seriesIndex,
        status: "unread",
        rating: 0,
        progress: 0,
        on_deck: false,
        highlights_count: 0,
        last_opened: "",
        finished_at: "",
        vault_note_path: "",
      });
    }

    // 3. Standalone override-only books (added via Online Book Search, Manual Quick Entry, or Note Linking)
    for (const [ovSlug, ovEntry] of Object.entries(ovBooks)) {
      if (!ovSlug || mergedBySlug.has(ovSlug) || !ovEntry || typeof ovEntry !== "object") continue;
      const title = String(ovEntry.title || "").trim();
      if (!title) continue;
      const hasStandaloneSignal = Boolean(
        ovEntry.source === "online" ||
          ovEntry.source === "manual" ||
          ovEntry.source === "note" ||
          ovEntry.added_at ||
          ovEntry.vault_note_path ||
          ovEntry.local_epub_path ||
          ovEntry.isbn ||
          ovEntry.format
      );
      if (!hasStandaloneSignal) continue;
      registerBook({
        id: ovSlug,
        slug: ovSlug,
        title,
        author: String(ovEntry.author || ""),
        category: String(ovEntry.category || "Craft & Reference"),
        format:
          _atNormalizeBookFormatBadge(ovEntry.format) ||
          (ovEntry.local_epub_path
            ? (_atDetectBookFormat(ovEntry.local_epub_path).supported
                ? _atDetectBookFormat(ovEntry.local_epub_path).badge
                : "EPUB")
            : "BOOK"),
        local_epub_path: ovEntry.local_epub_path || "",
        local_path: ovEntry.local_path || ovEntry.local_epub_path || "",
        cover_path: ovEntry.cover_path || "",
        downloaded: false,
        source: ovEntry.source || "online",
        description: ovEntry.description || "",
        subjects: Array.isArray(ovEntry.subjects) ? ovEntry.subjects : [],
        tags: Array.isArray(ovEntry.tags) ? ovEntry.tags : [],
        publisher: ovEntry.publisher || "",
        isbn: ovEntry.isbn || "",
        year: Number(ovEntry.year) || null,
        pageCount: Math.max(0, Math.round(Number(ovEntry.pageCount) || 0)),
        status: ovEntry.status || "unread",
        rating: Number(ovEntry.rating) || 0,
        progress: Number(ovEntry.progress) || 0,
        on_deck: CORE.normalizeBookStatus(ovEntry.status) === "reading",
        last_opened: ovEntry.last_opened || "",
        last_opened_ms: CORE.parseBookLastOpenedMs(ovEntry),
        added_at: ovEntry.added_at || "",
        vault_note_path: ovEntry.vault_note_path || "",
        color: _atSanitizeBookColor(ovEntry.color || ""),
      });
    }

    return mergedList;
  },

  diffEnrichedBookMetadata(existing = {}, fetched = {}, lockedFields = []) {
    const base = existing && typeof existing === "object" ? Object.assign({}, existing) : {};
    const src = fetched && typeof fetched === "object" ? fetched : {};

    const lockedSet = new Set(
      [
        ...(Array.isArray(base.lockedFields) ? base.lockedFields : []),
        ...(Array.isArray(lockedFields) ? lockedFields : []),
      ]
        .map(_atNormalizeLockFieldName)
        .filter(Boolean)
    );

    const updatedFields = [];
    const skippedLocked = [];

    const scalarFields = ["title", "author", "series", "category", "description", "publisher", "isbn", "cover_path"];
    for (const field of scalarFields) {
      const incomingRaw = field === "cover_path" ? src.cover_path ?? src.coverUrl ?? "" : src[field];
      const incoming = typeof incomingRaw === "string" ? incomingRaw.trim() : "";
      if (!incoming) continue;
      if (lockedSet.has(field)) {
        skippedLocked.push(field);
        continue;
      }
      if (String(base[field] || "").trim() !== incoming) {
        base[field] = incoming;
        updatedFields.push(field);
      }
    }

    // Numeric seriesIndex
    if (src.seriesIndex !== undefined && src.seriesIndex !== null && src.seriesIndex !== "") {
      const nextIdx = _atCleanSeriesIndex(src.seriesIndex);
      if (nextIdx !== null) {
        if (lockedSet.has("seriesIndex")) {
          skippedLocked.push("seriesIndex");
        } else if (_atCleanSeriesIndex(base.seriesIndex) !== nextIdx) {
          base.seriesIndex = nextIdx;
          updatedFields.push("seriesIndex");
        }
      }
    }

    // Array fields: tags & subjects (normalized, deduplicated)
    for (const arrField of ["tags", "subjects"]) {
      const incomingList = _atNormalizeBookTags(src[arrField]);
      if (incomingList.length === 0) continue;
      if (lockedSet.has(arrField)) {
        skippedLocked.push(arrField);
        continue;
      }
      const prevList = _atNormalizeBookTags(base[arrField]);
      const combined = _atNormalizeBookTags([...prevList, ...incomingList]);
      if (combined.length !== prevList.length || combined.some((v, i) => v !== prevList[i])) {
        base[arrField] = combined;
        updatedFields.push(arrField);
      }
    }

    // Optional chapters count (only populate if missing)
    if (Number(src.chapters) > 0 && !Number(base.chapters)) {
      base.chapters = Number(src.chapters);
    }

    base.lockedFields = Array.from(lockedSet);
    return {
      merged: base,
      updatedFields,
      skippedLocked: Array.from(new Set(skippedLocked)),
    };
  },

  mergeEnrichedBookMetadata(existing = {}, fetched = {}, lockedFields = []) {
    return CORE.diffEnrichedBookMetadata(existing, fetched, lockedFields).merged;
  },

  cleanBookSummaryText(raw = "", maxLen = 1200) {
    const cap = Math.max(80, Math.round(Number(maxLen) || 1200));
    let s = String(raw || "");
    if (!s.trim()) return "";
    // Preserve paragraph breaks from block tags, strip inline tags without introducing spaces before punctuation
    s = s
      .replace(/<\s*br\s*\/?>/gi, " ")
      .replace(/<\/\s*(?:p|div|li|h[1-6]|blockquote)\s*>/gi, "\n")
      .replace(/<\/?(?:b|strong|i|em|u|span|a|sup|sub|small|mark|cite)\b[^>]*>/gi, "")
      .replace(/<[^>]+>/g, " ");
    // Decode named & numeric HTML/XML entities
    const named = {
      nbsp: " ",
      amp: "&",
      lt: "<",
      gt: ">",
      quot: '"',
      apos: "'",
      mdash: "—",
      ndash: "–",
      hellip: "…",
      lsquo: "‘",
      rsquo: "’",
      ldquo: "“",
      rdquo: "”",
    };
    s = s
      .replace(/&([a-z]+);/gi, (m, k) => (named[k.toLowerCase()] !== undefined ? named[k.toLowerCase()] : m))
      .replace(/&#(\d+);/g, (_, n) => {
        const code = Number(n);
        return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : "";
      })
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
        const code = parseInt(h, 16);
        return Number.isFinite(code) && code > 0 && code < 0x10ffff ? String.fromCodePoint(code) : "";
      });
    // Strip markdown links, reference footnotes, headings & emphasis markers cleanly
    s = s
      .replace(/\r\n/g, "\n")
      .replace(/\n\s*-{4,}[\s\S]*$/m, "")
      .replace(/^\s*\[\d+\]:\s*https?:\/\/\S+.*$/gm, "")
      .replace(/\(\s*\[[^\]]+\]\[\d+\]\s*\)/g, "")
      .replace(/\[([^\]]+)\]\((?:https?:\/\/[^)]+|[^)]+)\)/g, "$1")
      .replace(/\[([^\]]+)\]\[\d+\]/g, "$1")
      .replace(/^#{1,6}\s+/gm, "")
      .replace(/\*{1,3}([^*\n]+?)\*{1,3}/g, "$1")
      .replace(/_{1,3}([^_\n]+?)_{1,3}/g, "$1")
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .split("\n")
      .map((ln) => ln.trim())
      .filter(Boolean)
      .join("\n\n")
      .trim();

    if (s.length <= cap) return s;
    const slice = s.slice(0, cap);
    const minBreak = Math.floor(cap * 0.55);
    let sentEnd = -1;
    const sentRe = /[.!?]["”’)\]]*(?=\s|$)/g;
    let m;
    while ((m = sentRe.exec(slice)) !== null) {
      const endPos = m.index + m[0].length;
      if (endPos >= minBreak) sentEnd = endPos;
    }
    if (sentEnd >= minBreak) return slice.slice(0, sentEnd).trim();
    const lastSpace = slice.lastIndexOf(" ");
    const cut = lastSpace >= minBreak ? slice.slice(0, lastSpace) : slice;
    return `${cut.replace(/[,;:\s-]+$/, "").trim()}…`;
  },

  extractOpenLibraryWorkDescription(workJson = null, maxLen = 1200) {
    if (!workJson || typeof workJson !== "object") return "";
    let raw = "";
    if (typeof workJson.description === "string") {
      raw = workJson.description;
    } else if (workJson.description && typeof workJson.description.value === "string") {
      raw = workJson.description.value;
    }
    let cleaned = CORE.cleanBookSummaryText(raw, maxLen);
    if (cleaned) return cleaned;
    if (Array.isArray(workJson.excerpts) && workJson.excerpts.length > 0) {
      for (const ex of workJson.excerpts) {
        const exRaw =
          typeof ex === "string"
            ? ex
            : typeof ex?.excerpt === "string"
            ? ex.excerpt
            : typeof ex?.text === "string"
            ? ex.text
            : "";
        cleaned = CORE.cleanBookSummaryText(exRaw, maxLen);
        if (cleaned) return cleaned;
      }
    }
    return "";
  },

  extractWikipediaSummary(wikiJson = null, maxLen = 1200) {
    if (!wikiJson || typeof wikiJson !== "object") return "";
    if (String(wikiJson.type || "").toLowerCase() === "disambiguation") return "";
    const raw = String(wikiJson.extract || "").trim();
    if (!raw || /may refer to:\s*$/i.test(raw)) return "";
    return CORE.cleanBookSummaryText(raw, maxLen);
  },

  mergeBookMetadataCandidates(candidates = [], queryTitle = "", queryAuthor = "") {
    const list = (Array.isArray(candidates) ? candidates : []).filter((c) => c && typeof c === "object");
    if (list.length === 0) return null;

    const normQTitle = _atNormalizeBookCompare(queryTitle);
    const normQAuthorTokens = _atBookSimilarityTokens(queryAuthor);

    const pickBestTitle = () => {
      let fallback = "";
      for (const c of list) {
        const t = String(c.title || "").replace(/\s+/g, " ").trim();
        if (!t) continue;
        if (!fallback) fallback = t;
        if (normQTitle && _atNormalizeBookCompare(t) === normQTitle) return t;
      }
      return fallback;
    };

    const pickBestAuthor = () => {
      let fallback = "";
      for (const c of list) {
        const a = String(c.author || "").replace(/\s+/g, " ").trim();
        if (!a) continue;
        if (!fallback) fallback = a;
        if (normQAuthorTokens.length > 0) {
          const toks = new Set(_atBookSimilarityTokens(a));
          if (normQAuthorTokens.some((tk) => toks.has(tk))) return a;
        }
      }
      return fallback;
    };

    let bestDesc = "";
    let bestDescScore = 0;
    let coverUrl = "";
    let publisher = "";
    let isbn13 = "";
    let isbn10 = "";
    let year = null;
    let pageCount = 0;
    let series = "";
    let seriesIndex = null;
    let workKey = "";
    let explicitCategory = "";
    const subjectPool = [];
    const tagPool = [];
    const sources = [];

    for (const c of list) {
      if (c.source && !sources.includes(String(c.source))) sources.push(String(c.source));
      const d = CORE.cleanBookSummaryText(c.description || "", 1200);
      if (d) {
        // Prefer richer genuine synopses over short first-sentence fallbacks
        const isFirstSentenceOnly = Boolean(c.isFirstSentenceOnly);
        const score = d.length - (isFirstSentenceOnly ? 120 : 0);
        if (!bestDesc || score > bestDescScore || (score === bestDescScore && d.length > bestDesc.length)) {
          bestDesc = d;
          bestDescScore = score;
        }
      }
      const cov = String(c.coverUrl || c.cover_path || "").trim();
      if (cov && !coverUrl) {
        coverUrl = cov.replace(/^http:\/\//i, "https://");
      }
      if (!publisher && c.publisher) publisher = String(c.publisher).trim();
      const cleanedIsbn = _atCleanIsbn(c.isbn || "");
      if (cleanedIsbn.length === 13 && !isbn13) isbn13 = cleanedIsbn;
      else if (cleanedIsbn.length === 10 && !isbn10) isbn10 = cleanedIsbn;
      const candYear = Number(c.year ?? c.firstPublishYear ?? 0);
      if (!year && Number.isFinite(candYear) && candYear >= 1 && candYear <= 2100) {
        year = Math.round(candYear);
      }
      const candPages = Math.max(0, Math.round(Number(c.pageCount) || 0));
      if (candPages > pageCount) pageCount = candPages;
      if (!series && c.series) series = String(c.series).trim();
      if (seriesIndex === null && c.seriesIndex !== undefined && c.seriesIndex !== null && c.seriesIndex !== "") {
        seriesIndex = _atCleanSeriesIndex(c.seriesIndex);
      }
      if (!workKey && c.workKey && /^\/works\//i.test(String(c.workKey).trim())) {
        workKey = String(c.workKey).trim();
      }
      if (Array.isArray(c.subjects)) subjectPool.push(...c.subjects);
      if (Array.isArray(c.tags)) tagPool.push(...c.tags);
      if (!explicitCategory && c.category && c.category !== "Craft & Reference") {
        explicitCategory = String(c.category).trim();
      }
    }

    const title = pickBestTitle();
    const author = pickBestAuthor();
    const isbn = isbn13 || isbn10 || "";
    const subjects = _atNormalizeBookTags(subjectPool).slice(0, 8);
    const derivedTags = subjects
      .slice(0, 5)
      .map((sub) =>
        sub
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, "")
          .trim()
          .replace(/\s+/g, "-")
      )
      .filter((t) => t.length >= 2 && t.length <= 32);
    const tags = _atNormalizeBookTags([...tagPool, ...derivedTags]).slice(0, 6);
    const category =
      explicitCategory ||
      (typeof CORE.inferBookShelfCategory === "function"
        ? CORE.inferBookShelfCategory(`${title} ${subjects.join(" ")}`, author)
        : "Craft & Reference");

    if (!title && !author && !bestDesc && !coverUrl && !isbn && !publisher && subjects.length === 0) {
      return null;
    }

    return {
      title,
      author,
      publisher,
      isbn,
      year,
      firstPublishYear: year,
      pageCount,
      series,
      seriesIndex,
      subjects,
      tags,
      description: bestDesc,
      coverUrl,
      category,
      workKey,
      sources,
    };
  },

  parseOpenLibrarySearchResult(payload = null, queryTitle = "") {
    const docs = Array.isArray(payload?.docs) ? payload.docs : [];
    if (docs.length === 0) return null;

    const normQ = String(queryTitle || "").trim().toLowerCase();
    let best = docs[0];
    if (normQ) {
      const exact = docs.find((d) => String(d?.title || "").trim().toLowerCase() === normQ);
      if (exact) best = exact;
    }

    const title = String(best.title || "").trim();
    const author = Array.isArray(best.author_name)
      ? best.author_name.filter(Boolean).slice(0, 2).join(", ")
      : String(best.author_name || "").trim();
    const publisher = Array.isArray(best.publisher) ? String(best.publisher[0] || "").trim() : String(best.publisher || "").trim();
    const rawIsbns = Array.isArray(best.isbn) ? best.isbn.map(String) : [];
    const isbn =
      rawIsbns.find((x) => x.replace(/[^0-9]/g, "").length === 13) ||
      rawIsbns.find((x) => x.replace(/[^0-9xX]/g, "").length === 10) ||
      "";
    const subjects = _atNormalizeBookTags(Array.isArray(best.subject) ? best.subject.slice(0, 8) : []);
    const tags = subjects
      .slice(0, 5)
      .map((s) =>
        s
          .toLowerCase()
          .replace(/[^a-z0-9\s-]/g, "")
          .trim()
          .replace(/\s+/g, "-")
      )
      .filter((s) => s.length >= 2 && s.length <= 32);

    const series = Array.isArray(best.series) ? String(best.series[0] || "").trim() : String(best.series || "").trim();
    const firstSent = Array.isArray(best.first_sentence)
      ? String(best.first_sentence[0] || "").trim()
      : typeof best.first_sentence === "string"
      ? best.first_sentence.trim()
      : "";
    const directDesc =
      typeof best.description === "string"
        ? best.description.trim()
        : best.description && typeof best.description.value === "string"
        ? best.description.value.trim()
        : "";
    const description = CORE.cleanBookSummaryText(directDesc || firstSent, 1200);
    const coverId = best.cover_i ? String(best.cover_i).trim() : "";
    const coverUrl = coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : "";
    const workKey = typeof best.key === "string" ? best.key.trim() : "";
    const pageCount = Math.max(0, Math.round(Number(best.number_of_pages_median) || 0));
    const category =
      typeof CORE.inferBookShelfCategory === "function"
        ? CORE.inferBookShelfCategory(`${title} ${subjects.join(" ")}`, author)
        : "Craft & Reference";

    return {
      title,
      author,
      publisher,
      isbn,
      subjects,
      tags,
      series,
      description,
      isFirstSentenceOnly: Boolean(!directDesc && firstSent),
      coverUrl,
      category,
      workKey,
      pageCount,
      year: Number(best.first_publish_year) || null,
      firstPublishYear: Number(best.first_publish_year) || null,
      source: "openlibrary",
    };
  },

  computeReadingAnalytics(books = [], readingState = null, year = null, goal = 12, opts = {}) {
    const targetYear =
      Number.isInteger(Number(year)) && Number(year) >= 1970 ? Number(year) : new Date().getFullYear();
    const yearPrefix = `${targetYear}-`;
    const safeGoal = Math.max(1, Math.round(Number(goal) || 12));
    const list = Array.isArray(books) ? books : [];
    const rs = readingState && typeof readingState === "object" ? readingState : {};
    const rsBooks = rs.books && typeof rs.books === "object" ? rs.books : {};
    const rLog = rs.readingLog && typeof rs.readingLog === "object" ? rs.readingLog : {};

    let finishedTotal = 0;
    let finishedThisYear = 0;
    let readingCount = 0;
    let unreadCount = 0;
    let pausedCount = 0;
    let droppedCount = 0;
    let localCount = 0;
    let ratingSum = 0;
    let ratedCount = 0;
    const seriesKeys = new Set();
    const hlBySlug = new Map();
    const recentFinished = [];

    for (const b of list) {
      if (!b || typeof b !== "object") continue;
      const slug = String(b.slug || b.id || "");
      const st = CORE.normalizeBookStatus(b.status);
      if (st === "finished") {
        finishedTotal++;
        const finDate = String(b.finished_at || b.finishedAt || rsBooks[slug]?.finished_at || b.last_opened || "").trim();
        if (finDate.startsWith(yearPrefix)) finishedThisYear++;
        recentFinished.push({
          slug,
          title: b.title || "Untitled",
          author: b.author || "",
          finished_at: finDate.slice(0, 10),
        });
      } else if (st === "reading") {
        readingCount++;
      } else if (st === "paused") {
        pausedCount++;
      } else if (st === "dropped") {
        droppedCount++;
      } else {
        unreadCount++;
      }

      if (b.downloaded || b.local_path) localCount++;
      const r = Number(b.rating) || 0;
      if (r > 0) {
        ratingSum += Math.min(5, r);
        ratedCount++;
      }
      if (b.series && String(b.series).trim()) {
        seriesKeys.add(String(b.series).trim().toLowerCase());
      }
      if (slug) {
        hlBySlug.set(slug, Math.max(hlBySlug.get(slug) || 0, Number(b.highlights_count) || 0));
      }
    }

    for (const [slug, entry] of Object.entries(rsBooks)) {
      if (!entry || typeof entry !== "object") continue;
      const cnt = Array.isArray(entry.highlights) ? entry.highlights.length : 0;
      hlBySlug.set(slug, Math.max(hlBySlug.get(slug) || 0, cnt));
    }

    let totalHighlights = 0;
    for (const cnt of hlBySlug.values()) totalHighlights += cnt;

    let totalMinutesYear = 0;
    let totalMinutesAll = 0;
    let latestLogDate = "";
    for (const [dateKey, mins] of Object.entries(rLog)) {
      const m = Math.max(0, Math.round(Number(mins) || 0));
      totalMinutesAll += m;
      if (String(dateKey).startsWith(yearPrefix)) totalMinutesYear += m;
      if (m > 0 && String(dateKey) > latestLogDate) latestLogDate = String(dateKey);
    }

    const todayStr =
      String(opts?.todayStr || "").trim() ||
      (typeof window !== "undefined" && window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10));

    let streakDays = 0;
    let todayMin = 0;
    if (typeof CORE.computeReadingStats === "function") {
      const rsStats = CORE.computeReadingStats(rLog, todayStr);
      streakDays = Number(rsStats?.streakDays) || 0;
      todayMin = Number(rsStats?.todayMin) || 0;
    } else {
      todayMin = Math.max(0, Math.round(Number(rLog[todayStr] || 0)));
    }

    recentFinished.sort((a, b) => String(b.finished_at || "").localeCompare(String(a.finished_at || "")));

    return {
      year: targetYear,
      goal: safeGoal,
      finishedTotal,
      finishedThisYear,
      goalPct: Math.min(100, Math.round((finishedThisYear / safeGoal) * 100)),
      readingCount,
      unreadCount,
      pausedCount,
      droppedCount,
      totalBooks: list.length,
      localCount,
      totalHighlights,
      totalMinutesYear,
      totalMinutesAll,
      todayMin,
      streakDays,
      ratedCount,
      avgRating: ratedCount > 0 ? Number((ratingSum / ratedCount).toFixed(1)) : 0,
      seriesCount: seriesKeys.size,
      recentFinished: recentFinished.slice(0, 5),
    };
  },

  sortLibraryBooks(books = [], sortBy = "recent", pinnedSlugs = new Set()) {
    const mode = String(sortBy || "recent").toLowerCase();
    const list = (Array.isArray(books) ? books : []).slice();
    if (mode === "recent" || mode === "last-read" || mode === "last_read") {
      return CORE.sortContinueReadingBooks(list);
    }
    if (mode === "rating") {
      return list.sort(
        (a, b) =>
          (Number(b.rating) || 0) - (Number(a.rating) || 0) ||
          (Number(b.progress) || 0) - (Number(a.progress) || 0) ||
          String(a.title || "").localeCompare(String(b.title || ""))
      );
    }
    if (mode === "series") {
      return list.sort((a, b) => {
        const sa = String(a.series || "").trim();
        const sb = String(b.series || "").trim();
        if (sa && !sb) return -1;
        if (!sa && sb) return 1;
        if (sa && sb) {
          const cmp = sa.localeCompare(sb);
          if (cmp !== 0) return cmp;
          const ia = _atCleanSeriesIndex(a.seriesIndex);
          const ib = _atCleanSeriesIndex(b.seriesIndex);
          if (ia !== null && ib !== null && ia !== ib) return ia - ib;
          if (ia !== null && ib === null) return -1;
          if (ia === null && ib !== null) return 1;
        }
        return String(a.title || "").localeCompare(String(b.title || ""));
      });
    }
    if (typeof CORE.sortBooksCatalog === "function") {
      return CORE.sortBooksCatalog(list, mode, pinnedSlugs);
    }
    return list;
  },

  toggleCustomShelfMembership(customShelves = {}, shelfName = "", slug = "", forceState = null) {
    const cleanShelf = String(shelfName || "").trim();
    const cleanSlug = String(slug || "").trim();
    const next = Object.assign({}, customShelves && typeof customShelves === "object" ? customShelves : {});
    if (!cleanShelf || !cleanSlug) return next;
    const prevList = Array.isArray(next[cleanShelf]) ? next[cleanShelf].map(String) : [];
    const has = prevList.includes(cleanSlug);
    const want = forceState === null || forceState === undefined ? !has : Boolean(forceState);
    if (want && !has) {
      next[cleanShelf] = [...prevList, cleanSlug];
    } else if (!want && has) {
      next[cleanShelf] = prevList.filter((s) => s !== cleanSlug);
    } else if (!Array.isArray(next[cleanShelf])) {
      next[cleanShelf] = prevList;
    }
    return next;
  },

  normalizeBookSearchQuery(rawQuery = "") {
    const raw = String(rawQuery || "").trim();
    const strippedPrefix = raw.replace(/^isbn(?:-?(?:10|13))?\s*[:#]?\s*/i, "").trim();
    const looksLikeIsbn = Boolean(strippedPrefix) && /^[0-9xX\s-]+$/.test(strippedPrefix);
    const isbn = looksLikeIsbn ? _atCleanIsbn(strippedPrefix) : "";
    const clean = (isbn ? strippedPrefix : raw).replace(/\s+/g, " ").trim();
    return { raw, clean, isbn };
  },

  parseItunesBookSearchResults(itunesJson = null) {
    const out = [];
    const results = Array.isArray(itunesJson?.results) ? itunesJson.results : [];
    for (const r of results) {
      if (!r || typeof r !== "object") continue;
      if (r.kind && !/book/i.test(String(r.kind))) continue;
      const title = String(r.trackName || r.collectionName || "").replace(/\s+/g, " ").trim();
      if (!title) continue;
      const author = String(r.artistName || "").replace(/\s+/g, " ").trim();
      const ym = String(r.releaseDate || "").match(/^(\d{4})/);
      const year = ym ? Number(ym[1]) : null;
      const rawArt = String(r.artworkUrl100 || r.artworkUrl60 || "").trim();
      const coverUrl = rawArt
        ? rawArt
            .replace(/^http:\/\//i, "https://")
            .replace(/\/\d+x\d+bb\.(jpg|jpeg|png|webp)(\?.*)?$/i, "/600x600bb.$1$2")
        : "";
      let isbn = _atCleanIsbn(r.isbn || "");
      if (!isbn && rawArt) {
        const m = rawArt.match(/\/(97[89]\d{10})(?:\.|\/|$)/);
        if (m && _atIsValidIsbn13(m[1])) isbn = m[1];
      }
      const description = CORE.cleanBookSummaryText(r.description || "", 1200);
      const rawGenres = Array.isArray(r.genres) ? r.genres.map((g) => String(g || "").trim()).filter(Boolean) : [];
      const specificGenres = rawGenres.filter((g) => g.toLowerCase() !== "books");
      const subjects = _atNormalizeBookTags((specificGenres.length > 0 ? specificGenres : rawGenres).slice(0, 8));
      out.push({
        title,
        author,
        year,
        isbn,
        coverUrl,
        description,
        subjects,
        pageCount: 0,
        publisher: "",
        workKey: "",
        source: "applebooks",
      });
    }
    return out;
  },

  parseOpenLibraryIsbnBooksResult(olBooksJson = null) {
    const out = [];
    if (!olBooksJson || typeof olBooksJson !== "object" || Array.isArray(olBooksJson)) return out;
    for (const [bibKey, entry] of Object.entries(olBooksJson)) {
      if (!entry || typeof entry !== "object") continue;
      const title = String(entry.title || "").replace(/\s+/g, " ").trim();
      if (!title) continue;
      const author = Array.isArray(entry.authors)
        ? entry.authors
            .map((a) => String(typeof a === "string" ? a : a?.name || "").trim())
            .filter(Boolean)
            .slice(0, 2)
            .join(", ")
        : "";
      const ym = String(entry.publish_date || "").match(/\b(1\d{3}|20\d{2}|2100)\b/);
      const year = ym ? Number(ym[1]) : null;
      const ids = entry.identifiers && typeof entry.identifiers === "object" ? entry.identifiers : {};
      const isbn13 = Array.isArray(ids.isbn_13) ? _atCleanIsbn(ids.isbn_13[0] || "") : "";
      const isbn10 = Array.isArray(ids.isbn_10) ? _atCleanIsbn(ids.isbn_10[0] || "") : "";
      const keyIsbn = _atCleanIsbn(String(bibKey || "").replace(/^ISBN:/i, ""));
      const isbn = isbn13 || isbn10 || keyIsbn || "";
      const cov = entry.cover && typeof entry.cover === "object" ? entry.cover : {};
      const coverUrl = String(cov.large || cov.medium || cov.small || "")
        .trim()
        .replace(/^http:\/\//i, "https://");
      const rawNotes =
        typeof entry.notes === "string"
          ? entry.notes
          : entry.notes && typeof entry.notes.value === "string"
          ? entry.notes.value
          : Array.isArray(entry.excerpts) && entry.excerpts[0]?.text
          ? String(entry.excerpts[0].text)
          : "";
      const description = CORE.cleanBookSummaryText(rawNotes, 1200);
      const subjects = _atNormalizeBookTags(
        Array.isArray(entry.subjects)
          ? entry.subjects.map((s) => (typeof s === "string" ? s : s?.name || "")).slice(0, 8)
          : []
      );
      const pageCount = Math.max(0, Math.round(Number(entry.number_of_pages) || 0));
      const publisher = Array.isArray(entry.publishers)
        ? String(typeof entry.publishers[0] === "string" ? entry.publishers[0] : entry.publishers[0]?.name || "").trim()
        : "";
      const workKey =
        Array.isArray(entry.works) && typeof entry.works[0]?.key === "string" ? entry.works[0].key.trim() : "";
      out.push({
        title,
        author,
        year,
        isbn,
        coverUrl,
        description,
        subjects,
        pageCount,
        publisher,
        workKey,
        source: "openlibrary",
      });
    }
    return out;
  },

  parseCrossrefBookSearchResults(crJson = null) {
    const out = [];
    const items = Array.isArray(crJson?.message?.items) ? crJson.message.items : [];
    for (const it of items) {
      if (!it || typeof it !== "object") continue;
      const rawTitle = Array.isArray(it.title) ? it.title[0] : it.title;
      const title = String(rawTitle || "").replace(/\s+/g, " ").trim();
      if (!title) continue;
      const author = Array.isArray(it.author)
        ? it.author
            .map((a) => [a?.given, a?.family].filter(Boolean).join(" ").trim() || String(a?.name || "").trim())
            .filter(Boolean)
            .slice(0, 2)
            .join(", ")
        : "";
      const dateParts =
        it["published-print"]?.["date-parts"]?.[0] ||
        it["published-online"]?.["date-parts"]?.[0] ||
        it.issued?.["date-parts"]?.[0] ||
        it.created?.["date-parts"]?.[0] ||
        [];
      const rawYear = Number(dateParts[0]) || 0;
      const year = Number.isFinite(rawYear) && rawYear >= 1 && rawYear <= 2100 ? Math.round(rawYear) : null;
      const rawIsbns = Array.isArray(it.ISBN) ? it.ISBN.map(_atCleanIsbn).filter(Boolean) : [];
      const isbn = rawIsbns.find((x) => x.length === 13) || rawIsbns.find((x) => x.length === 10) || "";
      const description = CORE.cleanBookSummaryText(it.abstract || "", 1200);
      const subjects = _atNormalizeBookTags(Array.isArray(it.subject) ? it.subject.slice(0, 8) : []);
      const publisher = String(it.publisher || "").trim();
      out.push({
        title,
        author,
        year,
        isbn,
        coverUrl: "",
        description,
        subjects,
        pageCount: 0,
        publisher,
        workKey: "",
        source: "crossref",
      });
    }
    return out;
  },

  parseWikipediaBookSearchResults(wikiJson = null) {
    const out = [];
    const rawPages = wikiJson?.query?.pages;
    if (rawPages && typeof rawPages === "object") {
      const pages = (Array.isArray(rawPages) ? rawPages : Object.values(rawPages))
        .filter((p) => p && typeof p === "object" && p.title)
        .sort((a, b) => (Number(a.index) || 999) - (Number(b.index) || 999));
      for (const p of pages) {
        const rawTitle = String(p.title || "").trim();
        if (!rawTitle || /disambiguation/i.test(rawTitle)) continue;
        const cleanTitle = rawTitle
          .replace(/\s*\((?:novel|book|novella|memoir|non-fiction book|essay|poem|play|treatise)\)\s*$/i, "")
          .trim();
        if (!cleanTitle) continue;
        const extract = CORE.cleanBookSummaryText(p.extract || "", 1200);
        if (!extract || /\bmay refer to:/i.test(extract)) continue;
        const ym = extract.match(/\b(1[0-9]{3}|20[0-2][0-9])\b/);
        const year = ym ? Number(ym[1]) : null;
        const coverUrl = String(p.thumbnail?.source || "")
          .trim()
          .replace(/^http:\/\//i, "https://");
        out.push({
          title: cleanTitle,
          author: "",
          year,
          isbn: "",
          coverUrl,
          description: extract,
          subjects: [],
          pageCount: 0,
          publisher: "",
          workKey: "",
          source: "wikipedia",
        });
      }
      return out;
    }
    const searchList = Array.isArray(wikiJson?.query?.search) ? wikiJson.query.search : [];
    for (const s of searchList) {
      const rawTitle = String(s?.title || "").trim();
      if (!rawTitle || /disambiguation/i.test(rawTitle)) continue;
      const cleanTitle = rawTitle
        .replace(/\s*\((?:novel|book|novella|memoir|non-fiction book|essay|poem|play|treatise)\)\s*$/i, "")
        .trim();
      if (!cleanTitle) continue;
      const description = CORE.cleanBookSummaryText(s.snippet || "", 1200);
      out.push({
        title: cleanTitle,
        author: "",
        year: null,
        isbn: "",
        coverUrl: "",
        description,
        subjects: [],
        pageCount: 0,
        publisher: "",
        workKey: "",
        source: "wikipedia",
      });
    }
    return out;
  },

  parseBookApiSearchResults(olJson = null, gbJson = null, extra = null) {
    const extraObj =
      extra && typeof extra === "object"
        ? Array.isArray(extra.results)
          ? { itunesJson: extra }
          : extra
        : {};
    const olIsbnItems = extraObj.olIsbnJson ? CORE.parseOpenLibraryIsbnBooksResult(extraObj.olIsbnJson) : [];
    const appleItems = extraObj.itunesJson ? CORE.parseItunesBookSearchResults(extraObj.itunesJson) : [];
    const crossrefItems = extraObj.crossrefJson ? CORE.parseCrossrefBookSearchResults(extraObj.crossrefJson) : [];
    const wikiItems = extraObj.wikiJson ? CORE.parseWikipediaBookSearchResults(extraObj.wikiJson) : [];

    const olItems = [];
    const olDocs = Array.isArray(olJson?.docs) ? olJson.docs : [];
    for (const d of olDocs) {
      if (!d || typeof d !== "object") continue;
      const title = String(d.title || "").replace(/\s+/g, " ").trim();
      if (!title) continue;
      const author = Array.isArray(d.author_name)
        ? d.author_name.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 2).join(", ")
        : String(d.author_name || "").trim();
      const rawYear = Number(d.first_publish_year) || (Array.isArray(d.publish_year) ? Number(d.publish_year[0]) : 0);
      const year = Number.isFinite(rawYear) && rawYear >= 1 && rawYear <= 2100 ? Math.round(rawYear) : null;
      const rawIsbns = Array.isArray(d.isbn) ? d.isbn.map(_atCleanIsbn).filter(Boolean) : [];
      const isbn = rawIsbns.find((x) => x.length === 13) || rawIsbns.find((x) => x.length === 10) || "";
      const coverId = d.cover_i ? String(d.cover_i).trim() : "";
      const coverUrl = coverId ? `https://covers.openlibrary.org/b/id/${coverId}-L.jpg` : "";
      const firstSent = Array.isArray(d.first_sentence)
        ? String(d.first_sentence[0] || "").trim()
        : typeof d.first_sentence === "string"
        ? d.first_sentence.trim()
        : "";
      const rawDesc =
        typeof d.description === "string"
          ? d.description
          : d.description && typeof d.description.value === "string"
          ? d.description.value
          : firstSent;
      const description = CORE.cleanBookSummaryText(rawDesc || "", 1200);
      const subjects = _atNormalizeBookTags(Array.isArray(d.subject) ? d.subject.slice(0, 8) : []);
      const pageCount = Math.max(0, Math.round(Number(d.number_of_pages_median) || 0));
      const publisher = Array.isArray(d.publisher)
        ? String(d.publisher[0] || "").trim()
        : String(d.publisher || "").trim();
      const workKey = typeof d.key === "string" ? d.key.trim() : "";
      olItems.push({
        title,
        author,
        year,
        isbn,
        coverUrl,
        description,
        subjects,
        pageCount,
        publisher,
        workKey,
        source: "openlibrary",
      });
    }

    const gbItems = [];
    const gbVolumes = Array.isArray(gbJson?.items) ? gbJson.items : [];
    for (const item of gbVolumes) {
      const vi = item && typeof item === "object" ? item.volumeInfo : null;
      if (!vi || typeof vi !== "object") continue;
      const title = String(vi.title || "").replace(/\s+/g, " ").trim();
      if (!title) continue;
      const author = Array.isArray(vi.authors)
        ? vi.authors.map((x) => String(x || "").trim()).filter(Boolean).slice(0, 2).join(", ")
        : "";
      const ym = String(vi.publishedDate || "").match(/^(\d{4})/);
      const year = ym ? Number(ym[1]) : null;
      const ids = Array.isArray(vi.industryIdentifiers) ? vi.industryIdentifiers : [];
      const isbn13 = ids.find((x) => x && x.type === "ISBN_13")?.identifier || "";
      const isbn10 = ids.find((x) => x && x.type === "ISBN_10")?.identifier || "";
      const isbn = _atCleanIsbn(isbn13) || _atCleanIsbn(isbn10) || "";
      const links = vi.imageLinks && typeof vi.imageLinks === "object" ? vi.imageLinks : {};
      const rawThumb = String(links.large || links.medium || links.thumbnail || links.smallThumbnail || "").trim();
      const coverUrl = rawThumb
        ? rawThumb.replace(/^http:\/\//i, "https://").replace(/&edge=curl/gi, "")
        : "";
      const description = CORE.cleanBookSummaryText(vi.description || "", 1200);
      const subjects = _atNormalizeBookTags(Array.isArray(vi.categories) ? vi.categories.slice(0, 8) : []);
      const pageCount = Math.max(0, Math.round(Number(vi.pageCount) || 0));
      const publisher = String(vi.publisher || "").trim();
      gbItems.push({
        title,
        author,
        year,
        isbn,
        coverUrl,
        description,
        subjects,
        pageCount,
        publisher,
        workKey: "",
        source: "googlebooks",
      });
    }

    // Exact ISBN hits surface first, then interleave Open Library, Google Books, Apple Books & Crossref so top relevance merges cleanly
    const interleaved = [...olIsbnItems];
    const maxLen = Math.max(olItems.length, gbItems.length, appleItems.length, crossrefItems.length);
    for (let i = 0; i < maxLen; i++) {
      if (i < olItems.length) interleaved.push(olItems[i]);
      if (i < gbItems.length) interleaved.push(gbItems[i]);
      if (i < appleItems.length) interleaved.push(appleItems[i]);
      if (i < crossrefItems.length) interleaved.push(crossrefItems[i]);
    }
    if (wikiItems.length > 0) interleaved.push(...wikiItems);

    const deduped = [];
    const byIsbn = new Map();

    const authorsCompatible = (a1, a2, requireBoth = false) => {
      const t1 = _atBookSimilarityTokens(a1);
      const t2 = _atBookSimilarityTokens(a2);
      if (t1.length === 0 || t2.length === 0) return !requireBoth;
      const set2 = new Set(t2);
      return t1.some((tk) => set2.has(tk));
    };

    const mergeInto = (target, incoming) => {
      if (!target.coverUrl && incoming.coverUrl) target.coverUrl = incoming.coverUrl;
      if (incoming.description && incoming.description.length > (target.description || "").length) {
        target.description = incoming.description;
      }
      if (!target.isbn && incoming.isbn) target.isbn = incoming.isbn;
      if (!target.year && incoming.year) target.year = incoming.year;
      if (!target.pageCount && incoming.pageCount) target.pageCount = incoming.pageCount;
      if (!target.author && incoming.author) target.author = incoming.author;
      if (!target.publisher && incoming.publisher) target.publisher = incoming.publisher;
      if (!target.workKey && incoming.workKey) target.workKey = incoming.workKey;
      if (Array.isArray(incoming.subjects) && incoming.subjects.length > 0) {
        target.subjects = _atNormalizeBookTags([...(target.subjects || []), ...incoming.subjects]).slice(0, 8);
      }
      if (target.isbn && !byIsbn.has(target.isbn)) byIsbn.set(target.isbn, target);
    };

    for (const item of interleaved) {
      let existing = item.isbn ? byIsbn.get(item.isbn) || null : null;
      if (!existing) {
        const normT = _atNormalizeBookCompare(item.title);
        const primaryT = _atPrimaryBookTitleKey(item.title);
        if (normT) {
          existing =
            deduped.find((prev) => {
              const prevNorm = _atNormalizeBookCompare(prev.title);
              if (prevNorm === normT && authorsCompatible(prev.author, item.author, false)) return true;
              if (primaryT.length >= 4 && _atPrimaryBookTitleKey(prev.title) === primaryT && authorsCompatible(prev.author, item.author, true)) {
                return true;
              }
              return false;
            }) || null;
        }
      }
      if (existing) {
        mergeInto(existing, item);
        continue;
      }
      const record = Object.assign({}, item);
      deduped.push(record);
      if (record.isbn) byIsbn.set(record.isbn, record);
    }

    return deduped;
  },

  suggestMatchingVaultNotes(book, mdPaths = [], limit = 6) {
    const cap = Math.max(1, Math.min(50, Math.round(Number(limit) || 6)));
    const bObj = typeof book === "string" ? { title: book, author: "" } : book && typeof book === "object" ? book : {};
    const bookTitle = String(bObj.title || bObj.basename || "").trim();
    const bookAuthor = String(bObj.author || "").trim();
    const normBookTitle = _atNormalizeBookCompare(bookTitle);
    const titleTokens = _atBookSimilarityTokens(bookTitle);
    const authorTokens = _atBookSimilarityTokens(bookAuthor);
    if (!normBookTitle && titleTokens.length === 0 && authorTokens.length === 0) return [];

    const scored = [];
    const seenPaths = new Set();

    for (const rawItem of Array.isArray(mdPaths) ? mdPaths : []) {
      const p = _atNormalizeVaultPath(typeof rawItem === "string" ? rawItem : rawItem?.path || "");
      if (!p || !/\.md$/i.test(p)) continue;
      const lower = p.toLowerCase();
      if (
        seenPaths.has(lower) ||
        lower.startsWith(".obsidian/") ||
        lower.startsWith(".trash/") ||
        lower.startsWith("3-resources/integrations/synced/")
      ) {
        continue;
      }
      seenPaths.add(lower);

      const fileName = p.split("/").pop() || "";
      const basename =
        typeof rawItem === "object" && rawItem?.basename ? String(rawItem.basename) : fileName.replace(/\.md$/i, "");
      if (basename.toLowerCase() === "my bookshelf" && normBookTitle !== "mybookshelf") continue;

      const dashParts = basename.split(/\s+[—–-]\s+/);
      const noteTitlePart =
        typeof rawItem === "object" && rawItem?.title ? String(rawItem.title) : dashParts[0] || basename;
      const noteAuthorPart =
        typeof rawItem === "object" && rawItem?.author
          ? String(rawItem.author)
          : dashParts.length > 1
          ? dashParts.slice(1).join(" ")
          : "";

      const normNoteBase = _atNormalizeBookCompare(basename);
      const normNoteTitle = _atNormalizeBookCompare(noteTitlePart);
      const noteTitleTokens = _atBookSimilarityTokens(noteTitlePart);
      const noteAllTokens = new Set(_atBookSimilarityTokens(`${basename} ${noteTitlePart} ${noteAuthorPart}`));

      let score = 0;

      if (normBookTitle && (normBookTitle === normNoteTitle || normBookTitle === normNoteBase)) {
        score += 100;
      } else if (normBookTitle.length >= 4 && normNoteTitle.length >= 4) {
        if (normBookTitle.includes(normNoteTitle) || normNoteTitle.includes(normBookTitle)) {
          const ratio = Math.min(normBookTitle.length, normNoteTitle.length) / Math.max(normBookTitle.length, normNoteTitle.length);
          score += Math.round(58 * ratio);
        }
      }

      if (titleTokens.length > 0) {
        let matched = 0;
        for (const tk of titleTokens) {
          if (noteAllTokens.has(tk)) matched++;
        }
        if (matched > 0) {
          const recall = matched / titleTokens.length;
          const unionSize = new Set([...titleTokens, ...noteTitleTokens]).size || 1;
          const jaccard = matched / unionSize;
          score += Math.round(recall * 42 + jaccard * 24);
        }
      }

      if (authorTokens.length > 0 && score > 0) {
        let authorMatched = 0;
        for (const ak of authorTokens) {
          if (noteAllTokens.has(ak)) authorMatched++;
        }
        if (authorMatched > 0) {
          score += Math.round((authorMatched / authorTokens.length) * 32);
        }
      } else if (authorTokens.length > 0 && titleTokens.length === 0) {
        let authorMatched = 0;
        for (const ak of authorTokens) {
          if (noteAllTokens.has(ak)) authorMatched++;
        }
        if (authorMatched > 0) score += Math.round((authorMatched / authorTokens.length) * 40);
      }

      if (score > 0 && /(^|\/)books\//i.test(lower)) {
        score += 8;
      }

      if (score > 0) {
        scored.push({ path: p, basename, score });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.path.length - b.path.length || a.basename.localeCompare(b.basename));
    return scored.slice(0, cap);
  },

  suggestMatchingBookFiles(book, bookFilePaths = [], limit = 6) {
    const cap = Math.max(1, Math.min(50, Math.round(Number(limit) || 6)));
    const bObj = typeof book === "string" ? { title: book, author: "" } : book && typeof book === "object" ? book : {};
    const bookTitle = String(bObj.title || bObj.basename || "").trim();
    const bookAuthor = String(bObj.author || "").trim();
    const bookSlug = String(bObj.slug || "").trim().toLowerCase();
    const slugHash = bookSlug.includes("-") ? bookSlug.split("-").pop() : "";
    const normBookTitle = _atNormalizeBookCompare(bookTitle);
    const titleTokens = _atBookSimilarityTokens(bookTitle);
    const authorTokens = _atBookSimilarityTokens(bookAuthor);
    if (!normBookTitle && titleTokens.length === 0 && authorTokens.length === 0 && !bookSlug) return [];

    const scored = [];
    const seenPaths = new Set();

    for (const rawItem of Array.isArray(bookFilePaths) ? bookFilePaths : []) {
      const p = _atNormalizeVaultPath(typeof rawItem === "string" ? rawItem : rawItem?.path || "");
      if (!p) continue;
      const extMatch = p.match(_AT_BOOK_FILE_EXT_RE);
      if (!extMatch) continue;
      const rawExt = extMatch[1].toLowerCase();
      if (rawExt === "md" && !_atIsDiscoverableMarkdownBook(p, rawItem, {})) continue;
      const lower = p.toLowerCase();
      if (seenPaths.has(lower) || lower.startsWith(".obsidian/") || lower.startsWith(".trash/")) continue;
      seenPaths.add(lower);

      const format = _atNormalizeBookFormatBadge(rawExt);
      const fileName = p.split("/").pop() || "";
      const basename =
        typeof rawItem === "object" && rawItem?.basename
          ? String(rawItem.basename)
          : fileName.replace(_AT_BOOK_FILE_EXT_RE, "");
      const fileSlug = CORE.slugifyBookKey(basename);
      const fnMeta = CORE.parseBookFilenameMeta(basename);

      const normFileTitle = _atNormalizeBookCompare(fnMeta.title || basename);
      const normRawStem = _atNormalizeBookCompare(basename.replace(/-[0-9a-f]{6}$/i, ""));
      const fileTitleTokens = _atBookSimilarityTokens(fnMeta.title || basename);
      const fileAllTokens = new Set(_atBookSimilarityTokens(`${basename} ${fnMeta.title} ${fnMeta.author}`));

      let score = 0;

      if (bookSlug && fileSlug === bookSlug) {
        score += 130;
      } else if (slugHash && /^[0-9a-f]{6}$/i.test(slugHash) && fileSlug.endsWith(`-${slugHash}`)) {
        score += 115;
      }

      if (normBookTitle && (normBookTitle === normFileTitle || normBookTitle === normRawStem)) {
        score += 100;
      } else if (normBookTitle.length >= 4 && normFileTitle.length >= 4) {
        if (normBookTitle.includes(normFileTitle) || normFileTitle.includes(normBookTitle)) {
          const ratio = Math.min(normBookTitle.length, normFileTitle.length) / Math.max(normBookTitle.length, normFileTitle.length);
          score += Math.round(58 * ratio);
        }
      }

      if (titleTokens.length > 0) {
        let matched = 0;
        for (const tk of titleTokens) {
          if (fileAllTokens.has(tk)) matched++;
        }
        if (matched > 0) {
          const recall = matched / titleTokens.length;
          const unionSize = new Set([...titleTokens, ...fileTitleTokens]).size || 1;
          const jaccard = matched / unionSize;
          score += Math.round(recall * 45 + jaccard * 25);
        }
      }

      if (authorTokens.length > 0 && score > 0) {
        let authorMatched = 0;
        for (const ak of authorTokens) {
          if (fileAllTokens.has(ak)) authorMatched++;
        }
        if (authorMatched > 0) {
          score += Math.round((authorMatched / authorTokens.length) * 30);
        }
      }

      if (score > 0) {
        if (format === "EPUB") score += 2;
        scored.push({ path: p, basename, format, score });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.basename.localeCompare(b.basename));
    return scored.slice(0, cap);
  },

  formatBookDownloadError(errMsg = "", bookTitle = "") {
    const title = String(bookTitle || "this book").trim().slice(0, 60) || "this book";
    const raw = String(errMsg || "").trim();
    if (/permission denied|publickey|host key verification|no such identity|authentication failed/i.test(raw)) {
      return `Could not fetch "${title}" from homelab (SSH key not set up on this device) — attach a local EPUB/PDF in Book Details instead.`;
    }
    if (/set homelab ssh target|missing --ssh/i.test(raw)) {
      return `Homelab SSH isn't configured on this device — attach a local EPUB/PDF for "${title}" in Book Details instead.`;
    }
    if (/timed out|timeout|connection refused|could not resolve|network is unreachable|no route to host/i.test(raw)) {
      return `Could not reach homelab to download "${title}" — attach a local EPUB/PDF in Book Details or try again when connected.`;
    }
    if (/not found|no such file|has no remote_path/i.test(raw)) {
      return `"${title}" is not available on the homelab server — attach a local EPUB/PDF in Book Details instead.`;
    }
    // Never surface a raw Python traceback to the user
    const lines = raw
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((l) => l.trim())
      .filter((l) => l && !/^traceback\s*\(/i.test(l) && !/^file\s+".+",\s*line\s+\d+/i.test(l));
    let tail = lines[lines.length - 1] || "remote fetch failed";
    tail = tail.replace(/^(?:ERROR|RuntimeError|ValueError|KeyError|FileNotFoundError|OSError)\s*:\s*/i, "").trim();
    if (tail.length > 120) tail = `${tail.slice(0, 117)}…`;
    return `Could not fetch "${title}" from homelab (${tail || "remote fetch failed"}) — attach a local EPUB/PDF in Book Details instead.`;
  },

  BOOK_COLOR_PALETTE: AT_BOOK_COLOR_PALETTE,
  sanitizeBookColor: _atSanitizeBookColor,

  rankBooksForFileLink(probe = null, books = [], vaultNotes = [], query = "", limit = 8) {
    const cap = Math.max(1, Math.min(40, Math.round(Number(limit) || 8)));
    const qRaw = String(query || "").trim().toLowerCase();
    const qToks = qRaw ? qRaw.split(/\s+/).filter(Boolean) : [];
    const pObj = typeof probe === "string" ? CORE.parseBookFilenameMeta(probe) : probe && typeof probe === "object" ? probe : null;
    const pNorm = _atNormalizeBookCompare(pObj?.title || "");
    const pToks = _atBookSimilarityTokens(pObj?.title || "");
    const pAuth = _atBookSimilarityTokens(pObj?.author || "");

    const scoreProbe = (t, a, ex) => {
      if (!pNorm && !pToks.length && !pAuth.length) return 0;
      const cn = _atNormalizeBookCompare(t), ct = _atBookSimilarityTokens(t), ca = new Set(_atBookSimilarityTokens(`${t} ${a} ${ex}`));
      let s = pNorm && cn === pNorm ? 110 : pNorm.length >= 4 && cn.length >= 4 && (pNorm.includes(cn) || cn.includes(pNorm))
        ? Math.round(62 * (Math.min(pNorm.length, cn.length) / Math.max(pNorm.length, cn.length))) : 0;
      const h = pToks.filter((k) => ca.has(k)).length;
      if (h) s += Math.round((h / pToks.length) * 44 + (h / (new Set([...pToks, ...ct]).size || 1)) * 24);
      if (s && pAuth.length) s += Math.round((pAuth.filter((k) => ca.has(k)).length / pAuth.length) * 30);
      return s;
    };
    const scoreQ = (t, a, ex) => {
      if (!qRaw) return 0;
      const tl = String(t || "").toLowerCase(), hay = `${t} ${a} ${ex}`.toLowerCase();
      if (!hay.includes(qRaw) && !qToks.every((k) => hay.includes(k))) return -1;
      return 40 + (tl === qRaw ? 90 : tl.startsWith(qRaw) ? 55 : tl.includes(qRaw) ? 30 : 0);
    };

    const linked = new Set(), out = [];
    for (const b of Array.isArray(books) ? books : []) {
      if (!b || typeof b !== "object" || b.hidden) continue;
      const np = _atNormalizeVaultPath(b.vault_note_path || "");
      if (np) linked.add(np.toLowerCase());
      const hasFile = Boolean(b.downloaded || b.local_path || b.local_epub_path);
      const qs = scoreQ(b.title || "", b.author || "", `${b.category || ""} ${b.series || ""} ${np}`);
      if (qs < 0) continue;
      const ms = scoreProbe(b.title || "", b.author || "", np);
      out.push({
        kind: "book", id: `book:${b.slug}`, slug: b.slug, title: b.title || b.slug,
        subtitle: [b.author, b.category].filter(Boolean).join(" · "),
        hasFile, unlinked: !hasFile, format: hasFile ? _atNormalizeBookFormatBadge(b.format || "EPUB") : "NO FILE",
        isMatch: ms >= 45, matchScore: ms, score: qs + ms + (!hasFile ? (qRaw ? 22 : 34) : 0), book: b, notePath: np,
      });
    }
    for (const n of Array.isArray(vaultNotes) ? vaultNotes : []) {
      const p = _atNormalizeVaultPath(typeof n === "string" ? n : n?.path || "");
      const low = p.toLowerCase();
      if (!p || !/\.md$/i.test(p) || linked.has(low) || /(?:^|\/)my bookshelf\.md$/i.test(low)) continue;
      const base = typeof n === "object" && n?.basename ? String(n.basename) : (p.split("/").pop() || "").replace(/\.md$/i, "");
      const qs = scoreQ(base, "", p);
      if (qs < 0) continue;
      const ms = scoreProbe(base, "", p), inBk = /(^|\/)books\//i.test(low);
      if (!qRaw && !ms && !inBk) continue;
      out.push({
        kind: "note", id: `note:${p}`, slug: "", title: base, subtitle: p,
        hasFile: false, unlinked: true, format: "NOTE",
        isMatch: ms >= 45, matchScore: ms, score: qs + ms + (inBk ? 18 : 0), book: null, notePath: p,
      });
    }
    out.sort((a, b) => b.score - a.score || (a.unlinked === b.unlinked ? 0 : a.unlinked ? -1 : 1) || a.title.localeCompare(b.title));
    return out.slice(0, cap);
  },

  extractNotePreviewMeta(rawMd = "", fallbackTitle = "") {
    const md = String(rawMd || "").replace(/\r\n/g, "\n");
    let body = md, author = "", shelf = "";
    if (md.startsWith("---\n")) {
      const end = md.indexOf("\n---", 4);
      if (end > 0) {
        const fm = md.slice(4, end);
        body = md.slice(end + 4);
        author = (fm.match(/^author\s*:\s*(.+)$/m)?.[1] || "").replace(/^[\[\s"']+|[\]\s"']+$/g, "").trim();
        shelf = (fm.match(/^(?:shelf|status)\s*:\s*(.+)$/m)?.[1] || "").replace(/^["']+|["']+$/g, "").trim();
      }
    }
    const dm = body.match(/^##\s+Description[ \t]*(?:\n|$)([\s\S]*?)(?=^#{1,6}\s+|$(?![\s\S]))/m);
    const clean = (dm ? dm[1] : body)
      .replace(/^#{1,6}\s+.*$/gm, "").replace(/^>\s*/gm, "").replace(/^\s*[-*]\s*\[[ xX]\]\s+.*$/gm, "")
      .replace(/!\[\[[^\]]+\]\]/g, "").replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => b || a).trim();
    return {
      title: String(fallbackTitle || "").trim(), author, shelf,
      excerpt: CORE.cleanBookSummaryText(clean, 220),
      quoteLines: (body.match(/^>\s+\S+/gm) || []).length,
      openActions: (body.match(/^\s*[-*]\s*\[ \]\s+\S+/gm) || []).length,
      wordCount: body.trim() ? body.trim().split(/\s+/).length : 0,
    };
  },
});
