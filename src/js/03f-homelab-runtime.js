/* ==========================================================================
   THE ATELIER — Modular Homelab Runtime, 3-Tier Lazy Poller & Keychain Store
   File: 03f-homelab-runtime.js (auto-globbed after 03e, before 04-* & 15-plugin)
   - Unified CORS-free 19-connector action dispatcher (1-tap & 2-tap confirm)
   - Strict 3-Tier Hierarchical Lazy Poller (Tier 0 Homelab / Tier 1 Pinned
     Home card / Tier 2 IDLE = 0 active timers & 0 HTTP requests!)
   - Non-synced localStorage telemetry cache (zero data.json Syncthing churn)
   - ATELIER_PLATFORM Keychain / secretStorage migration (0 secrets in data.json)
   ========================================================================== */

(function registerAtelierHomelabRuntime() {
  const CACHE_STORAGE_KEY = "atelier-hl-cache-v1";
  const SECRET_FALLBACK_PREFIX = "atelier-hl-sec-v1:";
  const SECRET_KEYS =
    typeof CORE !== "undefined" && Array.isArray(CORE.HOMELAB_SECRET_KEYS)
      ? CORE.HOMELAB_SECRET_KEYS
      : ["apiKey", "password", "token", "headerValue"];

  function readLocalJson(key) {
    try {
      if (typeof localStorage === "undefined") return null;
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch (_) {
      return null;
    }
  }

  function writeLocalJson(key, obj) {
    try {
      if (typeof localStorage === "undefined") return false;
      localStorage.setItem(key, JSON.stringify(obj));
      return true;
    } catch (_) {
      return false;
    }
  }

  class AtelierHomelabRuntime {
    constructor(plugin) {
      this.plugin = plugin;
      this._secretMem = new Map();
      this._pollTimer = null;
      this._activeTier = 2; // Tier 2 = IDLE (0 timers, 0 HTTP)
      this._pollAbortCtrl = null;
      this._refreshPromise = null;
      this._visibilityHandler = null;
      this._mounted = false;
    }

    mount() {
      if (this._mounted) return;
      this._mounted = true;
      this.hydrateCacheFromStorage();
      if (typeof document !== "undefined" && !this._visibilityHandler) {
        this._visibilityHandler = () => {
          if (!this._mounted || this.plugin?._unloaded) return;
          this.syncPollLifecycle({ triggerPoll: !document.hidden });
        };
        document.addEventListener("visibilitychange", this._visibilityHandler);
      }
    }

    destroy() {
      this._mounted = false;
      this._disarmTimer();
      this._abortInFlight();
      if (this._visibilityHandler && typeof document !== "undefined") {
        document.removeEventListener("visibilitychange", this._visibilityHandler);
        this._visibilityHandler = null;
      }
      this._refreshPromise = null;
    }

    _disarmTimer() {
      if (this._pollTimer) {
        clearInterval(this._pollTimer);
        this._pollTimer = null;
      }
    }

    _abortInFlight() {
      if (this._pollAbortCtrl) {
        try { this._pollAbortCtrl.abort(); } catch (_) {}
        this._pollAbortCtrl = null;
      }
    }

    // ----------------------------------------------------------------------
    // 1. NON-SYNCED LOCALSTORAGE CACHE (ZERO data.json CHURN)
    // ----------------------------------------------------------------------

    hydrateCacheFromStorage() {
      const s = this.plugin?.settings;
      if (!s) return {};
      const stored = readLocalJson(CACHE_STORAGE_KEY) || {};
      const existing = s.homelabConnectorCache && typeof s.homelabConnectorCache === "object" ? s.homelabConnectorCache : {};
      const merged = Object.assign({}, existing, stored);
      s.homelabConnectorCache = merged;
      return merged;
    }

    persistCacheToStorage() {
      const cache = this.plugin?.settings?.homelabConnectorCache;
      if (!cache || typeof cache !== "object") return false;
      return writeLocalJson(CACHE_STORAGE_KEY, cache);
    }

    // ----------------------------------------------------------------------
    // 2. KEYCHAIN / SECRETSTORAGE MIGRATION (0 PLAINTEXT SECRETS IN data.json)
    // ----------------------------------------------------------------------

    _secretStorageKey(connId, fieldKey) {
      return `atelier.hl.${String(connId || "").trim()}.${String(fieldKey || "").trim()}`;
    }

    async setSecretValue(key, value) {
      const cleanKey = String(key || "").trim();
      const strVal = String(value ?? "").trim();
      if (!cleanKey) return false;
      if (!strVal) {
        this._secretMem.delete(cleanKey);
        try {
          if (typeof this.plugin?.platform?.deleteSecret === "function") {
            await this.plugin.platform.deleteSecret(cleanKey);
          }
        } catch (_) {}
        try {
          if (typeof localStorage !== "undefined") localStorage.removeItem(`${SECRET_FALLBACK_PREFIX}${cleanKey}`);
        } catch (_) {}
        return true;
      }

      this._secretMem.set(cleanKey, strVal);
      try {
        if (typeof this.plugin?.platform?.setSecret === "function") {
          const stored = await this.plugin.platform.setSecret(cleanKey, strVal);
          if (stored) return true;
        }
      } catch (_) {}
      try {
        if (typeof this.plugin?.app?.secretStorage?.setSecret === "function") {
          await this.plugin.app.secretStorage.setSecret(cleanKey, strVal);
          return true;
        }
      } catch (_) {}
      // Non-synced local fallback when OS Keychain API is absent (older Obsidian / headless harness)
      try {
        if (typeof localStorage !== "undefined") {
          localStorage.setItem(`${SECRET_FALLBACK_PREFIX}${cleanKey}`, strVal);
          return true;
        }
      } catch (_) {}
      return false;
    }

    async getSecretValue(key) {
      const cleanKey = String(key || "").trim();
      if (!cleanKey) return "";
      if (this._secretMem.has(cleanKey)) return this._secretMem.get(cleanKey) || "";

      try {
        if (typeof this.plugin?.platform?.getSecret === "function") {
          const val = await this.plugin.platform.getSecret(cleanKey);
          if (typeof val === "string" && val.trim()) {
            this._secretMem.set(cleanKey, val.trim());
            return val.trim();
          }
        }
      } catch (_) {}
      try {
        if (typeof this.plugin?.app?.secretStorage?.getSecret === "function") {
          const val = await this.plugin.app.secretStorage.getSecret(cleanKey);
          if (typeof val === "string" && val.trim()) {
            this._secretMem.set(cleanKey, val.trim());
            return val.trim();
          }
        }
      } catch (_) {}
      try {
        if (typeof localStorage !== "undefined") {
          const val = localStorage.getItem(`${SECRET_FALLBACK_PREFIX}${cleanKey}`);
          if (typeof val === "string" && val.trim()) {
            this._secretMem.set(cleanKey, val.trim());
            return val.trim();
          }
        }
      } catch (_) {}
      return "";
    }

    async migrateSecretsToKeychain(settingsOverride = null) {
      const s = settingsOverride || this.plugin?.settings;
      if (!s || typeof s !== "object") return { migratedCount: 0, dirty: false };
      let migratedCount = 0;

      const connectors = Array.isArray(s.homelabConnectors) ? s.homelabConnectors : [];
      for (const conn of connectors) {
        if (!conn || !conn.id || !conn.config || typeof conn.config !== "object") continue;
        for (const k of SECRET_KEYS) {
          const rawVal = String(conn.config[k] || "").trim();
          if (!rawVal) continue;
          await this.setSecretValue(this._secretStorageKey(conn.id, k), rawVal);
          delete conn.config[k];
          conn.config._hasSecret = true;
          migratedCount++;
        }
      }

      const rawGbKey = String(s.googleBooksApiKey || "").trim();
      if (rawGbKey) {
        await this.setSecretValue("atelier.googleBooksApiKey", rawGbKey);
        s.googleBooksApiKey = "";
        migratedCount++;
      }

      const dirty = migratedCount > 0 || !s.homelabSecretMigrated;
      if (migratedCount > 0 || !s.homelabSecretMigrated) {
        s.homelabSecretMigrated = true;
      }
      return { migratedCount, dirty };
    }

    /**
     * Produces a safe disk-ready settings snapshot with ZERO plaintext secrets
     * and ZERO ephemeral homelabConnectorCache churn.
     */
    buildSanitizedSettingsForDisk(settings) {
      const src = settings && typeof settings === "object" ? settings : {};
      const out = Object.assign({}, src);
      // Persist connector telemetry cache in non-synced localStorage, never data.json
      out.homelabConnectorCache = {};
      if (typeof out.googleBooksApiKey === "string" && out.googleBooksApiKey.trim()) {
        out.googleBooksApiKey = "";
      }
      if (Array.isArray(src.homelabConnectors)) {
        out.homelabConnectors = src.homelabConnectors.map((conn) => {
          if (!conn || typeof conn !== "object") return conn;
          const cfg = conn.config && typeof conn.config === "object" ? Object.assign({}, conn.config) : {};
          let stripped = false;
          for (const k of SECRET_KEYS) {
            if (typeof cfg[k] === "string" && cfg[k].trim()) {
              delete cfg[k];
              stripped = true;
            }
          }
          if (stripped) cfg._hasSecret = true;
          return Object.assign({}, conn, { config: cfg });
        });
      }
      return out;
    }

    async hydrateConnectorWithSecrets(conn) {
      if (!conn || typeof conn !== "object") return conn;
      const cfg = Object.assign({}, conn.config || {});
      if (conn.id) {
        for (const k of SECRET_KEYS) {
          if (!String(cfg[k] || "").trim()) {
            const sec = await this.getSecretValue(this._secretStorageKey(conn.id, k));
            if (sec) cfg[k] = sec;
          }
        }
      }
      return Object.assign({}, conn, { config: cfg });
    }

    // ----------------------------------------------------------------------
    // 3. STRICT 3-TIER HIERARCHICAL LAZY POLLER (0 HTTP / 0 TIMERS IN TIER 2)
    // ----------------------------------------------------------------------

    detectActiveTier() {
      if (this.plugin?._unloaded) return 2;
      if (typeof document !== "undefined" && document.hidden) return 2;
      const leaves = this.plugin?.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER) || [];
      let hasPinnedHomeWidget = false;
      for (const leaf of leaves) {
        const v = leaf?.view;
        if (!v) continue;
        if (v.activeTab === "ecosystem") return 0; // Tier 0: active Homelab view
        if (typeof v._getActiveCanvasWidgetTypes === "function") {
          const types = v._getActiveCanvasWidgetTypes();
          if (types && typeof types.has === "function" && types.has("homelab-vitals")) {
            hasPinnedHomeWidget = true;
          }
        }
      }
      return hasPinnedHomeWidget ? 1 : 2;
    }

    syncPollLifecycle(opts = {}) {
      const tier = this.detectActiveTier();
      const prevTier = this._activeTier;
      this._activeTier = tier;

      const s = this.plugin?.settings || {};
      const connectors = Array.isArray(s.homelabConnectors) ? s.homelabConnectors : [];
      const plan =
        typeof CORE?.resolveHomelabPollPlan === "function"
          ? CORE.resolveHomelabPollPlan(tier, connectors, s.homelabConnectorCache || {}, {
              pollIntervalMin: s.homelabPollIntervalMin ?? 5,
              force: false,
              documentHidden: typeof document !== "undefined" ? Boolean(document.hidden) : false,
            })
          : { tier, targets: [], intervalMs: 0, shouldArmTimer: false, concurrency: 0 };

      // Tier 2 (or disabled / no connectors): strictly 0 active timers & abort any in-flight poll
      if (tier === 2 || !plan.shouldArmTimer) {
        this._disarmTimer();
        if (tier === 2) this._abortInFlight();
        return { tier, armed: false };
      }

      // Arm (or re-arm when switching between Tier 0 and Tier 1)
      if (!this._pollTimer || prevTier !== tier) {
        this._disarmTimer();
        const intervalMs = Math.max(60 * 1000, Number(plan.intervalMs) || 5 * 60 * 1000);
        const handle = setInterval(() => {
          if (this.plugin?._unloaded) {
            this._disarmTimer();
            return;
          }
          const curTier = this.detectActiveTier();
          if (curTier === 2) {
            this._disarmTimer();
            return;
          }
          this.refreshConnectors(false, { tier: curTier }).catch(() => {});
        }, intervalMs);
        this._pollTimer =
          typeof this.plugin?.registerInterval === "function" ? this.plugin.registerInterval(handle) : handle;
      }

      if (opts.triggerPoll && plan.targets.length > 0) {
        this.refreshConnectors(false, { tier }).catch(() => {});
      }

      return { tier, armed: true, dueCount: plan.targets.length };
    }

    notifySurfaceChange(reason = "") {
      if (!this._mounted || this.plugin?._unloaded) return;
      this.syncPollLifecycle({ triggerPoll: reason === "mount-ecosystem" || reason === "mount-home-vitals" });
    }

    async refreshSingleConnector(connOrId) {
      if (this.plugin?._unloaded) return null;
      const connectors = Array.isArray(this.plugin?.settings?.homelabConnectors)
        ? this.plugin.settings.homelabConnectors
        : [];
      const conn =
        typeof connOrId === "string" ? connectors.find((c) => c && c.id === connOrId) : connOrId;
      if (!conn || !conn.id) return null;

      const cache = this.hydrateCacheFromStorage();
      const prev = cache[conn.id] || null;
      const hydrated = await this.hydrateConnectorWithSecrets(conn);
      const res = await this.plugin.testHomelabConnector(hydrated);
      if (this.plugin?._unloaded) return res;

      if (res.status === "ok" || res.status === "degraded") {
        cache[conn.id] = Object.assign({}, res, { stale: false });
      } else {
        const hasPrevStats = Array.isArray(prev?.stats) && prev.stats.length > 0;
        cache[conn.id] = {
          status: res.status,
          latencyMs: res.latencyMs || prev?.latencyMs || 0,
          fetchedAt: res.fetchedAt,
          lastOkAt: prev?.lastOkAt || 0,
          error: res.error || "Unreachable",
          stale: hasPrevStats,
          stats: hasPrevStats ? prev.stats : res.stats || [],
          alerts:
            Array.isArray(res.alerts) && res.alerts.length > 0
              ? res.alerts
              : [{ title: `${conn.name || conn.type} unreachable`, severity: "warn" }],
          rawMeta: prev?.rawMeta || res.rawMeta || null,
        };
      }

      this.persistCacheToStorage();
      this.plugin.refreshOpenViews?.(true, false);
      return cache[conn.id];
    }

    async refreshConnectors(force = false, opts = {}) {
      if (this.plugin?._unloaded) return { updated: 0, errors: 0, total: 0, tier: 2 };
      const connectors = Array.isArray(this.plugin?.settings?.homelabConnectors)
        ? this.plugin.settings.homelabConnectors
        : [];
      const cache = this.hydrateCacheFromStorage();

      // Prune orphan cache entries
      const validIds = new Set(connectors.map((c) => c && c.id).filter(Boolean));
      let pruned = false;
      for (const k of Object.keys(cache)) {
        if (!validIds.has(k)) {
          delete cache[k];
          pruned = true;
        }
      }
      if (pruned) this.persistCacheToStorage();

      const tier = opts.tier !== undefined ? Number(opts.tier) : force ? 0 : this.detectActiveTier();
      const plan =
        typeof CORE?.resolveHomelabPollPlan === "function"
          ? CORE.resolveHomelabPollPlan(tier, connectors, cache, {
              pollIntervalMin: this.plugin?.settings?.homelabPollIntervalMin ?? 5,
              force,
              documentHidden: !force && typeof document !== "undefined" ? Boolean(document.hidden) : false,
            })
          : { tier, targets: force ? connectors.filter((c) => c && c.enabled !== false) : [], concurrency: 4 };

      // Strict Tier 2 guarantee: 0 HTTP requests!
      if (!plan.targets || plan.targets.length === 0) {
        return { updated: 0, errors: 0, total: connectors.length, tier: plan.tier };
      }

      if (this._refreshPromise) return this._refreshPromise;

      const ctrl = typeof AbortController === "function" ? new AbortController() : null;
      this._pollAbortCtrl = ctrl;

      const run = async () => {
        const queue = plan.targets.slice();
        let cursor = 0;
        let updated = 0;
        let errors = 0;
        const concurrency = Math.max(1, Math.min(4, plan.concurrency || queue.length));

        const worker = async () => {
          while (cursor < queue.length && !this.plugin?._unloaded && !(ctrl && ctrl.signal.aborted)) {
            const conn = queue[cursor++];
            const prev = cache[conn.id] || null;
            const hydrated = await this.hydrateConnectorWithSecrets(conn);
            if (this.plugin?._unloaded || (ctrl && ctrl.signal.aborted)) break;
            const res = await this.plugin.testHomelabConnector(hydrated);
            if (this.plugin?._unloaded || (ctrl && ctrl.signal.aborted)) break;

            if (res.status === "ok" || res.status === "degraded") {
              cache[conn.id] = Object.assign({}, res, { stale: false });
              updated += 1;
            } else {
              const hasPrevStats = Array.isArray(prev?.stats) && prev.stats.length > 0;
              cache[conn.id] = {
                status: res.status,
                latencyMs: res.latencyMs || prev?.latencyMs || 0,
                fetchedAt: res.fetchedAt,
                lastOkAt: prev?.lastOkAt || 0,
                error: res.error || "Unreachable",
                stale: hasPrevStats,
                stats: hasPrevStats ? prev.stats : res.stats || [],
                alerts:
                  Array.isArray(res.alerts) && res.alerts.length > 0
                    ? res.alerts
                    : [{ title: `${conn.name || conn.type} unreachable`, severity: "warn" }],
                rawMeta: prev?.rawMeta || res.rawMeta || null,
              };
              errors += 1;
            }
          }
        };

        await Promise.all(Array.from({ length: concurrency }, () => worker()));

        if ((updated > 0 || errors > 0) && !this.plugin?._unloaded) {
          this.persistCacheToStorage();
          this.plugin.refreshOpenViews?.(true, false);
        }
        return { updated, errors, total: connectors.length, tier: plan.tier };
      };

      this._refreshPromise = run().finally(() => {
        if (this._pollAbortCtrl === ctrl) this._pollAbortCtrl = null;
        this._refreshPromise = null;
      });
      return this._refreshPromise;
    }

    // ----------------------------------------------------------------------
    // 4. UNIFIED 19-CONNECTOR ACTION DISPATCHER (CORS-FREE requestUrl)
    // ----------------------------------------------------------------------

    async executeAction(connOrId, actionId, params = {}) {
      const connectors = Array.isArray(this.plugin?.settings?.homelabConnectors)
        ? this.plugin.settings.homelabConnectors
        : [];
      const rawConn =
        typeof connOrId === "string" ? connectors.find((c) => c && c.id === connOrId) : connOrId;
      if (!rawConn || typeof rawConn !== "object") {
        return { ok: false, error: "Connector not found" };
      }

      const cache = this.hydrateCacheFromStorage();
      const cacheEntry = rawConn.id ? cache[rawConn.id] || {} : {};
      const hydrated = await this.hydrateConnectorWithSecrets(rawConn);
      const mergedParams = Object.assign({ rawMeta: cacheEntry.rawMeta || {}, stats: cacheEntry.stats || [] }, params || {});

      if (typeof CORE?.buildHomelabActionRequest !== "function") {
        return { ok: false, error: "Homelab action engine unavailable" };
      }

      let built = CORE.buildHomelabActionRequest(hydrated, actionId, mergedParams, {});
      if (!built || !built.ok) {
        const errMsg = built?.error || "Action unavailable";
        if (typeof Notice === "function" && !params.silent) new Notice(errMsg);
        return { ok: false, error: errMsg };
      }

      // Local refresh action
      if (built.kind === "refresh") {
        const fresh = await this.refreshSingleConnector(rawConn);
        const ok = Boolean(fresh && (fresh.status === "ok" || fresh.status === "degraded"));
        if (typeof Notice === "function" && !params.silent) {
          new Notice(ok ? `${built.successLabel} ✓` : `${rawConn.name || rawConn.type}: ${fresh?.error || "Unreachable"}`);
        }
        return { ok, result: fresh, error: ok ? "" : fresh?.error || "Unreachable" };
      }

      // Local clipboard copy action
      if (built.kind === "copy") {
        const text = String(built.copyText || "").trim();
        if (!text) {
          if (typeof Notice === "function" && !params.silent) new Notice("Nothing to copy yet — refresh first.");
          return { ok: false, error: "Empty copy payload" };
        }
        let copied = false;
        try {
          if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
            await navigator.clipboard.writeText(text);
            copied = true;
          }
        } catch (_) {}
        if (!copied && typeof document !== "undefined") {
          try {
            const ta = document.createElement("textarea");
            ta.value = text;
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            copied = document.execCommand("copy");
            ta.remove();
          } catch (_) {}
        }
        if (typeof Notice === "function" && !params.silent) {
          new Notice(copied ? `${built.successLabel} ✓` : "Clipboard unavailable");
        }
        return { ok: copied, copiedText: text };
      }

      // HTTP action: execute optional authSteps first (Pi-hole v6 SID, qBittorrent SID, Beszel token)
      const session = { sid: "", cookie: "", token: "" };
      const authSteps = Array.isArray(built.authSteps) ? built.authSteps : [];
      for (const step of authSteps) {
        const aRes = await this.plugin._atelierHttpRequest(Object.assign({ timeoutMs: 6000 }, step));
        if (aRes.json?.session?.sid) session.sid = String(aRes.json.session.sid).trim();
        if (aRes.json?.token) session.token = String(aRes.json.token).trim();
        const setCookie = String(aRes.headers?.["set-cookie"] || "");
        const sidM = setCookie.match(/SID=([^;,\s]+)/i);
        if (sidM && sidM[1]) session.cookie = `SID=${sidM[1]}`;
      }

      // Re-build with acquired session credentials if authSteps ran
      if (authSteps.length > 0) {
        built = CORE.buildHomelabActionRequest(hydrated, actionId, mergedParams, session);
      }

      const req = Object.assign({ timeoutMs: 7000 }, built.request || {});
      const headers = Object.assign({}, req.headers || {});
      if (session.sid && !headers["X-FTL-SID"]) headers["X-FTL-SID"] = session.sid;
      if (session.cookie && !headers.Cookie) headers.Cookie = session.cookie;
      if (session.token && !headers.Authorization) headers.Authorization = `Bearer ${session.token}`;
      req.headers = headers;

      let res = await this.plugin._atelierHttpRequest(req);
      if (!res.ok && req.fallbackUrl) {
        const fbReq = {
          url: req.fallbackUrl,
          method: req.fallbackMethod || req.method,
          headers: req.headers,
          timeoutMs: req.timeoutMs,
        };
        if (req.fallbackBody !== undefined) fbReq.body = req.fallbackBody;
        else if (fbReq.method !== "GET" && fbReq.method !== "HEAD" && req.body !== undefined) fbReq.body = req.body;
        const fbRes = await this.plugin._atelierHttpRequest(fbReq);
        if (fbRes.ok) res = fbRes;
      }

      if (!res.ok) {
        const cleanErr =
          typeof CORE?.scrubConnectorSecrets === "function"
            ? CORE.scrubConnectorSecrets(res.error || `HTTP ${res.status || 0}`, hydrated)
            : res.error || `HTTP ${res.status || 0}`;
        if (typeof Notice === "function" && !params.silent) new Notice(`${rawConn.name || rawConn.type}: ${cleanErr}`);
        return { ok: false, status: res.status, error: cleanErr };
      }

      // Apply optimistic patch immediately & refresh ONLY this single connector
      if (built.optimisticPatch && rawConn.id) {
        const entry = cache[rawConn.id] || { stats: [], alerts: [], rawMeta: {} };
        entry.rawMeta = Object.assign({}, entry.rawMeta || {}, built.optimisticPatch);
        if (built.optimisticPatch.dnsEnabled !== undefined) {
          entry.status = built.optimisticPatch.dnsEnabled ? "ok" : "degraded";
        }
        cache[rawConn.id] = entry;
        this.persistCacheToStorage();
      }

      if (rawConn.id && params.skipRefresh !== true) {
        await this.refreshSingleConnector(rawConn).catch(() => {});
      } else {
        this.plugin.refreshOpenViews?.(true, false);
      }

      if (typeof Notice === "function" && !params.silent) {
        new Notice(`${built.successLabel || "Action sent"} ✓`);
      }
      return {
        ok: true,
        status: res.status,
        actionId,
        blockingEnabled: built.optimisticPatch?.dnsEnabled ?? null,
        error: "",
      };
    }

    async controlConnectorDns(connOrId, action = "pause", seconds = 300) {
      const rawAct = String(action || "pause").trim().toLowerCase();
      let wantEnable = rawAct === "enable" || rawAct === "resume" || rawAct === "on" || rawAct === "true";
      let timerSec = Math.max(0, Number(seconds) || 300);
      if (rawAct.startsWith("pause:")) {
        wantEnable = false;
        const parsedSec = Number(rawAct.split(":")[1]);
        if (Number.isFinite(parsedSec) && parsedSec > 0) timerSec = parsedSec;
      }
      return this.executeAction(connOrId, wantEnable ? "resume-dns" : "pause-dns", { seconds: timerSec });
    }
  }

  if (typeof globalThis !== "undefined") {
    globalThis.AtelierHomelabRuntime = AtelierHomelabRuntime;
  }
  CORE.AtelierHomelabRuntime = AtelierHomelabRuntime;
})();
