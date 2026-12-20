/* ==========================================================================
   LIVING NOTES v2 BOOKEND PURE CORE (02n-living-notes-core.js)
   Auto-globbed right after 02m-prompts-core.js via build.mjs.
   Pure, deterministic, zero-DOM / zero-Node intelligence for ALL Atelier
   living note types (`project`, `weekly`, `monthly`, `quarterly`, `yearly`,
   `goal`, `area`) and unified Closing Reflection bookends (`*-reflect`).
   ========================================================================== */

(function extendCoreWithLivingNotes() {
  const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  const FULL_MONTHS = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ];
  const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const SHORT_WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];

  const LIVING_NOTE_MODES = ["project", "weekly", "monthly", "quarterly", "yearly", "goal", "area"];
  const PERIODIC_MODES = ["weekly", "monthly", "quarterly", "yearly"];
  const REFLECT_BLOCK_MODES = [
    "daily-reflect",
    "daily-footer",
    "weekly-reflect",
    "monthly-reflect",
    "quarterly-reflect",
    "yearly-reflect",
    "project-reflect",
    "goal-reflect",
    "area-reflect",
    "reflect",
  ];

  const KICKER_MAP = {
    project: "PROJECT",
    weekly: "WEEKLY REVIEW",
    monthly: "MONTHLY REVIEW",
    quarterly: "QUARTERLY REVIEW",
    yearly: "YEARLY REVIEW",
    goal: "GOAL",
    area: "AREA",
  };

  const PLACEHOLDER_SUMMARY_RE =
    /^(?:define what finished looks like|define the outcome and why it matters|what does excellence look like)/i;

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

  function isoWeekKeyFromDate(dateStr = "") {
    const dt = parseIsoUtc(dateStr);
    if (!dt) return "";
    const tmp = new Date(dt.getTime());
    const isoDow = tmp.getUTCDay() || 7;
    tmp.setUTCDate(tmp.getUTCDate() + 4 - isoDow);
    const isoYear = tmp.getUTCFullYear();
    const isoYearStart = new Date(Date.UTC(isoYear, 0, 1));
    const weekNum = Math.ceil(((tmp.getTime() - isoYearStart.getTime()) / 86400000 + 1) / 7);
    return `${isoYear}-W${String(weekNum).padStart(2, "0")}`;
  }

  function formatShortDate(dateStr = "") {
    const dt = parseIsoUtc(dateStr);
    if (!dt) return String(dateStr || "");
    return `${SHORT_MONTHS[dt.getUTCMonth()]} ${dt.getUTCDate()}`;
  }

  function cleanWikiTarget(raw = "") {
    const s = String(raw || "").trim();
    if (!s) return "";
    // Take first entry if pipe-separated legacy parentgoals ("[[A]] | [[B]]")
    const first = s.includes("]]") ? s.split(/\]\]\s*\|\s*\[\[/)[0] : s;
    const stripped = first.replace(/[\[\]"']/g, "").split("|")[0].trim();
    if (!stripped) return "";
    const slash = stripped.lastIndexOf("/");
    const base = slash >= 0 ? stripped.slice(slash + 1) : stripped;
    return base.replace(/\.md$/i, "").trim();
  }

  function extractWikiPathHint(raw = "") {
    const s = String(raw || "").trim();
    if (!s) return "";
    const first = s.includes("]]") ? s.split(/\]\]\s*\|\s*\[\[/)[0] : s;
    const stripped = first.replace(/[\[\]"']/g, "").split("|")[0].trim();
    return stripped;
  }

  function normKey(text = "") {
    return String(text || "")
      .toLowerCase()
      .replace(/\s+/g, " ")
      .trim();
  }

  function isLivingNoteMode(mode = "") {
    return LIVING_NOTE_MODES.includes(String(mode || "").trim().toLowerCase());
  }

  function isPeriodicMode(mode = "") {
    return PERIODIC_MODES.includes(String(mode || "").trim().toLowerCase());
  }

  function isReflectBlockMode(mode = "") {
    const m = String(mode || "").trim().toLowerCase();
    return REFLECT_BLOCK_MODES.includes(m) || /^[a-z]+-reflect$/.test(m);
  }

  function resolveReflectKind(mode = "", fmType = "", filePath = "") {
    const m = String(mode || "").trim().toLowerCase();
    if (m === "daily-reflect" || m === "daily-footer") return "daily";
    const suff = m.match(/^([a-z]+)-reflect$/);
    if (suff) {
      const k = suff[1];
      if (k === "daily" || LIVING_NOTE_MODES.includes(k)) return k;
    }
    const ft = String(fmType || "").trim().toLowerCase();
    if (ft === "daily" || LIVING_NOTE_MODES.includes(ft)) return ft;
    const pl = String(filePath || "").toLowerCase();
    if (pl.includes("1-daily") || /\/\d{4}-\d{2}-\d{2}\.md$/.test(pl)) return "daily";
    if (pl.includes("2-weekly") || /\/\d{4}-w\d{2}\.md$/.test(pl)) return "weekly";
    if (pl.includes("3-monthly") || /\/\d{4}-\d{2}\.md$/.test(pl)) return "monthly";
    if (pl.includes("4-quarterly") || /\/\d{4}-q[1-4]\.md$/.test(pl)) return "quarterly";
    if (pl.includes("5-yearly") || /\/\d{4}\.md$/.test(pl)) return "yearly";
    if (pl.includes("0-goals")) return "goal";
    if (pl.includes("2-areas")) return "area";
    if (pl.includes("1-projects")) return "project";
    return "daily";
  }

  /**
   * Computes exact UTC period window (`startDate`..`endDate`), navigation keys
   * (`prevKey` / `nextKey`), human label, elapsed percentage, and (for weekly)
   * all 7 day slots.
   */
  function computePeriodWindow(kind = "weekly", key = "", todayStr = "") {
    const k = String(kind || "weekly").trim().toLowerCase();
    const cleanToday = ISO_DATE_RE.test(String(todayStr || "").trim())
      ? String(todayStr).trim()
      : formatIsoUtc(new Date());
    const todayDt = parseIsoUtc(cleanToday) || new Date();
    const rawKey = String(key || "").trim();

    let startDate = "";
    let endDate = "";
    let resolvedKey = rawKey;
    let label = rawKey;
    let shortLabel = rawKey;
    let prevKey = "";
    let nextKey = "";
    let days = [];

    if (k === "weekly") {
      const wm = rawKey.match(/^(\d{4})-W(\d{1,2})$/i);
      let year = todayDt.getUTCFullYear();
      let week = 1;
      if (wm) {
        year = Number(wm[1]);
        week = Math.max(1, Math.min(53, Number(wm[2])));
      } else {
        const fallbackKey = isoWeekKeyFromDate(cleanToday);
        const fm = fallbackKey.match(/^(\d{4})-W(\d{2})$/);
        if (fm) {
          year = Number(fm[1]);
          week = Number(fm[2]);
        }
      }
      resolvedKey = `${year}-W${String(week).padStart(2, "0")}`;
      // ISO-8601 week 1 always contains January 4
      const jan4 = new Date(Date.UTC(year, 0, 4));
      const jan4IsoDow = jan4.getUTCDay() || 7;
      const week1Mon = new Date(jan4.getTime());
      week1Mon.setUTCDate(jan4.getUTCDate() - (jan4IsoDow - 1));
      const targetMon = new Date(week1Mon.getTime());
      targetMon.setUTCDate(week1Mon.getUTCDate() + (week - 1) * 7);
      startDate = formatIsoUtc(targetMon);
      endDate = shiftIsoDate(startDate, 6);
      prevKey = isoWeekKeyFromDate(shiftIsoDate(startDate, -7));
      nextKey = isoWeekKeyFromDate(shiftIsoDate(startDate, 7));

      const sDt = parseIsoUtc(startDate);
      const eDt = parseIsoUtc(endDate);
      const matchingMonth = sDt && eDt && sDt.getUTCMonth() === eDt.getUTCMonth() && sDt.getUTCFullYear() === eDt.getUTCFullYear();
      const sLbl = formatShortDate(startDate);
      const eLbl = matchingMonth && eDt ? String(eDt.getUTCDate()) : formatShortDate(endDate);
      label = `${sLbl}–${eLbl}, ${eDt ? eDt.getUTCFullYear() : year}`;
      shortLabel = `W${String(week).padStart(2, "0")} · ${sLbl}–${eLbl}`;

      for (let i = 0; i < 7; i++) {
        const ds = shiftIsoDate(startDate, i);
        const dObj = parseIsoUtc(ds);
        const dow = dObj ? dObj.getUTCDay() : i % 7;
        days.push({
          dateStr: ds,
          dayLetter: DAY_LETTERS[dow],
          shortWeekday: SHORT_WEEKDAYS[dow],
          dayNum: dObj ? dObj.getUTCDate() : 0,
          shortLabel: formatShortDate(ds),
          isToday: ds === cleanToday,
        });
      }
    } else if (k === "monthly") {
      const mm = rawKey.match(/^(\d{4})-(\d{2})$/);
      const year = mm ? Number(mm[1]) : todayDt.getUTCFullYear();
      const month = mm ? Math.max(1, Math.min(12, Number(mm[2]))) : todayDt.getUTCMonth() + 1;
      resolvedKey = `${year}-${String(month).padStart(2, "0")}`;
      startDate = `${resolvedKey}-01`;
      const lastDay = new Date(Date.UTC(year, month, 0));
      endDate = formatIsoUtc(lastDay);
      const prevDt = new Date(Date.UTC(year, month - 2, 1));
      const nextDt = new Date(Date.UTC(year, month, 1));
      prevKey = `${prevDt.getUTCFullYear()}-${String(prevDt.getUTCMonth() + 1).padStart(2, "0")}`;
      nextKey = `${nextDt.getUTCFullYear()}-${String(nextDt.getUTCMonth() + 1).padStart(2, "0")}`;
      label = `${FULL_MONTHS[month - 1]} ${year}`;
      shortLabel = `${SHORT_MONTHS[month - 1]} ${year}`;
    } else if (k === "quarterly") {
      const qm = rawKey.match(/^(\d{4})-Q([1-4])$/i);
      const year = qm ? Number(qm[1]) : todayDt.getUTCFullYear();
      const q = qm ? Number(qm[2]) : Math.floor(todayDt.getUTCMonth() / 3) + 1;
      resolvedKey = `${year}-Q${q}`;
      const startMonth = (q - 1) * 3 + 1;
      const endMonth = startMonth + 2;
      startDate = `${year}-${String(startMonth).padStart(2, "0")}-01`;
      endDate = formatIsoUtc(new Date(Date.UTC(year, endMonth, 0)));
      prevKey = q === 1 ? `${year - 1}-Q4` : `${year}-Q${q - 1}`;
      nextKey = q === 4 ? `${year + 1}-Q1` : `${year}-Q${q + 1}`;
      label = `Q${q} ${year} · ${SHORT_MONTHS[startMonth - 1]}–${SHORT_MONTHS[endMonth - 1]}`;
      shortLabel = `Q${q} ${year}`;
    } else if (k === "yearly") {
      const ym = rawKey.match(/^(\d{4})$/);
      const year = ym ? Number(ym[1]) : todayDt.getUTCFullYear();
      resolvedKey = String(year);
      startDate = `${year}-01-01`;
      endDate = `${year}-12-31`;
      prevKey = String(year - 1);
      nextKey = String(year + 1);
      label = String(year);
      shortLabel = String(year);
    }

    const sObj = parseIsoUtc(startDate);
    const eObj = parseIsoUtc(endDate);
    const totalDays = sObj && eObj ? Math.max(1, Math.round((eObj.getTime() - sObj.getTime()) / 86400000) + 1) : 1;
    const isCurrent = Boolean(startDate && endDate && cleanToday >= startDate && cleanToday <= endDate);
    let pctElapsed = 0;
    if (cleanToday > endDate) pctElapsed = 100;
    else if (isCurrent && sObj) {
      const tObj = parseIsoUtc(cleanToday);
      const elapsed = tObj ? Math.max(1, Math.round((tObj.getTime() - sObj.getTime()) / 86400000) + 1) : 1;
      pctElapsed = Math.max(0, Math.min(100, Math.round((elapsed / totalDays) * 100)));
    }

    return {
      valid: Boolean(startDate && endDate),
      kind: k,
      key: resolvedKey,
      label,
      shortLabel,
      startDate,
      endDate,
      prevKey,
      nextKey,
      totalDays,
      isCurrent,
      pctElapsed,
      days,
    };
  }

  /**
   * Finds the line index of ANY closing reflection block (`daily-reflect`,
   * `daily-footer`, `weekly-reflect`, `project-reflect`, `goal-reflect`,
   * `area-reflect`, `monthly-reflect`, `quarterly-reflect`, `yearly-reflect`,
   * `reflect`).
   */
  function findAnyReflectBlockLineIndex(lines = []) {
    for (let i = 0; i < lines.length; i++) {
      if (/^\s*```atelier\s*$/i.test(lines[i])) {
        const next = String(lines[i + 1] || "").trim().toLowerCase();
        if (isReflectBlockMode(next)) return i;
      }
    }
    return -1;
  }

  /**
   * Inserts a reflection prompt heading (`### <Prompt>`) cleanly right above
   * ANY closing `*-reflect` / `daily-footer` / `reflect` block (or at the
   * bottom of the note if no closing block exists).
   */
  function insertPromptAboveReflectBlock(md = "", promptTitle = "") {
    const clean = String(promptTitle || "").trim();
    if (!clean) return String(md || "");
    const normalized = String(md || "").replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");
    const reflectIdx = findAnyReflectBlockLineIndex(lines);
    if (reflectIdx >= 0) {
      let ins = reflectIdx;
      while (ins > 0 && !lines[ins - 1].trim()) ins--;
      const blankAfter = reflectIdx - ins;
      const prefix = ins > 0 ? [""] : [];
      const suffix = blankAfter > 0 ? [""] : ["", ""];
      lines.splice(ins, 0, ...prefix, `### ${clean}`, ...suffix);
      return lines.join("\n").replace(/\n*$/, "\n");
    }
    return `${normalized.trimEnd()}\n\n### ${clean}\n\n`;
  }

  /**
   * Inserts a dated decision or working-log bullet (`- YYYY-MM-DD — <text>`)
   * cleanly under `## Decisions & Working Log` / `## Decisions` / `## Working Log`
   * / `## Log` / `## Updates`, staying strictly above any closing `*-reflect`
   * block (or creating `## Decisions & Working Log` right above it).
   */
  function insertDecisionIntoNoteMarkdown(md = "", text = "", todayStr = "") {
    const clean = String(text || "").trim();
    if (!clean) return String(md || "");
    const date = ISO_DATE_RE.test(String(todayStr || "").trim())
      ? String(todayStr).trim()
      : formatIsoUtc(new Date());
    const entry = `- ${date} — ${clean}`;
    const normalized = String(md || "").replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");

    const hIdx = lines.findIndex((l) =>
      /^##\s+(?:Decisions(?:\s*&\s*Working Log)?|Working Log|Log|Updates|Journal)\b/i.test(l.trim())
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
      let ins = secEnd;
      while (ins > hIdx + 1 && !lines[ins - 1].trim()) ins--;
      if (ins === hIdx + 1) lines.splice(ins, 0, "", entry);
      else lines.splice(ins, 0, entry);
      return lines.join("\n").replace(/\n*$/, "\n");
    }

    const reflectIdx = findAnyReflectBlockLineIndex(lines);
    if (reflectIdx >= 0) {
      let ins = reflectIdx;
      while (ins > 0 && !lines[ins - 1].trim()) ins--;
      const blankAfter = reflectIdx - ins;
      const tail = blankAfter > 0 ? [] : [""];
      lines.splice(ins, 0, "", "## Decisions & Working Log", "", entry, ...tail);
      return lines.join("\n").replace(/\n*$/, "\n");
    }

    return `${normalized.trimEnd()}\n\n## Decisions & Working Log\n\n${entry}\n`;
  }

  function isEmptyPlaceholderTask(line = "") {
    if (!/^\s*[-*]\s*\[ \]\s*/.test(line)) return false;
    const stripped = line
      .replace(/^\s*[-*]\s*\[ \]\s*/, "")
      .replace(/\[[^\]]+::[^\]]*\]/g, "")
      .trim();
    return stripped.length === 0;
  }

  /**
   * Inserts a task line cleanly into any living note's action section while
   * never crossing below a closing `*-reflect` block.
   */
  function insertTaskIntoLivingNoteMarkdown(md = "", taskLine = "", mode = "project") {
    const cleanTask = String(taskLine || "").trimEnd();
    if (!cleanTask) return String(md || "");
    const normalized = String(md || "").replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");

    const sectionHeadingRe =
      /^##\s+(?:Next Actions|Key Milestones|Primary Outcomes|Key Deliverables|Quarterly Objectives|Core Goals|Recurring Habits|Top 3 Focus|Tasks|Actions|Milestones|Outcomes|Focus)\b/i;
    const hIdx = lines.findIndex((l) => sectionHeadingRe.test(l.trim()));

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
        if (isEmptyPlaceholderTask(lines[i])) {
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

    const defaultHeadingMap = {
      project: "## Next Actions",
      goal: "## Key Milestones",
      area: "## Recurring Habits & Commitments",
      weekly: "## Primary Outcomes",
      monthly: "## Key Deliverables",
      quarterly: "## Quarterly Objectives",
      yearly: "## Core Goals",
    };
    const fallbackHeading = defaultHeadingMap[String(mode || "").toLowerCase()] || "## Next Actions";

    const reflectIdx = findAnyReflectBlockLineIndex(lines);
    if (reflectIdx >= 0) {
      let ins = reflectIdx;
      while (ins > 0 && !lines[ins - 1].trim()) ins--;
      const blankAfter = reflectIdx - ins;
      const tail = blankAfter > 0 ? [] : [""];
      lines.splice(ins, 0, "", fallbackHeading, "", cleanTask, ...tail);
      return lines.join("\n").replace(/\n*$/, "\n");
    }

    return `${normalized.trimEnd()}\n\n${fallbackHeading}\n\n${cleanTask}\n`;
  }

  /**
   * Inserts a `> [!WIN] <text>` callout cleanly under `## Wins` / `## Wins & Momentum`
   * / `## Evening Wrap`, or right above any closing `*-reflect` block.
   */
  function insertWinAboveReflectBlock(md = "", winText = "") {
    const val = String(winText || "").trim();
    if (!val) return String(md || "");
    const normalized = String(md || "").replace(/\r\n/g, "\n");
    const line = `> [!WIN] ${val}`;
    if (/^>\s*\[!WIN\]\s*$/im.test(normalized)) {
      return normalized.replace(/^>\s*\[!WIN\]\s*$/im, line);
    }
    const lines = normalized.split("\n");
    const hIdx = lines.findIndex((l) => /^##\s+(?:Wins|Evening Wrap|Highlights)\b/i.test(l.trim()));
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
    const reflectIdx = findAnyReflectBlockLineIndex(lines);
    if (reflectIdx >= 0) {
      let ins = reflectIdx;
      while (ins > 0 && !lines[ins - 1].trim()) ins--;
      const blankAfter = reflectIdx - ins;
      const tail = blankAfter > 0 ? [] : [""];
      lines.splice(ins, 0, "", line, ...tail);
      return lines.join("\n").replace(/\n*$/, "\n");
    }
    return `${normalized.trimEnd()}\n\n${line}\n`;
  }

  /**
   * Parses dated/bulleted decision & working-log entries from note markdown.
   */
  function extractDecisionLogEntries(rawMd = "") {
    const normalized = String(rawMd || "").replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");
    let inFence = false;
    let inFm = false;
    let inDecisionSection = false;
    const entries = [];
    const seen = new Set();

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const trimmed = ln.trim();
      if (i === 0 && trimmed === "---") {
        inFm = true;
        continue;
      }
      if (inFm) {
        if (trimmed === "---") inFm = false;
        continue;
      }
      if (/^(?:```|~~~)/.test(trimmed)) {
        inFence = !inFence;
        continue;
      }
      if (inFence || !trimmed) continue;

      if (/^#{1,3}\s+/.test(trimmed)) {
        inDecisionSection = /^##\s+(?:Decisions(?:\s*&\s*Working Log)?|Working Log|Log|Updates|Course Corrections)\b/i.test(trimmed);
        continue;
      }

      if (/^[-*]\s*\[[ xX]\]/.test(trimmed)) continue;

      const dated = trimmed.match(/^[-*]\s*(\d{4}-\d{2}-\d{2})\s*(?:—|–|-|:)\s*(.+)$/);
      if (dated) {
        const text = dated[2].trim();
        if (text) {
          const k = `${dated[1]}|${normKey(text)}`;
          if (!seen.has(k)) {
            seen.add(k);
            entries.push({ date: dated[1], text, rawLine: ln, line: i });
          }
        }
        continue;
      }

      if (inDecisionSection && /^[-*]\s+\S/.test(trimmed)) {
        const text = trimmed.replace(/^[-*]\s+/, "").trim();
        if (text) {
          const k = `|${normKey(text)}`;
          if (!seen.has(k)) {
            seen.add(k);
            entries.push({ date: "", text, rawLine: ln, line: i });
          }
        }
      }
    }

    // Newest dated entries first; undated keep original order after dated
    entries.sort((a, b) => {
      if (a.date && b.date && a.date !== b.date) return b.date.localeCompare(a.date);
      if (a.date && !b.date) return -1;
      if (!a.date && b.date) return 1;
      return b.line - a.line;
    });
    return entries;
  }

  function extractNoteWins(rawMd = "") {
    const normalized = String(rawMd || "").replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");
    let inFence = false;
    const wins = [];
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (/^(?:```|~~~)/.test(trimmed)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const m = trimmed.match(/^>\s*\[!WIN\]\s*(.+)$/i);
      if (m && m[1].trim()) {
        wins.push({ text: m[1].trim(), line: i });
      }
    }
    return wins;
  }

  function extractNoteSummary(rawMd = "", fm = {}) {
    const direct = String(fm?.outcome || fm?.why || fm?.standard || fm?.summary || "").trim();
    if (direct && !PLACEHOLDER_SUMMARY_RE.test(direct)) return direct;
    const normalized = String(rawMd || "").replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");
    for (let i = 0; i < lines.length; i++) {
      const trimmed = lines[i].trim();
      if (/^>\s*\[!(?:SUMMARY|OUTCOME)\]/i.test(trimmed)) {
        const inline = trimmed.replace(/^>\s*\[!(?:SUMMARY|OUTCOME)\][+-]?\s*/i, "").trim();
        const nextLine = i + 1 < lines.length && /^\s*>\s*/.test(lines[i + 1])
          ? lines[i + 1].replace(/^\s*>\s*/, "").trim()
          : "";
        const pick = (nextLine || inline)
          .replace(/\*\*([^*]+)\*\*/g, "$1")
          .replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g, "$2")
          .replace(/\[\[([^\]]+)\]\]/g, "$1")
          .trim();
        if (pick && !PLACEHOLDER_SUMMARY_RE.test(pick)) {
          return pick.length > 160 ? `${pick.slice(0, 157).trimEnd()}…` : pick;
        }
      }
    }
    return "";
  }

  function resolveTaskColor(task, projectMeta = {}) {
    if (task?.color) return task.color;
    const list = String(task?.listName || "").trim();
    if (list && projectMeta && projectMeta[list]?.color) return projectMeta[list].color;
    if (list && typeof CORE.projectColor === "function") return CORE.projectColor(list);
    return "#d9844e";
  }

  function extractNoteTasks(rawMd = "", notePath = "", todayStr = "", projectMeta = {}) {
    const open = [];
    const done = [];
    const normalized = String(rawMd || "").replace(/\r\n/g, "\n");
    const lines = normalized.split("\n");
    let inFence = false;
    const basename = notePath ? notePath.split("/").pop().replace(/\.md$/i, "") : "";

    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      const trimmed = ln.trim();
      if (/^(?:```|~~~)/.test(trimmed)) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const isOpen = /^[-*]\s*\[ \]\s+/.test(ln);
      const isDone = !isOpen && /^[-*]\s*\[[xX]\]\s+/.test(ln);
      if (!isOpen && !isDone) continue;

      let parsed = null;
      if (typeof CORE.parseTaskLine === "function") {
        parsed = CORE.parseTaskLine(ln, { path: notePath, line: i, basename }, todayStr);
      }
      if (!parsed || !parsed.text) {
        const clean = ln
          .replace(/^[-*]\s*\[[ xX]\]\s+/, "")
          .replace(/\[[^\]]+::[^\]]+\]/g, "")
          .replace(/%%[^%]+%%/g, "")
          .trim();
        if (!clean) continue;
        parsed = { text: clean, path: notePath, line: i, done: isDone, due: "", priority: "", completion: "" };
      }

      const item = {
        ...parsed,
        done: isDone,
        inNote: true,
        path: notePath,
        line: i,
        rawLine: ln,
        accentColor: resolveTaskColor(parsed, projectMeta),
      };
      if (isOpen) open.push(item);
      else done.push(item);
    }

    return { open, done };
  }

  function normalizeLinkedItem(p = {}) {
    const done = Math.max(0, Number(p.done) || 0);
    const total = Math.max(done, Number(p.total) || 0);
    const pct = total > 0 ? Math.round((done / total) * 100) : String(p.status || "").toLowerCase() === "completed" ? 100 : 0;
    return {
      name: String(p.name || p.title || "").trim(),
      path: String(p.path || "").trim(),
      status: String(p.status || "ongoing").trim().toLowerCase(),
      goal: String(p.goal || "").trim(),
      area: String(p.area || "").trim(),
      targetDate: String(p.targetDate || p.due || p.deadline || "").slice(0, 10),
      done,
      total,
      pct,
    };
  }

  function priRank(p) {
    return p === "high" ? 0 : p === "medium" ? 1 : p === "low" ? 2 : 3;
  }

  function sortTasksCalm(a, b) {
    const ad = String(a?.due || a?.scheduled || "");
    const bd = String(b?.due || b?.scheduled || "");
    if (ad && !bd) return -1;
    if (!ad && bd) return 1;
    if (ad && bd && ad !== bd) return ad.localeCompare(bd);
    const pr = priRank(a?.priority) - priRank(b?.priority);
    if (pr !== 0) return pr;
    return String(a?.text || "").localeCompare(String(b?.text || ""));
  }

  /**
   * Builds a complete, deterministic Living Note v2 model for any non-daily
   * Atelier note (`project`, `weekly`, `monthly`, `quarterly`, `yearly`,
   * `goal`, `area`).
   */
  function buildLivingNoteModel(mode = "project", fileMeta = {}, sources = {}) {
    const cleanMode = isLivingNoteMode(mode) ? String(mode).trim().toLowerCase() : "project";
    const fm = Object.assign({}, sources.fm || {}, fileMeta.fm || {});
    const noteRaw = String(fileMeta.raw !== undefined ? fileMeta.raw : sources.noteRaw || "").replace(/\r\n/g, "\n");
    const path = String(fileMeta.path || sources.notePath || "").trim();
    const basename = String(
      fileMeta.basename ||
        (path ? path.split("/").pop().replace(/\.md$/i, "") : "") ||
        fileMeta.title ||
        "Untitled"
    ).trim();
    const title = String(fileMeta.title || basename).trim();
    const todayStr = ISO_DATE_RE.test(String(sources.todayStr || "").trim())
      ? String(sources.todayStr).trim()
      : formatIsoUtc(new Date());
    const projectMeta = sources.projectMeta || {};

    const noteTasks = extractNoteTasks(noteRaw, path, todayStr, projectMeta);
    const summary = extractNoteSummary(noteRaw, fm);
    const kicker = KICKER_MAP[cleanMode] || "ATELIER NOTE";

    // ------------------------- PROJECT -------------------------
    if (cleanMode === "project") {
      const rawStatus = String(fm.status || "ongoing").trim().toLowerCase() || "ongoing";
      const statusCycle = ["ongoing", "paused", "completed"];
      const goalName = cleanWikiTarget(fm.goal || fm.parentgoals || "");
      const goalMatch = goalName
        ? (Array.isArray(sources.goals) ? sources.goals : []).find(
            (g) => normKey(g?.name || g?.title) === normKey(goalName)
          )
        : null;
      const linkedGoal = goalName ? { name: goalName, path: goalMatch?.path || "" } : null;

      const areaName = cleanWikiTarget(fm.area || "");
      const areaMatch = areaName
        ? (Array.isArray(sources.areas) ? sources.areas : []).find(
            (a) => normKey(a?.name || a?.title) === normKey(areaName)
          )
        : null;
      const linkedArea = areaName ? { name: areaName, path: areaMatch?.path || "" } : null;

      const due = String(fm.due || fm.deadline || fm.target_date || "").slice(0, 10);
      const linkedTaskListHint = extractWikiPathHint(fm.tasks || "");
      const linkedTaskListPath = String(sources.linkedTaskListPath || "").trim();

      // Deduplicate tasks across note + linked native task list
      const seenOpen = new Set();
      const seenDone = new Set();
      const openTasks = [];
      const doneTasks = [];

      for (const t of noteTasks.open) {
        const k = normKey(t.text);
        if (k) seenOpen.add(k);
        openTasks.push(t);
      }
      for (const t of noteTasks.done) {
        const k = normKey(t.text);
        if (k) seenDone.add(k);
        doneTasks.push(t);
      }

      const listTasks = Array.isArray(sources.linkedListTasks) ? sources.linkedListTasks : [];
      for (const rawT of listTasks) {
        if (!rawT || !rawT.text) continue;
        const k = normKey(rawT.text);
        const item = {
          ...rawT,
          inNote: false,
          accentColor: resolveTaskColor(rawT, projectMeta),
        };
        if (rawT.done) {
          if (!k || !seenDone.has(k)) {
            if (k) seenDone.add(k);
            doneTasks.push(item);
          }
        } else {
          if (!k || !seenOpen.has(k)) {
            if (k) seenOpen.add(k);
            openTasks.push(item);
          }
        }
      }

      openTasks.sort(sortTasksCalm);
      const totalTasks = openTasks.length + doneTasks.length;
      const completedTasks = doneTasks.length;
      const pct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : rawStatus === "completed" ? 100 : 0;

      const noteDecisions = extractDecisionLogEntries(noteRaw);
      const extraDecisions = Array.isArray(sources.decisions) ? sources.decisions : [];
      const decisions = [...noteDecisions, ...extraDecisions];

      const backlinks = [];
      const seenBl = new Set();
      for (const bl of Array.isArray(sources.backlinks) ? sources.backlinks : []) {
        if (!bl || !bl.path || bl.path === path || seenBl.has(bl.path)) continue;
        seenBl.add(bl.path);
        backlinks.push({
          name: String(bl.name || bl.title || bl.path.split("/").pop().replace(/\.md$/i, "")).trim(),
          path: bl.path,
          kind: String(bl.kind || "Note").trim(),
        });
      }

      // Collect touched dates (decisions, task completions, fm dates, external touchedDates)
      const dateSet = new Set();
      for (const d of Array.isArray(sources.touchedDates) ? sources.touchedDates : []) {
        const ds = String(d || "").slice(0, 10);
        if (ISO_DATE_RE.test(ds)) dateSet.add(ds);
      }
      for (const dec of decisions) {
        if (ISO_DATE_RE.test(dec.date)) dateSet.add(dec.date);
      }
      for (const dt of doneTasks) {
        const comp = String(dt.completion || "").slice(0, 10);
        if (ISO_DATE_RE.test(comp)) dateSet.add(comp);
      }
      const fmMod = String(fm.modified || fm.updated || "").replace(/[\[\]'"]/g, "").slice(0, 10);
      const fmCre = String(fm.created || "").replace(/[\[\]'"]/g, "").slice(0, 10);
      if (ISO_DATE_RE.test(fmMod)) dateSet.add(fmMod);
      if (ISO_DATE_RE.test(fmCre)) dateSet.add(fmCre);
      const touchedDates = Array.from(dateSet).sort((a, b) => b.localeCompare(a)).slice(0, 10);

      const lenses = [
        { id: "actions", label: "Actions", count: openTasks.length > 0 ? String(openTasks.length) : "" },
        { id: "decisions", label: "Decisions", count: decisions.length > 0 ? String(decisions.length) : "" },
        { id: "linked", label: "Linked", count: backlinks.length > 0 ? String(backlinks.length) : "" },
        { id: "done", label: "Done", count: doneTasks.length > 0 ? String(doneTasks.length) : "" },
      ];

      return {
        mode: "project",
        kicker,
        title,
        basename,
        path,
        todayStr,
        status: rawStatus,
        statusCycle,
        due,
        targetDate: due,
        summary,
        linkedGoal,
        linkedArea,
        linkedTaskListHint,
        linkedTaskListPath,
        noteOpenTasks: noteTasks.open,
        noteDoneTasks: noteTasks.done,
        openTasks,
        doneTasks,
        totalTasks,
        completedTasks,
        pct,
        nextAction: openTasks[0] || null,
        decisions,
        backlinks,
        touchedDates,
        lenses,
        defaultLens: openTasks.length > 0 || doneTasks.length === 0 ? "actions" : "done",
      };
    }

    // ------------------------- PERIODIC (WEEKLY / MONTHLY / QUARTERLY / YEARLY) -------------------------
    if (isPeriodicMode(cleanMode)) {
      const periodKey = String(fm.period || basename || "").trim();
      const period = computePeriodWindow(cleanMode, periodKey, todayStr);

      const rawDailyLogs = Array.isArray(sources.dailyLogs) ? sources.dailyLogs : [];
      const dailyByDate = new Map();
      for (const dl of rawDailyLogs) {
        if (!dl || !dl.dateStr) continue;
        const doneC = Math.max(0, Number(dl.doneCount) || 0);
        const openC = Math.max(0, Number(dl.openCount) || 0);
        const totC = Math.max(doneC + openC, Number(dl.totalCount) || 0);
        dailyByDate.set(dl.dateStr, {
          dateStr: dl.dateStr,
          path: String(dl.path || ""),
          exists: dl.exists !== false,
          openCount: openC,
          doneCount: doneC,
          totalCount: totC,
          pct: totC > 0 ? Math.round((doneC / totC) * 100) : 0,
          snippet: String(dl.snippet || "").trim(),
        });
      }

      let dailyLogs = [];
      if (cleanMode === "weekly" && period.days.length === 7) {
        dailyLogs = period.days.map((d) => {
          const hit = dailyByDate.get(d.dateStr);
          return {
            ...d,
            exists: Boolean(hit && hit.exists),
            path: hit?.path || "",
            openCount: hit?.openCount || 0,
            doneCount: hit?.doneCount || 0,
            totalCount: hit?.totalCount || 0,
            pct: hit?.pct || 0,
            snippet: hit?.snippet || "",
          };
        });
      } else {
        dailyLogs = Array.from(dailyByDate.values())
          .filter((d) => d.exists && (!period.valid || (d.dateStr >= period.startDate && d.dateStr <= period.endDate)))
          .sort((a, b) => b.dateStr.localeCompare(a.dateStr));
      }
      const loggedDaysCount = dailyLogs.filter((d) => d.exists).length;

      // Active goals & ongoing projects
      const activeGoals = (Array.isArray(sources.goals) ? sources.goals : [])
        .map(normalizeLinkedItem)
        .filter((g) => g.name && g.status !== "archived");

      const ongoingProjects = (Array.isArray(sources.projects) ? sources.projects : [])
        .map(normalizeLinkedItem)
        .filter((p) => p.name && p.status !== "archived")
        .sort((a, b) => {
          const aAct = a.status === "ongoing" || a.status === "active" ? 0 : 1;
          const bAct = b.status === "ongoing" || b.status === "active" ? 0 : 1;
          if (aAct !== bAct) return aAct - bAct;
          return b.pct - a.pct;
        });

      // Partition vault tasks into period completed & carryover open
      const seenDone = new Set();
      const seenCarry = new Set();
      const periodCompletedTasks = [];
      const carryoverTasks = [];

      for (const dt of noteTasks.done) {
        const k = normKey(dt.text);
        if (k) seenDone.add(k);
        periodCompletedTasks.push(dt);
      }
      for (const ot of noteTasks.open) {
        const k = normKey(ot.text);
        if (k) seenCarry.add(k);
      }

      for (const rawT of Array.isArray(sources.vaultTasks) ? sources.vaultTasks : []) {
        if (!rawT || !rawT.text) continue;
        if (path && rawT.path === path) continue;
        const k = normKey(rawT.text);
        const comp = String(rawT.completion || "").slice(0, 10);
        const due = String(rawT.due || "").slice(0, 10);
        const sched = String(rawT.scheduled || "").slice(0, 10);
        const item = {
          ...rawT,
          inNote: false,
          accentColor: resolveTaskColor(rawT, projectMeta),
        };
        if (rawT.done) {
          const refDate = comp || due || sched;
          if (period.valid && refDate >= period.startDate && refDate <= period.endDate) {
            if (!k || !seenDone.has(k)) {
              if (k) seenDone.add(k);
              periodCompletedTasks.push(item);
            }
          }
        } else {
          const refDate = due || sched;
          if (period.valid && refDate && refDate <= period.endDate) {
            if (!k || !seenCarry.has(k)) {
              if (k) seenCarry.add(k);
              carryoverTasks.push(item);
            }
          }
        }
      }
      carryoverTasks.sort(sortTasksCalm);

      const noteWins = extractNoteWins(noteRaw);
      const outcomesOpen = noteTasks.open;
      const outcomesDone = noteTasks.done;
      const openTasks = [...outcomesOpen, ...carryoverTasks];
      const doneTasks = periodCompletedTasks;

      // Progress: prefer explicit note outcomes if present, else period completed vs carryover
      const outcomesTotal = outcomesOpen.length + outcomesDone.length;
      const totalTasks = outcomesTotal > 0 ? outcomesTotal : periodCompletedTasks.length + carryoverTasks.length;
      const completedTasks = outcomesTotal > 0 ? outcomesDone.length : periodCompletedTasks.length;
      const pct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

      const winsCount = noteWins.length + periodCompletedTasks.length;
      const outcomesBadgeCount = outcomesOpen.length + carryoverTasks.length;

      const lenses =
        cleanMode === "weekly"
          ? [
              { id: "outcomes", label: "Outcomes", count: outcomesBadgeCount > 0 ? String(outcomesBadgeCount) : "" },
              { id: "days", label: "Days", count: `${loggedDaysCount}/7` },
              { id: "projects", label: "Projects", count: ongoingProjects.length > 0 ? String(ongoingProjects.length) : "" },
              { id: "wins", label: "Wins", count: winsCount > 0 ? String(winsCount) : "" },
            ]
          : [
              { id: "outcomes", label: "Outcomes", count: outcomesBadgeCount > 0 ? String(outcomesBadgeCount) : "" },
              ...(loggedDaysCount > 0 ? [{ id: "days", label: "Days", count: String(loggedDaysCount) }] : []),
              { id: "projects", label: "Projects", count: ongoingProjects.length > 0 ? String(ongoingProjects.length) : "" },
              { id: "wins", label: "Wins", count: winsCount > 0 ? String(winsCount) : "" },
            ];

      return {
        mode: cleanMode,
        kicker,
        title,
        basename,
        path,
        todayStr,
        status: "",
        statusCycle: [],
        due: period.endDate,
        targetDate: period.endDate,
        summary,
        period,
        dailyLogs,
        loggedDaysCount,
        activeGoals,
        ongoingProjects,
        outcomesOpen,
        outcomesDone,
        periodCompletedTasks,
        carryoverTasks,
        noteWins,
        openTasks,
        doneTasks,
        totalTasks,
        completedTasks,
        pct,
        nextAction: outcomesOpen[0] || carryoverTasks[0] || null,
        lenses,
        defaultLens: "outcomes",
      };
    }

    // ------------------------- GOAL -------------------------
    if (cleanMode === "goal") {
      const rawStatus = String(fm.status || "ongoing").trim().toLowerCase() || "ongoing";
      const statusCycle = ["ongoing", "paused", "completed"];
      const areaName = cleanWikiTarget(fm.area || "");
      const areaMatch = areaName
        ? (Array.isArray(sources.areas) ? sources.areas : []).find(
            (a) => normKey(a?.name || a?.title) === normKey(areaName)
          )
        : null;
      const linkedArea = areaName ? { name: areaName, path: areaMatch?.path || "" } : null;
      const targetDate = String(fm.target_date || fm.deadline || fm.due || "").slice(0, 10);
      const metric = String(fm.metric || "").trim();

      const linkedProjects = (Array.isArray(sources.projects) ? sources.projects : [])
        .map(normalizeLinkedItem)
        .filter((p) => p.name)
        .sort((a, b) => {
          const rank = (s) => (s === "ongoing" || s === "active" ? 0 : s === "paused" ? 1 : 2);
          return rank(a.status) - rank(b.status) || b.pct - a.pct;
        });

      const milestonesOpen = noteTasks.open;
      const milestonesDone = noteTasks.done;
      const projTotal = linkedProjects.reduce((acc, p) => acc + p.total, 0);
      const projDone = linkedProjects.reduce((acc, p) => acc + p.done, 0);
      const completedProjects = linkedProjects.filter(
        (p) => p.status === "completed" || (p.total > 0 && p.done >= p.total)
      );

      let totalTasks = milestonesOpen.length + milestonesDone.length + projTotal;
      let completedTasks = milestonesDone.length + projDone;
      if (totalTasks === 0 && linkedProjects.length > 0) {
        totalTasks = linkedProjects.length;
        completedTasks = completedProjects.length;
      }
      const pct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : rawStatus === "completed" ? 100 : 0;

      const doneCount = milestonesDone.length + completedProjects.length;
      const lenses = [
        { id: "projects", label: "Projects", count: linkedProjects.length > 0 ? String(linkedProjects.length) : "" },
        { id: "milestones", label: "Milestones", count: milestonesOpen.length > 0 ? String(milestonesOpen.length) : "" },
        { id: "done", label: "Done", count: doneCount > 0 ? String(doneCount) : "" },
      ];

      return {
        mode: "goal",
        kicker,
        title,
        basename,
        path,
        todayStr,
        status: rawStatus,
        statusCycle,
        due: targetDate,
        targetDate,
        metric,
        summary,
        linkedArea,
        linkedProjects,
        completedProjects,
        milestonesOpen,
        milestonesDone,
        openTasks: milestonesOpen,
        doneTasks: milestonesDone,
        totalTasks,
        completedTasks,
        pct,
        nextAction: milestonesOpen[0] || null,
        lenses,
        defaultLens: linkedProjects.length > 0 || milestonesOpen.length === 0 ? "projects" : "milestones",
      };
    }

    // ------------------------- AREA -------------------------
    const rawStatus = String(fm.status || "active").trim().toLowerCase() || "active";
    const statusCycle = ["active", "paused", "archived"];
    const reviewCadence = String(fm.review || "weekly").trim().toLowerCase();

    const linkedGoals = (Array.isArray(sources.goals) ? sources.goals : [])
      .map(normalizeLinkedItem)
      .filter((g) => g.name)
      .sort((a, b) => (a.status === "completed" ? 1 : 0) - (b.status === "completed" ? 1 : 0));

    const linkedProjects = (Array.isArray(sources.projects) ? sources.projects : [])
      .map(normalizeLinkedItem)
      .filter((p) => p.name)
      .sort((a, b) => {
        const rank = (s) => (s === "ongoing" || s === "active" ? 0 : s === "paused" ? 1 : 2);
        return rank(a.status) - rank(b.status) || b.pct - a.pct;
      });

    // Relevant habits from Habits.md (area-matched first, or all active habits if none tagged) + note commitments
    const areaNeedle = normKey(basename);
    const allActiveHabits = (Array.isArray(sources.habits) ? sources.habits : [])
      .filter((h) => h && !h.archived)
      .map((h) => {
        const logSet = new Set(Array.isArray(h.log) ? h.log : []);
        const doneToday = logSet.has(todayStr);
        const streakObj =
          typeof CORE.computeHabitStreak === "function"
            ? CORE.computeHabitStreak(h, todayStr)
            : { current: 0 };
        const hArea = normKey(h.area || "");
        const hTitle = normKey(h.title || "");
        const hTags = Array.isArray(h.tags) ? h.tags.map(normKey) : [];
        const matchedArea = Boolean(
          areaNeedle &&
            (hArea === areaNeedle ||
              hTags.includes(areaNeedle) ||
              hTitle.includes(areaNeedle))
        );
        return {
          id: h.id || "",
          title: h.title || "",
          color: h.color || "#d9844e",
          cadence: h.cadence || "daily",
          done: doneToday,
          streak: Number(streakObj?.current || 0),
          matchedArea,
        };
      });

    const areaMatchedHabits = allActiveHabits.filter((h) => h.matchedArea);
    const habits = areaMatchedHabits.length > 0 ? areaMatchedHabits : allActiveHabits;
    const commitmentsOpen = noteTasks.open;
    const commitmentsDone = noteTasks.done;

    const projTotal = linkedProjects.reduce((acc, p) => acc + p.total, 0);
    const projDone = linkedProjects.reduce((acc, p) => acc + p.done, 0);
    const totalTasks = commitmentsOpen.length + commitmentsDone.length + projTotal;
    const completedTasks = commitmentsDone.length + projDone;
    const pct = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const habitsTotalCount = habits.length + commitmentsOpen.length;
    const lenses = [
      { id: "projects", label: "Projects", count: linkedProjects.length > 0 ? String(linkedProjects.length) : "" },
      { id: "goals", label: "Goals", count: linkedGoals.length > 0 ? String(linkedGoals.length) : "" },
      { id: "habits", label: "Habits", count: habitsTotalCount > 0 ? String(habitsTotalCount) : "" },
    ];

    return {
      mode: "area",
      kicker,
      title,
      basename,
      path,
      todayStr,
      status: rawStatus,
      statusCycle,
      reviewCadence,
      due: "",
      targetDate: "",
      summary,
      linkedGoals,
      linkedProjects,
      habits,
      habitsAreAreaScoped: areaMatchedHabits.length > 0,
      commitmentsOpen,
      commitmentsDone,
      openTasks: commitmentsOpen,
      doneTasks: commitmentsDone,
      totalTasks,
      completedTasks,
      pct,
      nextAction: commitmentsOpen[0] || null,
      lenses,
      defaultLens: linkedProjects.length > 0 ? "projects" : linkedGoals.length > 0 ? "goals" : "habits",
    };
  }

  Object.assign(CORE, {
    LIVING_NOTE_MODES,
    REFLECT_BLOCK_MODES,
    isLivingNoteMode,
    isPeriodicMode,
    isReflectBlockMode,
    resolveReflectKind,
    computePeriodWindow,
    findAnyReflectBlockLineIndex,
    insertPromptAboveReflectBlock,
    insertDecisionIntoNoteMarkdown,
    insertTaskIntoLivingNoteMarkdown,
    insertWinAboveReflectBlock,
    extractDecisionLogEntries,
    extractNoteWins,
    extractNoteSummary,
    buildLivingNoteModel,
  });
})();
