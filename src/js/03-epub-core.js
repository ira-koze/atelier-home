const EPUB_SAFE_ELEMENTS = [
  "p", "div", "section", "article", "aside", "header", "footer", "main", "nav",
  "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "pre", "code", "hr", "br",
  "ul", "ol", "li", "dl", "dt", "dd", "figure", "figcaption", "table", "thead",
  "tbody", "tfoot", "tr", "th", "td", "caption", "span", "em", "strong", "b",
  "i", "u", "s", "small", "sub", "sup", "mark", "abbr", "cite", "q", "a", "img",
];
const EPUB_SAFE_ATTRS = [
  "id", "class", "href", "src", "alt", "title", "colspan", "rowspan",
  "data-epub-src", "data-epub-href", "data-hl-id",
];

const EPUB_CORE = {
  resolveZipPath(baseDir, relHref) {
    if (!relHref) return "";
    const clean = String(relHref).split("#")[0].split("?")[0].trim();
    if (!clean) return "";
    if (/^[a-z]+:/i.test(clean)) return clean;
    const combined = clean.startsWith("/") ? clean.slice(1) : (baseDir ? `${baseDir}/${clean}` : clean);
    const parts = [];
    for (const seg of combined.split("/")) {
      if (!seg || seg === ".") continue;
      if (seg === "..") parts.pop();
      else parts.push(seg);
    }
    return parts.join("/");
  },

  dirname(p) {
    const idx = String(p || "").lastIndexOf("/");
    return idx > -1 ? p.slice(0, idx) : "";
  },

  parseZipEntries(inputBytes) {
    const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    // Locate End of Central Directory signature 0x06054b50 from tail
    let eocdOffset = -1;
    const minOff = Math.max(0, bytes.byteLength - 65557);
    for (let i = bytes.byteLength - 22; i >= minOff; i--) {
      if (view.getUint32(i, true) === 0x06054b50) {
        eocdOffset = i;
        break;
      }
    }
    if (eocdOffset < 0) throw new Error("Invalid EPUB/ZIP archive (EOCD not found).");

    const totalEntries = view.getUint16(eocdOffset + 10, true);
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    const dec = new TextDecoder("utf-8");
    const entries = new Map();

    let ptr = cdOffset;
    for (let i = 0; i < totalEntries && ptr + 46 <= bytes.byteLength; i++) {
      if (view.getUint32(ptr, true) !== 0x02014b50) break;
      const compression = view.getUint16(ptr + 10, true);
      const compSize = view.getUint32(ptr + 20, true);
      const uncompSize = view.getUint32(ptr + 24, true);
      const nameLen = view.getUint16(ptr + 28, true);
      const extraLen = view.getUint16(ptr + 30, true);
      const commentLen = view.getUint16(ptr + 32, true);
      const localHeaderOffset = view.getUint32(ptr + 42, true);
      const name = dec.decode(bytes.subarray(ptr + 46, ptr + 46 + nameLen));
      entries.set(name, { name, compression, compSize, uncompSize, localHeaderOffset });
      ptr += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  },

  findEntry(entries, targetPath) {
    if (!targetPath) return null;
    if (entries.has(targetPath)) return entries.get(targetPath);
    try {
      const decoded = decodeURIComponent(targetPath);
      if (entries.has(decoded)) return entries.get(decoded);
    } catch (_) {}
    const low = targetPath.toLowerCase();
    for (const [k, v] of entries.entries()) {
      if (k.toLowerCase() === low) return v;
    }
    return null;
  },

  async inflateRaw(compSlice) {
    try {
      const zlib = require("zlib");
      if (zlib && typeof zlib.inflateRawSync === "function") {
        const out = zlib.inflateRawSync(Buffer.from(compSlice.buffer, compSlice.byteOffset, compSlice.byteLength));
        return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
      }
    } catch (_) {}
    if (typeof DecompressionStream !== "undefined") {
      const ds = new DecompressionStream("deflate-raw");
      const stream = new Blob([compSlice]).stream().pipeThrough(ds);
      const ab = await new Response(stream).arrayBuffer();
      return new Uint8Array(ab);
    }
    throw new Error("No deflate-raw decompressor available on this runtime.");
  },

  async extractEntryBytes(inputBytes, entries, targetPath) {
    const entry = EPUB_CORE.findEntry(entries, targetPath);
    if (!entry) return null;
    const bytes = inputBytes instanceof Uint8Array ? inputBytes : new Uint8Array(inputBytes);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const lh = entry.localHeaderOffset;
    if (lh + 30 > bytes.byteLength || view.getUint32(lh, true) !== 0x04034b50) return null;
    const localNameLen = view.getUint16(lh + 26, true);
    const localExtraLen = view.getUint16(lh + 28, true);
    const dataStart = lh + 30 + localNameLen + localExtraLen;
    const compSlice = bytes.subarray(dataStart, dataStart + entry.compSize);
    if (entry.compression === 0) return compSlice;
    if (entry.compression === 8) return await EPUB_CORE.inflateRaw(compSlice);
    throw new Error(`Unsupported ZIP compression method: ${entry.compression}`);
  },

  async extractEntryText(inputBytes, entries, targetPath) {
    const raw = await EPUB_CORE.extractEntryBytes(inputBytes, entries, targetPath);
    return raw ? new TextDecoder("utf-8").decode(raw) : "";
  },

  parseContainerXml(xml) {
    const m = String(xml || "").match(/full-path\s*=\s*["']([^"']+)["']/i);
    return m ? m[1].trim() : "";
  },

  decodeXmlEntities(s) {
    return String(s || "")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
      .replace(/\s+/g, " ")
      .trim();
  },

  parseAttrs(tagBody) {
    const attrs = {};
    const re = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let m;
    while ((m = re.exec(tagBody)) !== null) {
      attrs[m[1].toLowerCase()] = EPUB_CORE.decodeXmlEntities(m[2] !== undefined ? m[2] : m[3]);
    }
    return attrs;
  },

  parseOpf(opfXml, opfPath) {
    const xml = String(opfXml || "");
    const opfDir = EPUB_CORE.dirname(opfPath);
    const firstTagText = (name) => {
      const m = xml.match(new RegExp(`<(?:[a-z0-9_-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[a-z0-9_-]+:)?${name}>`, "i"));
      return m ? EPUB_CORE.decodeXmlEntities(m[1].replace(/<[^>]+>/g, "")) : "";
    };
    const title = firstTagText("title") || "Untitled Book";
    const author = firstTagText("creator") || "";
    const language = firstTagText("language") || "en";
    const description = firstTagText("description").slice(0, 500);

    const manifest = new Map();
    let coverId = "";
    let navHref = "";
    let ncxHref = "";

    const metaRe = /<meta\b([^>]+)\/?>/gi;
    let mm;
    while ((mm = metaRe.exec(xml)) !== null) {
      const a = EPUB_CORE.parseAttrs(mm[1]);
      if ((a.name || "").toLowerCase() === "cover" && a.content) coverId = a.content;
    }

    const itemRe = /<item\b([^>]+)\/?>/gi;
    let im;
    while ((im = itemRe.exec(xml)) !== null) {
      const a = EPUB_CORE.parseAttrs(im[1]);
      if (!a.id || !a.href) continue;
      const fullPath = EPUB_CORE.resolveZipPath(opfDir, a.href);
      const entry = { id: a.id, href: a.href, fullPath, mediaType: a["media-type"] || "", properties: a.properties || "" };
      manifest.set(a.id, entry);
      if (entry.properties.split(/\s+/).includes("cover-image")) coverId = a.id;
      if (entry.properties.split(/\s+/).includes("nav")) navHref = fullPath;
      if (entry.mediaType === "application/x-dtbncx+xml") ncxHref = fullPath;
    }

    const spineMatch = xml.match(/<spine\b([^>]*)>([\s\S]*?)<\/spine>/i);
    if (spineMatch) {
      const sa = EPUB_CORE.parseAttrs(spineMatch[1]);
      if (sa.toc && manifest.has(sa.toc) && !ncxHref) ncxHref = manifest.get(sa.toc).fullPath;
    }
    const spine = [];
    const spineBody = spineMatch ? spineMatch[2] : xml;
    const refRe = /<itemref\b([^>]+)\/?>/gi;
    let rm;
    while ((rm = refRe.exec(spineBody)) !== null) {
      const a = EPUB_CORE.parseAttrs(rm[1]);
      if (a.linear === "no") continue;
      const item = a.idref ? manifest.get(a.idref) : null;
      if (item) spine.push({ id: item.id, href: item.href, fullPath: item.fullPath });
    }

    let coverPath = coverId && manifest.has(coverId) ? manifest.get(coverId).fullPath : "";
    if (!coverPath) {
      for (const it of manifest.values()) {
        if (it.mediaType.startsWith("image/") && (/cover/i.test(it.id) || /cover/i.test(it.href))) {
          coverPath = it.fullPath;
          break;
        }
      }
    }

    return { title, author, language, description, opfDir, manifest, spine, navPath: navHref, ncxPath: ncxHref, coverPath };
  },

  parseToc(tocXml, tocPath, isNav = false) {
    const xml = String(tocXml || "");
    const baseDir = EPUB_CORE.dirname(tocPath);
    const items = [];
    if (isNav) {
      const navM = xml.match(/<nav\b[^>]*(?:epub:type|type)\s*=\s*["'][^"']*toc[^"']*["'][^>]*>([\s\S]*?)<\/nav>/i) || xml.match(/<nav\b[^>]*>([\s\S]*?)<\/nav>/i);
      const body = navM ? navM[1] : xml;
      const linkRe = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
      let lm;
      while ((lm = linkRe.exec(body)) !== null) {
        const a = EPUB_CORE.parseAttrs(lm[1]);
        const label = EPUB_CORE.decodeXmlEntities(lm[2].replace(/<[^>]+>/g, ""));
        if (!a.href || !label) continue;
        const [rawPath, anchor] = a.href.split("#");
        items.push({
          label,
          href: a.href,
          fullPath: EPUB_CORE.resolveZipPath(baseDir, rawPath || tocPath),
          anchor: anchor || "",
        });
      }
      return items;
    }

    const npRe = /<navPoint\b[^>]*>([\s\S]*?)(?=<\/navPoint>|<navPoint\b)/gi;
    let nm;
    while ((nm = npRe.exec(xml)) !== null) {
      const seg = nm[1];
      const lblM = seg.match(/<text>([\s\S]*?)<\/text>/i);
      const srcM = seg.match(/<content\b[^>]*src\s*=\s*["']([^"']+)["']/i);
      if (!lblM || !srcM) continue;
      const label = EPUB_CORE.decodeXmlEntities(lblM[1].replace(/<[^>]+>/g, ""));
      const rawHref = EPUB_CORE.decodeXmlEntities(srcM[1]);
      const [rawPath, anchor] = rawHref.split("#");
      if (label && rawPath) {
        items.push({
          label,
          href: rawHref,
          fullPath: EPUB_CORE.resolveZipPath(baseDir, rawPath),
          anchor: anchor || "",
        });
      }
    }
    return items;
  },

  sanitizeChapterHtml(rawXhtml, chapterDir) {
    let html = String(rawXhtml || "");
    // Extract <body> inner content when full XHTML document is provided
    const bodyM = html.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyM) html = bodyM[1];
    // Strip dangerous / non-content containers completely
    html = html
      .replace(/<\?[\s\S]*?\?>/g, "")
      .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(script|style|iframe|object|embed|applet|form|input|button|textarea|select|head|meta|link|base|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<(script|style|iframe|object|embed|applet|form|input|button|textarea|select|meta|link|base)\b[^>]*\/?>/gi, "");

    // Convert SVG <image> wrappers into plain <img> tags so covers/diagrams render cleanly
    html = html.replace(/<svg\b[^>]*>[\s\S]*?<image\b([^>]+?)\/?>[\s\S]*?<\/svg>/gi, (_, attrsStr) => {
      const a = EPUB_CORE.parseAttrs(attrsStr);
      const ref = a["xlink:href"] || a.href || "";
      if (!ref) return "";
      const resolved = EPUB_CORE.resolveZipPath(chapterDir, ref);
      return `<img data-epub-src="${resolved.replace(/"/g, "&quot;")}" alt="" />`;
    });

    // Rewrite <img src="..."> -> data-epub-src="<zipPath>" and strip event handlers
    html = html.replace(/<img\b([^>]*?)\/?>/gi, (_, attrsStr) => {
      const a = EPUB_CORE.parseAttrs(attrsStr);
      const src = a.src || a["data-epub-src"] || "";
      const alt = (a.alt || "").replace(/"/g, "&quot;");
      if (!src || /^javascript:/i.test(src)) return "";
      if (/^https?:/i.test(src)) return `<img src="${src.replace(/"/g, "&quot;")}" alt="${alt}" />`;
      const resolved = a["data-epub-src"] && !a.src ? a["data-epub-src"] : EPUB_CORE.resolveZipPath(chapterDir, src);
      return `<img data-epub-src="${resolved.replace(/"/g, "&quot;")}" alt="${alt}" />`;
    });

    // Rewrite <a href="..."> safely (internal chapter jump vs safe https external link)
    html = html.replace(/<a\b([^>]*)>/gi, (_, attrsStr) => {
      const a = EPUB_CORE.parseAttrs(attrsStr);
      const href = (a.href || "").trim();
      const idAttr = a.id ? ` id="${a.id.replace(/"/g, "&quot;")}"` : "";
      if (!href || /^(javascript|vbscript|data):/i.test(href)) return `<a${idAttr}>`;
      if (/^https?:/i.test(href)) return `<a${idAttr} href="${href.replace(/"/g, "&quot;")}" target="_blank" rel="noopener noreferrer">`;
      if (href.startsWith("#")) return `<a${idAttr} data-epub-href="${href.replace(/"/g, "&quot;")}">`;
      const [rawP, anchor] = href.split("#");
      const resolved = EPUB_CORE.resolveZipPath(chapterDir, rawP) + (anchor ? `#${anchor}` : "");
      return `<a${idAttr} data-epub-href="${resolved.replace(/"/g, "&quot;")}">`;
    });

    // Strip ALL remaining inline event handlers (on*="...") and inline styles/unsafe protocols
    html = html
      .replace(/\s+on[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
      .replace(/\s+style\s*=\s*(?:"[^"]*"|'[^']*')/gi, "")
      .replace(/javascript\s*:/gi, "");

    return html.trim();
  },

  renderSanitizedInto(containerEl, safeHtml) {
    // Prefer native Sanitizer API setHTML() when supported (Modern Web Guidance standard)
    if (typeof Element !== "undefined" && "setHTML" in Element.prototype && typeof containerEl.setHTML === "function") {
      try {
        containerEl.setHTML(safeHtml, {
          sanitizer: {
            elements: EPUB_SAFE_ELEMENTS,
            attributes: EPUB_SAFE_ATTRS,
          },
        });
        return;
      } catch (_) {}
    }

    // Strict DOMParser allowlist fallback (never passes raw untrusted markup directly to innerHTML)
    const allowedTags = new Set(EPUB_SAFE_ELEMENTS);
    const allowedAttrs = new Set(EPUB_SAFE_ATTRS);
    const doc = new DOMParser().parseFromString(`<body>${safeHtml}</body>`, "text/html");
    const frag = document.createDocumentFragment();

    const cloneSafe = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        return document.createTextNode(node.nodeValue || "");
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return null;
      const tag = node.tagName.toLowerCase();
      if (!allowedTags.has(tag)) {
        if (["script", "style", "iframe", "object", "embed", "noscript"].includes(tag)) return null;
        const wrap = document.createDocumentFragment();
        for (const ch of Array.from(node.childNodes)) {
          const safeChild = cloneSafe(ch);
          if (safeChild) wrap.appendChild(safeChild);
        }
        return wrap;
      }
      const el = document.createElement(tag);
      for (const attr of Array.from(node.attributes)) {
        const aname = attr.name.toLowerCase();
        if (!allowedAttrs.has(aname)) continue;
        const val = attr.value || "";
        if ((aname === "href" || aname === "src") && /^(javascript|vbscript|data):/i.test(val.trim())) continue;
        el.setAttribute(aname, val);
      }
      if (tag === "a" && el.getAttribute("href")) {
        el.setAttribute("target", "_blank");
        el.setAttribute("rel", "noopener noreferrer");
      }
      for (const ch of Array.from(node.childNodes)) {
        const safeChild = cloneSafe(ch);
        if (safeChild) el.appendChild(safeChild);
      }
      return el;
    };

    for (const ch of Array.from(doc.body.childNodes)) {
      const safe = cloneSafe(ch);
      if (safe) frag.appendChild(safe);
    }
    containerEl.replaceChildren(frag);
  },

  async openEpub(arrayBuffer) {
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
    if (!opfPath) throw new Error("EPUB OPF package document not found.");
    const opfXml = await EPUB_CORE.extractEntryText(bytes, entries, opfPath);
    const opf = EPUB_CORE.parseOpf(opfXml, opfPath);

    let toc = [];
    if (opf.navPath) {
      const navXml = await EPUB_CORE.extractEntryText(bytes, entries, opf.navPath);
      toc = EPUB_CORE.parseToc(navXml, opf.navPath, true);
    }
    if (toc.length === 0 && opf.ncxPath) {
      const ncxXml = await EPUB_CORE.extractEntryText(bytes, entries, opf.ncxPath);
      toc = EPUB_CORE.parseToc(ncxXml, opf.ncxPath, false);
    }
    if (toc.length === 0) {
      toc = opf.spine.map((sp, i) => ({ label: `Section ${i + 1}`, href: sp.href, fullPath: sp.fullPath, anchor: "" }));
    }

    return {
      title: opf.title,
      author: opf.author,
      language: opf.language,
      description: opf.description,
      spine: opf.spine,
      toc,
      coverPath: opf.coverPath,
      entries,
      async getChapterHtml(idx) {
        const sp = opf.spine[idx];
        if (!sp) return "<p>End of book.</p>";
        const raw = await EPUB_CORE.extractEntryText(bytes, entries, sp.fullPath);
        return EPUB_CORE.sanitizeChapterHtml(raw, EPUB_CORE.dirname(sp.fullPath));
      },
      async getResourceBytes(zipPath) {
        return await EPUB_CORE.extractEntryBytes(bytes, entries, zipPath);
      },
    };
  },

  buildMinimalEpubBytes(opts = {}) {
    const enc = new TextEncoder();
    const escXml = (s) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const title = String(opts.title || "Meditations — Starter Selections");
    const author = String(opts.author || "Marcus Aurelius (Public Domain)");
    const chapters =
      Array.isArray(opts.chapters) && opts.chapters.length > 0
        ? opts.chapters
        : [
            {
              id: "ch1",
              title: "Why Reading Compounds",
              paragraphs: [
                "Welcome to The Atelier Reading Room. Whether you listen to audiobooks on a walk, mark up dog-eared paperbacks, or read five quiet minutes before bed, every format counts.",
                "Reading is one of those quiet habits whose return is invisible in a week and unmistakable over a decade. Below is a public-domain starter edition of Marcus Aurelius's Meditations so you can try highlighting, 2-column spreads, Listen mode, and Vault Book Notes right now.",
              ],
            },
            {
              id: "ch2",
              title: "Book II — Begin the Morning",
              paragraphs: [
                "Begin the morning by saying to thyself, I shall meet with the busybody, the ungrateful, arrogant, deceitful, envious, unsocial. All these things happen to them by reason of their ignorance of what is good and evil.",
                "Perform every act of thy life as if it were the last, laying aside all carelessness and passionate aversion from the commands of reason, and all hypocrisy, and self-love, and discontent with the portion which has been given to thee.",
                "Remember how long thou hast been putting off these things, and how often thou hast received an opportunity from the gods, and yet dost not use it. There is a limit of time assigned to thee, and if thou dost not use it for clearing away the clouds from thy mind, it will go and thou wilt go, and it will never return.",
              ],
            },
            {
              id: "ch3",
              title: "Book IV — The Inner Citadel",
              paragraphs: [
                "Men seek retreats for themselves, houses in the country, sea-shores, and mountains; and thou too art wont to desire such things very much. Yet it is in thy power whenever thou shalt choose to retire into thyself.",
                "Nowhere either with more quiet or more freedom from trouble does a man retire than into his own soul, particularly when he has within him such thoughts that by looking into them he is immediately in perfect tranquillity.",
                "The universe is transformation: life is opinion. Waste no more time arguing about what a good person should be. Be one.",
              ],
            },
          ];

    const files = [];
    files.push({ name: "mimetype", data: enc.encode("application/epub+zip") });
    files.push({
      name: "META-INF/container.xml",
      data: enc.encode(
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container">\n' +
          '  <rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles>\n' +
          "</container>"
      ),
    });

    const manifestItems = [
      '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    ];
    const spineItems = [];
    const navLis = [];

    for (const ch of chapters) {
      const href = `${ch.id}.xhtml`;
      manifestItems.push(`<item id="${escXml(ch.id)}" href="${escXml(href)}" media-type="application/xhtml+xml"/>`);
      spineItems.push(`<itemref idref="${escXml(ch.id)}"/>`);
      navLis.push(`<li><a href="${escXml(href)}">${escXml(ch.title)}</a></li>`);
      const pHtml = (ch.paragraphs || []).map((p) => `<p>${escXml(p)}</p>`).join("\n");
      const xhtml =
        '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>' +
        escXml(ch.title) +
        "</title></head><body><h1>" +
        escXml(ch.title) +
        "</h1>\n" +
        pHtml +
        "\n</body></html>";
      files.push({ name: `OEBPS/${href}`, data: enc.encode(xhtml) });
    }

    const navXml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Contents</title></head>' +
      `<body><nav epub:type="toc"><h1>Contents</h1><ol>${navLis.join("")}</ol></nav></body></html>`;
    files.push({ name: "OEBPS/nav.xhtml", data: enc.encode(navXml) });

    const opfXml =
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
      '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid">\n' +
      '  <metadata xmlns:dc="http://purl.org/dc/elements/1.1/">\n' +
      '    <dc:identifier id="uid">atelier-starter-meditations</dc:identifier>\n' +
      `    <dc:title>${escXml(title)}</dc:title>\n` +
      `    <dc:creator>${escXml(author)}</dc:creator>\n` +
      "    <dc:language>en</dc:language>\n" +
      "  </metadata>\n" +
      `  <manifest>${manifestItems.join("")}</manifest>\n` +
      `  <spine>${spineItems.join("")}</spine>\n` +
      "</package>";
    files.push({ name: "OEBPS/content.opf", data: enc.encode(opfXml) });

    // Pure-JS CRC32 + Store-mode ZIP archive builder (zero external dependencies)
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c >>> 0;
    }
    const crc32 = (u8) => {
      let c = 0xffffffff;
      for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const f of files) {
      const nameBytes = enc.encode(f.name);
      const data = f.data;
      const crc = crc32(data);

      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0, true);
      lv.setUint16(8, 0, true); // store (uncompressed)
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30);
      localParts.push(lh, data);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      centralParts.push(ch);

      offset += lh.length + data.length;
    }

    const centralSize = centralParts.reduce((s, a) => s + a.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, files.length, true);
    ev.setUint16(10, files.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    const out = new Uint8Array(offset + centralSize + eocd.length);
    let pos = 0;
    for (const part of [...localParts, ...centralParts, eocd]) {
      out.set(part, pos);
      pos += part.length;
    }
    return out;
  },

  buildSmartBookNoteTemplate(meta = {}) {
    const title = String(meta.title || "Untitled").replace(/[\\/:*?"<>|]+/g, "").trim();
    const author = String(meta.author || "").replace(/[\\/:*?"<>|]+/g, "").trim();
    const rawCat = String(meta.category || "").replace(/"/g, "").trim();
    const category = rawCat && rawCat !== "Craft & Reference" ? rawCat : "";
    const slug = String(meta.slug || "").replace(/"/g, "").trim();
    const epubPath = String(meta.epub_path || meta.local_epub_path || "").replace(/"/g, "").trim();
    const cover = String(meta.cover_path || "").replace(/"/g, "").trim();
    const sourceUrl = String(meta.source_url || "").replace(/"/g, "").trim();
    const desc = String(meta.description || "").trim();
    const shelf = meta.status === "finished" ? "finished" : meta.status === "unread" ? "unread" : "reading";
    const today = typeof window !== "undefined" && window.moment ? window.moment().format("YYYY-MM-DD") : new Date().toISOString().slice(0, 10);
    return [
      "---",
      "cssclasses:",
      "  - atelier-note",
      "type: book",
      "tags: [book]",
      `title: "${title}"`,
      author ? `author: ["${author}"]` : "author: []",
      ...(category ? [`category: ["${category}"]`] : []),
      ...(sourceUrl ? [`url: "${sourceUrl}"`] : []),
      ...(slug ? [`book_slug: "${slug}"`] : []),
      ...(epubPath ? [`epub_path: "${epubPath}"`] : []),
      ...(cover ? [`cover: "${cover}"`] : []),
      `shelf: ${shelf}`,
      `created: "${today}"`,
      "---",
      "",
      `# ${title}`,
      "",
      ...(desc ? ["## Description", "", desc, ""] : []),
      "## Summary",
      "",
      "## Quotes",
      "",
    ].join("\n");
  },

  upsertBookDescriptionInNote(existingMd, description) {
    const cleanDesc = String(description || "").replace(/\r\n/g, "\n").trim();
    if (!cleanDesc) return existingMd;
    const md = String(existingMd || "").replace(/\r\n/g, "\n");
    const descSecRe = /^##\s+Description[ \t]*(?:\n|$)([\s\S]*?)(?=^#{1,6}\s+|$(?![\s\S]))/m;
    if (descSecRe.test(md)) {
      return md.replace(descSecRe, (match, _body, offset, full) => {
        const atEof = offset + match.length === full.length;
        return atEof ? `## Description\n\n${cleanDesc}\n` : `## Description\n\n${cleanDesc}\n\n`;
      });
    }
    // Insert cleanly right before My Summary / Quotes / Action Items if present
    const nextSecRe = /^(#{2,3}\s+[^\n]*(?:My Summary|Summary|Quotes|Action Items|Chapter Notes)[^\n]*)$/m;
    if (nextSecRe.test(md)) {
      return md.replace(nextSecRe, (m) => `## Description\n\n${cleanDesc}\n\n${m}`);
    }
    // Or right after H1 title
    const h1Re = /^(#\s+[^\n]+\n)/m;
    if (h1Re.test(md)) {
      return md.replace(h1Re, (m) => `${m}\n## Description\n\n${cleanDesc}\n`);
    }
    // Or right after YAML frontmatter
    const fmRe = /^---\n[\s\S]*?\n---\n*/;
    if (fmRe.test(md)) {
      return md.replace(fmRe, (m) => `${m.replace(/\n+$/, "\n")}\n## Description\n\n${cleanDesc}\n\n`);
    }
    return `## Description\n\n${cleanDesc}\n\n${md}`;
  },

  parseBookNoteQuotes(md) {
    const src = String(md || "").replace(/\r\n/g, "\n");
    const lines = src.split("\n");
    const results = [];
    let i = 0;
    while (i < lines.length) {
      const hdrMatch = lines[i].match(/^\s*>\s*\[!quote\](.*)$/i);
      if (!hdrMatch) {
        i++;
        continue;
      }
      const rawHdrRest = String(hdrMatch[1] || "").trim();
      const chapterLabel = rawHdrRest
        .replace(/^\s*[-—–:]\s*/, "")
        .replace(/\*\(Underlined\)\*/gi, "")
        .trim();
      const rawLines = [lines[i]];
      i++;
      const bodyLines = [];
      const noteLines = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) {
        // Stop if another consecutive > [!quote] callout starts without a blank line
        if (/^\s*>\s*\[!quote\]/i.test(lines[i])) break;
        rawLines.push(lines[i]);
        const content = lines[i].replace(/^\s*>\s?/, "").trim();
        i++;
        if (!content) continue;
        const dashNoteM = content.match(/^—\s*\*([\s\S]+?)\*\s*$/);
        const prefixNoteM = content.match(/^Note:\s*([\s\S]+)$/i);
        if (dashNoteM) {
          noteLines.push(dashNoteM[1].trim());
        } else if (prefixNoteM) {
          noteLines.push(prefixNoteM[1].trim());
        } else if (!/^\*\((?:Underlined|Highlighted|Note)\)\*$/i.test(content)) {
          bodyLines.push(content);
        }
      }
      const text = EPUB_CORE.cleanQuoteDisplayText(bodyLines.join(" "));
      if (!text) continue; // Ignore empty legacy > [!quote] placeholder stubs!
      results.push({
        text,
        chapterLabel,
        note: EPUB_CORE.cleanQuoteDisplayText(noteLines.join(" ")),
        rawBlock: rawLines.join("\n"),
      });
    }
    return results;
  },

  appendQuoteToBookNote(existingMd, hl, chapterLabel = "") {
    const cleanText = String(hl?.text || "").replace(/\s+/g, " ").trim();
    if (!cleanText) return existingMd;
    const md = String(existingMd || "").replace(/\r\n/g, "\n");
    const nextNote = String(hl?.note || "").trim();
    if (md.includes(cleanText)) {
      const lines = md.split("\n");
      const qIdx = lines.findIndex(
        (ln) => /^\s*>/.test(ln) && ln.replace(/^\s*>\s?/, "").replace(/\s+/g, " ").includes(cleanText)
      );
      if (qIdx < 0) return existingMd;
      const nextLine = lines[qIdx + 1] ?? "";
      const isDashNote = /^\s*>\s*—\s*\*[\s\S]*\*\s*$/.test(nextLine);
      const isPrefixNote = /^\s*>\s*Note:\s*/i.test(nextLine);
      if (isDashNote || isPrefixNote) {
        if (nextNote) {
          lines[qIdx + 1] = isPrefixNote ? `> Note: ${nextNote}` : `> — *${nextNote}*`;
          return lines.join("\n");
        }
        if (hl?.clearNote === true) {
          lines.splice(qIdx + 1, 1);
          return lines.join("\n");
        }
        return existingMd;
      }
      if (nextNote) {
        lines.splice(qIdx + 1, 0, `> — *${nextNote}*`);
        return lines.join("\n");
      }
      return existingMd;
    }
    const chClean = String(chapterLabel || "").replace(/[\r\n]+/g, " ").trim();
    const chTag = chClean ? ` ${chClean}` : "";
    const styleTag = hl?.color === "underline" ? " *(Underlined)*" : "";
    const noteLine = nextNote ? `\n> — *${nextNote}*` : "";
    const quoteBlock = `> [!quote]${chTag}${styleTag}\n> ${cleanText}${noteLine}`;

    // Locate Quotes section so we can replace the first empty legacy > [!quote] stub or append cleanly
    const secRe = /^(#{2,3}\s*[^\n]*Quotes[^\n]*)(?:\n|$)([\s\S]*?)(?=^#{1,6}\s+|$(?![\s\S]))/im;
    const secMatch = md.match(secRe);
    if (secMatch) {
      const heading = secMatch[1];
      const body = secMatch[2] || "";
      const secStart = secMatch.index;
      const secEnd = secStart + secMatch[0].length;
      const atEof = secEnd === md.length;

      // Scan section lines for the first empty legacy `> [!quote]` placeholder stub
      const bLines = body.split("\n");
      let stubIdx = -1;
      let stubEnd = -1;
      for (let i = 0; i < bLines.length; i++) {
        if (!/^\s*>\s*\[!quote\]\s*$/i.test(bLines[i])) continue;
        let j = i + 1;
        let hasBody = false;
        while (j < bLines.length && /^\s*>/.test(bLines[j]) && !/^\s*>\s*\[!quote\]/i.test(bLines[j])) {
          if (bLines[j].replace(/^\s*>\s?/, "").trim()) {
            hasBody = true;
            break;
          }
          j++;
        }
        if (!hasBody) {
          stubIdx = i;
          stubEnd = j;
          break;
        }
      }

      let nextBody;
      if (stubIdx >= 0) {
        const before = bLines.slice(0, stubIdx);
        const after = bLines.slice(stubEnd);
        nextBody = [...before, quoteBlock, ...after].join("\n");
      } else {
        const trimmedBody = body.replace(/^\n+/, "").replace(/\n+$/, "");
        nextBody = trimmedBody ? `\n${trimmedBody}\n\n${quoteBlock}\n` : `\n${quoteBlock}\n`;
      }
      const normalizedBody = nextBody.replace(/^\n*/, "\n").replace(/\n*$/, atEof ? "\n" : "\n\n");
      return `${md.slice(0, secStart)}${heading}\n${normalizedBody}${md.slice(secEnd)}`;
    }

    const sep = md.endsWith("\n") ? "" : "\n";
    return `${md}${sep}\n## Quotes\n\n${quoteBlock}\n`;
  },

  removeQuoteFromBookNote(existingMd, quoteText) {
    const targetClean = EPUB_CORE.cleanQuoteDisplayText(quoteText || "").toLowerCase();
    const targetRaw = String(quoteText || "").replace(/\s+/g, " ").trim().toLowerCase();
    if (!targetClean && !targetRaw) return existingMd;
    const md = String(existingMd || "").replace(/\r\n/g, "\n");
    const lines = md.split("\n");
    let i = 0;
    while (i < lines.length) {
      if (!/^\s*>\s*\[!quote\]/i.test(lines[i])) {
        i++;
        continue;
      }
      const start = i;
      i++;
      const bodyLines = [];
      while (i < lines.length && /^\s*>/.test(lines[i]) && !/^\s*>\s*\[!quote\]/i.test(lines[i])) {
        const content = lines[i].replace(/^\s*>\s?/, "").trim();
        if (content && !/^—\s*\*/.test(content) && !/^Note:\s*/i.test(content)) {
          bodyLines.push(content);
        }
        i++;
      }
      const blkRaw = bodyLines.join(" ").replace(/\s+/g, " ").trim().toLowerCase();
      const blkClean = EPUB_CORE.cleanQuoteDisplayText(bodyLines.join(" ")).toLowerCase();
      if ((targetClean && blkClean === targetClean) || (targetRaw && blkRaw === targetRaw)) {
        let removeEnd = i;
        while (removeEnd < lines.length && lines[removeEnd].trim() === "" && start > 0 && lines[start - 1].trim() === "") {
          removeEnd++;
          break;
        }
        lines.splice(start, removeEnd - start);
        return lines.join("\n").replace(/\n{3,}/g, "\n\n");
      }
    }
    return existingMd;
  },

  parseBookActionItems(md) {
    const src = String(md || "").replace(/\r\n/g, "\n");
    const lines = src.split("\n");
    let inSection = false;
    const items = [];
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (/^#{1,6}\s+/.test(ln)) {
        inSection = /^#{2,3}\s+[^\n]*Action Items/i.test(ln);
        continue;
      }
      if (!inSection) continue;
      const m = ln.match(/^\s*[-*]\s+\[([ xX])\]\s+(.+)$/);
      if (!m) continue;
      const done = m[1].toLowerCase() === "x";
      const rawText = m[2].trim();
      const dueM = rawText.match(/\[due::(\d{4}-\d{2}-\d{2})\]/i);
      const dueDate = dueM ? dueM[1] : "";
      const quoteM = rawText.match(/\s+—\s+\*[“"]([^”"*]+)[”"]\*/);
      const quoteSnippet = quoteM ? quoteM[1].trim() : "";
      const cleanText = rawText
        .replace(/\s*\[(?:due|created|completion|priority|list|book)::\s*[^\]]*\]/gi, "")
        .replace(/\s+—\s+\*[“"][^”"*]+[”"]\*/g, "")
        .replace(/\s+/g, " ")
        .trim();
      items.push({
        text: rawText,
        cleanText: cleanText || rawText,
        done,
        dueDate,
        quoteSnippet,
        lineIndex: i,
        rawLine: ln,
      });
    }
    return items;
  },

  appendActionItemToBookNote(existingMd, actionText, opts = {}) {
    const cleanAction = String(actionText || "").replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
    if (!cleanAction) return existingMd;
    const md = String(existingMd || "").replace(/\r\n/g, "\n");

    // Deduplicate against existing unchecked action items in the Action Items section
    const existing = EPUB_CORE.parseBookActionItems(md);
    const normNew = cleanAction.toLowerCase();
    if (existing.some((it) => !it.done && it.cleanText.toLowerCase() === normNew)) {
      return existingMd;
    }

    const cleanQuote = EPUB_CORE.cleanQuoteDisplayText(opts?.quoteText || "");
    let quoteSuffix = "";
    if (cleanQuote) {
      const normQ = cleanQuote.toLowerCase();
      const sameish = normNew.includes(normQ.slice(0, 32)) || normQ.includes(normNew.slice(0, 32));
      if (!sameish) {
        const shortQ = cleanQuote.length > 90 ? `${cleanQuote.slice(0, 87).trim()}…` : cleanQuote;
        quoteSuffix = ` — *"${shortQ}"*`;
      }
    }
    const dueTag = opts?.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(String(opts.dueDate)) ? ` [due::${opts.dueDate}]` : "";
    const todayStr =
      opts?.todayStr && /^\d{4}-\d{2}-\d{2}$/.test(String(opts.todayStr))
        ? opts.todayStr
        : typeof window !== "undefined" && window.moment
        ? window.moment().format("YYYY-MM-DD")
        : new Date().toISOString().slice(0, 10);
    const createdTag = todayStr ? ` [created::${todayStr}]` : "";
    const taskLine = `- [ ] ${cleanAction}${quoteSuffix}${dueTag}${createdTag}`;

    const secRe = /^(#{2,3}\s*[^\n]*Action Items[^\n]*)(?:\n|$)([\s\S]*?)(?=^#{1,6}\s+|$(?![\s\S]))/im;
    const secMatch = md.match(secRe);
    if (secMatch) {
      const heading = secMatch[1];
      const body = secMatch[2] || "";
      const secStart = secMatch.index;
      const secEnd = secStart + secMatch[0].length;
      const atEof = secEnd === md.length;
      // Clean bare empty legacy `- ` or `* ` placeholder bullets
      const keptLines = body
        .split("\n")
        .filter((ln) => !/^\s*[-*]\s*$/.test(ln));
      while (keptLines.length > 0 && keptLines[0].trim() === "") keptLines.shift();
      while (keptLines.length > 0 && keptLines[keptLines.length - 1].trim() === "") keptLines.pop();
      keptLines.push(taskLine);
      const nextSec = `${heading}\n\n${keptLines.join("\n")}${atEof ? "\n" : "\n\n"}`;
      return `${md.slice(0, secStart)}${nextSec}${md.slice(secEnd)}`;
    }

    // Insert cleanly right before Chapter Notes if present, else append at end
    const chNotesRe = /^(#{2,3}\s+[^\n]*Chapter Notes[^\n]*)$/m;
    if (chNotesRe.test(md)) {
      return md.replace(chNotesRe, (m) => `## Action Items\n\n${taskLine}\n\n${m}`);
    }
    const sep = md.endsWith("\n") ? "" : "\n";
    return `${md}${sep}\n## Action Items\n\n${taskLine}\n`;
  },

  toggleBookActionItemInNote(existingMd, target, todayStr = "") {
    const md = String(existingMd || "").replace(/\r\n/g, "\n");
    const lines = md.split("\n");
    const items = EPUB_CORE.parseBookActionItems(md);
    if (items.length === 0) return existingMd;

    const today =
      todayStr && /^\d{4}-\d{2}-\d{2}$/.test(String(todayStr))
        ? todayStr
        : typeof window !== "undefined" && window.moment
        ? window.moment().format("YYYY-MM-DD")
        : new Date().toISOString().slice(0, 10);

    let match = null;
    if (target && typeof target === "object") {
      if (Number.isInteger(target.lineIndex)) {
        match = items.find((it) => it.lineIndex === target.lineIndex && (!target.rawLine || it.rawLine === target.rawLine)) || null;
      }
      if (!match && target.rawLine) {
        match = items.find((it) => it.rawLine === target.rawLine) || null;
      }
      const normClean = String(target.cleanText || target.text || "").trim().toLowerCase();
      if (!match && normClean) {
        match = items.find((it) => it.cleanText.toLowerCase() === normClean) || null;
      }
    } else if (typeof target === "string" && target.trim()) {
      const normClean = target.trim().toLowerCase();
      match = items.find((it) => it.cleanText.toLowerCase() === normClean || it.rawLine.trim().toLowerCase() === normClean) || null;
    }
    if (!match) return existingMd;

    let ln = lines[match.lineIndex];
    if (match.done) {
      ln = ln
        .replace(/^(\s*[-*]\s+\[)[xX](\]\s+)/, "$1 $2")
        .replace(/\s*\[completion::[^\]]*\]/gi, "")
        .replace(/[ \t]+$/, "");
    } else {
      ln = ln
        .replace(/^(\s*[-*]\s+\[) (\]\s+)/, "$1x$2")
        .replace(/\s*\[completion::[^\]]*\]/gi, "")
        .replace(/[ \t]+$/, "");
      if (today) ln = `${ln} [completion::${today}]`;
    }
    lines[match.lineIndex] = ln;
    return lines.join("\n");
  },

  upsertChapterNoteToBookNote(existingMd, chapterLabel, noteText) {
    const cleanNote = String(noteText || "").trim();
    const chTitle = String(chapterLabel || "General Notes").replace(/[\r\n#]+/g, " ").trim() || "General Notes";
    if (!cleanNote) return existingMd;
    const md = String(existingMd || "").replace(/\r\n/g, "\n");
    const chHeading = `### ${chTitle}`;
    const esc = chTitle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Use true end-of-string assertion $(?![\s\S]) instead of invalid JS \Z (which matches literal 'Z')
    const existingChRe = new RegExp(`^###\\s+${esc}[ \\t]*(?:\\n|$)([\\s\\S]*?)(?=^#{2,3}\\s+|$(?![\\s\\S]))`, "m");
    if (existingChRe.test(md)) {
      return md.replace(existingChRe, (match, _body, offset, full) => {
        const atEof = offset + match.length === full.length;
        return atEof ? `${chHeading}\n\n${cleanNote}\n` : `${chHeading}\n\n${cleanNote}\n\n`;
      });
    }
    const chSecRe = /(^#{2,3}\s+[^\n]*Chapter Notes\s*\n)/m;
    const block = `\n${chHeading}\n\n${cleanNote}\n`;
    if (chSecRe.test(md)) {
      return md.replace(chSecRe, (m) => `${m}${block}`);
    }
    const sep = md.endsWith("\n") ? "" : "\n";
    return `${md}${sep}\n## Chapter Notes\n${block}`;
  },

  cleanQuoteDisplayText(raw) {
    const stripInlineMd = (str) =>
      String(str || "")
        .replace(/^>+\s*/gm, "")
        .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
        .replace(/\[\[([^\]]+)\]\]/g, "$1")
        .replace(/\[([^\]]+)\]\((?:[^)]+)\)/g, "$1")
        .replace(/==([^=]+)==/g, "$1")
        .replace(/~~([^~]+)~~/g, "$1")
        .replace(/\*{3}([^*]+)\*{3}/g, "$1")
        .replace(/_{3}([^_]+)_{3}/g, "$1")
        .replace(/_\*{2}([^*]+?)\*{2}_/g, "$1")
        .replace(/\*{2}_([^_]+?)_\*{2}/g, "$1")
        .replace(/__\*([^*]+?)\*__/g, "$1")
        .replace(/\*__([^_]+?)__\*/g, "$1")
        .replace(/\*{2}([^*]+?)\*{2}/g, "$1")
        .replace(/__([^_]+?)__/g, "$1")
        .replace(/(^|[\s([{"'“‘—–-])\*([^*\n]+?)\*(?=[\s)\]}"'”’.,;:!?—–-]|$)/g, "$1$2")
        .replace(/(^|[\s([{"'“‘—–-])_([^_\n]+?)_(?=[\s)\]}"'”’.,;:!?—–-]|$)/g, "$1$2")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\s*\*\(Underlined\)\*\s*/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
    // Double-pass catches nested emphasis like _**appears**_ or “_text_” cleanly
    let s = stripInlineMd(stripInlineMd(raw));
    // Unwrap redundant matching outer quotes so UI doesn't render ““...””
    if ((s.startsWith("“") && s.endsWith("”")) || (s.startsWith('"') && s.endsWith('"'))) {
      const inner = s.slice(1, -1).trim();
      if (inner.length >= 8) s = stripInlineMd(stripInlineMd(inner));
    }
    // Strip leftover unbalanced leading/trailing stray asterisks or underscores
    s = s.replace(/^[*_]+\s*|\s*[*_]+$/g, "").trim();
    return s;
  },

  extractQuotesFromMarkdown(md, bookTitle, bookPath) {
    const quotes = [];
    const blocks = String(md || "").split(/\n(?=>\s*\[!quote\])/i);
    for (const blk of blocks) {
      if (!/^>\s*\[!quote\]/i.test(blk.trim())) continue;
      const lines = blk
        .trim()
        .split("\n")
        .slice(1)
        .filter((l) => l.trim().startsWith(">"))
        .map((l) => l.replace(/^>\s?/, "").trim())
        .filter(
          (l) =>
            l &&
            !/^—\s*\*/.test(l) &&
            !/^\*\s*[—–-]\s*[^*]+\*$/.test(l) &&
            !/^Note:\s*/i.test(l) &&
            !/^\*\((?:Underlined|Highlighted|Note)\)\*$/i.test(l)
        );
      const txt = EPUB_CORE.cleanQuoteDisplayText(lines.join(" "));
      if (txt.length >= 24 && txt.length <= 260) {
        quotes.push({ text: txt, bookTitle, bookPath });
      }
    }
    return quotes;
  },

  SUPPORTED_BOOK_FORMATS: ["epub", "pdf", "txt", "html", "htm", "fb2", "cbz", "md"],

  PROPRIETARY_BOOK_FORMATS: ["mobi", "azw3", "kf8", "azw", "kfx"],

  detectBookFormat(pathOrName) {
    const raw = String(pathOrName || "").trim();
    const cleaned = raw.split("#")[0].split("?")[0].trim();
    const base = cleaned.split(/[\\/]/).pop() || "";
    const m = base.match(/\.([a-z0-9]+)$/i);
    const ext = m ? m[1].toLowerCase() : "";

    const LABELS = {
      epub: "EPUB Ebook",
      pdf: "PDF Document",
      txt: "Plain Text Book",
      html: "HTML Book",
      fb2: "FictionBook 2.0",
      cbz: "Comic Book Archive (CBZ)",
      md: "Markdown Book",
    };

    if (ext && EPUB_CORE.SUPPORTED_BOOK_FORMATS.includes(ext)) {
      const canonical = ext === "htm" ? "html" : ext;
      return {
        ext,
        format: canonical,
        badge: canonical.toUpperCase(),
        label: LABELS[canonical] || canonical.toUpperCase(),
        supported: true,
        proprietary: false,
        status: "supported",
        reason: "",
        openIn: canonical === "pdf" ? "obsidian-pdf" : "atelier-reader",
        convertible: ["epub", "txt", "html", "fb2", "md"].includes(canonical),
        message: "",
      };
    }

    if (ext && EPUB_CORE.PROPRIETARY_BOOK_FORMATS.includes(ext)) {
      return {
        ext,
        format: ext,
        badge: ext.toUpperCase(),
        label: `Proprietary Kindle Format (.${ext})`,
        supported: false,
        proprietary: true,
        status: "unsupported-proprietary",
        reason: "unsupported-proprietary",
        openIn: "unsupported",
        convertible: false,
        message: `.${ext} is a proprietary Kindle/Amazon format and cannot be opened directly. Convert it to .epub (e.g., via Calibre) and import the .epub file instead.`,
      };
    }

    return {
      ext,
      format: "",
      badge: ext ? ext.toUpperCase() : "UNKNOWN",
      label: ext ? `Unsupported (.${ext})` : "Unknown Format",
      supported: false,
      proprietary: false,
      status: "unsupported",
      reason: "unsupported",
      openIn: "unsupported",
      convertible: false,
      message: ext
        ? `.${ext} is not a supported book format. Supported formats: ${EPUB_CORE.SUPPORTED_BOOK_FORMATS.map((f) => `.${f}`).join(", ")}.`
        : "Could not detect a supported book format from this filename.",
    };
  },

  _escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  },

  _decodeHtmlEntitiesPreserveWs(str) {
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
      copy: "©",
      reg: "®",
      trade: "™",
      laquo: "«",
      raquo: "»",
      bull: "•",
      middot: "·",
    };
    return String(str || "")
      .replace(/&#x([0-9a-f]+);/gi, (_, h) => {
        const cp = parseInt(h, 16);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
      })
      .replace(/&#(\d+);/g, (_, n) => {
        const cp = Number(n);
        return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
      })
      .replace(/&([a-z]+);/gi, (m, k) => (named[k.toLowerCase()] !== undefined ? named[k.toLowerCase()] : m));
  },

  _metaFromBookFilename(filename = "") {
    const base = String(filename || "")
      .split(/[\\/]/)
      .pop()
      .replace(/\.(epub|pdf|txt|html?|fb2|cbz|md)$/i, "")
      .trim();
    if (!base) return { title: "Untitled Book", author: "" };
    const spaced = /_/.test(base) || (!/\s/.test(base) && /-/.test(base))
      ? base.replace(/_+/g, " ").replace(/-/g, " ")
      : base;
    const clean = spaced.replace(/\s+/g, " ").trim();
    const parts = clean.split(/\s+[—–-]\s+/);
    if (parts.length >= 2) {
      const candidateAuthor = parts[parts.length - 1].trim();
      const candidateTitle = parts.slice(0, -1).join(" — ").trim();
      if (candidateTitle && candidateAuthor && candidateAuthor.length <= 64 && !/^\d+$/.test(candidateAuthor)) {
        return { title: candidateTitle, author: candidateAuthor };
      }
    }
    return { title: clean || "Untitled Book", author: "" };
  },

  _decodeInputText(input) {
    if (typeof input === "string") return input;
    if (input instanceof Uint8Array) return new TextDecoder("utf-8").decode(input);
    if (input instanceof ArrayBuffer) return new TextDecoder("utf-8").decode(new Uint8Array(input));
    if (ArrayBuffer.isView(input)) {
      return new TextDecoder("utf-8").decode(new Uint8Array(input.buffer, input.byteOffset, input.byteLength));
    }
    return String(input || "");
  },

  _decodeBase64Bytes(rawB64) {
    const clean = String(rawB64 || "").replace(/[^A-Za-z0-9+/=]/g, "");
    if (!clean) return new Uint8Array(0);
    if (typeof Buffer !== "undefined" && typeof Buffer.from === "function") {
      const buf = Buffer.from(clean, "base64");
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    }
    if (typeof atob === "function") {
      const bin = atob(clean);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const lookup = new Uint8Array(128).fill(255);
    for (let i = 0; i < alphabet.length; i++) lookup[alphabet.charCodeAt(i)] = i;
    const bytes = [];
    for (let i = 0; i < clean.length; i += 4) {
      const a = lookup[clean.charCodeAt(i)] ?? 0;
      const b = lookup[clean.charCodeAt(i + 1)] ?? 0;
      const c = clean[i + 2] === "=" ? 0 : (lookup[clean.charCodeAt(i + 2)] ?? 0);
      const d = clean[i + 3] === "=" ? 0 : (lookup[clean.charCodeAt(i + 3)] ?? 0);
      bytes.push((a << 2) | (b >> 4));
      if (clean[i + 2] && clean[i + 2] !== "=") bytes.push(((b & 15) << 4) | (c >> 2));
      if (clean[i + 3] && clean[i + 3] !== "=") bytes.push(((c & 3) << 6) | d);
    }
    return new Uint8Array(bytes);
  },

  _naturalSortStrings(a, b) {
    const sa = String(a || "");
    const sb = String(b || "");
    const ra = sa.split(/(\d+)/);
    const rb = sb.split(/(\d+)/);
    const len = Math.max(ra.length, rb.length);
    for (let i = 0; i < len; i++) {
      const pa = ra[i] ?? "";
      const pb = rb[i] ?? "";
      if (pa === pb) continue;
      const na = /^\d+$/.test(pa);
      const nb = /^\d+$/.test(pb);
      if (na && nb) {
        const diff = Number(pa) - Number(pb);
        if (diff !== 0) return diff;
        if (pa.length !== pb.length) return pa.length - pb.length;
      } else {
        const cmp = pa.toLowerCase().localeCompare(pb.toLowerCase());
        if (cmp !== 0) return cmp;
      }
    }
    return sa.localeCompare(sb);
  },

  _stripUnsafeTagsStrict(html) {
    const allowed = new Set(EPUB_SAFE_ELEMENTS);
    let out = String(html || "");
    // Completely remove dangerous containers + contents
    out = out
      .replace(/<(script|style|iframe|object|embed|applet|form|input|button|textarea|select|head|meta|link|base|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<(script|style|iframe|object|embed|applet|form|input|button|textarea|select|meta|link|base|svg)\b[^>]*\/?>/gi, "");
    // Unwrap any remaining unknown element tags while preserving safe allowlist tags
    out = out.replace(/<\/?([a-zA-Z][a-zA-Z0-9:-]*)\b([^>]*)>/g, (full, tagName, attrsStr) => {
      const tag = String(tagName || "").toLowerCase();
      if (!allowed.has(tag)) return "";
      if (full.startsWith("</")) return `</${tag}>`;
      const isSelfClosing = /\/\s*>$/.test(full) || tag === "br" || tag === "hr" || tag === "img";
      const attrs = EPUB_CORE.parseAttrs(attrsStr || "");
      const safeParts = [];
      for (const [k, v] of Object.entries(attrs)) {
        if (!EPUB_SAFE_ATTRS.includes(k)) continue;
        if ((k === "href" || k === "src") && /^(javascript|vbscript|data):/i.test(String(v || "").trim())) continue;
        safeParts.push(`${k}="${EPUB_CORE._escapeHtml(v)}"`);
      }
      if (tag === "a" && attrs.href && /^https?:/i.test(attrs.href)) {
        safeParts.push('target="_blank"', 'rel="noopener noreferrer"');
      }
      const attrOut = safeParts.length ? ` ${safeParts.join(" ")}` : "";
      return isSelfClosing ? `<${tag}${attrOut} />` : `<${tag}${attrOut}>`;
    });
    return out.trim();
  },

  _htmlToPlainText(html) {
    return EPUB_CORE._decodeHtmlEntitiesPreserveWs(
      String(html || "")
        .replace(/<(script|style|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
        .replace(/<\/(?:p|div|h[1-6]|li|blockquote|tr|section|article)>/gi, "\n")
        .replace(/<br\s*\/?>/gi, "\n")
        .replace(/<[^>]+>/g, " ")
    )
      .replace(/[ \t]+/g, " ")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  },

  _extractTopLevelXmlBlocks(xml, tagName) {
    const src = String(xml || "");
    const tokenRe = new RegExp(`<(\\/?)${tagName}\\b([^>]*)>`, "gi");
    const blocks = [];
    let m;
    let depth = 0;
    let startIdx = -1;
    let openAttrs = "";
    let bodyStart = -1;
    while ((m = tokenRe.exec(src)) !== null) {
      const isClose = m[1] === "/";
      const attrs = m[2] || "";
      const isSelfClose = !isClose && /\/\s*$/.test(attrs);
      if (isSelfClose) continue;
      if (!isClose) {
        if (depth === 0) {
          startIdx = m.index;
          openAttrs = attrs;
          bodyStart = tokenRe.lastIndex;
        }
        depth++;
      } else {
        if (depth > 0) depth--;
        if (depth === 0 && startIdx >= 0) {
          blocks.push({
            attrs: openAttrs,
            inner: src.slice(bodyStart, m.index),
            raw: src.slice(startIdx, tokenRe.lastIndex),
          });
          startIdx = -1;
          bodyStart = -1;
        }
      }
    }
    return blocks;
  },

  _extractZipEntrySync(bytes, entry) {
    if (!entry) return null;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const lh = entry.localHeaderOffset;
    if (lh + 30 > bytes.byteLength || view.getUint32(lh, true) !== 0x04034b50) return null;
    const localNameLen = view.getUint16(lh + 26, true);
    const localExtraLen = view.getUint16(lh + 28, true);
    const dataStart = lh + 30 + localNameLen + localExtraLen;
    const compSlice = bytes.subarray(dataStart, dataStart + entry.compSize);
    if (entry.compression === 0) return compSlice;
    if (entry.compression === 8) {
      try {
        const zlib = require("zlib");
        if (zlib && typeof zlib.inflateRawSync === "function") {
          const out = zlib.inflateRawSync(Buffer.from(compSlice.buffer, compSlice.byteOffset, compSlice.byteLength));
          return new Uint8Array(out.buffer, out.byteOffset, out.byteLength);
        }
      } catch (_) {}
    }
    return null;
  },

  buildZipBytes(files = []) {
    const enc = new TextEncoder();
    const crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      crcTable[n] = c >>> 0;
    }
    const crc32 = (u8) => {
      let c = 0xffffffff;
      for (let i = 0; i < u8.length; i++) c = crcTable[(c ^ u8[i]) & 0xff] ^ (c >>> 8);
      return (c ^ 0xffffffff) >>> 0;
    };

    const localParts = [];
    const centralParts = [];
    let offset = 0;

    for (const f of Array.isArray(files) ? files : []) {
      const nameBytes = enc.encode(String(f.name || ""));
      const data = f.data instanceof Uint8Array ? f.data : enc.encode(String(f.data || ""));
      const crc = crc32(data);

      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0, true);
      lv.setUint16(8, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, data.length, true);
      lv.setUint32(22, data.length, true);
      lv.setUint16(26, nameBytes.length, true);
      lh.set(nameBytes, 30);
      localParts.push(lh, data);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, data.length, true);
      cv.setUint32(24, data.length, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      ch.set(nameBytes, 46);
      centralParts.push(ch);

      offset += lh.length + data.length;
    }

    const centralSize = centralParts.reduce((s, a) => s + a.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, centralParts.length, true);
    ev.setUint16(10, centralParts.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    const out = new Uint8Array(offset + centralSize + eocd.length);
    let pos = 0;
    for (const part of [...localParts, ...centralParts, eocd]) {
      out.set(part, pos);
      pos += part.length;
    }
    return out;
  },

  parseTxtBook(text, filename = "") {
    const raw = EPUB_CORE._decodeInputText(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const fnMeta = EPUB_CORE._metaFromBookFilename(filename);

    let title = "";
    let author = "";
    let language = "en";
    let body = raw;

    // Detect Project Gutenberg metadata header & markers cleanly
    const startMarkerRe = /^\*{3}\s*START OF (?:THE |THIS )?PROJECT GUTENBERG[^\n]*\*{3}\s*$/im;
    const endMarkerRe = /^\*{3}\s*END OF (?:THE |THIS )?PROJECT GUTENBERG[^\n]*\*{3}\s*$/im;
    const startMatch = raw.match(startMarkerRe);
    const headerSample = startMatch ? raw.slice(0, startMatch.index) : raw.slice(0, 2500);

    const titleM = headerSample.match(/^Title:\s*(.+)$/im);
    const authorM = headerSample.match(/^Author:\s*(.+)$/im);
    const langM = headerSample.match(/^Language:\s*(.+)$/im);
    if (titleM) title = titleM[1].trim();
    if (authorM) author = authorM[1].trim();
    if (langM) {
      const rawLang = langM[1].trim().toLowerCase();
      language = rawLang.startsWith("english") ? "en" : rawLang.slice(0, 12) || "en";
    }

    if (startMatch) {
      body = raw.slice(startMatch.index + startMatch[0].length);
    }
    const endMatch = body.match(endMarkerRe);
    if (endMatch) {
      body = body.slice(0, endMatch.index);
    }
    body = body.trim();

    if (!title) title = fnMeta.title || "Untitled Book";
    if (!author) author = fnMeta.author || "";

    const renderParagraphsHtml = (chTitle, rawBody) => {
      const blocks = String(rawBody || "")
        .split(/\n[ \t]*\n+/)
        .map((b) => b.trim())
        .filter(Boolean);
      const htmlParts = [];
      if (chTitle) htmlParts.push(`<h2>${EPUB_CORE._escapeHtml(chTitle)}</h2>`);
      const plainParts = [];
      for (const blk of blocks) {
        if (/^(?:[-*_]\s*){3,}$/.test(blk)) {
          htmlParts.push("<hr />");
          continue;
        }
        const unwrapped = blk
          .split("\n")
          .map((l) => l.trim())
          .filter(Boolean)
          .join(" ");
        if (!unwrapped) continue;
        plainParts.push(unwrapped);
        htmlParts.push(`<p>${EPUB_CORE._escapeHtml(unwrapped)}</p>`);
      }
      return {
        html: htmlParts.join("\n") || "<p></p>",
        plainText: plainParts.join("\n\n"),
      };
    };

    const headingLineRe =
      /^(?:(?:CHAPTER|BOOK|PART|ACT|SECTION|LETTER)\s+(?:[IVXLCDM]{1,8}(?:\b|\.)|\d+(?:\b|\.)|(?:ONE|TWO|THREE|FOUR|FIVE|SIX|SEVEN|EIGHT|NINE|TEN|ELEVEN|TWELVE|THIRTEEN|FOURTEEN|FIFTEEN|SIXTEEN|SEVENTEEN|EIGHTEEN|NINETEEN|TWENTY|FIRST|SECOND|THIRD|FOURTH|FIFTH|SIXTH|SEVENTH|EIGHTH|NINTH|TENTH)\b)[^\n]{0,100}|(?:PROLOGUE|EPILOGUE|INTRODUCTION|PREFACE|FOREWORD|AFTERWORD|APPENDIX)(?:\s*[:.—–-]\s*[^\n]{0,80})?)$/i;

    const lines = body.split("\n");
    const headingHits = [];
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (!trimmed || trimmed.length > 110) continue;
      if (/[,;]$/.test(trimmed)) continue;
      const prevBlank = i === 0 || lines[i - 1].trim() === "";
      if (!prevBlank) continue;
      if (headingLineRe.test(trimmed)) {
        let fullTitle = trimmed;
        let endLine = i;
        // Absorb an immediately adjacent non-blank subtitle line if followed by a blank line
        if (
          i + 1 < lines.length &&
          lines[i + 1].trim() &&
          lines[i + 1].trim().length <= 80 &&
          !headingLineRe.test(lines[i + 1].trim()) &&
          (i + 2 >= lines.length || lines[i + 2].trim() === "")
        ) {
          fullTitle = `${trimmed} — ${lines[i + 1].trim()}`;
          endLine = i + 1;
        }
        headingHits.push({ startLine: i, endLine, title: fullTitle });
      }
    }

    // Filter out consecutive TOC-style headings that have zero body text between them
    const validChapters = [];
    if (headingHits.length >= 1) {
      // Check substantial front-matter before first heading
      const preBody = lines.slice(0, headingHits[0].startLine).join("\n").trim();
      const looksLikeMetaOrToc =
        preBody.length < 180 ||
        /\bTABLE OF CONTENTS\b|\bCONTENTS\b/i.test(preBody.slice(0, 120));
      if (preBody && !looksLikeMetaOrToc) {
        const rendered = renderParagraphsHtml("Opening", preBody);
        if (rendered.plainText) {
          validChapters.push({ id: `ch-${validChapters.length + 1}`, title: "Opening", ...rendered });
        }
      }

      let pendingPrefix = "";
      for (let h = 0; h < headingHits.length; h++) {
        const cur = headingHits[h];
        const nextStart = h + 1 < headingHits.length ? headingHits[h + 1].startLine : lines.length;
        const chBody = lines.slice(cur.endLine + 1, nextStart).join("\n").trim();
        if (!chBody) {
          // If a PART heading immediately precedes a CHAPTER heading, carry it as prefix
          if (/^(?:PART|BOOK)\b/i.test(cur.title) && h + 1 < headingHits.length) {
            pendingPrefix = cur.title;
          }
          continue;
        }
        const finalTitle = pendingPrefix ? `${pendingPrefix} · ${cur.title}` : cur.title;
        pendingPrefix = "";
        const rendered = renderParagraphsHtml(finalTitle, chBody);
        if (rendered.plainText) {
          validChapters.push({
            id: `ch-${validChapters.length + 1}`,
            title: finalTitle,
            html: rendered.html,
            plainText: rendered.plainText,
          });
        }
      }
    }

    if (validChapters.length === 0) {
      // Flat text: chunk cleanly at paragraph boundaries when long
      let paragraphs = body
        .split(/\n[ \t]*\n+/)
        .map((p) => p.trim())
        .filter(Boolean);
      if (paragraphs.length <= 1 && body.length > 4000) {
        paragraphs = body
          .split("\n")
          .map((p) => p.trim())
          .filter(Boolean);
      }

      const CHUNK_THRESHOLD = 14000;
      const CHUNK_TARGET = 11000;
      if (body.length > CHUNK_THRESHOLD && paragraphs.length > 1) {
        let bucket = [];
        let bucketLen = 0;
        let secNum = 1;
        const flushBucket = () => {
          if (bucket.length === 0) return;
          const secTitle = `Section ${secNum++}`;
          const rendered = renderParagraphsHtml(secTitle, bucket.join("\n\n"));
          validChapters.push({
            id: `ch-${validChapters.length + 1}`,
            title: secTitle,
            html: rendered.html,
            plainText: rendered.plainText,
          });
          bucket = [];
          bucketLen = 0;
        };
        for (const p of paragraphs) {
          if (bucket.length > 0 && bucketLen + p.length > CHUNK_TARGET) {
            flushBucket();
          }
          bucket.push(p);
          bucketLen += p.length + 2;
        }
        flushBucket();
      } else {
        const rendered = renderParagraphsHtml(title, body);
        validChapters.push({
          id: "ch-1",
          title,
          html: rendered.html,
          plainText: rendered.plainText,
        });
      }
    }

    return {
      meta: { title, author, format: "txt", language },
      chapters: validChapters,
    };
  },

  parseHtmlBook(html, filename = "") {
    const raw = EPUB_CORE._decodeInputText(html).replace(/^\uFEFF/, "");
    const fnMeta = EPUB_CORE._metaFromBookFilename(filename);

    const langM = raw.match(/<html\b[^>]*\blang\s*=\s*["']([^"']+)["']/i);
    const language = langM ? langM[1].trim() : "en";

    const titleTagM = raw.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    let title = titleTagM ? EPUB_CORE.decodeXmlEntities(titleTagM[1].replace(/<[^>]+>/g, "")) : "";
    let author = "";
    let description = "";

    const metaRe = /<meta\b([^>]+)\/?>/gi;
    let mm;
    while ((mm = metaRe.exec(raw)) !== null) {
      const a = EPUB_CORE.parseAttrs(mm[1]);
      const key = String(a.name || a.property || "").toLowerCase();
      if ((key === "author" || key === "book:author" || key === "dc.creator") && a.content && !author) {
        author = a.content.trim();
      }
      if ((key === "description" || key === "og:description") && a.content && !description) {
        description = a.content.trim().slice(0, 600);
      }
    }

    const sanitized = EPUB_CORE._stripUnsafeTagsStrict(EPUB_CORE.sanitizeChapterHtml(raw, ""));

    if (!title || /^(?:index|document|untitled)$/i.test(title)) {
      const h1M = sanitized.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i);
      if (h1M) title = EPUB_CORE.decodeXmlEntities(h1M[1].replace(/<[^>]+>/g, ""));
    }
    if (!title) title = fnMeta.title || "Untitled Book";
    if (!author) author = fnMeta.author || "";

    // Split by major headings (prefer <h1> if >= 2, else <h2> if >= 2)
    const findHeadingStarts = (tag) => {
      const re = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "gi");
      const out = [];
      let m;
      while ((m = re.exec(sanitized)) !== null) {
        const headingText = EPUB_CORE.decodeXmlEntities(m[1].replace(/<[^>]+>/g, ""));
        out.push({ index: m.index, title: headingText });
      }
      return out;
    };

    const h1Hits = findHeadingStarts("h1");
    const h2Hits = findHeadingStarts("h2");
    const splits = h1Hits.length >= 2 ? h1Hits : h2Hits.length >= 2 ? h2Hits : [];

    const chapters = [];
    if (splits.length >= 2) {
      const pre = sanitized.slice(0, splits[0].index).trim();
      const prePlain = EPUB_CORE._htmlToPlainText(pre);
      // Include intro section if it contains meaningful body text (not just a lone book title H1)
      if (prePlain && prePlain.toLowerCase() !== title.toLowerCase() && prePlain.length >= 20) {
        chapters.push({
          id: `ch-${chapters.length + 1}`,
          title: "Introduction",
          html: pre,
          plainText: prePlain,
        });
      }
      for (let i = 0; i < splits.length; i++) {
        const start = splits[i].index;
        const end = i + 1 < splits.length ? splits[i + 1].index : sanitized.length;
        const seg = sanitized.slice(start, end).trim();
        const plainText = EPUB_CORE._htmlToPlainText(seg);
        if (!plainText) continue;
        chapters.push({
          id: `ch-${chapters.length + 1}`,
          title: splits[i].title || `Section ${chapters.length + 1}`,
          html: seg,
          plainText,
        });
      }
    }

    if (chapters.length === 0) {
      const plainText = EPUB_CORE._htmlToPlainText(sanitized);
      chapters.push({
        id: "ch-1",
        title,
        html: sanitized || "<p></p>",
        plainText,
      });
    }

    return {
      meta: { title, author, format: "html", language, ...(description ? { description } : {}) },
      chapters,
    };
  },

  parseFb2Book(xmlText, filename = "") {
    const xml = EPUB_CORE._decodeInputText(xmlText).replace(/^\uFEFF/, "");
    const fnMeta = EPUB_CORE._metaFromBookFilename(filename);

    // 1. Parse <description><title-info>
    const descMatch = xml.match(/<description\b[^>]*>([\s\S]*?)<\/description>/i);
    const descXml = descMatch ? descMatch[1] : xml;
    const titleInfoMatch = descXml.match(/<title-info\b[^>]*>([\s\S]*?)<\/title-info>/i);
    const tiXml = titleInfoMatch ? titleInfoMatch[1] : descXml;

    const firstTag = (src, tag) => {
      const m = src.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
      return m ? EPUB_CORE.decodeXmlEntities(m[1].replace(/<[^>]+>/g, " ")) : "";
    };

    const title = firstTag(tiXml, "book-title") || fnMeta.title || "Untitled Book";
    const language = firstTag(tiXml, "lang") || "en";
    const annotation = firstTag(tiXml, "annotation").slice(0, 1000);

    // Authors
    const authorBlocks = EPUB_CORE._extractTopLevelXmlBlocks(tiXml, "author");
    const authorNames = [];
    for (const ab of authorBlocks) {
      const parts = [
        firstTag(ab.inner, "first-name"),
        firstTag(ab.inner, "middle-name"),
        firstTag(ab.inner, "last-name"),
      ].filter(Boolean);
      const full = parts.join(" ").trim() || firstTag(ab.inner, "nickname");
      if (full) authorNames.push(full);
    }
    const author = authorNames.join(", ") || fnMeta.author || "";

    // Cover reference inside <coverpage><image ... href="#id" />
    let coverId = "";
    const covPageM = tiXml.match(/<coverpage\b[^>]*>([\s\S]*?)<\/coverpage>/i);
    if (covPageM) {
      const imgM = covPageM[1].match(/<image\b([^>]+)\/?>/i);
      if (imgM) {
        const a = EPUB_CORE.parseAttrs(imgM[1]);
        const ref = a["l:href"] || a["xlink:href"] || a.href || "";
        coverId = ref.replace(/^#/, "").trim();
      }
    }

    // 2. Parse embedded <binary id="..." content-type="...">base64</binary>
    const binaries = {};
    const binRe = /<binary\b([^>]*)>([\s\S]*?)<\/binary>/gi;
    let bm;
    while ((bm = binRe.exec(xml)) !== null) {
      const attrs = EPUB_CORE.parseAttrs(bm[1]);
      const id = String(attrs.id || "").trim();
      if (!id) continue;
      const mime = String(attrs["content-type"] || "image/jpeg").trim();
      const bytes = EPUB_CORE._decodeBase64Bytes(bm[2]);
      if (bytes.byteLength > 0) {
        binaries[id] = { bytes, mime };
      }
    }

    let coverBytes = null;
    let coverMime = "";
    if (coverId && binaries[coverId]) {
      coverBytes = binaries[coverId].bytes;
      coverMime = binaries[coverId].mime;
    } else if (coverId) {
      const lowCov = coverId.toLowerCase();
      for (const [k, v] of Object.entries(binaries)) {
        if (k.toLowerCase() === lowCov) {
          coverBytes = v.bytes;
          coverMime = v.mime;
          break;
        }
      }
    } else {
      for (const [k, v] of Object.entries(binaries)) {
        if (/cover/i.test(k)) {
          coverBytes = v.bytes;
          coverMime = v.mime;
          break;
        }
      }
    }

    // 3. Parse <body><section> chapters
    const bodyBlocks = EPUB_CORE._extractTopLevelXmlBlocks(xml, "body");
    const primaryBody =
      bodyBlocks.find((b) => !/\bname\s*=\s*["']notes["']/i.test(b.attrs || "")) || bodyBlocks[0] || null;
    const bodyXml = primaryBody ? primaryBody.inner : "";

    const convertFb2FragmentToHtml = (frag, isTopTitleUsed = false) => {
      let s = String(frag || "");
      let titleSeen = isTopTitleUsed;
      s = s.replace(/<title\b[^>]*>([\s\S]*?)<\/title>/gi, (_, inner) => {
        const cleanTitle = EPUB_CORE.decodeXmlEntities(
          inner.replace(/<\/p>\s*<p\b[^>]*>/gi, " — ").replace(/<[^>]+>/g, " ")
        );
        const tag = titleSeen ? "h3" : "h2";
        titleSeen = true;
        return cleanTitle ? `<${tag}>${EPUB_CORE._escapeHtml(cleanTitle)}</${tag}>` : "";
      });
      s = s
        .replace(/<subtitle\b[^>]*>([\s\S]*?)<\/subtitle>/gi, (_, inner) => `<h4>${inner}</h4>`)
        .replace(/<epigraph\b[^>]*>([\s\S]*?)<\/epigraph>/gi, (_, inner) => `<blockquote>${inner}</blockquote>`)
        .replace(/<cite\b[^>]*>([\s\S]*?)<\/cite>/gi, (_, inner) => `<blockquote>${inner}</blockquote>`)
        .replace(/<poem\b[^>]*>([\s\S]*?)<\/poem>/gi, (_, inner) => `<blockquote>${inner}</blockquote>`)
        .replace(/<stanza\b[^>]*>([\s\S]*?)<\/stanza>/gi, (_, inner) => `<div>${inner}</div>`)
        .replace(/<v\b[^>]*>([\s\S]*?)<\/v>/gi, (_, inner) => `<p>${inner}</p>`)
        .replace(/<text-author\b[^>]*>([\s\S]*?)<\/text-author>/gi, (_, inner) => `<p><em>${inner}</em></p>`)
        .replace(/<emphasis\b[^>]*>([\s\S]*?)<\/emphasis>/gi, (_, inner) => `<em>${inner}</em>`)
        .replace(/<strikethrough\b[^>]*>([\s\S]*?)<\/strikethrough>/gi, (_, inner) => `<s>${inner}</s>`)
        .replace(/<empty-line\b[^>]*\/?>/gi, "<hr />")
        .replace(/<image\b([^>]*?)\/?>/gi, (_, attrsStr) => {
          const a = EPUB_CORE.parseAttrs(attrsStr);
          const ref = (a["l:href"] || a["xlink:href"] || a.href || "").replace(/^#/, "").trim();
          const alt = EPUB_CORE._escapeHtml(a.alt || a.title || "");
          return ref ? `<img data-epub-src="${EPUB_CORE._escapeHtml(ref)}" alt="${alt}" />` : "";
        })
        .replace(/<a\b([^>]*)>/gi, (_, attrsStr) => {
          const a = EPUB_CORE.parseAttrs(attrsStr);
          const href = a["l:href"] || a["xlink:href"] || a.href || "";
          if (!href || /^(javascript|vbscript|data):/i.test(href)) return "<a>";
          if (/^https?:/i.test(href)) return `<a href="${EPUB_CORE._escapeHtml(href)}">`;
          return `<a data-epub-href="${EPUB_CORE._escapeHtml(href)}">`;
        })
        .replace(/<\/?section\b[^>]*>/gi, "");

      return EPUB_CORE._stripUnsafeTagsStrict(EPUB_CORE.sanitizeChapterHtml(s, ""));
    };

    let sections = EPUB_CORE._extractTopLevelXmlBlocks(bodyXml, "section");
    // Unwrap single root <section> that wraps multiple child <section>s cleanly
    if (sections.length === 1) {
      const innerSecs = EPUB_CORE._extractTopLevelXmlBlocks(sections[0].inner, "section");
      if (innerSecs.length >= 2) {
        const beforeInner = sections[0].inner.slice(0, sections[0].inner.indexOf("<section"));
        const preNoTitle = beforeInner.replace(/<title\b[^>]*>[\s\S]*?<\/title>/gi, "").replace(/<[^>]+>/g, "").trim();
        if (preNoTitle.length < 40) {
          sections = innerSecs;
        }
      }
    }

    const chapters = [];
    if (sections.length > 0) {
      for (const sec of sections) {
        const secTitleM = sec.inner.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
        const secTitle = secTitleM
          ? EPUB_CORE.decodeXmlEntities(secTitleM[1].replace(/<\/p>\s*<p\b[^>]*>/gi, " — ").replace(/<[^>]+>/g, " "))
          : `Section ${chapters.length + 1}`;
        const html = convertFb2FragmentToHtml(sec.inner, false);
        const plainText = EPUB_CORE._htmlToPlainText(html);
        if (!plainText && !/<img\b/i.test(html)) continue;
        chapters.push({
          id: `ch-${chapters.length + 1}`,
          title: secTitle || `Section ${chapters.length + 1}`,
          html,
          plainText,
        });
      }
    }

    if (chapters.length === 0 && bodyXml.trim()) {
      const html = convertFb2FragmentToHtml(bodyXml, false);
      chapters.push({
        id: "ch-1",
        title,
        html: html || "<p></p>",
        plainText: EPUB_CORE._htmlToPlainText(html),
      });
    }

    return {
      meta: { title, author, format: "fb2", language, ...(annotation ? { description: annotation } : {}) },
      chapters,
      ...(coverBytes ? { coverBytes, coverMime } : {}),
      binaries,
    };
  },

  parseCbzBook(uint8Array, filename = "") {
    const bytes = uint8Array instanceof Uint8Array ? uint8Array : new Uint8Array(uint8Array);
    const fnMeta = EPUB_CORE._metaFromBookFilename(filename);
    const entries = EPUB_CORE.parseZipEntries(bytes);

    let title = fnMeta.title || "Untitled Comic";
    let author = fnMeta.author || "";
    let description = "";

    // Optional ComicInfo.xml metadata enrichment (synchronous when stored or Node zlib)
    const comicInfoEntry = EPUB_CORE.findEntry(entries, "ComicInfo.xml");
    if (comicInfoEntry) {
      const ciBytes = EPUB_CORE._extractZipEntrySync(bytes, comicInfoEntry);
      if (ciBytes && ciBytes.byteLength > 0) {
        const ciXml = new TextDecoder("utf-8").decode(ciBytes);
        const ciTag = (name) => {
          const m = ciXml.match(new RegExp(`<${name}\\b[^>]*>([\\s\\S]*?)<\\/${name}>`, "i"));
          return m ? EPUB_CORE.decodeXmlEntities(m[1].replace(/<[^>]+>/g, " ")) : "";
        };
        const ciTitle = ciTag("Title") || ciTag("Series");
        const ciWriter = ciTag("Writer") || ciTag("Author");
        const ciSummary = ciTag("Summary");
        if (ciTitle) title = ciTitle;
        if (ciWriter) author = ciWriter;
        if (ciSummary) description = ciSummary.slice(0, 600);
      }
    }

    const imageEntries = [];
    for (const entry of entries.values()) {
      const name = String(entry.name || "");
      if (!name || name.endsWith("/")) continue;
      if (name.startsWith("__MACOSX/") || /(?:^|\/)\._/.test(name) || /(?:^|\/)\./.test(name)) continue;
      if (!/\.(jpe?g|png|webp|gif)$/i.test(name)) continue;
      imageEntries.push(entry);
    }

    imageEntries.sort((a, b) => EPUB_CORE._naturalSortStrings(a.name, b.name));

    const mimeForPath = (p) => {
      const ext = String(p || "").split(".").pop().toLowerCase();
      if (ext === "png") return "image/png";
      if (ext === "webp") return "image/webp";
      if (ext === "gif") return "image/gif";
      return "image/jpeg";
    };

    const chapters = imageEntries.map((entry, idx) => {
      const pageNum = idx + 1;
      const pageTitle = `Page ${pageNum}`;
      const safePath = EPUB_CORE._escapeHtml(entry.name);
      return {
        id: `page-${pageNum}`,
        title: pageTitle,
        html: `<figure class="at-cbz-page"><img data-epub-src="${safePath}" alt="${pageTitle}" /></figure>`,
        plainText: pageTitle,
        pagePath: entry.name,
        mime: mimeForPath(entry.name),
      };
    });

    let coverBytes = null;
    let coverMime = "";
    if (imageEntries.length > 0) {
      const first = imageEntries[0];
      const extracted = EPUB_CORE._extractZipEntrySync(bytes, first);
      if (extracted && extracted.byteLength > 0) {
        coverBytes = extracted;
        coverMime = mimeForPath(first.name);
      }
    }

    return {
      meta: {
        title,
        author,
        format: "cbz",
        language: "en",
        pageCount: chapters.length,
        ...(description ? { description } : {}),
      },
      chapters,
      pages: imageEntries.map((e) => e.name),
      entries,
      ...(coverBytes ? { coverBytes, coverMime } : {}),
      async getPageBytes(pagePath) {
        return await EPUB_CORE.extractEntryBytes(bytes, entries, pagePath);
      },
    };
  },

  parseMdBook(mdText, filename = "") {
    const raw = EPUB_CORE._decodeInputText(mdText).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
    const fnMeta = EPUB_CORE._metaFromBookFilename(filename);

    let title = "";
    let author = "";
    let language = "en";
    let description = "";
    let body = raw;

    const fmM = raw.match(/^---\n([\s\S]*?)\n---\n*/);
    if (fmM) {
      const fmText = fmM[1];
      const grab = (key) => {
        const m = fmText.match(new RegExp(`^${key}\\s*:\\s*(.+)$`, "im"));
        if (!m) return "";
        return m[1].trim().replace(/^\[|\]$/g, "").replace(/^["']|["']$/g, "").trim();
      };
      title = grab("title");
      author = grab("author");
      language = grab("language") || "en";
      description = grab("description");
      body = raw.slice(fmM[0].length);
    }

    const mdInlineToHtml = (s) => {
      const codeSpans = [];
      let out = EPUB_CORE._escapeHtml(s).replace(/`([^`]+)`/g, (_, code) => {
        const idx = codeSpans.push(`<code>${code}</code>`) - 1;
        return `\uE002${idx}\uE003`;
      });
      out = out
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>')
        .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
        .replace(/__([^_]+)__/g, "<strong>$1</strong>")
        .replace(/(^|[\s([{"'“‘—–-])\*([^*\n]+)\*/g, "$1<em>$2</em>")
        .replace(/(^|[\s([{"'“‘—–-])_([^_\n]+)_/g, "$1<em>$2</em>")
        .replace(/~~([^~]+)~~/g, "<s>$1</s>");
      return out.replace(/\uE002(\d+)\uE003/g, (_, idx) => codeSpans[Number(idx)] || "");
    };

    const mdBlockToHtml = (md) => {
      const lines = String(md || "").split("\n");
      const parts = [];
      let i = 0;
      while (i < lines.length) {
        const line = lines[i];
        const trimmed = line.trim();
        if (!trimmed) {
          i++;
          continue;
        }
        if (/^```/.test(trimmed)) {
          const codeLines = [];
          i++;
          while (i < lines.length && !/^```/.test(lines[i].trim())) {
            codeLines.push(lines[i]);
            i++;
          }
          if (i < lines.length) i++;
          parts.push(`<pre><code>${EPUB_CORE._escapeHtml(codeLines.join("\n"))}</code></pre>`);
          continue;
        }
        const hM = trimmed.match(/^(#{1,6})\s+(.+)$/);
        if (hM) {
          const lvl = Math.min(6, Math.max(1, hM[1].length));
          parts.push(`<h${lvl}>${mdInlineToHtml(hM[2].trim())}</h${lvl}>`);
          i++;
          continue;
        }
        if (/^(?:[-*_]\s*){3,}$/.test(trimmed)) {
          parts.push("<hr />");
          i++;
          continue;
        }
        if (/^>\s?/.test(trimmed)) {
          const qLines = [];
          while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
            qLines.push(lines[i].replace(/^\s*>\s?/, ""));
            i++;
          }
          parts.push(`<blockquote><p>${mdInlineToHtml(qLines.join(" ").trim())}</p></blockquote>`);
          continue;
        }
        if (/^[-*+]\s+/.test(trimmed)) {
          const items = [];
          while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
            items.push(`<li>${mdInlineToHtml(lines[i].replace(/^\s*[-*+]\s+/, "").trim())}</li>`);
            i++;
          }
          parts.push(`<ul>${items.join("")}</ul>`);
          continue;
        }
        if (/^\d+\.\s+/.test(trimmed)) {
          const items = [];
          while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
            items.push(`<li>${mdInlineToHtml(lines[i].replace(/^\s*\d+\.\s+/, "").trim())}</li>`);
            i++;
          }
          parts.push(`<ol>${items.join("")}</ol>`);
          continue;
        }
        const pLines = [];
        while (
          i < lines.length &&
          lines[i].trim() &&
          !/^(?:#{1,6}\s+|```|>\s?|[-*+]\s+|\d+\.\s+|(?:[-*_]\s*){3,}$)/.test(lines[i].trim())
        ) {
          pLines.push(lines[i].trim());
          i++;
        }
        if (pLines.length) parts.push(`<p>${mdInlineToHtml(pLines.join(" "))}</p>`);
      }
      return EPUB_CORE._stripUnsafeTagsStrict(parts.join("\n"));
    };

    const h1TitleM = body.match(/^#\s+(.+)$/m);
    if (!title && h1TitleM) title = h1TitleM[1].trim();
    if (!title) title = fnMeta.title || "Untitled Book";
    if (!author) author = fnMeta.author || "";

    // Split on `## ` chapter headings if >= 2 exist
    const h2Re = /^##\s+(.+)$/gm;
    const h2Hits = [];
    let m;
    while ((m = h2Re.exec(body)) !== null) {
      h2Hits.push({ index: m.index, title: m[1].trim() });
    }

    const chapters = [];
    if (h2Hits.length >= 2) {
      const pre = body.slice(0, h2Hits[0].index).trim();
      const preBodyNoTitle = pre.replace(/^#\s+[^\n]+\n*/m, "").replace(/^\*[^*\n]+\*\s*$/m, "").trim();
      if (preBodyNoTitle.length >= 30) {
        const html = mdBlockToHtml(pre);
        chapters.push({ id: `ch-${chapters.length + 1}`, title: "Introduction", html, plainText: EPUB_CORE._htmlToPlainText(html) });
      }
      for (let i = 0; i < h2Hits.length; i++) {
        const start = h2Hits[i].index;
        const end = i + 1 < h2Hits.length ? h2Hits[i + 1].index : body.length;
        const seg = body.slice(start, end).trim();
        const html = mdBlockToHtml(seg);
        chapters.push({
          id: `ch-${chapters.length + 1}`,
          title: h2Hits[i].title || `Section ${chapters.length + 1}`,
          html,
          plainText: EPUB_CORE._htmlToPlainText(html),
        });
      }
    } else {
      const html = mdBlockToHtml(body);
      chapters.push({ id: "ch-1", title, html: html || "<p></p>", plainText: EPUB_CORE._htmlToPlainText(html) });
    }

    return {
      meta: { title, author, format: "md", language, ...(description ? { description } : {}) },
      chapters,
    };
  },

  async openBook(inputBytesOrText, pathOrName = "") {
    const det = EPUB_CORE.detectBookFormat(pathOrName);
    if (!det.supported) {
      throw new Error(det.message || "Unsupported book format.");
    }
    if (det.format === "pdf") {
      throw new Error("PDF files open in Obsidian's native PDF viewer.");
    }
    if (det.format === "epub") {
      const opened = await EPUB_CORE.openEpub(inputBytesOrText);
      opened.format = "epub";
      return opened;
    }

    let parsed;
    if (det.format === "cbz") {
      const bytes = inputBytesOrText instanceof Uint8Array ? inputBytesOrText : new Uint8Array(inputBytesOrText);
      parsed = EPUB_CORE.parseCbzBook(bytes, pathOrName);
    } else {
      const text = EPUB_CORE._decodeInputText(inputBytesOrText);
      if (det.format === "txt") parsed = EPUB_CORE.parseTxtBook(text, pathOrName);
      else if (det.format === "html") parsed = EPUB_CORE.parseHtmlBook(text, pathOrName);
      else if (det.format === "fb2") parsed = EPUB_CORE.parseFb2Book(text, pathOrName);
      else if (det.format === "md") parsed = EPUB_CORE.parseMdBook(text, pathOrName);
      else throw new Error(`Unsupported reader format: ${det.format}`);
    }

    const chapters = Array.isArray(parsed.chapters) && parsed.chapters.length > 0
      ? parsed.chapters
      : [{ id: "ch-1", title: parsed.meta?.title || "Section 1", html: "<p></p>", plainText: "" }];

    const spine = chapters.map((ch, idx) => ({
      id: ch.id || `ch-${idx + 1}`,
      href: `${ch.id || `ch-${idx + 1}`}.xhtml`,
      fullPath: `${ch.id || `ch-${idx + 1}`}.xhtml`,
    }));
    const toc = chapters.map((ch, idx) => ({
      label: ch.title || `Section ${idx + 1}`,
      href: spine[idx].href,
      fullPath: spine[idx].fullPath,
      anchor: "",
    }));

    const binaries = parsed.binaries || {};
    return {
      title: parsed.meta?.title || "Untitled Book",
      author: parsed.meta?.author || "",
      language: parsed.meta?.language || "en",
      description: parsed.meta?.description || "",
      format: det.format,
      meta: parsed.meta,
      chapters,
      spine,
      toc,
      coverPath: "",
      coverBytes: parsed.coverBytes || null,
      coverMime: parsed.coverMime || "",
      async getChapterHtml(idx) {
        const ch = chapters[idx];
        return ch ? ch.html : "<p>End of book.</p>";
      },
      async getResourceBytes(resPath) {
        if (!resPath) return null;
        if (det.format === "cbz" && typeof parsed.getPageBytes === "function") {
          return await parsed.getPageBytes(resPath);
        }
        if (det.format === "fb2") {
          const cleanId = String(resPath).replace(/^#/, "");
          if (binaries[cleanId]) return binaries[cleanId].bytes;
          const low = cleanId.toLowerCase();
          for (const [k, v] of Object.entries(binaries)) {
            if (k.toLowerCase() === low) return v.bytes;
          }
        }
        return null;
      },
      getResourceMime(resPath) {
        if (det.format === "fb2" && resPath) {
          const cleanId = String(resPath).replace(/^#/, "");
          if (binaries[cleanId]) return binaries[cleanId].mime;
          const low = cleanId.toLowerCase();
          for (const [k, v] of Object.entries(binaries)) {
            if (k.toLowerCase() === low) return v.mime;
          }
        }
        return "";
      },
    };
  },

  htmlToCleanMarkdown(html) {
    let s = String(html || "");
    if (!s.trim()) return "";

    // Extract <body> inner content if a full document was supplied
    const bodyM = s.match(/<body\b[^>]*>([\s\S]*?)<\/body>/i);
    if (bodyM) s = bodyM[1];

    // Strip non-content / dangerous blocks completely
    s = s
      .replace(/<\?[\s\S]*?\?>/g, "")
      .replace(/<!DOCTYPE[\s\S]*?>/gi, "")
      .replace(/<!--[\s\S]*?-->/g, "")
      .replace(/<(script|style|iframe|object|embed|applet|form|input|button|textarea|select|head|meta|link|base|noscript|template|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
      .replace(/<(script|style|iframe|object|embed|applet|form|input|button|textarea|select|meta|link|base|svg)\b[^>]*\/?>/gi, "");

    const codeTokens = [];
    const stash = (mdSnippet) => {
      const idx = codeTokens.push(mdSnippet) - 1;
      return `\uE000CODE${idx}\uE001`;
    };

    // 1. Preserve fenced <pre><code>...</code></pre> and <pre>...</pre> blocks verbatim
    s = s.replace(/<pre\b[^>]*>\s*<code\b([^>]*)>([\s\S]*?)<\/code>\s*<\/pre>/gi, (_, attrsStr, inner) => {
      const attrs = EPUB_CORE.parseAttrs(attrsStr || "");
      const langM = String(attrs.class || "").match(/(?:lang|language)-([a-z0-9_+-]+)/i);
      const lang = langM ? langM[1].toLowerCase() : "";
      const decoded = EPUB_CORE._decodeHtmlEntitiesPreserveWs(inner.replace(/<[^>]+>/g, ""))
        .replace(/^\n+|\n+$/g, "");
      return `\n\n${stash(`\`\`\`${lang}\n${decoded}\n\`\`\``)}\n\n`;
    });
    s = s.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, inner) => {
      const decoded = EPUB_CORE._decodeHtmlEntitiesPreserveWs(inner.replace(/<[^>]+>/g, ""))
        .replace(/^\n+|\n+$/g, "");
      return `\n\n${stash(`\`\`\`\n${decoded}\n\`\`\``)}\n\n`;
    });

    // 2. Preserve inline <code>...</code>
    s = s.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, inner) => {
      const decoded = EPUB_CORE._decodeHtmlEntitiesPreserveWs(inner.replace(/<[^>]+>/g, ""))
        .replace(/\s+/g, " ")
        .trim();
      if (!decoded) return "";
      const fence = decoded.includes("`") ? "``" : "`";
      const pad = decoded.startsWith("`") || decoded.endsWith("`") ? " " : "";
      return stash(`${fence}${pad}${decoded}${pad}${fence}`);
    });

    const convertInline = (frag) => {
      let t = String(frag || "");
      t = t.replace(/<br\s*\/?>/gi, "\n");
      t = t.replace(/<img\b([^>]*?)\/?>/gi, (_, attrsStr) => {
        const a = EPUB_CORE.parseAttrs(attrsStr);
        const src = String(a.src || "").trim();
        const alt = String(a.alt || "").replace(/[\[\]\r\n]+/g, " ").trim();
        if (src && /^https?:\/\//i.test(src)) return `![${alt}](${src})`;
        return "";
      });
      t = t.replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrsStr, inner) => {
        const a = EPUB_CORE.parseAttrs(attrsStr);
        const href = String(a.href || "").trim();
        const label = convertInline(inner).replace(/\s+/g, " ").trim();
        if (!label) return "";
        if (href && /^https?:\/\//i.test(href)) return `[${label}](${href})`;
        return label;
      });
      const wrapInline = (htmlStr, tagRe, marker) =>
        htmlStr.replace(tagRe, (_, inner) => {
          const text = inner.replace(/^\s+|\s+$/g, "");
          if (!text) return "";
          const lead = /^\s/.test(inner) ? " " : "";
          const trail = /\s$/.test(inner) ? " " : "";
          return `${lead}${marker}${text}${marker}${trail}`;
        });
      // Two passes handle nested <em><strong>...</strong></em>
      for (let pass = 0; pass < 2; pass++) {
        t = wrapInline(t, /<(?:strong|b)\b[^>]*>([\s\S]*?)<\/(?:strong|b)>/gi, "**");
        t = wrapInline(t, /<(?:em|i|cite)\b[^>]*>([\s\S]*?)<\/(?:em|i|cite)>/gi, "*");
        t = wrapInline(t, /<(?:s|del)\b[^>]*>([\s\S]*?)<\/(?:s|del)>/gi, "~~");
      }
      t = t.replace(/<[^>]+>/g, "");
      t = EPUB_CORE._decodeHtmlEntitiesPreserveWs(t);
      return t;
    };

    // 3. Blockquotes (prefix every paragraph line with `> `)
    s = s.replace(/<blockquote\b[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, inner) => {
      const innerMd = EPUB_CORE.htmlToCleanMarkdown(inner);
      if (!innerMd) return "";
      const quoted = innerMd
        .split("\n")
        .map((ln) => (ln.trim() ? `> ${ln}` : ">"))
        .join("\n")
        .replace(/(?:^|\n)>(?:\n>)+/g, "\n>");
      return `\n\n${quoted}\n\n`;
    });

    // 4. Lists (<ul> and <ol>)
    s = s.replace(/<ul\b[^>]*>([\s\S]*?)<\/ul>/gi, (_, inner) => {
      const items = [];
      const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let lm;
      while ((lm = liRe.exec(inner)) !== null) {
        const txt = convertInline(lm[1]).replace(/\s*\n+\s*/g, " ").replace(/[ \t]+/g, " ").trim();
        if (txt) items.push(`- ${txt}`);
      }
      return items.length ? `\n\n${items.join("\n")}\n\n` : "\n\n";
    });
    s = s.replace(/<ol\b[^>]*>([\s\S]*?)<\/ol>/gi, (_, inner) => {
      const items = [];
      const liRe = /<li\b[^>]*>([\s\S]*?)<\/li>/gi;
      let lm;
      let num = 1;
      while ((lm = liRe.exec(inner)) !== null) {
        const txt = convertInline(lm[1]).replace(/\s*\n+\s*/g, " ").replace(/[ \t]+/g, " ").trim();
        if (txt) items.push(`${num++}. ${txt}`);
      }
      return items.length ? `\n\n${items.join("\n")}\n\n` : "\n\n";
    });

    // 5. Tables (clean Markdown pipe tables)
    s = s.replace(/<table\b[^>]*>([\s\S]*?)<\/table>/gi, (_, inner) => {
      const rows = [];
      const trRe = /<tr\b[^>]*>([\s\S]*?)<\/tr>/gi;
      let rm;
      while ((rm = trRe.exec(inner)) !== null) {
        const cells = [];
        const cellRe = /<(?:th|td)\b[^>]*>([\s\S]*?)<\/(?:th|td)>/gi;
        let cm;
        while ((cm = cellRe.exec(rm[1])) !== null) {
          cells.push(convertInline(cm[1]).replace(/\|/g, "\\|").replace(/\s+/g, " ").trim());
        }
        if (cells.length) rows.push(cells);
      }
      if (rows.length === 0) return "\n\n";
      const colCount = Math.max(...rows.map((r) => r.length));
      const padRow = (r) => {
        const padded = r.slice();
        while (padded.length < colCount) padded.push("");
        return `| ${padded.join(" | ")} |`;
      };
      const lines = [padRow(rows[0]), `| ${Array(colCount).fill("---").join(" | ")} |`, ...rows.slice(1).map(padRow)];
      return `\n\n${lines.join("\n")}\n\n`;
    });

    // 6. Headings (<h1>..<h6>)
    s = s.replace(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, lvlStr, inner) => {
      const lvl = Math.min(6, Math.max(1, Number(lvlStr) || 2));
      const txt = convertInline(inner).replace(/\s+/g, " ").trim();
      return txt ? `\n\n${"#".repeat(lvl)} ${txt}\n\n` : "\n\n";
    });

    // 7. Horizontal rules
    s = s.replace(/<hr\b[^>]*\/?>/gi, "\n\n---\n\n");

    // 8. Paragraphs & block wrappers
    s = s.replace(/<p\b[^>]*>([\s\S]*?)<\/p>/gi, (_, inner) => {
      const txt = convertInline(inner)
        .split("\n")
        .map((ln) => ln.replace(/[ \t]+/g, " ").trim())
        .join("\n")
        .trim();
      return txt ? `\n\n${txt}\n\n` : "\n\n";
    });

    s = s
      .replace(/<\/(?:div|section|article|aside|header|footer|main|figure|figcaption|dl|dt|dd)>/gi, "\n\n")
      .replace(/<(?:div|section|article|aside|header|footer|main|figure|figcaption|dl|dt|dd)\b[^>]*>/gi, "\n\n");

    // 9. Remaining inline markup & entity decode
    s = convertInline(s);

    // 10. Clean whitespace per line without touching stashed code blocks
    const cleanedLines = s
      .replace(/\r\n?/g, "\n")
      .split("\n")
      .map((ln) => {
        if (ln.includes("\uE000CODE")) return ln.trim();
        return ln.replace(/[ \t]+/g, " ").replace(/[ \t]+$/g, "").replace(/^[ \t]+(?![>-])/, "");
      });

    let out = cleanedLines.join("\n").replace(/\n{3,}/g, "\n\n").trim();

    // 11. Restore code blocks and inline code spans verbatim
    out = out.replace(/\uE000CODE(\d+)\uE001/g, (_, idx) => codeTokens[Number(idx)] || "");
    return out.replace(/\n{3,}/g, "\n\n").trim();
  },

  convertBookToMarkdown(bookMeta = {}, chapters = [], opts = {}) {
    const flavor = String(opts?.flavor || "editorial").toLowerCase() === "minimal" ? "minimal" : "editorial";
    const split = String(opts?.split || "single").toLowerCase() === "folder" ? "folder" : "single";

    const title = String(bookMeta?.title || "Untitled Book").replace(/[\r\n]+/g, " ").trim() || "Untitled Book";
    const author = String(bookMeta?.author || "").replace(/[\r\n]+/g, " ").trim();
    const format = String(bookMeta?.format || "epub").toLowerCase().replace(/^\./, "");
    const source = String(bookMeta?.source || bookMeta?.local_path || bookMeta?.local_epub_path || "").trim();
    const converted =
      opts?.convertedDate && /^\d{4}-\d{2}-\d{2}$/.test(String(opts.convertedDate))
        ? String(opts.convertedDate)
        : typeof window !== "undefined" && window.moment
        ? window.moment().format("YYYY-MM-DD")
        : new Date().toISOString().slice(0, 10);

    const sanitizeFilePart = (rawName, fallback = "Untitled") => {
      const cleaned = String(rawName || "")
        .replace(/[\\/:*?"<>|#^\[\]]+/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/^\.+|\.+$/g, "")
        .slice(0, 80)
        .trim();
      return cleaned || fallback;
    };

    const escapeYaml = (val) =>
      `"${String(val || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/[\r\n]+/g, " ")}"`;

    const slugAnchor = (heading) =>
      String(heading || "")
        .toLowerCase()
        .replace(/[^a-z0-9\s-]/g, "")
        .trim()
        .replace(/\s+/g, "-") || "section";

    const normCompare = (s) =>
      String(s || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "");

    const rawChapters = Array.isArray(chapters) ? chapters : [];
    const processed = [];

    for (let i = 0; i < rawChapters.length; i++) {
      const ch = rawChapters[i] || {};
      const chTitle = String(ch.title || `Chapter ${i + 1}`).replace(/[\r\n]+/g, " ").trim() || `Chapter ${i + 1}`;
      let bodyMd =
        typeof ch.markdown === "string" && ch.markdown.trim()
          ? ch.markdown.trim()
          : ch.html
          ? EPUB_CORE.htmlToCleanMarkdown(ch.html)
          : String(ch.plainText || "").trim();

      // Strip a duplicate leading heading matching this chapter's title so we never repeat `## Ch 1\n\n# Ch 1`
      const firstHeadingM = bodyMd.match(/^(#{1,6})\s+([^\n]+)(?:\n+|$)/);
      if (firstHeadingM) {
        const leadText = firstHeadingM[2].trim();
        if (normCompare(leadText) === normCompare(chTitle)) {
          bodyMd = bodyMd.slice(firstHeadingM[0].length).trim();
        }
      }

      // In single-note mode, demote any H1/H2 inside chapter body to H3 so chapters stay cleanly at `## `
      const demotedForSingle = bodyMd.replace(/^(#{1,2})(\s+)/gm, "###$2");
      // In folder mode, demote any H1 inside chapter body to H2 so chapter file title stays `# `
      const demotedForFolder = bodyMd.replace(/^#(\s+)/gm, "##$1");

      if (!bodyMd && rawChapters.length > 1) continue;
      processed.push({
        index: processed.length + 1,
        title: chTitle,
        singleBody: demotedForSingle,
        folderBody: demotedForFolder,
      });
    }

    if (processed.length === 0) {
      processed.push({
        index: 1,
        title: title,
        singleBody: "",
        folderBody: "",
      });
    }

    const safeBookBase = sanitizeFilePart(title, "Untitled Book");

    if (split === "folder") {
      const padLen = processed.length >= 100 ? 3 : 2;
      const usedNames = new Set(["00 - index.md"]);
      const chapterFiles = processed.map((ch) => {
        const numStr = String(ch.index).padStart(padLen, "0");
        const safeCh = sanitizeFilePart(ch.title, `Chapter ${ch.index}`);
        let relPath = `${numStr} - ${safeCh}.md`;
        let dup = 2;
        while (usedNames.has(relPath.toLowerCase())) {
          relPath = `${numStr} - ${safeCh} (${dup++}).md`;
        }
        usedNames.add(relPath.toLowerCase());
        return { ...ch, numStr, relPath };
      });

      const tocLines = chapterFiles.map(
        (cf) => `- [${cf.numStr} · ${cf.title}](${encodeURI(cf.relPath)})`
      );

      let indexContent;
      if (flavor === "editorial") {
        const fmLines = [
          "---",
          "type: book-text",
          `title: ${escapeYaml(title)}`,
          ...(author ? [`author: ${escapeYaml(author)}`] : []),
          ...(source ? [`source: ${escapeYaml(source)}`] : []),
          `format: ${escapeYaml(format)}`,
          `chapters: ${chapterFiles.length}`,
          `converted: ${escapeYaml(converted)}`,
          "---",
          "",
          `# ${title}`,
          ...(author ? ["", `*by ${author}*`] : []),
          "",
          "## Contents",
          "",
          ...tocLines,
          "",
        ];
        indexContent = fmLines.join("\n");
      } else {
        const minLines = [
          `# ${title}`,
          ...(author ? ["", `*${author}*`] : []),
          "",
          ...chapterFiles.map((cf) => `- [${cf.title}](${encodeURI(cf.relPath)})`),
          "",
        ];
        indexContent = minLines.join("\n");
      }

      const files = [{ relPath: "00 - Index.md", content: indexContent }];

      for (let i = 0; i < chapterFiles.length; i++) {
        const cf = chapterFiles[i];
        let content;
        if (flavor === "editorial") {
          const navBits = [];
          if (i > 0) navBits.push(`[← ${chapterFiles[i - 1].title}](${encodeURI(chapterFiles[i - 1].relPath)})`);
          navBits.push(`[Contents](${encodeURI("00 - Index.md")})`);
          if (i + 1 < chapterFiles.length) navBits.push(`[${chapterFiles[i + 1].title} →](${encodeURI(chapterFiles[i + 1].relPath)})`);
          const lines = [
            "---",
            "type: book-chapter",
            `book: ${escapeYaml(title)}`,
            `chapter: ${cf.index}`,
            `title: ${escapeYaml(cf.title)}`,
            ...(author ? [`author: ${escapeYaml(author)}`] : []),
            `format: ${escapeYaml(format)}`,
            "---",
            "",
            `# ${cf.title}`,
            ...(cf.folderBody ? ["", cf.folderBody] : []),
            "",
            "---",
            "",
            navBits.join(" · "),
            "",
          ];
          content = lines.join("\n");
        } else {
          content = [
            `# ${cf.title}`,
            ...(cf.folderBody ? ["", cf.folderBody] : []),
            "",
          ].join("\n");
        }
        files.push({ relPath: cf.relPath, content });
      }

      return {
        mode: "folder",
        flavor,
        folderName: safeBookBase,
        indexRelPath: "00 - Index.md",
        chapterCount: chapterFiles.length,
        files,
      };
    }

    // Single-file Markdown output
    const relPath = `${safeBookBase}.md`;
    let content;
    if (flavor === "editorial") {
      const tocLines =
        processed.length >= 2
          ? [
              "",
              "## Contents",
              "",
              ...processed.map((ch) => `- [${ch.title}](#${slugAnchor(ch.title)})`),
            ]
          : [];
      const chBlocks = processed.map((ch) =>
        [`## ${ch.title}`, ...(ch.singleBody ? ["", ch.singleBody] : [])].join("\n")
      );
      const parts = [
        "---",
        "type: book-text",
        `title: ${escapeYaml(title)}`,
        ...(author ? [`author: ${escapeYaml(author)}`] : []),
        ...(source ? [`source: ${escapeYaml(source)}`] : []),
        `format: ${escapeYaml(format)}`,
        `chapters: ${processed.length}`,
        `converted: ${escapeYaml(converted)}`,
        "---",
        "",
        `# ${title}`,
        ...(author ? ["", `*by ${author}*`] : []),
        ...tocLines,
        "",
        "---",
        "",
        chBlocks.join("\n\n---\n\n"),
        "",
      ];
      content = parts.join("\n");
    } else {
      const chBlocks = processed.map((ch) =>
        [`## ${ch.title}`, ...(ch.singleBody ? ["", ch.singleBody] : [])].join("\n")
      );
      const parts = [
        `# ${title}`,
        ...(author ? ["", `*${author}*`] : []),
        "",
        chBlocks.join("\n\n"),
        "",
      ];
      content = parts.join("\n");
    }

    return {
      mode: "single",
      flavor,
      relPath,
      chapterCount: processed.length,
      files: [{ relPath, content }],
    };
  },

  async extractChaptersFromOpenedBook(openedBook) {
    if (!openedBook) return [];
    if (Array.isArray(openedBook.chapters) && openedBook.chapters.length > 0) {
      return openedBook.chapters.map((ch, idx) => ({
        id: ch.id || `ch-${idx + 1}`,
        title: ch.title || `Section ${idx + 1}`,
        html: ch.html || "",
        plainText: ch.plainText || "",
      }));
    }
    const spine = Array.isArray(openedBook.spine) ? openedBook.spine : [];
    const tocMap = new Map((Array.isArray(openedBook.toc) ? openedBook.toc : []).map((t) => [t.fullPath, t.label]));
    const out = [];
    for (let i = 0; i < spine.length; i++) {
      const sp = spine[i];
      let html = "";
      try {
        html = await openedBook.getChapterHtml(i);
      } catch (_) {
        continue;
      }
      const chTitle = tocMap.get(sp.fullPath) || `Section ${i + 1}`;
      out.push({
        id: sp.id || `ch-${i + 1}`,
        title: String(chTitle).replace(/[,\s]+$/, "") || `Section ${i + 1}`,
        html,
      });
    }
    return out;
  },

  async searchBook(epub, rawQuery, maxHits = 30) {
    const q = String(rawQuery || "").trim().toLowerCase();
    if (!epub || !Array.isArray(epub.spine) || q.length < 2) return [];
    const hits = [];
    const tocMap = new Map((epub.toc || []).map((t) => [t.fullPath, t.label]));
    for (let idx = 0; idx < epub.spine.length && hits.length < maxHits; idx++) {
      const sp = epub.spine[idx];
      let html = "";
      try {
        html = await epub.getChapterHtml(idx);
      } catch (_) {
        continue;
      }
      const plain = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
      const lower = plain.toLowerCase();
      let pos = 0;
      let perChapter = 0;
      while ((pos = lower.indexOf(q, pos)) !== -1 && hits.length < maxHits && perChapter < 4) {
        const start = Math.max(0, pos - 48);
        const end = Math.min(plain.length, pos + q.length + 72);
        const snippet = (start > 0 ? "…" : "") + plain.slice(start, end).trim() + (end < plain.length ? "…" : "");
        hits.push({
          chapterIndex: idx,
          chapterLabel: tocMap.get(sp.fullPath) || `Section ${idx + 1}`,
          snippet,
          matchText: plain.slice(pos, pos + q.length),
        });
        pos += q.length;
        perChapter++;
      }
    }
    return hits;
  },
};

const QUOTES = [
  "What would you like to finish today?",
  "Which note would help you take the next step?",
  "What did you learn yesterday?"
];
const FALLBACK_STILLS = ["assets/images/hero.jpg"];
const SHELF_BOOKS = [];
