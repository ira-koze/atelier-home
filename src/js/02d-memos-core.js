/* ==========================================================================
   MEMOS WAVE 11 PURE CORE — 100% Obsidian-Native Memos App
   Canonical Monthly Markdown Storage (0-planning/Memos/YYYY-MM.md),
   Immutable Upsert/Delete/Checklist Toggle, Filtering, 12-Week Activity
   Heatmap, Tag Explorer Summary & Non-Destructive Legacy Snapshot Migration
   ========================================================================== */

(function extendCoreWithNativeMemos() {
  const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
  const MEMO_H2_RE =
    /^##\s+(\d{4}-\d{2}-\d{2})(?:[T\s]+(\d{1,2}:\d{2})(?::\d{2})?)?\s*(?:<!--\s*memo:([^\s>]+)([^>]*)-->)?\s*$/i;
  const MEMO_LEGACY_H3_RE =
    /^###\s+(\d{4}-\d{2}-\d{2})(?:[T\s]+(\d{1,2}:\d{2})(?::\d{2})?)?(?:\s*·\s*(.+?))?(?:\s*%%memo:([^%]+)%%)?\s*$/;
  const MEMO_CHECKBOX_RE = /^(\s*[-*]\s*)\[([ xX])\](\s+.*)$/;
  const CODE_FENCE_RE = /^\s*(```|~~~)/;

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

  function formatUtcIso(dt) {
    if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return "";
    return dt.toISOString().slice(0, 10);
  }

  function addUtcDays(baseIso, deltaDays) {
    const dt = parseUtcIso(baseIso);
    if (!dt) return "";
    dt.setUTCDate(dt.getUTCDate() + Math.round(Number(deltaDays) || 0));
    return formatUtcIso(dt);
  }

  function pad2(n) {
    return String(Math.max(0, Math.floor(Number(n) || 0))).padStart(2, "0");
  }

  function normalizeTime(rawTime = "") {
    const m = String(rawTime || "").trim().match(/^(\d{1,2}):(\d{2})/);
    if (!m) return "00:00";
    const h = Math.min(23, Math.max(0, Number(m[1])));
    const min = Math.min(59, Math.max(0, Number(m[2])));
    return `${pad2(h)}:${pad2(min)}`;
  }

  function nowLocalTimestamp() {
    const d = new Date();
    const date = `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
    const time = `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
    return { date, time, timestamp: `${date} ${time}` };
  }

  function normalizeMemoTimestamp(memo = {}) {
    const rawTs = String(memo.timestamp || memo.ts || "").trim();
    const tsM = rawTs.match(/^(\d{4}-\d{2}-\d{2})(?:[T\s]+(\d{1,2}:\d{2}))?/);
    if (tsM && isValidIsoDate(tsM[1])) {
      const date = tsM[1];
      const time = normalizeTime(tsM[2] || memo.time || "00:00");
      return { date, time, timestamp: `${date} ${time}` };
    }
    if (isValidIsoDate(memo.date)) {
      const date = String(memo.date).trim();
      const time = normalizeTime(memo.time || "00:00");
      return { date, time, timestamp: `${date} ${time}` };
    }
    return nowLocalTimestamp();
  }

  function simpleHash(str) {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(36).padStart(7, "0").slice(0, 8);
  }

  function stripCodeAndUrls(text = "") {
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    const kept = [];
    let inFence = false;
    let fenceMark = "";
    for (const ln of lines) {
      const fm = ln.match(CODE_FENCE_RE);
      if (fm) {
        if (!inFence) {
          inFence = true;
          fenceMark = fm[1];
        } else if (ln.trim().startsWith(fenceMark)) {
          inFence = false;
          fenceMark = "";
        }
        continue;
      }
      if (!inFence) kept.push(ln);
    }
    return kept
      .join("\n")
      .replace(/`[^`\n]+`/g, " ")
      .replace(/https?:\/\/\S+/gi, " ")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/%%[\s\S]*?%%/g, " ");
  }

  function extractMemoTagsFromBody(body = "") {
    const clean = stripCodeAndUrls(body);
    const matches = clean.match(/(?:^|[\s([{"'])#([^\s#.,;:!?()[\]{}"'`]+)/g) || [];
    const raw = [];
    for (const m of matches) {
      const idx = m.indexOf("#");
      const token = idx >= 0 ? m.slice(idx + 1) : "";
      if (!token || /^[0-9/]+$/.test(token)) continue;
      raw.push(token);
    }
    if (typeof CORE.normalizeObsidianTags === "function") {
      return CORE.normalizeObsidianTags(raw, { lowercase: true });
    }
    const seen = new Set();
    const out = [];
    for (const t of raw) {
      const low = String(t || "").trim().toLowerCase();
      if (low && !seen.has(low)) {
        seen.add(low);
        out.push(low);
      }
    }
    return out;
  }

  function extractMemoAttachmentsFromBody(body = "") {
    const lines = String(body || "").replace(/\r\n/g, "\n").split("\n");
    const kept = [];
    let inFence = false;
    let fenceMark = "";
    for (const ln of lines) {
      const fm = ln.match(CODE_FENCE_RE);
      if (fm) {
        if (!inFence) {
          inFence = true;
          fenceMark = fm[1];
        } else if (ln.trim().startsWith(fenceMark)) {
          inFence = false;
          fenceMark = "";
        }
        continue;
      }
      if (!inFence) kept.push(ln);
    }
    const stripped = kept.join("\n").replace(/`[^`\n]+`/g, " ");
    const out = [];
    const seen = new Set();
    const re = /!\[\[([^\]]+)\]\]/g;
    let m;
    while ((m = re.exec(stripped)) !== null) {
      const rawTarget = String(m[1] || "").split("|")[0].split("#")[0].replace(/\\/g, "/").trim();
      if (!rawTarget) continue;
      const key = rawTarget.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(rawTarget);
    }
    return out;
  }

  function countMemoChecklist(body = "") {
    const lines = String(body || "").replace(/\r\n/g, "\n").split("\n");
    let total = 0;
    let done = 0;
    let inFence = false;
    let fenceMark = "";
    for (const ln of lines) {
      const fm = ln.match(CODE_FENCE_RE);
      if (fm) {
        if (!inFence) {
          inFence = true;
          fenceMark = fm[1];
        } else if (ln.trim().startsWith(fenceMark)) {
          inFence = false;
          fenceMark = "";
        }
        continue;
      }
      if (inFence) continue;
      const cm = ln.match(MEMO_CHECKBOX_RE);
      if (cm) {
        total += 1;
        if (cm[2].toLowerCase() === "x") done += 1;
      }
    }
    return { checklistTotal: total, checklistDone: done };
  }

  function parseMetaFlags(rawMeta = "") {
    const s = String(rawMeta || "");
    const pinM = s.match(/\bpinned\s*:\s*(true|false)\b/i);
    const archM = s.match(/\barchived\s*:\s*(true|false)\b/i);
    return {
      pinned: pinM ? pinM[1].toLowerCase() === "true" : false,
      archived: archM ? archM[1].toLowerCase() === "true" : false,
    };
  }

  function scanNativeMemoBlocks(mdText = "") {
    const src = String(mdText || "").replace(/\r\n/g, "\n");
    const lines = src.split("\n");
    let lineIdx = 0;
    let preambleEndLine = 0;

    // 1. Optional YAML frontmatter
    if (lines.length > 0 && lines[0].trim() === "---") {
      for (let i = 1; i < lines.length; i++) {
        if (lines[i].trim() === "---") {
          lineIdx = i + 1;
          preambleEndLine = lineIdx;
          break;
        }
      }
    }

    // 2. Scan memo blocks (tracking code fences so ## inside code blocks never split a memo)
    const blocks = [];
    let cur = null;
    let inFence = false;
    let fenceMark = "";

    const flush = (endExclusive) => {
      if (!cur) return;
      let bodyEnd = endExclusive;
      while (bodyEnd > cur.startLine + 1 && lines[bodyEnd - 1].trim() === "") {
        bodyEnd -= 1;
      }
      const bodyLines = lines.slice(cur.startLine + 1, bodyEnd);
      const body = bodyLines.join("\n").trim();
      const id = cur.id || `m_${simpleHash(`${cur.timestamp}|${body.slice(0, 80)}|${blocks.length}`)}`;
      blocks.push({
        id,
        timestamp: cur.timestamp,
        date: cur.date,
        time: cur.time,
        pinned: cur.pinned,
        archived: cur.archived,
        body,
        startLine: cur.startLine,
        endLine: Math.max(cur.startLine, bodyEnd - 1),
        nextBlockStart: endExclusive,
      });
      cur = null;
    };

    for (let i = lineIdx; i < lines.length; i++) {
      const ln = lines[i];
      if (cur) {
        const fm = ln.match(CODE_FENCE_RE);
        if (fm) {
          if (!inFence) {
            inFence = true;
            fenceMark = fm[1];
          } else if (ln.trim().startsWith(fenceMark)) {
            inFence = false;
            fenceMark = "";
          }
          continue;
        }
        if (inFence) continue;
      }

      const h2 = ln.match(MEMO_H2_RE);
      if (h2 && isValidIsoDate(h2[1])) {
        if (blocks.length === 0 && !cur) preambleEndLine = i;
        flush(i);
        inFence = false;
        fenceMark = "";
        const date = h2[1];
        const time = normalizeTime(h2[2] || "00:00");
        const flags = parseMetaFlags(h2[4] || "");
        cur = {
          id: h2[3] ? h2[3].trim() : "",
          date,
          time,
          timestamp: `${date} ${time}`,
          pinned: flags.pinned,
          archived: flags.archived,
          startLine: i,
        };
        continue;
      }

      const h3 = ln.match(MEMO_LEGACY_H3_RE);
      if (h3 && isValidIsoDate(h3[1])) {
        if (blocks.length === 0 && !cur) preambleEndLine = i;
        flush(i);
        inFence = false;
        fenceMark = "";
        const date = h3[1];
        const time = normalizeTime(h3[2] || "00:00");
        cur = {
          id: h3[4] ? h3[4].trim() : "",
          date,
          time,
          timestamp: `${date} ${time}`,
          pinned: false,
          archived: false,
          startLine: i,
        };
        continue;
      }
    }

    flush(lines.length);
    if (blocks.length === 0) {
      preambleEndLine = lines.length;
    }

    return { lines, blocks, preambleEndLine };
  }

  function buildMonthFilePreamble(monthKey = "") {
    const cleanMonth = /^\d{4}-\d{2}$/.test(String(monthKey || "").trim())
      ? String(monthKey).trim()
      : nowLocalTimestamp().date.slice(0, 7);
    return [
      "---",
      "cssclasses:",
      "  - atelier-note",
      "type: memos",
      `month: "${cleanMonth}"`,
      "---",
      "",
      `# Memos · ${cleanMonth}`,
    ].join("\n");
  }

  function normalizeFingerprintBody(body = "") {
    return String(body || "")
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/%%[\s\S]*?%%/g, " ")
      .replace(/\s+/g, " ")
      .trim()
      .toLowerCase()
      .slice(0, 100);
  }

  Object.assign(CORE, {
    extractMemoTagsFromBody,
    generateNativeMemoId() {
      const tsPart = Date.now().toString(36);
      const randPart = Math.random().toString(36).slice(2, 6).padEnd(4, "0");
      return `m_${tsPart}${randPart}`;
    },

    parseNativeMemosMarkdown(mdText = "", filePath = "") {
      const { blocks } = scanNativeMemoBlocks(mdText);
      const pathStr = String(filePath || "");
      const out = [];
      for (const blk of blocks) {
        if (!blk.body) continue;
        const tags = extractMemoTagsFromBody(blk.body);
        const attachments = extractMemoAttachmentsFromBody(blk.body);
        const { checklistTotal, checklistDone } = countMemoChecklist(blk.body);
        out.push({
          id: blk.id,
          timestamp: blk.timestamp,
          date: blk.date,
          time: blk.time,
          body: blk.body,
          tags,
          pinned: Boolean(blk.pinned),
          archived: Boolean(blk.archived),
          attachments,
          checklistTotal,
          checklistDone,
          filePath: pathStr,
        });
      }
      return out;
    },

    formatNativeMemoBlock(memo = {}) {
      const obj = memo && typeof memo === "object" ? memo : {};
      const id = String(obj.id || "").trim() || CORE.generateNativeMemoId();
      const { timestamp } = normalizeMemoTimestamp(obj);
      const pinned = Boolean(obj.pinned);
      const archived = Boolean(obj.archived);
      const cleanBody = String(obj.body ?? obj.text ?? "")
        .replace(/\r\n/g, "\n")
        .trim();
      const header = `## ${timestamp} <!-- memo:${id} pinned:${pinned ? "true" : "false"} archived:${archived ? "true" : "false"} -->`;
      return cleanBody ? `${header}\n${cleanBody}` : header;
    },

    upsertNativeMemoInMarkdown(mdText = "", memo = {}) {
      const obj = memo && typeof memo === "object" ? memo : {};
      const id = String(obj.id || "").trim() || CORE.generateNativeMemoId();
      const tsInfo = normalizeMemoTimestamp(obj);
      const cleanBody = String(obj.body ?? obj.text ?? "")
        .replace(/\r\n/g, "\n")
        .trim();
      if (!cleanBody) return String(mdText || "");

      const normalizedMemo = {
        id,
        timestamp: tsInfo.timestamp,
        date: tsInfo.date,
        time: tsInfo.time,
        body: cleanBody,
        pinned: Boolean(obj.pinned),
        archived: Boolean(obj.archived),
      };
      const formatted = CORE.formatNativeMemoBlock(normalizedMemo);
      const rawSrc = String(mdText || "").replace(/\r\n/g, "\n");

      if (!rawSrc.trim()) {
        const preamble = buildMonthFilePreamble(tsInfo.date.slice(0, 7));
        return `${preamble}\n\n${formatted}\n`;
      }

      const { lines, blocks, preambleEndLine } = scanNativeMemoBlocks(rawSrc);
      const formattedLines = formatted.split("\n");

      // In-place update when memo.id already exists
      const existing = blocks.find((b) => b.id === id);
      if (existing) {
        const nextLines = [
          ...lines.slice(0, existing.startLine),
          ...formattedLines,
          ...lines.slice(existing.endLine + 1),
        ];
        return `${nextLines.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "")}\n`;
      }

      // Insert newest-first (before the first existing block whose timestamp <= new memo timestamp)
      if (blocks.length === 0) {
        const prefix = rawSrc.replace(/\n*$/, "");
        return `${prefix}\n\n${formatted}\n`;
      }

      let insertBlockIdx = blocks.findIndex((b) => String(b.timestamp || "") <= tsInfo.timestamp);
      if (insertBlockIdx === -1) {
        // Older than all existing blocks -> append at end
        const prefix = rawSrc.replace(/\n*$/, "");
        return `${prefix}\n\n${formatted}\n`;
      }

      const targetLine = blocks[insertBlockIdx].startLine;
      const before = lines.slice(0, targetLine).join("\n").replace(/\n*$/, "");
      const after = lines.slice(targetLine).join("\n").replace(/^\n+/, "");
      const parts = [];
      if (before) parts.push(before);
      parts.push(formatted);
      if (after) parts.push(after);
      return `${parts.join("\n\n").replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "")}\n`;
    },

    deleteNativeMemoInMarkdown(mdText = "", memoId = "") {
      const rawSrc = String(mdText || "").replace(/\r\n/g, "\n");
      const targetId = typeof memoId === "object" && memoId ? String(memoId.id || "").trim() : String(memoId || "").trim();
      if (!targetId || !rawSrc.trim()) {
        return { markdown: rawSrc, removed: false };
      }
      const { lines, blocks } = scanNativeMemoBlocks(rawSrc);
      const target = blocks.find((b) => b.id === targetId);
      if (!target) {
        return { markdown: rawSrc, removed: false };
      }

      let delStart = target.startLine;
      let delEnd = target.endLine;
      if (delEnd + 1 < lines.length && lines[delEnd + 1].trim() === "") {
        delEnd += 1;
      } else if (delStart > 0 && lines[delStart - 1].trim() === "") {
        delStart -= 1;
      }
      const nextLines = [...lines.slice(0, delStart), ...lines.slice(delEnd + 1)];
      const cleaned = nextLines.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "");
      return {
        markdown: cleaned ? `${cleaned}\n` : "",
        removed: true,
      };
    },

    toggleMemoChecklistLine(mdText = "", memoId = "", checkboxIndex = 0) {
      const rawSrc = String(mdText || "").replace(/\r\n/g, "\n");
      const targetId = typeof memoId === "object" && memoId ? String(memoId.id || "").trim() : String(memoId || "").trim();
      const targetIdx = Number(checkboxIndex);
      if (!targetId || !Number.isInteger(targetIdx) || targetIdx < 0 || !rawSrc.trim()) {
        return rawSrc;
      }

      const { lines, blocks } = scanNativeMemoBlocks(rawSrc);
      const target = blocks.find((b) => b.id === targetId);
      if (!target) return rawSrc;

      let cbCount = 0;
      let inFence = false;
      let fenceMark = "";
      let changed = false;

      for (let i = target.startLine + 1; i <= target.endLine; i++) {
        const ln = lines[i];
        const fm = ln.match(CODE_FENCE_RE);
        if (fm) {
          if (!inFence) {
            inFence = true;
            fenceMark = fm[1];
          } else if (ln.trim().startsWith(fenceMark)) {
            inFence = false;
            fenceMark = "";
          }
          continue;
        }
        if (inFence) continue;
        const cm = ln.match(MEMO_CHECKBOX_RE);
        if (!cm) continue;
        if (cbCount === targetIdx) {
          const nextState = cm[2].toLowerCase() === "x" ? " " : "x";
          lines[i] = `${cm[1]}[${nextState}]${cm[3]}`;
          changed = true;
          break;
        }
        cbCount += 1;
      }

      return changed ? lines.join("\n") : rawSrc;
    },

    filterNativeMemos(memos = [], opts = {}) {
      const list = Array.isArray(memos) ? memos : [];
      const cfg = opts && typeof opts === "object" ? opts : {};
      const rawView = String(cfg.view || "all").trim().toLowerCase();
      const view = rawView === "checklists" ? "tasks" : rawView || "all";
      const exactDate = String(cfg.date || "").trim();
      const cleanTag = String(cfg.tag || "")
        .trim()
        .replace(/^#+/, "")
        .toLowerCase();
      const queryTokens = String(cfg.query || "")
        .trim()
        .toLowerCase()
        .split(/\s+/)
        .filter(Boolean);

      const filtered = list.filter((m) => {
        if (!m || typeof m !== "object") return false;
        const isArchived = Boolean(m.archived);
        if (view === "archived") {
          if (!isArchived) return false;
        } else if (isArchived) {
          return false;
        }

        if (view === "pinned" && !m.pinned) return false;
        if (view === "media" && (!Array.isArray(m.attachments) || m.attachments.length === 0)) return false;
        if (view === "tasks" && !(Number(m.checklistTotal) > 0)) return false;
        if (view === "actionable") {
          const hasOpenChecklist = Number(m.checklistTotal) > 0 && Number(m.checklistDone || 0) < Number(m.checklistTotal);
          const smart = hasOpenChecklist ? { isActionable: true } : CORE.analyzeSmartJot(m.body || "");
          if (!hasOpenChecklist && !smart.isActionable) return false;
        }
        if (view === "expiring") {
          const expSet = cfg.expiringIds instanceof Set ? cfg.expiringIds : new Set(Array.isArray(cfg.expiringIds) ? cfg.expiringIds : []);
          if (!expSet.has(m.id)) return false;
        }

        if (exactDate && String(m.date || "").trim() !== exactDate) return false;

        if (cleanTag) {
          const mTags = Array.isArray(m.tags) ? m.tags : [];
          const hasTag = mTags.some((t) => {
            const tl = String(t || "").trim().replace(/^#+/, "").toLowerCase();
            return tl === cleanTag || tl.startsWith(`${cleanTag}/`);
          });
          if (!hasTag) return false;
        }

        if (queryTokens.length > 0) {
          const mTags = Array.isArray(m.tags) ? m.tags : [];
          const hay = `${m.body || ""} ${mTags.map((t) => `#${t} ${t}`).join(" ")} ${m.date || ""} ${m.timestamp || ""}`.toLowerCase();
          if (!queryTokens.every((tok) => hay.includes(tok))) return false;
        }

        return true;
      });

      const sortMode = String(cfg.sort || "newest").trim().toLowerCase();
      filtered.sort((a, b) => {
        const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
        if (pinDiff !== 0) return pinDiff;
        if (sortMode === "smart") {
          const score = (item) => {
            let s = 0;
            if (Number(item.checklistTotal) > 0 && Number(item.checklistDone || 0) < Number(item.checklistTotal)) s += 40;
            const smart = CORE.analyzeSmartJot(item.body || "");
            if (smart.isActionable) s += 25;
            if (Array.isArray(item.attachments) && item.attachments.length > 0) s += 10;
            if (smart.isLongOrReference) s += 8;
            return s;
          };
          const sDiff = score(b) - score(a);
          if (sDiff !== 0) return sDiff;
        }
        if (sortMode === "oldest") {
          const tsDiff = String(a.timestamp || "").localeCompare(String(b.timestamp || ""));
          if (tsDiff !== 0) return tsDiff;
          return String(a.id || "").localeCompare(String(b.id || ""));
        }
        const tsDiff = String(b.timestamp || "").localeCompare(String(a.timestamp || ""));
        if (tsDiff !== 0) return tsDiff;
        return String(b.id || "").localeCompare(String(a.id || ""));
      });

      return filtered;
    },

    buildMemoActivityHeatmap(memos = [], endDateIso = "", weeks = 12) {
      const safeWeeks = Math.max(1, Math.min(52, Math.floor(Number(weeks) || 12)));
      const endDate = isValidIsoDate(endDateIso) ? String(endDateIso).trim() : nowLocalTimestamp().date;
      const list = Array.isArray(memos) ? memos : [];

      const countByDate = new Map();
      let totalMemos = 0;

      for (const m of list) {
        if (!m || typeof m !== "object" || m.archived) continue;
        totalMemos += 1;
        const d = isValidIsoDate(m.date)
          ? String(m.date).trim()
          : isValidIsoDate(String(m.timestamp || "").slice(0, 10))
          ? String(m.timestamp).slice(0, 10)
          : "";
        if (!d) continue;
        countByDate.set(d, (countByDate.get(d) || 0) + 1);
      }

      const activeDays = countByDate.size;
      const totalDays = safeWeeks * 7;
      const startDate = addUtcDays(endDate, -(totalDays - 1));
      const days = [];

      const countToLevel = (cnt) => {
        if (cnt <= 0) return 0;
        if (cnt === 1) return 1;
        if (cnt === 2) return 2;
        if (cnt <= 4) return 3;
        return 4;
      };

      for (let i = 0; i < totalDays; i++) {
        const date = addUtcDays(startDate, i);
        const count = countByDate.get(date) || 0;
        days.push({
          date,
          count,
          level: countToLevel(count),
        });
      }

      // Compute current writing streak ending on endDate (with 1-day grace if endDate has no memo yet)
      let streakDays = 0;
      let cursor = endDate;
      if ((countByDate.get(cursor) || 0) === 0) {
        const prevDay = addUtcDays(endDate, -1);
        if ((countByDate.get(prevDay) || 0) > 0) {
          cursor = prevDay;
        } else {
          cursor = "";
        }
      }
      while (cursor && (countByDate.get(cursor) || 0) > 0) {
        streakDays += 1;
        cursor = addUtcDays(cursor, -1);
      }

      return {
        weeks: safeWeeks,
        days,
        totalMemos,
        activeDays,
        streakDays,
      };
    },

    extractMemoTagsSummary(memos = []) {
      const list = Array.isArray(memos) ? memos : [];
      const counts = new Map();
      for (const m of list) {
        if (!m || typeof m !== "object" || m.archived) continue;
        const mTags = Array.isArray(m.tags) ? m.tags : extractMemoTagsFromBody(m.body || "");
        const seenInMemo = new Set();
        for (const rawTag of mTags) {
          const clean = String(rawTag || "").trim().replace(/^#+/, "").toLowerCase();
          if (!clean || seenInMemo.has(clean)) continue;
          seenInMemo.add(clean);
          counts.set(clean, (counts.get(clean) || 0) + 1);
        }
      }
      return Array.from(counts.entries())
        .map(([tag, count]) => ({ tag, count }))
        .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
    },

    planLegacyMemosMigration(snapshotMd = "", existingMemos = []) {
      const src = String(snapshotMd || "").replace(/\r\n/g, "\n");
      const existing = Array.isArray(existingMemos) ? existingMemos : [];

      const existingIds = new Set();
      const existingFingerprints = new Set();
      for (const ex of existing) {
        if (!ex || typeof ex !== "object") continue;
        const exId = String(ex.id || "").trim();
        if (exId) existingIds.add(exId.toLowerCase());
        const exDate = String(ex.date || String(ex.timestamp || "").slice(0, 10)).trim();
        const fp = `${exDate}|${normalizeFingerprintBody(ex.body || ex.text || "")}`;
        if (fp !== "|") existingFingerprints.add(fp);
      }

      // Collect candidates from both legacy Memos-Stream/Snapshot parser AND H2 blocks
      const candidates = [];
      const legacyParsed = typeof CORE.parseMemosMarkdown === "function" ? CORE.parseMemosMarkdown(src) : [];
      for (const lm of legacyParsed) {
        if (!lm || !String(lm.text || "").trim()) continue;
        const tsInfo = normalizeMemoTimestamp({ ts: lm.ts });
        const rawId = String(lm.id || "").trim();
        const isGenericId = !rawId || /^memo-\d+$/i.test(rawId);
        const body = String(lm.text || "").trim();
        const stableId = isGenericId
          ? `m_leg_${simpleHash(`${tsInfo.timestamp}|${body.slice(0, 100)}`)}`
          : `m_leg_${rawId.replace(/[^a-zA-Z0-9_-]+/g, "_")}`;
        candidates.push({
          rawId,
          id: stableId,
          timestamp: tsInfo.timestamp,
          date: tsInfo.date,
          time: tsInfo.time,
          body,
        });
      }

      // Also tolerate H2 legacy snapshots if parseMemosMarkdown found nothing or missed H2 entries
      const h2Parsed = CORE.parseNativeMemosMarkdown(src, "");
      for (const hm of h2Parsed) {
        if (!hm || !String(hm.body || "").trim()) continue;
        candidates.push({
          rawId: hm.id,
          id: hm.id,
          timestamp: hm.timestamp,
          date: hm.date,
          time: hm.time,
          body: hm.body,
          pinned: Boolean(hm.pinned),
          archived: Boolean(hm.archived),
        });
      }

      const seenBatch = new Set();
      let totalLegacy = 0;
      let skippedExisting = 0;
      const byMonth = {};
      const memos = [];

      for (const cand of candidates) {
        const body = String(cand.body || "").trim();
        if (!body) continue;
        const fp = `${cand.date}|${normalizeFingerprintBody(body)}`;
        if (seenBatch.has(fp)) continue;
        seenBatch.add(fp);
        totalLegacy += 1;

        const idLow = String(cand.id || "").toLowerCase();
        const rawIdLow = String(cand.rawId || "").toLowerCase();
        const isDup =
          existingFingerprints.has(fp) ||
          (idLow && existingIds.has(idLow)) ||
          (rawIdLow && !/^memo-\d+$/i.test(rawIdLow) && existingIds.has(rawIdLow));

        if (isDup) {
          skippedExisting += 1;
          continue;
        }

        const tags = extractMemoTagsFromBody(body);
        const attachments = extractMemoAttachmentsFromBody(body);
        const { checklistTotal, checklistDone } = countMemoChecklist(body);
        const monthKey = isValidIsoDate(cand.date) ? cand.date.slice(0, 7) : nowLocalTimestamp().date.slice(0, 7);

        const nativeObj = {
          id: cand.id,
          timestamp: cand.timestamp,
          date: cand.date,
          time: cand.time,
          body,
          tags,
          pinned: Boolean(cand.pinned),
          archived: Boolean(cand.archived),
          attachments,
          checklistTotal,
          checklistDone,
          monthKey,
        };
        if (!byMonth[monthKey]) byMonth[monthKey] = [];
        byMonth[monthKey].push(nativeObj);
        memos.push(nativeObj);
      }

      const months = Object.keys(byMonth).sort((a, b) => b.localeCompare(a));
      for (const mk of months) {
        byMonth[mk].sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")));
      }
      memos.sort((a, b) => String(b.timestamp || "").localeCompare(String(a.timestamp || "")));

      return {
        totalLegacy,
        skippedExisting,
        newCount: memos.length,
        byMonth,
        months,
        memos,
      };
    },

    analyzeSmartJot(rawBody = "", existingTags = [], existingMemos = [], opts = {}) {
      const body = String(rawBody || "").replace(/\r\n/g, "\n").trim();
      const presentTags = new Set(extractMemoTagsFromBody(body));
      const clean = stripCodeAndUrls(body).toLowerCase();

      const SMART_TAG_RULES = [
        ["idea", /\b(idea|brainstorm|concept|what if|hypothesis|experiment|pitch)\b/i],
        ["todo", /\b(todo|need to|must|remember to|don'?t forget|buy|pick up|fix|ship|finish)\b/i],
        ["meeting", /\b(meeting|1:1|sync|standup|agenda|notes with|call with)\b/i],
        ["reading", /\b(book|chapter|reading|article|essay|paper|author|quote)\b/i],
        ["content", /\b(video|youtube|script|storyboard|thumbnail|shoot|edit|reel|short)\b/i],
        ["dev", /\b(bug|error|api|script|deploy|docker|server|homelab|css|js|python|build)\b/i],
        ["health", /\b(workout|gym|run|walk|sleep|meditate|water|meal|fasting)\b/i],
        ["finance", /\b(budget|invoice|tax|price|cost|spend|expense|subscription|pay)\b/i],
      ];

      const suggestedMap = new Map(); // tag -> score
      const addSuggestion = (tag, score) => {
        const cleanTag = String(tag || "").trim().replace(/^#+/, "").toLowerCase();
        if (!cleanTag || presentTags.has(cleanTag)) return;
        const prev = suggestedMap.get(cleanTag) || 0;
        if (score > prev) suggestedMap.set(cleanTag, score);
      };

      // 1. Match against user's existing vault tags first (highest relevance)
      const words = clean.split(/[^a-z0-9_-]+/).filter((w) => w.length >= 3);
      const wordSet = new Set(words);
      const vaultTagPool = Array.isArray(existingTags) ? existingTags : [];
      for (const item of vaultTagPool) {
        const tagName = typeof item === "string" ? item : String(item?.tag || "");
        const lowTag = tagName.trim().replace(/^#+/, "").toLowerCase();
        if (!lowTag || presentTags.has(lowTag)) continue;
        const leaf = lowTag.includes("/") ? lowTag.split("/").pop() : lowTag;
        if (leaf.length >= 3 && wordSet.has(leaf)) {
          addSuggestion(lowTag, 100);
        } else if (leaf.length >= 4 && clean.includes(leaf)) {
          addSuggestion(lowTag, 85);
        }
      }

      // 2. Built-in semantic rules
      for (const [tag, re] of SMART_TAG_RULES) {
        if (re.test(clean)) addSuggestion(tag, 60);
      }
      if (/https?:\/\/\S+/i.test(body)) addSuggestion("link", 55);
      if (/^\s*>/m.test(body)) addSuggestion("quote", 55);

      const suggestedTags = Array.from(suggestedMap.entries())
        .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .slice(0, Math.max(1, Math.min(8, Number(opts.maxSuggestions) || 4)))
        .map(([tag]) => tag);

      const hasChecklist = /(?:^|\n)\s*[-*]\s*\[[ xX]\]\s+/.test(body);
      const hasOpenChecklist = /(?:^|\n)\s*[-*]\s*\[ \]\s+/.test(body);
      const hasActionPhrase = /\b(todo|need to|must|remember to|don'?t forget|buy|call |email |fix |schedule |submit |finish |ship |review |due )\b/i.test(
        clean
      );
      const hasDateCue = /\b(today|tomorrow|next week|monday|tuesday|wednesday|thursday|friday|\d{4}-\d{2}-\d{2})\b/i.test(
        clean
      );
      const isActionable = hasOpenChecklist || (hasActionPhrase && body.length > 4) || (hasChecklist && hasActionPhrase);

      const hasUrl = /https?:\/\/\S+/i.test(body);
      const hasQuote = /^\s*>/m.test(body);
      const isLongOrReference = body.length >= 240 || hasUrl || hasQuote;
      const primaryIntent = isActionable ? "task" : isLongOrReference ? "note" : "jot";

      // 3. Duplicate / similar jot detection
      let similarMemo = null;
      if (Array.isArray(existingMemos) && existingMemos.length > 0 && words.length >= 3) {
        const STOP = new Set([
          "the", "and", "for", "that", "this", "with", "from", "have", "are", "was", "were",
          "not", "but", "you", "your", "just", "about", "into", "out", "all", "can", "will",
          "need", "todo", "note", "jot",
        ]);
        const sigA = new Set(words.filter((w) => !STOP.has(w)));
        if (sigA.size >= 2) {
          const excludeId = String(opts.excludeId || "");
          const threshold = Number(opts.similarityThreshold) || 0.45;
          let bestSim = 0;
          for (const m of existingMemos) {
            if (!m || m.archived || (excludeId && m.id === excludeId)) continue;
            const mClean = stripCodeAndUrls(m.body || "").toLowerCase();
            const mWords = mClean.split(/[^a-z0-9_-]+/).filter((w) => w.length >= 3 && !STOP.has(w));
            if (mWords.length < 2) continue;
            const sigB = new Set(mWords);
            let inter = 0;
            for (const w of sigA) {
              if (sigB.has(w)) inter += 1;
            }
            if (inter < 2) continue;
            const union = sigA.size + sigB.size - inter;
            const sim = union > 0 ? inter / union : 0;
            if (sim >= threshold && sim > bestSim && (inter >= 3 || sim >= 0.7)) {
              bestSim = sim;
              const excerpt = String(m.body || "").replace(/\s+/g, " ").trim();
              similarMemo = {
                id: m.id,
                date: m.date,
                timestamp: m.timestamp,
                similarity: Math.round(sim * 100),
                excerpt: excerpt.slice(0, 72) + (excerpt.length > 72 ? "…" : ""),
              };
            }
          }
        }
      }

      return {
        suggestedTags,
        isActionable,
        hasDateCue,
        isLongOrReference,
        primaryIntent,
        similarMemo,
      };
    },

    evaluateMemoAutoDelete(memos = [], config = {}, todayIso = "") {
      const list = Array.isArray(memos) ? memos : [];
      const cfg = config && typeof config === "object" ? config : {};
      const today = isValidIsoDate(todayIso) ? String(todayIso).trim() : nowLocalTimestamp().date;
      const todayDt = parseUtcIso(today);
      const maxDays = Math.max(1, Math.min(3650, Math.round(Number(cfg.days ?? 30) || 30)));
      const warnDays = Math.max(0, Math.min(30, Math.round(Number(cfg.warnDays ?? 3) || 3)));
      const protectPinned = cfg.protectPinned !== false;
      const protectMedia = cfg.protectMedia !== false;
      const protectChecklists = Boolean(cfg.protectChecklists);
      const includeArchived = cfg.includeArchived !== false;

      const normalizeTagList = (val) => {
        const arr = Array.isArray(val)
          ? val
          : String(val || "")
              .split(/[,\s]+/)
              .filter(Boolean);
        return new Set(arr.map((t) => String(t || "").trim().replace(/^#+/, "").toLowerCase()).filter(Boolean));
      };
      const protectTags = normalizeTagList(cfg.protectTags);
      const onlyTags = normalizeTagList(cfg.onlyTags);

      const expired = [];
      const expiringSoon = [];
      const protectedList = [];
      const byId = new Map();

      for (const m of list) {
        if (!m || !m.id) continue;
        const mDate = isValidIsoDate(m.date) ? m.date : "";
        const mDt = mDate ? parseUtcIso(mDate) : null;
        const ageDays = mDt && todayDt ? Math.max(0, Math.floor((todayDt.getTime() - mDt.getTime()) / 86400000)) : 0;
        const mTags = (Array.isArray(m.tags) ? m.tags : []).map((t) => String(t || "").toLowerCase());

        let protectReason = "";
        if (protectPinned && m.pinned) protectReason = "pinned";
        else if (protectMedia && Array.isArray(m.attachments) && m.attachments.length > 0) protectReason = "media";
        else if (protectChecklists && Number(m.checklistTotal) > 0 && Number(m.checklistDone || 0) < Number(m.checklistTotal)) {
          protectReason = "open-checklist";
        } else if (protectTags.size > 0 && mTags.some((t) => protectTags.has(t))) {
          protectReason = "protected-tag";
        } else if (onlyTags.size > 0 && !mTags.some((t) => onlyTags.has(t))) {
          protectReason = "not-targeted";
        } else if (!includeArchived && m.archived) {
          protectReason = "archived";
        }

        if (protectReason) {
          const info = { memo: m, ageDays, daysRemaining: null, protected: true, reason: protectReason, expired: false, expiringSoon: false };
          protectedList.push(info);
          byId.set(m.id, info);
          continue;
        }

        const daysRemaining = Math.max(0, maxDays - ageDays);
        const isExpired = ageDays >= maxDays;
        const isSoon = !isExpired && warnDays > 0 && daysRemaining <= warnDays;
        const info = {
          memo: m,
          ageDays,
          daysRemaining,
          protected: false,
          reason: "",
          expired: isExpired,
          expiringSoon: isSoon,
        };
        if (isExpired) expired.push(info);
        else if (isSoon) expiringSoon.push(info);
        byId.set(m.id, info);
      }

      return {
        today,
        maxDays,
        warnDays,
        expired,
        expiringSoon,
        protected: protectedList,
        byId,
        summary: {
          expiredCount: expired.length,
          expiringSoonCount: expiringSoon.length,
          protectedCount: protectedList.length,
          totalEvaluated: list.length,
        },
      };
    },

    deleteMultipleNativeMemosInMarkdown(mdText = "", memoIds = []) {
      const idSet = memoIds instanceof Set ? memoIds : new Set(Array.isArray(memoIds) ? memoIds.map((x) => String(x || "").trim()).filter(Boolean) : []);
      let cur = String(mdText || "").replace(/\r\n/g, "\n");
      let removedCount = 0;
      for (const id of idSet) {
        const res = CORE.deleteNativeMemoInMarkdown(cur, id);
        if (res.removed) {
          cur = res.markdown;
          removedCount += 1;
        }
      }
      return { markdown: cur, removedCount };
    },

    archiveMultipleNativeMemosInMarkdown(mdText = "", memoIds = []) {
      const idSet = memoIds instanceof Set ? memoIds : new Set(Array.isArray(memoIds) ? memoIds.map((x) => String(x || "").trim()).filter(Boolean) : []);
      let cur = String(mdText || "").replace(/\r\n/g, "\n");
      if (idSet.size === 0 || !cur.trim()) return { markdown: cur, archivedCount: 0 };
      const parsed = CORE.parseNativeMemosMarkdown(cur, "");
      let archivedCount = 0;
      for (const m of parsed) {
        if (idSet.has(m.id) && !m.archived) {
          cur = CORE.upsertNativeMemoInMarkdown(cur, Object.assign({}, m, { archived: true }));
          archivedCount += 1;
        }
      }
      return { markdown: cur, archivedCount };
    },

    orderStudioTabs(tabs = [], savedOrder = null) {
      const list = Array.isArray(tabs) ? tabs.slice() : [];
      if (!Array.isArray(savedOrder) || savedOrder.length === 0 || list.length <= 1) {
        return list;
      }
      const getTabId = (item) => {
        if (Array.isArray(item)) return String(item[0] || "").trim();
        if (item && typeof item === "object") return String(item.id || "").trim();
        return String(item || "").trim();
      };
      const byId = new Map();
      for (const item of list) {
        const id = getTabId(item);
        if (id && !byId.has(id)) byId.set(id, item);
      }
      const ordered = [];
      const seen = new Set();
      for (const rawId of savedOrder) {
        const id = String(rawId || "").trim();
        if (!id || seen.has(id) || !byId.has(id)) continue;
        seen.add(id);
        ordered.push(byId.get(id));
      }
      for (const item of list) {
        const id = getTabId(item);
        if (!id || seen.has(id)) continue;
        seen.add(id);
        ordered.push(item);
      }
      return ordered;
    },

    reorderStudioTabIds(currentIds = [], draggedId = "", targetId = "", position = "before") {
      const ids = Array.isArray(currentIds)
        ? currentIds.map((x) => String(x || "").trim()).filter(Boolean)
        : [];
      const fromId = String(draggedId || "").trim();
      const toId = String(targetId || "").trim();
      if (!fromId || !toId || fromId === toId) return ids;
      const fromIdx = ids.indexOf(fromId);
      const toIdxOrig = ids.indexOf(toId);
      if (fromIdx < 0 || toIdxOrig < 0) return ids;
      const next = ids.slice();
      next.splice(fromIdx, 1);
      const toIdx = next.indexOf(toId);
      if (toIdx < 0) return ids;
      const insertAt = position === "after" ? toIdx + 1 : toIdx;
      next.splice(insertAt, 0, fromId);
      return next;
    },
  });
})();
