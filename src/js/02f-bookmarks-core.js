/* ==========================================================================
   BOOKMARKS PURE CORE — Cosmos × Savee × MyMind × Fabric (Wave 24 Unified)
   Pure, deterministic, zero-DOM / zero-Node bookmark classification, domain
   extraction, HTML OG/metadata extraction, Obsidian-native Markdown round-trip
   storage (with unified priority levels, flagged, read/unread, opens,
   lastOpened, createdAt, collections), multi-source merge, Saved Flows
   evaluation, fuzzy filtering, portable exports, bookmarklet builder,
   Obsidian protocol handler sanitization, and bespoke typographic accents.
   ========================================================================== */

(function extendCoreWithBookmarksCosmos() {
  const BOOKMARK_KINDS = ["article", "tool", "design", "video", "code", "shopping", "reference"];

  const KIND_LABELS = {
    article: "Articles",
    tool: "Tools",
    design: "Design",
    video: "Videos",
    code: "Code",
    shopping: "Shopping",
    reference: "Reference",
  };

  const KIND_SINGULAR = {
    article: "Article",
    tool: "Tool",
    design: "Design",
    video: "Video",
    code: "Code",
    shopping: "Shop",
    reference: "Reference",
  };

  const COLLECTION_SWATCHES = [
    { id: "copper", label: "Copper", color: "#d9844e" },
    { id: "sage", label: "Sage", color: "#6fa884" },
    { id: "slate", label: "Slate", color: "#7b98c4" },
    { id: "terracotta", label: "Terracotta", color: "#d67a69" },
    { id: "ochre", label: "Ochre", color: "#cfa45b" },
    { id: "rose", label: "Rose", color: "#c47d92" },
  ];

  const DOMAIN_KIND_RULES = {
    video: [
      "youtube.com",
      "youtu.be",
      "m.youtube.com",
      "vimeo.com",
      "tiktok.com",
      "twitch.tv",
      "loom.com",
      "nebula.tv",
      "mubi.com",
      "frame.io",
      "dailymotion.com",
      "wistia.com",
      "bilibili.com",
      "criterionchannel.com",
    ],
    code: [
      "github.com",
      "gist.github.com",
      "raw.githubusercontent.com",
      "gitlab.com",
      "bitbucket.org",
      "codeberg.org",
      "npmjs.com",
      "pypi.org",
      "crates.io",
      "pkg.go.dev",
      "stackoverflow.com",
      "stackexchange.com",
      "codepen.io",
      "codesandbox.io",
      "jsfiddle.net",
      "replit.com",
      "stackblitz.com",
      "huggingface.co",
      "leetcode.com",
      "adventofcode.com",
      "hub.docker.com",
    ],
    design: [
      "cosmos.so",
      "are.na",
      "savee.it",
      "dribbble.com",
      "behance.net",
      "figma.com",
      "pinterest.com",
      "pin.it",
      "mymind.com",
      "awwwards.com",
      "godly.website",
      "minimal.gallery",
      "siteinspire.com",
      "mobbin.com",
      "layers.to",
      "read.cv",
      "fonts.google.com",
      "typewolf.com",
      "fontsinuse.com",
      "coolors.co",
      "unsplash.com",
      "pexels.com",
      "eyecandy.co",
      "film-grab.com",
      "shotdeck.com",
      "itsnicethat.com",
      "designboom.com",
      "wallpaper.com",
      "curated.design",
      "refero.design",
      "dark.design",
      "lapa.ninja",
      "visuelle.co.uk",
      "brandnew.underconsideration.com",
    ],
    reference: [
      "developer.mozilla.org",
      "wikipedia.org",
      "en.wikipedia.org",
      "wikidata.org",
      "w3.org",
      "caniuse.com",
      "devdocs.io",
      "rfc-editor.org",
      "man7.org",
      "arxiv.org",
      "scholar.google.com",
      "britannica.com",
      "docs.python.org",
      "nodejs.org",
      "tc39.es",
      "spec.whatwg.org",
      "mermaid.js.org",
      "help.obsidian.md",
      "docs.obsidian.md",
    ],
    shopping: [
      "amazon.com",
      "amazon.co.uk",
      "amazon.ca",
      "amazon.de",
      "amazon.jp",
      "amzn.to",
      "ebay.com",
      "etsy.com",
      "bhphotovideo.com",
      "adorama.com",
      "bestbuy.com",
      "ikea.com",
      "muji.us",
      "gumroad.com",
      "polar.sh",
      "shopify.com",
      "target.com",
      "walmart.com",
      "moment.com",
      "shopmoment.com",
      "peakdesign.com",
      "ugmonk.com",
      "grovemade.com",
    ],
    tool: [
      "linear.app",
      "notion.so",
      "notion.site",
      "raycast.com",
      "arc.net",
      "fabric.so",
      "raindrop.io",
      "milanote.com",
      "excalidraw.com",
      "tldraw.com",
      "miro.com",
      "airtable.com",
      "supabase.com",
      "cloudflare.com",
      "tailscale.com",
      "docker.com",
      "vercel.com",
      "netlify.com",
      "railway.app",
      "fly.io",
      "openai.com",
      "chatgpt.com",
      "claude.ai",
      "anthropic.com",
      "perplexity.ai",
      "cursor.com",
      "zed.dev",
      "warp.dev",
      "obsidian.md",
      "producthunt.com",
      "alternativeto.net",
      "morgen.so",
      "ticktick.com",
      "culturedcode.com",
      "syncthing.net",
      "netdata.cloud",
    ],
  };

  // Curated Obsidian Noir & Warm Parchment editorial poster palettes (deterministic by domain)
  const ACCENT_PALETTES = [
    {
      id: "copper",
      accent: "#d9844e",
      bgDark: "linear-gradient(148deg, #241913 0%, #151317 58%, #101014 100%)",
      bgLight: "linear-gradient(148deg, #f3e4d5 0%, #efe6da 58%, #e8dfd2 100%)",
      inkDark: "#f6efe5",
      inkLight: "#2c221b",
      mutedDark: "rgba(246, 239, 229, 0.62)",
      mutedLight: "rgba(44, 34, 27, 0.58)",
      border: "rgba(217, 132, 78, 0.30)",
    },
    {
      id: "sage",
      accent: "#6fa884",
      bgDark: "linear-gradient(148deg, #131f19 0%, #131617 58%, #101114 100%)",
      bgLight: "linear-gradient(148deg, #dfece2 0%, #ebeae2 58%, #e4e5dc 100%)",
      inkDark: "#eef4ef",
      inkLight: "#1f2b23",
      mutedDark: "rgba(238, 244, 239, 0.60)",
      mutedLight: "rgba(31, 43, 35, 0.58)",
      border: "rgba(111, 168, 132, 0.30)",
    },
    {
      id: "slate",
      accent: "#7b98c4",
      bgDark: "linear-gradient(148deg, #151a25 0%, #13141a 58%, #101015 100%)",
      bgLight: "linear-gradient(148deg, #e0e7f0 0%, #eae9e5 58%, #e2e4e8 100%)",
      inkDark: "#eef1f7",
      inkLight: "#1f2530",
      mutedDark: "rgba(238, 241, 247, 0.60)",
      mutedLight: "rgba(31, 37, 48, 0.58)",
      border: "rgba(123, 152, 196, 0.30)",
    },
    {
      id: "terracotta",
      accent: "#d67a69",
      bgDark: "linear-gradient(148deg, #251615 0%, #161316 58%, #111014 100%)",
      bgLight: "linear-gradient(148deg, #f2e1dc 0%, #efe6de 58%, #e8ddd6 100%)",
      inkDark: "#f7eeec",
      inkLight: "#2f201e",
      mutedDark: "rgba(247, 238, 236, 0.62)",
      mutedLight: "rgba(47, 32, 30, 0.58)",
      border: "rgba(214, 122, 105, 0.30)",
    },
    {
      id: "ochre",
      accent: "#cfa45b",
      bgDark: "linear-gradient(148deg, #231e13 0%, #161516 58%, #111013 100%)",
      bgLight: "linear-gradient(148deg, #f2ead6 0%, #efe9dc 58%, #e7e0d0 100%)",
      inkDark: "#f6f2e6",
      inkLight: "#2c261a",
      mutedDark: "rgba(246, 242, 230, 0.62)",
      mutedLight: "rgba(44, 38, 26, 0.58)",
      border: "rgba(207, 164, 91, 0.30)",
    },
    {
      id: "rose",
      accent: "#c47d92",
      bgDark: "linear-gradient(148deg, #22161d 0%, #151318 58%, #101014 100%)",
      bgLight: "linear-gradient(148deg, #f0e1e6 0%, #efe7e4 58%, #e7dde0 100%)",
      inkDark: "#f5edf0",
      inkLight: "#2d2025",
      mutedDark: "rgba(245, 237, 240, 0.60)",
      mutedLight: "rgba(45, 32, 37, 0.58)",
      border: "rgba(196, 125, 146, 0.30)",
    },
    {
      id: "bronze",
      accent: "#b58b63",
      bgDark: "linear-gradient(148deg, #1f1a15 0%, #151417 58%, #101014 100%)",
      bgLight: "linear-gradient(148deg, #ede3d7 0%, #eee7dd 58%, #e4dcd1 100%)",
      inkDark: "#f4eee6",
      inkLight: "#29231d",
      mutedDark: "rgba(244, 238, 230, 0.60)",
      mutedLight: "rgba(41, 35, 29, 0.58)",
      border: "rgba(181, 139, 99, 0.30)",
    },
    {
      id: "umber",
      accent: "#9b8c7c",
      bgDark: "linear-gradient(148deg, #1b1918 0%, #141316 58%, #0f0f13 100%)",
      bgLight: "linear-gradient(148deg, #e9e4dc 0%, #ede8e0 58%, #e3ddd4 100%)",
      inkDark: "#f2eee8",
      inkLight: "#25221f",
      mutedDark: "rgba(242, 238, 232, 0.60)",
      mutedLight: "rgba(37, 34, 31, 0.56)",
      border: "rgba(155, 140, 124, 0.28)",
    },
  ];

  function hashString(str = "") {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  const HTML_NAMED_ENTITIES = {
    amp: "&",
    quot: '"',
    apos: "'",
    lt: "<",
    gt: ">",
    nbsp: " ",
    mdash: "—",
    ndash: "–",
    hellip: "…",
    lsquo: "‘",
    rsquo: "’",
    ldquo: "“",
    rdquo: "”",
    middot: "·",
    bull: "•",
    copy: "©",
    trade: "™",
  };

  function decodeHtmlEntities(str = "") {
    return String(str || "")
      .replace(/&#x([0-9a-f]+);|&#(\d+);|&([a-z]+);/gi, (match, hex, dec, named) => {
        if (hex) {
          const cp = parseInt(hex, 16);
          return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
        }
        if (dec) {
          const cp = parseInt(dec, 10);
          return Number.isFinite(cp) && cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : "";
        }
        const key = String(named || "").toLowerCase();
        return Object.prototype.hasOwnProperty.call(HTML_NAMED_ENTITIES, key) ? HTML_NAMED_ENTITIES[key] : match;
      })
      .replace(/\s+/g, " ")
      .trim();
  }

  function normTags(raw) {
    if (typeof CORE.normalizeObsidianTags === "function") {
      return CORE.normalizeObsidianTags(raw || [], { lowercase: true });
    }
    const arr = Array.isArray(raw) ? raw : String(raw || "").split(/[,;\s]+/);
    const seen = new Set();
    const out = [];
    for (const item of arr) {
      const clean = String(typeof item === "object" && item ? item.slug || item.name || "" : item)
        .replace(/^#+/, "")
        .trim()
        .toLowerCase();
      if (clean && !seen.has(clean)) {
        seen.add(clean);
        out.push(clean);
      }
    }
    return out;
  }

  function normChannels(raw) {
    const arr = Array.isArray(raw)
      ? raw
      : typeof raw === "string"
        ? raw.split(/[,|]+/)
        : [];
    const seen = new Set();
    const out = [];
    for (const ch of arr) {
      const clean = String(ch || "").replace(/[\[\]]/g, "").trim();
      if (!clean || /^general$/i.test(clean)) continue;
      const k = clean.toLowerCase();
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(clean);
    }
    return out;
  }

  function extractBookmarkDomain(url = "") {
    const raw = String(url || "").trim();
    if (!raw) return "";
    const candidate = /^https?:\/\//i.test(raw)
      ? raw
      : /^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(raw)
        ? `https://${raw}`
        : "";
    if (!candidate) return "";
    try {
      const u = new URL(candidate);
      return String(u.hostname || "").toLowerCase().replace(/^www\./i, "");
    } catch (_) {
      const m = candidate.match(/^https?:\/\/([^/\s:?#]+)/i);
      return m ? m[1].toLowerCase().replace(/^www\./i, "") : "";
    }
  }

  function normalizeBookmarkUrl(url = "") {
    const raw = String(url || "").trim();
    if (!raw) return "";
    const withProto = /^https?:\/\//i.test(raw)
      ? raw
      : /^[a-z0-9.-]+\.[a-z]{2,}(?:[/:?#]|$)/i.test(raw)
        ? `https://${raw}`
        : raw;
    try {
      const u = new URL(withProto);
      const proto = u.protocol.toLowerCase();
      const host = u.hostname.toLowerCase();
      const port = u.port ? `:${u.port}` : "";
      const path = (u.pathname || "").replace(/\/+$/, "");
      const params = new URLSearchParams(u.search);
      const dropKeys = [];
      for (const k of params.keys()) {
        if (/^(?:utm_[a-z0-9_]+|fbclid|gclid|mc_cid|mc_eid)$/i.test(k)) {
          dropKeys.push(k);
        }
      }
      for (const dk of dropKeys) params.delete(dk);
      const qs = params.toString();
      const hash = u.hash && u.hash !== "#" ? u.hash : "";
      return `${proto}//${host}${port}${path}${qs ? `?${qs}` : ""}${hash}`.toLowerCase();
    } catch (_) {
      return withProto.replace(/\/+$/, "").toLowerCase();
    }
  }

  function resolveHttpAssetUrl(rawHref = "", baseUrl = "") {
    const clean = decodeHtmlEntities(rawHref).trim();
    if (!clean || /^(?:data|javascript|mailto|tel|blob):/i.test(clean)) return "";
    try {
      const resolved = baseUrl ? new URL(clean, baseUrl).href : new URL(clean).href;
      return /^https?:\/\//i.test(resolved) ? resolved : "";
    } catch (_) {
      return /^https?:\/\//i.test(clean) ? clean : "";
    }
  }

  function sanitizeBookmarkFetchUrl(url = "") {
    const raw = String(url || "").trim();
    if (!raw) return "";
    // Handle corrupted comma-concatenated bookmark URLs (e.g. "https://a.com/,https://a.com/")
    const primary = raw.split(/,(?=https?:\/\/)/i)[0].trim();
    return /^https?:\/\//i.test(primary) ? primary : "";
  }

  function isLikelyPlaceholderImageUrl(url = "") {
    const u = String(url || "").trim();
    if (!u) return true;
    return /(?:^|[/_-])(?:1x1|spacer|blank|pixel)\.(?:gif|png|jpg|jpeg|webp)(?:$|[?#])/i.test(u);
  }

  function inferDirectBookmarkCover(url = "") {
    const raw = sanitizeBookmarkFetchUrl(url);
    if (!raw) return "";
    if (typeof CORE !== "undefined" && typeof CORE.extractYoutubeThumb === "function") {
      const yt = CORE.extractYoutubeThumb(raw);
      if (yt) return yt;
    }
    try {
      const u = new URL(raw);
      if (/\.(?:jpe?g|png|webp|gif|avif)$/i.test(u.pathname || "")) {
        return isLikelyPlaceholderImageUrl(raw) ? "" : raw;
      }
      const host = u.hostname.toLowerCase().replace(/^www\./, "");
      let ytId = "";
      if (host === "youtu.be") {
        ytId = (u.pathname.split("/").filter(Boolean)[0] || "").trim();
      } else if (host === "youtube.com" || host === "m.youtube.com" || host === "music.youtube.com" || host === "youtube-nocookie.com") {
        if (u.pathname === "/watch") {
          ytId = String(u.searchParams.get("v") || "").trim();
        } else {
          const segs = u.pathname.split("/").filter(Boolean);
          if (segs.length >= 2 && /^(?:shorts|embed|live|v)$/i.test(segs[0])) {
            ytId = String(segs[1] || "").trim();
          }
        }
      }
      if (/^[a-zA-Z0-9_-]{11}$/.test(ytId)) {
        return `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;
      }
    } catch (_) {}
    return "";
  }

  function pickBookmarkCardPills(input = {}, maxPills = 2) {
    const cap = Math.max(0, Math.min(6, Number(maxPills) || 2));
    const seen = new Set();
    const all = [];
    const pushItem = (kind, raw) => {
      const value = String(raw || "").trim().replace(/^#/, "");
      if (!value) return;
      const key = `${kind}:${value.toLowerCase()}`;
      if (seen.has(key)) return;
      seen.add(key);
      all.push({ kind, value });
    };
    for (const c of Array.isArray(input.collections) ? input.collections : []) pushItem("collection", c);
    for (const t of Array.isArray(input.tags) ? input.tags : []) pushItem("tag", t);
    return {
      pills: all.slice(0, cap),
      rest: Math.max(0, all.length - cap),
    };
  }

  function extractJsonLdCoverImages(html = "") {
    const src = String(html || "");
    if (!src.includes("ld+json")) return { image: "", logo: "" };
    const scriptRe = /<script\b[^>]*type\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json)[^>]*>([\s\S]*?)<\/script>/gi;
    let logoFallback = "";
    const pickImageFromNode = (node, depth = 0) => {
      if (!node || depth > 5) return "";
      if (typeof node === "string") return node.trim();
      if (Array.isArray(node)) {
        for (const item of node) {
          const hit = pickImageFromNode(item, depth + 1);
          if (hit) return hit;
        }
        return "";
      }
      if (typeof node === "object") {
        if (typeof node.url === "string" && /\.(?:jpe?g|png|webp|gif|avif)(?:$|[?#])|\/(?:images?|img|media|og|uploads?|photos?)\//i.test(node.url)) {
          return node.url.trim();
        }
        if (typeof node.contentUrl === "string" && node.contentUrl.trim()) {
          return node.contentUrl.trim();
        }
        for (const field of ["image", "thumbnailUrl", "primaryImageOfPage"]) {
          if (node[field]) {
            const val = node[field];
            if (typeof val === "string" && val.trim()) return val.trim();
            if (typeof val === "object" && !Array.isArray(val) && typeof (val.url || val.contentUrl) === "string") {
              return String(val.url || val.contentUrl).trim();
            }
            const nested = pickImageFromNode(val, depth + 1);
            if (nested) return nested;
          }
        }
        if (!logoFallback && node.logo) {
          const lv = node.logo;
          if (typeof lv === "string" && lv.trim()) logoFallback = lv.trim();
          else if (typeof lv === "object" && !Array.isArray(lv) && typeof (lv.url || lv.contentUrl) === "string") {
            logoFallback = String(lv.url || lv.contentUrl).trim();
          }
        }
        if (Array.isArray(node["@graph"])) {
          const hit = pickImageFromNode(node["@graph"], depth + 1);
          if (hit) return hit;
        }
      }
      return "";
    };

    let m;
    let scanned = 0;
    while ((m = scriptRe.exec(src)) !== null && scanned < 8) {
      scanned += 1;
      const body = String(m[1] || "").trim();
      if (!body || body.length > 80000) continue;
      try {
        const parsed = JSON.parse(body);
        const found = pickImageFromNode(parsed, 0);
        if (found) return { image: found, logo: logoFallback };
      } catch (_) {}
    }
    return { image: "", logo: logoFallback };
  }

  function extractEmbeddedProductCoverImage(html = "") {
    const src = String(html || "");
    if (!src) return "";
    // Amazon high-res product image JSON & landingImage data-old-hires
    const amzJson = src.match(/"(?:hiRes|large)"\s*:\s*"(https:\/\/m\.media-amazon\.com\/images\/I\/[^"\\]+)"/);
    if (amzJson && amzJson[1]) return amzJson[1];
    const oldHires = src.match(/data-old-hires\s*=\s*(?:"(https?:\/\/[^"]+)"|'(https?:\/\/[^']+)')/i);
    if (oldHires && (oldHires[1] || oldHires[2])) return oldHires[1] || oldHires[2];
    return "";
  }

  function pickBestSrcsetCandidate(srcset = "") {
    const entries = String(srcset || "")
      .split(",")
      .map((part) => {
        const toks = part.trim().split(/\s+/).filter(Boolean);
        if (!toks[0]) return null;
        const desc = toks[1] || "";
        const wm = desc.match(/^(\d+)w$/i);
        const xm = desc.match(/^(\d+(?:\.\d+)?)x$/i);
        const weight = wm ? parseInt(wm[1], 10) : xm ? Math.round(parseFloat(xm[1]) * 400) : 300;
        return { url: toks[0], weight };
      })
      .filter(Boolean);
    if (entries.length === 0) return "";
    entries.sort((a, b) => b.weight - a.weight);
    // Prefer a crisp 600-1600w candidate if available, else highest resolution
    const sweet = entries.find((e) => e.weight >= 480 && e.weight <= 1800);
    return (sweet || entries[0]).url;
  }

  function extractHeroImgCoverImage(html = "", baseUrl = "") {
    const src = String(html || "");
    if (!src || !src.includes("<img")) return "";
    const imgRe = /<img\b([^>]+)>/gi;
    const attrRe = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    let best = null;
    let m;
    let scanned = 0;
    while ((m = imgRe.exec(src)) !== null && scanned < 60) {
      scanned += 1;
      const attrs = {};
      let am;
      attrRe.lastIndex = 0;
      while ((am = attrRe.exec(m[1])) !== null) {
        const k = String(am[1] || "").toLowerCase();
        const v = am[2] !== undefined ? am[2] : am[3] !== undefined ? am[3] : am[4] || "";
        attrs[k] = v;
      }
      const rawSrc =
        attrs.src ||
        attrs["data-src"] ||
        attrs["data-lazy-src"] ||
        attrs["data-original"] ||
        pickBestSrcsetCandidate(attrs.srcset || attrs["data-srcset"] || "");
      const resolved = resolveHttpAssetUrl(rawSrc, baseUrl);
      if (!resolved || isLikelyPlaceholderImageUrl(resolved)) continue;
      const w = parseInt(attrs.width || "0", 10);
      const h = parseInt(attrs.height || "0", 10);
      if ((w > 0 && w < 140) || (h > 0 && h < 90)) continue;
      const hay = `${resolved} ${attrs.class || ""} ${attrs.alt || ""}`.toLowerCase();
      if (
        /favicon|emoji|twemoji|avatar|gravatar|badge|sprite|pixel|spacer|blank|1x1|loader|spinner|analytics|doubleclick|facebook\.com\/tr|google-analytics|adservice|captcha|turnstile|cloudflare|\.ico(?:$|\?)/i.test(
          hay
        )
      ) {
        continue;
      }
      let score = 1;
      if (/\.(?:jpe?g|webp|png|avif)(?:$|[?#])/i.test(resolved)) score += 3;
      if (/\.svg(?:$|[?#])/i.test(resolved)) score -= 1;
      if (w >= 300 || h >= 200) score += 3;
      if (/hero|banner|cover|featured|product|uploads|cdn\/shop\/files|cloudfront|wp-content\/uploads/i.test(hay)) score += 2;
      if (!best || score > best.score) best = { url: resolved, score };
    }
    return best && best.score >= 3 ? best.url : "";
  }

  function parseHtmlBookmarkMetadata(html = "", baseUrl = "") {
    const src = String(html || "");
    const safeBase = sanitizeBookmarkFetchUrl(baseUrl);
    const directCover = inferDirectBookmarkCover(safeBase);
    if (!src.trim()) {
      let fallbackIcon = "";
      if (safeBase) {
        try {
          fallbackIcon = `${new URL(safeBase).origin}/favicon.ico`;
        } catch (_) {}
      }
      return { title: "", description: "", image: directCover, icon: fallbackIcon, siteName: "" };
    }

    // Parse all <meta ...> tags regardless of attribute order or quoting
    const metaByKey = new Map();
    const metaTagRe = /<meta\b([^>]+)>/gi;
    const attrRe = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    let m;
    while ((m = metaTagRe.exec(src)) !== null) {
      const attrs = {};
      let am;
      attrRe.lastIndex = 0;
      while ((am = attrRe.exec(m[1])) !== null) {
        const k = String(am[1] || "").toLowerCase();
        const v = am[2] !== undefined ? am[2] : am[3] !== undefined ? am[3] : am[4] || "";
        attrs[k] = v;
      }
      const key = String(attrs.property || attrs.name || attrs.itemprop || "").toLowerCase().trim();
      const val = String(attrs.content || "").trim();
      if (key && val && !metaByKey.has(key)) {
        metaByKey.set(key, decodeHtmlEntities(val));
      }
    }

    // Parse <title>...</title>
    const titleTagM = src.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
    const rawDocTitle = titleTagM ? decodeHtmlEntities(titleTagM[1].replace(/<[^>]+>/g, " ")) : "";

    // Parse <link ...> tags for icons, image_src, and hero image preloads
    let iconCandidate = "";
    let appleIconCandidate = "";
    let linkImageSrc = "";
    let preloadHeroImage = "";
    const linkTagRe = /<link\b([^>]+)>/gi;
    while ((m = linkTagRe.exec(src)) !== null) {
      const attrs = {};
      let am;
      attrRe.lastIndex = 0;
      while ((am = attrRe.exec(m[1])) !== null) {
        const k = String(am[1] || "").toLowerCase();
        const v = am[2] !== undefined ? am[2] : am[3] !== undefined ? am[3] : am[4] || "";
        attrs[k] = v;
      }
      const rel = String(attrs.rel || "").toLowerCase().trim();
      const href = String(attrs.href || "").trim();
      if (!rel) continue;
      if (rel === "image_src" && href && !linkImageSrc) {
        linkImageSrc = href;
      } else if (rel === "preload" && String(attrs.as || "").toLowerCase() === "image" && !preloadHeroImage) {
        const preCand = href || pickBestSrcsetCandidate(attrs.imagesrcset || "");
        if (preCand && !/favicon|icon|sprite|logo-sm/i.test(preCand)) preloadHeroImage = preCand;
      } else if (href && rel.includes("apple-touch-icon") && !appleIconCandidate) {
        appleIconCandidate = href;
      } else if (href && /\bicon\b/.test(rel) && !iconCandidate) {
        iconCandidate = href;
      }
    }

    const title = (
      metaByKey.get("og:title") ||
      metaByKey.get("twitter:title") ||
      rawDocTitle ||
      ""
    ).slice(0, 160);

    const description = (
      metaByKey.get("og:description") ||
      metaByKey.get("twitter:description") ||
      metaByKey.get("description") ||
      ""
    ).slice(0, 320);

    const imageCandidates = [
      metaByKey.get("og:image:secure_url"),
      metaByKey.get("og:image:url"),
      metaByKey.get("og:image"),
      metaByKey.get("twitter:image:src"),
      metaByKey.get("twitter:image"),
      metaByKey.get("image"),
      metaByKey.get("thumbnail"),
      linkImageSrc,
    ];
    let image = "";
    for (const cand of imageCandidates) {
      if (!cand) continue;
      const resolved = resolveHttpAssetUrl(cand, safeBase);
      if (resolved && !isLikelyPlaceholderImageUrl(resolved)) {
        image = resolved;
        break;
      }
    }
    if (!image) {
      const embedded = resolveHttpAssetUrl(extractEmbeddedProductCoverImage(src), safeBase);
      if (embedded && !isLikelyPlaceholderImageUrl(embedded)) image = embedded;
    }
    let ldLogo = "";
    if (!image) {
      const ld = extractJsonLdCoverImages(src);
      const ldImg = resolveHttpAssetUrl(ld.image, safeBase);
      if (ldImg && !isLikelyPlaceholderImageUrl(ldImg)) image = ldImg;
      else ldLogo = resolveHttpAssetUrl(ld.logo, safeBase);
    }
    if (!image && preloadHeroImage) {
      const preImg = resolveHttpAssetUrl(preloadHeroImage, safeBase);
      if (preImg && !isLikelyPlaceholderImageUrl(preImg)) image = preImg;
    }
    if (!image) {
      const heroImg = extractHeroImgCoverImage(src, safeBase);
      if (heroImg) image = heroImg;
    }
    if (!image && ldLogo && !isLikelyPlaceholderImageUrl(ldLogo)) {
      image = ldLogo;
    }
    if (!image && directCover) {
      image = directCover;
    }

    let icon = resolveHttpAssetUrl(iconCandidate || appleIconCandidate, safeBase);
    if (!icon && safeBase) {
      try {
        icon = `${new URL(safeBase).origin}/favicon.ico`;
      } catch (_) {}
    }

    const siteName = (metaByKey.get("og:site_name") || "").slice(0, 80);

    return {
      title,
      description,
      image,
      icon,
      siteName,
    };
  }

  const BOOKMARK_COVER_CACHE_DIR = "assets/bookmark-covers";
  const BOOKMARK_COVER_MISS_TTL_MS = 14 * 24 * 60 * 60 * 1000;

  function isLocalBookmarkCoverPath(ref = "") {
    const s = String(ref || "").trim();
    if (!s || s.startsWith("//") || /^[a-z][a-z0-9+.-]*:/i.test(s)) return false;
    if (s.includes("..") || s.startsWith("/") || s.includes("\\")) return false;
    return /\.(?:jpe?g|png|webp|gif|avif|svg)$/i.test(s);
  }

  function isValidBookmarkImageRef(ref = "") {
    const s = String(ref || "").trim();
    if (!s) return false;
    return /^https?:\/\//i.test(s) || isLocalBookmarkCoverPath(s);
  }

  function detectImageExtensionFromBytes(buf, contentType = "", fallbackUrl = "") {
    const ct = String(contentType || "").toLowerCase();
    if (/text\/html|application\/xhtml|application\/json|text\/plain/.test(ct)) return "";
    const bytes = buf instanceof Uint8Array ? buf : buf ? new Uint8Array(buf) : null;
    if (bytes && bytes.length >= 12) {
      // JPEG: FF D8 FF
      if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpg";
      // PNG: 89 50 4E 47 0D 0A 1A 0A
      if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
      // GIF: 47 49 46 38
      if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "gif";
      // WebP: RIFF....WEBP
      if (
        bytes[0] === 0x52 &&
        bytes[1] === 0x49 &&
        bytes[2] === 0x46 &&
        bytes[3] === 0x46 &&
        bytes[8] === 0x57 &&
        bytes[9] === 0x45 &&
        bytes[10] === 0x42 &&
        bytes[11] === 0x50
      ) {
        return "webp";
      }
      // AVIF: ....ftypavif / ....ftypavis
      if (
        bytes[4] === 0x66 &&
        bytes[5] === 0x74 &&
        bytes[6] === 0x79 &&
        bytes[7] === 0x70 &&
        bytes[8] === 0x61 &&
        bytes[9] === 0x76 &&
        bytes[10] === 0x69
      ) {
        return "avif";
      }
      // Reject obvious HTML/XML error bodies even if Content-Type was missing
      const headAscii = String.fromCharCode(...bytes.slice(0, Math.min(32, bytes.length))).trim().toLowerCase();
      if (headAscii.startsWith("<!doctype") || headAscii.startsWith("<html") || headAscii.startsWith("<head")) {
        return "";
      }
    }
    if (/image\/webp/.test(ct)) return "webp";
    if (/image\/png/.test(ct)) return "png";
    if (/image\/gif/.test(ct)) return "gif";
    if (/image\/avif/.test(ct)) return "avif";
    if (/image\/jpe?g/.test(ct)) return "jpg";
    if (ct.startsWith("image/") && !/svg|x-icon|vnd\.microsoft\.icon/.test(ct)) {
      const m = String(fallbackUrl || "").match(/\.(jpe?g|png|webp|gif|avif)(?:$|[?#])/i);
      return m ? (m[1].toLowerCase() === "jpeg" ? "jpg" : m[1].toLowerCase()) : "jpg";
    }
    return "";
  }

  function buildBookmarkCoverCachePath(bookmarkUrl = "", ext = "jpg", cacheDir = BOOKMARK_COVER_CACHE_DIR) {
    const cleanDir = String(cacheDir || BOOKMARK_COVER_CACHE_DIR).replace(/^\/+|\/+$/g, "") || BOOKMARK_COVER_CACHE_DIR;
    const normKey = normalizeBookmarkUrl(sanitizeBookmarkFetchUrl(bookmarkUrl) || bookmarkUrl);
    const domain = extractBookmarkDomain(normKey || bookmarkUrl) || "bookmark";
    const slug = domain
      .replace(/^www\./i, "")
      .replace(/[^a-z0-9]+/gi, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase()
      .slice(0, 28) || "bookmark";
    const h = hashString(normKey || String(bookmarkUrl || "")).toString(16).padStart(8, "0");
    const safeExt = /^(?:jpg|jpeg|png|webp|gif|avif)$/i.test(String(ext || ""))
      ? String(ext).toLowerCase() === "jpeg"
        ? "jpg"
        : String(ext).toLowerCase()
      : "jpg";
    return `${cleanDir}/${slug}-${h}.${safeExt}`;
  }

  function pruneBookmarkCoverMissCache(cacheObj = {}, nowMs = Date.now(), ttlMs = BOOKMARK_COVER_MISS_TTL_MS) {
    const out = {};
    if (!cacheObj || typeof cacheObj !== "object" || Array.isArray(cacheObj)) return out;
    const entries = [];
    for (const [k, ts] of Object.entries(cacheObj)) {
      const n = Number(ts);
      if (k && Number.isFinite(n) && n > 0 && nowMs - n <= ttlMs) {
        entries.push([k, n]);
      }
    }
    entries.sort((a, b) => b[1] - a[1]);
    for (const [k, n] of entries.slice(0, 1200)) {
      out[k] = n;
    }
    return out;
  }

  function planMissingBookmarkCoverQueue(bookmarks = [], checkedUrlKeys = null, nowMs = Date.now()) {
    const list = Array.isArray(bookmarks) ? bookmarks : [];
    const checkedSet = new Set();
    if (checkedUrlKeys instanceof Set) {
      for (const k of checkedUrlKeys) if (k) checkedSet.add(String(k));
    } else if (Array.isArray(checkedUrlKeys)) {
      for (const k of checkedUrlKeys) if (k) checkedSet.add(String(k));
    } else if (checkedUrlKeys && typeof checkedUrlKeys === "object") {
      const pruned = pruneBookmarkCoverMissCache(checkedUrlKeys, nowMs, BOOKMARK_COVER_MISS_TTL_MS);
      for (const k of Object.keys(pruned)) checkedSet.add(k);
    }

    const missing = [];
    const seen = new Set();
    for (const bm of list) {
      if (!bm) continue;
      const st = normalizeBookmarkStatus(bm.status, bm.archived);
      if (st === "archived") continue;
      const url = String(bm.url || "").trim();
      if (!/^https?:\/\//i.test(url)) continue;
      const hasCover = Boolean(String(bm.image || bm.imageUrl || "").trim());
      if (hasCover) continue;
      const key = normalizeBookmarkUrl(url);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      missing.push(bm);
    }

    const unchecked = [];
    const previouslyChecked = [];
    for (const bm of missing) {
      const key = normalizeBookmarkUrl(bm.url);
      if (checkedSet.has(key)) previouslyChecked.push(bm);
      else unchecked.push(bm);
    }

    const interleaveByDomain = (items) => {
      if (items.length <= 2) return items;
      const buckets = new Map();
      for (const bm of items) {
        const d = extractBookmarkDomain(sanitizeBookmarkFetchUrl(bm.url)) || "_other";
        if (!buckets.has(d)) buckets.set(d, []);
        buckets.get(d).push(bm);
      }
      if (buckets.size <= 1) return items;
      const queues = Array.from(buckets.values());
      const out = [];
      let round = 0;
      let added = true;
      while (added) {
        added = false;
        for (const q of queues) {
          if (round < q.length) {
            out.push(q[round]);
            added = true;
          }
        }
        round += 1;
      }
      return out;
    };

    if (unchecked.length > 0) {
      return {
        queue: interleaveByDomain(unchecked),
        totalMissing: missing.length,
        skippedChecked: previouslyChecked.length,
        isRetryPass: false,
      };
    }
    if (previouslyChecked.length > 0) {
      return {
        queue: interleaveByDomain(previouslyChecked),
        totalMissing: missing.length,
        skippedChecked: 0,
        isRetryPass: true,
      };
    }
    return {
      queue: [],
      totalMissing: 0,
      skippedChecked: 0,
      isRetryPass: false,
    };
  }

  function domainMatchesList(domain, list) {
    if (!domain) return false;
    for (const entry of list) {
      if (domain === entry || domain.endsWith(`.${entry}`)) return true;
    }
    return false;
  }

  function classifyBookmarkKind(url = "", title = "", tags = []) {
    const rawUrl = String(url || "").trim();
    const domain = extractBookmarkDomain(rawUrl);
    const titleLow = String(title || "").toLowerCase();
    const tagList = normTags(tags);
    const tagSet = new Set(tagList);
    let pathname = "";
    try {
      const parsed = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : domain ? `https://${rawUrl}` : "https://invalid.local");
      pathname = (parsed.pathname || "").toLowerCase();
    } catch (_) {
      pathname = rawUrl.toLowerCase();
    }

    if (
      /^(?:docs|wiki|help|manual|spec|developer|devdocs|reference)\./i.test(domain) ||
      /(?:^|\/)(?:docs|documentation|help|wiki|reference|spec|specification|manual|api-reference|handbook)(?:\/|$)/i.test(pathname)
    ) {
      return "reference";
    }

    if (domainMatchesList(domain, DOMAIN_KIND_RULES.video)) return "video";
    if (domainMatchesList(domain, DOMAIN_KIND_RULES.code)) return "code";
    if (domainMatchesList(domain, DOMAIN_KIND_RULES.design)) return "design";
    if (domainMatchesList(domain, DOMAIN_KIND_RULES.reference) || /\.readthedocs\.(?:io|org)$/i.test(domain)) {
      return "reference";
    }
    if (domainMatchesList(domain, DOMAIN_KIND_RULES.shopping) || /^(?:shop|store)\./i.test(domain)) {
      return "shopping";
    }
    if (domainMatchesList(domain, DOMAIN_KIND_RULES.tool)) return "tool";

    if (/(?:^|\/)(?:watch|video|videos|reel|reels|shorts|film)(?:\/|$)/i.test(pathname)) return "video";
    if (/(?:^|\/)(?:dp|product|products|shop|store|cart|merch|gear)(?:\/|$)/i.test(pathname)) return "shopping";
    if (/(?:^|\/)(?:repo|repos|issues|pull|packages|crates)(?:\/|$)/i.test(pathname)) return "code";
    if (/(?:^|\/)(?:moodboard|gallery|shots|typography|showcase|design-system)(?:\/|$)/i.test(pathname)) return "design";

    const hasTag = (...names) => names.some((n) => tagSet.has(n));
    if (hasTag("video", "youtube", "film", "cinema", "reel", "documentary", "vimeo")) return "video";
    if (hasTag("code", "github", "repo", "oss", "javascript", "typescript", "python", "rust", "sdk", "cli", "dev")) {
      return "code";
    }
    if (hasTag("design", "ui", "ux", "typography", "moodboard", "inspiration", "design-system", "branding", "visual", "color")) {
      return "design";
    }
    if (hasTag("reference", "docs", "documentation", "spec", "specification", "cheatsheet", "wiki", "manual")) {
      return "reference";
    }
    if (hasTag("shopping", "wishlist", "buy", "store", "gear", "everyday-carry", "edc")) {
      return "shopping";
    }
    if (hasTag("tool", "tools", "app", "apps", "saas", "productivity", "utility", "homelab", "self-hosted", "plugin")) {
      return "tool";
    }

    if (/\b(?:specification|documentation|reference guide|cheatsheet|manual|rfc\s*\d+)\b/i.test(titleLow)) {
      return "reference";
    }
    if (/\b(?:github|repository|open source|library|framework|cli tool|npm package)\b/i.test(titleLow)) {
      return "code";
    }
    if (/\b(?:moodboard|typography|color palette|visual identity|design system|ui kit|lookbook)\b/i.test(titleLow)) {
      return "design";
    }
    if (/\b(?:youtube|watch|short film|documentary|video essay|livestream)\b/i.test(titleLow)) {
      return "video";
    }

    return "article";
  }

  function buildBookmarkAccentSeed(domainOrUrl = "") {
    const raw = String(domainOrUrl || "").trim();
    const domain = extractBookmarkDomain(raw) || raw.toLowerCase().replace(/^www\./i, "");
    const key = domain || "atelier";
    const h = hashString(key);
    const palette = ACCENT_PALETTES[h % ACCENT_PALETTES.length];
    const stem = key.split(".")[0] || key;
    const cleanStem = stem.replace(/[^a-z0-9]/gi, "");
    const monogram = (cleanStem.slice(0, 2) || key.slice(0, 1) || "A").toUpperCase();
    return {
      ...palette,
      monogram,
      domainLabel: domain || raw || "bookmark",
      angle: 128 + (h % 44),
    };
  }

  function decodeMetaVal(v = "") {
    return String(v || "")
      .replace(/\\n/g, "\n")
      .replace(/\\\]/g, "]")
      .trim();
  }

  function encodeMetaVal(v = "") {
    return String(v || "")
      .replace(/\r\n|\r|\n/g, "\\n")
      .replace(/\]/g, "\\]")
      .trim();
  }

  function inferTitleFromUrl(url = "") {
    const domain = extractBookmarkDomain(url);
    try {
      const u = new URL(url);
      const seg = decodeURIComponent(u.pathname.split("/").filter(Boolean).pop() || "")
        .replace(/[-_]+/g, " ")
        .replace(/\.[a-z0-9]{2,5}$/i, "")
        .trim();
      if (seg) return seg.charAt(0).toUpperCase() + seg.slice(1);
    } catch (_) {}
    return domain || url;
  }

  function normalizeBookmarkStatus(rawStatus = "", archived = false) {
    if (archived) return "archived";
    const s = String(rawStatus || "").toLowerCase().trim();
    if (s === "archived") return "archived";
    if (s === "unread") return "unread";
    if (s === "read") return "read";
    return "active";
  }

  // Canonical Unified Bookmark Priority Levels (backed by AT_PRIORITIES in 01-constants.js)
  function _getPrioSpec(id, fallback) {
    if (typeof AT_PRIORITIES !== "undefined" && AT_PRIORITIES && AT_PRIORITIES[id]) {
      return AT_PRIORITIES[id];
    }
    return fallback;
  }

  const BOOKMARK_PRIORITY_LEVELS = Object.freeze([
    Object.freeze({
      id: "urgent",
      key: "must",
      importance: 3,
      label: _getPrioSpec("urgent", { bookmarkLabel: "Must Read" }).bookmarkLabel || "Must Read",
      shortLabel: "Must Read",
      color: _getPrioSpec("urgent", { color: "#e05a5a" }).color,
      bg: _getPrioSpec("urgent", { bg: "rgba(224, 90, 90, 0.15)" }).bg,
      cssVar: _getPrioSpec("urgent", { cssVar: "var(--at-prio-urgent)" }).cssVar,
      bgCssVar: _getPrioSpec("urgent", { bgCssVar: "var(--at-prio-urgent-bg)" }).bgCssVar,
    }),
    Object.freeze({
      id: "high",
      key: "high",
      importance: 2,
      label: _getPrioSpec("high", { bookmarkLabel: "High" }).bookmarkLabel || "High",
      shortLabel: "High",
      color: _getPrioSpec("high", { color: "#e0a444" }).color,
      bg: _getPrioSpec("high", { bg: "rgba(224, 164, 68, 0.15)" }).bg,
      cssVar: _getPrioSpec("high", { cssVar: "var(--at-prio-high)" }).cssVar,
      bgCssVar: _getPrioSpec("high", { bgCssVar: "var(--at-prio-high-bg)" }).bgCssVar,
    }),
    Object.freeze({
      id: "normal",
      key: "medium",
      importance: 1,
      label: _getPrioSpec("normal", { bookmarkLabel: "Medium" }).bookmarkLabel || "Medium",
      shortLabel: "Medium",
      color: _getPrioSpec("normal", { color: "#5b9bd5" }).color,
      bg: _getPrioSpec("normal", { bg: "rgba(91, 155, 213, 0.15)" }).bg,
      cssVar: _getPrioSpec("normal", { cssVar: "var(--at-prio-normal)" }).cssVar,
      bgCssVar: _getPrioSpec("normal", { bgCssVar: "var(--at-prio-normal-bg)" }).bgCssVar,
    }),
    Object.freeze({
      id: "low",
      key: "someday",
      importance: 0,
      label: _getPrioSpec("low", { bookmarkLabel: "Someday" }).bookmarkLabel || "Someday",
      shortLabel: "Someday",
      color: _getPrioSpec("low", { color: "#6da88d" }).color,
      bg: _getPrioSpec("low", { bg: "rgba(109, 168, 141, 0.15)" }).bg,
      cssVar: _getPrioSpec("low", { cssVar: "var(--at-prio-low)" }).cssVar,
      bgCssVar: _getPrioSpec("low", { bgCssVar: "var(--at-prio-low-bg)" }).bgCssVar,
    }),
  ]);

  const _BOOKMARK_PRIO_BY_ID = Object.freeze(
    BOOKMARK_PRIORITY_LEVELS.reduce((acc, lvl) => {
      acc[lvl.id] = lvl;
      return acc;
    }, {})
  );

  function resolveBookmarkPriority(input) {
    if (input === null || input === undefined || input === "") return null;
    if (typeof input === "object" && !Array.isArray(input)) {
      const explicit = input.priority ?? input.prio ?? "";
      if (explicit !== "" && explicit !== null && explicit !== undefined) {
        const hit = resolveBookmarkPriority(explicit);
        if (hit) return hit;
      }
      const impNum = Number(input.importance);
      if (Number.isFinite(impNum) && impNum > 0) {
        if (impNum >= 3) return _BOOKMARK_PRIO_BY_ID.urgent;
        if (impNum === 2) return _BOOKMARK_PRIO_BY_ID.high;
        return _BOOKMARK_PRIO_BY_ID.normal;
      }
      return null;
    }
    if (typeof input === "number") {
      if (!Number.isFinite(input) || input <= 0) return null;
      if (input >= 3) return _BOOKMARK_PRIO_BY_ID.urgent;
      if (input === 2) return _BOOKMARK_PRIO_BY_ID.high;
      return _BOOKMARK_PRIO_BY_ID.normal;
    }
    const raw = String(input).trim().toLowerCase();
    if (!raw || raw === "none" || raw === "unset" || raw === "0") return null;
    if (raw === "3") return _BOOKMARK_PRIO_BY_ID.urgent;
    if (raw === "2") return _BOOKMARK_PRIO_BY_ID.high;
    if (raw === "1") return _BOOKMARK_PRIO_BY_ID.normal;
    if (typeof resolveAtPriority === "function") {
      const canonical = resolveAtPriority(raw);
      if (canonical && _BOOKMARK_PRIO_BY_ID[canonical.id]) {
        return _BOOKMARK_PRIO_BY_ID[canonical.id];
      }
    }
    if (raw === "urgent" || raw === "must" || raw === "must-read" || raw === "p1" || raw === "critical") {
      return _BOOKMARK_PRIO_BY_ID.urgent;
    }
    if (raw === "high" || raw === "p2") return _BOOKMARK_PRIO_BY_ID.high;
    if (raw === "normal" || raw === "medium" || raw === "med" || raw === "p3") return _BOOKMARK_PRIO_BY_ID.normal;
    if (raw === "low" || raw === "someday" || raw === "p4") return _BOOKMARK_PRIO_BY_ID.low;
    return null;
  }

  function parseNativeBookmarksMarkdown(mdText = "", filePath = "") {
    const out = [];
    const seen = new Set();
    const raw = String(mdText || "").replace(/\r\n/g, "\n").replace(/\r/g, " ");
    const fp = String(filePath || "");

    // 1. Optional YAML frontmatter check for Web Clipper single-bookmark notes
    let fm = null;
    if (raw.startsWith("---\n") && typeof CORE.parseFrontmatter === "function") {
      try {
        fm = CORE.parseFrontmatter(raw);
      } catch (_) {}
    }
    if (fm && typeof fm === "object") {
      const fmUrl = String(fm.url || fm.source || fm.link || "").trim();
      if (/^https?:\/\//i.test(fmUrl)) {
        const k = normalizeBookmarkUrl(fmUrl);
        if (!seen.has(k)) {
          seen.add(k);
          const domain = extractBookmarkDomain(fmUrl);
          const tags = normTags(fm.tags ?? fm.tag ?? []);
          const catName = String(fm.category || fm.collection || "General").trim() || "General";
          const collections = normChannels([
            ...(catName !== "General" ? [catName] : []),
            ...(Array.isArray(fm.collections) ? fm.collections : fm.collections ? [fm.collections] : []),
            ...(Array.isArray(fm.channels) ? fm.channels : fm.channels ? [fm.channels] : []),
          ]);
          const title = String(fm.title || (fp ? fp.split("/").pop().replace(/\.md$/i, "") : inferTitleFromUrl(fmUrl))).trim();
          const status = normalizeBookmarkStatus(fm.status, fm.archived === true);
          const img = String(fm.image || fm.imageUrl || fm.cover || "").trim();
          const ico = String(fm.icon || fm.iconUrl || "").trim();
          const opens = Math.max(0, Number(fm.opens ?? fm.openedTimes) || 0);
          const createdAt = String(fm.added || fm.createdAt || fm.created || "").trim();
          const lastOpened = String(fm.lastOpened || fm.opened || "").trim();
          const flagged = Boolean(fm.flagged === true || fm.flag === true);
          const resolvedPrio = resolveBookmarkPriority({
            priority: fm.priority ?? fm.prio ?? "",
            importance: fm.importance,
          });
          const impNum = resolvedPrio ? resolvedPrio.importance : Math.max(0, Math.min(3, Number(fm.importance) || 0));
          const kind = BOOKMARK_KINDS.includes(String(fm.kind || "").toLowerCase())
            ? String(fm.kind).toLowerCase()
            : classifyBookmarkKind(fmUrl, title, tags);
          out.push({
            title: title || inferTitleFromUrl(fmUrl),
            url: fmUrl,
            domain,
            category: catName,
            channels: collections,
            collections,
            kind,
            starred: fm.starred === true || fm.favorite === true || String(fm.importance || "").toLowerCase() === "high",
            flagged,
            important: Boolean(flagged || impNum >= 2),
            status,
            read: status !== "unread",
            archived: status === "archived",
            priority: resolvedPrio ? resolvedPrio.id : "",
            importance: impNum,
            opens,
            openedTimes: opens,
            lastOpened,
            source: "clipper",
            tags,
            description: String(fm.description || fm.summary || "").trim(),
            note: String(fm.note || fm.description || fm.summary || "").trim(),
            image: img,
            imageUrl: img,
            icon: ico,
            iconUrl: ico,
            created: createdAt,
            createdAt,
            updated: String(fm.updated || "").trim(),
            path: fp,
            line: 0,
            accentSeed: buildBookmarkAccentSeed(domain || fmUrl),
          });
        }
      }
    }

    // 2. Scan Markdown bullet bookmark entries (supports rich metadata + legacy syntax + indented > notes)
    const lines = raw.split("\n");
    let lineStart = 0;
    if (lines.length > 0 && lines[0].trim() === "---") {
      for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === "---") {
          lineStart = i + 1;
          break;
        }
      }
    }

    let curHeadingCat = "";
    for (let i = lineStart; i < lines.length; i++) {
      const line = lines[i];
      const hMatch = line.match(/^#{2,3}\s+(.+)$/);
      if (hMatch) {
        const hText = hMatch[1].replace(/[*_`]/g, "").trim();
        if (hText && !/^(saved bookmarks|atelier bookmarks|bookmarks)$/i.test(hText)) {
          curHeadingCat = hText;
        }
        continue;
      }

      const m = line.match(/^\s*[-*]\s+(?:\[([ xX])\]\s+)?\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)(.*)$/);
      if (!m) continue;
      const bulletLineIdx = i;

      const boxState = m[1] || "";
      const rawTitle = String(m[2] || "").trim();
      const url = String(m[3] || "").trim();
      const rest = m[4] || "";
      const key = normalizeBookmarkUrl(url);
      if (!key || seen.has(key)) continue;
      seen.add(key);

      const getToken = (re) => {
        const tm = rest.match(re);
        return tm ? decodeMetaVal(tm[1]) : "";
      };

      const catVal = getToken(/\[(?:cat|category|collection)::((?:\\\]|[^\]])+)\]/i);
      const chVal = getToken(/\[(?:ch|channels|col|collections)::((?:\\\]|[^\]])+)\]/i);
      const kindVal = getToken(/\[kind::([a-z]+)\]/i).toLowerCase();
      const starMatch = /\[star::true\]/i.test(rest) || /(?:^|\s)★(?:\s|$)/.test(rest);
      const flagMatch = /\[(?:flag|flagged)::true\]/i.test(rest);
      const statusVal = getToken(/\[status::(unread|read|archived|active)\]/i).toLowerCase();
      const prioToken = getToken(/\[(?:prio|priority)::((?:\\\]|[^\]])+)\]/i);
      const impVal = Number(getToken(/\[imp::(\d+)\]/i)) || 0;
      const resolvedPrio = resolveBookmarkPriority(prioToken || (impVal > 0 ? impVal : ""));
      const finalImp = resolvedPrio ? resolvedPrio.importance : Math.max(0, Math.min(3, impVal));
      const opensVal = Math.max(0, Number(getToken(/\[opens::(\d+)\]/i)) || 0);
      const openedVal = getToken(/\[opened::((?:\\\]|[^\]])+)\]/i);
      const addedVal = getToken(/\[added::((?:\\\]|[^\]])+)\]/i);
      const imgVal = getToken(/\[(?:img|image)::((?:\\\]|[^\]])+)\]/i);
      const iconVal = getToken(/\[icon::((?:\\\]|[^\]])+)\]/i);
      const createdVal = addedVal || getToken(/\[created::((?:\\\]|[^\]])+)\]/i);
      const updatedVal = getToken(/\[updated::((?:\\\]|[^\]])+)\]/i);
      const descVal = getToken(/\[desc::((?:\\\]|[^\]])+)\]/i);
      const idVal = getToken(/\[id::((?:\\\]|[^\]])+)\]/i);

      const strippedRest = rest
        .replace(
          /\[(?:cat|category|collection|ch|channels|col|collections|kind|star|flag|flagged|status|prio|priority|imp|opens|opened|added|img|image|icon|created|updated|desc|id)::(?:\\\]|[^\]])+\]/gi,
          " "
        )
        .replace(/(?:^|\s)★(?:\s|$)/g, " ");

      const rawTags = (strippedRest.match(/(?:^|\s)#([a-zA-Z0-9/_-]+)/g) || []).map((t) => t.trim().slice(1));
      const tags = normTags(rawTags);
      let inlineNote = strippedRest
        .replace(/(?:^|\s)#([a-zA-Z0-9/_-]+)/g, " ")
        .replace(/^\s*[—–\-:|·]\s*/, "")
        .replace(/\s+/g, " ")
        .trim();

      const extraNoteLines = [];
      let look = i + 1;
      while (look < lines.length) {
        const nl = lines[look];
        const bq = nl.match(/^\s{2,}>\s?(.*)$/);
        if (!bq) break;
        extraNoteLines.push(bq[1]);
        look += 1;
      }
      if (extraNoteLines.length > 0) {
        i = look - 1;
        const blockNote = extraNoteLines.join("\n").trim();
        inlineNote = inlineNote ? `${inlineNote}\n${blockNote}` : blockNote;
      }

      const status =
        statusVal === "archived" || statusVal === "unread" || statusVal === "read" || statusVal === "active"
          ? statusVal
          : boxState.toLowerCase() === "x"
            ? "archived"
            : boxState === " "
              ? "unread"
              : "active";

      const domain = extractBookmarkDomain(url);
      const safeTitle = rawTitle && !/^[\s—–\-_·|:/]+$/.test(rawTitle) ? rawTitle : inferTitleFromUrl(url);
      const kind = BOOKMARK_KINDS.includes(kindVal) ? kindVal : classifyBookmarkKind(url, safeTitle, tags);
      const catFinal = catVal || curHeadingCat || "General";
      const collections = normChannels([...(catFinal !== "General" ? [catFinal] : []), ...normChannels(chVal)]);

      out.push({
        id: idVal || "",
        title: safeTitle,
        url,
        domain,
        category: catFinal,
        channels: collections,
        collections,
        kind,
        starred: starMatch,
        flagged: flagMatch,
        important: Boolean(flagMatch || finalImp >= 2),
        status,
        read: status !== "unread",
        archived: status === "archived",
        priority: resolvedPrio ? resolvedPrio.id : "",
        importance: finalImp,
        opens: opensVal,
        openedTimes: opensVal,
        lastOpened: openedVal,
        source: "vault",
        tags,
        description: descVal,
        note: inlineNote,
        image: imgVal,
        imageUrl: imgVal,
        icon: iconVal,
        iconUrl: iconVal,
        created: createdVal,
        createdAt: createdVal,
        updated: updatedVal,
        path: fp,
        line: bulletLineIdx,
        accentSeed: buildBookmarkAccentSeed(domain || url),
      });
    }

    return out;
  }

  function formatSingleNativeBookmarkEntry(bm = {}) {
    const url = String(bm.url || "").trim();
    if (!/^https?:\/\//i.test(url)) return "";
    const title = String(bm.title || inferTitleFromUrl(url))
      .replace(/[\r\n]+/g, " ")
      .replace(/[\[\]]/g, "")
      .trim() || url;
    const category = String(bm.category || "General").replace(/[\[\]\r\n]/g, "").trim() || "General";
    const collections = normChannels([...(bm.collections || []), ...(bm.channels || [])]);
    const tags = normTags(bm.tags || []);
    const kind = BOOKMARK_KINDS.includes(String(bm.kind || "").toLowerCase())
      ? String(bm.kind).toLowerCase()
      : classifyBookmarkKind(url, title, tags);
    const status = normalizeBookmarkStatus(bm.status, bm.archived);
    const resolvedPrio = resolveBookmarkPriority(bm);
    const imp = resolvedPrio ? resolvedPrio.importance : Math.max(0, Math.min(3, Number(bm.importance) || 0));
    const opens = Math.max(0, Number(bm.opens ?? bm.openedTimes) || 0);
    const lastOpened = String(bm.lastOpened || "").trim().slice(0, 10);
    const rawAdded = String(bm.createdAt || bm.created || "").trim();
    const addedDate = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(rawAdded) ? rawAdded.slice(0, 19) : rawAdded.slice(0, 10);
    const img = String(bm.image || bm.imageUrl || "").trim();
    const icon = String(bm.icon || bm.iconUrl || "").trim();
    const updated = String(bm.updated || "").trim();
    const desc = String(bm.description || "").trim();
    const rawNote = String(bm.note || "").replace(/\r\n/g, "\n").replace(/\r/g, " ").trim();

    const parts = [`- [${title}](${url})`];
    if (category && !/^general$/i.test(category)) parts.push(`[cat::${encodeMetaVal(category)}]`);
    const extraCols = collections.filter((c) => c.toLowerCase() !== category.toLowerCase());
    if (extraCols.length > 0) parts.push(`[ch::${extraCols.map(encodeMetaVal).join(", ")}]`);
    if (kind && kind !== "article") parts.push(`[kind::${kind}]`);
    if (bm.starred) parts.push("[star::true]");
    if (bm.flagged) parts.push("[flag::true]");
    if (status === "unread" || status === "read" || status === "archived") parts.push(`[status::${status}]`);
    if (resolvedPrio) parts.push(`[prio::${resolvedPrio.id}]`);
    if (imp > 0) parts.push(`[imp::${imp}]`);
    if (opens > 0) parts.push(`[opens::${opens}]`);
    if (lastOpened) parts.push(`[opened::${encodeMetaVal(lastOpened)}]`);
    if (addedDate) parts.push(`[added::${encodeMetaVal(addedDate)}]`);
    if (isValidBookmarkImageRef(img)) parts.push(`[img::${encodeMetaVal(img)}]`);
    if (icon && /^https?:\/\//i.test(icon)) parts.push(`[icon::${encodeMetaVal(icon)}]`);
    if (updated && updated.slice(0, 10) !== addedDate.slice(0, 10)) parts.push(`[updated::${encodeMetaVal(updated)}]`);
    if (desc && desc !== rawNote) parts.push(`[desc::${encodeMetaVal(desc)}]`);

    const noteLines = rawNote ? rawNote.split("\n") : [];
    if (noteLines.length === 1 && noteLines[0].trim()) {
      parts.push(`— ${noteLines[0].trim()}`);
    }
    if (tags.length > 0) {
      parts.push(tags.map((t) => `#${t}`).join(" "));
    }

    const outLines = [parts.join(" ")];
    if (noteLines.length > 1) {
      for (const nl of noteLines) {
        outLines.push(`  > ${nl}`);
      }
    }
    return outLines.join("\n");
  }

  function formatNativeBookmarksMarkdown(bookmarks = [], opts = {}) {
    const list = Array.isArray(bookmarks) ? bookmarks.filter((b) => b && /^https?:\/\//i.test(String(b.url || "").trim())) : [];
    const today = String(opts.updated || opts.today || new Date().toISOString().slice(0, 10)).trim();
    const title = String(opts.title || "Atelier Bookmarks").trim() || "Atelier Bookmarks";

    const dedup = [];
    const seen = new Set();
    for (const bm of list) {
      const k = normalizeBookmarkUrl(bm.url);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      dedup.push(bm);
    }

    const byCat = new Map();
    for (const bm of dedup) {
      const cat = String(bm.category || (Array.isArray(bm.collections) && bm.collections[0]) || "General").trim() || "General";
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(bm);
    }

    const lines = [
      "---",
      "type: bookmarks",
      `updated: ${today}`,
      `count: ${dedup.length}`,
      "---",
      "",
      `# ${title}`,
    ];

    for (const [cat, items] of byCat.entries()) {
      lines.push("", `## ${cat}`, "");
      for (const bm of items) {
        const entry = formatSingleNativeBookmarkEntry(bm);
        if (entry) lines.push(entry);
      }
    }

    return `${lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
  }

  function buildChannelLookup(localChannels = {}) {
    const byUrlKey = new Map();
    if (!localChannels || typeof localChannels !== "object") return byUrlKey;

    const addPair = (urlStr, chName) => {
      const uk = normalizeBookmarkUrl(urlStr);
      const cleanCh = String(chName || "").trim();
      if (!uk || !cleanCh || cleanCh.startsWith("__") || /^general$/i.test(cleanCh)) return;
      if (!byUrlKey.has(uk)) byUrlKey.set(uk, []);
      const arr = byUrlKey.get(uk);
      if (!arr.some((x) => x.toLowerCase() === cleanCh.toLowerCase())) {
        arr.push(cleanCh);
      }
    };

    for (const [k, v] of Object.entries(localChannels)) {
      if (!Array.isArray(v)) continue;
      if (/^https?:\/\//i.test(k)) {
        for (const chName of v) addPair(k, chName);
      } else {
        for (const urlStr of v) addPair(urlStr, k);
      }
    }
    return byUrlKey;
  }

  function mergeBookmarkSources(nativeList = [], extraList = [], localChannels = {}) {
    const natives = Array.isArray(nativeList) ? nativeList : [];
    const extraRaw = Array.isArray(extraList)
      ? extraList
      : Array.isArray(extraList?.bookmarks)
        ? extraList.bookmarks
        : [];
    const extraCats = Array.isArray(extraList?.categories) ? extraList.categories : [];
    const catMetaByName = new Map();
    for (const c of extraCats) {
      if (!c || !c.name) continue;
      catMetaByName.set(String(c.name).toLowerCase(), {
        color: String(c.color || ""),
        parentName: String(c.parentName || c.parent_name || ""),
      });
    }

    const chLookup = buildChannelLookup(localChannels);
    const extraByUrl = new Map();
    for (const g of extraRaw) {
      if (!g || !/^https?:\/\//i.test(String(g.url || "").trim())) continue;
      const k = normalizeBookmarkUrl(g.url);
      if (k && !extraByUrl.has(k)) extraByUrl.set(k, g);
    }

    const merged = [];
    const seen = new Set();

    const finalize = (item) => {
      const domain = String(item.domain || extractBookmarkDomain(item.url) || "").trim();
      const tags = normTags(item.tags || []);
      const urlKey = normalizeBookmarkUrl(item.url);
      const localChs = chLookup.get(urlKey) || [];
      const catFinal = String(item.category || "General").trim() || "General";
      const collections = normChannels([
        ...(item.collections || []),
        ...(item.channels || []),
        ...localChs,
        ...(catFinal !== "General" ? [catFinal] : []),
      ]);
      const kind = BOOKMARK_KINDS.includes(String(item.kind || "").toLowerCase())
        ? String(item.kind).toLowerCase()
        : classifyBookmarkKind(item.url, item.title, tags);
      const image = String(item.image || item.imageUrl || item.image_url || item.main_image || item.thumbnail || "").trim();
      const icon = String(item.icon || item.iconUrl || item.icon_url || item.favicon || "").trim();
      const status = normalizeBookmarkStatus(item.status, item.archived);
      const opens = Math.max(0, Number(item.opens ?? item.openedTimes ?? item.opened_times) || 0);
      const createdAt = String(item.createdAt || item.created || "").trim();
      const lastOpened = String(item.lastOpened || item.last_opened || "").trim();
      const cm = catMetaByName.get(catFinal.toLowerCase());
      const resolvedPrio = resolveBookmarkPriority(item);
      const impNum = resolvedPrio ? resolvedPrio.importance : Math.max(0, Math.min(3, Number(item.importance) || 0));
      return {
        ...item,
        title: String(item.title || inferTitleFromUrl(item.url)).trim(),
        url: String(item.url).trim(),
        domain,
        category: catFinal,
        categoryColor: item.categoryColor || cm?.color || "",
        parentCategory: item.parentCategory || cm?.parentName || "",
        channels: collections,
        collections,
        kind,
        tags,
        image,
        imageUrl: image,
        icon,
        iconUrl: icon,
        status,
        read: status !== "unread",
        archived: status === "archived",
        starred: Boolean(item.starred),
        flagged: Boolean(item.flagged),
        important: Boolean(item.important || item.flagged || impNum >= 2),
        priority: resolvedPrio ? resolvedPrio.id : "",
        importance: impNum,
        opens,
        openedTimes: opens,
        lastOpened,
        created: createdAt,
        createdAt,
        source: item.source === "clipper" ? "clipper" : "vault",
        accentSeed: buildBookmarkAccentSeed(domain || item.url),
      };
    };

    for (const bm of natives) {
      if (!bm || !/^https?:\/\//i.test(String(bm.url || "").trim())) continue;
      const k = normalizeBookmarkUrl(bm.url);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      const g = extraByUrl.get(k);
      if (!g) {
        merged.push(finalize(bm));
        continue;
      }
      const gImp = Math.max(0, Math.min(3, Number(g.importance) || 0));
      const gFlagged = Boolean(g.flagged);
      const gArchived = Boolean(g.archived || g.status === "archived");
      const combinedTags = normTags([...(bm.tags || []), ...(g.tags || [])]);
      const status =
        bm.status === "archived" || gArchived
          ? "archived"
          : bm.status === "unread" || bm.status === "read"
            ? bm.status
            : g.status === "unread"
              ? "unread"
              : "active";
      const opens = Math.max(Number(bm.opens ?? bm.openedTimes) || 0, Number(g.opens ?? g.openedTimes ?? g.opened_times) || 0);
      const mergedPrio = resolveBookmarkPriority(bm) || resolveBookmarkPriority(g);
      merged.push(
        finalize({
          ...bm,
          id: g.id ?? bm.id ?? "",
          title: bm.title || g.title || inferTitleFromUrl(bm.url),
          domain: bm.domain || g.domain || extractBookmarkDomain(bm.url),
          category: bm.category && bm.category !== "General" ? bm.category : (g.category || bm.category || "General"),
          parentCategory: g.parentCategory || g.parent_category || bm.parentCategory || "",
          categoryColor: g.categoryColor || g.category_color || bm.categoryColor || "",
          description: g.description || bm.description || "",
          note: bm.note || g.note || g.description || "",
          image: bm.image || bm.imageUrl || g.imageUrl || g.image_url || g.main_image || g.image || "",
          icon: bm.icon || bm.iconUrl || g.iconUrl || g.icon_url || g.icon || "",
          priority: mergedPrio ? mergedPrio.id : "",
          importance: Math.max(Number(bm.importance) || 0, gImp, mergedPrio ? mergedPrio.importance : 0),
          flagged: Boolean(bm.flagged || gFlagged),
          important: Boolean(bm.important || bm.flagged || gFlagged || gImp >= 2),
          starred: Boolean(bm.starred || g.starred || gFlagged || gImp > 0),
          status,
          opens,
          openedTimes: opens,
          lastOpened: bm.lastOpened || g.lastOpened || g.last_opened || "",
          created: bm.createdAt || bm.created || g.created || "",
          createdAt: bm.createdAt || bm.created || g.created || "",
          updated: bm.updated || g.updated || "",
          tags: combinedTags,
          channels: normChannels([...(bm.collections || []), ...(bm.channels || []), ...(g.channels || []), ...(g.collections || [])]),
          collections: normChannels([...(bm.collections || []), ...(bm.channels || []), ...(g.channels || []), ...(g.collections || [])]),
          source: bm.source === "clipper" ? "clipper" : "vault",
        })
      );
    }

    for (const g of extraRaw) {
      if (!g || !/^https?:\/\//i.test(String(g.url || "").trim())) continue;
      const k = normalizeBookmarkUrl(g.url);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      const gPrio = resolveBookmarkPriority(g);
      const gImp = gPrio ? gPrio.importance : Math.max(0, Math.min(3, Number(g.importance) || 0));
      const gFlagged = Boolean(g.flagged);
      const gArchived = Boolean(g.archived || g.status === "archived");
      const opens = Math.max(0, Number(g.opens ?? g.openedTimes ?? g.opened_times) || 0);
      merged.push(
        finalize({
          id: g.id ?? "",
          title: String(g.title || g.domain || inferTitleFromUrl(g.url)).trim(),
          url: String(g.url).trim(),
          domain: String(g.domain || extractBookmarkDomain(g.url)).trim(),
          category: String(g.category || "General").trim() || "General",
          parentCategory: String(g.parentCategory || g.parent_category || "").trim(),
          categoryColor: String(g.categoryColor || g.category_color || "").trim(),
          description: String(g.description || "").trim(),
          note: String(g.note || g.description || "").trim(),
          image: String(g.imageUrl || g.image_url || g.main_image || g.image || "").trim(),
          icon: String(g.iconUrl || g.icon_url || g.icon || "").trim(),
          priority: gPrio ? gPrio.id : "",
          importance: gImp,
          flagged: gFlagged,
          important: Boolean(gFlagged || gImp >= 2),
          starred: Boolean(g.starred || gFlagged || gImp > 0),
          status: gArchived ? "archived" : g.status === "unread" ? "unread" : g.status === "read" ? "read" : "active",
          opens,
          openedTimes: opens,
          lastOpened: String(g.lastOpened || g.last_opened || "").trim(),
          created: String(g.createdAt || g.created || "").trim(),
          createdAt: String(g.createdAt || g.created || "").trim(),
          updated: String(g.updated || "").trim(),
          tags: normTags(g.tags || []),
          channels: normChannels(g.collections || g.channels || []),
          collections: normChannels(g.collections || g.channels || []),
          source: "vault",
          path: String(g.path || ""),
          line: Number.isInteger(g.line) ? g.line : -1,
        })
      );
    }

    return merged;
  }

  function matchesWordInitials(text = "", token = "") {
    if (token.length < 2 || token.length > 8) return false;
    const words = String(text || "")
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter(Boolean);
    if (words.length < token.length) return false;
    let ti = 0;
    for (const w of words) {
      if (w[0] === token[ti]) {
        ti += 1;
        if (ti === token.length) return true;
      }
    }
    return false;
  }

  function normalizeBookmarkFlow(flow = {}) {
    const raw = flow && typeof flow === "object" ? flow : {};
    const name = String(raw.name || "").trim() || "Untitled Flow";
    const statusRaw = String(raw.status || "any").toLowerCase().trim();
    const status = ["any", "unread", "read", "archived"].includes(statusRaw) ? statusRaw : "any";
    const kindRaw = String(raw.kind || "all").toLowerCase().trim();
    const kind = BOOKMARK_KINDS.includes(kindRaw) ? kindRaw : "all";
    const id =
      String(raw.id || "").trim() ||
      `flow_${hashString(`${name}|${Date.now()}|${Math.random()}`).toString(36)}`;
    return {
      id,
      name,
      collection: String(raw.collection || raw.channel || "").trim(),
      kind,
      tags: normTags(raw.tags || []),
      status,
      flaggedOnly: Boolean(raw.flaggedOnly),
      domain: String(raw.domain || "").trim().toLowerCase().replace(/^www\./, ""),
      query: String(raw.query || "").trim(),
    };
  }

  function filterCosmosBookmarks(bookmarks = [], opts = {}) {
    const list = Array.isArray(bookmarks) ? bookmarks : [];
    const view = String(opts.view || "all").toLowerCase();
    const statusFilter = String(opts.status || "any").toLowerCase();
    const kind = String(opts.kind || "all").toLowerCase();
    const collection = String(opts.collection || opts.channel || "all").trim();
    const category = String(opts.category || "all").trim();
    const tag = String(opts.tag || "all").replace(/^#/, "").trim().toLowerCase();
    const requiredTags = Array.isArray(opts.tags) ? normTags(opts.tags) : [];
    const domainFilter = String(opts.domain || "").trim().toLowerCase().replace(/^www\./, "");
    const flaggedOnly = Boolean(opts.flaggedOnly);
    const query = String(opts.query || "").trim().toLowerCase();
    const sort = String(opts.sort || "starred").toLowerCase();
    const tokens = query ? query.split(/\s+/).filter(Boolean) : [];

    const filtered = list.filter((bm) => {
      if (!bm || !bm.url) return false;
      const st = normalizeBookmarkStatus(bm.status, bm.archived);

      // View / Status filtering
      if (view === "archived" || statusFilter === "archived") {
        if (st !== "archived") return false;
      } else if (st === "archived") {
        return false;
      }

      if (view === "starred" && !bm.starred) return false;
      if ((view === "unread" || statusFilter === "unread") && st !== "unread") return false;
      if ((view === "read" || statusFilter === "read") && st === "unread") return false;
      if ((view === "flagged" || flaggedOnly) && !bm.flagged) return false;
      if (view === "important" && !(bm.important || bm.flagged || Number(bm.importance) > 0)) return false;

      if (kind && kind !== "all") {
        const bmKind = String(bm.kind || classifyBookmarkKind(bm.url, bm.title, bm.tags)).toLowerCase();
        if (bmKind !== kind) return false;
      }

      if (collection && collection.toLowerCase() !== "all") {
        const targetCol = collection.toLowerCase();
        const cols = normChannels([...(bm.collections || []), ...(bm.channels || []), ...(bm.category && bm.category !== "General" ? [bm.category] : [])]);
        if (!cols.some((c) => c.toLowerCase() === targetCol)) return false;
      }

      if (category && category.toLowerCase() !== "all") {
        const targetCat = category.toLowerCase();
        const cols = normChannels([...(bm.collections || []), ...(bm.channels || [])]);
        const matchCat = String(bm.category || "General").toLowerCase() === targetCat;
        const matchCol = cols.some((c) => c.toLowerCase() === targetCat);
        if (!matchCat && !matchCol) return false;
      }

      if (tag && tag !== "all") {
        const bmTags = Array.isArray(bm.tags) ? bm.tags : [];
        if (!bmTags.some((t) => String(t || "").toLowerCase() === tag)) return false;
      }

      if (requiredTags.length > 0) {
        const bmTagLow = new Set((Array.isArray(bm.tags) ? bm.tags : []).map((t) => String(t || "").toLowerCase()));
        if (!requiredTags.every((rt) => bmTagLow.has(rt))) return false;
      }

      if (domainFilter) {
        const bmDom = String(bm.domain || extractBookmarkDomain(bm.url) || "").toLowerCase();
        if (!bmDom.includes(domainFilter)) return false;
      }

      if (tokens.length > 0) {
        const bmTags = Array.isArray(bm.tags) ? bm.tags : [];
        const bmCols = normChannels([...(bm.collections || []), ...(bm.channels || [])]);
        const bmKind = String(bm.kind || classifyBookmarkKind(bm.url, bm.title, bmTags)).toLowerCase();
        const rawQuery = String(opts.query || "").trim();
        const hasStructuredOp =
          /(?:^|\s)(?:-(?=\S)|"[^"]+"|(?:tag|is|due|folder|path|domain|space|kind|status|cat|collection):)/i.test(rawQuery);
        if (hasStructuredOp && typeof CORE !== "undefined" && typeof CORE.matchStructuredQuery === "function") {
          const bmItem = Object.assign({}, bm, {
            domain: bm.domain || extractBookmarkDomain(bm.url),
            tags: bmTags,
            collections: bmCols,
            kind: bmKind,
            status: st,
          });
          if (!CORE.matchStructuredQuery(rawQuery, bmItem, { kind: bmKind })) return false;
        } else {
          const hay = [
            bm.title || "",
            bm.domain || extractBookmarkDomain(bm.url),
            bm.url || "",
            bm.category || "",
            bm.parentCategory || "",
            bm.description || "",
            bm.note || "",
            bmKind,
            ...bmTags.map((t) => `#${t} ${t}`),
            ...bmCols.map((c) => `@${c} ${c}`),
          ]
            .join(" ")
            .toLowerCase();

          const titleAndDomain = `${bm.title || ""} ${bm.domain || ""}`;
          const matchesAll = tokens.every((tok) => {
            if (tok.startsWith("#") && tok.length > 1) {
              const needle = tok.slice(1);
              return bmTags.some((t) => String(t || "").toLowerCase().includes(needle));
            }
            if (tok.startsWith("@") && tok.length > 1) {
              const needle = tok.slice(1);
              return bmCols.some((c) => String(c || "").toLowerCase().includes(needle));
            }
            if (hay.includes(tok)) return true;
            if (matchesWordInitials(titleAndDomain, tok)) return true;
            if (tok.length >= 4 && typeof CORE !== "undefined" && typeof CORE.fuzzyScore === "function") {
              return Boolean(CORE.fuzzyScore(tok, titleAndDomain));
            }
            return false;
          });
          if (!matchesAll) return false;
        }
      }

      return true;
    });

    const normRecencyKey = (bm) => {
      const raw = String(bm.createdAt || bm.created || bm.updated || "").trim();
      if (!raw) return "";
      if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return `${raw}T00:00:00`;
      return raw.slice(0, 19);
    };
    const cmpRecencyDesc = (a, b) => {
      const ka = normRecencyKey(a);
      const kb = normRecencyKey(b);
      if (kb !== ka) return kb > ka ? 1 : -1;
      const la = Number.isFinite(Number(a.line)) ? Number(a.line) : -1;
      const lb = Number.isFinite(Number(b.line)) ? Number(b.line) : -1;
      return lb - la;
    };

    return filtered.slice().sort((a, b) => {
      if (sort === "alpha") {
        return String(a.title || "").localeCompare(String(b.title || ""));
      }
      if (sort === "domain") {
        return (
          String(a.domain || "").localeCompare(String(b.domain || "")) ||
          String(a.title || "").localeCompare(String(b.title || ""))
        );
      }
      if (sort === "opened") {
        return (
          (Number(b.opens ?? b.openedTimes) || 0) - (Number(a.opens ?? a.openedTimes) || 0) ||
          String(b.lastOpened || "").localeCompare(String(a.lastOpened || "")) ||
          cmpRecencyDesc(a, b)
        );
      }
      if (sort === "recent") {
        return cmpRecencyDesc(a, b);
      }
      return (
        Number(Boolean(b.starred)) - Number(Boolean(a.starred)) ||
        Number(Boolean(b.flagged)) - Number(Boolean(a.flagged)) ||
        (Number(b.importance) || 0) - (Number(a.importance) || 0) ||
        cmpRecencyDesc(a, b)
      );
    });
  }

  function evaluateBookmarkFlow(bookmarks = [], flow = null, extraOpts = {}) {
    if (!flow || typeof flow !== "object") return Array.isArray(bookmarks) ? bookmarks : [];
    const f = normalizeBookmarkFlow(flow);
    return filterCosmosBookmarks(bookmarks, {
      view: f.status === "archived" ? "archived" : "all",
      status: f.status,
      collection: f.collection || "all",
      kind: f.kind || "all",
      tags: f.tags,
      flaggedOnly: f.flaggedOnly,
      domain: f.domain,
      query: f.query,
      sort: extraOpts.sort || "starred",
    });
  }

  function parseQuickSaveInput(rawInput = "") {
    const raw = String(rawInput || "").trim();
    if (!raw) return { valid: false, url: "", title: "", note: "", tags: [], channels: [], collections: [], kind: "article" };

    let url = "";
    let remainder = raw;
    const protoMatch = raw.match(/https?:\/\/[^\s<>()]+/i);
    if (protoMatch) {
      url = protoMatch[0].replace(/[.,;!?]+$/, "");
      remainder = raw.replace(protoMatch[0], " ");
    } else {
      const bareMatch = raw.match(/(?:^|\s)((?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s<>()]*)?)(?=\s|$)/i);
      if (bareMatch) {
        url = `https://${bareMatch[1].replace(/[.,;!?]+$/, "")}`;
        remainder = raw.replace(bareMatch[1], " ");
      }
    }

    if (!url || !/^https?:\/\//i.test(url)) {
      return { valid: false, url: "", title: "", note: raw, tags: [], channels: [], collections: [], kind: "article" };
    }

    const rawTags = (remainder.match(/(?:^|\s)#([a-zA-Z0-9/_-]+)/g) || []).map((t) => t.trim().slice(1));
    const tags = normTags(rawTags);
    const rawChs = (remainder.match(/(?:^|\s)@([a-zA-Z0-9_-]+)/g) || []).map((c) => c.trim().slice(1));
    const collections = normChannels(rawChs.map((c) => c.replace(/[-_]+/g, " ")));

    const cleanRest = remainder
      .replace(/(?:^|\s)#([a-zA-Z0-9/_-]+)/g, " ")
      .replace(/(?:^|\s)@([a-zA-Z0-9_-]+)/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    const domain = extractBookmarkDomain(url);
    const inferredTitle = inferTitleFromUrl(url);
    const hasCustomTitle = Boolean(cleanRest && cleanRest.length <= 65);
    const title = hasCustomTitle ? cleanRest : inferredTitle;
    const note = cleanRest && cleanRest.length > 65 ? cleanRest : "";
    const kind = classifyBookmarkKind(url, title, tags);

    return {
      valid: true,
      url,
      domain,
      title,
      titleIsAuto: !hasCustomTitle,
      note,
      tags,
      channels: collections,
      collections,
      kind,
    };
  }

  // --- Wave 24: Safe Protocol Handler Sanitization, 1-Click Bookmarklet & Portable Exports ---

  function sanitizeAtelierBookmarkUrl(rawUrl = "") {
    const raw = String(rawUrl || "").trim();
    if (!raw || raw.length > 4096) return "";
    // Reject ASCII control characters, embedded whitespace tricks, and non-http(s) schemes
    if (/[\u0000-\u001f\u007f]/.test(raw)) return "";
    if (!/^https?:\/\//i.test(raw)) return "";
    try {
      const u = new URL(raw);
      const proto = String(u.protocol || "").toLowerCase();
      if (proto !== "http:" && proto !== "https:") return "";
      if (!u.hostname || !/^[a-z0-9.\-:\[\]]+$/i.test(u.hostname)) return "";
      return u.href;
    } catch (_) {
      return "";
    }
  }

  function parseAtelierBookmarkProtocol(params = {}) {
    const src = params && typeof params === "object" ? params : {};
    const safeUrl = sanitizeAtelierBookmarkUrl(src.url ?? src.href ?? "");
    if (!safeUrl) {
      return {
        valid: false,
        error: "Only valid http:// and https:// links can be saved.",
        url: "",
        domain: "",
        title: "",
        titleIsAuto: true,
        notes: "",
        tags: [],
        folder: "",
        collection: "",
        priority: "",
        importance: 0,
        auto: false,
        kind: "article",
      };
    }

    const domain = extractBookmarkDomain(safeUrl);
    const cleanText = (v, maxLen = 240) =>
      String(v ?? "")
        .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "")
        .trim()
        .slice(0, maxLen);

    const rawTitle = cleanText(src.title, 240).replace(/[\r\n]+/g, " ").replace(/[\[\]]/g, "").trim();
    const titleIsAuto = !rawTitle;
    const title = rawTitle || inferTitleFromUrl(safeUrl);

    const rawNotes = cleanText(src.notes ?? src.note ?? src.selection ?? "", 2000)
      .replace(/\r\n/g, "\n")
      .replace(/\r/g, "\n")
      .trim();

    const rawTagsParam = src.tags ?? src.tag ?? "";
    const tagTokens = Array.isArray(rawTagsParam)
      ? rawTagsParam
      : String(rawTagsParam || "")
          .split(/[,;\s]+/)
          .filter(Boolean);
    const tags = normTags(tagTokens);

    const rawFolder = cleanText(src.folder ?? src.collection ?? src.category ?? "", 80)
      .replace(/\.\.+/g, "")
      .replace(/[\[\]\r\n<>:"|?*\\]/g, "")
      .replace(/^\/+|\/+$/g, "")
      .trim();
    const folder = rawFolder && !/^general$/i.test(rawFolder) ? rawFolder : "";

    const resolvedPrio = resolveBookmarkPriority(src.priority ?? src.prio ?? "");
    const priority = resolvedPrio ? resolvedPrio.id : "";
    const importance = resolvedPrio ? resolvedPrio.importance : 0;

    const autoRaw = String(src.auto ?? "").trim().toLowerCase();
    const auto = autoRaw === "1" || autoRaw === "true" || autoRaw === "yes" || autoRaw === "instant";
    const kind = classifyBookmarkKind(safeUrl, title, tags);

    return {
      valid: true,
      error: "",
      url: safeUrl,
      domain,
      title,
      titleIsAuto,
      notes: rawNotes,
      tags,
      folder,
      collection: folder,
      priority,
      importance,
      auto,
      kind,
    };
  }

  function buildAtelierBookmarkProtocolUri(payload = {}, vaultName = "") {
    const src = payload && typeof payload === "object" ? payload : {};
    const safeUrl = sanitizeAtelierBookmarkUrl(src.url || "");
    if (!safeUrl) return "";
    const qs = [];
    const cleanVault = String(vaultName || "").trim();
    if (cleanVault) qs.push(`vault=${encodeURIComponent(cleanVault)}`);
    qs.push(`url=${encodeURIComponent(safeUrl)}`);
    if (src.title && String(src.title).trim()) qs.push(`title=${encodeURIComponent(String(src.title).trim().slice(0, 240))}`);
    const notes = String(src.notes ?? src.note ?? "").trim();
    if (notes) qs.push(`notes=${encodeURIComponent(notes.slice(0, 1500))}`);
    const tags = normTags(src.tags || []);
    if (tags.length > 0) qs.push(`tags=${encodeURIComponent(tags.join(","))}`);
    const folder = String(src.folder ?? src.collection ?? "").trim();
    if (folder && !/^general$/i.test(folder)) qs.push(`folder=${encodeURIComponent(folder.slice(0, 80))}`);
    const prio = resolveBookmarkPriority(src.priority ?? src.prio ?? "");
    if (prio) qs.push(`priority=${encodeURIComponent(prio.id)}`);
    if (src.auto !== false) qs.push("auto=1");
    return `obsidian://atelier-bookmark?${qs.join("&")}`;
  }

  function buildAtelierBookmarkletHref(vaultName = "", opts = {}) {
    const cleanVault = String(vaultName || "").trim();
    const autoSave = opts.auto !== false;
    const defaultFolder = String(opts.folder || opts.collection || "").trim();
    const defaultTags = normTags(opts.tags || []);
    const defaultPrio = resolveBookmarkPriority(opts.priority || "");

    const staticParts = [];
    if (cleanVault) staticParts.push(`vault=${encodeURIComponent(cleanVault)}`);
    if (defaultFolder && !/^general$/i.test(defaultFolder)) {
      staticParts.push(`folder=${encodeURIComponent(defaultFolder.slice(0, 80))}`);
    }
    if (defaultTags.length > 0) staticParts.push(`tags=${encodeURIComponent(defaultTags.join(","))}`);
    if (defaultPrio) staticParts.push(`priority=${encodeURIComponent(defaultPrio.id)}`);
    staticParts.push(`auto=${autoSave ? "1" : "0"}`);

    const prefix = `obsidian://atelier-bookmark?${staticParts.join("&")}&`;
    const code =
      `(function(){` +
      `var u=location.href;` +
      `if(!/^https?:/i.test(u)){alert("Atelier can only bookmark http/https pages.");return;}` +
      `var t=document.title||"";` +
      `var s=(window.getSelection?String(window.getSelection()):"").trim().slice(0,1200);` +
      `var q="url="+encodeURIComponent(u)+"&title="+encodeURIComponent(t)+(s?"&notes="+encodeURIComponent(s):"");` +
      `location.href=${JSON.stringify(prefix)}+q;` +
      `})();`;
    return `javascript:${code}`;
  }

  function exportBookmarksJson(bookmarks = [], opts = {}) {
    const list = Array.isArray(bookmarks) ? bookmarks.filter((b) => b && /^https?:\/\//i.test(String(b.url || "").trim())) : [];
    const payload = {
      format: "atelier-bookmarks-v2",
      exportedAt: String(opts.exportedAt || new Date().toISOString()),
      count: list.length,
      bookmarks: list.map((b) => {
        const prio = resolveBookmarkPriority(b);
        return {
          title: String(b.title || inferTitleFromUrl(b.url)).trim(),
          url: String(b.url).trim(),
          domain: String(b.domain || extractBookmarkDomain(b.url)).trim(),
          kind: String(b.kind || classifyBookmarkKind(b.url, b.title, b.tags)),
          priority: prio ? prio.id : "",
          status: normalizeBookmarkStatus(b.status, b.archived),
          starred: Boolean(b.starred),
          flagged: Boolean(b.flagged),
          collections: normChannels([...(b.collections || []), ...(b.channels || [])]),
          tags: normTags(b.tags || []),
          note: String(b.note || "").trim(),
          description: String(b.description || "").trim(),
          image: String(b.image || b.imageUrl || "").trim(),
          opens: Math.max(0, Number(b.opens ?? b.openedTimes) || 0),
          createdAt: String(b.createdAt || b.created || "").trim(),
        };
      }),
    };
    return `${JSON.stringify(payload, null, 2)}\n`;
  }

  function _csvCell(v) {
    const s = String(v ?? "").replace(/\r\n|\r/g, "\n");
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }

  function exportBookmarksCsv(bookmarks = []) {
    const list = Array.isArray(bookmarks) ? bookmarks.filter((b) => b && /^https?:\/\//i.test(String(b.url || "").trim())) : [];
    const header = ["Title", "URL", "Domain", "Priority", "Status", "Starred", "Flagged", "Collections", "Tags", "Added", "Notes"];
    const rows = [header.map(_csvCell).join(",")];
    for (const b of list) {
      const prio = resolveBookmarkPriority(b);
      const cols = normChannels([...(b.collections || []), ...(b.channels || [])]);
      const tags = normTags(b.tags || []);
      rows.push(
        [
          String(b.title || inferTitleFromUrl(b.url)).trim(),
          String(b.url).trim(),
          String(b.domain || extractBookmarkDomain(b.url)).trim(),
          prio ? prio.label : "",
          normalizeBookmarkStatus(b.status, b.archived),
          b.starred ? "true" : "false",
          b.flagged ? "true" : "false",
          cols.join("; "),
          tags.map((t) => `#${t}`).join(" "),
          String(b.createdAt || b.created || "").trim().slice(0, 10),
          String(b.note || b.description || "").trim(),
        ]
          .map(_csvCell)
          .join(",")
      );
    }
    return `${rows.join("\n")}\n`;
  }

  function exportBookmarksCleanMarkdown(bookmarks = [], opts = {}) {
    const list = Array.isArray(bookmarks) ? bookmarks.filter((b) => b && /^https?:\/\//i.test(String(b.url || "").trim())) : [];
    const today = String(opts.today || new Date().toISOString().slice(0, 10)).trim();
    const title = String(opts.title || "Saved Bookmarks").trim() || "Saved Bookmarks";
    const byCat = new Map();
    for (const bm of list) {
      const cat = String((Array.isArray(bm.collections) && bm.collections[0]) || bm.category || "General").trim() || "General";
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(bm);
    }
    const lines = [`# ${title}`, "", `_Exported ${today} · ${list.length} bookmark${list.length === 1 ? "" : "s"}_`];
    for (const [cat, items] of byCat.entries()) {
      lines.push("", `## ${cat}`, "");
      for (const bm of items) {
        const cleanTitle = String(bm.title || inferTitleFromUrl(bm.url)).replace(/[\r\n]+/g, " ").replace(/[\[\]]/g, "").trim();
        const prio = resolveBookmarkPriority(bm);
        const tags = normTags(bm.tags || []);
        const metaBits = [];
        if (prio) metaBits.push(`**${prio.label}**`);
        if (bm.starred) metaBits.push("★");
        if (tags.length > 0) metaBits.push(tags.map((t) => `#${t}`).join(" "));
        const suffix = metaBits.length > 0 ? ` — ${metaBits.join(" · ")}` : "";
        lines.push(`- [${cleanTitle}](${String(bm.url).trim()})${suffix}`);
        const note = String(bm.note || bm.description || "").trim();
        if (note) {
          for (const nl of note.split(/\r?\n/)) {
            if (nl.trim()) lines.push(`  > ${nl.trim()}`);
          }
        }
      }
    }
    return `${lines.join("\n").trimEnd()}\n`;
  }

  function buildBookmarkBarStepSvg(step = "drag-bar") {
    const k = String(step || "drag-bar").toLowerCase();
    const m = k === "extension" ? "ext" : k === "export-import" ? "sync" : "drag";
    const h = `<svg xmlns="http://www.w3.org/2000/svg" class="at-bm-step-svg is-${m}" viewBox="0 0 220 68" width="220" height="68" aria-hidden="true">`;
    const dots = (y) => `<circle class="at-bmg-dot" cx="16" cy="${y}" r="2.2"/><circle class="at-bmg-dot" cx="24" cy="${y}" r="2.2"/><circle class="at-bmg-dot" cx="32" cy="${y}" r="2.2"/>`;
    if (m === "ext") {
      return `${h}<rect class="at-bmg-frame" x="6" y="4" width="208" height="60" rx="8"/><rect class="at-bmg-chrome" x="6" y="4" width="208" height="18" rx="8"/>${dots(13)}<rect class="at-bmg-muted" x="42" y="10" width="66" height="6" rx="3"/><rect class="at-bmg-track" x="176" y="9" width="22" height="8" rx="4"/><circle class="at-bmg-toggle" cx="181" cy="13" r="3"/><rect class="at-bmg-slot" x="18" y="30" width="78" height="24" rx="6"/><g class="at-bmg-drop"><rect class="at-bmg-pill" x="24" y="36" width="66" height="12" rx="4"/><rect class="at-bmg-ink" x="32" y="40.5" width="38" height="3" rx="1.5"/></g><path class="at-bmg-arrow" d="M106 42h18m-4-4 4 4-4 4"/><rect class="at-bmg-card" x="134" y="30" width="66" height="24" rx="6"/><circle class="at-bmg-ring" cx="148" cy="42" r="5"/><rect class="at-bmg-muted" x="159" y="38" width="32" height="3.5" rx="1.7"/><rect class="at-bmg-muted" x="159" y="44" width="22" height="2.8" rx="1.4"/></svg>`;
    }
    if (m === "sync") {
      return `${h}<rect class="at-bmg-frame" x="8" y="10" width="76" height="48" rx="8"/><rect class="at-bmg-muted" x="16" y="18" width="34" height="4" rx="2"/><rect class="at-bmg-bar" x="16" y="27" width="60" height="7" rx="3.5"/><rect class="at-bmg-muted" x="16" y="39" width="52" height="4" rx="2"/><rect class="at-bmg-muted" x="16" y="47" width="40" height="4" rx="2"/><g class="at-bmg-flow"><rect class="at-bmg-pill" x="95" y="28" width="30" height="12" rx="6"/><path class="at-bmg-arrow" d="M106 34h8m-3-3 3 3-3 3"/></g><rect class="at-bmg-frame" x="136" y="10" width="76" height="48" rx="8"/><rect class="at-bmg-card" x="144" y="18" width="60" height="14" rx="5"/><circle class="at-bmg-ring" cx="152" cy="25" r="3"/><rect class="at-bmg-ink" x="159" y="23.5" width="36" height="3" rx="1.5"/><rect class="at-bmg-bar" x="144" y="37" width="60" height="13" rx="5"/><rect class="at-bmg-muted" x="152" y="42" width="38" height="3" rx="1.5"/></svg>`;
    }
    return `${h}<rect class="at-bmg-frame" x="6" y="4" width="208" height="60" rx="8"/><rect class="at-bmg-chrome" x="6" y="4" width="208" height="28" rx="8"/>${dots(12)}<rect class="at-bmg-muted" x="42" y="9" width="160" height="6" rx="3"/><rect class="at-bmg-bar" x="14" y="20" width="34" height="8" rx="4"/><rect class="at-bmg-bar" x="53" y="20" width="28" height="8" rx="4"/><rect class="at-bmg-slot" x="86" y="19.5" width="62" height="9" rx="4.5"/><circle class="at-bmg-ring" cx="156" cy="24" r="3"/><rect class="at-bmg-muted" x="18" y="40" width="52" height="4" rx="2"/><rect class="at-bmg-muted" x="18" y="49" width="38" height="3.5" rx="1.7"/><g class="at-bmg-drag"><rect class="at-bmg-pill" x="86" y="42" width="62" height="12" rx="6"/><circle class="at-bmg-ink" cx="95" cy="48" r="2.1"/><rect class="at-bmg-ink" x="101" y="46.5" width="38" height="3" rx="1.5"/><path class="at-bmg-cursor" d="M142 52l2 7 2.2-2.2 3.3 1.4-7.5-6.2Z"/></g></svg>`;
  }

  Object.assign(CORE, {
    BOOKMARK_KINDS,
    BOOKMARK_KIND_LABELS: KIND_LABELS,
    BOOKMARK_KIND_SINGULAR: KIND_SINGULAR,
    BOOKMARK_COLLECTION_SWATCHES: COLLECTION_SWATCHES,
    BOOKMARK_PRIORITY_LEVELS,
    BOOKMARK_COVER_CACHE_DIR,
    BOOKMARK_COVER_MISS_TTL_MS,
    resolveBookmarkPriority,
    isLocalBookmarkCoverPath,
    isValidBookmarkImageRef,
    detectImageExtensionFromBytes,
    buildBookmarkCoverCachePath,
    pruneBookmarkCoverMissCache,
    extractBookmarkDomain,
    inferBookmarkTitleFromUrl: inferTitleFromUrl,
    inferDirectBookmarkCover,
    pickBookmarkCardPills,
    sanitizeBookmarkFetchUrl,
    sanitizeAtelierBookmarkUrl,
    normalizeBookmarkUrl,
    parseHtmlBookmarkMetadata,
    planMissingBookmarkCoverQueue,
    classifyBookmarkKind,
    buildBookmarkAccentSeed,
    parseNativeBookmarksMarkdown,
    formatNativeBookmarksMarkdown,
    formatSingleNativeBookmarkEntry,
    mergeBookmarkSources,
    normalizeBookmarkFlow,
    evaluateBookmarkFlow,
    filterCosmosBookmarks,
    parseQuickSaveInput,
    parseAtelierBookmarkProtocol,
    buildAtelierBookmarkProtocolUri,
    buildAtelierBookmarkletHref,
    buildBookmarkBarStepSvg,
    exportBookmarksJson,
    exportBookmarksCsv,
    exportBookmarksCleanMarkdown,
  });
})();
