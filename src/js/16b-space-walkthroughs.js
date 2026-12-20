/* ==========================================================================
   THE ATELIER — Guided Space Walkthroughs (16b-space-walkthroughs.js)
   Real, hands-on tours of each Space: the page dims around the actual control,
   steps wait for the person to try things ("click Week", "press G then A"),
   and choices apply live. Re-anchors every frame, so re-renders, scrolling and
   resizing never strand the spotlight.
   - Pure step scripts on CORE.buildSpaceWalkthrough(spaceId, ctx) (unit-testable)
   - AtelierSpaceWalkthrough engine + startAtelierSpaceWalkthrough(view, spaceId)
   - Zero innerHTML · Zero :has() · Respects Reduce Motion
   ========================================================================== */

(function extendCoreWithSpaceWalkthroughs() {
  // Target descriptors stay declarative so scripts are testable without a DOM:
  //   { sel, text?: regex source, nth?: 0-based index, up?: ancestor levels }
  const T = (sel, extra = {}) => Object.assign({ sel }, extra);

  const SCRIPTS = {
    overview: (ctx) => [
      {
        id: "hero",
        target: T(".at-hero"),
        title: "Your day, at a glance",
        body: "Today's date, a quiet banner that can adapt by visit, schedule, time of day, or weather, and live doors into your day.",
        placement: "bottom",
      },
      {
        id: "day-arc",
        optional: true,
        target: T(".at-day-arc"),
        title: "Today's timeline",
        body: "Each segment is a scheduled block and the glowing marker is now. Click a block to open it, or the title to jump straight to what's next.",
      },
      {
        id: "quick-task",
        optional: true,
        target: T('input.at-inline-input[placeholder^="Add task"], input.at-inline-input.at-home-jot-inp'),
        title: "Capture without leaving Home",
        body: "Click into the field and type a task. Natural language works — “Call the studio tomorrow 3pm #work”.",
        do: { event: "focus", hint: "Click into the task field" },
      },
      {
        id: "customize",
        optional: true,
        target: T(".at-topbar .at-customize-btn"),
        title: "Make Home yours",
        body: "Click Customize to drag widgets around, resize them from the corner, or add new ones. You can press Done anytime — this tour will wait.",
        do: { event: "click", until: "canvasEditing", hint: "Click Customize" },
      },
      {
        id: "customize-done",
        optional: true,
        requires: "canvasEditing",
        target: T(".at-canvas-done-btn, .at-topbar .at-customize-btn.is-active"),
        title: "Arrange, then Done",
        body: "Drag a widget by its header, pull a corner to resize, and use + Add for new widgets. When it feels right, click Done.",
        do: { event: "click", until: "canvasIdle", hint: "Click Done to save your layout" },
      },
      {
        id: "sync-light",
        optional: true,
        target: T(".at-topbar .at-brand"),
        title: "The sync light",
        body: "A calm dot means everything is fresh; amber means it's been a while, red needs a look. Click it anytime for details and Sync now.",
        placement: "bottom",
      },
      {
        id: "choose-feel",
        choose: "overview",
        target: null,
        title: "Pick the feel",
        body: "Choose how much aurora glows behind the page and its colours. It changes as you tap — tune it again anytime in Settings.",
      },
      {
        id: "chords",
        optional: true,
        when: "keyboard",
        target: T(".at-topbar .at-nav, .at-topbar .at-tabs"),
        title: "Move at the speed of thought",
        body: "Press G, then A, to jump to your Agenda. G then H brings you Home again — every Space has a letter.",
        do: { event: "none", until: "tab:calendar", hint: "Press G, then A" },
        placement: "bottom",
      },
    ],

    calendar: () => [
      {
        id: "modes",
        prep: "calendar:tasks",
        target: T(".at-cal-head .at-seg-btn", { up: 1 }),
        title: "Tasks and time, one page",
        body: "Switch between your task list, Day, Week, Month and Year — and Habits — without leaving the page.",
        placement: "bottom",
      },
      {
        id: "lists",
        optional: true,
        target: T("button.at-planify-nav.active", { up: 1 }),
        title: "Smart lists",
        body: "Inbox, Today, Upcoming and the rest update live. Projects below keep their colour everywhere, including the calendar.",
        placement: "right",
      },
      {
        id: "add-task",
        optional: true,
        target: T('input.at-inline-input[placeholder^="Add a task"], input.at-inline-input[placeholder^="Add an upcoming"]'),
        title: "Add a task the fast way",
        body: "Click here and type dates, times, #tags, or !priority — or drag + Add task right onto any row or section to drop a task in place.",
        do: { event: "focus", hint: "Click into Add a task" },
      },
      {
        id: "display",
        optional: true,
        target: T(".at-tasks-view-menu-btn"),
        title: "Shape the list & sections",
        body: "Display switches List ↔ Board, grouping, sorting, and manages your list Sections — all in one tidy menu.",
      },
      {
        id: "choose-flow",
        choose: "calendar",
        target: null,
        title: "How should your list open?",
        body: "List or Board, and whether unfinished tasks roll forward gently each morning.",
      },
      {
        id: "week",
        optional: true,
        target: T(".at-cal-head .at-seg-btn", { text: "^Week$" }),
        title: "See your week",
        body: "Click Week. Drag across empty hours to block time, or drag a task from the side onto the grid to schedule it.",
        do: { event: "click", until: "calMode:week", hint: "Click Week" },
        placement: "bottom",
      },
      {
        id: "grid",
        optional: true,
        requires: "calMode:week",
        target: T(".at-week-tg, .at-timegrid, .at-cal-week"),
        title: "Your time grid",
        body: "Blocks keep their project colour. Drag a block to move it, pull its edge to change the length.",
        placement: "top",
      },
    ],

    content: () => [
      {
        id: "modes",
        target: T(".at-content-stage-head .at-seg-btn", { up: 1 }),
        title: "Three ways to see your work",
        body: "Studio shows script cards, Pipeline is a board from idea to published, and Storyboards are your visual canvases.",
        placement: "bottom",
      },
      {
        id: "pipeline",
        optional: true,
        target: T(".at-content-stage-head .at-seg-btn", { text: "^Pipeline" }),
        title: "Try the Pipeline",
        body: "Click Pipeline to see every piece as a card moving from idea to published. Drag cards between columns to change their stage.",
        do: { event: "click", until: "active", hint: "Click Pipeline" },
        placement: "bottom",
      },
      {
        id: "stages",
        optional: true,
        prep: "content:studio",
        target: T(".at-stage-chip.active", { up: 1 }),
        title: "Filter by stage",
        body: "Idea, Scripting, Ready, In Prod, Published — counts update as work moves. All Channels narrows to one show.",
      },
      {
        id: "teleprompter",
        optional: true,
        target: T(".at-card-tp-btn"),
        title: "Read hands-free",
        body: "▶ opens the full-window Teleprompter stage with live word-by-word highlight, voice pacing, and mirror mode. Space plays or pauses, arrow keys adjust pace.",
      },
      {
        id: "new",
        optional: true,
        target: T(".at-content-stage-head .at-action-btn.accent"),
        title: "Start something new",
        body: "New Script makes a note with stage, channel and length already set up, ready to write.",
      },
      {
        id: "choose-content",
        choose: "content",
        target: null,
        title: "Cards or list?",
        body: "Pick how the Studio opens. You can flip it anytime from the layout switch in the toolbar.",
      },
    ],

    books: () => [
      {
        id: "continue",
        optional: true,
        // The lead book's main button reads Continue / Start Reading / Open PDF… depending on state.
        target: T(".at-book-actions-main .at-btn.primary"),
        title: "Your current read, up front",
        body: "The book you touched last leads the shelf with its progress and last highlight. This button opens the built-in reader right at your page — or starts it, if you haven't yet.",
      },
      {
        id: "shelves",
        optional: true,
        target: T(".at-shelf-nav.active", { up: 1 }),
        title: "Shelves that fill themselves",
        body: "Smart Shelves gather unfinished gems, top rated and quick reads automatically. Make your own lists with + List.",
        placement: "right",
      },
      {
        id: "highlights",
        optional: true,
        target: T(".at-shelf-nav", { text: "^Highlights" }),
        title: "Highlights & quotes",
        body: "Every passage you mark in the reader gathers here. Filter or export from Filter & Export ▾, or jot any quote by hand with + Quote right beside it.",
        placement: "right",
      },
      {
        id: "view",
        optional: true,
        target: T(".at-books-layout-switch"),
        title: "Change the view",
        body: "One icon shows the current view. Click it to cycle Cards → Grid → List — Display sits beside it for sorting and filters. Try the grid view.",
        do: { event: "click", until: "layout:grid", hint: "Click the layout icon until it reaches Grid" },
      },
      {
        id: "add",
        optional: true,
        target: T(".at-add-book-cta"),
        title: "Add books",
        body: "Drop in EPUBs for the reader, or search Open Library and Google Books to track the ones on your shelf.",
      },
      {
        id: "choose-books",
        choose: "books",
        target: null,
        title: "Your reading year",
        body: "Set a yearly goal and the feel of your covers.",
      },
    ],

    bookmarks: () => [
      {
        id: "quick-save",
        optional: true,
        target: T(".at-bm-quicksave-bar input"),
        title: "Save in one move",
        body: "Paste a link with a few #tags and press Enter — the cover and title fill in by themselves.",
        do: { event: "focus", hint: "Click into the save bar" },
      },
      {
        id: "views",
        optional: true,
        target: T(".at-shelf-nav.active", { up: 1 }),
        title: "Views & collections",
        body: "Starred, Unread and Archived are one click away. Drag any card onto a collection to file it.",
        placement: "right",
      },
      {
        id: "density",
        optional: true,
        target: T(".at-bm-layout-switch"),
        title: "Change the view",
        body: "One icon shows the current view. Click it to cycle Masonry → Compact → List, with Display beside it for sorting and card fields. Try Compact.",
        do: { event: "click", until: "layout:compact", hint: "Click the layout icon until it reaches Compact" },
      },
      {
        id: "card",
        optional: true,
        target: T(".at-bm-card"),
        title: "Every card is a door",
        body: "Click to peek, ⌘-click to open in the browser. With a card focused: Space for quick look, arrow keys to move.",
      },
      {
        id: "clipper",
        optional: true,
        target: T(".at-bm-tools-btn"),
        title: "Save from anywhere",
        body: "Drag the 1-click Bookmarklet onto your bookmarks bar, or load the extension to clip any page into Markdown.",
        motion: "drag-bar",
        cta: { label: "Open Browser Clipper", action: "open-browser-clipper" },
      },
      {
        id: "export",
        optional: true,
        target: T(".at-bm-tools-btn"),
        title: "Quick-Save Preview & Exports",
        body: "Open ⋯ to switch Quick-Save between Instant and Preview, import Browser HTML, or export clean Markdown, JSON, and CSV.",
        motion: "export-import",
        cta: { label: "Open Export & Backup", action: "open-bookmarks-export" },
      },
    ],

    memos: () => [
      {
        id: "compose",
        optional: true,
        target: T("textarea.at-memo-ta"),
        title: "Jot it before it's gone",
        body: "Type a thought, #tag it, or start a line with - [ ] for a checklist. ⌘Enter posts.",
        do: { event: "focus", hint: "Click into the composer" },
      },
      {
        id: "chips",
        optional: true,
        target: T(".at-memo-smart-chip", { up: 1 }),
        title: "One-tap tags",
        body: "Tap a chip to tag what you're writing. Your most used tags show up here over time.",
      },
      {
        id: "stored",
        optional: true,
        target: T(".at-memo-cal-jump"),
        title: "Plain Markdown, on its day",
        body: "Every jot lives in a monthly note in your vault. Calendar shows it on the day you wrote it.",
      },
      {
        id: "choose-memos",
        choose: "memos",
        target: null,
        title: "Pick a reading feel",
        body: "Stream, Cards or Journal — it changes as you tap.",
      },
    ],

    homelab: () => [
      {
        id: "health",
        target: T("button.at-planify-nav.active"),
        title: "Sync Health",
        body: "One glance tells you whether your vault, tasks and services are in step. Problems float to the top.",
        placement: "right",
      },
      {
        id: "vitals",
        optional: true,
        target: T(".at-vitals-strip"),
        title: "Server vitals",
        body: "CPU, memory, storage and network from your server, refreshed quietly in the background.",
      },
      {
        id: "add",
        optional: true,
        target: T('[data-action="homelab-add-connector"], [data-action="homelab-add-connector-empty"]'),
        title: "Connect a service",
        body: "Add Syncthing, Pi-hole, Docker, Home Assistant or Tailscale. Credentials stay on this machine.",
      },
      {
        id: "sync",
        optional: true,
        target: T('[data-dg-pop="homelab-sync"] .at-dg-pop-btn'),
        title: "Pull & sync",
        body: "Open Sync to see the available refresh actions. The indicator in the top bar shows how fresh your data is.",
      },
    ],

    gallery: () => [
      {
        id: "kinds",
        optional: true,
        target: T('[data-dg-pop="gallery-filters"] .at-dg-pop-btn'),
        title: "Browse by kind",
        body: "Open Filter to narrow the gallery by group, media type or folder.",
      },
      {
        id: "layout",
        optional: true,
        target: T(".at-gal-layout-switch"),
        title: "Change the layout",
        body: "One icon shows the current layout. Click it to cycle Masonry → Grid → Cards → Cinema. Try the grid.",
        do: { event: "click", until: "layout:grid", hint: "Click the layout icon until it reaches Grid" },
      },
      {
        id: "boards",
        optional: true,
        target: T(".at-gal-new-board-btn"),
        title: "Boards",
        body: "Gather references into boards for a project or a mood. Star favourites as you browse.",
      },
      {
        id: "choose-gallery",
        choose: "gallery",
        target: null,
        title: "Your default layout",
        body: "Pick how the Gallery opens.",
      },
    ],
  };

  // Settings choices offered in "choose" steps (applied live, same keys the setup cards use).
  const CHOICES = {
    overview: [
      // Purely visual choices only — a tour must never reshape someone's Spaces.
      { key: "ambientAurora", label: "Aurora", options: [["subtle", "Subtle"], ["atmospheric", "Atmospheric"], ["off", "Off"]] },
      { key: "ambientAuroraPalette", label: "Palette", options: [["accent", "Accent"], ["aurora", "Aurora"]] },
    ],
    calendar: [
      { key: "tasksViewMode", label: "Layout", options: [["list", "List"], ["board", "Board"]] },
      { key: "enableSmartRollover", label: "Smart rollover", options: [[true, "On"], [false, "Off"]] },
    ],
    content: [{ key: "contentViewMode", label: "Workspace", options: [["cards", "Cards"], ["list", "List"]] }],
    books: [
      { key: "readingGoalYearly", label: "Yearly goal", options: [[12, "12 books"], [24, "24 books"], [52, "52 books"]] },
      { key: "opticalCoverStyle", label: "Covers", options: [["editorial", "Editorial"], ["halation", "Film glow"]] },
    ],
    memos: [{ key: "memosLayout", label: "Layout", options: [["stream", "Stream"], ["cards", "Cards"], ["journal", "Journal"]] }],
    gallery: [{ key: "galleryLayout", label: "Layout", options: [["masonry", "Masonry"], ["grid", "Grid"], ["cards", "Cards"], ["cinema", "Cinema"]] }],
  };

  const KICKERS = {
    overview: "HOME",
    calendar: "AGENDA",
    content: "CONTENT",
    books: "BOOKS",
    bookmarks: "BOOKMARKS",
    memos: "JOTS",
    homelab: "HOMELAB",
    gallery: "GALLERY",
  };

  const TAB_FOR_SPACE = {
    overview: "overview",
    calendar: "calendar",
    content: "studio",
    books: "library",
    bookmarks: "bookmarks",
    memos: "memos",
    homelab: "ecosystem",
    gallery: "gallery",
  };

  function canonical(spaceId) {
    return typeof CORE.resolveCanonicalSpaceId === "function"
      ? CORE.resolveCanonicalSpaceId(spaceId)
      : String(spaceId || "overview");
  }

  function hasSpaceWalkthrough(spaceId) {
    return Object.prototype.hasOwnProperty.call(SCRIPTS, canonical(spaceId));
  }

  function buildSpaceWalkthrough(spaceId, ctx = {}) {
    const id = canonical(spaceId);
    const make = SCRIPTS[id];
    if (!make) return [];
    return make(ctx)
      .filter((st) => !(st.when === "keyboard" && ctx.touch))
      .map((st) => Object.assign({ space: id }, st, st.choose ? { choices: CHOICES[st.choose] || [] } : {}));
  }

  function readChoice(s, key) {
    if (key === "tasksViewMode") {
      const map = s.tasksViewModes && typeof s.tasksViewModes === "object" ? s.tasksViewModes : {};
      return map.today || s.tasksViewMode || "list";
    }
    if (key === "enableSmartRollover") return s.enableSmartRollover !== false;
    if (key === "readingGoalYearly") return Number(s.readingGoalYearly) || 12;
    if (key === "opticalCoverStyle") return s.opticalCoverStyle === "halation" ? "halation" : "editorial";
    if (key === "ambientAurora") return ["subtle", "atmospheric", "off"].includes(s.ambientAurora) ? s.ambientAurora : "subtle";
    if (key === "ambientAuroraPalette") return s.ambientAuroraPalette === "aurora" ? "aurora" : "accent";
    if (key === "contentViewMode") return s.contentViewMode === "list" ? "list" : "cards";
    if (key === "memosLayout") return s.memosLayout || "stream";
    if (key === "galleryLayout") return s.galleryLayout || "masonry";
    return s[key];
  }

  function applyChoice(s, key, value) {
    if (key === "tasksViewMode") {
      const mode = value === "board" ? "board" : "list";
      s.tasksViewMode = mode;
      const next = Object.assign({}, s.tasksViewModes && typeof s.tasksViewModes === "object" ? s.tasksViewModes : {});
      next.today = mode;
      next.all = mode;
      s.tasksViewModes = next;
    } else if (key === "readingGoalYearly") {
      s.readingGoalYearly = Math.max(1, Number(value) || 12);
    } else if (key === "enableSmartRollover") {
      s.enableSmartRollover = Boolean(value);
    } else {
      s[key] = value;
    }
    return s;
  }

  function markWalkthroughDone(s, spaceId, now = Date.now()) {
    const id = canonical(spaceId);
    const map = s.spaceWalkthroughsDone && typeof s.spaceWalkthroughsDone === "object" ? Object.assign({}, s.spaceWalkthroughsDone) : {};
    map[id] = now;
    s.spaceWalkthroughsDone = map;
    if (typeof CORE.markSpaceGuidedSetupSeen === "function") CORE.markSpaceGuidedSetupSeen(s, id);
    return map;
  }

  Object.assign(CORE, {
    SPACE_WALKTHROUGH_KICKERS: KICKERS,
    SPACE_WALKTHROUGH_TABS: TAB_FOR_SPACE,
    hasSpaceWalkthrough,
    buildSpaceWalkthrough,
    readWalkthroughChoice: readChoice,
    applyWalkthroughChoice: applyChoice,
    markSpaceWalkthroughDone: markWalkthroughDone,
  });
})();

/* ==========================================================================
   ENGINE
   ========================================================================== */
class AtelierSpaceWalkthrough {
  constructor(view, spaceId) {
    this.view = view;
    this.plugin = view?.plugin;
    this.space = typeof CORE.resolveCanonicalSpaceId === "function" ? CORE.resolveCanonicalSpaceId(spaceId) : spaceId;
    this.idx = 0;
    this.el = null;
    this.raf = 0;
    this.stepToken = 0;
    this.doneThisStep = false;
    this.missingSince = 0;
    this._onKey = (e) => this.onKey(e);
    this._onEvent = (e) => this.onEvent(e);
  }

  get doc() {
    return this.view?.contentEl?.ownerDocument || document;
  }

  get win() {
    return this.doc.defaultView || window;
  }

  get touch() {
    try {
      return this.win.matchMedia("(pointer: coarse)").matches;
    } catch (_) {
      return false;
    }
  }

  get reduceMotion() {
    try {
      return this.win.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (_) {
      return false;
    }
  }

  steps() {
    if (!this._steps) this._steps = CORE.buildSpaceWalkthrough(this.space, { touch: this.touch });
    return this._steps;
  }

  // ---- target resolution -------------------------------------------------
  resolve(desc) {
    if (!desc) return null;
    const root = this.view?.contentEl;
    if (!root) return null;
    let list = Array.from(root.querySelectorAll(desc.sel));
    const doc = this.doc;
    const win = this.win;
    const vw = win.innerWidth || 1280;
    const vh = win.innerHeight || 800;
    list = list.filter((el) => {
      if (el.disabled || el.getAttribute("aria-disabled") === "true") return false;
      const r = el.getBoundingClientRect();
      if (!(r.width > 0 && r.height > 0)) return false;
      const cs = win.getComputedStyle(el);
      if (cs.display === "none" || cs.visibility !== "visible" || Number(cs.opacity) < 0.05) return false;
      // On-screen candidates must actually be what the eye sees at their centre (not covered
      // by another layer); the tour's own layer is looked through.
      const cx = r.left + r.width / 2;
      const cy = r.top + r.height / 2;
      if (cx < 0 || cy < 0 || cx > vw || cy > vh || typeof doc.elementsFromPoint !== "function") return true;
      const hit = doc.elementsFromPoint(cx, cy).find((n) => !n.closest(".at-wt"));
      return !hit || el === hit || el.contains(hit) || hit.contains(el);
    });
    if (desc.text) {
      const re = new RegExp(desc.text, "i");
      list = list.filter((el) => re.test((el.textContent || "").trim()));
    }
    let el = list[desc.nth || 0] || null;
    for (let i = 0; el && i < (desc.up || 0); i++) el = el.parentElement;
    return el;
  }

  check(cond, step) {
    const v = this.view;
    if (!cond) return true;
    if (cond === "canvasEditing") return Boolean(v?.canvasEditMode);
    if (cond === "canvasIdle") return !v?.canvasEditMode;
    if (cond.startsWith("tab:")) return v?.activeTab === cond.slice(4);
    if (cond.startsWith("calMode:")) return v?.activeTab === "calendar" && v?.calMode === cond.slice(8);
    if (cond.startsWith("layout:")) {
      const el = this.resolve(step.target);
      return Boolean(el && el.getAttribute("data-current-layout") === cond.slice(7));
    }
    if (cond === "active") {
      const el = this.resolve(step.target);
      if (!el) return false;
      return (
        el.classList.contains("active") ||
        el.classList.contains("is-active") ||
        el.getAttribute("aria-pressed") === "true" ||
        el.getAttribute("aria-selected") === "true"
      );
    }
    return true;
  }

  async prep(step) {
    const v = this.view;
    if (!v) return;
    const tab = CORE.SPACE_WALKTHROUGH_TABS[this.space];
    if (tab && v.activeTab !== tab && !(step.do && step.do.until && step.do.until.startsWith("tab:"))) {
      if (typeof v.navigateToTab === "function") v.navigateToTab(tab, { preserveScroll: false });
      else {
        v.activeTab = tab;
        await v.render({ preserveScroll: false });
      }
      await this.settle(260);
    }
    if (step.prep === "calendar:tasks" && v.calMode !== "tasks") {
      v.calMode = "tasks";
      await v.render({ preserveScroll: true });
      await this.settle(120);
    }
    if (step.prep === "content:studio") {
      const studioBtn = this.resolve({ sel: ".at-content-stage-head .at-seg-btn", text: "^Studio" });
      if (studioBtn && !studioBtn.classList.contains("active")) {
        studioBtn.click();
        await this.settle(260);
      }
    }
  }

  settle(ms) {
    return new Promise((r) => this.win.setTimeout(r, ms));
  }

  // ---- lifecycle ----------------------------------------------------------
  start() {
    const v = this.view;
    if (!v || !this.steps().length) return false;
    if (v._activeTour && v._activeTour !== this) {
      try {
        v._activeTour.stop();
      } catch (_) {}
    }
    v._activeTour = this;
    CORE.collapseMobileSidebarsForSetup?.(v);
    this._heldMobileSetup = Boolean(CORE.setMobileSetupOpenState?.(true, v));
    // The setup card steps aside while the tour runs (the breathing band keeps the space).
    v.contentEl?.querySelectorAll?.(".at-space-guide-host").forEach((h) => h.remove());
    const doc = this.doc;
    this.el = doc.body.createDiv({
      cls: `at-wt${this.reduceMotion ? " is-still" : ""}`,
      attr: { role: "dialog", "aria-modal": "false", "aria-label": "Guided tour" },
    });
    this.shades = ["top", "right", "bottom", "left"].map((side) => this.el.createDiv({ cls: `at-wt-shade is-${side}` }));
    for (const sh of this.shades) sh.addEventListener("click", () => this.nudge());
    this.ring = this.el.createDiv({ cls: "at-wt-ring" });
    this.card = this.el.createDiv({ cls: "at-wt-card is-pending", attr: { tabindex: "-1" } });
    doc.addEventListener("keydown", this._onKey, true);
    doc.addEventListener("click", this._onEvent, true);
    doc.addEventListener("focusin", this._onEvent, true);
    this.plugin?.playSound?.("click");
    this.go(0);
    const loop = () => {
      if (!this.el) return;
      this.follow();
      this.raf = this.win.requestAnimationFrame(loop);
    };
    this.raf = this.win.requestAnimationFrame(loop);
    return true;
  }

  stop(finished = false) {
    const doc = this.doc;
    doc.removeEventListener("keydown", this._onKey, true);
    doc.removeEventListener("click", this._onEvent, true);
    doc.removeEventListener("focusin", this._onEvent, true);
    if (this.raf) this.win.cancelAnimationFrame(this.raf);
    this.raf = 0;
    if (this.el) {
      const el = this.el;
      this.el = null;
      el.addClass("is-leaving");
      this.win.setTimeout(() => el.remove(), this.reduceMotion ? 0 : 180);
    }
    if (this.view?._activeTour === this) this.view._activeTour = null;
    if (this._heldMobileSetup) {
      this._heldMobileSetup = false;
      CORE.setMobileSetupOpenState?.(false, this.view);
    }
    const s = this.plugin?.settings;
    if (s) {
      if (finished) CORE.markSpaceWalkthroughDone(s, this.space);
      else if (typeof CORE.markSpaceGuidedSetupSeen === "function") CORE.markSpaceGuidedSetupSeen(s, this.space);
      this.plugin.saveSettings?.().catch?.(() => {});
    }
  }

  async go(i) {
    const steps = this.steps();
    if (i >= steps.length) return this.finish();
    if (i < 0) i = 0;
    const token = ++this.stepToken;
    this.card?.addClass("is-busy");
    this.idx = i;
    this.animateMoves();
    this.doneThisStep = false;
    this.missingSince = 0;
    const step = steps[i];
    if (step.requires && !this.check(step.requires, step)) return this.go(i + 1);
    await this.prep(step);
    if (token !== this.stepToken || !this.el) return;
    // Steps whose control is missing or disabled in this setup are skipped cleanly (after a short grace for renders).
    if (step.target && (step.optional || step.do)) {
      let el = this.resolve(step.target);
      for (let k = 0; !el && k < 6; k++) {
        await this.settle(120);
        if (token !== this.stepToken || !this.el) return;
        el = this.resolve(step.target);
      }
      if (!el) {
        const backward = typeof this.lastIdx === "number" && i < this.lastIdx && i > 0;
        return this.go(backward ? i - 1 : i + 1);
      }
    }
    this.lastIdx = i;
    const el = this.resolve(step.target);
    if (el) this.reveal(el);
    this.card?.removeClass("is-busy");
    this.card?.removeClass("is-pending");
    this.paintCard(step);
  }

  // Spotlight glides between steps, then tracks its target exactly (no lag while scrolling).
  animateMoves(ms = 360) {
    if (!this.el) return;
    this.el.addClass("is-moving");
    this.win.clearTimeout(this._moveT);
    this._moveT = this.win.setTimeout(() => this.el && this.el.removeClass("is-moving"), ms);
  }

  reveal(el) {
    const r = el.getBoundingClientRect();
    const vh = this.win.innerHeight || 800;
    const chrome = parseFloat(this.view?.contentEl?.style?.getPropertyValue?.("--at-chrome-h")) || 72;
    if (r.top < chrome + 12 || r.bottom > vh - 24) {
      el.scrollIntoView({ block: "center", behavior: this.reduceMotion ? "auto" : "smooth" });
    }
  }

  finish() {
    const steps = this.steps();
    this.idx = steps.length;
    this.stepToken++;
    this.card?.removeClass("is-busy");
    const kicker = CORE.SPACE_WALKTHROUGH_KICKERS[this.space] || "TOUR";
    this.paintCard({
      id: "finish",
      final: true,
      target: null,
      title: "You're set",
      body: `That's ${kicker.charAt(0) + kicker.slice(1).toLowerCase()}. Replay this tour anytime from Settings → Guides, or from the setup card's “Show me around”.`,
    });
  }

  // ---- card ---------------------------------------------------------------
  paintCard(step) {
    const card = this.card;
    if (!card) return;
    const steps = this.steps();
    card.empty();
    card.toggleClass("is-final", Boolean(step.final));
    card.toggleClass("is-floating", !step.target);
    const kicker = CORE.SPACE_WALKTHROUGH_KICKERS[this.space] || "TOUR";
    const head = card.createDiv({ cls: "at-wt-head" });
    head.createSpan({
      cls: "at-wt-kicker",
      text: step.final ? `${kicker} · GUIDED TOUR` : `${kicker} · ${this.idx + 1} of ${steps.length}`,
    });
    const closeB = head.createEl("button", { cls: "at-wt-x", attr: { type: "button", "aria-label": "Close tour" } });
    if (typeof mountAtIcon === "function") mountAtIcon(closeB, "x", { size: 13 });
    else closeB.setText("×");
    closeB.addEventListener("click", () => this.stop(false));

    if (!step.final) {
      const bar = card.createDiv({ cls: "at-wt-progress" });
      const fill = bar.createDiv({ cls: "at-wt-progress-fill" });
      fill.style.width = `${Math.round(((this.idx + 1) / steps.length) * 100)}%`;
    }

    card.createEl("h3", { cls: "at-wt-title", text: step.title });
    card.createDiv({ cls: "at-wt-body", text: step.body });

    if (step.motion && !step.final && typeof CORE.buildBookmarkBarStepSvg === "function" && typeof mountSvgMarkup === "function") {
      const mWrap = card.createDiv({ cls: "at-wt-motion", attr: { "data-motion-kind": step.motion } });
      mountSvgMarkup(mWrap, CORE.buildBookmarkBarStepSvg(step.motion));
    }

    if (step.cta && !step.final) {
      const ctaRow = card.createDiv({ cls: "at-wt-cta-row" });
      const ctaBtn = ctaRow.createEl("button", {
        cls: "at-wt-cta",
        text: step.cta.label || "Open",
        attr: { type: "button", "data-wt-action": step.cta.action || "" },
      });
      ctaBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const view = this.view;
        const act = step.cta.action;
        this.stop(true);
        if (act === "open-bookmarks-export") view?.openBookmarksToolsMenu?.("exports");
        else if (act === "open-browser-clipper") view?.openSaveFromBrowserModal?.();
      });
    }

    if (step.do && !step.final) {
      const tryRow = card.createDiv({ cls: "at-wt-try", attr: { "aria-live": "polite" } });
      tryRow.createSpan({ cls: "at-wt-try-dot", attr: { "aria-hidden": "true" } });
      this.tryText = tryRow.createSpan({ cls: "at-wt-try-text", text: `Try it · ${step.do.hint || "Give it a go"}` });
      this.tryRow = tryRow;
    } else {
      this.tryRow = null;
    }

    if (step.choices && step.choices.length) {
      const s = this.plugin?.settings || {};
      const wrap = card.createDiv({ cls: "at-wt-choices" });
      for (const ch of step.choices) {
        const grp = wrap.createDiv({ cls: "at-wt-choice" });
        grp.createSpan({ cls: "at-wt-choice-lbl", text: ch.label });
        const seg = grp.createDiv({ cls: "at-wt-seg", attr: { role: "group", "aria-label": ch.label } });
        const cur = CORE.readWalkthroughChoice(s, ch.key);
        for (const [value, label] of ch.options) {
          const b = seg.createEl("button", {
            cls: `at-wt-chip${cur === value ? " is-active" : ""}`,
            text: label,
            attr: { type: "button", "aria-pressed": String(cur === value) },
          });
          b.addEventListener("click", async () => {
            CORE.applyWalkthroughChoice(s, ch.key, value);
            for (const sib of Array.from(seg.children)) {
              sib.toggleClass("is-active", sib === b);
              sib.setAttribute("aria-pressed", String(sib === b));
            }
            this.plugin?.playSound?.("click");
            await this.plugin?.saveSettings?.();
            this.plugin?.applyAtelierAppearance?.();
            await this.view?.render?.({ preserveScroll: true });
          });
        }
      }
    }

    const foot = card.createDiv({ cls: "at-wt-foot" });
    if (!step.final) {
      const skip = foot.createEl("button", { cls: "at-wt-link", text: "Skip", attr: { type: "button", "aria-label": "Skip tour" } });
      skip.addEventListener("click", () => this.stop(false));
    }
    const nav = foot.createDiv({ cls: "at-wt-nav" });
    if (this.idx > 0 && !step.final) {
      const back = nav.createEl("button", { cls: "at-wt-btn", text: "Back", attr: { type: "button" } });
      back.addEventListener("click", () => this.go(this.idx - 1));
    }
    const isLast = this.idx + 1 >= steps.length;
    const nextLabel = step.final ? "Done" : step.do ? "Skip step" : isLast ? "Finish" : "Next";
    const next = nav.createEl("button", {
      cls: `at-wt-btn${step.do && !step.final ? "" : " is-primary"}`,
      text: nextLabel,
      attr: { type: "button" },
    });
    next.addEventListener("click", () => (step.final ? this.stop(true) : this.go(this.idx + 1)));
    this.primaryBtn = next;
    card.removeClass("is-entering");
    void card.offsetWidth;
    card.addClass("is-entering");
    this.win.setTimeout(() => {
      if (this.el && !card.contains(this.doc.activeElement)) next.focus({ preventScroll: true });
    }, 30);
    this.follow(true);
  }

  // ---- interaction --------------------------------------------------------
  onEvent(e) {
    if (!this.el || this.doneThisStep) return;
    const step = this.steps()[this.idx];
    if (!step || !step.do || step.do.event === "none") return;
    if (this.card && this.card.contains(e.target)) return;
    const want = step.do.event === "focus" ? "focusin" : "click";
    if (e.type !== want) return;
    const el = this.resolve(step.target);
    if (!el || !(el === e.target || el.contains(e.target))) return;
    this.waitThenAdvance(step);
  }

  async waitThenAdvance(step) {
    const token = this.stepToken;
    if (step.do.until) {
      for (let k = 0; k < 30; k++) {
        await this.settle(100);
        if (token !== this.stepToken || !this.el) return;
        if (this.check(step.do.until, step)) break;
        if (k === 29) return;
      }
    } else {
      await this.settle(220);
    }
    this.succeed(token);
  }

  succeed(token) {
    if (token !== this.stepToken || !this.el || this.doneThisStep) return;
    this.doneThisStep = true;
    this.plugin?.playSound?.("complete");
    if (this.tryRow) {
      this.tryRow.addClass("is-done");
      if (this.tryText) this.tryText.setText("Nice — that's it.");
    }
    this.win.setTimeout(() => {
      if (token === this.stepToken && this.el) this.go(this.idx + 1);
    }, this.reduceMotion ? 350 : 750);
  }

  nudge() {
    if (!this.card) return;
    this.card.removeClass("is-nudge");
    void this.card.offsetWidth;
    this.card.addClass("is-nudge");
  }

  onKey(e) {
    if (!this.el) return;
    const t = e.target;
    const typing = t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
    if (e.key === "Escape" && !typing) {
      e.preventDefault();
      e.stopPropagation();
      this.stop(false);
      return;
    }
    const steps = this.steps();
    const isFinal = this.idx >= steps.length;
    const step = isFinal ? null : steps[this.idx];
    // Keyboard steps (chords) watch for their own outcome; poll briefly after any key.
    if (step && step.do && step.do.event === "none" && step.do.until) {
      if (e.key === "ArrowLeft" && !typing && this.idx > 0) {
        e.preventDefault();
        e.stopPropagation();
        this.go(this.idx - 1);
        return;
      }
      const token = this.stepToken;
      this.win.setTimeout(() => {
        if (this.check(step.do.until, step)) this.succeed(token);
      }, 450);
      return;
    }
    if (typing) return;
    if (e.key === "ArrowRight") {
      e.preventDefault();
      e.stopPropagation();
      if (isFinal) this.stop(true);
      else this.go(this.idx + 1);
    } else if (e.key === "ArrowLeft" && this.idx > 0) {
      e.preventDefault();
      e.stopPropagation();
      this.go(isFinal ? Math.max(0, steps.length - 1) : this.idx - 1);
    } else if (e.key === "Enter") {
      const isControl = t && (t.tagName === "BUTTON" || t.tagName === "A");
      if (isControl) return;
      e.preventDefault();
      e.stopPropagation();
      if (isFinal) this.stop(true);
      else this.go(this.idx + 1);
    }
  }

  // ---- geometry -------------------------------------------------------------
  follow(force = false) {
    if (!this.el || !this.card) return;
    const steps = this.steps();
    const step = this.idx < steps.length ? steps[this.idx] : null;
    const vw = this.win.innerWidth || 1280;
    const vh = this.win.innerHeight || 800;
    const target = step && step.target ? this.resolve(step.target) : null;
    let hole = null;
    if (target) {
      const r = target.getBoundingClientRect();
      const pad = 8;
      hole = {
        l: Math.max(4, r.left - pad),
        t: Math.max(4, r.top - pad),
        r: Math.min(vw - 4, r.right + pad),
        b: Math.min(vh - 4, r.bottom + pad),
      };
      if (hole.r - hole.l < 8 || hole.b - hole.t < 8) hole = null;
    }
    const key = hole ? `${hole.l|0},${hole.t|0},${hole.r|0},${hole.b|0},${vw},${vh}` : `none,${vw},${vh}`;
    if (!force && key === this._lastKey) return;
    this._lastKey = key;
    const [top, right, bottom, left] = this.shades;
    if (hole) {
      Object.assign(top.style, { left: "0px", top: "0px", width: `${vw}px`, height: `${hole.t}px` });
      Object.assign(bottom.style, { left: "0px", top: `${hole.b}px`, width: `${vw}px`, height: `${Math.max(0, vh - hole.b)}px` });
      Object.assign(left.style, { left: "0px", top: `${hole.t}px`, width: `${hole.l}px`, height: `${hole.b - hole.t}px` });
      Object.assign(right.style, { left: `${hole.r}px`, top: `${hole.t}px`, width: `${Math.max(0, vw - hole.r)}px`, height: `${hole.b - hole.t}px` });
      Object.assign(this.ring.style, { display: "block", left: `${hole.l}px`, top: `${hole.t}px`, width: `${hole.r - hole.l}px`, height: `${hole.b - hole.t}px` });
      this.ring.toggleClass("is-try", Boolean(step && step.do && !this.doneThisStep));
    } else {
      Object.assign(top.style, { left: "0px", top: "0px", width: `${vw}px`, height: `${vh}px` });
      for (const sh of [right, bottom, left]) Object.assign(sh.style, { width: "0px", height: "0px" });
      this.ring.style.display = "none";
    }
    this.place(hole, vw, vh);
  }

  place(hole, vw, vh) {
    const card = this.card;
    const narrow = vw < 640;
    card.toggleClass("is-sheet", narrow);
    if (narrow) {
      const inLowerHalf = hole && (hole.t + hole.b) / 2 > vh * 0.55;
      Object.assign(card.style, {
        left: "12px",
        right: "12px",
        width: "auto",
        top: inLowerHalf ? "12px" : "auto",
        bottom: inLowerHalf ? "auto" : "12px",
      });
      return;
    }
    const w = Math.min(372, vw - 32);
    card.style.width = `${w}px`;
    const h = Math.min(card.offsetHeight || 220, vh - 32);
    const step = this.steps()[this.idx] || {};
    const targetRect = hole ? { left: hole.l, top: hole.t, right: hole.r, bottom: hole.b, width: hole.r - hole.l, height: hole.b - hole.t } : null;
    let pos;
    if (typeof CORE !== "undefined" && typeof CORE.computeTourPopoverRect === "function") {
      pos = CORE.computeTourPopoverRect({
        targetRect,
        cardW: w,
        cardH: h,
        vw,
        vh,
        prefer: step.placement || "bottom",
        gap: 16,
        margin: 16,
        ringPad: 0,
      });
    } else {
      const left = Math.max(16, Math.min(vw - w - 16, (vw - w) / 2));
      const top = Math.max(16, Math.min(vh - h - 16, vh * 0.3 - h / 3));
      pos = { left: Math.round(left), top: Math.round(top), placement: "center" };
    }
    card.setAttribute("data-wt-placement", pos.placement || "center");
    Object.assign(card.style, { width: `${w}px`, left: `${pos.left}px`, top: `${pos.top}px`, right: "auto", bottom: "auto" });
  }
}

function startAtelierSpaceWalkthrough(view, spaceId) {
  if (!view || !CORE.hasSpaceWalkthrough(spaceId)) return null;
  const tour = new AtelierSpaceWalkthrough(view, spaceId);
  return tour.start() ? tour : null;
}

if (typeof CORE !== "undefined" && CORE) {
  CORE.startAtelierSpaceWalkthrough = startAtelierSpaceWalkthrough;
}
if (typeof AtelierStudioView !== "undefined" && AtelierStudioView.prototype) {
  AtelierStudioView.prototype.startSpaceWalkthrough = function (spaceId) {
    const id =
      spaceId ||
      (typeof CORE.resolveCanonicalSpaceId === "function" ? CORE.resolveCanonicalSpaceId(this.activeTab, this.calMode) : this.activeTab);
    return startAtelierSpaceWalkthrough(this, id);
  };
}
