/* ==========================================================================
   STREAMLINED NOTE PROPERTIES PURE CORE (02i-properties-core.js)
   Auto-globbed right after 02h-profile-core.js via build.mjs.
   Pure, deterministic, zero-DOM / zero-Node frontmatter intelligence:
   - Classifies every YAML property into active / empty / system tiers
   - Computes 2-column responsive span hints ("half" vs "full")
   - Synthesizes concise, actionable summary pills & inline quick-edit specs
   ========================================================================== */

(function extendCoreWithNoteProperties() {
  const SYSTEM_KEYS = new Set([
    "cssclasses",
    "cssclass",
    "modified",
    "last modified",
    "last updated",
    "created",
    "updated",
    "cover",
    "cover_position",
    "cover_gap",
    "cover_fade",
    "cover_ambient",
    "cover_dim",
    "banner",
    "banner_icon",
    "banner-inline-title-color",
    "localcoverimage",
    "icon",
    "icon-x",
    "icon-y",
    "icon-size",
    "obsidianuimode",
    "migrated_from",
    "migrated_at",
    "datasource",
    "id",
    "book_slug",
    "epub_path",
    "atelier_ignore_tasks",
    "position",
  ]);

  const BOOK_SECONDARY_KEYS = new Set([
    "isbn",
    "publisher",
    "publishdate",
    "subtitle",
    "description",
  ]);

  const MEDIA_SECONDARY_KEYS = new Set([
    "englishtitle",
    "datasource",
    "id",
    "url",
    "plot",
    "banner",
    "cover",
    "image",
    "poster",
    "airedfrom",
    "airedto",
    "airing",
    "released",
    "lastwatched",
  ]);

  const FULL_SPAN_KEYS = new Set([
    "tags",
    "aliases",
    "alias",
    "title",
    "subtitle",
    "cover",
    "banner",
    "url",
    "source",
    "plot",
    "goal",
    "parentgoals",
    "related",
    "links",
    "storyboard",
    "inspo",
    "description",
    "summary",
    "genres",
    "category",
  ]);

  const QUIET_SYSTEM_MODES = new Set([
    "daily",
    "weekly",
    "monthly",
    "quarterly",
    "yearly",
    "area",
    "task-list",
    "memos",
    "bookmarks",
  ]);

  const SCRIPT_PRODUCTION_KEYS = [
    { key: "thumbnail", label: "Thumbnail" },
    { key: "captions", label: "Captions" },
    { key: "exported", label: "Exported" },
  ];

  const SCRIPT_STAGE_OPTIONS = [
    { value: "idea", label: "Idea", tone: "muted" },
    { value: "script", label: "Script", tone: "accent" },
    { value: "ready-to-shoot", label: "Ready to Shoot", tone: "warn" },
    { value: "ongoing", label: "Ongoing", tone: "accent" },
    { value: "published", label: "Published", tone: "ok" },
  ];

  const SCRIPT_FORMAT_OPTIONS = [
    { value: "longform", label: "Longform", tone: "neutral" },
    { value: "short", label: "Short", tone: "accent" },
  ];

  const DEFAULT_PLATFORM_OPTIONS = [
    { value: "youtube", label: "YouTube" },
    { value: "instagram", label: "Instagram" },
    { value: "tiktok", label: "TikTok" },
    { value: "shorts", label: "Shorts" },
    { value: "x", label: "X" },
  ];

  const DEFAULT_CHANNEL_OPTIONS = DEFAULT_CHANNELS.map(({id, name}) => ({value:id, label:name}));

  const BOOK_SHELF_OPTIONS = [
    { value: "unread", label: "To Read", tone: "muted" },
    { value: "reading", label: "Reading", tone: "accent" },
    { value: "paused", label: "Paused", tone: "warn" },
    { value: "finished", label: "Finished", tone: "ok" },
  ];

  const PROJECT_STATUS_OPTIONS = [
    { value: "ongoing", label: "Ongoing", tone: "accent" },
    { value: "active", label: "Active", tone: "accent" },
    { value: "paused", label: "Paused", tone: "warn" },
    { value: "completed", label: "Completed", tone: "ok" },
  ];

  const MODE_LABELS = {
    script: "Script",
    book: "Book",
    media: "Media",
    project: "Project",
    goal: "Goal",
    daily: "Daily",
    weekly: "Weekly",
    monthly: "Monthly",
    quarterly: "Quarterly",
    yearly: "Yearly",
    area: "Area",
    "task-list": "Tasks",
    memos: "Memos",
    bookmarks: "Bookmarks",
    person: "Person",
    template: "Template",
    note: "Note",
  };

  const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  function stripWikilink(raw) {
    let s = String(raw ?? "").trim();
    s = s.replace(/^["']+|["']+$/g, "").trim();
    // [[path/Name|Alias]] -> Alias, [[path/Name]] -> Name
    s = s.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2");
    s = s.replace(/\[\[([^\]]+)\]\]/g, (_, inner) => {
      const clean = String(inner || "").split("#")[0].trim();
      const parts = clean.split("/");
      return parts[parts.length - 1] || clean;
    });
    return s.trim();
  }

  function normCompare(raw) {
    return stripWikilink(raw)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  }

  function truncatePill(str, maxLen = 26) {
    const s = String(str ?? "").trim();
    if (s.length <= maxLen) return s;
    return `${s.slice(0, Math.max(1, maxLen - 1)).trimEnd()}…`;
  }

  function isPropertyValueEmpty(val) {
    if (val === false || val === 0) return false;
    if (val === true) return false;
    if (val === null || val === undefined) return true;
    if (typeof val === "number") return Number.isNaN(val);
    if (Array.isArray(val)) {
      if (val.length === 0) return true;
      return val.every((item) => isPropertyValueEmpty(item));
    }
    if (typeof val === "object") {
      return Object.keys(val).length === 0;
    }
    const s = String(val).trim();
    if (!s) return true;
    const unquoted = s.replace(/^["']+|["']+$/g, "").trim();
    if (
      !unquoted ||
      unquoted === "[]" ||
      unquoted === "[[]]" ||
      /^\[\[\s*\]\]$/.test(unquoted) ||
      unquoted === "null" ||
      unquoted === "~" ||
      unquoted === "undefined"
    ) {
      return true;
    }
    return false;
  }

  function toList(val) {
    if (Array.isArray(val)) {
      return val
        .map((v) => stripWikilink(v))
        .filter((v) => !isPropertyValueEmpty(v));
    }
    if (isPropertyValueEmpty(val)) return [];
    const s = stripWikilink(val);
    if (s.startsWith("[") && s.endsWith("]")) {
      return s
        .slice(1, -1)
        .split(",")
        .map((x) => stripWikilink(x))
        .filter((x) => !isPropertyValueEmpty(x));
    }
    return s ? [s] : [];
  }

  function toBool(val) {
    if (typeof val === "boolean") return val;
    const s = String(val ?? "").trim().toLowerCase();
    if (s === "true" || s === "yes") return true;
    if (s === "false" || s === "no") return false;
    return null;
  }

  function isBooleanLike(val) {
    return toBool(val) !== null;
  }

  function formatPropertyDateCompact(raw, todayStr = "") {
    const s = stripWikilink(raw);
    const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return { label: truncatePill(s, 18), iso: "", isOverdue: false };
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) {
      return { label: truncatePill(s, 18), iso: "", isOverdue: false };
    }
    const iso = `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const todayYear = todayStr && /^\d{4}/.test(todayStr) ? Number(todayStr.slice(0, 4)) : new Date().getFullYear();
    const label = y === todayYear ? `${SHORT_MONTHS[mo - 1]} ${d}` : `${SHORT_MONTHS[mo - 1]} ${d} '${String(y).slice(-2)}`;
    const isOverdue = Boolean(todayStr && /^\d{4}-\d{2}-\d{2}$/.test(todayStr) && iso < todayStr);
    return { label, iso, isOverdue };
  }

  function inferPropertiesNoteMode(fm = {}, ctx = {}) {
    const explicitMode = String(ctx.mode || "").trim().toLowerCase();
    if (explicitMode && explicitMode !== "note") return explicitMode;

    const pLower = String(ctx.path || "").toLowerCase();
    if (pLower.includes("/scripts/") || pLower.startsWith("1-projects/content/")) return "script";
    if (pLower.startsWith("3-resources/books/")) return "book";
    if (pLower.startsWith("3-resources/media/")) return "media";
    if (pLower.startsWith("3-resources/people/")) return "person";
    if (pLower.startsWith("0-planning/1-daily/")) return "daily";
    if (pLower.startsWith("0-planning/0-goals/")) return "goal";
    if (pLower.startsWith("2-areas/")) return "area";
    if (pLower.startsWith("templates/")) return "template";
    if (pLower.startsWith("1-projects/")) return "project";

    const rawType = toList(fm.type)[0]?.toLowerCase() || "";
    if (rawType) {
      if (rawType === "longform" || rawType === "shortform" || rawType === "short" || rawType === "script") return "script";
      if (rawType === "book") return "book";
      if (rawType === "series" || rawType === "movie" || rawType === "anime" || rawType === "media") return "media";
      if (MODE_LABELS[rawType]) return rawType;
    }
    if (!isPropertyValueEmpty(fm.channel) || !isPropertyValueEmpty(fm.format)) return "script";
    if (!isPropertyValueEmpty(fm.shelf) && !isPropertyValueEmpty(fm.author)) return "book";
    if (!isPropertyValueEmpty(fm.onlineRating) || !isPropertyValueEmpty(fm.episodes)) return "media";
    return "note";
  }

  function normalizeBookShelf(raw) {
    const s = String(raw ?? "").trim().toLowerCase();
    if (s === "reading" || s === "in-progress" || s === "currently-reading" || s === "on-deck") return "reading";
    if (s === "finished" || s === "completed" || s === "complete" || s === "done" || s === "read") return "finished";
    if (s === "paused" || s === "stopped" || s === "on-hold") return "paused";
    return "unread";
  }

  function normalizeScriptStatus(raw) {
    const s = String(raw ?? "").trim().toLowerCase();
    if (s === "ready-to-shoot" || s === "ready to shoot" || s === "ready" || s === "shoot") return "ready-to-shoot";
    if (s === "published" || s === "posted" || s === "done" || s === "shipped") return "published";
    if (s === "ongoing" || s === "active" || s === "filming" || s === "editing") return "ongoing";
    if (s === "script" || s === "scripting" || s === "draft") return "script";
    if (s === "idea" || s === "concept") return "idea";
    return s;
  }

  function titleizeToken(raw) {
    const s = String(raw ?? "").trim();
    if (!s) return "";
    if (s.toLowerCase() === "ready-to-shoot") return "Ready to Shoot";
    if (s.toLowerCase() === "toread") return "To Read";
    return s
      .replace(/[-_]+/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  function classifyNoteProperty(rawKey, val, ctx = {}) {
    const key = String(rawKey || "").trim();
    const lk = key.toLowerCase();
    const mode = ctx.mode || "note";
    const fm = ctx.fm || {};
    const basename = String(ctx.basename || "").trim();

    const isEmpty = isPropertyValueEmpty(val);
    const isBool = isBooleanLike(val);

    let isSystem = SYSTEM_KEYS.has(lk) || lk.startsWith("cover_") || lk.startsWith("banner_");
    let isRedundant = false;

    // Context-aware system/secondary classification grounded in vault structure
    if (!isSystem && lk === "type") {
      if (mode === "script" && !isPropertyValueEmpty(fm.format)) {
        isSystem = true;
        isRedundant = true;
      } else if (
        mode === "book" ||
        mode === "template" ||
        mode === "project" ||
        mode === "goal" ||
        QUIET_SYSTEM_MODES.has(mode)
      ) {
        isSystem = true;
        isRedundant = true;
      }
    }

    if (!isSystem && lk === "title") {
      const normTitle = normCompare(val);
      const normBase = normCompare(basename);
      if (mode === "book" || mode === "media") {
        isSystem = true;
        isRedundant = true;
      } else if (normTitle && normBase && (normTitle === normBase || normBase.includes(normTitle) || normTitle.includes(normBase))) {
        isSystem = true;
        isRedundant = true;
      }
    }

    if (!isSystem && mode === "book" && BOOK_SECONDARY_KEYS.has(lk)) {
      isSystem = true;
    }

    if (!isSystem && mode === "book" && lk === "tags") {
      const tList = toList(val).map((t) => t.replace(/^#/, "").toLowerCase());
      if (tList.length > 0 && tList.every((t) => t === "book")) {
        isSystem = true;
        isRedundant = true;
      }
    }

    if (!isSystem && mode === "media" && MEDIA_SECONDARY_KEYS.has(lk)) {
      isSystem = true;
    }

    if (!isSystem && QUIET_SYSTEM_MODES.has(mode)) {
      if (
        lk === "list" ||
        lk === "month" ||
        lk === "count" ||
        lk === "period" ||
        (mode === "daily" && (lk === "date" || lk === "week" || lk === "intention" || lk === "energy" || lk === "mood"))
      ) {
        isSystem = true;
      }
    }

    // Zero-page book placeholder (`total: "0"`) or `personalRating: 0` acts as unset
    const effectiveEmpty =
      isEmpty ||
      (mode === "book" && lk === "total" && Number(stripWikilink(val)) === 0) ||
      (mode === "media" && lk === "personalrating" && Number(stripWikilink(val)) === 0);

    // Tier precedence: system > empty > active
    const tier = isSystem ? "system" : effectiveEmpty ? "empty" : "active";

    // Responsive 2-column grid span decision
    const listVals = toList(val);
    const flatText = listVals.join(", ");
    const isLongValue =
      flatText.length > 26 ||
      /^https?:\/\//i.test(flatText) ||
      /^data:image\//i.test(flatText) ||
      flatText.includes("assets/");
    const span =
      FULL_SPAN_KEYS.has(lk) ||
      listVals.length >= 2 ||
      isLongValue
        ? "full"
        : "half";

    return {
      key,
      lowerKey: lk,
      tier,
      span,
      isEmpty,
      isBoolean: isBool,
      isSystem,
      isRedundant,
      displayValue: flatText,
    };
  }

  function analyzeNoteProperties(rawFm = {}, ctx = {}) {
    const fm = rawFm && typeof rawFm === "object" ? rawFm : {};
    const mode = inferPropertiesNoteMode(fm, ctx);
    const modeLabel = MODE_LABELS[mode] || "Note";
    const todayStr = String(ctx.todayStr || "").trim();

    const activeKeys = [];
    const emptyKeys = [];
    const systemKeys = [];
    const keyMeta = {};
    let redundantCount = 0;

    // Preserve frontmatter insertion order while skipping Obsidian internal `position`
    const keys = Object.keys(fm).filter((k) => k && k.toLowerCase() !== "position");

    for (const k of keys) {
      const info = classifyNoteProperty(k, fm[k], { ...ctx, mode, fm });
      keyMeta[info.lowerKey] = info;
      if (info.isRedundant) redundantCount++;
      if (info.tier === "active") activeKeys.push(k);
      else if (info.tier === "empty") emptyKeys.push(k);
      else systemKeys.push(k);
    }

    const totalCount = keys.length;
    const isQuiet = activeKeys.length === 0;
    const pills = [];
    const usedKeys = new Set();
    let pillCharBudget = 0;

    const pushPill = (pill) => {
      if (!pill || !pill.label) return;
      if (pills.length >= 7) return;
      if (pills.length >= 5 && pillCharBudget + pill.label.length > 58) return;
      pills.push(pill);
      pillCharBudget += pill.label.length;
    };

    const getVal = (k) => {
      if (Object.prototype.hasOwnProperty.call(fm, k)) return fm[k];
      const match = keys.find((orig) => orig.toLowerCase() === k.toLowerCase());
      return match ? fm[match] : undefined;
    };

    const hasKey = (k) => keys.some((orig) => orig.toLowerCase() === k.toLowerCase());

    // Resolve dynamic channel options from plugin settings if provided
    const configuredChannels = Array.isArray(ctx.channels) && ctx.channels.length > 0
      ? ctx.channels
          .map((c) => {
            const id = String(c?.id || c?.name || "").trim();
            return id ? { value: id, label: String(c?.name || id).trim(), tone: "neutral" } : null;
          })
          .filter(Boolean)
      : DEFAULT_CHANNEL_OPTIONS.slice();

    // Compute live derived telemetry from note body (word count, spoken runtime, readiness, task progress)
    const liveTelemetry =
      typeof ctx.rawMd === "string" && ctx.rawMd.length > 0
        ? computeNoteLiveTelemetry(ctx.rawMd, fm, {
            mode,
            basename: ctx.basename || "",
            path: ctx.path || "",
            canvases: ctx.canvases || [],
          })
        : null;

    // 1. Mode-aware high-signal pill synthesis
    if (mode === "script") {
      // Status (interactive stage selector)
      const rawStatus = getVal("status");
      if (!isPropertyValueEmpty(rawStatus)) {
        const norm = normalizeScriptStatus(rawStatus);
        const opt = SCRIPT_STAGE_OPTIONS.find((o) => o.value === norm);
        pushPill({
          id: "status",
          key: "status",
          kind: "status",
          value: opt ? opt.value : String(rawStatus).trim(),
          label: opt ? opt.label : titleizeToken(rawStatus),
          tone: opt ? opt.tone : "accent",
          interactive: true,
          showCaret: true,
          options: SCRIPT_STAGE_OPTIONS,
          title: "Change script stage",
        });
        usedKeys.add("status");
      }

      // Channel (interactive 1-click channel switcher)
      const rawChannel = getVal("channel");
      if (!isPropertyValueEmpty(rawChannel)) {
        const ch = stripWikilink(rawChannel);
        const chOpts = configuredChannels.slice();
        if (!chOpts.some((o) => o.value.toLowerCase() === ch.toLowerCase())) {
          chOpts.unshift({ value: ch, label: ch, tone: "neutral" });
        }
        pushPill({
          id: "channel",
          key: "channel",
          kind: "select",
          trayLabel: "Channel",
          value: ch,
          label: truncatePill(ch, 16),
          tone: "neutral",
          interactive: true,
          showCaret: false,
          options: chOpts,
          title: `Channel: ${ch} (click to switch)`,
        });
        usedKeys.add("channel");
      }

      // Format (interactive 1-click longform/short switcher; replaces duplicate type)
      const rawFormat = getVal("format");
      if (!isPropertyValueEmpty(rawFormat)) {
        const fmt = stripWikilink(rawFormat);
        const normFmt = fmt.toLowerCase().startsWith("short") ? "short" : "longform";
        pushPill({
          id: "format",
          key: "format",
          kind: "select",
          trayLabel: "Format",
          value: normFmt,
          label: truncatePill(fmt, 16),
          tone: "neutral",
          interactive: true,
          showCaret: false,
          options: SCRIPT_FORMAT_OPTIONS,
          title: `Format: ${fmt} (click to switch)`,
        });
        usedKeys.add("format");
        usedKeys.add("type");
      }

      // Due date (interactive 1-click Smart Reschedule tray!)
      const rawDue = getVal("due");
      if (!isPropertyValueEmpty(rawDue)) {
        const d = formatPropertyDateCompact(rawDue, todayStr);
        const isDone = normalizeScriptStatus(rawStatus) === "published";
        pushPill({
          id: "due",
          key: "due",
          kind: "date",
          value: d.iso || stripWikilink(rawDue),
          label: d.label,
          tone: !isDone && d.isOverdue ? "warn" : "neutral",
          interactive: true,
          showCaret: false,
          presets: computeQuickDatePresets(todayStr),
          title: !isDone && d.isOverdue
            ? `Overdue (${d.iso}) — click to reschedule in 1 click`
            : `Due: ${d.iso || stripWikilink(rawDue)} (click to reschedule)`,
        });
        usedKeys.add("due");
      }

      // Production Checklist Rollup (thumbnail / captions / exported) -> 1 interactive pill!
      const prodChecks = SCRIPT_PRODUCTION_KEYS.filter((spec) => hasKey(spec.key)).map((spec) => ({
        key: spec.key,
        label: spec.label,
        checked: toBool(getVal(spec.key)) === true,
      }));
      if (prodChecks.length > 0) {
        const doneCnt = prodChecks.filter((c) => c.checked).length;
        const allDone = doneCnt === prodChecks.length;
        pushPill({
          id: "checklist",
          key: "checklist",
          kind: "checklist",
          label: `${doneCnt}/${prodChecks.length}`,
          tone: allDone ? "ok" : doneCnt > 0 ? "accent" : "muted",
          interactive: true,
          showCaret: true,
          checks: prodChecks,
          title: prodChecks.map((c) => `${c.label}: ${c.checked ? "Done" : "Pending"}`).join(" · "),
        });
        for (const c of prodChecks) usedKeys.add(c.key);
      }

      // Platforms (interactive multi-select toggle tray!)
      const plats = toList(getVal("platforms"));
      if (plats.length > 0) {
        const label = plats.length === 1 ? truncatePill(plats[0], 14) : `${truncatePill(plats[0], 12)} +${plats.length - 1}`;
        const platOpts = DEFAULT_PLATFORM_OPTIONS.map((o) => ({
          value: o.value,
          label: o.label,
          selected: plats.some((p) => p.toLowerCase() === o.value),
        }));
        for (const p of plats) {
          if (!platOpts.some((o) => o.value === p.toLowerCase())) {
            platOpts.push({ value: p.toLowerCase(), label: titleizeToken(p), selected: true });
          }
        }
        pushPill({
          id: "platforms",
          key: "platforms",
          kind: "multicheck",
          trayLabel: "Platforms",
          values: plats,
          options: platOpts,
          label,
          tone: "neutral",
          interactive: true,
          showCaret: false,
          title: `Platforms: ${plats.join(", ")} (click to toggle)`,
        });
        usedKeys.add("platforms");
      }

      // Live Derived Spoken Runtime & Readiness Pill (computed from body, zero YAML typing!)
      if (liveTelemetry && liveTelemetry.script && liveTelemetry.script.words >= 30) {
        const sc = liveTelemetry.script;
        const rtLabel = sc.overShortLimit ? `~${sc.durationLabel}!` : `~${sc.durationLabel}`;
        pushPill({
          id: "runtime",
          key: "duration",
          kind: "script-runtime",
          label: rtLabel,
          tone: sc.overShortLimit ? "warn" : "muted",
          interactive: true,
          showCaret: false,
          telemetry: sc,
          title: `${sc.words} words · ~${sc.durationLabel} spoken · ${sc.readinessSummary} (click for Teleprompter & pacing)`,
        });
        usedKeys.add("duration");
      } else {
        const rawDur = getVal("duration");
        if (!isPropertyValueEmpty(rawDur)) {
          const dur = stripWikilink(rawDur);
          pushPill({
            id: "duration",
            key: "duration",
            kind: "text",
            label: truncatePill(dur, 14),
            tone: "muted",
            interactive: false,
            title: `Duration: ${dur}`,
          });
          usedKeys.add("duration");
        }
      }
    } else if (mode === "book") {
      // Shelf (interactive book shelf selector)
      const rawShelf = getVal("shelf");
      if (!isPropertyValueEmpty(rawShelf)) {
        const norm = normalizeBookShelf(rawShelf);
        const opt = BOOK_SHELF_OPTIONS.find((o) => o.value === norm) || BOOK_SHELF_OPTIONS[0];
        pushPill({
          id: "shelf",
          key: "shelf",
          kind: "shelf",
          value: opt.value,
          label: opt.label,
          tone: opt.tone,
          interactive: true,
          showCaret: true,
          options: BOOK_SHELF_OPTIONS,
          title: "Change reading shelf",
        });
        usedKeys.add("shelf");
      }

      // Category
      const cats = toList(getVal("category"));
      if (cats.length > 0) {
        pushPill({
          id: "category",
          key: "category",
          kind: "text",
          label: truncatePill(cats[0], 20),
          tone: "neutral",
          interactive: false,
          title: `Category: ${cats.join(", ")}`,
        });
        usedKeys.add("category");
      }

      // Interactive Reading Progress / Quick Page Logger (+10p / +25p / custom page / Finish)
      const pagesRead = Number(getVal("pagesRead"));
      const totalPages = Number(getVal("total"));
      if (Number.isFinite(totalPages) && totalPages > 0) {
        const safeRead = Number.isFinite(pagesRead) && pagesRead > 0 ? Math.round(pagesRead) : 0;
        const pct = safeRead > 0 ? Math.min(100, Math.round((safeRead / totalPages) * 100)) : 0;
        pushPill({
          id: "progress",
          key: "pagesRead",
          kind: "book-progress",
          pagesRead: safeRead,
          totalPages: Math.round(totalPages),
          label: safeRead > 0 ? `${safeRead}/${Math.round(totalPages)} p · ${pct}%` : `${Math.round(totalPages)} p`,
          tone: pct >= 100 ? "ok" : safeRead > 0 ? "accent" : "muted",
          interactive: true,
          showCaret: false,
          title: safeRead > 0
            ? `${safeRead} of ${Math.round(totalPages)} pages read — click to log pages`
            : `${Math.round(totalPages)} pages — click to log progress`,
        });
        usedKeys.add("pagesread");
        usedKeys.add("total");
      }

      // Author (skip only if caller says book companion bar already renders it, else include compactly)
      if (!ctx.bookBarShowsAuthor) {
        const authors = toList(getVal("author"));
        if (authors.length > 0) {
          pushPill({
            id: "author",
            key: "author",
            kind: "text",
            label: truncatePill(authors.join(", "), 22),
            tone: "neutral",
            interactive: false,
            title: `Author: ${authors.join(", ")}`,
          });
        }
      }
      usedKeys.add("author");
    } else if (mode === "media") {
      if (hasKey("watched") && isBooleanLike(getVal("watched"))) {
        const isWatched = toBool(getVal("watched")) === true;
        pushPill({
          id: "watched",
          key: "watched",
          kind: "boolean",
          value: isWatched,
          label: isWatched ? "Watched" : "Unwatched",
          tone: isWatched ? "ok" : "muted",
          interactive: true,
          checks: [{ key: "watched", label: "Watched", checked: isWatched }],
          title: isWatched ? "Mark as unwatched" : "Mark as watched",
        });
        usedKeys.add("watched");
      }
      const rawSub = getVal("subType") || toList(getVal("type"))[0] || "";
      const sub = !isPropertyValueEmpty(rawSub) ? stripWikilink(rawSub) : "";
      if (sub) {
        pushPill({ id: "subType", key: "subType", kind: "format", label: titleizeToken(sub), tone: "accent", interactive: false, title: `Type: ${sub}` });
        usedKeys.add("subtype");
        usedKeys.add("type");
      }
      const rawYr = getVal("year");
      const yr = !isPropertyValueEmpty(rawYr) ? stripWikilink(rawYr) : "";
      if (yr) {
        pushPill({ id: "year", key: "year", kind: "text", label: yr, tone: "neutral", interactive: false, title: `Year: ${yr}` });
        usedKeys.add("year");
      }
      const rawRating = getVal("onlineRating") || getVal("rating");
      const rating = !isPropertyValueEmpty(rawRating) ? stripWikilink(rawRating) : "";
      if (rating) {
        pushPill({ id: "rating", key: "onlineRating", kind: "rating", label: `★ ${rating}`, tone: "accent", interactive: false, title: `Rating: ${rating}` });
        usedKeys.add("onlinerating");
        usedKeys.add("rating");
      }
      const rawEps = getVal("episodes");
      const eps = !isPropertyValueEmpty(rawEps) ? stripWikilink(rawEps) : "";
      if (eps) {
        pushPill({ id: "episodes", key: "episodes", kind: "text", label: `${eps} ep`, tone: "muted", interactive: false, title: `Episodes: ${eps}` });
        usedKeys.add("episodes");
      }
      const genres = toList(getVal("genres"));
      if (genres.length > 0) {
        const gLabel = genres.length === 1 ? truncatePill(genres[0], 16) : `${truncatePill(genres[0], 14)} +${genres.length - 1}`;
        pushPill({ id: "genres", key: "genres", kind: "text", label: gLabel, tone: "neutral", interactive: false, title: `Genres: ${genres.join(", ")}` });
        usedKeys.add("genres");
      }
    } else if (mode === "project" || mode === "goal") {
      const rawStatus = getVal("status");
      if (!isPropertyValueEmpty(rawStatus)) {
        const sLow = String(rawStatus).trim().toLowerCase();
        const opt = PROJECT_STATUS_OPTIONS.find((o) => o.value === sLow);
        pushPill({
          id: "status",
          key: "status",
          kind: "status",
          value: opt ? opt.value : String(rawStatus).trim(),
          label: opt ? opt.label : titleizeToken(rawStatus),
          tone: opt ? opt.tone : "accent",
          interactive: true,
          options: PROJECT_STATUS_OPTIONS,
          title: `Change ${mode} status`,
        });
        usedKeys.add("status");
      }
      const areaOrGoalKey = mode === "goal" ? "area" : hasKey("goal") ? "goal" : "parentgoals";
      const rawAreaOrGoal = getVal(areaOrGoalKey);
      const areaOrGoal = !isPropertyValueEmpty(rawAreaOrGoal) ? stripWikilink(rawAreaOrGoal) : "";
      if (areaOrGoal) {
        pushPill({
          id: areaOrGoalKey,
          key: areaOrGoalKey,
          kind: "text",
          label: truncatePill(areaOrGoal, 24),
          tone: "neutral",
          interactive: false,
          title: `${titleizeToken(areaOrGoalKey)}: ${areaOrGoal}`,
        });
        usedKeys.add(areaOrGoalKey.toLowerCase());
      }
      const dlKey = hasKey("deadline") ? "deadline" : hasKey("target_date") ? "target_date" : "due";
      const rawDl = getVal(dlKey);
      if (!isPropertyValueEmpty(rawDl)) {
        const d = formatPropertyDateCompact(rawDl, todayStr);
        pushPill({
          id: dlKey,
          key: dlKey,
          kind: "date",
          value: d.iso || stripWikilink(rawDl),
          label: d.label,
          tone: d.isOverdue ? "warn" : "neutral",
          interactive: true,
          showCaret: false,
          presets: computeQuickDatePresets(todayStr),
          title: `Target: ${d.iso || stripWikilink(rawDl)} (click to reschedule)`,
        });
        usedKeys.add(dlKey);
      }
      if (liveTelemetry && liveTelemetry.tasks && liveTelemetry.tasks.total > 0) {
        const t = liveTelemetry.tasks;
        pushPill({
          id: "body-tasks",
          key: "",
          kind: "derived",
          label: `${t.done}/${t.total} tasks`,
          tone: t.done === t.total ? "ok" : "muted",
          interactive: false,
          title: `${t.done} completed · ${t.open} open tasks in note`,
        });
      }
    }

    // Generic fallback & supplemental active pills for remaining non-empty user fields
    const genericOrder = ["status", "category", "author", "org", "company", "career", "location", "published", "related"];
    for (const gk of genericOrder) {
      if (pills.length >= 5) break;
      if (usedKeys.has(gk)) continue;
      if (!keyMeta[gk] || keyMeta[gk].tier !== "active") continue;
      const vals = toList(getVal(gk));
      if (!vals.length) continue;
      pushPill({
        id: gk,
        key: keyMeta[gk].key,
        kind: gk === "status" ? "status" : "text",
        label: truncatePill(vals[0], 20),
        tone: gk === "status" ? "accent" : "neutral",
        interactive: false,
        title: `${titleizeToken(gk)}: ${vals.join(", ")}`,
      });
      usedKeys.add(gk);
    }

    // Compact Tags summary pill (always kept compact so 10+ tags never wrap into 3 rows!)
    if (hasKey("tags") && !usedKeys.has("tags")) {
      const rawTags = toList(getVal("tags")).map((t) => t.replace(/^#/, ""));
      // On books, filter out redundant bare `book` tag when deciding if tags add signal
      const meaningfulTags = mode === "book" ? rawTags.filter((t) => t.toLowerCase() !== "book") : rawTags;
      if (meaningfulTags.length > 0 && pills.length < 6) {
        const label =
          meaningfulTags.length === 1
            ? `#${truncatePill(meaningfulTags[0], 16)}`
            : `# ${meaningfulTags.length} tags`;
        pushPill({
          id: "tags",
          key: "tags",
          kind: "tags",
          label,
          tone: "muted",
          interactive: false,
          title: meaningfulTags.map((t) => `#${t}`).join("  "),
        });
        usedKeys.add("tags");
      }
    }

    // If still quiet? Double-check: a note with activeKeys > 0 might only have had tags/title/custom fields
    if (pills.length === 0 && activeKeys.length > 0) {
      for (const ak of activeKeys) {
        if (pills.length >= 4) break;
        const lk = ak.toLowerCase();
        if (usedKeys.has(lk)) continue;
        const meta = keyMeta[lk];
        if (!meta || !meta.displayValue) continue;
        pushPill({
          id: lk,
          key: ak,
          kind: "text",
          label: truncatePill(meta.displayValue, 22),
          tone: "neutral",
          interactive: false,
          title: `${ak}: ${meta.displayValue}`,
        });
        usedKeys.add(lk);
      }
    }

    const emptyPct = totalCount > 0 ? Math.round((emptyKeys.length / totalCount) * 100) : 0;
    const hygiene =
      typeof ctx.rawMd === "string" && ctx.rawMd.length > 0
        ? auditNoteMetadataHygiene(ctx.rawMd, fm, {
            mode,
            basename: ctx.basename || "",
            path: ctx.path || "",
            canvases: ctx.canvases || [],
            emptyKeys,
            keyMeta,
            liveTelemetry,
          })
        : { issues: [], count: 0 };

    return {
      mode,
      modeLabel,
      totalCount,
      activeKeys,
      emptyKeys,
      systemKeys,
      keyMeta,
      isQuiet: isQuiet || pills.length === 0,
      pills,
      liveTelemetry,
      hygiene,
      telemetry: {
        total: totalCount,
        active: activeKeys.length,
        empty: emptyKeys.length,
        system: systemKeys.length,
        redundant: redundantCount,
        emptyPct,
        hiddenByDefault: emptyKeys.length + systemKeys.length,
        hygieneCount: hygiene.count,
      },
    };
  }

  function addUtcDaysIso(isoStr, deltaDays) {
    const m = String(isoStr || "").match(/^(\d{4})-(\d{2})-(\d{2})/);
    const dt = m
      ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
      : new Date();
    dt.setUTCDate(dt.getUTCDate() + deltaDays);
    return dt.toISOString().slice(0, 10);
  }

  function computeQuickDatePresets(todayStr = "") {
    const base = /^\d{4}-\d{2}-\d{2}$/.test(todayStr)
      ? todayStr
      : new Date().toISOString().slice(0, 10);
    const m = base.match(/^(\d{4})-(\d{2})-(\d{2})/);
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    const dow = dt.getUTCDay(); // 0=Sun..6=Sat
    const daysToNextMon = ((8 - dow) % 7) || 7;
    const daysToNextFri = ((5 - dow + 7) % 7) || 7;
    return [
      { id: "today", label: "Today", iso: base },
      { id: "tomorrow", label: "Tomorrow", iso: addUtcDaysIso(base, 1) },
      { id: "plus3", label: "+3d", iso: addUtcDaysIso(base, 3) },
      { id: "next-mon", label: "Next Mon", iso: addUtcDaysIso(base, daysToNextMon) },
      { id: "next-fri", label: "Next Fri", iso: addUtcDaysIso(base, daysToNextFri) },
    ];
  }

  function findSuggestedCanvasForScript(basename = "", canvases = []) {
    if (!basename || !Array.isArray(canvases) || canvases.length === 0) return null;
    const stop = new Set(["the", "and", "for", "with", "into", "from", "your", "this", "that", "how", "why", "what", "my", "our", "day", "life", "routine", "review", "video", "script"]);
    const tokens = (s) =>
      String(s || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim()
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !stop.has(w));
    const bNorm = normCompare(basename);
    const bToks = tokens(basename);
    if (!bNorm) return null;
    let best = null;
    let bestScore = 0;
    for (const c of canvases) {
      const cName = String(c?.name || "").trim();
      const cPath = String(c?.path || "").trim();
      if (!cName || !cPath) continue;
      const cNorm = normCompare(cName);
      if (!cNorm || cNorm.length < 4) continue;
      let score = 0;
      if (cNorm === bNorm) score = 100;
      else if (cNorm.length >= 8 && (bNorm.includes(cNorm) || cNorm.includes(bNorm))) score = 84;
      else if (bToks.length >= 2) {
        const cSet = new Set(tokens(cName));
        const hits = bToks.filter((w) => cSet.has(w)).length;
        if (hits >= 2) score = Math.round((hits / Math.max(bToks.length, cSet.size, 1)) * 90);
      }
      if (score >= 65 && score > bestScore) {
        bestScore = score;
        best = { name: cName, path: cPath, score };
      }
    }
    return best;
  }

  function computeNoteLiveTelemetry(rawMd = "", fm = {}, ctx = {}) {
    const md = String(rawMd || "");
    const body =
      typeof CORE.extractBodyWithoutFrontmatter === "function"
        ? CORE.extractBodyWithoutFrontmatter(md)
        : md.replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "");
    const mode = ctx.mode || "note";

    // Count body markdown checkboxes
    const openTasks = (body.match(/^\s*[-*]\s*\[ \]\s+\S/gm) || []).length;
    const doneTasks = (body.match(/^\s*[-*]\s*\[[xX]\]\s+\S/gm) || []).length;
    const tasks = { open: openTasks, done: doneTasks, total: openTasks + doneTasks };

    let script = null;
    if (mode === "script") {
      const cleanWords = body
        .replace(/```[\s\S]*?```/g, " ")
        .replace(/!\[\[[^\]]+\]\]/g, " ")
        .replace(/[#>*`|_\[\]\(\)!-]+/g, " ")
        .trim();
      const words = cleanWords ? cleanWords.split(/\s+/).filter(Boolean).length : 0;
      const fmt = stripWikilink(fm.format || "longform").toLowerCase().startsWith("short") ? "short" : "longform";
      const est =
        typeof CORE.estimateSpeakDuration === "function"
          ? CORE.estimateSpeakDuration(words, fmt)
          : {
              words,
              seconds: Math.round((words / 150) * 60),
              minutes: Math.round((words / 150) * 10) / 10,
              label: words < 150 ? `${Math.max(1, Math.round((words / 150) * 60))}s` : `${Math.max(1, Math.round(words / 150))}m`,
              overShortLimit: fmt === "short" && Math.round((words / 150) * 60) > 60,
            };
      const storyboardRef = stripWikilink(fm.storyboard || "");
      const suggestedCanvas = !storyboardRef
        ? findSuggestedCanvasForScript(ctx.basename || "", ctx.canvases || [])
        : null;
      const readiness =
        typeof CORE.computeScriptReadiness === "function"
          ? CORE.computeScriptReadiness(
              {
                format: fmt,
                wordCount: words,
                storyboard: storyboardRef,
                body,
              },
              md
            )
          : {
              hook: /##\s*hook|\bhook\b/i.test(body),
              length: words >= (fmt === "short" ? 40 : 200),
              canvas: Boolean(storyboardRef),
              score: 0,
              total: 3,
              summary: "",
            };
      const manualDuration = !isPropertyValueEmpty(fm.duration) ? stripWikilink(fm.duration) : "";
      script = {
        words,
        format: fmt,
        seconds: est.seconds,
        durationLabel: est.label,
        overShortLimit: Boolean(est.overShortLimit),
        manualDuration,
        readiness,
        readinessSummary: readiness.summary || `Hook ${readiness.hook ? "✓" : "○"} · Length ${readiness.length ? "✓" : "○"} · Canvas ${readiness.canvas ? "✓" : "○"}`,
        storyboardRef,
        suggestedCanvas,
      };
    }

    return { tasks, script };
  }

  function auditNoteMetadataHygiene(rawMd = "", fm = {}, ctx = {}) {
    const issues = [];
    const md = String(rawMd || "");
    const mode = ctx.mode || "note";
    const filePath = String(ctx.path || "");

    // 1. Invalid Obsidian tags (e.g., spaces in tags like "morning routine")
    if (typeof CORE.auditNoteTags === "function") {
      const tagAudit = CORE.auditNoteTags(md, filePath);
      if (tagAudit && tagAudit.hasInvalid && tagAudit.changes.length > 0) {
        const preview = tagAudit.changes
          .slice(0, 2)
          .map((c) => `${c.from} → ${c.to}`)
          .join(", ");
        const extra = tagAudit.changes.length > 2 ? ` +${tagAudit.changes.length - 2}` : "";
        issues.push({
          id: "fix-tags",
          kind: "fix-tags",
          label: `Fix ${tagAudit.changes.length} invalid ${tagAudit.changes.length === 1 ? "tag" : "tags"}`,
          detail: `${preview}${extra}`,
          count: tagAudit.changes.length,
        });
      }
    }

    // 2. Redundant duplicate `type` when script already defines `format`
    if (mode === "script" && !isPropertyValueEmpty(fm.format) && Object.prototype.hasOwnProperty.call(fm, "type")) {
      const fmtVal = stripWikilink(fm.format).toLowerCase();
      const typeVals = toList(fm.type).map((t) => t.toLowerCase());
      const overlaps =
        typeVals.length === 0 ||
        typeVals.every((t) => t === fmtVal || t === `${fmtVal}form` || (fmtVal === "short" && t === "shortform") || t === "script");
      if (overlaps) {
        issues.push({
          id: "dedupe-type",
          kind: "dedupe-type",
          label: "Remove duplicate type",
          detail: `duplicates format: ${stripWikilink(fm.format)}`,
          keys: ["type"],
          count: 1,
        });
      }
    }

    // 3. Stale empty placeholder keys (views:, goal: '[[]]', total: "0", 16 blank Person fields, etc.)
    // Skip Template files and avoid flagging 1–2 intentional active schema slots (due/deadline/achieved/storyboard)
    const INTENTIONAL_OPEN_SLOTS = new Set(["due", "deadline", "target_date", "achieved", "completed", "storyboard", "platforms", "area"]);
    if (mode !== "template" && !filePath.toLowerCase().startsWith("templates/")) {
      const emptyKeys = Array.isArray(ctx.emptyKeys) ? ctx.emptyKeys : [];
      const nonIntentional = emptyKeys.filter((k) => !INTENTIONAL_OPEN_SLOTS.has(String(k || "").toLowerCase()));
      const prunable = nonIntentional.length > 0 || emptyKeys.length >= 3 ? emptyKeys : [];
      if (prunable.length > 0) {
        const preview = prunable.slice(0, 3).join(", ") + (prunable.length > 3 ? ` +${prunable.length - 3}` : "");
        issues.push({
          id: "prune-empty",
          kind: "prune-empty",
          label: `Prune ${prunable.length} empty ${prunable.length === 1 ? "field" : "fields"}`,
          detail: preview,
          keys: prunable.slice(),
          count: prunable.length,
        });
      }
    }

    // 4. High-confidence unlinked matching Storyboard Canvas for scripts
    const suggestedCanvas = ctx.liveTelemetry?.script?.suggestedCanvas;
    if (mode === "script" && suggestedCanvas && suggestedCanvas.name) {
      issues.push({
        id: "link-storyboard",
        kind: "link-storyboard",
        label: `Link storyboard`,
        detail: `[[${suggestedCanvas.name}.canvas]]`,
        canvasName: suggestedCanvas.name,
        canvasPath: suggestedCanvas.path,
        count: 1,
      });
    }

    return { issues, count: issues.length };
  }

  function removeFrontmatterKeys(rawMd = "", keysToRemove = []) {
    const text = String(rawMd || "");
    const dropSet = new Set((keysToRemove || []).map((k) => String(k || "").trim().toLowerCase()).filter(Boolean));
    if (dropSet.size === 0) return text;
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
    if (!m) return text;
    const nl = text.includes("\r\n") ? "\r\n" : "\n";
    const lines = m[1].split(/\r?\n/);
    const kept = [];
    let skipping = false;
    for (const line of lines) {
      const isTopKey = !/^\s/.test(line) && /^([A-Za-z0-9_ -]+):[ \t]*(.*)$/.test(line);
      if (isTopKey) {
        const key = line.match(/^([A-Za-z0-9_ -]+):/)[1].trim().toLowerCase();
        skipping = dropSet.has(key);
        if (!skipping) kept.push(line);
      } else {
        if (!skipping) kept.push(line);
      }
    }
    if (kept.length === lines.length) return text;
    return `---${nl}${kept.join(nl)}${nl}---${m[2]}${text.slice(m[0].length)}`;
  }

  function patchFrontmatterArrayKey(rawMd = "", targetKey = "", items = []) {
    const text = String(rawMd || "");
    const key = String(targetKey || "").trim();
    if (!key) return text;
    const clean = (Array.isArray(items) ? items : []).map((v) => String(v || "").trim()).filter(Boolean);
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
    const nl = text.includes("\r\n") ? "\r\n" : "\n";
    const blockLines = clean.length > 0 ? [`${key}:`, ...clean.map((v) => `  - ${v}`)] : [`${key}: []`];
    if (!m) {
      return `---${nl}${blockLines.join(nl)}${nl}---${nl}${text}`;
    }
    const lines = m[1].split(/\r?\n/);
    const next = [];
    let replaced = false;
    let skippingChildren = false;
    for (const line of lines) {
      const isTopKey = !/^\s/.test(line) && /^([A-Za-z0-9_ -]+):[ \t]*(.*)$/.test(line);
      if (isTopKey) {
        skippingChildren = false;
        const origKey = line.match(/^([A-Za-z0-9_ -]+):/)[1].trim();
        if (origKey.toLowerCase() === key.toLowerCase()) {
          replaced = true;
          skippingChildren = true;
          next.push(...(clean.length > 0 ? [`${origKey}:`, ...clean.map((v) => `  - ${v}`)] : [`${origKey}: []`]));
          continue;
        }
        next.push(line);
      } else if (!skippingChildren) {
        next.push(line);
      }
    }
    if (!replaced) next.push(...blockLines);
    return `---${nl}${next.join(nl)}${nl}---${m[2]}${text.slice(m[0].length)}`;
  }

  function applyNoteHygieneFix(rawMd = "", fixOrList = null, ctx = {}) {
    let cur = String(rawMd || "");
    const fixes = Array.isArray(fixOrList) ? fixOrList : fixOrList ? [fixOrList] : [];
    let appliedCount = 0;
    const labels = [];

    for (const fix of fixes) {
      if (!fix || !fix.kind) continue;
      const before = cur;
      if (fix.kind === "fix-tags" && typeof CORE.repairNoteTagsMarkdown === "function") {
        const rep = CORE.repairNoteTagsMarkdown(cur, ctx.path || "");
        if (rep && rep.changed) cur = rep.markdown;
      } else if (fix.kind === "dedupe-type") {
        cur = removeFrontmatterKeys(cur, fix.keys || ["type"]);
      } else if (fix.kind === "prune-empty") {
        cur = removeFrontmatterKeys(cur, fix.keys || []);
      } else if (fix.kind === "link-storyboard" && fix.canvasName) {
        cur = patchFrontmatterScalarKeys(cur, { storyboard: `[[${fix.canvasName}.canvas]]` });
      }
      if (cur !== before) {
        appliedCount++;
        labels.push(fix.label || fix.kind);
      }
    }

    return {
      changed: cur !== String(rawMd || ""),
      markdown: cur,
      appliedCount,
      summary: labels.join(" · "),
    };
  }

  function patchFrontmatterScalarKeys(rawMd = "", patch = {}) {
    const text = String(rawMd || "");
    const entries = Object.entries(patch || {});
    if (entries.length === 0) return text;
    const formatScalar = (v) => {
      if (typeof v === "boolean") return v ? "true" : "false";
      if (typeof v === "number") return String(v);
      if (v === null || v === undefined) return "";
      const s = String(v);
      if (/[:#[\]{},&*?|>!'"%@`]|^\s|\s$/.test(s)) return JSON.stringify(s);
      return s;
    };
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---(\r?\n|$)/);
    if (!m) {
      const head = entries.map(([k, v]) => `${k}: ${formatScalar(v)}`).join("\n");
      return `---\n${head}\n---\n${text}`;
    }
    const nl = text.includes("\r\n") ? "\r\n" : "\n";
    const lines = m[1].split(/\r?\n/);
    const applied = new Set();
    const nextLines = lines.map((line) => {
      const km = line.match(/^([A-Za-z0-9_ -]+):[ \t]*(.*)$/);
      if (!km || /^\s/.test(line)) return line;
      const origKey = km[1].trim();
      const hit = entries.find(([pk]) => pk.toLowerCase() === origKey.toLowerCase());
      if (!hit) return line;
      applied.add(hit[0].toLowerCase());
      return `${origKey}: ${formatScalar(hit[1])}`;
    });
    for (const [k, v] of entries) {
      if (!applied.has(k.toLowerCase())) {
        nextLines.push(`${k}: ${formatScalar(v)}`);
      }
    }
    return `---${nl}${nextLines.join(nl)}${nl}---${m[2]}${text.slice(m[0].length)}`;
  }

  Object.assign(CORE, {
    PROPERTY_SYSTEM_KEYS: SYSTEM_KEYS,
    PROPERTY_BOOK_SECONDARY_KEYS: BOOK_SECONDARY_KEYS,
    PROPERTY_FULL_SPAN_KEYS: FULL_SPAN_KEYS,
    SCRIPT_STAGE_OPTIONS,
    SCRIPT_FORMAT_OPTIONS,
    DEFAULT_PLATFORM_OPTIONS,
    BOOK_SHELF_OPTIONS,
    PROJECT_STATUS_OPTIONS,
    isPropertyValueEmpty,
    inferPropertiesNoteMode,
    classifyNoteProperty,
    analyzeNoteProperties,
    computeQuickDatePresets,
    computeNoteLiveTelemetry,
    auditNoteMetadataHygiene,
    removeFrontmatterKeys,
    patchFrontmatterArrayKey,
    applyNoteHygieneFix,
    patchFrontmatterScalarKeys,
  });
})();
