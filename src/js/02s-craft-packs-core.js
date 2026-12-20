/* ==========================================================================
   PROFESSION & LIFE-STAGE CRAFT PACKS PURE CORE (02s-craft-packs-core.js)
   Auto-globbed after 02r via build.mjs. Pure zero-DOM, zero-Node, mobile-safe.
   6 Flagship Craft Packs x 3 Life-Stages (18 presets) composing existing
   Atelier primitives: Workspace Styles, Bento Catalog blueprints, clean
   plain-Markdown templates, Obsidian .base blueprints, habits, task lists,
   and safe starter-note planning (never overwrites existing notes).
   ========================================================================== */

(function extendCoreWithCraftPacks() {
  "use strict";

  function cloneVal(v) {
    if (v === null || v === undefined || typeof v !== "object") return v;
    if (Array.isArray(v)) return v.map((x) => cloneVal(x));
    const out = {};
    for (const [k, val] of Object.entries(v)) out[k] = cloneVal(val);
    return out;
  }

  function normPathKey(p) {
    return String(p || "").trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "").toLowerCase();
  }

  function yamlBase(properties, views) {
    const lines = ["properties:"];
    for (const [key, label] of properties) lines.push(`  ${key}:`, `    displayName: ${label}`);
    lines.push("views:");
    for (const v of views) {
      lines.push(`  - type: ${v.type}`, `    name: ${v.name}`, "    filters:", "      and:");
      for (const flt of v.filters) lines.push(`        - ${flt}`);
      lines.push("    order:");
      for (const col of v.order) lines.push(`      - ${col}`);
      if (v.sort) lines.push("    sort:", `      - property: ${v.sort.property}`, `        direction: ${v.sort.direction}`);
      if (v.type === "cards") {
        lines.push(`    cardSize: ${v.cardSize || 220}`);
        if (v.imageAspectRatio) lines.push(`    imageAspectRatio: ${v.imageAspectRatio}`);
        if (v.image) lines.push(`    image: ${v.image}`);
      }
    }
    return `${lines.join("\n")}\n`;
  }

  function mkTmpl(key, icon, name, sub, folder, fileName, type, fmPairs, bodyLines) {
    const fm = ["---", `type: ${type}`, ...fmPairs.map(([k, v]) => `${k}: ${v}`), "---", ""];
    return { key, icon, name, sub, folder, fileName, type, markdown: [...fm, ...bodyLines, ""].join("\n") };
  }

  const w = (id, type, label, badge, colSpan, rowSpan, config = {}) => ({ id, type, label, badge, colSpan, rowSpan, config });
  const stg = (id, label, summaryChip, focusMinutes, defaultCalendarMode, widgetBoost, styleOverrides = {}) => ({
    id, label, summaryChip, focusMinutes, defaultCalendarMode, widgetBoost, styleOverrides,
  });

  const CRAFT_PACKS = [
    {
      id: "medicine",
      name: "Medicine & Clinical",
      shortName: "Medicine",
      role: "Clinician · Med",
      icon: "stethoscope",
      baseStyle: "scholar",
      coverChip: "4:5 Linen",
      styleOverrides: {
        studioLabel: "Clinical",
        focusMinutes: 60,
        focusPresets: [40, 60, 90],
        defaultCalendarMode: "week",
        opticalCoverStyle: "editorial",
        opticalAspectPreset: "book",
        showHabits: true,
      },
      lifeStages: [
        stg("pre-clinical", "Pre-Clinical / USMLE", "60m blocks · Anki + Q-Bank", 60, "week", ["focus-timer", "habits", "books-reading"]),
        stg("rotations", "Rotations / Residency", "Call week · Pearls + Rounds", 40, "day", ["day-arc", "tasks", "quick-jot"]),
        stg("attending", "Attending / Research", "CME · Journal Club + Cases", 50, "month", ["books-reading", "bookmarks", "tasks"]),
      ],
      recommendedWidgets: [
        w("med-focus", "focus-timer", "Exam & Study Block", "60m block", 4, 2, { presetMinutes: 60 }),
        w("med-tasks", "tasks", "Study & Call Queue", "Study & Call", 6, 2, { scope: "today", maxItems: 6, showInlineAdd: true }),
        w("med-habits", "habits", "Daily Clinical Rhythm", "Anki · Q-Block", 5, 2, { showWeekStrip: true, hideCompleted: false }),
        w("med-books", "books-reading", "Texts & Guidelines", "PDFs · Refs", 7, 2, { mode: "reading", maxItems: 4 }),
        w("med-arc", "day-arc", "Shift & Rounds Arc", "Timeline", 12, 1, {}),
      ],
      starterTemplates: [
        mkTmpl("craft-med-pearl", "stethoscope", "Clinical Pearl (De-identified)", "No-PHI case takeaway & review", "assets/templates/Craft-Medicine", "Clinical Pearl Template.md", "case-pearl",
          [["specialty", "Internal Medicine"], ["presentation", ""], ["red_flags", ""], ["next_review", ""], ["status", "active"]],
          ["> [!warning] De-identified Learning Only — Never store patient names, DOB, MRN, or PHI.", "", "# Clinical Pearl", "", "## Presentation & Key Finding", "- ", "", "## Differential & Workup", "- ", "", "## Management & Takeaway", "- "]
        ),
        mkTmpl("craft-med-pico", "book", "Journal Club (PICO)", "Trial appraisal & clinical impact", "assets/templates/Craft-Medicine", "Journal Club PICO Template.md", "paper",
          [["specialty", ""], ["journal", ""], ["year", ""], ["status", "reading"]],
          ["# Journal Club — PICO Appraisal", "", "- **Population:** ", "- **Intervention:** ", "- **Comparison:** ", "- **Outcome:** ", "", "## Validity & Practice Change", "- "]
        ),
      ],
      starterBases: [
        {
          id: "med-pearls-base",
          name: "Clinical Pearls Base",
          path: "3-resources/Clinical-Pearls.base",
          content: yamlBase(
            [["specialty", "Specialty"], ["presentation", "Presentation"], ["red_flags", "Red Flags"], ["next_review", "Next Review"], ["status", "Status"]],
            [{ type: "table", name: "Clinical Pearls", filters: ['type == "case-pearl"'], order: ["file.name", "specialty", "presentation", "red_flags", "next_review"], sort: { property: "next_review", direction: "ASC" } }]
          ),
        },
        {
          id: "med-cme-base",
          name: "Procedures & CME Base",
          path: "3-resources/Procedures-CME.base",
          content: yamlBase(
            [["specialty", "Specialty"], ["credits", "CME Credits"], ["completed", "Date"], ["status", "Status"]],
            [{ type: "table", name: "Procedures & CME", filters: ['type == "cme"'], order: ["file.name", "specialty", "credits", "completed", "status"], sort: { property: "completed", direction: "DESC" } }]
          ),
        },
      ],
      starterHabits: [
        { title: "Anki Review Queue", cadence: "daily", timeOfDay: "morning", color: "#6fa68a" },
        { title: "Timed Q-Block", cadence: "daily", timeOfDay: "afternoon", color: "#d9844e" },
        { title: "Rounds Prep Notes", cadence: "daily", timeOfDay: "evening", color: "#6b96d6" },
      ],
      starterTaskLists: [
        { name: "Study & Call", path: "0-planning/Tasks/Study & Call.md", items: ["- [ ] Review high-yield pharmacology cards #study", "- [ ] Complete 40-question timed block #usmle"] },
      ],
    },
    {
      id: "law",
      name: "Law, Bar Prep & Counsel",
      shortName: "Law",
      role: "Attorney · Bar",
      icon: "scale",
      baseStyle: "writer",
      coverChip: "2:3 Swiss",
      styleOverrides: {
        studioLabel: "Matters",
        focusMinutes: 30,
        focusPresets: [18, 30, 50, 90],
        defaultCalendarMode: "week",
        opticalCoverStyle: "minimal",
        opticalAspectPreset: "book",
      },
      lifeStages: [
        stg("law-school", "Law School / 1L-3L", "IRAC briefs · Cold-call prep", 50, "week", ["books-reading", "tasks", "quick-jot"]),
        stg("bar-prep", "Bar Prep", "18m MBE · 30m MEE drills", 30, "day", ["focus-timer", "tasks", "schedule"]),
        stg("practice", "Practice / Litigation", "Docket · Filings & Hearings", 45, "week", ["schedule", "tasks", "bookmarks"]),
      ],
      recommendedWidgets: [
        w("law-schedule", "schedule", "Filings & Hearings", "Docket", 5, 2, {}),
        w("law-tasks", "tasks", "Deadlines & Filings", "#deadline", 7, 2, { scope: "today", maxItems: 6, showInlineAdd: true }),
        w("law-focus", "focus-timer", "MBE / MEE Timed Drill", "18m / 30m", 4, 2, { presetMinutes: 30 }),
        w("law-bookmarks", "bookmarks", "Statutes & Case Law", "Authorities", 8, 2, { maxItems: 6 }),
        w("law-jot", "quick-jot", "Call & Witness Notes", "Memo Pad", 5, 2, { style: "notebook", showComposer: true }),
      ],
      starterTemplates: [
        mkTmpl("craft-law-irac", "scale", "Case Brief (IRAC)", "Citation, issue, rule & holding", "assets/templates/Craft-Law", "Case Brief IRAC Template.md", "case-brief",
          [["citation", ""], ["court", ""], ["year", ""], ["subject", ""], ["holding", ""]],
          ["# Case Brief", "", "## Facts & Procedural Posture", "- ", "", "## Issue", "- ", "", "## Rule & Reasoning", "- ", "", "## Holding & Application", "- "]
        ),
        mkTmpl("craft-law-matter", "folder", "Matter Intake & Docket", "Jurisdiction, filings & strategy", "assets/templates/Craft-Law", "Matter Intake Template.md", "matter",
          [["docket_no", ""], ["jurisdiction", ""], ["stage", "discovery"], ["filing_deadline", ""], ["status", "active"]],
          ["# Matter Brief", "", "## Key Dates & Filing Deadlines", "- [ ] Confirm statutory deadline #deadline", "", "## Authorities & Strategy", "- "]
        ),
      ],
      starterBases: [
        {
          id: "law-docket-base",
          name: "Matters Docket Base",
          path: "1-projects/Matters-Docket.base",
          content: yamlBase(
            [["docket_no", "Docket #"], ["jurisdiction", "Jurisdiction"], ["stage", "Stage"], ["filing_deadline", "Filing Deadline"], ["status", "Status"]],
            [{ type: "table", name: "Active Docket", filters: ['type == "matter"'], order: ["file.name", "docket_no", "jurisdiction", "stage", "filing_deadline", "status"], sort: { property: "filing_deadline", direction: "ASC" } }]
          ),
        },
        {
          id: "law-briefs-base",
          name: "Case Briefs Base",
          path: "3-resources/Case-Briefs.base",
          content: yamlBase(
            [["citation", "Citation"], ["court", "Court"], ["year", "Year"], ["subject", "Subject"], ["holding", "Holding"]],
            [{ type: "table", name: "Case Briefs", filters: ['type == "case-brief"'], order: ["file.name", "citation", "court", "year", "subject", "holding"], sort: { property: "year", direction: "DESC" } }]
          ),
        },
      ],
      starterHabits: [
        { title: "Black-Letter Rule Drill", cadence: "daily", timeOfDay: "morning", color: "#c9a25e" },
        { title: "Docket & Deadline Audit", cadence: "daily", timeOfDay: "morning", color: "#d9844e" },
      ],
      starterTaskLists: [
        { name: "Filings & Deadlines", path: "0-planning/Tasks/Filings & Deadlines.md", items: ["- [ ] Verify upcoming court filing calendar #deadline", "- [ ] Draft rule synthesis outline #bar"] },
      ],
    },
    {
      id: "engineering",
      name: "Software & Builders",
      shortName: "Engineering",
      role: "Engineer · Ship",
      icon: "terminal",
      baseStyle: "builder",
      coverChip: "Auto · Clean",
      styleOverrides: {
        studioLabel: "Specs",
        focusMinutes: 45,
        focusPresets: [25, 45, 90],
        defaultCalendarMode: "week",
        opticalCoverStyle: "clean",
        opticalAspectPreset: "auto",
      },
      lifeStages: [
        stg("student-intern", "Student / Intern", "Projects · Algo + Notes", 25, "tasks", ["tasks", "focus-timer", "quick-jot"]),
        stg("ic-shipping", "IC / Shipping", "45m sprint · PRs + Specs", 45, "week", ["tasks", "schedule", "bookmarks"]),
        stg("staff-architect", "Staff / Architect", "ADRs · RFCs + Systems", 90, "week", ["schedule", "bookmarks", "homelab-vitals"]),
      ],
      recommendedWidgets: [
        w("eng-tasks", "tasks", "Sprint Queue", "Compact", 7, 2, { scope: "today", maxItems: 7, showInlineAdd: true }),
        w("eng-schedule", "schedule", "Deep-Work Timeblocks", "Week", 5, 2, {}),
        w("eng-focus", "focus-timer", "Deep Code Sprint", "45m / 90m", 4, 2, { presetMinutes: 45 }),
        w("eng-bookmarks", "bookmarks", "RFCs, Docs & Specs", "Links", 8, 2, { maxItems: 6 }),
        w("eng-jot", "quick-jot", "Engineering Dev Log", "Scratchpad", 5, 2, { style: "quiet", showComposer: true }),
      ],
      starterTemplates: [
        mkTmpl("craft-eng-adr", "terminal", "ADR Decision Record", "Context, decision & tradeoffs", "assets/templates/Craft-Engineering", "ADR Decision Template.md", "adr",
          [["status", "proposed"], ["system", ""], ["owner", ""], ["decided", ""]],
          ["# ADR: Decision Title", "", "## Context", "- ", "", "## Decision", "- ", "", "## Consequences & Rollback", "- "]
        ),
        mkTmpl("craft-eng-postmortem", "activity", "Incident Postmortem (5-Whys)", "Blameless timeline & follow-ups", "assets/templates/Craft-Engineering", "Incident Postmortem Template.md", "postmortem",
          [["severity", "sev2"], ["service", ""], ["date", ""], ["status", "open"]],
          ["# Incident Postmortem", "", "## Impact & Timeline", "- ", "", "## Root Cause (5 Whys)", "1. ", "", "## Action Items", "- [ ] Add regression test & alert #incident"]
        ),
      ],
      starterBases: [
        {
          id: "eng-adr-base",
          name: "Architecture ADRs Base",
          path: "1-projects/Architecture-ADRs.base",
          content: yamlBase(
            [["status", "Status"], ["system", "System"], ["owner", "Owner"], ["decided", "Decided"]],
            [{ type: "table", name: "Architecture ADRs", filters: ['type == "adr"'], order: ["file.name", "status", "system", "owner", "decided"], sort: { property: "decided", direction: "DESC" } }]
          ),
        },
        {
          id: "eng-release-base",
          name: "Shipped Releases Base",
          path: "1-projects/Release-Ledger.base",
          content: yamlBase(
            [["version", "Version"], ["repo", "Repo"], ["shipped", "Shipped"], ["impact", "Impact"]],
            [{ type: "table", name: "Shipped Releases", filters: ['type == "release"'], order: ["file.name", "version", "repo", "shipped", "impact"], sort: { property: "shipped", direction: "DESC" } }]
          ),
        },
      ],
      starterHabits: [
        { title: "Protected 90m Deep Build", cadence: "daily", timeOfDay: "morning", color: "#d9844e" },
        { title: "Inbox & PR Triage", cadence: "daily", timeOfDay: "afternoon", color: "#6b96d6" },
      ],
      starterTaskLists: [
        { name: "Sprint", path: "0-planning/Tasks/Sprint.md", items: ["- [ ] Write RFC / ADR for current milestone #spec", "- [ ] Review open PRs & test failures #ship"] },
      ],
    },
    {
      id: "filmmaking",
      name: "Film & Creative Direction",
      shortName: "Filmmaking",
      role: "Director · Film",
      icon: "clapperboard",
      baseStyle: "creator",
      coverChip: "2.39:1 Film Glow",
      styleOverrides: {
        studioLabel: "Production",
        focusMinutes: 45,
        focusPresets: [25, 45, 90],
        defaultCalendarMode: "tasks",
        opticalCoverStyle: "halation",
        opticalAspectPreset: "cinema",
        galleryLayout: "cinema",
      },
      lifeStages: [
        stg("pre-production", "Pre-Production", "Treatments · Moodboard + Slate", 45, "tasks", ["content-pipeline", "gallery-pinboard", "quick-jot"]),
        stg("production-set", "Production / Set", "Call sheets · Shotlists + Gear", 30, "day", ["schedule", "tasks", "day-arc"]),
        stg("post-release", "Post / Release", "Edit · Color + Delivery", 60, "week", ["content-pipeline", "tasks", "focus-timer"]),
      ],
      recommendedWidgets: [
        w("film-slate", "content-pipeline", "Production Slate", "Cards", 12, 2, { maxItems: 6, showChannels: true }),
        w("film-moodboard", "gallery-pinboard", "Visual Lookbook", "2.39:1 Cinema", 5, 2, { maxItems: 6, columns: 2 }),
        w("film-tasks", "tasks", "Pre-Prod & Edit Checklist", "Production", 7, 2, { scope: "today", maxItems: 5, showInlineAdd: true }),
        w("film-schedule", "schedule", "Shoot & Delivery Dates", "Schedule", 5, 2, {}),
        w("film-jot", "quick-jot", "Shot & Visual Ideas", "Beat Sheet", 7, 2, { style: "rail", showComposer: true }),
      ],
      starterTemplates: [
        mkTmpl("craft-film-treatment", "clapperboard", "Treatment & Lookbook", "Logline, visual tone & camera pkg", "assets/templates/Craft-Filmmaking", "Treatment Lookbook Template.md", "script",
          [["stage", "pre-production"], ["aspect", "2.39:1"], ["camera_pkg", ""], ["shoot_date", ""], ["status", "scripting"]],
          ["# Film Treatment", "", "## Logline & Emotional Core", "- ", "", "## Visual Language, Lenses & Palette", "- ", "", "## Key Scenes & Beats", "1. "]
        ),
        mkTmpl("craft-film-shotlist", "image", "Scene Shotlist & Call Sheet", "Lenses, movement & lighting notes", "assets/templates/Craft-Filmmaking", "Scene Shotlist Template.md", "shotlist",
          [["scene", ""], ["lens_mm", "35mm"], ["movement", "static"], ["lighting", "practical"], ["take_select", ""]],
          ["# Scene Shotlist", "", "| Shot | Framing | Lens | Movement | Lighting Notes |", "|---|---|---|---|---|", "| 1A | Wide | 24mm | Dolly in | Key 3/4 soft |"]
        ),
      ],
      starterBases: [
        {
          id: "film-slate-base",
          name: "Production Slate Base",
          path: "1-projects/Production-Slate.base",
          content: yamlBase(
            [["stage", "Stage"], ["shoot_date", "Shoot Date"], ["aspect", "Aspect"], ["camera_pkg", "Camera Pkg"], ["status", "Status"]],
            [{ type: "cards", name: "Production Slate", filters: ['type == "script"'], order: ["file.name", "stage", "shoot_date", "aspect", "status"], sort: { property: "shoot_date", direction: "ASC" }, cardSize: 240, imageAspectRatio: 0.42, image: "note.cover" }]
          ),
        },
        {
          id: "film-shotlist-base",
          name: "Shotlist Table Base",
          path: "1-projects/Shotlist-Ledger.base",
          content: yamlBase(
            [["scene", "Scene"], ["lens_mm", "Lens"], ["movement", "Movement"], ["lighting", "Lighting"], ["take_select", "Select"]],
            [{ type: "table", name: "Shotlist Table", filters: ['type == "shotlist"'], order: ["file.name", "scene", "lens_mm", "movement", "lighting", "take_select"] }]
          ),
        },
      ],
      starterHabits: [
        { title: "Study 1 Frame / Lighting Setup", cadence: "daily", timeOfDay: "morning", color: "#d9844e" },
        { title: "Cut or Script 30m", cadence: "daily", timeOfDay: "afternoon", color: "#c9a25e" },
      ],
      starterTaskLists: [
        { name: "Pre-Production", path: "0-planning/Tasks/Pre-Production.md", items: ["- [ ] Lock location references & lighting plot #film", "- [ ] Finalize camera & audio gear checklist #set"] },
      ],
    },
    {
      id: "music",
      name: "Music & Audio Production",
      shortName: "Music",
      role: "Producer · Artist",
      icon: "music",
      baseStyle: "creator",
      coverChip: "1:1 Vinyl",
      styleOverrides: {
        studioLabel: "Releases",
        focusMinutes: 45,
        focusPresets: [20, 45, 60],
        defaultCalendarMode: "tasks",
        opticalCoverStyle: "halation",
        opticalAspectPreset: "square",
        showHabits: true,
      },
      lifeStages: [
        stg("songwriting-practice", "Songwriting / Practice", "Lyrics · Ear training + 8 bars", 25, "tasks", ["quick-jot", "habits", "focus-timer"]),
        stg("recording-mixing", "Recording / Mixing", "45m ear-break · Mix revisions", 45, "day", ["content-pipeline", "focus-timer", "tasks"]),
        stg("release-tour", "Release / Tour", "Distro · Artwork + Rollout", 45, "month", ["content-pipeline", "gallery-pinboard", "schedule"]),
      ],
      recommendedWidgets: [
        w("mus-releases", "content-pipeline", "Release Pipeline", "Demo → Master", 12, 2, { maxItems: 6 }),
        w("mus-jot", "quick-jot", "Lyrics, Chords & Hooks", "Notebook", 7, 2, { style: "notebook", showComposer: true }),
        w("mus-art", "gallery-pinboard", "Cover Art & Sleeves", "1:1 Vinyl", 5, 2, { maxItems: 6, columns: 3 }),
        w("mus-habits", "habits", "Daily Practice Log", "Practice · Ears", 5, 2, { showWeekStrip: true }),
        w("mus-focus", "focus-timer", "Ear-Fatigue Session Timer", "45m mix", 4, 2, { presetMinutes: 45 }),
      ],
      starterTemplates: [
        mkTmpl("craft-music-song", "music", "Song & Arrangement Sheet", "BPM, key, structure & mix notes", "assets/templates/Craft-Music", "Song Arrangement Template.md", "track",
          [["bpm", "118"], ["musical_key", "A minor"], ["stage", "demo"], ["mix_rev", "v1"], ["release_date", ""]],
          ["# Track Sheet", "", "## Arrangement & Lyrics", "- **Verse 1:** ", "- **Chorus:** ", "", "## Mix Revision Notes", "- [ ] Check mono compatibility & sub balance #mix"]
        ),
        mkTmpl("craft-music-recall", "sliders", "Session & Patch Recall", "Synth bank, mic chain & settings", "assets/templates/Craft-Music", "Session Patch Recall Template.md", "patch",
          [["instrument", ""], ["bank", ""], ["character", "warm"], ["used_in", ""]],
          ["# Patch & Signal Chain", "", "- **Chain:** ", "- **Notes:** "]
        ),
      ],
      starterBases: [
        {
          id: "mus-catalog-base",
          name: "Release Catalog Base",
          path: "1-projects/Release-Catalog.base",
          content: yamlBase(
            [["bpm", "BPM"], ["musical_key", "Key"], ["stage", "Stage"], ["mix_rev", "Mix Rev"], ["release_date", "Release Date"]],
            [{ type: "cards", name: "Release Catalog", filters: ['type == "track"'], order: ["file.name", "bpm", "musical_key", "stage", "mix_rev", "release_date"], sort: { property: "release_date", direction: "ASC" }, cardSize: 210, imageAspectRatio: 1, image: "note.cover" }]
          ),
        },
        {
          id: "mus-patch-base",
          name: "Patch & Gear Log Base",
          path: "3-resources/Patch-Gear-Log.base",
          content: yamlBase(
            [["instrument", "Instrument"], ["bank", "Bank"], ["character", "Character"], ["used_in", "Used In"]],
            [{ type: "table", name: "Patches & Gear", filters: ['type == "patch"'], order: ["file.name", "instrument", "bank", "character", "used_in"] }]
          ),
        },
      ],
      starterHabits: [
        { title: "Instrument / Ear Training", cadence: "daily", timeOfDay: "morning", color: "#b382c8" },
        { title: "Finish 8 Bars", cadence: "daily", timeOfDay: "afternoon", color: "#d9844e" },
      ],
      starterTaskLists: [
        { name: "Studio Sessions", path: "0-planning/Tasks/Studio Sessions.md", items: ["- [ ] Bounce reference mix & log car-test notes #mix", "- [ ] Prepare masters, ISRC & cover art #release"] },
      ],
    },
    {
      id: "grad-phd",
      name: "Students, Grad & PhD",
      shortName: "Grad & PhD",
      role: "Research · Thesis",
      icon: "graduation-cap",
      baseStyle: "scholar",
      coverChip: "4:5 Editorial",
      styleOverrides: {
        studioLabel: "Thesis",
        focusMinutes: 50,
        focusPresets: [25, 50, 90],
        defaultCalendarMode: "month",
        opticalCoverStyle: "editorial",
        opticalAspectPreset: "book",
      },
      lifeStages: [
        stg("coursework-quals", "Coursework / Quals", "Exams · Assignments + Lectures", 50, "month", ["schedule", "tasks", "books-reading"]),
        stg("research-lab", "Research / Lab", "Papers · Literature + Advisor", 50, "week", ["books-reading", "bookmarks", "quick-jot"]),
        stg("dissertation-defense", "Dissertation / Defense", "Chapters · Daily word cadence", 90, "week", ["focus-timer", "books-reading", "resurface"]),
      ],
      recommendedWidgets: [
        w("acad-books", "books-reading", "Papers & Monographs", "Literature", 7, 2, { mode: "reading", maxItems: 5 }),
        w("acad-schedule", "schedule", "Exams & Deadlines", "Month", 5, 2, {}),
        w("acad-tasks", "tasks", "Coursework & Lab Queue", "Deadlines", 6, 2, { scope: "today", maxItems: 6, showInlineAdd: true }),
        w("acad-bookmarks", "bookmarks", "arXiv & Scholar Links", "Citations", 6, 2, { maxItems: 6 }),
        w("acad-jot", "quick-jot", "Lecture & Advisor Notes", "Seminar Log", 5, 2, { style: "notebook", showComposer: true }),
      ],
      starterTemplates: [
        mkTmpl("craft-acad-paper", "graduation-cap", "Literature Note (Cornell)", "Authors, methodology & thesis link", "assets/templates/Craft-Academia", "Literature Note Template.md", "paper",
          [["authors", ""], ["year", ""], ["venue", ""], ["methodology", ""], ["thesis_chapter", ""], ["status", "reading"]],
          ["# Literature Note", "", "## Research Question & Claim", "- ", "", "## Methods & Evidence", "- ", "", "## Critique & Relevance to Thesis", "- "]
        ),
        mkTmpl("craft-acad-chapter", "book", "Thesis Chapter Outline", "Argument arc, citations & revisions", "assets/templates/Craft-Academia", "Thesis Chapter Template.md", "chapter",
          [["thesis_chapter", "Chapter 1"], ["advisor_review", "pending"], ["status", "drafting"]],
          ["# Chapter Outline", "", "## Core Argument", "- ", "", "## Sections & Open Questions", "- [ ] Synthesize key literature matrix entries #thesis"]
        ),
      ],
      starterBases: [
        {
          id: "acad-lit-base",
          name: "Literature Matrix Base",
          path: "3-resources/Literature-Matrix.base",
          content: yamlBase(
            [["authors", "Authors"], ["year", "Year"], ["venue", "Venue"], ["methodology", "Methodology"], ["thesis_chapter", "Chapter"], ["status", "Status"]],
            [{ type: "table", name: "Literature Matrix", filters: ['type == "paper"'], order: ["file.name", "authors", "year", "venue", "methodology", "thesis_chapter", "status"], sort: { property: "year", direction: "DESC" } }]
          ),
        },
        {
          id: "acad-courses-base",
          name: "Course Assignments Base",
          path: "0-planning/Course-Assignments.base",
          content: yamlBase(
            [["course", "Course"], ["weight_pct", "Weight %"], ["due", "Due"], ["grade", "Grade"]],
            [{ type: "table", name: "Assignments", filters: ['type == "assignment"'], order: ["file.name", "course", "weight_pct", "due", "grade"], sort: { property: "due", direction: "ASC" } }]
          ),
        },
      ],
      starterHabits: [
        { title: "Read & Annotate 1 Paper", cadence: "daily", timeOfDay: "morning", color: "#6b96d6" },
        { title: "Write 500 Thesis Words", cadence: "daily", timeOfDay: "afternoon", color: "#d9844e" },
      ],
      starterTaskLists: [
        { name: "Coursework & Research", path: "0-planning/Tasks/Coursework & Research.md", items: ["- [ ] Annotate seminar readings & extract key quotes #research", "- [ ] Prepare weekly advisor update agenda #thesis"] },
      ],
    },
  ];

  const CRAFT_PACKS_BY_ID = {};
  for (const pack of CRAFT_PACKS) CRAFT_PACKS_BY_ID[pack.id] = pack;
  CRAFT_PACKS_BY_ID.academia = CRAFT_PACKS_BY_ID["grad-phd"];

  function getCraftPack(packId) {
    const key = String(packId || "").trim().toLowerCase();
    return CRAFT_PACKS_BY_ID[key] || null;
  }

  function getCraftPackStage(packId, stageId = "") {
    const pack = getCraftPack(packId);
    if (!pack) return null;
    const stages = Array.isArray(pack.lifeStages) ? pack.lifeStages : [];
    if (stages.length === 0) return { pack, stage: null };
    const cleanStage = String(stageId || "").trim().toLowerCase();
    const hit = stages.find((st) => st.id === cleanStage) || stages[0];
    return { pack, stage: hit };
  }

  function resolveCraftPackOverrides(packId, stageId = "") {
    const pair = getCraftPackStage(packId, stageId);
    if (!pair) return null;
    const { pack, stage } = pair;
    const merged = Object.assign({}, cloneVal(pack.styleOverrides || {}));
    if (stage) {
      if (Number.isFinite(Number(stage.focusMinutes))) merged.focusMinutes = Number(stage.focusMinutes);
      if (stage.defaultCalendarMode) merged.defaultCalendarMode = stage.defaultCalendarMode;
      if (stage.styleOverrides && typeof stage.styleOverrides === "object") Object.assign(merged, cloneVal(stage.styleOverrides));
    }
    return { pack, stage, overrides: merged };
  }

  function getCraftPackRecommendedWidgets(packId, stageId = "") {
    const pair = getCraftPackStage(packId, stageId);
    if (!pair) return [];
    const { pack, stage } = pair;
    const list = cloneVal(pack.recommendedWidgets || []);
    const boost = Array.isArray(stage?.widgetBoost) ? stage.widgetBoost : [];
    if (boost.length === 0) return list;
    return list.sort((a, b) => {
      const ia = boost.indexOf(a.type);
      const ib = boost.indexOf(b.type);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
  }

  function getCraftPackTemplates(packId, stageId = "") {
    const pair = getCraftPackStage(packId, stageId);
    if (!pair) return [];
    return cloneVal(pair.pack.starterTemplates || []);
  }

  function planCraftPackScaffold(packId, stageId = "", existingPaths = []) {
    const pair = getCraftPackStage(packId, stageId);
    if (!pair) {
      return { packId: "", stageId: "", packName: "", stageLabel: "", items: [], toCreateCount: 0, existingCount: 0 };
    }
    const { pack, stage } = pair;
    const existingSet = new Set();
    const iter = existingPaths instanceof Set ? existingPaths : Array.isArray(existingPaths) ? existingPaths : [];
    for (const p of iter) {
      const k = normPathKey(p);
      if (k) existingSet.add(k);
    }

    const items = [];
    for (const b of pack.starterBases || []) {
      const cleanPath = String(b.path || "").replace(/^\/+/, "");
      items.push({
        id: b.id,
        kind: "base",
        label: b.name,
        path: cleanPath,
        status: existingSet.has(normPathKey(cleanPath)) ? "exists" : "create",
        content: String(b.content || ""),
      });
    }
    for (const t of pack.starterTemplates || []) {
      const cleanPath = `${String(t.folder || "assets/templates").replace(/^\/+|\/+$/g, "")}/${t.fileName}`;
      items.push({
        id: t.key,
        kind: "template",
        label: t.name,
        path: cleanPath,
        status: existingSet.has(normPathKey(cleanPath)) ? "exists" : "create",
        content: String(t.markdown || ""),
      });
    }
    for (const tl of pack.starterTaskLists || []) {
      const cleanPath = String(tl.path || "").replace(/^\/+/, "");
      const md = ["---", "type: task-list", `craft_pack: ${pack.id}`, "---", "", `# ${tl.name}`, "", ...(tl.items || []), ""].join("\n");
      items.push({
        id: `tasks-${normPathKey(tl.name)}`,
        kind: "task-list",
        label: `${tl.name} Tasks`,
        path: cleanPath,
        status: existingSet.has(normPathKey(cleanPath)) ? "exists" : "create",
        content: md,
      });
    }

    const toCreateCount = items.filter((i) => i.status === "create").length;
    return {
      packId: pack.id,
      stageId: stage ? stage.id : "",
      packName: pack.name,
      stageLabel: stage ? stage.label : "",
      items,
      toCreateCount,
      existingCount: items.length - toCreateCount,
    };
  }

  if (typeof CORE !== "undefined" && CORE) {
    Object.assign(CORE, {
      CRAFT_PACKS,
      CRAFT_PACKS_BY_ID,
      getCraftPack,
      getCraftPackStage,
      resolveCraftPackOverrides,
      getCraftPackRecommendedWidgets,
      getCraftPackTemplates,
      planCraftPackScaffold,
    });
  }
})();
