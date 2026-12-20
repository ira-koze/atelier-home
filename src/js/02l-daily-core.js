/* ==========================================================================
   DAILY NOTE & LIVING DAILY BRIEF PURE CORE (02l-daily-core.js)
   Auto-globbed right after 02k-habits-core.js via build.mjs.
   Pure, deterministic, zero-DOM / zero-Node daily note intelligence:
   - Pure UTC temporal context (weekday, ISO week, day-of-year, days left)
   - 7-day interactive Week Strip calculator
   - Bare stub detection & zero-loss non-destructive hydration
   - Clean section-aware task / intention / win / prompt Markdown insertion
   - Vault-wide Daily Brief aggregation (tasks, Day Arc, habits, jots, touched)
   - Personal Lore / Vault Echo selector & rotating Stoic/editorial prompts
   ========================================================================== */

(function extendCoreWithDailyBrief() {
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const FULL_WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
  const FULL_MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const STUB_FM_KEYS = new Set([
    "created", "modified", "updated", "cssclasses", "cssclass", "date", "week", "tags", "intention", "energy", "mood",
  ]);

  const MORNING_PROMPTS = [
    "What one thing would make today a win?",
    "What am I protecting my attention from today?",
    "Where does my best energy belong first?",
    "What friction can I remove before noon?",
    "Who or what deserves my full presence today?",
    "What would feel good to finish and leave behind?",
  ];

  const EVENING_PROMPTS = [
    "What actually moved the needle today?",
    "One moment worth remembering from today",
    "What created friction — and what's the fix?",
    "What am I grateful for right now?",
    "What's the very first move tomorrow morning?",
    "What surprised me or shifted my thinking today?",
  ];

  function parseIsoUtc(dateStr = "") {
    if (!ISO_DATE_RE.test(String(dateStr || "").trim())) return null;
    const [y, m, d] = String(dateStr).trim().split("-").map(Number);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
    return dt;
  }

  function formatIsoUtc(dt) {
    if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return "";
    return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
  }

  function shiftIsoDate(dateStr = "", deltaDays = 0) {
    const dt = parseIsoUtc(dateStr);
    if (!dt) return "";
    dt.setUTCDate(dt.getUTCDate() + Math.trunc(Number(deltaDays) || 0));
    return formatIsoUtc(dt);
  }

  function computeDailyDateMeta(dateStr = "", todayStr = "") {
    const clean = String(dateStr || "").trim();
    const dt = parseIsoUtc(clean);
    if (!dt) {
      return {
        valid: false,
        dateStr: clean,
        heading: clean || "Daily Note",
        shortLabel: clean,
        weekday: "",
        shortWeekday: "",
        monthName: "",
        shortMonth: "",
        dayNum: 0,
        year: 0,
        prevDate: "",
        prevLabel: "",
        nextDate: "",
        nextLabel: "",
        weekKey: "",
        weekNum: 0,
        monthKey: "",
        monthLabel: "",
        shortMonthLabel: "",
        quarterKey: "",
        dayOfYear: 0,
        daysInYear: 365,
        daysLeftInYear: 0,
        yearPct: 0,
        isToday: false,
        isPast: false,
        isFuture: false,
      };
    }

    const y = dt.getUTCFullYear();
    const mIdx = dt.getUTCMonth();
    const d = dt.getUTCDate();
    const dow = dt.getUTCDay();
    const weekday = FULL_WEEKDAYS[dow];
    const shortWeekday = SHORT_WEEKDAYS[dow];
    const monthName = FULL_MONTHS[mIdx];
    const shortMonth = SHORT_MONTHS[mIdx];

    // ISO-8601 week (nearest Thursday determines ISO week-year)
    const tmp = new Date(Date.UTC(y, mIdx, d));
    const isoDow = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - isoDow);
    const isoYear = tmp.getUTCFullYear();
    const isoYearStart = new Date(Date.UTC(isoYear, 0, 1));
    const weekNum = Math.ceil(((tmp.getTime() - isoYearStart.getTime()) / 86400000 + 1) / 7);
    const weekKey = `${isoYear}-W${String(weekNum).padStart(2, "0")}`;

    const yearStart = new Date(Date.UTC(y, 0, 1));
    const nextYearStart = new Date(Date.UTC(y + 1, 0, 1));
    const daysInYear = Math.round((nextYearStart.getTime() - yearStart.getTime()) / 86400000);
    const dayOfYear = Math.round((dt.getTime() - yearStart.getTime()) / 86400000) + 1;
    const daysLeftInYear = Math.max(0, daysInYear - dayOfYear);
    const yearPct = Math.round((dayOfYear / Math.max(1, daysInYear)) * 100);

    const prevDate = shiftIsoDate(clean, -1);
    const nextDate = shiftIsoDate(clean, 1);
    const prevDt = parseIsoUtc(prevDate);
    const nextDt = parseIsoUtc(nextDate);
    const prevLabel = prevDt ? `${SHORT_MONTHS[prevDt.getUTCMonth()]} ${prevDt.getUTCDate()}` : prevDate;
    const nextLabel = nextDt ? `${SHORT_MONTHS[nextDt.getUTCMonth()]} ${nextDt.getUTCDate()}` : nextDate;

    const monthKey = `${y}-${String(mIdx + 1).padStart(2, "0")}`;
    const quarterNum = Math.floor(mIdx / 3) + 1;
    const cleanToday = ISO_DATE_RE.test(String(todayStr || "").trim()) ? String(todayStr).trim() : "";

    return {
      valid: true,
      dateStr: clean,
      heading: `${weekday} · ${monthName} ${d}, ${y}`,
      shortLabel: `${shortMonth} ${d}`,
      weekday,
      shortWeekday,
      monthName,
      shortMonth,
      dayNum: d,
      year: y,
      prevDate,
      prevLabel,
      nextDate,
      nextLabel,
      weekKey,
      weekNum,
      monthKey,
      monthLabel: `${monthName} ${y}`,
      shortMonthLabel: `${shortMonth} ${y}`,
      quarterKey: `${y}-Q${quarterNum}`,
      dayOfYear,
      daysInYear,
      daysLeftInYear,
      yearPct,
      isToday: Boolean(cleanToday && clean === cleanToday),
      isPast: Boolean(cleanToday && clean < cleanToday),
      isFuture: Boolean(cleanToday && clean > cleanToday),
    };
  }

  /**
   * Builds a 7-day Week Strip centered on the week containing `dateStr`
   * (Sunday-first by default, matching Atelier calendar parity).
   */
  function computeDailyWeekStrip(dateStr = "", dailyDates = null, todayStr = "", weekStartsOn = "sunday") {
    const dt = parseIsoUtc(dateStr);
    if (!dt) return { days: [], prevWeekDate: "", nextWeekDate: "" };
    const set = dailyDates instanceof Set
      ? dailyDates
      : new Set(Array.isArray(dailyDates) ? dailyDates.map((d) => String(d || "").trim()) : []);
    const dow = dt.getUTCDay(); // 0=Sun..6=Sat
    const startOffset = weekStartsOn === "monday" ? (dow === 0 ? 6 : dow - 1) : dow;
    const weekStart = shiftIsoDate(dateStr, -startOffset);
    const days = [];
    for (let i = 0; i < 7; i++) {
      const ds = shiftIsoDate(weekStart, i);
      const dObj = parseIsoUtc(ds);
      const dDow = dObj ? dObj.getUTCDay() : i % 7;
      days.push({
        dateStr: ds,
        dayLetter: DAY_LETTERS[dDow],
        shortWeekday: SHORT_WEEKDAYS[dDow],
        dayNum: dObj ? dObj.getUTCDate() : 0,
        shortLabel: dObj ? `${SHORT_MONTHS[dObj.getUTCMonth()]} ${dObj.getUTCDate()}` : ds,
        hasNote: set.has(ds),
        isSelected: ds === dateStr,
        isToday: Boolean(todayStr && ds === todayStr),
      });
    }
    return {
      days,
      prevWeekDate: shiftIsoDate(dateStr, -7),
      nextWeekDate: shiftIsoDate(dateStr, 7),
    };
  }

  function computeDailyLogStreak(dailyDates, anchorDate = "") {
    if (!ISO_DATE_RE.test(String(anchorDate || "").trim())) return 0;
    const set = dailyDates instanceof Set
      ? dailyDates
      : new Set(Array.isArray(dailyDates) ? dailyDates.map((d) => String(d || "").trim()) : []);
    if (set.size === 0) return 0;
    let cursor = set.has(anchorDate) ? anchorDate : shiftIsoDate(anchorDate, -1);
    let streak = 0;
    for (let guard = 0; guard < 400; guard++) {
      if (set.has(cursor)) {
        streak++;
        cursor = shiftIsoDate(cursor, -1);
      } else {
        break;
      }
    }
    return streak;
  }

  function getDailyReflectionPrompts(dateStr = "", hour = 12, offset = 0) {
    const h = Number.isFinite(Number(hour)) ? Number(hour) : 12;
    const primary = h < 15 ? MORNING_PROMPTS : EVENING_PROMPTS;
    const secondary = h < 15 ? EVENING_PROMPTS : MORNING_PROMPTS;
    const pool = [...primary, ...secondary];
    const meta = computeDailyDateMeta(dateStr);
    const seed = (meta.valid ? meta.dayOfYear : 1) + Math.max(0, Math.trunc(Number(offset) || 0)) * 3;
    const out = [];
    for (let i = 0; i < 3; i++) {
      out.push(pool[(seed + i) % pool.length]);
    }
    return out;
  }

  /**
   * Extracts clean, readable personal reflection excerpts from a past daily note's raw markdown.
   */
  function extractDailyReflectionSnippet(raw = "") {
    const { body } = splitFrontmatterBlock(raw);
    const lines = body.split("\n");
    let inFence = false;
    let lastHeading = "";
    const candidates = [];
    for (const rawLn of lines) {
      const ln = rawLn.trim();
      if (/^(?:```|~~~)/.test(ln)) {
        inFence = !inFence;
        continue;
      }
      if (inFence || !ln) continue;
      if (/^---+$/.test(ln)) continue;
      if (/^[⏮️⬅️]/.test(ln) || /^\*\*[A-Z][a-z]+ of Week/.test(ln)) continue;
      if (/^#{1,6}\s+/.test(ln)) {
        lastHeading = ln.replace(/^#{1,6}\s+/, "").replace(/^\d+\.\s*/, "").replace(/^[^\w]+/, "").trim();
        continue;
      }
      if (/^[-*]\s*\[[ xX]\]/.test(ln)) continue;
      if (/^\|/.test(ln)) continue;
      if (/^[a-z_]+::/i.test(ln) || /`[a-z_]+::`/i.test(ln)) continue;
      const cleaned = ln
        .replace(/^>\s*\[![A-Z]+\]\s*/i, "")
        .replace(/^>\s*/, "")
        .replace(/^[-*]\s+/, "")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, "$2")
        .replace(/\[\[([^\]]+)\]\]/g, "$1")
        .trim();
      if (cleaned.length < 28) continue;
      if (/^(?:what actually moved|tomorrow's single|signal|noise|focus level|energy|skill\/technique|what broke|what i fixed|exact next step|family time|syncs needed):?$/i.test(cleaned)) {
        continue;
      }
      if (/Invalid date/i.test(cleaned)) continue;
      const trimmed = cleaned.length > 220 ? `${cleaned.slice(0, 217).trimEnd()}…` : cleaned;
      candidates.push({ text: trimmed, prompt: lastHeading });
    }
    if (candidates.length === 0) return null;
    // Prefer richer narrative snippets (50–220 chars)
    candidates.sort((a, b) => Math.min(b.text.length, 180) - Math.min(a.text.length, 180));
    return candidates[0];
  }

  /**
   * Selects a personal Vault Echo ("Lore") for `dateStr`:
   * 1. Exact calendar-day anniversary from a past year ("On This Day")
   * 2. Past Daily Note reflections (deterministic per date, rotatable via `offset`)
   * 3. Book highlights / quotes fallback
   */
  function selectDailyEcho(dateStr = "", pastDailyEntries = [], bookQuotes = [], offset = 0) {
    const mmdd = ISO_DATE_RE.test(dateStr) ? dateStr.slice(5) : "";
    const pool = [];

    const validDailies = (Array.isArray(pastDailyEntries) ? pastDailyEntries : [])
      .filter((e) => e && e.date && e.date !== dateStr && e.text)
      .sort((a, b) => String(b.date).localeCompare(String(a.date)));

    for (const e of validDailies) {
      const m = computeDailyDateMeta(e.date);
      const isAnniversary = Boolean(mmdd && e.date.slice(5) === mmdd && e.date.slice(0, 4) !== dateStr.slice(0, 4));
      pool.push({
        kind: isAnniversary ? "anniversary" : "journal",
        badge: isAnniversary ? `On this day · ${m.year}` : m.valid ? `${m.shortMonth} ${m.dayNum}, ${m.year}` : e.date,
        prompt: e.prompt || "",
        text: e.text,
        sourcePath: e.path || "",
        sourceLabel: m.valid ? `${m.shortMonth} ${m.dayNum}, ${m.year}` : e.date,
        priority: isAnniversary ? 0 : 1,
      });
    }

    for (const q of Array.isArray(bookQuotes) ? bookQuotes : []) {
      if (!q || !q.text || String(q.text).trim().length < 24) continue;
      const clean = String(q.text).trim();
      pool.push({
        kind: "book",
        badge: "Reading echo",
        prompt: "",
        text: clean.length > 220 ? `${clean.slice(0, 217).trimEnd()}…` : clean,
        sourcePath: q.bookPath || "",
        sourceLabel: q.bookTitle || "Library",
        priority: 2,
      });
    }

    if (pool.length === 0) return { echo: null, total: 0 };
    pool.sort((a, b) => a.priority - b.priority);
    const meta = computeDailyDateMeta(dateStr);
    const hasAnniversary = pool[0].priority === 0;
    const baseIdx = hasAnniversary ? 0 : (meta.valid ? meta.dayOfYear : 0) % pool.length;
    const idx = (baseIdx + Math.max(0, Math.trunc(Number(offset) || 0))) % pool.length;
    return { echo: pool[idx], total: pool.length };
  }

  function splitFrontmatterBlock(raw = "") {
    const normalized = String(raw || "").replace(/\r\n/g, "\n");
    const m = normalized.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
    if (!m) return { hasFm: false, fmRaw: "", fmLines: [], body: normalized };
    const fmRaw = m[1];
    const fmLines = fmRaw.split("\n");
    const body = normalized.slice(m[0].length);
    return { hasFm: true, fmRaw, fmLines, body };
  }

  function extractFrontmatterKeys(fmLines = []) {
    const keys = [];
    for (const ln of fmLines) {
      const m = ln.match(/^([A-Za-z0-9_-]+)\s*:/);
      if (m) keys.push(m[1].toLowerCase());
    }
    return keys;
  }

  /**
   * Detects auto-created bare stub daily notes (e.g. created by task scheduling
   * before the user opened the day): minimal frontmatter, zero Atelier block,
   * zero headings, zero legacy ObsiBrain widgets.
   */
  function isBareDailyNoteStub(markdown = "") {
    const raw = String(markdown || "").replace(/\r\n/g, "\n");
    if (/```atelier\b/i.test(raw)) return false;
    if (
      raw.includes("scripts/dataview/views/") ||
      raw.includes("meta-bind-button") ||
      raw.includes("<js-todo-callout>") ||
      /```dataview/i.test(raw) ||
      raw.includes("<%")
    ) {
      return false;
    }

    const { hasFm, fmLines, body } = splitFrontmatterBlock(raw);
    if (hasFm) {
      const keys = extractFrontmatterKeys(fmLines);
      if (keys.some((k) => !STUB_FM_KEYS.has(k))) return false;
    }

    if (/^\s*#{1,6}\s+\S/m.test(body)) return false;
    if (/^\s*(?:```|~~~)/m.test(body)) return false;

    return true;
  }

  function isEmptyPlaceholderTaskLine(line = "") {
    if (!/^\s*[-*]\s*\[ \]\s*/.test(line)) return false;
    const stripped = line
      .replace(/^\s*[-*]\s*\[ \]\s*/, "")
      .replace(/\[[^\]]+::[^\]]*\]/g, "")
      .trim();
    return stripped.length === 0;
  }

  /**
   * Non-destructively upgrades a bare stub daily note into a full Atelier v2 Daily Note.
   * Preserves every existing task (with indented subtasks/notes), intention, win,
   * loose prose, and `modified` / `tags` frontmatter lines verbatim.
   */
  function hydrateBareDailyNote(markdown = "", dateStr = "", opts = {}) {
    if (!isBareDailyNoteStub(markdown)) {
      return { changed: false, markdown: String(markdown || "") };
    }

    const { hasFm, fmLines, body } = splitFrontmatterBlock(markdown);
    const preservedFmLines = [];
    if (hasFm) {
      let skipListItems = false;
      for (const ln of fmLines) {
        const keyM = ln.match(/^([A-Za-z0-9_-]+)\s*:/);
        if (keyM) {
          const lk = keyM[1].toLowerCase();
          if (lk === "cssclasses" || lk === "cssclass" || lk === "type" || lk === "date" || lk === "created" || lk === "week") {
            skipListItems = true;
            continue;
          }
          skipListItems = false;
          preservedFmLines.push(ln);
        } else if (!skipListItems) {
          preservedFmLines.push(ln);
        }
      }
    }

    let intention = String(opts.intention || "").trim();
    const initialTasks = [];
    const initialWins = [];
    const extraBody = [];

    const lines = body.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const trimmed = ln.trim();
      if (!trimmed) continue;

      const intM = trimmed.match(/^>\s*\[!INTENTION\]\s*(.*)$/i);
      if (intM) {
        const val = intM[1].trim();
        if (val) intention = val;
        while (i + 1 < lines.length && /^\s*>\s*/.test(lines[i + 1]) && !/^\s*>\s*\[!/i.test(lines[i + 1])) {
          i++;
          const cont = lines[i].replace(/^\s*>\s?/, "").trim();
          if (cont) intention = intention ? `${intention} ${cont}` : cont;
        }
        continue;
      }

      const winM = trimmed.match(/^>\s*\[!WIN\]\s*(.*)$/i);
      if (winM) {
        const val = winM[1].trim();
        const winLines = [val ? `> [!WIN] ${val}` : "> [!WIN] "];
        while (i + 1 < lines.length && /^\s*>\s*/.test(lines[i + 1]) && !/^\s*>\s*\[!/i.test(lines[i + 1])) {
          i++;
          winLines.push(lines[i]);
        }
        if (val || winLines.length > 1) initialWins.push(winLines.join("\n"));
        continue;
      }

      if (/^[-*]\s*\[[ xX]\]\s+/.test(trimmed)) {
        const block = [ln];
        while (i + 1 < lines.length && /^(?:\s{2,}|\t)\S/.test(lines[i + 1])) {
          i++;
          block.push(lines[i]);
        }
        if (!isEmptyPlaceholderTaskLine(block[0])) {
          initialTasks.push(block.join("\n"));
        }
        continue;
      }

      extraBody.push(ln);
    }

    const nextMd = CORE.buildDailyNoteMarkdown(dateStr, {
      ...opts,
      intention,
      initialTasks,
      initialWins,
      extraBody,
      extraFrontmatterLines: preservedFmLines,
    });

    return { changed: true, markdown: nextMd };
  }

  function findReflectBlockLineIndex(lines = []) {
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*```atelier\s*$/i.test(lines[i])) {
        const next = String(lines[i + 1] || "").trim().toLowerCase();
        if (next === "daily-reflect" || next === "daily-footer") return i;
      }
    }
    return -1;
  }

  /**
   * Inserts a task line cleanly into a daily note's Focus / Tasks section
   * (replacing an empty `- [ ]  [due::...]` placeholder if present) and always
   * staying above the closing `daily-reflect` bookend.
   */
  function insertTaskIntoDailyMarkdown(markdown = "", taskLine = "") {
    const cleanTask = String(taskLine || "").trimEnd();
    if (!cleanTask) return String(markdown || "");
    const normalized = String(markdown || "").replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");

    const hIdx = lines.findIndex((l) =>
      /^##\s+(?:Top 3 Focus|Focus|Today['’]?s Tasks|Next Actions|Tasks|Scheduled)\b/i.test(l.trim())
    );
    if (hIdx >= 0) {
      let secEnd = hIdx + 1;
      while (
        secEnd < lines.length &&
        !/^#{1,2}\s+/.test(lines[secEnd].trim()) &&
        !/^\s*```atelier\s*$/i.test(lines[secEnd])
      ) {
        secEnd++;
      }

      for (let i = hIdx + 1; i < secEnd; i++) {
        if (isEmptyPlaceholderTaskLine(lines[i])) {
          lines[i] = cleanTask;
          return lines.join("\n").replace(/\n*$/, "\n");
        }
      }

      let ins = secEnd;
      while (ins > hIdx + 1 && !lines[ins - 1].trim()) ins--;
      if (ins === hIdx + 1) lines.splice(ins, 0, "", cleanTask);
      else lines.splice(ins, 0, cleanTask);
      return lines.join("\n").replace(/\n*$/, "\n");
    }

    const reflectIdx = findReflectBlockLineIndex(lines);
    if (reflectIdx >= 0) {
      let ins = reflectIdx;
      while (ins > 0 && !lines[ins - 1].trim()) ins--;
      lines.splice(ins, 0, "", "## Top 3 Focus", "", cleanTask);
      return lines.join("\n").replace(/\n*$/, "\n");
    }

    const sep = normalized.endsWith("\n") || normalized.length === 0 ? "" : "\n";
    return `${normalized}${sep}${cleanTask}\n`;
  }

  /**
   * Updates the `> [!INTENTION]` callout if present, or keeps intention synced
   * cleanly without introducing empty boilerplate boxes.
   */
  function insertIntentionIntoDailyMarkdown(markdown = "", intentionText = "") {
    const val = String(intentionText || "").trim();
    if (!val) return String(markdown || "");
    const normalized = String(markdown || "").replace(/\r\n/g, "\n");
    const line = `> [!INTENTION] ${val}`;
    if (/>\s*\[!INTENTION\]/i.test(normalized)) {
      return normalized.replace(/>\s*\[!INTENTION\][^\n]*/i, line);
    }
    return normalized;
  }

  /**
   * Inserts a reflection prompt heading (`### <Prompt>`) cleanly right above
   * the `daily-reflect` footer bookend (or at the bottom of the note).
   */
  function insertPromptIntoDailyMarkdown(markdown = "", promptTitle = "") {
    const clean = String(promptTitle || "").trim();
    if (!clean) return String(markdown || "");
    const normalized = String(markdown || "").replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");
    const reflectIdx = findReflectBlockLineIndex(lines);
    const block = ["", `### ${clean}`, "", ""];
    if (reflectIdx >= 0) {
      let ins = reflectIdx;
      while (ins > 0 && !lines[ins - 1].trim()) ins--;
      lines.splice(ins, 0, ...block);
      return lines.join("\n").replace(/\n*$/, "\n");
    }
    return `${normalized.trimEnd()}\n\n### ${clean}\n\n`;
  }

  /**
   * Inserts a `> [!WIN]` callout cleanly under Wins & Evening Wrap (if present)
   * or right above the `daily-reflect` closing bookend.
   */
  function insertWinIntoDailyMarkdown(markdown = "", winText = "") {
    const val = String(winText || "").trim();
    if (!val) return String(markdown || "");
    const normalized = String(markdown || "").replace(/\r\n/g, "\n");
    const line = `> [!WIN] ${val}`;
    if (/^>\s*\[!WIN\]\s*$/im.test(normalized)) {
      return normalized.replace(/^>\s*\[!WIN\]\s*$/im, line);
    }
    const lines = normalized.split("\n");
    const hIdx = lines.findIndex((l) => /^##\s+(?:Wins|Evening Wrap)/i.test(l.trim()));
    if (hIdx >= 0) {
      let secEnd = hIdx + 1;
      while (
        secEnd < lines.length &&
        !/^#{1,2}\s+/.test(lines[secEnd].trim()) &&
        !/^\s*```atelier\s*$/i.test(lines[secEnd])
      ) {
        secEnd++;
      }
      let ins = secEnd;
      while (ins > hIdx + 1 && !lines[ins - 1].trim()) ins--;
      lines.splice(ins, 0, "", line);
      return lines.join("\n").replace(/\n*$/, "\n");
    }
    const reflectIdx = findReflectBlockLineIndex(lines);
    if (reflectIdx >= 0) {
      let ins = reflectIdx;
      while (ins > 0 && !lines[ins - 1].trim()) ins--;
      lines.splice(ins, 0, "", line, "");
      return lines.join("\n").replace(/\n*$/, "\n");
    }
    return `${normalized.trimEnd()}\n\n${line}\n`;
  }

  function normTaskKey(text = "") {
    return String(text || "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function toMinutesHHMM(hhmm = "") {
    const m = String(hhmm || "").trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return null;
    const h = Number(m[1]);
    const mm = Number(m[2]);
    if (!Number.isFinite(h) || !Number.isFinite(mm) || h > 24 || mm > 59) return null;
    return h * 60 + mm;
  }

  function resolveTaskColor(task, projectMeta = {}) {
    if (task?.color) return task.color;
    const list = String(task?.listName || "").trim();
    if (list && projectMeta && projectMeta[list]?.color) return projectMeta[list].color;
    if (list && typeof CORE.projectColor === "function") return CORE.projectColor(list);
    return "#d9844e";
  }

  /**
   * Builds a complete, deterministic Daily Brief model for `dateStr` by unifying:
   * - Tasks inside the daily note itself
   * - Vault tasks (`0-planning/Tasks/*.md`) due, scheduled, or completed on `dateStr`
   * - Synced calendar events on `dateStr`
   * - Habits due on `dateStr`
   * - Native memos / jots written on `dateStr`
   * - Touched notes (Capacities-style notes created/modified on `dateStr`)
   * - 7-day Week Strip, daily log streak & year/week temporal depth
   */
  function buildDailyBriefModel(dateStr = "", sources = {}) {
    const cleanDate = String(dateStr || "").trim();
    const todayStr = String(sources.todayStr || cleanDate).trim();
    const meta = computeDailyDateMeta(cleanDate, todayStr);
    const notePath = String(sources.notePath || "").trim();
    const projectMeta = sources.projectMeta || {};

    // 1. Parse top-level tasks directly inside the daily note
    const noteTasksOpen = [];
    const noteTasksDone = [];
    const noteRaw = String(sources.noteRaw || "").replace(/\r\n/g, "\n");
    const noteLines = noteRaw.split("\n");
    const seenOpenKeys = new Set();
    const seenDoneKeys = new Set();
    let bodyIntention = "";

    for (let i = 0; i < noteLines.length; i++) {
      const ln = noteLines[i];
      if (!bodyIntention) {
        const im = ln.trim().match(/^>\s*\[!INTENTION\]\s*(.+)$/i);
        if (im && im[1].trim()) bodyIntention = im[1].trim();
      }
      // Count top-level tasks only (indented lines are subtasks belonging to their parent)
      const isOpen = /^[-*]\s*\[ \]\s+/.test(ln);
      const isDone = !isOpen && /^[-*]\s*\[[xX]\]\s+/.test(ln);
      if (!isOpen && !isDone) continue;
      const parsed =
        typeof CORE.parseTaskLine === "function"
          ? CORE.parseTaskLine(ln, { path: notePath, line: i, basename: cleanDate }, todayStr)
          : null;
      if (!parsed || !parsed.text) continue;
      const item = {
        ...parsed,
        done: isDone,
        inNote: true,
        rawLine: ln,
        accentColor: resolveTaskColor(parsed, projectMeta),
      };
      const k = normTaskKey(item.text);
      if (isOpen) {
        noteTasksOpen.push(item);
        if (k) seenOpenKeys.add(k);
      } else {
        noteTasksDone.push(item);
        if (k) seenDoneKeys.add(k);
      }
    }

    // 2. Partition vault tasks relevant to `cleanDate` (deduplicated against note tasks)
    const vaultTasksOpen = [];
    const vaultTasksDone = [];
    let overdueCount = 0;

    for (const rawT of Array.isArray(sources.vaultTasks) ? sources.vaultTasks : []) {
      if (!rawT || !rawT.text) continue;
      if (notePath && rawT.path === notePath) continue;
      const due = String(rawT.due || "").trim();
      const scheduled = String(rawT.scheduled || "").trim();
      const completion = String(rawT.completion || "").trim();
      const k = normTaskKey(rawT.text);

      if (rawT.done) {
        const matchesDoneDate = completion === cleanDate || (!completion && (due === cleanDate || scheduled === cleanDate));
        if (matchesDoneDate && (!k || !seenDoneKeys.has(k))) {
          if (k) seenDoneKeys.add(k);
          vaultTasksDone.push({
            ...rawT,
            done: true,
            inNote: false,
            accentColor: resolveTaskColor(rawT, projectMeta),
          });
        }
        continue;
      }

      if (meta.isToday && due && due < todayStr) {
        overdueCount++;
      }

      if (due === cleanDate || scheduled === cleanDate) {
        if (k && seenOpenKeys.has(k)) continue;
        if (k) seenOpenKeys.add(k);
        vaultTasksOpen.push({
          ...rawT,
          done: false,
          inNote: false,
          accentColor: resolveTaskColor(rawT, projectMeta),
        });
      }
    }

    const priRank = (p) => (p === "high" ? 0 : p === "medium" ? 1 : p === "low" ? 2 : 3);
    const sortOpenTasks = (a, b) => {
      const at = toMinutesHHMM(a.startTime);
      const bt = toMinutesHHMM(b.startTime);
      if (at !== null && bt === null) return -1;
      if (at === null && bt !== null) return 1;
      if (at !== null && bt !== null && at !== bt) return at - bt;
      const pr = priRank(a.priority) - priRank(b.priority);
      if (pr !== 0) return pr;
      return String(a.text || "").localeCompare(String(b.text || ""));
    };
    vaultTasksOpen.sort(sortOpenTasks);

    const allOpenTasks = [...noteTasksOpen, ...vaultTasksOpen].sort(sortOpenTasks);
    const allDoneTasks = [...noteTasksDone, ...vaultTasksDone];

    const totalTasks = allOpenTasks.length + allDoneTasks.length;
    const completedTasks = allDoneTasks.length;
    const pct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const nowMin = Number.isFinite(Number(sources.nowMin)) ? Number(sources.nowMin) : null;
    let nextAction = null;
    if (allOpenTasks.length > 0) {
      if (meta.isToday && nowMin !== null) {
        const upcomingTimed = allOpenTasks.find((t) => {
          const st = toMinutesHHMM(t.startTime);
          const en = toMinutesHHMM(t.endTime);
          return st !== null && (en !== null ? en > nowMin : st + 30 > nowMin);
        });
        nextAction = upcomingTimed || allOpenTasks[0];
      } else {
        nextAction = allOpenTasks[0];
      }
    }

    // 3. Build unified timeline blocks (timed tasks from note + vault + timed calendar events)
    const timelineBlocks = [];
    const allDayEvents = [];
    const seenBlockKeys = new Set();

    for (const t of [...allOpenTasks, ...allDoneTasks]) {
      if (!t.startTime) continue;
      const bk = `t|${t.startTime}|${normTaskKey(t.text)}`;
      if (seenBlockKeys.has(bk)) continue;
      seenBlockKeys.add(bk);
      timelineBlocks.push({
        kind: "task",
        title: t.text,
        startTime: t.startTime,
        endTime: t.endTime || "",
        color: t.accentColor || "#d9844e",
        done: Boolean(t.done),
        path: t.path || notePath,
        line: t.line,
        listName: t.listName || "",
        inNote: Boolean(t.inNote),
      });
    }

    for (const ev of Array.isArray(sources.events) ? sources.events : []) {
      if (!ev) continue;
      const title = String(ev.displayTitle || ev.cleanTitle || ev.title || "").trim();
      if (!title) continue;
      if (ev.isAllDay || !ev.startTime) {
        allDayEvents.push({
          title,
          calendar: ev.calendar || "",
          color: ev.color || "#6c9bd2",
        });
        continue;
      }
      const bk = `e|${ev.startTime}|${normTaskKey(title)}`;
      if (seenBlockKeys.has(bk)) continue;
      seenBlockKeys.add(bk);
      timelineBlocks.push({
        kind: "event",
        title,
        startTime: ev.startTime,
        endTime: ev.endTime || "",
        color: ev.color || "#6c9bd2",
        done: false,
        calendar: ev.calendar || "",
      });
    }

    timelineBlocks.sort((a, b) => (toMinutesHHMM(a.startTime) ?? 9999) - (toMinutesHHMM(b.startTime) ?? 9999));

    // 4. Habits due on `cleanDate`
    const habitsDue = [];
    for (const h of Array.isArray(sources.habits) ? sources.habits : []) {
      if (!h || h.archived) continue;
      const isDue = typeof CORE.isHabitDueOnDate === "function" ? CORE.isHabitDueOnDate(h, cleanDate) : true;
      if (!isDue) continue;
      const logSet = new Set(Array.isArray(h.log) ? h.log : []);
      const done = logSet.has(cleanDate);
      const streakObj =
        typeof CORE.computeHabitStreak === "function"
          ? CORE.computeHabitStreak(h, cleanDate)
          : { current: 0 };
      habitsDue.push({
        id: h.id,
        title: h.title,
        color: h.color || "#d9844e",
        done,
        streak: Number(streakObj?.current || 0),
        cadence: h.cadence || "daily",
      });
    }
    const habitsDoneCount = habitsDue.filter((h) => h.done).length;

    // 5. Memos / jots logged on `cleanDate`
    const jots = [];
    for (const m of Array.isArray(sources.memos) ? sources.memos : []) {
      if (!m || m.archived) continue;
      const mDate = String(m.date || (m.timestamp || "").slice(0, 10)).trim();
      if (mDate !== cleanDate) continue;
      const rawBody = String(m.content || m.body || m.text || "").trim();
      if (!rawBody) continue;
      const firstLine = rawBody.split("\n").find((l) => l.trim()) || rawBody;
      const preview = firstLine.replace(/^[-*#>\s]+/, "").trim().slice(0, 140);
      if (!preview) continue;
      jots.push({
        id: m.id || "",
        time: String(m.time || (m.timestamp || "").slice(11, 16) || "").trim(),
        preview,
        tags: Array.isArray(m.tags) ? m.tags.slice(0, 3) : [],
        filePath: m.filePath || m.path || "",
      });
    }
    jots.sort((a, b) => String(b.time || "").localeCompare(String(a.time || "")));

    // 6. Touched notes on `cleanDate` (Capacities-style Date Activity)
    const touchedNotes = Array.isArray(sources.touchedNotes)
      ? sources.touchedNotes.slice(0, 10)
      : [];

    const streak = computeDailyLogStreak(sources.dailyDates, cleanDate);
    const weekStrip = computeDailyWeekStrip(cleanDate, sources.dailyDates, todayStr, sources.weekStartsOn || "sunday");
    const intention = String(sources.intention || bodyIntention || "").trim();
    const energy = Number.isFinite(Number(sources.energy)) ? Math.max(0, Math.min(5, Math.round(Number(sources.energy)))) : 0;

    return {
      dateStr: cleanDate,
      todayStr,
      meta,
      weekStrip,
      streak,
      intention,
      energy,
      noteTasksOpen,
      noteTasksDone,
      vaultTasksOpen,
      vaultTasksDone,
      allOpenTasks,
      allDoneTasks,
      overdueCount,
      totalTasks,
      completedTasks,
      pct,
      nextAction,
      timelineBlocks,
      allDayEvents,
      habitsDue,
      habitsDoneCount,
      habitsTotalCount: habitsDue.length,
      jots,
      touchedNotes,
    };
  }

  Object.assign(CORE, {
    computeDailyDateMeta,
    computeDailyWeekStrip,
    computeDailyLogStreak,
    getDailyReflectionPrompts,
    extractDailyReflectionSnippet,
    selectDailyEcho,
    isBareDailyNoteStub,
    hydrateBareDailyNote,
    insertTaskIntoDailyMarkdown,
    insertIntentionIntoDailyMarkdown,
    insertPromptIntoDailyMarkdown,
    insertWinIntoDailyMarkdown,
    buildDailyBriefModel,
  });
})();
