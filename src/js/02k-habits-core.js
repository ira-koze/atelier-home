/* ==========================================================================
   NATIVE ATELIER HABITS PURE CORE (02k-habits-core.js)
   Auto-globbed right after 02j-canvas-layout-core.js via build.mjs.
   Pure, deterministic, zero-DOM / zero-Node habit tracking engine:
   - Plain Markdown round-trip (`0-planning/Habits.md`) with inline fields
   - Cadence-aware streaks (daily, weekdays, Nx/week), 30-day rates & weekly goals
   - Immutable toggle, upsert, archive, delete & daily summary helpers
   ========================================================================== */

(function extendCoreWithHabits() {
  const HABIT_COLOR_SWATCHES = [
    { id: "copper", label: "Copper", hex: "#d9844e" },
    { id: "sage", label: "Sage", hex: "#6fa884" },
    { id: "gold", label: "Gold", hex: "#d4af37" },
    { id: "slate", label: "Slate", hex: "#7a9cc6" },
    { id: "plum", label: "Plum", hex: "#a584c4" },
    { id: "crimson", label: "Crimson", hex: "#d65a5a" },
  ];

  const VALID_TIMES = new Set(["morning", "afternoon", "evening", "anytime"]);
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

  function parseIsoUtc(dateStr = "") {
    if (!ISO_DATE_RE.test(String(dateStr || ""))) return null;
    const [y, m, d] = dateStr.split("-").map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    return Number.isNaN(dt.getTime()) ? null : dt;
  }

  function formatIsoUtc(dt) {
    if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return "";
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function shiftIsoDate(dateStr = "", deltaDays = 0) {
    const dt = parseIsoUtc(dateStr);
    if (!dt) return "";
    dt.setUTCDate(dt.getUTCDate() + Math.trunc(Number(deltaDays) || 0));
    return formatIsoUtc(dt);
  }

  function getDayOfWeekUtc(dateStr = "") {
    const dt = parseIsoUtc(dateStr);
    return dt ? dt.getUTCDay() : 0; // 0=Sun..6=Sat
  }

  function getRecentHabitDates(todayStr = "", count = 14) {
    const n = Math.max(1, Math.min(60, Math.round(Number(count) || 14)));
    const base = ISO_DATE_RE.test(todayStr) ? todayStr : formatIsoUtc(new Date());
    const out = [];
    for (let i = n - 1; i >= 0; i--) {
      out.push(shiftIsoDate(base, -i));
    }
    return out;
  }

  function normalizeHabitCadence(raw = "") {
    const s = String(raw || "daily").trim().toLowerCase();
    if (s === "weekdays" || s === "weekday" || s === "mon-fri") return "weekdays";
    const m = /^([1-7])\s*x?\s*(?:\/|\s+per\s+)?\s*(?:w|wk|week)$/i.exec(s);
    if (m) return `${m[1]}x/week`;
    return "daily";
  }

  function parseWeeklyTarget(cadence = "daily") {
    const c = normalizeHabitCadence(cadence);
    if (c === "daily") return 7;
    if (c === "weekdays") return 5;
    const m = /^([1-7])x\/week$/.exec(c);
    return m ? Number(m[1]) : 7;
  }

  function normalizeHabitTime(raw = "") {
    const t = String(raw || "anytime").trim().toLowerCase();
    return VALID_TIMES.has(t) ? t : "anytime";
  }

  function normalizeHabitColor(raw = "") {
    const c = String(raw || "").trim();
    if (/^#[0-9a-f]{3,8}$/i.test(c)) return c;
    return HABIT_COLOR_SWATCHES[0].hex;
  }

  function slugifyHabitId(title = "") {
    const slug = String(title || "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 28);
    return `hab-${slug || "item"}`;
  }

  function isHabitDueOnDate(habit = {}, dateStr = "") {
    if (!habit || habit.archived) return false;
    const cadence = normalizeHabitCadence(habit.cadence);
    if (cadence === "weekdays") {
      const dow = getDayOfWeekUtc(dateStr);
      return dow >= 1 && dow <= 5;
    }
    return true;
  }

  function computeHabitWeekProgress(habit = {}, todayStr = "", weekStartsOn = "sunday") {
    const base = ISO_DATE_RE.test(todayStr) ? todayStr : formatIsoUtc(new Date());
    const dow = getDayOfWeekUtc(base); // 0=Sun..6=Sat
    const startOffset = weekStartsOn === "monday" ? (dow === 0 ? 6 : dow - 1) : dow;
    const logSet = new Set(Array.isArray(habit.log) ? habit.log : []);
    let done = 0;
    for (let i = 0; i <= startOffset; i++) {
      if (logSet.has(shiftIsoDate(base, -i))) done++;
    }
    const target = parseWeeklyTarget(habit.cadence);
    return { done, target, met: done >= target };
  }

  function computeHabitStreak(habit = {}, todayStr = "") {
    const base = ISO_DATE_RE.test(todayStr) ? todayStr : formatIsoUtc(new Date());
    const logSet = new Set(Array.isArray(habit.log) ? habit.log : []);
    if (logSet.size === 0) return { current: 0, best: 0 };

    const cadence = normalizeHabitCadence(habit.cadence);

    // Weekly cadence (e.g. 3x/week): count consecutive 7-day rolling or calendar weeks meeting target
    if (/^[1-7]x\/week$/.test(cadence)) {
      const target = parseWeeklyTarget(cadence);
      const dow = getDayOfWeekUtc(base);
      const thisWeekStart = shiftIsoDate(base, -dow);
      let current = 0;
      for (let w = 0; w < 52; w++) {
        const ws = shiftIsoDate(thisWeekStart, -w * 7);
        let hits = 0;
        for (let d = 0; d < 7; d++) {
          if (logSet.has(shiftIsoDate(ws, d))) hits++;
        }
        if (hits >= target) {
          current++;
        } else if (w === 0) {
          // Current week still in progress — don't break streak yet if previous week met target
          continue;
        } else {
          break;
        }
      }
      return { current, best: current, unit: "w" };
    }

    // Daily or Weekdays cadence
    const isDue = (ds) => {
      if (cadence === "weekdays") {
        const d = getDayOfWeekUtc(ds);
        return d >= 1 && d <= 5;
      }
      return true;
    };

    // Current streak: start from today if logged, otherwise yesterday (so morning before check-in preserves active streak)
    let current = 0;
    let cursor = logSet.has(base) ? base : shiftIsoDate(base, -1);
    for (let guard = 0; guard < 365; guard++) {
      if (!isDue(cursor)) {
        if (logSet.has(cursor)) current++;
        cursor = shiftIsoDate(cursor, -1);
        continue;
      }
      if (logSet.has(cursor)) {
        current++;
        cursor = shiftIsoDate(cursor, -1);
      } else {
        break;
      }
    }

    // Best streak across recorded dates
    const sorted = Array.from(logSet).filter((d) => ISO_DATE_RE.test(d)).sort();
    let best = current;
    let run = 0;
    let prev = "";
    for (const ds of sorted) {
      if (!prev) {
        run = 1;
      } else {
        // Check if every due day between prev and ds is covered
        let gapBroken = false;
        let step = shiftIsoDate(prev, 1);
        let steps = 0;
        while (step && step < ds && steps < 10) {
          if (isDue(step)) {
            gapBroken = true;
            break;
          }
          step = shiftIsoDate(step, 1);
          steps++;
        }
        if (steps >= 10 || gapBroken) run = 1;
        else run++;
      }
      if (run > best) best = run;
      prev = ds;
    }

    return { current, best, unit: "d" };
  }

  function computeHabit30dRate(habit = {}, todayStr = "") {
    const base = ISO_DATE_RE.test(todayStr) ? todayStr : formatIsoUtc(new Date());
    const logSet = new Set(Array.isArray(habit.log) ? habit.log : []);
    const cadence = normalizeHabitCadence(habit.cadence);
    let expected = 0;
    let done = 0;
    for (let i = 0; i < 30; i++) {
      const ds = shiftIsoDate(base, -i);
      const due = cadence === "weekdays" ? getDayOfWeekUtc(ds) >= 1 && getDayOfWeekUtc(ds) <= 5 : true;
      if (due) expected++;
      if (logSet.has(ds)) done++;
    }
    if (/^[1-7]x\/week$/.test(cadence)) {
      expected = Math.round((parseWeeklyTarget(cadence) / 7) * 30);
    }
    if (expected <= 0) return 0;
    return Math.min(100, Math.round((done / expected) * 100));
  }

  function enrichHabit(rawHabit, todayStr = "") {
    const base = ISO_DATE_RE.test(todayStr) ? todayStr : formatIsoUtc(new Date());
    const cleanLog = Array.from(
      new Set((Array.isArray(rawHabit.log) ? rawHabit.log : []).map((d) => String(d || "").trim()).filter((d) => ISO_DATE_RE.test(d)))
    ).sort();
    const habit = {
      id: String(rawHabit.id || slugifyHabitId(rawHabit.title)).trim(),
      title: String(rawHabit.title || "Untitled Habit").trim(),
      cadence: normalizeHabitCadence(rawHabit.cadence),
      timeOfDay: normalizeHabitTime(rawHabit.timeOfDay || rawHabit.time),
      color: normalizeHabitColor(rawHabit.color),
      archived: Boolean(rawHabit.archived),
      log: cleanLog,
    };
    const streak = computeHabitStreak(habit, base);
    const week = computeHabitWeekProgress(habit, base);
    habit.doneToday = cleanLog.includes(base);
    habit.dueToday = isHabitDueOnDate(habit, base);
    habit.currentStreak = streak.current;
    habit.bestStreak = streak.best;
    habit.streakUnit = streak.unit || "d";
    habit.weekDone = week.done;
    habit.weekTarget = week.target;
    habit.rate30d = computeHabit30dRate(habit, base);
    return habit;
  }

  function parseHabitsMarkdown(content = "", todayStr = "") {
    const text = String(content || "");
    if (!text.trim()) return [];
    const base = ISO_DATE_RE.test(todayStr) ? todayStr : formatIsoUtc(new Date());
    const lines = text.split(/\r?\n/);
    const habits = [];
    const seenIds = new Set();

    for (const line of lines) {
      const m = /^\s*-\s+\[([ xX])\]\s+(.+?)\s*$/.exec(line);
      if (!m) continue;
      const checked = m[1].toLowerCase() === "x";
      let body = m[2];
      const fields = {};
      body = body
        .replace(/\[([a-zA-Z0-9_-]+)::([^\]]*)\]/g, (_full, k, v) => {
          fields[k.toLowerCase()] = String(v || "").trim();
          return "";
        })
        .replace(/\s{2,}/g, " ")
        .trim();
      if (!body) continue;

      const logDates = String(fields.log || "")
        .split(/[,\s]+/)
        .map((s) => s.trim())
        .filter((s) => ISO_DATE_RE.test(s));
      // If user manually checked `- [x]` in Obsidian without adding today to log, honor it
      if (checked && !logDates.includes(base) && !fields.log) {
        logDates.push(base);
      }

      let id = fields.id || slugifyHabitId(body);
      let n = 2;
      while (seenIds.has(id)) {
        id = `${fields.id || slugifyHabitId(body)}-${n}`;
        n++;
      }
      seenIds.add(id);

      habits.push(
        enrichHabit(
          {
            id,
            title: body,
            cadence: fields.cadence || "daily",
            timeOfDay: fields.time || fields.timeofday || "anytime",
            color: fields.color || HABIT_COLOR_SWATCHES[habits.length % HABIT_COLOR_SWATCHES.length].hex,
            archived: fields.archived === "true" || fields.archived === "1",
            log: logDates,
          },
          base
        )
      );
    }

    return habits;
  }

  function serializeHabitsMarkdown(habits = [], todayStr = "") {
    const base = ISO_DATE_RE.test(todayStr) ? todayStr : formatIsoUtc(new Date());
    const list = Array.isArray(habits) ? habits : [];
    const lines = [
      "---",
      "type: atelier-habits",
      `updated: ${base}`,
      "atelier_ignore_tasks: true",
      "---",
      "",
      "# Habits",
      "",
    ];

    for (const raw of list) {
      const h = enrichHabit(raw, base);
      const box = h.doneToday ? "x" : " ";
      const parts = [
        `- [${box}] ${h.title}`,
        `[id::${h.id}]`,
        `[cadence::${h.cadence}]`,
        `[time::${h.timeOfDay}]`,
        `[color::${h.color}]`,
      ];
      if (h.archived) parts.push("[archived::true]");
      if (h.log.length > 0) parts.push(`[log::${h.log.join(",")}]`);
      lines.push(parts.join(" "));
    }

    lines.push("");
    return lines.join("\n");
  }

  function toggleHabitLogDate(habits = [], habitId = "", dateStr = "", todayStr = "") {
    const targetDate = ISO_DATE_RE.test(dateStr) ? dateStr : formatIsoUtc(new Date());
    const base = ISO_DATE_RE.test(todayStr) ? todayStr : targetDate;
    let toggledTo = false;
    const next = (Array.isArray(habits) ? habits : []).map((h) => {
      if (h.id !== habitId) return enrichHabit(h, base);
      const set = new Set(Array.isArray(h.log) ? h.log : []);
      if (set.has(targetDate)) {
        set.delete(targetDate);
        toggledTo = false;
      } else {
        set.add(targetDate);
        toggledTo = true;
      }
      return enrichHabit(Object.assign({}, h, { log: Array.from(set).sort() }), base);
    });
    return { habits: next, completed: toggledTo };
  }

  function upsertHabit(habits = [], patch = {}, todayStr = "") {
    const base = ISO_DATE_RE.test(todayStr) ? todayStr : formatIsoUtc(new Date());
    const list = Array.isArray(habits) ? habits.slice() : [];
    const cleanTitle = String(patch.title || "").trim();
    if (!cleanTitle) return list.map((h) => enrichHabit(h, base));

    const idx = patch.id ? list.findIndex((h) => h.id === patch.id) : -1;
    if (idx >= 0) {
      const updated = enrichHabit(
        Object.assign({}, list[idx], {
          title: cleanTitle,
          cadence: patch.cadence !== undefined ? patch.cadence : list[idx].cadence,
          timeOfDay: patch.timeOfDay !== undefined ? patch.timeOfDay : list[idx].timeOfDay,
          color: patch.color !== undefined ? patch.color : list[idx].color,
          archived: patch.archived !== undefined ? Boolean(patch.archived) : list[idx].archived,
        }),
        base
      );
      list[idx] = updated;
      return list.map((h) => enrichHabit(h, base));
    }

    const existingIds = new Set(list.map((h) => h.id));
    let newId = slugifyHabitId(cleanTitle);
    let n = 2;
    while (existingIds.has(newId)) {
      newId = `${slugifyHabitId(cleanTitle)}-${n}`;
      n++;
    }
    const created = enrichHabit(
      {
        id: newId,
        title: cleanTitle,
        cadence: patch.cadence || "daily",
        timeOfDay: patch.timeOfDay || "anytime",
        color: patch.color || HABIT_COLOR_SWATCHES[list.length % HABIT_COLOR_SWATCHES.length].hex,
        archived: false,
        log: Array.isArray(patch.log) ? patch.log : [],
      },
      base
    );
    list.push(created);
    return list.map((h) => enrichHabit(h, base));
  }

  function archiveHabit(habits = [], habitId = "", archived = true, todayStr = "") {
    const base = ISO_DATE_RE.test(todayStr) ? todayStr : formatIsoUtc(new Date());
    return (Array.isArray(habits) ? habits : []).map((h) =>
      h.id === habitId ? enrichHabit(Object.assign({}, h, { archived: Boolean(archived) }), base) : enrichHabit(h, base)
    );
  }

  function deleteHabit(habits = [], habitId = "") {
    return (Array.isArray(habits) ? habits : []).filter((h) => h.id !== habitId);
  }

  function computeDailyHabitSummary(habits = [], dateStr = "") {
    const base = ISO_DATE_RE.test(dateStr) ? dateStr : formatIsoUtc(new Date());
    const active = (Array.isArray(habits) ? habits : []).filter((h) => !h.archived);
    const due = active.filter((h) => isHabitDueOnDate(h, base));
    const doneDue = due.filter((h) => (Array.isArray(h.log) ? h.log.includes(base) : false)).length;
    const totalDue = due.length;
    const pct = totalDue > 0 ? Math.round((doneDue / totalDue) * 100) : 0;
    const activeStreaks = active.filter((h) => (Number(h.currentStreak) || 0) > 0).length;
    const avgRate30d =
      active.length > 0 ? Math.round(active.reduce((sum, h) => sum + (Number(h.rate30d) || 0), 0) / active.length) : 0;
    return {
      totalActive: active.length,
      totalDue,
      doneDue,
      pct,
      allDone: totalDue > 0 && doneDue === totalDue,
      activeStreaks,
      avgRate30d,
    };
  }

  Object.assign(CORE, {
    HABIT_COLOR_SWATCHES,
    getRecentHabitDates,
    isHabitDueOnDate,
    computeHabitStreak,
    computeHabit30dRate,
    computeHabitWeekProgress,
    parseHabitsMarkdown,
    serializeHabitsMarkdown,
    toggleHabitLogDate,
    upsertHabit,
    archiveHabit,
    deleteHabit,
    computeDailyHabitSummary,
  });
})();
