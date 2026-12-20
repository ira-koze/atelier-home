/**
 * ============================================================================
 * THE ATELIER — Plugin Sync, Homelab Connectors, Email Triage & Library APIs
 * File: src/js/15c-plugin-sync-integrations.js
 * ============================================================================
 *
 * Responsibility:
 *   Attaches external network, sync, and connector integration methods onto
 *   `AtelierHomePlugin.prototype` via `Object.assign`:
 *     - Calendar ICS / CalDAV feed fetching, normalization & cached event merging
 *     - Cross-platform HTTP transport & Homelab connector bridge/runtime delegation
 *     - Email triage state persistence (`loadEmailTriageState` / `saveEmailTriageState`)
 *       and triage action dispatch
 *     - Online book metadata lookup APIs, Kavita remote book import, EPUB opening,
 *       starter EPUB installation & library catalog JSON override persistence
 *
 * Section Map:
 *   1. Env Sync, Cross-Platform HTTP & Calendar ICS / CalDAV Feed Sync
 *   2. Homelab Connectors HTTP Bridge & Runtime Delegation
 *   3. Email Triage State Sync & Action Dispatch
 *   4. External Book Metadata APIs, Kavita Sync, EPUB & Library Overrides
 *
 * Public & Key Methods:
 *   syncEnvKey, fetchJsonCrossPlatform, fetchCalendarFeed, refreshCalendarFeeds,
 *   mergeCachedCalendarFeedEventsIntoMap, testHomelabConnector,
 *   refreshHomelabConnectors, refreshSingleHomelabConnector, executeHomelabAction,
 *   controlConnectorDns, loadEmailTriageState, saveEmailTriageState,
 *   triageEmailAction, createLocalEmailInboxNote, searchBooksOnline,
 *   fetchBookMetadataFromApis, openEpubBook, importKavitaBooks,
 *   loadBookOverrides, saveBookOverrides, updateBookMetadata, ensureSmartBookNote
 *
 * Dependencies:
 *   - `AtelierHomePlugin` base class defined in `15-plugin.js`
 *   - `CORE`, `EPUB_CORE`, `AtelierHomelabRuntime` (`03f-homelab-runtime.js`),
 *     `02p-homelab-connectors-core.js`, `02q-email-triage-core.js`, `03c-library-core.js`
 * ============================================================================
 */

if (typeof AtelierHomePlugin !== "undefined" && AtelierHomePlugin.prototype)
Object.assign(AtelierHomePlugin.prototype, {
  // ==========================================================================
  // 1. ENV SYNC, CROSS-PLATFORM HTTP & CALENDAR ICS / CALDAV FEED SYNC
  // ==========================================================================

  async syncEnvKey(key, value) {
    if (IS_PUBLIC_RELEASE) return;
    

  },

  async fetchJsonCrossPlatform(url, opts = {}) {
    const timeoutMs = Math.max(1500, Math.min(20000, Number(opts.timeoutMs) || 9000));
    const reqHeaders = Object.assign({ Accept: "application/json" }, opts.headers || {});
    const fetchHeaders = {};
    for (const [k, v] of Object.entries(reqHeaders)) {
      if (k.toLowerCase() === "user-agent") continue;
      fetchHeaders[k] = v;
    }
    const isHarness = typeof window !== "undefined" && Boolean(window.__harness);

    // In real Obsidian (desktop & mobile), prefer CORS-free requestUrl so Open Library, Apple Books, Google Books & Wikipedia work reliably!
    if (!isHarness && obsidianMod && typeof obsidianMod.requestUrl === "function") {
      try {
        let timer = null;
        const reqPromise = obsidianMod.requestUrl({
          url,
          method: "GET",
          headers: reqHeaders,
          throw: false,
        });
        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Request timed out")), timeoutMs);
        });
        const res = await Promise.race([reqPromise, timeoutPromise]).finally(() => {
          if (timer) clearTimeout(timer);
        });
        const status = Number(res?.status) || 0;
        if (!res || status < 200 || status >= 300) {
          const httpErr = new Error(`HTTP ${status}`);
          httpErr.status = status;
          throw httpErr;
        }
        try {
          if (res.json !== undefined && res.json !== null) return res.json;
        } catch (_) {}
        const rawText = String(res.text || "").replace(/^\uFEFF/, "").trim();
        if (!rawText) throw new Error("Empty JSON response");
        return JSON.parse(rawText);
      } catch (err) {
        if (opts.noFetchFallback || err?.status === 404 || err?.status === 429) throw err;
        // Fall through to standard fetch as fallback for network / CORS / 5xx edge cases
      }
    }

    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch(url, {
        signal: controller ? controller.signal : undefined,
        headers: fetchHeaders,
      });
      if (!res.ok) {
        const httpErr = new Error(`HTTP ${res.status}`);
        httpErr.status = res.status;
        throw httpErr;
      }
      const rawText = String(await res.text()).replace(/^\uFEFF/, "").trim();
      if (!rawText) throw new Error("Empty JSON response");
      return JSON.parse(rawText);
    } finally {
      if (timer) clearTimeout(timer);
    }
  },

  _normalizeCalendarFeedUrlSafe(rawUrl) {
    if (typeof CORE !== "undefined" && typeof CORE.normalizeCalendarFeedUrl === "function") {
      return CORE.normalizeCalendarFeedUrl(rawUrl);
    }
    const clean = String(rawUrl || "").trim();
    if (!clean) return { ok: false, url: "", provider: "ics", error: "Calendar URL is required" };
    const normalized = clean.replace(/^webcals?:\/\//i, "https://");
    if (!/^https?:\/\/[^\s]+$/i.test(normalized)) {
      return { ok: false, url: "", provider: "ics", error: "Enter a valid http(s) or webcal URL" };
    }
    const lower = normalized.toLowerCase();
    const provider = lower.includes("calendar.google.com")
      ? "google"
      : lower.includes("icloud.com")
      ? "icloud"
      : lower.includes("outlook.") || lower.includes("office365.") || lower.includes("live.com")
      ? "outlook"
      : "ics";
    return { ok: true, url: normalized, provider };
  },

  mergeCachedCalendarFeedEventsIntoMap(eventsByDate) {
    const target = eventsByDate && typeof eventsByDate === "object" ? eventsByDate : {};
    const feeds = Array.isArray(this.settings?.calendarFeeds) ? this.settings.calendarFeeds : [];
    const cache = this.settings?.calendarFeedCache && typeof this.settings.calendarFeedCache === "object" ? this.settings.calendarFeedCache : {};
    if (typeof CORE !== "undefined" && typeof CORE.mergeCalendarFeedEvents === "function") {
      const merged = CORE.mergeCalendarFeedEvents(target, cache, feeds);
      if (merged && merged !== target && typeof merged === "object") {
        for (const [dStr, list] of Object.entries(merged)) target[dStr] = list;
      }
      return target;
    }
    const seen = new Set();
    for (const [dStr, list] of Object.entries(target)) {
      for (const ev of list || []) {
        const t = String(ev?.cleanTitle || ev?.title || "").trim().toLowerCase();
        seen.add(`${dStr}|${String(ev?.time || "").trim().toLowerCase()}|${t}`);
      }
    }
    for (const feed of feeds) {
      if (!feed || feed.enabled === false || !feed.id) continue;
      const entry = cache[feed.id];
      const evs = Array.isArray(entry?.events) ? entry.events : [];
      for (const ev of evs) {
        if (!ev || !ev.date) continue;
        const dStr = String(ev.date);
        const t = String(ev.cleanTitle || ev.title || "").trim().toLowerCase();
        const key = `${dStr}|${String(ev.time || "").trim().toLowerCase()}|${t}`;
        if (seen.has(key)) continue;
        seen.add(key);
        if (!target[dStr]) target[dStr] = [];
        target[dStr].push(ev);
      }
    }
    return target;
  },

  async fetchCalendarFeed(feed, opts = {}) {
    const feedObj = typeof feed === "string" ? { id: "", name: "", url: feed } : feed && typeof feed === "object" ? feed : {};
    const fetchedAt = Date.now();
    const norm = this._normalizeCalendarFeedUrlSafe(feedObj.url);
    if (!norm || !norm.ok || !norm.url) {
      return {
        ok: false,
        events: [],
        error: norm?.error || "Enter a valid http(s) or webcal URL",
        fetchedAt,
        provider: feedObj.provider || "ics",
        url: "",
      };
    }

    const timeoutMs = Math.max(2000, Math.min(25000, Number(opts.timeoutMs) || 12000));
    const reqHeaders = {
      Accept: "text/calendar, text/plain;q=0.9, */*;q=0.5",
    };
    const isHarness = typeof window !== "undefined" && Boolean(window.__harness);
    let rawText = "";
    let lastErr = null;

    if (!isHarness && obsidianMod && typeof obsidianMod.requestUrl === "function") {
      try {
        let timer = null;
        const reqPromise = obsidianMod.requestUrl({
          url: norm.url,
          method: "GET",
          headers: reqHeaders,
          throw: false,
        });
        const timeoutPromise = new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error("Request timed out")), timeoutMs);
        });
        const res = await Promise.race([reqPromise, timeoutPromise]).finally(() => {
          if (timer) clearTimeout(timer);
        });
        const status = Number(res?.status) || 0;
        if (!res || status < 200 || status >= 300) {
          const httpErr = new Error(status ? `HTTP ${status}` : "Could not reach calendar feed");
          httpErr.status = status;
          throw httpErr;
        }
        rawText = String(res.text || "").replace(/^\uFEFF/, "");
      } catch (err) {
        lastErr = err;
        if (err?.status === 401 || err?.status === 403 || err?.status === 404) {
          return {
            ok: false,
            events: [],
            error: `HTTP ${err.status} — verify the secret/public ICS link`,
            fetchedAt: Date.now(),
            provider: feedObj.provider || norm.provider || "ics",
            url: norm.url,
          };
        }
      }
    }

    if (!rawText) {
      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const res = await fetch(norm.url, {
          signal: controller ? controller.signal : undefined,
          headers: reqHeaders,
        });
        if (!res.ok) {
          return {
            ok: false,
            events: [],
            error: `HTTP ${res.status} — verify the secret/public ICS link`,
            fetchedAt: Date.now(),
            provider: feedObj.provider || norm.provider || "ics",
            url: norm.url,
          };
        }
        rawText = String(await res.text()).replace(/^\uFEFF/, "");
      } catch (err) {
        const msg = err?.name === "AbortError" ? "Request timed out" : err?.message || lastErr?.message || "Network error";
        return {
          ok: false,
          events: [],
          error: msg,
          fetchedAt: Date.now(),
          provider: feedObj.provider || norm.provider || "ics",
          url: norm.url,
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    }

    const trimmed = String(rawText || "").trim();
    if (!trimmed) {
      return {
        ok: false,
        events: [],
        error: "Calendar feed returned an empty response",
        fetchedAt: Date.now(),
        provider: feedObj.provider || norm.provider || "ics",
        url: norm.url,
      };
    }
    if (!/BEGIN:VCALENDAR/i.test(trimmed)) {
      const looksHtml = /^<!doctype\s+html|^<html\b/i.test(trimmed);
      return {
        ok: false,
        events: [],
        error: looksHtml
          ? "URL returned a webpage instead of an .ics feed (use the secret/public iCal link)"
          : "Response is not a valid iCalendar (.ics) feed",
        fetchedAt: Date.now(),
        provider: feedObj.provider || norm.provider || "ics",
        url: norm.url,
      };
    }

    const nowMs = Date.now();
    const dayMs = 86400000;
    const fmtIso = (ms) => {
      const d = new Date(ms);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, "0");
      const da = String(d.getDate()).padStart(2, "0");
      return `${y}-${m}-${da}`;
    };
    const windowRange = opts.windowRange || {
      startDate: fmtIso(nowMs - 30 * dayMs),
      endDate: fmtIso(nowMs + 90 * dayMs),
    };
    const meta = {
      feedId: feedObj.id || "",
      id: feedObj.id || "",
      name: feedObj.name || "Calendar",
      calendar: feedObj.name || "Calendar",
      color: feedObj.color || "#d9844e",
      provider: feedObj.provider || norm.provider || "ics",
    };

    try {
      const parsed =
        typeof CORE !== "undefined" && typeof CORE.parseIcsEvents === "function"
          ? CORE.parseIcsEvents(trimmed, meta, windowRange)
          : [];
      const events = Array.isArray(parsed) ? parsed : [];
      return {
        ok: true,
        events,
        error: "",
        fetchedAt: Date.now(),
        provider: meta.provider,
        url: norm.url,
      };
    } catch (err) {
      return {
        ok: false,
        events: [],
        error: `Could not parse ICS feed: ${err?.message || err}`,
        fetchedAt: Date.now(),
        provider: meta.provider,
        url: norm.url,
      };
    }
  },

  async refreshCalendarFeeds(force = false) {
    if (this._unloaded) return { updated: 0, errors: 0, totalEvents: 0 };
    const feeds = Array.isArray(this.settings?.calendarFeeds) ? this.settings.calendarFeeds : [];
    if (feeds.length === 0) return { updated: 0, errors: 0, totalEvents: 0 };
    if (this._calFeedRefreshPromise) return this._calFeedRefreshPromise;

    const TTL_MS = 15 * 60 * 1000;
    const run = async () => {
      if (!this.settings.calendarFeedCache || typeof this.settings.calendarFeedCache !== "object") {
        this.settings.calendarFeedCache = {};
      }
      const cache = this.settings.calendarFeedCache;
      const validIds = new Set(feeds.map((f) => f && f.id).filter(Boolean));
      let dirty = false;
      for (const existingId of Object.keys(cache)) {
        if (!validIds.has(existingId)) {
          delete cache[existingId];
          dirty = true;
        }
      }

      const now = Date.now();
      let updated = 0;
      let errors = 0;
      let totalEvents = 0;

      for (const feed of feeds) {
        if (!feed || feed.enabled === false || !feed.id || !feed.url) continue;
        const prev = cache[feed.id];
        const age = prev && Number.isFinite(Number(prev.fetchedAt)) ? now - Number(prev.fetchedAt) : Infinity;
        if (!force && age < TTL_MS && !prev?.error && Array.isArray(prev?.events)) {
          totalEvents += prev.events.length;
          continue;
        }
        const res = await this.fetchCalendarFeed(feed);
        if (this._unloaded) break;
        if (res.ok) {
          cache[feed.id] = {
            fetchedAt: res.fetchedAt,
            error: "",
            events: res.events,
          };
          updated += 1;
          totalEvents += res.events.length;
          dirty = true;
        } else {
          const preserved = Array.isArray(prev?.events) ? prev.events : [];
          cache[feed.id] = {
            fetchedAt: res.fetchedAt,
            error: res.error || "Sync failed",
            events: preserved,
          };
          errors += 1;
          totalEvents += preserved.length;
          dirty = true;
        }
      }

      if (dirty && !this._unloaded) {
        await this.saveSettings();
        this.refreshOpenViews?.(true, false);
      }
      return { updated, errors, totalEvents };
    };

    this._calFeedRefreshPromise = run().finally(() => {
      this._calFeedRefreshPromise = null;
    });
    return this._calFeedRefreshPromise;
  },

  // ==========================================================================
  // 2. HOMELAB CONNECTORS HTTP BRIDGE & RUNTIME DELEGATION
  // ==========================================================================

  _scrubConnectorError(msg, conn = null) {
    let out = String(msg || "").trim();
    if (!out) return "";
    if (typeof CORE !== "undefined" && typeof CORE.scrubConnectorSecrets === "function") {
      try {
        out = String(CORE.scrubConnectorSecrets(out, conn) || out);
      } catch (_) {}
    }
    const cfg = conn && typeof conn.config === "object" && conn.config ? conn.config : {};
    const secrets = [cfg.apiKey, cfg.password, cfg.token, cfg.secret, conn?.apiKey, conn?.password, conn?.token]
      .map((s) => String(s || "").trim())
      .filter((s) => s.length >= 4);
    for (const sec of secrets) {
      out = out.split(sec).join("[redacted]");
    }
    out = out
      .replace(/([?&](?:api_?key|apikey|token|auth|password|X-Plex-Token)=)[^&\s]+/gi, "$1[redacted]")
      .replace(/(Bearer\s+|PVEAPIToken=|Basic\s+)[^\s,"']+/gi, "$1[redacted]");
    return out;
  },

  _resolveConnectorBaseUrl(conn) {
    const raw = String(conn?.url || "").trim().replace(/\/+$/, "");
    if (!raw && String(conn?.type || "").toLowerCase() === "tailscale") {
      return "https://api.tailscale.com";
    }
    return raw;
  },

  _encodeBasicAuth(username, password) {
    const pair = `${String(username || "")}:${String(password || "")}`;
    try {
      if (typeof btoa === "function") {
        const bytes = typeof TextEncoder !== "undefined" ? new TextEncoder().encode(pair) : null;
        if (bytes) {
          let bin = "";
          for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
          return btoa(bin);
        }
        return btoa(pair);
      }
    } catch (_) {}
    try {
      if (typeof Buffer !== "undefined") return Buffer.from(pair, "utf8").toString("base64");
    } catch (_) {}
    return "";
  },

  async _atelierHttpRequest(reqSpec = {}, opts = {}) {
    const url = String(reqSpec.url || "").trim();
    const method = String(reqSpec.method || "GET").toUpperCase();
    const timeoutMs = Math.max(1500, Math.min(20000, Number(reqSpec.timeoutMs || opts.timeoutMs) || 8000));
    if (!/^https?:\/\//i.test(url)) {
      return {
        ok: false,
        status: 0,
        text: "",
        json: null,
        headers: {},
        latencyMs: 0,
        error: "Invalid URL — must start with http:// or https://",
        tlsError: false,
      };
    }

    const headers = Object.assign({}, reqSpec.headers || {});
    let body = reqSpec.body;
    let contentType = reqSpec.contentType || headers["Content-Type"] || headers["content-type"] || "";
    if (body !== undefined && body !== null && typeof body === "object" && !(body instanceof ArrayBuffer)) {
      body = JSON.stringify(body);
      if (!contentType) contentType = "application/json";
    }
    if (contentType && !headers["Content-Type"] && !headers["content-type"]) {
      headers["Content-Type"] = contentType;
    }

    const normalizeHeaders = (rawHeaders) => {
      const out = {};
      if (!rawHeaders) return out;
      if (typeof rawHeaders.forEach === "function") {
        rawHeaders.forEach((v, k) => {
          out[String(k || "").toLowerCase()] = String(v || "");
        });
      } else if (typeof rawHeaders === "object") {
        for (const [k, v] of Object.entries(rawHeaders)) {
          out[String(k || "").toLowerCase()] = Array.isArray(v) ? v.join("; ") : String(v ?? "");
        }
      }
      return out;
    };

    const parseJsonSafe = (txt) => {
      const s = String(txt || "").trim();
      if (!s || (s[0] !== "{" && s[0] !== "[")) return null;
      try {
        return JSON.parse(s);
      } catch (_) {
        return null;
      }
    };

    const classifyErr = (err) => {
      const rawMsg = String(err?.message || err || "Network error");
      const tlsError = /CERT_|SELF_SIGNED|ERR_CERT|UNABLE_TO_VERIFY|DEPTH_ZERO_SELF_SIGNED|SSL|TLS|certificate/i.test(rawMsg);
      if (tlsError) {
        return {
          tlsError: true,
          message: "Self-signed TLS certificate rejected — use a reverse-proxy HTTPS URL or local HTTP URL.",
        };
      }
      if (err?.name === "AbortError" || /timed?\s*out/i.test(rawMsg)) {
        return { tlsError: false, message: "Request timed out" };
      }
      return { tlsError: false, message: rawMsg };
    };

    const execOnce = async (useMethod) => {
      const t0 = Date.now();
      const isHarness = typeof window !== "undefined" && Boolean(window.__harness);
      const harnessReqFn =
        isHarness && typeof window.__harness?.mockRequestUrl === "function"
          ? window.__harness.mockRequestUrl
          : isHarness && typeof window.__harness?.requestUrl === "function"
          ? window.__harness.requestUrl
          : null;
      const obsReqFn =
        !isHarness && obsidianMod && typeof obsidianMod.requestUrl === "function" ? obsidianMod.requestUrl : null;
      const reqFn = harnessReqFn || obsReqFn;

      if (reqFn) {
        let timer = null;
        try {
          const payload = {
            url,
            method: useMethod,
            headers,
            throw: false,
          };
          if (body !== undefined && useMethod !== "GET" && useMethod !== "HEAD") {
            payload.body = body;
            if (contentType) payload.contentType = contentType;
          }
          const reqPromise = reqFn(payload);
          const timeoutPromise = new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error("Request timed out")), timeoutMs);
          });
          const res = await Promise.race([reqPromise, timeoutPromise]).finally(() => {
            if (timer) clearTimeout(timer);
          });
          const latencyMs = Math.max(1, Date.now() - t0);
          const status = Number(res?.status) || 0;
          const text = typeof res?.text === "string" ? res.text : res?.json !== undefined ? JSON.stringify(res.json) : "";
          const json =
            res && typeof res.json === "object" && res.json !== null ? res.json : parseJsonSafe(text);
          const normHdrs = normalizeHeaders(res?.headers);
          const ok = status >= 200 && status < 300;
          return {
            ok,
            status,
            text,
            json,
            headers: normHdrs,
            latencyMs,
            error: ok ? "" : status ? `HTTP ${status}` : "Unreachable",
            tlsError: false,
          };
        } catch (err) {
          if (timer) clearTimeout(timer);
          const info = classifyErr(err);
          return {
            ok: false,
            status: Number(err?.status) || 0,
            text: "",
            json: null,
            headers: {},
            latencyMs: Math.max(1, Date.now() - t0),
            error: info.message,
            tlsError: info.tlsError,
          };
        }
      }

      const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
      try {
        const fetchOpts = {
          method: useMethod,
          headers,
          signal: controller ? controller.signal : undefined,
        };
        if (body !== undefined && useMethod !== "GET" && useMethod !== "HEAD") {
          fetchOpts.body = body;
        }
        const res = await fetch(url, fetchOpts);
        const latencyMs = Math.max(1, Date.now() - t0);
        const text = useMethod === "HEAD" ? "" : await res.text().catch(() => "");
        const json = parseJsonSafe(text);
        const status = Number(res.status) || 0;
        const ok = Boolean(res.ok);
        return {
          ok,
          status,
          text,
          json,
          headers: normalizeHeaders(res.headers),
          latencyMs,
          error: ok ? "" : status ? `HTTP ${status}` : "Unreachable",
          tlsError: false,
        };
      } catch (err) {
        const info = classifyErr(err);
        return {
          ok: false,
          status: 0,
          text: "",
          json: null,
          headers: {},
          latencyMs: Math.max(1, Date.now() - t0),
          error: info.message,
          tlsError: info.tlsError,
        };
      } finally {
        if (timer) clearTimeout(timer);
      }
    };

    let result = await execOnce(method);
    if (method === "HEAD" && (result.status === 405 || result.status === 501) && reqSpec.fallbackGet !== false) {
      result = await execOnce("GET");
    }
    return result;
  },

  async testHomelabConnector(connOrId, opts = {}) {
    const fetchedAt = Date.now();
    const rawConn =
      typeof connOrId === "string"
        ? (this.settings?.homelabConnectors || []).find((c) => c && c.id === connOrId)
        : connOrId;
    if (!rawConn || typeof rawConn !== "object") {
      return {
        status: "down",
        latencyMs: 0,
        fetchedAt,
        lastOkAt: 0,
        error: "Connector configuration missing",
        stats: [],
        alerts: [],
        rawMeta: null,
      };
    }

    const hlRt = this._ensureHomelabRuntime();
    const hydratedConn = hlRt ? await hlRt.hydrateConnectorWithSecrets(rawConn) : rawConn;
    const type = String(hydratedConn.type || "http-ping").trim().toLowerCase();
    const baseUrl = this._resolveConnectorBaseUrl(hydratedConn);
    const conn = Object.assign({}, hydratedConn, {
      type,
      url: baseUrl,
      config: Object.assign({}, hydratedConn.config || {}),
    });

    if (!/^https?:\/\//i.test(baseUrl)) {
      return {
        status: "down",
        latencyMs: 0,
        fetchedAt,
        lastOkAt: 0,
        error: "Enter a valid http:// or https:// URL",
        stats: [],
        alerts: [],
        rawMeta: null,
      };
    }

    const isOffline =
      (typeof window !== "undefined" && Boolean(window.__harness?.offline)) ||
      (typeof navigator !== "undefined" && navigator.onLine === false);
    if (isOffline) {
      return {
        status: "down",
        latencyMs: 0,
        fetchedAt,
        lastOkAt: 0,
        error: "Offline",
        stats: [],
        alerts: [{ title: `${conn.name || type} offline`, severity: "warn" }],
        rawMeta: null,
      };
    }

    const timeoutMs = Math.max(2000, Math.min(18000, Number(opts.timeoutMs) || 8000));
    const cfg = conn.config;
    const session = { sid: "", cookie: "", token: "", version: String(cfg.version || "") };

    const def =
      typeof CORE !== "undefined" && typeof CORE.getHomelabConnectorDef === "function"
        ? CORE.getHomelabConnectorDef(type)
        : null;

    // Normalize buildRequests output across array / map / wrapper shapes
    let reqList = [];
    if (def && typeof def.buildRequests === "function") {
      try {
        const built = def.buildRequests(conn, session);
        if (Array.isArray(built)) {
          reqList = built.map((r, idx) => Object.assign({ key: r?.key || r?.id || `req${idx}` }, r));
        } else if (built && Array.isArray(built.requests)) {
          reqList = built.requests.map((r, idx) => Object.assign({ key: r?.key || r?.id || `req${idx}` }, r));
        } else if (built && typeof built === "object") {
          reqList = Object.entries(built).map(([k, r]) =>
            typeof r === "string" ? { key: k, url: r, method: "GET" } : Object.assign({ key: k }, r || {})
          );
        }
      } catch (err) {
        return {
          status: "down",
          latencyMs: 0,
          fetchedAt: Date.now(),
          lastOkAt: 0,
          error: this._scrubConnectorError(err?.message || "Could not build connector requests", conn),
          stats: [],
          alerts: [],
          rawMeta: null,
        };
      }
    }

    if (reqList.length === 0) {
      reqList = [{ key: "ping", url: baseUrl, method: "HEAD", fallbackGet: true }];
    }

    const resolveReqUrl = (raw) => {
      const s = String(raw || "").trim();
      if (!s) return baseUrl;
      return /^https?:\/\//i.test(s) ? s : `${baseUrl}/${s.replace(/^\/+/, "")}`;
    };

    const resMap = {};
    let latSum = 0;
    let latCount = 0;
    let anyAuthErr = false;
    let anyTlsErr = false;
    let firstErr = "";

    const recordRes = (key, res, isOptional = false) => {
      resMap[key] = {
        ok: res.ok,
        status: res.status,
        json: res.json,
        data: res.json,
        text: res.text,
        headers: res.headers,
        latencyMs: res.latencyMs,
        error: this._scrubConnectorError(res.error, conn),
      };
      if (res.latencyMs > 0) {
        latSum += res.latencyMs;
        latCount += 1;
      }
      if (!isOptional && (res.status === 401 || res.status === 403)) anyAuthErr = true;
      if (res.tlsError) anyTlsErr = true;
      if (!res.ok && !isOptional && !firstErr && res.error) firstErr = res.error;
    };

    // Phase 1: Run declared authStep requests sequentially (Pi-hole v6, qBittorrent login, Beszel auth)
    const authSteps = reqList.filter((r) => Boolean(r && r.authStep));
    const dataSteps = reqList.filter((r) => r && !r.authStep);

    // Optional Beszel email/password pre-auth when connector has no authStep declared
    if (type === "beszel" && authSteps.length === 0 && !cfg.apiKey && cfg.username && cfg.password) {
      authSteps.push({
        key: "auth",
        method: "POST",
        url: `${baseUrl}/api/collections/users/auth-with-password`,
        headers: { Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ identity: String(cfg.username), password: String(cfg.password) }),
        authStep: true,
        optional: true,
      });
    }

    for (const step of authSteps) {
      const aRes = await this._atelierHttpRequest(
        Object.assign({}, step, { url: resolveReqUrl(step.url || step.path), timeoutMs: Math.min(6000, timeoutMs) }),
        opts
      );
      if (aRes.json?.session?.sid) session.sid = String(aRes.json.session.sid).trim();
      if (aRes.json?.token) session.token = String(aRes.json.token).trim();
      const setCookie = String(aRes.headers?.["set-cookie"] || "");
      const sidM = setCookie.match(/SID=([^;,\s]+)/i);
      if (sidM && sidM[1]) session.cookie = `SID=${sidM[1]}`;

      // Surface real 401/403 auth failures immediately unless it's a 404 (e.g. Pi-hole v5 falling back)
      if (aRes.status === 401 || aRes.status === 403 || (type === "qbittorrent" && /fails/i.test(aRes.text || ""))) {
        anyAuthErr = true;
        recordRes(step.key, aRes, false);
        if (type === "qbittorrent" && /fails/i.test(aRes.text || "")) {
          return {
            status: "auth",
            latencyMs: aRes.latencyMs || 0,
            fetchedAt: Date.now(),
            lastOkAt: 0,
            error: "qBittorrent login rejected — verify username and password.",
            stats: [],
            alerts: [{ title: `${conn.name || "qBittorrent"} auth failed`, severity: "warn" }],
            rawMeta: null,
          };
        }
      } else {
        recordRes(step.key, aRes, Boolean(step.optional));
      }
    }

    // Phase 2: Execute data requests concurrently with session headers + automatic fallbackUrl support
    const settled = await Promise.all(
      dataSteps.map(async (r) => {
        const hdrs = Object.assign({}, r.headers || {});
        if (session.sid && !hdrs["X-FTL-SID"] && !hdrs["x-ftl-sid"]) hdrs["X-FTL-SID"] = session.sid;
        if (session.cookie && !hdrs["Cookie"] && !hdrs["cookie"]) hdrs["Cookie"] = session.cookie;
        if (session.token && !hdrs["Authorization"] && !hdrs["authorization"]) hdrs["Authorization"] = `Bearer ${session.token}`;

        const reqObj = Object.assign({}, r, { url: resolveReqUrl(r.url || r.path), headers: hdrs, timeoutMs });
        let res = await this._atelierHttpRequest(reqObj, opts);
        if (!res.ok && r.fallbackUrl) {
          const fbRes = await this._atelierHttpRequest(
            Object.assign({}, reqObj, { url: resolveReqUrl(r.fallbackUrl) }),
            opts
          );
          if (fbRes.ok) res = fbRes;
        }
        return [r, res];
      })
    );

    for (const [r, res] of settled) {
      recordRes(r.key, res, Boolean(r.optional));
    }

    const avgLatency = latCount > 0 ? Math.round(latSum / latCount) : 0;
    let parsed = null;
    if (def && typeof def.parseResponses === "function") {
      try {
        parsed = def.parseResponses(conn, resMap, avgLatency);
      } catch (err) {
        parsed = {
          status: "down",
          latencyMs: avgLatency,
          error: this._scrubConnectorError(err?.message || "Could not parse response", conn),
          stats: [],
          alerts: [],
        };
      }
    }

    if (!parsed || typeof parsed !== "object") {
      const ping = Object.values(resMap)[0] || { ok: false, status: 0, error: firstErr };
      let hostLbl = baseUrl;
      try {
        hostLbl = new URL(baseUrl).host;
      } catch (_) {}
      parsed = {
        status: ping.ok ? "ok" : anyAuthErr ? "auth" : "down",
        latencyMs: avgLatency,
        error: ping.ok ? "" : ping.error || firstErr || "Unreachable",
        stats: ping.ok
          ? [
              { label: "Status", value: `${ping.status || 200} OK`, tone: "fast" },
              { label: "Latency", value: `${avgLatency} ms`, tone: avgLatency < 200 ? "fast" : avgLatency <= 800 ? "mid" : "err" },
              { label: "Host", value: hostLbl },
            ]
          : [],
        alerts: ping.ok ? [] : [{ title: `${conn.name || hostLbl} unreachable`, severity: "error" }],
        rawMeta: { status: ping.status, host: hostLbl },
      };
    }

    const rawStatus = String(parsed.status || (anyAuthErr ? "auth" : "down")).toLowerCase();
    const status =
      rawStatus === "ok" || rawStatus === "degraded" || rawStatus === "down" || rawStatus === "auth"
        ? rawStatus
        : anyAuthErr
        ? "auth"
        : "down";
    const finalStatus = status === "down" && anyAuthErr ? "auth" : status;
    const rawErr = parsed.error || (finalStatus === "down" || finalStatus === "auth" ? firstErr : "");
    const cleanErr = anyTlsErr && !/tls|certificate/i.test(rawErr)
      ? "Self-signed TLS certificate rejected — use a reverse-proxy HTTPS URL or local HTTP URL."
      : this._scrubConnectorError(rawErr, conn);
    const nowTs = Date.now();
    const stats = Array.isArray(parsed.stats)
      ? parsed.stats
          .filter((st) => st && typeof st === "object")
          .slice(0, 4)
          .map((st) => ({
            label: String(st.label || "").trim(),
            value: String(st.value ?? "").trim(),
            ...(st.tone ? { tone: String(st.tone) } : {}),
          }))
      : [];
    const alerts = Array.isArray(parsed.alerts)
      ? parsed.alerts
          .filter((a) => a && a.title)
          .map((a) => ({
            title: this._scrubConnectorError(a.title, conn),
            severity: a.severity === "error" || a.severity === "critical" ? "error" : "warn",
          }))
      : [];

    return {
      status: finalStatus,
      latencyMs: Number.isFinite(Number(parsed.latencyMs)) ? Math.round(Number(parsed.latencyMs)) : avgLatency,
      fetchedAt: nowTs,
      lastOkAt: finalStatus === "ok" || finalStatus === "degraded" ? nowTs : 0,
      error: cleanErr,
      stats,
      alerts,
      rawMeta: parsed.rawMeta && typeof parsed.rawMeta === "object" ? parsed.rawMeta : null,
    };
  },

  _ensureHomelabRuntime() {
    if (this._homelabRuntime) return this._homelabRuntime;
    const Cls =
      typeof AtelierHomelabRuntime === "function"
        ? AtelierHomelabRuntime
        : CORE?.AtelierHomelabRuntime || null;
    if (Cls) this._homelabRuntime = new Cls(this);
    return this._homelabRuntime;
  },

  async refreshHomelabConnectors(force = false, opts = {}) {
    const rt = this._ensureHomelabRuntime();
    return rt ? rt.refreshConnectors(force, opts) : { updated: 0, errors: 0, total: 0, tier: 2 };
  },

  async refreshSingleHomelabConnector(connOrId) {
    const rt = this._ensureHomelabRuntime();
    return rt ? rt.refreshSingleConnector(connOrId) : null;
  },

  async executeHomelabAction(connOrId, actionId, params = {}) {
    const rt = this._ensureHomelabRuntime();
    return rt ? rt.executeAction(connOrId, actionId, params) : { ok: false, error: "Homelab runtime unavailable" };
  },

  async controlConnectorDns(connOrId, action = "pause", seconds = 300) {
    const rt = this._ensureHomelabRuntime();
    return rt ? rt.controlConnectorDns(connOrId, action, seconds) : { ok: false, blockingEnabled: null, error: "Homelab runtime unavailable" };
  },

  notifyHomelabSurfaceChange(reason = "") {
    this._ensureHomelabRuntime()?.notifySurfaceChange(reason);
  },

  getHomelabPollTier() {
    const rt = this._ensureHomelabRuntime();
    return rt ? rt.detectActiveTier() : 2;
  },

  _hasActiveHomelabSurface() {
    const leaves = this.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER) || [];
    for (const leaf of leaves) {
      const v = leaf?.view;
      if (!v) continue;
      if (v.activeTab === "ecosystem") return true;
      if (typeof v._getActiveCanvasWidgetTypes === "function") {
        const types = v._getActiveCanvasWidgetTypes();
        if (types && typeof types.has === "function" && types.has("homelab-vitals")) return true;
      }
    }
    return false;
  },

  // ==========================================================================
  // 3. EMAIL TRIAGE STATE SYNC & ACTION DISPATCH
  // ==========================================================================

  _getEmailTriageStatePath() {
    return typeof EMAIL_TRIAGE_STATE_PATH === "string" && EMAIL_TRIAGE_STATE_PATH
      ? EMAIL_TRIAGE_STATE_PATH
      : "3-resources/Integrations/Synced/email-triage-state.json";
  },

  _normalizeEmailTriageState(raw = null) {
    const src = raw && typeof raw === "object" ? raw : {};
    return {
      dismissed: src.dismissed && typeof src.dismissed === "object" && !Array.isArray(src.dismissed) ? Object.assign({}, src.dismissed) : {},
      snoozed: src.snoozed && typeof src.snoozed === "object" && !Array.isArray(src.snoozed) ? Object.assign({}, src.snoozed) : {},
      triaged: src.triaged && typeof src.triaged === "object" && !Array.isArray(src.triaged) ? Object.assign({}, src.triaged) : {},
    };
  },

  _capStateBucket(obj, maxEntries = 500, tsPicker = (v) => Number(v) || 0) {
    const entries = Object.entries(obj || {}).filter(([k]) => Boolean(k));
    if (entries.length <= maxEntries) return Object.fromEntries(entries);
    entries.sort((a, b) => tsPicker(b[1]) - tsPicker(a[1]));
    return Object.fromEntries(entries.slice(0, maxEntries));
  },

  async loadEmailTriageState() {
    const fromSettings = this._normalizeEmailTriageState(this.settings?.emailTriageState);
    let fromFile = this._normalizeEmailTriageState(null);
    const statePath = this._getEmailTriageStatePath();
    try {
      const adapter = this.app?.vault?.adapter;
      if (adapter && (await adapter.exists(statePath))) {
        const txt = await adapter.read(statePath);
        if (txt && txt.trim()) {
          fromFile = this._normalizeEmailTriageState(JSON.parse(txt));
        }
      }
    } catch (_) {}

    // Merge file + settings mirror keeping newest timestamp per email ID
    const merged = {
      dismissed: Object.assign({}, fromFile.dismissed),
      snoozed: Object.assign({}, fromFile.snoozed),
      triaged: Object.assign({}, fromFile.triaged),
    };
    for (const [id, ts] of Object.entries(fromSettings.dismissed)) {
      if ((Number(ts) || 0) >= (Number(merged.dismissed[id]) || 0)) merged.dismissed[id] = Number(ts) || Date.now();
    }
    for (const [id, until] of Object.entries(fromSettings.snoozed)) {
      if ((Number(until) || 0) >= (Number(merged.snoozed[id]) || 0)) merged.snoozed[id] = Number(until) || 0;
    }
    for (const [id, rec] of Object.entries(fromSettings.triaged)) {
      const curTs = Number(merged.triaged[id]?.ts) || 0;
      const nextTs = Number(rec?.ts) || 0;
      if (!merged.triaged[id] || nextTs >= curTs) merged.triaged[id] = rec;
    }

    if (this.settings) this.settings.emailTriageState = merged;
    return merged;
  },

  async saveEmailTriageState(nextState, opts = {}) {
    const norm = this._normalizeEmailTriageState(nextState);
    const clean = {
      dismissed: this._capStateBucket(norm.dismissed, 500, (v) => Number(v) || 0),
      snoozed: this._capStateBucket(norm.snoozed, 500, (v) => Number(v) || 0),
      triaged: this._capStateBucket(norm.triaged, 500, (v) => Number(v?.ts) || 0),
    };
    if (this.settings) this.settings.emailTriageState = clean;

    const statePath = this._getEmailTriageStatePath();
    try {
      const adapter = this.app?.vault?.adapter;
      if (adapter) {
        const dir = statePath.includes("/") ? statePath.slice(0, statePath.lastIndexOf("/")) : "";
        if (dir) await adapter.mkdir(dir).catch(() => {});
        this.recordSelfWrite(statePath);
        await adapter.write(statePath, JSON.stringify(clean, null, 2) + "\n");
      }
    } catch (_) {}

    if (opts.persistSettings !== false) {
      await this.saveSettings();
    }
    return clean;
  },

  async _toggleEmailSnapshotLine(emailId, checked) {
    const cleanId = String(emailId || "").trim();
    if (!cleanId) return false;
    const snapPath = "3-resources/Integrations/Synced/Email-Snapshot.md";
    const file = this.app?.vault?.getAbstractFileByPath?.(snapPath);
    if (!file) return false;
    let changed = false;
    try {
      this.recordSelfWrite(snapPath);
      await this.app.vault.process(file, (content) => {
        const lines = String(content || "").split("\n");
        const nextLines = lines.map((ln) => {
          if (!ln.includes(`%%mail:${cleanId}%%`)) return ln;
          const m = ln.match(/^(\s*[-*]\s*\[)([ xX])(\]\s+.*)$/);
          if (!m) return ln;
          const want = checked ? "x" : " ";
          if (m[2].toLowerCase() === want) return ln;
          changed = true;
          return `${m[1]}${want}${m[3]}`;
        });
        return changed ? nextLines.join("\n") : content;
      });
    } catch (_) {}
    return changed;
  },

  async triageEmailAction(item, action, opts = {}) {
    const act = String(action || "").trim().toLowerCase();
    const statePath = this._getEmailTriageStatePath();
    const todayStr =
      typeof window !== "undefined" && window.moment
        ? window.moment().format("YYYY-MM-DD")
        : new Date().toISOString().slice(0, 10);

    // Undo handler (restores previous triage state + reverts created task/note/snapshot line)
    if (act === "undo") {
      const undo = opts?.undoPayload || (item && item.prevSnapshot ? item : opts) || {};
      const uid = String(undo.id || item?.id || "").trim();
      if (!uid) return { ok: false, error: "Nothing to undo" };

      const state = await this.loadEmailTriageState();
      const prev = undo.prevSnapshot || {};
      if (prev.dismissed !== undefined) state.dismissed[uid] = prev.dismissed;
      else delete state.dismissed[uid];
      if (prev.snoozed !== undefined) state.snoozed[uid] = prev.snoozed;
      else delete state.snoozed[uid];
      if (prev.triaged !== undefined) state.triaged[uid] = prev.triaged;
      else delete state.triaged[uid];

      const touched = [statePath];

      if (undo.taskPath && undo.taskLine) {
        const tf = this.app?.vault?.getAbstractFileByPath?.(undo.taskPath);
        if (tf) {
          try {
            if (undo.createdFile) {
              this.recordSelfWrite(undo.taskPath);
              await this.app.vault.delete(tf);
            } else {
              this.recordSelfWrite(undo.taskPath);
              await this.app.vault.process(tf, (content) => {
                const ls = String(content || "").split("\n");
                let removed = false;
                for (let i = ls.length - 1; i >= 0; i--) {
                  if (ls[i].trim() === String(undo.taskLine).trim()) {
                    ls.splice(i, 1);
                    removed = true;
                    break;
                  }
                }
                return removed ? ls.join("\n") : content;
              });
            }
            touched.push(undo.taskPath);
          } catch (_) {}
        }
      }

      if (undo.createdNotePath) {
        const nf = this.app?.vault?.getAbstractFileByPath?.(undo.createdNotePath);
        if (nf) {
          try {
            this.recordSelfWrite(undo.createdNotePath);
            await this.app.vault.delete(nf);
            touched.push(undo.createdNotePath);
          } catch (_) {}
        }
      }

      if (undo.snapshotToggled) {
        await this._toggleEmailSnapshotLine(uid, false);
        touched.push("3-resources/Integrations/Synced/Email-Snapshot.md");
      }

      await this.saveEmailTriageState(state);
      await this.dispatchMutation({ paths: touched, originView: opts.originView || null });
      return { ok: true, undone: true };
    }

    const id = String(item?.id || "").trim();
    if (!id) return { ok: false, error: "Missing email item id" };

    const state = await this.loadEmailTriageState();
    const prevSnapshot = {
      dismissed: Object.prototype.hasOwnProperty.call(state.dismissed, id) ? state.dismissed[id] : undefined,
      snoozed: Object.prototype.hasOwnProperty.call(state.snoozed, id) ? state.snoozed[id] : undefined,
      triaged: Object.prototype.hasOwnProperty.call(state.triaged, id) ? Object.assign({}, state.triaged[id]) : undefined,
    };

    if (act === "task") {
      const nativeDir =
        String(this.settings?.nativeTasksPath || "0-planning/Tasks")
          .trim()
          .replace(/^\/+|\/+$/g, "") || "0-planning/Tasks";
      const targetPath = `${nativeDir}/Inbox.md`;
      const subj = String(item.subject || "Follow up email").replace(/\s+/g, " ").trim();
      const sender = String(item.senderName || item.sender || "").replace(/\s+/g, " ").trim();
      const taskLine =
        typeof CORE !== "undefined" && typeof CORE.buildEmailTaskLine === "function"
          ? CORE.buildEmailTaskLine(item, todayStr)
          : `- [ ] ${subj}${sender ? ` — ${sender}` : ""} [due:: ${todayStr}] #email`;

      let createdFile = false;
      let tf = this.app?.vault?.getAbstractFileByPath?.(targetPath);
      this.recordSelfWrite(targetPath);
      if (!tf) {
        await this.app.vault.adapter.mkdir(nativeDir).catch(() => {});
        const initialMd = `---\ntype: task-list\ntitle: Inbox\n---\n\n# Inbox\n\n${taskLine}\n`;
        tf = await this.app.vault.create(targetPath, initialMd);
        createdFile = true;
      } else {
        await this.app.vault.process(tf, (content) => {
          const base = String(content || "");
          const sep = base.endsWith("\n") || !base ? "" : "\n";
          return `${base}${sep}${taskLine}\n`;
        });
      }

      delete state.snoozed[id];
      state.triaged[id] = { action: "task", refPath: targetPath, ts: Date.now() };
      const snapshotToggled = await this._toggleEmailSnapshotLine(id, true);
      await this.saveEmailTriageState(state);

      const touched = [targetPath, statePath];
      if (snapshotToggled) touched.push("3-resources/Integrations/Synced/Email-Snapshot.md");
      await this.dispatchMutation({ paths: touched, originView: opts.originView || null });

      return {
        ok: true,
        refPath: targetPath,
        taskLine,
        undoPayload: { id, prevSnapshot, createdFile, taskPath: targetPath, taskLine, snapshotToggled },
      };
    }

    if (act === "note") {
      const saveDir =
        String(this.settings?.emailSaveNoteFolder || "0-planning/Dump")
          .trim()
          .replace(/^\/+|\/+$/g, "") || "0-planning/Dump";
      const rawTitle = String(item.subject || "Email Clip")
        .replace(/[\\/:*?"<>|#^\[\]]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 72) || "Email Clip";
      await this.app.vault.adapter.mkdir(saveDir).catch(() => {});

      let notePath = `${saveDir}/${todayStr} ${rawTitle}.md`;
      let suffix = 2;
      while (
        this.app?.vault?.getAbstractFileByPath?.(notePath) ||
        (await this.app?.vault?.adapter?.exists?.(notePath).catch(() => false))
      ) {
        notePath = `${saveDir}/${todayStr} ${rawTitle} ${suffix++}.md`;
      }

      const md =
        typeof CORE !== "undefined" && typeof CORE.buildEmailNoteMarkdown === "function"
          ? CORE.buildEmailNoteMarkdown(item, todayStr)
          : [
              "---",
              'type: "email-clip"',
              `from: "${String(item.sender || item.senderName || "").replace(/"/g, '\\"')}"`,
              `date: "${String(item.dateIso || todayStr).replace(/"/g, '\\"')}"`,
              `account: "${String(item.account || "").replace(/"/g, '\\"')}"`,
              "tags:",
              "  - email",
              "---",
              "",
              `# ${String(item.subject || "Email Clip")}`,
              "",
              item.snippet ? `${String(item.snippet)}\n` : "",
            ].join("\n");

      this.recordSelfWrite(notePath);
      await this.app.vault.create(notePath, md);

      delete state.snoozed[id];
      state.triaged[id] = { action: "note", refPath: notePath, ts: Date.now() };
      const snapshotToggled = await this._toggleEmailSnapshotLine(id, true);
      await this.saveEmailTriageState(state);

      const touched = [notePath, statePath];
      if (snapshotToggled) touched.push("3-resources/Integrations/Synced/Email-Snapshot.md");
      await this.dispatchMutation({ paths: touched, originView: opts.originView || null });

      return {
        ok: true,
        refPath: notePath,
        undoPayload: { id, prevSnapshot, createdNotePath: notePath, snapshotToggled },
      };
    }

    if (act === "snooze") {
      const nowMs = Date.now();
      const preset = String(opts.preset || "tomorrow").toLowerCase();
      let untilMs = Number(opts.untilMs) || 0;
      if (!untilMs) {
        if (typeof CORE !== "undefined" && typeof CORE.computeEmailSnoozeUntil === "function") {
          untilMs = Number(CORE.computeEmailSnoozeUntil(preset, nowMs)) || 0;
        }
        if (!untilMs) {
          if (preset === "3h") {
            untilMs = nowMs + 3 * 3600 * 1000;
          } else if (preset === "next-week") {
            const d = new Date(nowMs + 7 * 86400000);
            d.setHours(9, 0, 0, 0);
            untilMs = d.getTime();
          } else if (preset === "next-mon") {
            const d = new Date(nowMs);
            const delta = ((8 - d.getDay()) % 7) || 7;
            d.setDate(d.getDate() + delta);
            d.setHours(9, 0, 0, 0);
            untilMs = d.getTime();
          } else {
            const d = new Date(nowMs + 86400000);
            d.setHours(9, 0, 0, 0);
            untilMs = d.getTime();
          }
        }
      }

      delete state.dismissed[id];
      delete state.triaged[id];
      state.snoozed[id] = untilMs;
      await this.saveEmailTriageState(state);
      await this.dispatchMutation({ paths: [statePath], originView: opts.originView || null });
      return {
        ok: true,
        untilMs,
        undoPayload: { id, prevSnapshot },
      };
    }

    if (act === "done" || act === "dismiss") {
      delete state.snoozed[id];
      state.dismissed[id] = Date.now();
      state.triaged[id] = { action: "done", ts: Date.now() };
      const snapshotToggled = await this._toggleEmailSnapshotLine(id, true);
      await this.saveEmailTriageState(state);

      const touched = [statePath];
      if (snapshotToggled) touched.push("3-resources/Integrations/Synced/Email-Snapshot.md");
      await this.dispatchMutation({ paths: touched, originView: opts.originView || null });
      return {
        ok: true,
        undoPayload: { id, prevSnapshot, snapshotToggled },
      };
    }

    return { ok: false, error: `Unknown triage action: ${act}` };
  },

  async createLocalEmailInboxNote(opts = {}) {
    const inboxPath =
      String(this.settings?.emailInboxPath || "0-planning/Email-Triage.md")
        .trim()
        .replace(/^\/+|\/+$/g, "") || "0-planning/Email-Triage.md";
    const dir = inboxPath.includes("/") ? inboxPath.slice(0, inboxPath.lastIndexOf("/")) : "";
    let file = this.app?.vault?.getAbstractFileByPath?.(inboxPath);
    let created = false;
    if (!file) {
      if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
      const todayStr =
        typeof window !== "undefined" && window.moment
          ? window.moment().format("YYYY-MM-DD")
          : new Date().toISOString().slice(0, 10);
      const template =
        typeof CORE !== "undefined" && typeof CORE.buildLocalEmailInboxTemplate === "function"
          ? CORE.buildLocalEmailInboxTemplate(todayStr)
          : [
              "---",
              'type: "email-inbox"',
              `created: "${todayStr}"`,
              "tags:",
              "  - email",
              "---",
              "",
              "# Email Triage",
              "",
              "<!-- Append forwarded or captured emails as Markdown items: -->",
              "<!-- - [ ] Subject line — _Sender Name <sender@example.com>_ #email -->",
              "",
            ].join("\n");
      this.recordSelfWrite(inboxPath);
      file = await this.app.vault.create(inboxPath, template);
      created = true;
    }
    await this.dispatchMutation({ paths: [inboxPath] });
    if (opts.open !== false && file) {
      await this.app.workspace.getLeaf("tab").openFile(file);
    }
    return { ok: true, path: inboxPath, file, created };
  },

  // ==========================================================================
  // 4. EXTERNAL BOOK METADATA APIS, KAVITA SYNC, EPUB & LIBRARY OVERRIDES
  // ==========================================================================

  async searchBooksOnline(rawQuery = "", opts = {}) {
    const parsedQ =
      typeof CORE.normalizeBookSearchQuery === "function"
        ? CORE.normalizeBookSearchQuery(rawQuery)
        : { raw: String(rawQuery || "").trim(), clean: String(rawQuery || "").trim(), isbn: "" };
    const clean = parsedQ.clean;
    const isbn = parsedQ.isbn;
    if (!clean) {
      return { results: [], sources: [], errors: {}, anyReachable: true };
    }

    const isOffline =
      (typeof window !== "undefined" && window.__harness?.offline) ||
      (typeof navigator !== "undefined" && navigator.onLine === false);
    if (isOffline) {
      return { results: [], sources: [], errors: { offline: "Offline" }, anyReachable: false };
    }

    const isHarness = typeof window !== "undefined" && Boolean(window.__harness);
    const gbApiKey =
      String(this.settings?.googleBooksApiKey || "").trim() ||
      String((await this._ensureHomelabRuntime()?.getSecretValue?.("atelier.googleBooksApiKey")) || "").trim();
    const olHeaders = { "User-Agent": "AtelierOS/1.0 (Obsidian Plugin; +https://openlibrary.org)" };
    const olFields =
      "key,title,subtitle,author_name,first_publish_year,isbn,cover_i,first_sentence,subject,number_of_pages_median,publisher";

    const state = {
      olJson: null,
      olIsbnJson: null,
      gbJson: null,
      itunesJson: null,
      crossrefJson: null,
      wikiJson: null,
    };
    const errors = {};
    let anyReachable = false;

    const buildResults = () =>
      typeof CORE.parseBookApiSearchResults === "function"
        ? CORE.parseBookApiSearchResults(state.olJson, state.gbJson, {
            itunesJson: state.itunesJson,
            olIsbnJson: state.olIsbnJson,
            crossrefJson: state.crossrefJson,
            wikiJson: state.wikiJson,
          })
        : [];

    const pending = new Set();
    const emitPartial = () => {
      if (typeof opts.onPartial !== "function") return;
      const cur = buildResults();
      if (cur.length > 0 && pending.size > 0) {
        try {
          opts.onPartial(cur, Array.from(pending));
        } catch (_) {}
      }
    };

    const runProvider = (id, url, fetchOpts, onSuccess) => {
      pending.add(id);
      return this.fetchJsonCrossPlatform(url, fetchOpts)
        .then((json) => {
          anyReachable = true;
          onSuccess(json);
          pending.delete(id);
          emitPartial();
        })
        .catch((err) => {
          errors[id] = String(err?.message || err || "Failed");
          pending.delete(id);
        });
    };

    const tasks = [];

    // 1. Open Library Search (with fields= for 10x faster responses + descriptive User-Agent)
    const olUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(clean)}&limit=10&fields=${olFields}`;
    tasks.push(runProvider("openlibrary", olUrl, { timeoutMs: 11000, headers: olHeaders }, (j) => { state.olJson = j; }));

    // 2. Direct Open Library ISBN lookup when query is an ISBN-10 / ISBN-13
    if (isbn) {
      const olIsbnUrl = `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(isbn)}&format=json&jscmd=data`;
      tasks.push(runProvider("openlibrary-isbn", olIsbnUrl, { timeoutMs: 9000, headers: olHeaders }, (j) => { state.olIsbnJson = j; }));
    } else {
      // 3. Apple Books / iTunes Search API (free, zero API key, fast Apple CDN, covers + full synopses)
      const itunesUrl = `https://itunes.apple.com/search?term=${encodeURIComponent(clean)}&media=ebook&limit=10`;
      tasks.push(runProvider("applebooks", itunesUrl, { timeoutMs: 9000 }, (j) => { state.itunesJson = j; }));
    }

    // 4. Google Books Volumes API (when user configured a free Google Books API key, or inside mocked E2E harness)
    const runGbPrimary = Boolean(gbApiKey) || isHarness;
    if (runGbPrimary) {
      const gbQuery = isbn ? `isbn:${isbn}` : clean;
      const gbUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gbQuery)}&maxResults=8${
        gbApiKey ? `&key=${encodeURIComponent(gbApiKey)}` : ""
      }`;
      tasks.push(runProvider("googlebooks", gbUrl, { timeoutMs: 8000 }, (j) => { state.gbJson = j; }));
    }

    await Promise.allSettled(tasks);
    let results = buildResults();

    // 5. Fallback cascade ONLY when all primary free APIs returned 0 results
    if (results.length === 0) {
      const fallbacks = [];
      if (errors.openlibrary) {
        const plainOlUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(clean)}&limit=8`;
        fallbacks.push(
          runProvider("openlibrary-fallback", plainOlUrl, { timeoutMs: 12000, headers: olHeaders }, (j) => {
            state.olJson = j;
          })
        );
      }
      if (isbn) {
        const crUrl = `https://api.crossref.org/works?filter=isbn:${encodeURIComponent(isbn)}&rows=5`;
        fallbacks.push(runProvider("crossref", crUrl, { timeoutMs: 9000 }, (j) => { state.crossrefJson = j; }));
      }
      if (!runGbPrimary) {
        const gbQuery = isbn ? `isbn:${isbn}` : clean;
        const gbUrl = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gbQuery)}&maxResults=8`;
        fallbacks.push(runProvider("googlebooks", gbUrl, { timeoutMs: 6500 }, (j) => { state.gbJson = j; }));
      }
      if (!isbn) {
        const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(
          `${clean} book`
        )}&gsrlimit=6&prop=pageimages|extracts&exintro=1&explaintext=1&exsentences=3&piprop=thumbnail&pithumbsize=400&format=json&origin=*`;
        fallbacks.push(
          runProvider("wikipedia", wikiUrl, { timeoutMs: 7500, headers: olHeaders }, (j) => {
            state.wikiJson = j;
          })
        );
      }
      if (fallbacks.length > 0) {
        await Promise.allSettled(fallbacks);
        results = buildResults();
      }
    }

    const sources = Array.from(new Set(results.map((r) => r.source).filter(Boolean)));
    return { results, sources, errors, anyReachable };
  },

  async fetchBookMetadataFromApis(query = {}) {
    if (this.settings?.libraryOnlineMetadata === false) {
      return { metadata: null, sources: [], error: "Online metadata enrichment is off in Settings → Library." };
    }
    const isOffline =
      (typeof window !== "undefined" && window.__harness?.offline) ||
      (typeof navigator !== "undefined" && navigator.onLine === false);
    if (isOffline) {
      return { metadata: null, sources: [], error: "Offline — book metadata APIs unavailable." };
    }

    const qTitle = String(query?.title || "").trim();
    const qAuthor = String(query?.author || "").trim();
    const qIsbn = String(query?.isbn || "").replace(/[^0-9xX]/g, "").toUpperCase();
    const qWorkKey = String(query?.workKey || "").trim();
    if (!qTitle && !qIsbn) {
      return { metadata: null, sources: [], error: "Enter a book title or ISBN before fetching." };
    }

    const timeoutMs = Math.max(2000, Math.min(15000, Number(query?.timeoutMs) || 9500));
    const isHarness = typeof window !== "undefined" && Boolean(window.__harness);
    const gbApiKey =
      String(this.settings?.googleBooksApiKey || "").trim() ||
      String((await this._ensureHomelabRuntime()?.getSecretValue?.("atelier.googleBooksApiKey")) || "").trim();
    const olHeaders = { "User-Agent": "AtelierOS/1.0 (Obsidian Plugin; +https://openlibrary.org)" };
    const olFields =
      "key,title,subtitle,author_name,first_publish_year,isbn,cover_i,first_sentence,subject,number_of_pages_median,publisher";
    const candidates = [];

    // 1. Query Open Library + Apple Books (free, no key) + optional Google Books in parallel
    const olParams = new URLSearchParams({ limit: "4", fields: olFields });
    if (qTitle) olParams.set("title", qTitle);
    else if (qIsbn) olParams.set("isbn", qIsbn);
    if (qAuthor) olParams.set("author", qAuthor);
    const olUrl = `https://openlibrary.org/search.json?${olParams.toString()}`;

    const appleTerm = [qTitle, qAuthor].filter(Boolean).join(" ").trim();
    const itunesUrl = appleTerm
      ? `https://itunes.apple.com/search?term=${encodeURIComponent(appleTerm)}&media=ebook&limit=5`
      : "";

    const gbQuery =
      qIsbn.length === 13 || qIsbn.length === 10
        ? `isbn:${qIsbn}`
        : qAuthor
        ? `intitle:${qTitle} inauthor:${qAuthor}`
        : qTitle;
    const useGb = Boolean(gbApiKey) || isHarness;
    const gbUrl = useGb
      ? `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(gbQuery)}&maxResults=5${
          gbApiKey ? `&key=${encodeURIComponent(gbApiKey)}` : ""
        }`
      : "";

    const olIsbnUrl =
      qIsbn.length === 13 || qIsbn.length === 10
        ? `https://openlibrary.org/api/books?bibkeys=ISBN:${encodeURIComponent(qIsbn)}&format=json&jscmd=data`
        : "";

    const [gbRes, olRes, itunesRes, olIsbnRes] = await Promise.allSettled([
      gbUrl ? this.fetchJsonCrossPlatform(gbUrl, { timeoutMs }) : Promise.resolve(null),
      this.fetchJsonCrossPlatform(olUrl, { timeoutMs, headers: olHeaders }),
      itunesUrl ? this.fetchJsonCrossPlatform(itunesUrl, { timeoutMs }) : Promise.resolve(null),
      olIsbnUrl ? this.fetchJsonCrossPlatform(olIsbnUrl, { timeoutMs, headers: olHeaders }) : Promise.resolve(null),
    ]);

    let olWorkKey = /^\/works\//i.test(qWorkKey) ? qWorkKey : "";
    let anySourceFulfilled = false;

    if (gbRes.status === "fulfilled" && gbRes.value) {
      anySourceFulfilled = true;
      const gbParsedList =
        typeof CORE.parseBookApiSearchResults === "function"
          ? CORE.parseBookApiSearchResults(null, gbRes.value)
          : [];
      if (gbParsedList.length > 0) {
        const normQ = qTitle.toLowerCase();
        const bestGb =
          gbParsedList.find((x) => x.description && String(x.title || "").toLowerCase() === normQ) ||
          gbParsedList.find((x) => x.description) ||
          gbParsedList[0];
        if (bestGb) candidates.push(Object.assign({ source: "googlebooks" }, bestGb));
      }
    }

    if (olIsbnRes.status === "fulfilled" && olIsbnRes.value) {
      anySourceFulfilled = true;
      const isbnParsed =
        typeof CORE.parseOpenLibraryIsbnBooksResult === "function"
          ? CORE.parseOpenLibraryIsbnBooksResult(olIsbnRes.value)
          : [];
      if (isbnParsed[0]) {
        candidates.push(isbnParsed[0]);
        if (!olWorkKey && isbnParsed[0].workKey && /^\/works\//i.test(isbnParsed[0].workKey)) {
          olWorkKey = isbnParsed[0].workKey;
        }
      }
    }

    let olMatched = false;
    if (olRes.status === "fulfilled" && olRes.value) {
      anySourceFulfilled = true;
      const olParsed =
        typeof CORE.parseOpenLibrarySearchResult === "function"
          ? CORE.parseOpenLibrarySearchResult(olRes.value, qTitle)
          : null;
      if (olParsed) {
        olMatched = true;
        candidates.push(olParsed);
        if (!olWorkKey && olParsed.workKey && /^\/works\//i.test(olParsed.workKey)) {
          olWorkKey = olParsed.workKey;
        }
      }
    }

    // If strict Open Library title+author returned 0 docs, try broad q= fallback
    if (!olMatched && qTitle && qAuthor) {
      try {
        const broadOlUrl = `https://openlibrary.org/search.json?q=${encodeURIComponent(
          `${qTitle} ${qAuthor}`
        )}&limit=4&fields=${olFields}`;
        const broadJson = await this.fetchJsonCrossPlatform(broadOlUrl, {
          timeoutMs: Math.min(timeoutMs, 6500),
          headers: olHeaders,
        });
        anySourceFulfilled = true;
        const broadParsed =
          typeof CORE.parseOpenLibrarySearchResult === "function"
            ? CORE.parseOpenLibrarySearchResult(broadJson, qTitle)
            : null;
        if (broadParsed) {
          candidates.push(broadParsed);
          if (!olWorkKey && broadParsed.workKey && /^\/works\//i.test(broadParsed.workKey)) {
            olWorkKey = broadParsed.workKey;
          }
        }
      } catch (_) {}
    }

    if (itunesRes.status === "fulfilled" && itunesRes.value) {
      anySourceFulfilled = true;
      const appleList =
        typeof CORE.parseItunesBookSearchResults === "function"
          ? CORE.parseItunesBookSearchResults(itunesRes.value)
          : [];
      if (appleList.length > 0) {
        const normQ = qTitle.toLowerCase();
        const bestApple =
          appleList.find((x) => x.description && String(x.title || "").toLowerCase() === normQ) ||
          appleList.find((x) => x.description && String(x.title || "").toLowerCase().includes(normQ)) ||
          appleList.find((x) => x.description) ||
          appleList[0];
        if (bestApple) candidates.push(Object.assign({ source: "applebooks" }, bestApple));
      }
    }

    let mergedSoFar =
      typeof CORE.mergeBookMetadataCandidates === "function"
        ? CORE.mergeBookMetadataCandidates(candidates, qTitle, qAuthor)
        : candidates[0] || null;

    // 2. If description is still missing or short (<60 chars) and we have an Open Library workKey, fetch /works/{key}.json!
    const needWorkDesc = !mergedSoFar?.description || mergedSoFar.description.length < 60;
    if (needWorkDesc && olWorkKey) {
      try {
        const cleanKey = olWorkKey.startsWith("/") ? olWorkKey : `/${olWorkKey}`;
        const workUrl = `https://openlibrary.org${cleanKey.replace(/\.json$/i, "")}.json`;
        const workJson = await this.fetchJsonCrossPlatform(workUrl, {
          timeoutMs: Math.min(timeoutMs, 6500),
          headers: olHeaders,
        });
        const workDesc =
          typeof CORE.extractOpenLibraryWorkDescription === "function"
            ? CORE.extractOpenLibraryWorkDescription(workJson)
            : "";
        if (workDesc) {
          candidates.push({ source: "openlibrary-work", description: workDesc, workKey: cleanKey });
          mergedSoFar = CORE.mergeBookMetadataCandidates(candidates, qTitle, qAuthor);
        }
      } catch (_) {}
    }

    // 3. If description is STILL empty, try Wikipedia REST Summary!
    if ((!mergedSoFar || !mergedSoFar.description) && qTitle && query?.skipWikipedia !== true) {
      const cleanWikiTitle = qTitle.replace(/\s*\([^)]*\)\s*/g, " ").replace(/\s+/g, " ").trim();
      const wikiSlugs = [cleanWikiTitle, `${cleanWikiTitle} (book)`].filter(Boolean);
      for (const wTitle of wikiSlugs) {
        try {
          const wUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(wTitle.replace(/\s+/g, "_"))}`;
          const wikiJson = await this.fetchJsonCrossPlatform(wUrl, {
            timeoutMs: Math.min(timeoutMs, 5500),
            headers: olHeaders,
          });
          const wikiDesc =
            typeof CORE.extractWikipediaSummary === "function" ? CORE.extractWikipediaSummary(wikiJson) : "";
          if (wikiDesc) {
            candidates.push({
              source: "wikipedia",
              title: qTitle,
              author: qAuthor,
              description: wikiDesc,
              coverUrl: wikiJson?.thumbnail?.source || "",
            });
            mergedSoFar = CORE.mergeBookMetadataCandidates(candidates, qTitle, qAuthor);
            break;
          }
        } catch (_) {}
      }
    }

    if (!mergedSoFar) {
      return {
        metadata: null,
        sources: [],
        error: !anySourceFulfilled
          ? "Could not reach book metadata APIs (offline or blocked)."
          : `No metadata match found for "${qTitle || qIsbn}".`,
      };
    }

    return {
      metadata: mergedSoFar,
      sources: Array.isArray(mergedSoFar.sources) ? mergedSoFar.sources : [],
      error: "",
    };
  },

  async openEpubBook(book) {
    if (!book) return;
    const slug = book.slug || book.id || "";
    let epubPath = book.local_epub_path || book.epub_path || "";

    // If book is PDF, open natively in Obsidian PDF viewer (with vault-index retry after remote fetch) or Kavita fallback
    if (String(book.format || "").toUpperCase() === "PDF" && !epubPath.endsWith(".epub")) {
      const openLocalPdf = async (pdfRelPath) => {
        for (let attempt = 0; attempt < 8; attempt++) {
          const f = this.app.vault.getAbstractFileByPath(pdfRelPath);
          if (f) {
            await this.app.workspace.getLeaf("tab").openFile(f);
            return true;
          }
          if (!(await this.app.vault.adapter.exists(pdfRelPath))) return false;
          await new Promise((r) => setTimeout(r, 150));
        }
        if (await this.app.vault.adapter.exists(pdfRelPath)) {
          try {
            await this.app.workspace.openLinkText(pdfRelPath, "", true);
            return true;
          } catch (_) {}
        }
        return false;
      };
      const vp = CORE.getVaultPaths(this.app, this.settings);
      const pdfCandidates = Array.from(
        new Set(
          [
            book.local_epub_path,
            book.epub_path,
            slug ? `${vp.booksDir}/epubs/${slug}.pdf` : "",
            slug ? `${vp.booksDir}/Epubs/${slug}.pdf` : "",
            slug ? `3-resources/Books/Epubs/${slug}.pdf` : "",
            slug ? `3-resources/Books/epubs/${slug}.pdf` : "",
          ].filter((p) => p && /\.pdf$/i.test(String(p)))
        )
      );
      for (const localPdf of pdfCandidates) {
        if (await openLocalPdf(localPdf)) return;
      }
      if (!IS_PUBLIC_RELEASE && book.remote_path && this.app.vault.adapter.basePath) {
        try {
          new Notice(`Pulling PDF: ${book.title}...`);
          const pulled = await this.fetchRemoteBookSlug(slug);
          if (await openLocalPdf(pulled)) return;
        } catch (_) {}
      }
      if (book.url) {
        const leaf = this.app.workspace.getLeaf("tab");
        await leaf.setViewState({ type: "webviewer", state: { url: book.url }, active: true }).catch(() => window.open(book.url, "_blank"));
      }
      return;
    }

    // Check if EPUB already exists locally; if not, auto-pull on-demand from homelab (dev mode only)
    if (!epubPath || !(await this.app.vault.adapter.exists(epubPath))) {
      if (IS_PUBLIC_RELEASE || !slug || !this.app.vault.adapter.basePath) {
        new Notice("Book not cached on this device yet. Add local EPUBs via Books → + Add Book or sync 3-resources/Books/epubs/.");
        return;
      }
      try {
        new Notice(`Downloading "${book.title.slice(0, 36)}" from homelab...`);
        epubPath = await this.fetchRemoteBookSlug(slug);
      } catch (err) {
        new Notice(`Download failed: ${err.message}`);
        return;
      }
    }

    const existingReader = (this.app.workspace.getLeavesOfType(VIEW_TYPE_READER) || []).find((candidate) => {
      const view = candidate?.view;
      if (!view || !view.epub) return false;
      if (slug && view.bookSlug === slug) return true;
      const loaded = view._loadedPath || view.epubPath || "";
      return Boolean(epubPath && loaded && loaded === epubPath);
    });
    if (existingReader) {
      const view = existingReader.view;
      this.app.workspace.revealLeaf?.(existingReader);
      this.app.workspace.setActiveLeaf(existingReader, { focus: true });
      if (book.resumeListen && typeof view.resumeListening === "function") {
        await view.resumeListening();
      }
      this.syncReaderAudioPill?.();
      return;
    }

    const leaf = this.app.workspace.getLeaf("tab");
    await leaf.setViewState({
      type: VIEW_TYPE_READER,
      active: true,
      state: {
        file: epubPath,
        epubPath,
        slug,
        bookMeta: book,
        resumeListen: Boolean(book.resumeListen),
        ...(Number.isInteger(book.chapterIndex) ? { chapterIndex: book.chapterIndex } : {}),
      },
    });
    this.app.workspace.setActiveLeaf(leaf, { focus: true });
  },

  async fetchRemoteBookSlug(slug) {
    if (IS_PUBLIC_RELEASE) {
      throw new Error("Remote book fetch is disabled in public release builds.");
    }
    

    throw new Error("Remote book fetch is disabled in public release builds.");
  },

  async importKavitaBooks() {
    if (IS_PUBLIC_RELEASE) {
      new Notice("Remote book import is available in local dev mode only. Drag EPUB/PDF files into Books → + Add Book.");
      return false;
    }
    

    return false;
  },

  async loadBookOverrides() {
    try {
      if (await this.app.vault.adapter.exists(BOOKS_OVERRIDES_PATH)) {
        const parsed = JSON.parse(await this.app.vault.adapter.read(BOOKS_OVERRIDES_PATH));
        if (parsed && typeof parsed === "object") {
          return {
            books: parsed.books && typeof parsed.books === "object" ? parsed.books : {},
            categories: Array.isArray(parsed.categories) ? parsed.categories : [],
            categoryRenames: parsed.categoryRenames && typeof parsed.categoryRenames === "object" ? parsed.categoryRenames : {},
          };
        }
      }
    } catch (_) {}
    return { books: {}, categories: [], categoryRenames: {} };
  },

  async saveBookOverrides(ov) {
    this.recordSelfWrite(BOOKS_OVERRIDES_PATH);
    await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
    await this.app.vault.adapter.write(BOOKS_OVERRIDES_PATH, JSON.stringify(ov, null, 2));
  },

  async updateCatalogInPlace(mutator) {
    try {
      if (!(await this.app.vault.adapter.exists(BOOKS_CATALOG_PATH))) return;
      const cat = JSON.parse(await this.app.vault.adapter.read(BOOKS_CATALOG_PATH));
      if (!cat || !Array.isArray(cat.books)) return;
      mutator(cat);
      const counts = {};
      for (const b of cat.books) {
        const c = b.category || "Craft & Reference";
        counts[c] = (counts[c] || 0) + 1;
      }
      cat.categories = Object.entries(counts)
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([name, count]) => ({ name, count }));
      this.recordSelfWrite(BOOKS_CATALOG_PATH);
      await this.app.vault.adapter.write(BOOKS_CATALOG_PATH, JSON.stringify(cat, null, 2));
    } catch (_) {}
  },

  async updateBookMetadata(slug, updates) {
    if (!slug) return;
    let linkedNotePath = "";
    await Promise.all([
      (async () => {
        const ov = await this.loadBookOverrides();
        ov.books[slug] = Object.assign({}, ov.books[slug] || {}, updates);
        if (updates.category && !ov.categories.includes(updates.category)) {
          ov.categories.push(updates.category);
        }
        await this.saveBookOverrides(ov);
      })(),
      this.updateCatalogInPlace((cat) => {
        const b = cat.books.find((x) => x.slug === slug || x.id === slug);
        if (!b) return;
        if (updates.title) b.title = updates.title;
        if (updates.author !== undefined) b.author = updates.author;
        if (updates.category) b.category = updates.category;
        if (updates.cover_path !== undefined) b.cover_path = updates.cover_path;
        if (updates.description !== undefined) b.description = updates.description;
        if (updates.publisher !== undefined) b.publisher = updates.publisher;
        if (updates.isbn !== undefined) b.isbn = updates.isbn;
        if (updates.vault_note_path) b.vault_note_path = updates.vault_note_path;
        linkedNotePath = b.vault_note_path || "";
      }),
    ]);

    if (linkedNotePath) {
      this.queueFrontmatterSync(linkedNotePath, (fm) => {
        if (updates.title) fm.title = updates.title;
        if (updates.author !== undefined) fm.author = updates.author ? [updates.author] : [];
        if (updates.category) fm.category = [updates.category];
        if (updates.cover_path !== undefined) fm.cover = updates.cover_path || "";
        fm.book_slug = slug;
      });
    }
  },

  async addCustomShelfCategory(name) {
    const clean = String(name || "").trim();
    if (!clean) return;
    const ov = await this.loadBookOverrides();
    if (!ov.categories.includes(clean)) ov.categories.push(clean);
    await this.saveBookOverrides(ov);
  },

  async renameShelfCategory(oldName, newName) {
    const from = String(oldName || "").trim();
    const to = String(newName || "").trim();
    if (!from || !to || from === to) return;
    const touchedNotes = [];
    await Promise.all([
      (async () => {
        const ov = await this.loadBookOverrides();
        ov.categoryRenames[from] = to;
        // Update any chained renames pointing to oldName
        for (const [k, v] of Object.entries(ov.categoryRenames)) {
          if (v === from) ov.categoryRenames[k] = to;
        }
        ov.categories = Array.from(new Set(ov.categories.map((c) => (c === from ? to : c)).concat([to])));
        for (const bOv of Object.values(ov.books)) {
          if (bOv && bOv.category === from) bOv.category = to;
        }
        await this.saveBookOverrides(ov);
      })(),
      this.updateCatalogInPlace((cat) => {
        for (const b of cat.books) {
          if ((b.category || "Craft & Reference") === from) {
            b.category = to;
            if (b.vault_note_path) touchedNotes.push(b.vault_note_path);
          }
        }
      }),
    ]);
    for (const np of touchedNotes.slice(0, 40)) {
      this.queueFrontmatterSync(np, (fm) => {
        fm.category = [to];
      });
    }
  },

  async deleteShelfCategory(name, targetCategory = "Craft & Reference") {
    const rm = String(name || "").trim();
    const dest = String(targetCategory || "Craft & Reference").trim();
    if (!rm || rm === dest) return;
    const touchedNotes = [];
    await Promise.all([
      (async () => {
        const ov = await this.loadBookOverrides();
        ov.categories = ov.categories.filter((c) => c !== rm);
        ov.categoryRenames[rm] = dest;
        for (const bOv of Object.values(ov.books)) {
          if (bOv && bOv.category === rm) bOv.category = dest;
        }
        await this.saveBookOverrides(ov);
      })(),
      this.updateCatalogInPlace((cat) => {
        for (const b of cat.books) {
          if ((b.category || "Craft & Reference") === rm) {
            b.category = dest;
            if (b.vault_note_path) touchedNotes.push(b.vault_note_path);
          }
        }
      }),
    ]);
    for (const np of touchedNotes.slice(0, 40)) {
      this.queueFrontmatterSync(np, (fm) => {
        fm.category = [dest];
      });
    }
  },

  async fetchBookCover(slug, { title = "", author = "", coverUrl = "" } = {}) {
    if (IS_PUBLIC_RELEASE) return "";
    

    return "";
  },

  async ensureSmartBookNote(bookMeta) {
    if (!bookMeta) return null;
    const files = this.app.vault.getMarkdownFiles().map((f) => f.path);
    const vp = CORE.detectVaultPaths(files, this.settings.vaultPaths);
    const title = String(bookMeta.title || "Untitled").replace(/[\\/:*?"<>|]+/g, "").trim();
    const author = String(bookMeta.author || "").replace(/[\\/:*?"<>|]+/g, "").trim();
    let notePath = bookMeta.vault_note_path || "";
    if (!notePath) {
      const fname = author ? `${title} - ${author}.md` : `${title}.md`;
      notePath = `${vp.booksDir}/${fname}`;
    }
    const noteDir = notePath.includes("/") ? notePath.slice(0, notePath.lastIndexOf("/")) : vp.booksDir;
    let file = this.app.vault.getAbstractFileByPath(notePath);
    if (!file) {
      this.recordSelfWrite(notePath);
      if (noteDir) await this.app.vault.adapter.mkdir(noteDir).catch(() => {});
      const starter = EPUB_CORE.buildSmartBookNoteTemplate(bookMeta);
      file = await this.app.vault.create(notePath, starter);
    } else if (this.app.fileManager?.processFrontMatter) {
      // Smart-link existing note to EPUB path, slug, category & cover cleanly
      this.recordSelfWrite(notePath);
      await this.app.fileManager.processFrontMatter(file, (fm) => {
        if (bookMeta.slug && !fm.book_slug) fm.book_slug = bookMeta.slug;
        if ((bookMeta.local_epub_path || bookMeta.epub_path) && !fm.epub_path) {
          fm.epub_path = bookMeta.local_epub_path || bookMeta.epub_path;
        }
        if (bookMeta.cover_path && (!fm.cover || /^http:\/\//i.test(String(fm.cover)))) {
          fm.cover = bookMeta.cover_path;
        }
        if (bookMeta.category && bookMeta.category !== "Craft & Reference" && !fm.category) fm.category = [bookMeta.category];
      }).catch(() => {});
    }
    if (bookMeta.slug && bookMeta.vault_note_path !== file.path) {
      bookMeta.vault_note_path = file.path;
      await this.updateBookMetadata(bookMeta.slug, { vault_note_path: file.path });
    }
    return file;
  },

  async installStarterEpub(originView = null) {
    try {
      const files = this.app.vault.getMarkdownFiles().map((f) => f.path);
      const vp = CORE.detectVaultPaths(files, this.settings.vaultPaths);
      const epubDir = `${vp.booksDir}/epubs`;
      const epubPath = `${epubDir}/meditations-starter.epub`;
      await this.app.vault.adapter.mkdir(epubDir).catch(() => {});
      await this.app.vault.adapter.mkdir("3-resources/Integrations/Synced").catch(() => {});
      const bytes = EPUB_CORE.buildMinimalEpubBytes({
        title: "Meditations — Starter Selections",
        author: "Marcus Aurelius",
      });
      await this.app.vault.adapter.writeBinary(epubPath, bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
      const starterBook = {
        slug: "meditations-starter",
        id: "meditations-starter",
        title: "Meditations — Starter Selections",
        author: "Marcus Aurelius",
        category: "Philosophy & Consciousness",
        format: "EPUB",
        local_epub_path: epubPath,
        downloaded: true,
        status: "reading",
        on_deck: true,
        progress: 1,
        last_opened: new Date().toISOString(),
        description: "Public-domain starter edition included with The Atelier so you can test highlights, 2-column spreads, and Listen mode immediately.",
      };
      let cat = { url: "", home_url: "", mode: "local", categories: [], books: [] };
      if (await this.app.vault.adapter.exists(BOOKS_CATALOG_PATH)) {
        try {
          const parsed = JSON.parse(await this.app.vault.adapter.read(BOOKS_CATALOG_PATH));
          if (parsed && Array.isArray(parsed.books)) cat = parsed;
        } catch (_) {}
      }
      if (!cat.books.some((b) => b.slug === starterBook.slug)) {
        cat.books.unshift(starterBook);
        this.recordSelfWrite(BOOKS_CATALOG_PATH);
        await this.app.vault.adapter.write(BOOKS_CATALOG_PATH, JSON.stringify(cat, null, 2));
      }
      await this.dispatchMutation({ paths: [BOOKS_CATALOG_PATH], originView, force: true });
      await this.openEpubBook(starterBook);
      new Notice("Opened free starter EPUB: Meditations (Public Domain)");
      return starterBook;
    } catch (e) {
      new Notice(`Could not create starter EPUB: ${e?.message || e}`);
      return null;
    }
  },
});
