/* ==========================================================================
 * THE ATELIER — Studio Spaces: Homelab Services & Email Inbox Triage
 * Module: src/js/12g-view-studio-homelab-email.js
 * ==========================================================================
 *
 * Responsibility:
 *   1. Synced Homelab Telemetry Bundle & Formatting Helpers:
 *        getSyncedHomelabBundle (shared with 08b Canvas & 11 Library),
 *        pickHomelabAppIcon, formatHomelabUptime,
 *        formatHomelabTimestamp (shared with 12b Memos),
 *        humanizeNetdataAlarmName
 *   2. Legacy Synced-Stream Memo Helpers:
 *        updateMemoItem, deleteMemoItem
 *   3. Email Inbox Triage Space (Tri-Source + 4-Provider Connect Guide):
 *        _resolveEmailTriageItems (shared with 08b Canvas),
 *        _formatEmailRelativeTime, renderEmailTriage
 *   4. Homelab Services & Ecosystem Ops Space:
 *        renderEcosystem (19-connector Live Ops Cards/List, Incident Strip,
 *        Sync Health status, Home Assistant & Vitals telemetry, Social/MCP links)
 *
 * Load Order:
 *   Concatenated by build.mjs after 12f-view-studio-bookmarks.js and before
 *   13-view-reader.js. Attaches methods onto AtelierStudioView.prototype
 *   (defined in 07-view-studio-shell.js).
 *
 * Dependencies:
 *   - AtelierStudioView (07-view-studio-shell.js)
 *   - CORE homelab & email engines (02p-homelab-connectors-core.js,
 *     02q-email-triage-core.js, 03f-homelab-runtime.js)
 *   - Guided setup & icons (01b-icons.js, 03j-space-guided-setup.js)
 * ========================================================================== */

(function registerStudioHomelabEmailMethods() {
  class _StudioHomelabEmailMethods {
  getSyncedHomelabBundle(data) {
    if (!this._syncedJsonCache) {
      this._syncedJsonCache = {
        homelabVitals: null,
        homeAssistant: null,
        audiobooks: null,
        loadedAt: 0,
        loading: false,
        digest: "",
      };
    }
    const cache = this._syncedJsonCache;
    const now = Date.now();
    const adapter = this.app?.vault?.adapter;
    if (adapter && !cache.loading && (cache.loadedAt === 0 || now - cache.loadedAt > 12000)) {
      cache.loading = true;
      const readOptJson = async (relPath) => {
        try {
          const exists = typeof adapter.exists === "function" ? await adapter.exists(relPath) : false;
          if (!exists) return null;
          const raw = await adapter.read(relPath);
          if (!raw || !raw.trim()) return null;
          return JSON.parse(raw);
        } catch (_) {
          return null;
        }
      };
      Promise.all([
        readOptJson("3-resources/Integrations/Synced/homelab-vitals.json"),
        readOptJson("3-resources/Integrations/Synced/homeassistant-state.json"),
        readOptJson("3-resources/Integrations/Synced/audiobooks-state.json"),
      ])
        .then(([vit, ha, abs]) => {
          cache.loadedAt = Date.now();
          cache.loading = false;
          const nextDigest = JSON.stringify([
            vit?.synced_at || vit?.cpu_pct || 0,
            ha?.synced_at || ha?.entities_count || 0,
            abs?.synced_at || (abs?.in_progress?.length || 0),
          ]);
          const changed = nextDigest !== cache.digest && Boolean(vit || ha || abs);
          cache.homelabVitals = vit;
          cache.homeAssistant = ha;
          cache.audiobooks = abs;
          cache.digest = nextDigest;
          if (changed && this.contentEl?.isConnected && ["ecosystem", "library"].includes(this.activeTab)) {
            this.render({ preserveScroll: true });
          }
        })
        .catch(() => {
          cache.loadedAt = Date.now();
          cache.loading = false;
        });
    }

    const rawVitals = data?.homelabVitals || cache.homelabVitals || null;
    let vitals =
      typeof CORE.normalizeHomelabVitals === "function"
        ? CORE.normalizeHomelabVitals(rawVitals, data?.syncState)
        : rawVitals || data?.syncState?.providers?.vitals?.meta || null;
    if (!vitals && data?.snapshots?.["Homelab-Vitals"]?.fm) {
      const fm = data.snapshots["Homelab-Vitals"].fm;
      if (fm.cpu_pct !== undefined || fm.ram_pct !== undefined || fm.disk_pct !== undefined) {
        vitals = {
          synced_at: fm.synced_at || fm.updated || "",
          host: fm.host || "",
          uptime_seconds: Number(fm.uptime_seconds) || 0,
          cpu_pct: fm.cpu_pct !== undefined ? Number(fm.cpu_pct) : null,
          ram_used_gb: fm.ram_used_gb !== undefined ? Number(fm.ram_used_gb) : null,
          ram_total_gb: fm.ram_total_gb !== undefined ? Number(fm.ram_total_gb) : null,
          ram_pct: fm.ram_pct !== undefined ? Number(fm.ram_pct) : null,
          disk_used_gb: fm.disk_used_gb !== undefined ? Number(fm.disk_used_gb) : null,
          disk_total_gb: fm.disk_total_gb !== undefined ? Number(fm.disk_total_gb) : null,
          disk_pct: fm.disk_pct !== undefined ? Number(fm.disk_pct) : null,
          alarms: [],
          drives: [],
          speedtest: fm.download_mbps ? {
            download_mbps: Number(fm.download_mbps),
            upload_mbps: Number(fm.upload_mbps) || 0,
            ping_ms: Number(fm.ping_ms) || 0,
          } : null,
          containers: fm.containers_running ? { running: Number(fm.containers_running), total: Number(fm.containers_total) || Number(fm.containers_running) } : null,
        };
      }
    }

    const rawHa = data?.homeAssistant || cache.homeAssistant || null;
    const homeAssistant =
      typeof CORE.normalizeHomeAssistantState === "function"
        ? CORE.normalizeHomeAssistantState(rawHa, data?.syncState)
        : rawHa || data?.syncState?.providers?.homeassistant?.meta || null;

    const rawAbs = data?.audiobooks || cache.audiobooks || null;
    const audiobooks =
      typeof CORE.normalizeAudiobooksState === "function"
        ? CORE.normalizeAudiobooksState(rawAbs, data?.syncState)
        : rawAbs || data?.syncState?.providers?.audiobooks?.meta || null;

    return {
      vitals,
      homeAssistant,
      audiobooks,
    };
  }

  pickHomelabAppIcon(name = "") {
    const low = String(name || "").toLowerCase();
    const safe = (k, fb = "server") => (typeof AT_ICONS !== "undefined" && AT_ICONS[k] ? k : fb);
    if (/bookmark|karakeep|link/.test(low)) return "bookmark";
    if (/kavita|book|calibre/.test(low)) return "book";
    if (/audiobook/.test(low)) return safe("headphones", "audio");
    if (/homeassistant|home-assistant|\bha\b/.test(low)) return safe("home", "compass");
    if (/pihole|vaultwarden|auth|wireguard|tailscale|adguard/.test(low)) return safe("shield", "sliders");
    if (/netdata|uptime|grafana|metrics|speedtest|dozzle/.test(low)) return safe("activity", "clock");
    if (/scrutiny|portainer|docker|disk/.test(low)) return safe("cpu", "server");
    if (/freshrss|miniflux|feed|rss/.test(low)) return safe("rss", "globe");
    if (/navidrome|feishin|music|jellyfin|plex|materialious/.test(low)) return safe("music", "audio");
    if (/wallos|maybe|ghostfolio|invoice|ezbook|wealth|sub/.test(low)) return safe("wallet", "layers");
    if (/memo|note|papra/.test(low)) return "script";
    if (/search|searx|chat|webui|ollama/.test(low)) return "search";
    return safe("globe", "compass");
  }

  formatHomelabUptime(sec) {
    const s = Math.max(0, Number(sec) || 0);
    if (s <= 0) return "";
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    if (d >= 1) return `${d}d ${h}h up`;
    const m = Math.floor((s % 3600) / 60);
    return h >= 1 ? `${h}h ${m}m up` : `${m}m up`;
  }

  formatHomelabTimestamp(rawTs, opts = {}) {
    const clean = String(rawTs || "").trim();
    if (!clean) return "";
    const s = this.plugin.settings || {};
    const timeFormat = s.timeFormat || "12h";
    const dateFormat = s.dateFormat || "MMM D";
    const todayStr = window.moment ? window.moment().format("YYYY-MM-DD") : "";
    if (typeof CORE.formatTimestampDisplay === "function") {
      return CORE.formatTimestampDisplay(clean, timeFormat, {
        timeOnly: Boolean(opts.timeOnly),
        dateFormat: opts.timeOnly ? "" : dateFormat,
        todayStr,
        relative: opts.relative !== false,
      });
    }
    const fullM = clean.match(/^(\d{4}-\d{2}-\d{2})[T\s]+(\d{1,2}:\d{2})/);
    if (fullM) {
      const tStr = typeof CORE.formatTimeDisplay === "function" ? CORE.formatTimeDisplay(fullM[2], timeFormat) : fullM[2];
      if (opts.timeOnly) return tStr;
      const dStr = typeof CORE.formatDateDisplay === "function" ? CORE.formatDateDisplay(fullM[1], dateFormat, todayStr) : fullM[1];
      return `${dStr} ${tStr}`;
    }
    const timeM = clean.match(/^(\d{1,2}:\d{2})/);
    if (timeM && typeof CORE.formatTimeDisplay === "function") {
      return CORE.formatTimeDisplay(timeM[1], timeFormat);
    }
    return clean;
  }

  humanizeNetdataAlarmName(rawName = "") {
    const rawKey = String(rawName || "").trim().toLowerCase();
    const FRIENDLY_ALARMS = {
      apps_group_file_descriptors_utilization: "App Open-File Limit",
      apps_file_descriptors_utilization: "App Open-File Limit",
      ram_in_use: "High RAM Usage",
      disk_space_usage: "Disk Space Running Low",
      "10min_cpu_usage": "Sustained High CPU",
    };
    if (FRIENDLY_ALARMS[rawKey]) return FRIENDLY_ALARMS[rawKey];
    const clean = String(rawName || "Alert")
      .replace(/[._-]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) return "Alert";
    const ACRONYMS = new Set(["cpu", "ram", "fd", "io", "nvme", "ssd", "hdd", "wan", "lan", "dns", "http", "tcp", "udp", "ip", "oom", "smart"]);
    return clean
      .split(" ")
      .map((w) => {
        const low = w.toLowerCase();
        if (ACRONYMS.has(low)) return low.toUpperCase();
        if (low === "pct") return "%";
        return low.charAt(0).toUpperCase() + low.slice(1);
      })
      .join(" ");
  }

  async updateMemoItem(memo, newText) {
    const clean = String(newText || "").trim();
    if (!memo || !clean) return false;
    const memoPath = memo.path || "3-resources/Integrations/Synced/Memos-Stream.md";
    const f = this.app.vault.getAbstractFileByPath(memoPath);
    if (!f) {
      new Notice("Could not locate jot note file.");
      return false;
    }
    this.plugin.recordSelfWrite(memoPath);
    await this.app.vault.process(f, (raw) => {
      if (typeof CORE.updateMemoInMarkdown === "function") {
        return CORE.updateMemoInMarkdown(raw, memo, clean);
      }
      const prev = String(memo.text || "").trim();
      return prev && raw.includes(prev) ? raw.replace(prev, clean) : raw;
    });
    this._dirtyPaths?.add(memoPath);
    this._editingMemoKey = "";
    new Notice("Jot updated");
    await this.plugin.dispatchMutation({ paths: [memoPath], originView: this, force: true });
    return true;
  }

  async deleteMemoItem(memo) {
    if (!memo) return false;
    const memoPath = memo.path || "3-resources/Integrations/Synced/Memos-Stream.md";
    const f = this.app.vault.getAbstractFileByPath(memoPath);
    if (!f) return false;
    const prevRaw = await this.app.vault.read(f);
    this.plugin.recordSelfWrite(memoPath);
    await this.app.vault.process(f, (raw) => {
      if (typeof CORE.deleteMemoInMarkdown === "function") {
        return CORE.deleteMemoInMarkdown(raw, memo);
      }
      const lines = raw.replace(/\r\n/g, "\n").split("\n");
      if (Number.isInteger(memo.startLine) && Number.isInteger(memo.endLine) && memo.startLine >= 0 && memo.endLine >= memo.startLine) {
        lines.splice(memo.startLine, memo.endLine - memo.startLine + 1);
        return lines.join("\n").replace(/\n{3,}/g, "\n\n");
      }
      return raw;
    });
    this._dirtyPaths?.add(memoPath);
    this._editingMemoKey = "";
    await this.plugin.dispatchMutation({ paths: [memoPath], originView: this, force: true });
    this.showUndoToast("Jot deleted", async () => {
      this.plugin.recordSelfWrite(memoPath);
      await this.app.vault.modify(f, prevRaw);
      this._dirtyPaths?.add(memoPath);
      await this.plugin.dispatchMutation({ paths: [memoPath], originView: this, force: true });
    });
    return true;
  }

  _resolveEmailTriageItems(data = null) {
    const d = data || this._cachedData || this.plugin?.lastData || {};
    if (Array.isArray(d.emailTriageItems)) return d.emailTriageItems;
    const s = this.plugin?.settings || {};
    const state = s.emailTriageState || { dismissed: {}, snoozed: {}, triaged: {} };
    if (typeof CORE?.mergeEmailTriageItems === "function") {
      const snapItems =
        d.snapshots?.["Email-Snapshot"]?.body && typeof CORE.parseEmailSnapshotMarkdown === "function"
          ? CORE.parseEmailSnapshotMarkdown(d.snapshots["Email-Snapshot"].body, "snapshot")
          : [];
      const jsonItems =
        d.emailTriageJson && typeof CORE.parseEmailTriageJson === "function"
          ? CORE.parseEmailTriageJson(d.emailTriageJson)
          : [];
      return CORE.mergeEmailTriageItems([jsonItems, snapItems], state, {
        vipKeywords: s.emailVipKeywords || "",
        nowMs: Date.now(),
      });
    }
    const fallbackTasks = (Array.isArray(d.openTasks) ? d.openTasks : []).filter((t) => t.isEmail);
    return fallbackTasks.map((t, i) => {
      const parsed = typeof CORE?.parseEmailItem === "function" ? CORE.parseEmailItem(t.text) : { subject: t.text, sender: "" };
      return {
        id: `mail_${i}_${String(parsed.subject || "").slice(0, 20)}`,
        subject: parsed.subject || t.text || "(No subject)",
        senderName: parsed.sender || "Sender",
        senderEmail: "",
        dateIso: "",
        snippet: "",
        account: "Mail",
        folder: "INBOX",
        unread: true,
        isActionNeeded: false,
        source: "snapshot",
        dismissed: Boolean(state?.dismissed?.[`mail_${i}`]),
        snoozed: false,
        triaged: null,
      };
    });
  }

  _formatEmailRelativeTime(dateIso = "") {
    const raw = String(dateIso || "").trim();
    if (!raw) return "";
    const ms = Date.parse(raw);
    if (!Number.isFinite(ms)) return raw.slice(0, 10);
    const diff = Math.max(0, Date.now() - ms);
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "now";
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `${days}d`;
    try {
      return new Date(ms).toLocaleDateString(undefined, { month: "short", day: "numeric" });
    } catch (_) {
      return raw.slice(5, 10);
    }
  }

  renderEmailTriage(hostEl, optsOrData = {}) {
    const isOpts =
      optsOrData &&
      typeof optsOrData === "object" &&
      (Object.prototype.hasOwnProperty.call(optsOrData, "embedded") ||
        Object.prototype.hasOwnProperty.call(optsOrData, "data"));
    const embedded = Boolean(isOpts && optsOrData.embedded);
    const data = (isOpts ? optsOrData.data : optsOrData) || this._cachedData || this.plugin?.lastData || {};
    const s = this.plugin?.settings || {};
    const safeIco = (k, fb) => (typeof AT_ICONS !== "undefined" && AT_ICONS[k] ? k : fb);

    if (!this._emailFilter) this._emailFilter = "all";
    if (typeof this._emailQuery !== "string") this._emailQuery = "";
    if (!this._emailExpandedIds) this._emailExpandedIds = new Set();
    if (!this._emailGuideProvider) this._emailGuideProvider = "local";

    const allItems = this._resolveEmailTriageItems(data);
    const filterItems = (mode, q = "") => {
      if (typeof CORE?.filterEmailTriageItems === "function") {
        return CORE.filterEmailTriageItems(allItems, mode, q);
      }
      const ql = String(q || "").trim().toLowerCase();
      return allItems.filter((it) => {
        if (mode === "snoozed") {
          if (!it.snoozed) return false;
        } else if (mode === "triaged") {
          if (!it.triaged && !it.dismissed) return false;
        } else {
          if (it.dismissed || it.triaged || it.snoozed) return false;
          if (mode === "action" && !it.isActionNeeded) return false;
          if (mode === "unread" && !it.unread) return false;
        }
        if (ql) {
          const hay = `${it.subject || ""} ${it.senderName || ""} ${it.senderEmail || ""} ${it.snippet || ""} ${it.account || ""}`.toLowerCase();
          if (!hay.includes(ql)) return false;
        }
        return true;
      });
    };

    const counts = {
      all: filterItems("all", "").length,
      action: filterItems("action", "").length,
      unread: filterItems("unread", "").length,
      snoozed: filterItems("snoozed", "").length,
      triaged: filterItems("triaged", "").length,
    };

    const root = hostEl.createDiv({
      cls: `at-email-triage${embedded ? " is-embedded" : " is-standalone"}`,
      attr: { "data-email-filter": this._emailFilter },
    });

    // Header
    const head = root.createDiv({ cls: embedded ? "at-panel-head at-homelab-stage-head at-email-head" : "at-sec-head at-email-head" });
    const headLeft = head.createDiv({ cls: "at-email-head-left" });
    headLeft.createEl(embedded ? "h3" : "h2", {
      cls: embedded ? "at-panel-title" : "at-sec-title",
      text: embedded ? "Email Triage" : "Inbox",
    });
    headLeft.createSpan({
      cls: `at-email-count-pill${counts.action > 0 ? " is-accent" : ""}`,
      text: counts.action > 0 ? `${counts.all} · ${counts.action} action` : String(counts.all),
    });

    const headRight = head.createDiv({ cls: "at-top-actions at-email-head-acts" });
    const searchWrap = headRight.createDiv({ cls: "at-email-search-wrap" });
    mountAtIcon(searchWrap, "search", { size: 12.5, cls: "at-email-search-ico" });
    const searchInp = searchWrap.createEl("input", {
      cls: "at-email-search",
      type: "search",
      placeholder: "Filter sender, subject…",
      attr: { "aria-label": "Filter emails", "data-field": "email-search" },
    });
    searchInp.value = this._emailQuery;

    const showGuideDefault = allItems.length === 0 && !this._emailGuideHidden;
    const guideOpen = Boolean(this._emailGuideOpen || showGuideDefault);
    const toggleGuide = () => {
      this._emailGuideOpen = !guideOpen;
      this._emailGuideHidden = guideOpen;
      this.render({ preserveScroll: true });
    };
    if (allItems.length && !guideOpen) {
      this._mountAtPopover(headRight, {
        key: "mail-settings", icon: safeIco("settings", "sliders"), ariaLabel: "Inbox settings",
        build: (menu, close) => {
          this._dgMenuItem(menu, "sliders", "Manage email sources", () => {
            close();
            toggleGuide();
          }, { attr: { "data-action": "toggle-email-guide" } });
        },
      });
    } else {
      const guideBtn = headRight.createEl("button", {
        cls: "at-action-btn",
        attr: { type: "button", "data-action": "toggle-email-guide", "aria-expanded": String(guideOpen) },
      });
      setAtButtonContent(guideBtn, guideOpen ? "close" : "sliders", guideOpen ? "Close setup" : "Connect", { size: 12.5 });
      guideBtn.addEventListener("click", toggleGuide);
    }

    if (!IS_PUBLIC_RELEASE && typeof this.runSyncNow === "function") {
      const syncB = headRight.createEl("button", { cls: "at-action-btn", attr: { type: "button", title: "Sync mail now" } });
      setAtButtonContent(syncB, "sync", "Sync", { size: 12.5 });
      syncB.addEventListener("click", () => this.runSyncNow());
    }

    // Filter pills
    const filterBar = root.createDiv({ cls: "at-email-filters", attr: { role: "tablist", "aria-label": "Email triage filters" } });
    const filterDefs = [
      ["all", "All", counts.all],
      ["action", "Action Needed", counts.action],
      ["unread", "Unread", counts.unread],
      ["snoozed", "Snoozed", counts.snoozed],
      ["triaged", "Triaged", counts.triaged],
    ];
    for (const [id, lbl, cnt] of filterDefs) {
      const on = this._emailFilter === id;
      const pill = filterBar.createEl("button", {
        cls: `at-email-filter-pill${on ? " is-active" : ""}`,
        attr: {
          type: "button",
          role: "tab",
          "aria-selected": String(on),
          "data-email-filter": id,
        },
      });
      pill.createSpan({ text: lbl });
      pill.createSpan({ cls: "at-email-filter-cnt", text: String(cnt) });
      pill.addEventListener("click", () => {
        if (this._emailFilter === id) return;
        this._emailFilter = id;
        this.plugin.playSound?.("click");
        this.render({ preserveScroll: true });
      });
    }

    // Calm 4-Provider Connect Email Guide (empty state or toggled via Connect)
    if (guideOpen) {
      const guide = root.createDiv({ cls: "at-email-guide", attr: { "data-email-guide": "open" } });
      const gHead = guide.createDiv({ cls: "at-email-guide-head" });
      const gTitle = gHead.createDiv({ cls: "at-email-guide-title-grp" });
      mountAtIcon(gTitle, safeIco("mail", "inbox"), { size: 14, accent: true });
      gTitle.createSpan({ cls: "at-email-guide-title", text: "Connect Email Source" });
      if (allItems.length > 0) {
        const closeG = gHead.createEl("button", {
          cls: "at-mini-btn ghost",
          attr: { type: "button", "aria-label": "Close guide" },
        });
        mountAtIcon(closeG, "close", { size: 12 });
        closeG.addEventListener("click", () => {
          this._emailGuideOpen = false;
          this._emailGuideHidden = true;
          this.render({ preserveScroll: true });
        });
      }

      const fallbackProviders = [
        {
          id: "gmail",
          name: "Gmail IMAP",
          host: "imap.gmail.com",
          port: 993,
          steps: ["Enable 2-Step Verification and generate a Google App Password.", "Add IMAP credentials to .env and run Sync Now."],
        },
        {
          id: "imap",
          name: "iCloud / Fastmail / Nextcloud",
          host: "imap.mail.me.com · imap.fastmail.com",
          port: 993,
          steps: ["Generate an app-specific IMAP password in account security.", "Set IMAP_HOST, IMAP_PORT=993, IMAP_USER, and IMAP_PASS for sync."],
        },
        {
          id: "proton",
          name: "Proton Bridge",
          host: "127.0.0.1",
          port: 1143,
          steps: ["Install & sign in to Proton Mail Bridge locally.", "Point IMAP sync to 127.0.0.1:1143 (STARTTLS) with the Bridge password."],
        },
        {
          id: "local",
          name: "Local Inbox Note",
          host: s.emailInboxPath || "0-planning/Email-Triage.md",
          port: null,
          steps: ["Zero-server Markdown inbox that works offline on Desktop & Mobile.", "Drop items manually or via Apple Shortcuts, n8n, or Zapier."],
        },
      ];
      const rawProvs = typeof CORE !== "undefined" ? CORE.EMAIL_PROVIDERS : null;
      const provList = Array.isArray(rawProvs) && rawProvs.length > 0
        ? rawProvs
        : rawProvs && typeof rawProvs === "object"
        ? Object.values(rawProvs)
        : fallbackProviders;
      const provIds = provList.map((p) => p.id);
      if (!provIds.includes(this._emailGuideProvider)) this._emailGuideProvider = provList[0]?.id || "local";

      const pTabs = guide.createDiv({ cls: "at-email-guide-tabs", attr: { role: "tablist" } });
      for (const pv of provList) {
        const on = this._emailGuideProvider === pv.id;
        const tb = pTabs.createEl("button", {
          cls: `at-email-guide-tab${on ? " is-active" : ""}`,
          text: pv.name || pv.label || pv.id,
          attr: { type: "button", role: "tab", "aria-selected": String(on), "data-email-provider": pv.id },
        });
        tb.addEventListener("click", () => {
          this._emailGuideProvider = pv.id;
          this.render({ preserveScroll: true });
        });
      }

      const activeProv = provList.find((p) => p.id === this._emailGuideProvider) || provList[0];
      if (activeProv) {
        const card = guide.createDiv({ cls: "at-email-guide-body" });
        if (activeProv.host) {
          const metaLine = card.createDiv({ cls: "at-email-guide-meta" });
          metaLine.createEl("code", {
            text: activeProv.port ? `${activeProv.host}:${activeProv.port}` : String(activeProv.host),
          });
        }
        const steps = Array.isArray(activeProv.steps) ? activeProv.steps : [];
        if (steps.length > 0) {
          const ol = card.createEl("ol", { cls: "at-email-guide-steps" });
          for (const st of steps) ol.createEl("li", { text: st });
        }
        const acts = card.createDiv({ cls: "at-top-actions at-email-guide-acts" });
        if (activeProv.id === "local") {
          const mkBtn = acts.createEl("button", {
            cls: "at-action-btn",
            attr: { type: "button", "data-action": "create-local-email-inbox" },
          });
          setAtButtonContent(mkBtn, "folder-plus", "Create Local Inbox Note", { size: 12.5, accent: true });
          mkBtn.addEventListener("click", async () => {
            if (typeof this.plugin?.createLocalEmailInboxNote === "function") {
              await this.plugin.createLocalEmailInboxNote();
              this.render({ preserveScroll: true });
              return;
            }
            const inboxPath = String(s.emailInboxPath || "0-planning/Email-Triage.md").trim() || "0-planning/Email-Triage.md";
            const dir = inboxPath.includes("/") ? inboxPath.slice(0, inboxPath.lastIndexOf("/")) : "";
            if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
            let f = this.app.vault.getAbstractFileByPath(inboxPath);
            if (!f) {
              const tpl = `---\ntype: email-triage\n---\n\n# Email Triage\n\n- [ ] Review weekly project milestones — Alex <alex@example.com> #action\n`;
              f = await this.app.vault.create(inboxPath, tpl);
            }
            this.openPath?.(inboxPath, true);
            this.invalidateCache?.(true, inboxPath, false);
            this.render({ preserveScroll: true });
          });
        } else {
          if (!IS_PUBLIC_RELEASE) {
            const hubBtn = acts.createEl("button", { cls: "at-action-btn", text: "Open Email Hub", attr: { type: "button" } });
            hubBtn.addEventListener("click", () => this.openPath("3-resources/Integrations/Email-Hub.md", true));
            const syncNowBtn = acts.createEl("button", { cls: "at-action-btn", attr: { type: "button" } });
            setAtButtonContent(syncNowBtn, "sync", "Sync Now", { size: 12.5, accent: true });
            syncNowBtn.addEventListener("click", () => this.runSyncNow());
          }
          const localSwitchBtn = acts.createEl("button", {
            cls: "at-mini-btn ghost",
            text: "Use Local Inbox Note",
            attr: { type: "button" },
          });
          localSwitchBtn.addEventListener("click", () => {
            this._emailGuideProvider = "local";
            this.render({ preserveScroll: true });
          });
        }
      }
    }

    // List Container (re-rendered locally on search typing so caret never drops)
    const listHost = root.createDiv({ cls: "at-email-list-host" });
    let openSnoozeEl = null;
    const closeSnooze = () => {
      if (openSnoozeEl) {
        openSnoozeEl.remove();
        openSnoozeEl = null;
      }
    };
    const onDocSnooze = (ev) => {
      if (openSnoozeEl && !openSnoozeEl.contains(ev.target)) closeSnooze();
    };
    document.addEventListener("pointerdown", onDocSnooze, true);
    if (typeof this._registerCleanup === "function") {
      this._registerCleanup(() => {
        document.removeEventListener("pointerdown", onDocSnooze, true);
        closeSnooze();
      });
    }

    const runAction = async (item, action, opts = {}, undoMsg = "") => {
      closeSnooze();
      if (typeof this.plugin?.triageEmailAction !== "function") {
        new Notice("Email triage runtime unavailable.");
        return;
      }
      const res = await this.plugin.triageEmailAction(item, action, opts);
      if (res?.ok) {
        this.plugin.playSound?.(action === "done" || action === "task" ? "complete" : "click");
        if (undoMsg && typeof this.showUndoToast === "function") {
          this.showUndoToast(undoMsg, async () => {
            await this.plugin.triageEmailAction(item, "undo", res.undoPayload);
            this.render({ preserveScroll: true });
          });
        }
        this.render({ preserveScroll: true });
      } else if (res?.error) {
        new Notice(String(res.error));
      }
    };

    const renderList = () => {
      listHost.empty();
      closeSnooze();
      const visible = filterItems(this._emailFilter, this._emailQuery);
      if (visible.length === 0) {
        const emp = listHost.createDiv({ cls: "at-email-empty" });
        const emptyTitle = this._emailQuery.trim()
          ? "No matching emails"
          : this._emailFilter === "action"
          ? "No action-needed emails"
          : this._emailFilter === "unread"
          ? "All caught up"
          : this._emailFilter === "snoozed"
          ? "Nothing snoozed"
          : this._emailFilter === "triaged"
          ? "No triaged emails yet"
          : "Inbox clear";
        emp.createDiv({ cls: "at-email-empty-title", text: emptyTitle });
        if (this._emailQuery.trim() || this._emailFilter !== "all") {
          const rst = emp.createEl("button", { cls: "at-mini-btn ghost", text: "Show All", attr: { type: "button" } });
          rst.addEventListener("click", () => {
            this._emailQuery = "";
            this._emailFilter = "all";
            searchInp.value = "";
            this.render({ preserveScroll: true });
          });
        }
        return;
      }

      const list = listHost.createDiv({ cls: "at-email-list" });
      const tonePalette = ["#d9844e", "#6fa884", "#6c9bd2", "#a57bb0", "#c9a24b"];

      for (const item of visible) {
        const isExp = this._emailExpandedIds.has(item.id);
        const row = list.createDiv({
          cls: `at-email-row${item.unread ? " is-unread" : ""}${item.isActionNeeded ? " is-action" : ""}${isExp ? " is-expanded" : ""}`,
          attr: { "data-email-id": item.id, "data-email-source": item.source || "snapshot" },
        });

        const mainRow = row.createDiv({ cls: "at-email-row-main" });
        const senderDisplay = String(item.senderName || item.senderEmail || "Mail").trim();
        const mono =
          senderDisplay
            .split(/\s+/)
            .map((p) => p[0] || "")
            .join("")
            .slice(0, 2)
            .toUpperCase() || "M";
        let hash = 0;
        for (let i = 0; i < senderDisplay.length; i++) hash = (hash * 31 + senderDisplay.charCodeAt(i)) >>> 0;
        const av = mainRow.createDiv({ cls: "at-email-avatar", attr: { "aria-hidden": "true" } });
        av.style.setProperty("--at-email-av-tone", tonePalette[hash % tonePalette.length]);
        av.createSpan({ text: mono });
        if (item.unread) av.createSpan({ cls: "at-email-unread-dot" });

        const bodyCol = mainRow.createDiv({ cls: "at-email-body-col" });
        const line1 = bodyCol.createDiv({ cls: "at-email-line1" });
        line1.createSpan({ cls: "at-email-subject", text: item.subject || "(No subject)" });
        if (item.isActionNeeded) {
          line1.createSpan({ cls: "at-email-action-badge", text: "Action" });
        }
        const relTime = this._formatEmailRelativeTime(item.dateIso);
        if (relTime) line1.createSpan({ cls: "at-email-time", text: relTime });

        const line2 = bodyCol.createDiv({ cls: "at-email-line2" });
        line2.createSpan({ cls: "at-email-sender", text: senderDisplay });
        const acctBits = [item.account, item.folder].filter(Boolean).join(" · ");
        if (acctBits) line2.createSpan({ cls: "at-email-acct-pill", text: acctBits });
        if (item.snippet) {
          line2.createSpan({ cls: "at-email-snippet", text: item.snippet });
        }

        const acts = mainRow.createDiv({ cls: "at-email-acts", attr: { role: "toolbar", "aria-label": "Email actions" } });
        if (this._emailFilter === "snoozed" || this._emailFilter === "triaged") {
          const restoreB = acts.createEl("button", {
            cls: "at-mini-btn ghost",
            text: "Restore",
            attr: { type: "button", "data-email-action": "undo" },
          });
          restoreB.addEventListener("click", (e) => {
            e.stopPropagation();
            runAction(item, "undo", {}, "");
          });
        } else {
          const taskB = acts.createEl("button", {
            cls: "at-mini-btn ghost",
            text: "→ Task",
            attr: { type: "button", title: "Create native Markdown task", "data-email-action": "task" },
          });
          taskB.addEventListener("click", (e) => {
            e.stopPropagation();
            runAction(item, "task", {}, `Task created · ${String(item.subject || "").slice(0, 34)}`);
          });

          const noteB = acts.createEl("button", {
            cls: "at-mini-btn ghost",
            text: "→ Note",
            attr: { type: "button", title: "Save email summary note", "data-email-action": "note" },
          });
          noteB.addEventListener("click", (e) => {
            e.stopPropagation();
            runAction(item, "note", {}, `Saved note · ${String(item.subject || "").slice(0, 34)}`);
          });

          const snoozeWrap = acts.createDiv({ cls: "at-email-snooze-wrap" });
          const snoozeB = snoozeWrap.createEl("button", {
            cls: "at-mini-btn ghost",
            text: "Snooze",
            attr: { type: "button", "aria-haspopup": "menu", "data-email-action": "snooze" },
          });
          snoozeB.addEventListener("click", (e) => {
            e.stopPropagation();
            if (openSnoozeEl && openSnoozeEl.parentElement === snoozeWrap) {
              closeSnooze();
              return;
            }
            closeSnooze();
            const pop = snoozeWrap.createDiv({ cls: "at-email-snooze-pop", attr: { role: "menu" } });
            openSnoozeEl = pop;
            const presets = [
              ["3h", "+3 hours"],
              ["tomorrow", "Tomorrow 9am"],
              ["next-mon", "Next Mon 9am"],
              ["next-week", "Next week"],
            ];
            for (const [pKey, pLbl] of presets) {
              const pb = pop.createEl("button", {
                cls: "at-email-snooze-opt",
                text: pLbl,
                attr: { type: "button", role: "menuitem", "data-snooze-preset": pKey },
              });
              pb.addEventListener("click", (ev) => {
                ev.stopPropagation();
                const untilMs =
                  typeof CORE?.computeEmailSnoozeUntil === "function"
                    ? CORE.computeEmailSnoozeUntil(pKey, Date.now())
                    : Date.now() + 3 * 3600000;
                runAction(item, "snooze", { preset: pKey, untilMs }, `Snoozed (${pLbl})`);
              });
            }
          });

          const doneB = acts.createEl("button", {
            cls: "at-mini-btn ghost",
            attr: { type: "button", title: "Mark done / dismiss", "aria-label": "Done", "data-email-action": "done" },
          });
          setAtButtonContent(doneB, "check", "Done", { size: 11 });
          doneB.addEventListener("click", (e) => {
            e.stopPropagation();
            runAction(item, "done", {}, "Email dismissed");
          });
        }

        mainRow.addEventListener("click", (e) => {
          if (e.target?.closest?.("button")) return;
          if (this._emailExpandedIds.has(item.id)) this._emailExpandedIds.delete(item.id);
          else this._emailExpandedIds.add(item.id);
          renderList();
        });

        if (isExp) {
          const drawer = row.createDiv({ cls: "at-email-preview-drawer" });
          const metaRow = drawer.createDiv({ cls: "at-email-preview-meta" });
          if (item.senderEmail) metaRow.createSpan({ text: `${senderDisplay} <${item.senderEmail}>` });
          else metaRow.createSpan({ text: senderDisplay });
          if (item.dateIso) metaRow.createSpan({ text: item.dateIso });
          if (item.source) metaRow.createSpan({ cls: "at-email-acct-pill", text: item.source });
          drawer.createDiv({
            cls: "at-email-preview-body",
            text: item.snippet || "No preview snippet available.",
          });
          if (item.triaged?.refPath) {
            const openRef = drawer.createEl("button", {
              cls: "at-sec-link",
              text: `Open ${item.triaged.action === "note" ? "Saved Note" : "Task List"} →`,
              attr: { type: "button" },
            });
            openRef.addEventListener("click", () => this.openPath(item.triaged.refPath, true));
          }
        }
      }
    };

    searchInp.addEventListener("input", () => {
      this._emailQuery = searchInp.value;
      renderList();
    });
    renderList();
  }

  renderEcosystem(shell, data) {
    const s = this.plugin.settings;
    if (this.homelabSection === "memos") {
      this.homelabSection = "sync";
      if (s.showMemosTab !== false && typeof this.renderMemos === "function") {
        this.activeTab = "memos";
        this.render({ preserveScroll: false });
        return;
      }
    }
    const providers = data.syncState?.providers || {};
    const syncedBundle = this.getSyncedHomelabBundle(data);
    // Notify strict 3-tier lazy poller that Homelab surface (Tier 0) is mounted
    this.plugin?.notifyHomelabSurfaceChange?.("mount-ecosystem");
    if (typeof this._registerCleanup === "function") {
      this._registerCleanup(() => this.plugin?.notifyHomelabSurfaceChange?.("unmount-ecosystem"));
    }
    const allConnectors = Array.isArray(s.homelabConnectors) ? s.homelabConnectors : [];
    const enabledConnectors = allConnectors.filter((c) => c && c.enabled !== false);
    const connCache = s.homelabConnectorCache && typeof s.homelabConnectorCache === "object" ? s.homelabConnectorCache : {};
    const rawVitals = s.showHomelabVitals !== false ? syncedBundle.vitals : null;
    const mergedHomelab =
      typeof CORE?.mergeHomelabSources === "function"
        ? CORE.mergeHomelabSources(connCache, rawVitals, data.snapshots || {}, enabledConnectors)
        : null;
    const vitals = s.showHomelabVitals !== false ? (mergedHomelab?.vitals || rawVitals) : null;
    const incidents =
      typeof CORE?.collectHomelabIncidents === "function"
        ? CORE.collectHomelabIncidents(connCache, vitals, enabledConnectors)
        : [];
    const homeAssistant = syncedBundle.homeAssistant;
    const audiobooks = syncedBundle.audiobooks;
    const safeIco = (k, fb) => (typeof AT_ICONS !== "undefined" && AT_ICONS[k] ? k : fb);

    const sec = shell.createDiv({ cls: "at-sec-head at-homelab-head" });
    sec.createEl("h2", { cls: "at-sec-title", text: "Homelab & Services" });
    const headActs = sec.createDiv({ cls: "at-top-actions" });
    const addSvcBtn = headActs.createEl("button", {
      cls: "at-action-btn",
      attr: { type: "button", "data-action": "homelab-add-connector" },
    });
    setAtButtonContent(addSvcBtn, "plus", "Add Service", { size: 12.5, accent: true });
    addSvcBtn.addEventListener("click", () => {
      if (typeof HomelabConnectorModal === "function") {
        new HomelabConnectorModal(this.app, this.plugin, this).open();
      }
    });
    const canRefresh = enabledConnectors.length > 0 && typeof this.plugin?.refreshHomelabConnectors === "function";
    if (canRefresh || !IS_PUBLIC_RELEASE) {
      const syncActions = this._mountAtPopover(headActs, {
        key: "homelab-sync", label: "Sync", icon: "sync", ariaLabel: "Sync actions",
        build: (menu, close) => {
          if (canRefresh) {
            this._dgMenuItem(menu, "sync", "Refresh connected services", async () => {
              close();
              syncActions.btn.disabled = true;
              try {
                await this.plugin.refreshHomelabConnectors(true);
                this.render({ preserveScroll: true });
              } finally {
                syncActions.btn.disabled = false;
              }
            }, { attr: { "data-action": "homelab-refresh-connectors" } });
          }
          if (!IS_PUBLIC_RELEASE) {
            this._dgMenuItem(menu, "arrow-down", "Pull from Homelab", () => { close(); this.pullFromHomelab(); });
            this._dgMenuItem(menu, "sync", "Sync now", () => { close(); this.runSyncNow(); });
          }
        },
      });
      headActs.insertBefore(syncActions.wrap, addSvcBtn);
    }

    // Build available sections based strictly on user toggles (calm 2-pane native app — server/vitals/apps/sync only!)
    const navItems = [
      {
        id: "sync",
        label: "Sync Health",
        icon: safeIco("activity", "sync"),
        badge: incidents.length > 0 ? `${incidents.length}!` : data.syncConflicts.length ? `${data.syncConflicts.length}!` : "OK",
      },
    ];
    if (s.enableStore !== false) {
      const storeSnap = data.snapshots["Store-Snapshot"]?.fm || {};
      navItems.push({ id: "store", label: "Store", icon: safeIco("wallet", "layers"), badge: storeSnap.status || "Live" });
    }
    if (s.enableEmail) {
      const emailItems = this._resolveEmailTriageItems(data);
      const emailActive = emailItems.filter((it) => !it.dismissed && !it.triaged && !it.snoozed).length;
      navItems.push({ id: "email", label: "Email", icon: safeIco("mail", "inbox"), badge: String(emailActive) });
    }
    navItems.push({ id: "social", label: "Social & MCP", icon: "compass", badge: data.snapshots["Social-Snapshot"]?.fm?.status || "Ready" });

    // Progressive-disclosure Homelab controls (ONLY appear when opted-in or live synced!)
    const homelabItems = [];
    const hasHaData = Boolean(homeAssistant && (homeAssistant.entities_count > 0 || homeAssistant.weather || (homeAssistant.sensors || []).length > 0 || homeAssistant.lights_total > 0));
    if (hasHaData || s.enableHomeAssistant) {
      const haBadge = homeAssistant && homeAssistant.lights_total > 0
        ? `${homeAssistant.lights_on || 0}/${homeAssistant.lights_total}`
        : homeAssistant?.weather?.temperature !== undefined
        ? `${Math.round(Number(homeAssistant.weather.temperature))}${homeAssistant.weather.unit || "°"}`
        : "Live";
      homelabItems.push({ id: "homeassistant", label: "Home Assistant", icon: safeIco("home", "compass"), badge: haBadge });
    }
    if (s.showPiholeView) {
      const piOn = providers.pihole?.meta?.blocking_enabled !== false;
      homelabItems.push({ id: "pihole", label: "Pi-hole", icon: safeIco("shield", "sliders"), badge: piOn ? "On" : "Paused" });
    }
    if (s.showDockerApps) {
      homelabItems.push({ id: "apps", label: "Docker Apps", icon: safeIco("server", "layers"), badge: String((data.homelabApps || []).length) });
    }

    const allIds = [...navItems, ...homelabItems].map((x) => x.id);
    if (!allIds.includes(this.homelabSection)) this.homelabSection = "sync";

    const layout = shell.createDiv({ cls: "at-planify-layout at-homelab-layout" });
    const sideOuter = layout.createDiv({ cls: "at-planify-sidebar at-sidebar-shell at-homelab-sidebar" });
    const { track: side } = createAtelierRail(sideOuter, {
      axis: "auto",
      size: "sidebar",
      shellCls: "at-sidebar-rail-shell",
      trackCls: "at-sidebar-track",
    });
    const addSide = (item) => {
      const b = side.createEl("button", {
        cls: `at-planify-nav${this.homelabSection === item.id ? " active" : ""}`,
        attr: { type: "button" },
      });
      const left = b.createSpan({ cls: "at-planify-nav-left" });
      if (item.icon) mountAtIcon(left, item.icon, { size: 12.5, accent: this.homelabSection === item.id });
      left.createSpan({ text: item.label });
      b.createSpan({ cls: "at-planify-count", text: item.badge });
      b.addEventListener("click", () => {
        this.homelabSection = item.id;
        this.render();
      });
    };

    for (const item of navItems) addSide(item);
    if (homelabItems.length > 0) {
      side.createSpan({ cls: "at-panel-meta at-homelab-side-kicker", text: "HOMELAB CONTROLS" });
      for (const item of homelabItems) addSide(item);
    }

    // Right Pane: Open Architectural Mission Cockpit Stage (preserves .at-panel hook for E2E)
    const main = layout.createDiv({ cls: "at-panel at-homelab-stage" });
    const top = main.createDiv({ cls: "at-panel-top at-homelab-stage-body" });

    const sanitizeProviderSummary = (st) => {
      const raw = String(st?.summary || st?.status || "").trim();
      

      if (!raw || /[A-Z0-9_]+_(URL|KEY|TOKEN|PASSWORD)|macOS-only|not configured|missing|skip/i.test(raw)) {
        return { text: "Not connected", title: raw, tone: "muted" };
      }
      const msM = raw.match(/(\d+)\s*ms/i);
      if (msM) {
        const ms = Number(msM[1]);
        return { text: raw, title: raw, tone: ms < 200 ? "fast" : ms <= 800 ? "mid" : "err" };
      }
      return { text: raw, title: raw, tone: st?.status === "error" ? "err" : st?.status === "ok" ? "ok" : "muted" };
    };

    if (this.homelabSection === "sync") {
      const mh = top.createDiv({ cls: "at-panel-head at-homelab-stage-head" });
      mh.createEl("h3", { cls: "at-panel-title", text: "Sync Health" });
      const lastSyncRaw = data.syncState?.updated_at || "";
      const lastSync = lastSyncRaw ? this.formatHomelabTimestamp(lastSyncRaw) : "Not synced yet";
      const rawHost = String(data.syncState?.host || "").trim();
      const friendlyHost = rawHost && !/^[0-9a-f]{8,}$/i.test(rawHost) ? rawHost : "";
      mh.createSpan({ cls: "at-panel-meta at-homelab-sync-ts", text: friendlyHost ? `${lastSync} · ${friendlyHost}` : lastSync });

      const hasConflicts = data.syncConflicts.length > 0;
      const errProviders = Object.entries(providers).filter(([, p]) => p.status === "error");
      const hasSynced = Boolean(String(lastSyncRaw || "").trim());
      const badgeWrap = top.createDiv({ cls: "at-sync-pills at-homelab-status-row" });
      const statusBadge = badgeWrap.createSpan({
        cls: `at-status-badge${
          hasConflicts ? " is-alert" : errProviders.length ? " warn" : hasSynced ? " is-healthy" : " is-neutral"
        }`,
      });
      mountAtIcon(
        statusBadge,
        hasConflicts || errProviders.length ? "warning" : hasSynced ? "check" : "clock",
        { size: 12.5 }
      );
      statusBadge.createSpan({
        text: hasConflicts
          ? `${data.syncConflicts.length} Sync Conflict(s)`
          : errProviders.length
          ? `Issue: ${errProviders.map(([k]) => k).join(", ")}`
          : hasSynced
          ? "Sync Healthy · 0 Conflicts · Newest Wins"
          : "Local Only · Not synced yet",
      });

      const activeHomelabStyle = s.homelabStyle === "ledger" ? "ledger" : "telemetry";
      const renderHomelabStyleSeg = (host) => {
        return this._renderCyclingLayoutSwitch(
          host,
          [
            { id: "telemetry", label: "Cards", icon: "layout-cards" },
            { id: "ledger", label: "List", icon: "layout-list" },
          ],
          activeHomelabStyle,
          async (id) => {
            s.homelabStyle = id;
            this.plugin.playSound?.("morph");
            await this.plugin.saveSettings();
            await this.render({ preserveScroll: true });
            this.contentEl?.querySelector(".at-homelab-layout-switch")?.focus({ preventScroll: true });
          },
          {
            cls: "at-vitals-style-seg at-homelab-layout-switch",
            compact: true,
            dataAttr: "data-homelab-style",
            ariaLabel: "Homelab display style",
            morphKey: "homelab",
          }
        );
      };

      // Unified Incident Strip (strictly hidden when 0 alerts)
      if (incidents.length > 0) {
        const hasCrit = incidents.some((inc) => inc.severity === "critical" || inc.severity === "down" || inc.severity === "error");
        const incStrip = top.createDiv({
          cls: `at-hl-incident-strip${hasCrit ? " is-critical" : ""}`,
          attr: { role: "status", "aria-live": "polite", "data-incident-count": String(incidents.length) },
        });
        const incHead = incStrip.createDiv({ cls: "at-hl-incident-head" });
        const incLead = incHead.createDiv({ cls: "at-hl-incident-lead" });
        mountAtIcon(incLead, "warning", { size: 13.5, accent: true });
        incLead.createSpan({
          cls: "at-hl-incident-title",
          text: `${incidents.length} active ${incidents.length === 1 ? "incident" : "incidents"}`,
        });
        const incPills = incStrip.createDiv({ cls: "at-hl-incident-pills" });
        for (const inc of incidents.slice(0, 4)) {
          const p = incPills.createSpan({
            cls: `at-hl-incident-pill${inc.severity === "critical" || inc.severity === "down" ? " is-critical" : ""}`,
          });
          const srcName = inc.source || inc.service || "";
          p.setText(srcName ? `${srcName} · ${inc.title}` : String(inc.title || "Alert"));
        }
      }

      // Live Server Vitals Strip (Netdata + Beszel + Scrutiny S.M.A.R.T. + Speedtest Tracker — gracefully hidden when absent)
      const hasVitals = Boolean(
        vitals &&
        (vitals.cpu_pct !== null && vitals.cpu_pct !== undefined ||
         vitals.ram_pct !== null && vitals.ram_pct !== undefined ||
         vitals.disk_pct !== null && vitals.disk_pct !== undefined ||
         vitals.speedtest?.download_mbps)
      );
      if (hasVitals) {
        const vitWrap = top.createDiv({
          cls: "at-vitals-strip",
          attr: { "data-at-homelab-style": activeHomelabStyle },
        });
        const vitHead = vitWrap.createDiv({ cls: "at-vitals-head" });
        const vitTitle = vitHead.createDiv({ cls: "at-vitals-title-grp" });
        mountAtIcon(vitTitle, safeIco("cpu", "activity"), { size: 13, accent: true });
        vitTitle.createSpan({ cls: "at-panel-meta", text: vitals.host ? `SERVER VITALS · ${String(vitals.host).toUpperCase()}` : "SERVER VITALS" });
        const vitLinks = vitHead.createDiv({ cls: "at-vitals-links" });
        const upStr = this.formatHomelabUptime(vitals.uptime_seconds);
        if (upStr) vitLinks.createSpan({ cls: "at-panel-meta", text: upStr });
        if (vitals.containers?.running) {
          vitLinks.createSpan({ cls: "at-panel-meta", text: `${vitals.containers.running} live` });
        }
        renderHomelabStyleSeg(vitLinks);
        if (vitals.urls?.netdata) {
          const mBtn = vitLinks.createEl("button", { cls: "at-sec-link", attr: { type: "button", title: "Open Netdata Metrics" } });
          setAtButtonContent(mBtn, "arrow-up-right", "Metrics", { iconPos: "right", size: 11 });
          mBtn.addEventListener("click", () => window.open(vitals.urls.netdata, "_blank", "noopener,noreferrer"));
        }

        const vGrid = vitWrap.createDiv({
          cls: "at-vitals-grid",
          attr: { "data-at-homelab-style": activeHomelabStyle },
        });

        // Tile 1: CPU
        const cpuBox = vGrid.createDiv({ cls: "at-vital-tile" });
        const cpuPct = vitals.cpu_pct !== null && vitals.cpu_pct !== undefined ? Math.round(Number(vitals.cpu_pct)) : null;
        const cpuTone = cpuPct === null ? "" : cpuPct < 65 ? "tone-fast" : cpuPct <= 85 ? "tone-mid" : "tone-err";
        cpuBox.createSpan({ cls: "at-panel-meta", text: "CPU LOAD" });
        cpuBox.createEl("strong", { cls: cpuTone, text: cpuPct !== null ? `${cpuPct}%` : "—" });
        const cpuBar = cpuBox.createDiv({ cls: "at-vital-bar" });
        const cpuFill = cpuBar.createDiv({ cls: `at-vital-bar-fill ${cpuTone}` });
        cpuFill.style.width = `${Math.max(4, Math.min(100, cpuPct || 0))}%`;

        // Tile 2: Memory (with SVG Ring + tabular ledger bar)
        const ramBox = vGrid.createDiv({ cls: "at-vital-tile at-vital-ring-tile" });
        const ramMeta = ramBox.createDiv({ cls: "at-vital-ring-meta" });
        ramMeta.createSpan({ cls: "at-panel-meta", text: "MEMORY" });
        const ramPct = vitals.ram_pct !== null && vitals.ram_pct !== undefined ? Math.round(Number(vitals.ram_pct)) : null;
        const ramTone = ramPct === null ? "" : ramPct < 70 ? "tone-fast" : ramPct <= 85 ? "tone-mid" : "tone-err";
        const ramSub =
          vitals.ram_used_gb !== null && vitals.ram_used_gb !== undefined && vitals.ram_total_gb
            ? `${Number(vitals.ram_used_gb).toFixed(1)} / ${Number(vitals.ram_total_gb).toFixed(1)} GB`
            : ramPct !== null
            ? `${ramPct}%`
            : "—";
        ramMeta.createEl("strong", { cls: ramTone, text: ramSub });
        const ramLedgerBar = ramBox.createDiv({ cls: "at-vital-bar at-vital-ledger-bar", attr: { "aria-hidden": "true" } });
        const ramLedgerFill = ramLedgerBar.createDiv({ cls: `at-vital-bar-fill ${ramTone}` });
        ramLedgerFill.style.width = `${Math.max(4, Math.min(100, ramPct || 0))}%`;
        mountSvgMarkup(
          ramBox,
          CORE.buildSvgRing(ramPct, {
            size: 42,
            strokeWidth: 4,
            empty: ramPct === null,
            label: ramPct !== null ? `${ramPct}%` : "—",
          })
        );

        // Tile 3: NVMe Storage & Scrutiny S.M.A.R.T.
        const diskBox = vGrid.createDiv({ cls: "at-vital-tile" });
        const diskPct = vitals.disk_pct !== null && vitals.disk_pct !== undefined ? Math.round(Number(vitals.disk_pct)) : null;
        diskBox.createSpan({ cls: "at-panel-meta", text: "STORAGE · S.M.A.R.T." });
        diskBox.createEl("strong", {
          text:
            diskPct !== null && vitals.disk_total_gb
              ? `${diskPct}% · ${Math.round(Number(vitals.disk_total_gb))} GB`
              : diskPct !== null
              ? `${diskPct}%`
              : "—",
        });
        if (diskPct !== null) {
          const dBar = diskBox.createDiv({ cls: "at-vital-bar" });
          const dFill = dBar.createDiv({ cls: `at-vital-bar-fill ${diskPct > 85 ? "tone-err" : diskPct > 70 ? "tone-mid" : "tone-fast"}` });
          dFill.style.width = `${Math.max(4, Math.min(100, diskPct))}%`;
        }
        const firstDrive = Array.isArray(vitals.drives) && vitals.drives.length > 0 ? vitals.drives[0] : null;
        if (firstDrive) {
          const rawSt = String(firstDrive.status || "passed").trim();
          const isPass = /pass|ok|healthy/i.test(rawSt);
          const cleanStatus = rawSt ? rawSt.charAt(0).toUpperCase() + rawSt.slice(1).toLowerCase() : "Passed";
          const shortModel = firstDrive.model
            ? String(firstDrive.model).replace(/[_-]+/g, " ").trim().split(/\s+/)[0].slice(0, 12)
            : "NVMe";
          const drvBits = [
            firstDrive.temp_c ? `${Math.round(Number(firstDrive.temp_c))}°C` : "",
            cleanStatus,
            shortModel,
          ].filter(Boolean);
          diskBox.createSpan({
            cls: `at-vital-drive-pill${isPass ? " is-ok" : " is-warn"}`,
            text: drvBits.join(" · "),
            attr: { title: `${firstDrive.model || "Drive"} · ${firstDrive.temp_c ? `${Math.round(Number(firstDrive.temp_c))}°C · ` : ""}${rawSt}` },
          });
        }

        // Tile 4: WAN Speedtest
        const netBox = vGrid.createDiv({ cls: "at-vital-tile" });
        netBox.createSpan({ cls: "at-panel-meta", text: "WAN SPEED" });
        if (vitals.speedtest && vitals.speedtest.download_mbps) {
          const dl = Math.round(Number(vitals.speedtest.download_mbps));
          const ul = Math.round(Number(vitals.speedtest.upload_mbps) || 0);
          netBox.createEl("strong", { text: `${dl}↓ / ${ul}↑ Mbps` });
          const wanBar = netBox.createDiv({ cls: "at-vital-bar at-vital-wan-bar", attr: { "aria-hidden": "true" } });
          const dlPct = Math.max(12, Math.min(100, Math.round((dl / Math.max(dl, 600)) * 100)));
          const wanFill = wanBar.createDiv({ cls: "at-vital-bar-fill tone-wan" });
          wanFill.style.width = `${dlPct}%`;
          const pingStr = vitals.speedtest.ping_ms ? `${Number(vitals.speedtest.ping_ms).toFixed(1)} ms ping` : "";
          if (pingStr) netBox.createSpan({ cls: "at-vital-sub", text: pingStr });
        } else {
          netBox.createEl("strong", { text: upStr || "Online" });
          if (vitals.containers?.running) {
            netBox.createSpan({ cls: "at-vital-sub", text: `${vitals.containers.running} containers running` });
          }
        }

        // Quiet Active Alarms Banner (ONLY shown when alarms.length > 0)
        const alarms = Array.isArray(vitals.alarms) ? vitals.alarms : [];
        if (alarms.length > 0) {
          const hasCrit = alarms.some((a) => /crit|emerg|fatal|error/i.test(String(a?.status || a?.severity || "")));
          const alBar = vitWrap.createDiv({ cls: `at-vitals-alarm-bar${hasCrit ? " is-critical" : ""}` });
          const alLeft = alBar.createDiv({ cls: "at-vitals-alarm-left" });
          mountAtIcon(alLeft, "warning", { size: 13, accent: true });
          const names = alarms
            .slice(0, 2)
            .map((a) => `${this.humanizeNetdataAlarmName(a.name)}${a.value !== undefined && a.value !== "" ? ` (${a.value})` : ""}`)
            .join(" · ");
          alLeft.createSpan({
            text: `${alarms.length} active warning${alarms.length === 1 ? "" : "s"} · ${names}`,
          });
          if (vitals.urls?.netdata) {
            const alBtn = alBar.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
            setAtButtonContent(alBtn, "arrow-up-right", "Inspect", { iconPos: "right", size: 11 });
            alBtn.addEventListener("click", () => window.open(vitals.urls.netdata, "_blank", "noopener,noreferrer"));
          }
        }
      }

      // Live Modular Service Connectors (Telemetry Cards | Glance-style Ledger Rows)
      const serviceItems =
        Array.isArray(mergedHomelab?.services) && mergedHomelab.services.length > 0
          ? mergedHomelab.services
          : enabledConnectors.map((conn) => {
              const entry = connCache[conn.id] || {};
              return {
                connector: conn,
                id: conn.id,
                type: conn.type,
                name: conn.name,
                group: conn.group,
                url: conn.url,
                href: conn.href || conn.url,
                status: entry.status || "unknown",
                latencyMs: entry.latencyMs,
                stats: Array.isArray(entry.stats) ? entry.stats : [],
                alerts: Array.isArray(entry.alerts) ? entry.alerts : [],
                error: entry.error || "",
                stale: Boolean(entry.stale || (entry.error && Array.isArray(entry.stats) && entry.stats.length > 0)),
                rawMeta: entry.rawMeta || {},
              };
            });

      if (serviceItems.length > 0 || !hasVitals) {
        const svcSec = top.createDiv({
          cls: "at-hl-services-sec",
          attr: { "data-at-homelab-style": activeHomelabStyle },
        });
        const svcHead = svcSec.createDiv({ cls: "at-hl-services-head" });
        const svcTitle = svcHead.createDiv({ cls: "at-vitals-title-grp" });
        mountAtIcon(svcTitle, safeIco("plug", "server"), { size: 13, accent: true });
        svcTitle.createSpan({
          cls: "at-panel-meta",
          text: serviceItems.length > 0 ? `LIVE SERVICES · ${serviceItems.length}` : "LIVE SERVICES",
        });
        const svcTools = svcHead.createDiv({ cls: "at-hl-services-tools" });
        if (!hasVitals) renderHomelabStyleSeg(svcTools);

        if (serviceItems.length === 0) {
          const emp = svcSec.createDiv({ cls: "at-hl-services-empty" });
          emp.createSpan({ cls: "at-panel-meta", text: "Connect Uptime Kuma, Jellyfin, Proxmox, Pi-hole, or any HTTP service." });
          const empBtn = emp.createEl("button", {
            cls: "at-action-btn",
            attr: { type: "button", "data-action": "homelab-add-connector-empty" },
          });
          setAtButtonContent(empBtn, "plus", "Add Service", { size: 12.5, accent: true });
          empBtn.addEventListener("click", () => {
            if (typeof HomelabConnectorModal === "function") {
              new HomelabConnectorModal(this.app, this.plugin, this).open();
            }
          });
        } else {
          const svcGrid = svcSec.createDiv({ cls: "at-hl-services-grid" });
          for (const svc of serviceItems) {
            const conn = svc.connector || enabledConnectors.find((c) => c.id === svc.id) || svc;
            const def = typeof CORE?.getHomelabConnectorDef === "function" ? CORE.getHomelabConnectorDef(conn.type) : null;
            const st = String(svc.status || "unknown").toLowerCase();
            const isStale = Boolean(svc.stale);
            const card = svcGrid.createDiv({
              cls: `at-hl-service-card is-${st}${isStale ? " is-stale" : ""}`,
              attr: {
                "data-connector-id": conn.id,
                "data-connector-type": conn.type,
                "data-connector-status": st,
              },
            });

            const cHead = card.createDiv({ cls: "at-hl-svc-head" });
            const cLead = cHead.createDiv({ cls: "at-hl-svc-lead" });
            cLead.createSpan({ cls: `at-hl-status-dot is-${st}`, attr: { title: st } });
            mountAtIcon(cLead, safeIco(def?.icon || "server", "server"), { size: 13, accent: st === "ok" });
            cLead.createSpan({ cls: "at-hl-svc-name", text: conn.name || def?.name || conn.type });
            if (isStale) {
              cLead.createSpan({ cls: "at-hl-stale-pill", text: "Cached" });
            }

            const cMeta = cHead.createDiv({ cls: "at-hl-svc-meta" });
            if (Number.isFinite(svc.latencyMs) && svc.latencyMs > 0) {
              cMeta.createSpan({ cls: "at-hl-latency-chip", text: `${Math.round(svc.latencyMs)}ms` });
            }

            const statsWrap = card.createDiv({ cls: "at-hl-svc-stats" });
            const statsArr = Array.isArray(svc.stats) ? svc.stats.slice(0, 3) : [];
            if (statsArr.length > 0) {
              for (const stItem of statsArr) {
                const sp = statsWrap.createDiv({ cls: "at-hl-stat-pill" });
                sp.createSpan({ cls: "at-hl-stat-lbl", text: stItem.label });
                sp.createSpan({
                  cls: `at-hl-stat-val${stItem.tone ? ` tone-${stItem.tone}` : ""}`,
                  text: String(stItem.value ?? "—"),
                });
              }
            } else if (svc.error) {
              statsWrap.createSpan({ cls: "at-hl-svc-err", text: String(svc.error).slice(0, 88) });
            } else {
              statsWrap.createSpan({ cls: "at-panel-meta", text: "Checking status…" });
            }

            const cActs = card.createDiv({ cls: "at-hl-svc-acts" });
            const bindActionPill = (hostEl, actSpec, extraParams = {}, customCls = "") => {
              const isTwoTap = actSpec.confirm === "2tap";
              const isDnsToggle = actSpec.id === "pause-dns" || actSpec.id === "resume-dns";
              const btn = hostEl.createEl("button", {
                cls: `at-mini-btn at-hl-act-btn${actSpec.danger ? " is-danger" : ""}${actSpec.id === "resume-dns" ? " active" : " ghost"}${customCls ? ` ${customCls}` : ""}`,
                attr: {
                  type: "button",
                  "data-action": isDnsToggle ? "connector-dns-toggle" : "connector-action",
                  "data-hl-action": actSpec.id,
                  "data-hl-confirm": isTwoTap ? "2tap" : "1tap",
                  title: isTwoTap ? `${actSpec.label} (click twice to confirm)` : actSpec.label,
                },
              });
              const setLabel = (txt) => {
                btn.replaceChildren();
                if (actSpec.icon && typeof mountAtIcon === "function") {
                  mountAtIcon(btn, safeIco(actSpec.icon, "sync"), { size: 11 });
                }
                btn.createSpan({ text: txt });
              };
              setLabel(actSpec.label);
              let confirmTimer = null;
              let armed = false;
              const disarm = () => {
                armed = false;
                if (confirmTimer) {
                  clearTimeout(confirmTimer);
                  confirmTimer = null;
                }
                if (btn.isConnected) {
                  btn.classList.remove("is-confirming");
                  setLabel(actSpec.label);
                }
              };
              btn.addEventListener("click", async (ev) => {
                ev.stopPropagation();
                if (btn.disabled) return;
                if (isTwoTap && !armed) {
                  armed = true;
                  btn.classList.add("is-confirming");
                  setLabel("Confirm? · 3s");
                  confirmTimer = setTimeout(disarm, 3200);
                  return;
                }
                if (confirmTimer) {
                  clearTimeout(confirmTimer);
                  confirmTimer = null;
                }
                armed = false;
                btn.classList.remove("is-confirming");
                btn.classList.add("is-busy");
                btn.disabled = true;
                try {
                  if (typeof this.plugin?.executeHomelabAction === "function") {
                    await this.plugin.executeHomelabAction(
                      conn,
                      actSpec.id,
                      Object.assign({ rawMeta: svc.rawMeta || {}, stats: svc.stats || [] }, extraParams)
                    );
                    if (actSpec.kind !== "copy") this.render({ preserveScroll: true });
                  }
                } finally {
                  if (btn.isConnected) {
                    btn.classList.remove("is-busy");
                    btn.disabled = false;
                    setLabel(actSpec.label);
                  }
                }
              });
              return btn;
            };

            const declaredActions =
              typeof CORE?.getHomelabConnectorActions === "function"
                ? CORE.getHomelabConnectorActions(conn.type, svc)
                : [];
            const serviceActions = declaredActions.filter((a) => a && a.scope !== "item");
            const itemActions = declaredActions.filter((a) => a && a.scope === "item");
            const actionItems = Array.isArray(svc.rawMeta?.actionItems) ? svc.rawMeta.actionItems.slice(0, 6) : [];

            const actGroup = cActs.createDiv({ cls: "at-hl-act-group" });
            for (const act of serviceActions.slice(0, 2)) {
              bindActionPill(actGroup, act);
            }

            let targetsTray = null;
            if (itemActions.length > 0 && actionItems.length > 0) {
              const togBtn = actGroup.createEl("button", {
                cls: "at-mini-btn ghost at-hl-targets-toggle",
                attr: {
                  type: "button",
                  "data-action": "connector-targets-toggle",
                  "aria-expanded": "false",
                  title: `Quick controls (${actionItems.length})`,
                },
              });
              setAtButtonContent(togBtn, safeIco("sliders", "more"), `Controls (${actionItems.length})`, { size: 11 });
              targetsTray = card.createDiv({ cls: "at-hl-targets-tray", attr: { hidden: "hidden" } });
              for (const tgt of actionItems) {
                const row = targetsTray.createDiv({ cls: "at-hl-target-row", attr: { "data-target-id": tgt.id } });
                const tInfo = row.createDiv({ cls: "at-hl-target-info" });
                const isUp = tgt.status === "running" || tgt.status === "on";
                tInfo.createSpan({ cls: `at-hl-status-dot is-${isUp ? "ok" : "degraded"}` });
                tInfo.createSpan({ cls: "at-hl-target-name", text: tgt.name || tgt.id });
                const tBtns = row.createDiv({ cls: "at-hl-target-btns" });
                for (const iAct of itemActions) {
                  // Show context-smart action pills (e.g. Start for stopped, Restart/Stop for running)
                  if ((iAct.id === "start-container" || iAct.id === "start-guest") && isUp) continue;
                  if ((iAct.id === "stop-container" || iAct.id === "shutdown-guest" || iAct.id === "reboot-guest") && !isUp) continue;
                  bindActionPill(
                    tBtns,
                    iAct,
                    { targetId: tgt.id, envId: tgt.envId, node: tgt.node, guestType: tgt.guestType, entityId: tgt.id },
                    "is-compact"
                  );
                }
              }
              togBtn.addEventListener("click", (ev) => {
                ev.stopPropagation();
                const open = targetsTray.hasAttribute("hidden");
                if (open) targetsTray.removeAttribute("hidden");
                else targetsTray.setAttribute("hidden", "hidden");
                togBtn.setAttribute("aria-expanded", open ? "true" : "false");
                togBtn.classList.toggle("active", open);
              });
            }

            const metaActs = cActs.createDiv({ cls: "at-hl-meta-acts" });
            const editB = metaActs.createEl("button", {
              cls: "at-mini-btn ghost",
              attr: { type: "button", title: `Edit ${conn.name}`, "aria-label": `Edit ${conn.name}`, "data-action": "edit-connector" },
            });
            mountAtIcon(editB, "edit", { size: 11.5 });
            editB.addEventListener("click", (ev) => {
              ev.stopPropagation();
              if (typeof HomelabConnectorModal === "function") {
                new HomelabConnectorModal(this.app, this.plugin, this, { connector: conn }).open();
              }
            });

            const openUrl = String(conn.href || conn.url || "").trim();
            if (/^https?:\/\//i.test(openUrl)) {
              const openA = metaActs.createEl("a", {
                cls: "at-sec-link at-hl-svc-open",
                attr: { href: openUrl, target: "_blank", rel: "noopener noreferrer", title: `Open ${openUrl}` },
              });
              setAtButtonContent(openA, "arrow-up-right", "Open", { iconPos: "right", size: 11 });
            }
          }
        }
      }

      // Compact Home Pulse + Listening Now Cards (ONLY rendered when live data exists)
      const inProgAudio = Array.isArray(audiobooks?.in_progress) ? audiobooks.in_progress : [];
      if (hasHaData || inProgAudio.length > 0) {
        const pulseRow = top.createDiv({ cls: "at-homelab-pulse-row" });
        if (hasHaData) {
          const haCard = pulseRow.createDiv({ cls: "at-ha-pulse-card" });
          const haTop = haCard.createDiv({ cls: "at-ha-pulse-head" });
          const haL = haTop.createDiv({ cls: "at-vitals-title-grp" });
          mountAtIcon(haL, safeIco("home", "compass"), { size: 13, accent: true });
          haL.createSpan({ cls: "at-panel-meta", text: "HOME ASSISTANT" });
          const haOpenB = haTop.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
          setAtButtonContent(haOpenB, "arrow-right", "Details", { iconPos: "right", size: 11 });
          haOpenB.addEventListener("click", () => {
            this.homelabSection = "homeassistant";
            this.render();
          });
          const haStats = haCard.createDiv({ cls: "at-ha-pulse-stats" });
          if (homeAssistant.weather) {
            const w = homeAssistant.weather;
            const wTxt = [w.temperature !== undefined ? `${Math.round(Number(w.temperature))}${w.unit || "°"}` : "", w.state || ""].filter(Boolean).join(" · ");
            if (wTxt) haStats.createSpan({ cls: "at-ha-pill", text: wTxt });
          }
          if (homeAssistant.lights_total > 0) {
            haStats.createSpan({
              cls: `at-ha-pill${homeAssistant.lights_on > 0 ? " is-lit" : ""}`,
              text: `${homeAssistant.lights_on || 0}/${homeAssistant.lights_total} lights`,
            });
          }
          for (const sen of (homeAssistant.sensors || []).slice(0, 2)) {
            haStats.createSpan({
              cls: "at-ha-pill",
              text: `${sen.name}: ${sen.value}${sen.unit || ""}`,
            });
          }
        }
        if (inProgAudio.length > 0) {
          const curAudio = inProgAudio[0];
          const absCard = pulseRow.createDiv({ cls: "at-ha-pulse-card at-abs-pulse-card" });
          const absTop = absCard.createDiv({ cls: "at-ha-pulse-head" });
          const absL = absTop.createDiv({ cls: "at-vitals-title-grp" });
          mountAtIcon(absL, safeIco("headphones", "audio"), { size: 13, accent: true });
          absL.createSpan({ cls: "at-panel-meta", text: "LISTENING NOW" });
          const absUrl = curAudio.url || audiobooks?.url || s.audiobookshelfUrl || "";
          if (absUrl) {
            const absBtn = absTop.createEl("button", { cls: "at-sec-link", attr: { type: "button" } });
            setAtButtonContent(absBtn, "arrow-up-right", "Listen", { iconPos: "right", size: 11 });
            absBtn.addEventListener("click", () => window.open(absUrl, "_blank", "noopener,noreferrer"));
          }
          absCard.createDiv({ cls: "at-abs-title", text: curAudio.title || "Audiobook" });
          const pct = Math.max(0, Math.min(100, Math.round(Number(curAudio.progress_pct) || 0)));
          const metaBits = [curAudio.author || "", `${pct}%`, curAudio.remaining_min ? `${Math.round(curAudio.remaining_min)}m left` : ""].filter(Boolean);
          absCard.createDiv({ cls: "at-vital-sub", text: metaBits.join(" · ") });
          const tr = absCard.createDiv({ cls: "at-abs-progress-track" });
          const fl = tr.createDiv({ cls: "at-abs-progress-fill" });
          fl.style.width = `${pct}%`;
        }
      }

      const dedupedPlan = data.openTasks.filter((t) => t.isPlanify);
      const nativeTasks = data.openTasks.filter((t) => t.isNativeTask && !t.isEmail);
      const nativeLists =
        Array.isArray(data.nativeTaskLists) && data.nativeTaskLists.length > 0
          ? data.nativeTaskLists.length
          : new Set(nativeTasks.map((t) => t.listName).filter(Boolean)).size;
      const evTotal = Object.values(data.eventsByDate || {}).reduce((acc, arr) => acc + arr.length, 0);
      const calMode = String(providers.calendar?.meta?.mode || "").toLowerCase();
      const isEventsOnly = calMode === "events-only" || dedupedPlan.length === 0;
      const tasksCalendarLabel =
        nativeTasks.length > 0
          ? "Native Tasks · Calendar"
          : "Calendar";

      let list = null;
      const providerRows = [
        ["vitals", "Server Vitals (Netdata · Scrutiny · Speedtest)"],
        ["planify", tasksCalendarLabel],
        ["homeassistant", "Home Assistant"],
        ["audiobooks", "Audiobookshelf"],
        ["store", "Native Store"],
        ...(s.enableEmail ? [["email", "Email"]] : []),
        ["pihole", "Pi-hole"],
        ["social", "YouTube"],
      ];

      for (const [k, lbl] of providerRows) {
        const st =
          k === "planify"
            ? isEventsOnly
              ? providers.calendar || providers.planify
              : providers.planify || providers.calendar
            : providers[k];
        if (
          !st &&
          !(k === "vitals" && hasVitals) &&
          !(k === "homeassistant" && hasHaData) &&
          !(k === "audiobooks" && inProgAudio.length > 0)
        ) {
          continue;
        }
        if (!list) {
          list = top.createEl("ul", { cls: "at-focus-list at-homelab-ledger" });
        }
        const li = list.createEl("li", { cls: "at-focus-item" });
        const left = li.createDiv({ cls: "at-focus-left" });
        const liveOverride =
          (k === "vitals" && hasVitals) ||
          (k === "homeassistant" && hasHaData) ||
          (k === "audiobooks" && inProgAudio.length > 0);
        const isOk = liveOverride || st?.status === "ok";
        const isErr = !liveOverride && st?.status === "error";
        const isWarn = !liveOverride && st?.status === "warn";
        left.createSpan({ cls: `at-app-dot${isOk ? " live" : isErr ? " err" : isWarn ? " warn" : " down"}` });
        left.createSpan({ cls: "at-focus-text", text: lbl });
        if (k === "vitals" && hasVitals) {
          const vBits = [];
          if (vitals.cpu_pct !== null && vitals.cpu_pct !== undefined) vBits.push(`CPU ${Math.round(Number(vitals.cpu_pct))}%`);
          if (vitals.ram_pct !== null && vitals.ram_pct !== undefined) vBits.push(`RAM ${Math.round(Number(vitals.ram_pct))}%`);
          if (vitals.disk_pct !== null && vitals.disk_pct !== undefined) vBits.push(`Disk ${Math.round(Number(vitals.disk_pct))}%`);
          if (vBits.length === 0 && vitals.speedtest?.download_mbps) {
            vBits.push(`${Math.round(Number(vitals.speedtest.download_mbps))}↓ Mbps`);
          }
          li.createSpan({ cls: "at-focus-tag", text: vBits.join(" · ") || "Live" });
        } else if (k === "homeassistant" && hasHaData) {
          const haBits = [];
          if (homeAssistant.lights_total > 0) haBits.push(`${homeAssistant.lights_on || 0}/${homeAssistant.lights_total} lights`);
          if (homeAssistant.entities_count > 0) haBits.push(`${homeAssistant.entities_count} entities`);
          li.createSpan({ cls: "at-focus-tag", text: haBits.join(" · ") || "Live" });
        } else if (k === "audiobooks" && inProgAudio.length > 0) {
          li.createSpan({ cls: "at-focus-tag", text: `${inProgAudio.length} in progress` });
        } else if (k === "planify") {
          const uniqueLists = new Set(dedupedPlan.map((t) => t.listName).filter(Boolean)).size;
          let summaryTxt = "";
          if (dedupedPlan.length > 0) {
            const planTxt = `${dedupedPlan.length} task${dedupedPlan.length === 1 ? "" : "s"} (${uniqueLists} list${uniqueLists === 1 ? "" : "s"})`;
            summaryTxt =
              nativeTasks.length > 0
                ? `${planTxt} · ${nativeTasks.length} native · ${evTotal} event${evTotal === 1 ? "" : "s"}`
                : `${planTxt} · ${evTotal} event${evTotal === 1 ? "" : "s"}`;
          } else if (isEventsOnly) {
            const evTxt =
              st?.status === "error" && evTotal === 0
                ? sanitizeProviderSummary(st).text
                : `Events-only · ${evTotal} event${evTotal === 1 ? "" : "s"}`;
            summaryTxt =
              nativeTasks.length > 0
                ? `${nativeTasks.length} native (${nativeLists} list${nativeLists === 1 ? "" : "s"}) · ${evTxt}`
                : evTxt;
          } else if (nativeTasks.length > 0) {
            summaryTxt = `${nativeTasks.length} native (${nativeLists} list${nativeLists === 1 ? "" : "s"}) · ${evTotal} event${evTotal === 1 ? "" : "s"}`;
          } else if (st?.status === "error" || st?.status === "skipped") {
            summaryTxt = sanitizeProviderSummary(st).text;
          } else {
            summaryTxt = `${evTotal} event${evTotal === 1 ? "" : "s"}`;
          }
          const titleHint = isEventsOnly
            ? `Tasks live natively in Markdown (${nativeTasks.length} open across ${nativeLists} lists). Nextcloud syncs Calendar events only.`
            : undefined;
          li.createSpan({
            cls: "at-focus-tag",
            text: summaryTxt,
            attr: titleHint ? { title: titleHint } : {},
          });
        } else {
          const info = sanitizeProviderSummary(st);
          const cls = info.tone === "fast" || info.tone === "mid" || info.tone === "err"
            ? `at-latency-chip tone-${info.tone}`
            : "at-focus-tag";
          li.createSpan({ cls, text: info.text, attr: info.title && info.title !== info.text ? { title: info.title } : {} });
        }
      }

      if (hasConflicts) {
        top.createSpan({ cls: "at-panel-meta", text: "CONFLICT FILES", attr: { style: "display:block; margin-top:12px;" } });
        for (const cf of data.syncConflicts) {
          const row = top.createDiv({ cls: "at-focus-item" });
          const txt = row.createSpan({ cls: "at-focus-text", text: cf.path });
          txt.addEventListener("click", () => this.openPath(cf.path, true));
        }
      }

      const foot = main.createDiv({ cls: "at-eco-links at-homelab-foot" });
      const stBtn = foot.createEl("button", { attr: { type: "button" } });
      setAtButtonContent(stBtn, "arrow-up-right", "Open Syncthing", { iconPos: "right", size: 12 });
      stBtn.addEventListener("click", () => {
        const syncthingTarget = String(s.syncthingUrl || "").trim();
        if (!syncthingTarget) {
          new Notice("Set your Syncthing URL in Atelier Settings → Homelab & Services first.");
          return;
        }
        this.openUrlInObsidian(syncthingTarget);
      });
      const gdBtn = foot.createEl("button", { text: "Setup Guide" });
      gdBtn.addEventListener("click", () => this.openPath("3-resources/Integrations/Homelab-Auto-Sync.md", true));
      const cfgBtn = foot.createEl("button", { text: "Configure Services" });
      cfgBtn.addEventListener("click", () => {
        this.app.setting.open();
        this.app.setting.openTabById("atelier-home");
      });
    } else if (this.homelabSection === "homeassistant") {
      const ha = homeAssistant || {};
      const haUrl = String(ha.url || s.homeAssistantUrl || "").trim();
      const mh = top.createDiv({ cls: "at-panel-head at-homelab-stage-head" });
      mh.createEl("h3", { cls: "at-panel-title", text: "Home Assistant" });
      mh.createSpan({
        cls: `at-status-badge${hasHaData ? " is-healthy" : " warn"}`,
        text: hasHaData ? `${ha.entities_count || (ha.sensors || []).length} entities` : "Waiting for sync",
      });

      if (hasHaData) {
        const kpis = top.createDiv({ cls: "at-kpi-grid" });
        const addKpi = (lbl, val) => {
          const box = kpis.createDiv({ cls: "at-kpi-box" });
          box.createSpan({ cls: "at-panel-meta", text: lbl });
          box.createEl("strong", { text: val });
          return box;
        };
        if (ha.weather) {
          const tempTxt = ha.weather.temperature !== undefined ? `${Math.round(Number(ha.weather.temperature))}${ha.weather.unit || "°"}` : "—";
          addKpi("WEATHER", ha.weather.state ? `${tempTxt} · ${ha.weather.state}` : tempTxt);
        }
        const lightsBox = addKpi("LIGHTS ON", ha.lights_total > 0 ? `${ha.lights_on || 0} / ${ha.lights_total}` : "—");
        const haLights = Array.isArray(ha.lights) ? ha.lights : [];
        if (haLights.length > 0) {
          const orderedLights = [...haLights].sort((a, b) => Number(String(b.state || "").toLowerCase() === "on") - Number(String(a.state || "").toLowerCase() === "on"));
          const lWrap = lightsBox.createDiv({
            cls: "at-ha-lights-list",
            attr: { style: "display:flex; flex-wrap:wrap; gap:4px; margin-top:6px;" },
          });
          const bulbIco = safeIco("lightbulb", "sun-horizon");
          for (const lt of orderedLights.slice(0, 10)) {
            const isOn = String(lt.state || "").toLowerCase() === "on";
            const lightName = lt.name || lt.entity_id || "Light";
            const pill = lWrap.createSpan({
              cls: `at-ha-pill${isOn ? " is-lit" : ""}`,
              attr: { title: `${lightName}: ${isOn ? "On" : "Off"}` },
            });
            if (isOn) mountAtIcon(pill, bulbIco, { size: 10.5, accent: true });
            pill.createSpan({ text: lightName });
          }
        }
        addKpi("LAST SYNC", ha.synced_at ? this.formatHomelabTimestamp(ha.synced_at, { timeOnly: true }) : "Live");

        const sensors = Array.isArray(ha.sensors) ? ha.sensors : [];
        if (sensors.length > 0) {
          top.createSpan({ cls: "at-panel-meta", text: "ROOM SENSORS", attr: { style: "display:block; margin:14px 0 8px;" } });
          const sGrid = top.createDiv({ cls: "at-ha-sensor-grid" });
          for (const sen of sensors.slice(0, 12)) {
            const tile = sGrid.createDiv({ cls: "at-ha-sensor-tile" });
            tile.createSpan({ cls: "at-ha-sensor-name", text: sen.name || sen.entity_id || "Sensor" });
            tile.createEl("strong", { cls: "at-ha-sensor-val", text: `${sen.value}${sen.unit || ""}` });
          }
        }
      } else {
        const emp = top.createDiv({ cls: "at-panel at-home-empty-card" });
        emp.createEl("h4", { cls: "at-panel-title", text: "Home Assistant isn't connected yet" });
        emp.createDiv({
          cls: "at-eco-desc",
          text: "Configure your Home Assistant URL and access token in Atelier Settings, then run Sync Now to surface live weather, lights, and room sensors here.",
        });
        const empActs = emp.createDiv({ cls: "at-top-actions", attr: { style: "margin-top:8px;" } });
        const cfgB = empActs.createEl("button", { cls: "at-action-btn", text: "Configure Services", attr: { type: "button" } });
        cfgB.addEventListener("click", () => {
          this.app.setting.open();
          this.app.setting.openTabById("atelier-home");
        });
      }

      if (haUrl) {
        const foot = main.createDiv({ cls: "at-eco-links at-homelab-foot" });
        const haTab = foot.createEl("button", { text: "Open HA Tab", attr: { type: "button" } });
        haTab.addEventListener("click", () => this.openUrlInObsidian(haUrl));
        const haLaunch = foot.createEl("a", {
          cls: "primary",
          attr: { href: haUrl, target: "_blank", rel: "noopener noreferrer" },
        });
        setAtButtonContent(haLaunch, "arrow-up-right", "Launch Home Assistant", { iconPos: "right", size: 12 });
      }
    } else if (this.homelabSection === "store") {
      const storeSnap = data.snapshots["Store-Snapshot"] || { fm: {}, body: "" };
      const sm = CORE.parseStoreMetrics(storeSnap.fm, storeSnap.body);
      const storeUrl = String(s.storeUrl || storeSnap.fm.url || "").trim();
      let storeHost = "";
      try {
        if (storeUrl) storeHost = new URL(storeUrl).host;
      } catch (_) {}
      const mh = top.createDiv({ cls: "at-panel-head at-homelab-stage-head" });
      mh.createEl("h3", { cls: "at-panel-title", text: storeHost ? `Store · ${storeHost}` : "Store" });
      mh.createSpan({ cls: `at-status-badge${/online|live|ok/i.test(sm.status) ? " is-healthy" : " warn"}`, text: `${sm.status} · ${sm.httpCode}` });

      const kpis = top.createDiv({ cls: "at-kpi-grid" });
      const addKpi = (lbl, val, extraCls = "") => {
        const box = kpis.createDiv({ cls: `at-kpi-box${extraCls ? ` ${extraCls}` : ""}` });
        box.createSpan({ cls: "at-panel-meta", text: lbl });
        box.createEl("strong", { text: val });
        return box;
      };
      addKpi("STOREFRONT", sm.status);
      const latMs = Number((String(sm.latency).match(/\d+/) || [])[0] || 0);
      const latTone = latMs > 0 ? (latMs < 200 ? "tone-fast" : latMs <= 800 ? "tone-mid" : "tone-err") : "";
      addKpi("LATENCY", sm.latency, latTone);
      addKpi("LAST CHECK", sm.checkedAt ? this.formatHomelabTimestamp(sm.checkedAt, { timeOnly: true }) : "—");
      if (sm.revenue) addKpi("REVENUE", sm.revenue);
      if (sm.orders) addKpi("ORDERS", sm.orders);
      if (sm.products) addKpi("PRODUCTS", sm.products);

      const foot = main.createDiv({ cls: "at-eco-links at-homelab-foot" });
      const hubB = foot.createEl("button", { text: "Store Hub Note", attr: { type: "button" } });
      hubB.addEventListener("click", () => this.openPath("3-resources/Integrations/Store-Hub.md", true));
      if (storeUrl) {
        const tabB = foot.createEl("button", { text: "Open Admin Tab", attr: { type: "button" } });
        tabB.addEventListener("click", () => this.openUrlInObsidian(`${storeUrl.replace(/\/$/, "")}/admin`));
        const stLaunch = foot.createEl("a", {
          cls: "primary",
          attr: { href: storeUrl, target: "_blank", rel: "noopener noreferrer" },
        });
        setAtButtonContent(stLaunch, "arrow-up-right", "Open Storefront", { iconPos: "right", size: 12 });
      }
    } else if (this.homelabSection === "email" && s.enableEmail) {
      this.renderEmailTriage(top, { data, embedded: true });
    } else if (this.homelabSection === "pihole") {
      const piState = providers.pihole || {};
      const piMeta = piState.meta || {};
      const piUrl = s.piholeUrl || piMeta.url || "";
      const blockingOn = piMeta.blocking_enabled !== false;

      const mh = top.createDiv({ cls: "at-panel-head at-homelab-stage-head" });
      mh.createEl("h3", { cls: "at-panel-title", text: "Pi-hole DNS Control" });
      mh.createSpan({ cls: `at-status-badge${blockingOn ? " is-healthy" : " warn"}`, text: blockingOn ? "Blocking Active" : "Paused" });

      const kpis = top.createDiv({ cls: "at-kpi-grid" });
      const addKpi = (lbl, val) => {
        const box = kpis.createDiv({ cls: "at-kpi-box" });
        box.createSpan({ cls: "at-panel-meta", text: lbl });
        box.createEl("strong", { text: val });
        return box;
      };
      addKpi("QUERIES TODAY", piMeta.queries_today !== undefined ? Number(piMeta.queries_today).toLocaleString() : "—");
      addKpi("BLOCKED", piMeta.blocked_today !== undefined ? Number(piMeta.blocked_today).toLocaleString() : "—");
      const rateBox = kpis.createDiv({ cls: "at-kpi-box at-kpi-ring-box" });
      const rateText = rateBox.createDiv({ cls: "at-kpi-ring-meta" });
      rateText.createSpan({ cls: "at-panel-meta", text: "BLOCK RATE" });
      const hasPct = piMeta.percent_blocked !== undefined && !Number.isNaN(Number(piMeta.percent_blocked));
      rateText.createEl("strong", { text: hasPct ? `${Number(piMeta.percent_blocked).toFixed(1)}%` : "—" });
      const ringSvg = CORE.buildSvgRing(hasPct ? Number(piMeta.percent_blocked) : null, {
        size: 52,
        strokeWidth: 4.5,
        empty: !hasPct,
        label: hasPct ? `${Math.round(Number(piMeta.percent_blocked))}%` : "—",
      });
      mountSvgMarkup(rateBox, ringSvg);

      const ctrlRow = top.createDiv({ cls: "at-top-actions", attr: { style: "margin-top:16px;" } });
      if (blockingOn) {
        const p5 = ctrlRow.createEl("button", { cls: "at-action-btn", text: "Pause 5m" });
        p5.addEventListener("click", () => this.controlPihole("pause:300"));
        const p15 = ctrlRow.createEl("button", { cls: "at-action-btn", text: "Pause 15m" });
        p15.addEventListener("click", () => this.controlPihole("pause:900"));
      } else {
        const resB = ctrlRow.createEl("button", { cls: "at-action-btn", text: "Resume Blocking" });
        resB.addEventListener("click", () => this.controlPihole("enable"));
      }

      const foot = main.createDiv({ cls: "at-eco-links at-homelab-foot" });
      if (piUrl) {
        const admTab = foot.createEl("button", { text: "Open Admin Tab", attr: { type: "button" } });
        admTab.addEventListener("click", () => this.openUrlInObsidian(`${piUrl.replace(/\/$/, "")}/admin`));
        const piLaunch = foot.createEl("a", {
          cls: "primary",
          attr: { href: `${piUrl.replace(/\/$/, "")}/admin`, target: "_blank", rel: "noopener noreferrer" },
        });
        setAtButtonContent(piLaunch, "arrow-up-right", "Launch Pi-hole", { iconPos: "right", size: 12 });
      } else {
        const cfgPi = foot.createEl("button", { text: "Configure in Settings" });
        cfgPi.addEventListener("click", () => {
          this.app.setting.open();
          this.app.setting.openTabById("atelier-home");
        });
      }
    } else if (this.homelabSection === "apps") {
      const allApps = Array.isArray(data.homelabApps) ? data.homelabApps : [];
      if (!this.homelabAppsFilter) this.homelabAppsFilter = "all";
      const runningCnt = allApps.filter((a) => a.state === "running").length;
      const stoppedCnt = allApps.length - runningCnt;

      const mh = top.createDiv({ cls: "at-panel-head at-homelab-stage-head at-apps-head" });
      mh.createEl("h3", { cls: "at-panel-title", text: s.homelabSshTarget ? `Docker Apps · ${s.homelabSshTarget}` : "Docker Apps" });
      const mhR = mh.createDiv({ cls: "at-top-actions at-apps-toolbar" });
      if (runningCnt > 0 && stoppedCnt > 0) {
        const stCycle = [
          { id: "all", label: `All (${allApps.length})` },
          { id: "running", label: `Running (${runningCnt})` },
          { id: "stopped", label: `Stopped (${stoppedCnt})` },
        ];
        const sIdx = Math.max(0, stCycle.findIndex((x) => x.id === this.homelabAppsFilter));
        const curSt = stCycle[sIdx];
        const nextSt = stCycle[(sIdx + 1) % stCycle.length];
        const stMorph = mhR.createEl("button", {
          cls: `at-morph-btn is-sm${curSt.id !== "all" ? " is-active" : ""}`,
          attr: { type: "button", title: `Showing ${curSt.label} · Click for ${nextSt.label}` },
        });
        const sIco = stMorph.createSpan({ cls: "at-morph-ico" });
        mountAtIcon(sIco, safeIco("server", "layers"), { size: 12, accent: true });
        stMorph.createSpan({ cls: "at-morph-lbl", text: curSt.label });
        const sDots = stMorph.createSpan({ cls: "at-morph-dots", attr: { "aria-hidden": "true" } });
        for (let di = 0; di < stCycle.length; di++) sDots.createSpan({ cls: `at-morph-dot${di === sIdx ? " on" : ""}` });
        stMorph.addEventListener("click", () => {
          this.homelabAppsFilter = nextSt.id;
          this.plugin.playSound?.("morph");
          this.render({ preserveScroll: true });
        });
      }
      if (allApps.length > 6 || this.homelabAppsQuery) {
        const aInp = mhR.createEl("input", {
          cls: "at-task-filter-inp at-apps-search",
          type: "text",
          placeholder: "Filter apps...",
        });
        aInp.value = this.homelabAppsQuery || "";
        let at = null;
        aInp.addEventListener("input", () => {
          this.homelabAppsQuery = aInp.value;
          const selStart = aInp.selectionStart ?? aInp.value.length;
          const selEnd = aInp.selectionEnd ?? selStart;
          if (at) clearTimeout(at);
          at = setTimeout(async () => {
            if (this.activeTab !== "ecosystem" || this.homelabSection !== "apps" || !this.contentEl?.isConnected) return;
            await this.render({ preserveScroll: true });
            if (this.activeTab !== "ecosystem" || this.homelabSection !== "apps") return;
            const fresh = this.contentEl.querySelector(".at-apps-search");
            if (fresh) {
              fresh.focus();
              const posS = Math.min(selStart, fresh.value.length);
              const posE = Math.min(selEnd, fresh.value.length);
              fresh.setSelectionRange(posS, posE);
            }
          }, 150);
        });
      }
      mhR.createSpan({ cls: "at-panel-meta at-stage-count at-apps-count-pill", text: `${allApps.length} discovered` });

      const aq = (this.homelabAppsQuery || "").trim().toLowerCase();
      const visibleApps = allApps.filter((a) => {
        if (this.homelabAppsFilter === "running" && a.state !== "running") return false;
        if (this.homelabAppsFilter === "stopped" && a.state === "running") return false;
        if (aq && !`${a.name} ${a.url || ""} ${a.status || ""}`.toLowerCase().includes(aq)) return false;
        return true;
      });

      if (visibleApps.length > 0) {
        const appsGrid = top.createDiv({ cls: "at-apps-grid at-apps-grid-clean" });
        for (const appInfo of visibleApps) {
          const isRunning = appInfo.state === "running";
          const tile = appsGrid.createDiv({ cls: `at-app-tile${isRunning ? " is-running" : " is-stopped"}` });
          const tTop = tile.createDiv();
          const ah = tTop.createDiv({ cls: "at-app-head" });
          const ahLeft = ah.createDiv({ cls: "at-app-head-left" });
          mountAtIcon(ahLeft, this.pickHomelabAppIcon(appInfo.name), { size: 13.5, accent: appInfo.state === "running" });
          ahLeft.createSpan({ cls: "at-app-name", text: appInfo.name });
          ah.createSpan({ cls: `at-app-dot${appInfo.state === "running" ? " live" : " down"}`, attr: { title: appInfo.status } });
          let hostLabel = "";
          try {
            if (appInfo.url) hostLabel = new URL(appInfo.url).host;
          } catch (_) {}
          tTop.createDiv({
            cls: "at-app-meta",
            text: hostLabel || appInfo.status || "",
            attr: { title: appInfo.status || appInfo.url || "" },
          });
          const appUrl = String(appInfo.url || "").trim();
          const hasValidUrl = /^https?:\/\//i.test(appUrl);
          const links = tile.createDiv({ cls: "at-eco-links" });
          const normAppUrl = appUrl.replace(/\/+$/, "").toLowerCase();
          const alreadyConn = allConnectors.some(
            (c) =>
              (normAppUrl && String(c.url || "").replace(/\/+$/, "").toLowerCase() === normAppUrl) ||
              String(c.name || "").trim().toLowerCase() === String(appInfo.name || "").trim().toLowerCase()
          );
          if (hasValidUrl) {
            const tabB = links.createEl("button", { text: "Tab", attr: { type: "button" } });
            tabB.addEventListener("click", () => this.openUrlInObsidian(appUrl));
            const openA = links.createEl("a", { attr: { href: appUrl, target: "_blank", rel: "noopener noreferrer" } });
            setAtButtonContent(openA, "arrow-up-right", "Open", { iconPos: "right", size: 11.5 });
          } else {
            links.createSpan({ cls: "at-panel-meta", text: "No web URL" });
          }
          if (alreadyConn) {
            links.createSpan({ cls: "at-hl-connected-pill", text: "Connected" });
          } else if (typeof HomelabConnectorModal === "function") {
            const promBtn = links.createEl("button", {
              cls: "at-hl-promote-btn",
              attr: {
                type: "button",
                "data-action": "promote-docker-connector",
                "data-app-name": appInfo.name || "",
                title: "Add as live service card",
              },
            });
            setAtButtonContent(promBtn, "plus", "Connect", { size: 11 });
            promBtn.addEventListener("click", () => {
              const matched =
                typeof CORE?.matchDockerAppToConnector === "function"
                  ? CORE.matchDockerAppToConnector(appInfo)
                  : null;
              const prefill = Object.assign(
                {
                  type: "http-ping",
                  name: appInfo.name || "Service",
                  url: hasValidUrl ? appUrl : "",
                  href: hasValidUrl ? appUrl : "",
                  group: "Apps",
                },
                matched || {}
              );
              new HomelabConnectorModal(this.app, this.plugin, this, { prefill }).open();
            });
          }
        }
      } else {
        const emp = top.createDiv({ cls: "at-panel at-home-empty-card" });
        const hasFilter = Boolean(aq || this.homelabAppsFilter !== "all");
        emp.createEl("h4", {
          cls: "at-panel-title",
          text: allApps.length > 0 ? "No apps match your filter" : "No Docker apps discovered yet",
        });
        emp.createDiv({
          cls: "at-eco-desc",
          text:
            allApps.length > 0
              ? "Try clearing your search or switching back to All containers."
              : IS_PUBLIC_RELEASE
            ? "Sync your Homelab container snapshot to list running services automatically."
            : "Run Sync Now after connecting your homelab target in Settings to discover running containers automatically.",
        });
        const empActs = emp.createDiv({ cls: "at-top-actions", attr: { style: "margin-top:8px;" } });
        if (hasFilter) {
          const clrB = empActs.createEl("button", { cls: "at-action-btn", text: "Clear Filter", attr: { type: "button" } });
          clrB.addEventListener("click", () => {
            this.homelabAppsFilter = "all";
            this.homelabAppsQuery = "";
            this.render({ preserveScroll: false });
          });
        } else {
          const syncAppsB = empActs.createEl("button", { cls: "at-action-btn", attr: { type: "button" } });
          setAtButtonContent(syncAppsB, "sync", "Sync Now", { size: 12.5, accent: true });
          syncAppsB.addEventListener("click", () => this.runSyncNow());
        }
      }
    } else {
      const socSnap = data.snapshots["Social-Snapshot"] || { fm: {}, body: "" };
      const soc = CORE.parseSocialMetrics(socSnap.fm, socSnap.body);
      const mh = top.createDiv({ cls: "at-panel-head at-homelab-stage-head" });
      mh.createEl("h3", { cls: "at-panel-title", text: "Social & MCP Server" });
      mh.createSpan({ cls: "at-status-badge is-healthy", text: soc.status });
      const kpis = top.createDiv({ cls: "at-kpi-grid" });
      const addKpi = (lbl, val) => {
        const box = kpis.createDiv({ cls: "at-kpi-box" });
        box.createSpan({ cls: "at-panel-meta", text: lbl });
        box.createEl("strong", { text: val });
        return box;
      };
      const chBox = kpis.createDiv({ cls: "at-kpi-box" });
      chBox.createSpan({ cls: "at-panel-meta", text: "CHANNELS" });
      const chList = Array.isArray(s.channels) && s.channels.length > 0 ? s.channels : DEFAULT_CHANNELS;
      const chWrap = chBox.createDiv({ cls: "at-social-ch-pills" });
      for (const ch of chList) {
        chWrap.createSpan({ cls: "at-social-ch-pill", text: ch.name });
      }
      addKpi(soc.subscribers ? "SUBSCRIBERS" : "DISTRIBUTION", soc.subscribers || "YouTube, Meta, TikTok, Reddit");
      addKpi(soc.views ? "VIEWS" : "OBSIDIAN MCP", soc.views || "Vault · Tasks · Books");
      const foot = main.createDiv({ cls: "at-eco-links at-homelab-foot" });
      const s1 = foot.createEl("button", { text: "Social Hub" });
      s1.addEventListener("click", () => this.openPath("3-resources/Integrations/Social-Media-Hub.md", true));
      const s2 = foot.createEl("button", { text: "MCP Server Docs" });
      s2.addEventListener("click", () => this.openPath("3-resources/Integrations/MCP-Server.md", true));
    }
  }
  }
  for (const k of Object.getOwnPropertyNames(_StudioHomelabEmailMethods.prototype)) {
    if (k !== "constructor") AtelierStudioView.prototype[k] = _StudioHomelabEmailMethods.prototype[k];
  }
})();
