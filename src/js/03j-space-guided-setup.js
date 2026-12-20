/* ==========================================================================
   THE ATELIER — Per-Space First-Visit Smart Guided Setup & Upgraded Studio Tour
   (03j-space-guided-setup.js)
   - Pure CORE.SPACE_GUIDED_SETUPS registry & deterministic visibility helpers
   - renderSpaceGuidedSetupBanner(container, spaceId, plugin, view)
   - Upgraded multi-step interactive AtelierStudioTour covering enabled Spaces
   - Zero innerHTML · Pure DOM · Zero "spark"/"sparkles"/"wand" icons
   ========================================================================== */

(function extendCoreWithSpaceGuidedSetup() {
  const SPACE_ID_ALIASES = Object.freeze({
    overview: "overview",
    home: "overview",
    calendar: "calendar",
    agenda: "calendar",
    tasks: "calendar",
    habits: "habits",
    studio: "content",
    content: "content",
    library: "books",
    books: "books",
    gallery: "gallery",
    bookmarks: "bookmarks",
    memos: "memos",
    jots: "memos",
    ecosystem: "homelab",
    homelab: "homelab",
    email: "email",
    inbox: "email",
    profile: "profile",
  });

  function resolveCanonicalSpaceId(tabId, calMode = "") {
    const raw = String(tabId || "").trim().toLowerCase();
    if (!raw) return "overview";
    if (raw.startsWith("canvas-")) return "overview";
    if (raw === "calendar" && String(calMode || "").trim().toLowerCase() === "habits") {
      return "habits";
    }
    return SPACE_ID_ALIASES[raw] || raw;
  }

  const SPACE_GUIDED_SETUPS = Object.freeze({
    overview: Object.freeze({
      id: "overview",
      kicker: "HOME STUDIO",
      title: "Welcome to your Home Studio",
      desc: "Choose a workspace feel and ambient aurora — tune adaptive covers, widgets, and look anytime in Settings.",
      icon: "home",
      primaryLabel: "Apply",
      skipLabel: "Skip",
      controls: Object.freeze([
        Object.freeze({
          key: "workspaceArchetype",
          label: "Style",
          options: Object.freeze([
            Object.freeze({ value: "creator", label: "Creator" }),
            Object.freeze({ value: "builder", label: "Builder" }),
            Object.freeze({ value: "writer", label: "Writer" }),
            Object.freeze({ value: "scholar", label: "Scholar" }),
            Object.freeze({ value: "focus", label: "Focus" }),
            Object.freeze({ value: "minimal", label: "Minimal" }),
          ]),
        }),
        Object.freeze({
          key: "ambientAurora",
          label: "Aurora",
          options: Object.freeze([
            Object.freeze({ value: "subtle", label: "Subtle" }),
            Object.freeze({ value: "atmospheric", label: "Atmospheric" }),
            Object.freeze({ value: "off", label: "Off" }),
          ]),
        }),
        Object.freeze({
          key: "ambientAuroraPalette",
          label: "Palette",
          options: Object.freeze([
            Object.freeze({ value: "accent", label: "Accent" }),
            Object.freeze({ value: "aurora", label: "Northern Lights" }),
          ]),
        }),
      ]),
    }),
    calendar: Object.freeze({
      id: "calendar",
      kicker: "AGENDA & TASKS",
      title: "Set up your Agenda & Tasks flow",
      desc: "Pick how your task list opens and whether unfinished tasks roll forward gently.",
      icon: "calendar",
      primaryLabel: "Apply",
      skipLabel: "Skip",
      controls: Object.freeze([
        Object.freeze({
          key: "tasksViewMode",
          label: "Layout",
          options: Object.freeze([
            Object.freeze({ value: "list", label: "List" }),
            Object.freeze({ value: "board", label: "Board" }),
          ]),
        }),
        Object.freeze({
          key: "enableSmartRollover",
          label: "Smart Rollover",
          kind: "boolean",
          options: Object.freeze([
            Object.freeze({ value: true, label: "On" }),
            Object.freeze({ value: false, label: "Off" }),
          ]),
        }),
      ]),
    }),
    habits: Object.freeze({
      id: "habits",
      kicker: "HABITS",
      title: "Choose your Habits view",
      desc: "Switch between a calm calendar matrix, daily progress rings, or a quick checklist.",
      icon: "flame",
      primaryLabel: "Apply",
      skipLabel: "Skip",
      controls: Object.freeze([
        Object.freeze({
          key: "habitsStyle",
          label: "View style",
          options: Object.freeze([
            Object.freeze({ value: "matrix", label: "Grid" }),
            Object.freeze({ value: "rings", label: "Rings" }),
            Object.freeze({ value: "checklist", label: "List" }),
          ]),
        }),
      ]),
    }),
    books: Object.freeze({
      id: "books",
      kicker: "READING ROOM",
      title: "Personalize your Books shelf",
      desc: "Set a yearly reading goal and cover feel — highlights and quotes sync straight into your vault.",
      icon: "book",
      primaryLabel: "Apply",
      skipLabel: "Skip",
      controls: Object.freeze([
        Object.freeze({
          key: "readingGoalYearly",
          label: "Yearly goal",
          kind: "number",
          options: Object.freeze([
            Object.freeze({ value: 12, label: "12 books" }),
            Object.freeze({ value: 24, label: "24 books" }),
            Object.freeze({ value: 52, label: "52 books" }),
          ]),
        }),
        Object.freeze({
          key: "opticalCoverStyle",
          label: "Cover feel",
          options: Object.freeze([
            Object.freeze({ value: "editorial", label: "Editorial" }),
            Object.freeze({ value: "halation", label: "Film Glow" }),
          ]),
        }),
      ]),
    }),
    content: Object.freeze({
      id: "content",
      kicker: "CONTENT STUDIO",
      title: "Your scripts & storyboards workspace",
      desc: "Pick your default view — open any script and tap ▶ for the full-window Teleprompter stage with voice pacing.",
      icon: "script",
      primaryLabel: "Apply",
      skipLabel: "Skip",
      tipText: "Full-window Teleprompter built into every script",
      tipIcon: "play",
      controls: Object.freeze([
        Object.freeze({
          key: "contentViewMode",
          label: "Workspace",
          options: Object.freeze([
            Object.freeze({ value: "cards", label: "Cards" }),
            Object.freeze({ value: "list", label: "List" }),
          ]),
        }),
      ]),
    }),
    gallery: Object.freeze({
      id: "gallery",
      kicker: "GALLERY",
      title: "Curate your visual boards",
      desc: "Choose how stills, motion clips, and inspiration frames arrange by default.",
      icon: "image",
      primaryLabel: "Apply",
      skipLabel: "Skip",
      controls: Object.freeze([
        Object.freeze({
          key: "galleryLayout",
          label: "Layout",
          options: Object.freeze([
            Object.freeze({ value: "masonry", label: "Masonry" }),
            Object.freeze({ value: "grid", label: "Grid" }),
            Object.freeze({ value: "cards", label: "Cards" }),
            Object.freeze({ value: "cinema", label: "Cinema" }),
          ]),
        }),
      ]),
    }),
    bookmarks: Object.freeze({
      id: "bookmarks",
      kicker: "BOOKMARKS",
      title: "Save links straight from your browser",
      desc: "Drag the 1-click Bookmarklet to your bookmarks bar, load the extension, or import Browser HTML into plain Markdown.",
      icon: "bookmark",
      motionKind: "drag-bar",
      primaryLabel: "Open Save from Browser",
      primaryAction: "open-browser-clipper",
      secondaryLabel: "Export & Import",
      secondaryAction: "open-bookmarks-export",
      skipLabel: "Skip",
      controls: Object.freeze([]),
    }),
    memos: Object.freeze({
      id: "memos",
      kicker: "JOTS",
      title: "Pick a reading feel for quick Jots",
      desc: "Capture fleeting thoughts in plain Markdown with smooth card, stream, or journal layouts.",
      icon: "memo",
      primaryLabel: "Apply",
      skipLabel: "Skip",
      controls: Object.freeze([
        Object.freeze({
          key: "memosLayout",
          label: "Layout",
          options: Object.freeze([
            Object.freeze({ value: "stream", label: "Stream" }),
            Object.freeze({ value: "cards", label: "Cards" }),
            Object.freeze({ value: "journal", label: "Journal" }),
          ]),
        }),
      ]),
    }),
    homelab: Object.freeze({
      id: "homelab",
      kicker: "HOMELAB",
      title: "Connect your first local service",
      desc: "Monitor Syncthing, Pi-hole, Docker, Home Assistant, or Tailscale privately inside Obsidian.",
      icon: "server",
      primaryLabel: "Connect first service",
      primaryAction: "open-homelab-connector",
      skipLabel: "Skip",
      controls: Object.freeze([]),
    }),
    email: Object.freeze({
      id: "email",
      kicker: "INBOX TRIAGE",
      title: "Calm, local-first email triage",
      desc: "Promote important emails into vault tasks or notes without breaking focus.",
      icon: "mail",
      primaryLabel: "Configure Inbox",
      primaryAction: "open-email-settings",
      skipLabel: "Got it",
      controls: Object.freeze([]),
    }),
    profile: Object.freeze({
      id: "profile",
      kicker: "STUDIO PROFILE",
      title: "Your momentum & Year-in-Review",
      desc: "Track reading, focus hours, and creative output locally — or preview your interactive Wrapped story.",
      icon: "award",
      primaryLabel: "Preview 2026 Wrapped",
      primaryAction: "open-wrapped",
      skipLabel: "Skip",
      controls: Object.freeze([]),
    }),
  });

  function getSpaceGuidedSetup(spaceId, calMode = "") {
    const key = resolveCanonicalSpaceId(spaceId, calMode);
    return SPACE_GUIDED_SETUPS[key] || null;
  }

  // A setup card must describe the person's real state: never "connect your first service"
  // when services are already connected.
  // ctx.server: { host, containers } when the synced server bundle is reporting vitals.
  function contextualizeSpaceGuidedSetup(spec, settings, ctx = {}) {
    if (!spec) return null;
    const s = settings && typeof settings === "object" ? settings : {};
    if (spec.id === "homelab") {
      const live = (Array.isArray(s.homelabConnectors) ? s.homelabConnectors : []).filter((c) => c && c.enabled !== false);
      const server = ctx && ctx.server && (ctx.server.host || ctx.server.containers) ? ctx.server : null;
      if (live.length === 0 && server) {
        const host = server.host ? String(server.host) : "Your server";
        const n = Number(server.containers) || 0;
        return Object.assign({}, spec, {
          title: `${host} is reporting in`,
          desc: `${n ? `${n} containers live — ` : ""}vitals and sync health update on their own. Add Pi-hole, Home Assistant and more for cards of their own.`,
          primaryLabel: "Add a service",
          skipLabel: "Got it",
        });
      }
      if (live.length > 0) {
        const pinned = live.filter((c) => c.pinnedToHome).length;
        return Object.assign({}, spec, {
          title: `${live.length} service${live.length === 1 ? "" : "s"} connected`,
          desc: pinned
            ? `Vitals refresh quietly in the background; ${pinned} ${pinned === 1 ? "is" : "are"} pinned to Home. Add another, or take the tour to see what each card can do.`
            : "Vitals refresh quietly in the background. Pin your favourites to Home, add another service, or take the tour.",
          primaryLabel: "Add a service",
          skipLabel: "Got it",
        });
      }
    }
    return spec;
  }

  function shouldShowSpaceGuidedSetup(settings, spaceId, calMode = "") {
    const s = settings && typeof settings === "object" ? settings : {};
    if (s.progressiveDiscovery === false) return false;
    const key = resolveCanonicalSpaceId(spaceId, calMode);
    if (!SPACE_GUIDED_SETUPS[key]) return false;
    // Auto-hide Homelab quick setup whenever at least one Homelab service is already configured
    if (key === "homelab") {
      const hasConnector = Array.isArray(s.homelabConnectors) && s.homelabConnectors.length > 0;
      const hasLegacyUrl = Boolean(
        String(s.piholeUrl || "").trim() ||
          String(s.syncthingUrl || "").trim() ||
          String(s.homeAssistantUrl || "").trim() ||
          String(s.audiobookshelfUrl || "").trim() ||
          String(s.storeUrl || "").trim() ||
          String(s.homelabSshTarget || "").trim()
      );
      if (hasConnector || hasLegacyUrl) return false;
    }
    const seen = s.seenSpaceIntros && typeof s.seenSpaceIntros === "object" ? s.seenSpaceIntros : {};
    if (seen[key] === false) return true;
    if (seen.__all === true) return false;
    if (seen[key] === true) return false;
    // Also honor legacy raw tab keys if set directly by a caller/test
    const rawKey = String(spaceId || "").trim().toLowerCase();
    if (rawKey && seen[rawKey] === true) return false;
    return true;
  }

  function markSpaceGuidedSetupSeen(settings, spaceId, calMode = "") {
    if (!settings || typeof settings !== "object") return false;
    const key = resolveCanonicalSpaceId(spaceId, calMode);
    const prev =
      settings.seenSpaceIntros && typeof settings.seenSpaceIntros === "object" && !Array.isArray(settings.seenSpaceIntros)
        ? settings.seenSpaceIntros
        : {};
    settings.seenSpaceIntros = Object.assign({}, prev, { [key]: true });
    return true;
  }

  function resetSpaceGuidedSetups(settings) {
    if (!settings || typeof settings !== "object") return false;
    settings.seenSpaceIntros = {};
    return true;
  }

  function resetSpaceGuidedSetupFor(settings, spaceId, calMode = "") {
    if (!settings || typeof settings !== "object") return false;
    const key = resolveCanonicalSpaceId(spaceId, calMode);
    const rawKey = String(spaceId || "").trim().toLowerCase();
    const prev =
      settings.seenSpaceIntros && typeof settings.seenSpaceIntros === "object" && !Array.isArray(settings.seenSpaceIntros)
        ? Object.assign({}, settings.seenSpaceIntros)
        : {};
    if (prev.__all === true) {
      prev[key] = false;
    } else {
      delete prev[key];
      if (rawKey) delete prev[rawKey];
    }
    settings.seenSpaceIntros = prev;
    return true;
  }

  let _mobileSetupDepth = 0;

  function _resolveSetupEnv(ctx) {
    const app = ctx?.app || ctx?.plugin?.app || ctx?.view?.app || (typeof window !== "undefined" ? window.app : null);
    const doc = ctx?.contentEl?.ownerDocument || ctx?.containerEl?.ownerDocument || (typeof document !== "undefined" ? document : null);
    const win = doc?.defaultView || (typeof window !== "undefined" ? window : null);
    const mobile = Boolean(
      app?.isMobile ||
        doc?.body?.classList?.contains("is-mobile") ||
        doc?.body?.classList?.contains("is-phone") ||
        (win && Number(win.innerWidth) > 0 && Number(win.innerWidth) <= 768)
    );
    return { app, doc, mobile };
  }

  function collapseMobileSidebarsForSetup(ctx = null, opts = {}) {
    const { app, doc, mobile } = _resolveSetupEnv(ctx);
    if (!opts.force && !mobile) return false;
    const ws = app?.workspace;
    try { if (ws?.leftSplit && !ws.leftSplit.collapsed) ws.leftSplit.collapse?.(); } catch (_) {}
    try { if (ws?.rightSplit && !ws.rightSplit.collapsed) ws.rightSplit.collapse?.(); } catch (_) {}
    try {
      doc?.querySelectorAll(".at-reader-drawer.open, .at-reader-overlay-backdrop.open").forEach((el) => el.classList.remove("open"));
      doc?.querySelectorAll(".at-dg-pop.is-open, .at-display-wrap.is-open").forEach((el) => el.classList.remove("is-open"));
      doc?.querySelectorAll(".at-bm-quick-col-pop").forEach((el) => el.remove());
    } catch (_) {}
    return true;
  }

  function setMobileSetupOpenState(isOpen, ctx = null) {
    const { doc, mobile } = _resolveSetupEnv(ctx);
    if (!doc?.body) return false;
    if (isOpen) {
      if (!mobile) return false;
      _mobileSetupDepth += 1;
      doc.body.classList.add("at-mobile-setup-open");
      return true;
    }
    _mobileSetupDepth = Math.max(0, _mobileSetupDepth - 1);
    if (_mobileSetupDepth === 0) doc.body.classList.remove("at-mobile-setup-open");
    return false;
  }

  function countSeenSpaceGuides(settings) {
    const seen = settings?.seenSpaceIntros && typeof settings.seenSpaceIntros === "object" ? settings.seenSpaceIntros : {};
    let count = 0;
    for (const key of Object.keys(SPACE_GUIDED_SETUPS)) {
      if (seen[key] === true) count++;
    }
    return { seen: count, total: Object.keys(SPACE_GUIDED_SETUPS).length };
  }

  function buildStudioTourSteps(settings, opts = {}) {
    const s = settings && typeof settings === "object" ? settings : {};
    const modPlus = typeof opts.modPlus === "string" ? opts.modPlus : "⌘";
    const enabledSet = new Set(
      Array.isArray(opts.enabledTabIds) && opts.enabledTabIds.length > 0
        ? opts.enabledTabIds
        : typeof CORE !== "undefined" && typeof CORE.getEnabledStudioTabs === "function"
        ? CORE.getEnabledStudioTabs(s).map((pair) => pair[0])
        : ["overview", "calendar", "studio", "library", "memos"]
    );
    const hasTimerPill = Boolean(opts.hasTimerPill);
    const hasProfile = s.showProfileButton !== false;

    const steps = [
      {
        id: "spotlight",
        selector: ".at-search-wrap",
        icon: "search",
        kicker: "COMMAND SPOTLIGHT",
        title: `Jump anywhere with ${modPlus}K`,
        desc: "Search tasks, notes, scripts, books, or run instant commands from one keyboard-first bar.",
      },
    ];

    if (hasTimerPill) {
      steps.push({
        id: "timer",
        selector: ".at-timer-pill",
        icon: "timer",
        kicker: "FOCUS TIMER STUDIO",
        title: "Deep work timer & soundscapes",
        desc: "Click the timer pill to launch Focus Timer Studio with task binding, break modes, and offline ambient audio.",
      });
    }

    if (enabledSet.has("overview")) {
      steps.push({
        id: "overview",
        tabId: "overview",
        selector: '.at-tab-btn[data-tour-tab="overview"]',
        fallbackSelector: ".at-customize-btn",
        icon: "home",
        kicker: "HOME STUDIO",
        title: "Bento Home & Adaptive Cover",
        desc: "Arrange resizable widgets with Customize, and let your Hero cover shift by visit, schedule, time of day, or weather.",
      });
    }

    if (enabledSet.has("calendar")) {
      steps.push({
        id: "calendar",
        tabId: "calendar",
        selector: '.at-tab-btn[data-tour-tab="calendar"]',
        icon: "calendar",
        kicker: "AGENDA, TASKS & HABITS",
        title: "Tasks, visual timeline & workday hours",
        desc: "Switch List or Board view, manage Sections inside Display, tailor your workday hours, and track daily habits in one place.",
      });
    }

    if (enabledSet.has("studio")) {
      steps.push({
        id: "studio",
        tabId: "studio",
        selector: '.at-tab-btn[data-tour-tab="studio"]',
        icon: "script",
        kicker: "CONTENT STUDIO",
        title: "Scripts, storyboards & Teleprompter",
        desc: "Track pieces from idea to publish, link visual boards, and read hands-free in the full-window Teleprompter stage.",
      });
    }

    if (enabledSet.has("library")) {
      steps.push({
        id: "library",
        tabId: "library",
        selector: '.at-tab-btn[data-tour-tab="library"]',
        icon: "book",
        kicker: "BOOKS & HIGHLIGHTS",
        title: "Calm library, reader & quotes",
        desc: "Read EPUBs in single or 2-column spreads, review highlights from Filter & Export, or jot any passage by hand with + Quote.",
      });
    }

    if (enabledSet.has("memos")) {
      steps.push({
        id: "memos",
        tabId: "memos",
        selector: '.at-tab-btn[data-tour-tab="memos"]',
        icon: "memo",
        kicker: "JOTS",
        title: "Instant Markdown thoughts",
        desc: "Drop quick ideas, links, or checklists in Cards, Stream, or Journal view — always stored as clean local Markdown.",
      });
    }

    if (enabledSet.has("gallery")) {
      steps.push({
        id: "gallery",
        tabId: "gallery",
        selector: '.at-tab-btn[data-tour-tab="gallery"]',
        icon: "image",
        kicker: "GALLERY",
        title: "Visual reference boards",
        desc: "Browse images, stills, and audio references in Masonry, Grid, Cards, or Cinema view right from your vault.",
      });
    }

    if (enabledSet.has("bookmarks")) {
      steps.push({
        id: "bookmarks",
        tabId: "bookmarks",
        selector: '.at-tab-btn[data-tour-tab="bookmarks"]',
        icon: "bookmark",
        kicker: "BOOKMARKS",
        title: "Local web library & browser clipper",
        desc: "Collect links in Masonry, Compact, or List view, tune fields in Display, and clip any page from your browser.",
      });
    }

    if (enabledSet.has("ecosystem")) {
      steps.push({
        id: "ecosystem",
        tabId: "ecosystem",
        selector: '.at-tab-btn[data-tour-tab="ecosystem"]',
        icon: "server",
        kicker: "HOMELAB",
        title: "Private local services dashboard",
        desc: "Check Sync, Pi-hole, Docker, Home Assistant, or Tailscale status quietly without leaving Obsidian.",
      });
    }

    if (enabledSet.has("email")) {
      steps.push({
        id: "email",
        tabId: "email",
        selector: '.at-tab-btn[data-tour-tab="email"]',
        icon: "mail",
        kicker: "INBOX TRIAGE",
        title: "Focused email triage",
        desc: "Review incoming items calmly and turn actionable messages into vault tasks or notes.",
      });
    }

    if (hasProfile) {
      steps.push({
        id: "profile",
        selector: '.at-profile-btn[data-action="open-profile"]',
        icon: "award",
        kicker: "PROFILE & WRAPPED",
        title: "Studio insights & Year-in-Review",
        desc: "Open your monogram anytime to review reading and focus milestones or export an offline Wrapped poster.",
      });
    }

    steps.push({
      id: "settings",
      selector: ".at-cfg-btn",
      icon: "settings",
      kicker: "SETTINGS & SETUP",
      title: "Spaces, Covers & Workday Hours",
      desc: "Toggle Spaces, customize your palette and Hero cover mode, set workday hours, or replay any Space guide anytime.",
    });

    return steps;
  }

  // Pure 4-way auto-flip popover geometry helper (top/bottom/left/right) that clamps strictly
  // inside the viewport and avoids covering the highlighted target rect whenever space exists.
  function computeTourPopoverRect(opts = {}) {
    const vw = Math.max(240, Number(opts.vw) || 1280);
    const vh = Math.max(240, Number(opts.vh) || 800);
    const margin = Number.isFinite(Number(opts.margin)) ? Number(opts.margin) : 14;
    const gap = Number.isFinite(Number(opts.gap)) ? Number(opts.gap) : 14;
    const pad = Number.isFinite(Number(opts.ringPad)) ? Number(opts.ringPad) : 6;
    const w = Math.min(Number(opts.cardW) || 356, vw - margin * 2);
    const h = Math.min(Number(opts.cardH) || 215, vh - margin * 2);
    const clampX = (x) => Math.max(margin, Math.min(vw - w - margin, x));
    const clampY = (y) => Math.max(margin, Math.min(vh - h - margin, y));
    const tr = opts.targetRect;
    if (!tr || !(tr.width > 0 && tr.height > 0)) {
      return {
        left: Math.round(clampX((vw - w) / 2)),
        top: Math.round(clampY(vh * 0.3 - h / 3)),
        placement: "center",
      };
    }
    const hole = {
      l: Math.max(0, tr.left - pad),
      t: Math.max(0, tr.top - pad),
      r: Math.min(vw, tr.right + pad),
      b: Math.min(vh, tr.bottom + pad),
    };
    const cx = (hole.l + hole.r) / 2;
    const cy = (hole.t + hole.b) / 2;
    const prefer = ["bottom", "top", "right", "left"].includes(opts.prefer) ? opts.prefer : "bottom";
    const order = [prefer, "bottom", "top", "right", "left"].filter((p, i, arr) => arr.indexOf(p) === i);
    const overlapArea = (x, y) => {
      const ix = Math.max(0, Math.min(x + w, hole.r) - Math.max(x, hole.l));
      const iy = Math.max(0, Math.min(y + h, hole.b) - Math.max(y, hole.t));
      return ix * iy;
    };
    const candidateFor = (side) => {
      if (side === "bottom") return { placement: "bottom", left: clampX(cx - w / 2), top: clampY(hole.b + gap) };
      if (side === "top") return { placement: "top", left: clampX(cx - w / 2), top: clampY(hole.t - gap - h) };
      if (side === "right") return { placement: "right", left: clampX(hole.r + gap), top: clampY(cy - h / 2) };
      return { placement: "left", left: clampX(hole.l - gap - w), top: clampY(cy - h / 2) };
    };
    let best = null;
    for (const side of order) {
      const cand = candidateFor(side);
      const ov = overlapArea(cand.left, cand.top);
      if (ov === 0) {
        return { left: Math.round(cand.left), top: Math.round(cand.top), placement: cand.placement };
      }
      if (!best || ov < best.ov) best = Object.assign({}, cand, { ov });
    }
    return { left: Math.round(best.left), top: Math.round(best.top), placement: best.placement };
  }

  Object.assign(CORE, {
    SPACE_GUIDED_SETUPS,
    resolveCanonicalSpaceId,
    getSpaceGuidedSetup,
    contextualizeSpaceGuidedSetup,
    shouldShowSpaceGuidedSetup,
    markSpaceGuidedSetupSeen,
    resetSpaceGuidedSetups,
    resetSpaceGuidedSetupFor,
    collapseMobileSidebarsForSetup,
    setMobileSetupOpenState,
    countSeenSpaceGuides,
    buildStudioTourSteps,
    computeTourPopoverRect,
  });
})();

/**
 * Render a calm, non-blocking 1-card first-visit setup banner for a Space.
 * Returns the mounted banner element, or null if already seen / skipped.
 */
function renderSpaceGuidedSetupBanner(container, spaceId, plugin, view) {
  if (!container || !plugin || !plugin.settings) return null;
  const s = plugin.settings;
  const calMode = view?.calMode || "";
  const canonicalId =
    typeof CORE.resolveCanonicalSpaceId === "function"
      ? CORE.resolveCanonicalSpaceId(spaceId, calMode)
      : String(spaceId || "overview");
  const forcedReplay = Boolean(view && view._forceSpaceGuide === canonicalId);
  if (!forcedReplay && typeof CORE.shouldShowSpaceGuidedSetup === "function" && !CORE.shouldShowSpaceGuidedSetup(s, canonicalId)) {
    return null;
  }
  const baseSpec = typeof CORE.getSpaceGuidedSetup === "function" ? CORE.getSpaceGuidedSetup(canonicalId) : null;
  const guideCtx = {};
  if (canonicalId === "homelab" && view && typeof view.getSyncedHomelabBundle === "function") {
    try {
      const v = view.getSyncedHomelabBundle(view._expLastData || {})?.vitals;
      const hasVitals = v && [v.cpu_pct, v.ram_pct, v.disk_pct].some((x) => x !== null && x !== undefined);
      if (hasVitals) guideCtx.server = { host: v.host || "", containers: v.containers?.running || 0 };
    } catch (_) {}
  }
  const spec =
    typeof CORE.contextualizeSpaceGuidedSetup === "function" ? CORE.contextualizeSpaceGuidedSetup(baseSpec, s, guideCtx) : baseSpec;
  if (!spec) return null;

  // Draft values initialized from live settings
  const draft = {};
  for (const ctrl of spec.controls || []) {
    if (ctrl.key === "tasksViewMode") {
      const savedMap = s.tasksViewModes && typeof s.tasksViewModes === "object" ? s.tasksViewModes : {};
      draft[ctrl.key] = savedMap.today || s.tasksViewMode || "list";
    } else if (ctrl.key === "enableSmartRollover") {
      draft[ctrl.key] = s.enableSmartRollover !== false;
    } else if (ctrl.key === "readingGoalYearly") {
      const curGoal = Number(s.readingGoalYearly) || 12;
      draft[ctrl.key] = [12, 24, 52].includes(curGoal) ? curGoal : 12;
    } else if (ctrl.key === "opticalCoverStyle") {
      draft[ctrl.key] = s.opticalCoverStyle === "halation" ? "halation" : "editorial";
    } else if (ctrl.key === "ambientAurora") {
      draft[ctrl.key] = ["subtle", "atmospheric", "off"].includes(s.ambientAurora) ? s.ambientAurora : "subtle";
    } else if (ctrl.key === "ambientAuroraPalette") {
      draft[ctrl.key] = s.ambientAuroraPalette === "aurora" ? "aurora" : "accent";
    } else if (ctrl.key === "workspaceArchetype") {
      const curArch = String(s.workspaceArchetype || "creator").toLowerCase();
      draft[ctrl.key] = ctrl.options.some(opt => opt.value === curArch) ? curArch : "creator";
    } else {
      const fallback = ctrl.options?.[0]?.value;
      draft[ctrl.key] = s[ctrl.key] !== undefined ? s[ctrl.key] : fallback;
    }
  }

  const banner = container.createDiv({
    cls: "at-space-guide-banner",
    attr: {
      role: "region",
      "aria-label": `${spec.title} quick setup`,
      "data-space-guide": canonicalId,
    },
  });

  // A folded invitation should never change the workspace around it.
  if (forcedReplay) CORE.collapseMobileSidebarsForSetup?.(view || plugin);
  const previewHome = (values) => {
    if (canonicalId !== "overview" || !view?.contentEl) return;
    view.contentEl.setAttribute("data-at-aurora", String(values.ambientAurora || "subtle"));
    view.contentEl.setAttribute("data-at-aurora-palette", String(values.ambientAuroraPalette || "accent"));
  };

  const dismissBanner = async (saveNow = true) => {
    previewHome(s);
    if (view && view._forceSpaceGuide === canonicalId) view._forceSpaceGuide = "";
    CORE.markSpaceGuidedSetupSeen(s, canonicalId);
    banner.addClass("is-closing");
    if (saveNow) {
      await plugin.saveSettings?.().catch(() => {});
    }
    setTimeout(() => {
      if (banner.isConnected) banner.remove();
    }, 170);
  };

  // Top row: icon + kicker/title/desc + quiet close button
  const top = banner.createDiv({ cls: "at-space-guide-top" });
  if (!forcedReplay) {
    const toggle = top.createEl("button", {
      cls: "at-sec-link at-guide-toggle",
      attr: { type: "button" },
    });
    const setExpanded = (expanded) => {
      banner.toggleClass("is-folded", !expanded);
      if (expanded) CORE.collapseMobileSidebarsForSetup?.(view || plugin);
      previewHome(expanded ? draft : s);
      toggle.setAttribute("aria-expanded", String(expanded));
      setAtButtonContent(toggle, expanded ? "chevron-up" : "chevron-down",
        expanded ? "Hide setup" : "Quick setup", { size: 12 });
    };
    setExpanded(false);
    toggle.addEventListener("click", () => setExpanded(banner.hasClass("is-folded")));
  }
  const lead = top.createDiv({ cls: "at-space-guide-lead" });
  const icoBox = lead.createDiv({ cls: "at-space-guide-ico", attr: { "aria-hidden": "true" } });
  if (typeof mountAtIcon === "function") {
    mountAtIcon(icoBox, spec.icon || "compass", { size: 15, accent: true });
  }
  const copy = lead.createDiv({ cls: "at-space-guide-copy" });
  const kickerRow = copy.createDiv({ cls: "at-space-guide-kicker-row" });
  kickerRow.createSpan({ cls: "at-space-guide-kicker", text: `${spec.kicker} · QUICK SETUP` });
  copy.createEl("h3", { cls: "at-space-guide-title", text: spec.title });
  copy.createDiv({ cls: "at-space-guide-desc", text: spec.desc });

  const closeBtn = top.createEl("button", {
    cls: "at-space-guide-close",
    attr: {
      type: "button",
      "data-action": "dismiss-space-guide",
      "aria-label": "Dismiss quick setup",
      title: "Dismiss",
    },
  });
  if (typeof mountAtIcon === "function") mountAtIcon(closeBtn, "close", { size: 13 });
  else closeBtn.setText("×");
  closeBtn.addEventListener("click", () => {
    plugin.playSound?.("click");
    dismissBanner(true);
  });

  // Bottom bar: inline option groups + primary/skip actions
  const bar = banner.createDiv({ cls: "at-space-guide-bar" });
  const controlsWrap = bar.createDiv({ cls: "at-space-guide-controls" });

  for (const ctrl of spec.controls || []) {
    const grp = controlsWrap.createDiv({
      cls: "at-space-guide-group",
      attr: { "data-guide-control": ctrl.key },
    });
    grp.createSpan({ cls: "at-space-guide-lbl", text: ctrl.label });
    const seg = grp.createDiv({
      cls: "at-space-guide-seg",
      attr: { role: "group", "aria-label": ctrl.label },
    });
    const chips = [];
    const syncChips = () => {
      for (const item of chips) {
        const isActive = draft[ctrl.key] === item.value;
        item.el.toggleClass("is-active", isActive);
        item.el.setAttribute("aria-pressed", String(isActive));
      }
      // Live preview Aurora choices directly on the Studio root while choosing on Home
      if (!banner.hasClass("is-folded")) previewHome(draft);
    };
    for (const opt of ctrl.options || []) {
      const chip = seg.createEl("button", {
        cls: "at-space-guide-chip",
        text: opt.label,
        attr: {
          type: "button",
          "data-guide-val": String(opt.value),
          "aria-pressed": "false",
        },
      });
      chip.addEventListener("click", () => {
        plugin.playSound?.("click");
        draft[ctrl.key] = opt.value;
        syncChips();
      });
      chips.push({ value: opt.value, el: chip });
    }
    syncChips();
  }

  if (spec.tipText) {
    const tip = controlsWrap.createDiv({ cls: "at-space-guide-tip" });
    if (typeof mountAtIcon === "function") mountAtIcon(tip, spec.tipIcon || "play", { size: 12, accent: true });
    tip.createSpan({ text: spec.tipText });
  }
  if (spec.motionKind && typeof CORE.buildBookmarkBarStepSvg === "function" && typeof mountSvgMarkup === "function") {
    const mBox = controlsWrap.createDiv({ cls: "at-space-guide-motion", attr: { "data-motion-kind": spec.motionKind } });
    mountSvgMarkup(mBox, CORE.buildBookmarkBarStepSvg(spec.motionKind));
  }

  const actions = bar.createDiv({ cls: "at-space-guide-actions" });
  // Hands-on walkthrough of this Space (16b): spotlights the real controls step by step.
  if (typeof CORE.hasSpaceWalkthrough === "function" && CORE.hasSpaceWalkthrough(canonicalId) && view && typeof startAtelierSpaceWalkthrough === "function") {
    const tourBtn = actions.createEl("button", {
      cls: "at-space-guide-btn is-tour",
      attr: { type: "button", "data-action": "start-space-walkthrough", title: "A one-minute, hands-on tour of this space" },
    });
    if (typeof setAtButtonContent === "function") setAtButtonContent(tourBtn, "compass", "Show me around", { size: 12.5 });
    else tourBtn.setText("Show me around");
    tourBtn.addEventListener("click", () => {
      plugin.playSound?.("click");
      startAtelierSpaceWalkthrough(view, canonicalId);
    });
  }

  if (spec.secondaryAction && spec.secondaryLabel) {
    const secBtn = actions.createEl("button", {
      cls: "at-space-guide-btn",
      attr: { type: "button", "data-action": spec.secondaryAction },
    });
    if (typeof setAtButtonContent === "function") setAtButtonContent(secBtn, "download", spec.secondaryLabel, { size: 12 });
    else secBtn.setText(spec.secondaryLabel);
    secBtn.addEventListener("click", async (e) => {
      e.stopPropagation();
      plugin.playSound?.("click");
      if (view && view._forceSpaceGuide === canonicalId) view._forceSpaceGuide = "";
      CORE.markSpaceGuidedSetupSeen(s, canonicalId);
      await plugin.saveSettings?.().catch(() => {});
      banner.remove();
      if (spec.secondaryAction === "open-bookmarks-export" && typeof view?.openBookmarksToolsMenu === "function") {
        await view.openBookmarksToolsMenu("exports");
      }
    });
  }

  const skipBtn = actions.createEl("button", {
    cls: "at-space-guide-btn",
    text: spec.skipLabel || "Skip",
    attr: { type: "button", "data-action": "skip-space-guide" },
  });
  skipBtn.addEventListener("click", () => {
    plugin.playSound?.("click");
    dismissBanner(true);
  });

  const primaryBtn = actions.createEl("button", {
    cls: "at-space-guide-btn is-primary",
    attr: { type: "button", "data-action": "apply-space-guide" },
  });
  const primaryIco = spec.primaryAction ? "arrow-right" : "check";
  if (typeof setAtButtonContent === "function") {
    setAtButtonContent(primaryBtn, primaryIco, spec.primaryLabel || "Apply", { size: 12.5, accent: true });
  } else {
    primaryBtn.setText(spec.primaryLabel || "Apply");
  }

  primaryBtn.addEventListener("click", async () => {
    plugin.playSound?.("click");
    if (view && view._forceSpaceGuide === canonicalId) view._forceSpaceGuide = "";
    CORE.markSpaceGuidedSetupSeen(s, canonicalId);

    if (spec.primaryAction === "open-browser-clipper") {
      await plugin.saveSettings?.().catch(() => {});
      banner.remove();
      if (typeof view?.openSaveFromBrowserModal === "function") {
        view.openSaveFromBrowserModal();
      } else if (typeof AtelierBrowserClipperModal === "function") {
        new AtelierBrowserClipperModal(view?.app || plugin.app, plugin, view).open();
      }
      return;
    }

    if (spec.primaryAction === "open-homelab-connector") {
      await plugin.saveSettings?.().catch(() => {});
      banner.remove();
      if (typeof HomelabConnectorModal === "function") {
        new HomelabConnectorModal(view?.app || plugin.app, plugin, view).open();
      } else {
        plugin.app?.setting?.open?.();
        plugin.app?.setting?.openTabById?.("atelier-home");
      }
      return;
    }

    if (spec.primaryAction === "open-email-settings") {
      await plugin.saveSettings?.().catch(() => {});
      banner.remove();
      plugin.app?.setting?.open?.();
      plugin.app?.setting?.openTabById?.("atelier-home");
      return;
    }

    if (spec.primaryAction === "open-wrapped") {
      await plugin.saveSettings?.().catch(() => {});
      banner.remove();
      const wrappedBtn = view?.contentEl?.querySelector?.('[data-action="open-atelier-wrapped"]');
      if (wrappedBtn) {
        wrappedBtn.click();
      } else {
        new Notice("Open Profile to preview your Atelier Wrapped story.");
      }
      return;
    }

    // Apply inline configuration controls
    if (canonicalId === "overview") {
      const nextStyle = String(draft.workspaceArchetype || s.workspaceArchetype || "creator");
      if (nextStyle !== String(s.workspaceArchetype || "creator")) {
        if (typeof CORE.applyWorkspaceStyle === "function") {
          CORE.applyWorkspaceStyle(s, nextStyle, { scope: "layout-only", recordUndo: true });
        } else {
          s.workspaceArchetype = nextStyle;
        }
      }
      s.ambientAurora = draft.ambientAurora || "subtle";
      s.ambientAuroraPalette = draft.ambientAuroraPalette || "accent";
    } else if (canonicalId === "calendar") {
      const mode = draft.tasksViewMode === "board" ? "board" : "list";
      s.tasksViewMode = mode;
      const nextModes = Object.assign({}, s.tasksViewModes && typeof s.tasksViewModes === "object" ? s.tasksViewModes : {});
      nextModes.today = mode;
      nextModes.all = mode;
      s.tasksViewModes = nextModes;
      s.enableSmartRollover = Boolean(draft.enableSmartRollover);
    } else if (canonicalId === "habits") {
      s.habitsStyle = ["matrix", "rings", "checklist"].includes(draft.habitsStyle) ? draft.habitsStyle : "matrix";
    } else if (canonicalId === "books") {
      s.readingGoalYearly = Math.max(1, Number(draft.readingGoalYearly) || 12);
      s.opticalCoverStyle = draft.opticalCoverStyle === "halation" ? "halation" : "editorial";
    } else if (canonicalId === "content") {
      s.contentViewMode = draft.contentViewMode === "list" ? "list" : "cards";
    } else if (canonicalId === "gallery") {
      s.galleryLayout = ["masonry", "grid", "cards", "cinema"].includes(draft.galleryLayout) ? draft.galleryLayout : "masonry";
    } else if (canonicalId === "memos") {
      s.memosLayout = ["stream", "cards", "journal"].includes(draft.memosLayout) ? draft.memosLayout : "stream";
    }

    await plugin.saveSettings?.().catch(() => {});
    plugin.applyAtelierAppearance?.();
    banner.remove();
    if (typeof view?.render === "function") {
      await view.render({ preserveScroll: true });
    }
  });

  return banner;
}

if (typeof CORE !== "undefined" && CORE) {
  CORE.renderSpaceGuidedSetupBanner = renderSpaceGuidedSetupBanner;
}

/* ==========================================================================
   UPGRADED INTERACTIVE STUDIO TOUR (AtelierStudioTour)
   ========================================================================== */

class AtelierStudioTour {
  constructor(view) {
    this.view = view;
    this.stepIdx = 0;
    this.overlayEl = null;
    this._onKey = (e) => {
      if (!this.overlayEl) return;
      const t = e.target;
      const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable);
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        this.stop();
      } else if (!typing && e.key === "ArrowRight") {
        e.preventDefault();
        e.stopPropagation();
        this.next();
      } else if (!typing && e.key === "ArrowLeft") {
        e.preventDefault();
        e.stopPropagation();
        this.prev();
      } else if (!typing && e.key === "Enter") {
        if (t && this.overlayEl.contains(t) && (t.tagName === "BUTTON" || t.tagName === "A")) return;
        e.preventDefault();
        e.stopPropagation();
        this.next();
      }
    };
    this._onResize = () => this.renderStep();
  }

  _resolveVisibleTarget(root, selector) {
    if (!selector) return null;
    const el = root?.querySelector?.(selector) || document.querySelector(selector);
    if (!el || el.disabled || el.getAttribute("aria-disabled") === "true") return null;
    const cs = window.getComputedStyle?.(el);
    if (cs && (cs.display === "none" || cs.visibility === "hidden" || Number(cs.opacity) < 0.05)) return null;
    const r = el.getBoundingClientRect();
    return r.width > 1 && r.height > 1 ? el : null;
  }

  getSteps() {
    const s = this.view?.plugin?.settings || {};
    const orderedTabs = typeof this.view?._getOrderedStudioTabs === "function" ? this.view._getOrderedStudioTabs() : [];
    const enabledTabIds = orderedTabs.map((pair) => pair[0]);
    const hasTimerPill = Boolean(this._resolveVisibleTarget(this.view?.contentEl, ".at-timer-pill"));
    const modPlus = typeof getAtModPlus === "function" ? getAtModPlus() : "⌘";
    const rawSteps =
      typeof CORE.buildStudioTourSteps === "function"
        ? CORE.buildStudioTourSteps(s, { enabledTabIds, hasTimerPill, modPlus })
        : [];
    // Filter out any step whose target and fallback are genuinely absent, hidden, or disabled
    const root = this.view?.contentEl;
    const filtered = rawSteps.filter((st) => {
      if (!root) return true;
      if (this._resolveVisibleTarget(root, st.selector)) return true;
      if (this._resolveVisibleTarget(root, st.fallbackSelector)) return true;
      return st.id === "settings" || st.id === "spotlight";
    });
    return filtered.length > 0 ? filtered : rawSteps;
  }

  start() {
    this.stop();
    if (typeof CORE.collapseMobileSidebarsForSetup === "function") {
      CORE.collapseMobileSidebarsForSetup(this.view);
    }
    this._heldMobileSetup = Boolean(
      typeof CORE.setMobileSetupOpenState === "function" && CORE.setMobileSetupOpenState(true, this.view)
    );
    this.stepIdx = 0;
    this.overlayEl = document.body.createDiv({
      cls: "at-tour-overlay",
      attr: { role: "dialog", "aria-modal": "true", "aria-label": "Atelier Studio Tour" },
    });
    this.overlayEl.addEventListener("click", (e) => {
      if (e.target === this.overlayEl) this.stop();
    });
    window.addEventListener("keydown", this._onKey, true);
    window.addEventListener("resize", this._onResize);
    this.renderStep();
  }

  next() {
    const steps = this.getSteps();
    if (this.stepIdx + 1 >= steps.length) {
      this.stop();
    } else {
      this.stepIdx += 1;
      this.renderStep();
    }
  }

  prev() {
    if (this.stepIdx > 0) {
      this.stepIdx -= 1;
      this.renderStep();
    }
  }

  renderStep() {
    if (!this.overlayEl) return;
    const steps = this.getSteps();
    if (this.stepIdx >= steps.length) this.stepIdx = Math.max(0, steps.length - 1);
    const cur = steps[this.stepIdx];
    if (!cur) {
      this.stop();
      return;
    }
    this.overlayEl.empty();

    const root = this.view?.contentEl;
    const target =
      this._resolveVisibleTarget(root, cur.selector) ||
      this._resolveVisibleTarget(root, cur.fallbackSelector) ||
      null;
    if (target) {
      const r0 = target.getBoundingClientRect();
      const vh0 = window.innerHeight || 800;
      const vw0 = window.innerWidth || 1280;
      if (r0.top < 8 || r0.bottom > vh0 - 8 || r0.left < 8 || r0.right > vw0 - 8) {
        try {
          target.scrollIntoView({ block: "nearest", inline: "nearest" });
        } catch (_) {}
      }
    }
    const rect = target ? target.getBoundingClientRect() : null;

    if (rect && rect.width > 0 && rect.height > 0) {
      const pad = 6;
      const ring = this.overlayEl.createDiv({ cls: "at-tour-ring" });
      ring.style.left = `${Math.max(4, rect.left - pad)}px`;
      ring.style.top = `${Math.max(4, rect.top - pad)}px`;
      ring.style.width = `${rect.width + pad * 2}px`;
      ring.style.height = `${rect.height + pad * 2}px`;
    }

    const card = this.overlayEl.createDiv({ cls: "at-tour-card at-studio-tour-card", attr: { tabindex: "-1" } });
    const head = card.createDiv({ cls: "at-tour-head" });
    const headLeft = head.createDiv({ cls: "at-tour-head-left" });
    const icoWrap = headLeft.createSpan({ cls: "at-tour-ico", attr: { "aria-hidden": "true" } });
    if (typeof mountAtIcon === "function") {
      mountAtIcon(icoWrap, cur.icon || "compass", { size: 13, accent: true });
    }
    headLeft.createSpan({
      cls: "at-tour-step",
      text: `${cur.kicker || "TOUR"} · ${this.stepIdx + 1} of ${steps.length}`,
    });

    const skipB = head.createEl("button", {
      cls: "at-sec-link",
      text: "Skip",
      attr: { type: "button", "data-action": "tour-close", "aria-label": "Skip tour" },
    });
    skipB.addEventListener("click", () => this.stop());

    card.createEl("h3", { cls: "at-tour-title", text: cur.title });
    card.createDiv({ cls: "at-tour-desc", text: cur.desc });

    const foot = card.createDiv({ cls: "at-tour-foot" });
    const dots = foot.createDiv({ cls: "at-tour-dots" });
    steps.forEach((_, i) => dots.createSpan({ cls: `at-tour-dot${i === this.stepIdx ? " active" : ""}` }));

    const navBtns = foot.createDiv({ cls: "at-tour-nav-btns" });
    if (this.stepIdx > 0) {
      const prevB = navBtns.createEl("button", {
        cls: "at-tour-btn",
        text: "Back",
        attr: { type: "button", "data-action": "tour-prev" },
      });
      prevB.addEventListener("click", () => this.prev());
    }
    if (cur.tabId && this.view && this.view.activeTab !== cur.tabId && typeof this.view.navigateToTab === "function") {
      const visitB = navBtns.createEl("button", {
        cls: "at-tour-btn",
        text: "Open",
        attr: { type: "button", "data-action": "tour-visit-space" },
      });
      visitB.addEventListener("click", () => {
        this.view.navigateToTab(cur.tabId, { preserveScroll: false });
        setTimeout(() => {
          if (this.overlayEl) this.renderStep();
        }, 80);
      });
    }
    // Go deeper: hand off to the hands-on walkthrough of this Space.
    const deepSpace = cur.tabId && typeof CORE.resolveCanonicalSpaceId === "function" ? CORE.resolveCanonicalSpaceId(cur.tabId) : "";
    if (deepSpace && typeof CORE.hasSpaceWalkthrough === "function" && CORE.hasSpaceWalkthrough(deepSpace) && typeof startAtelierSpaceWalkthrough === "function") {
      const deepB = navBtns.createEl("button", {
        cls: "at-tour-btn",
        text: "Tour this space",
        attr: { type: "button", "data-action": "tour-deep-space" },
      });
      deepB.addEventListener("click", () => {
        const view = this.view;
        this.stop();
        startAtelierSpaceWalkthrough(view, deepSpace);
      });
    }
    const isLast = this.stepIdx + 1 >= steps.length;
    const nextB = navBtns.createEl("button", {
      cls: "at-tour-btn is-primary",
      text: isLast ? "Finish" : "Next",
      attr: { type: "button", "data-action": "tour-next" },
    });
    nextB.addEventListener("click", () => this.next());

    // Measure actual card dimensions and auto-flip cleanly (bottom/top/right/left) clamped inside viewport
    const vw = window.innerWidth || 1280;
    const vh = window.innerHeight || 800;
    const cardW = Math.min(356, vw - 24);
    card.style.width = `${cardW}px`;
    const cardH = Math.min(card.offsetHeight || 215, vh - 24);
    const pos = CORE.computeTourPopoverRect({
      targetRect: rect,
      cardW,
      cardH,
      vw,
      vh,
      prefer: "bottom",
      gap: 14,
      margin: 12,
      ringPad: 6,
    });
    card.style.left = `${pos.left}px`;
    card.style.top = `${pos.top}px`;
    card.setAttribute("data-tour-placement", pos.placement);
  }

  stop() {
    window.removeEventListener("keydown", this._onKey, true);
    window.removeEventListener("resize", this._onResize);
    if (this._heldMobileSetup) {
      this._heldMobileSetup = false;
      CORE.setMobileSetupOpenState?.(false, this.view);
    }
    if (this.overlayEl) {
      this.overlayEl.remove();
      this.overlayEl = null;
    }
    if (this.view?._activeTour === this) this.view._activeTour = null;
  }
}

async function startAtelierStudioTour(plugin, originView = null) {
  if (!plugin) return null;
  let view =
    originView ||
    plugin.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view ||
    null;
  if (!view && typeof plugin.activateStudioView === "function") {
    await plugin.activateStudioView(null, true).catch(() => {});
    view = plugin.app?.workspace?.getLeavesOfType?.(VIEW_TYPE_ATELIER)?.[0]?.view || null;
  }
  if (!view) {
    new Notice("Open The Atelier tab to start the guided tour.");
    return null;
  }
  if (view._activeTour) view._activeTour.stop();
  const tour = new AtelierStudioTour(view);
  view._activeTour = tour;
  tour.start();
  return tour;
}

// Upgrade AtelierHomePlugin.prototype.startGuidedTour & hook Onboarding mobile sidebar collapse
Promise.resolve().then(() => {
  try {
    if (typeof AtelierHomePlugin !== "undefined" && AtelierHomePlugin.prototype) {
      AtelierHomePlugin.prototype.startGuidedTour = function (originView = null) {
        return startAtelierStudioTour(this, originView);
      };
    }
    if (
      typeof AtelierOnboardingModal !== "undefined" &&
      AtelierOnboardingModal.prototype &&
      !AtelierOnboardingModal.prototype._atMobileSidebarPatched
    ) {
      AtelierOnboardingModal.prototype._atMobileSidebarPatched = true;
      const origOpen = AtelierOnboardingModal.prototype.onOpen;
      const origClose = AtelierOnboardingModal.prototype.onClose;
      AtelierOnboardingModal.prototype.onOpen = function () {
        CORE.collapseMobileSidebarsForSetup?.(this.view || this.plugin || this);
        this._heldMobileSetup = Boolean(CORE.setMobileSetupOpenState?.(true, this.view || this.plugin || this));
        return typeof origOpen === "function" ? origOpen.apply(this, arguments) : undefined;
      };
      AtelierOnboardingModal.prototype.onClose = function () {
        if (this._heldMobileSetup) {
          this._heldMobileSetup = false;
          CORE.setMobileSetupOpenState?.(false, this.view || this.plugin || this);
        }
        return typeof origClose === "function" ? origClose.apply(this, arguments) : undefined;
      };
    }
  } catch (_) {}
});
