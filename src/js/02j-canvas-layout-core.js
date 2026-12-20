/* ==========================================================================
   BENTO CANVAS & SPLIT-RESIZER PURE CORE (02j-canvas-layout-core.js)
   Auto-globbed right after 02i-properties-core.js via build.mjs.
   100% pure, deterministic, zero-DOM / zero-Node, mobile-safe layout engine:
   - 21-widget Bento catalog & 5 editorial starter presets
   - Adaptive default Home canvas builder (archetype + section toggles)
   - Immutable layout CRUD, reorder, resize, config & Undo/Redo history
   - Pointer-delta colSpan/rowSpan snapping & split-pane width clamping
   - Safe JSON export/import ("atelier-canvas-v1") & Custom Canvas Tabs CRUD
   ========================================================================== */

(function extendCoreWithCanvasLayout() {
  const CANVAS_EXPORT_SCHEMA = "atelier-canvas-v1";
  const CANVAS_SHARE_PREFIX = "ATELIER-LAYOUT-V1:";
  const MAX_IMPORT_BYTES = 262144;
  const FORBIDDEN_OBJ_KEYS = new Set(["__proto__", "constructor", "prototype"]);
  const VALID_GAPS = new Set(["compact", "cozy", "airy"]);
  const VALID_DENSITIES = new Set(["compact", "cozy", "expanded"]);
  const GLOBAL_MIN_COL = 3;
  const GLOBAL_MAX_COL = 12;
  const GLOBAL_MIN_ROW = 1;
  const GLOBAL_MAX_ROW = 6;

  function cloneValue(val, depth = 0) {
    if (val === null || val === undefined || typeof val !== "object" || depth > 5) return val;
    if (Array.isArray(val)) return val.slice(0, 64).map((item) => cloneValue(item, depth + 1));
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      if (FORBIDDEN_OBJ_KEYS.has(k)) continue;
      out[k] = cloneValue(v, depth + 1);
    }
    return out;
  }

  function sanitizeConfigValue(val, depth = 0) {
    if (val === null || val === undefined) return val;
    const t = typeof val;
    if (t === "boolean") return val;
    if (t === "number") return Number.isFinite(val) ? val : 0;
    if (t === "string") return val.slice(0, 400);
    if (depth >= 4) return undefined;
    if (Array.isArray(val)) {
      return val
        .slice(0, 48)
        .map((item) => sanitizeConfigValue(item, depth + 1))
        .filter((item) => item !== undefined);
    }
    if (t === "object") {
      const out = {};
      let keys = 0;
      for (const [k, v] of Object.entries(val)) {
        if (FORBIDDEN_OBJ_KEYS.has(k) || k.length > 64 || keys >= 40) continue;
        const cleanV = sanitizeConfigValue(v, depth + 1);
        if (cleanV !== undefined) {
          out[k] = cleanV;
          keys++;
        }
      }
      return out;
    }
    return undefined;
  }

  function toFiniteNumber(val) {
    if (val === null || val === undefined || typeof val === "boolean") return NaN;
    if (typeof val === "string" && !val.trim()) return NaN;
    const n = Number(val);
    return Number.isFinite(n) ? n : NaN;
  }

  function clampInt(val, min, max, fallback) {
    const n = toFiniteNumber(val);
    if (!Number.isFinite(n)) {
      const fb = toFiniteNumber(fallback);
      const safeFb = Number.isFinite(fb) ? fb : min;
      return Math.max(min, Math.min(max, Math.round(safeFb)));
    }
    return Math.max(min, Math.min(max, Math.round(n)));
  }

  function normalizeGap(rawGap, fallbackGap = "cozy") {
    const g = String(rawGap || "").trim().toLowerCase();
    if (VALID_GAPS.has(g)) return g;
    const fb = String(fallbackGap || "").trim().toLowerCase();
    return VALID_GAPS.has(fb) ? fb : "cozy";
  }

  function normalizeDensity(rawDensity, fallbackDensity = "cozy") {
    const d = String(rawDensity || "").trim().toLowerCase();
    if (VALID_DENSITIES.has(d)) return d;
    const fb = String(fallbackDensity || "").trim().toLowerCase();
    return VALID_DENSITIES.has(fb) ? fb : "cozy";
  }

  function slugifyCanvasToken(raw, fallback = "studio") {
    const clean = String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36);
    return clean || fallback;
  }

  function allocateUniqueWidgetId(preferred, type, usedIds) {
    const rawPref = String(preferred || "")
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48);
    if (rawPref && !usedIds.has(rawPref)) {
      usedIds.add(rawPref);
      return rawPref;
    }
    const base = `w-${slugifyCanvasToken(type, "widget")}`;
    if (!usedIds.has(base)) {
      usedIds.add(base);
      return base;
    }
    let idx = 2;
    while (usedIds.has(`${base}-${idx}`)) idx++;
    const next = `${base}-${idx}`;
    usedIds.add(next);
    return next;
  }

  const CANVAS_WIDGET_CATALOG = [
    {
      type: "hero",
      label: "Editorial Hero",
      category: "header",
      icon: "home",
      description: "Greeting banner, daily quote or highlight echo, momentum pill, and quick action dock.",
      defaultColSpan: 12,
      minColSpan: 6,
      maxColSpan: 12,
      defaultRowSpan: 1,
      minRowSpan: 1,
      maxRowSpan: 3,
      allowMultiple: false,
      frameless: true,
      defaultConfig: {
        showQuote: true,
        showDock: true,
        showWinsPill: true,
        heightStyle: "standard",
      },
    },
    {
      type: "smart-brief",
      label: "Smart Brief",
      category: "focus",
      icon: "sun-horizon",
      description: "Next Up priority action paired with a time-of-day adaptive studio companion card.",
      defaultColSpan: 12,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 1,
      minRowSpan: 1,
      maxRowSpan: 2,
      allowMultiple: false,
      frameless: true,
      defaultConfig: {
        mode: "both",
      },
    },
    {
      type: "tasks",
      label: "Tasks & Next Moves",
      category: "planning",
      icon: "task",
      description: "Live vault and synced task checklist with inline Quick-Add, rollover, and scope filtering.",
      defaultColSpan: 7,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 6,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        scope: "today",
        listName: "",
        tagFilter: "",
        maxItems: 6,
        showInlineAdd: true,
        showScheduleStrip: true,
      },
    },
    {
      type: "quick-jot",
      label: "Quick Jot & Rhythm",
      category: "capture",
      icon: "memo",
      description: "Daily rhythm overview paired with instant 2-way scratchpad and native memo capture.",
      defaultColSpan: 5,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 5,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        style: "rail",
        showRhythm: true,
        showComposer: true,
        showRecentCount: 3,
      },
    },
    {
      type: "habits",
      label: "Daily Habits",
      category: "planning",
      icon: "target",
      description: "Daily habit check-ins with live streaks and an interactive 7-day dot rhythm backed by plain Markdown.",
      defaultColSpan: 5,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 4,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        showWeekStrip: true,
        hideCompleted: false,
        timeFilter: "all",
      },
    },
    {
      type: "schedule",
      label: "Today's Schedule",
      category: "planning",
      icon: "calendar",
      description: "Chronological timeline of time-blocked tasks and calendar events across upcoming days.",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 5,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        range: "today",
        showEvents: true,
        showTasks: true,
        maxItems: 8,
      },
    },
    {
      type: "focus-timer",
      label: "Focus Sprint Console",
      category: "focus",
      icon: "timer",
      description: "Tactile focus countdown with preset sprint intervals synced directly to the studio timer.",
      defaultColSpan: 4,
      minColSpan: 3,
      maxColSpan: 12,
      defaultRowSpan: 1,
      minRowSpan: 1,
      maxRowSpan: 3,
      allowMultiple: false,
      frameless: false,
      defaultConfig: {
        presets: [15, 25, 45, 50],
      },
    },
    {
      type: "content-pipeline",
      label: "Content Pipeline",
      category: "creative",
      icon: "script",
      description: "Visual story filmstrip and channel strip tracking scripts from idea to published.",
      defaultColSpan: 12,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 5,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        channel: "all",
        status: "all",
        maxItems: 4,
        showChannels: true,
      },
    },
    {
      type: "projects",
      label: "Active Projects",
      category: "planning",
      icon: "layers",
      description: "Active studio projects with completion progress, next actions, and North Star goals.",
      defaultColSpan: 12,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 5,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        filter: "active",
        maxItems: 6,
      },
    },
    {
      type: "books-reading",
      label: "Reading Shelf",
      category: "library",
      icon: "book",
      description: "Continue Reading book covers, weekly reading bars, and highlight whispers.",
      defaultColSpan: 7,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 5,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        mode: "reading",
        maxItems: 4,
        showHighlightsLink: true,
      },
    },
    {
      type: "areas",
      label: "Life Areas & System",
      category: "library",
      icon: "compass",
      description: "Quick access pills for PARA life areas, templates studio, and core vault hubs.",
      defaultColSpan: 5,
      minColSpan: 3,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 4,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        showSystemLinks: true,
        maxItems: 8,
      },
    },
    {
      type: "bookmarks",
      label: "Bookmarks & Flows",
      category: "knowledge",
      icon: "bookmark",
      description: "Curated web references and collections synced from your vault bookmarks.",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 5,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        collection: "all",
        maxItems: 6,
      },
    },
    {
      type: "gallery-pinboard",
      label: "Gallery Pinboard",
      category: "creative",
      icon: "image",
      description: "Visual moodboard grid of favorite images, references, and visual captures.",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 5,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        board: "all",
        favoritesOnly: false,
        maxItems: 6,
        columns: 3,
      },
    },
    {
      type: "note-embed",
      label: "Live Vault Note",
      category: "knowledge",
      icon: "note",
      description: "Embed any markdown note with interactive checkboxes, wikilinks, and Quick Append.",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 6,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        path: "",
        maxLines: 18,
        showQuickAppend: true,
      },
    },
    {
      type: "daily-momentum",
      label: "Daily Momentum",
      category: "focus",
      icon: "target",
      description: "Live daily progress ring, active North Star goal picker, and intention display.",
      defaultColSpan: 4,
      minColSpan: 3,
      maxColSpan: 12,
      defaultRowSpan: 1,
      minRowSpan: 1,
      maxRowSpan: 3,
      allowMultiple: false,
      frameless: false,
      defaultConfig: {
        showGoalPicker: true,
        showIntention: true,
      },
    },
    {
      type: "homelab-vitals",
      label: "Homelab Vitals",
      category: "system",
      icon: "server",
      description: "Live server telemetry, service health indicators, and infrastructure status.",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 1,
      minRowSpan: 1,
      maxRowSpan: 3,
      allowMultiple: false,
      frameless: false,
      defaultConfig: {
        showServices: true,
      },
    },
    {
      type: "recent-pinned",
      label: "Jump Back In",
      category: "knowledge",
      icon: "compass",
      description: "Pinned notes, folders, and bases plus recently edited notes with snippets and covers.",
      defaultColSpan: 5,
      minColSpan: 3,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 6,
      allowMultiple: false,
      frameless: false,
      defaultConfig: {
        showPinned: true,
        showRecent: true,
        maxRecent: 6,
        showSnippets: true,
        showCovers: true,
      },
    },
    {
      type: "resurface",
      label: "Resurface",
      category: "knowledge",
      icon: "history",
      description: "One forgotten or unfinished note at a time, to open, snooze, or archive.",
      defaultColSpan: 5,
      minColSpan: 3,
      maxColSpan: 12,
      defaultRowSpan: 1,
      minRowSpan: 1,
      maxRowSpan: 3,
      allowMultiple: false,
      frameless: false,
      defaultConfig: {
        mode: "random",
      },
    },
    {
      type: "clock",
      label: "Clock",
      category: "focus",
      icon: "clock",
      description: "Editorial, analog, or minimal local clock with optional second world timezone.",
      defaultColSpan: 4,
      minColSpan: 3,
      maxColSpan: 12,
      defaultRowSpan: 1,
      minRowSpan: 1,
      maxRowSpan: 3,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        style: "",
        format: "auto",
        showSeconds: false,
        showDate: true,
        secondZone: "",
        secondLabel: "",
      },
    },
    {
      type: "weather",
      label: "Weather",
      category: "focus",
      icon: "globe",
      description: "Opt-in local weather with cached instant load, custom SVG glyphs, and zero API keys.",
      defaultColSpan: 4,
      minColSpan: 3,
      maxColSpan: 12,
      defaultRowSpan: 1,
      minRowSpan: 1,
      maxRowSpan: 3,
      allowMultiple: false,
      frameless: false,
      defaultConfig: {
        location: "",
        units: "auto",
        showDetails: true,
      },
    },
    {
      type: "spacer-divider",
      label: "Section Divider",
      category: "layout",
      icon: "minus",
      description: "Editorial serif zone heading with optional subtitle and tapered hairline rule.",
      defaultColSpan: 12,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 1,
      minRowSpan: 1,
      maxRowSpan: 1,
      allowMultiple: true,
      frameless: true,
      defaultConfig: {
        heading: "Studio Zone",
        subtitle: "",
        showRule: true,
      },
    },
    {
      type: "email-triage",
      label: "Email Triage",
      category: "capture",
      icon: "mail",
      description: "Actionable inbox emails with 1-tap Task, Note, Snooze, and Done triage.",
      defaultColSpan: 6,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 2,
      minRowSpan: 1,
      maxRowSpan: 5,
      allowMultiple: false,
      frameless: false,
      defaultConfig: {
        filter: "action",
        maxItems: 6,
        showQuickActions: true,
      },
    },
    {
      type: "day-arc",
      label: "Today's Timeline",
      category: "planning",
      icon: "clock",
      description: "Standalone Day Arc timeline showing live progress, color-coded blocks, and Next Up countdown.",
      defaultColSpan: 12,
      minColSpan: 4,
      maxColSpan: 12,
      defaultRowSpan: 1,
      minRowSpan: 1,
      maxRowSpan: 2,
      allowMultiple: true,
      frameless: false,
      defaultConfig: {
        showTicks: true,
        showUpcoming: true,
      },
    },
  ];

  const WIDGET_DEF_MAP = new Map(CANVAS_WIDGET_CATALOG.map((def) => [def.type, def]));

  function getCanvasWidgetDef(type) {
    const key = String(type || "").trim().toLowerCase();
    return WIDGET_DEF_MAP.get(key) || null;
  }

  // Owning space per widget type (null = always available, independent of spaces)
  const CANVAS_WIDGET_SPACES = {
    hero: null,
    "smart-brief": null,
    tasks: "calendar",
    "quick-jot": null,
    habits: "calendar",
    schedule: "calendar",
    "day-arc": "calendar",
    "focus-timer": null,
    "content-pipeline": "studio",
    projects: "calendar",
    "books-reading": "library",
    areas: null,
    bookmarks: "bookmarks",
    "gallery-pinboard": "gallery",
    "note-embed": null,
    "daily-momentum": null,
    "homelab-vitals": "ecosystem",
    "email-triage": "email",
    "spacer-divider": null,
    "recent-pinned": null,
    resurface: null,
    clock: null,
    weather: null,
  };

  const SPACE_LABELS = {
    overview: "Home",
    calendar: "Agenda",
    studio: "Content",
    library: "Books",
    memos: "Jots",
    gallery: "Gallery",
    bookmarks: "Bookmarks",
    ecosystem: "Homelab",
    email: "Inbox",
    profile: "Profile",
  };

  const SPACE_FLAGS = {
    overview: "showHomeTab",
    calendar: "showAgendaTab",
    studio: "showContentTab",
    library: "showLibraryTab",
    memos: "showMemosTab",
    gallery: "showGalleryTab",
    bookmarks: "showBookmarksTab",
    ecosystem: "showServerTab",
    email: "showEmailTab",
  };

  function getCanvasWidgetSpace(type) {
    const key = String(type || "").trim().toLowerCase();
    if (typeof CORE !== "undefined" && CORE && typeof CORE.getWidgetOwnerSpace === "function") {
      try {
        const owner = CORE.getWidgetOwnerSpace(key);
        return owner ? String(owner) : null;
      } catch (_) {}
    }
    return Object.prototype.hasOwnProperty.call(CANVAS_WIDGET_SPACES, key) ? CANVAS_WIDGET_SPACES[key] : null;
  }

  /** Defensive space check: prefers CORE.isSpaceEnabled (02-core), falls back to legacy flags. */
  function canvasSpaceEnabled(settings, tabId) {
    const s = settings && typeof settings === "object" ? settings : {};
    const id = String(tabId || "").trim();
    if (!id) return true;
    if (typeof CORE !== "undefined" && CORE && typeof CORE.isSpaceEnabled === "function") {
      try {
        return Boolean(CORE.isSpaceEnabled(s, id));
      } catch (_) {}
    }
    switch (id) {
      case "overview":
        return s.showHomeTab !== false;
      case "calendar":
        return s.showAgendaTab !== false;
      case "studio":
        return s.showContentTab !== false;
      case "library":
        return s.showLibraryTab !== false;
      case "memos":
        return s.showMemosTab !== false;
      case "gallery":
        return Boolean(s.showGalleryTab);
      case "bookmarks":
        return Boolean(s.showBookmarksTab);
      case "ecosystem":
        return Boolean(s.showServerTab);
      case "email":
        return Boolean(s.showEmailTab);
      case "profile":
        return s.showProfileButton !== false;
      default:
        if (id.startsWith("canvas-")) {
          return (Array.isArray(s.customCanvasTabs) ? s.customCanvasTabs : []).some((t) => t && t.id === id);
        }
        return true;
    }
  }

  function canvasSpaceLabel(tabId, settings = {}) {
    const id = String(tabId || "");
    if (id === "studio") {
      const arch = String(settings?.workspaceArchetype || "").toLowerCase();
      if (arch === "builder") return "Studio";
      if (arch === "writer") return "Writing";
    }
    if (typeof CORE !== "undefined" && CORE && Array.isArray(CORE.ATELIER_SPACES)) {
      const sp = CORE.ATELIER_SPACES.find((x) => x && x.id === id);
      if (sp) return String(sp.label || sp.labels?.[0] || SPACE_LABELS[id] || id);
    }
    if (SPACE_LABELS[id]) return SPACE_LABELS[id];
    const ct = (Array.isArray(settings?.customCanvasTabs) ? settings.customCanvasTabs : []).find((t) => t && t.id === id);
    return ct ? String(ct.name || id) : id;
  }

  /** Enabled studio tabs [[id, label]] — prefers CORE.getEnabledStudioTabs, never returns empty. */
  function canvasEnabledTabs(settings) {
    const s = settings && typeof settings === "object" ? settings : {};
    if (typeof CORE !== "undefined" && CORE && typeof CORE.getEnabledStudioTabs === "function") {
      try {
        const tabs = CORE.getEnabledStudioTabs(s);
        if (Array.isArray(tabs) && tabs.length > 0) return tabs;
      } catch (_) {}
    }
    const order = ["overview", "calendar", "studio", "library", "gallery", "bookmarks", "memos", "ecosystem", "email"];
    const tabs = order.filter((id) => canvasSpaceEnabled(s, id)).map((id) => [id, canvasSpaceLabel(id, s)]);
    for (const ct of Array.isArray(s.customCanvasTabs) ? s.customCanvasTabs : []) {
      if (ct && typeof ct.id === "string" && ct.id.startsWith("canvas-") && ct.name) tabs.push([ct.id, String(ct.name)]);
    }
    if (Array.isArray(s.tabOrder) && s.tabOrder.length > 0) {
      const rank = new Map(s.tabOrder.map((id, i) => [id, i]));
      tabs.sort((a, b) => (rank.has(a[0]) ? rank.get(a[0]) : 999) - (rank.has(b[0]) ? rank.get(b[0]) : 999));
    }
    return tabs.length > 0 ? tabs : [["overview", "Home"]];
  }

  function isCanvasWidgetAvailable(type, settings) {
    const key = String(type || "").trim().toLowerCase();
    const s = settings && typeof settings === "object" ? settings : {};
    if (key === "habits") return s.showHabits !== false && canvasSpaceEnabled(s, "calendar");
    if (key === "email-triage") return Boolean(s.enableEmail || s.showEmailTab);
    const space = getCanvasWidgetSpace(key);
    if (!space) return true;
    return canvasSpaceEnabled(s, space);
  }

  /** Filters widgets whose owning space is off — prefers CORE.filterWidgetsForSpaces. */
  function filterCanvasWidgetsForSpaces(widgets, settings) {
    const list = Array.isArray(widgets) ? widgets : [];
    if (typeof CORE !== "undefined" && CORE && typeof CORE.filterWidgetsForSpaces === "function") {
      try {
        const out = CORE.filterWidgetsForSpaces(list, settings);
        if (Array.isArray(out)) return out.filter((w) => w && isCanvasWidgetAvailable(w.type, settings));
      } catch (_) {}
    }
    return list.filter((w) => w && isCanvasWidgetAvailable(w.type, settings));
  }

  function getWidgetBounds(def) {
    const minCol = Math.max(GLOBAL_MIN_COL, def ? Number(def.minColSpan) || GLOBAL_MIN_COL : GLOBAL_MIN_COL);
    const maxCol = Math.min(GLOBAL_MAX_COL, def ? Number(def.maxColSpan) || GLOBAL_MAX_COL : GLOBAL_MAX_COL);
    const minRow = Math.max(GLOBAL_MIN_ROW, def ? Number(def.minRowSpan) || GLOBAL_MIN_ROW : GLOBAL_MIN_ROW);
    const maxRow = Math.min(GLOBAL_MAX_ROW, def ? Number(def.maxRowSpan) || GLOBAL_MAX_ROW : GLOBAL_MAX_ROW);
    return {
      minCol: Math.min(minCol, maxCol),
      maxCol: Math.max(minCol, maxCol),
      minRow: Math.min(minRow, maxRow),
      maxRow: Math.max(minRow, maxRow),
    };
  }

  function normalizeWidgetColStart(rawColStart, colSpan, columns = GLOBAL_MAX_COL) {
    const cols = clampInt(columns, 1, 24, GLOBAL_MAX_COL);
    const span = clampInt(colSpan, 1, cols, cols);
    if (span >= cols) return null;
    const n = toFiniteNumber(rawColStart);
    if (!Number.isFinite(n) || n < 1) return null;
    const maxStart = Math.max(1, cols - span + 1);
    return clampInt(n, 1, maxStart, 1);
  }

  function buildWidgetInstance(raw, usedIds) {
    if (!raw || typeof raw !== "object") return null;
    const def = getCanvasWidgetDef(raw.type);
    if (!def) return null;
    const bounds = getWidgetBounds(def);
    const id = allocateUniqueWidgetId(raw.id, def.type, usedIds);
    const baseCfg = cloneValue(def.defaultConfig || {});
    const extraCfg =
      raw.config && typeof raw.config === "object" && !Array.isArray(raw.config)
        ? sanitizeConfigValue(raw.config) || {}
        : {};
    const colSpan = clampInt(raw.colSpan, bounds.minCol, bounds.maxCol, def.defaultColSpan);
    const colStart = normalizeWidgetColStart(raw.colStart, colSpan);
    const inst = {
      id,
      type: def.type,
      title: typeof raw.title === "string" ? raw.title.trim().slice(0, 80) : "",
      colSpan,
      rowSpan: clampInt(raw.rowSpan, bounds.minRow, bounds.maxRow, def.defaultRowSpan),
      minHeight: clampInt(raw.minHeight, 0, 1600, 0),
      density: normalizeDensity(raw.density, "cozy"),
      collapsed: Boolean(raw.collapsed),
      config: Object.assign(baseCfg, extraCfg),
    };
    if (colStart !== null) inst.colStart = colStart;
    return inst;
  }

  function resolveAdaptiveSectionOrder(settings = {}) {
    const s = settings && typeof settings === "object" ? settings : {};
    const arch = String(s.workspaceArchetype || "creator").toLowerCase();
    const showContent = s.showStudioDesk !== false && s.showContentTab !== false;
    const hasScripts = s.hasScripts !== false;
    const showBooks = s.showBookshelfFooter !== false;
    const customOrder = Array.isArray(s.homeSectionOrder) ? s.homeSectionOrder : null;

    if (typeof CORE !== "undefined" && CORE && typeof CORE.getAdaptiveHomeOrder === "function") {
      return CORE.getAdaptiveHomeOrder(arch, {
        showContent,
        hasScripts,
        showBooks,
        customOrder,
      });
    }

    const valid = new Set(["content", "today", "projects", "books"]);
    const defaultBase =
      arch === "builder"
        ? ["projects", "today", "content", "books"]
        : arch === "writer"
        ? ["today", "content", "projects", "books"]
        : arch === "minimal"
        ? ["today", "projects", "books"]
        : ["content", "today", "projects", "books"];
    const custom = Array.isArray(customOrder)
      ? Array.from(new Set(customOrder.filter((k) => valid.has(k))))
      : [];
    const base =
      custom.length > 0
        ? [...custom, ...defaultBase.filter((k) => !custom.includes(k))]
        : defaultBase;
    return base.filter((sec) => {
      if (sec === "content") return showContent && (arch === "creator" || hasScripts || custom.includes("content"));
      if (sec === "books") return showBooks;
      return true;
    });
  }

  function normalizeCanvasLayout(raw, fallbackOpts = {}) {
    const opts = fallbackOpts && typeof fallbackOpts === "object" ? fallbackOpts : {};
    const fallbackSettings =
      opts.settings && typeof opts.settings === "object"
        ? opts.settings
        : opts.workspaceArchetype !== undefined || opts.homeCanvasGap !== undefined
        ? opts
        : {};
    const defaultGap = normalizeGap(opts.gap || fallbackSettings.homeCanvasGap, "cozy");

    if (!raw || typeof raw !== "object" || !Array.isArray(raw.widgets)) {
      if (opts.presetId) {
        return buildPresetCanvasLayout(opts.presetId, fallbackSettings);
      }
      if (opts.allowEmpty) {
        return {
          version: 1,
          columns: GLOBAL_MAX_COL,
          gap: defaultGap,
          widgets: [],
        };
      }
      return buildDefaultHomeCanvasLayout(fallbackSettings);
    }

    const usedIds = new Set();
    const seenSingletons = new Set();
    const widgets = [];

    for (const item of raw.widgets) {
      if (!item || typeof item !== "object") continue;
      const def = getCanvasWidgetDef(item.type);
      if (!def) continue;
      if (!def.allowMultiple && seenSingletons.has(def.type)) continue;
      const built = buildWidgetInstance(item, usedIds);
      if (!built) continue;
      if (!def.allowMultiple) seenSingletons.add(def.type);
      widgets.push(built);
    }

    return {
      version: 1,
      columns: GLOBAL_MAX_COL,
      gap: normalizeGap(raw.gap, defaultGap),
      widgets,
    };
  }

  function buildDefaultHomeCanvasLayout(settings = {}) {
    const s = settings && typeof settings === "object" ? settings : {};
    const arch = String(s.workspaceArchetype || "creator").toLowerCase();
    const gap = normalizeGap(s.homeCanvasGap, "cozy");
    const showDeskOnHome = s.showRhythmAndScratchpad !== false && arch !== "minimal";
    const agendaOn = canvasSpaceEnabled(s, "calendar");
    const maxTasks =
      Number.isFinite(Number(s.maxOverviewTasks)) && Number(s.maxOverviewTasks) > 0
        ? clampInt(s.maxOverviewTasks, 3, 15, 6)
        : 6;

    // Band 1 — Hero
    const validHeroLayouts = new Set(["editorial", "split", "minimal", "focus"]);
    const prefHeroLayout = String(s.heroLayout || "").trim().toLowerCase();
    const defaultHeroLayout = validHeroLayouts.has(prefHeroLayout)
      ? prefHeroLayout
      : arch === "minimal"
      ? "minimal"
      : "editorial";
    const widgets = [{ id: "w-hero", type: "hero", colSpan: 12, rowSpan: 1, config: { layout: defaultHeroLayout } }];

    // Band 2 — Next up
    if (s.showSmartBrief !== false) {
      widgets.push({ id: "w-smart-brief", type: "smart-brief", colSpan: 12, rowSpan: 1 });
    }

    // Band 3 — Today (tasks + rhythm), or Jump Back In when Agenda is off
    const habitsOn = agendaOn && s.showHabits === true;
    const habitsWidget = (span) => ({
      id: "w-habits",
      type: "habits",
      colSpan: span,
      rowSpan: 2,
      config: { showWeekStrip: true, hideCompleted: false, timeFilter: "all" },
    });
    const jotWidget = (span) => ({
      id: "w-quick-jot",
      type: "quick-jot",
      colSpan: span,
      rowSpan: 2,
      config: { style: "rail", showRhythm: true, showComposer: true, showRecentCount: 3 },
    });
    let launchpadPlaced = false;
    let habitsPlaced = false;
    if (agendaOn) {
      const taskCfg = { scope: "today", maxItems: maxTasks, showInlineAdd: true, showScheduleStrip: true };
      if (showDeskOnHome) {
        const taskSpan = arch === "writer" ? 6 : 7;
        widgets.push({ id: "w-tasks", type: "tasks", colSpan: taskSpan, rowSpan: 2, config: taskCfg });
        widgets.push(jotWidget(12 - taskSpan));
      } else if (habitsOn) {
        widgets.push({ id: "w-tasks", type: "tasks", colSpan: 7, rowSpan: 2, config: taskCfg });
        widgets.push(habitsWidget(5));
        habitsPlaced = true;
      } else {
        widgets.push({ id: "w-tasks", type: "tasks", colSpan: 12, rowSpan: 2, config: taskCfg });
      }
    } else if (showDeskOnHome) {
      widgets.push({ id: "w-recent-pinned", type: "recent-pinned", colSpan: 7, rowSpan: 2 });
      widgets.push(jotWidget(5));
      launchpadPlaced = true;
    } else {
      widgets.push({ id: "w-recent-pinned", type: "recent-pinned", colSpan: 12, rowSpan: 2 });
      launchpadPlaced = true;
    }

    // Band 4 — Active work: the two most relevant enabled surfaces (order follows homeSectionOrder)
    const sectionOrder = resolveAdaptiveSectionOrder(s);
    const workDefs = {
      content: () => ({
        id: "w-content-pipeline",
        type: "content-pipeline",
        rowSpan: 2,
        config: { channel: "all", status: "all", maxItems: 4, showChannels: arch !== "writer" },
      }),
      books: () => ({
        id: "w-books-reading",
        type: "books-reading",
        rowSpan: 2,
        config: { mode: "reading", maxItems: 4, showHighlightsLink: true },
      }),
      projects: () => ({
        id: "w-projects",
        type: "projects",
        rowSpan: 2,
        config: { filter: "active", maxItems: 6 },
      }),
    };
    const workOn = {
      content: canvasSpaceEnabled(s, "studio"),
      books: canvasSpaceEnabled(s, "library"),
      projects: agendaOn,
    };
    const primary = sectionOrder.filter((sec) => sec !== "projects" && sec !== "today" && workDefs[sec] && workOn[sec]);
    const ranked = arch === "builder" || primary.length === 0
      ? [...(sectionOrder.includes("projects") && workOn.projects ? ["projects"] : []), ...primary]
      : [...primary, ...(sectionOrder.includes("projects") && workOn.projects ? ["projects"] : [])];
    const work = [];
    if (habitsOn && !habitsPlaced) {
      if (ranked.length > 0) work.push(workDefs[ranked[0]]());
      else if (!launchpadPlaced) work.push({ id: "w-recent-pinned", type: "recent-pinned", rowSpan: 2 });
      work.push(habitsWidget(5));
      habitsPlaced = true;
    } else {
      work.push(...ranked.slice(0, 2).map((sec) => workDefs[sec]()));
      if (work.length < 2 && !launchpadPlaced) {
        work.push({ id: "w-recent-pinned", type: "recent-pinned", rowSpan: 2 });
      }
    }
    if (work.length === 1) {
      work[0].colSpan = 12;
    } else if (work.length === 2) {
      work[0].colSpan = 7;
      work[1].colSpan = 5;
    }
    widgets.push(...work);

    return normalizeCanvasLayout({ version: 1, columns: 12, gap, widgets }, { allowEmpty: true, settings: s });
  }

  const CANVAS_BUILTIN_PRESETS = [
    {
      id: "studio-default",
      name: "Studio Default",
      description: "Balanced editorial home adapting to your archetype with tasks, content, projects, and books.",
      build(settings = {}) {
        return buildDefaultHomeCanvasLayout(settings);
      },
    },
    {
      id: "morning-focus",
      name: "Morning Focus",
      description: "Calm deep-work cockpit pairing today's tasks, schedule, focus sprint timer, and daily momentum.",
      build(settings = {}) {
        const s = settings && typeof settings === "object" ? settings : {};
        return normalizeCanvasLayout(
          {
            version: 1,
            columns: 12,
            gap: normalizeGap(s.homeCanvasGap, "cozy"),
            widgets: [
              { id: "w-hero", type: "hero", colSpan: 12, rowSpan: 1, config: { layout: "focus", heightStyle: "compact" } },
              { id: "w-smart-brief", type: "smart-brief", colSpan: 8, rowSpan: 1, config: { mode: "both" } },
              { id: "w-daily-momentum", type: "daily-momentum", colSpan: 4, rowSpan: 1 },
              { id: "w-tasks", type: "tasks", colSpan: 7, rowSpan: 2, config: { scope: "today", maxItems: 8 } },
              { id: "w-schedule", type: "schedule", colSpan: 5, rowSpan: 2, config: { range: "today", maxItems: 8 } },
              { id: "w-focus-timer", type: "focus-timer", colSpan: 4, rowSpan: 1 },
              { id: "w-quick-jot", type: "quick-jot", colSpan: 8, rowSpan: 1, config: { showRhythm: true, showComposer: true } },
            ],
          },
          { allowEmpty: true, settings: s }
        );
      },
    },
    {
      id: "creator-hq",
      name: "Creator HQ",
      description: "Production studio built for scripts, moodboards, channel pipelines, and sprint execution.",
      build(settings = {}) {
        const s = settings && typeof settings === "object" ? settings : {};
        return normalizeCanvasLayout(
          {
            version: 1,
            columns: 12,
            gap: normalizeGap(s.homeCanvasGap, "cozy"),
            widgets: [
              { id: "w-hero", type: "hero", colSpan: 12, rowSpan: 1, config: { layout: "split" } },
              { id: "w-content-pipeline", type: "content-pipeline", colSpan: 12, rowSpan: 2, config: { maxItems: 4, showChannels: true } },
              { id: "w-tasks", type: "tasks", colSpan: 6, rowSpan: 2, config: { scope: "today", maxItems: 6 } },
              { id: "w-gallery-pinboard", type: "gallery-pinboard", colSpan: 6, rowSpan: 2, config: { maxItems: 6, columns: 3 } },
              { id: "w-projects", type: "projects", colSpan: 8, rowSpan: 2, config: { filter: "active", maxItems: 4 } },
              { id: "w-focus-timer", type: "focus-timer", colSpan: 4, rowSpan: 2 },
              { id: "w-quick-jot", type: "quick-jot", colSpan: 6, rowSpan: 2 },
              { id: "w-bookmarks", type: "bookmarks", colSpan: 6, rowSpan: 2, config: { maxItems: 6 } },
            ],
          },
          { allowEmpty: true, settings: s }
        );
      },
    },
    {
      id: "deep-reader",
      name: "Deep Reader & Research",
      description: "Contemplative library desk combining reading shelf, live vault notes, bookmarks, and quick capture.",
      build(settings = {}) {
        const s = settings && typeof settings === "object" ? settings : {};
        return normalizeCanvasLayout(
          {
            version: 1,
            columns: 12,
            gap: normalizeGap(s.homeCanvasGap, "airy"),
            widgets: [
              { id: "w-hero", type: "hero", colSpan: 12, rowSpan: 1, config: { layout: "minimal", heightStyle: "compact" } },
              { id: "w-books-reading", type: "books-reading", colSpan: 7, rowSpan: 2, config: { mode: "reading", maxItems: 6, showHighlightsLink: true } },
              { id: "w-daily-momentum", type: "daily-momentum", colSpan: 5, rowSpan: 2 },
              { id: "w-note-embed", type: "note-embed", colSpan: 7, rowSpan: 3, config: { maxLines: 22, showQuickAppend: true } },
              { id: "w-quick-jot", type: "quick-jot", colSpan: 5, rowSpan: 3, config: { showRhythm: true, showComposer: true } },
              { id: "w-bookmarks", type: "bookmarks", colSpan: 7, rowSpan: 2, config: { maxItems: 6 } },
              { id: "w-areas", type: "areas", colSpan: 5, rowSpan: 2 },
            ],
          },
          { allowEmpty: true, settings: s }
        );
      },
    },
    {
      id: "command-center",
      name: "Command Center",
      description: "High-density operational dashboard with schedule, tasks, projects, homelab vitals, and quick notes.",
      build(settings = {}) {
        const s = settings && typeof settings === "object" ? settings : {};
        return normalizeCanvasLayout(
          {
            version: 1,
            columns: 12,
            gap: "compact",
            widgets: [
              { id: "w-smart-brief", type: "smart-brief", colSpan: 8, rowSpan: 1 },
              { id: "w-focus-timer", type: "focus-timer", colSpan: 4, rowSpan: 1 },
              { id: "w-tasks", type: "tasks", colSpan: 6, rowSpan: 2, config: { scope: "today", maxItems: 8 } },
              { id: "w-schedule", type: "schedule", colSpan: 6, rowSpan: 2, config: { range: "today", maxItems: 8 } },
              { id: "w-projects", type: "projects", colSpan: 8, rowSpan: 2, config: { filter: "active", maxItems: 6 } },
              { id: "w-daily-momentum", type: "daily-momentum", colSpan: 4, rowSpan: 2 },
              { id: "w-homelab-vitals", type: "homelab-vitals", colSpan: 6, rowSpan: 1, config: { showServices: true } },
              { id: "w-quick-jot", type: "quick-jot", colSpan: 6, rowSpan: 1, config: { showRhythm: false, showComposer: true } },
              { id: "w-bookmarks", type: "bookmarks", colSpan: 6, rowSpan: 2 },
              { id: "w-note-embed", type: "note-embed", colSpan: 6, rowSpan: 2 },
            ],
          },
          { allowEmpty: true, settings: s }
        );
      },
    },
    {
      id: "capture-desk",
      name: "Capture Desk",
      description: "Fast inbox cockpit pairing Quick Jot, Tasks, Bookmarks, and a live vault note for rapid capture.",
      build(settings = {}) {
        const s = settings && typeof settings === "object" ? settings : {};
        return normalizeCanvasLayout(
          {
            version: 1,
            columns: 12,
            gap: normalizeGap(s.homeCanvasGap, "cozy"),
            widgets: [
              { id: "w-quick-jot", type: "quick-jot", colSpan: 7, rowSpan: 2, config: { showRhythm: false, showComposer: true, showRecentCount: 5 } },
              { id: "w-tasks", type: "tasks", colSpan: 5, rowSpan: 2, config: { scope: "today", maxItems: 8, showInlineAdd: true } },
              { id: "w-note-embed", type: "note-embed", colSpan: 7, rowSpan: 2, config: { maxLines: 18, showQuickAppend: true } },
              { id: "w-bookmarks", type: "bookmarks", colSpan: 5, rowSpan: 2, config: { maxItems: 6 } },
            ],
          },
          { allowEmpty: true, settings: s }
        );
      },
    },
    {
      id: "minimal-zen",
      name: "Minimal Zen",
      description: "Quiet essentials: minimal header, focus sprint timer, today's tasks, and scratchpad.",
      build(settings = {}) {
        const s = settings && typeof settings === "object" ? settings : {};
        return normalizeCanvasLayout(
          {
            version: 1,
            columns: 12,
            gap: "airy",
            widgets: [
              { id: "w-hero", type: "hero", colSpan: 12, rowSpan: 1, config: { layout: "minimal", heightStyle: "compact", showPhoto: false } },
              { id: "w-tasks", type: "tasks", colSpan: 8, rowSpan: 2, config: { scope: "today", maxItems: 6 } },
              { id: "w-focus-timer", type: "focus-timer", colSpan: 4, rowSpan: 2 },
              { id: "w-quick-jot", type: "quick-jot", colSpan: 12, rowSpan: 1, config: { showRhythm: false, showComposer: true } },
            ],
          },
          { allowEmpty: true, settings: s }
        );
      },
    },
  ];

  function buildPresetCanvasLayout(presetId, settings = {}) {
    const key = String(presetId || "").trim().toLowerCase();
    const s = settings && typeof settings === "object" ? settings : {};
    if (key === "blank") {
      return normalizeCanvasLayout(
        {
          version: 1,
          columns: 12,
          gap: normalizeGap(s.homeCanvasGap, "cozy"),
          widgets: [],
        },
        { allowEmpty: true, settings: s }
      );
    }
    const preset = CANVAS_BUILTIN_PRESETS.find((p) => p.id === key);
    if (preset) return preset.build(s);
    return buildDefaultHomeCanvasLayout(s);
  }

  function addCanvasWidget(layout, type, opts = {}) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const def = getCanvasWidgetDef(type);
    if (!def) {
      return { layout: base, widget: null };
    }
    if (!def.allowMultiple && base.widgets.some((w) => w.type === def.type)) {
      return { layout: base, widget: null };
    }

    const usedIds = new Set(base.widgets.map((w) => w.id));
    const options = opts && typeof opts === "object" ? opts : {};
    const widget = buildWidgetInstance(
      {
        id: options.id,
        type: def.type,
        title: options.title,
        colSpan: options.colSpan !== undefined ? options.colSpan : def.defaultColSpan,
        colStart: options.colStart,
        rowSpan: options.rowSpan !== undefined ? options.rowSpan : def.defaultRowSpan,
        minHeight: options.minHeight,
        density: options.density,
        collapsed: options.collapsed,
        config: options.config,
      },
      usedIds
    );
    if (!widget) {
      return { layout: base, widget: null };
    }

    const nextWidgets = base.widgets.slice();
    if (typeof options.index === "number" && Number.isFinite(options.index)) {
      const idx = clampInt(options.index, 0, nextWidgets.length, nextWidgets.length);
      nextWidgets.splice(idx, 0, widget);
    } else if (options.afterId) {
      const afterIdx = nextWidgets.findIndex((w) => w.id === options.afterId);
      if (afterIdx >= 0) nextWidgets.splice(afterIdx + 1, 0, widget);
      else nextWidgets.push(widget);
    } else if (options.beforeId) {
      const beforeIdx = nextWidgets.findIndex((w) => w.id === options.beforeId);
      if (beforeIdx >= 0) nextWidgets.splice(beforeIdx, 0, widget);
      else nextWidgets.push(widget);
    } else {
      nextWidgets.push(widget);
    }

    return {
      layout: Object.assign({}, base, { widgets: nextWidgets }),
      widget: cloneValue(widget),
    };
  }

  function removeCanvasWidget(layout, widgetId) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const targetId = String(widgetId || "");
    return Object.assign({}, base, {
      widgets: base.widgets.filter((w) => w.id !== targetId),
    });
  }

  function duplicateCanvasWidget(layout, widgetId) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const targetId = String(widgetId || "");
    const idx = base.widgets.findIndex((w) => w.id === targetId);
    if (idx === -1) {
      return { layout: base, widget: null };
    }
    const src = base.widgets[idx];
    const def = getCanvasWidgetDef(src.type);
    if (!def || !def.allowMultiple) {
      return { layout: base, widget: null };
    }

    const usedIds = new Set(base.widgets.map((w) => w.id));
    const copy = cloneValue(src);
    copy.id = allocateUniqueWidgetId("", def.type, usedIds);

    const nextWidgets = base.widgets.slice();
    nextWidgets.splice(idx + 1, 0, copy);
    return {
      layout: Object.assign({}, base, { widgets: nextWidgets }),
      widget: cloneValue(copy),
    };
  }

  function moveCanvasWidget(layout, draggedId, targetId, position = "before") {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const fromId = String(draggedId || "");
    const toId = String(targetId || "");
    if (!fromId || !toId || fromId === toId) return base;

    const fromIdx = base.widgets.findIndex((w) => w.id === fromId);
    const initialToIdx = base.widgets.findIndex((w) => w.id === toId);
    if (fromIdx === -1 || initialToIdx === -1) return base;

    const nextWidgets = base.widgets.slice();
    const [moved] = nextWidgets.splice(fromIdx, 1);
    const targetIdx = nextWidgets.findIndex((w) => w.id === toId);
    if (targetIdx === -1) return base;

    const insertIdx = position === "after" ? targetIdx + 1 : targetIdx;
    nextWidgets.splice(insertIdx, 0, moved);
    return Object.assign({}, base, { widgets: nextWidgets });
  }

  function moveCanvasWidgetByDelta(layout, widgetId, delta) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const targetId = String(widgetId || "");
    const step = Math.trunc(Number(delta) || 0);
    if (!targetId || step === 0) return base;

    const idx = base.widgets.findIndex((w) => w.id === targetId);
    if (idx === -1) return base;

    const nextIdx = Math.max(0, Math.min(base.widgets.length - 1, idx + step));
    if (nextIdx === idx) return base;

    const nextWidgets = base.widgets.slice();
    const [moved] = nextWidgets.splice(idx, 1);
    nextWidgets.splice(nextIdx, 0, moved);
    return Object.assign({}, base, { widgets: nextWidgets });
  }

  function resizeCanvasWidget(layout, widgetId, dims = {}) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const targetId = String(widgetId || "");
    const patch = dims && typeof dims === "object" ? dims : {};
    const idx = base.widgets.findIndex((w) => w.id === targetId);
    if (idx === -1) return base;

    const prev = base.widgets[idx];
    const def = getCanvasWidgetDef(prev.type);
    const bounds = getWidgetBounds(def);
    const next = cloneValue(prev);

    if (Number.isFinite(toFiniteNumber(patch.colSpan))) {
      next.colSpan = clampInt(patch.colSpan, bounds.minCol, bounds.maxCol, prev.colSpan);
    }
    if (patch.colStart === null || patch.colStart === 0 || patch.colStart === "") {
      delete next.colStart;
    } else if (Number.isFinite(toFiniteNumber(patch.colStart))) {
      const normStart = normalizeWidgetColStart(patch.colStart, next.colSpan);
      if (normStart !== null) next.colStart = normStart;
      else delete next.colStart;
    } else if (next.colStart !== undefined) {
      const clamped = normalizeWidgetColStart(next.colStart, next.colSpan);
      if (clamped !== null) next.colStart = clamped;
      else delete next.colStart;
    }
    if (Number.isFinite(toFiniteNumber(patch.rowSpan))) {
      next.rowSpan = clampInt(patch.rowSpan, bounds.minRow, bounds.maxRow, prev.rowSpan);
    }
    if (Number.isFinite(toFiniteNumber(patch.minHeight))) {
      next.minHeight = clampInt(patch.minHeight, 0, 1600, prev.minHeight);
    }
    if (patch.density !== undefined && VALID_DENSITIES.has(String(patch.density).trim().toLowerCase())) {
      next.density = String(patch.density).trim().toLowerCase();
    }

    const nextWidgets = base.widgets.slice();
    nextWidgets[idx] = next;
    return Object.assign({}, base, { widgets: nextWidgets });
  }

  function updateCanvasWidgetConfig(layout, widgetId, patch = {}) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const targetId = String(widgetId || "");
    if (!patch || typeof patch !== "object") return base;

    const idx = base.widgets.findIndex((w) => w.id === targetId);
    if (idx === -1) return base;

    const prev = base.widgets[idx];
    const def = getCanvasWidgetDef(prev.type);
    const bounds = getWidgetBounds(def);
    const next = cloneValue(prev);

    if (typeof patch.title === "string") {
      next.title = patch.title.trim().slice(0, 80);
    }
    if (patch.density !== undefined && VALID_DENSITIES.has(String(patch.density).trim().toLowerCase())) {
      next.density = String(patch.density).trim().toLowerCase();
    }
    if (typeof patch.collapsed === "boolean") {
      next.collapsed = patch.collapsed;
    }
    if (Number.isFinite(toFiniteNumber(patch.colSpan))) {
      next.colSpan = clampInt(patch.colSpan, bounds.minCol, bounds.maxCol, prev.colSpan);
    }
    if (patch.colStart === null || patch.colStart === 0 || patch.colStart === "") {
      delete next.colStart;
    } else if (Number.isFinite(toFiniteNumber(patch.colStart))) {
      const normStart = normalizeWidgetColStart(patch.colStart, next.colSpan);
      if (normStart !== null) next.colStart = normStart;
      else delete next.colStart;
    } else if (next.colStart !== undefined) {
      const clamped = normalizeWidgetColStart(next.colStart, next.colSpan);
      if (clamped !== null) next.colStart = clamped;
      else delete next.colStart;
    }
    if (Number.isFinite(toFiniteNumber(patch.rowSpan))) {
      next.rowSpan = clampInt(patch.rowSpan, bounds.minRow, bounds.maxRow, prev.rowSpan);
    }
    if (Number.isFinite(toFiniteNumber(patch.minHeight))) {
      next.minHeight = clampInt(patch.minHeight, 0, 1600, prev.minHeight);
    }
    if (patch.config && typeof patch.config === "object" && !Array.isArray(patch.config)) {
      next.config = Object.assign({}, next.config || {}, cloneValue(patch.config));
    }

    const nextWidgets = base.widgets.slice();
    nextWidgets[idx] = next;
    return Object.assign({}, base, { widgets: nextWidgets });
  }

  function snapPointerDeltaToColSpan(startColSpan, deltaPx, gridWidthPx, minSpan = 3, maxSpan = 12) {
    const lo = clampInt(minSpan, 1, GLOBAL_MAX_COL, GLOBAL_MIN_COL);
    const hi = clampInt(maxSpan, lo, GLOBAL_MAX_COL, GLOBAL_MAX_COL);
    const start = clampInt(startColSpan, lo, hi, lo);
    const width = Number(gridWidthPx);
    const delta = Number(deltaPx);
    if (!Number.isFinite(width) || width <= 0 || !Number.isFinite(delta)) {
      return start;
    }
    const colWidth = width / GLOBAL_MAX_COL;
    const deltaCols = Math.round(delta / colWidth);
    return clampInt(start + deltaCols, lo, hi, start);
  }

  function snapPointerDeltaToRowSpan(startRowSpan, deltaPx, rowUnitPx = 110, minRow = 1, maxRow = 6) {
    const lo = clampInt(minRow, 1, GLOBAL_MAX_ROW, GLOBAL_MIN_ROW);
    const hi = clampInt(maxRow, lo, GLOBAL_MAX_ROW, GLOBAL_MAX_ROW);
    const start = clampInt(startRowSpan, lo, hi, lo);
    const unit = Number(rowUnitPx);
    const delta = Number(deltaPx);
    if (!Number.isFinite(unit) || unit <= 0 || !Number.isFinite(delta)) {
      return start;
    }
    const deltaRows = Math.round(delta / unit);
    return clampInt(start + deltaRows, lo, hi, start);
  }

  function createCanvasHistory(initialLayout, maxDepth = 30) {
    const limit = Math.max(2, Math.floor(Number(maxDepth) || 30));
    let stack = [{ layout: cloneValue(initialLayout), label: "" }];
    let cursor = 0;

    return {
      push(layout, label = "") {
        if (cursor < stack.length - 1) {
          stack = stack.slice(0, cursor + 1);
        }
        const cleanLabel = typeof label === "string" ? label.trim().slice(0, 80) : "";
        stack.push({ layout: cloneValue(layout), label: cleanLabel });
        while (stack.length > limit) {
          stack.shift();
        }
        cursor = stack.length - 1;
        return cloneValue(stack[cursor].layout);
      },
      undo() {
        if (cursor <= 0) return null;
        cursor -= 1;
        return cloneValue(stack[cursor].layout);
      },
      redo() {
        if (cursor >= stack.length - 1) return null;
        cursor += 1;
        return cloneValue(stack[cursor].layout);
      },
      canUndo() {
        return cursor > 0;
      },
      canRedo() {
        return cursor < stack.length - 1;
      },
      peekUndoLabel() {
        if (cursor <= 0) return "";
        return stack[cursor]?.label || "";
      },
      peekRedoLabel() {
        if (cursor >= stack.length - 1) return "";
        return stack[cursor + 1]?.label || "";
      },
      current() {
        return cloneValue(stack[cursor].layout);
      },
      size() {
        return stack.length;
      },
    };
  }

  function sanitizeCustomTabEntry(rawTab, usedTabIds) {
    if (!rawTab || typeof rawTab !== "object") return null;
    const name = String(rawTab.name || "").trim().slice(0, 40) || "Custom Studio";
    const icon = String(rawTab.icon || "").trim().slice(0, 32) || "layout-bento";
    const rawId = String(rawTab.id || "").trim().toLowerCase();
    const baseSlug = rawId.startsWith("canvas-")
      ? slugifyCanvasToken(rawId.slice("canvas-".length), slugifyCanvasToken(name, "studio"))
      : slugifyCanvasToken(name, "studio");
    let id = `canvas-${baseSlug}`;
    if (usedTabIds.has(id)) {
      let n = 2;
      while (usedTabIds.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }
    usedTabIds.add(id);
    const layout = normalizeCanvasLayout(rawTab.layout, { allowEmpty: true });
    return { id, name, icon, layout };
  }

  function sanitizeSavedPresetEntry(rawPreset, usedPresetIds) {
    if (!rawPreset || typeof rawPreset !== "object") return null;
    if (!rawPreset.layout || !Array.isArray(rawPreset.layout.widgets)) return null;
    const name = String(rawPreset.name || "").trim().slice(0, 50) || "Saved Layout";
    const baseId = slugifyCanvasToken(rawPreset.id || name, "preset");
    let id = baseId;
    if (usedPresetIds.has(id)) {
      let n = 2;
      while (usedPresetIds.has(`${baseId}-${n}`)) n++;
      id = `${baseId}-${n}`;
    }
    usedPresetIds.add(id);
    const createdAt =
      typeof rawPreset.createdAt === "string" && rawPreset.createdAt.trim()
        ? rawPreset.createdAt.trim()
        : "";
    return {
      id,
      name,
      createdAt,
      layout: normalizeCanvasLayout(rawPreset.layout, { allowEmpty: true }),
    };
  }

  function _utf8ToB64Url(str) {
    try {
      if (typeof TextEncoder !== "undefined" && typeof btoa === "function") {
        const bytes = new TextEncoder().encode(str);
        let bin = "";
        for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
        return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
      }
      if (typeof Buffer !== "undefined") {
        return Buffer.from(str, "utf8").toString("base64url");
      }
    } catch (_) {}
    return "";
  }

  function _b64UrlToUtf8(b64url) {
    const clean = String(b64url || "").replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    if (!clean || /[^A-Za-z0-9+/=]/.test(clean)) return null;
    const padded = clean + "=".repeat((4 - (clean.length % 4)) % 4);
    try {
      if (typeof TextDecoder !== "undefined" && typeof atob === "function") {
        const bin = atob(padded);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      }
      if (typeof Buffer !== "undefined") {
        return Buffer.from(padded, "base64").toString("utf8");
      }
    } catch (_) {}
    return null;
  }

  function sanitizePageMeta(raw) {
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
    const name = String(raw.name || "").trim().slice(0, 40);
    const icon = String(raw.icon || "").trim().slice(0, 32).replace(/[^a-z0-9_-]/gi, "");
    if (!name && !icon) return null;
    return { name: name || "Shared Page", icon: icon || "layout-bento" };
  }

  function serializeCanvasExport(payload = {}) {
    const src = payload && typeof payload === "object" ? payload : {};
    const isDirectLayout = Array.isArray(src.widgets) && !src.layout && !src.homeCanvasLayout;
    const rawLayout = isDirectLayout ? src : src.layout || src.homeCanvasLayout || null;
    const rawTabs = Array.isArray(src.customTabs)
      ? src.customTabs
      : Array.isArray(src.customCanvasTabs)
      ? src.customCanvasTabs
      : [];
    const rawPresets = Array.isArray(src.presets)
      ? src.presets
      : Array.isArray(src.savedLayoutPresets)
      ? src.savedLayoutPresets
      : [];

    const layout =
      rawLayout && typeof rawLayout === "object" && Array.isArray(rawLayout.widgets)
        ? normalizeCanvasLayout(
            Object.assign({}, rawLayout, { widgets: rawLayout.widgets.slice(0, 40) }),
            { allowEmpty: true }
          )
        : null;

    const usedTabIds = new Set();
    const customTabs = rawTabs.slice(0, 24).map((t) => sanitizeCustomTabEntry(t, usedTabIds)).filter(Boolean);

    const usedPresetIds = new Set();
    const presets = rawPresets.slice(0, 40).map((p) => sanitizeSavedPresetEntry(p, usedPresetIds)).filter(Boolean);

    const pageMeta = sanitizePageMeta(src.pageMeta);
    const exportedAt =
      typeof src.exportedAt === "string" && src.exportedAt.trim()
        ? src.exportedAt.trim()
        : new Date().toISOString();

    const envelope = {
      schema: CANVAS_EXPORT_SCHEMA,
      exportedAt,
      layout,
      customTabs,
      presets,
    };
    if (pageMeta) envelope.pageMeta = pageMeta;

    return JSON.stringify(envelope, null, 2);
  }

  function encodeCanvasShareCode(payload = {}) {
    const jsonText = typeof payload === "string" ? payload : serializeCanvasExport(payload);
    let compact = jsonText;
    try {
      compact = JSON.stringify(JSON.parse(jsonText));
    } catch (_) {}
    const encoded = _utf8ToB64Url(compact);
    return encoded ? `${CANVAS_SHARE_PREFIX}${encoded}` : compact;
  }

  function decodeCanvasShareCode(rawInput) {
    const text = String(rawInput || "").trim();
    if (!text) return "";
    if (text.startsWith(CANVAS_SHARE_PREFIX)) {
      const decoded = _b64UrlToUtf8(text.slice(CANVAS_SHARE_PREFIX.length));
      return decoded === null ? "" : decoded;
    }
    return text;
  }

  function parseCanvasImport(jsonText) {
    const fail = (error) => ({
      ok: false,
      layout: null,
      customTabs: [],
      presets: [],
      pageMeta: null,
      strippedWidgets: 0,
      error: String(error || "Invalid canvas import."),
    });

    if (typeof jsonText !== "string" || !jsonText.trim()) {
      return fail("Empty layout input.");
    }
    if (jsonText.length > MAX_IMPORT_BYTES) {
      return fail("Layout payload exceeds 256 KB safety limit.");
    }

    const trimmed = jsonText.trim();
    const isShareCode = trimmed.startsWith(CANVAS_SHARE_PREFIX);
    const decodedText = isShareCode ? decodeCanvasShareCode(trimmed) : trimmed;
    if (!decodedText) {
      return fail("Invalid Atelier share code.");
    }
    if (decodedText.length > MAX_IMPORT_BYTES) {
      return fail("Decoded layout exceeds 256 KB safety limit.");
    }

    let parsed;
    try {
      parsed = JSON.parse(decodedText);
    } catch (_) {
      return fail("Invalid JSON syntax.");
    }

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return fail("Canvas import must be a JSON object.");
    }

    if (parsed.schema !== undefined && parsed.schema !== CANVAS_EXPORT_SCHEMA) {
      return fail(`Unsupported schema: ${String(parsed.schema)}`);
    }

    const isDirectLayout = !parsed.schema && Array.isArray(parsed.widgets);
    const hasEnvelopeData =
      parsed.schema === CANVAS_EXPORT_SCHEMA ||
      (parsed.layout && Array.isArray(parsed.layout.widgets)) ||
      (parsed.homeCanvasLayout && Array.isArray(parsed.homeCanvasLayout.widgets)) ||
      Array.isArray(parsed.customTabs) ||
      Array.isArray(parsed.customCanvasTabs) ||
      Array.isArray(parsed.presets) ||
      Array.isArray(parsed.savedLayoutPresets);

    if (!isDirectLayout && !hasEnvelopeData) {
      return fail("Unrecognized Atelier canvas export format.");
    }

    const rawLayout = isDirectLayout ? parsed : parsed.layout || parsed.homeCanvasLayout || null;
    let strippedWidgets = 0;
    let layout = null;
    if (rawLayout && typeof rawLayout === "object" && Array.isArray(rawLayout.widgets)) {
      const capped = rawLayout.widgets.slice(0, 40);
      layout = normalizeCanvasLayout(Object.assign({}, rawLayout, { widgets: capped }), { allowEmpty: true });
      strippedWidgets += Math.max(0, rawLayout.widgets.length - layout.widgets.length);
    }

    const rawTabs = Array.isArray(parsed.customTabs)
      ? parsed.customTabs
      : Array.isArray(parsed.customCanvasTabs)
      ? parsed.customCanvasTabs
      : [];
    const usedTabIds = new Set();
    const customTabs = rawTabs.slice(0, 24).map((t) => sanitizeCustomTabEntry(t, usedTabIds)).filter(Boolean);

    const rawPresets = Array.isArray(parsed.presets)
      ? parsed.presets
      : Array.isArray(parsed.savedLayoutPresets)
      ? parsed.savedLayoutPresets
      : [];
    const usedPresetIds = new Set();
    const presets = rawPresets.slice(0, 40).map((p) => sanitizeSavedPresetEntry(p, usedPresetIds)).filter(Boolean);

    const pageMeta = sanitizePageMeta(parsed.pageMeta);

    if (layout === null && customTabs.length === 0 && presets.length === 0) {
      return fail("No valid layout, custom tabs, or presets found in import.");
    }

    return {
      ok: true,
      layout,
      customTabs,
      presets,
      pageMeta,
      strippedWidgets,
      error: null,
    };
  }

  function computeReadingWidgetCapacity(opts = {}) {
    const o = opts && typeof opts === "object" ? opts : {};
    const colSpan = clampInt(o.colSpan, GLOBAL_MIN_COL, GLOBAL_MAX_COL, 7);
    const rowSpan = clampInt(o.rowSpan, GLOBAL_MIN_ROW, GLOBAL_MAX_ROW, 2);
    const widthPx = toFiniteNumber(o.containerWidth);
    const cols =
      Number.isFinite(widthPx) && widthPx > 140
        ? clampInt(Math.floor((widthPx - 20) / 106), 2, 12, 4)
        : clampInt(Math.round(colSpan * 0.85), 2, 10, 5);
    const rows = rowSpan >= 5 ? 3 : rowSpan >= 3 ? 2 : 1;
    const gridMode = rows > 1;
    const adaptive = clampInt(cols * rows, 3, 18, 6);
    const locked = Boolean(o.lockedMax);
    const rawUserMax = toFiniteNumber(o.userMaxItems);
    const count =
      locked && Number.isFinite(rawUserMax) && rawUserMax >= 2
        ? clampInt(rawUserMax, 2, 18, adaptive)
        : adaptive;
    return { cols, rows, count, gridMode };
  }

  function createCustomCanvasTab(existingTabs, opts = {}) {
    const list = Array.isArray(existingTabs) ? existingTabs.map((t) => cloneValue(t)) : [];
    const options = opts && typeof opts === "object" ? opts : {};
    const name = String(options.name || "").trim().slice(0, 40) || "Custom Studio";
    const icon = String(options.icon || "").trim().slice(0, 32) || "layout-bento";
    const usedIds = new Set(list.map((t) => String(t?.id || "")).filter(Boolean));
    const baseSlug = slugifyCanvasToken(name, "studio");
    let id = `canvas-${baseSlug}`;
    if (usedIds.has(id)) {
      let n = 2;
      while (usedIds.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }

    let layout;
    if (options.layout && typeof options.layout === "object" && Array.isArray(options.layout.widgets)) {
      layout = normalizeCanvasLayout(options.layout, { allowEmpty: true, settings: options.settings });
    } else if (options.presetId) {
      layout = buildPresetCanvasLayout(options.presetId, options.settings || {});
    } else {
      layout = normalizeCanvasLayout(
        {
          version: 1,
          columns: 12,
          gap: normalizeGap(options.settings?.homeCanvasGap, "cozy"),
          widgets: [],
        },
        { allowEmpty: true, settings: options.settings }
      );
    }

    const tab = { id, name, icon, layout };
    return {
      tabs: [...list, cloneValue(tab)],
      tab,
    };
  }

  function renameCustomCanvasTab(existingTabs, tabId, name, icon) {
    const list = Array.isArray(existingTabs) ? existingTabs : [];
    const targetId = String(tabId || "");
    const cleanName = typeof name === "string" ? name.trim().slice(0, 40) : "";
    const cleanIcon = typeof icon === "string" ? icon.trim().slice(0, 32) : "";

    return list.map((tab) => {
      const copy = cloneValue(tab);
      if (copy && copy.id === targetId) {
        if (cleanName) copy.name = cleanName;
        if (cleanIcon) copy.icon = cleanIcon;
      }
      return copy;
    });
  }

  function deleteCustomCanvasTab(existingTabs, tabId) {
    const list = Array.isArray(existingTabs) ? existingTabs : [];
    const targetId = String(tabId || "");
    return list.filter((tab) => tab && tab.id !== targetId).map((tab) => cloneValue(tab));
  }

  function distributeRowGap(rowWidgets, gapCols) {
    let remaining = gapCols;
    const entries = rowWidgets.map((w, idx) => {
      const bounds = getWidgetBounds(getCanvasWidgetDef(w.type));
      return {
        w,
        idx,
        baseSpan: w.colSpan,
        maxCol: bounds.maxCol,
        add: 0,
      };
    });

    while (remaining > 0) {
      const eligible = entries.filter((e) => e.w.colSpan + e.add < e.maxCol);
      if (eligible.length === 0) break;

      const totalWeight = eligible.reduce((acc, e) => acc + e.baseSpan, 0) || eligible.length;
      const shares = eligible.map((e) => {
        const capacity = e.maxCol - (e.w.colSpan + e.add);
        const exact = (remaining * e.baseSpan) / totalWeight;
        const whole = Math.min(capacity, Math.floor(exact));
        return {
          e,
          capacity,
          whole,
          frac: exact - Math.floor(exact),
        };
      });

      let granted = 0;
      for (const s of shares) {
        if (s.whole > 0) {
          s.e.add += s.whole;
          granted += s.whole;
        }
      }
      remaining -= granted;

      if (remaining > 0) {
        const ranked = shares
          .filter((s) => s.e.w.colSpan + s.e.add < s.e.maxCol)
          .sort((a, b) => {
            if (b.frac !== a.frac) return b.frac - a.frac;
            if (b.e.baseSpan !== a.e.baseSpan) return b.e.baseSpan - a.e.baseSpan;
            return a.e.idx - b.e.idx;
          });
        if (ranked.length === 0) break;
        const giveCount = Math.min(remaining, ranked.length);
        for (let i = 0; i < giveCount; i++) {
          ranked[i].e.add += 1;
          remaining -= 1;
        }
      }
    }

    return entries.map((e) => {
      const copy = cloneValue(e.w);
      copy.colSpan = e.w.colSpan + e.add;
      return copy;
    });
  }

  function tidyCanvasLayout(layout, fallbackOpts = {}) {
    const opts = fallbackOpts && typeof fallbackOpts === "object" ? fallbackOpts : {};
    const base = normalizeCanvasLayout(layout, Object.assign({ allowEmpty: true }, opts));
    if (base.widgets.length === 0) return base;

    const rows = [];
    let curRow = [];
    let curSum = 0;
    for (const w of base.widgets) {
      const span = w.colSpan;
      if (curRow.length > 0 && curSum + span > GLOBAL_MAX_COL) {
        rows.push({ widgets: curRow, sum: curSum });
        curRow = [w];
        curSum = span;
      } else {
        curRow.push(w);
        curSum += span;
      }
    }
    if (curRow.length > 0) {
      rows.push({ widgets: curRow, sum: curSum });
    }

    const tidiedWidgets = [];
    for (const row of rows) {
      if (row.sum >= 8 && row.sum < GLOBAL_MAX_COL) {
        const balanced = distributeRowGap(row.widgets, GLOBAL_MAX_COL - row.sum).map((w) => {
          delete w.colStart;
          return w;
        });
        tidiedWidgets.push(...balanced);
      } else {
        tidiedWidgets.push(
          ...row.widgets.map((w) => {
            const copy = cloneValue(w);
            if (row.sum >= GLOBAL_MAX_COL) delete copy.colStart;
            return copy;
          })
        );
      }
    }

    return Object.assign({}, base, { widgets: tidiedWidgets });
  }

  function duplicateCustomCanvasTab(existingTabs, tabId, settings = {}) {
    const list = Array.isArray(existingTabs) ? existingTabs.map((t) => cloneValue(t)) : [];
    const targetId = String(tabId || "");
    const srcIdx = list.findIndex((t) => t && t.id === targetId);
    if (srcIdx === -1) {
      return { tabs: list, tab: null };
    }

    const src = list[srcIdx];
    const baseName = String(src.name || "").trim() || "Custom Studio";
    const copyName = `${baseName} Copy`.slice(0, 40);
    const copyIcon = String(src.icon || "").trim().slice(0, 32) || "layout-bento";

    const usedTabIds = new Set(list.map((t) => String(t?.id || "")).filter(Boolean));
    const baseSlug = slugifyCanvasToken(copyName, "studio");
    let id = `canvas-${baseSlug}`;
    if (usedTabIds.has(id)) {
      let n = 2;
      while (usedTabIds.has(`${id}-${n}`)) n++;
      id = `${id}-${n}`;
    }

    const srcLayout = normalizeCanvasLayout(src.layout, { allowEmpty: true, settings });
    const usedWidgetIds = new Set(srcLayout.widgets.map((w) => String(w.id || "")).filter(Boolean));
    const clonedWidgets = srcLayout.widgets.map((w) => {
      const copy = cloneValue(w);
      copy.id = allocateUniqueWidgetId("", copy.type, usedWidgetIds);
      return copy;
    });
    const layout = normalizeCanvasLayout(
      Object.assign({}, srcLayout, { widgets: clonedWidgets }),
      { allowEmpty: true, settings }
    );

    const tab = {
      id,
      name: copyName,
      icon: copyIcon,
      layout,
    };
    const nextTabs = list.slice();
    nextTabs.splice(srcIdx + 1, 0, cloneValue(tab));
    return {
      tabs: nextTabs,
      tab,
    };
  }

  function computeSplitMagneticSnap(rawPx, defaultPx, snapRadius = 8) {
    const raw = toFiniteNumber(rawPx);
    const def = toFiniteNumber(defaultPx);
    const radiusRaw = toFiniteNumber(snapRadius);
    const radius = Number.isFinite(radiusRaw) ? Math.max(0, radiusRaw) : 8;

    if (!Number.isFinite(raw)) {
      const fallbackPx = Number.isFinite(def) ? Math.round(def) : 0;
      return { px: fallbackPx, snapped: Number.isFinite(def) };
    }
    if (!Number.isFinite(def)) {
      return { px: Math.round(raw), snapped: false };
    }
    if (Math.abs(raw - def) <= radius) {
      return { px: Math.round(def), snapped: true };
    }
    return { px: Math.round(raw), snapped: false };
  }

  function clampSplitPaneWidth(rawPx, containerWidthPx, opts = {}) {
    const o = opts && typeof opts === "object" ? opts : {};
    const minPrimaryRaw = toFiniteNumber(o.minPrimary);
    const minPrimary = Number.isFinite(minPrimaryRaw) ? Math.max(0, minPrimaryRaw) : 180;
    const minSecondaryRaw = toFiniteNumber(o.minSecondary);
    const minSecondary = Number.isFinite(minSecondaryRaw) ? Math.max(0, minSecondaryRaw) : 280;
    const maxRatioRaw = toFiniteNumber(o.maxRatio);
    const maxRatio = Number.isFinite(maxRatioRaw) ? Math.max(0.1, Math.min(0.95, maxRatioRaw)) : 0.58;
    const defaultPxRaw = toFiniteNumber(o.defaultPx);
    const defaultPx = Number.isFinite(defaultPxRaw) ? Math.max(0, defaultPxRaw) : 250;

    const rawNum = toFiniteNumber(rawPx);
    const candidate = Number.isFinite(rawNum) ? rawNum : defaultPx;
    const container = toFiniteNumber(containerWidthPx);

    if (!Number.isFinite(container) || container <= 0) {
      return Math.round(Math.max(minPrimary, candidate));
    }

    const maxByRatio = Math.floor(container * maxRatio);
    const maxBySecondary = Math.floor(container - minSecondary);
    const effectiveMax = Math.min(maxByRatio, maxBySecondary);

    if (effectiveMax < minPrimary) {
      return Math.round(Math.max(0, Math.min(minPrimary, maxByRatio)));
    }

    return Math.round(Math.max(minPrimary, Math.min(effectiveMax, candidate)));
  }

  const CANVAS_QUICK_WIDTH_STOPS = [
    { cols: 4, label: "1/3" },
    { cols: 6, label: "1/2" },
    { cols: 8, label: "2/3" },
    { cols: 12, label: "Full" },
  ];

  const CATALOG_CATEGORY_KEYS = [
    "all",
    "planning",
    "focus",
    "capture",
    "creative",
    "library",
    "knowledge",
    "system",
    "layout",
  ];

  function computeCanvasGridPlacements(layout, opts = {}) {
    const o = opts && typeof opts === "object" ? opts : {};
    const columns = clampInt(o.columns, 1, 24, GLOBAL_MAX_COL);
    const minGapCols = clampInt(o.minGapCols, 1, columns, GLOBAL_MIN_COL);
    const rawWidgets = Array.isArray(layout)
      ? layout
      : layout && typeof layout === "object" && Array.isArray(layout.widgets)
      ? layout.widgets
      : [];

    const rows = [];
    const byId = {};
    const gaps = [];

    let curRowWidgets = [];
    let usedCols = 0;
    let rowIndex = 1;
    let rowStartIndex = 0;

    const flushRow = (nextIndex) => {
      if (curRowWidgets.length === 0) return;
      const freeCols = Math.max(0, columns - usedCols);
      rows.push({
        rowIndex,
        usedCols,
        freeCols,
        startIndex: rowStartIndex,
        endIndex: nextIndex - 1,
        widgets: curRowWidgets,
      });
      if (freeCols >= minGapCols) {
        gaps.push({
          row: rowIndex,
          colStart: usedCols + 1,
          colEnd: columns,
          colSpan: freeCols,
          insertIndex: nextIndex,
        });
      }
      rowIndex += 1;
      curRowWidgets = [];
      usedCols = 0;
      rowStartIndex = nextIndex;
    };

    for (let i = 0; i < rawWidgets.length; i++) {
      const w = rawWidgets[i];
      if (!w || typeof w !== "object") continue;
      const def = getCanvasWidgetDef(w.type);
      const colSpan = clampInt(w.colSpan, 1, columns, def ? def.defaultColSpan : columns);
      const rowSpan = clampInt(w.rowSpan, GLOBAL_MIN_ROW, GLOBAL_MAX_ROW, def ? def.defaultRowSpan : 1);
      const explicitStart = normalizeWidgetColStart(w.colStart, colSpan, columns);

      if (explicitStart !== null) {
        if (curRowWidgets.length > 0 && (explicitStart <= usedCols || explicitStart + colSpan - 1 > columns)) {
          flushRow(i);
        } else if (curRowWidgets.length === 0) {
          rowStartIndex = i;
        }
        const colStart = explicitStart;
        const colEnd = Math.min(columns, colStart + colSpan - 1);
        const id = String(w.id || "");
        const entry = {
          id,
          type: String(w.type || ""),
          index: i,
          row: rowIndex,
          colStart,
          colEnd,
          colSpan,
          rowSpan,
        };
        curRowWidgets.push(entry);
        if (id) byId[id] = entry;
        usedCols = colEnd;
        continue;
      }

      if (curRowWidgets.length > 0 && usedCols + colSpan > columns) {
        flushRow(i);
      } else if (curRowWidgets.length === 0) {
        rowStartIndex = i;
      }

      const colStart = usedCols + 1;
      const colEnd = Math.min(columns, usedCols + colSpan);
      const id = String(w.id || "");
      const entry = {
        id,
        type: String(w.type || ""),
        index: i,
        row: rowIndex,
        colStart,
        colEnd,
        colSpan,
        rowSpan,
      };
      curRowWidgets.push(entry);
      if (id) byId[id] = entry;
      usedCols += colSpan;
    }

    flushRow(rawWidgets.length);

    return {
      columns,
      rows,
      byId,
      totalRows: rows.length,
      gaps,
    };
  }

  function resolveCanvasDropIndex(rects, pointer, opts = {}) {
    const o = opts && typeof opts === "object" ? opts : {};
    const columns = clampInt(o.columns, 1, 24, GLOBAL_MAX_COL);
    const rawBand = toFiniteNumber(o.verticalBandRatio);
    const band = Number.isFinite(rawBand) ? Math.max(0.08, Math.min(0.4, rawBand)) : 0.22;

    const list = Array.isArray(rects) ? rects : [];
    const items = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r || typeof r !== "object") continue;
      const left = toFiniteNumber(r.left);
      const top = toFiniteNumber(r.top);
      const rawW = toFiniteNumber(r.width);
      const rawH = toFiniteNumber(r.height);
      const rawRight = toFiniteNumber(r.right);
      const rawBottom = toFiniteNumber(r.bottom);
      if (!Number.isFinite(left) || !Number.isFinite(top)) continue;
      const right = Number.isFinite(rawRight) ? rawRight : Number.isFinite(rawW) ? left + rawW : left;
      const bottom = Number.isFinite(rawBottom) ? rawBottom : Number.isFinite(rawH) ? top + rawH : top;
      const width = Math.max(1, Number.isFinite(rawW) && rawW > 0 ? rawW : right - left);
      const height = Math.max(1, Number.isFinite(rawH) && rawH > 0 ? rawH : bottom - top);
      const idxRaw = toFiniteNumber(r.index);
      items.push({
        id: r.id !== undefined && r.id !== null ? String(r.id) : null,
        index: Number.isFinite(idxRaw) && idxRaw >= 0 ? Math.trunc(idxRaw) : items.length,
        left,
        top,
        right: Math.max(left + 1, right),
        bottom: Math.max(top + 1, bottom),
        width,
        height,
        colSpan: clampInt(r.colSpan, 1, columns, columns),
      });
    }

    if (items.length === 0) {
      return {
        insertIndex: 0,
        anchorId: null,
        side: "empty",
        inRowGap: false,
        gapCols: columns,
        targetRow: 1,
      };
    }

    const px = toFiniteNumber(pointer?.x ?? pointer?.clientX);
    const py = toFiniteNumber(pointer?.y ?? pointer?.clientY);
    if (!Number.isFinite(px) || !Number.isFinite(py)) {
      const last = items[items.length - 1];
      return {
        insertIndex: last.index + 1,
        anchorId: last.id,
        side: "end",
        inRowGap: false,
        gapCols: 0,
        targetRow: 1,
      };
    }

    const gRect = o.gridRect && typeof o.gridRect === "object" ? o.gridRect : null;
    const minLeft = items.reduce((m, it) => Math.min(m, it.left), Infinity);
    const maxRight = items.reduce((m, it) => Math.max(m, it.right), -Infinity);
    const gridLeft = Number.isFinite(toFiniteNumber(gRect?.left)) ? Number(gRect.left) : minLeft;
    const gridRight = Number.isFinite(toFiniteNumber(gRect?.right))
      ? Number(gRect.right)
      : Number.isFinite(toFiniteNumber(gRect?.width))
      ? gridLeft + Number(gRect.width)
      : maxRight;
    const gridWidth = Math.max(1, Number.isFinite(toFiniteNumber(gRect?.width)) ? Number(gRect.width) : gridRight - gridLeft);

    // Group geometry-ordered items into visual rows
    const visualRows = [];
    for (const item of items) {
      const curRow = visualRows.length > 0 ? visualRows[visualRows.length - 1] : null;
      if (!curRow) {
        visualRows.push({
          rowNumber: 1,
          top: item.top,
          bottom: item.bottom,
          left: item.left,
          right: item.right,
          usedCols: item.colSpan,
          items: [item],
        });
        continue;
      }
      const prev = curRow.items[curRow.items.length - 1];
      const wrapsHorizontally = item.left < prev.right - 8;
      const startsBelowRow = item.top >= curRow.bottom - 4;
      if (wrapsHorizontally || startsBelowRow) {
        visualRows.push({
          rowNumber: visualRows.length + 1,
          top: item.top,
          bottom: item.bottom,
          left: item.left,
          right: item.right,
          usedCols: item.colSpan,
          items: [item],
        });
      } else {
        curRow.items.push(item);
        curRow.top = Math.min(curRow.top, item.top);
        curRow.bottom = Math.max(curRow.bottom, item.bottom);
        curRow.left = Math.min(curRow.left, item.left);
        curRow.right = Math.max(curRow.right, item.right);
        curRow.usedCols += item.colSpan;
      }
    }

    const firstRow = visualRows[0];
    if (py < firstRow.top) {
      const first = firstRow.items[0];
      return {
        insertIndex: first.index,
        anchorId: first.id,
        side: "before",
        inRowGap: false,
        gapCols: 0,
        targetRow: 1,
      };
    }

    const lastRow = visualRows[visualRows.length - 1];
    if (py > lastRow.bottom) {
      const last = lastRow.items[lastRow.items.length - 1];
      return {
        insertIndex: last.index + 1,
        anchorId: last.id,
        side: "end",
        inRowGap: false,
        gapCols: 0,
        targetRow: visualRows.length + 1,
      };
    }

    // Select the visual row containing py, or nearest row vertically (for inter-row gutter hovers)
    let targetRowObj = visualRows[0];
    let bestRowDist = Infinity;
    for (const row of visualRows) {
      if (py >= row.top && py <= row.bottom) {
        targetRowObj = row;
        bestRowDist = 0;
        break;
      }
      const dist = py < row.top ? row.top - py : py - row.bottom;
      if (dist < bestRowDist) {
        bestRowDist = dist;
        targetRowObj = row;
      }
    }

    // Detect pointer hovering inside a trailing partial-row right gap
    const rowFirst = targetRowObj.items[0];
    const rowLast = targetRowObj.items[targetRowObj.items.length - 1];
    const freeCols = Math.max(0, columns - targetRowObj.usedCols);
    const colPx = gridWidth / columns;
    const rightSpacePx = gridRight - rowLast.right;
    const hasTrailingGap = freeCols > 0 || rightSpacePx >= colPx * 1.5;

    if (hasTrailingGap && px > rowLast.right && py >= targetRowObj.top && py <= targetRowObj.bottom) {
      const gapCols = freeCols > 0 ? freeCols : Math.max(1, Math.min(columns, Math.round(rightSpacePx / Math.max(1, colPx))));
      return {
        insertIndex: rowLast.index + 1,
        anchorId: rowLast.id,
        side: "after",
        inRowGap: true,
        gapCols,
        targetRow: targetRowObj.rowNumber,
      };
    }

    // Pick horizontal hit item within the target row
    let hit = rowFirst;
    let bestXDist = Infinity;
    for (const item of targetRowObj.items) {
      if (px >= item.left && px <= item.right) {
        hit = item;
        bestXDist = 0;
        break;
      }
      const dx = px < item.left ? item.left - px : px - item.right;
      if (dx < bestXDist) {
        bestXDist = dx;
        hit = item;
      }
    }

    const rowHeight = Math.max(1, targetRowObj.bottom - targetRowObj.top);
    const relY = (py - hit.top) / Math.max(1, hit.height);
    const rowRelY = (py - targetRowObj.top) / rowHeight;

    // Top 22% vertical band -> clean row split before this row
    if (relY <= band || rowRelY <= band * 0.85) {
      return {
        insertIndex: rowFirst.index,
        anchorId: rowFirst.id,
        side: "before",
        inRowGap: false,
        gapCols: 0,
        targetRow: targetRowObj.rowNumber,
      };
    }

    // Bottom 22% vertical band -> clean row split after this row
    if (relY >= 1 - band || rowRelY >= 1 - band * 0.85) {
      return {
        insertIndex: rowLast.index + 1,
        anchorId: rowLast.id,
        side: "after",
        inRowGap: false,
        gapCols: 0,
        targetRow: targetRowObj.rowNumber + 1,
      };
    }

    // Mid-band: single full-width row splits vertically at midpoint; shared/partial row splits left/right
    const isFullWidthSolo =
      targetRowObj.items.length === 1 && (hit.colSpan >= columns || hit.width >= gridWidth * 0.88);
    const isAfter = isFullWidthSolo ? relY >= 0.5 : px > hit.left + hit.width / 2;

    return {
      insertIndex: isAfter ? hit.index + 1 : hit.index,
      anchorId: hit.id,
      side: isAfter ? "after" : "before",
      inRowGap: false,
      gapCols: 0,
      targetRow: targetRowObj.rowNumber,
    };
  }

  function previewCanvasInsertion(layout, itemSpec, insertIndex, opts = {}) {
    const o = opts && typeof opts === "object" ? opts : {};
    const columns = clampInt(o.columns, 1, 24, GLOBAL_MAX_COL);
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const beforePlacements = computeCanvasGridPlacements(base, { columns });

    const spec =
      typeof itemSpec === "string"
        ? { type: itemSpec }
        : itemSpec && typeof itemSpec === "object"
        ? itemSpec
        : null;

    if (!spec) {
      return {
        ok: false,
        insertIndex: 0,
        previewSlot: null,
        placements: beforePlacements,
        reflowedIds: [],
      };
    }

    const computeReflowed = (ids, afterPlacements) => {
      const reflowed = [];
      for (const id of ids) {
        const prevP = beforePlacements.byId[id];
        const nextP = afterPlacements.byId[id];
        if (!prevP || !nextP) continue;
        if (prevP.row !== nextP.row || prevP.colStart !== nextP.colStart) {
          reflowed.push(id);
        }
      }
      return reflowed;
    };

    // Case 1: Reorder an existing widget
    const moveId = typeof spec.moveWidgetId === "string" && spec.moveWidgetId.trim() ? spec.moveWidgetId.trim() : "";
    if (moveId) {
      const fromIdx = base.widgets.findIndex((w) => w.id === moveId);
      if (fromIdx === -1) {
        return {
          ok: false,
          insertIndex: 0,
          previewSlot: null,
          placements: beforePlacements,
          reflowedIds: [],
        };
      }
      const moving = cloneValue(base.widgets[fromIdx]);
      const def = getCanvasWidgetDef(moving.type);
      const remaining = base.widgets.filter((w) => w.id !== moveId).map((w) => cloneValue(w));
      const clampedIdx = clampInt(insertIndex, 0, remaining.length, remaining.length);
      const simulated = remaining.slice();
      simulated.splice(clampedIdx, 0, moving);

      const afterPlacements = computeCanvasGridPlacements(simulated, { columns });
      const slotP = afterPlacements.byId[moving.id];
      const reflowedIds = computeReflowed(
        remaining.map((w) => w.id),
        afterPlacements
      );

      return {
        ok: true,
        insertIndex: clampedIdx,
        previewSlot: slotP
          ? {
              id: moving.id,
              type: moving.type,
              label: moving.title || def?.label || moving.type,
              colSpan: slotP.colSpan,
              rowSpan: slotP.rowSpan,
              row: slotP.row,
              colStart: slotP.colStart,
              colEnd: slotP.colEnd,
            }
          : null,
        placements: afterPlacements,
        reflowedIds,
      };
    }

    // Case 2: Catalog insert preview
    const def = getCanvasWidgetDef(spec.type);
    if (!def) {
      return {
        ok: false,
        insertIndex: 0,
        previewSlot: null,
        placements: beforePlacements,
        reflowedIds: [],
      };
    }
    if (!def.allowMultiple && base.widgets.some((w) => w.type === def.type)) {
      return {
        ok: false,
        insertIndex: 0,
        previewSlot: null,
        placements: beforePlacements,
        reflowedIds: [],
      };
    }

    const bounds = getWidgetBounds(def);
    let colSpan = clampInt(spec.colSpan, bounds.minCol, bounds.maxCol, def.defaultColSpan);
    const rowSpan = clampInt(spec.rowSpan, bounds.minRow, bounds.maxRow, def.defaultRowSpan);
    const clampedIdx = clampInt(insertIndex, 0, base.widgets.length, base.widgets.length);

    if (o.fitRowGap) {
      const matchingGap = beforePlacements.gaps.find((g) => g.insertIndex === clampedIdx);
      if (matchingGap && matchingGap.colSpan >= bounds.minCol && matchingGap.colSpan < colSpan) {
        colSpan = matchingGap.colSpan;
      }
    }

    const previewId =
      typeof spec.id === "string" && spec.id.trim() ? spec.id.trim() : `__preview-${def.type}`;
    const previewWidget = {
      id: previewId,
      type: def.type,
      title: typeof spec.title === "string" ? spec.title.trim().slice(0, 80) : "",
      colSpan,
      rowSpan,
    };

    const simulated = base.widgets.map((w) => cloneValue(w));
    simulated.splice(clampedIdx, 0, previewWidget);

    const afterPlacements = computeCanvasGridPlacements(simulated, { columns });
    const slotP = afterPlacements.byId[previewId];
    const reflowedIds = computeReflowed(
      base.widgets.map((w) => w.id),
      afterPlacements
    );

    return {
      ok: true,
      insertIndex: clampedIdx,
      previewSlot: slotP
        ? {
            id: previewId,
            type: def.type,
            label: previewWidget.title || def.label,
            colSpan: slotP.colSpan,
            rowSpan: slotP.rowSpan,
            row: slotP.row,
            colStart: slotP.colStart,
            colEnd: slotP.colEnd,
          }
        : null,
      placements: afterPlacements,
      reflowedIds,
    };
  }

  function insertCanvasWidgetAt(layout, type, insertIndex, opts = {}) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const options = opts && typeof opts === "object" ? Object.assign({}, opts) : {};
    const idxNum = toFiniteNumber(insertIndex);
    options.index = Number.isFinite(idxNum)
      ? clampInt(idxNum, 0, base.widgets.length, base.widgets.length)
      : base.widgets.length;

    const res = addCanvasWidget(base, type, options);
    if (!res || !res.widget) {
      return {
        layout: res ? res.layout : base,
        widget: null,
        index: -1,
        placement: null,
      };
    }

    const placements = computeCanvasGridPlacements(res.layout);
    const actualIdx = res.layout.widgets.findIndex((w) => w.id === res.widget.id);
    return {
      layout: res.layout,
      widget: res.widget,
      index: actualIdx,
      placement: placements.byId[res.widget.id] || null,
    };
  }

  function getWidgetQuickWidthStops(type) {
    const def = getCanvasWidgetDef(type);
    const bounds = getWidgetBounds(def);
    return CANVAS_QUICK_WIDTH_STOPS.filter((s) => s.cols >= bounds.minCol && s.cols <= bounds.maxCol).map((s) => ({
      cols: s.cols,
      label: s.label,
    }));
  }

  const CANVAS_ROW_UNIT_PX = 152;
  const CANVAS_GAP_PX = { compact: 12, cozy: 18, airy: 26 };
  const CANVAS_QUICK_ROW_STOPS = [
    { rows: 1, label: "1r" },
    { rows: 2, label: "2r" },
    { rows: 3, label: "3r" },
    { rows: 4, label: "4r" },
  ];

  function computeWidgetPixelHeight(rowSpan, gap = "cozy", rowUnitPx = CANVAS_ROW_UNIT_PX) {
    const r = clampInt(rowSpan, GLOBAL_MIN_ROW, GLOBAL_MAX_ROW, 2);
    const unitNum = toFiniteNumber(rowUnitPx);
    const unit = Number.isFinite(unitNum) && unitNum > 0 ? unitNum : CANVAS_ROW_UNIT_PX;
    const g = CANVAS_GAP_PX[normalizeGap(gap, "cozy")] ?? 18;
    return Math.round(r * unit + (r - 1) * g);
  }

  function getWidgetQuickRowStops(type) {
    const def = getCanvasWidgetDef(type);
    const bounds = getWidgetBounds(def);
    return CANVAS_QUICK_ROW_STOPS.filter((s) => s.rows >= bounds.minRow && s.rows <= bounds.maxRow).map((s) => ({
      rows: s.rows,
      label: s.label,
    }));
  }

  function resolveWidgetSizeClass(colSpan, rowSpan, containerWidth = 0) {
    const cols = clampInt(colSpan, GLOBAL_MIN_COL, GLOBAL_MAX_COL, 6);
    const rows = clampInt(rowSpan, GLOBAL_MIN_ROW, GLOBAL_MAX_ROW, 2);
    const cw = toFiniteNumber(containerWidth);
    const hasWidth = Number.isFinite(cw) && cw > 0;

    if (rows === 1) {
      if (hasWidth) return cw <= 380 ? "micro" : "strip";
      return cols <= 4 ? "micro" : "strip";
    }
    if (rows >= 3) {
      if (hasWidth) {
        if (cw <= 460) return "tall";
        if (cw <= 660) return "square";
        return "stage";
      }
      if (cols <= 5) return "tall";
      if (cols === 6) return "square";
      return "stage";
    }
    // rows === 2
    if (hasWidth) return cw <= 620 ? "square" : "stage";
    return cols <= 6 ? "square" : "stage";
  }

  function setCanvasWidgetSpan(layout, widgetId, dims = {}) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const targetId = String(widgetId || "");
    const prev = base.widgets.find((w) => w.id === targetId);
    if (!prev) {
      return {
        layout: base,
        changed: false,
        widget: null,
        placement: null,
      };
    }

    const patch =
      typeof dims === "number"
        ? { colSpan: dims }
        : dims && typeof dims === "object"
        ? dims
        : {};
    const nextLayout = resizeCanvasWidget(base, targetId, patch);
    const nextW = nextLayout.widgets.find((w) => w.id === targetId) || null;
    const changed = Boolean(
      nextW &&
        (nextW.colSpan !== prev.colSpan ||
          nextW.colStart !== prev.colStart ||
          nextW.rowSpan !== prev.rowSpan ||
          nextW.minHeight !== prev.minHeight ||
          nextW.density !== prev.density)
    );
    const placements = computeCanvasGridPlacements(nextLayout);
    return {
      layout: nextLayout,
      changed,
      widget: nextW ? cloneValue(nextW) : null,
      placement: nextW ? placements.byId[targetId] || null : null,
    };
  }

  function computeSideBySideSplitSpans(draggedType, targetType, draggedColSpan, targetColSpan, opts = {}) {
    const o = opts && typeof opts === "object" ? opts : {};
    const columns = clampInt(o.columns, 2, 24, GLOBAL_MAX_COL);
    const defA = getCanvasWidgetDef(draggedType);
    const defB = getCanvasWidgetDef(targetType);
    const boundsA = getWidgetBounds(defA);
    const boundsB = getWidgetBounds(defB);
    const minA = Math.min(boundsA.minCol, columns);
    const maxA = Math.min(boundsA.maxCol, columns);
    const minB = Math.min(boundsB.minCol, columns);
    const maxB = Math.min(boundsB.maxCol, columns);
    if (minA + minB > columns) return null;

    const curA = clampInt(draggedColSpan, minA, maxA, defA ? defA.defaultColSpan : 6);
    const curB = clampInt(targetColSpan, minB, maxB, defB ? defB.defaultColSpan : 6);

    // If both are already narrower than full-width and fit together cleanly, preserve their spans!
    if (curA < columns && curB < columns && curA + curB <= columns && !o.forceFill) {
      return { draggedSpan: curA, targetSpan: curB };
    }

    // Both full-width (e.g., 12/12 dragged onto 12/12 Smart Brief) -> balanced 6/12 + 6/12
    if (curA >= columns && curB >= columns) {
      const half = Math.floor(columns / 2);
      let spanA = clampInt(half, minA, Math.min(maxA, columns - minB), half);
      let spanB = clampInt(columns - spanA, minB, maxB, columns - spanA);
      spanA = clampInt(columns - spanB, minA, maxA, spanA);
      return { draggedSpan: spanA, targetSpan: spanB };
    }

    // Narrower card A dropped onto full-width card B -> keep A's natural width (up to 7) & give B the rest
    if (curA < columns && curB >= columns) {
      const preferredA = curA <= 7 ? curA : Math.floor(columns / 2);
      let spanA = clampInt(preferredA, minA, Math.min(maxA, columns - minB), Math.floor(columns / 2));
      let spanB = clampInt(columns - spanA, minB, maxB, columns - spanA);
      spanA = clampInt(columns - spanB, minA, maxA, spanA);
      return { draggedSpan: spanA, targetSpan: spanB };
    }

    // Full-width card A dropped onto narrower card B -> keep B's natural width (up to 7) & give A the rest
    if (curA >= columns && curB < columns) {
      const preferredB = curB <= 7 ? curB : Math.floor(columns / 2);
      let spanB = clampInt(preferredB, minB, Math.min(maxB, columns - minA), Math.floor(columns / 2));
      let spanA = clampInt(columns - spanB, minA, maxA, columns - spanB);
      spanB = clampInt(columns - spanA, minB, maxB, spanB);
      return { draggedSpan: spanA, targetSpan: spanB };
    }

    // Two medium cards summing > 12 (e.g. 7 + 7 = 14) -> balanced split proportional to preference
    const total = curA + curB;
    const rawA = Math.round((curA / Math.max(1, total)) * columns);
    let spanA = clampInt(rawA, minA, Math.min(maxA, columns - minB), Math.floor(columns / 2));
    let spanB = clampInt(columns - spanA, minB, maxB, columns - spanA);
    spanA = clampInt(columns - spanB, minA, maxA, spanA);
    return { draggedSpan: spanA, targetSpan: spanB };
  }

  function snapPointerXToColStart(px, gridLeft, gridWidth, colSpan, columns = GLOBAL_MAX_COL) {
    const cols = clampInt(columns, 1, 24, GLOBAL_MAX_COL);
    const span = clampInt(colSpan, 1, cols, cols);
    if (span >= cols || !Number.isFinite(px) || !Number.isFinite(gridWidth) || gridWidth <= 0) {
      return null;
    }
    const maxStart = Math.max(1, cols - span + 1);
    const relX = Math.max(0, Math.min(1, (px - gridLeft) / gridWidth));
    if (relX <= 0.24) return 1;
    if (relX >= 0.76) return maxStart;
    // Map center of dragged card to nearest valid column start 1..maxStart
    const centeredCol = Math.round(relX * cols - span / 2) + 1;
    return clampInt(centeredCol, 1, maxStart, 1);
  }

  function resolveCanvasDirectionalDrop(rects, pointer, opts = {}) {
    const o = opts && typeof opts === "object" ? opts : {};
    const columns = clampInt(o.columns, 1, 24, GLOBAL_MAX_COL);
    const rawSide = toFiniteNumber(o.sideZoneRatio);
    const sideZone = Number.isFinite(rawSide) ? Math.max(0.15, Math.min(0.42, rawSide)) : 0.3;
    const rawVert = toFiniteNumber(o.verticalBandRatio);
    const vertBand = Number.isFinite(rawVert) ? Math.max(0.08, Math.min(0.35, rawVert)) : 0.2;
    const draggedColSpan = clampInt(o.draggedColSpan, 1, columns, 6);
    const draggedType = String(o.draggedType || "").trim().toLowerCase();
    const draggedDef = draggedType ? getCanvasWidgetDef(draggedType) : null;
    const draggedMinCol = draggedDef ? getWidgetBounds(draggedDef).minCol : GLOBAL_MIN_COL;

    const list = Array.isArray(rects) ? rects : [];
    const items = [];
    for (let i = 0; i < list.length; i++) {
      const r = list[i];
      if (!r || typeof r !== "object") continue;
      const left = toFiniteNumber(r.left);
      const top = toFiniteNumber(r.top);
      const rawW = toFiniteNumber(r.width);
      const rawH = toFiniteNumber(r.height);
      const rawRight = toFiniteNumber(r.right);
      const rawBottom = toFiniteNumber(r.bottom);
      if (!Number.isFinite(left) || !Number.isFinite(top)) continue;
      const right = Number.isFinite(rawRight) ? rawRight : Number.isFinite(rawW) ? left + rawW : left;
      const bottom = Number.isFinite(rawBottom) ? rawBottom : Number.isFinite(rawH) ? top + rawH : top;
      const width = Math.max(1, Number.isFinite(rawW) && rawW > 0 ? rawW : right - left);
      const height = Math.max(1, Number.isFinite(rawH) && rawH > 0 ? rawH : bottom - top);
      const idxRaw = toFiniteNumber(r.index);
      items.push({
        id: r.id !== undefined && r.id !== null ? String(r.id) : null,
        type: String(r.type || "").trim().toLowerCase(),
        index: Number.isFinite(idxRaw) && idxRaw >= 0 ? Math.trunc(idxRaw) : items.length,
        left,
        top,
        right: Math.max(left + 1, right),
        bottom: Math.max(top + 1, bottom),
        width,
        height,
        colSpan: clampInt(r.colSpan, 1, columns, columns),
        colStart: normalizeWidgetColStart(r.colStart, clampInt(r.colSpan, 1, columns, columns), columns),
      });
    }

    const gRect = o.gridRect && typeof o.gridRect === "object" ? o.gridRect : null;
    const minLeft = items.length > 0 ? items.reduce((m, it) => Math.min(m, it.left), Infinity) : 0;
    const maxRight = items.length > 0 ? items.reduce((m, it) => Math.max(m, it.right), -Infinity) : 1200;
    const gridLeft = Number.isFinite(toFiniteNumber(gRect?.left)) ? Number(gRect.left) : minLeft;
    const gridRight = Number.isFinite(toFiniteNumber(gRect?.right))
      ? Number(gRect.right)
      : Number.isFinite(toFiniteNumber(gRect?.width))
      ? gridLeft + Number(gRect.width)
      : maxRight;
    const gridWidth = Math.max(1, Number.isFinite(toFiniteNumber(gRect?.width)) ? Number(gRect.width) : gridRight - gridLeft);

    const px = toFiniteNumber(pointer?.x ?? pointer?.clientX);
    const py = toFiniteNumber(pointer?.y ?? pointer?.clientY);

    if (items.length === 0) {
      const colStart =
        draggedColSpan < columns && Number.isFinite(px)
          ? snapPointerXToColStart(px, gridLeft, gridWidth, draggedColSpan, columns)
          : null;
      return {
        mode: "empty",
        insertIndex: 0,
        anchorId: null,
        side: "empty",
        inRowGap: false,
        gapCols: columns,
        targetRow: 1,
        colStart,
        autoHalfSpan: null,
        splitTargetId: null,
      };
    }

    if (!Number.isFinite(px) || !Number.isFinite(py)) {
      const last = items[items.length - 1];
      return {
        mode: "after",
        insertIndex: last.index + 1,
        anchorId: last.id,
        side: "end",
        inRowGap: false,
        gapCols: 0,
        targetRow: 1,
        colStart: null,
        autoHalfSpan: null,
        splitTargetId: null,
      };
    }

    // Group geometry-ordered sibling items into visual rows
    const visualRows = [];
    for (const item of items) {
      const curRow = visualRows.length > 0 ? visualRows[visualRows.length - 1] : null;
      if (!curRow) {
        visualRows.push({
          rowNumber: 1,
          top: item.top,
          bottom: item.bottom,
          left: item.left,
          right: item.right,
          usedCols: item.colSpan,
          items: [item],
        });
        continue;
      }
      const prev = curRow.items[curRow.items.length - 1];
      const wrapsHorizontally = item.left < prev.right - 8;
      const startsBelowRow = item.top >= curRow.bottom - 4;
      if (wrapsHorizontally || startsBelowRow) {
        visualRows.push({
          rowNumber: visualRows.length + 1,
          top: item.top,
          bottom: item.bottom,
          left: item.left,
          right: item.right,
          usedCols: item.colSpan,
          items: [item],
        });
      } else {
        curRow.items.push(item);
        curRow.top = Math.min(curRow.top, item.top);
        curRow.bottom = Math.max(curRow.bottom, item.bottom);
        curRow.left = Math.min(curRow.left, item.left);
        curRow.right = Math.max(curRow.right, item.right);
        curRow.usedCols += item.colSpan;
      }
    }

    // Check if pointer stays within the dragged card's own original solo row band (free left/right column anchoring!)
    const originRect = o.originRect && typeof o.originRect === "object" ? o.originRect : null;
    const originIndex = toFiniteNumber(o.originIndex);
    if (originRect && Number.isFinite(originIndex)) {
      const oTop = toFiniteNumber(originRect.top);
      const oBottom = toFiniteNumber(originRect.bottom);
      const startX = toFiniteNumber(o.startX);
      const insideOriginY = Number.isFinite(oTop) && Number.isFinite(oBottom) && py >= oTop - 8 && py <= oBottom + 8;
      const overlapsSiblingY = visualRows.some((r) => py >= r.top + 8 && py <= r.bottom - 8);
      if (insideOriginY && !overlapsSiblingY) {
        const relGridX = Math.max(0, Math.min(1, (px - gridLeft) / gridWidth));
        const clampedOriginIdx = clampInt(originIndex, 0, items.length, 0);
        if (draggedColSpan < columns) {
          const snappedCol = snapPointerXToColStart(px, gridLeft, gridWidth, draggedColSpan, columns);
          return {
            mode: "column",
            insertIndex: clampedOriginIdx,
            anchorId: null,
            side: snappedCol && snappedCol > 1 ? "right" : "left",
            inRowGap: true,
            gapCols: columns - draggedColSpan,
            targetRow: 1,
            colStart: snappedCol,
            autoHalfSpan: null,
            splitTargetId: null,
          };
        }
        // Full-width card (e.g., 12/12 Smart Brief) dragged decisively far left or far right in its own row -> split to half-width on that side!
        const movedHoriz = Number.isFinite(startX) ? Math.abs(px - startX) : 0;
        if (draggedColSpan >= columns && draggedMinCol <= 6 && movedHoriz >= 72 && (relGridX <= 0.34 || relGridX >= 0.66)) {
          const halfSpan = Math.max(draggedMinCol, Math.floor(columns / 2));
          const colStart = relGridX >= 0.66 ? columns - halfSpan + 1 : 1;
          return {
            mode: "column",
            insertIndex: clampedOriginIdx,
            anchorId: null,
            side: colStart > 1 ? "right" : "left",
            inRowGap: true,
            gapCols: columns - halfSpan,
            targetRow: 1,
            colStart,
            autoHalfSpan: halfSpan,
            splitTargetId: null,
          };
        }
      }
    }

    const firstRow = visualRows[0];
    if (py < firstRow.top) {
      const first = firstRow.items[0];
      const relGridX = Math.max(0, Math.min(1, (px - gridLeft) / gridWidth));
      const freeCol =
        draggedColSpan < columns && relGridX > 0.32
          ? snapPointerXToColStart(px, gridLeft, gridWidth, draggedColSpan, columns)
          : null;
      return {
        mode: freeCol ? "column" : "before",
        insertIndex: first.index,
        anchorId: first.id,
        side: "before",
        inRowGap: false,
        gapCols: freeCol ? columns - draggedColSpan : 0,
        targetRow: 1,
        colStart: freeCol,
        autoHalfSpan: null,
        splitTargetId: null,
      };
    }

    const lastRow = visualRows[visualRows.length - 1];
    if (py > lastRow.bottom) {
      const last = lastRow.items[lastRow.items.length - 1];
      const relGridX = Math.max(0, Math.min(1, (px - gridLeft) / gridWidth));
      const freeCol =
        draggedColSpan < columns && relGridX > 0.32
          ? snapPointerXToColStart(px, gridLeft, gridWidth, draggedColSpan, columns)
          : null;
      return {
        mode: freeCol ? "column" : "after",
        insertIndex: last.index + 1,
        anchorId: last.id,
        side: "end",
        inRowGap: false,
        gapCols: freeCol ? columns - draggedColSpan : 0,
        targetRow: visualRows.length + 1,
        colStart: freeCol,
        autoHalfSpan: null,
        splitTargetId: null,
      };
    }

    // Select visual row containing py or closest row vertically
    let targetRowObj = visualRows[0];
    let bestRowDist = Infinity;
    let inInterRowGap = false;
    for (let ri = 0; ri < visualRows.length; ri++) {
      const row = visualRows[ri];
      if (py >= row.top && py <= row.bottom) {
        targetRowObj = row;
        bestRowDist = 0;
        break;
      }
      const dist = py < row.top ? row.top - py : py - row.bottom;
      if (dist < bestRowDist) {
        bestRowDist = dist;
        targetRowObj = row;
      }
    }
    if (bestRowDist > 0) {
      inInterRowGap = true;
    }

    const rowFirst = targetRowObj.items[0];
    const rowLast = targetRowObj.items[targetRowObj.items.length - 1];
    const colPx = gridWidth / columns;

    // Inter-row horizontal gap (pointer sitting cleanly between two rows)
    if (inInterRowGap) {
      const isAbove = py < targetRowObj.top;
      const insertIdx = isAbove ? rowFirst.index : rowLast.index + 1;
      const relGridX = Math.max(0, Math.min(1, (px - gridLeft) / gridWidth));
      const freeCol =
        draggedColSpan < columns && relGridX > 0.3
          ? snapPointerXToColStart(px, gridLeft, gridWidth, draggedColSpan, columns)
          : null;
      return {
        mode: freeCol ? "column" : isAbove ? "before" : "after",
        insertIndex: insertIdx,
        anchorId: isAbove ? rowFirst.id : rowLast.id,
        side: isAbove ? "before" : "after",
        inRowGap: false,
        gapCols: freeCol ? columns - draggedColSpan : 0,
        targetRow: isAbove ? targetRowObj.rowNumber : targetRowObj.rowNumber + 1,
        colStart: freeCol,
        autoHalfSpan: null,
        splitTargetId: null,
      };
    }

    // Trailing empty space to the RIGHT of a partial row -> land to the right of rowLast (side-by-side!)
    const freeCols = Math.max(0, columns - targetRowObj.usedCols);
    const rightSpacePx = gridRight - rowLast.right;
    if ((freeCols > 0 || rightSpacePx >= colPx * 1.5) && px > rowLast.right) {
      const gapCols = freeCols > 0 ? freeCols : Math.max(1, Math.min(columns, Math.round(rightSpacePx / Math.max(1, colPx))));
      return {
        mode: "right",
        insertIndex: rowLast.index + 1,
        anchorId: rowLast.id,
        side: "right",
        inRowGap: true,
        gapCols,
        targetRow: targetRowObj.rowNumber,
        colStart: null,
        autoHalfSpan: null,
        splitTargetId: rowLast.id,
      };
    }

    // Leading empty space to the LEFT of a right-anchored partial row -> land to the left of rowFirst!
    const leftSpacePx = rowFirst.left - gridLeft;
    if (leftSpacePx >= colPx * 1.5 && px < rowFirst.left) {
      const gapCols = Math.max(1, Math.min(columns, Math.round(leftSpacePx / Math.max(1, colPx))));
      return {
        mode: "left",
        insertIndex: rowFirst.index,
        anchorId: rowFirst.id,
        side: "left",
        inRowGap: true,
        gapCols,
        targetRow: targetRowObj.rowNumber,
        colStart: null,
        autoHalfSpan: null,
        splitTargetId: rowFirst.id,
      };
    }

    // Hit widget inside targetRowObj
    let hit = rowFirst;
    let bestXDist = Infinity;
    for (const item of targetRowObj.items) {
      if (px >= item.left && px <= item.right) {
        hit = item;
        bestXDist = 0;
        break;
      }
      const dx = px < item.left ? item.left - px : px - item.right;
      if (dx < bestXDist) {
        bestXDist = dx;
        hit = item;
      }
    }

    const relX = Math.max(0, Math.min(1, (px - hit.left) / Math.max(1, hit.width)));
    const relY = Math.max(0, Math.min(1, (py - hit.top) / Math.max(1, hit.height)));

    // 1. Top vertical band -> clean full-row insert BEFORE row
    if (relY <= vertBand) {
      return {
        mode: "before",
        insertIndex: rowFirst.index,
        anchorId: hit.id,
        side: "before",
        inRowGap: false,
        gapCols: 0,
        targetRow: targetRowObj.rowNumber,
        colStart: null,
        autoHalfSpan: null,
        splitTargetId: null,
      };
    }

    // 2. Bottom vertical band -> clean full-row insert AFTER row
    if (relY >= 1 - vertBand) {
      return {
        mode: "after",
        insertIndex: rowLast.index + 1,
        anchorId: hit.id,
        side: "after",
        inRowGap: false,
        gapCols: 0,
        targetRow: targetRowObj.rowNumber + 1,
        colStart: null,
        autoHalfSpan: null,
        splitTargetId: null,
      };
    }

    // 3. Left 30% edge of ANY widget (including 12/12 Smart Brief!) -> side-by-side LEFT auto-split!
    if (relX <= sideZone) {
      return {
        mode: "left",
        insertIndex: hit.index,
        anchorId: hit.id,
        side: "left",
        inRowGap: false,
        gapCols: 0,
        targetRow: targetRowObj.rowNumber,
        colStart: null,
        autoHalfSpan: null,
        splitTargetId: hit.id,
      };
    }

    // 4. Right 30% edge of ANY widget (including 12/12 Smart Brief!) -> side-by-side RIGHT auto-split!
    if (relX >= 1 - sideZone) {
      return {
        mode: "right",
        insertIndex: hit.index + 1,
        anchorId: hit.id,
        side: "right",
        inRowGap: false,
        gapCols: 0,
        targetRow: targetRowObj.rowNumber,
        colStart: null,
        autoHalfSpan: null,
        splitTargetId: hit.id,
      };
    }

    // 5. Center core (middle 40% horizontally, middle 60% vertically):
    // Full-width widget splits above/below; shared-row widget splits left/right at center!
    const isFullWidthSolo = targetRowObj.items.length === 1 && hit.colSpan >= columns;
    if (isFullWidthSolo) {
      const after = relY >= 0.5;
      return {
        mode: after ? "after" : "before",
        insertIndex: after ? hit.index + 1 : hit.index,
        anchorId: hit.id,
        side: after ? "after" : "before",
        inRowGap: false,
        gapCols: 0,
        targetRow: after ? targetRowObj.rowNumber + 1 : targetRowObj.rowNumber,
        colStart: null,
        autoHalfSpan: null,
        splitTargetId: null,
      };
    }
    const rightHalf = relX >= 0.5;
    return {
      mode: rightHalf ? "right" : "left",
      insertIndex: rightHalf ? hit.index + 1 : hit.index,
      anchorId: hit.id,
      side: rightHalf ? "right" : "left",
      inRowGap: false,
      gapCols: 0,
      targetRow: targetRowObj.rowNumber,
      colStart: null,
      autoHalfSpan: null,
      splitTargetId: hit.id,
    };
  }

  function applyCanvasSpatialDrop(layout, draggedId, dropResult, opts = {}) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const fromId = String(draggedId || "");
    if (!fromId || !dropResult || typeof dropResult !== "object") return base;

    const fromIdx = base.widgets.findIndex((w) => w.id === fromId);
    if (fromIdx === -1) return base;

    const columns = clampInt(opts.columns, 2, 24, GLOBAL_MAX_COL);
    const remaining = base.widgets.filter((w) => w.id !== fromId).map((w) => cloneValue(w));
    const moved = cloneValue(base.widgets[fromIdx]);
    const mode = String(dropResult.mode || dropResult.side || "before").toLowerCase();

    if (mode === "left" || mode === "right") {
      const targetId = String(dropResult.splitTargetId || dropResult.anchorId || "");
      const targetIdx = targetId ? remaining.findIndex((w) => w.id === targetId) : -1;
      if (targetIdx >= 0) {
        const target = remaining[targetIdx];
        const split = computeSideBySideSplitSpans(moved.type, target.type, moved.colSpan, target.colSpan, {
          columns,
          forceFill: target.colSpan >= columns || moved.colSpan >= columns,
        });
        if (split) {
          moved.colSpan = split.draggedSpan;
          target.colSpan = split.targetSpan;
        }
        // Clear explicit colStart on paired items so they sit flush side-by-side cleanly
        delete moved.colStart;
        delete target.colStart;
        const insertAt = mode === "right" ? targetIdx + 1 : targetIdx;
        remaining.splice(insertAt, 0, moved);
        return normalizeCanvasLayout(Object.assign({}, base, { widgets: remaining }), { allowEmpty: true });
      }
    }

    if (mode === "column") {
      const def = getCanvasWidgetDef(moved.type);
      const bounds = getWidgetBounds(def);
      if (Number.isFinite(toFiniteNumber(dropResult.autoHalfSpan))) {
        moved.colSpan = clampInt(dropResult.autoHalfSpan, bounds.minCol, bounds.maxCol, moved.colSpan);
      }
      const normStart = normalizeWidgetColStart(dropResult.colStart, moved.colSpan, columns);
      if (normStart !== null) moved.colStart = normStart;
      else delete moved.colStart;
      const clampedIdx = clampInt(dropResult.insertIndex, 0, remaining.length, remaining.length);
      remaining.splice(clampedIdx, 0, moved);
      return normalizeCanvasLayout(Object.assign({}, base, { widgets: remaining }), { allowEmpty: true });
    }

    // Standard before / after / empty move
    const clampedIdx = clampInt(dropResult.insertIndex, 0, remaining.length, remaining.length);
    const normStart = normalizeWidgetColStart(dropResult.colStart, moved.colSpan, columns);
    if (normStart !== null) moved.colStart = normStart;
    else delete moved.colStart;
    remaining.splice(clampedIdx, 0, moved);
    return normalizeCanvasLayout(Object.assign({}, base, { widgets: remaining }), { allowEmpty: true });
  }

  function applyCanvasCatalogSpatialDrop(layout, type, dropResult, opts = {}) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const def = getCanvasWidgetDef(type);
    if (!def) return { layout: base, widget: null, index: -1, placement: null };
    if (!def.allowMultiple && base.widgets.some((w) => w.type === def.type)) {
      return { layout: base, widget: null, index: -1, placement: null };
    }
    const options = opts && typeof opts === "object" ? Object.assign({}, opts) : {};
    const added = addCanvasWidget(base, def.type, options);
    if (!added || !added.widget) {
      return { layout: base, widget: null, index: -1, placement: null };
    }
    const nextLayout = applyCanvasSpatialDrop(added.layout, added.widget.id, dropResult, options);
    const placements = computeCanvasGridPlacements(nextLayout);
    const finalIdx = nextLayout.widgets.findIndex((w) => w.id === added.widget.id);
    const finalWidget = finalIdx >= 0 ? cloneValue(nextLayout.widgets[finalIdx]) : null;
    return {
      layout: nextLayout,
      widget: finalWidget,
      index: finalIdx,
      placement: finalWidget ? placements.byId[finalWidget.id] || null : null,
    };
  }

  function previewCanvasSpatialDrop(layout, itemSpec, dropResult, opts = {}) {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const columns = clampInt(opts?.columns, 2, 24, GLOBAL_MAX_COL);
    const spec =
      typeof itemSpec === "string"
        ? { type: itemSpec }
        : itemSpec && typeof itemSpec === "object"
        ? itemSpec
        : null;
    if (!spec || !dropResult) {
      return {
        ok: false,
        mode: "none",
        previewSlot: null,
        splitPartner: null,
        placements: computeCanvasGridPlacements(base, { columns }),
      };
    }

    const moveId = typeof spec.moveWidgetId === "string" && spec.moveWidgetId.trim() ? spec.moveWidgetId.trim() : "";
    let simulatedLayout = null;
    let focusId = "";
    let label = "";

    if (moveId) {
      const existing = base.widgets.find((w) => w.id === moveId);
      if (!existing) {
        return { ok: false, mode: "none", previewSlot: null, splitPartner: null, placements: computeCanvasGridPlacements(base, { columns }) };
      }
      const def = getCanvasWidgetDef(existing.type);
      label = existing.title || def?.label || existing.type;
      focusId = existing.id;
      simulatedLayout = applyCanvasSpatialDrop(base, moveId, dropResult, { columns });
    } else {
      const def = getCanvasWidgetDef(spec.type);
      if (!def || (!def.allowMultiple && base.widgets.some((w) => w.type === def.type))) {
        return { ok: false, mode: "none", previewSlot: null, splitPartner: null, placements: computeCanvasGridPlacements(base, { columns }) };
      }
      const res = applyCanvasCatalogSpatialDrop(base, def.type, dropResult, {
        columns,
        colSpan: spec.colSpan,
        rowSpan: spec.rowSpan,
        title: spec.title,
      });
      if (!res.widget) {
        return { ok: false, mode: "none", previewSlot: null, splitPartner: null, placements: computeCanvasGridPlacements(base, { columns }) };
      }
      focusId = res.widget.id;
      label = res.widget.title || def.label;
      simulatedLayout = res.layout;
    }

    const placements = computeCanvasGridPlacements(simulatedLayout, { columns });
    const slotP = placements.byId[focusId] || null;
    const finalW = simulatedLayout.widgets.find((w) => w.id === focusId) || null;
    const mode = String(dropResult.mode || dropResult.side || "before").toLowerCase();

    let splitPartner = null;
    if ((mode === "left" || mode === "right") && dropResult.anchorId) {
      const partnerW = simulatedLayout.widgets.find((w) => w.id === dropResult.anchorId);
      const partnerP = partnerW ? placements.byId[partnerW.id] : null;
      if (partnerW && partnerP) {
        const pDef = getCanvasWidgetDef(partnerW.type);
        splitPartner = {
          id: partnerW.id,
          label: partnerW.title || pDef?.label || partnerW.type,
          colSpan: partnerP.colSpan,
          colStart: partnerP.colStart,
          colEnd: partnerP.colEnd,
        };
      }
    }

    return {
      ok: Boolean(slotP),
      mode,
      insertIndex: slotP ? slotP.index : 0,
      previewSlot: slotP
        ? {
            id: focusId,
            type: slotP.type,
            label,
            colSpan: slotP.colSpan,
            rowSpan: slotP.rowSpan,
            row: slotP.row,
            colStart: slotP.colStart,
            colEnd: slotP.colEnd,
            explicitColStart: finalW?.colStart ?? null,
          }
        : null,
      splitPartner,
      placements,
    };
  }

  function nudgeCanvasWidgetHorizontal(layout, widgetId, direction = "right") {
    const base = normalizeCanvasLayout(layout, { allowEmpty: true });
    const targetId = String(widgetId || "");
    const dir = String(direction || "").toLowerCase() === "left" ? "left" : "right";
    const idx = base.widgets.findIndex((w) => w.id === targetId);
    if (idx === -1) return { layout: base, changed: false, label: "" };

    const w = base.widgets[idx];
    const def = getCanvasWidgetDef(w.type);
    const bounds = getWidgetBounds(def);
    const placements = computeCanvasGridPlacements(base);
    const p = placements.byId[targetId];
    if (!p) return { layout: base, changed: false, label: "" };
    const rowObj = placements.rows.find((r) => r.rowIndex === p.row);

    // 1. Full-width widget (12/12) -> snap cleanly to left half (1..6) or right half (7..12)
    if (w.colSpan >= GLOBAL_MAX_COL && bounds.minCol <= 6) {
      const halfSpan = Math.max(bounds.minCol, 6);
      const colStart = dir === "right" ? GLOBAL_MAX_COL - halfSpan + 1 : 1;
      const nextLayout = resizeCanvasWidget(base, targetId, { colSpan: halfSpan, colStart });
      return {
        layout: nextLayout,
        changed: true,
        label: dir === "right" ? `Aligned right (${halfSpan}/12)` : `Aligned left (${halfSpan}/12)`,
      };
    }

    // 2. Solo narrower widget on its row -> anchor left (col 1) or right (col 13-span), or move across row boundary
    if (!rowObj || rowObj.widgets.length <= 1) {
      const maxStart = Math.max(1, GLOBAL_MAX_COL - w.colSpan + 1);
      if (dir === "right") {
        if (p.colStart < maxStart) {
          const nextLayout = resizeCanvasWidget(base, targetId, { colStart: maxStart });
          return { layout: nextLayout, changed: true, label: `Anchored right (cols ${maxStart}–12)` };
        }
        // Already flush right: try moving forward in list & clearing colStart
        if (idx < base.widgets.length - 1) {
          const moved = moveCanvasWidgetByDelta(base, targetId, 1);
          const cleared = resizeCanvasWidget(moved, targetId, { colStart: null });
          return { layout: cleared, changed: true, label: "Moved right" };
        }
        return { layout: base, changed: false, label: "" };
      } else {
        if (p.colStart > 1) {
          const nextLayout = resizeCanvasWidget(base, targetId, { colStart: null });
          return { layout: nextLayout, changed: true, label: `Anchored left (cols 1–${w.colSpan})` };
        }
        if (idx > 0) {
          const moved = moveCanvasWidgetByDelta(base, targetId, -1);
          const cleared = resizeCanvasWidget(moved, targetId, { colStart: null });
          return { layout: cleared, changed: true, label: "Moved left" };
        }
        return { layout: base, changed: false, label: "" };
      }
    }

    // 3. Shared row with siblings -> swap left/right sibling, or anchor to outer edge if space exists
    const posInRow = rowObj.widgets.findIndex((rw) => rw.id === targetId);
    if (dir === "left") {
      if (posInRow > 0) {
        const leftSibling = rowObj.widgets[posInRow - 1];
        const nextWidgets = base.widgets.map((x) => cloneValue(x));
        const aIdx = nextWidgets.findIndex((x) => x.id === leftSibling.id);
        const bIdx = nextWidgets.findIndex((x) => x.id === targetId);
        if (aIdx >= 0 && bIdx >= 0) {
          delete nextWidgets[aIdx].colStart;
          delete nextWidgets[bIdx].colStart;
          const tmp = nextWidgets[aIdx];
          nextWidgets[aIdx] = nextWidgets[bIdx];
          nextWidgets[bIdx] = tmp;
          return {
            layout: normalizeCanvasLayout(Object.assign({}, base, { widgets: nextWidgets }), { allowEmpty: true }),
            changed: true,
            label: "Swapped left",
          };
        }
      } else if (p.colStart > 1) {
        return {
          layout: resizeCanvasWidget(base, targetId, { colStart: null }),
          changed: true,
          label: "Anchored left",
        };
      }
    } else {
      if (posInRow >= 0 && posInRow < rowObj.widgets.length - 1) {
        const rightSibling = rowObj.widgets[posInRow + 1];
        const nextWidgets = base.widgets.map((x) => cloneValue(x));
        const aIdx = nextWidgets.findIndex((x) => x.id === targetId);
        const bIdx = nextWidgets.findIndex((x) => x.id === rightSibling.id);
        if (aIdx >= 0 && bIdx >= 0) {
          delete nextWidgets[aIdx].colStart;
          delete nextWidgets[bIdx].colStart;
          const tmp = nextWidgets[aIdx];
          nextWidgets[aIdx] = nextWidgets[bIdx];
          nextWidgets[bIdx] = tmp;
          return {
            layout: normalizeCanvasLayout(Object.assign({}, base, { widgets: nextWidgets }), { allowEmpty: true }),
            changed: true,
            label: "Swapped right",
          };
        }
      } else if (p.colEnd < GLOBAL_MAX_COL) {
        const maxStart = Math.max(1, GLOBAL_MAX_COL - w.colSpan + 1);
        return {
          layout: resizeCanvasWidget(base, targetId, { colStart: maxStart }),
          changed: true,
          label: `Anchored right (cols ${maxStart}–12)`,
        };
      }
    }

    return { layout: base, changed: false, label: "" };
  }

  function moveWidgetAcrossCanvasTabs(tabs, fromTabId, toTabId, widgetId, opts = {}) {
    const o = opts && typeof opts === "object" ? opts : {};
    const fromId = String(fromTabId || "").trim();
    const toId = String(toTabId || "").trim();
    const wid = String(widgetId || "").trim();
    const isArrayInput = Array.isArray(tabs);
    const clonedTabs = isArrayInput
      ? tabs.map((t) => (t && typeof t === "object" ? cloneValue(t) : t))
      : tabs && typeof tabs === "object"
      ? cloneValue(tabs)
      : [];

    const fail = (reason = "") => ({
      tabs: clonedTabs,
      movedWidget: null,
      changed: false,
      reason,
    });

    if (!fromId || !toId || !wid || fromId === toId) {
      return fail("invalid-target");
    }

    const readLayout = (tabId) => {
      if (isArrayInput) {
        const found = clonedTabs.find((t) => t && String(t.id || "") === tabId);
        return found ? found.layout : null;
      }
      if (clonedTabs && typeof clonedTabs === "object" && Object.prototype.hasOwnProperty.call(clonedTabs, tabId)) {
        const entry = clonedTabs[tabId];
        return entry && Array.isArray(entry.widgets) ? entry : entry?.layout || null;
      }
      return null;
    };

    const writeLayout = (tabId, nextLayout) => {
      if (isArrayInput) {
        const idx = clonedTabs.findIndex((t) => t && String(t.id || "") === tabId);
        if (idx >= 0) clonedTabs[idx].layout = nextLayout;
      } else if (clonedTabs && typeof clonedTabs === "object") {
        const entry = clonedTabs[tabId];
        if (entry && Array.isArray(entry.widgets)) clonedTabs[tabId] = nextLayout;
        else if (entry && typeof entry === "object") clonedTabs[tabId].layout = nextLayout;
      }
    };

    const rawFromLayout = readLayout(fromId);
    const rawToLayout = readLayout(toId);
    if (!rawFromLayout || !rawToLayout) {
      return fail("tab-not-found");
    }

    const fromLayout = normalizeCanvasLayout(rawFromLayout, { allowEmpty: true });
    const toLayout = normalizeCanvasLayout(rawToLayout, { allowEmpty: true });

    const srcIdx = fromLayout.widgets.findIndex((w) => w.id === wid);
    if (srcIdx === -1) {
      return fail("widget-not-found");
    }

    const srcWidget = cloneValue(fromLayout.widgets[srcIdx]);
    const def = getCanvasWidgetDef(srcWidget.type);
    if (!def) return fail("unknown-widget");

    // Enforce singleton guard on destination tab unless explicitly replacing
    if (!def.allowMultiple && toLayout.widgets.some((w) => w.type === def.type)) {
      if (!o.replaceSingleton) {
        return fail("singleton-exists");
      }
      toLayout.widgets = toLayout.widgets.filter((w) => w.type !== def.type);
    }

    const bounds = getWidgetBounds(def);
    const destColumns = clampInt(toLayout.columns, 1, 24, GLOBAL_MAX_COL);
    const destPlacements = computeCanvasGridPlacements(toLayout, { columns: destColumns });
    const destUsedIds = new Set(toLayout.widgets.map((w) => w.id));

    // Adapt widget cleanly for destination tab: unique ID, clear stale colStart (zero overlap!), clamp spans, smart gap fit
    srcWidget.id = allocateUniqueWidgetId(srcWidget.id, def.type, destUsedIds);
    delete srcWidget.colStart;
    let adaptedColSpan = clampInt(srcWidget.colSpan, bounds.minCol, Math.min(bounds.maxCol, destColumns), def.defaultColSpan);
    const adaptedRowSpan = clampInt(srcWidget.rowSpan, bounds.minRow, bounds.maxRow, def.defaultRowSpan);

    const lastRow = destPlacements.rows.length > 0 ? destPlacements.rows[destPlacements.rows.length - 1] : null;
    if (o.fitLastRowGap !== false && lastRow && lastRow.freeCols > 0) {
      // If destination's last row has open space that fits this widget's minColSpan cleanly, adapt width to slot flush beside it
      if (adaptedColSpan > lastRow.freeCols && lastRow.freeCols >= bounds.minCol && lastRow.freeCols >= 4) {
        adaptedColSpan = clampInt(lastRow.freeCols, bounds.minCol, bounds.maxCol, adaptedColSpan);
      }
    }

    srcWidget.colSpan = adaptedColSpan;
    srcWidget.rowSpan = adaptedRowSpan;

    const nextFromWidgets = fromLayout.widgets.filter((w) => w.id !== wid);
    const nextToWidgets = toLayout.widgets.slice();
    if (Number.isFinite(toFiniteNumber(o.insertIndex))) {
      const insIdx = clampInt(o.insertIndex, 0, nextToWidgets.length, nextToWidgets.length);
      nextToWidgets.splice(insIdx, 0, srcWidget);
    } else {
      nextToWidgets.push(srcWidget);
    }

    const finalFrom = normalizeCanvasLayout(Object.assign({}, fromLayout, { widgets: nextFromWidgets }), { allowEmpty: true });
    const finalTo = normalizeCanvasLayout(Object.assign({}, toLayout, { widgets: nextToWidgets }), { allowEmpty: true });
    writeLayout(fromId, finalFrom);
    writeLayout(toId, finalTo);

    const placedWidget = finalTo.widgets.find((w) => w.id === srcWidget.id) || srcWidget;
    return {
      tabs: clonedTabs,
      movedWidget: cloneValue(placedWidget),
      changed: true,
      reason: "",
    };
  }

  function computeCatalogCategoryCounts(settings = {}, query = "") {
    const s = settings && typeof settings === "object" ? settings : {};
    const q = String(query || "").trim().toLowerCase();
    const counts = { offSpaceTotal: 0 };
    for (const key of CATALOG_CATEGORY_KEYS) counts[key] = 0;

    for (const def of CANVAS_WIDGET_CATALOG) {
      if (q) {
        const hit =
          String(def.label || "").toLowerCase().includes(q) ||
          String(def.description || "").toLowerCase().includes(q) ||
          String(def.type || "").toLowerCase().includes(q) ||
          String(def.category || "").toLowerCase().includes(q);
        if (!hit) continue;
      }

      if (!isCanvasWidgetAvailable(def.type, s)) {
        counts.offSpaceTotal += 1;
        continue;
      }

      counts.all += 1;
      const tabKey = def.category === "header" ? "layout" : String(def.category || "").toLowerCase();
      if (tabKey && tabKey !== "all" && tabKey !== "offSpaceTotal" && Object.prototype.hasOwnProperty.call(counts, tabKey)) {
        counts[tabKey] += 1;
      }
    }

    return counts;
  }

  // =========================================================================
  // WORKDAY-SCALED DAY ARC (Today's Timeline scaled to user's calendar hours)
  // =========================================================================

  function _parseHHMMToMinutes(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || "").trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 24 || min < 0 || min > 59) return null;
    if (h === 24 && min > 0) return null;
    return h * 60 + min;
  }

  function _minutesToHHMM(totalMin) {
    const wrapped = ((Math.round(Number(totalMin) || 0) % 1440) + 1440) % 1440;
    const h = Math.floor(wrapped / 60);
    const m = wrapped % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function resolveDayArcWorkdayWindow(settings = {}) {
    const s = settings && typeof settings === "object" ? settings : {};
    if (typeof CORE.getCalendarWorkdayHours === "function") {
      try {
        const wd = CORE.getCalendarWorkdayHours(s);
        if (wd && Number.isFinite(wd.startHour) && Number.isFinite(wd.endHour) && wd.endHour > wd.startHour) {
          return {
            startHour: wd.startHour,
            endHour: wd.endHour,
            displayEndHour: wd.displayEndHour ?? (wd.endHour > 24 ? wd.endHour - 24 : wd.endHour),
            dayStartMin: wd.startHour * 60,
            dayEndMin: wd.endHour * 60,
            wrapsMidnight: Boolean(wd.wrapsMidnight || wd.endHour > 24),
            isFullDay: Boolean(wd.isFullDay || (wd.startHour === 0 && wd.endHour === 24)),
          };
        }
      } catch (_) {}
    }
    const rawStart = Number(s.calendarStartHour);
    const rawEnd = Number(s.calendarEndHour);
    const startHour =
      s.calendarStartHour !== undefined && s.calendarStartHour !== null && s.calendarStartHour !== "" && Number.isFinite(rawStart)
        ? Math.max(0, Math.min(23, Math.floor(rawStart)))
        : 6;
    let endHour =
      s.calendarEndHour !== undefined && s.calendarEndHour !== null && s.calendarEndHour !== "" && Number.isFinite(rawEnd)
        ? Math.floor(rawEnd)
        : 22;
    if (startHour === 0 && (endHour === 24 || endHour === 0)) {
      endHour = 24;
    } else if (endHour > 24) {
      endHour = Math.min(28, endHour);
    } else if (endHour <= startHour) {
      endHour = endHour >= 1 && endHour <= 6 && startHour >= 7 ? 24 + endHour : Math.min(24, Math.max(startHour + 1, 22));
    } else {
      endHour = Math.max(startHour + 1, Math.min(24, endHour));
    }
    return {
      startHour,
      endHour,
      displayEndHour: endHour > 24 ? endHour - 24 : endHour,
      dayStartMin: startHour * 60,
      dayEndMin: endHour * 60,
      wrapsMidnight: endHour > 24,
      isFullDay: startHour === 0 && endHour === 24,
    };
  }

  function _pickWorkdayTicks(startHour, endHour) {
    const spanHours = Math.max(1, endHour - startHour);
    const step = spanHours <= 6 ? 1 : spanHours <= 10 ? 2 : spanHours <= 15 ? 3 : spanHours <= 20 ? 4 : 6;
    const ticks = [];
    for (let h = startHour; h < endHour; h += step) {
      ticks.push(h * 60);
    }
    const endMin = endHour * 60;
    if (ticks.length > 1 && endMin - ticks[ticks.length - 1] < step * 30) {
      ticks[ticks.length - 1] = endMin;
    } else if (ticks[ticks.length - 1] !== endMin) {
      ticks.push(endMin);
    }
    const tickMinor = ticks.map((_, i) => i > 0 && i < ticks.length - 1 && i % 2 === 1);
    return { ticks, tickMinor };
  }

  function buildWorkdayDayArc(blocks, nowMin, settings = {}, opts = {}) {
    const wd = resolveDayArcWorkdayWindow(settings);
    const startMin = wd.dayStartMin;
    const endMin = wd.dayEndMin;
    const span = Math.max(60, endMin - startMin);
    const defaultMin = Math.max(15, Number(opts.defaultMin) || 30);

    let effectiveNow = Math.max(0, Math.min(1440, Math.round(Number(nowMin) || 0)));
    if (wd.wrapsMidnight && effectiveNow < startMin && effectiveNow <= (wd.endHour - 24) * 60) {
      effectiveNow += 1440;
    }

    const clampPct = (m) => Math.max(0, Math.min(100, ((m - startMin) / span) * 100));

    const normalized = [];
    for (const raw of Array.isArray(blocks) ? blocks : []) {
      if (!raw) continue;
      let sMin = _parseHHMMToMinutes(raw.startTime);
      if (sMin === null) continue;
      let eMin = _parseHHMMToMinutes(raw.endTime);
      if (eMin === null || eMin <= sMin) eMin = Math.min(1440, sMin + defaultMin);
      if (wd.wrapsMidnight && sMin < startMin && sMin <= (wd.endHour - 24) * 60) {
        sMin += 1440;
        eMin += 1440;
      }
      normalized.push({
        ...raw,
        startMin: sMin,
        endMin: eMin,
        startTime: _minutesToHHMM(sMin),
        endTime: _minutesToHHMM(eMin),
      });
    }
    normalized.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);

    const segments = normalized.map((b) => {
      const leftPct = clampPct(b.startMin);
      const rightPct = clampPct(b.endMin);
      return {
        ...b,
        leftPct,
        widthPct: Math.max(0.8, rightPct - leftPct),
        state: b.endMin <= effectiveNow ? "past" : b.startMin <= effectiveNow ? "now" : "future",
      };
    });

    const live = segments.filter((seg) => seg.state === "now");
    const current = live.length > 0 ? live.slice().sort((a, b) => a.endMin - b.endMin)[0] : null;
    const next = segments.find((seg) => seg.state === "future") || null;
    const { ticks, tickMinor } = _pickWorkdayTicks(wd.startHour, wd.endHour);

    return {
      startHour: wd.startHour,
      endHour: wd.endHour,
      startMin,
      endMin,
      nowMin: effectiveNow,
      nowPct: clampPct(effectiveNow),
      segments,
      current,
      next,
      ticks,
      tickMinor,
      remaining: segments.filter((seg) => seg.state !== "past").length,
      minutesToHHMM: _minutesToHHMM,
    };
  }

  Object.assign(CORE, {
    CANVAS_WIDGET_SPACES,
    getCanvasWidgetSpace,
    canvasSpaceEnabled,
    canvasSpaceLabel,
    canvasEnabledTabs,
    isCanvasWidgetAvailable,
    filterCanvasWidgetsForSpaces,
    CANVAS_EXPORT_SCHEMA,
    CANVAS_SHARE_PREFIX,
    CANVAS_WIDGET_CATALOG,
    CANVAS_BUILTIN_PRESETS,
    getCanvasWidgetDef,
    buildDefaultHomeCanvasLayout,
    buildPresetCanvasLayout,
    normalizeCanvasLayout,
    addCanvasWidget,
    removeCanvasWidget,
    duplicateCanvasWidget,
    moveCanvasWidget,
    moveCanvasWidgetByDelta,
    resizeCanvasWidget,
    updateCanvasWidgetConfig,
    snapPointerDeltaToColSpan,
    snapPointerDeltaToRowSpan,
    createCanvasHistory,
    serializeCanvasExport,
    encodeCanvasShareCode,
    decodeCanvasShareCode,
    parseCanvasImport,
    computeReadingWidgetCapacity,
    createCustomCanvasTab,
    renameCustomCanvasTab,
    deleteCustomCanvasTab,
    duplicateCustomCanvasTab,
    tidyCanvasLayout,
    computeSplitMagneticSnap,
    clampSplitPaneWidth,
    computeCanvasGridPlacements,
    resolveCanvasDropIndex,
    previewCanvasInsertion,
    insertCanvasWidgetAt,
    getWidgetQuickWidthStops,
    CANVAS_ROW_UNIT_PX,
    CANVAS_GAP_PX,
    CANVAS_QUICK_ROW_STOPS,
    computeWidgetPixelHeight,
    getWidgetQuickRowStops,
    resolveWidgetSizeClass,
    setCanvasWidgetSpan,
    computeCatalogCategoryCounts,
    normalizeWidgetColStart,
    computeSideBySideSplitSpans,
    snapPointerXToColStart,
    resolveCanvasDirectionalDrop,
    previewCanvasSpatialDrop,
    applyCanvasSpatialDrop,
    applyCanvasCatalogSpatialDrop,
    nudgeCanvasWidgetHorizontal,
    moveWidgetAcrossCanvasTabs,
    resolveDayArcWorkdayWindow,
    buildWorkdayDayArc,
  });
})();
