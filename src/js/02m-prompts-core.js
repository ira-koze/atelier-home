/* ==========================================================================
   LIVING PROMPT LIBRARY & BACKLOG PURE CORE (02m-prompts-core.js)
   Auto-globbed right after 02l-daily-core.js via build.mjs.
   Pure, deterministic, zero-DOM / zero-Node prompt curation & rotation engine:
   - 90 curated editorial prompts across 9 categories (zero fluff)
   - Plain Markdown round-trip (`0-planning/Prompts.md`) with 3 sections:
     Fresh Queue, Custom Prompts, Backlog
   - Context-aware deterministic selection per (kind, dateStr, hour, offset)
   - Non-repeating usage rotation ([used::YYYY-MM-DD]) with Fresh Queue promotion
   ========================================================================== */

(function extendCoreWithPrompts() {
  const PROMPT_LIBRARY_PATH = "0-planning/Prompts.md";
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  const PROMPT_CATEGORIES = [
    "any",
    "morning",
    "evening",
    "weekly",
    "project",
    "goal",
    "area",
    "stoic",
    "craft",
    "creative",
  ];

  const VALID_CATEGORIES = new Set([
    ...PROMPT_CATEGORIES,
    "daily",
    "monthly",
    "quarterly",
    "yearly",
  ]);

  const DEFAULT_PROMPT_BACKLOG = [
    // Morning (10)
    { id: "morning-01", category: "morning", text: "What single piece of work would make today feel earned?" },
    { id: "morning-02", category: "morning", text: "What am I quietly tempted to postpone until afternoon?" },
    { id: "morning-03", category: "morning", text: "Where does my sharpest ninety minutes belong first?" },
    { id: "morning-04", category: "morning", text: "What noise can stay unopened until noon?" },
    { id: "morning-05", category: "morning", text: "If today had only two hours of work, what survives?" },
    { id: "morning-06", category: "morning", text: "What small friction can I clear before momentum starts?" },
    { id: "morning-07", category: "morning", text: "What would I rather have finished than still be thinking about?" },
    { id: "morning-08", category: "morning", text: "Who deserves my unhurried attention today?" },
    { id: "morning-09", category: "morning", text: "What looks urgent right now that won't matter by Friday?" },
    { id: "morning-10", category: "morning", text: "What standard am I refusing to lower today?" },

    // Evening (10)
    { id: "evening-01", category: "evening", text: "What actually moved forward today, beneath all the motion?" },
    { id: "evening-02", category: "evening", text: "Which quiet moment from today is worth keeping?" },
    { id: "evening-03", category: "evening", text: "Where did friction creep in, and what caused it?" },
    { id: "evening-04", category: "evening", text: "What gave me energy today, and what quietly drained it?" },
    { id: "evening-05", category: "evening", text: "What did I learn today that changes how I work tomorrow?" },
    { id: "evening-06", category: "evening", text: "What unfinished thread can I leave cleanly on the page tonight?" },
    { id: "evening-07", category: "evening", text: "Where was I fully present today, and where did I drift?" },
    { id: "evening-08", category: "evening", text: "What small decision today made tomorrow easier?" },
    { id: "evening-09", category: "evening", text: "What surprised me or broke an assumption today?" },
    { id: "evening-10", category: "evening", text: "What is the exact first move when I sit down tomorrow?" },

    // Weekly (10)
    { id: "weekly-01", category: "weekly", text: "What actually changed this week that will still matter in a month?" },
    { id: "weekly-02", category: "weekly", text: "Where did my calendar contradict what I claim matters most?" },
    { id: "weekly-03", category: "weekly", text: "Which recurring friction showed up twice this week?" },
    { id: "weekly-04", category: "weekly", text: "What did I carry all week that should have been dropped Monday?" },
    { id: "weekly-05", category: "weekly", text: "What conversation or piece of reading lingered longest this week?" },
    { id: "weekly-06", category: "weekly", text: "If I repeat this exact week ten times, where do I end up?" },
    { id: "weekly-07", category: "weekly", text: "What deserves subtraction before next week begins?" },
    { id: "weekly-08", category: "weekly", text: "Which work this week felt alive, and which felt like maintenance?" },
    { id: "weekly-09", category: "weekly", text: "What promise to myself went kept, and which quietly slipped?" },
    { id: "weekly-10", category: "weekly", text: "What one bet would make next week unmistakably worthwhile?" },

    // Project (10)
    { id: "project-01", category: "project", text: "What is the real bottleneck right now — not the convenient one?" },
    { id: "project-02", category: "project", text: "What can I cut from this scope without weakening the core?" },
    { id: "project-03", category: "project", text: "What decision am I leaving vague that is slowing everything downstream?" },
    { id: "project-04", category: "project", text: "If this had to ship in half the time, what stays?" },
    { id: "project-05", category: "project", text: "What assumption in this project hasn't been tested against reality yet?" },
    { id: "project-06", category: "project", text: "What would make this feel unmistakably finished, not merely acceptable?" },
    { id: "project-07", category: "project", text: "Where am I polishing edges while avoiding the hardest piece?" },
    { id: "project-08", category: "project", text: "What single next step unblocks the next three?" },
    { id: "project-09", category: "project", text: "What part of this work am I making harder than it needs to be?" },
    { id: "project-10", category: "project", text: "What will I wish I had documented here a month from now?" },

    // Goal (10)
    { id: "goal-01", category: "goal", text: "Is my current weekly rhythm actually capable of reaching this?" },
    { id: "goal-02", category: "goal", text: "What am I willing to give up to make room for this goal?" },
    { id: "goal-03", category: "goal", text: "What would real progress look like thirty days from now?" },
    { id: "goal-04", category: "goal", text: "Am I still pursuing this for myself, or out of inertia?" },
    { id: "goal-05", category: "goal", text: "What is the smallest honest signal that this is working?" },
    { id: "goal-06", category: "goal", text: "Which habit, done quietly every week, makes this goal inevitable?" },
    { id: "goal-07", category: "goal", text: "What excuse keeps dressing itself up as a reasonable delay?" },
    { id: "goal-08", category: "goal", text: "If I started from scratch today, would I still choose this target?" },
    { id: "goal-09", category: "goal", text: "What skill or constraint stands between effort and breakthrough here?" },
    { id: "goal-10", category: "goal", text: "Who has already solved a harder version of this, and what did they do?" },

    // Area (10)
    { id: "area-01", category: "area", text: "What standard in this area has quietly drifted without my noticing?" },
    { id: "area-02", category: "area", text: "What small maintenance ritual here prevents bigger emergencies later?" },
    { id: "area-03", category: "area", text: "Where is this area asking for steady care rather than heroic bursts?" },
    { id: "area-04", category: "area", text: "What in this area is working smoothly enough to leave alone?" },
    { id: "area-05", category: "area", text: "What low-grade annoyance here have I normalized for too long?" },
    { id: "area-06", category: "area", text: "How does neglect in this area spill into the rest of my life?" },
    { id: "area-07", category: "area", text: "What environment change would make the right behavior effortless here?" },
    { id: "area-08", category: "area", text: "What would quietly excellent look like in this area this season?" },
    { id: "area-09", category: "area", text: "What boundary needs reinforcing to keep this area healthy?" },
    { id: "area-10", category: "area", text: "What neglected relationship, system, or routine here needs one honest check-in?" },

    // Stoic (10)
    { id: "stoic-01", category: "stoic", text: "What part of this is actually within my control right now?" },
    { id: "stoic-02", category: "stoic", text: "What am I magnifying in imagination that is smaller in reality?" },
    { id: "stoic-03", category: "stoic", text: "How would I advise a close friend facing this exact situation?" },
    { id: "stoic-04", category: "stoic", text: "What inconvenience today can I meet with stillness instead of resistance?" },
    { id: "stoic-05", category: "stoic", text: "Where am I chasing approval when quiet integrity is enough?" },
    { id: "stoic-06", category: "stoic", text: "What would this problem look like five years from now?" },
    { id: "stoic-07", category: "stoic", text: "What truth am I softening because it asks something uncomfortable of me?" },
    { id: "stoic-08", category: "stoic", text: "Where am I confusing motion with progress, or speed with direction?" },
    { id: "stoic-09", category: "stoic", text: "What already belongs to me today that I once hoped for?" },
    { id: "stoic-10", category: "stoic", text: "If I act with patience here instead of urgency, what opens up?" },

    // Craft (10)
    { id: "craft-01", category: "craft", text: "What subtle detail did I notice today that most people walk past?" },
    { id: "craft-02", category: "craft", text: "Where did I trade taste for speed, and was it worth it?" },
    { id: "craft-03", category: "craft", text: "What technique or fundamental needs slow, deliberate repetition right now?" },
    { id: "craft-04", category: "craft", text: "Whose work raised my bar recently, and what specifically made it great?" },
    { id: "craft-05", category: "craft", text: "What did I delete or simplify today that made the whole thing stronger?" },
    { id: "craft-06", category: "craft", text: "Where am I relying on tools when sharper thinking is what's missing?" },
    { id: "craft-07", category: "craft", text: "What rough draft or experiment deserves to exist before I judge it?" },
    { id: "craft-08", category: "craft", text: "What feels effortless now that felt awkward a year ago?" },
    { id: "craft-09", category: "craft", text: "What part of my process has grown needlessly complicated?" },
    { id: "craft-10", category: "craft", text: "What would I make if nobody saw the process, only the result?" },

    // Creative (10)
    { id: "creative-01", category: "creative", text: "What half-formed idea keeps returning even when I don't chase it?" },
    { id: "creative-02", category: "creative", text: "What two unrelated things I saw recently secretly belong together?" },
    { id: "creative-03", category: "creative", text: "What question am I genuinely curious about, with no immediate utility?" },
    { id: "creative-04", category: "creative", text: "What constraint would make this problem more interesting instead of harder?" },
    { id: "creative-05", category: "creative", text: "What piece of work do I wish existed that nobody has made yet?" },
    { id: "creative-06", category: "creative", text: "What would the opposite of my first instinct look like here?" },
    { id: "creative-07", category: "creative", text: "What observation from ordinary life today deserves a short note?" },
    { id: "creative-08", category: "creative", text: "What am I consuming too much of that is crowding out my own voice?" },
    { id: "creative-09", category: "creative", text: "If I treated this as a playful study instead of a performance, what changes?" },
    { id: "creative-10", category: "creative", text: "What story, image, or phrase from this week still holds heat?" },
  ];

  const STARTER_CUSTOM_PROMPTS = [
    { text: "What deserves my unhurried best before the day gets loud?", category: "morning" },
    { text: "What shifted my thinking today — even slightly?", category: "evening" },
    { text: "What quiet detail is worth carrying forward from this week?", category: "weekly" },
    { text: "What is the simplest honest move right now?", category: "any" },
  ];

  const KIND_PROFILES = {
    daily_morning: {
      primary: ["morning", "daily", "any"],
      companion: ["stoic", "craft", "creative"],
      secondary: ["evening"],
    },
    daily_evening: {
      primary: ["evening", "daily", "any"],
      companion: ["stoic", "craft", "creative"],
      secondary: ["morning"],
    },
    weekly: {
      primary: ["weekly", "any"],
      companion: ["stoic", "craft", "goal"],
      secondary: ["evening", "project", "creative"],
    },
    monthly: {
      primary: ["monthly", "weekly", "any"],
      companion: ["goal", "area", "stoic"],
      secondary: ["project", "craft", "creative"],
    },
    quarterly: {
      primary: ["quarterly", "goal", "weekly", "any"],
      companion: ["area", "stoic", "craft"],
      secondary: ["project", "creative"],
    },
    yearly: {
      primary: ["yearly", "goal", "area", "any"],
      companion: ["stoic", "weekly", "creative"],
      secondary: ["craft", "project"],
    },
    project: {
      primary: ["project", "any"],
      companion: ["craft", "creative"],
      secondary: ["stoic", "goal", "weekly"],
    },
    goal: {
      primary: ["goal", "any"],
      companion: ["stoic", "project", "area"],
      secondary: ["weekly", "craft", "creative"],
    },
    area: {
      primary: ["area", "any"],
      companion: ["stoic", "craft", "goal"],
      secondary: ["weekly", "creative", "project"],
    },
  };

  function formatIsoUtcToday() {
    const dt = new Date();
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function resolveIsoDate(raw = "") {
    const clean = String(raw || "").trim();
    return ISO_DATE_RE.test(clean) ? clean : formatIsoUtcToday();
  }

  function normalizePromptCategory(raw = "") {
    const c = String(raw || "").trim().toLowerCase();
    if (!c) return "any";
    if (c === "am" || c === "start") return "morning";
    if (c === "pm" || c === "night" || c === "wrap") return "evening";
    if (c === "week") return "weekly";
    if (c === "month") return "monthly";
    if (c === "quarter") return "quarterly";
    if (c === "year") return "yearly";
    if (c === "projects") return "project";
    if (c === "goals") return "goal";
    if (c === "areas") return "area";
    if (c === "general" || c === "all") return "any";
    return VALID_CATEGORIES.has(c) ? c : "any";
  }

  function normalizePromptQueue(raw = "") {
    const q = String(raw || "fresh").trim().toLowerCase();
    if (q === "fresh" || q === "freshqueue" || q === "fresh-queue" || q === "fresh_queue" || q === "queue") {
      return "fresh";
    }
    if (q === "custom" || q === "favorite" || q === "favorites") return "custom";
    if (q === "backlog" || q === "deck" || q === "archive") return "backlog";
    return "fresh";
  }

  function cleanPromptText(raw = "") {
    return String(raw || "")
      .replace(/\r?\n+/g, " ")
      .replace(/^\s*(?:[-*]\s*(?:\[[ xX]\]\s*)?|\d+\.\s+)/, "")
      .replace(/\s{2,}/g, " ")
      .trim();
  }

  function normalizePromptKey(text = "") {
    return String(text || "")
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[—–]/g, "-")
      .replace(/\s+/g, " ")
      .trim();
  }

  function slugifyPromptId(text = "") {
    const slug = String(text || "")
      .toLowerCase()
      .replace(/[’‘']/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 36);
    return `prm-${slug || "prompt"}`;
  }

  // Fast lookups for curated backlog items by id and normalized text
  const BUILTIN_BY_ID = new Map();
  const BUILTIN_BY_KEY = new Map();
  for (const bp of DEFAULT_PROMPT_BACKLOG) {
    BUILTIN_BY_ID.set(bp.id, bp);
    BUILTIN_BY_KEY.set(normalizePromptKey(bp.text), bp);
  }

  function hashString(str = "") {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function seededShuffle(items = [], seedStr = "") {
    const arr = items.slice();
    let state = hashString(seedStr) || 1;
    const nextRand = () => {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      const tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  function stripFrontmatter(raw = "") {
    const normalized = String(raw || "").replace(/\r\n/g, "\n");
    const m = normalized.match(/^---\n[\s\S]*?\n---(?:\n|$)/);
    return m ? normalized.slice(m[0].length) : normalized;
  }

  function classifySectionHeading(headingText = "") {
    const h = String(headingText || "").trim().toLowerCase();
    if (/^fresh\b/.test(h) || /^queue\b/.test(h) || /\bfresh\s+queue\b/.test(h)) {
      return { section: "fresh", defaultCategory: "any" };
    }
    if (/^custom\b/.test(h) || /^favorites?\b/.test(h) || /^saved\b/.test(h)) {
      return { section: "custom", defaultCategory: "any" };
    }
    if (/^backlog\b/.test(h) || /^deck\b/.test(h) || /^archive\b/.test(h)) {
      return { section: "backlog", defaultCategory: "any" };
    }
    const cat = normalizePromptCategory(h);
    if (cat !== "any") {
      return { section: "backlog", defaultCategory: cat };
    }
    return { section: "custom", defaultCategory: "any" };
  }

  function parsePromptsMarkdown(rawMd = "") {
    const body = stripFrontmatter(rawMd);
    const freshQueue = [];
    const custom = [];
    const backlog = [];

    if (!body.trim()) {
      return { freshQueue, custom, backlog, all: [] };
    }

    const lines = body.split("\n");
    let currentSection = "custom";
    let sectionCategory = "any";
    let inFence = false;
    const seenIds = new Set();

    const buckets = {
      fresh: freshQueue,
      custom,
      backlog,
    };
    const seenKeysBySection = {
      fresh: new Set(),
      custom: new Set(),
      backlog: new Set(),
    };

    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (/^(?:```|~~~)/.test(trimmed)) {
        inFence = !inFence;
        continue;
      }
      if (inFence || !trimmed) continue;
      if (/^<!--[\s\S]*-->$/.test(trimmed)) continue;

      const hMatch = /^##\s+(.+?)\s*$/.exec(trimmed);
      if (hMatch) {
        const info = classifySectionHeading(hMatch[1]);
        currentSection = info.section;
        sectionCategory = info.defaultCategory;
        continue;
      }
      if (/^#{1,6}\s+/.test(trimmed)) continue;

      const itemMatch = /^(?:[-*]\s+(?:\[[ xX]\]\s+)?|\d+\.\s+)(.+?)\s*$/.exec(trimmed);
      if (!itemMatch) continue;

      let textPart = itemMatch[1];
      const fields = {};
      textPart = textPart
        .replace(/\[([a-zA-Z0-9_-]+)::([^\]]*)\]/g, (_full, k, v) => {
          fields[k.toLowerCase()] = String(v || "").trim();
          return "";
        })
        .replace(/\s{2,}/g, " ")
        .trim();

      if (!textPart) continue;

      const key = normalizePromptKey(textPart);
      if (!key || seenKeysBySection[currentSection].has(key)) continue;
      seenKeysBySection[currentSection].add(key);

      const builtinMatch = BUILTIN_BY_KEY.get(key) || null;
      const rawCat = fields.category || fields.cat || (builtinMatch ? builtinMatch.category : sectionCategory);
      const category = normalizePromptCategory(rawCat);

      const rawUsed = fields.used || fields.lastused || fields.last_used || "";
      const lastUsed = ISO_DATE_RE.test(rawUsed) ? rawUsed : "";

      const rawCount = fields.count || fields.usedcount || fields.uses || "";
      const parsedCount = Number.parseInt(rawCount, 10);
      let usedCount = Number.isFinite(parsedCount) && parsedCount >= 0 ? parsedCount : 0;
      if (lastUsed && usedCount === 0) usedCount = 1;

      const baseId = String(fields.id || (builtinMatch ? builtinMatch.id : slugifyPromptId(textPart))).trim();
      let id = baseId || slugifyPromptId(textPart);
      let suffix = 2;
      while (seenIds.has(id)) {
        id = `${baseId}-${suffix}`;
        suffix++;
      }
      seenIds.add(id);

      buckets[currentSection].push({
        id,
        text: textPart,
        category,
        source: currentSection,
        lastUsed,
        usedCount,
      });
    }

    return {
      freshQueue,
      custom,
      backlog,
      all: [...freshQueue, ...custom, ...backlog],
    };
  }

  function formatPromptLine(item = {}) {
    const text = cleanPromptText(item.text);
    if (!text) return "";
    const category = normalizePromptCategory(item.category);
    const lastUsed = ISO_DATE_RE.test(String(item.lastUsed || "").trim()) ? String(item.lastUsed).trim() : "";
    const usedCount = Math.max(0, Math.trunc(Number(item.usedCount) || 0));

    const parts = [`- ${text}`];
    if (category && category !== "any") {
      parts.push(`[category::${category}]`);
    } else if (item.source === "custom" || category === "any") {
      parts.push(`[category::any]`);
    }
    if (lastUsed) {
      parts.push(`[used::${lastUsed}]`);
    }
    if (usedCount > 1) {
      parts.push(`[count::${usedCount}]`);
    }
    return parts.join(" ");
  }

  function serializePromptsMarkdown(state = {}, todayStr = "") {
    const baseDate = resolveIsoDate(todayStr);
    const freshQueue = Array.isArray(state?.freshQueue) ? state.freshQueue : [];
    const custom = Array.isArray(state?.custom) ? state.custom : [];
    const backlog = Array.isArray(state?.backlog) ? state.backlog : [];

    const lines = [
      "---",
      "type: atelier-prompts",
      `updated: ${baseDate}`,
      "atelier_ignore_tasks: true",
      "---",
      "",
      "# Prompts",
      "",
      "## Fresh Queue",
    ];

    if (freshQueue.length > 0) {
      lines.push("");
      for (const item of freshQueue) {
        const ln = formatPromptLine(Object.assign({}, item, { source: "fresh" }));
        if (ln) lines.push(ln);
      }
    }

    lines.push("", "## Custom Prompts");
    if (custom.length > 0) {
      lines.push("");
      for (const item of custom) {
        const ln = formatPromptLine(Object.assign({}, item, { source: "custom" }));
        if (ln) lines.push(ln);
      }
    }

    lines.push("", "## Backlog");
    if (backlog.length > 0) {
      lines.push("");
      for (const item of backlog) {
        const ln = formatPromptLine(Object.assign({}, item, { source: "backlog" }));
        if (ln) lines.push(ln);
      }
    }

    lines.push("");
    return lines.join("\n");
  }

  function buildStarterPromptsMarkdown(todayStr = "") {
    const baseDate = resolveIsoDate(todayStr);
    const starterCustom = STARTER_CUSTOM_PROMPTS.map((p) => ({
      id: slugifyPromptId(p.text),
      text: p.text,
      category: p.category,
      source: "custom",
      lastUsed: "",
      usedCount: 0,
    }));
    return serializePromptsMarkdown(
      {
        freshQueue: [],
        custom: starterCustom,
        backlog: [],
      },
      baseDate
    );
  }

  function resolveKindProfile(kind = "daily", hour = 12) {
    const cleanKind = String(kind || "daily").trim().toLowerCase();
    const h =
      hour !== undefined && hour !== null && hour !== "" && Number.isFinite(Number(hour))
        ? Number(hour)
        : 12;

    if (cleanKind === "daily") {
      return {
        profileKey: h < 15 ? "daily_morning" : "daily_evening",
        profile: h < 15 ? KIND_PROFILES.daily_morning : KIND_PROFILES.daily_evening,
      };
    }
    if (Object.prototype.hasOwnProperty.call(KIND_PROFILES, cleanKind)) {
      return {
        profileKey: cleanKind,
        profile: KIND_PROFILES[cleanKind],
      };
    }
    return {
      profileKey: h < 15 ? "daily_morning" : "daily_evening",
      profile: h < 15 ? KIND_PROFILES.daily_morning : KIND_PROFILES.daily_evening,
    };
  }

  function getCategoryTier(category = "any", profile) {
    const cat = normalizePromptCategory(category);
    if (profile.primary.includes(cat)) return 0;
    if (profile.companion.includes(cat)) return 1;
    if (profile.secondary.includes(cat)) return 2;
    return -1;
  }

  function sortUsedLeastRecent(items = [], seedStr = "") {
    return items.slice().sort((a, b) => {
      const dateCmp = String(a.lastUsed || "").localeCompare(String(b.lastUsed || ""));
      if (dateCmp !== 0) return dateCmp;
      const countCmp = (Number(a.usedCount) || 0) - (Number(b.usedCount) || 0);
      if (countCmp !== 0) return countCmp;
      if (a._catTier !== b._catTier) return a._catTier - b._catTier;
      return hashString(`${seedStr}|${a.id}`) - hashString(`${seedStr}|${b.id}`);
    });
  }

  function selectPromptsForContext(parsedOrNull, ctx = {}) {
    let parsed;
    if (typeof parsedOrNull === "string") {
      parsed = parsePromptsMarkdown(parsedOrNull);
    } else if (parsedOrNull && typeof parsedOrNull === "object") {
      parsed = {
        freshQueue: Array.isArray(parsedOrNull.freshQueue) ? parsedOrNull.freshQueue : [],
        custom: Array.isArray(parsedOrNull.custom) ? parsedOrNull.custom : [],
        backlog: Array.isArray(parsedOrNull.backlog) ? parsedOrNull.backlog : [],
      };
    } else {
      parsed = { freshQueue: [], custom: [], backlog: [] };
    }

    const kind = String(ctx?.kind || "daily").trim().toLowerCase();
    const dateStr = String(ctx?.dateStr || "").trim();
    const hour = ctx?.hour;
    const offset = Math.max(0, Math.trunc(Number(ctx?.offset) || 0));
    const requestedCount = Math.max(1, Math.trunc(Number(ctx?.count) || 3));

    const { profileKey, profile } = resolveKindProfile(kind, hour);
    const seedBase = `${dateStr}|${profileKey}`;

    const seenKeys = new Set();
    const seenIds = new Set();

    const claim = (rawItem, defaultSource) => {
      const text = cleanPromptText(rawItem?.text);
      if (!text) return null;
      const key = normalizePromptKey(text);
      const id = String(rawItem?.id || slugifyPromptId(text)).trim();
      if (!key || seenKeys.has(key) || seenIds.has(id)) return null;
      const category = normalizePromptCategory(rawItem?.category);
      const catTier = getCategoryTier(category, profile);
      if (catTier < 0) return null;
      seenKeys.add(key);
      seenIds.add(id);
      const lastUsed = ISO_DATE_RE.test(String(rawItem?.lastUsed || "").trim())
        ? String(rawItem.lastUsed).trim()
        : "";
      const usedCount = Math.max(0, Math.trunc(Number(rawItem?.usedCount) || (lastUsed ? 1 : 0)));
      const source = rawItem?.source || defaultSource;
      return {
        id,
        text,
        category,
        source,
        isFresh: source === "fresh" && !lastUsed,
        lastUsed,
        usedCount,
        _catTier: catTier,
      };
    };

    // Buckets by priority tier
    const freshUnusedPrimary = [];
    const freshUnusedCompanion = [];
    const freshUsed = [];

    const customUnused = [[], [], []]; // [primary, companion, secondary]
    const customUsed = [];

    const backlogUnused = [[], [], []]; // [primary, companion, secondary]
    const backlogUsed = [];

    // 1. User Fresh Queue (preserves top-to-bottom order so newest / top item surfaces at slot 1)
    for (const item of parsed.freshQueue) {
      const norm = claim(item, "fresh");
      if (!norm) continue;
      if (norm.lastUsed) {
        freshUsed.push(norm);
      } else if (norm._catTier === 0) {
        freshUnusedPrimary.push(norm);
      } else if (norm._catTier === 1) {
        freshUnusedCompanion.push(norm);
      } else {
        // Secondary-category fresh item (e.g. an evening prompt while it's morning) stays out of slot 1
        backlogUnused[2].push(Object.assign({}, norm, { isFresh: false }));
      }
    }

    // 2. User Custom Prompts
    for (const item of parsed.custom) {
      const norm = claim(item, "custom");
      if (!norm) continue;
      if (norm.lastUsed) {
        customUsed.push(norm);
      } else {
        customUnused[norm._catTier].push(norm);
      }
    }

    // 3. User Backlog Prompts (also captures usage timestamps for built-in prompts)
    for (const item of parsed.backlog) {
      const norm = claim(item, "backlog");
      if (!norm) continue;
      if (norm.lastUsed) {
        backlogUsed.push(norm);
      } else {
        backlogUnused[norm._catTier].push(norm);
      }
    }

    // 4. Built-in Curated Backlog (deduplicated against user sections above)
    for (const bp of DEFAULT_PROMPT_BACKLOG) {
      const norm = claim(bp, "backlog");
      if (!norm) continue;
      backlogUnused[norm._catTier].push(norm);
    }

    // Assemble ordered deck:
    // - Unused Fresh Queue (primary then companion, preserving exact queue order)
    // - Unused Primary (custom then backlog, deterministically shuffled per dateStr)
    // - Unused Companion (custom then backlog, deterministically shuffled per dateStr)
    // - Unused Secondary (custom then backlog, deterministically shuffled per dateStr)
    // - Recently Used prompts rotated to the back (least-recently-used first: custom -> backlog -> fresh)
    const freshMatching = [...freshUnusedPrimary, ...freshUnusedCompanion];
    const deck = [
      ...freshMatching,
      ...seededShuffle(customUnused[0], `${seedBase}|c0`),
      ...seededShuffle(backlogUnused[0], `${seedBase}|b0`),
      ...seededShuffle(customUnused[1], `${seedBase}|c1`),
      ...seededShuffle(backlogUnused[1], `${seedBase}|b1`),
      ...seededShuffle(customUnused[2], `${seedBase}|c2`),
      ...seededShuffle(backlogUnused[2], `${seedBase}|b2`),
      ...sortUsedLeastRecent(customUsed, `${seedBase}|cu`),
      ...sortUsedLeastRecent(backlogUsed, `${seedBase}|bu`),
      ...sortUsedLeastRecent(freshUsed, `${seedBase}|fu`),
    ];

    const totalPool = deck.length;
    const freshCount = freshMatching.length;

    if (totalPool === 0) {
      return { prompts: [], totalPool: 0, freshCount: 0 };
    }

    const take = Math.min(requestedCount, totalPool);
    const start = (offset * take) % totalPool;
    const selected = [];
    for (let i = 0; i < take; i++) {
      const entry = deck[(start + i) % totalPool];
      selected.push({
        id: entry.id,
        text: entry.text,
        category: entry.category,
        source: entry.source,
        isFresh: Boolean(entry.isFresh),
        lastUsed: entry.lastUsed || "",
      });
    }

    return {
      prompts: selected,
      totalPool,
      freshCount,
    };
  }

  function addPromptToMarkdown(rawMd = "", opts = {}, todayStr = "") {
    const cleanText = cleanPromptText(opts?.text);
    if (!cleanText) return String(rawMd || "");

    const baseDate = resolveIsoDate(todayStr);
    const hasContent = Boolean(String(rawMd || "").trim());
    const state = parsePromptsMarkdown(hasContent ? rawMd : buildStarterPromptsMarkdown(baseDate));

    const category = normalizePromptCategory(opts?.category || "any");
    const queue = normalizePromptQueue(opts?.queue || "fresh");
    const normKey = normalizePromptKey(cleanText);

    // Deduplicate across all three sections by normalized text
    const existing = state.all.find((item) => normalizePromptKey(item.text) === normKey);
    if (existing) {
      if (existing.category === "any" && category !== "any") {
        existing.category = category;
      }
      return serializePromptsMarkdown(state, baseDate);
    }

    const builtinMatch = BUILTIN_BY_KEY.get(normKey) || null;
    const newItem = {
      id: builtinMatch ? builtinMatch.id : slugifyPromptId(cleanText),
      text: cleanText,
      category,
      source: queue,
      lastUsed: "",
      usedCount: 0,
    };

    if (queue === "fresh") {
      // Prepend so newly captured fresh prompts surface immediately at slot 1
      state.freshQueue.unshift(newItem);
    } else if (queue === "custom") {
      state.custom.push(newItem);
    } else {
      state.backlog.push(newItem);
    }

    return serializePromptsMarkdown(state, baseDate);
  }

  function markPromptUsedInMarkdown(rawMd = "", promptTextOrId = "", dateStr = "") {
    const needle = String(promptTextOrId || "").trim();
    if (!needle) return String(rawMd || "");

    const cleanDate = resolveIsoDate(dateStr);
    const hasContent = Boolean(String(rawMd || "").trim());
    const state = parsePromptsMarkdown(hasContent ? rawMd : buildStarterPromptsMarkdown(cleanDate));

    const normNeedle = normalizePromptKey(cleanPromptText(needle));
    const matches = (item) =>
      item.id === needle || normalizePromptKey(item.text) === normNeedle;

    // 1. Fresh Queue -> promote cleanly into Custom Prompts with [used::YYYY-MM-DD]
    const freshIdx = state.freshQueue.findIndex(matches);
    if (freshIdx >= 0) {
      const [moved] = state.freshQueue.splice(freshIdx, 1);
      const nextCount = (Number(moved.usedCount) || 0) + 1;
      const existingCustom = state.custom.find((c) => normalizePromptKey(c.text) === normalizePromptKey(moved.text));
      if (existingCustom) {
        existingCustom.lastUsed = cleanDate;
        existingCustom.usedCount = Math.max(Number(existingCustom.usedCount) || 0, nextCount);
        if (existingCustom.category === "any" && moved.category !== "any") {
          existingCustom.category = moved.category;
        }
      } else {
        state.custom.push({
          id: moved.id,
          text: moved.text,
          category: moved.category,
          source: "custom",
          lastUsed: cleanDate,
          usedCount: nextCount,
        });
      }
      return serializePromptsMarkdown(state, cleanDate);
    }

    // 2. Custom Prompts -> stamp in place
    const customItem = state.custom.find(matches);
    if (customItem) {
      customItem.lastUsed = cleanDate;
      customItem.usedCount = (Number(customItem.usedCount) || 0) + 1;
      return serializePromptsMarkdown(state, cleanDate);
    }

    // 3. Backlog -> stamp in place
    const backlogItem = state.backlog.find(matches);
    if (backlogItem) {
      backlogItem.lastUsed = cleanDate;
      backlogItem.usedCount = (Number(backlogItem.usedCount) || 0) + 1;
      return serializePromptsMarkdown(state, cleanDate);
    }

    // 4. Built-in curated prompt (or ad-hoc text) -> record usage in Backlog so it rotates to back
    const builtin = BUILTIN_BY_ID.get(needle) || BUILTIN_BY_KEY.get(normNeedle) || null;
    if (builtin) {
      state.backlog.push({
        id: builtin.id,
        text: builtin.text,
        category: builtin.category,
        source: "backlog",
        lastUsed: cleanDate,
        usedCount: 1,
      });
    } else {
      const cleanText = cleanPromptText(needle);
      if (cleanText) {
        state.backlog.push({
          id: slugifyPromptId(cleanText),
          text: cleanText,
          category: "any",
          source: "backlog",
          lastUsed: cleanDate,
          usedCount: 1,
        });
      }
    }

    return serializePromptsMarkdown(state, cleanDate);
  }

  Object.assign(CORE, {
    PROMPT_LIBRARY_PATH,
    PROMPT_CATEGORIES,
    DEFAULT_PROMPT_BACKLOG,
    parsePromptsMarkdown,
    serializePromptsMarkdown,
    buildStarterPromptsMarkdown,
    selectPromptsForContext,
    addPromptToMarkdown,
    markPromptUsedInMarkdown,
  });
})();
