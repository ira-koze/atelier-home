/* ==========================================================================
   THE ATELIER — Experience Layer (Wave 15)

   One motion + navigation system layered over the Studio shell, so the
   whole dashboard behaves like a single place instead of a stack of pages:

   1. Spatial tab transitions — View Transitions API: the chrome stays pinned,
      the stage slides in the direction of travel, the active-tab ink glides
      between pills. CSS fallback where the API is missing.
   2. Sticky glass chrome — the top bar stays reachable on long pages and
      tucks away on narrow panes while scrolling down.
   3. Per-tab scroll memory — returning to a tab from the tab bar restores
      where you were.
   4. g-chord navigation — `g` then a letter jumps anywhere, with a keycap HUD.
   5. Ambient sync light — the brand mark carries sync health (breathing while
      syncing, amber when stale, red on error) with a popover to act on it.
   6. Day Arc — a live timeline of today's blocks with a "now" needle inside
      the Home hero.
   ========================================================================== */

const EXPERIENCE_CORE = (() => {
  const DAY_MIN = 24 * 60;
  const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

  const toMinutes = (hhmm) => {
    const m = /^(\d{1,2}):(\d{2})/.exec(String(hhmm || "").trim());
    if (!m) return null;
    const h = Number(m[1]);
    const mm = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(mm) || h > 24 || mm > 59) return null;
    return Math.min(DAY_MIN, h * 60 + mm);
  };

  const minutesToHHMM = (min) => {
    const m = clamp(Math.round(Number(min) || 0), 0, DAY_MIN);
    const h = Math.floor(m / 60) % 24;
    return `${String(h).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  };

  /** +1 when moving right along the chrome, -1 when moving left, 0 when unknown. Profile sits at the far right. */
  const navDirection = (tabIds, fromId, toId) => {
    const order = Array.isArray(tabIds) ? tabIds.filter(Boolean) : [];
    if (!order.includes("profile")) order.push("profile");
    const a = order.indexOf(fromId);
    const b = order.indexOf(toId);
    if (a < 0 || b < 0 || a === b) return 0;
    return b > a ? 1 : -1;
  };

  const formatSpan = (min) => {
    const m = Math.max(0, Math.round(Number(min) || 0));
    if (m < 60) return `${Math.max(1, m)}m`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h}h ${r}m` : `${h}h`;
  };

  const normalizeBlocks = (blocks, defaultMin = 30) => {
    const out = [];
    for (const b of Array.isArray(blocks) ? blocks : []) {
      if (!b) continue;
      const startMin = toMinutes(b.startTime);
      if (startMin == null) continue;
      let endMin = toMinutes(b.endTime);
      if (endMin == null || endMin <= startMin) endMin = Math.min(DAY_MIN, startMin + defaultMin);
      out.push(Object.assign({}, b, { startMin, endMin }));
    }
    out.sort((x, y) => x.startMin - y.startMin || x.endMin - y.endMin);
    return out;
  };

  /** Window edges plus step-aligned hours that keep clear of both edges (no "7 8AM AM" collisions). */
  const pickTicks = (start, end) => {
    const span = Math.max(1, end - start);
    const steps = [60, 120, 180, 240, 360];
    const step = steps.find((s) => span / s <= 4) || steps[steps.length - 1];
    const minGap = step * 0.6;
    const ticks = [start];
    for (let t = Math.ceil((start + 1) / step) * step; t < end; t += step) {
      if (t - start >= minGap && end - t >= minGap) ticks.push(t);
    }
    ticks.push(end);
    return ticks;
  };

  /** Interior ticks that crowd an edge are the first to go on narrow tracks. */
  const minorTicks = (ticks, start, end) => {
    const span = Math.max(1, end - start);
    return ticks.map((t, i) => i > 0 && i < ticks.length - 1 && ((t - start) / span < 0.25 || (end - t) / span < 0.25));
  };

  /**
   * Lays today's timed blocks onto an adaptive window (07:00–23:00 by default,
   * widened to fit every block and the current time, snapped to whole hours).
   */
  const buildDayArc = (blocks, nowMin, opts = {}) => {
    const list = normalizeBlocks(blocks, Number(opts.defaultMin) || 30);
    const now = clamp(Math.round(Number(nowMin) || 0), 0, DAY_MIN);
    let start = Number.isFinite(opts.dayStartMin) ? opts.dayStartMin : 7 * 60;
    let end = Number.isFinite(opts.dayEndMin) ? opts.dayEndMin : 23 * 60;
    for (const b of list) {
      start = Math.min(start, b.startMin);
      end = Math.max(end, b.endMin);
    }
    start = Math.min(start, now);
    end = Math.max(end, now);
    start = clamp(Math.floor(start / 60) * 60, 0, DAY_MIN);
    end = clamp(Math.ceil(end / 60) * 60, 0, DAY_MIN);
    if (end - start < 60) end = Math.min(DAY_MIN, start + 60);
    if (end - start < 60) start = Math.max(0, end - 60);
    const span = end - start;
    const pct = (m) => ((clamp(m, start, end) - start) / span) * 100;
    const segments = list.map((b) => ({
      ...b,
      leftPct: pct(b.startMin),
      widthPct: Math.max(0.8, pct(b.endMin) - pct(b.startMin)),
      state: b.endMin <= now ? "past" : b.startMin <= now ? "now" : "future",
    }));
    const live = segments.filter((s) => s.state === "now");
    // The block ending soonest is the one the person is actually in
    const current = live.length > 0 ? live.slice().sort((a, b) => a.endMin - b.endMin)[0] : null;
    const next = segments.find((s) => s.state === "future") || null;
    const ticks = pickTicks(start, end);
    return {
      startMin: start,
      endMin: end,
      nowMin: now,
      nowPct: pct(now),
      segments,
      current,
      next,
      ticks,
      tickMinor: minorTicks(ticks, start, end),
      remaining: segments.filter((s) => s.state !== "past").length,
    };
  };

  /** The one line the hero says about right now. */
  const describeNow = (arc) => {
    if (!arc) return { kind: "open", kicker: "Open day", title: "Plan your day", meta: "" };
    const { current, next, nowMin, segments } = arc;
    if (current) {
      return {
        kind: "now",
        kicker: "Now",
        title: String(current.title || "Untitled block"),
        meta: `${formatSpan(current.endMin - nowMin)} left`,
        block: current,
      };
    }
    if (next) {
      const gap = next.startMin - nowMin;
      return {
        kind: "next",
        kicker: gap <= 15 ? "Up next" : "Next",
        title: String(next.title || "Untitled block"),
        meta: gap < 1 ? "starting" : `in ${formatSpan(gap)}`,
        block: next,
      };
    }
    if (segments.length > 0) {
      return { kind: "clear", kicker: "Clear", title: "Rest of the day is open", meta: "" };
    }
    return { kind: "open", kicker: "Open day", title: "Plan your day", meta: "" };
  };

  const parseStamp = (raw) => {
    const s = String(raw || "").trim();
    if (!s) return 0;
    const iso = /^\d{4}-\d{2}-\d{2}[ T]\d{1,2}:\d{2}/.test(s) ? s.replace(" ", "T") : s;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  };

  const PROVIDER_LABELS = {
    planify: "Tasks · Planify",
    calendar: "Calendar",
    nextcloud: "Calendar · Nextcloud",
    books: "Books · Library",
    audiobooks: "Audiobooks",
    audiobookshelf: "Audiobooks",
    store: "Store",
    email: "Email",
    social: "Social",
    apps: "Homelab apps",
    vitals: "Server vitals",
    netdata: "Server vitals",
    homeassistant: "Home Assistant",
    pihole: "Pi-hole",
    grimoire: "Grimoire",
    bookmarks: "Bookmarks",
    memos: "Memos",
  };
  // Popover order: what the day runs on first, infrastructure last.
  const PROVIDER_ORDER = Object.keys(PROVIDER_LABELS);
  const providerRank = (key) => {
    const i = PROVIDER_ORDER.indexOf(String(key || "").toLowerCase());
    return i < 0 ? PROVIDER_ORDER.length : i;
  };

  const OK_STATUSES = new Set(["ok", "up", "online", "healthy", "success", "synced"]);
  const BAD_STATUSES = new Set(["error", "failed", "fail", "down", "timeout", "unreachable", "degraded", "warn", "warning"]);
  const OFF_STATUSES = new Set(["skipped", "skip", "disabled", "off", "not_configured", "unconfigured", "none", "native", "inactive"]);
  /** ok | bad | off (not set up — never an error) | unknown */
  const statusKind = (status) => {
    const st = String(status || "").toLowerCase();
    if (OK_STATUSES.has(st)) return "ok";
    if (BAD_STATUSES.has(st)) return "bad";
    if (OFF_STATUSES.has(st)) return "off";
    return "unknown";
  };

  /** "Books: 62 across 7 shelves" under a "Books · Library" label reads as "62 across 7 shelves". */
  const cleanSummary = (label, summary) => {
    const s = String(summary || "").trim();
    const m = /^([A-Za-z][\w ]{0,20}):\s+(.+)$/.exec(s);
    const out = m && String(label || "").toLowerCase().includes(m[1].trim().toLowerCase()) ? m[2] : s;
    // Sync scripts count naively ("1 events"); singularize the common nouns.
    return out.replace(/\b1 (event|task|app|book|item|note|memo|bookmark|shelf)s\b/g, "1 $1").replace(/\b1 shelves\b/g, "1 shelf");
  };

  const prettyProvider = (key) => {
    const k = String(key || "").toLowerCase();
    if (PROVIDER_LABELS[k]) return PROVIDER_LABELS[k];
    return String(key || "")
      .replace(/[_-]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  };

  /** ok | syncing | stale | partial | error | unknown */
  const syncHealth = (syncState, nowMs, opts = {}) => {
    const st = syncState && typeof syncState === "object" ? syncState : null;
    const providers = st && st.providers && typeof st.providers === "object" ? st.providers : {};
    const rows = Object.entries(providers).map(([key, p]) => {
      const label = prettyProvider(key);
      const status = String((p && p.status) || "unknown").toLowerCase();
      const kind = statusKind(status);
      const summary = String((p && p.summary) || "");
      const error = String((p && p.error) || "");
      return {
        key,
        label,
        status,
        kind,
        rank: providerRank(key),
        summary,
        error,
        lastOk: String((p && p.last_ok) || ""),
        detail: kind === "ok" ? cleanSummary(label, summary) || "OK" : error || summary || status,
      };
    });
    const errors = rows.filter((r) => r.kind === "bad");
    const off = rows.filter((r) => r.kind === "off");
    const active = rows.filter((r) => r.kind !== "off");
    const updatedRaw = String((st && st.updated_at) || opts.fallbackUpdatedAt || "");
    const updatedMs = parseStamp(updatedRaw);
    const ageMin = updatedMs ? Math.max(0, Math.round((Number(nowMs) - updatedMs) / 60000)) : null;
    const staleAfterMin = Number(opts.staleAfterMin) > 0 ? Number(opts.staleAfterMin) : 6 * 60;
    let level;
    if (opts.inFlight) level = "syncing";
    else if (!updatedRaw && active.length === 0) level = "unknown";
    else if (active.length > 0 && errors.length === active.length) level = "error";
    else if (errors.length > 0) level = "partial";
    else if (ageMin != null && ageMin > staleAfterMin) level = "stale";
    else level = "ok";
    return { level, ageMin, updatedRaw, updatedMs, rows, errors, off, active };
  };

  const CHORD_KEYS = {
    h: "overview",
    a: "calendar",
    c: "studio",
    b: "library",
    g: "gallery",
    m: "bookmarks",
    j: "memos",
    l: "ecosystem",
    v: "media",
    p: "profile",
    n: "@today",
    s: "@settings",
  };

  // Silent aliases (muscle memory from the "Tasks & Calendar" name): not shown in the HUD.
  const CHORD_ALIASES = { t: "calendar" };

  /** key → target for the visible targets, aliases included. */
  const chordMap = (targets) => {
    const map = {};
    const ids = new Set();
    for (const t of Array.isArray(targets) ? targets : []) {
      map[t.key] = t.id;
      ids.add(t.id);
    }
    for (const [k, id] of Object.entries(CHORD_ALIASES)) if (!map[k] && ids.has(id)) map[k] = id;
    return map;
  };

  /** Chord map limited to what this workspace actually shows, in chrome order. */
  // Breathing room between the pinned bar and the page (px). Presets + clamp for the slider.
  const PAGE_AIR_PRESETS = Object.freeze([
    { id: "snug", label: "Snug", px: 0 },
    { id: "airy", label: "Airy", px: 64 },
    { id: "guide", label: "Spacious", px: 120 },
    { id: "open", label: "Open sky", px: 184 },
  ]);
  const PAGE_AIR_DEFAULT = 120;
  const resolvePageAir = (value) => {
    const n = Number(value);
    if (!Number.isFinite(n)) return PAGE_AIR_DEFAULT;
    return Math.max(0, Math.min(240, Math.round(n)));
  };

  const chordTargets = (tabs, opts = {}) => {
    const list = Array.isArray(tabs) ? tabs : [];
    const includeProfile = opts && typeof opts === "object" ? opts.includeProfile !== false : true;
    const keyFor = {};
    for (const [k, id] of Object.entries(CHORD_KEYS)) keyFor[id] = k;
    const out = [];
    for (const entry of list) {
      const id = Array.isArray(entry) ? entry[0] : entry;
      const label = Array.isArray(entry) ? entry[1] : id;
      const key = keyFor[id];
      if (key) out.push({ key, id, label: String(label || id).split(" & ")[0] });
    }
    if (includeProfile) out.push({ key: "p", id: "profile", label: "Profile" });
    out.push({ key: "n", id: "@today", label: "Today's note" });
    out.push({ key: "s", id: "@settings", label: "Settings" });
    return out;
  };

  /** Computes bottom-anchored top Y for .at-chord-hud so it never overlaps reminders, focus bar, or toasts. */
  const computeChordTop = (viewRect, blockers = [], gap = 12, halfWidth = 280) => {
    const baseBottom = viewRect && Number.isFinite(viewRect.bottom) ? viewRect.bottom : 600;
    let topY = Math.round(baseBottom - 22);
    const viewCenterX = viewRect && Number.isFinite(viewRect.left) && Number.isFinite(viewRect.width) ? viewRect.left + viewRect.width / 2 : null;
    for (const b of Array.isArray(blockers) ? blockers : []) {
      if (!b || !(b.height > 0) || !Number.isFinite(b.top)) continue;
      if (b.top < 64) continue;
      if (viewCenterX != null && Number.isFinite(b.left) && Number.isFinite(b.right)) {
        if (b.right < viewCenterX - halfWidth || b.left > viewCenterX + halfWidth) continue;
      }
      topY = Math.min(topY, Math.round(b.top - gap));
    }
    return Math.max(72, topY);
  };

  /** Optional accessibility voice commands recognized during global dictation. */
  const VOICE_CMDS = {}, NAV_GO = {};
  "newline=new line,newline|clear=clear input,clear all|undo=undo,undo that|submit=submit,press enter,send|stop=stop dictation,stop listening|punct~.=period,full stop|punct~,=comma|punct~?=question mark|punct~!=exclamation mark,exclamation point|punct~:=colon|punct~;=semicolon|delete_word=delete word,scratch that|select_all=select all|scroll~down~step=scroll down|scroll~up~step=scroll up|scroll~down~page=page down|scroll~up~page=page up|scroll~top=top,scroll to top,go to top|scroll~bottom=bottom,scroll to bottom,go to bottom|click=click,activate|tab~next=next tab|tab~prev=previous tab,prev tab|close=close,close modal|palette=command palette,open command palette|sticky_jot=sticky jot,open sticky jot|teleprompter~start=start teleprompter|teleprompter~pause=pause teleprompter"
    .split("|").forEach((r) => { const [v, ks] = r.split("="); ks.split(",").forEach((k) => { VOICE_CMDS[k] = v; }); });
  "overview=home|calendar=agenda,tasks,calendar|memos=jots|library=books|bookmarks=bookmarks|studio=studio,content|profile=profile|ecosystem=homelab|@settings=settings"
    .split("|").forEach((r) => { const [v, ks] = r.split("="); ks.split(",").forEach((k) => { NAV_GO[k] = v; }); });

  function voiceDestination(value, settings) {
    const raw = String(value || "").trim();
    const name = raw.toLowerCase().replace(/\s+/g, " ");
    if (!name) return "overview";
    const spaces = typeof CORE === "undefined" ? [] : CORE.ATELIER_SPACES || [];
    const custom = Array.isArray(settings?.customCanvasTabs) ? settings.customCanvasTabs : [];
    for (const key of [name, name.replace(/^space | space$/g, "")]) {
      if (Object.prototype.hasOwnProperty.call(NAV_GO, key)) return NAV_GO[key];
      if (key === "@settings") return key;
      const match = spaces.find(sp => sp.id === key || sp.label?.toLowerCase() === key ||
        CORE.getSpaceLabel?.(settings, sp.id)?.toLowerCase() === key);
      if (match) return match.id;
      const canvas = custom.find(c => c?.id?.toLowerCase() === key || c?.name?.trim().toLowerCase() === key);
      if (canvas) return canvas.id;
    }
    return raw;
  }

  const parseVoiceCommand = (raw, customList = null, settings = null) => {
    const norm = (v) => String(v || "").trim().toLowerCase().replace(/[.!?,]+$/g, "").replace(/\s+/g, " ");
    const t = norm(raw);
    if (!t) return null;
    if (Array.isArray(customList) && customList.length) {
      const hit = customList.find((it) => it && norm(it.phrase) === t);
      if (hit) return { cmd: "custom", action: String(hit.action || "insert"), value: hit.action === "nav" ? voiceDestination(hit.value, settings) : String(hit.value || ""), phrase: String(hit.phrase || "") };
    }
    if (t === "beam me home") return { cmd: "nav", target: "overview" };
    if (t.startsWith("go ")) {
      const dest = t.slice(3).replace(/^to /, "");
      const target = voiceDestination(dest, settings);
      if (target === "@settings" || Object.values(NAV_GO).includes(target) ||
          (typeof CORE !== "undefined" && CORE.getSpaceDef?.(target)) ||
          settings?.customCanvasTabs?.some?.(c => c?.id === target)) return { cmd:"nav", target };
    }
    if (t.startsWith("teleprompter ") && /^(start|pause|faster|slower|restart)$/.test(t.slice(13))) return { cmd: "teleprompter", action: t.slice(13) };
    const spec = VOICE_CMDS[t];
    if (!spec) return null;
    const [cmd, a, b] = spec.split("~");
    return cmd === "punct" ? { cmd, text: a } : cmd === "scroll" ? (b ? { cmd, dir: a, amount: b } : { cmd, dir: a }) : cmd === "tab" ? { cmd, dir: a } : cmd === "teleprompter" ? { cmd, action: a } : { cmd };
  };

  return {
    toMinutes,
    minutesToHHMM,
    navDirection,
    formatSpan,
    normalizeBlocks,
    buildDayArc,
    describeNow,
    parseStamp,
    prettyProvider,
    statusKind,
    cleanSummary,
    syncHealth,
    chordTargets,
    chordMap,
    computeChordTop,
    parseVoiceCommand,
    CHORD_KEYS,
    CHORD_ALIASES,
    PAGE_AIR_PRESETS,
    PAGE_AIR_DEFAULT,
    resolvePageAir,
  };
})();

if (typeof AtelierHomePlugin !== "undefined") {
  AtelierHomePlugin.experienceCore = EXPERIENCE_CORE;
}

// Settings: two switches beside the sound options (kept here so the tab file stays untouched).
(() => {
  if (typeof AtelierSettingTab === "undefined" || !AtelierSettingTab.prototype || typeof Setting === "undefined") return;
  const baseDisplay = AtelierSettingTab.prototype.display;
  if (typeof baseDisplay !== "function") return;
  AtelierSettingTab.prototype.display = function experienceSettingsDisplay(...args) {
    const out = baseDisplay.apply(this, args);
    try {
      const root = this.containerEl;
      const s = this.plugin?.settings;
      if (!root || !s || root.dataset?.atExpNative === "1" || root.querySelector(".at-exp-setting")) return out;
      const anchor = Array.from(root.querySelectorAll(".setting-item")).find(
        (el) => (el.querySelector(".setting-item-name")?.textContent || "").trim() === "Tactile sound effects"
      );
      if (!anchor) return out;
      const host = anchor.parentElement || root;
      const save = async () => {
        if (this.plugin?._unloaded) return;
        await this.plugin.saveSettings();
        this.plugin.refreshOpenViews?.();
      };
      const rows = [
        new Setting(host)
          .setName("Spatial transitions")
          .setDesc("Tabs slide in the direction you travel and the active pill glides between them. Follows the system Reduce Motion setting.")
          .addToggle((t) =>
            t.setValue(s.spatialTransitions !== false).onChange(async (v) => {
              s.spatialTransitions = v;
              await save();
            })
          ),
        new Setting(host)
          .setName("Today's timeline")
          .setDesc("A live strip of today's timed tasks and events in the Home hero, with a now marker.")
          .addToggle((t) =>
            t.setValue(s.showDayArc !== false).onChange(async (v) => {
              s.showDayArc = v;
              await save();
            })
          ),
      ];
      for (const row of rows) {
        row.settingEl.classList.add("at-exp-setting");
        if (anchor) anchor.before(row.settingEl);
      }
    } catch (err) {
      console.error("[atelier] experience settings:", err);
    }
    return out;
  };
})();

(() => {
  if (typeof AtelierStudioView === "undefined" || !AtelierStudioView.prototype) return;
  const P = AtelierStudioView.prototype;
  const baseRender = P.render;
  const baseHandleKeyDown = P.handleKeyDown;
  const baseRunSyncNow = P.runSyncNow;
  const baseCollectVaultData = P.collectVaultData;

  const docOf = (view) => view?.contentEl?.ownerDocument || (typeof activeDocument !== "undefined" ? activeDocument : document);
  const winOf = (view) => docOf(view)?.defaultView || window;
  const reducedMotion = (view) => {
    try {
      return Boolean(winOf(view)?.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    } catch (_) {
      return false;
    }
  };
  const motionAllowed = (view) => view?.plugin?.settings?.spatialTransitions !== false && !reducedMotion(view);
  const tf = (view) => view?.plugin?.settings?.timeFormat || "12h";
  const fmtTime = (view, hhmm) =>
    typeof CORE.formatTimeDisplay === "function" ? CORE.formatTimeDisplay(hhmm, tf(view), { compact: true }) : hhmm;
  const fmtRange = (view, a, b) =>
    typeof CORE.formatTimeRangeDisplay === "function" ? CORE.formatTimeRangeDisplay(a, b || "", tf(view)) : `${a}${b ? `–${b}` : ""}`;

  const forEachStudioView = (plugin, fn) => {
    try {
      const leaves = plugin?.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER) || [];
      for (const leaf of leaves) {
        if (leaf?.view instanceof AtelierStudioView) fn(leaf.view);
      }
    } catch (_) {}
  };

  // Keep the freshest vault snapshot at hand for chrome painting (sync light) without re-scanning.
  P.collectVaultData = async function experienceCollectVaultData(...args) {
    const data = await baseCollectVaultData.apply(this, args);
    if (data) this._expLastData = data;
    return data;
  };

  // ---------------------------------------------------------------------------
  // 1–3. Spatial transitions + scroll memory, wrapped around the Studio render
  // ---------------------------------------------------------------------------
  P.render = async function experienceRender(opts = {}) {
    const root = this.contentEl;
    if (!root || typeof baseRender !== "function") return baseRender ? baseRender.call(this, opts) : undefined;

    // A data refresh landing mid-transition (e.g. Homelab's follow-up render) would rebuild the
    // captured DOM and abort the animation. Hold it until the glide settles (≤ ~400ms);
    // real navigation never waits — it interrupts.
    const isNavigation =
      (this._lastRenderedTab && this.activeTab && this._lastRenderedTab !== this.activeTab) ||
      (this.activeTab === "calendar" && this._lastRenderedCalMode && this._lastRenderedCalMode !== this.calMode);
    if (!isNavigation && this._expVtLive) {
      // Wait only until the ink and words have landed (~240ms in), then settle the rest
      // instantly so fresh data never waits on a long tail (heavy tabs can stretch `finished`).
      const live = this._expVtLive;
      const elapsed = performance.now() - (this._expVtStartedAt || 0);
      const budget = Math.max(0, 240 - elapsed);
      await Promise.race([live, new Promise((r) => setTimeout(r, budget))]);
      if (this._expVtLive === live) {
        try {
          this._expVtObj?.skipTransition?.();
        } catch (_) {}
        try {
          await live;
        } catch (_) {}
      }
    }

    const fromTab = this._lastRenderedTab;
    const toTab = this.activeTab;
    const tabNav = Boolean(fromTab && toTab && fromTab !== toTab);
    const subNav =
      !tabNav &&
      toTab === "calendar" &&
      fromTab === "calendar" &&
      Boolean(this._lastRenderedCalMode) &&
      this._lastRenderedCalMode !== this.calMode;

    let restoreTop = null;
    if (tabNav) {
      if (!this._expTabScroll) this._expTabScroll = Object.create(null);
      this._expTabScroll[fromTab] = { top: root.scrollTop, at: Date.now() };
      const saved = this._expTabScroll[toTab];
      if (this._expNavOrigin === "bar" && saved && Date.now() - saved.at < 20 * 60 * 1000) restoreTop = saved.top;
    }
    this._expNavOrigin = "";

    const dir = tabNav ? EXPERIENCE_CORE.navDirection(this._getOrderedStudioTabs().map(([id]) => id), fromTab, toTab) : 0;
    const navKind = tabNav ? (dir < 0 ? "back" : "fwd") : subNav ? "sub" : "";
    const doc = docOf(this);
    const motionOk = motionAllowed(this);
    const canTransition =
      Boolean(navKind) &&
      motionOk &&
      !opts.noTransition &&
      typeof doc.startViewTransition === "function" &&
      root.isConnected &&
      doc.visibilityState !== "hidden";

    const settle = () => {
      if (restoreTop != null && restoreTop > 0 && this.activeTab === toTab) {
        root.scrollTop = restoreTop;
        // Lazy sections and images grow the page after first paint; keep reaching for the saved
        // spot for a moment, but yield the instant the person scrolls themselves.
        if (root.scrollTop < restoreTop - 2) {
          const win = winOf(this);
          const until = performance.now() + 900;
          let yielded = false;
          const stop = () => (yielded = true);
          const opts = { passive: true, once: true };
          root.addEventListener("wheel", stop, opts);
          root.addEventListener("touchstart", stop, opts);
          root.addEventListener("keydown", stop, opts);
          const chase = () => {
            if (yielded || !root.isConnected || this.activeTab !== toTab) return;
            if (root.scrollTop < restoreTop - 2) root.scrollTop = restoreTop;
            if (root.scrollTop >= restoreTop - 2 || performance.now() > until) return;
            win.requestAnimationFrame(chase);
          };
          win.requestAnimationFrame(chase);
        }
        try {
          this._viewportBlurCtrl?.update?.();
        } catch (_) {}
      }
      try {
        this._expAfterRender({ navKind, fromTab, toTab, viaTransition: canTransition });
      } catch (err) {
        console.error("[atelier] experience layer:", err);
      }
    };

    if (!canTransition) {
      if (navKind && motionOk) {
        root.setAttribute("data-at-nav", navKind);
        this._expCaptureInk(fromTab);
      } else {
        root.removeAttribute("data-at-nav");
        this._expPrevInk = null;
      }
      const out = await baseRender.call(this, opts);
      settle();
      return out;
    }

    // Warm the cache first so the frozen frame lasts a frame, not a vault scan.
    try {
      await this.collectVaultData(Boolean(opts.force));
    } catch (_) {}
    if (this.activeTab !== toTab || !root.isConnected) {
      const out = await baseRender.call(this, opts);
      settle();
      return out;
    }

    const token = (this._expVtToken = (this._expVtToken || 0) + 1);
    const html = doc.documentElement;
    this._expPrimeInkVars(html, toTab, fromTab);
    root.setAttribute("data-at-nav", navKind);
    html.setAttribute("data-at-nav", navKind);
    root.classList.add("at-vt-live");
    this._expNameLabels(true);
    const clear = () => {
      if (this._expVtToken !== token) return;
      root.classList.remove("at-vt-live");
      this._expNameLabels(false);
      root.removeAttribute("data-at-nav");
      if (html.getAttribute("data-at-nav") === navKind) html.removeAttribute("data-at-nav");
      html.removeAttribute("data-at-ink");
      html.removeAttribute("data-at-hop");
      html.removeAttribute("data-at-from");
      html.removeAttribute("data-at-to");
    };

    let transition;
    try {
      transition = doc.startViewTransition(async () => {
        await baseRender.call(this, opts);
        settle();
      });
    } catch (_) {
      clear();
      const out = await baseRender.call(this, opts);
      settle();
      return out;
    }
    transition.ready?.catch?.(() => {});
    const live = Promise.resolve(transition.finished)
      .catch(() => {})
      .then(() => {
        if (this._expVtLive === live) this._expVtLive = null;
        clear();
      });
    this._expVtLive = live;
    this._expVtObj = transition;
    this._expVtStartedAt = performance.now();
    this._expArmClickThrough(doc, live);
    await transition.updateCallbackDone;
  };

  // Every tab word gets its own layer while a transition runs (any tab id, including new ones).
  const nameLabels = (root, on) => {
    for (const lbl of root?.querySelectorAll?.(".at-topbar .at-nav-pill[data-tab-id] > .at-nav-label") || []) {
      const id = String(lbl.parentElement.getAttribute("data-tab-id") || "").replace(/[^a-z0-9-]/gi, "");
      if (on && id) {
        lbl.style.viewTransitionName = `at-tl-${id}`;
        lbl.style.setProperty("view-transition-class", "at-tl");
      } else {
        lbl.style.removeProperty("view-transition-name");
        lbl.style.removeProperty("view-transition-class");
        if (!lbl.getAttribute("style")) lbl.removeAttribute("style");
      }
    }
  };
  P._expNameLabels = function (on) {
    nameLabels(this.contentEl, on);
  };

  // Chrome delivers clicks to <html> while a transition paints, so a quick click right after a
  // tab switch would vanish. Catch it, settle the transition, and replay it on the real target.
  P._expArmClickThrough = function (doc, live) {
    const root = this.contentEl;
    const html = doc.documentElement;
    const onClick = (e) => {
      if (e.target !== html || !e.isTrusted) return;
      const r = root?.getBoundingClientRect?.();
      if (!r || e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const { clientX: x, clientY: y } = e;
      try {
        this._expVtObj?.skipTransition?.();
      } catch (_) {}
      Promise.resolve(live).then(() => {
        winOf(this).requestAnimationFrame(() => {
          const el = doc.elementFromPoint(x, y);
          if (el && el !== html && root.contains(el) && typeof el.click === "function") el.click();
        });
      });
    };
    doc.addEventListener("click", onClick, true);
    Promise.resolve(live).then(() => setTimeout(() => doc.removeEventListener("click", onClick, true), 0));
  };

  // Shared-element ink: the gliding background behind the active tab.
  P._expPrimeInkVars = function (html, toTab, fromTab) {
    const root = this.contentEl;
    const win = winOf(this);
    // The stage crossfade must never reveal Obsidian's own background through the dip.
    let stageBg = "";
    for (let el = root; el && el !== html && !stageBg; el = el.parentElement) {
      const bg = win.getComputedStyle(el).backgroundColor;
      if (bg && !/^(transparent|rgba\([^)]*,\s*0\))$/.test(bg)) stageBg = bg;
    }
    html.style.setProperty("--at-vt-stage-bg", stageBg || "transparent");
    const ink = root?.querySelector?.(".at-topbar .at-nav-ink");
    const toIsPill = Boolean(root?.querySelector?.(`.at-topbar .at-nav-pill[data-tab-id="${CSS.escape(String(toTab || ""))}"]`));
    if (ink) {
      const cs = win.getComputedStyle(ink);
      html.style.setProperty("--at-vt-ink-color", cs.backgroundColor || "transparent");
      html.style.setProperty("--at-vt-ink-image", cs.backgroundImage || "none");
      html.style.setProperty("--at-vt-ink-shadow", cs.boxShadow || "none");
      html.style.setProperty("--at-vt-ink-radius", cs.borderTopLeftRadius || "999px");
    }
    if (ink && !toIsPill) html.setAttribute("data-at-ink", "exit");
    else if (!ink && toIsPill) html.setAttribute("data-at-ink", "enter");
    else html.removeAttribute("data-at-ink");

    // Long hops: the pill drains to an underline that slides beneath the words, then refills.
    const ids = this._getOrderedStudioTabs().map(([id]) => id);
    const a = ids.indexOf(fromTab);
    const b = ids.indexOf(toTab);
    if (ink && toIsPill && a >= 0 && b >= 0) {
      html.setAttribute("data-at-hop", Math.abs(a - b) > 1 ? "far" : "near");
      html.setAttribute("data-at-from", String(fromTab));
      html.setAttribute("data-at-to", String(toTab));
    } else {
      html.removeAttribute("data-at-hop");
    }
  };

  // Fallback ink glide (no View Transitions): remember where the ink was.
  P._expCaptureInk = function (fromTab) {
    const pill = this.contentEl?.querySelector?.(`.at-topbar .at-nav-pill[data-tab-id="${CSS.escape(String(fromTab || ""))}"]`);
    this._expPrevInk = pill ? pill.getBoundingClientRect() : null;
  };

  P._expAfterRender = function (info = {}) {
    const root = this.contentEl;
    if (!root || !root.isConnected) return;
    let topbar = root.querySelector(":scope > .atelier-studio-shell > .at-topbar");
    if (!topbar) {
      this._expTopbar = null;
      return;
    }
    this._expDecorateNav(topbar, info);
    if (root.classList.contains("at-vt-live")) this._expNameLabels(true);
    this._expCompactActions(topbar);
    const prev = this._expTopbar;
    this._expTopbar = topbar;
    this._expPaintBrand();
    this._expBreathingBand(topbar);
    this._expBindChrome();
    this._expSyncChrome(true);
    // Data refreshes (Homelab, Bookmarks…) rebuild the whole view. When the painted bar comes
    // out identical, keep the original nodes so a tap already in flight still lands on its button.
    if (prev && prev !== topbar && !prev.isConnected && !info.navKind && !root.classList.contains("at-vt-live")) {
      nameLabels(prev, false);
      // Scroll-fade hints update on their own timeline; they are state, not structure.
      const sig = (el) =>
        el.outerHTML.replace(/ data-(?:fade-(?:left|right|top|bottom|overflow)|scroll-(?:left|right|top|bottom)|has-overflow)="[^"]*"/g, "");
      if (sig(prev) === sig(topbar)) {
        const rails = (el) => Array.from(el.querySelectorAll("[data-fade-axis], [data-at-rail-track]"));
        const fresh = rails(topbar).map((r) => [r.scrollLeft, r.scrollTop]);
        topbar.replaceWith(prev);
        this._expTopbar = prev;
        rails(prev).forEach((r, i) => {
          if (!fresh[i]) return;
          r.scrollLeft = fresh[i][0];
          r.scrollTop = fresh[i][1];
          r.dispatchEvent(new Event("scroll"));
        });
        this._expSyncChrome(true);
      }
    }
  };

  // Breathing band: a fixed band of open sky under the pinned bar. Setup guides live inside it,
  // so closing one leaves the same calm space (the aurora shows through) instead of snapping
  // the page up. Height is the person's "Page breathing room" setting.
  P._expBreathingBand = function (topbar) {
    const root = this.contentEl;
    const shell = topbar?.parentElement;
    if (!root || !shell) return;
    const air = EXPERIENCE_CORE.resolvePageAir(this.plugin?.settings?.pageBreathingRoom);
    root.style.setProperty("--at-page-air", `${air}px`);
    let band = shell.querySelector(":scope > .at-page-air");
    if (!band) {
      band = topbar.ownerDocument.createElement("div");
      band.className = "at-page-air";
      band.setAttribute("aria-hidden", "true");
    }
    if (band.previousElementSibling !== topbar) topbar.after(band);
    const guide = shell.querySelector(":scope > .at-space-guide-host");
    if (guide) {
      band.appendChild(guide);
      band.removeAttribute("aria-hidden");
    }
  };

  P._expDecorateNav = function (topbar, info = {}) {
    const tabs = this._getOrderedStudioTabs();
    const targets = EXPERIENCE_CORE.chordTargets(tabs);
    const keyById = {};
    for (const t of targets) keyById[t.id] = t.key.toUpperCase();
    const pills = Array.from(topbar.querySelectorAll(".at-nav-pill[data-tab-id]"));
    pills.forEach((pill, idx) => {
      const id = pill.getAttribute("data-tab-id");
      const label = (pill.textContent || "").trim();
      if (!pill.querySelector(":scope > .at-nav-label")) {
        for (const node of Array.from(pill.childNodes)) {
          if (node.nodeType !== 3 || !node.textContent.trim()) continue;
          const span = pill.ownerDocument.createElement("span");
          span.className = "at-nav-label";
          node.replaceWith(span);
          span.appendChild(node);
        }
      }
      const chord = keyById[id] ? ` · G ${keyById[id]}` : "";
      if (!pill.getAttribute("title")) pill.setAttribute("title", `${label} · ${idx + 1}${chord}`);
      if (pill.classList.contains("active") && !pill.querySelector(":scope > .at-nav-ink")) {
        const ink = pill.ownerDocument.createElement("span");
        ink.className = "at-nav-ink";
        ink.setAttribute("aria-hidden", "true");
        pill.prepend(ink);
        pill.classList.add("has-ink");
      }
    });

    // Origin tagging: tab-bar navigation restores scroll, deep links don't.
    if (!topbar._expOriginBound) {
      topbar._expOriginBound = true;
      topbar.addEventListener(
        "click",
        (e) => {
          if (e.target?.closest?.('.at-nav-pill[data-tab-id], [data-action="open-profile"]')) this._expNavOrigin = "bar";
        },
        true
      );
      topbar.addEventListener(
        "keydown",
        (e) => {
          if (!e.altKey && /^(ArrowLeft|ArrowRight|Home|End)$/.test(e.key) && e.target?.closest?.(".at-nav-pill")) {
            this._expNavOrigin = "bar";
          }
        },
        true
      );
    }

    // Fallback glide when View Transitions are unavailable
    if (!info.viaTransition && info.navKind && this._expPrevInk && motionAllowed(this)) {
      const ink = topbar.querySelector(".at-nav-pill.active > .at-nav-ink");
      const prev = this._expPrevInk;
      this._expPrevInk = null;
      if (ink && typeof ink.animate === "function") {
        const now = ink.parentElement.getBoundingClientRect();
        const dl = prev.left - now.left;
        const dr = now.right - prev.right;
        if (Math.abs(dl) > 1 || Math.abs(dr) > 1) {
          ink.animate(
            [
              { left: `${dl}px`, right: `${dr}px` },
              { left: "0px", right: "0px" },
            ],
            { duration: 340, easing: "cubic-bezier(0.3, 1.08, 0.4, 1)" }
          );
        }
      }
    }
  };

  // Phone-width chrome: icon forms the CSS can switch to (text content is unchanged).
  P._expCompactActions = function (topbar) {
    const actions = topbar.querySelector(":scope > .at-top-actions");
    if (!actions) return;
    // Six round targets (canvas tabs add Customize) need tighter spacing on a phone.
    actions.classList.toggle("at-acts-dense", actions.childElementCount >= 6);
    const doc = topbar.ownerDocument;
    const cap = actions.querySelector(":scope > .at-global-capture");
    if (cap && !cap.querySelector(".at-cap-label") && cap.childElementCount === 0) {
      const m = /^\s*\+\s*(.+)$/.exec(cap.textContent || "");
      if (m) {
        cap.textContent = "";
        const plus = doc.createElement("span");
        plus.className = "at-cap-plus";
        plus.textContent = "+";
        const lbl = doc.createElement("span");
        lbl.className = "at-cap-label";
        lbl.textContent = ` ${m[1]}`;
        cap.append(plus, lbl);
        if (!cap.getAttribute("aria-label")) cap.setAttribute("aria-label", m[1]);
      }
    }
    const pill = actions.querySelector(".at-search-wrap .at-cmd-pill");
    if (pill && !pill.querySelector(".at-cmd-ico")) {
      const key = doc.createElement("span");
      key.className = "at-cmd-key";
      while (pill.firstChild) key.appendChild(pill.firstChild);
      const ico = doc.createElement("span");
      ico.className = "at-cmd-ico";
      ico.setAttribute("aria-hidden", "true");
      if (typeof mountAtIcon === "function") mountAtIcon(ico, "search", { size: 15 });
      pill.append(ico, key);
      if (!pill.getAttribute("aria-label")) pill.setAttribute("aria-label", "Search");
    }
  };

  // ---------------------------------------------------------------------------
  // 2. Sticky glass chrome
  // ---------------------------------------------------------------------------
  P._expBindChrome = function () {
    const root = this.contentEl;
    if (!root) return;
    root.classList.add("at-sticky-chrome");
    const owner = this._viewAbortCtrl || "none";
    if (this._expChromeOwner === owner) return;
    this._expChromeOwner = owner;
    let raf = 0;
    const win = winOf(this);
    const onScroll = () => {
      if (raf) return;
      raf = win.requestAnimationFrame(() => {
        raf = 0;
        this._expSyncChrome(false);
      });
    };
    this._bindViewDomEvent(root, "scroll", onScroll, { passive: true });
    if (typeof win.ResizeObserver === "function") {
      const ro = new win.ResizeObserver(() => this._expSyncChrome(false));
      ro.observe(root);
      this._expChromeRO = ro;
      this._registerViewCleanup(() => {
        try {
          ro.disconnect();
        } catch (_) {}
        if (this._expChromeRO === ro) this._expChromeRO = null;
      });
    }
  };

  P._expSyncChrome = function (fromRender) {
    const root = this.contentEl;
    const topbar = this._expTopbar;
    if (!root || !topbar || !topbar.isConnected) return;
    const st = root.scrollTop;
    const offset = topbar.getBoundingClientRect().top - root.getBoundingClientRect().top;
    const stuck = st > 2 && offset <= 1.5;
    topbar.classList.toggle("is-stuck", stuck);
    root.classList.toggle("at-chrome-stuck", stuck);

    const prevTop = typeof this._expLastScrollTop === "number" ? this._expLastScrollTop : st;
    const delta = st - prevTop;
    this._expLastScrollTop = st;
    const doc = docOf(this);
    const narrow = root.clientWidth < 720;
    const busy =
      topbar.contains(doc.activeElement) ||
      Boolean(topbar.querySelector(".at-sync-pop")) ||
      Array.from(topbar.querySelectorAll(".at-search-drop")).some((d) => d.style.display && d.style.display !== "none");
    let tucked = topbar.classList.contains("is-tucked");
    if (fromRender || !narrow || !stuck || busy || st < 140) tucked = false;
    else if (delta > 6) tucked = true;
    else if (delta < -4) tucked = false;
    topbar.classList.toggle("is-tucked", tucked);
    root.classList.toggle("at-chrome-tucked", tucked);

    const h = Math.round(topbar.offsetHeight || 0);
    if (h > 0 && h !== this._expChromeH) {
      this._expChromeH = h;
      root.style.setProperty("--at-chrome-h", `${h}px`);
    }
  };

  // ---------------------------------------------------------------------------
  // 4. g-chord navigation
  // ---------------------------------------------------------------------------
  P.handleKeyDown = function experienceHandleKeyDown(e) {
    if (this._expHandleChord(e)) return;
    return baseHandleKeyDown.call(this, e);
  };

  P._expHandleChord = function (e) {
    if (!e || e.defaultPrevented) return false;
    if (this.app?.workspace?.activeLeaf?.view !== this) return false;
    const doc = docOf(this);
    const pending = this._expChord;
    const tag = String(e.target?.tagName || "").toUpperCase();
    const editable = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(e.target?.isContentEditable);
    const blocked = Boolean(doc.querySelector(".modal-container, .at-focus-overlay, dialog[open]"));
    if (editable || blocked || e.metaKey || e.ctrlKey || e.altKey) {
      if (pending) this._expEndChord();
      return false;
    }
    const key = String(e.key || "");
    if (pending) {
      if (key === "Shift") return true;
      e.preventDefault();
      if (typeof e.stopPropagation === "function") e.stopPropagation();
      const target = pending.map[key.toLowerCase()];
      this._expEndChord();
      if (target) this._expGo(target);
      return true;
    }
    if (key === "g" && !e.shiftKey && !e.repeat) {
      e.preventDefault();
      this._expStartChord();
      return true;
    }
    if (/^[1-9]$/.test(key)) this._expNavOrigin = "bar";
    return false;
  };

  P._expPositionChord = function () {
    const pending = this._expChord;
    const hud = pending?.hud;
    const root = this.contentEl;
    if (!hud || !hud.isConnected || !root) return;
    const doc = docOf(this);
    const rect = root.getBoundingClientRect?.();
    if (!rect) return;
    const blockers = [];
    if (doc.querySelector("dialog.at-reminder-overlay[open]")) {
      this._expEndChord(true);
      return;
    }
    hud.style.maxWidth = Math.max(0, rect.width - 32) + "px";
    const blockerSel = ".at-reminder-pill-host, .at-reminder-pill, .at-focus-mini-bar, .at-undo-toast:not(.leaving)";
    for (const el of Array.from(doc.querySelectorAll(blockerSel))) {
      const r = el.getBoundingClientRect?.();
      if (r && r.height > 0 && r.width > 0) blockers.push(r);
    }
    const topY = EXPERIENCE_CORE.computeChordTop(rect, blockers, 16, hud.offsetWidth / 2);
    hud.style.maxHeight = Math.max(0, topY - rect.top - 8) + "px";
    hud.style.overflowY = "auto";
    hud.style.left = `${Math.round(rect.left + rect.width / 2)}px`;
    hud.style.top = `${topY}px`;
    hud.style.transitionProperty = "opacity, transform";
    hud.classList.toggle("is-lifted", topY < Math.round(rect.bottom - 26));
  };

  P._expStartChord = function () {
    this._expEndChord(true);
    const includeProfile =
      typeof CORE !== "undefined" && typeof CORE.isSpaceEnabled === "function"
        ? CORE.isSpaceEnabled(this.plugin?.settings, "profile")
        : this.plugin?.settings?.showProfileButton !== false;
    const targets = EXPERIENCE_CORE.chordTargets(this._getOrderedStudioTabs(), { includeProfile });
    const map = EXPERIENCE_CORE.chordMap(targets);
    const doc = docOf(this);
    const win = winOf(this);
    const root = this.contentEl;
    const hud = doc.createElement("div");
    hud.className = "at-chord-hud";
    if (doc.body?.classList?.contains("theme-light")) hud.classList.add("is-light");
    hud.setAttribute("role", "status");
    hud.setAttribute("aria-live", "polite");
    const lead = doc.createElement("span");
    lead.className = "at-chord-lead";
    lead.textContent = "Go to";
    hud.appendChild(lead);
    for (const t of targets) {
      const item = doc.createElement("button");
      item.type = "button";
      item.className = `at-chord-item${t.id === this.activeTab ? " is-here" : ""}`;
      item.setAttribute("data-chord-target", t.id);
      const kbd = doc.createElement("kbd");
      kbd.textContent = t.key.toUpperCase();
      item.appendChild(kbd);
      item.appendChild(doc.createTextNode(t.label));
      item.addEventListener("click", (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this._expEndChord(true);
        this._expGo(t.id);
      });
      hud.appendChild(item);
    }
    const accent = root ? win.getComputedStyle(root).getPropertyValue("--at-accent").trim() : "";
    if (accent) hud.style.setProperty("--at-accent", accent);
    doc.body.appendChild(hud);
    doc.body.classList.add("at-chord-hud-open");
    const onReposition = () => this._expPositionChord();
    const onDismiss = () => this._expEndChord(true);
    const armTimer = (ms = 2200) => {
      if (!this._expChord || this._expChord.hud !== hud) return;
      win.clearTimeout(this._expChord.timer);
      this._expChord.timer = win.setTimeout(() => this._expEndChord(), ms);
    };
    hud.addEventListener("pointerenter", () => armTimer(3600));
    win.addEventListener("atelier:reposition-chord", onReposition);
    win.addEventListener("atelier:dismiss-chord", onDismiss);
    win.addEventListener("resize", onReposition, { passive: true });
    const timer = win.setTimeout(() => this._expEndChord(), 2200);
    const observer = new win.ResizeObserver(onReposition);
    observer.observe(root);
    observer.observe(hud);
    doc.querySelectorAll(".at-reminder-pill-host").forEach(el => observer.observe(el));
    this._expChord = { map, hud, timer, onReposition, onDismiss, observer };
    this._expPositionChord();
    win.requestAnimationFrame(() => {
      if (this._expChord?.hud === hud) {
        this._expPositionChord();
        hud.classList.add("is-on");
      }
    });
  };

  P._expEndChord = function (immediate = false) {
    const pending = this._expChord;
    if (!pending) return;
    this._expChord = null;
    const win = winOf(this);
    const doc = docOf(this);
    pending.observer?.disconnect();
    win.clearTimeout(pending.timer);
    if (pending.onReposition) {
      win.removeEventListener("atelier:reposition-chord", pending.onReposition);
      win.removeEventListener("resize", pending.onReposition);
    }
    if (pending.onDismiss) win.removeEventListener("atelier:dismiss-chord", pending.onDismiss);
    doc.body?.classList?.remove("at-chord-hud-open");
    const hud = pending.hud;
    if (!hud) return;
    if (immediate || !motionAllowed(this)) {
      hud.remove();
      return;
    }
    hud.classList.remove("is-on");
    win.setTimeout(() => hud.remove(), 180);
  };

  P._expGo = function (target) {
    if (target === "@settings") {
      this.app.setting?.open?.();
      this.app.setting?.openTabById?.("atelier-home");
      return;
    }
    if (target === "@today") {
      this.plugin.openTodayNote?.();
      return;
    }
    if (this.activeTab === target) {
      this.contentEl?.scrollTo?.({ top: 0, behavior: motionAllowed(this) ? "smooth" : "auto" });
      return;
    }
    if (typeof this.navigateToTab === "function") {
      this.navigateToTab(target, {
        origin: "bar",
        beforeRender: target === "profile" ? () => { this.profileSection = "overview"; } : undefined,
      });
      return;
    }
    if (target === "profile") this.profileSection = "overview";
    this.plugin.playSound?.("tab");
    this._expNavOrigin = "bar";
    this.activeTab = target;
    this.render({ preserveScroll: false });
  };

  // ---------------------------------------------------------------------------
  // 5. Ambient sync light (brand mark) + popover
  // ---------------------------------------------------------------------------
  P._expHasConnector = function () {
    const s = this.plugin?.settings || {};
    return Boolean(!IS_PUBLIC_RELEASE && (s.enableStore || s.enableEmail || s.showServerTab));
  };

  P._expSyncReport = function () {
    const data = this._expLastData || {};
    const plugin = this.plugin;
    return EXPERIENCE_CORE.syncHealth(data.syncState, Date.now(), {
      inFlight: (plugin?._atSyncInFlight || 0) > 0,
      fallbackUpdatedAt: data.snapshots?.["Planify-Tasks"]?.fm?.synced_at || "",
    });
  };

  P._expSyncHeadline = function (report) {
    const df = this.plugin?.settings?.dateFormat || "MMM D";
    const today = window.moment().format("YYYY-MM-DD");
    const stamp = report.updatedRaw
      ? typeof CORE.formatTimestampDisplay === "function"
        ? CORE.formatTimestampDisplay(report.updatedRaw, tf(this), { dateFormat: df, todayStr: today })
        : report.updatedRaw
      : "";
    switch (report.level) {
      case "syncing":
        return { title: "Syncing…", sub: stamp ? `Last synced ${stamp}` : "" };
      case "error":
        return { title: "Sync needs attention", sub: stamp ? `Last good sync ${stamp}` : "Every service is unreachable" };
      case "partial":
        return {
          title: `${report.errors.length} service${report.errors.length === 1 ? "" : "s"} offline`,
          sub: stamp ? `Synced ${stamp}` : "",
        };
      case "stale":
        return { title: `Last synced ${EXPERIENCE_CORE.formatSpan(report.ageMin || 0)} ago`, sub: stamp };
      case "ok":
        return { title: stamp ? `Synced ${stamp}` : "Synced", sub: "" };
      default:
        return { title: "Not synced yet", sub: "" };
    }
  };

  P._expPaintBrand = function () {
    const topbar = this._expTopbar;
    const brand = topbar?.querySelector?.(":scope > .at-brand");
    if (!brand) return;
    if (!this._expHasConnector()) {
      brand.removeAttribute("data-sync");
      return;
    }
    const report = this._expSyncReport();
    const head = this._expSyncHeadline(report);
    brand.setAttribute("data-sync", report.level);
    brand.classList.add("is-live");
    brand.setAttribute("role", "button");
    brand.setAttribute("tabindex", "0");
    brand.setAttribute("aria-haspopup", "dialog");
    // One tooltip only: Obsidian already renders aria-label as a tooltip, so a native
    // title on top of it draws two overlapping bubbles.
    brand.setAttribute("aria-label", `Sync · ${head.title}${head.sub ? ` · ${head.sub}` : ""}`);
    brand.removeAttribute("title");
    const fresh = this.plugin?._atSyncFinishedAt && Date.now() - this.plugin._atSyncFinishedAt < 2600 && report.level === "ok";
    brand.classList.toggle("is-fresh", Boolean(fresh));
    if (!brand._expBound) {
      brand._expBound = true;
      brand.addEventListener("click", (e) => {
        e.preventDefault();
        this._expToggleSyncPop();
      });
      brand.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this._expToggleSyncPop();
        }
      });
    }
    const pop = topbar.querySelector(":scope > .at-sync-pop");
    if (pop) this._expFillSyncPop(pop, report);
  };

  P._expToggleSyncPop = function (force) {
    const topbar = this._expTopbar;
    if (!topbar) return;
    const existing = topbar.querySelector(":scope > .at-sync-pop");
    const open = typeof force === "boolean" ? force : !existing;
    const brand = topbar.querySelector(":scope > .at-brand");
    if (!open) {
      existing?.remove();
      brand?.setAttribute("aria-expanded", "false");
      if (this._expPopCleanup) {
        this._expPopCleanup();
        this._expPopCleanup = null;
      }
      return;
    }
    if (existing) return;
    const doc = docOf(this);
    const pop = doc.createElement("div");
    pop.className = "at-sync-pop";
    pop.setAttribute("role", "dialog");
    pop.setAttribute("aria-label", "Sync status");
    topbar.appendChild(pop);
    brand?.setAttribute("aria-expanded", "true");
    this._expFillSyncPop(pop, this._expSyncReport());
    const onDown = (e) => {
      if (pop.contains(e.target) || brand?.contains(e.target)) return;
      this._expToggleSyncPop(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        this._expToggleSyncPop(false);
        brand?.focus?.();
      }
    };
    doc.addEventListener("pointerdown", onDown, true);
    doc.addEventListener("keydown", onKey, true);
    const cleanup = () => {
      doc.removeEventListener("pointerdown", onDown, true);
      doc.removeEventListener("keydown", onKey, true);
    };
    this._expPopCleanup = cleanup;
    this._registerCleanup(() => {
      cleanup();
      if (this._expPopCleanup === cleanup) this._expPopCleanup = null;
    });
    pop.querySelector("button")?.focus?.({ preventScroll: true });
  };

  P._expFillSyncPop = function (pop, report) {
    const doc = docOf(this);
    const head = this._expSyncHeadline(report);
    while (pop.firstChild) pop.removeChild(pop.firstChild);
    pop.setAttribute("data-sync", report.level);
    const top = doc.createElement("div");
    top.className = "at-sync-pop-head";
    const dot = doc.createElement("span");
    dot.className = "at-sync-pop-dot";
    top.appendChild(dot);
    const txt = doc.createElement("div");
    txt.className = "at-sync-pop-txt";
    const t1 = doc.createElement("div");
    t1.className = "at-sync-pop-title";
    t1.textContent = head.title;
    txt.appendChild(t1);
    if (head.sub) {
      const t2 = doc.createElement("div");
      t2.className = "at-sync-pop-sub";
      t2.textContent = head.sub;
      txt.appendChild(t2);
    }
    top.appendChild(txt);
    pop.appendChild(top);

    const byRank = (a, b) => a.rank - b.rank || a.label.localeCompare(b.label);
    const addRows = (rows, kicker) => {
      if (rows.length === 0) return;
      const group = doc.createElement("div");
      group.className = "at-sync-pop-rows";
      if (kicker) {
        const k = doc.createElement("div");
        k.className = "at-sync-pop-kicker";
        k.textContent = kicker;
        group.appendChild(k);
      }
      for (const r of rows.slice().sort(byRank)) {
        const row = doc.createElement("div");
        row.className = `at-sync-pop-row is-${r.kind}`;
        const rd = doc.createElement("span");
        rd.className = "at-sync-pop-row-dot";
        row.appendChild(rd);
        const name = doc.createElement("span");
        name.className = "at-sync-pop-row-name";
        name.textContent = r.label;
        row.appendChild(name);
        const det = doc.createElement("span");
        det.className = "at-sync-pop-row-det";
        det.textContent = r.detail;
        det.title = r.detail;
        row.appendChild(det);
        group.appendChild(row);
      }
      pop.appendChild(group);
    };
    addRows(report.errors, "Needs attention");
    addRows(
      report.rows.filter((r) => r.kind === "ok" || r.kind === "unknown"),
      report.errors.length > 0 ? "Live" : ""
    );
    if (report.off.length > 0) {
      const off = doc.createElement("div");
      off.className = "at-sync-pop-off";
      const k = doc.createElement("span");
      k.className = "at-sync-pop-kicker";
      k.textContent = "Not connected";
      off.appendChild(k);
      const names = doc.createElement("span");
      names.className = "at-sync-pop-off-list";
      names.textContent = report.off
        .slice()
        .sort(byRank)
        .map((r) => r.label)
        .join(", ");
      off.title = report.off.map((r) => `${r.label}: ${r.summary || "not configured"}`).join("\n");
      off.appendChild(names);
      pop.appendChild(off);
    }

    const acts = doc.createElement("div");
    acts.className = "at-sync-pop-acts";
    const syncBtn = doc.createElement("button");
    syncBtn.type = "button";
    syncBtn.className = "at-sync-pop-btn primary";
    syncBtn.textContent = report.level === "syncing" ? "Syncing…" : "Sync now";
    syncBtn.disabled = report.level === "syncing";
    syncBtn.addEventListener("click", () => {
      this.invalidateCache(false, "", true);
      this.runSyncNow();
    });
    acts.appendChild(syncBtn);
    if (this.plugin?.settings?.showServerTab) {
      const labBtn = doc.createElement("button");
      labBtn.type = "button";
      labBtn.className = "at-sync-pop-btn";
      labBtn.textContent = "Homelab";
      labBtn.addEventListener("click", () => {
        this._expToggleSyncPop(false);
        if (this.activeTab === "ecosystem") return;
        if (typeof this.navigateToTab === "function") {
          this.navigateToTab("ecosystem", {
            beforeRender: () => {
              this.homelabSection = "sync";
            },
          });
          return;
        }
        this.plugin.playSound?.("tab");
        this.activeTab = "ecosystem";
        this.homelabSection = "sync";
        this.render({ preserveScroll: false });
      });
      acts.appendChild(labBtn);
    }
    pop.appendChild(acts);
  };

  if (typeof baseRunSyncNow === "function") {
    P.runSyncNow = async function experienceRunSyncNow(...args) {
      const plugin = this.plugin;
      plugin._atSyncInFlight = (plugin._atSyncInFlight || 0) + 1;
      forEachStudioView(plugin, (v) => v._expPaintBrand());
      try {
        return await baseRunSyncNow.apply(this, args);
      } finally {
        plugin._atSyncInFlight = Math.max(0, (plugin._atSyncInFlight || 1) - 1);
        plugin._atSyncFinishedAt = Date.now();
        forEachStudioView(plugin, (v) => v._expPaintBrand());
      }
    };
  }

  // ---------------------------------------------------------------------------
  // 6. Day Arc — today's timeline inside the Home hero
  // ---------------------------------------------------------------------------
  P.renderDayArc = function (parent, data, todayStr) {
    if (!parent) return null;
    const blocks = [
      ...((data?.tasksByDate || {})[todayStr] || [])
        .filter((t) => t && t.startTime && !t.isEmail)
        .map((t) => {
          let color = "";
          try {
            color = typeof this._getTaskBlockColor === "function" ? this._getTaskBlockColor(t) : "";
          } catch (_) {}
          return { kind: "task", startTime: t.startTime, endTime: t.endTime || "", title: t.text, task: t, color };
        }),
      ...((data?.eventsByDate || {})[todayStr] || [])
        .filter((ev) => ev && ev.startTime)
        .map((ev) => ({ kind: "event", startTime: ev.startTime, endTime: ev.endTime || "", title: ev.title, event: ev, color: ev.color || "" })),
    ];

    const nowMin = () => {
      const m = window.moment();
      return m.hours() * 60 + m.minutes();
    };
    const wrap = parent.createDiv({ cls: "at-day-arc", attr: { role: "group", "aria-label": "Today's timeline" } });
    const cap = wrap.createDiv({ cls: "at-day-arc-cap" });
    const kicker = cap.createSpan({ cls: "at-day-arc-kicker" });
    const title = cap.createEl("button", { cls: "at-day-arc-title", attr: { type: "button" } });
    const meta = cap.createSpan({ cls: "at-day-arc-meta" });
    const track = wrap.createDiv({ cls: "at-day-arc-track" });
    const past = track.createDiv({ cls: "at-day-arc-past", attr: { "aria-hidden": "true" } });
    const ticksEl = wrap.createDiv({ cls: "at-day-arc-ticks", attr: { "aria-hidden": "true" } });

    let arc = EXPERIENCE_CORE.buildDayArc(blocks, nowMin());
    let laidOut = "";
    const layout = () => {
      const key = `${arc.startMin}-${arc.endMin}`;
      if (key === laidOut) return;
      laidOut = key;
      arc.segments.forEach((seg, i) => {
        const el = segEls[i];
        if (!el) return;
        el.style.left = `${seg.leftPct.toFixed(3)}%`;
        el.style.width = `${seg.widthPct.toFixed(3)}%`;
      });
      while (ticksEl.firstChild) ticksEl.removeChild(ticksEl.firstChild);
      arc.ticks.forEach((t, i) => {
        const lbl = ticksEl.createSpan({ text: fmtTime(this, EXPERIENCE_CORE.minutesToHHMM(t === 24 * 60 ? 0 : t)) });
        if (arc.tickMinor[i]) lbl.classList.add("is-minor");
        lbl.style.left = `${(((t - arc.startMin) / (arc.endMin - arc.startMin)) * 100).toFixed(3)}%`;
      });
    };
    const segEls = arc.segments.map((seg) => {
      const range = fmtRange(this, seg.startTime, seg.endTime);
      const el = track.createEl("button", {
        cls: `at-day-arc-seg${seg.kind === "event" ? " is-event" : ""}`,
        attr: { type: "button", title: `${range} · ${seg.title}`, "aria-label": `${range}, ${seg.title}` },
      });
      if (seg.color && !/^var\(/.test(seg.color)) el.style.setProperty("--seg-color", seg.color);
      el.addEventListener("click", () => this._expOpenArcBlock(seg, todayStr));
      return el;
    });
    const needle = track.createDiv({ cls: "at-day-arc-now", attr: { "aria-hidden": "true" } });

    let described = null;
    const paint = () => {
      arc = EXPERIENCE_CORE.buildDayArc(blocks, nowMin());
      layout();
      arc.segments.forEach((seg, i) => {
        const el = segEls[i];
        if (!el) return;
        el.classList.toggle("is-past", seg.state === "past");
        el.classList.toggle("is-now", seg.state === "now");
        el.classList.toggle("is-next", Boolean(arc.next && arc.next === seg));
      });
      past.style.width = `${arc.nowPct.toFixed(3)}%`;
      needle.style.left = `${arc.nowPct.toFixed(3)}%`;
      described = EXPERIENCE_CORE.describeNow(arc);
      wrap.setAttribute("data-kind", described.kind);
      kicker.textContent =
        described.kind === "next" && described.block
          ? `${described.kicker} · ${fmtTime(this, described.block.startTime)}`
          : described.kicker;
      title.textContent = described.title;
      const until = described.kind === "now" && described.block?.endTime ? ` · until ${fmtTime(this, described.block.endTime)}` : "";
      meta.textContent = described.meta ? `${described.meta}${until}` : "";
      title.setAttribute(
        "title",
        described.block ? `${fmtRange(this, described.block.startTime, described.block.endTime)} · ${described.block.title}` : "Open today in Tasks & Calendar"
      );
    };
    title.addEventListener("click", () => {
      if (described?.block) this._expOpenArcBlock(described.block, todayStr);
      else this._expOpenDay(todayStr);
    });
    paint();
    const timer = window.setInterval(() => {
      if (!wrap.isConnected) return;
      // After midnight this hero describes yesterday: hold still until the next render.
      if (todayStr && window.moment().format("YYYY-MM-DD") !== todayStr) {
        wrap.classList.add("is-stale");
        window.clearInterval(timer);
        return;
      }
      paint();
    }, 30000);
    this._registerCleanup(() => window.clearInterval(timer));
    return wrap;
  };

  P._expOpenDay = function (todayStr) {
    const targetDate = todayStr || window.moment().format("YYYY-MM-DD");
    if (typeof this.navigateToTab === "function") {
      this.navigateToTab("calendar", {
        calendarView: "day",
        beforeRender: () => {
          this.selectedDate = targetDate;
          this.calMonth = window.moment(targetDate).startOf("month");
        },
        fallback: () => this.plugin.openTodayNote?.(),
      });
      return;
    }
    this.selectedDate = targetDate;
    this.calMonth = window.moment(this.selectedDate).startOf("month");
    this.calMode = "day";
    this.plugin.playSound?.("tab");
    this.activeTab = "calendar";
    this.render({ preserveScroll: false });
  };

  P._expOpenArcBlock = function (seg, todayStr) {
    if (seg?.kind === "task" && seg.task) {
      this.openTaskInspector(seg.task);
      return;
    }
    this._expOpenDay(todayStr);
  };
})();

// ---------------------------------------------------------------------------
// 7. Global Dictation & Accessibility Controller (opt-in via enableGlobalDictation)
// ---------------------------------------------------------------------------
(() => {
  if (typeof AtelierHomePlugin === "undefined" || !AtelierHomePlugin.prototype) return;

  const ALLOW_INP = /^(|text|search|url|email|tel)$/;
  const q = (fn) => { try { return fn(); } catch (_) {} };
  const fireInput = (el) => el.dispatchEvent(new Event("input", { bubbles: true }));
  const sa = (e, k, v) => e.setAttribute(k, v);
  const tagOf = (el) => String(el?.tagName || "").toUpperCase();

  const isDictatableField = (el) => {
    if (!el || el.nodeType !== 1 || !el.isConnected || el.disabled || el.readOnly || el.getAttribute("aria-disabled") === "true" || el.closest?.(".at-dict-ignore,.at-dict-pill")) return false;
    const tag = tagOf(el);
    return tag === "TEXTAREA" || (tag === "INPUT" ? ALLOW_INP.test(String(el.type || "").toLowerCase()) : Boolean(el.isContentEditable || el.closest?.('.cm-content[contenteditable="true"]')));
  };

  const resolveTarget = (el) => {
    if (!el || el.nodeType !== 1 || el.closest?.(".at-dict-pill,.at-dict-ignore")) return null;
    const cm = el.closest?.(".cm-content");
    return cm && isDictatableField(cm) ? cm : isDictatableField(el) ? el : null;
  };

  const isSafeUrl = (raw) => {
    try { const p = new URL(String(raw || "").trim()); return p.protocol === "https:" || (p.protocol === "http:" && /^(127\.0\.0\.1|localhost|\[::1\]|::1)$/i.test(p.hostname)); }
    catch (_) { return false; }
  };

  const getCm = (el, plugin) => {
    if (!el?.classList?.contains("cm-content") && !el?.closest?.(".cm-content")) return null;
    const ae = plugin?.app?.workspace?.activeEditor, ed = ae?.editor, host = ae?.containerEl || ae?.contentEl;
    return ed?.replaceSelection && (!host?.contains || host.contains(el)) ? ed : null;
  };

  const smartChunk = (prev, text, raw) => (raw ? text : (prev.length > 0 && !/[\s\n([{"']$/.test(prev) && !/^[,.;:!?)\]}]/.test(text) ? " " : "") + text);

  const insertText = (el, text, plugin = null, raw = false) => {
    if (!el?.isConnected || !text) return;
    const tag = tagOf(el);
    if (tag === "INPUT" || tag === "TEXTAREA") {
      const st = Number.isFinite(el.selectionStart) ? el.selectionStart : el.value.length, en = Number.isFinite(el.selectionEnd) ? el.selectionEnd : el.value.length;
      const ch = smartChunk(el.value.slice(0, st), text, raw);
      if (el.setRangeText) el.setRangeText(ch, st, en, "end"); else el.value = el.value.slice(0, st) + ch + el.value.slice(en);
      return fireInput(el);
    }
    const cm = getCm(el, plugin);
    if (cm) {
      let prev = "";
      q(() => { const cur = cm.getCursor?.(); if (cur) prev = String(cm.getLine?.(cur.line) || "").slice(0, cur.ch); });
      return cm.replaceSelection(smartChunk(prev, text, raw));
    }
    if (el.isContentEditable) {
      el.focus();
      let prev = "";
      q(() => { const r = window.getSelection?.()?.rangeCount ? window.getSelection().getRangeAt(0) : null; if (r) prev = String(r.startContainer?.textContent || "").slice(0, r.startOffset); });
      const ch = smartChunk(prev, text, raw);
      if (!q(() => document.execCommand("insertText", false, ch))) { el.textContent = `${el.textContent || ""}${ch}`; fireInput(el); }
    }
  };

  const findScroller = (el) => {
    for (let c = el; c && c !== document.body && c !== document.documentElement; c = c.parentElement) {
      const s = typeof getComputedStyle === "function" ? getComputedStyle(c) : null;
      if (s && /(auto|scroll)/.test(s.overflowY) && c.scrollHeight > c.clientHeight + 8) return c;
    }
    return document.querySelector(".at-stage-scroll,.workspace-leaf.mod-active .view-content") || document.scrollingElement || document.documentElement;
  };

  const getVoiceCfg = (p) => (typeof CORE !== "undefined" && CORE.voiceSidecar?.getEffectiveVoiceSettings ? CORE.voiceSidecar.getEffectiveVoiceSettings(p.settings || {}) : p.settings || {});

  AtelierHomePlugin.prototype._ensureDictationCtrl = function () {
    if (this._dictCtrl) return this._dictCtrl;
    const plugin = this, S = String, on = (n, ev, fn, o) => n?.addEventListener?.(ev, fn, o), cfg = () => getVoiceCfg(plugin);
    let mounted = false, active = false, busy = false, interim = "", errMsg = "", eng = S(cfg().dictationSidecarEngine || "moonshine");
    let target = null, pill = null, micBtn = null, textEl = null;
    let generation = 0, placement = q(() => JSON.parse(window.localStorage.getItem("atelier.dictation.position")));
    let rec = null, sess = null, flushing = null, mRec = null, mStream = null, visibilityTimer = null, chunks = [], ac = null, snap = null;

    const emit = () => typeof window !== "undefined" && typeof CustomEvent === "function" && q(() => window.dispatchEvent(new CustomEvent("atelier:dictation-state", { detail: plugin.getDictationStatus() })));
    const syncSidecarUi = () => {
      if (!target && active && !cfg().enableVoiceCommands) ctrl.stop();
    };
    let level = 0, indicators = [], panelHidden = false, wave = null;
    const levels = new Float32Array(17);
    const drawWave = () => {
      if (!wave || pill?.hidden || panelHidden) return;
      for (let i=0; i<levels.length; i++) {
        const height = (0.12 + 0.88*levels[i]).toFixed(2);
        if (wave.children[i].style.getPropertyValue("--voice-height") !== height)
          wave.children[i].style.setProperty("--voice-height",height);
      }
    };
    const showLevel = value => {
      level = value;
      for (const node of indicators) {
        if (value) node.style.setProperty("--at-speech-level",value.toFixed(2));
        else node.style.removeProperty("--at-speech-level");
      }
    };
    let peak = 0, meterTimer = null, meterContext = null, meterSource = null;
    const paintLevel = rms => {
      if (Number.isFinite(rms)) peak = Math.max(peak,rms);
    };
    const stopMeter = () => {
      clearInterval(meterTimer);
      meterTimer = null;
      q(() => meterSource?.disconnect());
      q(() => meterContext?.close()?.catch(() => {}));
      meterContext = meterSource = null;
      peak = 0;
      levels.fill(0); drawWave();
      showLevel(0);
    };
    const startMeter = stream => {
      stopMeter();
      let analyser, samples;
      if (stream) {
        // Use the same MediaStream as the recorder. Never open a second mic.
        try {
          const AudioCtx = window.AudioContext || window.webkitAudioContext;
          meterContext = new AudioCtx();
          meterSource = meterContext.createMediaStreamSource(stream);
          analyser = meterContext.createAnalyser();
          analyser.fftSize = 2048;
          samples = new Float32Array(analyser.fftSize);
          meterSource.connect(analyser);
          if (meterContext.state === "suspended") meterContext.resume().catch(() => {});
        } catch { stopMeter(); return; }
      }
      meterTimer = setInterval(() => {
        if (analyser) {
          analyser.getFloatTimeDomainData(samples);
          let power = 0;
          for (const sample of samples) power += sample*sample;
          paintLevel(Math.sqrt(power/samples.length));
        }
        const db = 20*Math.log10(Math.max(peak,0.00001));
        peak = 0;
        const signal = Math.max(0,Math.min(1,(db+54)/42));
        levels.copyWithin(0,1);
        levels[levels.length-1] = signal;
        drawWave();
        const next = Math.max(signal,level*0.72);
        if (level || next) showLevel(next < .025 ? 0 : next);
      },50);
    };
    const paint = (onState, bsy = false, err = "") => {
      if (err === "No mic signal" && errMsg !== err) new Notice("No microphone signal. Check your input device.");
      active = Boolean(onState); busy = Boolean(bsy); errMsg = S(err || "");
      ctrl.active = active; ctrl.busy = busy; ctrl.engine = eng; ctrl.interimText = interim;
      if (!active && meterTimer !== null) stopMeter();
      if (active && meterTimer === null && !rec) startMeter(mStream);
      if (!active) showLevel(0);
      if (active && !visibilityTimer) visibilityTimer = setInterval(refreshIndicators,400);
      if (!active && visibilityTimer) { clearInterval(visibilityTimer); visibilityTimer = null; }
      if (pill) {
        pill.classList.toggle("is-listening",active);
        pill.classList.toggle("is-busy",busy);
        pill.classList.toggle("is-error",Boolean(errMsg));
        sa(micBtn,"aria-label","Stop listening");
        textEl.textContent = errMsg || (target ? "Dictating" : "Listening");
        refreshIndicators();
      }
      emit();
    };
    // Retain a compact stop control if the user hides the panel and leaves Studio.
    const refreshIndicators = () => {
      if (!pill) return;
      const controls = active ? Array.from(document.querySelectorAll('[data-action="voice-bar-toggle"], .at-sb-voice-pill')) : [];
      const visible = controls.some(el => {
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height || r.bottom <= 0 || r.right <= 0 || r.left >= window.innerWidth || r.top >= window.innerHeight) return false;
        return !document.elementFromPoint || el.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2));
      });
      pill.hidden = !active || (panelHidden && visible);
      pill.classList.toggle("is-visible",!pill.hidden);
      pill.classList.toggle("is-compact",panelHidden);
      wave.hidden = meterTimer === null || panelHidden;
      if (!pill.hidden) { controls.push(micBtn); drawWave(); positionPill(); }
      for (const old of indicators) if (!controls.includes(old)) old.style.removeProperty("--at-speech-level");
      indicators = controls;
      showLevel(level);
    };
    const positionPill = () => {
      if (!pill || pill.hidden) return;
      const vv = window.visualViewport;
      const x = vv?.offsetLeft || 0, y = vv?.offsetTop || 0;
      const w = vv?.width || window.innerWidth, h = vv?.height || window.innerHeight;
      const dx = Math.max(0,w-pill.offsetWidth-24), dy = Math.max(0,h-pill.offsetHeight-24);
      const left = placement ? placement.x*dx : dx/2;
      const top = placement ? placement.y*dy : Math.max(0,dy-54);
      pill.style.left = Math.round(x+12+left)+"px";
      pill.style.top = Math.round(y+12+top)+"px";
    };
    const ensurePill = () => {
      if (pill?.isConnected) return pill;
      const el = (tag, cls, txt, aria) => {
        const n = document.createElement(tag); n.className = cls;
        if (tag === "button") n.type = "button";
        if (txt) n.textContent = txt;
        if (aria) sa(n, "aria-label", aria);
        return n;
      };
      const ico = (n, k, sz, fb) => (typeof mountAtIcon === "function" ? mountAtIcon(n, k, { size: sz }) : (n.textContent = fb));
      pill = el("div", "at-dict-pill", "", "Voice dictation"); sa(pill, "role", "region");
      pill.hidden = true;
      const handle = el("button","at-dict-grip","","Move listening control. Arrow keys move, double-click resets.");
      ico(handle,"grip-vertical",14,"::");
      handle.title = "Drag to move. Double-click to reset.";
      textEl = el("span","at-dict-pill-text");
      wave = el("span","at-dict-wave");
      sa(wave,"aria-hidden","true");
      for (let i=0;i<levels.length;i++) wave.appendChild(el("i","at-dict-sample"));
      const dismiss = el("button","at-dict-dismiss","","Hide panel and keep listening");
      ico(dismiss,"close",12,"x");
      dismiss.title = "Hide panel and keep listening";
      on(dismiss,"click",e=>{e.stopPropagation();ctrl.setPanelHidden(true);});
      micBtn = el("button","at-dict-pill-mic","","Stop listening");
      micBtn.title = "Stop listening";
      ico(micBtn,"mic",14,"Mic");
      pill.append(handle,micBtn,textEl,wave,dismiss);
      let drag;
      const save = () => q(() => window.localStorage.setItem("atelier.dictation.position",JSON.stringify(placement)));
      const move = (left,top) => {
        const vv = window.visualViewport;
        const ratio = (v,n) => Math.min(1,Math.max(0,v/Math.max(1,n-24)));
        placement = {
          x:ratio(left-(vv?.offsetLeft || 0)-12,(vv?.width || window.innerWidth)-pill.offsetWidth),
          y:ratio(top-(vv?.offsetTop || 0)-12,(vv?.height || window.innerHeight)-pill.offsetHeight)
        };
        positionPill();
      };
      on(handle,"pointerdown",e=>{
        if (e.button !== 0) return;
        const r = pill.getBoundingClientRect();
        drag = {id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
        handle.setPointerCapture(e.pointerId);
      });
      on(handle,"pointermove",e=>{ if (drag?.id === e.pointerId) move(e.clientX-drag.x,e.clientY-drag.y); });
      on(handle,"lostpointercapture",()=>{ drag = null; save(); });
      on(handle,"dblclick",()=>{ placement=null; save(); positionPill(); });
      on(handle,"keydown",e=>{
        const d = {ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-16],ArrowDown:[0,16]}[e.key];
        if (!d) return;
        e.preventDefault(); e.stopPropagation();
        const r=pill.getBoundingClientRect(); move(r.left+d[0],r.top+d[1]); save();
      });
      on(pill,"mousedown",e=>e.preventDefault());
      on(micBtn,"click",e=>{ e.stopPropagation(); ctrl.stop(); });
      document.body.appendChild(pill); ctrl.pill = pill; syncSidecarUi();
      return pill;
    };

    const ke = (el, key) => el.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, bubbles: true, cancelable: true }));
    const openDest = (v) => {
      if (target) ctrl.stop();
      if (v === "@settings") {
        plugin.app.setting?.open?.();
        plugin.app.setting?.openTabById?.("atelier-home");
      } else plugin.activateStudioView?.(v || "overview", true);
      return true;
    };
    const WORD_TAIL = /\s*\S+\s*$/;
    const runCmd = (c) => {
      if (!c) return false;
      const k = c.cmd, tp = plugin._activeTeleprompter;
      if (k === "custom") {
        const act = S(c.action || "insert"), val = S(c.value || "").trim();
        if (act === "stop") return ctrl.stop(), true;
        if (act === "nav") return openDest(val);
        if (act === "command") return val ? (plugin.app?.commands?.executeCommandById?.(val), true) : false;
        if (act === "scroll") return runCmd({ cmd: "scroll", dir: val || "down", amount: "step" });
        if (act === "insert" && val && target?.isConnected) return insertText(target, val, plugin, false), true;
        return false;
      }
      if (k === "stop") return ctrl.stop(), true;
      if (k === "nav") return openDest(c.target);
      if (k === "scroll") {
        const h = findScroller(target), step = c.amount === "page" ? Math.max(280, Math.round((h?.clientHeight || 600) * 0.8)) : 240;
        if (!h) return false;
        c.dir === "top" || c.dir === "bottom" ? h.scrollTo?.({ top: c.dir === "top" ? 0 : h.scrollHeight, behavior: "smooth" }) : h.scrollBy?.({ top: c.dir === "down" ? step : -step, behavior: "smooth" });
        return true;
      }
      if (k === "click") { const a = document.activeElement; return Boolean(a && a !== micBtn && a.click && (a.click(), 1)); }
      if (k === "tab") {
        const st = plugin.app?.workspace?.getLeavesOfType?.("atelier-studio")?.[0]?.view, ids = st?._getOrderedStudioTabs?.().map(([id]) => id), idx = ids ? ids.indexOf(st.activeTab) : -1;
        return idx >= 0 && ids.length > 1 && (st.navigateToTab?.(ids[(idx + (c.dir === "next" ? 1 : -1) + ids.length) % ids.length]), true);
      }
      if (k === "close") return tp && !tp._closed ? tp.close?.() : ke(document, "Escape"), true;
      if (k === "palette") return (plugin.openSpotlightCommandPalette ? plugin.openSpotlightCommandPalette() : plugin.app?.commands?.executeCommandById?.("atelier-home:atelier-open-spotlight")), true;
      if (k === "sticky_jot") return plugin.toggleStickyJotOverlay?.(), true;
      if (k === "teleprompter") {
        if (!tp || tp._closed) return false;
        ({ start: () => !tp.playing && tp.togglePlay?.(), pause: () => { tp.playing && tp.stopScroll?.(); tp.voiceFollowActive && tp.stopVoiceFollow?.(false); }, faster: () => tp.setWpm?.(tp.wpm + 15, true), slower: () => tp.setWpm?.(tp.wpm - 15, true), restart: () => tp.resetToTop?.() })[c.action]?.();
        return true;
      }
      if (!target?.isConnected) return false;
      if (k === "punct" || k === "newline") return insertText(target, k === "newline" ? "\n" : c.text, plugin, true), true;
      const cm = getCm(target, plugin), tag = tagOf(target);
      if (k === "delete_word") {
        if (tag === "INPUT" || tag === "TEXTAREA") {
          const end = Number.isFinite(target.selectionStart) ? target.selectionStart : target.value.length, m = WORD_TAIL.exec(target.value.slice(0, end));
          if (m) { snap = target.value; target.setRangeText?.("", end - m[0].length, end, "end"); fireInput(target); }
        } else if (cm?.getCursor && cm?.getLine) {
          const cur = cm.getCursor(), m = WORD_TAIL.exec(String(cm.getLine(cur.line) || "").slice(0, cur.ch));
          if (m) cm.replaceRange?.("", { line: cur.line, ch: cur.ch - m[0].length }, cur);
        } else q(() => { window.getSelection?.()?.modify?.("extend", "backward", "word"); document.execCommand("delete"); });
        return true;
      }
      if (k === "select_all") return (target.select ? target.select() : q(() => document.execCommand("selectAll"))), true;
      if (k === "clear" || (k === "undo" && snap != null)) {
        const clr = k === "clear", next = clr ? "" : snap;
        if (cm?.setValue) { snap = clr ? cm.getValue?.() || "" : null; cm.setValue(next); return true; }
        if ("value" in target) { snap = clr ? target.value : null; target.value = next; }
        else if (target.isContentEditable) { snap = clr ? target.textContent : null; target.textContent = next; }
        return fireInput(target), true;
      }
      return k === "submit" && (ke(target, "Enter"), true);
    };

    const fail = (err, note) => { paint(false, false, err); if (note) new Notice(note, 5000); };
    const commit = (raw, dst = target) => {
      const text = S(raw || "").trim(), el = dst?.isConnected ? dst : target;
      if (!text) return;
      if (cfg().enableVoiceCommands && runCmd(EXPERIENCE_CORE.parseVoiceCommand(text, cfg().customVoiceCommands, plugin.settings))) return;
      if (!target || !isDictatableField(el) || el !== target) return;
      if ("value" in el) snap = el.value;
      insertText(el, text, plugin, false);
    };

    const startEndpoint = async (ep, lbl = "endpoint", opts = {}) => {
      if (!navigator?.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return fail("No mic", "Mic unavailable.");
      eng = lbl;
      const recTarget = opts?.recTarget || target, ticket = generation;
      paint(false,true);
      try {
        const aud = { echoCancellation: true, noiseSuppression: true };
        try {
          const devs = await navigator.mediaDevices.enumerateDevices?.();
          const bi = devs?.find?.((d) => d.kind === "audioinput" && /macbook|built-in/i.test(d.label) && !/iphone|boom/i.test(d.label));
          if (bi?.deviceId) aud.deviceId = { ideal: bi.deviceId };
        } catch (_) {}
        if (ticket !== generation) return;
        const stream = await navigator.mediaDevices.getUserMedia({ audio: aud });
        if (ticket !== generation) return stream.getTracks().forEach(t=>t.stop());
        const mime = ["audio/webm;codecs=opus", "audio/webm"].find((x) => MediaRecorder.isTypeSupported?.(x)) || "";
        const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        mStream = stream; mRec = mr; chunks = [];
        mr.ondataavailable = (ev) => ev.data?.size > 0 && chunks.push(ev.data);
        mr.onstop = async () => {
          
          const ch = chunks.slice(); chunks = []; q(() => stream.getTracks().forEach((t) => t.stop())); mStream = mRec = null;
          if (!ch.length) return paint(false, false);
          paint(false, true);
          try {
            const text = await CORE.voiceSidecar.transcribeBlob(
              ep,
              new Blob(ch, { type: mime || "audio/webm" }),
              opts?.language ?? (cfg().dictationLanguage || ""),
              "",
              { engine: lbl === "endpoint" ? "" : lbl, model: opts?.model || "", token: cfg().dictationRemoteToken }
            );
            if (text?.trim()) { commit(text, recTarget); paint(false, false); } else fail("", "No speech detected.");
          } catch (e) { fail("Speech error", `Speech error (${e?.message || "offline"}).`); }
        };
        mr.start(); paint(true, false); plugin.playSound?.("click");
      } catch (e) {  fail("Mic blocked", /NotAllowed|Permission/i.test(S(e?.name || "")) ? "Mic denied." : "Rec failed."); }
    };

    const startWebSpeech = () => {
      const Ctor = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;
      if (!Ctor) return fail("Offline", "Start local speech engine."), false;
      eng = "webspeech";
      try {
        const r = new Ctor(); r.continuous = r.interimResults = true; r.lang = cfg().dictationLanguage || navigator?.language || "en-US"; rec = r;
        r.onstart = () => { if (rec === r) paint(true,false); };
        // Browser speech recognition exposes speech events, not PCM levels.
        r.onspeechstart = () => { if (rec === r) showLevel(.65); };
        r.onspeechend = () => { if (rec === r) showLevel(0); };
        r.onresult = (ev) => {
          if (rec !== r) return;
          let mid = "";
          for (let i = ev.resultIndex || 0; i < (ev.results?.length || 0); i++) {
            const it = ev.results[i], tr = it?.[0]?.transcript || "";
            if (it?.isFinal && tr) { interim = ""; commit(tr); if (rec !== r) return; } else if (tr) mid += (mid ? " " : "") + tr;
          }
          if (rec === r) { interim = mid; paint(true, false); }
        };
        r.onerror = (ev) => {
          if (rec !== r) return;
          const code = S(ev?.error || "");
          if (code === "no-speech" || code === "aborted") return;
          ctrl.stop();
          if (/not-allowed|service-not-allowed/.test(code)) fail("Mic blocked", "Mic blocked.");
          else if (code === "network") fail("Offline", "Start local speech engine.");
        };
        r.onend = () => { if (rec === r) { rec = null; interim = ""; paint(false, false); } };
        paint(false,true); r.start(); return true;
      } catch (_) { return ctrl.stop(), false; }
    };

    const ctrl = {
      active: false, busy: false, engine: eng, interimText: "",
      get target() { return target; }, set target(v) { target = v; },
      pill: null, syncSidecarUi, emitState: emit,
      get panelHidden() { return panelHidden; },
      setPanelHidden(hidden) {
        panelHidden = !!hidden;
        refreshIndicators();
        emit();
        if (panelHidden && active) new Notice("Still listening. Click the mic to stop.",2500);
      },
      async start() {
        if (active || busy) return;
        const el = resolveTarget(document.activeElement);
        if (!el && !cfg().enableVoiceCommands) return new Notice("Focus a text field or turn on Voice Commands in the mic menu.");
        const ticket = ++generation;
        panelHidden = false; target = el; snap = null; interim = ""; errMsg = ""; ensurePill();
        const s = cfg(), ep = S(s.dictationEndpoint || "").trim(), sc = typeof CORE !== "undefined" ? CORE.voiceSidecar : null;
        if (s.dictationUseSidecar !== false && !s.mobileNoBridge && !ep && sc) {
          paint(false, true);
          let h = await plugin.checkVoiceSidecarHealth?.();
          if (ticket !== generation) return;
          if (!h?.ok && !s.dictationRemoteHost && s.dictationAutoStartSidecar) h = await plugin.startVoiceSidecar?.();
          if (ticket !== generation) return;
          if (h?.ok) {
            eng = S(s.dictationSidecarEngine || h.engine || "moonshine");
            let readyOrAudio = false, peakRms = 0, silT = 0;
            const recTarget = target, rawLang = S(s.dictationLanguage || "").trim();
            const langHint = /^auto$/i.test(rawLang) ? "" : rawLang || (eng === "whisper" ? (typeof navigator !== "undefined" ? navigator.language || "" : "") : "");
            const clrSil = () => { clearTimeout(silT); silT = 0; };
            const sn = sc.createStreamSession({
              port: s.dictationSidecarPort, remoteHost: s.dictationRemoteHost, token: s.dictationRemoteToken, engine: eng, model: sc.resolveActiveModel?.(s, eng) || "", language: langHint,
              onLevel: (rms) => { if (sess === sn) { if (rms > peakRms) peakRms = rms; if (rms > 0.005 && errMsg === "No mic signal") paint(true, false); paintLevel(rms); } },
              onInterim: (t) => { if (sess === sn) { readyOrAudio = true; interim = t; paint(true, false); } },
              onFinal: (t) => { if (sess === sn || flushing === sn) { interim = ""; if (t?.trim()) commit(t, recTarget); if (flushing === sn) { clrSil(); if (!t?.trim() && peakRms < 0.001) new Notice("No mic audio heard — check microphone access for Obsidian.", 5000); flushing = null; paint(false, false); } else paint(active, false); } },
              onError: (m) => { if (sess === sn || flushing === sn) { clrSil(); const fl = flushing === sn; sess = flushing = null; sn.destroy(); interim = ""; const msg = S(m || ""); if (/not installed/i.test(msg)) { plugin.checkVoiceSidecarHealth?.().catch?.(() => {}); fail("Install model", "Install selected speech model first."); } else if (!fl && !readyOrAudio) { s.isMobilePlatform ? startWebSpeech() : startEndpoint(sc.getHttpUrl("/v1/audio/transcriptions", s), eng); } else fail(msg || "Stream error", msg && `Speech error: ${msg}`); } },
              onClose: () => { if (sess === sn || flushing === sn) { clrSil(); sess = flushing = null; interim = ""; paint(false, false); } },
            });
            sess = sn; sn._clrSil = clrSil; paint(false, true);
            sn.ready.then(() => {
              if (sess !== sn || ticket !== generation) return;
              readyOrAudio = true;
              paint(true,false);
              plugin.playSound?.("click");
              silT = setTimeout(() => {
                if (sess === sn && peakRms < 0.001) paint(true,false,"No mic signal");
              },3000);
            }).catch(() => {
              if (sess !== sn) return;
              sess = null;
              sn.destroy();
              fail("Microphone unavailable","Could not start listening. Check the microphone permission and speech engine.");
            });
            return;
          }
          paint(false, false);
        }
        if (ep) return isSafeUrl(ep) ? startEndpoint(ep, "endpoint") : fail("Bad URL", "Use https:// or localhost.");
        startWebSpeech();
      },
      stop() {
        generation++;
        stopMeter();
        interim = ""; ctrl.interimText = ""; 
        if (flushing) { flushing._clrSil?.(); q(() => flushing.destroy()); flushing = null; return paint(false, false); }
        if (sess) { const s = sess; sess = null; s._clrSil?.(); flushing = s; q(() => s.stop()); return paint(false, true); }
        if (mRec) { q(() => mRec.state !== "inactive" && mRec.stop()); return paint(false, true); }
        if (rec) { const r = rec; rec = null; q(() => r.stop()); }
        if (mStream) { q(() => mStream.getTracks().forEach((t) => t.stop())); mStream = null; }
        paint(false, false);
      },
      toggle() { if (active || busy) ctrl.stop(); else ctrl.start(); },
      mount() {
        if (mounted || typeof document === "undefined") return;
        mounted = true; ac = typeof AbortController === "function" ? new AbortController() : null;
        const onRep = () => positionPill();
        if (typeof AT_IS_WIN !== "undefined" && AT_IS_WIN) {
          on(document,"keydown",e=>{
            if (e.metaKey && e.code === "KeyH" && !e.repeat && active) ctrl.stop();
          },{capture:true,signal:ac?.signal});
        }
        const onVis = () => { if (document.hidden && (active || busy)) ctrl.stop(); };
        for (const [el, ev, fn, cap, pas] of [[document, "visibilitychange", onVis, 0], [window, "scroll", onRep, 1, 1], [window, "resize", onRep, 0, 1], [window.visualViewport, "resize", onRep, 0, 1], [window.visualViewport, "scroll", onRep, 0, 1]]) {
          on(el, ev, fn, ac ? { signal: ac.signal, capture: Boolean(cap), passive: Boolean(pas) } : Boolean(cap));
        }
      },
      destroy() {
        ctrl.stop();  q(() => ac?.abort()); ac = null;
        if (flushing) { q(() => flushing.destroy()); flushing = null; }
        showLevel(0); indicators = [];
        pill?.remove(); ctrl.pill = pill = micBtn = textEl = wave = target = null;
        paint(false,false);
        mounted = false; emit();
      },
    };
    this._dictCtrl = ctrl;
    return ctrl;
  };

  AtelierHomePlugin.prototype.prepareWindowsVoiceTyping = function (field) {
    if (typeof AT_IS_WIN === "undefined" || !AT_IS_WIN) return;
    const c = this._dictCtrl;
    const destination = resolveTarget(field) || resolveTarget(c?.target);
    if (c?.active || c?.busy) c.stop();
    if (destination) destination.focus({preventScroll:true});
    new Notice(destination ? "Press Win + H to start Windows voice typing." :
      "Click where you want to type, then press Win + H.",5000);
  };

  AtelierHomePlugin.prototype.getDictationStatus = function () {
    const s = getVoiceCfg(this), c = this._dictCtrl;
    return {
      panelHidden: Boolean(c?.panelHidden), enabled: Boolean(s.enableGlobalDictation), active: Boolean(c?.active), commandsOnly: Boolean(c?.active && !c.target), busy: Boolean(c?.busy),
      engine: String(c?.engine || s.dictationSidecarEngine || "moonshine"), sidecarHealthy: Boolean(this._sidecarHealth?.ok), interimText: String(c?.interimText || ""),
    };
  };

  AtelierHomePlugin.prototype.syncGlobalDictation = function () {
    if (this.settings?.enableGlobalDictation) { this._ensureDictationCtrl().mount(); this._dictCtrl?.syncSidecarUi?.(); this._dictCtrl?.emitState?.(); }
    else if (this._dictCtrl) { this._dictCtrl.destroy(); this._dictCtrl = null; }
  };

  AtelierHomePlugin.prototype.toggleGlobalDictation = async function () {
    if (!this.settings?.enableGlobalDictation) {
      this.settings.enableGlobalDictation = true; await this.saveSettings?.(); this.syncGlobalDictation();
      const s = getVoiceCfg(this), startNow = () => {
        this._ensureDictationCtrl().start();
      };
      if (s.dictationUseSidecar !== false && !s.mobileNoBridge && !String(s.dictationEndpoint || "").trim() && typeof CORE !== "undefined" && CORE.voiceSidecar) {
        const h = await this.checkVoiceSidecarHealth?.(), eId = s.dictationSidecarEngine || "moonshine";
        if (!h?.ok || !h.available_engines?.some((x) => (x.id === eId || x.id === "mock") && x.installed)) {
          if (typeof this.openVoiceInstallModal === "function") return this.openVoiceInstallModal({ onReady: startNow, onSkip: startNow });
        }
      }
      new Notice("Global voice dictation enabled.");
      return startNow();
    }
    this._ensureDictationCtrl().toggle();
  };

  AtelierHomePlugin.prototype.destroyGlobalDictation = function () {
    if (this._dictCtrl) { this._dictCtrl.destroy(); this._dictCtrl = null; }
  };
})();
