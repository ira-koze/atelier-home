/* ==========================================================================
   PLANNER WAVE 13 PURE CORE — Morgen.so Calendar Frames, Daily Capacity,
   At-Risk Deadlines, Smart Preview -> Adjust -> Schedule Engine & Project Progress
   ========================================================================== */

(function extendCoreWithMorgenPlanner() {
  const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

  function isValidIsoDate(s) {
    const m = String(s || "").trim().match(ISO_DATE_RE);
    if (!m) return false;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }

  function parseUtcIso(s) {
    const m = String(s || "").trim().match(ISO_DATE_RE);
    if (!m) return null;
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const d = Number(m[3]);
    const dt = new Date(Date.UTC(y, mo, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo || dt.getUTCDate() !== d) return null;
    return dt;
  }

  function diffIsoDays(targetIso, baseIso) {
    const a = parseUtcIso(targetIso);
    const b = parseUtcIso(baseIso);
    if (!a || !b) return null;
    return Math.round((a.getTime() - b.getTime()) / 86400000);
  }

  function timeStrToMin(str) {
    if (typeof str === "number" && Number.isFinite(str)) return Math.max(0, Math.min(1440, Math.round(str)));
    const m = String(str || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return -1;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h < 0 || h > 24 || min < 0 || min > 59) return -1;
    return Math.min(1440, h * 60 + min);
  }

  function minToHHMM(totalMin) {
    const clamped = Math.max(0, Math.min(1439, Math.round(Number(totalMin) || 0)));
    const h = Math.floor(clamped / 60);
    const m = clamped % 60;
    return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
  }

  function snapUp15(min) {
    return Math.ceil(min / 15) * 15;
  }

  function mergeIntervals(intervals = []) {
    const clean = (Array.isArray(intervals) ? intervals : [])
      .filter((iv) => iv && Number.isFinite(iv.start) && Number.isFinite(iv.end) && iv.end > iv.start)
      .map((iv) => ({ start: Math.max(0, Math.round(iv.start)), end: Math.min(1440, Math.round(iv.end)) }))
      .sort((a, b) => a.start - b.start || a.end - b.end);
    if (clean.length === 0) return [];
    const merged = [clean[0]];
    for (let i = 1; i < clean.length; i++) {
      const prev = merged[merged.length - 1];
      const cur = clean[i];
      if (cur.start <= prev.end) {
        if (cur.end > prev.end) prev.end = cur.end;
      } else {
        merged.push(cur);
      }
    }
    return merged;
  }

  function sumIntervals(intervals = []) {
    return mergeIntervals(intervals).reduce((acc, iv) => acc + Math.max(0, iv.end - iv.start), 0);
  }

  function subtractBusyFromWindow(winStart, winEnd, busyMerged = []) {
    if (winEnd <= winStart) return [];
    const gaps = [];
    let cursor = winStart;
    for (const b of busyMerged) {
      if (b.end <= cursor) continue;
      if (b.start >= winEnd) break;
      if (b.start > cursor) {
        gaps.push({ start: cursor, end: Math.min(winEnd, b.start) });
      }
      cursor = Math.max(cursor, b.end);
      if (cursor >= winEnd) break;
    }
    if (cursor < winEnd) {
      gaps.push({ start: cursor, end: winEnd });
    }
    return gaps;
  }

  function resolveDayEvents(eventsInput, dateIso) {
    if (Array.isArray(eventsInput)) {
      return eventsInput.filter((ev) => ev && (!ev.date || ev.date === dateIso));
    }
    if (eventsInput && typeof eventsInput === "object" && Array.isArray(eventsInput[dateIso])) {
      return eventsInput[dateIso];
    }
    return [];
  }

  function parseEventInterval(ev) {
    if (!ev) return null;
    if (Number.isFinite(ev.startMin) && Number.isFinite(ev.endMin) && ev.endMin > ev.startMin) {
      return { start: ev.startMin, end: ev.endMin };
    }
    const rawTime = String(ev.time || "").trim();
    if (!/^\d{1,2}:\d{2}/.test(rawTime)) return null;
    if (typeof CORE.parseTimeRange === "function") {
      const r = CORE.parseTimeRange(rawTime, "", 60);
      if (r && r.endMin > r.startMin) return { start: r.startMin, end: r.endMin };
    }
    const parts = rawTime.split(/\s*[-–]\s*/);
    const s = timeStrToMin(parts[0]);
    if (s < 0) return null;
    const e = parts[1] ? timeStrToMin(parts[1]) : Math.min(1440, s + 60);
    return e > s ? { start: s, end: e } : null;
  }

  function parseTaskInterval(t) {
    if (!t || !t.startTime) return null;
    const s = timeStrToMin(t.startTime);
    if (s < 0) return null;
    const e = t.endTime ? timeStrToMin(t.endTime) : -1;
    const est = CORE.parseDurationEstimateMin(t.estimate || t.est || "");
    const end = e > s ? e : Math.min(1440, s + (est > 0 ? est : 60));
    return end > s ? { start: s, end } : null;
  }

  function normalizeFrame(raw, idx = 0) {
    if (!raw || typeof raw !== "object") return null;
    const startMin = Number.isFinite(raw.startMin) ? Math.round(raw.startMin) : timeStrToMin(raw.start);
    const endMin = Number.isFinite(raw.endMin) ? Math.round(raw.endMin) : timeStrToMin(raw.end);
    if (startMin < 0 || endMin <= startMin || endMin > 1440) return null;
    const days = Array.isArray(raw.days)
      ? Array.from(new Set(raw.days.map((d) => Number(d)).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6)))
      : [1, 2, 3, 4, 5];
    return {
      id: String(raw.id || `frame-${idx + 1}`).trim(),
      name: String(raw.name || `Frame ${idx + 1}`).trim(),
      days,
      startMin,
      endMin,
      timeRange: CORE.formatMinutesToTimeRange(startMin, endMin),
      color: String(raw.color || "#d9844e").trim(),
      lists: Array.isArray(raw.lists) ? raw.lists.map((x) => String(x || "").trim()).filter(Boolean) : [],
      tags: Array.isArray(raw.tags) ? raw.tags.map((x) => String(x || "").replace(/^#+/, "").trim().toLowerCase()).filter(Boolean) : [],
      priorityBias: String(raw.priorityBias || "any").trim().toLowerCase(),
      enabled: raw.enabled !== false,
    };
  }

  function getTaskStableKeySafe(t, fallbackIdx = 0) {
    if (typeof CORE.getTaskStableKey === "function") return CORE.getTaskStableKey(t);
    const norm = String(t?.text || "").toLowerCase().replace(/\s+/g, " ").trim();
    return `${t?.path || ""}::${t?.caldavHref || norm || fallbackIdx}`;
  }

  function hasOverlap(start, end, busyMerged = []) {
    for (const b of busyMerged) {
      if (b.end <= start) continue;
      if (b.start >= end) break;
      return true;
    }
    return false;
  }

  Object.assign(CORE, {
    parseDurationEstimateMin(estStr = "") {
      if (typeof estStr === "number" && Number.isFinite(estStr)) {
        const n = Math.round(estStr);
        return n > 0 ? Math.max(5, Math.min(480, n)) : 0;
      }
      const s = String(estStr || "").trim().toLowerCase();
      if (!s) return 0;
      const hm = s.match(/^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)\s*(?:(\d+)\s*(?:m|min|mins|minutes?)?)?$/i);
      if (hm) {
        const mins = Math.round(Number(hm[1]) * 60 + (hm[2] ? Number(hm[2]) : 0));
        return mins > 0 ? Math.max(5, Math.min(480, mins)) : 0;
      }
      const mm = s.match(/^(\d+(?:\.\d+)?)\s*(?:m|min|mins|minutes?)?$/i);
      if (mm) {
        const mins = Math.round(Number(mm[1]));
        return mins > 0 ? Math.max(5, Math.min(480, mins)) : 0;
      }
      return 0;
    },

    formatMinutesToTimeRange(startMin = 0, endMin = 0) {
      const s = Math.max(0, Math.min(1439, Math.round(Number(startMin) || 0)));
      const e = Math.max(s + 1, Math.min(1439, Math.round(Number(endMin) || s + 30)));
      return `${minToHHMM(s)}-${minToHHMM(e)}`;
    },

    getCalendarWorkdayHours(settings = {}) {
      const s = settings && typeof settings === "object" ? settings : {};
      const PRESETS = {
        standard: { id: "standard", label: "Standard", rangeLabel: "6 AM–10 PM", startHour: 6, endHour: 22 },
        early: { id: "early", label: "Early Bird", rangeLabel: "5 AM–9 PM", startHour: 5, endHour: 21 },
        "night-owl": { id: "night-owl", label: "Night Owl", rangeLabel: "9 AM–1 AM", startHour: 9, endHour: 25 },
        "full-day": { id: "full-day", label: "Full 24 Hours", rangeLabel: "12 AM–12 AM", startHour: 0, endHour: 24 },
      };

      const rawPreset = String(s.calendarHoursPreset || "").trim().toLowerCase();
      const hasExplicitStart = s.calendarStartHour !== undefined && s.calendarStartHour !== null && s.calendarStartHour !== "";
      const hasExplicitEnd = s.calendarEndHour !== undefined && s.calendarEndHour !== null && s.calendarEndHour !== "";

      let startHour = hasExplicitStart ? Math.floor(Number(s.calendarStartHour)) : (PRESETS[rawPreset]?.startHour ?? 6);
      let rawEnd = hasExplicitEnd ? Math.floor(Number(s.calendarEndHour)) : (PRESETS[rawPreset]?.endHour ?? 22);

      if (!Number.isFinite(startHour)) startHour = 6;
      if (!Number.isFinite(rawEnd)) rawEnd = 22;

      startHour = Math.max(0, Math.min(23, startHour));

      // Support Full 24h (0..24), Night Owl (9..1 or 9..25), and overnight end hours (1..6 when <= startHour)
      let endHour = rawEnd;
      if (startHour === 0 && (rawEnd === 24 || rawEnd === 0)) {
        endHour = 24;
      } else if (rawEnd > 24) {
        endHour = Math.min(28, rawEnd);
      } else if (rawEnd <= startHour) {
        if (rawEnd >= 1 && rawEnd <= 6 && startHour >= 7) {
          endHour = 24 + rawEnd;
        } else {
          endHour = Math.min(24, Math.max(startHour + 1, 22));
        }
      } else {
        endHour = Math.max(startHour + 1, Math.min(24, rawEnd));
      }

      if (endHour - startHour < 1) {
        endHour = Math.min(24, startHour + 1);
      }

      const isFullDay = startHour === 0 && endHour === 24;
      const wrapsMidnight = endHour > 24;
      const displayEndHour = wrapsMidnight ? endHour - 24 : endHour;

      let resolvedPreset = "custom";
      if (startHour === 6 && endHour === 22) resolvedPreset = "standard";
      else if (startHour === 5 && endHour === 21) resolvedPreset = "early";
      else if (startHour === 9 && endHour === 25) resolvedPreset = "night-owl";
      else if (startHour === 0 && endHour === 24) resolvedPreset = "full-day";
      else if (rawPreset && PRESETS[rawPreset] && !hasExplicitStart && !hasExplicitEnd) resolvedPreset = rawPreset;

      return {
        startHour,
        endHour,
        displayEndHour,
        gridEndHour: Math.min(24, endHour),
        startMin: startHour * 60,
        endMin: endHour * 60,
        clampedEndMin: Math.min(1440, endHour * 60),
        durationHours: endHour - startHour,
        preset: resolvedPreset,
        isFullDay,
        wrapsMidnight,
        configured: Boolean(s.calendarHoursConfigured),
      };
    },

    buildAdaptiveTimeFrames(startHour = 6, endHour = 22) {
      const wd = CORE.getCalendarWorkdayHours({
        calendarStartHour: startHour,
        calendarEndHour: endHour,
      });
      // For Full 24h (0..24), anchor adaptive planning frames to a balanced core daytime span (07:00..22:30)
      // while custom/early/standard/night-owl scale proportionally across the user's chosen workday.
      const spanStartMin = wd.isFullDay ? 420 : wd.startMin;
      const spanEndMin = wd.isFullDay ? 1350 : Math.min(1440, wd.endMin);
      const totalSpan = Math.max(120, spanEndMin - spanStartMin);

      const snap15 = (m) => Math.round(m / 15) * 15;
      const clampWindow = (rawS, rawE, minDur = 30) => {
        const s = Math.max(spanStartMin, Math.min(spanEndMin - minDur, snap15(rawS)));
        const e = Math.max(s + minDur, Math.min(spanEndMin, snap15(rawE)));
        return { startMin: s, endMin: e };
      };

      // Proportional anchor slots tuned so 6..22 yields:
      // Warmup 06:30-08:30, Deep Focus 09:00-12:00, Afternoon Flow 13:30-16:30, Evening Wind-Down 19:30-21:30
      const specs = [
        {
          id: "frame-morning-warmup",
          name: wd.startHour >= 10 ? "Opening Warmup" : "Morning Warmup",
          days: [0, 1, 2, 3, 4, 5, 6],
          sFrac: 0.03,
          eFrac: 0.16,
          color: "#52b788",
          lists: ["Inbox", "Admin", "Personal"],
          tags: ["warmup", "plan", "email", "admin"],
          priorityBias: "any",
        },
        {
          id: "frame-deep-work",
          name: "Deep Focus",
          days: [1, 2, 3, 4, 5],
          sFrac: 0.19,
          eFrac: 0.38,
          color: "#d9844e",
          lists: ["Work", "Projects", "Engineering"],
          tags: ["deep", "focus", "code", "dev", "launch"],
          priorityBias: "high",
        },
        {
          id: "frame-afternoon-flow",
          name: wd.wrapsMidnight ? "Late Flow" : "Afternoon Flow",
          days: [1, 2, 3, 4, 5, 6],
          sFrac: 0.47,
          eFrac: 0.66,
          color: "#d4a853",
          lists: ["Creative", "Studio", "Errands"],
          tags: ["video", "editing", "shoot", "script", "design", "content", "ops"],
          priorityBias: "medium",
        },
        {
          id: "frame-evening-winddown",
          name: "Evening Wind-Down",
          days: [0, 1, 2, 3, 4, 5, 6],
          sFrac: 0.84,
          eFrac: 0.97,
          color: "#a78bfa",
          lists: ["Personal", "Reading"],
          tags: ["evening", "personal", "reading", "health"],
          priorityBias: "evening",
        },
      ];

      const frames = [];
      let prevEnd = spanStartMin;
      const minBlock = totalSpan < 240 ? 15 : 30;
      for (const sp of specs) {
        const rawS = Math.max(prevEnd, spanStartMin + totalSpan * sp.sFrac);
        const rawE = spanStartMin + totalSpan * sp.eFrac;
        if (rawS + minBlock > spanEndMin) continue;
        const { startMin, endMin } = clampWindow(rawS, Math.max(rawS + minBlock, rawE), minBlock);
        if (endMin <= startMin || endMin > 1440) continue;
        prevEnd = endMin;
        frames.push({
          id: sp.id,
          name: sp.name,
          days: sp.days.slice(),
          startMin,
          endMin,
          timeRange: CORE.formatMinutesToTimeRange(startMin, endMin),
          color: sp.color,
          lists: sp.lists.slice(),
          tags: sp.tags.slice(),
          priorityBias: sp.priorityBias,
          enabled: true,
        });
      }
      return frames;
    },

    getDefaultCalendarFrames(settings = null) {
      if (settings && typeof settings === "object") {
        const wd = CORE.getCalendarWorkdayHours(settings);
        return CORE.buildAdaptiveTimeFrames(wd.startHour, wd.endHour);
      }
      return [
        {
          id: "frame-deep-work",
          name: "Deep Work",
          days: [1, 2, 3, 4, 5],
          startMin: 540, // 09:00
          endMin: 720,   // 12:00
          timeRange: "09:00-12:00",
          color: "#d9844e",
          lists: ["Work", "Projects", "Engineering"],
          tags: ["deep", "focus", "code", "dev", "launch"],
          priorityBias: "high",
          enabled: true,
        },
        {
          id: "frame-creator-studio",
          name: "Creator / Studio",
          days: [1, 2, 3, 4, 5, 6],
          startMin: 810, // 13:30
          endMin: 960,   // 16:00
          timeRange: "13:30-16:00",
          color: "#d4a853",
          lists: ["Creative", "Studio"],
          tags: ["video", "editing", "shoot", "script", "design", "content"],
          priorityBias: "medium",
          enabled: true,
        },
        {
          id: "frame-admin-ops",
          name: "Admin & Ops",
          days: [1, 2, 3, 4, 5],
          startMin: 960,  // 16:00
          endMin: 1050,   // 17:30
          timeRange: "16:00-17:30",
          color: "#6c9bd2",
          lists: ["Inbox", "Errands", "Admin"],
          tags: ["admin", "ops", "email", "finance"],
          priorityBias: "any",
          enabled: true,
        },
        {
          id: "frame-evening-winddown",
          name: "Evening Wind-Down",
          days: [0, 1, 2, 3, 4, 5, 6],
          startMin: 1200, // 20:00
          endMin: 1290,   // 21:30
          timeRange: "20:00-21:30",
          color: "#a78bfa",
          lists: ["Personal", "Reading"],
          tags: ["evening", "personal", "reading", "health"],
          priorityBias: "evening",
          enabled: true,
        },
      ];
    },

    getFramesForDate(frames, dateIso = "") {
      const targetDate = isValidIsoDate(dateIso) ? String(dateIso).trim() : new Date().toISOString().slice(0, 10);
      const dt = parseUtcIso(targetDate);
      const dow = dt ? dt.getUTCDay() : new Date().getDay();
      const source = Array.isArray(frames) ? frames : CORE.getDefaultCalendarFrames();
      const out = [];
      for (let i = 0; i < source.length; i++) {
        const norm = normalizeFrame(source[i], i);
        if (!norm || !norm.enabled) continue;
        if (!norm.days.includes(dow)) continue;
        out.push(norm);
      }
      out.sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
      return out;
    },

    computeProjectProgress(tasks, listName = "") {
      const target = String(listName || "").trim().toLowerCase();
      if (!target) return { total: 0, done: 0, open: 0, pct: 0 };

      let openCount = 0;
      let doneCount = 0;
      const matchesList = (item) => {
        if (!item) return false;
        const ln = String(item.listName || item.list || item.source || "").trim().toLowerCase();
        return ln === target;
      };

      if (tasks && !Array.isArray(tasks) && typeof tasks === "object") {
        for (const t of Array.isArray(tasks.openTasks) ? tasks.openTasks : []) {
          if (!t.isEmail && matchesList(t)) openCount++;
        }
        for (const c of Array.isArray(tasks.completedLog) ? tasks.completedLog : []) {
          if (matchesList(c)) doneCount++;
        }
      } else if (Array.isArray(tasks)) {
        for (const t of tasks) {
          if (!t || t.isEmail || !matchesList(t)) continue;
          if (t.done || t.completed || t.checked) doneCount++;
          else openCount++;
        }
      }

      const total = openCount + doneCount;
      const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
      return { total, done: doneCount, open: openCount, pct };
    },

    computeDayCapacity(tasks = [], events = [], frames = null, dateIso = "") {
      const targetDate = isValidIsoDate(dateIso) ? String(dateIso).trim() : new Date().toISOString().slice(0, 10);
      const allTasks = Array.isArray(tasks) ? tasks.filter((t) => t && !t.isEmail && !t.done && !t.completed) : [];
      const dayEvents = resolveDayEvents(events, targetDate);
      const dayFrames = CORE.getFramesForDate(frames, targetDate);

      const eventIntervals = dayEvents.map(parseEventInterval).filter(Boolean);
      const taskIntervals = allTasks
        .filter((t) => t.due === targetDate && t.startTime)
        .map(parseTaskInterval)
        .filter(Boolean);

      const bookedEventMin = sumIntervals(eventIntervals);
      const bookedTaskMin = sumIntervals(taskIntervals);
      const busyMerged = mergeIntervals([...eventIntervals, ...taskIntervals]);

      const windows =
        dayFrames.length > 0
          ? mergeIntervals(dayFrames.map((f) => ({ start: f.startMin, end: f.endMin })))
          : [{ start: 480, end: 1260 }]; // 08:00 - 21:00 fallback when user has no frames
      const totalFrameMin = sumIntervals(windows);

      let freeFocusMin = 0;
      for (const w of windows) {
        const freeGaps = subtractBusyFromWindow(w.start, w.end, busyMerged);
        for (const g of freeGaps) freeFocusMin += g.end - g.start;
      }

      const unblockedDueOrDeadline = allTasks.filter((t) => {
        if (t.isSomeday || t.when === "someday") return false;
        if (t.due === targetDate && t.startTime) return false;
        const hasDueUrgent = Boolean(t.due && t.due <= targetDate);
        const dlDiff = t.deadline ? diffIsoDays(t.deadline, targetDate) : null;
        const hasDlUrgent = dlDiff !== null && dlDiff <= 2;
        return hasDueUrgent || hasDlUrgent;
      });

      const requiredMin = unblockedDueOrDeadline.reduce((acc, t) => {
        const est = CORE.parseDurationEstimateMin(t.estimate || t.est || "");
        return acc + (est > 0 ? est : 30);
      }, 0);
      const overloadMin = Math.max(0, requiredMin - freeFocusMin);

      // Flag at-risk tasks: missed/today deadlines, overdue tasks when capacity tight, or soon deadlines exceeding capacity
      const atRiskTasks = [];
      let remCap = freeFocusMin;
      const sortedRiskCandidates = unblockedDueOrDeadline.slice().sort((a, b) => {
        const ad = a.deadline || a.due || "9999-12-31";
        const bd = b.deadline || b.due || "9999-12-31";
        return ad.localeCompare(bd);
      });
      for (const t of sortedRiskCandidates) {
        const est = CORE.parseDurationEstimateMin(t.estimate || t.est || "") || 30;
        const dlDiff = t.deadline ? diffIsoDays(t.deadline, targetDate) : null;
        const dueDiff = t.due ? diffIsoDays(t.due, targetDate) : null;
        const deadlinePastOrToday = dlDiff !== null && dlDiff <= 0;
        const deadlineTight = dlDiff !== null && dlDiff <= 2 && est > remCap;
        const overdueOverflow = dueDiff !== null && dueDiff < 0 && est > remCap;
        if (deadlinePastOrToday || deadlineTight || overdueOverflow) {
          atRiskTasks.push(t);
        }
        remCap = Math.max(0, remCap - est);
      }

      return {
        totalFrameMin,
        bookedEventMin,
        bookedTaskMin,
        freeFocusMin,
        overloadMin,
        atRiskTasks,
      };
    },

    planDayWithFrames(tasks = [], events = [], frames = null, dateIso = "", opts = {}) {
      const targetDate = isValidIsoDate(dateIso) ? String(dateIso).trim() : new Date().toISOString().slice(0, 10);
      const allOpen = Array.isArray(tasks) ? tasks.filter((t) => t && !t.isEmail && !t.done && !t.completed) : [];
      const dayEvents = resolveDayEvents(events, targetDate);
      const dayFrames = CORE.getFramesForDate(frames, targetDate);
      const capacity = CORE.computeDayCapacity(allOpen, dayEvents, frames, targetDate);

      const excluded = new Set(
        Array.isArray(opts.excludedTaskKeys)
          ? opts.excludedTaskKeys
          : opts.excludedTaskKeys instanceof Set
          ? Array.from(opts.excludedTaskKeys)
          : []
      );
      const overrides = opts.overrides && typeof opts.overrides === "object" ? opts.overrides : {};
      const maxProposals = Number.isFinite(opts.maxProposals) ? Math.max(1, opts.maxProposals) : 8;
      const includeBacklog = opts.includeBacklog !== false;
      const allowOutsideFrames = Boolean(opts.allowOutsideFrames);
      const wdFromSettings =
        opts && opts.settings && typeof CORE.getCalendarWorkdayHours === "function"
          ? CORE.getCalendarWorkdayHours(opts.settings)
          : null;
      const workStartMin = Number.isFinite(Number(opts.workdayStartMin))
        ? Math.max(0, Math.min(1425, Math.round(Number(opts.workdayStartMin))))
        : wdFromSettings
        ? wdFromSettings.startMin
        : 0;
      const workEndMin = Number.isFinite(Number(opts.workdayEndMin))
        ? Math.max(workStartMin + 15, Math.min(1440, Math.round(Number(opts.workdayEndMin))))
        : wdFromSettings
        ? wdFromSettings.clampedEndMin
        : 1440;

      const busyIntervals = mergeIntervals([
        ...dayEvents.map(parseEventInterval).filter(Boolean),
        ...allOpen
          .filter((t) => t.due === targetDate && t.startTime)
          .map(parseTaskInterval)
          .filter(Boolean),
      ]);

      const rolloverTasks = allOpen.filter(
        (t) => !(t.isSomeday || t.when === "someday") && t.due && t.due < targetDate && !excluded.has(getTaskStableKeySafe(t))
      );
      const rolloverCount = rolloverTasks.length;

      // Candidate pool: unblocked open tasks (excluding Someday, already time-blocked on dateIso, dismissed)
      const candidates = [];
      for (let i = 0; i < allOpen.length; i++) {
        const t = allOpen[i];
        if (t.isSomeday || t.when === "someday") continue;
        if (t.due === targetDate && t.startTime) continue;
        const key = getTaskStableKeySafe(t, i);
        if (excluded.has(key)) continue;

        const dlDiff = t.deadline ? diffIsoDays(t.deadline, targetDate) : null;
        const dueDiff = t.due ? diffIsoDays(t.due, targetDate) : null;
        const isRollover = dueDiff !== null && dueDiff < 0;
        const isDueToday = dueDiff === 0;
        const isDeadlineSoon = dlDiff !== null && dlDiff <= 2;
        const isPriorityBacklog = includeBacklog && !t.due && (t.priority === "high" || t.priority === "medium");
        if (!isRollover && !isDueToday && !isDeadlineSoon && !isPriorityBacklog) continue;

        let score = 0;
        let reason = "Focus task";
        if (dlDiff !== null && dlDiff < 0) {
          score += 150;
          reason = "Past deadline";
        } else if (dlDiff === 0) {
          score += 130;
          reason = "Deadline today";
        } else if (dlDiff !== null && dlDiff <= 2) {
          score += 95;
          reason = `Deadline in ${dlDiff}d`;
        }
        if (isRollover) {
          score += 75;
          if (reason === "Focus task") reason = "Rollover";
        } else if (isDueToday) {
          score += 60;
          if (reason === "Focus task") reason = "Due today";
        }
        if (t.priority === "high") {
          score += 40;
          if (reason === "Focus task") reason = "P1 priority";
        } else if (t.priority === "medium") {
          score += 20;
        } else if (t.priority === "low") {
          score += 8;
        }
        candidates.push({ task: t, taskKey: key, score, reason, dlDiff, dueDiff });
      }

      candidates.sort((a, b) => b.score - a.score || String(a.task.text || "").localeCompare(String(b.task.text || "")));

      const scoreFrameAffinity = (frame, task) => {
        let aff = 0;
        const isEveningTask = Boolean(task.isEvening || task.slot === "evening");
        const isEveningFrame = frame.priorityBias === "evening" || frame.startMin >= 1080;
        if (isEveningTask) {
          aff += isEveningFrame ? 90 : -35;
        } else if (isEveningFrame) {
          aff -= 25;
        }
        const taskListLow = String(task.listName || task.list || "").trim().toLowerCase();
        if (taskListLow && frame.lists.some((fl) => fl.toLowerCase() === taskListLow)) {
          aff += 55;
        }
        const taskTags = (Array.isArray(task.tags) ? task.tags : []).map((x) => String(x || "").toLowerCase());
        if (taskTags.length > 0 && frame.tags.some((ft) => taskTags.includes(ft))) {
          aff += 45;
        }
        if (task.priority === "high" && frame.priorityBias === "high") aff += 25;
        if (task.priority === "medium" && frame.priorityBias === "medium") aff += 15;
        return aff;
      };

      const proposals = [];
      const unscheduled = [];
      let activeBusy = busyIntervals.slice();

      for (const cand of candidates) {
        if (proposals.length >= maxProposals) {
          unscheduled.push(cand.task);
          continue;
        }
        const t = cand.task;
        const ov = overrides[cand.taskKey] || null;
        const rawEst = ov && Number.isFinite(ov.durationMin)
          ? ov.durationMin
          : CORE.parseDurationEstimateMin(t.estimate || t.est || "");
        const durationMin = Math.max(15, Math.min(240, snapUp15(rawEst > 0 ? rawEst : t.priority === "high" ? 45 : 30)));

        let chosen = null;

        // 1. Honor explicit user Adjust nudge (startMin) strictly within [workStartMin, workEndMin]
        if (ov && Number.isFinite(ov.startMin)) {
          const maxOvStart = Math.max(workStartMin, workEndMin - durationMin);
          const ovStart = Math.max(workStartMin, Math.min(maxOvStart, Math.round(ov.startMin / 15) * 15));
          const ovEnd = ovStart + durationMin;
          if (ovEnd <= workEndMin && !hasOverlap(ovStart, ovEnd, activeBusy)) {
            const matchFrame = dayFrames.find((f) => ovStart >= f.startMin && ovEnd <= f.endMin) || null;
            chosen = {
              startMin: ovStart,
              endMin: ovEnd,
              frameId: matchFrame ? matchFrame.id : "custom",
              frameName: matchFrame ? matchFrame.name : "Custom Slot",
              frameColor: matchFrame ? matchFrame.color : "#d9844e",
            };
          }
        }

        // 2. Snap into highest-affinity Frame with contiguous free gap >= durationMin (clamped to workday hours!)
        if (!chosen && dayFrames.length > 0) {
          const rankedFrames = dayFrames
            .map((f) => ({ frame: f, aff: scoreFrameAffinity(f, t) }))
            .sort((a, b) => b.aff - a.aff || a.frame.startMin - b.frame.startMin);
          for (const { frame } of rankedFrames) {
            const winS = Math.max(workStartMin, frame.startMin);
            const winE = Math.min(workEndMin, frame.endMin);
            if (winE - winS < durationMin) continue;
            const gaps = subtractBusyFromWindow(winS, winE, activeBusy);
            for (const g of gaps) {
              const s = snapUp15(g.start);
              if (s >= workStartMin && s + durationMin <= g.end && s + durationMin <= workEndMin) {
                chosen = {
                  startMin: s,
                  endMin: s + durationMin,
                  frameId: frame.id,
                  frameName: frame.name,
                  frameColor: frame.color,
                };
                break;
              }
            }
            if (chosen) break;
          }
        }

        // 3. Optional fallback outside Frames (strictly clamped to workday hours!)
        if (!chosen && (allowOutsideFrames || dayFrames.length === 0)) {
          const fallbackPref = t.isEvening || t.slot === "evening" ? 1140 : 480; // 19:00 vs 08:00
          const fallbackStart = Math.max(workStartMin, Math.min(workEndMin - durationMin, fallbackPref));
          const fallbackEnd = Math.min(workEndMin, Math.max(workStartMin, 1320));
          const gaps = subtractBusyFromWindow(fallbackStart, Math.max(fallbackStart, Math.min(workEndMin, workEndMin > 1320 ? workEndMin : fallbackEnd)), activeBusy);
          for (const g of gaps) {
            const s = snapUp15(g.start);
            if (s >= workStartMin && s + durationMin <= g.end && s + durationMin <= workEndMin) {
              chosen = {
                startMin: s,
                endMin: s + durationMin,
                frameId: "open",
                frameName: "Open Focus",
                frameColor: "#d9844e",
              };
              break;
            }
          }
        }

        if (chosen) {
          proposals.push({
            taskKey: cand.taskKey,
            task: t,
            title: t.text,
            startMin: chosen.startMin,
            endMin: chosen.endMin,
            timeRange: CORE.formatMinutesToTimeRange(chosen.startMin, chosen.endMin),
            frameId: chosen.frameId,
            frameName: chosen.frameName,
            frameColor: chosen.frameColor,
            reason: cand.reason,
            durationMin,
          });
          activeBusy = mergeIntervals([...activeBusy, { start: chosen.startMin, end: chosen.endMin }]);
        } else {
          unscheduled.push(t);
        }
      }

      proposals.sort((a, b) => a.startMin - b.startMin);

      // At-risk = unscheduled urgent/deadline tasks + any tasks past deadline even if proposed
      const atRiskMap = new Map();
      for (const rt of capacity.atRiskTasks || []) {
        atRiskMap.set(getTaskStableKeySafe(rt), rt);
      }
      for (const ut of unscheduled) {
        const dlDiff = ut.deadline ? diffIsoDays(ut.deadline, targetDate) : null;
        if ((dlDiff !== null && dlDiff <= 2) || (ut.due && ut.due <= targetDate)) {
          atRiskMap.set(getTaskStableKeySafe(ut), ut);
        }
      }

      return {
        proposals,
        unscheduled,
        atRisk: Array.from(atRiskMap.values()),
        rolloverCount,
        capacity,
      };
    },

    /* --------------------------------------------------------------------
       WAVE 24 — SMART INTERACTIVE UNFINISHED-TASK ROLLOVER (PURE)
       -------------------------------------------------------------------- */
    findNextOpenTimeSlot(events = [], tasks = [], nowMinutes = 540, durationMins = 30, opts = {}) {
      const nowMinRaw =
        typeof nowMinutes === "string"
          ? timeStrToMin(nowMinutes)
          : Number.isFinite(Number(nowMinutes))
          ? Math.round(Number(nowMinutes))
          : 540;
      const nowMin = Math.max(0, Math.min(1439, nowMinRaw < 0 ? 540 : nowMinRaw));
      const dur = Math.max(15, Math.min(480, Math.round(Number(durationMins) || 30)));
      const dateIso = opts && isValidIsoDate(opts.dateIso) ? String(opts.dateIso).trim() : "";
      const snapStep = opts && Number(opts.snapStep) > 0 ? Math.max(5, Math.min(60, Math.round(Number(opts.snapStep)))) : 15;
      const excludeKey = opts && opts.excludeTaskKey ? String(opts.excludeTaskKey) : "";

      const dayEvents = dateIso
        ? resolveDayEvents(events, dateIso)
        : Array.isArray(events)
        ? events
        : [];
      const dayTasks = (Array.isArray(tasks) ? tasks : []).filter((t, idx) => {
        if (!t || t.isEmail || t.done || t.completed || t.checked || !t.startTime) return false;
        if (dateIso && t.due && t.due !== dateIso) return false;
        if (excludeKey && getTaskStableKeySafe(t, idx) === excludeKey) return false;
        return true;
      });

      const busyMerged = mergeIntervals([
        ...dayEvents.map(parseEventInterval).filter(Boolean),
        ...dayTasks.map(parseTaskInterval).filter(Boolean),
      ]);

      const dayStart =
        opts && Number.isFinite(Number(opts.dayStartMin))
          ? Math.max(0, Math.min(1425, Math.round(Number(opts.dayStartMin))))
          : 0;
      const startCursor = Math.max(dayStart, Math.ceil(nowMin / snapStep) * snapStep);
      const dayEnd =
        opts && Number.isFinite(Number(opts.dayEndMin))
          ? Math.max(startCursor, Math.min(1440, Math.round(Number(opts.dayEndMin))))
          : 1380; // 23:00

      if (startCursor + dur > dayEnd) return null;

      const gaps = subtractBusyFromWindow(startCursor, dayEnd, busyMerged);
      for (const g of gaps) {
        const s = Math.ceil(g.start / snapStep) * snapStep;
        if (s + dur <= g.end && s + dur <= 1440) {
          const e = s + dur;
          return {
            startMin: s,
            endMin: e,
            startTime: minToHHMM(s),
            endTime: minToHHMM(e),
            durationMin: dur,
            timeRange: CORE.formatMinutesToTimeRange(s, e),
          };
        }
      }
      return null;
    },

    detectMissedScheduledTasks(tasks = [], todayIso = "", nowMinutes = 0, opts = {}) {
      const targetDate = isValidIsoDate(todayIso) ? String(todayIso).trim() : new Date().toISOString().slice(0, 10);
      const nowMinRaw =
        typeof nowMinutes === "string"
          ? timeStrToMin(nowMinutes)
          : Number.isFinite(Number(nowMinutes))
          ? Math.round(Number(nowMinutes))
          : -1;
      if (nowMinRaw < 0) return [];
      const nowMin = Math.max(0, Math.min(1440, nowMinRaw));
      const graceMin =
        opts && opts.graceMinutes !== undefined && Number.isFinite(Number(opts.graceMinutes))
          ? Math.max(0, Math.round(Number(opts.graceMinutes)))
          : 5;
      const dismissed = new Set(
        Array.isArray(opts?.dismissedKeys)
          ? opts.dismissedKeys
          : opts?.dismissedKeys instanceof Set
          ? Array.from(opts.dismissedKeys)
          : []
      );

      const missed = [];
      const list = Array.isArray(tasks) ? tasks : [];
      for (let i = 0; i < list.length; i++) {
        const t = list[i];
        if (!t || t.isEmail || t.done || t.completed || t.checked) continue;
        if (t.isSomeday || t.when === "someday") continue;
        if (t.due !== targetDate || !t.startTime) continue;

        const startMin = timeStrToMin(t.startTime);
        if (startMin < 0) continue;
        const explicitEnd = t.endTime ? timeStrToMin(t.endTime) : -1;
        const estMin = CORE.parseDurationEstimateMin(t.estimate || t.est || "");
        const endMin = explicitEnd > startMin ? explicitEnd : Math.min(1440, startMin + (estMin > 0 ? estMin : 30));

        if (endMin + graceMin > nowMin) continue;

        const taskKey = getTaskStableKeySafe(t, i);
        if (dismissed.has(taskKey)) continue;

        missed.push({
          task: t,
          taskKey,
          title: String(t.text || "").trim(),
          startMin,
          endMin,
          durationMin: Math.max(15, endMin - startMin),
          startTime: minToHHMM(startMin),
          endTime: minToHHMM(endMin),
          overdueMin: Math.max(0, nowMin - endMin),
        });
      }

      missed.sort((a, b) => a.endMin - b.endMin || a.startMin - b.startMin);
      return missed;
    },
  });

  // Preserve canonical Wave 24 `[priority::urgent]` in CORE.updateTaskLine without altering high/medium/low behavior
  if (typeof CORE.updateTaskLine === "function") {
    const _prevUpdateTaskLine = CORE.updateTaskLine.bind(CORE);
    CORE.updateTaskLine = function updateTaskLineWithUrgent(rawLine, updates = {}) {
      const hasPri = Boolean(updates && Object.prototype.hasOwnProperty.call(updates, "priority") && updates.priority !== undefined);
      const reqPri = hasPri ? String(updates.priority || "").trim().toLowerCase() : "";
      const hadUrgent = !hasPri && /\[priority::\s*urgent\]/i.test(String(rawLine || ""));
      const normalizedUpdates =
        hasPri && reqPri === "normal"
          ? Object.assign({}, updates, { priority: "medium" })
          : updates;
      let res = _prevUpdateTaskLine(rawLine, normalizedUpdates);
      if (reqPri === "urgent" || hadUrgent) {
        const cleaned = res.replace(/\s*\[priority::[^\]]*\]/gi, "");
        const comments = cleaned.match(/%%[\s\S]*?%%/g) || [];
        const noComments = cleaned.replace(/%%[\s\S]*?%%/g, " ").trimEnd();
        const tagTrailM = noComments.match(/((?:\s+#[^\s#.,;:!?()[\]{}"']+)+)\s*$/);
        const corePart = tagTrailM ? noComments.slice(0, tagTrailM.index).trimEnd() : noComments;
        const tailTags = tagTrailM ? tagTrailM[1].trim() : "";
        res = [corePart, "[priority::urgent]", tailTags, ...comments]
          .filter(Boolean)
          .join(" ")
          .replace(/\s{2,}/g, " ")
          .trimEnd();
      }
      return res;
    };
  }
})();

/* ==========================================================================
   MULTI-PROVIDER ICS / WEBCAL ENGINE (RFC 5545)
   Pure, zero-DOM, zero-Node, mobile-safe subscribed calendar feed parser:
   - normalizeCalendarFeedUrl (webcal/webcals -> https, provider detection)
   - parseIcsEvents (RFC 5545 unfolding, VALARM isolation, VALUE=DATE, UTC,
     floating, TZID w/ Windows aliases, DURATION, RRULE DAILY/WEEKLY/MONTHLY/
     YEARLY + BYDAY/BYMONTHDAY/BYMONTH/COUNT/UNTIL + EXDATE + RECURRENCE-ID)
   - mergeCalendarFeedEvents (pure deduplicated merge into eventsByDate)
   ========================================================================== */

(function extendCoreWithCalendarFeeds() {
  const DEFAULT_PAST_DAYS = 30;
  const DEFAULT_FUTURE_DAYS = 90;
  const MAX_OCCURRENCES_PER_EVENT = 400;
  const MAX_RRULE_ITERATIONS = 5000;
  const MAX_MULTIDAY_SPAN = 31;

  const DAY_CODES = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
  const DAY_CODE_TO_DOW = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

  const WINDOWS_TZ_MAP = {
    "eastern standard time": "America/New_York",
    "us eastern standard time": "America/Indianapolis",
    "central standard time": "America/Chicago",
    "mountain standard time": "America/Denver",
    "us mountain standard time": "America/Phoenix",
    "pacific standard time": "America/Los_Angeles",
    "alaskan standard time": "America/Anchorage",
    "hawaiian standard time": "Pacific/Honolulu",
    "atlantic standard time": "America/Halifax",
    "newfoundland standard time": "America/St_Johns",
    "gmt standard time": "Europe/London",
    "greenwich standard time": "UTC",
    "utc": "UTC",
    "coordinated universal time": "UTC",
    "w. europe standard time": "Europe/Berlin",
    "central europe standard time": "Europe/Budapest",
    "central european standard time": "Europe/Warsaw",
    "romance standard time": "Europe/Paris",
    "e. europe standard time": "Europe/Bucharest",
    "gtb standard time": "Europe/Athens",
    "fle standard time": "Europe/Helsinki",
    "russian standard time": "Europe/Moscow",
    "india standard time": "Asia/Kolkata",
    "china standard time": "Asia/Shanghai",
    "singapore standard time": "Asia/Singapore",
    "tokyo standard time": "Asia/Tokyo",
    "korea standard time": "Asia/Seoul",
    "aus eastern standard time": "Australia/Sydney",
    "e. australia standard time": "Australia/Brisbane",
    "new zealand standard time": "Pacific/Auckland",
    "e. south america standard time": "America/Sao_Paulo",
    "sa pacific standard time": "America/Bogota",
  };

  const PROVIDER_LABELS = {
    google: "Google Calendar",
    icloud: "Apple iCloud",
    outlook: "Outlook",
    caldav: "CalDAV",
    ics: "Subscribed Calendar",
  };

  const pad2 = (n) => String(Math.trunc(Number(n) || 0)).padStart(2, "0");

  function fmtYmd(y, m, d) {
    return `${String(y).padStart(4, "0")}-${pad2(m)}-${pad2(d)}`;
  }

  function fmtHm(h, m) {
    return `${pad2(h)}:${pad2(m)}`;
  }

  function daysInMonthUtc(y, m1) {
    return new Date(Date.UTC(y, m1, 0)).getUTCDate();
  }

  function addDaysToYmd(y, m1, d, delta) {
    const dt = new Date(Date.UTC(y, m1 - 1, d + delta));
    return { y: dt.getUTCFullYear(), m: dt.getUTCMonth() + 1, d: dt.getUTCDate() };
  }

  function parseYmdStr(str) {
    const m = String(str || "").trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return null;
    return { y: Number(m[1]), m: Number(m[2]), d: Number(m[3]) };
  }

  function ymdToEpochDay(y, m1, d) {
    return Math.floor(Date.UTC(y, m1 - 1, d) / 86400000);
  }

  function ymdStrToEpochDay(str) {
    const p = parseYmdStr(str);
    return p ? ymdToEpochDay(p.y, p.m, p.d) : null;
  }

  function unescapeIcsText(val) {
    return String(val || "")
      .replace(/\\([\\,;nN])/g, (_, ch) => {
        if (ch === "n" || ch === "N") return "\n";
        return ch;
      })
      .trim();
  }

  function resolveIanaTimeZone(rawTz) {
    let tz = String(rawTz || "").trim().replace(/^["']|["']$/g, "");
    if (!tz) return "";
    if (tz.startsWith("/")) {
      // Strip leading slash or Apple/Mozilla "/freeassociation.sourceforge.net/Tzfile/" prefixes
      const parts = tz.split("/").filter(Boolean);
      if (parts.length >= 2) tz = parts.slice(-2).join("/");
    }
    const lower = tz.toLowerCase();
    if (WINDOWS_TZ_MAP[lower]) return WINDOWS_TZ_MAP[lower];
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz }).format(new Date(0));
      return tz;
    } catch (_) {
      return "";
    }
  }

  function getPartsInTimeZone(epochMs, timeZone) {
    const d = new Date(epochMs);
    if (!timeZone) {
      return {
        y: d.getFullYear(),
        m: d.getMonth() + 1,
        d: d.getDate(),
        h: d.getHours(),
        min: d.getMinutes(),
        s: d.getSeconds(),
      };
    }
    try {
      const fmt = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      });
      const out = { y: 0, m: 0, d: 0, h: 0, min: 0, s: 0 };
      for (const part of fmt.formatToParts(d)) {
        if (part.type === "year") out.y = Number(part.value);
        else if (part.type === "month") out.m = Number(part.value);
        else if (part.type === "day") out.d = Number(part.value);
        else if (part.type === "hour") out.h = Number(part.value) % 24;
        else if (part.type === "minute") out.min = Number(part.value);
        else if (part.type === "second") out.s = Number(part.value);
      }
      return out;
    } catch (_) {
      return {
        y: d.getFullYear(),
        m: d.getMonth() + 1,
        d: d.getDate(),
        h: d.getHours(),
        min: d.getMinutes(),
        s: d.getSeconds(),
      };
    }
  }

  function wallTimeToUtcMs(y, m1, d, h, min, s, timeZone) {
    const targetUtcGuess = Date.UTC(y, m1 - 1, d, h, min, s);
    if (!timeZone || timeZone === "UTC") return targetUtcGuess;
    let guess = targetUtcGuess;
    for (let i = 0; i < 3; i++) {
      const got = getPartsInTimeZone(guess, timeZone);
      const gotAsUtc = Date.UTC(got.y, got.m - 1, got.d, got.h, got.min, got.s);
      const diff = targetUtcGuess - gotAsUtc;
      if (diff === 0) break;
      guess += diff;
    }
    return guess;
  }

  function parseIcsDateTime(rawVal, params = {}) {
    const val = String(rawVal || "").trim();
    if (!val) return null;
    const valueParam = String(params.VALUE || "").toUpperCase();
    const rawTzid = String(params.TZID || "").trim();

    // All-day: YYYYMMDD or VALUE=DATE
    const dateOnly = val.match(/^(\d{4})(\d{2})(\d{2})$/);
    if (dateOnly || valueParam === "DATE") {
      const m = dateOnly || val.match(/^(\d{4})-?(\d{2})-?(\d{2})/);
      if (!m) return null;
      return {
        isAllDay: true,
        y: Number(m[1]),
        m: Number(m[2]),
        d: Number(m[3]),
        h: 0,
        min: 0,
        s: 0,
        isUtc: false,
        tzid: "",
      };
    }

    // Timed: YYYYMMDDTHHMMSS(Z)?
    const dtM = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
    if (!dtM) return null;
    const isUtc = Boolean(dtM[7]);
    const ianaTz = !isUtc && rawTzid ? resolveIanaTimeZone(rawTzid) : "";
    return {
      isAllDay: false,
      y: Number(dtM[1]),
      m: Number(dtM[2]),
      d: Number(dtM[3]),
      h: Number(dtM[4]),
      min: Number(dtM[5]),
      s: Number(dtM[6] || 0),
      isUtc,
      tzid: ianaTz,
    };
  }

  function dtSpecToEpochMs(spec, targetTz) {
    if (!spec) return NaN;
    if (spec.isAllDay) return Date.UTC(spec.y, spec.m - 1, spec.d, 0, 0, 0);
    if (spec.isUtc) return Date.UTC(spec.y, spec.m - 1, spec.d, spec.h, spec.min, spec.s);
    if (spec.tzid) return wallTimeToUtcMs(spec.y, spec.m, spec.d, spec.h, spec.min, spec.s, spec.tzid);
    if (targetTz) return wallTimeToUtcMs(spec.y, spec.m, spec.d, spec.h, spec.min, spec.s, targetTz);
    return new Date(spec.y, spec.m - 1, spec.d, spec.h, spec.min, spec.s).getTime();
  }

  function parseIcsDurationMs(rawVal) {
    const m = String(rawVal || "")
      .trim()
      .match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
    if (!m) return null;
    const sign = m[1] === "-" ? -1 : 1;
    const weeks = Number(m[2] || 0);
    const days = Number(m[3] || 0);
    const hours = Number(m[4] || 0);
    const mins = Number(m[5] || 0);
    const secs = Number(m[6] || 0);
    const total = ((((weeks * 7 + days) * 24 + hours) * 60 + mins) * 60 + secs) * 1000;
    return sign * total;
  }

  function parseIcsContentLine(line) {
    let inQuotes = false;
    let colonIdx = -1;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') inQuotes = !inQuotes;
      else if (ch === ":" && !inQuotes) {
        colonIdx = i;
        break;
      }
    }
    if (colonIdx <= 0) return null;

    const head = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);

    // Split head by unquoted ';'
    const segments = [];
    let cur = "";
    inQuotes = false;
    for (let i = 0; i < head.length; i++) {
      const ch = head[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
        cur += ch;
      } else if (ch === ";" && !inQuotes) {
        segments.push(cur);
        cur = "";
      } else {
        cur += ch;
      }
    }
    segments.push(cur);

    const name = String(segments[0] || "").trim().toUpperCase();
    if (!name) return null;
    const params = {};
    for (let i = 1; i < segments.length; i++) {
      const seg = segments[i];
      const eq = seg.indexOf("=");
      if (eq <= 0) continue;
      const pk = seg.slice(0, eq).trim().toUpperCase();
      let pv = seg.slice(eq + 1).trim();
      if (pv.length >= 2 && pv.startsWith('"') && pv.endsWith('"')) {
        pv = pv.slice(1, -1);
      }
      params[pk] = pv;
    }

    return { name, params, value };
  }

  function parseRrule(rawVal) {
    const parts = String(rawVal || "").trim().split(";").filter(Boolean);
    const rule = {
      freq: "",
      interval: 1,
      count: null,
      until: null,
      byDay: [],
      byMonthDay: [],
      byMonth: [],
      wkst: 1, // MO
    };
    for (const part of parts) {
      const eq = part.indexOf("=");
      if (eq <= 0) continue;
      const k = part.slice(0, eq).trim().toUpperCase();
      const v = part.slice(eq + 1).trim().toUpperCase();
      if (k === "FREQ") rule.freq = v;
      else if (k === "INTERVAL") {
        const n = Number.parseInt(v, 10);
        if (Number.isFinite(n) && n >= 1) rule.interval = n;
      } else if (k === "COUNT") {
        const n = Number.parseInt(v, 10);
        if (Number.isFinite(n) && n >= 1) rule.count = n;
      } else if (k === "UNTIL") {
        rule.until = parseIcsDateTime(v, {});
      } else if (k === "BYDAY") {
        for (const tok of v.split(",")) {
          const dm = tok.trim().match(/^([+-]?\d+)?(SU|MO|TU|WE|TH|FR|SA)$/);
          if (dm) {
            rule.byDay.push({
              ord: dm[1] ? Number.parseInt(dm[1], 10) : 0,
              dow: DAY_CODE_TO_DOW[dm[2]],
              code: dm[2],
            });
          }
        }
      } else if (k === "BYMONTHDAY") {
        for (const tok of v.split(",")) {
          const n = Number.parseInt(tok.trim(), 10);
          if (Number.isFinite(n) && n !== 0 && n >= -31 && n <= 31) rule.byMonthDay.push(n);
        }
      } else if (k === "BYMONTH") {
        for (const tok of v.split(",")) {
          const n = Number.parseInt(tok.trim(), 10);
          if (Number.isFinite(n) && n >= 1 && n <= 12) rule.byMonth.push(n);
        }
      } else if (k === "WKST" && DAY_CODE_TO_DOW[v] !== undefined) {
        rule.wkst = DAY_CODE_TO_DOW[v];
      }
    }
    return rule.freq ? rule : null;
  }

  function resolveMonthlyByDayDays(y, m1, byDayList) {
    const dim = daysInMonthUtc(y, m1);
    const days = new Set();
    for (const item of byDayList) {
      const matching = [];
      for (let d = 1; d <= dim; d++) {
        if (new Date(Date.UTC(y, m1 - 1, d)).getUTCDay() === item.dow) matching.push(d);
      }
      if (item.ord === 0) {
        for (const d of matching) days.add(d);
      } else if (item.ord > 0 && item.ord <= matching.length) {
        days.add(matching[item.ord - 1]);
      } else if (item.ord < 0 && Math.abs(item.ord) <= matching.length) {
        days.add(matching[matching.length + item.ord]);
      }
    }
    return Array.from(days).sort((a, b) => a - b);
  }

  function resolveMonthlyByMonthDayDays(y, m1, byMonthDayList) {
    const dim = daysInMonthUtc(y, m1);
    const days = new Set();
    for (const md of byMonthDayList) {
      const resolved = md > 0 ? md : dim + 1 + md;
      if (resolved >= 1 && resolved <= dim) days.add(resolved);
    }
    return Array.from(days).sort((a, b) => a - b);
  }

  function expandRruleStarts(startSpec, rule, winStartDay, winEndDay, targetTz) {
    const results = [];
    const startDay = ymdToEpochDay(startSpec.y, startSpec.m, startSpec.d);
    const startEpoch = dtSpecToEpochMs(startSpec, targetTz);

    let untilEpoch = Infinity;
    let untilDay = Infinity;
    if (rule.until) {
      if (rule.until.isAllDay) {
        untilDay = ymdToEpochDay(rule.until.y, rule.until.m, rule.until.d);
        untilEpoch = Date.UTC(rule.until.y, rule.until.m - 1, rule.until.d, 23, 59, 59, 999);
      } else {
        untilEpoch = dtSpecToEpochMs(rule.until, targetTz);
        const up = getPartsInTimeZone(untilEpoch, targetTz);
        untilDay = ymdToEpochDay(up.y, up.m, up.d);
      }
    }

    const hardEndDay = Math.min(winEndDay, untilDay);
    if (startDay > hardEndDay) return results;

    let seenCount = 0;
    let stop = false;

    const considerYmd = (y, m1, d) => {
      const candDay = ymdToEpochDay(y, m1, d);
      if (candDay < startDay) return;
      const candSpec = Object.assign({}, startSpec, { y, m: m1, d });
      const candEpoch = dtSpecToEpochMs(candSpec, targetTz);
      if (candEpoch < startEpoch) return;
      if (candDay > untilDay || candEpoch > untilEpoch) {
        stop = true;
        return;
      }
      if (candDay > winEndDay) {
        stop = true;
        return;
      }
      seenCount++;
      if (candDay >= winStartDay && candDay <= winEndDay) {
        results.push(candSpec);
        if (results.length >= MAX_OCCURRENCES_PER_EVENT) {
          stop = true;
          return;
        }
      }
      if (rule.count !== null && seenCount >= rule.count) {
        stop = true;
      }
    };

    const interval = Math.max(1, rule.interval || 1);

    if (rule.freq === "DAILY") {
      let step = 0;
      if (rule.count === null && startDay < winStartDay) {
        const diff = winStartDay - startDay;
        step = Math.max(0, Math.floor(diff / interval) - 1);
      }
      for (let iter = 0; iter < MAX_RRULE_ITERATIONS && !stop; iter++) {
        const cur = addDaysToYmd(startSpec.y, startSpec.m, startSpec.d, (step + iter) * interval);
        considerYmd(cur.y, cur.m, cur.d);
      }
      return results;
    }

    if (rule.freq === "WEEKLY") {
      const startDow = new Date(Date.UTC(startSpec.y, startSpec.m - 1, startSpec.d)).getUTCDay();
      const targetDows =
        rule.byDay.length > 0
          ? Array.from(new Set(rule.byDay.map((b) => b.dow)))
          : [startDow];

      // Align to week start (wkst)
      const wkst = rule.wkst;
      const offsetFromWkst = (startDow - wkst + 7) % 7;
      const week0Start = addDaysToYmd(startSpec.y, startSpec.m, startSpec.d, -offsetFromWkst);
      const week0Day = ymdToEpochDay(week0Start.y, week0Start.m, week0Start.d);

      // Order target days relative to wkst
      const orderedOffsets = targetDows
        .map((dow) => (dow - wkst + 7) % 7)
        .sort((a, b) => a - b);

      let weekIdx = 0;
      if (rule.count === null && week0Day < winStartDay) {
        const weeksDiff = Math.floor((winStartDay - week0Day) / (7 * interval));
        weekIdx = Math.max(0, weeksDiff - 1);
      }

      for (let iter = 0; iter < MAX_RRULE_ITERATIONS && !stop; iter++) {
        const baseDays = (weekIdx + iter) * 7 * interval;
        for (const off of orderedOffsets) {
          if (stop) break;
          const cur = addDaysToYmd(week0Start.y, week0Start.m, week0Start.d, baseDays + off);
          considerYmd(cur.y, cur.m, cur.d);
        }
      }
      return results;
    }

    if (rule.freq === "MONTHLY") {
      let monthStep = 0;
      if (rule.count === null && startDay < winStartDay) {
        const ws = addDaysToYmd(1970, 1, 1, winStartDay);
        const monthsDiff = (ws.y - startSpec.y) * 12 + (ws.m - startSpec.m);
        if (monthsDiff > interval) {
          monthStep = Math.max(0, Math.floor(monthsDiff / interval) - 1);
        }
      }
      for (let iter = 0; iter < MAX_RRULE_ITERATIONS && !stop; iter++) {
        const totalM = startSpec.y * 12 + (startSpec.m - 1) + (monthStep + iter) * interval;
        const y = Math.floor(totalM / 12);
        const m1 = (totalM % 12) + 1;
        if (rule.byMonth.length > 0 && !rule.byMonth.includes(m1)) continue;

        let days;
        if (rule.byDay.length > 0) {
          days = resolveMonthlyByDayDays(y, m1, rule.byDay);
        } else if (rule.byMonthDay.length > 0) {
          days = resolveMonthlyByMonthDayDays(y, m1, rule.byMonthDay);
        } else {
          const dim = daysInMonthUtc(y, m1);
          days = startSpec.d <= dim ? [startSpec.d] : [];
        }

        for (const d of days) {
          if (stop) break;
          considerYmd(y, m1, d);
        }
        if (ymdToEpochDay(y, m1, 1) > hardEndDay) break;
      }
      return results;
    }

    if (rule.freq === "YEARLY") {
      let yearStep = 0;
      if (rule.count === null && startDay < winStartDay) {
        const ws = addDaysToYmd(1970, 1, 1, winStartDay);
        const yearsDiff = ws.y - startSpec.y;
        if (yearsDiff > interval) {
          yearStep = Math.max(0, Math.floor(yearsDiff / interval) - 1);
        }
      }
      for (let iter = 0; iter < MAX_RRULE_ITERATIONS && !stop; iter++) {
        const y = startSpec.y + (yearStep + iter) * interval;
        const months = rule.byMonth.length > 0 ? rule.byMonth.slice().sort((a, b) => a - b) : [startSpec.m];
        for (const m1 of months) {
          if (stop) break;
          let days;
          if (rule.byDay.length > 0) {
            days = resolveMonthlyByDayDays(y, m1, rule.byDay);
          } else if (rule.byMonthDay.length > 0) {
            days = resolveMonthlyByMonthDayDays(y, m1, rule.byMonthDay);
          } else {
            const dim = daysInMonthUtc(y, m1);
            days = startSpec.d <= dim ? [startSpec.d] : [];
          }
          for (const d of days) {
            if (stop) break;
            considerYmd(y, m1, d);
          }
        }
        if (ymdToEpochDay(y, 1, 1) > hardEndDay) break;
      }
      return results;
    }

    // Unsupported FREQ fallback: emit single DTSTART if in range
    considerYmd(startSpec.y, startSpec.m, startSpec.d);
    return results;
  }

  function normalizeCalendarFeedUrl(raw) {
    const trimmed = String(raw || "").trim();
    if (!trimmed) {
      return { ok: false, url: "", provider: "", hostname: "", error: "Enter a calendar feed URL." };
    }

    const rewritten = trimmed.replace(/^webcals?:\/\//i, "https://");
    let parsed;
    try {
      parsed = new URL(rewritten);
    } catch (_) {
      return { ok: false, url: "", provider: "", hostname: "", error: "Invalid URL format." };
    }

    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return { ok: false, url: "", provider: "", hostname: "", error: "Only http(s) and webcal(s) links are supported." };
    }
    if (!parsed.hostname) {
      return { ok: false, url: "", provider: "", hostname: "", error: "URL is missing a hostname." };
    }

    const host = parsed.hostname.toLowerCase();
    const pathLow = (parsed.pathname || "").toLowerCase();
    let provider = "ics";
    if (host === "calendar.google.com" || host.endsWith(".calendar.google.com") || (host.endsWith(".google.com") && pathLow.includes("/calendar"))) {
      provider = "google";
    } else if (host.endsWith("icloud.com") || host.endsWith("me.com") || host.endsWith("apple.com")) {
      provider = "icloud";
    } else if (
      host.includes("outlook.") ||
      host.endsWith("office365.com") ||
      host.endsWith("office.com") ||
      host.endsWith("live.com")
    ) {
      provider = "outlook";
    } else if (
      host.includes("caldav") ||
      host.includes("nextcloud") ||
      host.includes("fastmail") ||
      pathLow.includes("caldav") ||
      pathLow.includes("remote.php/dav")
    ) {
      provider = "caldav";
    }

    return {
      ok: true,
      url: parsed.toString(),
      provider,
      hostname: parsed.hostname,
      error: "",
    };
  }

  function parseIcsEvents(icsText, meta = {}, windowRange = {}) {
    const raw = String(icsText || "");
    if (!raw.trim()) return [];

    // RFC 5545 §3.1 line unfolding
    const unfolded = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "");
    const lines = unfolded.split("\n");

    const nowMs = Number.isFinite(Number(windowRange?.nowMs)) ? Number(windowRange.nowMs) : Date.now();
    const targetTz = windowRange?.timeZone ? resolveIanaTimeZone(windowRange.timeZone) : "";
    const nowParts = getPartsInTimeZone(nowMs, targetTz);
    const todayEpochDay = ymdToEpochDay(nowParts.y, nowParts.m, nowParts.d);

    const pastDays = Number.isFinite(Number(windowRange?.pastDays)) ? Math.max(0, Number(windowRange.pastDays)) : DEFAULT_PAST_DAYS;
    const futureDays = Number.isFinite(Number(windowRange?.futureDays)) ? Math.max(0, Number(windowRange.futureDays)) : DEFAULT_FUTURE_DAYS;

    const explicitStart = windowRange?.startDate ? ymdStrToEpochDay(windowRange.startDate) : null;
    const explicitEnd = windowRange?.endDate ? ymdStrToEpochDay(windowRange.endDate) : null;
    const winStartDay = explicitStart !== null ? explicitStart : todayEpochDay - pastDays;
    const winEndDay = explicitEnd !== null ? explicitEnd : todayEpochDay + futureDays;

    const stack = [];
    let calNameHeader = "";
    const rawVevents = [];
    let curEv = null;

    for (const rawLine of lines) {
      const line = rawLine.trimEnd();
      if (!line) continue;
      const parsed = parseIcsContentLine(line);
      if (!parsed) continue;
      const { name, params, value } = parsed;

      if (name === "BEGIN") {
        const comp = value.trim().toUpperCase();
        stack.push(comp);
        if (comp === "VEVENT") {
          curEv = {
            uid: "",
            summary: "",
            location: "",
            description: "",
            status: "",
            dtStart: null,
            dtEnd: null,
            durationMs: null,
            rrule: null,
            exdates: [],
            recurrenceId: null,
          };
        }
        continue;
      }

      if (name === "END") {
        const comp = value.trim().toUpperCase();
        if (comp === "VEVENT" && curEv) {
          rawVevents.push(curEv);
          curEv = null;
        }
        if (stack.length > 0) stack.pop();
        continue;
      }

      const currentComp = stack[stack.length - 1] || "";

      if (currentComp === "VCALENDAR" && (name === "X-WR-CALNAME" || name === "NAME") && !calNameHeader) {
        calNameHeader = unescapeIcsText(value);
        continue;
      }

      // Strictly ignore nested VALARM / VTIMEZONE properties
      if (currentComp !== "VEVENT" || !curEv) continue;

      if (name === "UID") curEv.uid = value.trim();
      else if (name === "SUMMARY") curEv.summary = unescapeIcsText(value);
      else if (name === "LOCATION") curEv.location = unescapeIcsText(value);
      else if (name === "DESCRIPTION") curEv.description = unescapeIcsText(value);
      else if (name === "URL") curEv.url = unescapeIcsText(value);
      else if (name === "CONFERENCE" || name === "X-GOOGLE-CONFERENCE" || name === "X-MICROSOFT-SKYPETEAMSMEETINGURL") curEv.conference = unescapeIcsText(value);
      else if (name === "ATTENDEE" || name === "ORGANIZER") (curEv.people ||= []).push(params.CN || value.replace(/^mailto:/i, ""));
      else if (name === "STATUS") curEv.status = value.trim().toUpperCase();
      else if (name === "DTSTART") curEv.dtStart = parseIcsDateTime(value, params);
      else if (name === "DTEND") curEv.dtEnd = parseIcsDateTime(value, params);
      else if (name === "DURATION") curEv.durationMs = parseIcsDurationMs(value);
      else if (name === "RRULE") curEv.rrule = parseRrule(value);
      else if (name === "RECURRENCE-ID") curEv.recurrenceId = parseIcsDateTime(value, params);
      else if (name === "EXDATE") {
        for (const item of value.split(",")) {
          const ex = parseIcsDateTime(item.trim(), params);
          if (ex) curEv.exdates.push(ex);
        }
      }
    }

    // Collect RECURRENCE-ID exclusions by UID so master RRULE skips overridden slots
    const overridesByUid = new Map();
    for (const ev of rawVevents) {
      if (!ev.uid || !ev.recurrenceId) continue;
      if (!overridesByUid.has(ev.uid)) overridesByUid.set(ev.uid, new Set());
      const bucket = overridesByUid.get(ev.uid);
      bucket.add(fmtYmd(ev.recurrenceId.y, ev.recurrenceId.m, ev.recurrenceId.d));
      const ep = dtSpecToEpochMs(ev.recurrenceId, targetTz);
      if (Number.isFinite(ep)) bucket.add(`ms:${ep}`);
    }

    const m = meta && typeof meta === "object" ? meta : {};
    const provider = String(m.provider || "ics").trim().toLowerCase() || "ics";
    const feedId = String(m.id || m.feedId || "").trim();
    const calLabel =
      String(m.name || "").trim() || calNameHeader || PROVIDER_LABELS[provider] || "Subscribed Calendar";
    const feedColor =
      typeof CORE !== "undefined" && CORE && typeof CORE.normalizeTaskColor === "function"
        ? CORE.normalizeTaskColor(m.color || "")
        : String(m.color || "").trim();

    const emitted = [];

    for (const ev of rawVevents) {
      if (!ev.dtStart) continue;
      if (ev.status === "CANCELLED") continue;
      const summary = ev.summary || "(Untitled event)";

      // Compute duration in ms or days
      let spanDays = 1;
      let durationMs = 0;
      let hasExplicitEnd = false;
      if (ev.dtStart.isAllDay) {
        if (ev.dtEnd) {
          const sDay = ymdToEpochDay(ev.dtStart.y, ev.dtStart.m, ev.dtStart.d);
          const eDay = ymdToEpochDay(ev.dtEnd.y, ev.dtEnd.m, ev.dtEnd.d);
          spanDays = Math.max(1, Math.min(MAX_MULTIDAY_SPAN, eDay - sDay));
        } else if (ev.durationMs && ev.durationMs > 0) {
          spanDays = Math.max(1, Math.min(MAX_MULTIDAY_SPAN, Math.ceil(ev.durationMs / 86400000)));
        }
      } else {
        const sMs = dtSpecToEpochMs(ev.dtStart, targetTz);
        if (ev.dtEnd) {
          const eMs = dtSpecToEpochMs(ev.dtEnd, targetTz);
          if (Number.isFinite(eMs) && eMs > sMs) {
            durationMs = eMs - sMs;
            hasExplicitEnd = true;
          }
        } else if (ev.durationMs && ev.durationMs > 0) {
          durationMs = ev.durationMs;
          hasExplicitEnd = true;
        }
      }

      // Build exclusion set for master events
      const excluded = new Set();
      for (const ex of ev.exdates) {
        excluded.add(fmtYmd(ex.y, ex.m, ex.d));
        const ep = dtSpecToEpochMs(ex, targetTz);
        if (Number.isFinite(ep)) excluded.add(`ms:${ep}`);
      }
      if (!ev.recurrenceId && ev.uid && overridesByUid.has(ev.uid)) {
        for (const k of overridesByUid.get(ev.uid)) excluded.add(k);
      }

      const occurrenceSpecs = ev.rrule
        ? expandRruleStarts(ev.dtStart, ev.rrule, winStartDay, winEndDay, targetTz)
        : [ev.dtStart];

      for (const occ of occurrenceSpecs) {
        const occYmd = fmtYmd(occ.y, occ.m, occ.d);
        const occMs = dtSpecToEpochMs(occ, targetTz);
        if (excluded.has(occYmd) || excluded.has(`ms:${occMs}`)) continue;

        if (occ.isAllDay) {
          for (let dOff = 0; dOff < spanDays; dOff++) {
            const cur = addDaysToYmd(occ.y, occ.m, occ.d, dOff);
            const curDay = ymdToEpochDay(cur.y, cur.m, cur.d);
            if (curDay < winStartDay || curDay > winEndDay) continue;
            emitted.push({
              date: fmtYmd(cur.y, cur.m, cur.d),
              time: "All day",
              startTime: "",
              endTime: "",
              title: summary,
              cleanTitle: summary,
              calendar: calLabel,
              meta: calLabel,
              note: ev.location || "",
              location: ev.location || "",
              description: ev.description || "",
              url: ev.url || "", conference: ev.conference || "", people: ev.people || [],
              color: feedColor,
              feedId,
              provider,
              readOnly: true,
              uid: ev.uid || "",
            });
          }
        } else {
          const sp = getPartsInTimeZone(occMs, targetTz);
          const occDay = ymdToEpochDay(sp.y, sp.m, sp.d);
          if (occDay < winStartDay || occDay > winEndDay) continue;
          const startTime = fmtHm(sp.h, sp.min);
          let endTime = "";
          if (hasExplicitEnd && durationMs > 0) {
            const ep = getPartsInTimeZone(occMs + durationMs, targetTz);
            const endYmd = fmtYmd(ep.y, ep.m, ep.d);
            const startYmd = fmtYmd(sp.y, sp.m, sp.d);
            endTime = endYmd === startYmd ? fmtHm(ep.h, ep.min) : ep.h === 0 && ep.min === 0 ? "23:59" : fmtHm(ep.h, ep.min);
          }
          emitted.push({
            date: fmtYmd(sp.y, sp.m, sp.d),
            time: endTime ? `${startTime} - ${endTime}` : startTime,
            startTime,
            endTime,
            title: summary,
            cleanTitle: summary,
            calendar: calLabel,
            meta: calLabel,
            note: ev.location || "",
            location: ev.location || "",
            description: ev.description || "",
            url: ev.url || "", conference: ev.conference || "", people: ev.people || [],
            color: feedColor,
            feedId,
            provider,
            readOnly: true,
            uid: ev.uid || "",
          });
        }
      }
    }

    emitted.sort((a, b) => {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      const aAll = !a.startTime;
      const bAll = !b.startTime;
      if (aAll !== bAll) return aAll ? -1 : 1;
      if (a.startTime !== b.startTime) return a.startTime < b.startTime ? -1 : 1;
      return String(a.cleanTitle || "").localeCompare(String(b.cleanTitle || ""));
    });

    return emitted;
  }

  function mergeCalendarFeedEvents(eventsByDate, cache, feeds) {
    const out = {};
    const seenTitleKey = new Set();
    const seenUidKey = new Set();

    const normTitle = (s) =>
      String(s || "")
        .trim()
        .toLowerCase()
        .replace(/\s+/g, " ");

    // Pure clone of existing local/CalDAV eventsByDate
    if (eventsByDate && typeof eventsByDate === "object") {
      for (const [d, list] of Object.entries(eventsByDate)) {
        if (!Array.isArray(list)) continue;
        out[d] = list.map((ev) => (ev && typeof ev === "object" ? Object.assign({}, ev) : ev));
        for (const ev of out[d]) {
          if (!ev || typeof ev !== "object") continue;
          const tk = `${ev.date || d}|${ev.startTime || "allday"}|${normTitle(ev.cleanTitle || ev.title)}`;
          seenTitleKey.add(tk);
          if (ev.feedId && ev.uid) {
            seenUidKey.add(`${ev.feedId}|${ev.uid}|${ev.date || d}|${ev.startTime || "allday"}`);
          }
        }
      }
    }

    if (!cache || typeof cache !== "object") return out;

    const activeFeeds = Array.isArray(feeds)
      ? feeds.filter((f) => f && f.id && f.enabled !== false)
      : Object.keys(cache).map((id) => ({ id, enabled: true }));

    const touchedDates = new Set();

    for (const feed of activeFeeds) {
      const entry = cache[feed.id];
      const list = Array.isArray(entry?.events) ? entry.events : [];
      if (list.length === 0) continue;

      const feedColor =
        feed.color && typeof CORE !== "undefined" && CORE && typeof CORE.normalizeTaskColor === "function"
          ? CORE.normalizeTaskColor(feed.color)
          : String(feed.color || "").trim();

      for (const rawEv of list) {
        if (!rawEv || typeof rawEv !== "object" || !rawEv.date) continue;
        const d = String(rawEv.date).trim();
        const st = String(rawEv.startTime || "").trim();
        const title = String(rawEv.cleanTitle || rawEv.title || "").trim();
        const uid = String(rawEv.uid || "").trim();
        const fId = String(feed.id || rawEv.feedId || "").trim();

        const uidKey = uid ? `${fId}|${uid}|${d}|${st || "allday"}` : "";
        const titleKey = `${d}|${st || "allday"}|${normTitle(title)}`;
        if ((uidKey && seenUidKey.has(uidKey)) || seenTitleKey.has(titleKey)) continue;

        if (uidKey) seenUidKey.add(uidKey);
        seenTitleKey.add(titleKey);

        const mergedEv = Object.assign({}, rawEv, {
          date: d,
          feedId: fId,
          provider: String(feed.provider || rawEv.provider || "ics"),
          calendar: String(feed.name || rawEv.calendar || PROVIDER_LABELS[feed.provider] || "Subscribed Calendar"),
          meta: String(feed.name || rawEv.meta || rawEv.calendar || ""),
          color: feedColor || String(rawEv.color || ""),
          readOnly: true,
        });

        if (!out[d]) out[d] = [];
        out[d].push(mergedEv);
        touchedDates.add(d);
      }
    }

    for (const d of touchedDates) {
      out[d].sort((a, b) => {
        const aAll = !a?.startTime;
        const bAll = !b?.startTime;
        if (aAll !== bAll) return aAll ? -1 : 1;
        if ((a?.startTime || "") !== (b?.startTime || "")) {
          return (a?.startTime || "") < (b?.startTime || "") ? -1 : 1;
        }
        return String(a?.cleanTitle || a?.title || "").localeCompare(String(b?.cleanTitle || b?.title || ""));
      });
    }

    return out;
  }

  Object.assign(CORE, {
    normalizeCalendarFeedUrl,
    parseIcsEvents,
    mergeCalendarFeedEvents,
  });
})();
