/* ==========================================================================
   WORKSPACE STYLES & HERO AMBIENT TELEMETRY CORE (02o-workspace-styles-core.js)
   Auto-globbed right after 02n-living-notes-core.js via build.mjs.
   100% pure, deterministic, zero-DOM / zero-Node, mobile-safe engine:
   - 6 research-driven multifaceted Workspace Styles (creator, builder, writer,
     scholar, focus, minimal) restructuring Spaces, tabOrder, defaultTab,
     bespoke 12-col Home Bento layouts, Hero layout, and Cross-Space views
   - Full-workspace vs Layout-only scopes + bit-for-bit Undo snapshots that
     never touch sacred user personalization or vault paths
   - Minimal inline wireframe SVG preview descriptors/markup
   - Pure ambient Clock & cached Weather formatters shared by Hero & widgets
   ========================================================================== */

(function extendCoreWithWorkspaceStyles() {
  const DEFAULT_WEATHER_MAX_AGE_MS = 30 * 60 * 1000;

  function cloneValue(val) {
    if (val === null || val === undefined || typeof val !== "object") return val;
    if (Array.isArray(val)) return val.map((item) => cloneValue(item));
    const out = {};
    for (const [k, v] of Object.entries(val)) {
      out[k] = cloneValue(v);
    }
    return out;
  }

  function safeObj(val) {
    return val && typeof val === "object" && !Array.isArray(val) ? val : {};
  }

  function jsonEqual(a, b) {
    if (a === b) return true;
    try {
      return JSON.stringify(a) === JSON.stringify(b);
    } catch (_) {
      return false;
    }
  }

  // Ensure ATELIER_SPACES studio labels cleanly cover all 6 archetypes while
  // keeping existing creator/builder/writer/minimal labels 100% backward-compatible.
  if (typeof CORE !== "undefined" && CORE && Array.isArray(CORE.ATELIER_SPACES)) {
    const studioDef = CORE.ATELIER_SPACES.find((sp) => sp && sp.id === "studio");
    if (studioDef) {
      studioDef.labels = Object.assign({}, studioDef.labels || {}, {
        creator: "Content",
        builder: "Studio",
        writer: "Writing",
        scholar: "Writing",
        focus: "Content",
        minimal: "Content",
      });
    }
  }

  const HERO_LAYOUTS = [
    { id: "editorial", label: "Editorial" },
    { id: "split", label: "Split" },
    { id: "minimal", label: "Minimal" },
    { id: "focus", label: "Focus" },
  ];

  const VALID_HERO_LAYOUTS = new Set(HERO_LAYOUTS.map((h) => h.id));

  const SPACE_FLAG_TO_ID = [
    ["showHomeTab", "overview"],
    ["showAgendaTab", "calendar"],
    ["showContentTab", "studio"],
    ["showLibraryTab", "library"],
    ["showGalleryTab", "gallery"],
    ["showBookmarksTab", "bookmarks"],
    ["showMemosTab", "memos"],
    ["showServerTab", "ecosystem"],
  ];

  const WORKSPACE_STYLE_SPACE_KEYS = SPACE_FLAG_TO_ID.map(([flag]) => flag);

  const WORKSPACE_STYLE_NAV_KEYS = ["tabOrder", "defaultTab"];

  const WORKSPACE_STYLE_LAYOUT_KEYS = [
    "workspaceArchetype",
    "homeCanvasLayout",
    "homeSectionOrder",
    "heroLayout",
    "heroShowPhoto",
    "heroShowClock",
    "heroShowWeather",
    "showDayArc",
    "showSmartBrief",
    "showStudioDesk",
    "showRhythmAndScratchpad",
    "showBookshelfFooter",
    "showHabits",
    "defaultCalendarMode",
    "contentViewMode",
    "booksLayout",
    "booksDensity",
    "booksShelfStyle",
    "bookmarkViewMode",
    "memosDefaultDensity",
    "memosDefaultView",
    "memosShowFlashback",
    "tasksDensity",
    "tasksGroupMode",
    "galleryColumns",
    "maxOverviewTasks",
    "surfaceTone",
    "uiRadius",
    "uiDensity",
    "homeCanvasGap",
    "notePropertiesMode",
    "bentoCardStyle",
    "memosLayout",
    "galleryLayout",
    "habitsStyle",
    "profileStyle",
    "homelabStyle",
    "activeCraftPack",
    "activeLifeStage",
    "focusMinutes",
    "opticalCoverStyle",
    "opticalAspectPreset",
  ];

  const WORKSPACE_STYLE_MANAGED_KEYS = [
    ...WORKSPACE_STYLE_SPACE_KEYS,
    ...WORKSPACE_STYLE_NAV_KEYS,
    ...WORKSPACE_STYLE_LAYOUT_KEYS,
  ];

  const WORKSPACE_STYLE_MANAGED_SET = new Set(WORKSPACE_STYLE_MANAGED_KEYS);

  const WORKSPACE_STYLES = [
    {
      id: "creator",
      name: "Creator",
      role: "Filmmaker",
      spaces: {
        showHomeTab: true,
        showAgendaTab: true,
        showContentTab: true,
        showLibraryTab: true,
        showGalleryTab: true,
        showBookmarksTab: false,
        showMemosTab: true,
        showServerTab: false,
      },
      tabOrder: ["overview", "studio", "calendar", "gallery", "library", "memos"],
      defaultTab: "overview",
      heroLayout: "editorial",
      heroShowPhoto: true,
      heroShowClock: false,
      heroShowWeather: true,
      showDayArc: true,
      showSmartBrief: true,
      showStudioDesk: true,
      showRhythmAndScratchpad: true,
      showBookshelfFooter: true,
      showHabits: true,
      views: {
        defaultCalendarMode: "tasks",
        contentViewMode: "cards",
        booksLayout: "cards",
        booksDensity: "cozy",
        booksShelfStyle: "gallery",
        bookmarkViewMode: "masonry",
        memosDefaultDensity: "cozy",
        memosDefaultView: "all",
        memosShowFlashback: true,
        memosLayout: "cards",
        galleryLayout: "cinema",
        habitsStyle: "matrix",
        profileStyle: "editorial",
        homelabStyle: "telemetry",
        tasksDensity: "cozy",
        tasksGroupMode: "grouped",
        galleryColumns: 4,
        maxOverviewTasks: 5,
      },
      look: {
        surfaceTone: "editorial",
        uiRadius: "balanced",
        uiDensity: "comfortable",
        homeCanvasGap: "cozy",
        notePropertiesMode: "streamlined",
        bentoCardStyle: "elevated",
      },
      specChips: ["6 spaces", "Editorial Hero", "Cards"],
    },
    {
      id: "builder",
      name: "Builder",
      role: "Engineer",
      spaces: {
        showHomeTab: true,
        showAgendaTab: true,
        showContentTab: false,
        showLibraryTab: false,
        showGalleryTab: false,
        showBookmarksTab: true,
        showMemosTab: true,
        showServerTab: false,
      },
      tabOrder: ["calendar", "overview", "bookmarks", "memos", "ecosystem"],
      defaultTab: "calendar",
      heroLayout: "split",
      heroShowPhoto: false,
      heroShowClock: true,
      heroShowWeather: true,
      showDayArc: true,
      showSmartBrief: false,
      showStudioDesk: false,
      showRhythmAndScratchpad: true,
      showBookshelfFooter: false,
      showHabits: false,
      views: {
        defaultCalendarMode: "week",
        contentViewMode: "list",
        booksLayout: "list",
        booksDensity: "compact",
        booksShelfStyle: "gallery",
        bookmarkViewMode: "list",
        memosDefaultDensity: "compact",
        memosDefaultView: "all",
        memosShowFlashback: false,
        memosLayout: "stream",
        galleryLayout: "grid",
        habitsStyle: "checklist",
        profileStyle: "compact",
        homelabStyle: "ledger",
        tasksDensity: "compact",
        tasksGroupMode: "grouped",
        galleryColumns: 4,
        maxOverviewTasks: 7,
      },
      look: {
        surfaceTone: "obsidian",
        uiRadius: "sharp",
        uiDensity: "compact",
        homeCanvasGap: "compact",
        notePropertiesMode: "compact",
        bentoCardStyle: "hairline",
      },
      specChips: ["4 spaces", "Split Hero", "Week · Compact"],
    },
    {
      id: "writer",
      name: "Writer",
      role: "Author",
      spaces: {
        showHomeTab: true,
        showAgendaTab: true,
        showContentTab: true,
        showLibraryTab: true,
        showGalleryTab: false,
        showBookmarksTab: false,
        showMemosTab: true,
        showServerTab: false,
      },
      tabOrder: ["overview", "studio", "library", "memos", "calendar"],
      defaultTab: "overview",
      heroLayout: "minimal",
      heroShowPhoto: false,
      heroShowClock: false,
      heroShowWeather: false,
      showDayArc: false,
      showSmartBrief: false,
      showStudioDesk: true,
      showRhythmAndScratchpad: true,
      showBookshelfFooter: true,
      showHabits: false,
      views: {
        defaultCalendarMode: "tasks",
        contentViewMode: "list",
        booksLayout: "list",
        booksDensity: "cozy",
        booksShelfStyle: "ledge",
        bookmarkViewMode: "list",
        memosDefaultDensity: "cozy",
        memosDefaultView: "all",
        memosShowFlashback: true,
        memosLayout: "journal",
        galleryLayout: "masonry",
        habitsStyle: "checklist",
        profileStyle: "focus",
        homelabStyle: "ledger",
        tasksDensity: "cozy",
        tasksGroupMode: "flat",
        galleryColumns: 3,
        maxOverviewTasks: 4,
      },
      look: {
        surfaceTone: "warm",
        uiRadius: "soft",
        uiDensity: "spacious",
        homeCanvasGap: "airy",
        notePropertiesMode: "streamlined",
        bentoCardStyle: "flat",
      },
      specChips: ["5 spaces", "Minimal Hero", "List · Airy"],
    },
    {
      id: "scholar",
      name: "Scholar",
      role: "Researcher",
      spaces: {
        showHomeTab: true,
        showAgendaTab: true,
        showContentTab: false,
        showLibraryTab: true,
        showGalleryTab: false,
        showBookmarksTab: true,
        showMemosTab: true,
        showServerTab: false,
      },
      tabOrder: ["overview", "library", "bookmarks", "memos", "calendar"],
      defaultTab: "overview",
      heroLayout: "minimal",
      heroShowPhoto: false,
      heroShowClock: false,
      heroShowWeather: true,
      showDayArc: true,
      showSmartBrief: false,
      showStudioDesk: false,
      showRhythmAndScratchpad: true,
      showBookshelfFooter: true,
      showHabits: false,
      views: {
        defaultCalendarMode: "month",
        contentViewMode: "list",
        booksLayout: "list",
        booksDensity: "cozy",
        booksShelfStyle: "ledge",
        bookmarkViewMode: "compact",
        memosDefaultDensity: "cozy",
        memosDefaultView: "all",
        memosShowFlashback: true,
        memosLayout: "journal",
        galleryLayout: "grid",
        habitsStyle: "matrix",
        profileStyle: "editorial",
        homelabStyle: "ledger",
        tasksDensity: "cozy",
        tasksGroupMode: "grouped",
        galleryColumns: 3,
        maxOverviewTasks: 5,
      },
      look: {
        surfaceTone: "editorial",
        uiRadius: "balanced",
        uiDensity: "comfortable",
        homeCanvasGap: "cozy",
        notePropertiesMode: "streamlined",
        bentoCardStyle: "hairline",
      },
      specChips: ["5 spaces", "Minimal Hero", "Books · Links"],
    },
    {
      id: "focus",
      name: "Focus",
      role: "ADHD Anchor",
      spaces: {
        showHomeTab: true,
        showAgendaTab: true,
        showContentTab: false,
        showLibraryTab: false,
        showGalleryTab: false,
        showBookmarksTab: true,
        showMemosTab: true,
        showServerTab: false,
      },
      tabOrder: ["overview", "calendar", "memos", "bookmarks"],
      defaultTab: "overview",
      heroLayout: "split",
      heroShowPhoto: true,
      heroShowClock: true,
      heroShowWeather: true,
      showDayArc: true,
      showSmartBrief: true,
      showStudioDesk: false,
      showRhythmAndScratchpad: true,
      showBookshelfFooter: false,
      showHabits: true,
      views: {
        defaultCalendarMode: "day",
        contentViewMode: "cards",
        booksLayout: "cards",
        booksDensity: "cozy",
        booksShelfStyle: "gallery",
        bookmarkViewMode: "masonry",
        memosDefaultDensity: "cozy",
        memosDefaultView: "all",
        memosShowFlashback: true,
        memosLayout: "cards",
        galleryLayout: "masonry",
        habitsStyle: "rings",
        profileStyle: "focus",
        homelabStyle: "telemetry",
        tasksDensity: "cozy",
        tasksGroupMode: "grouped",
        galleryColumns: 3,
        maxOverviewTasks: 5,
      },
      look: {
        surfaceTone: "warm",
        uiRadius: "soft",
        uiDensity: "comfortable",
        homeCanvasGap: "cozy",
        notePropertiesMode: "streamlined",
        bentoCardStyle: "elevated",
      },
      specChips: ["4 spaces", "Split Hero", "Clock · Habits"],
    },
    {
      id: "minimal",
      name: "Minimal",
      role: "Plain & Fast",
      spaces: {
        showHomeTab: true,
        showAgendaTab: true,
        showContentTab: false,
        showLibraryTab: false,
        showGalleryTab: false,
        showBookmarksTab: false,
        showMemosTab: true,
        showServerTab: false,
      },
      tabOrder: ["overview", "calendar", "memos"],
      defaultTab: "overview",
      heroLayout: "focus",
      heroShowPhoto: false,
      heroShowClock: true,
      heroShowWeather: true,
      showDayArc: false,
      showSmartBrief: false,
      showStudioDesk: false,
      showRhythmAndScratchpad: false,
      showBookshelfFooter: false,
      showHabits: false,
      views: {
        defaultCalendarMode: "tasks",
        contentViewMode: "list",
        booksLayout: "list",
        booksDensity: "compact",
        booksShelfStyle: "ledge",
        bookmarkViewMode: "list",
        memosDefaultDensity: "compact",
        memosDefaultView: "all",
        memosShowFlashback: false,
        memosLayout: "stream",
        galleryLayout: "grid",
        habitsStyle: "checklist",
        profileStyle: "focus",
        homelabStyle: "ledger",
        tasksDensity: "compact",
        tasksGroupMode: "flat",
        galleryColumns: 4,
        maxOverviewTasks: 5,
      },
      look: {
        surfaceTone: "slate",
        uiRadius: "sharp",
        uiDensity: "compact",
        homeCanvasGap: "compact",
        notePropertiesMode: "compact",
        bentoCardStyle: "flat",
      },
      specChips: ["3 spaces", "Focus Bar", "3 widgets"],
    },
  ];

  const WORKSPACE_STYLES_BY_ID = new Map(WORKSPACE_STYLES.map((st) => [st.id, st]));

  function getWorkspaceStyle(id) {
    const key = String(id || "").trim().toLowerCase();
    return WORKSPACE_STYLES_BY_ID.get(key) || WORKSPACE_STYLES[0];
  }

  function buildRawWidgetsForStyle(style, settings) {
    const s = safeObj(settings);
    const id = style.id;

    if (id === "builder") {
      const hasHomelab = s.showServerTab === true;
      return [
        {
          id: "w-hero",
          type: "hero",
          colSpan: 12,
          rowSpan: 1,
          config: { layout: "inherit", showQuote: true, showDock: true, showWinsPill: true, heightStyle: "compact" },
        },
        {
          id: "w-tasks",
          type: "tasks",
          colSpan: 7,
          rowSpan: 2,
          config: { scope: "today", maxItems: 7, showInlineAdd: true, showScheduleStrip: true },
        },
        {
          id: "w-schedule",
          type: "schedule",
          colSpan: 5,
          rowSpan: 2,
          config: { range: "today", showEvents: true, showTasks: true, maxItems: 8 },
        },
        {
          id: "w-projects",
          type: "projects",
          colSpan: 7,
          rowSpan: 2,
          config: { filter: "active", maxItems: 6 },
        },
        {
          id: "w-recent-pinned",
          type: "recent-pinned",
          colSpan: 5,
          rowSpan: 2,
        },
        {
          id: "w-bookmarks",
          type: "bookmarks",
          colSpan: 7,
          rowSpan: 2,
          config: { maxItems: 6 },
        },
        hasHomelab
          ? {
              id: "w-homelab-vitals",
              type: "homelab-vitals",
              colSpan: 5,
              rowSpan: 2,
              config: { showServices: true },
            }
          : {
              id: "w-quick-jot",
              type: "quick-jot",
              colSpan: 5,
              rowSpan: 2,
              config: { style: "quiet", showRhythm: false, showComposer: true, showRecentCount: 3 },
            },
      ];
    }

    if (id === "writer") {
      return [
        {
          id: "w-hero",
          type: "hero",
          colSpan: 12,
          rowSpan: 1,
          config: { layout: "inherit", showQuote: true, showDock: true, showWinsPill: true, heightStyle: "compact" },
        },
        {
          id: "w-recent-pinned",
          type: "recent-pinned",
          colSpan: 7,
          rowSpan: 2,
        },
        {
          id: "w-quick-jot",
          type: "quick-jot",
          colSpan: 5,
          rowSpan: 2,
          config: { style: "notebook", showRhythm: true, showComposer: true, showRecentCount: 3 },
        },
        {
          id: "w-content-pipeline",
          type: "content-pipeline",
          title: "Drafts & Writing",
          colSpan: 12,
          rowSpan: 2,
          config: { channel: "all", status: "all", maxItems: 4, showChannels: false },
        },
        {
          id: "w-books-reading",
          type: "books-reading",
          colSpan: 7,
          rowSpan: 2,
          config: { mode: "reading", maxItems: 4, showHighlightsLink: true },
        },
        {
          id: "w-resurface",
          type: "resurface",
          colSpan: 5,
          rowSpan: 2,
        },
      ];
    }

    if (id === "scholar") {
      return [
        {
          id: "w-hero",
          type: "hero",
          colSpan: 12,
          rowSpan: 1,
          config: { layout: "inherit", showQuote: true, showDock: true, showWinsPill: true, heightStyle: "compact" },
        },
        {
          id: "w-books-reading",
          type: "books-reading",
          colSpan: 7,
          rowSpan: 2,
          config: { mode: "reading", maxItems: 4, showHighlightsLink: true },
        },
        {
          id: "w-resurface",
          type: "resurface",
          colSpan: 5,
          rowSpan: 2,
        },
        {
          id: "w-bookmarks",
          type: "bookmarks",
          colSpan: 7,
          rowSpan: 2,
          config: { maxItems: 6 },
        },
        {
          id: "w-recent-pinned",
          type: "recent-pinned",
          colSpan: 5,
          rowSpan: 2,
        },
        {
          id: "w-tasks",
          type: "tasks",
          colSpan: 7,
          rowSpan: 2,
          config: { scope: "today", maxItems: 5, showInlineAdd: true, showScheduleStrip: false },
        },
        {
          id: "w-quick-jot",
          type: "quick-jot",
          colSpan: 5,
          rowSpan: 2,
          config: { style: "quiet", showRhythm: false, showComposer: true, showRecentCount: 3 },
        },
      ];
    }

    if (id === "focus") {
      return [
        {
          id: "w-hero",
          type: "hero",
          colSpan: 12,
          rowSpan: 1,
          config: { layout: "inherit", showQuote: true, showDock: true, showWinsPill: true, heightStyle: "standard" },
        },
        {
          id: "w-smart-brief",
          type: "smart-brief",
          colSpan: 12,
          rowSpan: 1,
          config: { mode: "next-up" },
        },
        {
          id: "w-tasks",
          type: "tasks",
          colSpan: 7,
          rowSpan: 2,
          config: { scope: "today", maxItems: 5, showInlineAdd: true, showScheduleStrip: true },
        },
        {
          id: "w-habits",
          type: "habits",
          colSpan: 5,
          rowSpan: 2,
          config: { showWeekStrip: true, hideCompleted: false, timeFilter: "all" },
        },
        {
          id: "w-recent-pinned",
          type: "recent-pinned",
          colSpan: 7,
          rowSpan: 2,
        },
        {
          id: "w-quick-jot",
          type: "quick-jot",
          colSpan: 5,
          rowSpan: 2,
          config: { style: "rail", showRhythm: true, showComposer: true, showRecentCount: 3 },
        },
      ];
    }

    if (id === "minimal") {
      return [
        {
          id: "w-hero",
          type: "hero",
          colSpan: 12,
          rowSpan: 1,
          config: { layout: "inherit", showQuote: false, showDock: true, showWinsPill: true, heightStyle: "compact" },
        },
        {
          id: "w-recent-pinned",
          type: "recent-pinned",
          colSpan: 6,
          rowSpan: 2,
        },
        {
          id: "w-tasks",
          type: "tasks",
          colSpan: 6,
          rowSpan: 2,
          config: { scope: "today", maxItems: 5, showInlineAdd: true, showScheduleStrip: false },
        },
      ];
    }

    // Default: creator
    return [
      {
        id: "w-hero",
        type: "hero",
        colSpan: 12,
        rowSpan: 1,
        config: { layout: "inherit", showQuote: true, showDock: true, showWinsPill: true, heightStyle: "standard" },
      },
      {
        id: "w-smart-brief",
        type: "smart-brief",
        colSpan: 12,
        rowSpan: 1,
        config: { mode: "both" },
      },
      {
        id: "w-content-pipeline",
        type: "content-pipeline",
        colSpan: 12,
        rowSpan: 2,
        config: { channel: "all", status: "all", maxItems: 4, showChannels: true },
      },
      {
        id: "w-tasks",
        type: "tasks",
        colSpan: 7,
        rowSpan: 2,
        config: { scope: "today", maxItems: 5, showInlineAdd: true, showScheduleStrip: true },
      },
      {
        id: "w-quick-jot",
        type: "quick-jot",
        colSpan: 5,
        rowSpan: 2,
        config: { style: "rail", showRhythm: true, showComposer: true, showRecentCount: 3 },
      },
      {
        id: "w-books-reading",
        type: "books-reading",
        colSpan: 7,
        rowSpan: 2,
        config: { mode: "reading", maxItems: 4, showHighlightsLink: true },
      },
      {
        id: "w-gallery-pinboard",
        type: "gallery-pinboard",
        colSpan: 5,
        rowSpan: 2,
        config: { maxItems: 6, columns: 3 },
      },
    ];
  }

  function rebalancePartialRows(widgets) {
    if (!Array.isArray(widgets) || widgets.length === 0) return [];
    const out = widgets.map((w) => cloneValue(w));
    let i = 0;
    while (i < out.length) {
      let rowSum = 0;
      const start = i;
      while (i < out.length && rowSum + (Number(out[i].colSpan) || 12) <= 12) {
        rowSum += Number(out[i].colSpan) || 12;
        i++;
      }
      if (i === start) {
        i++;
        continue;
      }
      if (i - start === 1 && rowSum < 12) {
        out[start].colSpan = 12;
      }
    }
    return out;
  }

  function buildWorkspaceStyleCanvasLayout(styleId, settings = {}, opts = {}) {
    const style = getWorkspaceStyle(styleId);
    const s = safeObj(settings);
    const options = safeObj(opts);
    const gap = style.look?.homeCanvasGap || s.homeCanvasGap || "cozy";
    const rawWidgets = buildRawWidgetsForStyle(style, s);

    const normalized =
      typeof CORE !== "undefined" && CORE && typeof CORE.normalizeCanvasLayout === "function"
        ? CORE.normalizeCanvasLayout(
            { version: 1, columns: 12, gap, widgets: rawWidgets },
            { allowEmpty: true, settings: s }
          )
        : {
            version: 1,
            columns: 12,
            gap,
            widgets: rawWidgets.map((w) => cloneValue(w)),
          };

    if (options.filterBySpaces === true) {
      const filtered =
        typeof CORE !== "undefined" && CORE && typeof CORE.filterCanvasWidgetsForSpaces === "function"
          ? CORE.filterCanvasWidgetsForSpaces(normalized.widgets, s)
          : normalized.widgets;
      const ensured = filtered.length > 0 ? filtered : normalized.widgets.slice(0, 1);
      normalized.widgets = rebalancePartialRows(ensured);
    }

    return normalized;
  }

  function buildWorkspaceStylePreviewSvg(styleId) {
    const style = getWorkspaceStyle(styleId);
    const id = style.id;
    const head =
      '<svg xmlns="http://www.w3.org/2000/svg" class="at-style-wf-svg" viewBox="0 0 120 76" width="120" height="76" aria-hidden="true">';

    if (id === "builder") {
      // Split Hero (2-col with right telemetry/clock accent) + tight compact 7/5 grid
      return [
        head,
        '<rect x="4" y="4" width="112" height="22" rx="4" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.18"/>',
        '<rect x="9" y="9" width="32" height="4" rx="1.5" fill="currentColor" fill-opacity="0.45"/>',
        '<rect x="9" y="16" width="22" height="3" rx="1.5" fill="currentColor" fill-opacity="0.22"/>',
        '<line x1="65" y1="7" x2="65" y2="23" stroke="currentColor" stroke-opacity="0.14"/>',
        '<rect x="70" y="9" width="24" height="5" rx="1.5" fill="var(--at-accent, currentColor)" fill-opacity="0.72"/>',
        '<rect x="70" y="18" width="40" height="3" rx="1.5" fill="var(--at-accent, currentColor)" fill-opacity="0.35"/>',
        '<rect x="4" y="30" width="64" height="19" rx="3" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.16"/>',
        '<rect x="72" y="30" width="44" height="19" rx="3" fill="var(--at-accent, currentColor)" fill-opacity="0.14" stroke="var(--at-accent, currentColor)" stroke-opacity="0.36"/>',
        '<rect x="4" y="53" width="64" height="19" rx="3" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.14"/>',
        '<rect x="72" y="53" width="44" height="19" rx="3" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.14"/>',
        "</svg>",
      ].join("");
    }

    if (id === "writer") {
      // Minimal flat typographic masthead + generous prose/ledger bands
      return [
        head,
        '<rect x="6" y="7" width="24" height="2.5" rx="1.2" fill="currentColor" fill-opacity="0.28"/>',
        '<rect x="6" y="12.5" width="48" height="4.5" rx="1.5" fill="currentColor" fill-opacity="0.52"/>',
        '<line x1="6" y1="22" x2="114" y2="22" stroke="currentColor" stroke-opacity="0.16"/>',
        '<rect x="6" y="27" width="60" height="18" rx="4" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.14"/>',
        '<rect x="71" y="27" width="43" height="18" rx="4" fill="var(--at-accent, currentColor)" fill-opacity="0.14" stroke="var(--at-accent, currentColor)" stroke-opacity="0.34"/>',
        '<rect x="6" y="50" width="108" height="21" rx="4" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.14"/>',
        '<rect x="12" y="55" width="70" height="2.5" rx="1.2" fill="currentColor" fill-opacity="0.3"/>',
        '<rect x="12" y="61" width="54" height="2.5" rx="1.2" fill="currentColor" fill-opacity="0.18"/>',
        '<rect x="12" y="66" width="62" height="2" rx="1" fill="var(--at-accent, currentColor)" fill-opacity="0.45"/>',
        "</svg>",
      ].join("");
    }

    if (id === "scholar") {
      // Minimal header + slim Day Arc + Reading/Resurface + Bookmarks/Recents
      return [
        head,
        '<rect x="6" y="6" width="40" height="4" rx="1.5" fill="currentColor" fill-opacity="0.5"/>',
        '<rect x="6" y="13" width="108" height="2.5" rx="1.2" fill="currentColor" fill-opacity="0.14"/>',
        '<rect x="34" y="13" width="24" height="2.5" rx="1.2" fill="var(--at-accent, currentColor)" fill-opacity="0.72"/>',
        '<line x1="6" y1="20" x2="114" y2="20" stroke="currentColor" stroke-opacity="0.14"/>',
        '<rect x="6" y="25" width="62" height="21" rx="4" fill="var(--at-accent, currentColor)" fill-opacity="0.14" stroke="var(--at-accent, currentColor)" stroke-opacity="0.36"/>',
        '<rect x="72" y="25" width="42" height="21" rx="4" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.15"/>',
        '<rect x="6" y="50" width="62" height="21" rx="4" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.15"/>',
        '<rect x="72" y="50" width="42" height="21" rx="4" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.15"/>',
        "</svg>",
      ].join("");
    }

    if (id === "focus") {
      // Split Hero with glowing Clock/Arc + single Next-Up strip + Tasks + Habit dots
      return [
        head,
        '<rect x="4" y="4" width="112" height="22" rx="6" fill="var(--at-accent, currentColor)" fill-opacity="0.12" stroke="var(--at-accent, currentColor)" stroke-opacity="0.34"/>',
        '<rect x="10" y="9.5" width="34" height="4" rx="2" fill="currentColor" fill-opacity="0.5"/>',
        '<rect x="10" y="17" width="24" height="3" rx="1.5" fill="currentColor" fill-opacity="0.24"/>',
        '<rect x="72" y="9" width="26" height="5" rx="2" fill="var(--at-accent, currentColor)" fill-opacity="0.78"/>',
        '<rect x="72" y="18" width="38" height="2.5" rx="1.2" fill="currentColor" fill-opacity="0.32"/>',
        '<rect x="4" y="30" width="112" height="9" rx="4.5" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.16"/>',
        '<rect x="4" y="43" width="64" height="28" rx="6" fill="currentColor" fill-opacity="0.07" stroke="currentColor" stroke-opacity="0.16"/>',
        '<rect x="72" y="43" width="44" height="28" rx="6" fill="var(--at-accent, currentColor)" fill-opacity="0.13" stroke="var(--at-accent, currentColor)" stroke-opacity="0.34"/>',
        '<circle cx="81" cy="57" r="2.2" fill="var(--at-accent, currentColor)" fill-opacity="0.78"/>',
        '<circle cx="89" cy="57" r="2.2" fill="var(--at-accent, currentColor)" fill-opacity="0.78"/>',
        '<circle cx="97" cy="57" r="2.2" fill="currentColor" fill-opacity="0.24"/>',
        '<circle cx="105" cy="57" r="2.2" fill="var(--at-accent, currentColor)" fill-opacity="0.78"/>',
        "</svg>",
      ].join("");
    }

    if (id === "minimal") {
      // 1-line Focus Command Bar + clean 6/6 dual panes + calm breathing room
      return [
        head,
        '<rect x="4" y="6" width="112" height="11" rx="3.5" fill="currentColor" fill-opacity="0.09" stroke="currentColor" stroke-opacity="0.2"/>',
        '<rect x="10" y="10" width="26" height="3" rx="1.5" fill="currentColor" fill-opacity="0.5"/>',
        '<rect x="46" y="10" width="24" height="3" rx="1.5" fill="var(--at-accent, currentColor)" fill-opacity="0.65"/>',
        '<rect x="92" y="9" width="18" height="5" rx="2.5" fill="var(--at-accent, currentColor)" fill-opacity="0.38"/>',
        '<rect x="4" y="23" width="54" height="36" rx="3.5" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.16"/>',
        '<rect x="62" y="23" width="54" height="36" rx="3.5" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.16"/>',
        '<rect x="10" y="30" width="32" height="2.5" rx="1.2" fill="currentColor" fill-opacity="0.32"/>',
        '<rect x="10" y="37" width="40" height="2.5" rx="1.2" fill="currentColor" fill-opacity="0.18"/>',
        '<rect x="68" y="30" width="30" height="2.5" rx="1.2" fill="var(--at-accent, currentColor)" fill-opacity="0.55"/>',
        '<rect x="68" y="37" width="38" height="2.5" rx="1.2" fill="currentColor" fill-opacity="0.18"/>',
        "</svg>",
      ].join("");
    }

    // Creator: Tall full-bleed Editorial Hero + visual Content filmstrip cards + 7/5 desk
    return [
      head,
      '<rect x="4" y="4" width="112" height="26" rx="5" fill="var(--at-accent, currentColor)" fill-opacity="0.16" stroke="var(--at-accent, currentColor)" stroke-opacity="0.38"/>',
      '<rect x="10" y="10" width="38" height="4.5" rx="2" fill="currentColor" fill-opacity="0.58"/>',
      '<rect x="10" y="18" width="28" height="2.5" rx="1.2" fill="currentColor" fill-opacity="0.28"/>',
      '<rect x="86" y="9" width="24" height="5" rx="2.5" fill="currentColor" fill-opacity="0.22"/>',
      '<rect x="4" y="34" width="35" height="17" rx="4" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.16"/>',
      '<rect x="42.5" y="34" width="35" height="17" rx="4" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.16"/>',
      '<rect x="81" y="34" width="35" height="17" rx="4" fill="currentColor" fill-opacity="0.08" stroke="currentColor" stroke-opacity="0.16"/>',
      '<rect x="4" y="55" width="64" height="17" rx="4" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.14"/>',
      '<rect x="72" y="55" width="44" height="17" rx="4" fill="currentColor" fill-opacity="0.06" stroke="currentColor" stroke-opacity="0.14"/>',
      "</svg>",
    ].join("");
  }

  function captureWorkspaceStyleSnapshot(settings, scope = "full") {
    const s = safeObj(settings);
    const fromId = String(s.workspaceArchetype || "creator").trim().toLowerCase() || "creator";
    const prevStyle = getWorkspaceStyle(fromId);
    const values = {};
    const missingKeys = [];

    for (const key of WORKSPACE_STYLE_MANAGED_KEYS) {
      if (Object.prototype.hasOwnProperty.call(s, key) && s[key] !== undefined) {
        values[key] = cloneValue(s[key]);
      } else {
        missingKeys.push(key);
      }
    }

    return {
      capturedAt: Date.now(),
      fromArchetype: prevStyle.id,
      label: prevStyle.name,
      scope: scope === "layout-only" ? "layout-only" : "full",
      values,
      missingKeys,
    };
  }

  function restoreWorkspaceStyleSnapshot(settings) {
    if (!settings || typeof settings !== "object") {
      return { restored: false, restoredArchetype: "", label: "", restoredKeys: [] };
    }
    const snap = settings.workspaceStyleUndoSnapshot;
    if (!snap || typeof snap !== "object" || !snap.values || typeof snap.values !== "object") {
      return { restored: false, restoredArchetype: "", label: "", restoredKeys: [] };
    }

    const restoredKeys = [];
    for (const key of WORKSPACE_STYLE_MANAGED_KEYS) {
      if (Object.prototype.hasOwnProperty.call(snap.values, key)) {
        const nextVal = cloneValue(snap.values[key]);
        if (!jsonEqual(settings[key], nextVal)) restoredKeys.push(key);
        settings[key] = nextVal;
      } else if (Array.isArray(snap.missingKeys) && snap.missingKeys.includes(key)) {
        if (Object.prototype.hasOwnProperty.call(settings, key)) {
          delete settings[key];
          restoredKeys.push(key);
        }
      }
    }

    settings.workspaceStyleUndoSnapshot = null;
    const restoredArchetype = String(snap.fromArchetype || settings.workspaceArchetype || "creator");
    const label = String(snap.label || getWorkspaceStyle(restoredArchetype).name);
    return {
      restored: true,
      restoredArchetype,
      label,
      restoredKeys,
    };
  }

  function buildTabOrderWithCustomTabs(baseOrder, settings, includeHomelab) {
    const out = [];
    const seen = new Set();
    for (const rawId of Array.isArray(baseOrder) ? baseOrder : []) {
      const id = String(rawId || "").trim();
      if (!id || seen.has(id)) continue;
      if (id === "ecosystem" && !includeHomelab) continue;
      seen.add(id);
      out.push(id);
    }

    // Preserve user custom canvas tabs at the tail (keeping their previous relative order if any)
    const customList = Array.isArray(settings?.customCanvasTabs) ? settings.customCanvasTabs : [];
    const customIds = customList
      .map((ct) => (ct && typeof ct.id === "string" && ct.id.startsWith("canvas-") ? ct.id : ""))
      .filter(Boolean);

    if (customIds.length > 0) {
      const prevOrder = Array.isArray(settings?.tabOrder) ? settings.tabOrder : [];
      const rank = new Map(prevOrder.map((id, i) => [id, i]));
      customIds.sort((a, b) => (rank.has(a) ? rank.get(a) : 9999) - (rank.has(b) ? rank.get(b) : 9999));
      for (const cid of customIds) {
        if (!seen.has(cid)) {
          seen.add(cid);
          out.push(cid);
        }
      }
    }

    return out;
  }

  function applyWorkspaceStyle(settings, styleId, opts = {}) {
    if (!settings || typeof settings !== "object") {
      throw new TypeError("applyWorkspaceStyle requires a settings object");
    }
    const style = getWorkspaceStyle(styleId);
    const options = safeObj(opts);
    const scope = options.scope === "layout-only" ? "layout-only" : "full";
    const recordUndo = options.recordUndo !== false;

    const snapshot = captureWorkspaceStyleSnapshot(settings, scope);
    const changedKeys = [];

    const setManaged = (key, val) => {
      if (!WORKSPACE_STYLE_MANAGED_SET.has(key)) return;
      const cloned = cloneValue(val);
      if (!jsonEqual(settings[key], cloned)) {
        changedKeys.push(key);
      }
      settings[key] = cloned;
    };

    const preserveHomelab = style.id === "builder" && settings.showServerTab === true;

    setManaged("workspaceArchetype", style.id);
    setManaged("homeSectionOrder", null);

    if (scope === "full") {
      for (const flag of WORKSPACE_STYLE_SPACE_KEYS) {
        const flagVal = flag === "showServerTab" && preserveHomelab ? true : Boolean(style.spaces[flag]);
        setManaged(flag, flagVal);
      }
      const nextTabOrder = buildTabOrderWithCustomTabs(style.tabOrder, settings, preserveHomelab);
      setManaged("tabOrder", nextTabOrder);
      const landing =
        typeof CORE !== "undefined" && CORE && typeof CORE.resolveLandingTab === "function"
          ? CORE.resolveLandingTab(settings, style.defaultTab)
          : style.defaultTab;
      setManaged("defaultTab", landing);
    }

    // Hero & Home surface toggles
    setManaged("heroLayout", VALID_HERO_LAYOUTS.has(style.heroLayout) ? style.heroLayout : "editorial");
    setManaged("heroShowPhoto", Boolean(style.heroShowPhoto));
    setManaged("heroShowClock", Boolean(style.heroShowClock));
    setManaged("heroShowWeather", Boolean(style.heroShowWeather));
    setManaged("showDayArc", Boolean(style.showDayArc));
    setManaged("showSmartBrief", Boolean(style.showSmartBrief));
    setManaged("showStudioDesk", Boolean(style.showStudioDesk));
    setManaged("showRhythmAndScratchpad", Boolean(style.showRhythmAndScratchpad));
    setManaged("showBookshelfFooter", Boolean(style.showBookshelfFooter));
    setManaged("showHabits", Boolean(style.showHabits));

    // Cross-space views
    for (const [k, v] of Object.entries(style.views || {})) {
      setManaged(k, v);
    }

    // Look tokens (never touches accentPreset / customAccentHex)
    for (const [k, v] of Object.entries(style.look || {})) {
      setManaged(k, v);
    }

    // Bespoke 12-col Home Bento Canvas
    const canvasLayout = buildWorkspaceStyleCanvasLayout(style.id, settings, {
      filterBySpaces: scope === "layout-only",
    });
    setManaged("homeCanvasLayout", canvasLayout);

    if (recordUndo) {
      settings.workspaceStyleUndoSnapshot = snapshot;
    }

    return {
      style: cloneValue(style),
      scope,
      changedKeys,
      snapshot: recordUndo ? snapshot : null,
    };
  }

  function applyCraftPack(settings, packId, stageId = "", opts = {}) {
    if (!settings || typeof settings !== "object") {
      throw new TypeError("applyCraftPack requires a settings object");
    }
    const options = safeObj(opts);
    const scope = options.scope === "layout-only" ? "layout-only" : "full";
    const recordUndo = options.recordUndo !== false;
    const resolved =
      typeof CORE !== "undefined" && CORE && typeof CORE.resolveCraftPackOverrides === "function"
        ? CORE.resolveCraftPackOverrides(packId, stageId)
        : null;
    if (!resolved || !resolved.pack) {
      return { applied: false, pack: null, stage: null, style: null, scope, changedKeys: [], snapshot: null };
    }

    const { pack, stage, overrides } = resolved;
    const prevPackId = String(settings.activeCraftPack || "").trim().toLowerCase();
    const samePackStageSwitch = Boolean(
      prevPackId &&
        prevPackId === pack.id &&
        settings.workspaceStyleUndoSnapshot &&
        typeof settings.workspaceStyleUndoSnapshot === "object"
    );
    const prevPack =
      typeof CORE !== "undefined" && CORE && typeof CORE.getCraftPack === "function" && settings.activeCraftPack
        ? CORE.getCraftPack(settings.activeCraftPack)
        : null;
    const snapshot = samePackStageSwitch
      ? settings.workspaceStyleUndoSnapshot
      : captureWorkspaceStyleSnapshot(settings, scope);
    if (!samePackStageSwitch && prevPack && prevPack.shortName) {
      snapshot.label = prevPack.shortName;
    }

    const styleRes = applyWorkspaceStyle(settings, pack.baseStyle || "creator", { scope, recordUndo: false });
    const changedSet = new Set(styleRes.changedKeys || []);

    const setCraftKey = (key, val) => {
      if (!WORKSPACE_STYLE_MANAGED_SET.has(key) || val === undefined) return;
      const cloned = cloneValue(val);
      if (!jsonEqual(settings[key], cloned)) changedSet.add(key);
      settings[key] = cloned;
    };

    setCraftKey("activeCraftPack", pack.id);
    setCraftKey("activeLifeStage", stage ? stage.id : "");
    if (Number.isFinite(Number(overrides.focusMinutes))) setCraftKey("focusMinutes", Number(overrides.focusMinutes));
    if (overrides.defaultCalendarMode) setCraftKey("defaultCalendarMode", overrides.defaultCalendarMode);
    if (overrides.opticalCoverStyle) setCraftKey("opticalCoverStyle", overrides.opticalCoverStyle);
    if (overrides.opticalAspectPreset) setCraftKey("opticalAspectPreset", overrides.opticalAspectPreset);
    if (overrides.galleryLayout) setCraftKey("galleryLayout", overrides.galleryLayout);
    if (overrides.booksShelfStyle) setCraftKey("booksShelfStyle", overrides.booksShelfStyle);
    if (typeof overrides.showHabits === "boolean") setCraftKey("showHabits", overrides.showHabits);

    if (recordUndo) {
      settings.workspaceStyleUndoSnapshot = snapshot;
    }

    return {
      applied: true,
      pack: cloneValue(pack),
      stage: cloneValue(stage),
      style: styleRes.style,
      scope,
      changedKeys: Array.from(changedSet),
      snapshot: recordUndo ? snapshot : null,
    };
  }

  // ==========================================================================
  // PURE AMBIENT CLOCK & CACHED WEATHER TELEMETRY HELPERS
  // ==========================================================================

  function resolveClockFormat(settings, widgetCfg) {
    const cfg = safeObj(widgetCfg);
    const s = safeObj(settings);
    const raw =
      cfg.format && cfg.format !== "auto"
        ? cfg.format
        : s.clockFormat && s.clockFormat !== "auto"
        ? s.clockFormat
        : s.timeFormat || "12h";
    return String(raw || "12h").trim().toLowerCase() === "24h" ? "24h" : "12h";
  }

  function formatSingleClockParts(date, use24h, showSeconds, timeZone) {
    const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
    const tz = String(timeZone || "").trim();
    try {
      const opts = {
        hour: use24h ? "2-digit" : "numeric",
        minute: "2-digit",
        ...(showSeconds ? { second: "2-digit" } : {}),
        hour12: !use24h,
        ...(tz ? { timeZone: tz } : {}),
      };
      const parts = new Intl.DateTimeFormat("en-US", opts).formatToParts(d);
      let hour = "";
      let minute = "";
      let second = "";
      let period = "";
      for (const p of parts) {
        if (p.type === "hour") hour = p.value;
        else if (p.type === "minute") minute = p.value;
        else if (p.type === "second") second = p.value;
        else if (p.type === "dayPeriod") period = String(p.value || "").toUpperCase();
      }
      // Normalize Intl 24h midnight "24:xx" -> "00:xx"
      if (use24h && hour === "24") hour = "00";
      const valid = Boolean(hour && minute);
      const hm = valid ? `${hour}:${minute}` : "";
      const secPart = showSeconds && second ? `:${second}` : "";
      const compact = valid ? (period ? `${hm}${secPart} ${period}` : `${hm}${secPart}`) : "";
      return { hm, second: showSeconds ? second : "", period: use24h ? "" : period, compact, full: compact, use24h, valid };
    } catch (_) {
      if (tz) {
        return { hm: "", second: "", period: "", compact: "", full: "", use24h, valid: false };
      }
      const h24 = d.getHours();
      const m = String(d.getMinutes()).padStart(2, "0");
      const sec = String(d.getSeconds()).padStart(2, "0");
      const h = use24h ? String(h24).padStart(2, "0") : String(h24 % 12 || 12);
      const period = use24h ? "" : h24 >= 12 ? "PM" : "AM";
      const hm = `${h}:${m}`;
      const secPart = showSeconds ? `:${sec}` : "";
      const compact = period ? `${hm}${secPart} ${period}` : `${hm}${secPart}`;
      return { hm, second: showSeconds ? sec : "", period, compact, full: compact, use24h, valid: true };
    }
  }

  /**
   * Polymorphic signature:
   * - formatAmbientClockParts(date, settings, opts?)
   * - formatAmbientClockParts(date, use24hBool, showSecondsBool?, timeZoneStr?)
   */
  function formatAmbientClockParts(date, settingsOrUse24h, showSecondsOrOpts, timeZoneArg) {
    let use24h = false;
    let showSeconds = false;
    let timeZone = "";
    let secondZone = "";
    let secondLabel = "";

    if (typeof settingsOrUse24h === "boolean") {
      use24h = settingsOrUse24h;
      showSeconds = Boolean(showSecondsOrOpts);
      timeZone = String(timeZoneArg || "").trim();
    } else {
      const s = safeObj(settingsOrUse24h);
      const opts = safeObj(showSecondsOrOpts);
      use24h = resolveClockFormat(s, opts) === "24h";
      showSeconds = Boolean(opts.showSeconds);
      timeZone = String(opts.timeZone || "").trim();
      secondZone = String(opts.secondZone ?? s.clockSecondZone ?? "").trim();
      secondLabel = String(opts.secondLabel ?? s.clockSecondLabel ?? "").trim();
    }

    const base = formatSingleClockParts(date, use24h, showSeconds, timeZone);

    if (secondZone && !timeZone) {
      const alt = formatSingleClockParts(date, use24h, false, secondZone);
      if (alt.valid) {
        base.secondZone = {
          zone: secondZone,
          label: secondLabel || secondZone.split("/").pop().replace(/_/g, " "),
          compact: alt.compact,
          hm: alt.hm,
          period: alt.period,
        };
      }
    }

    return base;
  }

  function resolveWeatherUnit(settingsOrRawUnit, locale) {
    const raw =
      settingsOrRawUnit && typeof settingsOrRawUnit === "object"
        ? settingsOrRawUnit.weatherUnits
        : settingsOrRawUnit;
    const u = String(raw || "auto").trim().toUpperCase();
    if (u === "C" || u === "F") return u;
    let loc = String(locale || "").trim();
    if (!loc) {
      try {
        loc = String((typeof navigator !== "undefined" && navigator?.language) || "").trim();
      } catch (_) {}
    }
    const upper = loc.toUpperCase();
    if (upper === "EN-US" || upper.endsWith("-US") || upper.endsWith("-LR") || upper.endsWith("-MM")) {
      return "F";
    }
    return "C";
  }

  function formatWeatherTemp(tempC, unit = "C") {
    if (tempC === null || tempC === undefined || tempC === "" || typeof tempC === "boolean") return "—";
    const num = Number(tempC);
    if (!Number.isFinite(num)) return "—";
    const resolved = String(unit || "C").trim().toUpperCase() === "F" ? "F" : "C";
    const val = resolved === "F" ? (num * 9) / 5 + 32 : num;
    return `${Math.round(val)}°`;
  }

  function describeWeatherCode(code, isDay = 1) {
    const c = Number(code);
    const day = Number(isDay) !== 0;
    if (c === 0) return { label: day ? "Clear" : "Clear night", kind: day ? "sun" : "moon" };
    if (c === 1) return { label: "Mostly clear", kind: day ? "partly" : "moon" };
    if (c === 2) return { label: "Partly cloudy", kind: "partly" };
    if (c === 3) return { label: "Overcast", kind: "cloud" };
    if (c === 45 || c === 48) return { label: "Fog", kind: "fog" };
    if (c >= 51 && c <= 57) return { label: "Drizzle", kind: "rain" };
    if ((c >= 61 && c <= 67) || (c >= 80 && c <= 82)) return { label: "Rain", kind: "rain" };
    if ((c >= 71 && c <= 77) || c === 85 || c === 86) return { label: "Snow", kind: "snow" };
    if (c >= 95) return { label: "Storm", kind: "storm" };
    return { label: "Fair", kind: "partly" };
  }

  function readFreshWeatherSnapshot(settings, maxAgeMs = DEFAULT_WEATHER_MAX_AGE_MS, nowMs = Date.now()) {
    const s = safeObj(settings);
    const location = String(s.weatherLocation || "").trim();
    const unit = resolveWeatherUnit(s);
    const ttl = Number.isFinite(Number(maxAgeMs)) && Number(maxAgeMs) > 0 ? Number(maxAgeMs) : DEFAULT_WEATHER_MAX_AGE_MS;
    const now = Number.isFinite(Number(nowMs)) ? Number(nowMs) : Date.now();

    if (!location) {
      return {
        status: "unset",
        hasData: false,
        isFresh: false,
        needsRefresh: false,
        location: "",
        city: "",
        unit,
        tempC: null,
        tempLabel: "",
        highLabel: "",
        lowLabel: "",
        condition: "",
        kind: "",
        code: null,
        isDay: 1,
        fetchedAt: 0,
        ageMs: Infinity,
      };
    }

    const cache = s.weatherCache && typeof s.weatherCache === "object" ? s.weatherCache : null;
    const cacheQuery = String(cache?.query || "").trim().toLowerCase();
    const cacheMatches = Boolean(
      cache &&
        cacheQuery === location.toLowerCase() &&
        cache.tempC !== null &&
        cache.tempC !== undefined &&
        Number.isFinite(Number(cache.tempC))
    );

    if (!cacheMatches) {
      return {
        status: "empty",
        hasData: false,
        isFresh: false,
        needsRefresh: true,
        location,
        city: location,
        unit,
        tempC: null,
        tempLabel: "",
        highLabel: "",
        lowLabel: "",
        condition: "",
        kind: "",
        code: null,
        isDay: 1,
        fetchedAt: 0,
        ageMs: Infinity,
      };
    }

    const fetchedAt = Number.isFinite(Number(cache.fetchedAt)) ? Number(cache.fetchedAt) : 0;
    const ageMs = fetchedAt > 0 ? Math.max(0, now - fetchedAt) : Infinity;
    const isFresh = ageMs < ttl;
    const isDay = cache.isDay === undefined || cache.isDay === null ? 1 : Number(cache.isDay);
    const code = Number.isFinite(Number(cache.code)) ? Number(cache.code) : 0;
    const desc = describeWeatherCode(code, isDay);

    return {
      status: isFresh ? "ready" : "stale",
      hasData: true,
      isFresh,
      needsRefresh: !isFresh,
      location,
      city: String(cache.resolvedName || location).trim() || location,
      unit,
      tempC: Number(cache.tempC),
      tempLabel: formatWeatherTemp(cache.tempC, unit),
      highLabel:
        cache.highC !== null && cache.highC !== undefined && Number.isFinite(Number(cache.highC))
          ? formatWeatherTemp(cache.highC, unit)
          : "",
      lowLabel:
        cache.lowC !== null && cache.lowC !== undefined && Number.isFinite(Number(cache.lowC))
          ? formatWeatherTemp(cache.lowC, unit)
          : "",
      condition: desc.label,
      kind: desc.kind,
      code,
      isDay,
      fetchedAt,
      ageMs,
    };
  }

  Object.assign(CORE, {
    HERO_LAYOUTS,
    WORKSPACE_STYLES,
    WORKSPACE_STYLES_BY_ID,
    WORKSPACE_STYLE_MANAGED_KEYS,
    getWorkspaceStyle,
    getWorkspaceStyleDef: getWorkspaceStyle,
    buildWorkspaceStyleCanvasLayout,
    buildWorkspaceStylePreviewSvg,
    captureWorkspaceStyleSnapshot,
    restoreWorkspaceStyleSnapshot,
    applyWorkspaceStyle,
    applyCraftPack,
    resolveClockFormat,
    formatAmbientClockParts,
    resolveWeatherUnit,
    formatWeatherTemp,
    describeWeatherCode,
    readFreshWeatherSnapshot,
  });
})();
