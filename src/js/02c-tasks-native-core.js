/* ==========================================================================
   TASKS WAVE 11 PURE CORE — 100% Obsidian-Native TaskFeed Features
   Natural-Language Quick Add, Recurrence Engine, Native Markdown Serialization,
   Safe TaskFeed -> Native Migration Planner, Saved Filters & Section Ops
   ========================================================================== */

(function extendCoreWithNativeTasks() {
  const _baseParseRecurrence = typeof CORE.parseRecurrence === "function" ? CORE.parseRecurrence.bind(CORE) : null;
  const _baseParseTaskLine = typeof CORE.parseTaskLine === "function" ? CORE.parseTaskLine.bind(CORE) : null;
  const _baseUpdateTaskLine = typeof CORE.updateTaskLine === "function" ? CORE.updateTaskLine.bind(CORE) : null;
  const _baseExtractTaskBlock = typeof CORE.extractTaskBlock === "function" ? CORE.extractTaskBlock.bind(CORE) : null;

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

  function formatUtcIso(dt) {
    if (!(dt instanceof Date) || Number.isNaN(dt.getTime())) return "";
    return dt.toISOString().slice(0, 10);
  }

  function addUtcDays(baseIso, days) {
    const dt = parseUtcIso(baseIso);
    if (!dt) return "";
    dt.setUTCDate(dt.getUTCDate() + Math.round(Number(days) || 0));
    return formatUtcIso(dt);
  }

  function escapeRegex(str) {
    return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  }

  function to24Hour(hStr, mStr, meridiem) {
    let h = Number(hStr);
    const min = Number(mStr || 0);
    if (Number.isNaN(h) || Number.isNaN(min) || min < 0 || min > 59 || h < 0 || h > 23) return "";
    const mer = String(meridiem || "").toLowerCase();
    if (mer) {
      if (h < 1 || h > 12) return "";
      if (mer === "pm" && h < 12) h += 12;
      else if (mer === "am" && h === 12) h = 0;
    }
    if (h < 0 || h > 23) return "";
    return `${String(h).padStart(2, "0")}:${String(min).padStart(2, "0")}`;
  }

  const MD_HEADING_RE = /^(#{1,6})\s+(.+?)\s*$/;
  const NUM_SEC_RE = /^\s*((?:[^\w\s*#]+\s+)?(?:\*\*|__)?)(\d{1,3})([.)]\s+|:\s+|\s+[-–—]\s+)(.+)$/;
  const LABELED_SEC_RE =
    /^\s*((?:[^\w\s*#]+\s+)?(?:\*\*|__)?)(Phase|Step|Part|Stage|Act|Scene|Shot|Chapter|Sprint|Milestone|Module|Section|Batch|Tier|Level|Week)(\s+)(\d{1,3})(?:([.:)]\s*|\s*[-–—·:]\s+|\s+)(.+)|(\s*(?:\*\*|__)?\s*))$/i;

  function stripHeadingBold(name) {
    const s = String(name || "").trim();
    const bm = s.match(/^\*\*(.+)\*\*$/) || s.match(/^__(.+)__$/);
    return bm ? bm[1].trim() : s;
  }

  function scanMarkdownHeadings(lines) {
    const out = [];
    const arr = Array.isArray(lines) ? lines : [];
    let i = 0;
    if (arr.length > 0 && arr[0].trim() === "---") {
      for (let j = 1; j < arr.length; j++) {
        const tr = arr[j].trim();
        if (tr === "---" || tr === "...") {
          i = j + 1;
          break;
        }
      }
    }
    let fenceChar = "";
    let fenceLen = 0;
    for (; i < arr.length; i++) {
      const line = arr[i];
      const fm = line.match(/^\s*(`{3,}|~{3,})/);
      if (fm) {
        const ch = fm[1][0];
        const len = fm[1].length;
        if (!fenceChar) {
          fenceChar = ch;
          fenceLen = len;
        } else if (ch === fenceChar && len >= fenceLen && /^\s*(`{3,}|~{3,})\s*$/.test(line)) {
          fenceChar = "";
          fenceLen = 0;
        }
        continue;
      }
      if (fenceChar) continue;
      const hm = line.match(MD_HEADING_RE);
      if (hm) {
        const hashes = hm[1];
        const name = hm[2].trim();
        if (name) {
          out.push({ lineIdx: i, level: hashes.length, hashes, name, raw: line });
        }
      }
    }
    return out;
  }

  function detectSectionHeadingMeta(lines) {
    const headings = scanMarkdownHeadings(lines).filter((h) => h.level >= 2);
    if (headings.length === 0) return { level: 3, hashes: "###", headings: [] };
    const h3 = headings.filter((h) => h.level === 3);
    if (h3.length > 0) return { level: 3, hashes: "###", headings: h3 };
    let minLevel = 6;
    for (const h of headings) {
      if (h.level < minLevel) minLevel = h.level;
    }
    return {
      level: minLevel,
      hashes: "#".repeat(minLevel),
      headings: headings.filter((h) => h.level === minLevel),
    };
  }

  function findHeadingByName(headings, targetName) {
    const clean = String(targetName || "").replace(/^#+\s*/, "").trim();
    if (!clean) return null;
    const low = clean.toLowerCase();
    const bareLow = stripHeadingBold(clean).toLowerCase();
    const nonH1 = headings.filter((h) => h.level >= 2);
    return (
      nonH1.find((h) => h.name.toLowerCase() === low) ||
      nonH1.find((h) => stripHeadingBold(h.name).toLowerCase() === bareLow) ||
      headings.find((h) => h.name.toLowerCase() === low) ||
      headings.find((h) => stripHeadingBold(h.name).toLowerCase() === bareLow) ||
      null
    );
  }

  function parseNumberedSectionName(name) {
    const s = String(name || "").trim();
    if (!s) return null;
    const nm = s.match(NUM_SEC_RE);
    if (nm) {
      return {
        groupKey: "num",
        lead: nm[1] || "",
        num: nm[2],
        sep: nm[3] || ". ",
        rest: (nm[4] || "").trim(),
      };
    }
    const lm = s.match(LABELED_SEC_RE);
    if (lm) {
      return {
        groupKey: `lbl:${lm[2].toLowerCase()}`,
        lead: `${lm[1] || ""}${lm[2]}${lm[3] || " "}`,
        num: lm[4],
        sep: lm[5] || "",
        rest: lm[6] !== undefined ? lm[6].trim() : lm[7] || "",
      };
    }
    return null;
  }

  function normalizeRepeatRule(ruleInput) {
    if (!ruleInput) return null;
    if (typeof ruleInput === "object" && ruleInput.kind) return ruleInput;
    const raw = String(ruleInput || "").trim();
    if (!raw) return null;
    const lower = raw
      .replace(/^\[repeat::\s*/i, "")
      .replace(/\]$/, "")
      .replace(/^🔁\s*/, "")
      .trim()
      .toLowerCase();
    if (!lower) return null;
    if (lower === "biweekly" || lower === "fortnightly" || lower === "every other week" || lower === "every 2 weeks" || lower === "every 2w" || lower === "2w") {
      return { kind: "weeks", interval: 2, token: "biweekly", label: "Biweekly", raw };
    }
    const base = _baseParseRecurrence ? _baseParseRecurrence(`[repeat::${lower}]`) : null;
    if (base) return base;
    const everyM = lower.match(/^every\s+(\d+)\s*(days?|weeks?|months?|years?)$/);
    if (everyM) {
      const n = Math.max(1, Number(everyM[1]));
      const u = everyM[2];
      if (u.startsWith("day")) {
        return { kind: "days", interval: n, token: n === 1 ? "daily" : `every ${n} days`, label: n === 1 ? "Daily" : `Every ${n}d`, raw };
      }
      if (u.startsWith("week")) {
        if (n === 1) return { kind: "weeks", interval: 1, token: "weekly", label: "Weekly", raw };
        if (n === 2) return { kind: "weeks", interval: 2, token: "biweekly", label: "Biweekly", raw };
        return { kind: "weeks", interval: n, token: `every ${n} weeks`, label: `Every ${n}w`, raw };
      }
      if (u.startsWith("month")) {
        return { kind: "months", interval: n, token: n === 1 ? "monthly" : `every ${n} months`, label: n === 1 ? "Monthly" : `Every ${n}mo`, raw };
      }
      if (u.startsWith("year")) {
        return { kind: "years", interval: n, token: n === 1 ? "yearly" : `every ${n} years`, label: n === 1 ? "Yearly" : `Every ${n}y`, raw };
      }
    }
    return null;
  }

  Object.assign(CORE, {
    parseTaskLine(rawLine, meta, todayStr, formatDue) {
      const raw = String(rawLine || "");
      const tags = CORE.extractTaskTags(raw);
      // Pre-strip full Obsidian hyphen/slash tags (e.g. #web-work, #ops/urgent) so base #\w+ never leaves trailing "-work"
      const sanitizedForBase = raw.replace(/(^|\s)#([^\s#.,;:!?()[\]{}"']+)/g, (full, lead, tok) => {
        if (!tok || /^[0-9/]+$/.test(tok)) return full;
        return lead;
      });
      const parsed = _baseParseTaskLine ? _baseParseTaskLine(sanitizedForBase, meta, todayStr, formatDue) : null;
      if (!parsed) return null;
      parsed.tags = tags;
      const dlM = raw.match(/\[deadline::\s*(\d{4}-\d{2}-\d{2})\]/i);
      const estM = raw.match(/\[est::\s*([^\]]+)\]/i);
      const slotM = raw.match(/\[slot::\s*([^\]]+)\]/i);
      const whenM = raw.match(/\[when::\s*([^\]]+)\]/i);
      parsed.deadline = dlM && isValidIsoDate(dlM[1]) ? dlM[1] : "";
      parsed.estimate = estM ? estM[1].trim() : "";
      parsed.estimateMin = parsed.estimate
        ? typeof CORE.parseDurationEstimateMin === "function"
          ? CORE.parseDurationEstimateMin(parsed.estimate)
          : (() => {
              const em = parsed.estimate.match(/^(\d+(?:\.\d+)?)\s*(h|hr|hrs|hours?|m|min|mins|minutes?)?$/i);
              if (!em) return 0;
              const n = Number(em[1]);
              if (!Number.isFinite(n) || n <= 0) return 0;
              return em[2] && /^h/i.test(em[2]) ? Math.round(n * 60) : Math.round(n);
            })()
        : 0;
      parsed.slot = slotM ? slotM[1].trim().toLowerCase() : "";
      parsed.when = whenM ? whenM[1].trim().toLowerCase() : "";
      parsed.isEvening = parsed.slot === "evening";
      parsed.isSomeday = parsed.when === "someday";
      const pinM = raw.match(/\[pinned::\s*(true|1|yes)\]/i);
      const creM = raw.match(/\[created::\s*(\d{4}-\d{2}-\d{2})\]/i);
      const updM = raw.match(/\[updated::\s*(\d{4}-\d{2}-\d{2})\]/i);
      const remM = raw.match(/\[remind::\s*([^\]]+)\]/i);
      parsed.pinned = Boolean(parsed.pinned || pinM);
      parsed.created = parsed.created || (creM && isValidIsoDate(creM[1]) ? creM[1] : "");
      parsed.updated = parsed.updated || (updM && isValidIsoDate(updM[1]) ? updM[1] : "");
      if (remM && typeof CORE.parseReminderValue === "function") {
        const pr = CORE.parseReminderValue(remM[1]);
        parsed.reminderMin = pr.reminderMin;
        parsed.reminderDisabled = pr.reminderDisabled;
        parsed.reminderLabel = pr.reminderLabel;
      }
      return parsed;
    },

    updateTaskLine(rawLine, updates = {}) {
      const hasTags = updates && Object.prototype.hasOwnProperty.call(updates, "tags") && updates.tags !== undefined;
      const hasDeadline = updates && Object.prototype.hasOwnProperty.call(updates, "deadline");
      const hasEst = updates && (Object.prototype.hasOwnProperty.call(updates, "estimate") || Object.prototype.hasOwnProperty.call(updates, "est"));
      const hasSlot = updates && Object.prototype.hasOwnProperty.call(updates, "slot");
      const hasWhen = updates && Object.prototype.hasOwnProperty.call(updates, "when");
      const hasPinned = updates && Object.prototype.hasOwnProperty.call(updates, "pinned");
      const hasCreated = updates && Object.prototype.hasOwnProperty.call(updates, "created");
      const hasUpdated = updates && Object.prototype.hasOwnProperty.call(updates, "updated");
      const hasColor = updates && Object.prototype.hasOwnProperty.call(updates, "color");
      const hasRemind =
        updates &&
        (Object.prototype.hasOwnProperty.call(updates, "remind") ||
          Object.prototype.hasOwnProperty.call(updates, "reminderMin"));

      let res = _baseUpdateTaskLine ? _baseUpdateTaskLine(rawLine, updates) : String(rawLine || "");

      const upsertInlineField = (lineStr, fieldName, rawVal) => {
        const cleanVal = String(rawVal || "").replace(/[\[\]]/g, "").trim();
        const re = new RegExp(`\\s*\\[${fieldName}::[^\\]]*\\]`, "gi");
        const stripped = lineStr.replace(re, "");
        if (!cleanVal) return stripped.replace(/\s{2,}/g, " ").trimEnd();
        const comments = stripped.match(/%%[\s\S]*?%%/g) || [];
        const noComments = stripped.replace(/%%[\s\S]*?%%/g, " ").trimEnd();
        // Insert before trailing #tags so canonical order stays tidy
        const tagTrailM = noComments.match(/((?:\s+#[^\s#.,;:!?()[\]{}"']+)+)\s*$/);
        const corePart = tagTrailM ? noComments.slice(0, tagTrailM.index).trimEnd() : noComments;
        const tailTags = tagTrailM ? tagTrailM[1].trim() : "";
        return [corePart, `[${fieldName}::${cleanVal}]`, tailTags, ...comments].filter(Boolean).join(" ").replace(/\s{2,}/g, " ").trimEnd();
      };

      if (hasDeadline) {
        const dl = isValidIsoDate(updates.deadline) ? String(updates.deadline).trim() : "";
        res = upsertInlineField(res, "deadline", dl);
      }
      if (hasEst) {
        const estVal = String(updates.estimate ?? updates.est ?? "").trim();
        res = upsertInlineField(res, "est", estVal);
      }
      if (hasSlot) {
        const sl = String(updates.slot || "").trim().toLowerCase();
        res = upsertInlineField(res, "slot", sl);
      }
      if (hasWhen) {
        const wh = String(updates.when || "").trim().toLowerCase();
        res = upsertInlineField(res, "when", wh);
      }
      if (hasPinned) {
        const isPin = updates.pinned === true || String(updates.pinned || "").trim().toLowerCase() === "true";
        res = upsertInlineField(res, "pinned", isPin ? "true" : "");
      }
      if (hasCreated) {
        const cr = isValidIsoDate(updates.created) ? String(updates.created).trim() : "";
        res = upsertInlineField(res, "created", cr);
      }
      if (hasUpdated) {
        const up = isValidIsoDate(updates.updated) ? String(updates.updated).trim() : "";
        res = upsertInlineField(res, "updated", up);
      }
      if (hasColor) {
        const col = typeof CORE.normalizeTaskColor === "function" ? CORE.normalizeTaskColor(updates.color) : String(updates.color || "").trim();
        res = upsertInlineField(res, "color", col);
      }
      if (hasRemind) {
        const rawRem = Object.prototype.hasOwnProperty.call(updates, "remind") ? updates.remind : updates.reminderMin;
        const tok = typeof CORE.formatReminderToken === "function" ? CORE.formatReminderToken(rawRem) : String(rawRem ?? "").trim();
        res = upsertInlineField(res, "remind", tok);
      }

      if (!hasTags) return res;
      const hadTaskFeed = /(?:^|\s)#taskfeed(?=\s|$)/i.test(String(rawLine || ""));
      const comments = res.match(/%%[\s\S]*?%%/g) || [];
      const withoutCommentsAndTags = res
        .replace(/%%[\s\S]*?%%/g, " ")
        .replace(/(^|\s)#([^\s#.,;:!?()[\]{}"']+)/g, (full, lead, tok) => {
          if (!tok || /^[0-9/]+$/.test(tok)) return full;
          return lead;
        })
        .replace(/\s{2,}/g, " ")
        .trimEnd();
      const nextTags = CORE.normalizeObsidianTags(updates.tags || [])
        .filter((t) => t.toLowerCase() !== "taskfeed")
        .map((t) => `#${t}`);
      if (hadTaskFeed) nextTags.push("#taskfeed");
      const parts = [withoutCommentsAndTags, ...nextTags, ...comments].filter(Boolean);
      return parts.join(" ").replace(/\s{2,}/g, " ").trimEnd();
    },

    parseRecurrence(rawLine = "") {
      const s = String(rawLine || "");
      const fieldM = s.match(/\[repeat::\s*([^\]]+)\]/i);
      const emojiM = s.match(
        /🔁\s*(every\s+(?:\d+\s+)?(?:days?|weekdays?|weekends?|weeks?|months?|years?)(?:\s+on\s+[a-z0-9,\s]+)?|biweekly|fortnightly|daily|weekdays?|weekends?|weekly|monthly(?:\s+on\s+\d{1,2})?|yearly|(?:mon|tue|wed|thu|fri|sat|sun)(?:\s*,\s*(?:mon|tue|wed|thu|fri|sat|sun))*)/i
      );
      const expr = (fieldM ? fieldM[1] : emojiM ? emojiM[1] : "").trim().toLowerCase();
      const raw = fieldM ? fieldM[0] : emojiM ? emojiM[0] : "";
      if (expr === "biweekly" || expr === "fortnightly" || expr === "every other week") {
        return { kind: "weeks", interval: 2, token: "biweekly", label: "Biweekly", raw };
      }
      if (_baseParseRecurrence) {
        const res = _baseParseRecurrence(s);
        if (res) return res;
      }
      return expr ? normalizeRepeatRule(expr) : null;
    },

    extractTaskTags(rawLine = "") {
      const stripped = String(rawLine || "")
        .replace(/%%[\s\S]*?%%/g, " ")
        .replace(/\[[^\]]+::[^\]]+\]/g, " ")
        .replace(/https?:\/\/\S+/gi, " ");
      const matches = stripped.match(/(?:^|\s)#([^\s#.,;:!?()[\]{}"']+)/g) || [];
      const rawTags = [];
      for (const m of matches) {
        const candidate = m.trim().slice(1);
        if (!candidate || /^[0-9/]+$/.test(candidate)) continue;
        if (candidate.toLowerCase() === "taskfeed") continue;
        const clean = CORE.sanitizeObsidianTag(candidate);
        if (clean) rawTags.push(clean);
      }
      return CORE.normalizeObsidianTags(rawTags);
    },

    sanitizeTaskListFileName(name = "") {
      let clean = String(name || "")
        .replace(/[\\/:*?"<>|]/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\.+$/, "");
      if (!clean) clean = "Inbox";
      if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(clean)) {
        clean = `List-${clean}`;
      }
      return clean;
    },

    parseQuickAddTask(rawInput = "", todayIso = "", knownLists = []) {
      const today = isValidIsoDate(todayIso) ? String(todayIso).trim() : new Date().toISOString().slice(0, 10);
      let text = String(rawInput || "").trim();
      const emptyResult = {
        text: "",
        due: "",
        time: "",
        startTime: "",
        endTime: "",
        priority: "",
        repeat: "",
        tags: [],
        list: "",
        section: "",
        tokens: [],
      };
      if (!text) return emptyResult;

      let due = "";
      let startTime = "";
      let endTime = "";
      let priority = "";
      let repeat = "";
      let list = "";
      let section = "";
      const tags = [];
      const seenTags = new Set();
      const tokens = [];

      const safeKnown = (Array.isArray(knownLists) ? knownLists : [])
        .map((x) => String(x || "").trim())
        .filter(Boolean)
        .sort((a, b) => b.length - a.length);

      // 1. @List or @List/Section (supports quoted @"List Name/Section", known multi-word lists, and @SingleToken/Section)
      const quotedListM = text.match(/(?:^|\s)@"([^"]+)"(?=\s|$)/);
      if (quotedListM) {
        const rawSpec = quotedListM[1].trim();
        const slashIdx = rawSpec.indexOf("/");
        const rawL = (slashIdx >= 0 ? rawSpec.slice(0, slashIdx) : rawSpec).trim();
        const rawS = (slashIdx >= 0 ? rawSpec.slice(slashIdx + 1) : "").trim();
        const matchedKnown = safeKnown.find((kl) => kl.toLowerCase() === rawL.toLowerCase());
        list = matchedKnown || rawL;
        section = rawS;
        text = text.replace(quotedListM[0], " ");
      } else {
        let matchedKnownList = false;
        for (const kl of safeKnown) {
          const re = new RegExp(`(?:^|\\s)@(${escapeRegex(kl)})(?:\\/([^\\s@#]+))?(?=\\s|$)`, "i");
          const km = text.match(re);
          if (km) {
            list = kl;
            section = km[2] ? km[2].replace(/[_]+/g, " ").trim() : "";
            text = text.replace(km[0], " ");
            matchedKnownList = true;
            break;
          }
        }
        if (!matchedKnownList) {
          // Also check TaskFeed #ProjectName shorthand against known lists before falling back to @SingleToken
          for (const kl of safeKnown) {
            const hashRe = new RegExp(`(?:^|\\s)#(${escapeRegex(kl)})(?:\\/([^\\s@#]+))?(?=\\s|$)`, "i");
            const hm = text.match(hashRe);
            if (hm) {
              list = kl;
              section = hm[2] ? hm[2].replace(/[_]+/g, " ").trim() : "";
              text = text.replace(hm[0], " ");
              matchedKnownList = true;
              break;
            }
          }
        }
        if (!matchedKnownList) {
          const singleListM = text.match(/(?:^|\s)@([^\s/@#]+)(?:\/([^\s@#]+))?(?=\s|$)/);
          if (singleListM) {
            const rawL = singleListM[1].trim();
            const matchedKnown = safeKnown.find((kl) => kl.toLowerCase() === rawL.toLowerCase());
            list = matchedKnown || rawL;
            section = singleListM[2] ? singleListM[2].replace(/[_]+/g, " ").trim() : "";
            text = text.replace(singleListM[0], " ");
          }
        }
      }
      if (list) {
        tokens.push({
          kind: "list",
          value: list,
          label: `@${list}`,
          raw: `@${list}`,
        });
      }
      if (section) {
        tokens.push({
          kind: "section",
          value: section,
          label: `/${section}`,
          raw: `/${section}`,
        });
      }

      // 1b. TaskFeed shorthand: any additional @label tokens once list is already resolved become labels (#tags)
      if (list) {
        text = text.replace(/(^|\s)@([^\s/@#.,;:!?()[\]{}"']+)(?=\s|$)/g, (full, lead, rawAtTag) => {
          if (!rawAtTag || /^[0-9]+$/.test(rawAtTag)) return full;
          const clean = CORE.sanitizeObsidianTag(rawAtTag);
          if (!clean) return full;
          const lk = clean.toLowerCase();
          if (!seenTags.has(lk)) {
            seenTags.add(lk);
            tags.push(clean);
            tokens.push({ kind: "tag", value: clean, label: `#${clean}`, raw: `@${rawAtTag}` });
          }
          return lead;
        });
      }

      // 2. #label tags (validated via CORE.sanitizeObsidianTag, skipping URL fragments & pure digits)
      text = text.replace(/(^|\s)#([^\s#.,;:!?()[\]{}"']+)/g, (full, lead, rawTag) => {
        if (!rawTag || /^[0-9/]+$/.test(rawTag)) return full;
        if (rawTag.toLowerCase() === "taskfeed") return lead;
        const clean = CORE.sanitizeObsidianTag(rawTag);
        if (!clean) return full;
        const lk = clean.toLowerCase();
        if (!seenTags.has(lk)) {
          seenTags.add(lk);
          tags.push(clean);
          tokens.push({ kind: "tag", value: clean, label: `#${clean}`, raw: `#${rawTag}` });
        }
        return lead;
      });

      // 3. Recurrence: explicit [repeat::...], 🔁 ..., "every ...", or trailing keyword (daily/weekdays/weekly/biweekly/monthly/yearly)
      const explicitRec = CORE.parseRecurrence(text);
      if (explicitRec && explicitRec.raw) {
        repeat = explicitRec.token;
        text = text.replace(explicitRec.raw, " ");
        tokens.push({ kind: "repeat", value: repeat, label: explicitRec.label || repeat, raw: explicitRec.raw });
      } else {
        const everyPhraseM = text.match(
          /(?:^|\s)(every\s+(?:other\s+week|(\d+)\s+(days?|weeks?|months?|years?)|day|weekday|weekdays|weekend|weekends|week|month|year))(?=\s|$)/i
        );
        if (everyPhraseM) {
          const phrase = everyPhraseM[1].trim();
          const low = phrase.toLowerCase();
          if (low === "every day") repeat = "daily";
          else if (low === "every weekday" || low === "every weekdays") repeat = "weekdays";
          else if (low === "every weekend" || low === "every weekends") repeat = "weekends";
          else if (low === "every week") repeat = "weekly";
          else if (low === "every other week" || low === "every 2 weeks") repeat = "biweekly";
          else if (low === "every month") repeat = "monthly";
          else if (low === "every year") repeat = "yearly";
          else if (everyPhraseM[2] && everyPhraseM[3]) {
            const n = Math.max(1, Number(everyPhraseM[2]));
            const u = everyPhraseM[3].toLowerCase();
            if (u.startsWith("day")) repeat = n === 1 ? "daily" : `every ${n} days`;
            else if (u.startsWith("week")) repeat = n === 1 ? "weekly" : n === 2 ? "biweekly" : `every ${n} weeks`;
            else if (u.startsWith("month")) repeat = n === 1 ? "monthly" : `every ${n} months`;
            else if (u.startsWith("year")) repeat = n === 1 ? "yearly" : `every ${n} years`;
          }
          if (repeat) {
            const parsedRec = normalizeRepeatRule(repeat);
            text = text.replace(everyPhraseM[0], " ");
            tokens.push({
              kind: "repeat",
              value: repeat,
              label: parsedRec?.label || repeat,
              raw: phrase,
            });
          }
        } else {
          // Single-word recurrence keywords: match when preceded by task text (so "Weekly studio review" doesn't eat its own title)
          const kwM = text.match(/(\S[\s\S]*?\s+)(daily|weekdays?|biweekly|weekly|monthly|yearly)(?=\s|$)/i);
          if (kwM) {
            const kw = kwM[2].toLowerCase();
            repeat = kw === "weekday" ? "weekdays" : kw;
            const parsedRec = normalizeRepeatRule(repeat);
            text = text.replace(new RegExp(`\\s+${escapeRegex(kwM[2])}(?=\\s|$)`, "i"), " ");
            tokens.push({
              kind: "repeat",
              value: repeat,
              label: parsedRec?.label || repeat,
              raw: kwM[2],
            });
          }
        }
      }

      // 4. Priority: p1/!p1/!high/!urgent/!!! -> high; p2/!p2/!med/!medium/!! -> medium; p3/!p3/!low/! -> low; p4/!p4 -> ""
      const priRe = /(?:^|\s)(!p1|!p2|!p3|!p4|p1|p2|p3|p4|!high|!urgent|!medium|!med|!low|!!!|!!|!)(?=\s|$)/i;
      const priM = text.match(priRe);
      if (priM) {
        const tok = priM[1].toLowerCase();
        if (tok === "p1" || tok === "!p1" || tok === "!high" || tok === "!urgent" || tok === "!!!") {
          priority = "high";
          tokens.push({ kind: "priority", value: "high", label: "P1 High", raw: priM[1] });
        } else if (tok === "p2" || tok === "!p2" || tok === "!med" || tok === "!medium" || tok === "!!") {
          priority = "medium";
          tokens.push({ kind: "priority", value: "medium", label: "P2 Medium", raw: priM[1] });
        } else if (tok === "p3" || tok === "!p3" || tok === "!low" || tok === "!") {
          priority = "low";
          tokens.push({ kind: "priority", value: "low", label: "P3 Low", raw: priM[1] });
        }
        text = text.replace(priM[0], " ");
      }

      // 5. Time range (HH:MM-HH:MM, 9am-10am, 2:30pm-4pm) or single time (2pm, 14:30, at 9am)
      const rangeM = text.match(
        /(?:^|\s)(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?=\s|$)/i
      );
      if (rangeM && (rangeM[2] || rangeM[3] || rangeM[5] || rangeM[6])) {
        const sMer = rangeM[3] || (Number(rangeM[1]) <= 12 && rangeM[6] ? rangeM[6] : "");
        const sT = to24Hour(rangeM[1], rangeM[2], sMer);
        const eT = to24Hour(rangeM[4], rangeM[5], rangeM[6] || sMer);
        if (sT && eT) {
          startTime = sT;
          endTime = eT;
          text = text.replace(rangeM[0], " ");
          tokens.push({
            kind: "time",
            value: `${sT}-${eT}`,
            label: `${sT}-${eT}`,
            raw: rangeM[0].trim(),
          });
        }
      } else {
        const singleM = text.match(/(?:^|\s)(?:at\s+)?(?:(\d{1,2}):(\d{2})\s*(am|pm)?|(\d{1,2})\s*(am|pm))(?=\s|$)/i);
        if (singleM) {
          const sT = singleM[1] ? to24Hour(singleM[1], singleM[2], singleM[3]) : to24Hour(singleM[4], "00", singleM[5]);
          if (sT) {
            startTime = sT;
            text = text.replace(singleM[0], " ");
            tokens.push({
              kind: "time",
              value: sT,
              label: sT,
              raw: singleM[0].trim(),
            });
          }
        }
      }

      // 6. Due date: YYYY-MM-DD, today, tomorrow/tmrw, next week, next mon..sun, in N days|weeks
      const isoM = text.match(/(?:^|\s)(20\d{2}-\d{2}-\d{2})(?=\s|$)/);
      if (isoM && isValidIsoDate(isoM[1])) {
        due = isoM[1];
        text = text.replace(isoM[0], " ");
        tokens.push({ kind: "due", value: due, label: due, raw: isoM[1] });
      } else {
        const tmrwM = text.match(/(?:^|\s)(tomorrow|tmrw)(?=\s|$)/i);
        const todayM = !tmrwM ? text.match(/(?:^|\s)(today)(?=\s|$)/i) : null;
        const nextWkM = !tmrwM && !todayM ? text.match(/(?:^|\s)(next\s+week)(?=\s|$)/i) : null;
        const inNM = !tmrwM && !todayM && !nextWkM ? text.match(/(?:^|\s)(in\s+(\d+)\s+(days?|weeks?))(?=\s|$)/i) : null;
        const nextDowM =
          !tmrwM && !todayM && !nextWkM && !inNM
            ? text.match(/(?:^|\s)((?:next|on)\s+(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?))(?=\s|$)/i)
            : null;
        const trailDowM =
          !tmrwM && !todayM && !nextWkM && !inNM && !nextDowM
            ? text.match(/(?:^|\s)(sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)(?=\s*$)/i)
            : null;

        if (tmrwM) {
          due = addUtcDays(today, 1);
          text = text.replace(tmrwM[0], " ");
          tokens.push({ kind: "due", value: due, label: "Tomorrow", raw: tmrwM[1] });
        } else if (todayM) {
          due = today;
          text = text.replace(todayM[0], " ");
          tokens.push({ kind: "due", value: due, label: "Today", raw: todayM[1] });
        } else if (nextWkM) {
          due = addUtcDays(today, 7);
          text = text.replace(nextWkM[0], " ");
          tokens.push({ kind: "due", value: due, label: due, raw: nextWkM[1] });
        } else if (inNM) {
          const n = Math.max(1, Number(inNM[2]) || 1);
          const mult = inNM[3].toLowerCase().startsWith("week") ? 7 : 1;
          due = addUtcDays(today, n * mult);
          text = text.replace(inNM[0], " ");
          tokens.push({ kind: "due", value: due, label: due, raw: inNM[1] });
        } else if (nextDowM || trailDowM) {
          const dowMap = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
          const dowNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
          const rawPhrase = nextDowM ? nextDowM[1] : trailDowM[1];
          const dayTok = (nextDowM ? nextDowM[2] : trailDowM[1]).slice(0, 3).toLowerCase();
          const targetDow = dowMap[dayTok];
          const baseDt = parseUtcIso(today);
          if (targetDow !== undefined && baseDt) {
            const curDow = baseDt.getUTCDay();
            let delta = (targetDow - curDow + 7) % 7;
            if (delta === 0) delta = 7;
            due = addUtcDays(today, delta);
            text = text.replace((nextDowM || trailDowM)[0], " ");
            tokens.push({ kind: "due", value: due, label: `${dowNames[targetDow]} · ${due}`, raw: rawPhrase });
          }
        }
      }

      const cleanText = text.replace(/\s{2,}/g, " ").trim();
      const time = startTime ? (endTime ? `${startTime}-${endTime}` : startTime) : "";

      return {
        text: cleanText || String(rawInput || "").trim(),
        due,
        time,
        startTime,
        endTime,
        priority,
        repeat,
        tags,
        list,
        section,
        tokens,
      };
    },

    computeNextRecurrenceDate(dueIso = "", repeatRule = "", todayIso = "") {
      const rule = normalizeRepeatRule(repeatRule);
      if (!rule || !rule.kind) return "";

      const hasValidDue = isValidIsoDate(dueIso);
      const hasValidToday = isValidIsoDate(todayIso);
      let baseIso = "";
      if (hasValidToday) {
        baseIso = hasValidDue && String(dueIso).trim() >= String(todayIso).trim() ? String(dueIso).trim() : String(todayIso).trim();
      } else if (hasValidDue) {
        baseIso = String(dueIso).trim();
      } else {
        return "";
      }

      if (typeof CORE.nextRecurrenceDate === "function") {
        const res = CORE.nextRecurrenceDate(baseIso, rule);
        if (res) return res;
      }

      const dt = parseUtcIso(baseIso);
      if (!dt) return "";
      const y = dt.getUTCFullYear();
      const mo = dt.getUTCMonth();
      const day = dt.getUTCDate();
      const interval = Math.max(1, Number(rule.interval) || 1);

      if (rule.kind === "days") {
        dt.setUTCDate(dt.getUTCDate() + interval);
        return formatUtcIso(dt);
      }
      if (rule.kind === "weeks") {
        dt.setUTCDate(dt.getUTCDate() + interval * 7);
        return formatUtcIso(dt);
      }
      if (rule.kind === "weekdays") {
        let rem = interval;
        while (rem > 0) {
          dt.setUTCDate(dt.getUTCDate() + 1);
          const dow = dt.getUTCDay();
          if (dow !== 0 && dow !== 6) rem--;
        }
        return formatUtcIso(dt);
      }
      if (rule.kind === "months") {
        const targetTotal = y * 12 + mo + interval;
        const tY = Math.floor(targetTotal / 12);
        const tMo = targetTotal % 12;
        const lastDay = new Date(Date.UTC(tY, tMo + 1, 0)).getUTCDate();
        return formatUtcIso(new Date(Date.UTC(tY, tMo, Math.min(day, lastDay))));
      }
      if (rule.kind === "years") {
        const tY = y + interval;
        const lastDay = new Date(Date.UTC(tY, mo + 1, 0)).getUTCDate();
        return formatUtcIso(new Date(Date.UTC(tY, mo, Math.min(day, lastDay))));
      }
      return "";
    },

    completeRecurringTaskLine(line = "", todayIso = "") {
      const orig = String(line || "");
      const today = isValidIsoDate(todayIso) ? String(todayIso).trim() : new Date().toISOString().slice(0, 10);
      const completedLine = /^\s*[-*]\s*\[ \]/.test(orig)
        ? orig.replace(/^(\s*[-*]\s*)\[ \]/, "$1[x]").replace(/\s*\[completion::\d{4}-\d{2}-\d{2}\]/gi, "").trimEnd() +
          ` [completion::${today}]`
        : orig;

      if (!/^\s*[-*]\s*\[ \]/.test(orig)) {
        return { completedLine: orig, nextLine: "", nextDue: "" };
      }

      const rec = CORE.parseRecurrence(orig);
      if (!rec) {
        return { completedLine, nextLine: "", nextDue: "" };
      }

      const dueM = orig.match(/\[due::\s*(\d{4}-\d{2}-\d{2})\]/i) || orig.match(/📅\s*(\d{4}-\d{2}-\d{2})/);
      const existingDue = dueM ? dueM[1] : "";
      const nextDue = CORE.computeNextRecurrenceDate(existingDue, rec, today);
      if (!nextDue) {
        return { completedLine, nextLine: "", nextDue: "" };
      }

      let baseNext = orig
        .replace(/^(\s*[-*]\s*)\[.\]/, "$1[ ]")
        .replace(/\s*\[completion::\d{4}-\d{2}-\d{2}\]/gi, "")
        .replace(/\s*%%caldav:[^%]+%%/gi, "")
        .replace(/\s{2,}/g, " ")
        .trimEnd();
      const nextLine = CORE.rewriteTaskDueDate(baseNext, nextDue);
      return { completedLine, nextLine, nextDue };
    },

    buildNativeTaskLine(taskObj = {}) {
      const obj = taskObj && typeof taskObj === "object" ? taskObj : {};
      const done = Boolean(obj.done);
      const cleanText = String(obj.text || "")
        .replace(/^\s*[-*]\s*\[.\]\s*/, "")
        .replace(/%%[\s\S]*?%%/g, "")
        .replace(/\[[^\]]+::[^\]]*\]/g, "")
        .replace(/(?:^|\s)#taskfeed\b/gi, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (!cleanText) return "";

      const listName = String(obj.list || obj.listName || "").replace(/[\[\]]/g, "").trim();
      const due = isValidIsoDate(obj.due) ? String(obj.due).trim() : "";
      let timeStr = "";
      if (obj.time && /^\d{1,2}:\d{2}(?:\s*[-–]\s*\d{1,2}:\d{2})?$/.test(String(obj.time).trim())) {
        const parts = String(obj.time).trim().split(/\s*[-–]\s*/);
        const norm = (t) => {
          const [h, m] = t.split(":");
          return `${String(Number(h)).padStart(2, "0")}:${m}`;
        };
        timeStr = parts.length > 1 ? `${norm(parts[0])}-${norm(parts[1])}` : norm(parts[0]);
      } else if (obj.startTime && /^\d{1,2}:\d{2}$/.test(String(obj.startTime).trim())) {
        const sNorm = CORE.minutesToTime(CORE.timeToMinutes(obj.startTime));
        const eMin = obj.endTime ? CORE.timeToMinutes(obj.endTime) : -1;
        const sMin = CORE.timeToMinutes(obj.startTime);
        timeStr = eMin > sMin ? `${sNorm}-${CORE.minutesToTime(eMin)}` : sNorm;
      }

      const repeatRaw = typeof obj.repeat === "object" && obj.repeat ? obj.repeat.token : String(obj.repeat || obj.recurrence?.token || "").trim();
      const repeatVal = repeatRaw.replace(/[\[\]]/g, "").trim();
      const priRaw = String(obj.priority || "").trim().toLowerCase();
      const priority = ["urgent", "high", "medium", "low"].includes(priRaw) ? priRaw : "";
      const deadline = isValidIsoDate(obj.deadline) ? String(obj.deadline).trim() : "";
      const estimate = String(obj.estimate || obj.est || "").replace(/[\[\]]/g, "").trim();
      const slot = String(obj.slot || "").replace(/[\[\]]/g, "").trim().toLowerCase();
      const when = String(obj.when || "").replace(/[\[\]]/g, "").trim().toLowerCase();
      const remindRaw = obj.remind !== undefined ? obj.remind : obj.reminderMin;
      const remindTok =
        typeof CORE.formatReminderToken === "function" ? CORE.formatReminderToken(remindRaw) : "";
      const pinned = Boolean(obj.pinned);
      const created = isValidIsoDate(obj.created) ? String(obj.created).trim() : "";
      const updated = isValidIsoDate(obj.updated) ? String(obj.updated).trim() : "";
      const completion = done && isValidIsoDate(obj.completion) ? String(obj.completion).trim() : "";
      const cleanTags = CORE.normalizeObsidianTags(obj.tags || []).filter((t) => t.toLowerCase() !== "taskfeed");

      const parts = [`- [${done ? "x" : " "}] ${cleanText}`];
      if (listName) parts.push(`[list::${listName}]`);
      if (due) parts.push(`[due::${due}]`);
      if (deadline) parts.push(`[deadline::${deadline}]`);
      if (timeStr) parts.push(`[time::${timeStr}]`);
      if (remindTok) parts.push(`[remind::${remindTok}]`);
      if (estimate) parts.push(`[est::${estimate}]`);
      if (slot) parts.push(`[slot::${slot}]`);
      if (when) parts.push(`[when::${when}]`);
      if (repeatVal) parts.push(`[repeat::${repeatVal}]`);
      if (priority) parts.push(`[priority::${priority}]`);
      if (pinned) parts.push("[pinned::true]");
      if (created) parts.push(`[created::${created}]`);
      if (updated) parts.push(`[updated::${updated}]`);
      if (completion) parts.push(`[completion::${completion}]`);
      for (const tg of cleanTags) parts.push(`#${tg}`);
      return parts.join(" ");
    },

    parseTaskFeedMigrationPreview(taskfeedMarkdown = "", existingTasks = []) {
      const rawLines = String(taskfeedMarkdown || "").replace(/\r\n/g, "\n").split("\n");
      const rawEntries = [];
      let currentHeadingList = "";
      let activeParent = null;

      for (let i = 0; i < rawLines.length; i++) {
        const line = rawLines[i];
        const h2 = line.match(/^##\s+(.+?)(?:\s*\(\d+\))?\s*$/);
        if (h2) {
          currentHeadingList = h2[1].trim();
          activeParent = null;
          continue;
        }
        const tm = line.match(/^(\s*)[-*]\s*\[(.)\]\s+(.+)$/);
        if (!tm) {
          if (line.trim() && !/^\s+/.test(line)) activeParent = null;
          continue;
        }
        const indentLen = (tm[1] || "").replace(/\t/g, "  ").length;
        const checkChar = tm[2];
        if (indentLen >= 2 && activeParent) {
          const cleanSub = CORE.unescapeIcsText(tm[3])
            .replace(/%%[\s\S]*?%%/g, "")
            .replace(/\[[^\]]+::[^\]]+\]/g, "")
            .replace(/(?:^|\s)#taskfeed\b/gi, " ")
            .replace(/\s+/g, " ")
            .trim();
          if (cleanSub) {
            activeParent.subtasks.push({ text: cleanSub, done: checkChar.toLowerCase() === "x" });
          }
          continue;
        }
        // Only migrate open tasks (skip already-completed archive lines)
        if (checkChar !== " ") {
          activeParent = null;
          continue;
        }
        const parsed = CORE.parseTaskLine(
          line,
          { path: "3-resources/Integrations/Synced/Imported-Tasks.md", line: i, basename: "Imported-Tasks" },
          ""
        );
        if (!parsed) {
          activeParent = null;
          continue;
        }
        const listName = parsed.listName || currentHeadingList || "Inbox";
        const tags = CORE.extractTaskTags(line);
        const entry = {
          text: parsed.text,
          list: listName,
          listName,
          due: parsed.due || "",
          startTime: parsed.startTime || "",
          endTime: parsed.endTime || "",
          time: parsed.startTime ? (parsed.endTime ? `${parsed.startTime}-${parsed.endTime}` : parsed.startTime) : "",
          repeat: parsed.recurrence ? parsed.recurrence.token : "",
          priority: parsed.priority || "",
          tags,
          subtasks: [],
          isTaskFeed: true,
        };
        rawEntries.push(entry);
        activeParent = entry;
      }

      const totalSource = rawEntries.length;
      const normTitle = (s) => String(s || "").toLowerCase().replace(/\s+/g, " ").trim();
      const mergeSubtasks = (winner, donor) => {
        if (!donor || !Array.isArray(donor.subtasks) || donor.subtasks.length === 0) return;
        const seen = new Set(winner.subtasks.map((s) => `${normTitle(s.text)}|${s.done ? 1 : 0}`));
        for (const s of donor.subtasks) {
          const k = `${normTitle(s.text)}|${s.done ? 1 : 0}`;
          if (!seen.has(k)) {
            seen.add(k);
            winner.subtasks.push({ text: s.text, done: Boolean(s.done) });
          }
        }
      };

      // Specificity-weighted deduplication:
      // 1. Named lists always outrank generic catch-all mirrors (Tasks, Inbox, etc.)
      // 2. Within the same list, drop exact title duplicates keeping the richer/newer task & merging subtasks
      const namedTitles = new Map(); // normTitle -> winner entry
      for (const e of rawEntries) {
        if (!CORE.isGenericTaskList(e.list)) {
          const nt = normTitle(e.text);
          if (!namedTitles.has(nt)) namedTitles.set(nt, e);
        }
      }

      const richnessScore = (e) =>
        (!CORE.isGenericTaskList(e.list) ? 40 : 0) +
        (e.startTime ? 12 : 0) +
        (e.repeat ? 8 : 0) +
        (e.subtasks.length > 0 ? 6 : 0) +
        (e.priority === "high" ? 4 : e.priority === "medium" ? 2 : 0) +
        (e.due ? 3 : 0);

      const winnersByScopedKey = new Map();
      const winnerList = [];
      let duplicatesDropped = 0;

      for (const e of rawEntries) {
        const nt = normTitle(e.text);
        const isGeneric = CORE.isGenericTaskList(e.list);

        // Drop generic catch-all shadow mirror when a named list owns the same task title
        if (isGeneric && namedTitles.has(nt)) {
          mergeSubtasks(namedTitles.get(nt), e);
          duplicatesDropped++;
          continue;
        }

        const scopedKey = `${e.list.toLowerCase()}|${nt}`;
        const existing = winnersByScopedKey.get(scopedKey);
        if (!existing) {
          winnersByScopedKey.set(scopedKey, e);
          winnerList.push(e);
        } else {
          duplicatesDropped++;
          const eScore = richnessScore(e);
          const exScore = richnessScore(existing);
          const eNewerDue = e.due && (!existing.due || e.due > existing.due);
          if (eScore > exScore || (eScore === exScore && eNewerDue)) {
            mergeSubtasks(e, existing);
            const idx = winnerList.indexOf(existing);
            if (idx >= 0) winnerList[idx] = e;
            winnersByScopedKey.set(scopedKey, e);
            if (!isGeneric && namedTitles.get(nt) === existing) namedTitles.set(nt, e);
          } else {
            mergeSubtasks(existing, e);
          }
        }
      }

      // Skip tasks already migrated into native Markdown task files
      const existingKeySet = new Set();
      for (const ex of Array.isArray(existingTasks) ? existingTasks : []) {
        if (!ex || ex.isTaskFeed) continue;
        const nt = normTitle(ex.text);
        if (!nt) continue;
        const ln = String(ex.listName || ex.list || "").toLowerCase().trim();
        existingKeySet.add(`${ln}|${nt}`);
        existingKeySet.add(`*|${nt}`);
      }

      let alreadyPresentSkipped = 0;
      const byList = new Map();
      for (const w of winnerList) {
        const nt = normTitle(w.text);
        const lnKey = w.list.toLowerCase().trim();
        if (existingKeySet.has(`${lnKey}|${nt}`)) {
          alreadyPresentSkipped++;
          continue;
        }
        if (!byList.has(w.list)) byList.set(w.list, []);
        byList.get(w.list).push(w);
      }

      const lists = {};
      let uniqueMigrated = 0;
      for (const [listName, items] of byList.entries()) {
        uniqueMigrated += items.length;
        const safeFile = `${CORE.sanitizeTaskListFileName(listName)}.md`;
        const mdLines = [
          "---",
          "cssclasses:",
          "  - atelier-note",
          "type: task-list",
          `list: ${JSON.stringify(listName)}`,
          "migrated_from: taskfeed",
          "---",
          "",
          `# ${listName}`,
          "",
        ];
        for (const t of items) {
          const line = CORE.buildNativeTaskLine(t);
          if (!line) continue;
          mdLines.push(line);
          for (const sub of t.subtasks || []) {
            mdLines.push(`  - [${sub.done ? "x" : " "}] ${sub.text}`);
          }
        }
        lists[listName] = {
          fileName: safeFile,
          tasks: items,
          markdown: mdLines.join("\n").trimEnd() + "\n",
        };
      }

      return {
        lists,
        totalSource,
        uniqueMigrated,
        duplicatesDropped,
        alreadyPresentSkipped,
      };
    },

    evaluateSavedTaskFilter(task = null, filterSpec = null, todayIso = "") {
      if (!task || typeof task !== "object") return false;
      const spec = filterSpec && typeof filterSpec === "object" ? filterSpec : {};
      const today = isValidIsoDate(todayIso) ? String(todayIso).trim() : new Date().toISOString().slice(0, 10);

      // 1. Priorities
      if (Array.isArray(spec.priorities) && spec.priorities.length > 0) {
        const allowed = new Set(spec.priorities.map((p) => String(p || "").toLowerCase().trim()).filter(Boolean));
        const taskPri = String(task.priority || "").toLowerCase().trim() || "none";
        if (allowed.size > 0 && !allowed.has(taskPri)) return false;
      }

      // 2. Lists
      if (Array.isArray(spec.lists) && spec.lists.length > 0) {
        const allowedLists = new Set(spec.lists.map((l) => String(l || "").toLowerCase().trim()).filter(Boolean));
        const tList = String(task.listName || task.list || task.source || "").toLowerCase().trim();
        if (allowedLists.size > 0 && !allowedLists.has(tList)) return false;
      }

      // 3. Tags
      if (Array.isArray(spec.tags) && spec.tags.length > 0) {
        const wantTags = spec.tags
          .map((t) => String(t || "").replace(/^#+/, "").toLowerCase().trim())
          .filter(Boolean);
        if (wantTags.length > 0) {
          const taskTags = new Set(
            (Array.isArray(task.tags) ? task.tags : [])
              .map((t) => String(t || "").replace(/^#+/, "").toLowerCase().trim())
              .filter(Boolean)
          );
          const requireAll = String(spec.tagMode || "any").toLowerCase() === "all";
          const matched = requireAll ? wantTags.every((t) => taskTags.has(t)) : wantTags.some((t) => taskTags.has(t));
          if (!matched) return false;
        }
      }

      // 4. Due mode ("any" | "today" | "overdue" | "upcoming" | "nodue")
      const dueMode = String(spec.dueMode || "any").toLowerCase().trim();
      const due = String(task.due || "").trim();
      if (dueMode === "today") {
        if (due !== today) return false;
      } else if (dueMode === "overdue") {
        if (!due || due >= today) return false;
      } else if (dueMode === "upcoming") {
        if (!due || due <= today) return false;
      } else if (dueMode === "nodue") {
        if (due) return false;
      }

      // 5. Time-blocked predicate
      if (spec.hasTime === true) {
        if (!task.startTime && !task.timeLabel && !task.time) return false;
      } else if (spec.hasTime === false) {
        if (task.startTime || task.timeLabel || task.time) return false;
      }

      // 6. Recurring predicate
      if (spec.hasRepeat === true) {
        if (!task.recurrence && !task.repeat) return false;
      } else if (spec.hasRepeat === false) {
        if (task.recurrence || task.repeat) return false;
      }

      // 7. Structured & Multi-Token Query (tag:, due:, is:, priority:, folder:, "phrase", -negation, fuzzy)
      const qRaw = String(spec.query || "").trim();
      if (qRaw) {
        if (typeof CORE.matchStructuredQuery === "function") {
          if (!CORE.matchStructuredQuery(qRaw, task, { todayIso: today, kind: "task" })) return false;
        } else {
          const q = qRaw.toLowerCase();
          const hay = [
            task.text || "",
            task.listName || task.list || "",
            task.section || "",
            task.source || "",
            task.due || "",
            ...(Array.isArray(task.tags) ? task.tags.map((t) => `#${t} ${t}`) : []),
          ]
            .join(" ")
            .toLowerCase();
          const terms = q.split(/\s+/).filter(Boolean);
          if (!terms.every((term) => hay.includes(term))) return false;
        }
      }

      return true;
    },

    detectNativeSectionHeadingLevel(markdown = "") {
      const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
      return detectSectionHeadingMeta(lines).hashes;
    },

    // Keep the entire body together, including nested tasks, comments and notes.
    removeNativeSection(markdown, name, renames = new Map()) {
      const eol = markdown.includes("\r\n") ? "\r\n" : "\n";
      const lines = markdown.split(eol);
      const { headings } = detectSectionHeadingMeta(lines);
      const matches = headings.filter(h => h.name.toLowerCase() === name.trim().toLowerCase());
      if (matches.length !== 1) return null;
      const target = matches[0];
      const group = parseNumberedSectionName(target.name)?.groupKey;
      if (group) {
        const peers = headings.filter(h => h !== target && parseNumberedSectionName(h.name)?.groupKey === group);
        // Count the removed heading last so a lone survivor still gets number one.
        const { orderedNames } = CORE.computeRenumberedSections([...peers.map(h => h.name), target.name]);
        peers.forEach((h, i) => {
          if (orderedNames[i] === h.name) return;
          renames.set(h.name, orderedNames[i]);
          lines[h.lineIdx] = lines[h.lineIdx].replace(h.name, () => orderedNames[i]);
        });
      }
      const end = scanMarkdownHeadings(lines).find(h =>
        h.lineIdx > target.lineIdx && h.level <= target.level
      )?.lineIdx ?? lines.length;
      const body = lines.splice(target.lineIdx, end - target.lineIdx).slice(1);
      if (body.some(line => line.trim())) {
        if (body.at(-1).trim()) body.push("");
        lines.splice(headings[0].lineIdx, 0, ...body);
      }
      return lines.join(eol);
    },

    nativeSectionBoundaries(lines) {
      const { level } = detectSectionHeadingMeta(lines);
      return new Map(scanMarkdownHeadings(lines)
        .filter(h => h.level <= level)
        .map(h => [h.lineIdx, h.level === level ? h.name : ""]));
    },

    parseNativeTaskFileSections(markdown = "") {
      const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
      const meta = detectSectionHeadingMeta(lines);
      const sections = [];
      const seen = new Set();
      for (const h of meta.headings) {
        const name = h.name.trim();
        if (!name) continue;
        const k = name.toLowerCase();
        if (!seen.has(k)) {
          seen.add(k);
          sections.push(name);
        }
      }
      return sections;
    },

    insertTaskIntoNativeMarkdown(markdown = "", taskLine = "", sectionName = "") {
      const src = String(markdown || "").replace(/\r\n/g, "\n");
      const cleanLine = String(taskLine || "").trimEnd();
      if (!cleanLine) return src;
      const targetSec = String(sectionName || "").trim();
      const lines = src ? src.split("\n") : [];
      const headings = scanMarkdownHeadings(lines);

      if (targetSec) {
        const matched = findHeadingByName(headings, targetSec);
        if (matched) {
          const nextBoundary = headings.find((h) => h.lineIdx > matched.lineIdx && h.level <= matched.level);
          let ins = nextBoundary ? nextBoundary.lineIdx : lines.length;
          while (ins > matched.lineIdx + 1 && !lines[ins - 1].trim()) ins--;
          lines.splice(ins, 0, cleanLine);
          return lines.join("\n").replace(/\n*$/, "\n");
        }
        // Create new section cleanly at end of file using the file's section heading level
        const hPrefix = detectSectionHeadingMeta(lines).hashes;
        const trimmed = src.trimEnd();
        const prefix = trimmed ? `${trimmed}\n\n` : "";
        return `${prefix}${hPrefix} ${targetSec}\n${cleanLine}\n`;
      }

      // Insert before first section heading so unsectioned tasks stay at top of list
      const secMeta = detectSectionHeadingMeta(lines);
      const firstSecIdx = secMeta.headings.length > 0 ? secMeta.headings[0].lineIdx : -1;
      if (firstSecIdx >= 0) {
        let ins = firstSecIdx;
        while (ins > 0 && !lines[ins - 1].trim()) ins--;
        lines.splice(ins, 0, cleanLine);
        if (ins + 1 < lines.length && lines[ins + 1].trim() !== "") {
          lines.splice(ins + 1, 0, "");
        }
        return lines.join("\n").replace(/\n*$/, "\n");
      }

      const sep = src.endsWith("\n") || src.length === 0 ? "" : "\n";
      return `${src}${sep}${cleanLine}\n`;
    },

    insertTaskLineAtPosition(content = "", taskLine = "", opts = {}) {
      const src = String(content || "").replace(/\r\n/g, "\n");
      const cleanBlock = String(taskLine || "").replace(/\r\n/g, "\n").trimEnd();
      if (!cleanBlock) return src;
      const opt = opts && typeof opts === "object" ? opts : {};
      const targetSec = String(opt.section || "").trim();
      const beforeRaw = opt.beforeLine !== undefined && opt.beforeLine !== null ? opt.beforeLine : opt.beforeTaskLine;
      const afterRaw = opt.afterLine !== undefined && opt.afterLine !== null ? opt.afterLine : opt.afterTaskLine;
      const hasBefore = typeof beforeRaw === "number" && Number.isInteger(beforeRaw) && beforeRaw >= 0;
      const hasAfter = typeof afterRaw === "number" && Number.isInteger(afterRaw) && afterRaw >= 0;
      const atTop = String(opt.position || "").toLowerCase() === "top" || opt.atTop === true;

      if (!src) {
        return targetSec ? `### ${targetSec}\n${cleanBlock}\n` : `${cleanBlock}\n`;
      }

      const insertLines = cleanBlock.split("\n");
      const lines = src.split("\n");
      const contentLineLimit = src.endsWith("\n") ? lines.length - 1 : lines.length;

      if (hasBefore && beforeRaw <= contentLineLimit) {
        lines.splice(beforeRaw, 0, ...insertLines);
        return lines.join("\n").replace(/\n*$/, "\n");
      }

      if (hasAfter && afterRaw < contentLineLimit) {
        let insIdx = afterRaw + 1;
        if (/^\s*[-*]\s*\[.\]\s+/.test(lines[afterRaw] || "")) {
          const blk = CORE.extractTaskBlock(lines, afterRaw);
          if (blk && blk.end > afterRaw) insIdx = blk.end;
        }
        lines.splice(insIdx, 0, ...insertLines);
        return lines.join("\n").replace(/\n*$/, "\n");
      }

      if (atTop) {
        const headings = scanMarkdownHeadings(lines);
        if (targetSec) {
          const matched = findHeadingByName(headings, targetSec);
          if (matched) {
            lines.splice(matched.lineIdx + 1, 0, ...insertLines);
            return lines.join("\n").replace(/\n*$/, "\n");
          }
          return CORE.insertTaskIntoNativeMarkdown(src, cleanBlock, targetSec);
        }

        const secMeta = detectSectionHeadingMeta(lines);
        const firstSecLine = secMeta.headings.length > 0 ? secMeta.headings[0].lineIdx : -1;
        let idx = 0;
        if (lines[0] && lines[0].trim() === "---") {
          for (let i = 1; i < contentLineLimit; i++) {
            if (lines[i].trim() === "---") {
              idx = i + 1;
              break;
            }
          }
        }
        while (idx < contentLineLimit && !lines[idx].trim()) idx++;
        if (idx < contentLineLimit && /^#\s+/.test(lines[idx])) {
          idx++;
          while (idx < contentLineLimit && !lines[idx].trim()) idx++;
        } else if (idx < contentLineLimit && /^##\s+/.test(lines[idx]) && secMeta.level > 2) {
          idx++;
          while (idx < contentLineLimit && !lines[idx].trim()) idx++;
        }
        if (firstSecLine >= 0 && idx === firstSecLine) {
          lines.splice(idx, 0, ...insertLines, "");
        } else {
          lines.splice(idx, 0, ...insertLines);
        }
        return lines.join("\n").replace(/\n*$/, "\n");
      }

      return CORE.insertTaskIntoNativeMarkdown(src, cleanBlock, targetSec);
    },

    moveTaskToSectionInMarkdown(markdown = "", taskLineIdx = -1, targetSectionName = "") {
      const src = String(markdown || "").replace(/\r\n/g, "\n");
      const lines = src.split("\n");
      if (taskLineIdx < 0 || taskLineIdx >= lines.length) return src;
      const blk = CORE.extractTaskBlock(lines, taskLineIdx);
      if (blk.start < 0 || blk.blockLines.length === 0) return src;
      lines.splice(blk.start, blk.blockLines.length);
      const remaining = lines.join("\n").replace(/\n{3,}/g, "\n\n");
      return CORE.insertTaskIntoNativeMarkdown(remaining, blk.blockLines.join("\n"), targetSectionName);
    },

    getSectionColorKey(listId = "", sectionName = "") {
      const l = String(listId || "").trim();
      const s = String(sectionName || "").trim();
      if (!l || !s) return "";
      return `${l}::${s}`;
    },

    orderTaskSections(sections = [], savedOrder = []) {
      const raw = Array.isArray(sections) ? sections.map((x) => String(x || "").trim()).filter(Boolean) : [];
      const order = Array.isArray(savedOrder) ? savedOrder.map((x) => String(x || "").trim()).filter(Boolean) : [];
      const byLower = new Map();
      for (const s of raw) {
        const low = s.toLowerCase();
        if (!byLower.has(low)) byLower.set(low, s);
      }
      const out = [];
      const seen = new Set();
      for (const name of order) {
        const low = name.toLowerCase();
        if (byLower.has(low) && !seen.has(low)) {
          seen.add(low);
          out.push(byLower.get(low));
        }
      }
      for (const s of raw) {
        const low = s.toLowerCase();
        if (!seen.has(low)) {
          seen.add(low);
          out.push(s);
        }
      }
      return out;
    },

    renameSectionInNativeMarkdown(markdown = "", oldName = "", newName = "") {
      const src = String(markdown || "").replace(/\r\n/g, "\n");
      const oldClean = String(oldName || "").replace(/^#+\s*/, "").trim();
      const newClean = String(newName || "").replace(/^#+\s*/, "").trim();
      if (!oldClean || !newClean || oldClean === newClean) {
        return { markdown: src, renamed: false };
      }
      const lines = src.split("\n");
      const headings = scanMarkdownHeadings(lines);
      const matched = findHeadingByName(headings, oldClean);
      if (!matched) {
        return { markdown: src, renamed: false };
      }
      const wasBoldStars = /^\*\*.+\*\*$/.test(matched.name);
      const wasBoldUnder = /^__.+__$/.test(matched.name);
      const hasExplicitWrap = /^\*\*.+\*\*$/.test(newClean) || /^__.+__$/.test(newClean);
      const formattedNew =
        !hasExplicitWrap && wasBoldStars
          ? `**${newClean}**`
          : !hasExplicitWrap && wasBoldUnder
          ? `__${newClean}__`
          : newClean;
      lines[matched.lineIdx] = `${matched.hashes} ${formattedNew}`;
      return { markdown: lines.join("\n"), renamed: true };
    },

    computeRenumberedSections(orderedSectionNames = []) {
      const names = (Array.isArray(orderedSectionNames) ? orderedSectionNames : [])
        .map((x) => String(x || "").trim())
        .filter(Boolean);
      const groupCounts = new Map();
      const parsed = names.map((name) => {
        const info = parseNumberedSectionName(name);
        if (info) {
          groupCounts.set(info.groupKey, (groupCounts.get(info.groupKey) || 0) + 1);
        }
        return { name, info };
      });

      const activeGroups = new Set();
      for (const [k, cnt] of groupCounts.entries()) {
        if (cnt >= 2) activeGroups.add(k);
      }
      if (activeGroups.size === 0) {
        return { orderedNames: names.slice(), renameMap: {}, renumbered: false };
      }

      const seqByGroup = new Map();
      const orderedNames = [];
      const renameMap = {};
      for (const entry of parsed) {
        if (entry.info && activeGroups.has(entry.info.groupKey)) {
          const seq = (seqByGroup.get(entry.info.groupKey) || 0) + 1;
          seqByGroup.set(entry.info.groupKey, seq);
          const nextName = `${entry.info.lead}${seq}${entry.info.sep}${entry.info.rest}`.trim();
          orderedNames.push(nextName);
          if (nextName !== entry.name) {
            renameMap[entry.name] = nextName;
          }
        } else {
          orderedNames.push(entry.name);
        }
      }
      return {
        orderedNames,
        renameMap,
        renumbered: Object.keys(renameMap).length > 0,
      };
    },

    reorderSectionsInNativeMarkdown(markdown = "", orderedSectionNames = [], opts = {}) {
      const src = String(markdown || "").replace(/\r\n/g, "\n");
      const targetOrder = Array.isArray(orderedSectionNames)
        ? orderedSectionNames.map((x) => String(x || "").trim()).filter(Boolean)
        : [];
      const autoRenumber = opts?.autoRenumber !== false;
      if (!src || targetOrder.length === 0) {
        return { markdown: src, content: src, reordered: false, renumbered: false, orderedNames: targetOrder.slice(), renameMap: {} };
      }
      const lines = src.split("\n");
      const allHeadings = scanMarkdownHeadings(lines);
      if (allHeadings.length === 0) {
        return { markdown: src, content: src, reordered: false, renumbered: false, orderedNames: targetOrder.slice(), renameMap: {} };
      }

      const targetLowerSet = new Set(targetOrder.map((n) => n.toLowerCase()));
      const targetBareSet = new Set(targetOrder.map((n) => stripHeadingBold(n).toLowerCase()));
      const matchesTarget = (h) =>
        targetLowerSet.has(h.name.toLowerCase()) || targetBareSet.has(stripHeadingBold(h.name).toLowerCase());

      let matchedHeadings = allHeadings.filter((h) => h.level >= 2 && matchesTarget(h));
      if (matchedHeadings.length === 0) {
        matchedHeadings = allHeadings.filter((h) => matchesTarget(h));
      }

      const matchedLevels = Array.from(new Set(matchedHeadings.map((h) => h.level)));
      let sectionHeadings = [];
      let boundaryLevel = 3;

      if (matchedLevels.length > 1) {
        // Mixed heading levels (e.g. ## 1. A and ### 2. B in the same document)
        boundaryLevel = Math.min(...matchedLevels);
        const firstLine = matchedHeadings[0].lineIdx;
        const lastLine = matchedHeadings[matchedHeadings.length - 1].lineIdx;
        for (const h of allHeadings) {
          if (h.lineIdx < firstLine) continue;
          if (h.lineIdx > lastLine && h.level < boundaryLevel) break;
          if (matchesTarget(h) || h.level === boundaryLevel) {
            sectionHeadings.push(h);
          }
        }
      } else {
        const targetLevel = matchedLevels.length === 1 ? matchedLevels[0] : detectSectionHeadingMeta(lines).level;
        boundaryLevel = targetLevel;
        const anchorHeading =
          matchedHeadings[0] || allHeadings.find((h) => h.level === targetLevel) || null;
        if (!anchorHeading) {
          return { markdown: src, content: src, reordered: false, renumbered: false, orderedNames: targetOrder.slice(), renameMap: {} };
        }
        // Scope to the contiguous section band bounded by parent/higher-level headings (< targetLevel)
        let scopeStart = 0;
        for (const h of allHeadings) {
          if (h.lineIdx < anchorHeading.lineIdx && h.level < targetLevel) {
            scopeStart = h.lineIdx + 1;
          }
        }
        let scopeEnd = lines.length;
        const lastMatchLine = matchedHeadings.length > 0 ? matchedHeadings[matchedHeadings.length - 1].lineIdx : anchorHeading.lineIdx;
        for (const h of allHeadings) {
          if (h.lineIdx > lastMatchLine && h.level < targetLevel) {
            scopeEnd = h.lineIdx;
            break;
          }
        }
        sectionHeadings = allHeadings.filter(
          (h) => h.lineIdx >= scopeStart && h.lineIdx < scopeEnd && h.level === targetLevel
        );
      }

      if (sectionHeadings.length <= 1) {
        const existingNames = sectionHeadings.map((h) => h.name);
        return { markdown: src, content: src, reordered: false, renumbered: false, orderedNames: existingNames, renameMap: {} };
      }

      const firstSecLine = sectionHeadings[0].lineIdx;
      const lastSecHeading = sectionHeadings[sectionHeadings.length - 1];
      const nextTailHeading = allHeadings.find(
        (h) => h.lineIdx > lastSecHeading.lineIdx && h.level < boundaryLevel
      );
      const secRegionEnd = nextTailHeading ? nextTailHeading.lineIdx : lines.length;

      const preamble = lines.slice(0, firstSecLine);
      const tailLines = secRegionEnd < lines.length ? lines.slice(secRegionEnd) : [];

      const secBlocks = [];
      for (let i = 0; i < sectionHeadings.length; i++) {
        const h = sectionHeadings[i];
        const nextLine = i + 1 < sectionHeadings.length ? sectionHeadings[i + 1].lineIdx : secRegionEnd;
        secBlocks.push({
          name: h.name,
          hashes: h.hashes,
          level: h.level,
          lines: lines.slice(h.lineIdx, nextLine),
        });
      }

      // Preserve leading unnumbered intro sections (e.g. ## Overview / ## Map before ## Phase 1) when not in targetOrder
      let splitIdx = 0;
      while (
        splitIdx < secBlocks.length &&
        !matchesTarget(secBlocks[splitIdx]) &&
        !parseNumberedSectionName(secBlocks[splitIdx].name)
      ) {
        splitIdx++;
      }
      const leadingStatic = secBlocks.slice(0, splitIdx);
      const reorderPool = secBlocks.slice(splitIdx);
      if (reorderPool.length <= 1) {
        const existingNames = secBlocks.map((b) => b.name);
        return { markdown: src, content: src, reordered: false, renumbered: false, orderedNames: existingNames, renameMap: {} };
      }

      const byLow = new Map();
      const byBare = new Map();
      for (const b of reorderPool) {
        const low = b.name.toLowerCase();
        const bare = stripHeadingBold(b.name).toLowerCase();
        if (!byLow.has(low)) byLow.set(low, b);
        if (!byBare.has(bare)) byBare.set(bare, b);
      }

      const arranged = [];
      const used = new Set();
      for (const name of targetOrder) {
        const low = name.toLowerCase();
        const bare = stripHeadingBold(name).toLowerCase();
        const found = byLow.get(low) || byBare.get(bare);
        if (found && !used.has(found)) {
          used.add(found);
          arranged.push(found);
        }
      }
      for (const b of reorderPool) {
        if (!used.has(b)) {
          used.add(b);
          arranged.push(b);
        }
      }

      let renameMap = {};
      let renumbered = false;
      if (autoRenumber && typeof CORE.computeRenumberedSections === "function") {
        const renum = CORE.computeRenumberedSections(arranged.map((b) => b.name));
        renameMap = renum.renameMap || {};
        renumbered = Boolean(renum.renumbered);
        for (let i = 0; i < arranged.length; i++) {
          const nextName = renum.orderedNames[i];
          if (nextName && nextName !== arranged[i].name) {
            arranged[i].name = nextName;
            arranged[i].lines[0] = `${arranged[i].hashes} ${nextName}`;
          }
        }
      }

      const finalBlocks = [...leadingStatic, ...arranged];
      const chunks = [];
      const preText = preamble.join("\n").trimEnd();
      if (preText) chunks.push(preText);
      for (const b of finalBlocks) {
        chunks.push(b.lines.join("\n").trimEnd());
      }
      if (tailLines.length > 0) {
        const tailText = tailLines.join("\n").trimEnd();
        if (tailText) chunks.push(tailText);
      }
      const nextMd = chunks.join("\n\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
      const finalOrderedNames = arranged.map((b) => b.name);
      return {
        markdown: nextMd,
        content: nextMd,
        reordered: nextMd !== src,
        renumbered,
        orderedNames: finalOrderedNames,
        renameMap,
      };
    },

    deleteSectionFromNativeMarkdown(markdown = "", sectionName = "") {
      const src = String(markdown || "").replace(/\r\n/g, "\n");
      const target = String(sectionName || "").replace(/^#+\s*/, "").trim();
      if (!src || !target) return { markdown: src, removed: false };
      const lines = src.split("\n");
      const headings = scanMarkdownHeadings(lines);
      const matched = findHeadingByName(headings, target);
      if (!matched) return { markdown: src, removed: false };
      lines.splice(matched.lineIdx, 1);
      const nextMd = lines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n";
      return { markdown: nextMd, removed: true };
    },

    extractTaskBlock(lines = [], parentLineIdx = 0) {
      const arr = Array.isArray(lines) ? lines : [];
      if (parentLineIdx < 0 || parentLineIdx >= arr.length) {
        return _baseExtractTaskBlock ? _baseExtractTaskBlock(arr, parentLineIdx) : { start: -1, end: -1, blockLines: [] };
      }
      const parentRaw = arr[parentLineIdx] || "";
      const parentIndentM = parentRaw.match(/^(\s*)/);
      const parentIndentLen = (parentIndentM ? parentIndentM[1] : "").replace(/\t/g, "  ").length;
      let end = parentLineIdx + 1;
      while (end < arr.length) {
        const line = arr[end];
        const m = line.match(/^(\s*)(?:[-*]\s*\[.\]\s+|>\s?)/);
        if (!m) break;
        const indLen = m[1].replace(/\t/g, "  ").length;
        if (indLen <= parentIndentLen) break;
        end++;
      }
      return { start: parentLineIdx, end, blockLines: arr.slice(parentLineIdx, end) };
    },

    extractTaskNoteFromMarkdown(markdown = "", taskLineIdx = -1) {
      const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
      if (taskLineIdx < 0 || taskLineIdx >= lines.length) return "";
      const parentRaw = lines[taskLineIdx] || "";
      const parentIndentLen = ((parentRaw.match(/^(\s*)/) || ["", ""])[1]).replace(/\t/g, "  ").length;
      const noteLines = [];
      for (let i = taskLineIdx + 1; i < lines.length; i++) {
        const ln = lines[i];
        const noteM = ln.match(/^(\s+)>\s?(.*)$/);
        if (noteM) {
          const indLen = noteM[1].replace(/\t/g, "  ").length;
          if (indLen > parentIndentLen) {
            noteLines.push(noteM[2]);
            continue;
          }
          break;
        }
        const subM = ln.match(/^(\s+)[-*]\s*\[.\]\s+/);
        if (subM && subM[1].replace(/\t/g, "  ").length > parentIndentLen) {
          // Stop collecting contiguous notes once subtasks start (keep note block cleanly above subtasks)
          break;
        }
        break;
      }
      return noteLines.join("\n").trim();
    },

    extractAllTaskNotesFromMarkdown(markdown = "") {
      const lines = String(markdown || "").replace(/\r\n/g, "\n").split("\n");
      const out = {};
      for (let i = 0; i < lines.length; i++) {
        const tm = lines[i].match(/^(\s*)[-*]\s*\[.\]\s+/);
        if (!tm) continue;
        const parentIndentLen = (tm[1] || "").replace(/\t/g, "  ").length;
        if (parentIndentLen >= 2) continue;
        const note = CORE.extractTaskNoteFromMarkdown(markdown, i);
        if (note) out[i] = note;
      }
      return out;
    },

    upsertTaskNoteInMarkdown(markdown = "", taskLineIdx = -1, noteText = "") {
      const src = String(markdown || "").replace(/\r\n/g, "\n");
      const lines = src.split("\n");
      if (taskLineIdx < 0 || taskLineIdx >= lines.length) return src;
      const parentRaw = lines[taskLineIdx] || "";
      const parentIndent = (parentRaw.match(/^(\s*)/) || ["", ""])[1];
      const parentIndentLen = parentIndent.replace(/\t/g, "  ").length;
      const notePrefix = `${parentIndent}  > `;

      let noteEnd = taskLineIdx + 1;
      while (noteEnd < lines.length) {
        const noteM = lines[noteEnd].match(/^(\s+)>\s?(.*)$/);
        if (!noteM) break;
        if (noteM[1].replace(/\t/g, "  ").length <= parentIndentLen) break;
        noteEnd++;
      }

      const cleanNote = String(noteText || "").replace(/\r\n/g, "\n").trim();
      const formattedNoteLines = cleanNote
        ? cleanNote.split("\n").map((l) => (l.trim() ? `${notePrefix}${l.trimEnd()}` : `${parentIndent}  >`))
        : [];

      const nextLines = [...lines.slice(0, taskLineIdx + 1), ...formattedNoteLines, ...lines.slice(noteEnd)];
      return nextLines.join("\n");
    },

    buildNativeTaskBlock(taskObj = {}) {
      const mainLine = CORE.buildNativeTaskLine(taskObj);
      if (!mainLine) return "";
      const cleanNote = String(taskObj.note || taskObj.description || "").replace(/\r\n/g, "\n").trim();
      if (!cleanNote) return mainLine;
      const noteLines = cleanNote.split("\n").map((l) => (l.trim() ? `  > ${l.trimEnd()}` : "  >"));
      return [mainLine, ...noteLines].join("\n");
    },

    buildCalendarEventMarkdownLine(opts = {}) {
      const date = String(opts.date || "").trim();
      const title = String(opts.title || "").replace(/\s+/g, " ").trim();
      if (!isValidIsoDate(date) || !title) return "";
      const start = String(opts.startTime || opts.start || "").trim();
      const end = String(opts.endTime || opts.end || "").trim();
      const timeRange = start ? (end ? `${start}-${end}` : start) : "All day";
      const reminderMin = Number(opts.reminderMin);
      const calName = String(opts.calendar || "").trim();
      const metaBits = [];
      if (calName) metaBits.push(calName);
      if (Number.isFinite(reminderMin) && reminderMin > 0) metaBits.push(`${Math.round(reminderMin)}m alert`);
      const suffix = metaBits.length > 0 ? ` _(${metaBits.join(" · ")})_` : "";
      const col = typeof CORE.normalizeTaskColor === "function" ? CORE.normalizeTaskColor(opts.color || "") : "";
      const colorTok = col ? ` [color::${col}]` : "";
      const hrefClean = String(opts.caldavHref || opts.href || "").replace(/%/g, "").trim();
      const hrefTok = hrefClean ? ` %%caldav:${hrefClean}%%` : "";
      return `- \`${date}\` | **${timeRange}** | ${title}${suffix}${colorTok}${hrefTok}`;
    },

    formatDeadlineCountdown(deadlineIso = "", todayIso = "") {
      if (!isValidIsoDate(deadlineIso)) return null;
      const today = isValidIsoDate(todayIso) ? String(todayIso).trim() : new Date().toISOString().slice(0, 10);
      const dlDt = parseUtcIso(deadlineIso);
      const tDt = parseUtcIso(today);
      if (!dlDt || !tDt) return null;
      const diffDays = Math.round((dlDt.getTime() - tDt.getTime()) / 86400000);
      if (diffDays < 0) {
        return { label: `Overdue ${Math.abs(diffDays)}d`, daysDelta: diffDays, urgency: "overdue" };
      }
      if (diffDays === 0) {
        return { label: "Due today", daysDelta: 0, urgency: "today" };
      }
      if (diffDays === 1) {
        return { label: "1d left", daysDelta: 1, urgency: "soon" };
      }
      if (diffDays <= 3) {
        return { label: `${diffDays}d left`, daysDelta: diffDays, urgency: "soon" };
      }
      return { label: `${diffDays}d left`, daysDelta: diffDays, urgency: "calm" };
    },

    deleteTaskFeedListSection(taskfeedMd = "", listName = "") {
      const src = String(taskfeedMd || "").replace(/\r\n/g, "\n");
      const target = String(listName || "").trim();
      if (!src || !target) return { markdown: src, removedCount: 0, removedSection: false };
      const targetLower = target.toLowerCase();
      const lines = src.split("\n");
      const keep = [];
      let skipping = false;
      let removedSection = false;
      let removedCount = 0;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const h2 = line.match(/^##\s+(.+?)(?:\s*\(\d+\))?\s*$/);
        if (h2) {
          const secName = h2[1].trim().toLowerCase();
          if (secName === targetLower) {
            skipping = true;
            removedSection = true;
            continue;
          }
          skipping = false;
          keep.push(line);
          continue;
        }
        if (skipping) {
          if (/^\s*[-*]\s*\[.\]\s+/.test(line)) removedCount++;
          continue;
        }
        // Also strip any stray top-level task line tagged with [list::<target>] outside that section
        const listM = line.match(/\[list::\s*([^\]]+)\]/i);
        if (listM && listM[1].trim().toLowerCase() === targetLower && /^[-*]\s*\[.\]\s+/.test(line)) {
          const blk = CORE.extractTaskBlock(lines, i);
          removedCount += 1;
          i = Math.max(i, blk.end - 1);
          continue;
        }
        keep.push(line);
      }

      let nextMd = keep.join("\n").replace(/\n{3,}/g, "\n\n").replace(/\n*$/, "\n");
      // Refresh frontmatter task count if present
      const remainingTasks = (nextMd.match(/^[-*]\s*\[ \]\s+/gm) || []).length;
      const remainingLists = (nextMd.match(/^##\s+/gm) || []).length;
      if (/^status:\s*"\d+\s+tasks"/m.test(nextMd)) {
        nextMd = nextMd.replace(/^status:\s*"\d+\s+tasks"/m, `status: "${remainingTasks} tasks"`);
      }
      if (/^summary:\s*"\d+\s+tasks\s+across\s+\d+\s+lists/m.test(nextMd)) {
        nextMd = nextMd.replace(
          /^summary:\s*"\d+\s+tasks\s+across\s+\d+\s+lists/m,
          `summary: "${remainingTasks} tasks across ${remainingLists} lists`
        );
      }
      return { markdown: nextMd, removedCount, removedSection };
    },

    renameTaskFeedListSection(taskfeedMd = "", oldName = "", newName = "") {
      const src = String(taskfeedMd || "").replace(/\r\n/g, "\n");
      const oldClean = String(oldName || "").trim();
      const newClean = String(newName || "").replace(/[\[\]]/g, "").trim();
      if (!src || !oldClean || !newClean || oldClean === newClean) {
        return { markdown: src, renamedCount: 0, renamedSection: false };
      }
      const oldLower = oldClean.toLowerCase();
      const lines = src.split("\n");
      let renamedSection = false;
      let renamedCount = 0;

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const h2 = line.match(/^##\s+(.+?)(\s*\(\d+\))?\s*$/);
        if (h2 && h2[1].trim().toLowerCase() === oldLower) {
          lines[i] = `## ${newClean}${h2[2] || ""}`;
          renamedSection = true;
          continue;
        }
        const listRe = new RegExp(`\\[list::\\s*${escapeRegex(oldClean)}\\s*\\]`, "gi");
        if (listRe.test(line)) {
          lines[i] = line.replace(listRe, `[list::${newClean}]`);
          renamedCount++;
        }
      }
      return { markdown: lines.join("\n"), renamedCount, renamedSection };
    },

    /* ==========================================================================
       WAVE 14 TASK POWER HELPERS — Pinning, Media Attachments, Duplicate,
       Copy Formatting, Convert-to-Note & Project Deadline Badges
       ========================================================================== */
    partitionPinnedTasks(tasks = []) {
      const pinned = [];
      const regular = [];
      for (const t of Array.isArray(tasks) ? tasks : []) {
        if (!t) continue;
        if (t.pinned) pinned.push(t);
        else regular.push(t);
      }
      return { pinned, regular };
    },

    classifyTaskAttachmentKind(filePath = "") {
      const clean = String(filePath || "").split("|")[0].split("#")[0].trim();
      const dot = clean.lastIndexOf(".");
      const ext = dot > 0 ? clean.slice(dot + 1).toLowerCase() : "";
      if (/^(png|jpe?g|webp|gif|avif|svg|bmp|heic)$/i.test(ext)) return "image";
      if (/^(mp4|mov|webm|m4v|mkv)$/i.test(ext)) return "video";
      if (/^(mp3|wav|m4a|ogg|flac|aac)$/i.test(ext)) return "audio";
      if (ext === "pdf") return "pdf";
      return "file";
    },

    extractTaskAttachmentsFromNote(noteText = "") {
      const raw = String(noteText || "").replace(/\r\n/g, "\n");
      if (!raw.trim()) return { cleanNote: "", attachments: [] };
      const lines = raw.split("\n");
      const keptNoteLines = [];
      const attachments = [];
      const seen = new Set();

      const registerEmbed = (rawEmbed, inner) => {
        const target = String(inner || "").split("|")[0].split("#")[0].trim();
        if (!target) return;
        const lk = target.toLowerCase();
        if (seen.has(lk)) return;
        seen.add(lk);
        const name = target.split("/").pop() || target;
        const dot = name.lastIndexOf(".");
        const ext = dot > 0 ? name.slice(dot + 1).toLowerCase() : "";
        attachments.push({
          raw: rawEmbed,
          target,
          name,
          ext,
          kind: CORE.classifyTaskAttachmentKind(target),
        });
      };

      for (const ln of lines) {
        const trimmed = ln.trim();
        const standaloneM = trimmed.match(/^!\[\[([^\]]+)\]\]$/);
        if (standaloneM) {
          registerEmbed(standaloneM[0], standaloneM[1]);
          continue;
        }
        const inlineMatches = ln.match(/!\[\[([^\]]+)\]\]/g) || [];
        for (const m of inlineMatches) {
          const im = m.match(/^!\[\[([^\]]+)\]\]$/);
          if (im) registerEmbed(m, im[1]);
        }
        keptNoteLines.push(ln);
      }

      return {
        cleanNote: keptNoteLines.join("\n").trim(),
        attachments,
      };
    },

    mergeTaskNoteAndAttachments(cleanNote = "", attachments = []) {
      const notePart = String(cleanNote || "").replace(/\r\n/g, "\n").trim();
      const attLines = [];
      const seen = new Set();
      for (const item of Array.isArray(attachments) ? attachments : []) {
        const target = typeof item === "string" ? item.trim() : String(item?.target || "").trim();
        if (!target) continue;
        const lk = target.toLowerCase();
        if (seen.has(lk)) continue;
        seen.add(lk);
        const embed = `![[${target}]]`;
        if (notePart.toLowerCase().includes(embed.toLowerCase())) continue;
        attLines.push(embed);
      }
      if (!notePart && attLines.length === 0) return "";
      if (!notePart) return attLines.join("\n");
      if (attLines.length === 0) return notePart;
      return `${notePart}\n${attLines.join("\n")}`;
    },

    appendTaskAttachmentInMarkdown(markdown = "", taskLineIdx = -1, attachmentPath = "") {
      const target = String(attachmentPath || "").replace(/\\/g, "/").replace(/^\/+/, "").trim();
      if (!target) return String(markdown || "");
      const existingNote = CORE.extractTaskNoteFromMarkdown(markdown, taskLineIdx);
      const { cleanNote, attachments } = CORE.extractTaskAttachmentsFromNote(existingNote);
      if (attachments.some((a) => a.target.toLowerCase() === target.toLowerCase())) {
        return String(markdown || "");
      }
      const combined = CORE.mergeTaskNoteAndAttachments(cleanNote, [...attachments, target]);
      return CORE.upsertTaskNoteInMarkdown(markdown, taskLineIdx, combined);
    },

    removeTaskAttachmentInMarkdown(markdown = "", taskLineIdx = -1, attachmentPath = "") {
      const target = String(attachmentPath || "").replace(/\\/g, "/").replace(/^\/+/, "").trim().toLowerCase();
      if (!target) return String(markdown || "");
      const existingNote = CORE.extractTaskNoteFromMarkdown(markdown, taskLineIdx);
      const { cleanNote, attachments } = CORE.extractTaskAttachmentsFromNote(existingNote);
      const kept = attachments.filter((a) => a.target.toLowerCase() !== target);
      if (kept.length === attachments.length) return String(markdown || "");
      const combined = CORE.mergeTaskNoteAndAttachments(cleanNote, kept);
      return CORE.upsertTaskNoteInMarkdown(markdown, taskLineIdx, combined);
    },

    duplicateTaskBlockInMarkdown(markdown = "", taskLineIdx = -1, todayIso = "") {
      const src = String(markdown || "").replace(/\r\n/g, "\n");
      const lines = src.split("\n");
      if (taskLineIdx < 0 || taskLineIdx >= lines.length) {
        return { markdown: src, insertedLineIdx: -1, blockLines: [] };
      }
      const blk = CORE.extractTaskBlock(lines, taskLineIdx);
      if (blk.start < 0 || blk.blockLines.length === 0) {
        return { markdown: src, insertedLineIdx: -1, blockLines: [] };
      }
      const today = isValidIsoDate(todayIso) ? String(todayIso).trim() : "";
      const cloned = blk.blockLines.map((ln, i) => {
        const noCaldav = String(ln || "")
          .replace(/\s*%%caldav:[^%]+%%/gi, "")
          .replace(/\s*\[completion::\d{4}-\d{2}-\d{2}\]/gi, "")
          .trimEnd();
        if (i === 0) {
          let first = noCaldav.replace(/^(\s*[-*]\s*)\[.\]/, "$1[ ]");
          first = CORE.updateTaskLine(first, {
            pinned: false,
            ...(today ? { created: today } : {}),
            updated: "",
          });
          return first;
        }
        return noCaldav;
      });
      lines.splice(blk.end, 0, ...cloned);
      return {
        markdown: lines.join("\n"),
        insertedLineIdx: blk.end,
        blockLines: cloned,
      };
    },

    formatTaskBlockForClipboard(blockLines = []) {
      const arr = Array.isArray(blockLines)
        ? blockLines
        : String(blockLines || "").replace(/\r\n/g, "\n").split("\n");
      return arr
        .map((ln) =>
          String(ln || "")
            .replace(/\s*%%caldav:[^%]+%%/gi, "")
            .replace(/\s{2,}/g, (m, offset) => (offset === 0 ? m : " "))
            .trimEnd()
        )
        .filter((ln, idx, all) => ln.trim().length > 0 || (idx > 0 && idx < all.length - 1))
        .join("\n")
        .trim();
    },

    linkTaskToNoteInLine(rawLine = "", noteTitle = "") {
      const orig = String(rawLine || "");
      const cleanTitle = String(noteTitle || "").replace(/[\[\]|#]/g, "").trim();
      if (!orig || !cleanTitle) return orig;
      const wiki = `[[${cleanTitle}]]`;
      if (orig.toLowerCase().includes(wiki.toLowerCase())) return orig;
      const prefixM = orig.match(/^(\s*[-*]\s*\[.\]\s*)/);
      if (!prefixM) return `${orig.trimEnd()} ${wiki}`;
      const prefix = prefixM[1];
      const rest = orig.slice(prefix.length);
      // Insert right before first inline field [key::...], trailing #tag, or %%comment%%
      const splitM = rest.match(/(\s+\[[^\]]+::[^\]]*\]|\s+#[^\s#.,;:!?()[\]{}"']+|\s+%%)/);
      if (splitM && typeof splitM.index === "number") {
        const head = rest.slice(0, splitM.index).trimEnd();
        const tail = rest.slice(splitM.index);
        return `${prefix}${head} ${wiki}${tail}`.trimEnd();
      }
      return `${orig.trimEnd()} ${wiki}`;
    },

    buildTaskConvertedNoteMarkdown(task = {}, opts = {}) {
      const t = task && typeof task === "object" ? task : {};
      const today = isValidIsoDate(opts.todayIso) ? String(opts.todayIso).trim() : new Date().toISOString().slice(0, 10);
      const rawTitle = String(t.text || "Untitled Task")
        .replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, a, b) => (b || a || "").trim())
        .replace(/\s+/g, " ")
        .trim();
      const title = rawTitle || "Untitled Task";
      const safeFileBase = CORE.sanitizeTaskListFileName(title).slice(0, 96).trim() || "Task Note";
      const fileName = `${safeFileBase}.md`;

      const { cleanNote, attachments } = CORE.extractTaskAttachmentsFromNote(opts.note || t.note || "");
      const extraAtts = Array.isArray(opts.attachments) ? opts.attachments : [];
      const mergedAtts = [];
      const seenAtt = new Set();
      for (const a of [...attachments, ...extraAtts]) {
        const tgt = typeof a === "string" ? a.trim() : String(a?.target || "").trim();
        if (!tgt || seenAtt.has(tgt.toLowerCase())) continue;
        seenAtt.add(tgt.toLowerCase());
        mergedAtts.push(tgt);
      }

      const cleanTags = CORE.normalizeObsidianTags(t.tags || []).filter((x) => x.toLowerCase() !== "taskfeed");
      const fmLines = [
        "---",
        "cssclasses:",
        "  - atelier-note",
        "type: note",
        `created: "${today}"`,
        `source_task: ${JSON.stringify(title)}`,
      ];
      if (t.listName) fmLines.push(`project: ${JSON.stringify(String(t.listName).trim())}`);
      if (t.due && isValidIsoDate(t.due)) fmLines.push(`due: "${t.due}"`);
      if (t.deadline && isValidIsoDate(t.deadline)) fmLines.push(`deadline: "${t.deadline}"`);
      if (t.priority) fmLines.push(`priority: "${String(t.priority).trim().toLowerCase()}"`);
      if (cleanTags.length > 0) {
        fmLines.push("tags:");
        for (const tg of cleanTags) fmLines.push(`  - ${tg}`);
      }
      fmLines.push("---", "", `# ${title}`, "");

      const metaBits = [];
      if (t.listName) metaBits.push(`**List:** ${t.listName}`);
      if (t.due) metaBits.push(`**Due:** ${t.due}`);
      if (t.deadline) metaBits.push(`**Deadline:** ${t.deadline}`);
      if (t.priority) metaBits.push(`**Priority:** ${t.priority.toUpperCase()}`);
      if (metaBits.length > 0) {
        fmLines.push(`> ${metaBits.join(" · ")}`, "");
      }

      if (cleanNote) {
        fmLines.push("## Notes", "", cleanNote, "");
      }

      const subs = Array.isArray(t.subtasks) ? t.subtasks : [];
      if (subs.length > 0) {
        fmLines.push("## Subtasks", "");
        for (const sub of subs) {
          if (!sub || !sub.text) continue;
          fmLines.push(`- [${sub.done ? "x" : " "}] ${String(sub.text).trim()}`);
        }
        fmLines.push("");
      }

      if (mergedAtts.length > 0) {
        fmLines.push("## Attachments", "");
        for (const att of mergedAtts) {
          fmLines.push(`![[${att}]]`);
        }
        fmLines.push("");
      }

      return {
        fileName,
        title: safeFileBase,
        markdown: fmLines.join("\n").replace(/\n{3,}/g, "\n\n").trimEnd() + "\n",
      };
    },

    formatProjectDeadlineBadge(deadlineIso = "", todayIso = "") {
      const info = CORE.formatDeadlineCountdown(deadlineIso, todayIso);
      if (!info) return null;
      const dt = parseUtcIso(deadlineIso);
      const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
      const shortDate = dt ? `${months[dt.getUTCMonth()]} ${dt.getUTCDate()}` : deadlineIso;
      let deltaTxt = "";
      let compactLabel = "";
      if (info.daysDelta < 0) {
        deltaTxt = `${Math.abs(info.daysDelta)}d overdue`;
        compactLabel = `-${Math.abs(info.daysDelta)}d`;
      } else if (info.daysDelta === 0) {
        deltaTxt = "Today";
        compactLabel = "Today";
      } else {
        deltaTxt = `${info.daysDelta}d`;
        compactLabel = `${info.daysDelta}d`;
      }
      return {
        shortDate,
        daysDelta: info.daysDelta,
        urgency: info.urgency,
        label: `${shortDate} · ${deltaTxt}`,
        compactLabel,
        deadlineIso: String(deadlineIso).trim(),
      };
    },

    /**
     * Pure single-source-of-truth resolver for Tasks view capabilities & grouping plan.
     * Ensures View ⋯ never surfaces dead/no-op Display controls (e.g. Grouping on 1-bucket Inbox/Today,
     * or Board on empty/single-day views) and drives both List grouping and smart Board columns.
     */
    /**
     * Calendar events shaped for the Today / Upcoming task lists.
     * Returns [{ iso, events: [{ ev, title, isAllDay, startMin, endMin, isPast, isNow, timeLabel }] }], chronological.
     */
    agendaEventsForTaskList(eventsByDate = {}, opts = {}) {
      const todayStr = String(opts.todayStr || "").slice(0, 10);
      if (!todayStr || !eventsByDate || typeof eventsByDate !== "object") return [];
      const filter = opts.filter === "upcoming" ? "upcoming" : "today";
      const horizon = Math.max(1, Math.min(60, Number(opts.horizonDays) || 14));
      const nowMin = Number.isFinite(opts.nowMin) ? opts.nowMin : -1;
      const toMin = (t) => {
        const m = String(t || "").match(/^(\d{1,2}):(\d{2})/);
        return m ? Number(m[1]) * 60 + Number(m[2]) : -1;
      };
      const addDays = (iso, n) => {
        const d = new Date(`${iso}T12:00:00`);
        d.setDate(d.getDate() + n);
        const p2 = (x) => String(x).padStart(2, "0");
        return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
      };
      const dates = filter === "today" ? [todayStr] : Array.from({ length: horizon }, (_, i) => addDays(todayStr, i + 1));
      const out = [];
      for (const iso of dates) {
        const list = Array.isArray(eventsByDate[iso]) ? eventsByDate[iso] : [];
        const seen = new Set();
        const rows = [];
        for (const ev of list) {
          if (!ev) continue;
          const title = String(ev.cleanTitle || ev.title || "").replace(/\s*_\([^)]*\)_\s*$/, "").trim();
          if (!title) continue;
          const isAllDay = /^all\s*day$/i.test(String(ev.time || "").trim()) || !ev.startTime && toMin(ev.time) < 0;
          const startMin = isAllDay ? -1 : toMin(ev.startTime || ev.time);
          let endMin = isAllDay ? -1 : toMin(ev.endTime);
          if (!isAllDay && endMin < 0 && startMin >= 0) endMin = startMin + 60;
          const key = `${startMin}|${title.toLowerCase()}`;
          if (seen.has(key)) continue;
          seen.add(key);
          const isToday = iso === todayStr;
          rows.push({
            ev,
            title,
            isAllDay,
            startMin,
            endMin,
            isPast: isToday && !isAllDay && nowMin >= 0 && endMin >= 0 && endMin <= nowMin,
            isNow: isToday && !isAllDay && nowMin >= 0 && startMin <= nowMin && endMin > nowMin,
          });
        }
        if (!rows.length) continue;
        rows.sort((a, b) => (a.isAllDay === b.isAllDay ? a.startMin - b.startMin || a.title.localeCompare(b.title) : a.isAllDay ? -1 : 1));
        out.push({ iso, events: rows });
      }
      return out;
    },

    resolveTasksViewPlan(ctx = {}) {
      const filter = String(ctx.filter || "today");
      const activeListName = String(ctx.activeListName || "").trim();
      const activeListSections = Array.isArray(ctx.activeListSections) ? ctx.activeListSections.filter(Boolean) : [];
      const shownTasks = Array.isArray(ctx.shownTasks) ? ctx.shownTasks : [];
      const totalVisibleCount = Number.isFinite(ctx.totalVisibleCount) ? ctx.totalVisibleCount : shownTasks.length;
      const searchQuery = String(ctx.searchQuery || "").trim();
      const todayStr = String(ctx.todayStr || "").trim();
      const dateFormat = String(ctx.dateFormat || "MMM D");
      const isInbox = Boolean(activeListName && activeListName.toLowerCase() === "inbox");

      // Upcoming chronological date buckets (used for both List date groups and Upcoming Board columns)
      const upcomingDateGroups = [];
      if (filter === "upcoming" && shownTasks.length > 0) {
        const byDate = new Map();
        const fmt = dateFormat === "MMM D" ? "ddd, MMM D" : dateFormat;
        for (const t of shownTasks) {
          const iso = String(t?.due || "").trim().slice(0, 10);
          const key = iso || "__later__";
          if (!byDate.has(key)) {
            const label = iso ? CORE.formatDateDisplay(iso, fmt, todayStr) : "Later";
            byDate.set(key, { key, id: key, dueTarget: iso, label, items: [] });
          }
          byDate.get(key).items.push(t);
        }
        for (const grp of byDate.values()) upcomingDateGroups.push(grp);
      }

      // Urgency groups (with Things 3 "This Evening" extraction inside Today)
      let urgencyGroups = [];
      if (!searchQuery && filter !== "overdue" && filter !== "upcoming" && shownTasks.length > 0) {
        urgencyGroups = CORE.groupTasksByUrgency(shownTasks, todayStr).map((g) => ({
          ...g,
          items: Array.isArray(g.items) ? g.items.slice() : [],
        }));
        if (filter === "today") {
          const eveningItems = [];
          for (const g of urgencyGroups) {
            const kept = [];
            for (const item of g.items) {
              if (item.isEvening || item.slot === "evening") eveningItems.push(item);
              else kept.push(item);
            }
            g.items = kept;
          }
          urgencyGroups = urgencyGroups.filter((g) => g.items.length > 0);
          if (eveningItems.length > 0) {
            urgencyGroups.push({
              key: "evening",
              id: "evening",
              label: "This Evening",
              urgent: false,
              isEvening: true,
              items: eveningItems,
            });
          }
        }
      }

      const crossViewSections =
        !searchQuery && shownTasks.length > 0
          ? Array.from(new Set(shownTasks.map((t) => String(t?.section || "").trim()).filter(Boolean)))
          : [];

      // Determine whether Grouped vs Flat actually changes the rendered List UI
      let groupKind = "none";
      if (!searchQuery && activeListName && activeListSections.length > 0) {
        groupKind = "sections";
      } else if (!searchQuery && filter === "upcoming" && upcomingDateGroups.length > 1) {
        groupKind = "upcoming-dates";
      } else if (!searchQuery && filter !== "overdue" && filter !== "upcoming" && shownTasks.length > 0) {
        if (urgencyGroups.length <= 1 && crossViewSections.length > 0) {
          groupKind = "cross-sections";
        } else if (
          urgencyGroups.length > 1 ||
          (filter === "today" &&
            urgencyGroups.length === 1 &&
            (Boolean(urgencyGroups[0]?.urgent) || Boolean(urgencyGroups[0]?.isEvening)))
        ) {
          groupKind = "urgency";
        }
      }
      const canGroup = groupKind !== "none";

      // Determine smart Board capability and column strategy
      let canBoard = false;
      let boardKind = "none";
      if (!searchQuery) {
        if (filter === "overdue" || filter === "someday" || filter === "today") {
          canBoard = false;
        } else if (filter === "upcoming") {
          if (upcomingDateGroups.length >= 2) {
            canBoard = true;
            boardKind = "upcoming-dates";
          }
        } else if (isInbox) {
          if (activeListSections.length > 0) {
            canBoard = true;
            boardKind = "sections";
          }
        } else if (activeListName) {
          if (totalVisibleCount > 0 || activeListSections.length > 0) {
            canBoard = true;
            boardKind = "sections";
          }
        } else if (totalVisibleCount > 0) {
          canBoard = true;
          boardKind = "urgency";
        }
      }

      const canDensity = totalVisibleCount > 0;

      return {
        canBoard,
        boardKind,
        canGroup,
        groupKind,
        canDensity,
        isInbox,
        urgencyGroups,
        upcomingDateGroups,
        crossViewSections,
      };
    },
  });
})();
