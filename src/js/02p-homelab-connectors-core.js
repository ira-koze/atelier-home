/* ==========================================================================
   MODULAR HOMELAB CONNECTORS PURE CORE (02p-homelab-connectors-core.js)
   Auto-globbed right after 02o-workspace-styles-core.js via build.mjs.
   100% pure, deterministic, zero-DOM / zero-Node, mobile-safe engine:
   - 19 declarative opt-in Service Connectors (Homepage/Glance/Beszel/Kuma)
   - Direct CORS-free Obsidian requestUrl() request builders + response parsers
   - 1-click Docker app -> connector matcher ("Promote to Connector")
   - Unified Incident Strip aggregator & snapshot/live source merger
   - Secret scrubber + self-signed TLS hint normalizer
   ========================================================================== */

(function extendCoreWithHomelabConnectors() {
  const HOMELAB_CONNECTOR_GROUPS = [
    "Monitoring",
    "Infra",
    "Network",
    "Media",
    "Home",
    "Downloads",
    "Apps",
  ];

  function safeObj(val) {
    return val && typeof val === "object" && !Array.isArray(val) ? val : {};
  }

  function safeArr(val) {
    return Array.isArray(val) ? val : [];
  }

  function num(val, fallback = 0) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function fmtInt(n) {
    const v = Math.round(num(n, 0));
    try {
      return v.toLocaleString("en-US");
    } catch (_) {
      return String(v);
    }
  }

  function fmtPct(n, digits = 0) {
    const v = num(n, NaN);
    if (!Number.isFinite(v)) return "—";
    return `${v.toFixed(digits)}%`;
  }

  function fmtBytes(bytes) {
    const b = num(bytes, NaN);
    if (!Number.isFinite(b) || b < 0) return "—";
    if (b < 1024) return `${Math.round(b)} B`;
    const units = ["KB", "MB", "GB", "TB", "PB"];
    let val = b / 1024;
    let idx = 0;
    while (val >= 1024 && idx < units.length - 1) {
      val /= 1024;
      idx++;
    }
    return `${val >= 100 ? Math.round(val) : val.toFixed(val >= 10 ? 1 : 2)} ${units[idx]}`;
  }

  function fmtSpeed(bytesPerSec) {
    const b = num(bytesPerSec, NaN);
    if (!Number.isFinite(b) || b < 0) return "0 KB/s";
    if (b < 1024) return `${Math.round(b)} B/s`;
    if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB/s`;
    return `${(b / (1024 * 1024)).toFixed(1)} MB/s`;
  }

  function fmtUptime(seconds) {
    const s = Math.max(0, Math.floor(num(seconds, 0)));
    if (s < 60) return `${s}s`;
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  // Mobile-safe UTF-8 Base64 encoder (zero Node Buffer dependency)
  function encodeBase64(str) {
    const raw = String(str || "");
    try {
      if (typeof btoa === "function") {
        return btoa(unescape(encodeURIComponent(raw)));
      }
    } catch (_) {}
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const bytes = [];
    for (let i = 0; i < raw.length; i++) {
      const c = raw.charCodeAt(i);
      if (c < 0x80) bytes.push(c);
      else if (c < 0x800) bytes.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else bytes.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    let out = "";
    for (let i = 0; i < bytes.length; i += 3) {
      const b0 = bytes[i];
      const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
      const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
      const trip = (b0 << 16) | (b1 << 8) | b2;
      out += chars[(trip >> 18) & 63];
      out += chars[(trip >> 12) & 63];
      out += i + 1 < bytes.length ? chars[(trip >> 6) & 63] : "=";
      out += i + 2 < bytes.length ? chars[trip & 63] : "=";
    }
    return out;
  }

  function normalizeConnectorUrl(rawUrl) {
    const trimmed = String(rawUrl || "").trim();
    if (!trimmed) return { ok: false, url: "", hostname: "", port: "", error: "Enter a service URL." };
    const withProto = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `http://${trimmed}`;
    let parsed;
    try {
      parsed = new URL(withProto);
    } catch (_) {
      return { ok: false, url: "", hostname: "", port: "", error: "Invalid URL format." };
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return { ok: false, url: "", hostname: "", port: "", error: "Only http:// and https:// URLs are supported." };
    }
    if (!parsed.hostname) {
      return { ok: false, url: "", hostname: "", port: "", error: "URL is missing a hostname." };
    }
    const clean = `${parsed.origin}${parsed.pathname.replace(/\/+$/, "")}${parsed.search || ""}`;
    return {
      ok: true,
      url: clean,
      origin: parsed.origin,
      hostname: parsed.hostname,
      port: parsed.port || "",
      error: "",
    };
  }

  function cleanBaseUrl(rawUrl, fallbackUrl = "") {
    const norm = normalizeConnectorUrl(rawUrl || fallbackUrl);
    if (!norm.ok) return "";
    return norm.url.replace(/\/+$/, "");
  }

  function getEntry(resMap, key) {
    const map = safeObj(resMap);
    const hit = map[key];
    if (!hit || typeof hit !== "object") return { status: 0, ok: false, json: null, text: "", headers: {} };
    // Support both { status, json, text, ok } and raw parsed payloads
    if (
      Object.prototype.hasOwnProperty.call(hit, "status") ||
      Object.prototype.hasOwnProperty.call(hit, "json") ||
      Object.prototype.hasOwnProperty.call(hit, "ok")
    ) {
      const st = Number(hit.status || 0);
      let json = hit.json !== undefined ? hit.json : null;
      if (json === null && typeof hit.text === "string" && hit.text.trim()) {
        try {
          json = JSON.parse(hit.text);
        } catch (_) {}
      }
      return {
        status: st,
        ok: hit.ok !== undefined ? Boolean(hit.ok) : st >= 200 && st < 300,
        json,
        text: String(hit.text || ""),
        headers: safeObj(hit.headers),
        error: String(hit.error || ""),
      };
    }
    return { status: 200, ok: true, json: hit, text: "", headers: {}, error: "" };
  }

  function detectAuthFailure(resMap) {
    const map = safeObj(resMap);
    for (const entry of Object.values(map)) {
      const st = Number(entry?.status || 0);
      if (st === 401 || st === 403) return st;
    }
    return 0;
  }

  function makeResult(conn, latencyMs, partial = {}) {
    const lat = Math.max(0, Math.round(num(latencyMs, 0)));
    const status = ["ok", "degraded", "down", "auth"].includes(partial.status) ? partial.status : "ok";
    const stats = safeArr(partial.stats)
      .filter((s) => s && s.label)
      .slice(0, 3)
      .map((s) => ({
        label: String(s.label),
        value: String(s.value ?? "—"),
        ...(s.tone ? { tone: String(s.tone) } : {}),
      }));
    const alerts = safeArr(partial.alerts)
      .filter((a) => a && a.title)
      .map((a) => ({
        title: String(a.title),
        severity: a.severity === "error" ? "error" : "warn",
        source: String(a.source || conn?.name || conn?.type || "Homelab"),
        connectorId: String(conn?.id || ""),
      }));
    return {
      status,
      latencyMs: lat,
      stats,
      alerts,
      error: String(partial.error || ""),
      ...(partial.rawMeta ? { rawMeta: partial.rawMeta } : {}),
    };
  }

  function authFailResult(conn, latencyMs, code) {
    return makeResult(conn, latencyMs, {
      status: "auth",
      error: `Authentication failed (HTTP ${code}) — check token or credentials.`,
      stats: [{ label: "Auth", value: `HTTP ${code}`, tone: "error" }],
      alerts: [{ title: `${conn?.name || conn?.type || "Service"} authentication failed`, severity: "warn" }],
    });
  }

  function downResult(conn, latencyMs, fallbackErr = "Unreachable") {
    return makeResult(conn, latencyMs, {
      status: "down",
      error: fallbackErr,
      stats: [{ label: "Status", value: "Down", tone: "error" }],
      alerts: [{ title: `${conn?.name || conn?.type || "Service"} unreachable`, severity: "error" }],
    });
  }

  function scrubConnectorSecrets(msg, conn) {
    let text = String(msg || "").trim();
    const cfg = safeObj(conn?.config);
    const secrets = [
      cfg.apiKey,
      cfg.password,
      cfg.token,
      cfg.headerValue,
      cfg.sid,
    ]
      .map((s) => String(s || "").trim())
      .filter((s) => s.length >= 3);

    for (const sec of secrets) {
      text = text.split(sec).join("[redacted]");
    }

    // Scrub common inline credential patterns even if not present in conn.config
    text = text
      .replace(/((?:api[_-]?key|token|auth|password|pass|secret|x-plex-token|x-emby-token)\s*[=:]\s*)([^\s&;,)"']+)/gi, "$1[redacted]")
      .replace(/(Authorization:\s*(?:Bearer|Basic|PVEAPIToken)\s+)([^\s,;"']+)/gi, "$1[redacted]")
      .replace(/(https?:\/\/[^:/\s]+:)([^@/\s]+)(@)/gi, "$1[redacted]$3");

    // Append helpful self-signed TLS hint for LAN HTTPS ports (Proxmox :8006, Portainer :9443, etc.)
    const urlStr = String(conn?.url || "");
    const looksTls =
      /CERT_|SELF_SIGNED|ERR_TLS|DEPTH_ZERO_SELF_SIGNED|UNABLE_TO_VERIFY_LEAF|SSL_ERROR|certificate/i.test(text);
    if (looksTls && !/self-signed/i.test(text)) {
      const hintPort = /:8006|:9443/.test(urlStr) ? " (Proxmox/Portainer often use self-signed TLS)" : "";
      text = `${text} — self-signed certificate rejected${hintPort}; trust the cert or use a reverse proxy / HTTP LAN endpoint.`;
    }

    return text;
  }

  // ==========================================================================
  // 19 DECLARATIVE HOMELAB SERVICE CONNECTORS
  // ==========================================================================

  const HOMELAB_CONNECTORS = [
    // 1. Uptime Kuma
    {
      type: "uptime-kuma",
      name: "Uptime Kuma",
      group: "Monitoring",
      icon: "radio",
      authKind: "none",
      defaultPort: 3001,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:3001",
      supportsDnsControl: false,
      fields: [
        { key: "slug", label: "Status Page Slug", type: "text", placeholder: "homelab", required: true, defaultValue: "default" },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        const slug = encodeURIComponent(String(conn?.config?.slug || "default").trim() || "default");
        if (!base) return [];
        return [
          { key: "page", method: "GET", url: `${base}/api/status-page/${slug}`, headers: { Accept: "application/json" } },
          { key: "heartbeat", method: "GET", url: `${base}/api/status-page/heartbeat/${slug}`, headers: { Accept: "application/json" } },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const page = getEntry(resMap, "page");
        const hb = getEntry(resMap, "heartbeat");
        if (!hb.ok && !page.ok) return downResult(conn, latencyMs, hb.error || page.error || "Status page unreachable");

        const monitors = [];
        for (const grp of safeArr(page.json?.publicGroupList)) {
          for (const m of safeArr(grp?.monitorList)) {
            if (m && m.id !== undefined) monitors.push({ id: String(m.id), name: String(m.name || `Monitor ${m.id}`) });
          }
        }
        const hbList = safeObj(hb.json?.heartbeatList);
        const uptimeList = safeObj(hb.json?.uptimeList);
        const ids = monitors.length > 0 ? monitors.map((m) => m.id) : Object.keys(hbList);
        const nameById = new Map(monitors.map((m) => [m.id, m.name]));

        let up = 0;
        let downNames = [];
        let pingSum = 0;
        let pingCount = 0;
        for (const id of ids) {
          const beats = safeArr(hbList[id]);
          const latest = beats.length > 0 ? beats[beats.length - 1] : null;
          if (!latest || Number(latest.status) === 1) {
            up++;
          } else if (Number(latest.status) === 0) {
            downNames.push(nameById.get(id) || `Monitor #${id}`);
          } else {
            up++;
          }
          if (latest && Number.isFinite(Number(latest.ping)) && Number(latest.ping) >= 0) {
            pingSum += Number(latest.ping);
            pingCount++;
          }
        }
        const total = ids.length;
        const upVals = Object.entries(uptimeList)
          .filter(([k]) => k.endsWith("_24"))
          .map(([, v]) => Number(v))
          .filter((v) => Number.isFinite(v));
        const avg24 = upVals.length > 0 ? (upVals.reduce((a, b) => a + b, 0) / upVals.length) * 100 : null;
        const avgPing = pingCount > 0 ? Math.round(pingSum / pingCount) : Math.round(num(latencyMs, 0));

        const alerts = downNames.map((n) => ({ title: `${n} is down`, severity: "error" }));
        const status = downNames.length > 0 ? (up === 0 && total > 0 ? "down" : "degraded") : "ok";
        return makeResult(conn, latencyMs, {
          status,
          stats: [
            { label: "Up", value: total > 0 ? `${up}/${total}` : "0", tone: downNames.length > 0 ? "error" : "ok" },
            { label: "24h", value: avg24 !== null ? `${avg24.toFixed(1)}%` : "—" },
            { label: "Ping", value: `${avgPing}ms` },
          ],
          alerts,
          rawMeta: { up, total, downNames },
        });
      },
    },

    // 2. Beszel
    {
      type: "beszel",
      name: "Beszel",
      group: "Infra",
      icon: "cpu",
      authKind: "pb-token",
      defaultPort: 8090,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:8090",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "Auth Token (optional)", type: "password", placeholder: "PocketBase Bearer token" },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = { Accept: "application/json" };
        if (conn?.config?.apiKey) headers.Authorization = `Bearer ${String(conn.config.apiKey).trim()}`;
        return [{ key: "systems", method: "GET", url: `${base}/api/collections/systems/records?perPage=20`, headers }];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const res = getEntry(resMap, "systems");
        if (!res.ok) return downResult(conn, latencyMs, res.error || "Beszel unreachable");
        const items = safeArr(res.json?.items || res.json);
        const upItems = items.filter((it) => String(it?.status || "").toLowerCase() === "up");
        const downItems = items.filter((it) => String(it?.status || "").toLowerCase() === "down");
        const primary = upItems[0] || items[0] || {};
        const info = safeObj(primary.info);
        const cpu = num(info.cpu ?? primary.cpu, NaN);
        const mp = num(info.mp ?? info.mem ?? primary.mem, NaN);
        const dp = num(info.dp ?? info.disk ?? primary.disk, NaN);
        const alerts = downItems.map((it) => ({ title: `Host ${it.name || it.host || it.id} offline`, severity: "error" }));
        return makeResult(conn, latencyMs, {
          status: downItems.length > 0 ? "degraded" : "ok",
          stats: [
            { label: "Hosts", value: `${upItems.length}/${items.length}`, tone: downItems.length > 0 ? "warn" : "ok" },
            { label: "CPU", value: Number.isFinite(cpu) ? fmtPct(cpu, 0) : "—" },
            { label: "RAM", value: Number.isFinite(mp) ? fmtPct(mp, 0) : "—" },
          ],
          alerts,
          rawMeta: {
            vitals: {
              host: String(primary.name || primary.host || conn?.name || "Beszel"),
              cpuPct: Number.isFinite(cpu) ? Math.round(cpu) : null,
              ramPct: Number.isFinite(mp) ? Math.round(mp) : null,
              diskPct: Number.isFinite(dp) ? Math.round(dp) : null,
              uptimeSec: num(info.u ?? primary.uptime, 0),
            },
          },
        });
      },
    },

    // 3. Netdata
    {
      type: "netdata",
      name: "Netdata",
      group: "Infra",
      icon: "activity",
      authKind: "bearer",
      defaultPort: 19999,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:19999",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "Bearer Token (optional)", type: "password", placeholder: "Optional token" },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = { Accept: "application/json" };
        if (conn?.config?.apiKey) headers.Authorization = `Bearer ${String(conn.config.apiKey).trim()}`;
        return [
          { key: "cpu", method: "GET", url: `${base}/api/v1/data?chart=system.cpu&after=-60&points=1&format=json`, headers },
          { key: "ram", method: "GET", url: `${base}/api/v1/data?chart=system.ram&after=-60&points=1&format=json`, headers, optional: true },
          { key: "alarms", method: "GET", url: `${base}/api/v1/alarms?active`, headers, optional: true },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const cpuRes = getEntry(resMap, "cpu");
        const ramRes = getEntry(resMap, "ram");
        const alarmsRes = getEntry(resMap, "alarms");
        if (!cpuRes.ok && !alarmsRes.ok) return downResult(conn, latencyMs, cpuRes.error || "Netdata unreachable");

        let cpuPct = NaN;
        const cpuRow = safeArr(cpuRes.json?.data)[0];
        if (Array.isArray(cpuRow) && cpuRow.length > 1) {
          cpuPct = cpuRow.slice(1).reduce((a, b) => a + Math.max(0, num(b, 0)), 0);
        }

        let ramPct = NaN;
        const ramLabels = safeArr(ramRes.json?.labels);
        const ramRow = safeArr(ramRes.json?.data)[0];
        if (Array.isArray(ramRow) && ramRow.length > 1) {
          const usedIdx = ramLabels.findIndex((l) => String(l).toLowerCase() === "used");
          const total = ramRow.slice(1).reduce((a, b) => a + Math.max(0, num(b, 0)), 0);
          if (usedIdx > 0 && total > 0) ramPct = (num(ramRow[usedIdx], 0) / total) * 100;
        }

        const alarmsObj = safeObj(alarmsRes.json?.alarms);
        const activeAlarms = Object.values(alarmsObj).filter(
          (a) => a && ["CRITICAL", "WARNING"].includes(String(a.status || "").toUpperCase())
        );
        const alerts = activeAlarms.slice(0, 8).map((a) => ({
          title: `${a.name || a.chart || "Alarm"} (${String(a.status || "WARN").toLowerCase()})`,
          severity: String(a.status || "").toUpperCase() === "CRITICAL" ? "error" : "warn",
        }));

        const hasCrit = alerts.some((a) => a.severity === "error");
        return makeResult(conn, latencyMs, {
          status: hasCrit || alerts.length > 0 ? "degraded" : "ok",
          stats: [
            { label: "CPU", value: Number.isFinite(cpuPct) ? fmtPct(Math.min(100, cpuPct), 0) : "—" },
            { label: "RAM", value: Number.isFinite(ramPct) ? fmtPct(Math.min(100, ramPct), 0) : "—" },
            { label: "Alarms", value: String(activeAlarms.length), tone: activeAlarms.length > 0 ? "warn" : "ok" },
          ],
          alerts,
          rawMeta: {
            vitals: {
              host: String(alarmsRes.json?.hostname || conn?.name || "Netdata"),
              cpuPct: Number.isFinite(cpuPct) ? Math.round(Math.min(100, cpuPct)) : null,
              ramPct: Number.isFinite(ramPct) ? Math.round(Math.min(100, ramPct)) : null,
            },
          },
        });
      },
    },

    // 4. Proxmox VE
    {
      type: "proxmox",
      name: "Proxmox VE",
      group: "Infra",
      icon: "server",
      authKind: "pve-token",
      defaultPort: 8006,
      defaultUrl: "",
      placeholderUrl: "https://server.example.com:8006",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "API Token", type: "password", placeholder: "user@pam!tokenid=secret", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const rawTok = String(conn?.config?.apiKey || "").trim();
        const authVal = /^PVEAPIToken=/i.test(rawTok) ? rawTok : `PVEAPIToken=${rawTok}`;
        const headers = { Accept: "application/json", Authorization: authVal };
        return [
          { key: "nodes", method: "GET", url: `${base}/api2/json/nodes`, headers },
          { key: "vms", method: "GET", url: `${base}/api2/json/cluster/resources?type=vm`, headers, optional: true },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const nodesRes = getEntry(resMap, "nodes");
        const vmsRes = getEntry(resMap, "vms");
        if (!nodesRes.ok) return downResult(conn, latencyMs, nodesRes.error || "Proxmox unreachable");
        const nodes = safeArr(nodesRes.json?.data);
        const onlineNodes = nodes.filter((n) => String(n?.status || "").toLowerCase() === "online");
        const offlineNodes = nodes.filter((n) => String(n?.status || "").toLowerCase() !== "online");
        const vms = safeArr(vmsRes.json?.data);
        const runningVms = vms.filter((v) => String(v?.status || "").toLowerCase() === "running").length;

        let cpuSum = 0;
        let memUsed = 0;
        let memMax = 0;
        for (const n of onlineNodes) {
          cpuSum += num(n.cpu, 0) * 100;
          memUsed += num(n.mem, 0);
          memMax += num(n.maxmem, 0);
        }
        const avgCpu = onlineNodes.length > 0 ? Math.round(cpuSum / onlineNodes.length) : 0;
        const ramPct = memMax > 0 ? Math.round((memUsed / memMax) * 100) : 0;

        const alerts = offlineNodes.map((n) => ({ title: `Proxmox node ${n.node || "?"} offline`, severity: "error" }));
        const actionItems = vms
          .slice()
          .sort((a, b) => (String(a?.status) === "running" ? 1 : 0) - (String(b?.status) === "running" ? 1 : 0))
          .slice(0, 8)
          .map((v) => ({
            id: String(v.vmid || ""),
            name: String(v.name || `${v.type || "vm"}-${v.vmid || "?"}`),
            node: String(v.node || onlineNodes[0]?.node || "pve"),
            guestType: String(v.type || "qemu"),
            status: String(v.status || "stopped").toLowerCase(),
          }))
          .filter((x) => x.id);
        return makeResult(conn, latencyMs, {
          status: offlineNodes.length > 0 ? "degraded" : "ok",
          stats: [
            { label: "Nodes", value: `${onlineNodes.length}/${nodes.length}`, tone: offlineNodes.length > 0 ? "error" : "ok" },
            { label: "Guests", value: `${runningVms}/${vms.length}` },
            { label: "CPU · RAM", value: `${avgCpu}% · ${ramPct}%` },
          ],
          alerts,
          rawMeta: { actionItems },
        });
      },
    },

    // 5. Portainer
    {
      type: "portainer",
      name: "Portainer",
      group: "Infra",
      icon: "layers",
      authKind: "api-key",
      defaultPort: 9443,
      defaultUrl: "",
      placeholderUrl: "https://server.example.com:9443",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "Access Token", type: "password", placeholder: "ptr_...", required: true },
        { key: "envId", label: "Environment ID (optional)", type: "text", placeholder: "Auto (1)" },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = { Accept: "application/json", "X-API-Key": String(conn?.config?.apiKey || "").trim() };
        const envId = String(conn?.config?.envId || "").trim();
        const reqs = [{ key: "endpoints", method: "GET", url: `${base}/api/endpoints`, headers }];
        if (envId) {
          reqs.push({
            key: "containers",
            method: "GET",
            url: `${base}/api/endpoints/${encodeURIComponent(envId)}/docker/containers/json?all=1`,
            headers,
            optional: true,
          });
        }
        return reqs;
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const epRes = getEntry(resMap, "endpoints");
        const cRes = getEntry(resMap, "containers");
        if (!epRes.ok && !cRes.ok) return downResult(conn, latencyMs, epRes.error || "Portainer unreachable");

        const containers = safeArr(cRes.json);
        const endpoints = safeArr(epRes.json);
        let running = 0;
        let total = 0;
        let unhealthy = 0;
        if (containers.length > 0) {
          total = containers.length;
          for (const c of containers) {
            if (String(c?.State || "").toLowerCase() === "running") running++;
            if (/unhealthy/i.test(String(c?.Status || ""))) unhealthy++;
          }
        } else if (endpoints.length > 0) {
          const snap = safeObj(safeArr(endpoints[0]?.Snapshots)[0]);
          running = num(snap.RunningContainerCount, 0);
          total = running + num(snap.StoppedContainerCount, 0);
          unhealthy = num(snap.UnhealthyContainerCount, 0);
        }

        const alerts =
          unhealthy > 0 ? [{ title: `${unhealthy} unhealthy container${unhealthy === 1 ? "" : "s"}`, severity: "warn" }] : [];
        const envId = String(conn?.config?.envId || endpoints[0]?.Id || "1");
        const actionItems = containers
          .slice()
          .sort((a, b) => {
            const score = (c) => (/unhealthy/i.test(String(c?.Status || "")) ? 0 : String(c?.State || "").toLowerCase() !== "running" ? 1 : 2);
            return score(a) - score(b);
          })
          .slice(0, 8)
          .map((c) => ({
            id: String(c.Id || c.id || ""),
            name: String(safeArr(c.Names)[0] || c.Name || c.Id || "").replace(/^\/+/, "").slice(0, 32),
            envId,
            status: String(c.State || "exited").toLowerCase(),
          }))
          .filter((x) => x.id);
        return makeResult(conn, latencyMs, {
          status: unhealthy > 0 ? "degraded" : "ok",
          stats: [
            { label: "Running", value: `${running}/${total}` },
            { label: "Unhealthy", value: String(unhealthy), tone: unhealthy > 0 ? "warn" : "ok" },
            { label: "Envs", value: String(endpoints.length || 1) },
          ],
          alerts,
          rawMeta: { envId, actionItems },
        });
      },
    },

    // 6. TrueNAS
    {
      type: "truenas",
      name: "TrueNAS",
      group: "Infra",
      icon: "hard-drive",
      authKind: "bearer",
      defaultPort: 443,
      defaultUrl: "",
      placeholderUrl: "https://truenas.local",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "API Key", type: "password", placeholder: "TrueNAS API key", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = {
          Accept: "application/json",
          Authorization: `Bearer ${String(conn?.config?.apiKey || "").trim()}`,
        };
        return [
          { key: "pools", method: "GET", url: `${base}/api/v2.0/pool`, headers },
          { key: "alerts", method: "GET", url: `${base}/api/v2.0/alert/list`, headers, optional: true },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const poolRes = getEntry(resMap, "pools");
        const alertRes = getEntry(resMap, "alerts");
        if (!poolRes.ok) return downResult(conn, latencyMs, poolRes.error || "TrueNAS unreachable");

        const pools = safeArr(poolRes.json);
        const healthyPools = pools.filter((p) => String(p?.status || "").toUpperCase() === "ONLINE" && p?.healthy !== false);
        const badPools = pools.filter((p) => !healthyPools.includes(p));
        const rawAlerts = safeArr(alertRes.json).filter((a) => a && !a.dismissed);

        const alerts = [
          ...badPools.map((p) => ({
            title: `Pool ${p.name || "?"} is ${p.status || "DEGRADED"}`,
            severity: "error",
          })),
          ...rawAlerts.slice(0, 6).map((a) => ({
            title: String(a.formatted || a.klass || "TrueNAS alert").slice(0, 120),
            severity: /CRITICAL|ERROR|ALERT/i.test(String(a.level || "")) ? "error" : "warn",
          })),
        ];

        const status = badPools.length > 0 || alerts.some((a) => a.severity === "error")
          ? "degraded"
          : rawAlerts.length > 0
          ? "degraded"
          : "ok";
        const actionItems = rawAlerts
          .slice(0, 8)
          .map((a) => ({
            id: String(a.uuid || a.id || ""),
            name: String(a.formatted || a.klass || "Alert").slice(0, 40),
            status: String(a.level || "WARN").toLowerCase(),
          }))
          .filter((x) => x.id);
        return makeResult(conn, latencyMs, {
          status,
          stats: [
            { label: "Pools", value: `${healthyPools.length}/${pools.length}`, tone: badPools.length > 0 ? "error" : "ok" },
            { label: "Alerts", value: String(rawAlerts.length), tone: rawAlerts.length > 0 ? "warn" : "ok" },
            { label: "Health", value: badPools.length > 0 ? "Degraded" : "Online", tone: badPools.length > 0 ? "error" : "ok" },
          ],
          alerts,
          rawMeta: { actionItems },
        });
      },
    },

    // 7. Syncthing
    {
      type: "syncthing",
      name: "Syncthing",
      group: "Infra",
      icon: "sync",
      authKind: "api-key",
      defaultPort: 8384,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:8384",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "API Key", type: "password", placeholder: "Settings → General → API Key", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = { Accept: "application/json", "X-API-Key": String(conn?.config?.apiKey || "").trim() };
        return [
          { key: "status", method: "GET", url: `${base}/rest/system/status`, headers },
          { key: "connections", method: "GET", url: `${base}/rest/system/connections`, headers, optional: true },
          { key: "completion", method: "GET", url: `${base}/rest/db/completion`, headers, optional: true },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const stRes = getEntry(resMap, "status");
        const connRes = getEntry(resMap, "connections");
        const compRes = getEntry(resMap, "completion");
        if (!stRes.ok) return downResult(conn, latencyMs, stRes.error || "Syncthing unreachable");

        const conns = safeObj(connRes.json?.connections);
        const peers = Object.values(conns);
        const connected = peers.filter((p) => p && p.connected === true).length;
        const pct = num(compRes.json?.completion, 100);
        const uptime = num(stRes.json?.uptime, 0);

        return makeResult(conn, latencyMs, {
          status: pct < 100 && peers.length > 0 ? "ok" : "ok",
          stats: [
            { label: "Peers", value: `${connected}/${peers.length}` },
            { label: "Sync", value: fmtPct(pct, 0), tone: pct >= 99.5 ? "ok" : "warn" },
            { label: "Uptime", value: fmtUptime(uptime) },
          ],
        });
      },
    },

    // 8. Pi-hole (v6 + v5 fallback + direct HTTP DNS Pause/Resume)
    {
      type: "pihole",
      name: "Pi-hole",
      group: "Network",
      icon: "shield",
      authKind: "pihole-auth",
      defaultPort: 80,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com",
      supportsDnsControl: true,
      fields: [
        { key: "password", label: "App Password / v5 Key", type: "password", placeholder: "Pi-hole v6 password or v5 API key" },
        { key: "version", label: "Version (optional)", type: "text", placeholder: "auto (v6 or v5)" },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const cfg = safeObj(conn?.config);
        const ver = String(cfg.version || "auto").trim().toLowerCase();
        const pwd = String(cfg.password || cfg.apiKey || "").trim();
        if (ver === "v5" || ver === "5") {
          const authQ = pwd ? `&auth=${encodeURIComponent(pwd)}` : "";
          return [{ key: "v5", method: "GET", url: `${base}/admin/api.php?summaryRaw${authQ}`, headers: { Accept: "application/json" } }];
        }
        const reqs = [];
        if (pwd) {
          reqs.push({
            key: "auth",
            method: "POST",
            url: `${base}/api/auth`,
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ password: pwd }),
            authStep: true,
            optional: true,
          });
        }
        const v5AuthQ = pwd ? `&auth=${encodeURIComponent(pwd)}` : "";
        reqs.push(
          {
            key: "summary",
            method: "GET",
            url: `${base}/api/stats/summary`,
            fallbackUrl: `${base}/admin/api.php?summaryRaw${v5AuthQ}`,
            headers: { Accept: "application/json" },
          },
          {
            key: "blocking",
            method: "GET",
            url: `${base}/api/dns/blocking`,
            headers: { Accept: "application/json" },
            optional: true,
          }
        );
        return reqs;
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const v5 = getEntry(resMap, "v5");
        const sum = getEntry(resMap, "summary");
        const blk = getEntry(resMap, "blocking");

        // Handle either v6 `/api/stats/summary` or v5 `summaryRaw` shape
        const src = sum.ok && sum.json ? sum.json : v5.ok && v5.json ? v5.json : null;
        if (!src) return downResult(conn, latencyMs, sum.error || v5.error || "Pi-hole unreachable");

        let queries = 0;
        let blockedPct = 0;
        let enabled = true;
        if (src.queries && typeof src.queries === "object") {
          // Pi-hole v6
          queries = num(src.queries.total, 0);
          blockedPct = num(src.queries.percent_blocked, 0);
          const bState = String(blk.json?.blocking || "enabled").toLowerCase();
          enabled = bState !== "disabled";
        } else {
          // Pi-hole v5
          queries = num(src.dns_queries_today, 0);
          blockedPct = num(src.ads_percentage_today, 0);
          enabled = String(src.status || "enabled").toLowerCase() !== "disabled";
        }

        const alerts = enabled ? [] : [{ title: "Pi-hole DNS blocking paused", severity: "warn" }];
        return makeResult(conn, latencyMs, {
          status: enabled ? "ok" : "degraded",
          stats: [
            { label: "Queries", value: fmtInt(queries) },
            { label: "Blocked", value: fmtPct(blockedPct, 1) },
            { label: "Status", value: enabled ? "Active" : "Paused", tone: enabled ? "ok" : "warn" },
          ],
          alerts,
          rawMeta: { dnsEnabled: enabled, queries, blockedPct, supportsDnsControl: true },
        });
      },
    },

    // 9. AdGuard Home (direct HTTP Pause/Resume)
    {
      type: "adguard",
      name: "AdGuard Home",
      group: "Network",
      icon: "shield",
      authKind: "basic",
      defaultPort: 3000,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:3000",
      supportsDnsControl: true,
      fields: [
        { key: "username", label: "Username", type: "text", placeholder: "admin", required: true },
        { key: "password", label: "Password", type: "password", placeholder: "Password", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const cfg = safeObj(conn?.config);
        const headers = { Accept: "application/json" };
        if (cfg.username || cfg.password) {
          headers.Authorization = `Basic ${encodeBase64(`${cfg.username || ""}:${cfg.password || ""}`)}`;
        }
        return [
          { key: "status", method: "GET", url: `${base}/control/status`, headers },
          { key: "stats", method: "GET", url: `${base}/control/stats`, headers, optional: true },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const stRes = getEntry(resMap, "status");
        const statRes = getEntry(resMap, "stats");
        if (!stRes.ok && !statRes.ok) return downResult(conn, latencyMs, stRes.error || "AdGuard Home unreachable");

        const enabled = stRes.json?.protection_enabled !== false;
        const queries = num(statRes.json?.num_dns_queries, 0);
        const blocked = num(statRes.json?.num_blocked_filtering, 0);
        const blockedPct = queries > 0 ? (blocked / queries) * 100 : 0;

        const alerts = enabled ? [] : [{ title: "AdGuard protection paused", severity: "warn" }];
        return makeResult(conn, latencyMs, {
          status: enabled ? "ok" : "degraded",
          stats: [
            { label: "Queries", value: fmtInt(queries) },
            { label: "Blocked", value: fmtPct(blockedPct, 1) },
            { label: "Protection", value: enabled ? "Active" : "Paused", tone: enabled ? "ok" : "warn" },
          ],
          alerts,
          rawMeta: { dnsEnabled: enabled, queries, blockedPct, supportsDnsControl: true },
        });
      },
    },

    // 10. Tailscale
    {
      type: "tailscale",
      name: "Tailscale",
      group: "Network",
      icon: "globe",
      authKind: "bearer",
      defaultPort: 443,
      defaultUrl: "https://api.tailscale.com",
      placeholderUrl: "https://api.tailscale.com",
      supportsDnsControl: false,
      fields: [
        { key: "tailnet", label: "Tailnet", type: "text", placeholder: "- (default) or domain", defaultValue: "-" },
        { key: "apiKey", label: "API Key", type: "password", placeholder: "tskey-api-...", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url, "https://api.tailscale.com");
        const tailnet = encodeURIComponent(String(conn?.config?.tailnet || "-").trim() || "-");
        const headers = {
          Accept: "application/json",
          Authorization: `Bearer ${String(conn?.config?.apiKey || "").trim()}`,
        };
        return [{ key: "devices", method: "GET", url: `${base}/api/v2/tailnet/${tailnet}/devices`, headers }];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const res = getEntry(resMap, "devices");
        if (!res.ok) return downResult(conn, latencyMs, res.error || "Tailscale API unreachable");

        const devices = safeArr(res.json?.devices);
        const nowMs = Date.now();
        let online = 0;
        let updates = 0;
        const expiringNames = [];
        for (const d of devices) {
          if (!d) continue;
          const lastSeenMs = d.lastSeen ? Date.parse(d.lastSeen) : 0;
          if (d.connectedToControl === true || (Number.isFinite(lastSeenMs) && nowMs - lastSeenMs < 5 * 60 * 1000)) {
            online++;
          }
          if (d.updateAvailable === true) updates++;
          if (!d.keyExpiryDisabled && d.expires) {
            const expMs = Date.parse(d.expires);
            if (Number.isFinite(expMs) && expMs - nowMs <= 14 * 86400000) {
              expiringNames.push(String(d.hostname || d.name || "device"));
            }
          }
        }
        const alerts = expiringNames.map((n) => ({ title: `Tailscale key expiring: ${n}`, severity: "warn" }));
        const primaryDevice = devices.find((d) => d && safeArr(d.addresses).length > 0) || null;
        const primaryIp = primaryDevice ? String(safeArr(primaryDevice.addresses)[0] || "") : "";
        return makeResult(conn, latencyMs, {
          status: expiringNames.length > 0 ? "degraded" : "ok",
          stats: [
            { label: "Online", value: `${online}/${devices.length}` },
            { label: "Updates", value: String(updates) },
            { label: "Expiring", value: String(expiringNames.length), tone: expiringNames.length > 0 ? "warn" : "ok" },
          ],
          alerts,
          rawMeta: { primaryIp, online, total: devices.length },
        });
      },
    },

    // 11. Jellyfin
    {
      type: "jellyfin",
      name: "Jellyfin",
      group: "Media",
      icon: "film",
      authKind: "api-key",
      defaultPort: 8096,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:8096",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "API Key", type: "password", placeholder: "Dashboard → API Keys", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = { Accept: "application/json", "X-Emby-Token": String(conn?.config?.apiKey || "").trim() };
        return [
          { key: "sessions", method: "GET", url: `${base}/Sessions`, headers },
          { key: "counts", method: "GET", url: `${base}/Items/Counts`, headers, optional: true },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const sessRes = getEntry(resMap, "sessions");
        const cntRes = getEntry(resMap, "counts");
        if (!sessRes.ok && !cntRes.ok) return downResult(conn, latencyMs, sessRes.error || "Jellyfin unreachable");

        const sessions = safeArr(sessRes.json);
        const activeStreams = sessions.filter((s) => s && s.NowPlayingItem).length;
        const movies = num(cntRes.json?.MovieCount, 0);
        const series = num(cntRes.json?.SeriesCount, 0);
        return makeResult(conn, latencyMs, {
          status: "ok",
          stats: [
            { label: "Streams", value: String(activeStreams), tone: activeStreams > 0 ? "ok" : "" },
            { label: "Movies", value: fmtInt(movies) },
            { label: "Series", value: fmtInt(series) },
          ],
        });
      },
    },

    // 12. Plex
    {
      type: "plex",
      name: "Plex",
      group: "Media",
      icon: "tv",
      authKind: "api-key",
      defaultPort: 32400,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:32400",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "X-Plex-Token", type: "password", placeholder: "Plex token", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = { Accept: "application/json", "X-Plex-Token": String(conn?.config?.apiKey || "").trim() };
        return [
          { key: "sessions", method: "GET", url: `${base}/status/sessions`, headers },
          { key: "sections", method: "GET", url: `${base}/library/sections`, headers, optional: true },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const sessRes = getEntry(resMap, "sessions");
        const secRes = getEntry(resMap, "sections");
        if (!sessRes.ok && !secRes.ok) return downResult(conn, latencyMs, sessRes.error || "Plex unreachable");

        const sessMeta = safeArr(sessRes.json?.MediaContainer?.Metadata);
        const streams = num(sessRes.json?.MediaContainer?.size, sessMeta.length);
        const transcoding = sessMeta.filter((m) => m && m.TranscodeSession).length;
        const libs = safeArr(secRes.json?.MediaContainer?.Directory).length;
        return makeResult(conn, latencyMs, {
          status: "ok",
          stats: [
            { label: "Streams", value: String(streams) },
            { label: "Libraries", value: String(libs) },
            { label: "Transcoding", value: String(transcoding) },
          ],
        });
      },
    },

    // 13. Immich (v2 + v1 fallback)
    {
      type: "immich",
      name: "Immich",
      group: "Media",
      icon: "camera",
      authKind: "api-key",
      defaultPort: 2283,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:2283",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "API Key", type: "password", placeholder: "Account Settings → API Keys", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = { Accept: "application/json", "x-api-key": String(conn?.config?.apiKey || "").trim() };
        return [
          {
            key: "stats",
            method: "GET",
            url: `${base}/api/server/statistics`,
            fallbackUrl: `${base}/api/server-info/statistics`,
            headers,
          },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const res = getEntry(resMap, "stats");
        if (!res.ok) return downResult(conn, latencyMs, res.error || "Immich unreachable");
        const j = safeObj(res.json);
        return makeResult(conn, latencyMs, {
          status: "ok",
          stats: [
            { label: "Photos", value: fmtInt(j.photos) },
            { label: "Videos", value: fmtInt(j.videos) },
            { label: "Storage", value: fmtBytes(j.usage) },
          ],
        });
      },
    },

    // 14. Audiobookshelf
    {
      type: "audiobookshelf",
      name: "Audiobookshelf",
      group: "Media",
      icon: "headphones",
      authKind: "bearer",
      defaultPort: 13378,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:13378",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "API Token", type: "password", placeholder: "Settings → Users → API Token", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = {
          Accept: "application/json",
          Authorization: `Bearer ${String(conn?.config?.apiKey || "").trim()}`,
        };
        return [
          { key: "progress", method: "GET", url: `${base}/api/me/items-in-progress`, headers },
          { key: "libraries", method: "GET", url: `${base}/api/libraries`, headers, optional: true },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const progRes = getEntry(resMap, "progress");
        const libRes = getEntry(resMap, "libraries");
        if (!progRes.ok && !libRes.ok) return downResult(conn, latencyMs, progRes.error || "Audiobookshelf unreachable");

        const items = safeArr(progRes.json?.libraryItems || progRes.json);
        const libs = safeArr(libRes.json?.libraries || libRes.json);
        const first = items[0] || null;
        const pct = first ? Math.round(num(first.progress, 0) * 100) : 0;
        const firstLibId = String(libs[0]?.id || "");
        return makeResult(conn, latencyMs, {
          status: "ok",
          stats: [
            { label: "Listening", value: String(items.length) },
            { label: "Current", value: first ? `${pct}%` : "—" },
            { label: "Libraries", value: String(libs.length) },
          ],
          rawMeta: { inProgressCount: items.length, librariesCount: libs.length, firstLibraryId: firstLibId },
        });
      },
    },

    // 15. Home Assistant
    {
      type: "homeassistant",
      name: "Home Assistant",
      group: "Home",
      icon: "home",
      authKind: "bearer",
      defaultPort: 8123,
      defaultUrl: "",
      placeholderUrl: "http://homeassistant.local:8123",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "Long-Lived Token", type: "password", placeholder: "eyJ...", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = {
          Accept: "application/json",
          Authorization: `Bearer ${String(conn?.config?.apiKey || "").trim()}`,
        };
        return [{ key: "states", method: "GET", url: `${base}/api/states`, headers }];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const res = getEntry(resMap, "states");
        if (!res.ok) return downResult(conn, latencyMs, res.error || "Home Assistant unreachable");
        const states = safeArr(res.json);
        const lights = states.filter((s) => String(s?.entity_id || "").startsWith("light."));
        const lightsOn = lights.filter((s) => String(s?.state || "").toLowerCase() === "on").length;
        const weather = states.find((s) => String(s?.entity_id || "").startsWith("weather."));
        const temp = weather?.attributes?.temperature;
        const unit = weather?.attributes?.temperature_unit || "°";
        const wxLabel = Number.isFinite(Number(temp)) ? `${Math.round(Number(temp))}${unit}` : weather?.state || "—";
        const pinned = safeArr(conn?.config?.pinnedEntities).map((x) => String(x || "").trim().toLowerCase());
        const controllable = states.filter((st) => /^(light|switch|scene)\./i.test(String(st?.entity_id || "")));
        const prioritized = controllable
          .slice()
          .sort((a, b) => {
            const aPin = pinned.includes(String(a.entity_id || "").toLowerCase()) ? 0 : 1;
            const bPin = pinned.includes(String(b.entity_id || "").toLowerCase()) ? 0 : 1;
            if (aPin !== bPin) return aPin - bPin;
            const aOn = String(a.state || "").toLowerCase() === "on" ? 0 : 1;
            const bOn = String(b.state || "").toLowerCase() === "on" ? 0 : 1;
            return aOn - bOn;
          })
          .slice(0, 6)
          .map((st) => ({
            id: String(st.entity_id || ""),
            domain: String(st.entity_id || "").split(".")[0],
            name: String(st.attributes?.friendly_name || st.entity_id || "").slice(0, 28),
            status: String(st.state || "off").toLowerCase(),
          }));
        return makeResult(conn, latencyMs, {
          status: "ok",
          stats: [
            { label: "Lights", value: `${lightsOn}/${lights.length}` },
            { label: "Weather", value: String(wxLabel) },
            { label: "Entities", value: fmtInt(states.length) },
          ],
          rawMeta: { lightsOn, lightsTotal: lights.length, entityCount: states.length, actionItems: prioritized },
        });
      },
    },

    // 16. Sonarr
    {
      type: "sonarr",
      name: "Sonarr",
      group: "Downloads",
      icon: "tv",
      authKind: "api-key",
      defaultPort: 8989,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:8989",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "API Key", type: "password", placeholder: "Settings → General → API Key", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = { Accept: "application/json", "X-Api-Key": String(conn?.config?.apiKey || "").trim() };
        return [
          { key: "series", method: "GET", url: `${base}/api/v3/series`, headers },
          { key: "queue", method: "GET", url: `${base}/api/v3/queue?pageSize=1`, headers, optional: true },
          { key: "health", method: "GET", url: `${base}/api/v3/health`, headers, optional: true },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const sRes = getEntry(resMap, "series");
        const qRes = getEntry(resMap, "queue");
        const hRes = getEntry(resMap, "health");
        if (!sRes.ok) return downResult(conn, latencyMs, sRes.error || "Sonarr unreachable");

        const seriesCount = safeArr(sRes.json).length;
        const queueCount = num(qRes.json?.totalRecords, safeArr(qRes.json?.records).length);
        const healthIssues = safeArr(hRes.json);
        const alerts = healthIssues.slice(0, 6).map((h) => ({
          title: `Sonarr: ${String(h?.message || h?.source || "Health warning").slice(0, 100)}`,
          severity: String(h?.type || "").toLowerCase() === "error" ? "error" : "warn",
        }));

        return makeResult(conn, latencyMs, {
          status: healthIssues.length > 0 ? "degraded" : "ok",
          stats: [
            { label: "Series", value: fmtInt(seriesCount) },
            { label: "Queue", value: String(queueCount) },
            { label: "Health", value: healthIssues.length > 0 ? `${healthIssues.length} warn` : "Clean", tone: healthIssues.length > 0 ? "warn" : "ok" },
          ],
          alerts,
        });
      },
    },

    // 17. Radarr
    {
      type: "radarr",
      name: "Radarr",
      group: "Downloads",
      icon: "film",
      authKind: "api-key",
      defaultPort: 7878,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:7878",
      supportsDnsControl: false,
      fields: [
        { key: "apiKey", label: "API Key", type: "password", placeholder: "Settings → General → API Key", required: true },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = { Accept: "application/json", "X-Api-Key": String(conn?.config?.apiKey || "").trim() };
        return [
          { key: "movies", method: "GET", url: `${base}/api/v3/movie`, headers },
          { key: "queue", method: "GET", url: `${base}/api/v3/queue?pageSize=1`, headers, optional: true },
          { key: "health", method: "GET", url: `${base}/api/v3/health`, headers, optional: true },
        ];
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const mRes = getEntry(resMap, "movies");
        const qRes = getEntry(resMap, "queue");
        const hRes = getEntry(resMap, "health");
        if (!mRes.ok) return downResult(conn, latencyMs, mRes.error || "Radarr unreachable");

        const movieCount = safeArr(mRes.json).length;
        const queueCount = num(qRes.json?.totalRecords, safeArr(qRes.json?.records).length);
        const healthIssues = safeArr(hRes.json);
        const alerts = healthIssues.slice(0, 6).map((h) => ({
          title: `Radarr: ${String(h?.message || h?.source || "Health warning").slice(0, 100)}`,
          severity: String(h?.type || "").toLowerCase() === "error" ? "error" : "warn",
        }));

        return makeResult(conn, latencyMs, {
          status: healthIssues.length > 0 ? "degraded" : "ok",
          stats: [
            { label: "Movies", value: fmtInt(movieCount) },
            { label: "Queue", value: String(queueCount) },
            { label: "Health", value: healthIssues.length > 0 ? `${healthIssues.length} warn` : "Clean", tone: healthIssues.length > 0 ? "warn" : "ok" },
          ],
          alerts,
        });
      },
    },

    // 18. qBittorrent
    {
      type: "qbittorrent",
      name: "qBittorrent",
      group: "Downloads",
      icon: "download",
      authKind: "qbit-login",
      defaultPort: 8080,
      defaultUrl: "",
      placeholderUrl: "http://server.example.com:8080",
      supportsDnsControl: false,
      fields: [
        { key: "username", label: "Username (optional)", type: "text", placeholder: "admin" },
        { key: "password", label: "Password (optional)", type: "password", placeholder: "Blank if LAN auth bypass" },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const cfg = safeObj(conn?.config);
        const reqs = [];
        if (cfg.username || cfg.password) {
          reqs.push({
            key: "login",
            method: "POST",
            url: `${base}/api/v2/auth/login`,
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: `username=${encodeURIComponent(String(cfg.username || ""))}&password=${encodeURIComponent(String(cfg.password || ""))}`,
            authStep: true,
            optional: true,
          });
        }
        reqs.push(
          { key: "transfer", method: "GET", url: `${base}/api/v2/transfer/info`, headers: { Accept: "application/json" } },
          { key: "active", method: "GET", url: `${base}/api/v2/torrents/info?filter=active`, headers: { Accept: "application/json" }, optional: true }
        );
        return reqs;
      },
      parseResponses(conn, resMap, latencyMs) {
        const auth = detectAuthFailure(resMap);
        if (auth) return authFailResult(conn, latencyMs, auth);
        const txRes = getEntry(resMap, "transfer");
        const actRes = getEntry(resMap, "active");
        if (!txRes.ok) return downResult(conn, latencyMs, txRes.error || "qBittorrent unreachable");
        const tx = safeObj(txRes.json);
        const activeCount = safeArr(actRes.json).length;
        return makeResult(conn, latencyMs, {
          status: "ok",
          stats: [
            { label: "Down", value: fmtSpeed(tx.dl_info_speed) },
            { label: "Up", value: fmtSpeed(tx.up_info_speed) },
            { label: "Active", value: String(activeCount) },
          ],
        });
      },
    },

    // 19. HTTP Ping / Generic Service Bookmark
    {
      type: "http-ping",
      name: "HTTP Ping",
      group: "Apps",
      icon: "plug",
      authKind: "optional-header",
      defaultPort: null,
      defaultUrl: "",
      placeholderUrl: "https://service.local",
      supportsDnsControl: false,
      fields: [
        { key: "headerName", label: "Header Name (optional)", type: "text", placeholder: "Authorization" },
        { key: "headerValue", label: "Header Value (optional)", type: "password", placeholder: "Bearer ..." },
      ],
      buildRequests(conn) {
        const base = cleanBaseUrl(conn?.url);
        if (!base) return [];
        const headers = {};
        const hName = String(conn?.config?.headerName || "").trim();
        const hVal = String(conn?.config?.headerValue || "").trim();
        if (hName && hVal) headers[hName] = hVal;
        return [{ key: "ping", method: "HEAD", fallbackMethod: "GET", url: base, headers }];
      },
      parseResponses(conn, resMap, latencyMs) {
        const res = getEntry(resMap, "ping");
        const st = Number(res.status || 0);
        const host = normalizeConnectorUrl(conn?.url).hostname || "host";
        if (st === 401 || st === 403) return authFailResult(conn, latencyMs, st);
        if (st >= 200 && st < 400) {
          return makeResult(conn, latencyMs, {
            status: "ok",
            stats: [
              { label: "HTTP", value: String(st), tone: "ok" },
              { label: "Latency", value: `${Math.round(num(latencyMs, 0))}ms` },
              { label: "Host", value: host },
            ],
          });
        }
        return makeResult(conn, latencyMs, {
          status: st >= 500 || st === 0 ? "down" : "degraded",
          error: st > 0 ? `HTTP ${st}` : res.error || "Unreachable",
          stats: [
            { label: "HTTP", value: st > 0 ? String(st) : "Down", tone: "error" },
            { label: "Latency", value: `${Math.round(num(latencyMs, 0))}ms` },
            { label: "Host", value: host },
          ],
          alerts: [{ title: `${conn?.name || host} returned ${st > 0 ? `HTTP ${st}` : "error"}`, severity: "error" }],
        });
      },
    },
  ];

  const HOMELAB_CONNECTORS_BY_TYPE = new Map(HOMELAB_CONNECTORS.map((c) => [c.type, c]));

  function getHomelabConnectorDef(type) {
    const key = String(type || "").trim().toLowerCase();
    return HOMELAB_CONNECTORS_BY_TYPE.get(key) || HOMELAB_CONNECTORS_BY_TYPE.get("http-ping");
  }

  // 1-click "Promote to Connector" matcher for Homelab-Apps.md Docker containers
  const DOCKER_MATCH_RULES = [
    [/uptime[\s_-]*kuma|kuma/i, "uptime-kuma"],
    [/beszel/i, "beszel"],
    [/netdata/i, "netdata"],
    [/proxmox|pve/i, "proxmox"],
    [/portainer/i, "portainer"],
    [/truenas/i, "truenas"],
    [/syncthing/i, "syncthing"],
    [/pi[\s_-]*hole|pihole/i, "pihole"],
    [/adguard/i, "adguard"],
    [/tailscale/i, "tailscale"],
    [/jellyfin/i, "jellyfin"],
    [/\bplex\b/i, "plex"],
    [/immich/i, "immich"],
    [/audiobookshelf|\babs\b/i, "audiobookshelf"],
    [/home[\s_-]*assistant|hass/i, "homeassistant"],
    [/sonarr/i, "sonarr"],
    [/radarr/i, "radarr"],
    [/qbittorrent|qbit/i, "qbittorrent"],
  ];

  function matchDockerAppToConnector(app) {
    const a = safeObj(app);
    const name = String(a.name || a.title || "").trim();
    const url = String(a.url || a.href || "").trim();
    const hay = `${name} ${url} ${String(a.image || "")}`;
    let matchedType = "http-ping";
    for (const [re, type] of DOCKER_MATCH_RULES) {
      if (re.test(hay)) {
        matchedType = type;
        break;
      }
    }
    const def = getHomelabConnectorDef(matchedType);
    const norm = normalizeConnectorUrl(url);
    return {
      type: def.type,
      name: name || def.name,
      group: def.group,
      url: norm.ok ? norm.url : def.defaultUrl || "",
      href: norm.ok ? norm.url : "",
      config: def.type === "uptime-kuma" ? { slug: "default" } : {},
    };
  }

  function collectHomelabIncidents(cache, vitals, connectors) {
    const cMap = safeObj(cache);
    const list = Array.isArray(connectors)
      ? connectors.filter((c) => c && c.id && c.enabled !== false)
      : Object.keys(cMap).map((id) => ({ id, name: id, type: "http-ping", enabled: true }));

    const incidents = [];
    const seen = new Set();

    const pushUnique = (inc) => {
      const k = `${inc.connectorId || "host"}|${String(inc.title || "").toLowerCase()}`;
      if (seen.has(k)) return;
      seen.add(k);
      incidents.push(inc);
    };

    for (const conn of list) {
      const entry = safeObj(cMap[conn.id]);
      const st = String(entry.status || "").toLowerCase();
      const name = String(conn.name || getHomelabConnectorDef(conn.type)?.name || conn.type);
      const rawAlerts = safeArr(entry.alerts);

      for (const al of rawAlerts) {
        if (!al || !al.title) continue;
        pushUnique({
          id: `${conn.id}:${al.title}`,
          title: String(al.title),
          detail: name,
          severity: al.severity === "error" ? "error" : "warn",
          connectorId: conn.id,
          connectorName: name,
          type: conn.type,
        });
      }

      if ((st === "down" || st === "auth") && rawAlerts.length === 0) {
        pushUnique({
          id: `${conn.id}:${st}`,
          title: st === "auth" ? `${name}: authentication failed` : `${name}: unreachable`,
          detail: String(entry.error || ""),
          severity: st === "down" ? "error" : "warn",
          connectorId: conn.id,
          connectorName: name,
          type: conn.type,
        });
      }
    }

    // Host vitals threshold alerts
    const v = safeObj(vitals);
    const cpuPct = num(v.cpuPct ?? v.cpu_pct ?? v.cpu, NaN);
    const ramPct = num(v.ramPct ?? v.ram_pct ?? v.mem_pct, NaN);
    const diskPct = num(v.diskPct ?? v.disk_pct, NaN);
    const hostName = String(v.host || v.hostname || "Server");

    if (Number.isFinite(cpuPct) && cpuPct >= 90) {
      pushUnique({
        id: "host:cpu",
        title: `${hostName} CPU at ${Math.round(cpuPct)}%`,
        detail: "Host Vitals",
        severity: cpuPct >= 96 ? "error" : "warn",
        connectorId: "",
        connectorName: hostName,
        type: "vitals",
      });
    }
    if (Number.isFinite(ramPct) && ramPct >= 92) {
      pushUnique({
        id: "host:ram",
        title: `${hostName} RAM at ${Math.round(ramPct)}%`,
        detail: "Host Vitals",
        severity: ramPct >= 97 ? "error" : "warn",
        connectorId: "",
        connectorName: hostName,
        type: "vitals",
      });
    }
    if (Number.isFinite(diskPct) && diskPct >= 90) {
      pushUnique({
        id: "host:disk",
        title: `${hostName} Disk at ${Math.round(diskPct)}%`,
        detail: "Host Vitals",
        severity: diskPct >= 95 ? "error" : "warn",
        connectorId: "",
        connectorName: hostName,
        type: "vitals",
      });
    }

    incidents.sort((a, b) => {
      if (a.severity !== b.severity) return a.severity === "error" ? -1 : 1;
      return String(a.title).localeCompare(String(b.title));
    });

    return incidents;
  }

  function mergeHomelabSources(cache, vitals, snapshots, connectors) {
    const cMap = safeObj(cache);
    const snap = safeObj(snapshots);
    const enabledConns = safeArr(connectors).filter((c) => c && c.id && c.enabled !== false);

    const services = [];
    let ok = 0;
    let degraded = 0;
    let down = 0;
    let auth = 0;
    let latencySum = 0;
    let latencyCount = 0;

    let liveVitals = null;
    let liveVitalsTs = 0;
    let livePihole = null;
    let liveHa = null;
    let liveAbs = null;

    for (const conn of enabledConns) {
      const def = getHomelabConnectorDef(conn.type);
      const cached = safeObj(cMap[conn.id]);
      const st = ["ok", "degraded", "down", "auth"].includes(cached.status) ? cached.status : "unknown";
      if (st === "ok") ok++;
      else if (st === "degraded") degraded++;
      else if (st === "down") down++;
      else if (st === "auth") auth++;

      if (Number.isFinite(Number(cached.latencyMs)) && Number(cached.latencyMs) > 0) {
        latencySum += Number(cached.latencyMs);
        latencyCount++;
      }

      const fetchedAt = num(cached.fetchedAt, 0);
      const isStale = Boolean(cached.error && safeArr(cached.stats).length > 0);
      if (cached.rawMeta?.vitals && fetchedAt >= liveVitalsTs) {
        liveVitals = cached.rawMeta.vitals;
        liveVitalsTs = fetchedAt;
      }
      if ((conn.type === "pihole" || conn.type === "adguard") && cached.rawMeta) {
        livePihole = { connector: conn, ...cached.rawMeta, fetchedAt };
      }
      if (conn.type === "homeassistant" && cached.rawMeta) {
        liveHa = { connector: conn, ...cached.rawMeta, fetchedAt };
      }
      if (conn.type === "audiobookshelf" && cached.rawMeta) {
        liveAbs = { connector: conn, ...cached.rawMeta, fetchedAt };
      }

      services.push({
        id: conn.id,
        type: def.type,
        name: String(conn.name || def.name),
        group: String(conn.group || def.group),
        icon: def.icon,
        url: String(conn.url || ""),
        href: String(conn.href || conn.url || ""),
        pinnedToHome: Boolean(conn.pinnedToHome),
        supportsDnsControl: Boolean(def.supportsDnsControl),
        status: st,
        latencyMs: num(cached.latencyMs, 0),
        fetchedAt,
        lastOkAt: num(cached.lastOkAt, 0),
        stale: isStale,
        error: String(cached.error || ""),
        stats: safeArr(cached.stats),
        alerts: safeArr(cached.alerts),
        rawMeta: cached.rawMeta || null,
      });
    }

    // Prefer fresher live Beszel/Netdata vitals if snapshot vitals are missing or older
    const snapVitals = vitals && typeof vitals === "object" ? vitals : snap.vitals || null;
    const snapTs = snapVitals?.timestamp ? Date.parse(snapVitals.timestamp) : 0;
    const mergedVitals =
      liveVitals && (!snapVitals || (liveVitalsTs > 0 && liveVitalsTs >= (Number.isFinite(snapTs) ? snapTs : 0)))
        ? Object.assign({}, snapVitals || {}, liveVitals)
        : snapVitals;

    const incidents = collectHomelabIncidents(cMap, mergedVitals, enabledConns);

    return {
      services,
      vitals: mergedVitals,
      incidents,
      summary: {
        total: services.length,
        ok,
        degraded,
        down,
        auth,
        avgLatencyMs: latencyCount > 0 ? Math.round(latencySum / latencyCount) : 0,
      },
      hasLiveVitals: Boolean(liveVitals),
      pihole: livePihole || snap.pihole || null,
      homeAssistant: liveHa || snap.homeAssistant || null,
      audiobookshelf: liveAbs || snap.audiobookshelf || null,
    };
  }

  // ==========================================================================
  // WAVE 23: DECLARATIVE 1-TAP / 2-TAP ACTIONS ON ALL 19 CONNECTORS
  // + 3-TIER HIERARCHICAL LAZY POLLING PLANNER & SECRET KEY LIST
  // ==========================================================================

  const HOMELAB_SECRET_KEYS = ["apiKey", "password", "token", "headerValue"];

  const HOMELAB_POLL_TIERS = {
    ACTIVE_HOMELAB: 0,
    PINNED_HOME: 1,
    IDLE: 2,
  };

  const HOMELAB_CONNECTOR_ACTIONS = {
    "uptime-kuma": [
      { id: "probe-now", label: "Probe Now", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
      { id: "copy-summary", label: "Copy Summary", icon: "copy", scope: "service", confirm: "1tap", kind: "copy" },
    ],
    beszel: [
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
      { id: "copy-snapshot", label: "Copy Vitals", icon: "copy", scope: "service", confirm: "1tap", kind: "copy" },
    ],
    netdata: [
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
      { id: "copy-snapshot", label: "Copy Vitals", icon: "copy", scope: "service", confirm: "1tap", kind: "copy" },
    ],
    proxmox: [
      { id: "start-guest", label: "Start", icon: "play", scope: "item", confirm: "1tap", kind: "http" },
      { id: "reboot-guest", label: "Reboot", icon: "rotate-cw", scope: "item", confirm: "2tap", danger: true, kind: "http" },
      { id: "shutdown-guest", label: "Shutdown", icon: "power", scope: "item", confirm: "2tap", danger: true, kind: "http" },
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
    ],
    portainer: [
      { id: "start-container", label: "Start", icon: "play", scope: "item", confirm: "1tap", kind: "http" },
      { id: "restart-container", label: "Restart", icon: "rotate-cw", scope: "item", confirm: "2tap", danger: true, kind: "http" },
      { id: "stop-container", label: "Stop", icon: "power", scope: "item", confirm: "2tap", danger: true, kind: "http" },
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
    ],
    truenas: [
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
      { id: "dismiss-alert", label: "Dismiss Alert", icon: "check", scope: "item", confirm: "2tap", kind: "http" },
    ],
    syncthing: [
      { id: "rescan-all", label: "Rescan", icon: "sync", scope: "service", confirm: "1tap", kind: "http" },
      { id: "toggle-folder-pause", label: "Pause Folder", icon: "pause", scope: "item", confirm: "2tap", kind: "http" },
    ],
    pihole: [
      { id: "pause-dns", label: "Pause 5m", icon: "pause", scope: "service", confirm: "2tap", kind: "http", whenDns: "on" },
      { id: "resume-dns", label: "Resume DNS", icon: "play", scope: "service", confirm: "1tap", kind: "http", whenDns: "off" },
      { id: "update-gravity", label: "Gravity", icon: "rotate-cw", scope: "service", confirm: "2tap", kind: "http" },
    ],
    adguard: [
      { id: "pause-dns", label: "Pause 5m", icon: "pause", scope: "service", confirm: "2tap", kind: "http", whenDns: "on" },
      { id: "resume-dns", label: "Resume DNS", icon: "play", scope: "service", confirm: "1tap", kind: "http", whenDns: "off" },
      { id: "refresh-filters", label: "Refresh Lists", icon: "rotate-cw", scope: "service", confirm: "1tap", kind: "http" },
    ],
    tailscale: [
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
      { id: "copy-ip", label: "Copy IP", icon: "copy", scope: "service", confirm: "1tap", kind: "copy" },
    ],
    jellyfin: [
      { id: "scan-libraries", label: "Scan Library", icon: "rotate-cw", scope: "service", confirm: "1tap", kind: "http" },
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
    ],
    plex: [
      { id: "scan-libraries", label: "Scan Library", icon: "rotate-cw", scope: "service", confirm: "1tap", kind: "http" },
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
    ],
    immich: [
      { id: "scan-library", label: "Scan Library", icon: "rotate-cw", scope: "service", confirm: "1tap", kind: "http" },
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
    ],
    audiobookshelf: [
      { id: "scan-library", label: "Scan Library", icon: "rotate-cw", scope: "service", confirm: "1tap", kind: "http" },
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
    ],
    homeassistant: [
      { id: "toggle-entity", label: "Toggle", icon: "power", scope: "item", confirm: "1tap", kind: "http" },
      { id: "refresh", label: "Refresh", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
    ],
    sonarr: [
      { id: "rss-sync", label: "RSS Sync", icon: "sync", scope: "service", confirm: "1tap", kind: "http" },
      { id: "search-missing", label: "Search Missing", icon: "search", scope: "service", confirm: "1tap", kind: "http" },
    ],
    radarr: [
      { id: "rss-sync", label: "RSS Sync", icon: "sync", scope: "service", confirm: "1tap", kind: "http" },
      { id: "search-missing", label: "Search Missing", icon: "search", scope: "service", confirm: "1tap", kind: "http" },
    ],
    qbittorrent: [
      { id: "resume-all", label: "Resume All", icon: "play", scope: "service", confirm: "1tap", kind: "http" },
      { id: "pause-all", label: "Pause All", icon: "pause", scope: "service", confirm: "2tap", danger: true, kind: "http" },
      { id: "toggle-alt-speed", label: "Alt Speed", icon: "sliders", scope: "service", confirm: "1tap", kind: "http" },
    ],
    "http-ping": [
      { id: "probe-now", label: "Live Probe", icon: "sync", scope: "service", confirm: "1tap", kind: "refresh" },
      { id: "copy-url", label: "Copy URL", icon: "copy", scope: "service", confirm: "1tap", kind: "copy" },
    ],
  };

  function getHomelabConnectorActions(type, cacheEntry = null) {
    const key = String(type || "http-ping").trim().toLowerCase();
    const list = HOMELAB_CONNECTOR_ACTIONS[key] || HOMELAB_CONNECTOR_ACTIONS["http-ping"];
    const meta = safeObj(cacheEntry?.rawMeta);
    const dnsOn = meta.dnsEnabled !== false && meta.blockingEnabled !== false && meta.protectionEnabled !== false && cacheEntry?.status !== "degraded";
    return list
      .filter((a) => {
        if (a.whenDns === "on") return dnsOn;
        if (a.whenDns === "off") return !dnsOn;
        return true;
      })
      .map((a) => Object.assign({}, a));
  }

  function buildHomelabActionRequest(conn, actionId, params = {}, session = {}) {
    const c = safeObj(conn);
    const p = safeObj(params);
    const cfg = safeObj(c.config);
    const sess = safeObj(session);
    const type = String(c.type || "http-ping").trim().toLowerCase();
    const act = String(actionId || "").trim().toLowerCase();
    const def = getHomelabConnectorDef(type);
    const base = cleanBaseUrl(c.url, def?.defaultUrl || "");

    const actions = HOMELAB_CONNECTOR_ACTIONS[type] || HOMELAB_CONNECTOR_ACTIONS["http-ping"];
    const spec = actions.find((a) => a.id === act) || null;
    if (!spec) return { ok: false, error: `Unknown action "${act}" for ${type}` };

    if (spec.kind === "refresh") {
      return { ok: true, kind: "refresh", actionId: act, successLabel: `${c.name || def.name} refreshed` };
    }

    if (spec.kind === "copy") {
      let copyText = base || String(c.url || "");
      const meta = safeObj(p.rawMeta);
      const stats = safeArr(p.stats);
      if (act === "copy-ip") {
        copyText = String(meta.primaryIp || base || "");
      } else if (act === "copy-summary" || act === "copy-snapshot") {
        const statLine = stats.map((st) => `${st.label}: ${st.value}`).join(" · ");
        copyText = `${c.name || def.name} — ${statLine || "Online"}`;
      }
      return { ok: true, kind: "copy", actionId: act, copyText, successLabel: `Copied ${spec.label.toLowerCase()}` };
    }

    if (!base) return { ok: false, error: "Connector URL missing" };

    // Build authenticated HTTP mutation for every connector
    if (type === "portainer") {
      const envId = encodeURIComponent(String(p.envId || cfg.envId || "1"));
      const cid = encodeURIComponent(String(p.targetId || p.id || ""));
      if (!cid) return { ok: false, error: "Select a container target first" };
      const op = act === "start-container" ? "start" : act === "stop-container" ? "stop" : "restart";
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: {
          method: "POST",
          url: `${base}/api/endpoints/${envId}/docker/containers/${cid}/${op}`,
          headers: { Accept: "application/json", "X-API-Key": String(cfg.apiKey || "").trim() },
        },
        successLabel: `Container ${op} requested`,
      };
    }

    if (type === "proxmox") {
      const node = encodeURIComponent(String(p.node || "pve"));
      const gType = encodeURIComponent(String(p.guestType || "qemu"));
      const vmid = encodeURIComponent(String(p.targetId || p.id || ""));
      if (!vmid) return { ok: false, error: "Select a VM/LXC target first" };
      const op = act === "start-guest" ? "start" : act === "shutdown-guest" ? "shutdown" : "reboot";
      const rawTok = String(cfg.apiKey || "").trim();
      const authVal = /^PVEAPIToken=/i.test(rawTok) ? rawTok : `PVEAPIToken=${rawTok}`;
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: {
          method: "POST",
          url: `${base}/api2/json/nodes/${node}/${gType}/${vmid}/status/${op}`,
          headers: { Accept: "application/json", Authorization: authVal },
        },
        successLabel: `Guest ${vmid} ${op} sent`,
      };
    }

    if (type === "homeassistant") {
      const entityId = String(p.targetId || p.entityId || p.id || "").trim();
      if (!entityId || !entityId.includes(".")) return { ok: false, error: "Select an entity first" };
      const domain = entityId.split(".")[0];
      const service = domain === "scene" ? "turn_on" : "toggle";
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: {
          method: "POST",
          url: `${base}/api/services/${encodeURIComponent(domain)}/${service}`,
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${String(cfg.apiKey || "").trim()}`,
          },
          body: JSON.stringify({ entity_id: entityId }),
        },
        successLabel: domain === "scene" ? `Activated ${entityId}` : `Toggled ${entityId}`,
      };
    }

    if (type === "qbittorrent") {
      const authSteps = [];
      if (cfg.username || cfg.password) {
        authSteps.push({
          key: "login",
          method: "POST",
          url: `${base}/api/v2/auth/login`,
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          body: `username=${encodeURIComponent(String(cfg.username || ""))}&password=${encodeURIComponent(String(cfg.password || ""))}`,
          authStep: true,
        });
      }
      const hdrs = { "Content-Type": "application/x-www-form-urlencoded" };
      if (sess.cookie) hdrs.Cookie = sess.cookie;
      if (act === "toggle-alt-speed") {
        return {
          ok: true,
          kind: "http",
          actionId: act,
          authSteps,
          request: { method: "POST", url: `${base}/api/v2/transfer/toggleSpeedLimitsMode`, headers: hdrs },
          successLabel: "Toggled qBittorrent Alt Speed",
        };
      }
      const isResume = act === "resume-all";
      return {
        ok: true,
        kind: "http",
        actionId: act,
        authSteps,
        request: {
          method: "POST",
          url: `${base}/api/v2/torrents/${isResume ? "resume" : "pause"}`,
          fallbackUrl: `${base}/api/v2/torrents/${isResume ? "start" : "stop"}`,
          headers: hdrs,
          body: "hashes=all",
        },
        successLabel: isResume ? "Resumed all torrents" : "Paused all torrents",
      };
    }

    if (type === "sonarr" || type === "radarr") {
      const cmdName =
        act === "rss-sync"
          ? "RssSync"
          : type === "sonarr"
          ? "MissingEpisodeSearch"
          : "MissingMoviesSearch";
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: {
          method: "POST",
          url: `${base}/api/v3/command`,
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "X-Api-Key": String(cfg.apiKey || "").trim(),
          },
          body: JSON.stringify({ name: cmdName }),
        },
        successLabel: `${def.name} ${act === "rss-sync" ? "RSS sync" : "missing search"} started`,
      };
    }

    if (type === "syncthing") {
      const hdrs = { Accept: "application/json", "X-API-Key": String(cfg.apiKey || "").trim() };
      if (act === "toggle-folder-pause") {
        const fid = encodeURIComponent(String(p.targetId || p.folderId || ""));
        if (!fid) return { ok: false, error: "Select a Syncthing folder first" };
        const paused = p.paused !== undefined ? Boolean(p.paused) : true;
        return {
          ok: true,
          kind: "http",
          actionId: act,
          request: {
            method: "PATCH",
            url: `${base}/rest/config/folders/${fid}`,
            headers: Object.assign({ "Content-Type": "application/json" }, hdrs),
            body: JSON.stringify({ paused }),
          },
          successLabel: paused ? "Folder paused" : "Folder resumed",
        };
      }
      const q = p.folderId ? `?folder=${encodeURIComponent(String(p.folderId))}` : "";
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: { method: "POST", url: `${base}/rest/db/scan${q}`, headers: hdrs },
        successLabel: "Syncthing rescan triggered",
      };
    }

    if (type === "jellyfin") {
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: {
          method: "POST",
          url: `${base}/Library/Refresh`,
          headers: { Accept: "application/json", "X-Emby-Token": String(cfg.apiKey || "").trim() },
        },
        successLabel: "Jellyfin library scan started",
      };
    }

    if (type === "plex") {
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: {
          method: "GET",
          url: `${base}/library/sections/all/refresh`,
          headers: { Accept: "application/json", "X-Plex-Token": String(cfg.apiKey || "").trim() },
        },
        successLabel: "Plex library scan started",
      };
    }

    if (type === "immich") {
      const libId = encodeURIComponent(String(p.libraryId || p.targetId || "all"));
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: {
          method: "POST",
          url: `${base}/api/libraries/${libId}/scan`,
          headers: { Accept: "application/json", "x-api-key": String(cfg.apiKey || "").trim() },
        },
        successLabel: "Immich library scan requested",
      };
    }

    if (type === "audiobookshelf") {
      const libId = encodeURIComponent(String(p.libraryId || p.targetId || p.rawMeta?.firstLibraryId || ""));
      if (!libId) return { ok: false, error: "Refresh Audiobookshelf first to discover library ID" };
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: {
          method: "POST",
          url: `${base}/api/libraries/${libId}/scan`,
          headers: { Accept: "application/json", Authorization: `Bearer ${String(cfg.apiKey || "").trim()}` },
        },
        successLabel: "Audiobookshelf library scan started",
      };
    }

    if (type === "truenas") {
      const uuid = String(p.targetId || p.uuid || p.id || "").trim();
      if (!uuid) return { ok: false, error: "Select an alert to dismiss" };
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: {
          method: "POST",
          url: `${base}/api/v2.0/alert/dismiss`,
          headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            Authorization: `Bearer ${String(cfg.apiKey || "").trim()}`,
          },
          body: JSON.stringify(uuid),
        },
        successLabel: "TrueNAS alert dismissed",
      };
    }

    if (type === "pihole") {
      const token = String(cfg.apiKey || cfg.password || "").trim();
      const ver = String(cfg.version || "auto").trim().toLowerCase();
      const authSteps = [];
      if (ver !== "5" && ver !== "v5" && token) {
        authSteps.push({
          key: "auth",
          method: "POST",
          url: `${base}/api/auth`,
          headers: { Accept: "application/json", "Content-Type": "application/json" },
          body: JSON.stringify({ password: token }),
          authStep: true,
          optional: true,
        });
      }
      if (act === "update-gravity") {
        return {
          ok: true,
          kind: "http",
          actionId: act,
          authSteps,
          request: {
            method: "POST",
            url: `${base}/api/action/gravity`,
            headers: Object.assign({ Accept: "application/json" }, sess.sid ? { "X-FTL-SID": sess.sid } : {}),
          },
          successLabel: "Pi-hole gravity update triggered",
        };
      }
      const wantEnable = act === "resume-dns";
      const timerSec = Math.max(0, Number(p.seconds) || 300);
      const authQ = token ? `&auth=${encodeURIComponent(token)}` : "";
      const v5Url = `${base}/admin/api.php?${wantEnable ? "enable" : `disable=${timerSec}`}${authQ}`;
      if (ver === "5" || ver === "v5") {
        return {
          ok: true,
          kind: "http",
          actionId: act,
          request: { method: "GET", url: v5Url, headers: { Accept: "application/json" } },
          optimisticPatch: { dnsEnabled: wantEnable },
          successLabel: wantEnable ? "Pi-hole DNS resumed" : `Pi-hole DNS paused (${Math.round(timerSec / 60)}m)`,
        };
      }
      return {
        ok: true,
        kind: "http",
        actionId: act,
        authSteps,
        request: {
          method: "POST",
          url: `${base}/api/dns/blocking`,
          fallbackUrl: v5Url,
          fallbackMethod: "GET",
          headers: Object.assign(
            { Accept: "application/json", "Content-Type": "application/json" },
            sess.sid ? { "X-FTL-SID": sess.sid } : {}
          ),
          body: JSON.stringify(wantEnable ? { blocking: true } : { blocking: false, timer: timerSec }),
        },
        optimisticPatch: { dnsEnabled: wantEnable },
        successLabel: wantEnable ? "Pi-hole DNS resumed" : `Pi-hole DNS paused (${Math.round(timerSec / 60)}m)`,
      };
    }

    if (type === "adguard") {
      const headers = { Accept: "application/json", "Content-Type": "application/json" };
      if (cfg.username || cfg.password) {
        headers.Authorization = `Basic ${encodeBase64(`${cfg.username || ""}:${cfg.password || ""}`)}`;
      }
      if (act === "refresh-filters") {
        return {
          ok: true,
          kind: "http",
          actionId: act,
          request: {
            method: "POST",
            url: `${base}/control/filtering/refresh`,
            headers,
            body: JSON.stringify({ whitelist: false }),
          },
          successLabel: "AdGuard filter lists refreshed",
        };
      }
      const wantEnable = act === "resume-dns";
      const timerSec = Math.max(0, Number(p.seconds) || 300);
      return {
        ok: true,
        kind: "http",
        actionId: act,
        request: {
          method: "POST",
          url: `${base}/control/protection`,
          fallbackUrl: `${base}/control/dns_config`,
          fallbackBody: JSON.stringify({ protection_enabled: wantEnable }),
          headers,
          body: JSON.stringify(wantEnable ? { enabled: true } : { enabled: false, duration: timerSec * 1000 }),
        },
        optimisticPatch: { dnsEnabled: wantEnable },
        successLabel: wantEnable ? "AdGuard protection resumed" : `AdGuard paused (${Math.round(timerSec / 60)}m)`,
      };
    }

    return { ok: false, error: `Unsupported action ${act} on ${type}` };
  }

  // Attach declarative actions + buildActionRequest directly onto each of the 19 connector defs
  for (const def of HOMELAB_CONNECTORS) {
    def.actions = HOMELAB_CONNECTOR_ACTIONS[def.type] || HOMELAB_CONNECTOR_ACTIONS["http-ping"];
    def.buildActionRequest = (conn, actionId, params, session) =>
      buildHomelabActionRequest(Object.assign({ type: def.type }, conn || {}), actionId, params, session);
  }

  function resolveHomelabPollPlan(tier, connectors, cache = {}, opts = {}) {
    const t = Number(tier);
    const pollMin = Number(opts.pollIntervalMin ?? 5);
    const force = Boolean(opts.force);
    const now = Number(opts.now) || Date.now();
    const isHidden = Boolean(opts.documentHidden);

    // Tier 2 (or hidden window, or polling disabled when not forced): strictly 0 targets & 0 timer
    if (isHidden || t === HOMELAB_POLL_TIERS.IDLE || (t !== HOMELAB_POLL_TIERS.ACTIVE_HOMELAB && t !== HOMELAB_POLL_TIERS.PINNED_HOME)) {
      return { tier: HOMELAB_POLL_TIERS.IDLE, targets: [], intervalMs: 0, shouldArmTimer: false, concurrency: 0 };
    }
    if (!force && (!Number.isFinite(pollMin) || pollMin <= 0)) {
      return { tier: t, targets: [], intervalMs: 0, shouldArmTimer: false, concurrency: 0 };
    }

    const enabled = safeArr(connectors).filter((c) => c && c.id && c.enabled !== false && (c.url || c.type === "tailscale"));
    if (enabled.length === 0) {
      return { tier: t, targets: [], intervalMs: 0, shouldArmTimer: false, concurrency: 0 };
    }

    const cMap = safeObj(cache);
    const baseTtlMs = Math.max(60 * 1000, (Number.isFinite(pollMin) && pollMin > 0 ? pollMin : 5) * 60 * 1000);

    if (t === HOMELAB_POLL_TIERS.PINNED_HOME) {
      // Tier 1: ONLY pinned connectors (or fallback to first 1 vitals connector), hard cap <= 3, relaxed 2x TTL (min 5m)
      const pinned = enabled.filter((c) => Boolean(c.pinnedToHome));
      let scoped = pinned.slice(0, 3);
      if (scoped.length === 0) {
        const vitalsFirst = enabled.find((c) => c.type === "beszel" || c.type === "netdata" || c.type === "proxmox") || enabled[0];
        scoped = vitalsFirst ? [vitalsFirst] : [];
      }
      const tier1TtlMs = Math.max(5 * 60 * 1000, baseTtlMs * 2);
      const due = scoped.filter((conn) => {
        if (force) return true;
        const prev = cMap[conn.id];
        const age = prev && Number.isFinite(Number(prev.fetchedAt)) ? now - Number(prev.fetchedAt) : Infinity;
        return !(prev && age < tier1TtlMs && (prev.status === "ok" || prev.status === "degraded"));
      });
      return {
        tier: HOMELAB_POLL_TIERS.PINNED_HOME,
        targets: due,
        intervalMs: tier1TtlMs,
        shouldArmTimer: true,
        concurrency: Math.min(3, Math.max(1, due.length)),
      };
    }

    // Tier 0: Active Homelab view — all enabled connectors, standard TTL, concurrency cap 4
    const due = enabled.filter((conn) => {
      if (force) return true;
      const prev = cMap[conn.id];
      const age = prev && Number.isFinite(Number(prev.fetchedAt)) ? now - Number(prev.fetchedAt) : Infinity;
      return !(prev && age < baseTtlMs && (prev.status === "ok" || prev.status === "degraded"));
    });
    return {
      tier: HOMELAB_POLL_TIERS.ACTIVE_HOMELAB,
      targets: due,
      intervalMs: baseTtlMs,
      shouldArmTimer: true,
      concurrency: Math.min(4, Math.max(1, due.length)),
    };
  }

  Object.assign(CORE, {
    HOMELAB_CONNECTOR_GROUPS,
    HOMELAB_CONNECTORS,
    HOMELAB_CONNECTORS_BY_TYPE,
    HOMELAB_CONNECTOR_ACTIONS,
    HOMELAB_SECRET_KEYS,
    HOMELAB_POLL_TIERS,
    getHomelabConnectorDef,
    getHomelabConnectorActions,
    buildHomelabActionRequest,
    resolveHomelabPollPlan,
    normalizeConnectorUrl,
    matchDockerAppToConnector,
    collectHomelabIncidents,
    mergeHomelabSources,
    scrubConnectorSecrets,
  });
})();
