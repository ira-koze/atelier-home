const CORE = {
  normalizeTitle,
  STAGE_RANK,

  /* ==========================================================================
     OBSIDIAN TAG HYGIENE — Canonical Validation, Sanitization & YAML Repair
     ========================================================================== */
  isValidObsidianTag(raw) {
    const s = String(raw ?? "").trim();
    if (!s || s.startsWith("#")) return false;
    if (/\s/.test(s)) return false;
    if (s.startsWith("/") || s.endsWith("/") || s.includes("//")) return false;
    // Obsidian allows Unicode letters/marks/digits, _, -, /, and emoji pictographs (+ FE0F/ZWJ)
    if (!/^[\p{L}\p{M}\p{N}_\-\/\p{Extended_Pictographic}\uFE0F\u200D]+$/u.test(s)) return false;
    // Obsidian requires at least one non-numerical character (pure digits / digit-slashes are invalid)
    if (/^[0-9/]+$/.test(s)) return false;
    return true;
  },

  classifyInvalidTagReason(raw) {
    const s = String(raw ?? "").trim();
    if (!s) return "empty";
    if (s.startsWith("#")) return "leading-#";
    if (/\s/.test(s)) return "spaces";
    if (s.startsWith("/") || s.endsWith("/") || s.includes("//")) return "slash-syntax";
    if (/^[0-9/]+$/.test(s)) return "numeric-only";
    if (!CORE.isValidObsidianTag(s)) return "punctuation";
    return "";
  },

  sanitizeObsidianTag(raw, opts = {}) {
    let s = String(raw ?? "").trim();
    if (!s) return "";
    // Strip leading # characters and wrapping quotes
    s = s.replace(/^#+/, "").replace(/^["']+|["']+$/g, "").trim();
    if (!s) return "";
    // Drop apostrophes inside words ("creator's gear" -> "creators-gear")
    s = s.replace(/['’]/g, "");
    // Clean underscores adjacent to spaces ("sony_ a7cii" / "a _ b" -> hyphen) while keeping snake_case
    s = s.replace(/\s*_\s+/g, "-").replace(/\s+_\s*/g, "-");
    // Normalize slashes with surrounding spaces ("gear / sony a7cii" -> "gear/sony a7cii")
    s = s.replace(/\s*\/+\s*/g, "/");
    // Replace whitespace and disallowed punctuation with hyphens
    const allowEmoji = opts.allowEmoji !== false;
    const allowedRe = allowEmoji
      ? /[^\p{L}\p{M}\p{N}_\-\/\p{Extended_Pictographic}\uFE0F\u200D]+/gu
      : /[^\p{L}\p{M}\p{N}_\-\/]+/gu;
    s = s.replace(/\s+/g, "-").replace(allowedRe, "-");
    // Collapse duplicate hyphens and trim leading/trailing hyphens on each nested segment
    const segments = s
      .split("/")
      .map((seg) => seg.replace(/-{2,}/g, "-").replace(/^-+|-+$/g, ""))
      .filter(Boolean);
    s = segments.join("/");
    if (!s) return "";
    if (opts.lowercase) s = s.toLowerCase();
    // Reject purely numeric tags unless an explicit numericPrefix (e.g. "tag-") is requested
    if (/^[0-9/]+$/.test(s)) {
      const prefix = typeof opts.numericPrefix === "string" ? opts.numericPrefix : "";
      if (!prefix) return "";
      s = `${prefix}${s}`;
    }
    return CORE.isValidObsidianTag(s) ? s : "";
  },

  normalizeObsidianTags(input, opts = {}) {
    let rawItems = [];
    if (Array.isArray(input)) {
      rawItems = input;
    } else if (typeof input === "string") {
      const trimmed = input.trim();
      if (!trimmed) return [];
      if (/[,;\r\n]/.test(trimmed)) {
        rawItems = trimmed.split(/[,;\r\n]+/);
      } else if ((trimmed.match(/#/g) || []).length > 1) {
        rawItems = trimmed.split(/(?=#)/);
      } else if (opts.commaOnly) {
        rawItems = [trimmed];
      } else {
        rawItems = trimmed.split(/\s+/);
      }
    } else if (input != null) {
      rawItems = [String(input)];
    }
    const out = [];
    const seen = new Set();
    for (const item of rawItems) {
      const clean = CORE.sanitizeObsidianTag(item, opts);
      if (!clean) continue;
      const key = clean.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(clean);
    }
    return out;
  },

  _extractYamlTagsBlock(md = "") {
    const src = String(md || "");
    const fmMatch = src.match(/^---(\r?\n)([\s\S]*?)\r?\n---(\r?\n|$)/);
    if (!fmMatch) return null;
    const eol = fmMatch[1] || "\n";
    const fmInner = fmMatch[2];
    const lines = fmInner.split(/\r?\n/);
    const unquote = (v) => {
      const t = String(v ?? "").trim();
      if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
        return t.slice(1, -1);
      }
      return t;
    };

    for (let i = 0; i < lines.length; i++) {
      const m = lines[i].match(/^(tags?)\s*:\s*(.*)$/i);
      if (!m) continue;
      const key = m[1];
      const val = m[2].trim();
      let endIdx = i;
      const rawTags = [];
      if (val === "") {
        let j = i + 1;
        while (j < lines.length) {
          const lm = lines[j].match(/^\s+-\s+(.*)$/);
          if (lm) {
            const item = unquote(lm[1]);
            if (item !== "") rawTags.push(item);
            endIdx = j;
            j++;
          } else if (/^\s*$/.test(lines[j])) {
            j++;
          } else {
            break;
          }
        }
      } else if (val.startsWith("[") && val.endsWith("]")) {
        const inner = val.slice(1, -1).trim();
        if (inner) {
          for (const part of inner.split(",")) {
            const item = unquote(part);
            if (item !== "") rawTags.push(item);
          }
        }
      } else if (val !== "null" && val !== "~") {
        const scalar = unquote(val);
        if (scalar.includes(",")) {
          for (const part of scalar.split(",")) {
            const item = unquote(part);
            if (item !== "") rawTags.push(item);
          }
        } else if (scalar) {
          rawTags.push(scalar);
        }
      }
      return {
        fmMatch,
        eol,
        lines,
        key,
        startIdx: i,
        endIdx,
        rawTags,
      };
    }
    return null;
  },

  auditNoteTags(md = "", filePath = "") {
    const blk = CORE._extractYamlTagsBlock(md);
    if (!blk || blk.rawTags.length === 0) {
      return {
        hasInvalid: false,
        path: String(filePath || ""),
        rawTags: [],
        fixedTags: [],
        changes: [],
      };
    }
    const changes = [];
    for (const raw of blk.rawTags) {
      if (!CORE.isValidObsidianTag(raw)) {
        const reason = CORE.classifyInvalidTagReason(raw);
        const fixed = CORE.sanitizeObsidianTag(raw, { numericPrefix: "tag-" });
        changes.push({ from: raw, to: fixed, reason });
      }
    }
    const fixedTags = CORE.normalizeObsidianTags(blk.rawTags, { numericPrefix: "tag-" });
    return {
      hasInvalid: changes.length > 0,
      path: String(filePath || ""),
      rawTags: blk.rawTags,
      fixedTags,
      changes,
    };
  },

  repairNoteTagsMarkdown(md = "", filePath = "") {
    const src = String(md || "");
    const blk = CORE._extractYamlTagsBlock(src);
    const audit = CORE.auditNoteTags(src, filePath);
    if (!blk || !audit.hasInvalid) {
      return {
        changed: false,
        markdown: src,
        changes: [],
        fixedTags: audit.rawTags,
      };
    }
    const replacementLines =
      audit.fixedTags.length > 0
        ? ["tags:", ...audit.fixedTags.map((t) => `  - ${t}`)]
        : ["tags: []"];
    const nextFmLines = [
      ...blk.lines.slice(0, blk.startIdx),
      ...replacementLines,
      ...blk.lines.slice(blk.endIdx + 1),
    ];
    const eol = blk.eol;
    const nextFmBlock = `---${eol}${nextFmLines.join(eol)}${eol}---${blk.fmMatch[3]}`;
    const updated = nextFmBlock + src.slice(blk.fmMatch[0].length);
    return {
      changed: updated !== src,
      markdown: updated,
      changes: audit.changes,
      fixedTags: audit.fixedTags,
    };
  },

  formatYamlTagsLines(tags, opts = {}) {
    const clean = CORE.normalizeObsidianTags(tags, opts);
    if (clean.length === 0) return [];
    return ["tags:", ...clean.map((t) => `  - ${t}`)];
  },

  unescapeIcsText(s) {
    return String(s || "")
      .replace(/\\n|\\N/g, " ")
      .replace(/\\;/g, ";")
      .replace(/\\,/g, ",")
      .replace(/\\\\/g, "\\");
  },

  isTemplatePlaceholderTask(text) {
    const s = String(text || "");
    if (!s) return false;
    return /\{\{[^}]+\}\}/.test(s) || /<%[\s\S]*?%>/.test(s);
  },

  isTaskEligibleVaultFile(filePath, opts = {}) {
    const raw = String(filePath || "").replace(/\\/g, "/").replace(/^\/+/, "").trim();
    if (!raw) return false;
    if (/\.[a-z0-9]{1,8}$/i.test(raw) && !/\.md$/i.test(raw)) return false;

    const lower = raw.toLowerCase();
    // Hidden/system folders & Syncthing conflict copies
    if (/(^|\/)\.(obsidian|git|trash)\//.test(lower) || lower.includes(".sync-conflict-")) return false;
    // Template directories (Templates/, 99-templates/, obsidian-templates/, templater/)
    if (/(^|\/)(templates?|99-templates?|obsidian-templates?|templater)\//.test(lower)) return false;
    // Archive directories (4-archives/, archives/, archive/)
    if (/(^|\/)(4-archives?|archives?)\//.test(lower)) return false;
    // Vault assets folder (contains document templates & reference exports)
    if (/(^|\/)assets\//.test(lower)) return false;
    // Integration docs, homelab runbooks, scripts, MCP, E2E & dist artifacts
    if (/(^|\/)3-resources\/integrations\/(homelab|docs|scripts|mcp|e2e|dist)\//.test(lower)) return false;

    const baseName = raw.split("/").pop() || "";
    const baseLower = baseName.toLowerCase();
    // Root & repo documentation files
    if (
      baseLower === "handoff.md" ||
      baseLower === "atelier-standards.md" ||
      baseLower === "readme.md" ||
      baseLower === "mac-syncthing-setup.md" ||
      baseLower === "changelog.md" ||
      baseLower === "contributing.md" ||
      baseLower === "license.md"
    ) {
      return false;
    }
    // Template-named notes anywhere (e.g. "Project Template.md", "daily_note_template.md")
    if (/(?:^|[\s_-])templates?\.md$/i.test(baseLower)) return false;

    // Exclude Native Memos folder from Tasks scanning (Memos has its own dedicated checklists/view)
    const memosDir = String(opts?.nativeMemosPath || "0-planning/Memos")
      .replace(/\\/g, "/")
      .replace(/^\/+|\/+$/g, "")
      .toLowerCase();
    if (memosDir && lower.startsWith(`${memosDir}/`)) return false;

    // In 3-resources/Integrations/Synced/, only Planify-Tasks.md and Email-Snapshot.md are task sources
    if (/(^|\/)3-resources\/integrations\/synced\//.test(lower)) {
      if (baseLower === "planify-tasks.md") return opts?.allowPlanify !== false;
      if (baseLower === "email-snapshot.md") return opts?.allowEmail !== false;
      return false;
    }

    // Optional frontmatter opt-out (template notes or explicit ignore flag)
    const fm = opts?.frontmatter && typeof opts.frontmatter === "object" ? opts.frontmatter : null;
    if (fm) {
      if (String(fm.type || "").trim().toLowerCase() === "template") return false;
      if (fm.atelier_ignore_tasks === true || String(fm.atelier_ignore_tasks || "").toLowerCase() === "true") return false;
    }

    return true;
  },

  parseTaskLine(rawLine, meta, todayStr, formatDue) {
    if (CORE.isTemplatePlaceholderTask(rawLine)) return null;
    const dueMatch = rawLine.match(/\[due::\s*(\d{4}-\d{2}-\d{2})\]/i) || rawLine.match(/📅\s*(\d{4}-\d{2}-\d{2})/);
    const schedMatch = rawLine.match(/\[scheduled::\s*(\d{4}-\d{2}-\d{2})\]/i);
    const timeMatch = rawLine.match(/\[time::\s*(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?\]/i);
    const priMatch = rawLine.match(/\[priority::\s*(\w+)\]/i);
    const listMatch = rawLine.match(/\[list::\s*([^\]]+)\]/i);
    const caldavMatch = rawLine.match(/%%caldav:([^%]+)%%/i);
    const pinnedMatch = rawLine.match(/\[pinned::\s*(true|1|yes)\]/i);
    const createdMatch = rawLine.match(/\[created::\s*(\d{4}-\d{2}-\d{2})\]/i);
    const updatedMatch = rawLine.match(/\[updated::\s*(\d{4}-\d{2}-\d{2})\]/i);
    const colorMatch = rawLine.match(/\[color::\s*([^\]]+)\]/i);
    const remindMatch = rawLine.match(/\[remind::\s*([^\]]+)\]/i);
    const due = dueMatch ? dueMatch[1] : "";
    const scheduled = schedMatch ? schedMatch[1] : "";
    const normHHMM = (t) => {
      if (!t) return "";
      const [hh, mm] = t.split(":");
      return `${String(Number(hh)).padStart(2, "0")}:${mm}`;
    };
    const startTime = timeMatch ? normHHMM(timeMatch[1]) : "";
    const endTime = timeMatch && timeMatch[2] ? normHHMM(timeMatch[2]) : "";
    const priority = priMatch
      ? priMatch[1].toLowerCase()
      : rawLine.includes("⏫") || rawLine.includes("🔺")
      ? "high"
      : "";
    const listName = listMatch ? listMatch[1].trim() : "";
    const caldavHref = caldavMatch ? caldavMatch[1].trim() : "";
    const pinned = Boolean(pinnedMatch);
    const created = createdMatch ? createdMatch[1] : "";
    const updated = updatedMatch ? updatedMatch[1] : "";
    const color = colorMatch ? CORE.normalizeTaskColor(colorMatch[1]) : "";
    const parsedRemind = remindMatch ? CORE.parseReminderValue(remindMatch[1]) : { reminderMin: null, reminderDisabled: false, reminderLabel: "" };
    const recurrence = CORE.parseRecurrence(rawLine);

    let cleanText = CORE.unescapeIcsText(
      rawLine
        .replace(/^\s*[-*]\s*\[.\]\s*/, "")
        .replace(/%%[\s\S]*?%%/g, "")
        .replace(/\[(?:pinned|created|updated)::[^\]]*\]/gi, "")
        .replace(/\[[^\]]+::[^\]]*\]/g, "")
        .replace(/🔁\s*(?:every\s+(?:\d+\s+)?(?:days?|weekdays?|weekends?|weeks?|months?|years?)(?:\s+on\s+[a-z0-9,\s]+)?|daily|weekdays?|weekends?|weekly|monthly(?:\s+on\s+\d{1,2})?|yearly|(?:mon|tue|wed|thu|fri|sat|sun)(?:\s*,\s*(?:mon|tue|wed|thu|fri|sat|sun))*)/gi, "")
        .replace(/#\w+/g, "")
    )
      .replace(/\s{2,}/g, " ")
      .trim();
    if (cleanText.length > 0) {
      cleanText = cleanText.charAt(0).toUpperCase() + cleanText.slice(1);
    }
    if (!cleanText || CORE.isTemplatePlaceholderTask(cleanText)) return null;

    const p = meta.path || "";
    const isPlanify = p.includes("Planify-Tasks");
    const isEmail = p.includes("Email-Snapshot");
    return {
      path: p,
      file: meta.file || null,
      line: meta.line,
      text: cleanText,
      due,
      scheduled,
      startTime,
      endTime,
      timeLabel: startTime ? (endTime ? `${startTime}-${endTime}` : startTime) : "",
      priority,
      recurrence,
      pinned,
      created,
      updated,
      color,
      reminderMin: parsedRemind.reminderMin,
      reminderDisabled: parsedRemind.reminderDisabled,
      reminderLabel: parsedRemind.reminderLabel,
      isOverdueOrToday: Boolean(due && due <= todayStr),
      isPlanify,
      isEmail,
      listName,
      caldavHref,
      source: isPlanify
        ? listName || "Planify"
        : isEmail
        ? "Email"
        : due
        ? (formatDue ? formatDue(due) : due)
        : meta.basename || "",
    };
  },

  isGenericTaskList(name) {
    const norm = String(name || "").toLowerCase().replace(/['’]/g, "").trim();
    const genericLists = ["inbox", "to-do", "todo", "tasks", "general", "default", "planify"];
    

    return !norm || genericLists.includes(norm);
  },

  CALENDAR_COLOR_PALETTE: [
    { hex: "#d9844e", name: "Copper", token: "copper" },
    { hex: "#52b788", name: "Sage", token: "sage" },
    { hex: "#6c9bd2", name: "Slate", token: "slate" },
    { hex: "#d4a853", name: "Amber", token: "amber" },
    { hex: "#a78bfa", name: "Violet", token: "violet" },
    { hex: "#e07a6a", name: "Terracotta", token: "terracotta" },
  ],

  normalizeTaskColor(raw = "") {
    const s = String(raw || "").trim().toLowerCase();
    if (!s || s === "auto" || s === "default" || s === "none") return "";
    if (/^#[0-9a-f]{6}$/i.test(s)) return s;
    if (/^#[0-9a-f]{3}$/i.test(s)) {
      return `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}`;
    }
    const named = {
      copper: "#d9844e",
      orange: "#d9844e",
      sage: "#52b788",
      green: "#52b788",
      slate: "#6c9bd2",
      blue: "#6c9bd2",
      amber: "#d4a853",
      gold: "#d4a853",
      yellow: "#d4a853",
      violet: "#a78bfa",
      purple: "#a78bfa",
      plum: "#a78bfa",
      terracotta: "#e07a6a",
      rose: "#e07a6a",
      red: "#e07a6a",
    };
    return named[s] || "";
  },

  projectColor(name) {
    const palette = ["#d9844e", "#52b788", "#6c9bd2", "#d4a853", "#a78bfa", "#e07a6a", "#4fb3a2", "#c08497"];
    let h = 0;
    const s = String(name || "");
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    return palette[h % palette.length];
  },

  dedupeTasks(tasks) {
    const normTitle = (t) => String(t.text || "").toLowerCase().replace(/\s+/g, " ").trim();
    const normKey = (t) => `${normTitle(t)}|${t.due || ""}|${t.startTime || ""}`;
    const mergeSubtasks = (winner, donor) => {
      const donorSubs = Array.isArray(donor?.subtasks) ? donor.subtasks : [];
      if (donorSubs.length === 0) return;
      if (!Array.isArray(winner.subtasks)) winner.subtasks = [];
      const seen = new Set(winner.subtasks.map((s) => `${String(s.text || "").toLowerCase().trim()}|${s.done ? 1 : 0}`));
      for (const s of donorSubs) {
        const k = `${String(s.text || "").toLowerCase().trim()}|${s.done ? 1 : 0}`;
        if (!seen.has(k)) {
          seen.add(k);
          winner.subtasks.push(s);
        }
      }
    };

    const specificKeys = new Set();
    const specificPlanifyTitles = new Set();
    const skippedGenericDonors = [];
    for (const t of tasks) {
      if (t.listName && !CORE.isGenericTaskList(t.listName)) {
        specificKeys.add(normKey(t));
        if (t.isPlanify) specificPlanifyTitles.add(normTitle(t));
      }
    }

    const byScopedKey = new Map();
    const score = (x) =>
      (!CORE.isGenericTaskList(x.listName) ? 20 : x.listName ? 2 : 0) +
      (x.startTime ? 6 : 0) +
      ((x.subtasks?.length || 0) > 0 ? 4 : 0) +
      (x.due ? 3 : 0) +
      (x.priority === "high" ? 1 : 0);

    for (const t of tasks) {
      const baseKey = normKey(t);
      const isGeneric = !t.isNativeTask && CORE.isGenericTaskList(t.listName);
      if (isGeneric && (specificKeys.has(baseKey) || (t.isPlanify && specificPlanifyTitles.has(normTitle(t))))) {
        if ((t.subtasks?.length || 0) > 0) skippedGenericDonors.push(t);
        continue;
      }
      const scopedKey = !isGeneric
        ? `${String(t.listName || t.path || "").toLowerCase()}|${baseKey}`
        : `__generic__|${baseKey}`;
      const existing = byScopedKey.get(scopedKey);
      if (!existing) {
        byScopedKey.set(scopedKey, t);
      } else if (score(t) > score(existing)) {
        mergeSubtasks(t, existing);
        byScopedKey.set(scopedKey, t);
      } else {
        mergeSubtasks(existing, t);
      }
    }
    const winners = Array.from(byScopedKey.values());
    for (const donor of skippedGenericDonors) {
      const dTitle = normTitle(donor);
      const match = winners.find((w) => normTitle(w) === dTitle);
      if (match) mergeSubtasks(match, donor);
    }
    return winners;
  },

  scoreTask(t) {
    const isInbox = Boolean(t.isNativeTask && String(t.listName || "").toLowerCase() === "inbox");
    return (
      (t.isOverdueOrToday ? 100 : 0) +
      (t.isPlanify ? 50 : 0) +
      (t.priority === "high" ? 30 : 0) +
      (isInbox ? 12 : 0) +
      (t.created ? 4 : 0)
    );
  },

  filterOverviewTasks(tasks, planifyMode = "due-only") {
    return tasks.filter((t) => {
      if (t.isEmail) return false;
      if (!t.isPlanify) return true;
      if (planifyMode === "all") return true;
      if (planifyMode === "separate") return false;
      return t.isOverdueOrToday || t.priority === "high";
    });
  },

  toggleTaskLine(line, todayStr) {
    if (line.includes("- [ ]")) {
      return line.replace("- [ ]", "- [x]") + ` [completion::${todayStr}]`;
    }
    if (/- \[[xX]\]/.test(line)) {
      return line.replace(/- \[[xX]\]/, "- [ ]").replace(/\s*\[completion::\d{4}-\d{2}-\d{2}\]/g, "");
    }
    return line;
  },

  rewriteTaskDueDate(line, newDate) {
    if (!newDate) {
      return line
        .replace(/\s*\[due::\s*\d{4}-\d{2}-\d{2}\]/gi, "")
        .replace(/\s*📅\s*\d{4}-\d{2}-\d{2}/g, "")
        .replace(/\s{2,}/g, " ")
        .trimEnd();
    }
    if (/\[due::\s*\d{4}-\d{2}-\d{2}\]/i.test(line)) {
      return line.replace(/\[due::\s*\d{4}-\d{2}-\d{2}\]/i, `[due::${newDate}]`);
    }
    if (/📅\s*\d{4}-\d{2}-\d{2}/.test(line)) {
      return line.replace(/📅\s*\d{4}-\d{2}-\d{2}/, `📅 ${newDate}`);
    }
    const commentIdx = line.indexOf("%%");
    if (commentIdx > -1) {
      return `${line.slice(0, commentIdx).trimEnd()} [due::${newDate}] ${line.slice(commentIdx)}`;
    }
    return `${line.trimEnd()} [due::${newDate}]`;
  },

  updateTaskLine(rawLine, updates = {}) {
    const prefixM = rawLine.match(/^(\s*[-*]\s*\[.\]\s*)/);
    const prefix = prefixM ? prefixM[1] : "- [ ] ";
    const comments = rawLine.match(/%%[\s\S]*?%%/g) || [];
    const tags = CORE.normalizeObsidianTags(
      (rawLine.match(/(?:^|\s)(#[\w/-]+)/g) || []).map((t) => t.trim())
    ).map((t) => `#${t}`);
    const inlineFields = rawLine.match(/\[[^\]]+::[^\]]+\]/g) || [];

    const hasDue = Object.prototype.hasOwnProperty.call(updates, "due") && updates.due !== undefined;
    const hasPriority = Object.prototype.hasOwnProperty.call(updates, "priority") && updates.priority !== undefined;
    const hasStart = Object.prototype.hasOwnProperty.call(updates, "startTime") && updates.startTime !== undefined;
    const hasEnd = Object.prototype.hasOwnProperty.call(updates, "endTime") && updates.endTime !== undefined;
    const hasTime = hasStart || hasEnd;
    const hasList = Object.prototype.hasOwnProperty.call(updates, "listName") && updates.listName !== undefined;
    const hasRepeat = Object.prototype.hasOwnProperty.call(updates, "repeat") && updates.repeat !== undefined;

    // Extract existing fields only to preserve anything omitted (undefined) in updates
    const existingDueM = rawLine.match(/\[due::\s*(\d{4}-\d{2}-\d{2})\]/i) || rawLine.match(/📅\s*(\d{4}-\d{2}-\d{2})/);
    const existingPriM = rawLine.match(/\[priority::\s*(\w+)\]/i);
    const existingTimeM = rawLine.match(/\[time::\s*(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?\]/i);
    const existingRec = CORE.parseRecurrence(rawLine);

    const finalPriority = hasPriority
      ? updates.priority
      : existingPriM
      ? existingPriM[1].toLowerCase()
      : rawLine.includes("⏫") || rawLine.includes("🔺")
      ? "high"
      : "";
    const finalDue = hasDue ? updates.due : existingDueM ? existingDueM[1] : "";
    const finalStart = hasStart ? updates.startTime : existingTimeM ? existingTimeM[1] : "";
    const finalEnd = hasEnd
      ? updates.endTime
      : hasStart && !updates.startTime
      ? ""
      : existingTimeM && existingTimeM[2]
      ? existingTimeM[2]
      : "";
    const finalRepeat = hasRepeat ? String(updates.repeat || "").trim() : existingRec ? existingRec.token : "";

    // Keep all non-managed inline fields (and keep [list::...] unless reassigning)
    const keptFields = inlineFields.filter((f) => {
      if (/^\[(due|priority|time|repeat)::/i.test(f)) return false;
      if (hasList && /^\[list::/i.test(f)) return false;
      return true;
    });

    const existingTitle = rawLine
      .replace(/^\s*[-*]\s*\[.\]\s*/, "")
      .replace(/%%[\s\S]*?%%/g, "")
      .replace(/\[[^\]]+::[^\]]+\]/g, "")
      .replace(/🔁\s*(?:every\s+(?:\d+\s+)?(?:days?|weekdays?|weeks?|months?)|daily|weekdays?|weekly|monthly)/gi, "")
      .replace(/(?:^|\s)#[\w/-]+/g, " ")
      .replace(/📅\s*\d{4}-\d{2}-\d{2}/g, "")
      .replace(/[⏫🔺]/g, "")
      .replace(/\s{2,}/g, " ")
      .trim();

    const title = (updates.text !== undefined ? String(updates.text).trim() : existingTitle) || existingTitle;
    const parts = [prefix + title];
    for (const f of keptFields) parts.push(f);
    if (hasList && String(updates.listName).trim()) {
      parts.push(`[list::${String(updates.listName).trim()}]`);
    }
    if (finalPriority === "high" || finalPriority === "medium") {
      parts.push(`[priority::${finalPriority}]`);
    }
    if (finalDue) {
      parts.push(`[due::${finalDue}]`);
    }
    if (finalStart) {
      const sMin = CORE.timeToMinutes(finalStart);
      const eMin = CORE.timeToMinutes(finalEnd);
      const validEnd = finalEnd && (sMin < 0 || eMin > sMin) ? finalEnd : "";
      parts.push(validEnd ? `[time::${finalStart}-${validEnd}]` : `[time::${finalStart}]`);
    }
    if (finalRepeat) {
      parts.push(`[repeat::${finalRepeat}]`);
    }
    for (const t of tags) parts.push(t);
    for (const c of comments) parts.push(c);
    return parts.join(" ").replace(/\s{2,}/g, " ").trimEnd();
  },

  parseReminderValue(raw) {
    if (raw === null || raw === undefined) {
      return { reminderMin: null, reminderDisabled: false, reminderLabel: "" };
    }
    if (typeof raw === "number") {
      if (!Number.isFinite(raw)) return { reminderMin: null, reminderDisabled: false, reminderLabel: "" };
      if (raw < 0) return { reminderMin: null, reminderDisabled: true, reminderLabel: "" };
      const r = Math.round(raw);
      if (r === 0) return { reminderMin: 0, reminderDisabled: false, reminderLabel: "At start" };
      const lbl = r >= 60 && r % 60 === 0 ? `${r / 60}h alert` : `${r}m alert`;
      return { reminderMin: r, reminderDisabled: false, reminderLabel: lbl };
    }
    const s = String(raw).trim().toLowerCase();
    if (!s || s === "default" || s === "auto") {
      return { reminderMin: null, reminderDisabled: false, reminderLabel: "" };
    }
    if (/^(?:off|none|no|false|mute|muted|no\s+alert|no\s+reminder|-1)$/.test(s)) {
      return { reminderMin: null, reminderDisabled: true, reminderLabel: "" };
    }
    if (/^(?:0|0m|0\s*min(?:s|utes?)?|at\s*start|start)$/.test(s)) {
      return { reminderMin: 0, reminderDisabled: false, reminderLabel: "At start" };
    }
    const hrM = s.match(/^(\d+(?:\.\d+)?)\s*(?:h|hr|hrs|hours?)(?:\s*(?:alert|before|reminder))?$/);
    if (hrM) {
      const mins = Math.max(1, Math.round(Number(hrM[1]) * 60));
      const lbl = mins >= 60 && mins % 60 === 0 ? `${mins / 60}h alert` : `${mins}m alert`;
      return { reminderMin: mins, reminderDisabled: false, reminderLabel: lbl };
    }
    const minM = s.match(/^(\d+)\s*(?:m|min|mins|minutes?)?(?:\s*(?:alert|before|reminder))?$/);
    if (minM) {
      const mins = Math.round(Number(minM[1]));
      if (mins === 0) return { reminderMin: 0, reminderDisabled: false, reminderLabel: "At start" };
      const lbl = mins >= 60 && mins % 60 === 0 ? `${mins / 60}h alert` : `${mins}m alert`;
      return { reminderMin: mins, reminderDisabled: false, reminderLabel: lbl };
    }
    return { reminderMin: null, reminderDisabled: false, reminderLabel: "" };
  },

  formatReminderToken(raw) {
    if (raw === null || raw === undefined || raw === "" || raw === "default" || raw === "auto") return "";
    if (raw === false || raw === -1) return "off";
    const parsed = CORE.parseReminderValue(raw);
    if (parsed.reminderDisabled) return "off";
    if (parsed.reminderMin === null) return "";
    return String(parsed.reminderMin);
  },

  parseEventsMarkdown(rawBody, sourcePath = "") {
    const eventsByDate = {};
    for (const rawLine of (rawBody || "").split("\n")) {
      const m = rawLine.match(/^- `(\d{4}-\d{2}-\d{2})`\s*\|\s*\*\*([^*]+)\*\*\s*\|\s*(.+)$/);
      if (m) {
        const [, dStr, timeRange, rawTitle] = m;
        const hrefM = rawTitle.match(/%%caldav:([^%]+)%%/i);
        const colorM = rawTitle.match(/\[color::\s*([^\]]+)\]/i);
        const cleanTitle = rawTitle
          .replace(/\s*%%caldav:[^%]+%%/gi, "")
          .replace(/\s*\[color::[^\]]*\]/gi, "")
          .trim();
        let displayTitle = cleanTitle;
        let meta = "";
        let calendar = "";
        let note = "";
        let reminderMin = null;
        let reminderDisabled = false;
        let reminderLabel = "";
        const trailM = cleanTitle.match(/\s*(?:_\(([^)]+)\)_|\*\(([^)]+)\)\*|_([^_]+)_)\s*$/);
        if (trailM) {
          meta = String(trailM[1] || trailM[2] || trailM[3] || "").trim();
          displayTitle = cleanTitle.slice(0, trailM.index).trim() || cleanTitle;
          const parts = meta.split(/\s*·\s*/).map((p) => p.trim()).filter(Boolean);
          const extraNotes = [];
          for (const part of parts) {
            if (/^(\d+\s*(?:m|min|h|hr)\s*alert|at\s+start|no\s+alert|no\s+reminder)$/i.test(part)) {
              const pr = CORE.parseReminderValue(part);
              reminderMin = pr.reminderMin;
              reminderDisabled = pr.reminderDisabled;
              reminderLabel = pr.reminderLabel || part;
            } else if (!calendar) {
              calendar = part;
            } else {
              extraNotes.push(part);
            }
          }
          if (extraNotes.length > 0) note = extraNotes.join(" · ");
        }
        displayTitle = displayTitle
          .replace(/\*\*([^*]+)\*\*/g, "$1")
          .replace(/(^|\s)_([^_]+)_(?=\s|$)/g, "$1$2")
          .replace(/`([^`]+)`/g, "$1")
          .replace(/\s{2,}/g, " ")
          .trim();
        const trimmedTime = timeRange.trim();
        const isAllDay = /^all\s*day$/i.test(trimmedTime);
        let startTime = "";
        let endTime = "";
        if (!isAllDay) {
          const tm = trimmedTime.match(/^(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?/);
          if (tm) {
            const norm = (t) => {
              const [hh, mm] = t.split(":");
              return `${String(Number(hh)).padStart(2, "0")}:${mm}`;
            };
            startTime = norm(tm[1]);
            endTime = tm[2] ? norm(tm[2]) : "";
          }
        }
        if (!eventsByDate[dStr]) eventsByDate[dStr] = [];
        eventsByDate[dStr].push({
          date: dStr,
          time: trimmedTime,
          startTime,
          endTime,
          title: cleanTitle,
          cleanTitle: displayTitle || cleanTitle,
          calendar,
          meta,
          note,
          reminderMin,
          reminderDisabled,
          reminderLabel,
          rawLine: rawLine.trim(),
          caldavHref: hrefM ? hrefM[1].trim() : "",
          color: colorM ? CORE.normalizeTaskColor(colorM[1]) : "",
          sourcePath: sourcePath || "",
        });
      }
    }
    return eventsByDate;
  },

  parseHomelabAppsMarkdown(rawBody) {
    const apps = [];
    for (const line of (rawBody || "").split("\n")) {
      const m = line.match(/^- `([^`]+)`\s*\|\s*\*\*([^*]+)\*\*\s*\|\s*([^|]+)\s*\|\s*_([^_]+)_/);
      if (m) {
        apps.push({ state: m[1].trim(), name: m[2].trim(), url: m[3].trim(), status: m[4].trim() });
      }
    }
    return apps;
  },

  parseGrimoireBooksMarkdown(rawBody) {
    const books = [];
    for (const line of (rawBody || "").split("\n")) {
      const m = line.match(/^- \[([^\]]+)\]\((https?:\/\/[^)]+)\)(?:\s*—\s*_([^_]+)_)?/);
      if (m) {
        books.push({ title: m[1].trim(), url: m[2].trim(), author: (m[3] || "").trim() });
      }
    }
    return books;
  },

  matchGrimoireBook(bookTitle, grimoireBooks) {
    if (!bookTitle || !Array.isArray(grimoireBooks) || grimoireBooks.length === 0) return null;
    const norm = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    const target = norm(bookTitle);
    if (!target) return null;
    return (
      grimoireBooks.find((g) => {
        const gt = norm(g.title);
        return gt === target || gt.includes(target) || target.includes(gt);
      }) || null
    );
  },

  rewriteTaskList(rawLine, newListName) {
    const cleanList = String(newListName || "").trim();
    if (!cleanList) return rawLine;
    if (/\[list::[^\]]*\]/i.test(rawLine)) {
      return rawLine.replace(/\[list::[^\]]*\]/i, `[list::${cleanList}]`);
    }
    const commentIdx = rawLine.indexOf("%%");
    if (commentIdx > -1) {
      return `${rawLine.slice(0, commentIdx).trimEnd()} [list::${cleanList}] ${rawLine.slice(commentIdx)}`;
    }
    return `${rawLine.trimEnd()} [list::${cleanList}]`;
  },

  rankAdaptiveContent(items, opts = {}) {
    if (!Array.isArray(items) || items.length === 0) return [];
    const pinnedSet = new Set(Array.isArray(opts.pinnedPaths) ? opts.pinnedPaths : []);
    const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, "");
    const canvasNorms = (Array.isArray(opts.canvasNames) ? opts.canvasNames : []).map(norm).filter(Boolean);
    const todayStr = opts.todayStr || "";
    const nowMs = typeof opts.nowMs === "number" ? opts.nowMs : Date.now();
    const daySeed = Number(opts.daySeed || 0);

    const hashSeed = (str) => {
      let h = 2166136261 ^ daySeed;
      for (let i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return Math.abs(h >>> 0);
    };

    const stageBoost = { "ready-to-shoot": 32, ongoing: 28, script: 14, idea: 4 };
    const scored = items
      .filter((c) => c && c.status !== "published" && !c.isNonScriptDoc)
      .map((item) => {
        const isPinned = Boolean(item.pinned) || pinnedSet.has(item.path);
        const effectiveDue = item.dueIsPlaceholder ? "" : item.due || "";
        const isDueSoon = Boolean(effectiveDue && todayStr && effectiveDue <= todayStr);
        const ageHours = item.mtime ? Math.max(0, (nowMs - item.mtime) / 3600000) : 9999;
        const nName = norm(item.name);
        const hasCanvas = Boolean(
          item.linkedCanvas ||
            item.storyboard ||
            (nName.length >= 4 && canvasNorms.some((cn) => cn === nName || cn.includes(nName) || nName.includes(cn)))
        );
        const freshBonus = hashSeed(`${item.path || item.name}:${daySeed}`) % 16;

        let score = (stageBoost[item.status] || 4) + freshBonus;
        if (isPinned) score += 140;
        if (isDueSoon) score += 60;
        if (ageHours <= 48) score += 46;
        else if (ageHours <= 168) score += 22;
        if (hasCanvas) score += 20;
        if (!isPinned && ageHours > 48) {
          if (item.isEmptyBody) score -= 18;
          else if (item.isTemplateStub) score -= 10;
        }

        let adaptiveBadge = "FRESH PICK";
        if (isPinned) adaptiveBadge = "PINNED";
        else if (isDueSoon) adaptiveBadge = "DUE";
        else if (ageHours <= 48) adaptiveBadge = "RECENT";
        else if (item.status === "ready-to-shoot") adaptiveBadge = "READY TO SHOOT";
        else if (item.status === "ongoing") adaptiveBadge = "IN PROD";
        else if (hasCanvas) adaptiveBadge = "STORYBOARDED";

        return {
          ...item,
          isPinned,
          hasCanvas,
          adaptiveScore: score,
          adaptiveBadge,
        };
      });

    scored.sort((a, b) => {
      if (b.adaptiveScore !== a.adaptiveScore) return b.adaptiveScore - a.adaptiveScore;
      return (b.mtime || 0) - (a.mtime || 0) || String(a.name || "").localeCompare(String(b.name || ""));
    });
    return scored;
  },

  computeReadingStats(readingLog, todayStr) {
    const log = readingLog && typeof readingLog === "object" ? readingLog : {};
    const todayMin = Math.max(0, Math.round(Number(log[todayStr] || 0)));
    const parseDate = (s) => {
      const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
    };
    const fmtUtc = (d) => d.toISOString().slice(0, 10);
    const todayD = parseDate(todayStr);
    if (!todayD) return { todayMin, weekMin: todayMin, streakDays: todayMin > 0 ? 1 : 0 };

    let weekMin = 0;
    for (let i = 0; i < 7; i++) {
      const d = new Date(todayD.getTime() - i * 86400000);
      weekMin += Math.max(0, Math.round(Number(log[fmtUtc(d)] || 0)));
    }

    let streakDays = 0;
    let offset = todayMin > 0 ? 0 : 1;
    while (offset < 365) {
      const d = new Date(todayD.getTime() - offset * 86400000);
      if (Number(log[fmtUtc(d)] || 0) > 0) {
        streakDays++;
        offset++;
      } else {
        break;
      }
    }
    return { todayMin, weekMin, streakDays };
  },

  parseQuickTaskInput(raw, todayStr) {
    let text = String(raw || "").trim();
    if (!text) return { text: "", due: "", startTime: "", endTime: "", priority: "", repeat: "" };
    let due = "";
    let startTime = "";
    let endTime = "";
    let priority = "";
    let repeat = "";

    // 0. Recurrence tokens (🔁 every ..., [repeat::...], or natural "every day|weekday|week|month|N days")
    const recRule = CORE.parseRecurrence(text);
    if (recRule) {
      repeat = recRule.token;
      if (recRule.raw) text = text.replace(recRule.raw, " ");
    } else {
      const natRec = text.match(/(?:^|\s)(every\s+(?:(\d+)\s+)?(days?|weekdays?|weeks?|months?))(?=\s|$)/i);
      if (natRec) {
        const parsedNat = CORE.parseRecurrence(`🔁 ${natRec[1]}`);
        if (parsedNat) {
          repeat = parsedNat.token;
          text = text.replace(natRec[0], " ");
        }
      }
    }

    const parseDate = (s) => {
      const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : new Date();
    };
    const addDays = (baseStr, days) => {
      const d = parseDate(baseStr);
      d.setUTCDate(d.getUTCDate() + days);
      return d.toISOString().slice(0, 10);
    };
    const to24 = (hStr, mStr, ap) => {
      let h = Number(hStr);
      const m = Number(mStr || 0);
      if (Number.isNaN(h) || Number.isNaN(m) || m > 59 || h > 23) return "";
      const mer = (ap || "").toLowerCase();
      if (mer === "pm" && h < 12) h += 12;
      else if (mer === "am" && h === 12) h = 0;
      if (h > 23) return "";
      return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    };

    // 1. Priority tokens (!high, !urgent, !!, !med, !medium)
    if (/(?:^|\s)(?:!high|!urgent|!!)(?=\s|$)/i.test(text)) {
      priority = "high";
      text = text.replace(/(?:^|\s)(?:!high|!urgent|!!)(?=\s|$)/gi, " ");
    } else if (/(?:^|\s)(?:!med|!medium)(?=\s|$)/i.test(text)) {
      priority = "medium";
      text = text.replace(/(?:^|\s)(?:!med|!medium)(?=\s|$)/gi, " ");
    }

    // 2. Time range or single time (e.g. "2pm-4pm", "14:00-15:30", "at 2:30pm", "9am")
    const rangeM = text.match(/(?:^|\s)(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)?\s*[-–]\s*(\d{1,2})(?::(\d{2}))?\s*(am|pm)?(?=\s|$)/i);
    if (rangeM && (rangeM[2] || rangeM[3] || rangeM[5] || rangeM[6])) {
      const sAp = rangeM[3] || (Number(rangeM[1]) <= 12 && rangeM[6] ? rangeM[6] : "");
      const sT = to24(rangeM[1], rangeM[2], sAp);
      const eT = to24(rangeM[4], rangeM[5], rangeM[6] || sAp);
      if (sT && eT) {
        startTime = sT;
        endTime = eT;
        text = text.replace(rangeM[0], " ");
      }
    } else {
      const singleM = text.match(/(?:^|\s)(?:at\s+)?(?:(\d{1,2}):(\d{2})\s*(am|pm)?|(\d{1,2})\s*(am|pm))(?=\s|$)/i);
      if (singleM) {
        const sT = singleM[1] ? to24(singleM[1], singleM[2], singleM[3]) : to24(singleM[4], "00", singleM[5]);
        if (sT) {
          startTime = sT;
          text = text.replace(singleM[0], " ");
        }
      }
    }

    // 3. Date phrases (ISO, today, tomorrow/tmrw, next week, next <weekday>)
    const isoM = text.match(/(?:^|\s)(20\d{2}-\d{2}-\d{2})(?=\s|$)/);
    if (isoM) {
      due = isoM[1];
      text = text.replace(isoM[0], " ");
    } else if (/(?:^|\s)(?:tomorrow|tmrw)(?=\s|$)/i.test(text)) {
      due = addDays(todayStr, 1);
      text = text.replace(/(?:^|\s)(?:tomorrow|tmrw)(?=\s|$)/i, " ");
    } else if (/(?:^|\s)today(?=\s|$)/i.test(text)) {
      due = todayStr || addDays("", 0);
      text = text.replace(/(?:^|\s)today(?=\s|$)/i, " ");
    } else if (/(?:^|\s)next\s+week(?=\s|$)/i.test(text)) {
      due = addDays(todayStr, 7);
      text = text.replace(/(?:^|\s)next\s+week(?=\s|$)/i, " ");
    } else {
      const dowMap = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
      const dowM = text.match(/(?:^|\s)(?:on\s+|next\s+)?(sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)(?=\s*$)/i);
      if (dowM) {
        const targetDow = dowMap[dowM[1].slice(0, 3).toLowerCase()];
        const curDow = parseDate(todayStr).getUTCDay();
        let delta = (targetDow - curDow + 7) % 7;
        if (delta === 0) delta = 7;
        due = addDays(todayStr, delta);
        text = text.replace(dowM[0], " ");
      }
    }

    const clean = text.replace(/\s{2,}/g, " ").trim();
    return { text: clean || String(raw || "").trim(), due, startTime, endTime, priority, repeat };
  },

  parseStoreMetrics(fm = {}, body = "") {
    const raw = String(body || "");
    const status = String(fm.status || (raw.match(/\*\*Storefront:\*\*\s*([^\s(]+)/i)?.[1]) || "Online").trim();
    const latencyM = raw.match(/(\d+\s*ms)/i) || String(fm.summary || "").match(/(\d+\s*ms)/i);
    const httpM = raw.match(/HTTP\s+(\d{3})/i);
    const checkedM = raw.match(/Checked:\s*([0-9:-]+\s*[0-9:]*)/i);
    const revM = raw.match(/\*\*Revenue[^*]*:\*\*\s*([^\n]+)/i);
    const ordM = raw.match(/\*\*Orders[^*]*:\*\*\s*([^\n]+)/i);
    const prodM = raw.match(/\*\*Products[^*]*:\*\*\s*([^\n]+)/i);
    return {
      status,
      latency: latencyM ? latencyM[1] : "—",
      httpCode: httpM ? `HTTP ${httpM[1]}` : "Live",
      checkedAt: fm.synced_at || (checkedM ? checkedM[1].trim() : ""),
      revenue: revM ? revM[1].trim() : "",
      orders: ordM ? ordM[1].trim() : "",
      products: prodM ? prodM[1].trim() : "",
    };
  },

  parseEmailItem(rawText = "") {
    const cleanMd = (s) =>
      String(s || "")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/(^|\s)_([^_]+)_(?=\s|$)/g, "$1$2")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
    const cleaned = cleanMd(rawText).replace(/^(?:reply|fwd|re):\s*/i, "").trim();
    const parts = cleaned.split(/(?:^|\s)—\s+/);
    const rawSender = parts.length > 1 ? parts.pop() : "";
    const sender = cleanMd(rawSender)
      .replace(/\s*<[^>]*>/g, "")
      .replace(/^["']+|["']+$/g, "")
      .trim();
    const subject = parts.join(" — ").replace(/\s+/g, " ").trim() || "(No subject)";
    return { subject, sender };
  },

  parseSocialMetrics(fm = {}, body = "") {
    const raw = String(body || "");
    const subsM = raw.match(/\*\*(?:Subscribers|Followers)[^*]*:\*\*\s*([^\n]+)/i);
    const viewsM = raw.match(/\*\*Views[^*]*:\*\*\s*([^\n]+)/i);
    return {
      status: String(fm.status || "4 Platforms").trim(),
      subscribers: subsM ? subsM[1].trim() : "",
      views: viewsM ? viewsM[1].trim() : "",
    };
  },

  parseFrontmatter(rawText = "") {
    const text = String(rawText || "");
    const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
    if (!m) return {};
    const fm = {};
    const unquote = (v) => {
      const s = String(v || "").trim();
      if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
        return s.slice(1, -1);
      }
      if (s === "true") return true;
      if (s === "false") return false;
      if (s === "null" || s === "~") return null;
      return s;
    };
    const lines = m[1].split(/\r?\n/);
    let currentKey = "";
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim() || /^\s*#/.test(line)) continue;
      const listItemM = line.match(/^\s+-\s+(.*)$/);
      if (listItemM && currentKey) {
        if (!Array.isArray(fm[currentKey])) fm[currentKey] = fm[currentKey] ? [fm[currentKey]] : [];
        fm[currentKey].push(unquote(listItemM[1]));
        continue;
      }
      const kvM = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
      if (!kvM) {
        currentKey = "";
        continue;
      }
      const key = kvM[1];
      const val = kvM[2].trim();
      currentKey = key;
      if (val === "") {
        fm[key] = "";
      } else if (val.startsWith("[") && val.endsWith("]")) {
        const inner = val.slice(1, -1).trim();
        fm[key] = inner ? inner.split(",").map((x) => unquote(x)).filter((x) => x !== "") : [];
      } else {
        fm[key] = unquote(val);
      }
    }
    return fm;
  },

  parsePlanifyListNames(rawText = "") {
    const lists = [];
    const seen = new Set();
    const add = (name) => {
      const clean = String(name || "").trim();
      if (!clean) return;
      const key = clean.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        lists.push(clean);
      }
    };
    for (const line of String(rawText || "").split(/\r?\n/)) {
      const hdrM = line.match(/^##\s+(.+?)(?:\s*\(\d+\))?\s*$/);
      if (hdrM) {
        add(hdrM[1]);
        continue;
      }
      const listM = line.match(/\[list::\s*([^\]]+)\]/i);
      if (listM) add(listM[1]);
    }
    return lists;
  },

  timeToMinutes(hhmm) {
    const m = String(hhmm || "").trim().match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return -1;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (Number.isNaN(h) || Number.isNaN(min) || min < 0 || min > 59) return -1;
    if (h === 24 && min === 0) return 1440;
    if (h < 0 || h > 23) return -1;
    return h * 60 + min;
  },

  minutesToTime(mins, allow24 = false) {
    const maxMin = allow24 ? 1440 : 1439;
    const clamped = Math.max(0, Math.min(maxMin, Math.round(Number(mins) || 0)));
    if (clamped === 1440) return "24:00";
    return `${String(Math.floor(clamped / 60)).padStart(2, "0")}:${String(clamped % 60).padStart(2, "0")}`;
  },

  snapMinutes(mins, step = 15) {
    const s = Math.max(1, Number(step) || 15);
    return Math.round((Number(mins) || 0) / s) * s;
  },

  formatDuration(mins) {
    const m = Math.max(0, Math.round(Number(mins) || 0));
    const h = Math.floor(m / 60);
    const rem = m % 60;
    if (h === 0) return `${rem}m`;
    if (rem === 0) return `${h}h`;
    return `${h}h ${rem}m`;
  },

  parseTimeRange(startOrRange, endTime = "", defaultDuration = 60) {
    const raw = String(startOrRange || "").trim();
    if (!raw) return null;
    let sStr = raw;
    let eStr = String(endTime || "").trim();
    if (!eStr) {
      const rangeM = raw.match(/^(\d{1,2}:\d{2})\s*[-–]\s*(\d{1,2}:\d{2})$/);
      if (rangeM) {
        sStr = rangeM[1];
        eStr = rangeM[2];
      }
    }
    const startMin = CORE.timeToMinutes(sStr);
    if (startMin < 0) return null;
    let endMin = eStr ? CORE.timeToMinutes(eStr) : -1;
    if (endMin <= startMin) {
      endMin = Math.min(1440, startMin + Math.max(15, Number(defaultDuration) || 60));
    }
    const durationMin = Math.max(15, endMin - startMin);
    return {
      startMin,
      endMin,
      durationMin,
      startTime: CORE.minutesToTime(startMin),
      endTime: CORE.minutesToTime(endMin),
    };
  },

  computeTimelineRange(items = [], defaultStartHour = 6, defaultEndHour = 23) {
    let startHour = defaultStartHour;
    let endHour = defaultEndHour;
    for (const it of items || []) {
      const r =
        typeof it?.startMin === "number" && typeof it?.endMin === "number"
          ? { startMin: it.startMin, endMin: it.endMin }
          : CORE.parseTimeRange(it?.startTime || it?.time, it?.endTime);
      if (!r) continue;
      const sh = Math.floor(r.startMin / 60);
      const eh = Math.ceil(r.endMin / 60);
      if (sh < startHour) startHour = Math.max(0, sh);
      if (eh > endHour) endHour = Math.min(24, eh);
    }
    return { startHour, endHour, startMin: startHour * 60, endMin: endHour * 60 };
  },

  layoutTimeGridEvents(events = [], opts = {}) {
    const gridStartMin = typeof opts.gridStartMin === "number" ? opts.gridStartMin : 360;
    const gridEndMin = typeof opts.gridEndMin === "number" ? opts.gridEndMin : 1380;
    const pxPerHour = Number(opts.pxPerHour || opts.hourHeightPx || 56);
    const minHeightPx = Number(opts.minHeightPx || 24);
    const gapPx = opts.gapPx !== undefined ? Number(opts.gapPx) : 2;
    const pxPerMin = pxPerHour / 60;

    // Pass 1: Normalize to half-open logical minute intervals & sort (start ASC, duration DESC)
    const normalized = [];
    for (const ev of events || []) {
      if (!ev) continue;
      let startMin = typeof ev.startMin === "number" ? ev.startMin : -1;
      let endMin = typeof ev.endMin === "number" ? ev.endMin : -1;
      if (startMin < 0) {
        const r = CORE.parseTimeRange(ev.startTime || ev.time, ev.endTime);
        if (!r) continue;
        startMin = r.startMin;
        endMin = r.endMin;
      } else if (endMin <= startMin) {
        endMin = Math.min(1440, startMin + 60);
      }
      const visStart = Math.max(gridStartMin, Math.min(gridEndMin - 15, startMin));
      const visEnd = Math.max(visStart + 15, Math.min(gridEndMin, endMin));
      const colEnd = Math.max(visEnd, visStart + 15);
      normalized.push({
        ...ev,
        startMin,
        endMin,
        visStart,
        visEnd,
        colEnd,
        durationMin: Math.max(15, endMin - startMin),
        col: 0,
        colSpan: 1,
        totalCols: 1,
      });
    }

    normalized.sort((a, b) => {
      if (a.visStart !== b.visStart) return a.visStart - b.visStart;
      const durDiff = (b.visEnd - b.visStart) - (a.visEnd - a.visStart);
      if (durDiff !== 0) return durDiff;
      return String(a.title || a.text || "").localeCompare(String(b.title || b.text || ""));
    });

    // Pass 2: Partition into connected overlap clusters
    const clusters = [];
    let current = [];
    let clusterMaxEnd = -1;
    for (const item of normalized) {
      if (current.length > 0 && item.visStart >= clusterMaxEnd) {
        clusters.push(current);
        current = [];
        clusterMaxEnd = -1;
      }
      current.push(item);
      if (item.colEnd > clusterMaxEnd) clusterMaxEnd = item.colEnd;
    }
    if (current.length > 0) clusters.push(current);

    // Pass 3 & 4: Greedy column assignment + right-expansion (colSpan) per cluster
    const laidOut = [];
    for (const cluster of clusters) {
      const colEnds = [];
      const cols = [];
      for (const item of cluster) {
        let assigned = -1;
        for (let c = 0; c < colEnds.length; c++) {
          if (colEnds[c] <= item.visStart) {
            assigned = c;
            break;
          }
        }
        if (assigned < 0) {
          assigned = colEnds.length;
          colEnds.push(0);
          cols.push([]);
        }
        item.col = assigned;
        colEnds[assigned] = item.colEnd;
        cols[assigned].push(item);
      }

      const totalCols = Math.max(1, cols.length);
      for (const item of cluster) {
        let span = 1;
        while (item.col + span < totalCols) {
          const nextColItems = cols[item.col + span];
          const collides = nextColItems.some((o) => o.visStart < item.colEnd && item.visStart < o.colEnd);
          if (collides) break;
          span++;
        }
        const topPx = Math.round((item.visStart - gridStartMin) * pxPerMin * 100) / 100;
        const rawHeight = (item.visEnd - item.visStart) * pxPerMin - gapPx;
        const heightPx = Math.max(minHeightPx, Math.round(rawHeight * 100) / 100);
        const leftPct = Math.round((item.col / totalCols) * 10000) / 100;
        const widthPct = Math.round((span / totalCols) * 10000) / 100;
        const density = heightPx < 36 ? "micro" : heightPx < 58 ? "compact" : heightPx >= 84 ? "tall" : "normal";
        laidOut.push({
          ...item,
          colSpan: span,
          totalCols,
          topPx,
          heightPx,
          leftPct,
          widthPct,
          density,
        });
      }
    }

    return laidOut;
  },

  CANONICAL_STAGES: ["idea", "script", "ready-to-shoot", "ongoing", "published"],

  getConfiguredChannels(settingsOrChannels = null) {
    const raw = Array.isArray(settingsOrChannels)
      ? settingsOrChannels
      : Array.isArray(settingsOrChannels?.channels)
      ? settingsOrChannels.channels
      : null;
    if (!raw || raw.length === 0) {
      return typeof DEFAULT_CHANNELS !== "undefined" && Array.isArray(DEFAULT_CHANNELS)
        ? DEFAULT_CHANNELS.map((c) => ({ ...c }))
        : [
            { id: "main", name: "Main Channel", basePath: "", avatar: "" },
            { id: "shorts", name: "Short Form", basePath: "", avatar: "" },
          ];
    }
    return raw
      .filter((c) => c && (c.id || c.name))
      .map((c) => ({
        id: String(c.id || c.name || "main").trim().toLowerCase().replace(/[\s-]+/g, "_"),
        name: String(c.name || c.id || "Main Channel").trim(),
        basePath: String(c.basePath || "").trim().replace(/^\/+|\/+$/g, ""),
        scriptFolder: String(c.scriptFolder || "").trim().replace(/^\/+|\/+$/g, ""),
        avatar: String(c.avatar || "").trim(),
      }));
  },

  getDefaultChannelId(settingsOrChannels = null) {
    const list = CORE.getConfiguredChannels(settingsOrChannels);
    return (list[0] && list[0].id) || "main";
  },

  resolveCanonicalScriptFolder(channel = "", format = "", settingsOrOpts = null) {
    const normId = (v) => String(v || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    const isFilePath = (p) => /\.[a-z0-9]{1,8}$/i.test(String(p || "").trim());
    const ch = normId(channel);
    const fmt = String(format || "").trim().toLowerCase();
    const rawChannels = Array.isArray(settingsOrOpts)
      ? settingsOrOpts
      : Array.isArray(settingsOrOpts?.channels)
      ? settingsOrOpts.channels
      : null;
    const contentDir = String(settingsOrOpts?.vp?.contentDir || settingsOrOpts?.contentDir || "1-projects/content")
      .trim()
      .replace(/^\/+|\/+$/g, "");

    if (rawChannels && rawChannels.length > 0) {
      const channels = CORE.getConfiguredChannels(rawChannels);
      const match = ch
        ? channels.find((c) => normId(c.id) === ch || normId(c.name) === ch)
        : channels[0];
      if (match) {
        if (match.scriptFolder && !isFilePath(match.scriptFolder)) {
          return match.scriptFolder;
        }
        if (match.basePath && !isFilePath(match.basePath)) {
          return match.basePath;
        }
        let isLegacyChannelAlias = match.id === "shorts";
        

        if (!isLegacyChannelAlias) {
          if (fmt === "short" || fmt === "shortform" || fmt === "reel") {
            const shortCh = channels.find((c) => c.id === "shorts");
            if (shortCh?.scriptFolder && !isFilePath(shortCh.scriptFolder)) return shortCh.scriptFolder;
            if (shortCh?.basePath && !isFilePath(shortCh.basePath)) return shortCh.basePath;
            return `${contentDir}/scripts/shorts/shoot`;
          }
          return `${contentDir}/scripts/${match.name || match.id}`;
        }
      }
    }

    if (ch === "shorts") return `${contentDir}/scripts/shorts/shoot`;
    

    if (fmt === "short" || fmt === "shortform" || fmt === "reel") {
      return `${contentDir}/scripts/shorts/shoot`;
    }
    if (ch && ch !== "main" && settingsOrOpts) {
      return `${contentDir}/scripts/${String(channel).trim()}`;
    }
    if (ch === "main") {
      return `${contentDir}/scripts/Main Channel`;
    }
    

    return `${contentDir}/scripts/Main Channel`;
  },

  extractBodyWithoutFrontmatter(rawText = "") {
    return String(rawText || "").replace(/^---\r?\n[\s\S]*?\r?\n---(?:\r?\n|$)/, "").trim();
  },

  hashText(str = "") {
    let h = 2166136261;
    const s = String(str || "");
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, "0");
  },

  normalizeScriptMeta(fm = {}, filePath = "", rawBody = "", settingsOrOpts = null) {
    const safeFm = fm && typeof fm === "object" ? fm : {};
    const pathStr = String(filePath || "");
    const slashIdx = pathStr.lastIndexOf("/");
    const folder = slashIdx > 0 ? pathStr.slice(0, slashIdx) : "";
    const fileName = slashIdx >= 0 ? pathStr.slice(slashIdx + 1) : pathStr;
    const name = fileName.replace(/\.md$/i, "");
    const lowerPath = pathStr.toLowerCase();

    // 1. Channel normalization (configured settings.channels + graceful legacy fallback)
    const rawChannels = Array.isArray(settingsOrOpts)
      ? settingsOrOpts
      : Array.isArray(settingsOrOpts?.channels)
      ? settingsOrOpts.channels
      : null;
    const configuredChannels = rawChannels ? CORE.getConfiguredChannels(rawChannels) : [];
    const normCh = (v) => String(v || "").trim().toLowerCase().replace(/[\s-]+/g, "_");
    const rawChVal = Array.isArray(safeFm.channel) ? safeFm.channel[0] : safeFm.channel;
    const rawChClean = normCh(rawChVal);
    let channel = "";
    let inferredSeries = "";
    if (rawChClean) {
      const matchedCfg = configuredChannels.find(
        (c) => normCh(c.id) === rawChClean || normCh(c.name) === rawChClean
      );
      if (matchedCfg) {
        channel = matchedCfg.id;
      } else {
        channel = rawChClean;
        

      }
    }
    const hasExplicitChannel = Boolean(channel);
    if (!channel) {
      // Try matching configured channel scriptFolder, folder basePath (ignoring .base files), or folder name first
      for (const c of configuredChannels) {
        const chFolder =
          c.scriptFolder && !/\.[a-z0-9]{1,8}$/i.test(c.scriptFolder)
            ? c.scriptFolder
            : c.basePath && !/\.[a-z0-9]{1,8}$/i.test(c.basePath)
            ? c.basePath
            : "";
        if (chFolder && lowerPath.startsWith(`${chFolder.toLowerCase()}/`)) {
          channel = c.id;
          break;
        }
        if (c.name && lowerPath.includes(`/${c.name.toLowerCase()}/`)) {
          channel = c.id;
          break;
        }
      }
    }
    if (!channel) {
      

      if (!channel) {
        if (lowerPath.includes("/shorts/")) channel = "shorts";
        else if (configuredChannels.length > 0) channel = configuredChannels[0].id;
        else {
          channel = "main";
          

        }
      }
    }

    // 2. Status normalization (maps legacy "scripting" -> "script", etc.)
    const rawStatus = String(safeFm.status ?? "").trim().toLowerCase();
    const statusAliases = {
      idea: "idea",
      script: "script",
      scripting: "script",
      draft: "script",
      writing: "script",
      "ready-to-shoot": "ready-to-shoot",
      "ready to shoot": "ready-to-shoot",
      ready: "ready-to-shoot",
      shoot: "ready-to-shoot",
      ongoing: "ongoing",
      "in-production": "ongoing",
      "in production": "ongoing",
      filming: "ongoing",
      editing: "ongoing",
      published: "published",
      posted: "published",
      done: "published",
    };
    const hasExplicitStatus = Boolean(rawStatus);
    const status = statusAliases[rawStatus] || "idea";
    const hadLegacyStatus = Boolean(rawStatus && !CORE.CANONICAL_STAGES.includes(rawStatus));

    // 3. Format normalization (resolves type:[longfom] typo & empty/generic "video")
    const rawFmt = String(safeFm.format ?? "").trim().toLowerCase();
    const rawTypeArr = Array.isArray(safeFm.type)
      ? safeFm.type.map((x) => String(x || "").trim().toLowerCase())
      : String(safeFm.type ?? "")
          .replace(/^\[|\]$/g, "")
          .split(",")
          .map((x) => x.replace(/^['"]|['"]$/g, "").trim().toLowerCase())
          .filter(Boolean);
    const hadFormatTypo = rawTypeArr.some((t) => t === "longfom" || t === "shortfom");
    let format = "";
    if (rawFmt === "short" || rawFmt === "shortform" || rawFmt === "reel" || rawFmt === "reels" || rawFmt === "tiktok") {
      format = "short";
    } else if (rawFmt === "longform" || rawFmt === "long" || rawFmt === "long-form") {
      format = "longform";
    } else if (rawTypeArr.some((t) => t === "short" || t === "shortform" || t === "shortfom")) {
      format = "short";
    } else if (rawTypeArr.some((t) => t === "longform" || t === "longfom" || t === "long")) {
      format = "longform";
    }
    const hasExplicitFormat = rawFmt === "longform" || rawFmt === "short";
    if (!format) {
      format = channel === "shorts" ? "short" : "longform";
    }

    // 4. Dates & placeholder guard (32 legacy template files carry fake due: 2025-01-01)
    const extractDate = (v) => {
      const m = String(v || "").match(/(\d{4}-\d{2}-\d{2})/);
      return m ? m[1] : "";
    };
    const rawDue = extractDate(safeFm.due);
    const created = extractDate(safeFm.created);
    const dueIsPlaceholder = rawDue === "2025-01-01" && (created === "2025-01-01" || !created);
    const due = dueIsPlaceholder ? "" : rawDue;

    // 5. Storyboard, Pin, Cover, Series
    const storyboard = String(safeFm.storyboard || "").trim();
    const pinned = safeFm.pinned === true || String(safeFm.pinned || "").toLowerCase() === "true";
    const cover = String(safeFm.cover || safeFm.banner || safeFm.localCoverImage || "").trim();
    const rawCoverPos = Number(safeFm.cover_position ?? safeFm.banner_y);
    const coverPosition = Number.isFinite(rawCoverPos) ? Math.max(0, Math.min(100, Math.round(rawCoverPos))) : 50;
    if (!inferredSeries) {
      

    }
    const series = String(safeFm.series || "").trim() || inferredSeries;

    // 6. Body analysis (word count, template-only detection, first heading, non-script docs)
    const body = CORE.extractBodyWithoutFrontmatter(rawBody);
    const bodyChars = body.length;
    const wordCount = body ? body.split(/\s+/).filter(Boolean).length : 0;
    const isEmptyBody = rawBody !== "" ? bodyChars === 0 : false;
    const isTemplateStub =
      !isEmptyBody &&
      body.includes("*What's this video about in one sentence*") &&
      bodyChars < 3400;
    const headingM = body.match(/^#{1,2}\s+(.+)$/m);
    const firstHeading = headingM
      ? headingM[1]
          .replace(/[*_`~]/g, "")
          .replace(/^[^\w"'$]+/, "")
          .replace(/[\\/:*?"<>|]/g, " ")
          .replace(/\s{2,}/g, " ")
          .trim()
      : "";
    const normBodyForHash = body.replace(/\s+/g, " ").trim();
    const bodyHash = normBodyForHash.length >= 40 && !isTemplateStub ? CORE.hashText(normBodyForHash) : "";

    const lowerName = name.toLowerCase();
    let isLegacyStubDoc = false;
    

    const isNonScriptDoc =
      lowerName.includes("funnel optimization strategy") ||
      lowerName === "short formfunnel" ||
      lowerName === "short form funnel" ||
      isLegacyStubDoc ||
      (lowerName === "untitled" && firstHeading.toLowerCase().includes("funnel optimization strategy"));

    const canonicalFolder = CORE.resolveCanonicalScriptFolder(channel, format, settingsOrOpts);
    const contentDir = String(settingsOrOpts?.vp?.contentDir || settingsOrOpts?.contentDir || "1-projects/content")
      .trim()
      .replace(/^\/+|\/+$/g, "");
    const isInCanonicalFolder =
      isNonScriptDoc
        ? folder === `${contentDir}/docs`
        : folder === canonicalFolder ||
          (canonicalFolder === `${contentDir}/scripts/shorts/shoot` &&
            (folder.startsWith(`${contentDir}/scripts/shorts/shoot/`) ||
              (status === "published" && folder === `${contentDir}/scripts/shorts/posted`)));

    const hook = isTemplateStub || isEmptyBody ? "" : CORE.extractScriptHook(body);
    const outline = isEmptyBody ? [] : CORE.extractScriptOutline(body);
    const rawFmTags = safeFm.tags ?? safeFm.tag;
    const rawTagList = Array.isArray(rawFmTags)
      ? rawFmTags.map((x) => String(x ?? "").trim()).filter(Boolean)
      : typeof rawFmTags === "string" && rawFmTags.trim()
      ? rawFmTags.split(/[,;\r\n]+/).map((x) => x.trim()).filter(Boolean)
      : [];
    const tags = CORE.normalizeObsidianTags(rawTagList);
    const invalidTags = rawTagList.filter((t) => !CORE.isValidObsidianTag(t));

    return {
      name,
      path: pathStr,
      folder,
      channel,
      hasExplicitChannel,
      status,
      rawStatus,
      hasExplicitStatus,
      hadLegacyStatus,
      format,
      hasExplicitFormat,
      hadFormatTypo,
      due,
      rawDue,
      dueIsPlaceholder,
      created,
      storyboard,
      pinned,
      cover,
      coverPosition,
      series,
      tags,
      rawTags: rawTagList,
      invalidTags,
      wordCount,
      bodyChars,
      isEmptyBody,
      isTemplateStub,
      firstHeading,
      hook,
      outline,
      bodyHash,
      isNonScriptDoc,
      canonicalFolder,
      isInCanonicalFolder,
    };
  },

  pairScriptsAndStoryboards(scripts = [], canvases = []) {
    const STOP = new Set([
      "the", "and", "for", "with", "from", "that", "this", "what", "whats", "how",
      "you", "your", "into", "all", "are", "can", "not", "but", "out", "just",
      "my", "in", "of", "to", "on", "is", "it", "vs", "at", "by", "an", "or",
      "be", "do", "so", "up", "here", "heres", "need", "best", "new", "video",
      "review", "guide", "way",
    ]);
    const normSlug = (s) =>
      String(s || "")
        .toLowerCase()
        .replace(/\.canvas$|\.md$/i, "")
        .replace(/[^a-z0-9]+/g, "");
    const tokenize = (s) => {
      const expanded = String(s || "")
        .toLowerCase()
        .replace(/\bevery\s*day\s*carry\b/g, " edc everyday carry ")
        .replace(/\bedc\b/g, " edc everyday carry ")
        .replace(/\bthree\b/g, " 3 three ")
        .replace(/\bwi[-\s]?fi\b/g, " wifi ")
        .replace(/\bexpreiment\b/g, " experiment ")
        .replace(/\bgamimg\b/g, " gaming ")
        .replace(/\bfilmmakign\b/g, " filmmaking ")
        .replace(/\biinteli\b/g, " intelligent ")
        .replace(/\b(2025|2026)\b/g, " ");
      const words = expanded.match(/[a-z0-9]+/g) || [];
      const set = new Set();
      for (const w of words) {
        if (w.length < 2 || STOP.has(w)) continue;
        if (w.length === 2 && !/^\d+$/.test(w) && w !== "pc" && w !== "4k") continue;
        set.add(w);
      }
      return set;
    };
    const cleanRef = (ref) =>
      String(ref || "")
        .replace(/^\[\[|\]\]$/g, "")
        .split("|")[0]
        .trim();

    const cvList = (Array.isArray(canvases) ? canvases : []).map((cv) => ({
      ...cv,
      _slug: normSlug(cv.name),
      _toks: tokenize(cv.name),
      linkedScripts: [],
      suggestedScripts: [],
    }));
    const cvByPath = new Map(cvList.map((cv) => [cv.path, cv]));
    const cvBySlug = new Map();
    for (const cv of cvList) {
      if (!cv._slug) continue;
      const existing = cvBySlug.get(cv._slug);
      if (!existing || (cv.nodeCount || 0) > (existing.nodeCount || 0)) {
        cvBySlug.set(cv._slug, cv);
      }
    }

    const pairedScripts = (Array.isArray(scripts) ? scripts : []).map((sc) => {
      const sTitle = /^untitled(\s*\d+)?$/i.test(sc.name) && sc.firstHeading ? sc.firstHeading : sc.name;
      const sSlug = normSlug(sTitle);
      const sToks = tokenize(sTitle);
      let linkedCanvas = null;
      let suggestedCanvas = null;
      let suggestionScore = 0;

      // Tier 1a: Explicit storyboard: frontmatter link
      const ref = cleanRef(sc.storyboard);
      if (ref) {
        linkedCanvas =
          cvByPath.get(ref) ||
          cvByPath.get(ref.endsWith(".canvas") ? ref : `${ref}.canvas`) ||
          cvList.find((cv) => cv.path.endsWith(`/${ref}`) || cv.path.endsWith(`/${ref}.canvas`)) ||
          cvBySlug.get(normSlug(ref)) ||
          null;
      }

      // Tier 1b: Reverse explicit file node inside canvas JSON pointing to this script
      if (!linkedCanvas) {
        linkedCanvas =
          cvList.find(
            (cv) =>
              Array.isArray(cv.linkedFiles) &&
              cv.linkedFiles.some((lf) => lf === sc.path || normSlug(lf.split("/").pop()) === sSlug)
          ) || null;
      }

      // Tier 2: Deterministic slug/token suggestion (never auto-written)
      if (!linkedCanvas && sSlug.length >= 4 && !sc.isNonScriptDoc) {
        let bestCv = null;
        let bestScore = 0;
        for (const cv of cvList) {
          if (!cv._slug || /^untitled/i.test(cv.name)) continue;
          let score = 0;
          if (cv._slug === sSlug) {
            score = 1.0;
          } else if (
            Math.min(cv._slug.length, sSlug.length) >= 6 &&
            (cv._slug.includes(sSlug) || sSlug.includes(cv._slug))
          ) {
            score = 0.86;
          } else if (sToks.size > 0 && cv._toks.size > 0) {
            let shared = 0;
            for (const tok of sToks) {
              if (cv._toks.has(tok)) shared++;
            }
            if (shared >= 2) {
              const minSz = Math.min(sToks.size, cv._toks.size);
              const maxSz = Math.max(sToks.size, cv._toks.size);
              const jaccard = shared / (sToks.size + cv._toks.size - shared);
              score = (shared / minSz) * 0.5 + (shared / maxSz) * 0.25 + jaccard * 0.25;
              // Guard generic 2-word overlaps (e.g. "budget gaming" monitor vs pc, or "iphone 17" 11 vs 15)
              if (shared === 2 && minSz >= 3 && jaccard < 0.4) score *= 0.78;
            }
          }
          if (score > 0 && (cv.nodeCount || 0) > 0) {
            score = Math.min(1.0, score + 0.06);
          }
          if (score >= 0.64 && (score > bestScore || (score === bestScore && (cv.nodeCount || 0) > (bestCv?.nodeCount || 0)))) {
            bestScore = score;
            bestCv = cv;
          }
        }
        if (bestCv) {
          suggestedCanvas = bestCv;
          suggestionScore = Math.round(bestScore * 100) / 100;
        }
      }

      if (linkedCanvas) {
        linkedCanvas.linkedScripts.push({ name: sc.name, path: sc.path, status: sc.status, channel: sc.channel });
      } else if (suggestedCanvas) {
        suggestedCanvas.suggestedScripts.push({
          name: sc.name,
          path: sc.path,
          status: sc.status,
          channel: sc.channel,
          score: suggestionScore,
        });
      }

      return {
        ...sc,
        linkedCanvas: linkedCanvas
          ? { name: linkedCanvas.name, path: linkedCanvas.path, nodeCount: linkedCanvas.nodeCount || 0 }
          : null,
        suggestedCanvas: suggestedCanvas
          ? {
              name: suggestedCanvas.name,
              path: suggestedCanvas.path,
              nodeCount: suggestedCanvas.nodeCount || 0,
              score: suggestionScore,
            }
          : null,
      };
    });

    const pairedCanvases = cvList.map(({ _slug, _toks, ...rest }) => {
      rest.suggestedScripts.sort((a, b) => (b.score || 0) - (a.score || 0));
      return rest;
    });
    return { scripts: pairedScripts, canvases: pairedCanvases };
  },

  classifyScriptTriage(items = []) {
    const list = Array.isArray(items) ? items : [];
    const byBodyHash = new Map();
    const byNormName = new Map();
    const normName = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

    for (const item of list) {
      if (item.bodyHash) {
        if (!byBodyHash.has(item.bodyHash)) byBodyHash.set(item.bodyHash, []);
        byBodyHash.get(item.bodyHash).push(item.path);
      }
      const nn = normName(item.name);
      if (nn && !/^untitled(\s*\d+)?$/.test(nn)) {
        if (!byNormName.has(nn)) byNormName.set(nn, []);
        byNormName.get(nn).push(item.path);
      }
    }

    const itemByPath = new Map(list.map((it) => [it.path, it]));
    const dupPaths = new Set();
    const dupAdj = new Map();
    const linkGroup = (paths) => {
      if (paths.length < 2) return;
      for (const p of paths) {
        dupPaths.add(p);
        if (!dupAdj.has(p)) dupAdj.set(p, new Set());
        for (const q of paths) {
          if (q !== p) dupAdj.get(p).add(q);
        }
      }
    };
    for (const paths of byBodyHash.values()) linkGroup(paths);
    for (const paths of byNormName.values()) linkGroup(paths);

    // Pick canonical keeper per duplicate cluster: canonical folder > wordCount > mtime
    const dupKeeperByPath = new Map();
    const visitedDup = new Set();
    for (const startPath of dupPaths) {
      if (visitedDup.has(startPath)) continue;
      const cluster = [];
      const stack = [startPath];
      while (stack.length > 0) {
        const cur = stack.pop();
        if (visitedDup.has(cur)) continue;
        visitedDup.add(cur);
        cluster.push(cur);
        for (const nb of dupAdj.get(cur) || []) {
          if (!visitedDup.has(nb)) stack.push(nb);
        }
      }
      cluster.sort((pa, pb) => {
        const a = itemByPath.get(pa) || {};
        const b = itemByPath.get(pb) || {};
        const ca = a.isInCanonicalFolder ? 1 : 0;
        const cb = b.isInCanonicalFolder ? 1 : 0;
        if (cb !== ca) return cb - ca;
        if ((b.wordCount || 0) !== (a.wordCount || 0)) return (b.wordCount || 0) - (a.wordCount || 0);
        return (b.mtime || 0) - (a.mtime || 0);
      });
      const keeper = cluster[0];
      for (const p of cluster) dupKeeperByPath.set(p, { keeper, siblings: cluster.filter((x) => x !== p) });
    }

    const counts = {
      total: 0,
      untitled: 0,
      duplicate: 0,
      wrongFolder: 0,
      missingMeta: 0,
      nonScriptDoc: 0,
    };
    const triageItems = [];
    const byPath = new Map();

    for (const item of list) {
      const reasons = [];
      const isUntitled = /^untitled(\s*\d+)?$/i.test(item.name || "");
      if (isUntitled) {
        reasons.push({
          code: "untitled",
          label: item.wordCount > 0 ? `Untitled (${item.wordCount.toLocaleString()}w)` : "Untitled",
          severity: item.wordCount > 0 ? "high" : "low",
        });
      }
      const dupInfo = dupKeeperByPath.get(item.path) || null;
      const isDuplicateKeeper = Boolean(dupInfo && dupInfo.keeper === item.path);
      if (dupPaths.has(item.path)) {
        reasons.push({
          code: "duplicate",
          label: isDuplicateKeeper ? "Keep ✓ (Dup)" : "Duplicate copy",
          severity: isDuplicateKeeper ? "keep" : "high",
        });
      }
      if (item.isNonScriptDoc && !item.isInCanonicalFolder) {
        reasons.push({ code: "non-script-doc", label: "Reference Doc", severity: "medium" });
      } else if (!item.isInCanonicalFolder) {
        reasons.push({ code: "wrong-folder", label: "Wrong Folder", severity: "medium" });
      }
      if (!item.isNonScriptDoc) {
        if (!item.hasExplicitChannel) reasons.push({ code: "no-channel", label: "No Channel", severity: "medium" });
        if (item.hadLegacyStatus) reasons.push({ code: "legacy-status", label: `Status: ${item.rawStatus}`, severity: "medium" });
        else if (!item.hasExplicitStatus) reasons.push({ code: "no-status", label: "No Status", severity: "low" });
        if (item.hadFormatTypo) reasons.push({ code: "format-typo", label: "Format Typo", severity: "low" });
        if (item.dueIsPlaceholder) reasons.push({ code: "placeholder-due", label: "Due 2025-01-01", severity: "medium" });
      }

      const needsTriage = reasons.length > 0;
      const severityScore = reasons.reduce(
        (acc, r) => acc + (r.severity === "high" ? 30 : r.severity === "medium" ? 12 : 4),
        0
      );
      const entry = {
        ...item,
        isUntitled,
        isDuplicate: dupPaths.has(item.path),
        isDuplicateKeeper,
        duplicateSiblings: dupInfo ? dupInfo.siblings : [],
        duplicateKeeperPath: dupInfo ? dupInfo.keeper : "",
        triageReasons: reasons,
        needsTriage,
        severityScore,
      };
      byPath.set(item.path, entry);
      if (needsTriage) {
        triageItems.push(entry);
        counts.total++;
        if (isUntitled) counts.untitled++;
        if (dupPaths.has(item.path)) counts.duplicate++;
        if (!item.isInCanonicalFolder && !item.isNonScriptDoc) counts.wrongFolder++;
        if (item.isNonScriptDoc && !item.isInCanonicalFolder) counts.nonScriptDoc++;
        if (!item.isNonScriptDoc && (!item.hasExplicitChannel || !item.hasExplicitStatus || item.hadLegacyStatus || item.hadFormatTypo || item.dueIsPlaceholder)) {
          counts.missingMeta++;
        }
      }
    }

    triageItems.sort(
      (a, b) =>
        b.severityScore - a.severityScore ||
        (b.wordCount || 0) - (a.wordCount || 0) ||
        (b.mtime || 0) - (a.mtime || 0)
    );
    return { triageItems, byPath, counts, dupPaths };
  },

  buildScriptReorgPlan(items = [], canvases = []) {
    const list = Array.isArray(items) ? items : [];
    const { byPath } = CORE.classifyScriptTriage(list);
    const enriched = list.map((it) => byPath.get(it.path) || it);

    // Pick one canonical keeper per duplicate group (exact bodyHash first, then colliding basename)
    const bodyGroups = new Map();
    const nameGroups = new Map();
    const normName = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
    for (const it of enriched) {
      if (it.bodyHash) {
        if (!bodyGroups.has(it.bodyHash)) bodyGroups.set(it.bodyHash, []);
        bodyGroups.get(it.bodyHash).push(it);
      }
      const nn = normName(it.name);
      if (nn && !it.isUntitled) {
        if (!nameGroups.has(nn)) nameGroups.set(nn, []);
        nameGroups.get(nn).push(it);
      }
    }
    const loserDupPaths = new Set();
    const qualityScore = (it) =>
      (it.isUntitled ? -50 : 0) +
      (it.isInCanonicalFolder ? 18 : 0) +
      (it.hasExplicitChannel ? 10 : 0) +
      (it.hasExplicitStatus ? 8 : 0) +
      (it.due && !it.dueIsPlaceholder ? 6 : 0) +
      Math.min(40, Math.floor((it.wordCount || 0) / 50)) +
      (it.mtime ? Math.min(10, Math.floor(it.mtime / 1e12)) : 0);

    for (const grp of bodyGroups.values()) {
      if (grp.length < 2) continue;
      const sorted = grp.slice().sort((a, b) => qualityScore(b) - qualityScore(a) || (b.mtime || 0) - (a.mtime || 0));
      for (const loser of sorted.slice(1)) loserDupPaths.add(loser.path);
    }
    for (const grp of nameGroups.values()) {
      const remaining = grp.filter((it) => !loserDupPaths.has(it.path));
      if (remaining.length < 2) continue;
      const sorted = remaining.slice().sort((a, b) => qualityScore(b) - qualityScore(a) || (b.mtime || 0) - (a.mtime || 0));
      for (const loser of sorted.slice(1)) loserDupPaths.add(loser.path);
    }

    const reservedTargets = new Set(enriched.map((it) => it.path));
    const uniqueTarget = (folder, baseName) => {
      const cleanBase = String(baseName || "Untitled").replace(/[\\/:*?"<>|]/g, "").trim() || "Untitled";
      let cand = `${folder}/${cleanBase}.md`;
      let n = 2;
      while (reservedTargets.has(cand)) {
        cand = `${folder}/${cleanBase} (${n}).md`;
        n++;
      }
      reservedTargets.add(cand);
      return cand;
    };

    const ops = [];
    for (const it of enriched) {
      // 1. Archive verified duplicate copies (opt-in checkedByDefault: false)
      if (loserDupPaths.has(it.path)) {
        const dest = uniqueTarget("4-archives/content-cleanup/duplicates", it.name);
        ops.push({
          id: `dup:${it.path}`,
          category: "duplicates",
          checkedByDefault: false,
          kind: "archive",
          path: it.path,
          targetPath: dest,
          fmPatch: null,
          label: `${it.name} (duplicate)`,
          detail: `${it.path} → ${dest}`,
        });
        continue;
      }

      // 2. Empty untitled stubs -> optional archive (opt-in)
      if (it.isUntitled && it.isEmptyBody) {
        const dest = uniqueTarget("4-archives/content-cleanup/empty", it.name);
        ops.push({
          id: `empty:${it.path}`,
          category: "empty",
          checkedByDefault: false,
          kind: "archive",
          path: it.path,
          targetPath: dest,
          fmPatch: null,
          label: `${it.name} (empty)`,
          detail: `${it.path} → ${dest}`,
        });
        continue;
      }

      // 3. Move non-script strategy/reference docs out of scripts/
      if (it.isNonScriptDoc && !it.isInCanonicalFolder) {
        const targetBase = it.isUntitled && it.firstHeading ? it.firstHeading : it.name;
        const dest = uniqueTarget("1-projects/content/docs", targetBase);
        ops.push({
          id: `doc:${it.path}`,
          category: "docs",
          checkedByDefault: true,
          kind: "move",
          path: it.path,
          targetPath: dest,
          fmPatch: null,
          label: targetBase,
          detail: `${it.path} → ${dest}`,
        });
        continue;
      }

      // 4. Rename non-empty Untitled scripts using their H1 heading + move to canonical folder
      const fmPatch = {};
      if (!it.hasExplicitChannel) fmPatch.channel = it.channel;
      if (!it.hasExplicitStatus || it.hadLegacyStatus) fmPatch.status = it.status;
      if (!it.hasExplicitFormat || it.hadFormatTypo) fmPatch.format = it.format;
      if (it.dueIsPlaceholder) fmPatch.due = "";
      if (it.series) fmPatch.series = it.series;
      const hasFmChanges = Object.keys(fmPatch).length > 0;

      if (it.isUntitled && it.firstHeading) {
        const dest = uniqueTarget(it.canonicalFolder, it.firstHeading.slice(0, 72));
        ops.push({
          id: `untitled:${it.path}`,
          category: "rename",
          checkedByDefault: true,
          kind: "move-and-fm",
          path: it.path,
          targetPath: dest,
          fmPatch: Object.assign({ channel: it.channel, status: it.wordCount > 150 ? "script" : it.status, format: it.format }, fmPatch),
          label: `${it.name} → ${it.firstHeading.slice(0, 48)}`,
          detail: `${it.path} → ${dest}`,
        });
        continue;
      }

      // 5. Move misplaced scripts to canonical channel folder (with FM normalization if needed)
      if (!it.isInCanonicalFolder) {
        const dest = uniqueTarget(it.canonicalFolder, it.name);
        ops.push({
          id: `move:${it.path}`,
          category: "move",
          checkedByDefault: true,
          kind: hasFmChanges ? "move-and-fm" : "move",
          path: it.path,
          targetPath: dest,
          fmPatch: hasFmChanges ? fmPatch : null,
          label: it.name,
          detail: `${it.path} → ${dest}`,
        });
        continue;
      }

      // 6. Frontmatter normalization in place
      if (hasFmChanges) {
        const changes = Object.entries(fmPatch)
          .map(([k, v]) => `${k}: ${v === "" ? "(clear)" : v}`)
          .join(", ");
        ops.push({
          id: `fm:${it.path}`,
          category: "frontmatter",
          checkedByDefault: true,
          kind: "fm",
          path: it.path,
          targetPath: it.path,
          fmPatch,
          label: it.name,
          detail: changes,
        });
      }

      // 7. High-confidence storyboard link suggestion
      if (!it.linkedCanvas && it.suggestedCanvas && (it.suggestedCanvas.score || 0) >= 0.72) {
        ops.push({
          id: `pair:${it.path}`,
          category: "pair",
          checkedByDefault: true,
          kind: "fm",
          path: it.path,
          targetPath: it.path,
          fmPatch: { storyboard: `[[${it.suggestedCanvas.name}.canvas]]` },
          label: `${it.name} ↔ ${it.suggestedCanvas.name}`,
          detail: `storyboard: [[${it.suggestedCanvas.name}.canvas]]`,
        });
      }
    }

    // Also detect misplaced populated canvases inside scripts/ (e.g. scripts/Every Day Carry.canvas)
    for (const cv of Array.isArray(canvases) ? canvases : []) {
      if (cv.path.startsWith("1-projects/content/scripts/") && (cv.nodeCount || 0) > 0) {
        const dest = `1-projects/content/STORYBOARD/${cv.name}.canvas`;
        if (!canvases.some((o) => o.path === dest)) {
          ops.push({
            id: `canvas:${cv.path}`,
            category: "move",
            checkedByDefault: true,
            kind: "move",
            path: cv.path,
            targetPath: dest,
            fmPatch: null,
            label: `${cv.name}.canvas`,
            detail: `${cv.path} → ${dest}`,
          });
        }
      }
    }

    return ops;
  },

  /* ==========================================================================
     ROUND 2 + WAVE 23 PURE CORE HELPERS:
     Zero-Alloc O(Q·T) Fuzzy Search + 1-Edit Typo Tolerance + Structured Query
     ========================================================================== */
  _fzBufs: { cap: 0, rowCap: 0, dPrev: null, dCur: null, mPrev: null, mCur: null, prevCol: null, colMap: null, bFlags: null },

  _foldSearchText(str) {
    const s = String(str || "");
    // Only invoke NFD diacritic folding when Latin accented characters are present
    // (punctuation like em-dash '—' or middot '·' stay on the zero-alloc fast path!)
    if (!/[\u00c0-\u024f\u1e00-\u1eff]/.test(s)) return { folded: s.toLowerCase(), map: null };
    let out = "";
    const map = [];
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      const code = s.charCodeAt(i);
      if (code < 0x00c0 || (code > 0x024f && (code < 0x1e00 || code > 0x1eff))) {
        out += ch.toLowerCase();
        map.push(i);
      } else {
        const norm = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
        for (let k = 0; k < norm.length; k++) {
          out += norm[k];
          map.push(i);
        }
      }
    }
    return { folded: out, map };
  },

  _damerauWithin1(a, b) {
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    if (la === lb) {
      let diff = 0;
      for (let i = 0; i < la; i++) {
        if (a.charCodeAt(i) !== b.charCodeAt(i)) {
          if (i + 1 < la && a.charCodeAt(i) === b.charCodeAt(i + 1) && a.charCodeAt(i + 1) === b.charCodeAt(i)) {
            diff++;
            i++;
          } else {
            diff++;
          }
          if (diff > 1) return false;
        }
      }
      return diff <= 1;
    }
    const shortS = la < lb ? a : b;
    const longS = la < lb ? b : a;
    let si = 0;
    let li = 0;
    let edits = 0;
    while (si < shortS.length && li < longS.length) {
      if (shortS.charCodeAt(si) === longS.charCodeAt(li)) {
        si++;
        li++;
      } else {
        edits++;
        if (edits > 1) return false;
        li++;
      }
    }
    return true;
  },

  fuzzyScore(query, target) {
    const rawQ = String(query || "").trim();
    const rawT = String(target || "");
    if (!rawQ) return { score: 0, indices: [] };
    if (!rawT) return null;

    const qFold = CORE._foldSearchText(rawQ);
    const tFold = CORE._foldSearchText(rawT);
    const q = qFold.folded;
    const t = tFold.folded;
    const tMap = tFold.map;
    const qLen = q.length;
    const tLen = t.length;
    if (qLen === 0) return { score: 0, indices: [] };

    const mapIdx = (j) => (tMap ? tMap[j] : j);
    const isSepCode = (cc) =>
      cc === 32 ||
      cc === 45 ||
      cc === 95 ||
      cc === 47 ||
      cc === 46 ||
      cc === 58 ||
      cc === 124 ||
      cc === 40 ||
      cc === 41 ||
      cc === 91 ||
      cc === 93 ||
      cc === 183;
    const isBoundary = (j) => {
      if (j === 0) return true;
      const origJ = mapIdx(j);
      if (origJ === 0) return true;
      const prevCode = rawT.charCodeAt(origJ - 1);
      if (isSepCode(prevCode)) return true;
      const curCode = rawT.charCodeAt(origJ);
      return prevCode >= 97 && prevCode <= 122 && curCode >= 65 && curCode <= 90;
    };

    // Fast path 1: Exact match or exact prefix
    if (qLen <= tLen) {
      if (t === q) {
        const indices = new Array(qLen);
        for (let i = 0; i < qLen; i++) indices[i] = mapIdx(i);
        return { score: 1000 - tLen * 0.05, indices };
      }
      if (t.startsWith(q)) {
        const indices = new Array(qLen);
        for (let i = 0; i < qLen; i++) indices[i] = mapIdx(i);
        return { score: 850 - (tLen - qLen) * 0.2, indices };
      }

      // Fast path 2: Contiguous substring (preferring word-boundary occurrence)
      let subIdx = t.indexOf(q);
      if (subIdx >= 0) {
        let bestSub = subIdx;
        while (subIdx >= 0) {
          if (isBoundary(subIdx)) {
            bestSub = subIdx;
            break;
          }
          subIdx = t.indexOf(q, subIdx + 1);
        }
        const bBonus = isBoundary(bestSub) ? 650 : 480;
        const score = bBonus - bestSub * 1.5 - (tLen - qLen) * 0.25;
        const indices = new Array(qLen);
        for (let i = 0; i < qLen; i++) indices[i] = mapIdx(bestSub + i);
        return { score, indices };
      }

      // Subsequence guard + Zero-Alloc O(Q·T) DP (linear-time M recurrence, no inner p-loop)
      let qi = 0;
      for (let ti = 0; ti < tLen && qi < qLen; ti++) {
        if (t.charCodeAt(ti) === q.charCodeAt(qi)) qi++;
      }
      if (qi === qLen) {
        const NEG = -1e9;
        const GAP = 0.85;
        const bufs = CORE._fzBufs;
        if (bufs.rowCap < tLen) {
          const nextRow = Math.max(tLen, 256);
          bufs.rowCap = nextRow;
          bufs.dPrev = new Float64Array(nextRow);
          bufs.dCur = new Float64Array(nextRow);
          bufs.mPrev = new Float64Array(nextRow);
          bufs.mCur = new Float64Array(nextRow);
          bufs.colMap = new Int32Array(nextRow);
          bufs.bFlags = new Uint8Array(nextRow);
        }
        const cells = qLen * tLen;
        if (bufs.cap < cells) {
          bufs.cap = Math.max(cells, 4096);
          bufs.prevCol = new Int32Array(bufs.cap);
        }
        const bFlags = bufs.bFlags;
        for (let j = 0; j < tLen; j++) bFlags[j] = isBoundary(j) ? 1 : 0;

        let dPrev = bufs.dPrev;
        let dCur = bufs.dCur;
        let mPrev = bufs.mPrev;
        let mCur = bufs.mCur;
        const prevCol = bufs.prevCol;
        const colMap = bufs.colMap;

        for (let i = 0; i < qLen; i++) {
          const qc = q.charCodeAt(i);
          const rowOff = i * tLen;
          let runBest = NEG;
          let runBestCol = -1;
          let matchedAny = false;

          for (let j = 0; j < i; j++) {
            dCur[j] = NEG;
            mCur[j] = NEG;
          }
          for (let j = i; j < tLen; j++) {
            // Propagate decayed running max across gap in O(1): best(p < j) of D[i-1][p] - (j - p - 1) * GAP
            if (i > 0) {
              const prevDiag = dPrev[j - 1];
              const decayed = runBest > NEG / 2 ? runBest - GAP : NEG;
              if (prevDiag >= decayed) {
                runBest = prevDiag;
                runBestCol = j - 1;
              } else {
                runBest = decayed;
              }
            }

            if (t.charCodeAt(j) === qc) {
              matchedAny = true;
              const bBonus = bFlags[j] ? 18 : 0;
              let diag = NEG;
              let src = -1;
              if (i === 0) {
                diag = 40 + bBonus - j * 0.8;
              } else {
                const consec = dPrev[j - 1] > NEG / 2 ? dPrev[j - 1] + 15 + bBonus : NEG;
                const jump = runBest > NEG / 2 ? runBest + (runBestCol === j - 1 ? 15 : 0) + bBonus : NEG;
                if (consec >= jump) {
                  diag = consec;
                  src = j - 1;
                } else {
                  diag = jump;
                  src = runBestCol;
                }
              }
              dCur[j] = diag;
              prevCol[rowOff + j] = src;
            } else {
              dCur[j] = NEG;
              prevCol[rowOff + j] = -1;
            }
            const prevM = j > 0 ? mCur[j - 1] : NEG;
            mCur[j] = dCur[j] > prevM ? dCur[j] : prevM;
          }
          if (!matchedAny) return null;
          // Swap row buffers (zero alloc!)
          const tmpD = dPrev;
          dPrev = dCur;
          dCur = tmpD;
          const tmpM = mPrev;
          mPrev = mCur;
          mCur = tmpM;
          if (i === qLen - 1) {
            let endCol = -1;
            let bestScore = NEG;
            for (let j = qLen - 1; j < tLen; j++) {
              if (dPrev[j] > bestScore) {
                bestScore = dPrev[j];
                endCol = j;
              }
            }
            if (endCol < 0 || bestScore <= NEG / 2) return null;
            const indices = new Array(qLen);
            let col = endCol;
            for (let r = qLen - 1; r >= 0; r--) {
              indices[r] = mapIdx(col);
              col = prevCol[r * tLen + col];
            }
            const finalScore = Math.max(1, Math.round((bestScore - (tLen - qLen) * 0.2) * 100) / 100);
            return { score: finalScore, indices };
          }
        }
      }
    }

    // Fallback: 1-edit Damerau-Levenshtein typo tolerance for tokens >= 4 chars
    if (qLen >= 4 && !/\s/.test(q)) {
      let bestTypo = null;
      let start = 0;
      while (start < tLen) {
        while (start < tLen && isSepCode(t.charCodeAt(start))) start++;
        if (start >= tLen) break;
        let end = start;
        while (end < tLen && !isSepCode(t.charCodeAt(end))) end++;
        const wordLen = end - start;
        if (wordLen >= 3) {
          const word = t.slice(start, end);
          const prefLen = Math.min(wordLen, qLen + 1);
          const matchedWhole = Math.abs(wordLen - qLen) <= 1 && CORE._damerauWithin1(q, word);
          const matchedPref = !matchedWhole && wordLen > qLen && CORE._damerauWithin1(q, word.slice(0, qLen));
          const matchedShortPref = !matchedWhole && !matchedPref && prefLen >= 4 && CORE._damerauWithin1(q, word.slice(0, prefLen));
          if (matchedWhole || matchedPref || matchedShortPref) {
            const base = matchedWhole ? (start === 0 ? 220 : 190) : start === 0 ? 170 : 145;
            const sc = Math.max(1, Math.round((base - start * 1.2 - (tLen - qLen) * 0.15) * 100) / 100);
            if (!bestTypo || sc > bestTypo.score) {
              const spanLen = matchedWhole ? wordLen : Math.min(wordLen, qLen);
              const indices = new Array(spanLen);
              for (let k = 0; k < spanLen; k++) indices[k] = mapIdx(start + k);
              bestTypo = { score: sc, indices, typo: true };
            }
          }
        }
        start = end + 1;
      }
      if (bestTypo) return bestTypo;
    }

    return null;
  },

  parseStructuredQuery(rawQuery) {
    const src = String(rawQuery || "").trim();
    if (!src) return { clauses: [], hasStructured: false };
    const clauses = [];
    let hasStructured = false;
    const re = /(-)?(?:([a-zA-Z]+):)?(?:"([^"]+)"|(\S+))/g;
    let m;
    while ((m = re.exec(src)) !== null) {
      const negated = Boolean(m[1]);
      let key = m[2] ? m[2].toLowerCase() : "";
      let val = (m[3] !== undefined ? m[3] : m[4] || "").trim();
      const quoted = m[3] !== undefined;
      if (!val) continue;
      if (!key && val.startsWith("#") && val.length > 1) {
        key = "tag";
        val = val.slice(1);
      }
      if (key === "p") key = "priority";
      if (key === "path") key = "folder";
      if (key === "cat" || key === "collection") key = "space";
      if (key || negated || quoted) hasStructured = true;
      clauses.push({ key, value: val, valueLower: CORE._foldSearchText(val).folded, negated, quoted });
    }
    return { clauses, hasStructured };
  },

  matchStructuredQuery(query, item, opts = {}) {
    const parsed = typeof query === "string" ? CORE.parseStructuredQuery(query) : query;
    if (!parsed || !Array.isArray(parsed.clauses) || parsed.clauses.length === 0) return true;
    if (!item || typeof item !== "object") return false;

    const today = String(opts.todayIso || new Date().toISOString().slice(0, 10)).slice(0, 10);
    const rawTags = Array.isArray(item.tags) ? item.tags : [];
    const tagSet = new Set(rawTags.map((tg) => CORE._foldSearchText(String(tg || "").replace(/^#+/, "")).folded).filter(Boolean));
    const titleStr = String(item.title || item.text || item.name || item.basename || "");
    const folderStr = String(item.folder || item.path || item.file || item.listName || item.list || item.section || "");
    const domainStr = String(item.domain || opts.domain || item.url || "");
    const spaceStr = String(
      item.space ||
        item.kind ||
        item.category ||
        item.source ||
        opts.kind ||
        (Array.isArray(item.collections) ? item.collections.join(" ") : "") ||
        (Array.isArray(item.channels) ? item.channels.join(" ") : "")
    );
    const statusStr = String(item.status || (item.done || item.completed ? "done" : "open")).toLowerCase();
    const prioStr = String(item.priority || "").toLowerCase();
    const dueStr = String(item.due || "").trim().slice(0, 10);
    const hayRaw = [
      titleStr,
      folderStr,
      domainStr,
      spaceStr,
      item.sub || "",
      item.notes || item.description || item.snippet || "",
      item.due || "",
      ...rawTags.map((tg) => `#${tg} ${tg}`),
    ]
      .filter(Boolean)
      .join(" ");
    const hayFold = CORE._foldSearchText(hayRaw).folded;
    const titleFold = CORE._foldSearchText(titleStr).folded;

    const addDays = (iso, d) => {
      const dt = new Date(`${iso}T00:00:00Z`);
      if (Number.isNaN(dt.getTime())) return iso;
      dt.setUTCDate(dt.getUTCDate() + d);
      return dt.toISOString().slice(0, 10);
    };

    for (const c of parsed.clauses) {
      let ok = false;
      const v = c.valueLower;
      if (c.key === "tag") {
        const clean = v.replace(/^#+/, "");
        ok = tagSet.has(clean) || Array.from(tagSet).some((t) => t.includes(clean));
      } else if (c.key === "folder") {
        ok = CORE._foldSearchText(folderStr).folded.includes(v);
      } else if (c.key === "domain") {
        ok = CORE._foldSearchText(domainStr).folded.includes(v);
      } else if (c.key === "space" || c.key === "kind") {
        ok = CORE._foldSearchText(spaceStr).folded.includes(v);
      } else if (c.key === "status") {
        ok = statusStr === v || statusStr.includes(v);
      } else if (c.key === "priority") {
        ok = prioStr === v || (v === "high" && (prioStr === "high" || prioStr === "urgent" || prioStr === "p1"));
      } else if (c.key === "due") {
        if (v === "today") ok = dueStr === today;
        else if (v === "tomorrow") ok = dueStr === addDays(today, 1);
        else if (v === "overdue") ok = Boolean(dueStr && dueStr < today && !item.done && !item.completed);
        else if (v === "week" || v === "7d") ok = Boolean(dueStr && dueStr >= today && dueStr <= addDays(today, 7));
        else if (v === "none" || v === "nodue") ok = !dueStr;
        else if (v.startsWith("<")) ok = Boolean(dueStr && dueStr < v.slice(1));
        else if (v.startsWith(">")) ok = Boolean(dueStr && dueStr > v.slice(1));
        else ok = dueStr.startsWith(v);
      } else if (c.key === "is") {
        if (v === "done" || v === "completed") ok = Boolean(item.done || item.completed || statusStr === "done");
        else if (v === "open" || v === "active") ok = !item.done && !item.completed && statusStr !== "done" && statusStr !== "archived";
        else if (v === "overdue") ok = Boolean(dueStr && dueStr < today && !item.done && !item.completed);
        else if (v === "today") ok = dueStr === today;
        else if (v === "starred") ok = Boolean(item.starred);
        else if (v === "flagged") ok = Boolean(item.flagged);
        else if (v === "pinned") ok = Boolean(item.pinned);
        else if (v === "unread") ok = statusStr === "unread" || Boolean(item.unread);
        else if (v === "read") ok = statusStr === "read" || (item.unread === false && statusStr !== "unread");
        else if (v === "archived") ok = Boolean(item.archived || statusStr === "archived");
        else if (v === "recurring" || v === "repeat") ok = Boolean(item.recurrence || item.repeat);
        else if (v === "timed") ok = Boolean(item.startTime || item.timeLabel || item.time);
        else ok = statusStr === v;
      } else if (c.quoted) {
        ok = hayFold.includes(v);
      } else {
        ok = hayFold.includes(v);
        if (!ok && v.length >= 4 && !c.negated) {
          const fz = CORE.fuzzyScore(v, titleStr || hayRaw);
          ok = Boolean(fz && fz.score > 0);
        }
      }
      if (c.negated ? ok : !ok) return false;
    }
    return true;
  },

  computeDailyCapacity(tasks = [], events = [], capacityMin = 480) {
    const cap = Math.max(60, Number(capacityMin) || 480);
    let blockedMin = 0;
    let blockCount = 0;

    for (const t of Array.isArray(tasks) ? tasks : []) {
      if (!t || !t.startTime) continue;
      const r = CORE.parseTimeRange(t.startTime, t.endTime || "", 60);
      if (r && r.durationMin > 0) {
        blockedMin += r.durationMin;
        blockCount++;
      }
    }
    for (const ev of Array.isArray(events) ? events : []) {
      if (!ev || !/^\d{1,2}:\d{2}/.test(String(ev.time || ""))) continue;
      const r = CORE.parseTimeRange(ev.time, "", 60);
      if (r && r.durationMin > 0) {
        blockedMin += r.durationMin;
        blockCount++;
      }
    }

    const pct = Math.round((blockedMin / cap) * 100);
    const blockedLbl = blockedMin > 0 ? CORE.formatDuration(blockedMin) : "0m";
    return {
      blockedMin,
      capacityMin: cap,
      pct,
      overBudget: blockedMin > cap,
      blockCount,
      label: `${blockedLbl} / ${CORE.formatDuration(cap)}`,
    };
  },

  parseRecurrence(rawLine) {
    const s = String(rawLine || "");
    if (!s) return null;
    const fieldM = s.match(/\[repeat::\s*([^\]]+)\]/i);
    const emojiM = s.match(/🔁\s*(every\s+(?:\d+\s+)?(?:days?|weekdays?|weekends?|weeks?|months?|years?)(?:\s+on\s+[a-z0-9,\s]+)?|daily|weekdays?|weekends?|weekly|monthly(?:\s+on\s+\d{1,2})?|yearly|(?:mon|tue|wed|thu|fri|sat|sun)(?:\s*,\s*(?:mon|tue|wed|thu|fri|sat|sun))*)/i);
    const raw = fieldM ? fieldM[0] : emojiM ? emojiM[0] : "";
    const expr = (fieldM ? fieldM[1] : emojiM ? emojiM[1] : "").trim().toLowerCase();
    if (!expr) return null;

    const DAY_MAP = {
      sun: 0, sunday: 0, su: 0,
      mon: 1, monday: 1, mo: 1,
      tue: 2, tues: 2, tuesday: 2, tu: 2,
      wed: 3, wednesday: 3, we: 3,
      thu: 4, thur: 4, thurs: 4, thursday: 4, th: 4,
      fri: 5, friday: 5, fr: 5,
      sat: 6, saturday: 6, sa: 6,
    };
    const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const DAY_SLUGS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];
    const ORDER = [1, 2, 3, 4, 5, 6, 0];

    if (expr === "daily" || expr === "day" || expr === "every day" || expr === "every 1 day" || expr === "1d") {
      return { kind: "days", interval: 1, token: "daily", label: "Daily", raw };
    }
    if (expr === "weekday" || expr === "weekdays" || expr === "every weekday" || expr === "every weekdays") {
      return { kind: "weekdays", interval: 1, token: "weekdays", label: "Weekdays", raw };
    }
    if (expr === "weekend" || expr === "weekends" || expr === "every weekend" || expr === "every weekends") {
      return { kind: "byday", interval: 1, days: [6, 0], token: "weekends", label: "Weekends", raw };
    }
    if (expr === "weekly" || expr === "week" || expr === "every week" || expr === "every 1 week" || expr === "1w") {
      return { kind: "weeks", interval: 1, token: "weekly", label: "Weekly", raw };
    }
    if (expr === "monthly" || expr === "month" || expr === "every month" || expr === "every 1 month" || expr === "1m") {
      return { kind: "months", interval: 1, token: "monthly", label: "Monthly", raw };
    }
    if (expr === "yearly" || expr === "year" || expr === "every year" || expr === "every 1 year" || expr === "1y" || expr === "annually") {
      return { kind: "years", interval: 1, token: "yearly", label: "Yearly", raw };
    }

    // Custom specific weekdays: "mon,wed,fri" or "every 2w on mon,wed"
    const byDayM = expr.match(/^(?:every\s+)?(?:(\d+)\s*(?:w|week|weeks)\s+on\s+)?([a-z,\s]+)$/);
    if (byDayM) {
      const toks = byDayM[2].split(/[\s,]+/).map((t) => t.trim()).filter(Boolean);
      if (toks.length > 0 && toks.every((t) => DAY_MAP[t] !== undefined)) {
        const set = new Set(toks.map((t) => DAY_MAP[t]));
        const days = ORDER.filter((d) => set.has(d));
        const n = Math.max(1, Number(byDayM[1] || 1));
        const slugStr = days.map((d) => DAY_SLUGS[d]).join(",");
        const lblStr = days.map((d) => DAY_NAMES[d]).join(", ");
        if (n === 1 && days.length === 5 && !set.has(0) && !set.has(6)) {
          return { kind: "weekdays", interval: 1, token: "weekdays", label: "Weekdays", raw };
        }
        if (n === 1 && days.length === 2 && set.has(0) && set.has(6)) {
          return { kind: "byday", interval: 1, days: [6, 0], token: "weekends", label: "Weekends", raw };
        }
        return {
          kind: "byday",
          interval: n,
          days,
          token: n === 1 ? slugStr : `every ${n}w on ${slugStr}`,
          label: n === 1 ? lblStr : `Every ${n}w · ${lblStr}`,
          raw,
        };
      }
    }

    // Custom monthly day-of-month: "monthly on 15" or "every 2m on 1"
    const domM = expr.match(/^(?:every\s+)?(?:monthly|month|(\d+)\s*(?:m|mo|month|months))\s+on\s+(\d{1,2})(?:st|nd|rd|th)?$/);
    if (domM) {
      const n = Math.max(1, Number(domM[1] || 1));
      const dom = Math.max(1, Math.min(31, Number(domM[2])));
      return {
        kind: "monthday",
        interval: n,
        dayOfMonth: dom,
        token: n === 1 ? `monthly on ${dom}` : `every ${n}m on ${dom}`,
        label: n === 1 ? `Monthly · Day ${dom}` : `Every ${n}mo · Day ${dom}`,
        raw,
      };
    }

    const shortM = expr.match(/^(\d+)\s*([dwmy])$/);
    if (shortM) {
      const n = Math.max(1, Number(shortM[1]));
      const u = shortM[2];
      if (u === "d") return { kind: "days", interval: n, token: n === 1 ? "daily" : `${n}d`, label: n === 1 ? "Daily" : `Every ${n}d`, raw };
      if (u === "w") return { kind: "weeks", interval: n, token: n === 1 ? "weekly" : `${n}w`, label: n === 1 ? "Weekly" : `Every ${n}w`, raw };
      if (u === "m") return { kind: "months", interval: n, token: n === 1 ? "monthly" : `${n}m`, label: n === 1 ? "Monthly" : `Every ${n}mo`, raw };
      if (u === "y") return { kind: "years", interval: n, token: n === 1 ? "yearly" : `${n}y`, label: n === 1 ? "Yearly" : `Every ${n}y`, raw };
    }
    const everyM = expr.match(/^every\s+(\d+)\s*(days?|weeks?|months?|years?)$/);
    if (everyM) {
      const n = Math.max(1, Number(everyM[1]));
      const u = everyM[2];
      if (u.startsWith("day")) return { kind: "days", interval: n, token: n === 1 ? "daily" : `${n}d`, label: n === 1 ? "Daily" : `Every ${n}d`, raw };
      if (u.startsWith("week")) return { kind: "weeks", interval: n, token: n === 1 ? "weekly" : `${n}w`, label: n === 1 ? "Weekly" : `Every ${n}w`, raw };
      if (u.startsWith("month")) return { kind: "months", interval: n, token: n === 1 ? "monthly" : `${n}m`, label: n === 1 ? "Monthly" : `Every ${n}mo`, raw };
      if (u.startsWith("year")) return { kind: "years", interval: n, token: n === 1 ? "yearly" : `${n}y`, label: n === 1 ? "Yearly" : `Every ${n}y`, raw };
    }
    return null;
  },

  nextRecurrenceDate(baseDate, rule) {
    if (!rule || !rule.kind) return "";
    const m = String(baseDate || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    const y = Number(m[1]);
    const mo = Number(m[2]) - 1;
    const day = Number(m[3]);
    const interval = Math.max(1, Number(rule.interval) || 1);
    const d = new Date(Date.UTC(y, mo, day));

    if (rule.kind === "days") {
      d.setUTCDate(d.getUTCDate() + interval);
    } else if (rule.kind === "weeks") {
      d.setUTCDate(d.getUTCDate() + interval * 7);
    } else if (rule.kind === "weekdays") {
      let remaining = interval;
      while (remaining > 0) {
        d.setUTCDate(d.getUTCDate() + 1);
        const dow = d.getUTCDay();
        if (dow !== 0 && dow !== 6) remaining--;
      }
    } else if (rule.kind === "byday" && Array.isArray(rule.days) && rule.days.length > 0) {
      const targetSet = new Set(rule.days);
      // Find next matching day in current week (Mon..Sun); if none left this week, advance by interval weeks
      const curIso = (d.getUTCDay() + 6) % 7; // Mon=0..Sun=6
      for (let step = 1; step <= 6 - curIso; step++) {
        const cand = new Date(d.getTime() + step * 86400000);
        if (targetSet.has(cand.getUTCDay())) return cand.toISOString().slice(0, 10);
      }
      // Start of current ISO week (Monday) + interval weeks, then pick first matching weekday
      const mondayMs = d.getTime() - curIso * 86400000 + interval * 7 * 86400000;
      for (let off = 0; off < 7; off++) {
        const cand = new Date(mondayMs + off * 86400000);
        if (targetSet.has(cand.getUTCDay())) return cand.toISOString().slice(0, 10);
      }
      return "";
    } else if (rule.kind === "monthday") {
      const targetDom = Math.max(1, Math.min(31, Number(rule.dayOfMonth) || day));
      const targetMonthTotal = y * 12 + mo + interval;
      const targetY = Math.floor(targetMonthTotal / 12);
      const targetMo = targetMonthTotal % 12;
      const lastDayOfTarget = new Date(Date.UTC(targetY, targetMo + 1, 0)).getUTCDate();
      return new Date(Date.UTC(targetY, targetMo, Math.min(targetDom, lastDayOfTarget))).toISOString().slice(0, 10);
    } else if (rule.kind === "months") {
      const targetMonthTotal = y * 12 + mo + interval;
      const targetY = Math.floor(targetMonthTotal / 12);
      const targetMo = targetMonthTotal % 12;
      const lastDayOfTarget = new Date(Date.UTC(targetY, targetMo + 1, 0)).getUTCDate();
      return new Date(Date.UTC(targetY, targetMo, Math.min(day, lastDayOfTarget))).toISOString().slice(0, 10);
    } else if (rule.kind === "years") {
      const targetY = y + interval;
      const lastDayOfTarget = new Date(Date.UTC(targetY, mo + 1, 0)).getUTCDate();
      return new Date(Date.UTC(targetY, mo, Math.min(day, lastDayOfTarget))).toISOString().slice(0, 10);
    } else {
      return "";
    }
    return d.toISOString().slice(0, 10);
  },

  spawnRecurringTaskLine(origLine, nextDue) {
    if (!origLine || !nextDue) return "";
    let line = String(origLine)
      .replace(/^(\s*[-*]\s*)\[.\]/, "$1[ ]")
      .replace(/\s*\[completion::\d{4}-\d{2}-\d{2}\]/gi, "")
      .replace(/\s*%%caldav:[^%]+%%/gi, "")
      .replace(/\s{2,}/g, " ")
      .trimEnd();
    return CORE.rewriteTaskDueDate(line, nextDue);
  },

  buildSvgRing(pct, opts = {}) {
    const minSize = opts.hideLabel ? 14 : 24;
    const size = Math.max(minSize, Number(opts.size) || 54);
    const stroke = Math.max(2, Number(opts.strokeWidth) || 4.5);
    const empty = Boolean(opts.empty) || pct === null || pct === undefined || pct === "" || Number.isNaN(Number(pct));
    const clamped = empty ? 0 : Math.max(0, Math.min(100, Number(pct)));
    const accent = String(opts.accent || "var(--at-accent)").replace(/["<>]/g, "");
    const track = String(opts.track || "rgba(244,238,228,0.11)").replace(/["<>]/g, "");
    const textColor = String(opts.textColor || "var(--at-ink, #f4f0e8)").replace(/["<>]/g, "");
    const cx = size / 2;
    const r = Math.max(4, cx - stroke);
    const c = 2 * Math.PI * r;
    const dash = ((clamped / 100) * c).toFixed(2);
    const rawLbl = opts.label !== undefined && opts.label !== "" ? String(opts.label) : empty ? "—" : `${Math.round(clamped)}%`;
    const safeLbl = rawLbl.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const fontSize = Math.max(9, Math.round(size * 0.21));
    const trackDash = empty ? ' stroke-dasharray="3 3"' : "";
    const arc = !empty && clamped > 0
      ? `<circle cx="${cx}" cy="${cx}" r="${r.toFixed(2)}" fill="none" stroke="${accent}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${dash} ${c.toFixed(2)}" transform="rotate(-90 ${cx} ${cx})"/>`
      : "";
    const textEl = opts.hideLabel
      ? ""
      : `<text x="${cx}" y="${cx}" text-anchor="middle" dominant-baseline="central" fill="${textColor}" font-size="${fontSize}" font-weight="600" style="font-variant-numeric:tabular-nums">${safeLbl}</text>`;
    return `<svg xmlns="http://www.w3.org/2000/svg" class="at-svg-ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true"><circle cx="${cx}" cy="${cx}" r="${r.toFixed(2)}" fill="none" stroke="${track}" stroke-width="${stroke}"${trackDash}/>${arc}${textEl}</svg>`;
  },

  buildSvgMiniBars(values = [], opts = {}) {
    const arr = Array.isArray(values) && values.length > 0 ? values.map((v) => Math.max(0, Number(v) || 0)) : [0, 0, 0, 0, 0, 0, 0];
    const width = Math.max(24, Number(opts.width) || 56);
    const height = Math.max(10, Number(opts.height) || 18);
    const accent = String(opts.accent || "var(--at-accent, #d9844e)").replace(/["<>]/g, "");
    const muted = String(opts.muted || "rgba(244,238,228,0.38)").replace(/["<>]/g, "");
    const zero = String(opts.zero || "rgba(244,238,228,0.12)").replace(/["<>]/g, "");
    const labels = Array.isArray(opts.labels) ? opts.labels : [];
    const highlightLast = opts.highlightLast !== false;
    const maxV = Math.max(1, Number(opts.maxVal) || Math.max(...arr, 1));
    const gap = 2;
    const n = arr.length;
    const barW = Math.max(2, (width - gap * (n - 1)) / n);
    const rects = arr.map((v, i) => {
      const isLast = i === n - 1;
      const barH = v > 0 ? Math.max(3, Math.round((Math.min(v, maxV) / maxV) * (height - 2) * 10) / 10) : 1.5;
      const x = Math.round(i * (barW + gap) * 10) / 10;
      const y = Math.round((height - barH) * 10) / 10;
      const fill = v <= 0 ? zero : highlightLast && isLast ? accent : muted;
      const tip = labels[i] ? `<title>${String(labels[i]).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")}</title>` : "";
      return `<rect x="${x}" y="${y}" width="${barW.toFixed(1)}" height="${barH}" rx="1.2" fill="${fill}">${tip}</rect>`;
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" class="at-svg-bars" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true">${rects.join("")}</svg>`;
  },

  estimateSpeakDuration(wordCount, format = "longform", wpm = 150) {
    const words = Math.max(0, Math.round(Number(wordCount) || 0));
    const rate = Math.max(60, Math.min(300, Number(wpm) || 150));
    if (words === 0) {
      return { words: 0, seconds: 0, minutes: 0, label: "", overShortLimit: false };
    }
    const seconds = Math.max(1, Math.round((words / rate) * 60));
    const minutes = Math.round((seconds / 60) * 10) / 10;
    let label = "";
    if (seconds < 90) {
      label = `${seconds}s`;
    } else {
      const m = Math.floor(seconds / 60);
      const rem = seconds % 60;
      if (m >= 5 || rem < 15) {
        label = `${Math.round(seconds / 60)}m`;
      } else {
        const snappedRem = Math.round(rem / 15) * 15;
        label = snappedRem >= 60 ? `${m + 1}m` : snappedRem === 0 ? `${m}m` : `${m}m ${snappedRem}s`;
      }
    }
    const overShortLimit = String(format || "").toLowerCase() === "short" && seconds > 60;
    return { words, seconds, minutes, label, overShortLimit };
  },

  isTemplatePromptLine(text = "") {
    const clean = String(text || "")
      .replace(/^["'“‘\s]+|["'”’\s]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!clean) return true;
    if (/what'?s this video about in one sentence/i.test(clean)) return true;
    if (/what should viewers feel\/do\/know/i.test(clean)) return true;
    if (/^core concept,\s*angle,\s*and why this video matters/i.test(clean)) return true;
    if (/^(?:what stops the scroll\??|establish the vibe|opening line that grabs them|what they should feel|how we deliver it|the takeaway)$/i.test(clean)) {
      return true;
    }
    if (/^(?:write your opening line|set the scene,\s*who you are)\b/i.test(clean)) {
      return true;
    }
    if (/^(?:shot\s*\d+|establish shot|mood setting|title card\/graphics|final title\s*:?|visuals\s*:?|vo\s*:?|b-?roll\s*:?|cta\s*:?)$/i.test(clean)) {
      return true;
    }
    if (/^(?:overview|outcome|angle|target audience|key takeaway|hook|cta)\s*:\s*(?:what|why|who|how|write|add|describe|insert|fill)\b/i.test(clean)) {
      return true;
    }
    if (/^\[(?:insert|add|write|placeholder|your [a-z ]+)\]$/i.test(clean)) return true;
    return false;
  },

  cleanScriptForTeleprompter(rawBody = "") {
    let body = CORE.extractBodyWithoutFrontmatter(rawBody);
    if (!body) return [];
    // Strip fenced code blocks (dataviewjs, dataview, atelier, meta-bind, etc.), Obsidian comments & HTML comments
    body = body
      .replace(/^[ \t>]*```[\s\S]*?^[ \t>]*```[ \t]*$/gm, "\n")
      .replace(/```[\s\S]*?```/g, "\n")
      .replace(/~~~[\s\S]*?~~~/g, "\n")
      .replace(/%%[\s\S]*?%%/g, "")
      .replace(/<!--[\s\S]*?-->/g, "");
    const blocks = [];
    let inCallout = false;
    for (const rawLine of body.split("\n")) {
      const t = rawLine.trim();
      // Callouts (> [!NOTE] …) are production notes, never spoken: skip the header and its body.
      if (/^>\s*\[!/.test(t)) {
        inCallout = true;
        continue;
      }
      if (inCallout) {
        if (/^>/.test(t)) continue;
        inCallout = false;
      }
      if (!t || /^[-*_]{3,}$/.test(t)) continue;
      if (CORE.isScriptMetadataLine(t)) continue;
      if (/^!\[\[|^!\[[^\]]*\]\(/.test(t)) continue;
      if (/^\|.*\|$/.test(t) || /^\|?[\s:-]+\|[\s|:-]*$/.test(t)) continue;
      const hm = t.match(/^#{1,4}\s+(.+)$/);
      if (hm) {
        const heading = hm[1].replace(/[*_`~]/g, "").trim();
        if (heading) blocks.push({ kind: "heading", text: heading });
        continue;
      }
      const clean = t
        .replace(/^>\s*/, "")
        .replace(/^[-*+]\s+(?:\[[ xX]\]\s+)?/, "")
        // "**Hook (0–10s):** …" — the label is a direction; keep only what follows it.
        .replace(/^\*\*[^*\n]{1,48}?:\*\*\s*(?=\S)/, "")
        .replace(/^\*\*([^*\n]{1,48}?)\*\*:\s*(?=\S)/, "")
        .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
        .replace(/\[\[([^\]]+)\]\]/g, "$1")
        .replace(/\[([^\]]+)\]\((?:https?:\/\/|#)[^)]+\)/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/(^|\s)\*([^*\n]+)\*(?=[\s.,;:!?]|$)/g, "$1$2")
        .replace(/(^|\s)_([^_\n]+)_(?=[\s.,;:!?]|$)/g, "$1$2")
        .replace(/`([^`]+)`/g, "$1")
        .replace(/\s+/g, " ")
        .trim();
      if (!clean || CORE.isTemplatePromptLine(clean)) continue;
      blocks.push({ kind: "para", text: clean });
    }
    // Prune trailing/empty headings that have no real spoken paragraphs beneath them
    const pruned = [];
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      if (b.kind === "heading") {
        const next = blocks[i + 1];
        if (!next || next.kind === "heading") continue;
      }
      pruned.push(b);
    }
    return pruned;
  },

  // A line that only links/labels things ("**Linked Project:** [[…]] · **Task Board:** [[…]]") is metadata, not script.
  isScriptMetadataLine(line) {
    const t = String(line || "").replace(/^>\s*/, "").replace(/^[-*+]\s+/, "").trim();
    if (!t) return false;
    const labels = t.match(/\*\*[^*\n]{1,40}:\*\*|\*\*[^*\n]{1,40}\*\*:/g) || [];
    if (labels.length >= 2 && /·|\|/.test(t)) return true;
    const stripped = t
      .replace(/\[\[[^\]]+\]\]/g, "")
      .replace(/\*\*[^*\n]{1,40}:\*\*|\*\*[^*\n]{1,40}\*\*:|[A-Za-z][\w ]{0,30}::?/g, "")
      .replace(/[·|,\s]/g, "");
    return labels.length >= 1 && /\[\[/.test(t) && stripped.length < 4;
  },

  extractScriptHook(rawBody, maxChars = 160) {
    const body = CORE.extractBodyWithoutFrontmatter(rawBody);
    if (!body) return "";
    const lines = body.split("\n");
    const picked = [];
    let inCode = false;
    let inCallout = false;
    for (const rawLine of lines) {
      const t = rawLine.trim();
      if (/^>\s*\[!/.test(t)) {
        inCallout = true;
        continue;
      }
      if (inCallout) {
        if (/^>/.test(t)) continue;
        inCallout = false;
      }
      if (CORE.isScriptMetadataLine(t)) continue;
      if (/^(?:>\s*)?```/.test(t)) {
        inCode = !inCode;
        continue;
      }
      if (inCode || !t) {
        if (picked.length > 0 && !t) break;
        continue;
      }
      if (/^#{1,6}\s+/.test(t)) continue;
      if (/^[-*_]{3,}$/.test(t)) continue;
      if (/^>\s*\[!/.test(t)) continue;
      if (/^!\[\[|^!\[[^\]]*\]\(/.test(t)) continue;
      if (/^\|.*\|$/.test(t) || /^\|?[\s:-]+\|[\s|:-]*$/.test(t)) continue;
      const cleaned = t
        .replace(/^>\s*/, "")
        .replace(/^[-*+]\s+/, "")
        .replace(/^\d+[.)]\s+/, "")
        .replace(/^\*\*[^*\n]{1,48}?:\*\*\s*(?=\S)/, "")
        .replace(/^\*\*([^*\n]{1,48}?)\*\*:\s*(?=\S)/, "")
        .replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2")
        .replace(/\[\[([^\]]+)\]\]/g, "$1")
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[*_`~]/g, "")
        .replace(/\s+/g, " ")
        .trim();
      if (!cleaned || cleaned.length < 4) continue;
      if (/^(overview|hook|intro|concept|title|notes?):?$/i.test(cleaned)) continue;
      if (CORE.isTemplatePromptLine(cleaned)) continue;
      picked.push(cleaned);
      if (picked.join(" ").length >= maxChars) break;
    }
    let text = picked.join(" ").replace(/\s+/g, " ").trim();
    if (!text) return "";
    // Keep up to first 2 sentences cleanly
    const sentM = text.match(/^(.+?[.!?])(?:\s+(.+?[.!?]))?/);
    if (sentM) {
      const first = sentM[1].trim();
      const second = sentM[2] ? sentM[2].trim() : "";
      if (second && first.length + 1 + second.length <= maxChars) text = `${first} ${second}`;
      else if (first.length >= 24 && first.length <= maxChars) text = first;
    }
    if (text.length > maxChars) {
      const cut = text.slice(0, maxChars - 1);
      const sp = cut.lastIndexOf(" ");
      text = `${(sp > maxChars * 0.6 ? cut.slice(0, sp) : cut).trimEnd()}…`;
    }
    return text;
  },

  extractScriptOutline(rawBody, maxItems = 8) {
    const body = CORE.extractBodyWithoutFrontmatter(rawBody);
    if (!body) return [];
    const out = [];
    let inCode = false;
    for (const rawLine of body.split("\n")) {
      const t = rawLine.trim();
      if (/^```/.test(t)) {
        inCode = !inCode;
        continue;
      }
      if (inCode) continue;
      const m = t.match(/^(#{1,3})\s+(.+)$/);
      if (m) {
        const clean = m[2].replace(/[*_`~]/g, "").trim();
        if (clean) out.push({ level: m[1].length, text: clean });
        if (out.length >= maxItems) break;
      }
    }
    return out;
  },

  computeScriptReadiness(item = {}) {
    const wc = Number(item.wordCount) || 0;
    const isStub = Boolean(item.isTemplateStub || item.isEmptyBody);
    const hook = !isStub && (Boolean(item.hook && item.hook.length >= 16) || wc >= 30);
    const isShort = String(item.format || "").toLowerCase() === "short";
    const length = !isStub && (isShort ? wc >= 80 : wc >= 400);
    const canvas = Boolean(item.linkedCanvas || (item.storyboard && String(item.storyboard).trim()));
    const score = (hook ? 1 : 0) + (length ? 1 : 0) + (canvas ? 1 : 0);
    const summary = `Hook ${hook ? "✓" : "○"} · Length ${length ? "✓" : "○"} · Canvas ${canvas ? "✓" : "○"}`;
    return { hook, length, canvas, score, total: 3, summary };
  },

  selectDailyReviewQuotes(highlights = [], reviewState = {}, todayStr = "", limit = 5) {
    return CORE.dailyReviewProgress(highlights, reviewState, todayStr, limit).remaining;
  },

  dailyReviewProgress(highlights = [], reviewState = {}, todayStr = "", limit = 5) {
    const rs = reviewState && typeof reviewState === "object" ? reviewState : {};
    const target = Math.max(1, Number(limit) || 5);
    const completed = todayStr ? Object.values(rs).filter(st => st?.lastReviewed === todayStr).length : 0;
    const remaining = completed >= target ? [] : CORE.pickReviewQuotes(highlights, rs, todayStr, target - completed);
    return { completed, remaining };
  },

  pickReviewQuotes(highlights, rs, todayStr, maxCount) {
    if (!Array.isArray(highlights) || highlights.length === 0) return [];
    const parseUtc = (s) => {
      const m = String(s || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : NaN;
    };
    const todayMs = parseUtc(todayStr);

    const eligible = [];
    for (const h of highlights) {
      if (!h || !h.text || String(h.text).trim().length < 8) continue;
      const key = h.id || `${h.slug || ""}:${String(h.text).slice(0, 32)}`;
      const st = rs[key] || {};
      if (st.discarded || st.mastered) continue;
      if (st.snoozedUntil && todayStr && st.snoozedUntil > todayStr) continue;
      if (st.lastReviewed && todayStr && st.lastReviewed === todayStr) continue;

      let tier = 0; // 0 = never reviewed, 1 = >14d ago, 2 = older than today
      if (st.lastReviewed) {
        const lastMs = parseUtc(st.lastReviewed);
        const daysSince = !Number.isNaN(todayMs) && !Number.isNaN(lastMs) ? Math.floor((todayMs - lastMs) / 86400000) : 99;
        tier = daysSince > 14 ? 1 : 2;
      }
      const seedHash = parseInt(CORE.hashText(`${todayStr}|${key}`), 36) || 0;
      eligible.push({ h, tier, seedHash });
    }

    eligible.sort((a, b) => a.tier - b.tier || a.seedHash - b.seedHash);

    // Light book diversity pass: pick distinct books first, then fill remainder in tier order
    const picked = [];
    const usedIds = new Set();
    const seenBooks = new Set();
    for (const entry of eligible) {
      if (picked.length >= maxCount) break;
      const bKey = String(entry.h.bookTitle || entry.h.slug || "").toLowerCase();
      if (!bKey || !seenBooks.has(bKey)) {
        picked.push(entry.h);
        usedIds.add(entry.h);
        if (bKey) seenBooks.add(bKey);
      }
    }
    for (const entry of eligible) {
      if (picked.length >= maxCount) break;
      if (!usedIds.has(entry.h)) {
        picked.push(entry.h);
        usedIds.add(entry.h);
      }
    }
    return picked;
  },

  findVaultConceptMatches(selectedText, noteIndex = [], limit = 5) {
    const raw = String(selectedText || "")
      .replace(/[“”"'`()[\]{}.,;:!?—–]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!raw || raw.length < 2 || !Array.isArray(noteIndex) || noteIndex.length === 0) return [];
    const STOP = new Set([
      "the", "and", "for", "with", "from", "that", "this", "what", "when", "where", "which",
      "have", "has", "had", "are", "was", "were", "will", "would", "could", "should", "into",
      "about", "than", "then", "them", "they", "their", "there", "these", "those", "your",
      "you", "our", "out", "not", "but", "can", "all", "one", "more", "most", "some", "very",
      "just", "only", "also", "even", "such", "make", "like", "over", "each", "been", "being",
    ]);
    const phrase = raw.toLowerCase();
    const words = phrase.split(" ").filter((w) => w.length >= 3 && !STOP.has(w));
    const phraseShort = phrase.split(" ").slice(0, 5).join(" ");
    const maxHits = Math.max(1, Number(limit) || 5);
    const scored = [];

    for (const note of noteIndex) {
      if (!note || !note.path || !note.basename) continue;
      if (note.path.startsWith("4-archives/") || note.path.startsWith("3-resources/Integrations/Synced/")) continue;

      const base = String(note.basename).trim();
      const baseLow = base.toLowerCase();
      const aliases = (Array.isArray(note.aliases) ? note.aliases : [])
        .map((a) => String(a || "").trim().toLowerCase())
        .filter((a) => a.length >= 2);
      const tags = CORE.normalizeObsidianTags(Array.isArray(note.tags) ? note.tags : [], { lowercase: true }).filter(
        (t) => t.length >= 2
      );

      let bestScore = 0;
      let matchType = "";
      const consider = (sc, kind) => {
        if (sc > bestScore) {
          bestScore = sc;
          matchType = kind;
        }
      };

      // 1. Exact title / alias / tag match
      if (baseLow === phrase || baseLow === phraseShort) consider(1000, "exact");
      if (aliases.some((a) => a === phrase || a === phraseShort)) consider(960, "alias");
      if (tags.some((t) => t === phrase || t === phraseShort)) consider(840, "tag");

      // 2. Prefix match
      if (phraseShort.length >= 3) {
        if (baseLow.startsWith(phraseShort) || phraseShort.startsWith(baseLow)) {
          if (baseLow.length >= 3) consider(700, "prefix");
        }
        if (aliases.some((a) => a.length >= 3 && (a.startsWith(phraseShort) || phraseShort.startsWith(a)))) {
          consider(660, "alias");
        }
      }

      // 3. Substring match (note title appears as whole phrase inside selection, or selection inside title)
      if (baseLow.length >= 4) {
        const wbRe = new RegExp(`(?:^|\\s)${baseLow.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?:\\s|$)`);
        if (wbRe.test(phrase)) consider(580 + Math.min(80, baseLow.length * 4), "mention");
        else if (phraseShort.length >= 4 && baseLow.includes(phraseShort)) consider(520, "title");
      }
      for (const a of aliases) {
        if (a.length >= 4 && (phrase.includes(a) || (phraseShort.length >= 4 && a.includes(phraseShort)))) {
          consider(500, "alias");
        }
      }

      // 4. Keyword overlap against title tokens, aliases, and tags
      if (words.length > 0) {
        const baseTokens = new Set(baseLow.split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w)));
        const tagSet = new Set(tags);
        let hits = 0;
        for (const w of words) {
          if (baseTokens.has(w)) hits += 2;
          else if (tagSet.has(w)) hits += 1.5;
          else if (aliases.some((a) => a.includes(w))) hits += 1.2;
        }
        if (hits >= 2) {
          consider(240 + Math.round(hits * 65), "topic");
        }
      }

      if (bestScore > 0) {
        scored.push({
          basename: base,
          path: note.path,
          matchType,
          score: bestScore,
        });
      }
    }

    scored.sort((a, b) => b.score - a.score || a.basename.length - b.basename.length || a.basename.localeCompare(b.basename));
    return scored.slice(0, maxHits);
  },

  detectVaultPaths(filePaths = [], overrides = null) {
    const list = Array.isArray(filePaths) ? filePaths : [];
    const hasPara = list.some((p) => /^(0-planning|1-projects|2-areas|3-resources)\//.test(String(p || "")));
    const base = hasPara
      ? {
          mode: "para",
          dailyDir: "0-planning/1-daily",
          projectsDir: "1-projects",
          areasDir: "2-areas",
          booksDir: "3-resources/Books",
          contentDir: "1-projects/content",
          scratchpadPath: "0-planning/Dump/Scratchpad.md",
          tasksPath: "Tasks.md",
          templatesDir: "Templates",
        }
      : {
          mode: "native",
          dailyDir: "Daily",
          projectsDir: "Projects",
          areasDir: "Areas",
          booksDir: "Books",
          contentDir: "Content",
          scratchpadPath: "Scratchpad.md",
          tasksPath: "Tasks.md",
          templatesDir: "Templates",
        };
    if (overrides && typeof overrides === "object") {
      for (const k of ["dailyDir", "projectsDir", "areasDir", "booksDir", "contentDir", "scratchpadPath", "tasksPath", "templatesDir"]) {
        const val = String(overrides[k] || "").trim().replace(/^\/+|\/+$/g, "");
        if (val) base[k] = val;
      }
    }
    return base;
  },

  getVaultPaths(appOrSettings, maybeSettings) {
    let filePaths = [];
    let overrides = null;

    const extractOverrides = (obj) => {
      if (!obj || typeof obj !== "object" || Array.isArray(obj)) return null;
      if (obj.vaultPaths && typeof obj.vaultPaths === "object") return obj.vaultPaths;
      if (
        "dailyDir" in obj ||
        "projectsDir" in obj ||
        "areasDir" in obj ||
        "booksDir" in obj ||
        "contentDir" in obj ||
        "scratchpadPath" in obj ||
        "tasksPath" in obj ||
        "templatesDir" in obj
      ) {
        return obj;
      }
      return null;
    };

    const extractPaths = (src) => {
      if (!src) return [];
      if (Array.isArray(src)) {
        return src.map((f) => (typeof f === "string" ? f : String(f?.path || ""))).filter(Boolean);
      }
      if (src.vault) {
        try {
          if (typeof src.vault.getFiles === "function") {
            return src.vault.getFiles().map((f) => f.path);
          }
          if (typeof src.vault.getMarkdownFiles === "function") {
            return src.vault.getMarkdownFiles().map((f) => f.path);
          }
        } catch (_) {}
      }
      return [];
    };

    if (appOrSettings && typeof appOrSettings === "object" && appOrSettings.vault) {
      // Signature: (app, settingsOrOverrides)
      filePaths = extractPaths(appOrSettings);
      overrides = extractOverrides(maybeSettings);
    } else if (Array.isArray(appOrSettings)) {
      // Signature: (filePaths, settingsOrOverrides)
      filePaths = extractPaths(appOrSettings);
      overrides = extractOverrides(maybeSettings);
    } else {
      // Signature: (settingsOrOverrides, appOrFilePaths) or (settings)
      overrides = extractOverrides(appOrSettings);
      filePaths = extractPaths(maybeSettings);
    }
    return CORE.detectVaultPaths(filePaths, overrides);
  },

  buildProjectNoteMarkdown(opts = {}) {
    const title = String(opts.title || "Untitled Project").trim();
    const goal = String(opts.goal || "").trim();
    const outcome = String(opts.outcome || "").trim();
    const area = String(opts.area || "").trim();
    const due = String(opts.due || "").trim();
    const status = String(opts.status || "ongoing").trim().toLowerCase() || "ongoing";
    const color = String(opts.color || "").trim();
    const contextNote = String(opts.contextNote || "").trim();
    const today = String(opts.today || new Date().toISOString().slice(0, 10));
    const rawTasks = Array.isArray(opts.tasks)
      ? opts.tasks
      : String(opts.tasks || "")
          .split(/\r?\n/)
          .map((l) => l.replace(/^\s*[-*]\s*(?:\[[ xX]\]\s*)?/, "").trim())
          .filter(Boolean);
    const fmGoal = goal ? (goal.startsWith("[[") ? goal : goal) : "";
    const fmTagsLines = CORE.formatYamlTagsLines(opts.tags, { commaOnly: true });
    const fm = [
      "---",
      "cssclasses:",
      "  - atelier-note",
      "type: project",
      `status: ${status}`,
      ...(fmGoal ? [`goal: "${fmGoal.replace(/"/g, "'")}"`] : ['goal: ""']),
      ...(area ? [`area: "[[${area.replace(/[\[\]"]/g, "")}]]"`] : []),
      ...(due ? [`due: ${due}`] : ['due: ""']),
      ...(color ? [`color: "${color}"`] : []),
      ...fmTagsLines,
      `created: ${today}`,
      "---",
    ];
    const summaryText = outcome || goal;
    const body = [
      "",
      `# ${title}`,
      "",
      "```atelier",
      "project",
      "```",
      "",
      ...(summaryText ? [`> [!SUMMARY] Outcome`, `> ${summaryText}`, ""] : []),
      "## Next Actions",
      "",
      ...(rawTasks.length > 0 ? [...rawTasks.map((t) => `- [ ] ${t}`), ""] : [""]),
      "## Decisions & Working Log",
      "",
      ...(contextNote ? [`- ${today} — ${contextNote}`, ""] : [""]),
      "## Notes",
      "",
      ...(area ? [`- Area: [[${area.replace(/[\[\]"]/g, "")}]]`, ""] : [""]),
      "```atelier",
      "project-reflect",
      "```",
      "",
    ];
    return [...fm, ...body].join("\n");
  },

  detectCalendarConflicts(blocks = []) {
    const norm = (Array.isArray(blocks) ? blocks : [])
      .filter((b) => Number.isFinite(b.startMin) && Number.isFinite(b.endMin) && b.endMin > b.startMin)
      .slice()
      .sort((a, b) => a.startMin - b.startMin || (b.kind === "caldav" ? 1 : 0) - (a.kind === "caldav" ? 1 : 0));
    const conflicts = [];
    const seenMovable = new Set();
    for (let i = 0; i < norm.length; i++) {
      for (let j = i + 1; j < norm.length; j++) {
        const a = norm[i];
        const b = norm[j];
        if (b.startMin >= a.endMin) break;
        const movable = b.kind === "task" && b.task ? b : a.kind === "task" && a.task ? a : null;
        const anchor = movable === b ? a : b;
        if (movable && !seenMovable.has(movable.id || movable.title)) {
          seenMovable.add(movable.id || movable.title);
          conflicts.push({ movable, conflictWith: anchor });
        }
      }
    }
    return conflicts;
  },

  suggestSmartSlot(durMin, occupiedBlocks = [], minStart = 8 * 60, maxEnd = 22 * 60, excludeId = "") {
    const dur = Math.max(15, Math.min(480, Math.round((durMin || 60) / 15) * 15));
    const busy = (Array.isArray(occupiedBlocks) ? occupiedBlocks : [])
      .filter((b) => b && (b.id || b.title) !== excludeId && Number.isFinite(b.startMin) && Number.isFinite(b.endMin))
      .map((b) => [b.startMin, b.endMin])
      .sort((a, b) => a[0] - b[0]);
    for (let cand = Math.max(0, minStart); cand + dur <= Math.min(24 * 60, maxEnd); cand += 15) {
      const candEnd = cand + dur;
      const overlaps = busy.some(([bs, be]) => cand < be && bs < candEnd);
      if (!overlaps) {
        return {
          startMin: cand,
          endMin: candEnd,
          startTime: CORE.minutesToTime(cand),
          endTime: CORE.minutesToTime(candEnd),
        };
      }
    }
    return null;
  },

  getTimeOfDayGreeting(hour = 12) {
    const h = ((Number(hour) || 0) % 24 + 24) % 24;
    if (h >= 5 && h < 12) return "Good morning";
    if (h >= 12 && h < 17) return "Good afternoon";
    if (h >= 17 && h < 22) return "Good evening";
    return "Late night";
  },

  computeDailyAccomplishment(opts = {}) {
    const completed = Array.isArray(opts.completedToday) ? opts.completedToday : [];
    const doneCount = completed.length;
    const focusCount = completed.filter((t) => Boolean(t && t.isFocus)).length;
    const openDueToday = Math.max(0, Number(opts.openDueToday) || 0);
    const readingMinToday = Math.max(0, Math.round(Number(opts.readingMinToday) || 0));
    const streakDays = Math.max(0, Number(opts.streakDays) || 0);
    const hasDailyNote = Boolean(opts.hasDailyNote);
    const totalPlanned = doneCount + openDueToday;
    const pct =
      totalPlanned > 0
        ? Math.round((doneCount / totalPlanned) * 100)
        : doneCount > 0 || readingMinToday > 0 || hasDailyNote
        ? 100
        : 0;
    const allClear = openDueToday === 0 && doneCount > 0;
    let headline = "Clean slate";
    if (allClear) headline = "All clear for today";
    else if (doneCount > 0 && pct >= 70) headline = "Strong finish ahead";
    else if (doneCount > 0) headline = "Momentum in motion";
    else if (readingMinToday > 0) headline = "Reading logged today";
    else if (openDueToday > 0) headline = `${openDueToday} planned today`;
    return {
      doneCount,
      focusCount,
      openDueToday,
      totalPlanned,
      pct,
      readingMinToday,
      streakDays,
      hasDailyNote,
      allClear,
      headline,
    };
  },

  getAdaptiveHomeOrder(archetype = "creator", opts = {}) {
    const arch = String(archetype || "creator").toLowerCase();
    const showContent = opts.showContent !== false;
    const hasScripts = opts.hasScripts !== false;
    const showBooks = opts.showBooks !== false;
    const valid = new Set(["content", "today", "projects", "books"]);
    const defaultBase =
      arch === "builder"
        ? ["projects", "today", "content", "books"]
        : arch === "writer"
        ? ["today", "content", "projects", "books"]
        : arch === "minimal"
        ? ["today", "projects", "books"]
        : ["content", "today", "projects", "books"];
    const custom = Array.isArray(opts.customOrder)
      ? Array.from(new Set(opts.customOrder.filter((k) => valid.has(k))))
      : [];
    const base =
      custom.length > 0
        ? [...custom, ...defaultBase.filter((k) => !custom.includes(k))]
        : defaultBase;
    return base.filter((sec) => {
      if (sec === "content") return showContent && (arch === "creator" || hasScripts || custom.includes("content"));
      if (sec === "books") return showBooks;
      return true;
    });
  },

  buildDailyNoteMarkdown(dateStr, opts = {}) {
    const cleanDate = String(dateStr || new Date().toISOString().slice(0, 10)).trim();
    const meta =
      typeof CORE.computeDailyDateMeta === "function" && /^\d{4}-\d{2}-\d{2}$/.test(cleanDate)
        ? CORE.computeDailyDateMeta(cleanDate)
        : null;
    const intention = String(opts.intention || "").trim();
    const weekKey = opts.weekKey || (meta?.valid ? meta.weekKey : "");
    const heading = opts.heading || (meta?.valid ? meta.heading : cleanDate);
    const initialTasks = Array.isArray(opts.initialTasks) ? opts.initialTasks.filter(Boolean) : [];
    const initialWins = Array.isArray(opts.initialWins) ? opts.initialWins.filter(Boolean) : [];
    const extraBody = Array.isArray(opts.extraBody) ? opts.extraBody.filter((l) => String(l || "").trim().length > 0) : [];
    const extraFm = Array.isArray(opts.extraFrontmatterLines)
      ? opts.extraFrontmatterLines.filter((l) => String(l || "").trim().length > 0)
      : [];

    const hasIntentionFm = extraFm.some((l) => /^intention\s*:/i.test(l.trim()));
    const lines = [
      "---",
      "cssclasses:",
      "  - atelier-note",
      "type: daily",
      `date: ${cleanDate}`,
      `created: '[[${cleanDate}]]'`,
      ...(weekKey ? [`week: ${weekKey}`] : []),
      ...(intention && !hasIntentionFm ? [`intention: ${JSON.stringify(intention)}`] : []),
      ...extraFm,
      "---",
      "",
      `# ${heading}`,
      "",
      "```atelier",
      "daily",
      "```",
      "",
      ...(intention ? [`> [!INTENTION] ${intention}`, ""] : []),
      ...(initialTasks.length > 0 ? ["## Top 3 Focus", "", ...initialTasks, ""] : []),
      "## Notes",
      "",
      ...(extraBody.length > 0 ? [...extraBody, ""] : [""]),
      ...(initialWins.length > 0 ? [...initialWins, ""] : []),
      "```atelier",
      "daily-reflect",
      "```",
      "",
    ];
    return lines.join("\n");
  },

  buildPeriodicNoteMarkdown(kind, key, opts = {}) {
    const k = String(kind || "weekly").toLowerCase();
    const cleanKey = String(key || "").trim();
    const today = String(opts.today || new Date().toISOString().slice(0, 10));
    const title = opts.title || cleanKey || "Review";
    const sectionMap = {
      weekly: [
        "## Primary Outcomes",
        "",
        "## Wins & Momentum",
        "",
        "## Notes",
        "",
      ],
      monthly: [
        "## Monthly Theme & Focus",
        "",
        "## Key Deliverables",
        "",
        "## Notes",
        "",
      ],
      quarterly: [
        "## Quarterly Objectives",
        "",
        "## Milestones & Metrics",
        "",
        "## Notes",
        "",
      ],
      yearly: [
        "## North Star Vision",
        "",
        "## Core Goals",
        "",
        "## Notes",
        "",
      ],
    };
    return [
      "---",
      "cssclasses:",
      "  - atelier-note",
      `type: ${k}`,
      `period: "${cleanKey}"`,
      `created: ${today}`,
      "---",
      "",
      `# ${title}`,
      "",
      "```atelier",
      k,
      "```",
      "",
      ...(sectionMap[k] || sectionMap.weekly),
      "```atelier",
      `${k}-reflect`,
      "```",
      "",
    ].join("\n");
  },

  buildScriptNoteMarkdown(opts = {}) {
    const title = String(opts.title || "Untitled Script").trim() || "Untitled Script";
    const defaultCh = CORE.getDefaultChannelId(opts.settings || opts.channels);
    const channel = String(opts.channel || defaultCh || "main").trim();
    const format = String(opts.format || (channel === "shorts" ? "short" : "longform")).trim();
    const status = String(opts.status || "idea").trim();
    const today = String(opts.today || new Date().toISOString().slice(0, 10)).trim();
    const due = String(opts.due || "").trim();
    const storyboard = String(opts.storyboard || "").trim();
    const hook = String(opts.hook || "").trim();
    const angle = String(opts.angle || "").trim();
    const beats = Array.isArray(opts.beats)
      ? opts.beats
      : String(opts.beats || "")
          .split(/\r?\n/)
          .map((l) => l.replace(/^\s*[-*]\s*/, "").trim())
          .filter(Boolean);
    const fmTagsLines = CORE.formatYamlTagsLines(opts.tags, { commaOnly: true });
    return [
      "---",
      "cssclasses:",
      "  - atelier-note",
      `channel: ${channel}`,
      `status: ${status}`,
      `format: ${format}`,
      `due: "${due}"`,
      `storyboard: "${storyboard.replace(/"/g, '\\"')}"`,
      "pinned: false",
      ...fmTagsLines,
      `created: ${today}`,
      "---",
      "",
      `# ${title}`,
      "",
      ...(angle ? [`> [!OUTCOME] Viewer Takeaway & Angle`, `> ${angle}`, ""] : []),
      "## Hook",
      ...(hook ? ["", hook, ""] : [""]),
      "## Story / Core Points",
      "",
      ...(beats.length > 0 ? [...beats.map((b) => `- ${b}`), ""] : []),
      "## B-Roll & Visuals",
      "",
      "## CTA",
      "",
    ].join("\n");
  },

  buildGoalNoteMarkdown(opts = {}) {
    const title = String(opts.title || "Untitled Goal").trim();
    const why = String(opts.why || "").trim();
    const successMetric = String(opts.successMetric || "").trim();
    const targetDate = String(opts.targetDate || "").trim();
    const area = String(opts.area || "").trim();
    const linkedProject = String(opts.linkedProject || "").trim();
    const today = String(opts.today || new Date().toISOString().slice(0, 10));
    const milestones = Array.isArray(opts.milestones)
      ? opts.milestones
      : String(opts.milestones || "")
          .split(/\r?\n/)
          .map((l) => l.replace(/^\s*[-*]\s*(?:\[[ xX]\]\s*)?/, "").trim())
          .filter(Boolean);
    const fmTagsLines = CORE.formatYamlTagsLines(opts.tags, { commaOnly: true });
    return [
      "---",
      "cssclasses:",
      "  - atelier-note",
      "type: goal",
      "status: ongoing",
      ...(targetDate ? [`target_date: ${targetDate}`] : ['target_date: ""']),
      ...(area ? [`area: "[[${area.replace(/[\[\]"]/g, "")}]]"`] : []),
      ...(successMetric ? [`metric: "${successMetric.replace(/"/g, "'")}"`] : []),
      ...fmTagsLines,
      `created: ${today}`,
      "---",
      "",
      `# ${title}`,
      "",
      "```atelier",
      "goal",
      "```",
      "",
      ...(why ? ["> [!SUMMARY] Why This Matters", `> ${why}`, ""] : []),
      ...(successMetric ? ["> [!OUTCOME] How You'll Know It's Done", `> ${successMetric}`, ""] : []),
      "## Key Milestones",
      "",
      ...(milestones.length > 0 ? [...milestones.map((m) => `- [ ] ${m}`), ""] : [""]),
      "## Notes",
      "",
      ...(linkedProject ? [`- [[${linkedProject.replace(/[\[\]]/g, "")}]]`, ""] : [""]),
      "```atelier",
      "goal-reflect",
      "```",
      "",
    ].join("\n");
  },

  buildAreaNoteMarkdown(opts = {}) {
    const title = String(opts.title || "Untitled Area").trim();
    const standard = String(opts.standard || "").trim();
    const cadence = String(opts.cadence || "weekly").trim().toLowerCase();
    const today = String(opts.today || new Date().toISOString().slice(0, 10));
    const habits = Array.isArray(opts.habits)
      ? opts.habits
      : String(opts.habits || "")
          .split(/\r?\n/)
          .map((l) => l.replace(/^\s*[-*]\s*(?:\[[ xX]\]\s*)?/, "").trim())
          .filter(Boolean);
    const resources = Array.isArray(opts.resources)
      ? opts.resources
      : String(opts.resources || "")
          .split(/\r?\n/)
          .map((l) => l.replace(/^\s*[-*]\s*/, "").trim())
          .filter(Boolean);
    const repTag = cadence === "daily" ? " [repeat::daily]" : cadence === "monthly" ? " [repeat::monthly]" : " [repeat::weekly]";
    const fmTagsLines = CORE.formatYamlTagsLines(opts.tags, { commaOnly: true });
    return [
      "---",
      "cssclasses:",
      "  - atelier-note",
      "type: area",
      "status: active",
      `review: ${cadence}`,
      ...fmTagsLines,
      `created: ${today}`,
      "---",
      "",
      `# ${title}`,
      "",
      "```atelier",
      "area",
      "```",
      "",
      ...(standard ? ["> [!SUMMARY] Standard to Maintain", `> ${standard}`, ""] : []),
      "## Recurring Habits & Commitments",
      "",
      ...(habits.length > 0
        ? [...habits.map((h) => (h.includes("[repeat::") || h.includes("🔁") ? `- [ ] ${h}` : `- [ ] ${h}${repTag}`)), ""]
        : [""]),
      "## Notes",
      "",
      ...(resources.length > 0 ? [...resources.map((r) => `- ${r}`), ""] : [""]),
      "```atelier",
      "area-reflect",
      "```",
      "",
    ].join("\n");
  },

  groupTasksByUrgency(tasks = [], todayStr = "") {
    const overdue = [];
    const today = [];
    const upcoming = [];
    const anytime = [];
    for (const t of Array.isArray(tasks) ? tasks : []) {
      if (!t) continue;
      const d = t.due || t.scheduled || "";
      if (d && todayStr && d < todayStr) overdue.push(t);
      else if (d && todayStr && d === todayStr) today.push(t);
      else if (d && todayStr && d > todayStr) upcoming.push(t);
      else anytime.push(t);
    }
    upcoming.sort((a, b) => (a.due || a.scheduled || "").localeCompare(b.due || b.scheduled || ""));
    const buckets = [];
    if (overdue.length > 0) buckets.push({ id: "overdue", label: "Overdue", items: overdue, urgent: true });
    if (today.length > 0) buckets.push({ id: "today", label: "Today", items: today, urgent: false });
    if (upcoming.length > 0) buckets.push({ id: "upcoming", label: "Upcoming", items: upcoming, urgent: false });
    if (anytime.length > 0) buckets.push({ id: "anytime", label: "Anytime", items: anytime, urgent: false });
    return buckets;
  },

  sortBooksCatalog(books = [], sortBy = "recent", pinnedSlugs = new Set()) {
    const list = (Array.isArray(books) ? books : []).slice();
    const pins = pinnedSlugs instanceof Set ? pinnedSlugs : new Set(Array.isArray(pinnedSlugs) ? pinnedSlugs : []);
    const mode = String(sortBy || "recent").toLowerCase();
    return list.sort((a, b) => {
      if (mode === "title") return String(a.title || "").localeCompare(String(b.title || ""));
      if (mode === "author") return String(a.author || "zzz").localeCompare(String(b.author || "zzz")) || String(a.title || "").localeCompare(String(b.title || ""));
      if (mode === "progress") return (Number(b.progress) || 0) - (Number(a.progress) || 0) || String(a.title || "").localeCompare(String(b.title || ""));
      if (mode === "notes") return (Number(b.highlights_count) || 0) - (Number(a.highlights_count) || 0) || (Number(b.progress) || 0) - (Number(a.progress) || 0);
      // Default: "recent" — pinned first, then most recently opened, then highest active progress
      const pa = pins.has(a.slug) ? 1 : 0;
      const pb = pins.has(b.slug) ? 1 : 0;
      if (pa !== pb) return pb - pa;
      const la = String(a.last_opened || "");
      const lb = String(b.last_opened || "");
      if (la !== lb) return lb.localeCompare(la);
      const prDiff = (Number(b.progress) || 0) - (Number(a.progress) || 0);
      if (prDiff !== 0) return prDiff;
      return String(a.title || "").localeCompare(String(b.title || ""));
    });
  },

  evaluateDueReminders(
    tasks = [],
    events = [],
    nowMin = 0,
    todayStr = "",
    alreadyNotified = new Set(),
    timeFormat = "12h",
    opts = {}
  ) {
    const sent = alreadyNotified instanceof Set ? alreadyNotified : new Set();
    const defaultLead = Math.max(0, Math.min(180, Math.round(Number(opts?.defaultLeadMin ?? 5))));
    const alerts = [];

    const resolveEventMeta = (ev) => {
      const raw = String(ev.title || "").trim();
      let cleanTitle = String(ev.cleanTitle || "").trim();
      let calendar = String(ev.calendar || "").trim();
      let note = String(ev.note || "").trim();
      let reminderMin = ev.reminderMin !== undefined ? ev.reminderMin : null;
      let reminderDisabled = Boolean(ev.reminderDisabled);
      let reminderLabel = String(ev.reminderLabel || "").trim();
      if (!cleanTitle) {
        cleanTitle = raw;
        const trailM = raw.match(/\s*(?:_\(([^)]+)\)_|\*\(([^)]+)\)\*|_([^_]+)_)\s*$/);
        if (trailM) {
          const meta = String(trailM[1] || trailM[2] || trailM[3] || "").trim();
          cleanTitle = raw.slice(0, trailM.index).trim() || raw;
          const parts = meta.split(/\s*·\s*/).map((p) => p.trim()).filter(Boolean);
          const extras = [];
          for (const part of parts) {
            if (/^(\d+\s*(?:m|min|h|hr)\s*alert|at\s+start|no\s+alert|no\s+reminder)$/i.test(part)) {
              const pr = CORE.parseReminderValue(part);
              if (reminderMin === null) reminderMin = pr.reminderMin;
              if (!reminderDisabled) reminderDisabled = pr.reminderDisabled;
              if (!reminderLabel) reminderLabel = pr.reminderLabel || part;
            } else if (!calendar) {
              calendar = part;
            } else {
              extras.push(part);
            }
          }
          if (!note && extras.length > 0) note = extras.join(" · ");
        }
      }
      return { cleanTitle: cleanTitle || raw, calendar, note, reminderMin, reminderDisabled, reminderLabel };
    };

    const checkItem = (spec) => {
      if (!spec || spec.reminderDisabled) return;
      const startMin = spec.startMin;
      if (!Number.isFinite(startMin) || startMin < 0) return;
      const diff = startMin - nowMin;
      const timeTxt = CORE.minutesToTime(startMin);
      const endMin = Number.isFinite(spec.endMin) && spec.endMin > startMin ? spec.endMin : -1;
      const endTxt = endMin > startMin ? CORE.minutesToTime(endMin) : "";
      const durationMin = endMin > startMin ? endMin - startMin : Number(spec.estimateMin || 0) || 0;
      const displayTime = CORE.formatTimeDisplay(timeTxt, timeFormat);
      const timeRangeDisplay = CORE.formatTimeRangeDisplay(timeTxt, endTxt, timeFormat) || displayTime;

      const hasExplicitLead = spec.reminderMin !== null && spec.reminderMin !== undefined && Number.isFinite(Number(spec.reminderMin));
      const leadMin = hasExplicitLead
        ? Number(spec.reminderMin) <= 0
          ? 0
          : Math.min(180, Math.round(Number(spec.reminderMin)))
        : defaultLead;

      const buildPayload = (phase, key, message) => ({
        key,
        itemKey: spec.idBase,
        kind: spec.kind,
        phase,
        title: spec.title,
        startTime: timeTxt,
        endTime: endTxt,
        startMin,
        endMin,
        durationMin,
        timeRangeDisplay,
        minutesUntil: diff > 0 ? diff : 0,
        leadMin,
        date: todayStr || spec.date || "",
        listName: spec.listName || "",
        priority: spec.priority || "",
        color: spec.color || "",
        note: spec.note || "",
        taskRef: spec.taskRef || null,
        eventRef: spec.eventRef || null,
        message,
      });

      if (leadMin > 0 && diff > 0 && diff <= leadMin) {
        const key = `${todayStr}:${spec.idBase}:pre${leadMin}`;
        if (!sent.has(key)) {
          alerts.push(
            buildPayload("upcoming", key, `Up in ${diff}m · ${spec.title} (${displayTime})`)
          );
        }
      } else if (diff <= 0 && diff >= -2) {
        const key = `${todayStr}:${spec.idBase}:start`;
        if (!sent.has(key)) {
          alerts.push(
            buildPayload("start", key, `Starting now · ${spec.title} (${displayTime})`)
          );
        }
      }
    };

    for (const t of Array.isArray(tasks) ? tasks : []) {
      if (!t || !t.startTime || t.done) continue;
      if (todayStr && t.due && t.due !== todayStr) continue;
      const startMin = CORE.timeToMinutes(t.startTime);
      const endMin = t.endTime ? CORE.timeToMinutes(t.endTime) : -1;
      checkItem({
        idBase: `task:${t.text}:${t.startTime}`,
        title: t.text,
        startMin,
        endMin,
        estimateMin: t.estimateMin || 0,
        kind: "task",
        date: t.due || todayStr,
        listName: t.listName || (t.isPlanify ? "Planify" : ""),
        priority: t.priority || "",
        color: t.color || "",
        note: t.note || "",
        reminderMin: t.reminderMin !== undefined ? t.reminderMin : null,
        reminderDisabled: Boolean(t.reminderDisabled),
        taskRef: t,
        eventRef: null,
      });
    }

    for (const ev of Array.isArray(events) ? events : []) {
      if (!ev) continue;
      const timeStr = String(ev.time || "").trim();
      if (/^all\s*day$/i.test(timeStr) && !ev.startTime) continue;
      const tm = timeStr.match(/^(\d{1,2}:\d{2})(?:\s*[-–]\s*(\d{1,2}:\d{2}))?/);
      const st = ev.startTime || (tm ? tm[1] : "");
      const en = ev.endTime || (tm && tm[2] ? tm[2] : "");
      if (!st) continue;
      const meta = resolveEventMeta(ev);
      const startMin = CORE.timeToMinutes(st);
      const endMin = en ? CORE.timeToMinutes(en) : -1;
      checkItem({
        idBase: `ev:${ev.title}:${st}`,
        title: meta.cleanTitle,
        startMin,
        endMin,
        estimateMin: 0,
        kind: "event",
        date: ev.date || todayStr,
        listName: meta.calendar || "Calendar",
        priority: "",
        color: ev.color || "",
        note: meta.note || "",
        reminderMin: meta.reminderMin,
        reminderDisabled: meta.reminderDisabled,
        taskRef: null,
        eventRef: ev,
      });
    }

    return alerts;
  },

  buildReminderDisplayMeta(alert, nowMin = null, timeFormat = "12h") {
    const a = alert && typeof alert === "object" ? alert : {};
    const startMin = Number.isFinite(a.startMin)
      ? a.startMin
      : a.startTime
      ? CORE.timeToMinutes(a.startTime)
      : -1;
    const endMin = Number.isFinite(a.endMin)
      ? a.endMin
      : a.endTime
      ? CORE.timeToMinutes(a.endTime)
      : -1;
    const hasClock = startMin >= 0 && Number.isFinite(nowMin);
    const diff = hasClock ? startMin - nowMin : Number(a.minutesUntil || 0);
    const isSnoozed = a.phase === "snoozed";
    const isNow = a.phase === "start" || (hasClock && diff <= 0);
    const leadMin = Math.max(1, Number(a.leadMin || 15));

    const fmtRel = (mins, short = false) => {
      const m = Math.max(1, Math.round(Math.abs(mins)));
      if (m < 60) return short ? `${m}m` : m === 1 ? "1 MIN" : `${m} MIN`;
      const h = Math.floor(m / 60);
      const rem = m % 60;
      if (short) return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
      return rem > 0 ? `${h}H ${rem}M` : h === 1 ? "1 HR" : `${h} HRS`;
    };

    let kicker = "REMINDER";
    let pillKicker = "Now";
    if (isSnoozed) {
      if (diff > 0) {
        kicker = `IN ${fmtRel(diff)}`;
        pillKicker = fmtRel(diff, true);
      } else if (diff < -1) {
        kicker = `${fmtRel(diff)} AGO`;
        pillKicker = "Due";
      } else {
        kicker = "STARTING NOW";
        pillKicker = "Now";
      }
    } else if (diff > 0) {
      kicker = `IN ${fmtRel(diff)}`;
      pillKicker = fmtRel(diff, true);
    } else if (diff < -1) {
      kicker = `${fmtRel(diff)} AGO`;
      pillKicker = "Now";
    } else {
      kicker = "STARTING NOW";
      pillKicker = "Now";
    }

    const timeRange =
      a.timeRangeDisplay ||
      (a.startTime ? CORE.formatTimeRangeDisplay(a.startTime, a.endTime || "", timeFormat) : "");
    const durMin =
      Number(a.durationMin || 0) ||
      (startMin >= 0 && endMin > startMin ? endMin - startMin : 0);
    const durLabel = durMin > 0 ? CORE.formatDuration(durMin) : "";
    const timeSummary = [timeRange, durLabel].filter(Boolean).join(" · ");
    const progressPct =
      diff <= 0
        ? 100
        : Math.max(8, Math.min(96, Math.round(((leadMin - Math.min(leadMin, diff)) / leadMin) * 100)));

    return {
      kicker,
      pillKicker,
      diffMin: diff,
      isNow,
      isSnoozed,
      timeRange,
      durMin,
      durLabel,
      timeSummary,
      progressPct,
      sourceLabel: a.listName || (a.kind === "event" ? "Calendar" : "Task"),
      leadLabel: a.leadMin > 0 && diff > 0 ? `${a.leadMin}m reminder` : "",
    };
  },

  buildMotionGraphicSvg(kind = "welcome") {
    const k = String(kind || "welcome").toLowerCase();
    if (k === "books") {
      return [
        '<svg xmlns="http://www.w3.org/2000/svg" class="at-motion-svg" viewBox="0 0 180 86" width="180" height="86" aria-hidden="true">',
        '<rect x="14" y="14" width="68" height="58" rx="7" fill="rgba(244,238,228,0.04)" stroke="rgba(244,238,228,0.14)"/>',
        '<rect x="98" y="14" width="68" height="58" rx="7" fill="rgba(217,132,78,0.07)" stroke="rgba(217,132,78,0.34)"/>',
        '<line x1="90" y1="12" x2="90" y2="74" stroke="rgba(217,132,78,0.45)" stroke-width="1.5"/>',
        '<g class="at-mg-float">',
        '<rect x="24" y="26" width="44" height="4" rx="2" fill="rgba(244,238,228,0.28)"/>',
        '<rect x="24" y="36" width="38" height="3" rx="1.5" fill="rgba(244,238,228,0.14)"/>',
        '<rect x="24" y="44" width="48" height="3" rx="1.5" fill="rgba(244,238,228,0.14)"/>',
        '<rect x="24" y="54" width="30" height="3" rx="1.5" fill="rgba(217,132,78,0.55)"/>',
        '</g>',
        '<g class="at-mg-float-delay">',
        '<rect x="108" y="26" width="46" height="4" rx="2" fill="rgba(217,132,78,0.75)"/>',
        '<rect x="108" y="36" width="42" height="3" rx="1.5" fill="rgba(244,238,228,0.22)"/>',
        '<rect x="108" y="44" width="48" height="3" rx="1.5" fill="rgba(244,238,228,0.16)"/>',
        '<rect x="108" y="54" width="34" height="3" rx="1.5" fill="rgba(244,238,228,0.16)"/>',
        '</g>',
        '</svg>',
      ].join("");
    }
    if (k === "gallery") {
      return [
        '<svg xmlns="http://www.w3.org/2000/svg" class="at-motion-svg" viewBox="0 0 180 86" width="180" height="86" aria-hidden="true">',
        '<rect class="at-mg-float" x="14" y="10" width="46" height="34" rx="7" fill="rgba(217,132,78,0.14)" stroke="rgba(217,132,78,0.4)"/>',
        '<rect class="at-mg-float-delay" x="14" y="50" width="46" height="26" rx="7" fill="rgba(244,238,228,0.05)" stroke="rgba(244,238,228,0.14)"/>',
        '<rect class="at-mg-float-delay" x="67" y="10" width="46" height="46" rx="7" fill="rgba(244,238,228,0.06)" stroke="rgba(244,238,228,0.16)"/>',
        '<rect class="at-mg-float" x="67" y="62" width="46" height="14" rx="5" fill="rgba(217,132,78,0.18)" stroke="rgba(217,132,78,0.34)"/>',
        '<rect class="at-mg-float" x="120" y="10" width="46" height="26" rx="7" fill="rgba(244,238,228,0.05)" stroke="rgba(244,238,228,0.14)"/>',
        '<rect class="at-mg-float-delay" x="120" y="42" width="46" height="34" rx="7" fill="rgba(217,132,78,0.11)" stroke="rgba(217,132,78,0.32)"/>',
        '</svg>',
      ].join("");
    }
    if (k === "bookmarks") {
      return [
        '<svg xmlns="http://www.w3.org/2000/svg" class="at-motion-svg" viewBox="0 0 180 86" width="180" height="86" aria-hidden="true">',
        '<rect x="14" y="12" width="38" height="62" rx="8" fill="rgba(244,238,228,0.04)" stroke="rgba(244,238,228,0.12)"/>',
        '<rect x="20" y="22" width="26" height="5" rx="2.5" fill="rgba(217,132,78,0.55)"/>',
        '<rect x="20" y="33" width="22" height="4" rx="2" fill="rgba(244,238,228,0.16)"/>',
        '<rect x="20" y="43" width="24" height="4" rx="2" fill="rgba(244,238,228,0.12)"/>',
        '<g class="at-mg-float"><rect x="60" y="12" width="50" height="28" rx="8" fill="rgba(217,132,78,0.12)" stroke="rgba(217,132,78,0.4)"/>',
        '<circle cx="70" cy="22" r="3.5" fill="var(--at-accent,#d9844e)"/><rect x="78" y="20" width="24" height="4" rx="2" fill="rgba(244,238,228,0.35)"/></g>',
        '<g class="at-mg-float-delay"><rect x="116" y="12" width="50" height="28" rx="8" fill="rgba(244,238,228,0.04)" stroke="rgba(244,238,228,0.14)"/>',
        '<rect x="60" y="46" width="106" height="28" rx="8" fill="rgba(244,238,228,0.04)" stroke="rgba(244,238,228,0.14)"/></g>',
        '</svg>',
      ].join("");
    }
    if (k === "projects") {
      return [
        '<svg xmlns="http://www.w3.org/2000/svg" class="at-motion-svg" viewBox="0 0 180 86" width="180" height="86" aria-hidden="true">',
        '<circle cx="46" cy="43" r="22" fill="none" stroke="rgba(244,238,228,0.12)" stroke-width="4"/>',
        '<circle class="at-mg-ring" cx="46" cy="43" r="22" fill="none" stroke="var(--at-accent,#d9844e)" stroke-width="4" stroke-linecap="round" stroke-dasharray="92 48" transform="rotate(-90 46 43)"/>',
        '<g class="at-mg-float">',
        '<rect x="82" y="22" width="76" height="12" rx="6" fill="rgba(217,132,78,0.16)" stroke="rgba(217,132,78,0.36)"/>',
        '<rect x="82" y="40" width="62" height="10" rx="5" fill="rgba(244,238,228,0.06)" stroke="rgba(244,238,228,0.14)"/>',
        '<rect x="82" y="56" width="48" height="10" rx="5" fill="rgba(244,238,228,0.04)" stroke="rgba(244,238,228,0.1)"/>',
        '</g>',
        '</svg>',
      ].join("");
    }
    // Live Onboarding Archetype Preview ("creator" | "builder" | "writer" | "minimal" | "welcome")
    const accentBand =
      k === "builder"
        ? '<rect class="at-mg-float" x="14" y="28" width="74" height="24" rx="6" fill="rgba(217,132,78,0.18)" stroke="rgba(217,132,78,0.45)"/><rect class="at-mg-float-delay" x="94" y="28" width="72" height="24" rx="6" fill="rgba(217,132,78,0.12)" stroke="rgba(217,132,78,0.3)"/><rect x="14" y="58" width="152" height="18" rx="6" fill="rgba(244,238,228,0.05)" stroke="rgba(244,238,228,0.12)"/>'
        : k === "writer"
        ? '<rect class="at-mg-float" x="14" y="28" width="96" height="48" rx="7" fill="rgba(217,132,78,0.14)" stroke="rgba(217,132,78,0.42)"/><rect x="22" y="38" width="66" height="4" rx="2" fill="rgba(244,238,228,0.36)"/><rect x="22" y="48" width="78" height="3" rx="1.5" fill="rgba(244,238,228,0.18)"/><rect x="22" y="56" width="58" height="3" rx="1.5" fill="rgba(244,238,228,0.18)"/><rect class="at-mg-float-delay" x="116" y="28" width="50" height="48" rx="7" fill="rgba(244,238,228,0.05)" stroke="rgba(244,238,228,0.14)"/>'
        : k === "minimal"
        ? '<rect class="at-mg-float" x="34" y="28" width="112" height="22" rx="7" fill="rgba(217,132,78,0.15)" stroke="rgba(217,132,78,0.4)"/><rect class="at-mg-float-delay" x="34" y="55" width="112" height="21" rx="7" fill="rgba(244,238,228,0.05)" stroke="rgba(244,238,228,0.12)"/>'
        : '<rect class="at-mg-float" x="14" y="28" width="47" height="26" rx="6" fill="rgba(217,132,78,0.18)" stroke="rgba(217,132,78,0.45)"/><rect class="at-mg-float-delay" x="67" y="28" width="47" height="26" rx="6" fill="rgba(217,132,78,0.12)" stroke="rgba(217,132,78,0.32)"/><rect class="at-mg-float" x="120" y="28" width="46" height="26" rx="6" fill="rgba(244,238,228,0.06)" stroke="rgba(244,238,228,0.15)"/><rect x="14" y="60" width="90" height="16" rx="5" fill="rgba(244,238,228,0.05)" stroke="rgba(244,238,228,0.12)"/><rect x="110" y="60" width="56" height="16" rx="5" fill="rgba(244,238,228,0.04)" stroke="rgba(244,238,228,0.1)"/>';
    return [
      '<svg xmlns="http://www.w3.org/2000/svg" class="at-motion-svg at-motion-preview" viewBox="0 0 180 86" width="180" height="86" aria-hidden="true">',
      '<rect x="6" y="4" width="168" height="78" rx="11" fill="rgba(12,12,16,0.72)" stroke="rgba(244,238,228,0.12)"/>',
      '<circle cx="18" cy="15" r="3" fill="var(--at-accent,#d9844e)"/>',
      '<rect x="26" y="13" width="34" height="4" rx="2" fill="rgba(244,238,228,0.28)"/>',
      '<rect x="122" y="11" width="42" height="8" rx="4" fill="rgba(217,132,78,0.22)"/>',
      accentBand,
      '</svg>',
    ].join("");
  },

  getTaskStableKey(task) {
    if (!task) return "";
    const norm = String(task.text || "").toLowerCase().replace(/\s+/g, " ").trim();
    const idPart = task.caldavHref || norm || String(task.line || 0);
    return `${task.path || ""}::${idPart}`;
  },

  extractTaskBlock(lines = [], parentLineIdx = 0) {
    const arr = Array.isArray(lines) ? lines : [];
    if (parentLineIdx < 0 || parentLineIdx >= arr.length) {
      return { start: -1, end: -1, blockLines: [] };
    }
    const parentRaw = arr[parentLineIdx] || "";
    const parentIndentM = parentRaw.match(/^(\s*)/);
    const parentIndentLen = (parentIndentM ? parentIndentM[1] : "").replace(/\t/g, "  ").length;
    let end = parentLineIdx + 1;
    while (end < arr.length) {
      const line = arr[end];
      const m = line.match(/^(\s*)[-*]\s*\[.\]\s+/);
      if (!m) break;
      const indLen = m[1].replace(/\t/g, "  ").length;
      if (indLen <= parentIndentLen) break;
      end++;
    }
    return { start: parentLineIdx, end, blockLines: arr.slice(parentLineIdx, end) };
  },

  stripSubtaskSyncNoise(rawLine = "") {
    return String(rawLine || "")
      .replace(/\s*%%caldav:[^%]+%%/gi, "")
      .replace(/\s*\[list::[^\]]+\]/gi, "")
      .replace(/\s*#planify\b/gi, "")
      .replace(/\s{2,}/g, " ")
      .trimEnd();
  },

  insertSubtaskLine(lines = [], parentLineIdx = 0, childText = "", childDone = false) {
    const out = Array.isArray(lines) ? lines.slice() : [];
    if (parentLineIdx < 0 || parentLineIdx >= out.length) return out;
    const parentRaw = out[parentLineIdx] || "";
    const parentIndentM = parentRaw.match(/^(\s*)/);
    const parentIndent = (parentIndentM ? parentIndentM[1] : "").replace(/\t/g, "  ");
    const subIndent = `${parentIndent}  `;
    let insertAt = parentLineIdx + 1;
    while (insertAt < out.length) {
      const next = out[insertAt];
      const m = next.match(/^(\s*)[-*]\s*\[.\]\s+/);
      if (!m) break;
      const indLen = m[1].replace(/\t/g, "  ").length;
      if (indLen <= parentIndent.length) break;
      insertAt++;
    }
    const cleanChild = CORE.stripSubtaskSyncNoise(childText)
      .replace(/^\s*[-*]\s*\[.\]\s*/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!cleanChild) return out;
    out.splice(insertAt, 0, `${subIndent}- [${childDone ? "x" : " "}] ${cleanChild}`);
    return out;
  },

  insertSubtaskBlock(lines = [], parentLineIdx = 0, childBlockLines = []) {
    const out = Array.isArray(lines) ? lines.slice() : [];
    if (parentLineIdx < 0 || parentLineIdx >= out.length || !Array.isArray(childBlockLines) || childBlockLines.length === 0) {
      return out;
    }
    const parentRaw = out[parentLineIdx] || "";
    const parentIndentM = parentRaw.match(/^(\s*)/);
    const parentIndent = (parentIndentM ? parentIndentM[1] : "").replace(/\t/g, "  ");
    let insertAt = parentLineIdx + 1;
    while (insertAt < out.length) {
      const next = out[insertAt];
      const m = next.match(/^(\s*)[-*]\s*\[.\]\s+/);
      if (!m) break;
      const indLen = m[1].replace(/\t/g, "  ").length;
      if (indLen <= parentIndent.length) break;
      insertAt++;
    }
    const rootIndentLen = ((childBlockLines[0] || "").match(/^(\s*)/)?.[1] || "").replace(/\t/g, "  ").length;
    const normalized = [];
    for (const raw of childBlockLines) {
      const rawIndLen = ((raw || "").match(/^(\s*)/)?.[1] || "").replace(/\t/g, "  ").length;
      const relDepth = Math.max(0, rawIndLen - rootIndentLen);
      const isDone = /^\s*[-*]\s*\[[xX]\]/.test(raw);
      const cleanedBody = CORE.stripSubtaskSyncNoise(raw)
        .replace(/^\s*[-*]\s*\[.\]\s*/, "")
        .replace(/\s+/g, " ")
        .trim();
      if (!cleanedBody) continue;
      normalized.push(`${parentIndent}  ${" ".repeat(relDepth)}- [${isDone ? "x" : " "}] ${cleanedBody}`);
    }
    if (normalized.length === 0) return out;
    out.splice(insertAt, 0, ...normalized);
    return out;
  },

  promoteSubtaskLine(rawLine = "") {
    return String(rawLine || "").replace(/^(\t|  )/, "");
  },

  cleanScratchpadForDisplay(raw) {
    const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
    while (lines.length > 0 && /^\s*(?:#+\s*(?:studio\s+)?scratchpad\s*|#+\s*)$/i.test(lines[0])) {
      lines.shift();
      while (lines.length > 0 && lines[0].trim() === "") lines.shift();
    }
    return lines.join("\n").replace(/\n+$/, "");
  },

  formatScratchpadForFile(displayText) {
    const body = String(displayText || "")
      .replace(/\r\n/g, "\n")
      .replace(/^\s*#+\s*(?:(?:studio\s+)?scratchpad)?\s*\n*/i, "")
      .trimEnd();
    if (!body.trim()) return "# Studio Scratchpad\n";
    return `# Studio Scratchpad\n\n${body}\n`;
  },

  classifyMediaExtension(ext = "") {
    const e = String(ext || "").replace(/^\./, "").toLowerCase().trim();
    if (["jpg", "jpeg", "png", "webp", "gif", "avif", "svg"].includes(e)) return "image";
    if (["mp4", "mov", "webm", "m4v", "ogv"].includes(e)) return "video";
    if (["mp3", "wav", "m4a", "ogg", "flac", "aac"].includes(e)) return "audio";
    return "";
  },

  formatMediaDuration(seconds = 0) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    if (!Number.isFinite(total) || total <= 0) return "";
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
    return `${m}:${String(s).padStart(2, "0")}`;
  },

  isRawMediaHashName(rawName = "") {
    const base = String(rawName || "").trim();
    if (!base) return true;
    // Strip trailing duplicate copy numbers like " 1" or " (2)"
    const cleaned = base.replace(/\s+\(\d+\)$|\s+\d+$/, "").trim();
    if (!cleaned || /^\d{1,5}$/.test(cleaned)) return true;
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.test(cleaned)) return true;
    if (/^[0-9a-f]{20,}(?:[._-].*)?$/i.test(cleaned)) return true;
    if (/^\d{6,}_[0-9a-f]{6,}(?:_[a-z])?$/i.test(cleaned)) return true;
    if (/^(?:screenshot|screen\s*shot|screen\s*recording|cleanshot|pasted\s*image|img[_-]\d|dsc[_-]?\d|pxl[_-]\d|media[_-]\d|gemini_generated_image|wmremove-transformed)/i.test(cleaned)) return true;
    // Random base62 / nanoid slugs like "mfEhapSBhfXd5wNFz4pu" or "06zCrld1r3jZD9MCVyqC"
    if (/^[A-Za-z0-9_-]{14,}$/.test(cleaned) && !/[-_]/.test(cleaned) && /[A-Z]/.test(cleaned) && /[a-z]/.test(cleaned) && /\d/.test(cleaned)) {
      return true;
    }
    if (/^[A-Za-z0-9]{16,}$/.test(cleaned) && !/\s/.test(cleaned)) return true;
    return false;
  },

  classifyGalleryAsset(item = {}, customMeta = null) {
    const pathStr = String(item.path || "");
    const ext = String(item.ext || "").replace(/^\./, "").toLowerCase();
    const kind = String(item.kind || CORE.classifyMediaExtension(ext) || "image");
    const name = String(item.name || pathStr.split("/").pop()?.replace(/\.[^.]+$/, "") || "").trim();
    const folder = String(item.folder || "").trim();
    const lowerPath = pathStr.toLowerCase();
    const lowerName = name.toLowerCase();

    const isAnimatedImage = ext === "gif" || (ext === "webp" && /(?:_sm_motion|motion|anim)/i.test(lowerName));
    const isMotion = kind === "video" || isAnimatedImage;
    const isScreenRec = /^screen\s*recording\b/i.test(lowerName);
    const isScreenshot = !isMotion && /^(?:screenshot|screen\s*shot|cleanshot|pasted\s*image)/i.test(lowerName);
    const isQuote = /(?:^|\/)quotes(?:\/|$)/i.test(lowerPath) || /^quotes$/i.test(folder);
    const isBanner =
      !isMotion &&
      (/(?:^|\/)(?:book|bookmark)-covers(?:\/|$)/i.test(lowerPath) ||
        /(?:^|[-_\s])(banner|cover|thumb|thumbnail)(?:$|[-_\s])/i.test(lowerName));

    let group = "stills";
    if (kind === "audio") group = "audio";
    else if (isMotion) group = "motion";
    else if (isQuote) group = "quotes";
    else if (isScreenshot) group = "screenshots";
    else if (isBanner) group = "banners";

    const isRawHash = CORE.isRawMediaHashName(name);
    const customTitle = customMeta && typeof customMeta.title === "string" ? customMeta.title.trim() : "";
    const customTags =
      customMeta && Array.isArray(customMeta.tags)
        ? CORE.normalizeObsidianTags(customMeta.tags)
        : [];
    const customNote = customMeta && typeof customMeta.note === "string" ? customMeta.note.trim() : "";
    const customDescription =
      customMeta && typeof customMeta.description === "string" ? customMeta.description.trim() : "";
    const customLinks =
      customMeta && typeof CORE.normalizeGalleryLinks === "function"
        ? CORE.normalizeGalleryLinks(customMeta.links)
        : Array.isArray(customMeta?.links)
          ? customMeta.links
          : [];
    const customCoverCrop =
      customMeta && typeof CORE.parseGalleryCoverCrop === "function"
        ? CORE.parseGalleryCoverCrop(customMeta.coverCrop)
        : null;

    const monthShort = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const extractDateLabel = (s) => {
      const m = String(s || "").match(/\b(20\d{2})[-_](\d{2})[-_](\d{2})\b/);
      if (!m) return "";
      const mo = Number(m[2]) - 1;
      const dy = Number(m[3]);
      if (mo >= 0 && mo < 12 && dy >= 1 && dy <= 31) return `${monthShort[mo]} ${dy}`;
      return "";
    };

    let displayTitle = customTitle;
    if (!displayTitle) {
      if (isScreenRec) {
        const dt = extractDateLabel(name);
        displayTitle = dt ? `Recording · ${dt}` : "Screen Recording";
      } else if (isScreenshot) {
        const dt = extractDateLabel(name);
        displayTitle = dt ? `Capture · ${dt}` : "Visual Capture";
      } else if (isRawHash) {
        if (isAnimatedImage) displayTitle = "Motion Loop";
        else if (kind === "video") displayTitle = "Motion Clip";
        else if (kind === "audio") displayTitle = "Audio Reference";
        else displayTitle = "Visual Reference";
      } else {
        // Humanize clean filenames (strip trailing Reddit/hash suffix like -v0-1n6inx9v7fk21 or -d143ae)
        let nice = name
          .replace(/-v0-[a-z0-9]{6,}$/i, "")
          .replace(/-[0-9a-f]{6,}$/i, "")
          .replace(/^book[-_\s]+/i, "")
          .replace(/[-_]+/g, " ")
          .replace(/\s+/g, " ")
          .trim();
        if (nice.length > 56) nice = `${nice.slice(0, 55).trim()}…`;
        displayTitle = nice
          .split(" ")
          .map((w) => (w.length <= 4 && w === w.toUpperCase() && /[A-Z]/.test(w) ? w : w ? w[0].toUpperCase() + w.slice(1) : ""))
          .join(" ");
      }
    }

    let motionBadge = "";
    if (ext === "gif") motionBadge = "GIF";
    else if (isAnimatedImage) motionBadge = "MOTION";
    else if (kind === "video") motionBadge = (ext || "VIDEO").toUpperCase();
    else if (kind === "audio") motionBadge = (ext || "AUDIO").toUpperCase();

    return {
      group,
      isMotion,
      isAnimatedImage,
      isScreenshot,
      isRawHash,
      hasCustomTitle: Boolean(customTitle),
      displayTitle,
      tags: customTags,
      note: customNote,
      description: customDescription,
      links: customLinks,
      coverCrop: customCoverCrop,
      motionBadge,
    };
  },

  parseBookmarksMarkdown(mdText = "", filePath = "", fm = null) {
    const out = [];
    const seen = new Set();
    const isGrimoireFile = /(?:^|\/)Grimoire-Bookmarks\.md$/i.test(String(filePath || ""));
    const extractDomain = (u) => {
      try {
        return new URL(u).hostname.replace(/^www\./i, "");
      } catch (_) {
        const m = String(u || "").match(/^https?:\/\/([^/\s]+)/i);
        return m ? m[1].replace(/^www\./i, "") : "";
      }
    };
    const inferFolderCategory = (fp) => {
      const parts = String(fp || "").split("/").filter(Boolean);
      if (parts.length < 2) return "";
      const parent = parts[parts.length - 2];
      if (/^(3-resources|Synced|Bookmarks|0-planning|1-projects|2-areas|Clippings)$/i.test(parent)) return "";
      return parent;
    };
    const pushBm = (item) => {
      const url = String(item.url || "").trim();
      if (!/^https?:\/\//i.test(url)) return;
      const key = url.replace(/\/+$/, "").toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      const domain = extractDomain(url);
      const cleanCat = String(item.category || "").trim();
      const rawTitle = String(item.title || "").trim();
      let safeTitle = rawTitle;
      if (!safeTitle || /^[\s—–\-_·|:/]+$/.test(safeTitle)) {
        try {
          const uObj = new URL(url);
          const slug = decodeURIComponent(uObj.pathname.split("/").filter(Boolean).pop() || "")
            .replace(/[-_]+/g, " ")
            .replace(/\.[a-z0-9]{2,5}$/i, "")
            .trim();
          safeTitle = slug ? slug.charAt(0).toUpperCase() + slug.slice(1) : domain || url;
        } catch (_) {
          safeTitle = domain || url;
        }
      }
      out.push({
        title: safeTitle,
        url,
        domain,
        category: cleanCat || inferFolderCategory(filePath) || "General",
        starred: Boolean(item.starred),
        status: item.status === "archived" ? "archived" : item.status === "unread" ? "unread" : "active",
        source: item.source || (isGrimoireFile ? "grimoire" : "vault"),
        tags: CORE.normalizeObsidianTags(item.tags || [], { lowercase: true }),
        note: String(item.note || "").trim(),
        path: filePath || "",
        line: Number.isInteger(item.line) ? item.line : -1,
      });
    };

    // 1. Support frontmatter bookmark notes & Obsidian Web Clipper notes (url: / source:)
    if (fm && typeof fm === "object") {
      const fmUrl = String(fm.url || fm.source || fm.link || "").trim();
      if (/^https?:\/\//i.test(fmUrl)) {
        const fmTags = CORE.normalizeObsidianTags(fm.tags ?? fm.tag ?? [], {
          lowercase: true,
          commaOnly: typeof (fm.tags ?? fm.tag) === "string" && String(fm.tags ?? fm.tag).includes(","),
        });
        const fmStatus = String(fm.status || "").toLowerCase();
        pushBm({
          title: fm.title || (filePath ? filePath.split("/").pop().replace(/\.md$/i, "") : fmUrl),
          url: fmUrl,
          category: fm.category || fm.collection || "",
          starred: fm.starred === true || fm.favorite === true || String(fm.importance || "").toLowerCase() === "high",
          status: fmStatus === "archived" || fmStatus === "read" ? "archived" : fmStatus === "unread" ? "unread" : "active",
          source: "clipper",
          tags: fmTags,
          note: fm.description || fm.summary || "",
          line: 0,
        });
      }
    }

    // 2. Support pure Markdown bookmark lines (with Grimoire-style [cat::...], [star::true], [status::...], or ## Headings)
    const lines = String(mdText || "").split(/\r?\n/);
    let curHeadingCat = "";
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const hMatch = line.match(/^#{2,3}\s+(.+)$/);
      if (hMatch) {
        const hText = hMatch[1].replace(/[*_`]/g, "").trim();
        if (hText && !/^(saved bookmarks|bookmarks|grimoire bookmarks)$/i.test(hText)) {
          curHeadingCat = hText;
        }
        continue;
      }
      const m = line.match(/^\s*[-*]\s+(?:\[([ xX])\]\s+)?\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)(.*)$/);
      if (!m) continue;
      const boxState = m[1] || "";
      const rest = m[4] || "";
      const catMatch = rest.match(/\[(?:cat|category|collection)::([^\]]+)\]/i);
      const starMatch = /\[star::true\]/i.test(rest) || /(?:^|\s)★(?:\s|$)/.test(rest);
      const statusMatch = rest.match(/\[status::(unread|archived|active)\]/i);
      const tags = (rest.match(/#([a-zA-Z0-9/_-]+)/g) || []).map((t) => t.slice(1));
      const note = rest
        .replace(/\[(?:cat|category|collection|star|status)::[^\]]+\]/gi, "")
        .replace(/(?:^|\s)★(?:\s|$)/g, " ")
        .replace(/#([a-zA-Z0-9/_-]+)/g, "")
        .replace(/^\s*[—–\-:|·]\s*/, "")
        .replace(/\s+/g, " ")
        .trim();
      const status = statusMatch
        ? statusMatch[1].toLowerCase()
        : boxState.toLowerCase() === "x"
        ? "archived"
        : boxState === " "
        ? "unread"
        : "active";
      pushBm({
        title: m[2],
        url: m[3],
        category: (catMatch ? catMatch[1].trim() : "") || curHeadingCat,
        starred: starMatch,
        status,
        tags,
        note,
        line: i,
      });
    }
    return out;
  },

  buildBookmarkMarkdownLine(opts = {}) {
    const url = String(opts.url || "").trim();
    const title = String(opts.title || url).replace(/[\[\]]/g, "").trim() || url;
    const category = String(opts.category || "").replace(/[\[\]]/g, "").trim();
    const note = String(opts.note || "").replace(/\s+/g, " ").trim();
    const tags = CORE.normalizeObsidianTags(opts.tags || "", { lowercase: true }).map((t) => `#${t}`);
    const parts = [`- [${title}](${url})`];
    if (category && !/^general$/i.test(category)) parts.push(`[cat::${category}]`);
    if (opts.starred) parts.push("[star::true]");
    if (opts.status === "unread" || opts.status === "archived") parts.push(`[status::${opts.status}]`);
    if (note) parts.push(`— ${note}`);
    if (tags.length > 0) parts.push(tags.join(" "));
    return parts.join(" ");
  },

  mutateBookmarkLine(rawLine = "", patch = {}) {
    let line = String(rawLine || "");
    if (!line.trim()) return line;
    if (typeof patch.starred === "boolean") {
      line = line.replace(/\s*\[star::(?:true|false)\]/gi, "").replace(/\s*★(?=\s|$)/g, "");
      if (patch.starred) {
        line = line.replace(/(\]\(https?:\/\/[^\s)]+\))/, "$1 [star::true]");
      }
    }
    if (patch.status !== undefined) {
      line = line.replace(/\s*\[status::(?:unread|archived|active)\]/gi, "");
      if (patch.status === "unread" || patch.status === "archived") {
        line = line.replace(/(\]\(https?:\/\/[^\s)]+\))/, `$1 [status::${patch.status}]`);
      }
    }
    if (patch.category !== undefined) {
      const cleanCat = String(patch.category || "").replace(/[\[\]]/g, "").trim();
      line = line.replace(/\s*\[(?:cat|category|collection)::[^\]]+\]/gi, "");
      if (cleanCat && !/^general$/i.test(cleanCat)) {
        line = line.replace(/(\]\(https?:\/\/[^\s)]+\))/, `$1 [cat::${cleanCat}]`);
      }
    }
    return line.replace(/\s{2,}/g, " ").trimEnd();
  },

  parseNetscapeBookmarksHtml(htmlText = "") {
    const out = [];
    const seen = new Set();
    const raw = String(htmlText || "");
    if (!raw.trim()) return out;
    const decodeEnt = (s) =>
      String(s || "")
        .replace(/&amp;/g, "&")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&apos;/g, "'")
        .trim();
    const folderStack = [];
    const tokenRe = /<h3[^>]*>([\s\S]*?)<\/h3>|<a\s+([^>]*)>([\s\S]*?)<\/a>|<\/dl>/gi;
    let m;
    while ((m = tokenRe.exec(raw)) !== null) {
      if (m[1] !== undefined) {
        const fname = decodeEnt(m[1].replace(/<[^>]+>/g, ""));
        if (fname && !/^(bookmarks bar|bookmarks menu|other bookmarks|favorites|bookmarks)$/i.test(fname)) {
          folderStack.push(fname);
        } else {
          folderStack.push("");
        }
      } else if (m[0].toLowerCase() === "</dl>") {
        if (folderStack.length > 0) folderStack.pop();
      } else if (m[2] !== undefined) {
        const attrs = m[2];
        const hrefM = attrs.match(/href\s*=\s*(?:"([^"]+)"|'([^']+)'|([^\s>]+))/i);
        const url = decodeEnt(hrefM ? hrefM[1] || hrefM[2] || hrefM[3] || "" : "");
        if (!/^https?:\/\//i.test(url)) continue;
        const key = url.replace(/\/+$/, "").toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        const title = decodeEnt((m[3] || "").replace(/<[^>]+>/g, "")) || url;
        const tagsM = attrs.match(/tags\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
        const tags = CORE.normalizeObsidianTags(tagsM ? tagsM[1] || tagsM[2] || "" : "", { lowercase: true });
        const activeFolder = folderStack.slice().reverse().find((f) => Boolean(f)) || "General";
        out.push({ title, url, category: activeFolder, tags });
      }
    }
    return out;
  },

  exportBookmarksNetscapeHtml(bookmarks = []) {
    const esc = (s) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const byCat = new Map();
    for (const bm of Array.isArray(bookmarks) ? bookmarks : []) {
      if (!bm || !bm.url) continue;
      const cat = bm.category || "General";
      if (!byCat.has(cat)) byCat.set(cat, []);
      byCat.get(cat).push(bm);
    }
    const nowSec = Math.floor(Date.now() / 1000);
    const lines = [
      "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
      '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
      "<TITLE>Atelier Bookmarks</TITLE>",
      "<H1>Atelier Bookmarks</H1>",
      "<DL><p>",
    ];
    for (const [cat, items] of byCat.entries()) {
      lines.push(`    <DT><H3 ADD_DATE="${nowSec}">${esc(cat)}</H3>`);
      lines.push("    <DL><p>");
      for (const bm of items) {
        const tagAttr = Array.isArray(bm.tags) && bm.tags.length > 0 ? ` TAGS="${esc(bm.tags.join(","))}"` : "";
        lines.push(`        <DT><A HREF="${esc(bm.url)}" ADD_DATE="${nowSec}"${tagAttr}>${esc(bm.title || bm.url)}</A>`);
        if (bm.note) lines.push(`        <DD>${esc(bm.note)}`);
      }
      lines.push("    </DL><p>");
    }
    lines.push("</DL><p>");
    return lines.join("\n") + "\n";
  },

  detectLegacyObsiBrainBlocks(md = "", filePath = "") {
    const src = String(md || "");
    const dvMatches = src.match(/```dataviewjs[\s\S]*?scripts\/dataview\/views\/[\s\S]*?```/gi) || [];
    const mbMatches = src.match(/```meta-bind-button[\s\S]*?```/gi) || [];
    const calloutMatches = src.match(/^>\s*\[!EXAMPLE\][^\n]*<js-todo-callout><\/js-todo-callout>[^\n]*/gim) || [];
    const count = dvMatches.length + mbMatches.length + calloutMatches.length;
    const p = String(filePath || "").toLowerCase();
    const base = p.split("/").pop().replace(/\.md$/i, "");
    let mode = "";
    if (p.includes("/scripts/")) mode = "script";
    else if (p.startsWith("2-areas/") || p.includes("/areas/")) mode = "area";
    else if (p.startsWith("0-planning/0-goals/") || p.includes("/goals/")) mode = "goal";
    else if (p.startsWith("0-planning/2-weekly/") || /^\d{4}-w\d{2}$/i.test(base)) mode = "weekly";
    else if (p.startsWith("0-planning/3-monthly/") || /^\d{4}-\d{2}$/.test(base)) mode = "monthly";
    else if (p.startsWith("0-planning/4-quarterly/") || /^\d{4}-q[1-4]$/i.test(base)) mode = "quarterly";
    else if (p.startsWith("0-planning/5-yearly/") || /^\d{4}$/.test(base)) mode = "yearly";
    else if (p.startsWith("0-planning/1-daily/") || /^\d{4}-\d{2}-\d{2}$/.test(base)) mode = "daily";
    else if (p.startsWith("1-projects/") || p.includes("/projects/")) mode = "project";
    if (!mode) {
      const fmTypeM = src.match(/^---\r?\n[\s\S]*?^\s*type\s*:\s*([a-z0-9_-]+)/im);
      const cand = fmTypeM ? fmTypeM[1].toLowerCase() : "";
      if (["project", "goal", "area", "daily", "weekly", "monthly", "quarterly", "yearly", "script"].includes(cand)) {
        mode = cand;
      }
    }
    return { hasLegacy: count > 0, count, mode };
  },

  migrateObsiBrainNoteMarkdown(md = "", filePath = "") {
    const src = String(md || "").replace(/\r\n/g, "\n");
    const info = CORE.detectLegacyObsiBrainBlocks(src, filePath);
    if (!info.hasLegacy) return { changed: false, markdown: src, removedCount: 0, mode: info.mode };

    const addType = Boolean(info.mode && info.mode !== "script");
    let fmBlock = "";
    let body = src;
    const fmMatch = src.match(/^---\n([\s\S]*?)\n---\n?/);
    if (fmMatch) {
      let fmInner = fmMatch[1];
      if (!/^\s*cssclasses\s*:/m.test(fmInner)) {
        fmInner = `cssclasses:\n  - atelier-note\n${fmInner}`;
      } else if (!/\batelier-note\b/.test(fmInner)) {
        if (/^\s*cssclasses\s*:\s*\[([^\]]*)\]/m.test(fmInner)) {
          fmInner = fmInner.replace(/^(\s*cssclasses\s*:\s*\[)([^\]]*)\]/m, (_, pre, inner) => {
            const cleanInner = inner.trim();
            return cleanInner ? `${pre}${cleanInner}, atelier-note]` : `${pre}atelier-note]`;
          });
        } else {
          fmInner = fmInner.replace(/^(\s*cssclasses\s*:\s*[^\n]*)$/m, "$1\n  - atelier-note");
        }
      }
      if (addType && !/^\s*type\s*:/m.test(fmInner)) {
        fmInner = `${fmInner.trimEnd()}\ntype: ${info.mode}`;
      }
      fmBlock = `---\n${fmInner.trimEnd()}\n---\n`;
      body = src.slice(fmMatch[0].length);
    } else {
      fmBlock = addType
        ? `---\ncssclasses:\n  - atelier-note\ntype: ${info.mode}\n---\n`
        : "---\ncssclasses:\n  - atelier-note\n---\n";
    }

    let cleaned = body
      .replace(/```dataviewjs[\s\S]*?scripts\/dataview\/views\/[\s\S]*?```\n?/gi, "")
      .replace(/```meta-bind-button[\s\S]*?```\n?/gi, "")
      .replace(/^>\s*\[!EXAMPLE\][^\n]*<js-todo-callout><\/js-todo-callout>[^\n]*\n?/gim, "")
      .replace(/^(>\s*)(?:→\s*)?%%OUTCOME%%\s*/gim, "$1")
      .replace(/^>\s*$\n(?=\n|$)/gm, "")
      .replace(/(?:^\s*---\s*$\s*){2,}/gm, "---\n\n")
      .replace(/^\s*(?:---\s*\n)+/, "")
      .replace(/(?:\n+\s*---\s*)+$/g, "")
      .replace(/\n{3,}/g, "\n\n")
      .trim();

    const shouldInjectWidget =
      info.mode &&
      info.mode !== "script" &&
      !/```atelier\b/i.test(cleaned);
    if (shouldInjectWidget) {
      const widget = `\`\`\`atelier\n${info.mode}\n\`\`\``;
      cleaned = cleaned ? `${widget}\n\n${cleaned}` : widget;
    }

    const finalMd = `${fmBlock}\n${cleaned}\n`.replace(/\n{3,}/g, "\n\n");
    return {
      changed: finalMd !== src,
      markdown: finalMd,
      removedCount: info.count,
      mode: info.mode,
    };
  },

  inferBookShelfCategory(title = "", author = "", existingCategories = []) {
    const hay = `${title} ${author}`.toLowerCase();
    const rules = [
      ["Strategy & Wealth", /\b(wealth|rich|money|invest|capital|millionaire|business|startup|strategy|power|laws of power|principles|dalio|finance|entrepreneur|negotiate|sales|market)\b/],
      ["Psychology & Mastery", /\b(habit|atomic|mind|psycholog|focus|deep work|mastery|brain|behavior|thinking|happiness|cognitive|discipline|flow|dopamine|influence|subconscious)\b/],
      ["Philosophy & Consciousness", /\b(meditation|stoic|seneca|aurelius|spiritual|tao|zen|buddh|awakening|conscious|meaning|existential|philosophy|wisdom|soul|alchemist|truth)\b/],
      ["Esoteric & Hermetics", /\b(hermetic|kybalion|occult|magic|tarot|kabbalah|alchemy|esoteric|mystic|secret teachings|anacalypsis|emerald|gnostic)\b/],
      ["History & Culture", /\b(history|empire|civilization|revolution|biography|memoir|autobiography|war|nation|century|africa|rome|greece|black|america)\b/],
      ["Literature & Fiction", /\b(novel|fable|stories|poems|poetry|fiction|chronicles|tales|dostoevsky|tolstoy|kafka|dune|1984)\b/],
    ];
    for (const [cat, re] of rules) {
      if (re.test(hay)) return cat;
    }
    if (Array.isArray(existingCategories) && existingCategories.includes("Craft & Reference")) return "Craft & Reference";
    return "Craft & Reference";
  },

  parseMemosMarkdown(mdText = "") {
    const out = [];
    const lines = String(mdText || "").replace(/\r\n/g, "\n").split("\n");
    let inFm = false;
    let cur = null;
    const flush = () => {
      if (!cur) return;
      const body = cur.bodyLines.join("\n").trim();
      if (body) {
        const tagMatches = body.match(/#[a-zA-Z0-9/_-]+/g) || [];
        out.push({
          id: cur.id || `memo-${out.length + 1}`,
          ts: cur.ts || "",
          source: cur.source || "local",
          tags: CORE.normalizeObsidianTags(tagMatches, { lowercase: true }),
          text: body.replace(/\s*%%memo:[^%]+%%/g, "").trim(),
          startLine: cur.startLine,
          endLine: cur.lastNonBlankLine,
          format: "heading",
        });
      }
      cur = null;
    };
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (i === 0 && ln.trim() === "---") {
        inFm = true;
        continue;
      }
      if (inFm) {
        if (ln.trim() === "---") inFm = false;
        continue;
      }
      const hm = ln.match(/^###\s+(\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2})?)(?:\s*·\s*(.+?))?(?:\s*%%memo:([^%]+)%%)?\s*$/);
      if (hm) {
        flush();
        cur = {
          ts: hm[1].trim(),
          source: (hm[2] || "local").trim().toLowerCase(),
          id: (hm[3] || "").trim(),
          startLine: i,
          lastNonBlankLine: i,
          bodyLines: [],
        };
        continue;
      }
      const bulletM = ln.match(/^\s*-\s+\*\*(\d{4}-\d{2}-\d{2}(?:\s+\d{2}:\d{2})?)\*\*\s*(?:—|-|:)?\s*(.+)$/);
      if (bulletM) {
        flush();
        const idM = bulletM[2].match(/%%memo:([^%]+)%%/);
        const body = bulletM[2].replace(/\s*%%memo:[^%]+%%/g, "").trim();
        if (body) {
          const tagMatches = body.match(/#[a-zA-Z0-9/_-]+/g) || [];
          out.push({
            id: idM ? idM[1].trim() : `memo-${out.length + 1}`,
            ts: bulletM[1].trim(),
            source: idM ? "memos" : "local",
            tags: CORE.normalizeObsidianTags(tagMatches, { lowercase: true }),
            text: body,
            startLine: i,
            endLine: i,
            format: "bullet",
          });
        }
        continue;
      }
      if (cur) {
        cur.bodyLines.push(ln);
        if (ln.trim() !== "") cur.lastNonBlankLine = i;
      }
    }
    flush();
    return out;
  },

  _resolveMemoTarget(lines, mdText, memo) {
    if (!memo) return null;
    if (
      typeof memo === "object" &&
      Number.isInteger(memo.startLine) &&
      Number.isInteger(memo.endLine) &&
      memo.startLine >= 0 &&
      memo.endLine >= memo.startLine &&
      memo.endLine < lines.length
    ) {
      const startLn = lines[memo.startLine] || "";
      const isHeading = /^###\s+\d{4}-\d{2}-\d{2}/.test(startLn);
      const isBullet = /^\s*-\s+\*\*\d{4}-\d{2}-\d{2}/.test(startLn);
      if (isHeading || isBullet) {
        return {
          ...memo,
          format: memo.format || (isBullet ? "bullet" : "heading"),
        };
      }
    }
    const parsed = CORE.parseMemosMarkdown(mdText);
    if (typeof memo === "string") {
      return parsed.find((m) => m.id === memo) || null;
    }
    if (typeof memo === "object") {
      return (
        parsed.find((m) => memo.id && m.id === memo.id) ||
        parsed.find((m) => memo.ts && m.ts === memo.ts && memo.text && m.text === memo.text) ||
        null
      );
    }
    return null;
  },

  updateMemoInMarkdown(mdText = "", memo = null, newText = "", newTags = []) {
    const src = String(mdText || "").replace(/\r\n/g, "\n");
    const clean = String(newText || "").trim();
    if (!clean || !memo) return src;
    const lines = src.split("\n");
    const target = CORE._resolveMemoTarget(lines, src, memo);
    if (!target) return src;

    const extraTags = CORE.normalizeObsidianTags(newTags, { lowercase: true })
      .filter((t) => t && !new RegExp(`#${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w/-])`, "i").test(clean))
      .map((t) => `#${t}`)
      .join(" ");
    const body = extraTags ? `${clean} ${extraTags}` : clean;

    let replacementLines;
    if (target.format === "bullet") {
      const origLine = lines[target.startLine] || "";
      const idM = origLine.match(/\s*(%%memo:[^%]+%%)\s*$/);
      const idSuffix = idM ? ` ${idM[1]}` : "";
      const tsLabel = target.ts || "";
      replacementLines = [`- **${tsLabel}** ${body.replace(/\n+/g, " ")}${idSuffix}`];
    } else {
      const headerLine = lines[target.startLine];
      replacementLines = [headerLine, ...body.split("\n")];
    }
    const nextLines = [
      ...lines.slice(0, target.startLine),
      ...replacementLines,
      ...lines.slice(target.endLine + 1),
    ];
    return nextLines.join("\n");
  },

  deleteMemoInMarkdown(mdText = "", memo = null) {
    const src = String(mdText || "").replace(/\r\n/g, "\n");
    if (!memo) return src;
    const lines = src.split("\n");
    const target = CORE._resolveMemoTarget(lines, src, memo);
    if (!target) return src;

    let delStart = target.startLine;
    let delEnd = target.endLine;
    // Consume one trailing blank separator line so deleting a memo does not leave excess empty lines
    if (delEnd + 1 < lines.length && lines[delEnd + 1].trim() === "") {
      delEnd += 1;
    } else if (delStart > 0 && lines[delStart - 1].trim() === "" && delEnd === lines.length - 1) {
      delStart -= 1;
    }
    const nextLines = [...lines.slice(0, delStart), ...lines.slice(delEnd + 1)];
    return nextLines.join("\n").replace(/\n{3,}/g, "\n\n");
  },

  formatMemoMarkdownEntry(text = "", tags = [], ts = "") {
    const clean = String(text || "").trim();
    if (!clean) return "";
    let stamp = ts;
    if (!stamp) {
      const d = new Date();
      const pad = (n) => String(n).padStart(2, "0");
      stamp = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
    const tagStr = CORE.normalizeObsidianTags(tags, { lowercase: true })
      .filter((t) => t && !new RegExp(`#${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w/-])`, "i").test(clean))
      .map((t) => `#${t}`)
      .join(" ");
    const body = tagStr ? `${clean} ${tagStr}` : clean;
    return `### ${stamp} · local\n${body}\n`;
  },

  formatTimestampDisplay(rawTs = "", timeFormat = "12h", opts = {}) {
    const s = String(rawTs || "").trim();
    if (!s) return "";
    const fullM = s.match(/^(\d{4}-\d{2}-\d{2})[T\s]+(\d{1,2}:\d{2})(?::\d{2})?/);
    if (fullM) {
      const timeStr = CORE.formatTimeDisplay(fullM[2], timeFormat, opts);
      if (opts.timeOnly) return timeStr;
      const dateStr = opts.dateFormat
        ? CORE.formatDateDisplay(fullM[1], opts.dateFormat, opts.todayStr || "", { relative: opts.relative !== false })
        : fullM[1];
      return `${dateStr} ${timeStr}`;
    }
    const timeM = s.match(/^(\d{1,2}:\d{2})(?::\d{2})?$/);
    if (timeM) {
      return CORE.formatTimeDisplay(timeM[1], timeFormat, opts);
    }
    return s;
  },

  formatHourLabel(hour24, timeFormat = "12h") {
    const h = ((Number(hour24) % 24) + 24) % 24;
    if (timeFormat === "24h") return `${String(h).padStart(2, "0")}:00`;
    const ap = h >= 12 ? "PM" : "AM";
    const h12 = h % 12 || 12;
    return `${h12} ${ap}`;
  },

  formatTimeDisplay(hhmm = "", timeFormat = "12h", opts = {}) {
    const raw = String(hhmm || "").trim();
    const m = raw.match(/^(\d{1,2}):(\d{2})$/);
    if (!m) return raw;
    const h24 = Number(m[1]);
    const min = m[2];
    if (h24 < 0 || h24 > 23) return raw;
    if (timeFormat === "24h") return `${String(h24).padStart(2, "0")}:${min}`;
    const ap = h24 >= 12 ? "PM" : "AM";
    const h12 = h24 % 12 || 12;
    if (opts.ultraCompact) {
      const sAp = h24 >= 12 ? "p" : "a";
      return min === "00" ? `${h12}${sAp}` : `${h12}:${min}${sAp}`;
    }
    if (opts.compact && min === "00") return `${h12} ${ap}`;
    if (opts.omitMeridiem) return min === "00" && opts.compact ? String(h12) : `${h12}:${min}`;
    return `${h12}:${min} ${ap}`;
  },

  formatTimeRangeDisplay(startOrRange = "", end = "", timeFormat = "12h", opts = {}) {
    const raw = String(startOrRange || "").trim();
    if (!raw) return "";
    let sStr = raw;
    let eStr = String(end || "").trim();
    if (!eStr && /^\d{1,2}:\d{2}\s*[-–]\s*\d{1,2}:\d{2}$/.test(raw)) {
      const parts = raw.split(/\s*[-–]\s*/);
      sStr = parts[0].trim();
      eStr = parts[1].trim();
    }
    const sm = sStr.match(/^(\d{1,2}):(\d{2})$/);
    if (!sm) return raw;
    const em = eStr.match(/^(\d{1,2}):(\d{2})$/);
    if (!em) return CORE.formatTimeDisplay(sStr, timeFormat, opts);
    if (timeFormat === "24h") {
      return `${String(Number(sm[1])).padStart(2, "0")}:${sm[2]}–${String(Number(em[1])).padStart(2, "0")}:${em[2]}`;
    }
    const sH = Number(sm[1]);
    const eH = Number(em[1]);
    const sameMeridiem = (sH >= 12) === (eH >= 12);
    const left = CORE.formatTimeDisplay(sStr, "12h", { ...opts, omitMeridiem: sameMeridiem });
    const right = CORE.formatTimeDisplay(eStr, "12h", opts);
    return `${left}–${right}`;
  },

  formatDateDisplay(isoDate = "", dateFormat = "MMM D", todayStr = "", opts = {}) {
    const raw = String(isoDate || "").trim().slice(0, 10);
    const m = raw.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return raw;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (opts.relative !== false && todayStr && /^\d{4}-\d{2}-\d{2}$/.test(todayStr)) {
      if (raw === todayStr) return "Today";
      const tMs = Date.UTC(Number(todayStr.slice(0, 4)), Number(todayStr.slice(5, 7)) - 1, Number(todayStr.slice(8, 10)));
      const dMs = Date.UTC(y, mo - 1, d);
      const diffDays = Math.round((dMs - tMs) / 86400000);
      if (diffDays === 1) return "Tomorrow";
      if (diffDays === -1) return "Yesterday";
    }
    const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const dt = new Date(Date.UTC(y, mo - 1, d));
    const monShort = MONTHS[mo - 1] || String(mo);
    const dowShort = DAYS[dt.getUTCDay()] || "";
    const mm = String(mo).padStart(2, "0");
    const dd = String(d).padStart(2, "0");
    if (dateFormat === "ddd, MMM D") return `${dowShort}, ${monShort} ${d}`;
    if (dateFormat === "MM/DD/YYYY") return `${mm}/${dd}/${y}`;
    if (dateFormat === "DD/MM/YYYY") return `${dd}/${mm}/${y}`;
    if (dateFormat === "YYYY-MM-DD") return `${y}-${mm}-${dd}`;
    return `${monShort} ${d}`;
  },

  /* ==========================================================================
     GRIMOIRE v0.5 & HOMELAB LIVE DATA HELPERS (Zero-Dependency Pure Layer)
     ========================================================================== */
  mergeGrimoireBookmarks(vaultBookmarks = [], grimoireJson = null) {
    const baseList = Array.isArray(vaultBookmarks) ? vaultBookmarks : [];
    const grPayload = grimoireJson && typeof grimoireJson === "object" ? grimoireJson : null;
    const grItems = Array.isArray(grPayload?.bookmarks) ? grPayload.bookmarks : [];
    const grCategories = Array.isArray(grPayload?.categories) ? grPayload.categories : [];
    const catMetaByName = new Map();
    for (const c of grCategories) {
      if (!c || !c.name) continue;
      catMetaByName.set(String(c.name).toLowerCase(), {
        id: c.id ?? null,
        name: String(c.name),
        parentName: String(c.parentName || ""),
        color: String(c.color || ""),
        icon: String(c.icon || ""),
      });
    }

    const normUrlKey = (u) => String(u || "").trim().replace(/\/+$/, "").toLowerCase();
    const grByUrl = new Map();
    for (const gb of grItems) {
      if (!gb || !/^https?:\/\//i.test(String(gb.url || ""))) continue;
      const k = normUrlKey(gb.url);
      if (!grByUrl.has(k)) grByUrl.set(k, gb);
    }

    const merged = [];
    const seen = new Set();

    const enrichFromGrimoire = (bm, gb) => {
      if (!gb) {
        const cm = catMetaByName.get(String(bm.category || "").toLowerCase());
        return cm
          ? {
              ...bm,
              categoryColor: bm.categoryColor || cm.color || "",
              parentCategory: bm.parentCategory || cm.parentName || "",
            }
          : bm;
      }
      const combinedTags = CORE.normalizeObsidianTags([...(bm.tags || []), ...(gb.tags || [])], { lowercase: true });
      const importance = Math.max(0, Math.min(3, Number(gb.importance || 0) || 0));
      const flagged = Boolean(gb.flagged);
      const archived = Boolean(gb.archived || gb.status === "archived" || bm.status === "archived");
      const status = archived
        ? "archived"
        : bm.status === "unread" || gb.status === "unread"
          ? "unread"
          : "active";
      return {
        ...bm,
        id: gb.id ?? bm.id ?? "",
        title: bm.title || gb.title || gb.domain || bm.url,
        domain: bm.domain || gb.domain || "",
        category: (bm.category && bm.category !== "General" ? bm.category : gb.category) || "General",
        parentCategory: gb.parentCategory || bm.parentCategory || "",
        categoryColor: gb.categoryColor || bm.categoryColor || "",
        description: gb.description || bm.description || "",
        note: bm.note || gb.note || gb.description || "",
        tags: combinedTags,
        importance,
        flagged,
        starred: Boolean(bm.starred || gb.starred || importance > 0 || flagged),
        read: Boolean(gb.read),
        archived,
        status,
        iconUrl: gb.iconUrl || bm.iconUrl || "",
        imageUrl: gb.imageUrl || bm.imageUrl || "",
        openedTimes: Number(gb.openedTimes || 0) || 0,
        created: gb.created || bm.created || "",
        source: bm.source || "grimoire",
      };
    };

    for (const bm of baseList) {
      if (!bm || !bm.url) continue;
      const k = normUrlKey(bm.url);
      if (seen.has(k)) continue;
      seen.add(k);
      merged.push(enrichFromGrimoire(bm, grByUrl.get(k) || null));
    }

    for (const gb of grItems) {
      if (!gb || !/^https?:\/\//i.test(String(gb.url || ""))) continue;
      const k = normUrlKey(gb.url);
      if (seen.has(k)) continue;
      seen.add(k);
      const importance = Math.max(0, Math.min(3, Number(gb.importance || 0) || 0));
      const flagged = Boolean(gb.flagged);
      const archived = Boolean(gb.archived || gb.status === "archived");
      merged.push({
        id: gb.id ?? "",
        title: String(gb.title || gb.domain || gb.url).trim(),
        url: String(gb.url).trim(),
        domain: String(gb.domain || "").trim(),
        category: String(gb.category || "General").trim() || "General",
        parentCategory: String(gb.parentCategory || "").trim(),
        categoryColor: String(gb.categoryColor || "").trim(),
        description: String(gb.description || "").trim(),
        note: String(gb.note || gb.description || "").trim(),
        tags: CORE.normalizeObsidianTags(gb.tags || [], { lowercase: true }),
        importance,
        flagged,
        starred: Boolean(gb.starred || importance > 0 || flagged),
        read: Boolean(gb.read),
        archived,
        status: archived ? "archived" : gb.status === "unread" ? "unread" : "active",
        iconUrl: String(gb.iconUrl || "").trim(),
        imageUrl: String(gb.imageUrl || "").trim(),
        openedTimes: Number(gb.openedTimes || 0) || 0,
        created: String(gb.created || "").trim(),
        source: "grimoire",
        path: "3-resources/Integrations/Synced/Grimoire-Bookmarks.md",
        line: -1,
      });
    }

    return {
      bookmarks: merged,
      categories: grCategories,
      syncedAt: grPayload?.synced_at || "",
      appVersion: grPayload?.app_version || "",
      url: grPayload?.url || "",
    };
  },

  filterBookmarksMultiToken(bookmarks = [], rawQuery = "") {
    const list = Array.isArray(bookmarks) ? bookmarks : [];
    const tokens = String(rawQuery || "")
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);
    if (tokens.length === 0) return list;
    return list.filter((bm) => {
      if (!bm) return false;
      const hay = `${bm.title || ""} ${bm.domain || ""} ${bm.category || ""} ${bm.parentCategory || ""} ${bm.note || ""} ${bm.description || ""} ${(bm.tags || []).map((t) => `#${t} ${t}`).join(" ")}`.toLowerCase();
      return tokens.every((tok) => hay.includes(tok));
    });
  },

  normalizeHomelabVitals(rawVitals = null, syncState = null) {
    const src =
      rawVitals && typeof rawVitals === "object"
        ? rawVitals
        : syncState?.providers?.vitals?.meta && typeof syncState.providers.vitals.meta === "object"
        ? syncState.providers.vitals.meta
        : null;
    if (!src) return null;
    const hasMetric =
      src.cpu_pct !== undefined ||
      src.ram_pct !== undefined ||
      src.disk_pct !== undefined ||
      (Array.isArray(src.drives) && src.drives.length > 0) ||
      Boolean(src.speedtest && src.speedtest.download_mbps);
    if (!hasMetric) return null;
    const numOrNull = (v) => (v !== undefined && v !== null && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : null);
    return {
      synced_at: String(src.synced_at || syncState?.providers?.vitals?.last_ok || ""),
      host: String(src.host || "homelab"),
      uptime_seconds: numOrNull(src.uptime_seconds),
      cpu_pct: numOrNull(src.cpu_pct),
      ram_used_gb: numOrNull(src.ram_used_gb),
      ram_total_gb: numOrNull(src.ram_total_gb),
      ram_pct: numOrNull(src.ram_pct),
      disk_used_gb: numOrNull(src.disk_used_gb),
      disk_total_gb: numOrNull(src.disk_total_gb),
      disk_pct: numOrNull(src.disk_pct),
      alarms: Array.isArray(src.alarms) ? src.alarms : [],
      drives: Array.isArray(src.drives) ? src.drives : [],
      speedtest: src.speedtest && typeof src.speedtest === "object" ? src.speedtest : null,
      containers: src.containers && typeof src.containers === "object" ? src.containers : null,
      urls: src.urls && typeof src.urls === "object" ? src.urls : {},
    };
  },

  normalizeHomeAssistantState(rawHa = null, syncState = null) {
    const src =
      rawHa && typeof rawHa === "object"
        ? rawHa
        : syncState?.providers?.homeassistant?.meta && typeof syncState.providers.homeassistant.meta === "object"
        ? syncState.providers.homeassistant.meta
        : null;
    if (!src) return null;
    const entitiesCount = Number(src.entities_count || 0) || 0;
    if (entitiesCount === 0 && !src.weather && !src.lights_total) return null;
    return {
      synced_at: String(src.synced_at || syncState?.providers?.homeassistant?.last_ok || ""),
      url: String(src.url || ""),
      weather: src.weather && typeof src.weather === "object" ? src.weather : null,
      lights_on: Number(src.lights_on || 0) || 0,
      lights_total: Number(src.lights_total || 0) || 0,
      lights: Array.isArray(src.lights) ? src.lights : [],
      sensors: Array.isArray(src.sensors) ? src.sensors : [],
      entities_count: entitiesCount,
    };
  },

  normalizeAudiobooksState(rawAbs = null, syncState = null) {
    const src =
      rawAbs && typeof rawAbs === "object"
        ? rawAbs
        : syncState?.providers?.audiobooks?.meta && typeof syncState.providers.audiobooks.meta === "object"
        ? syncState.providers.audiobooks.meta
        : null;
    if (!src) return null;
    const inProgress = Array.isArray(src.in_progress) ? src.in_progress : [];
    return {
      synced_at: String(src.synced_at || syncState?.providers?.audiobooks?.last_ok || ""),
      url: String(src.url || ""),
      in_progress: inProgress,
    };
  },

  COVER_GRADIENTS: [
    {
      id: "copper-dusk",
      label: "Copper Dusk",
      css: "radial-gradient(ellipse 80% 90% at 18% 20%, rgba(217, 132, 78, 0.56), transparent 65%), linear-gradient(135deg, #271a14 0%, #141218 55%, #1c1519 100%)",
    },
    {
      id: "obsidian-gold",
      label: "Obsidian Gold",
      css: "radial-gradient(ellipse 75% 85% at 82% 24%, rgba(207, 164, 91, 0.44), transparent 64%), linear-gradient(135deg, #17161c 0%, #241d15 58%, #101015 100%)",
    },
    {
      id: "sage-mist",
      label: "Sage Mist",
      css: "radial-gradient(ellipse 80% 90% at 24% 30%, rgba(111, 168, 132, 0.48), transparent 66%), linear-gradient(135deg, #13211b 0%, #111619 56%, #18231e 100%)",
    },
    {
      id: "midnight-slate",
      label: "Midnight Slate",
      css: "radial-gradient(ellipse 78% 85% at 75% 20%, rgba(123, 152, 196, 0.48), transparent 64%), linear-gradient(135deg, #111722 0%, #151722 55%, #0e1017 100%)",
    },
    {
      id: "crimson-velvet",
      label: "Crimson Velvet",
      css: "radial-gradient(ellipse 80% 90% at 22% 25%, rgba(196, 102, 114, 0.48), transparent 65%), linear-gradient(135deg, #261419 0%, #161116 58%, #1f141b 100%)",
    },
    {
      id: "studio-amber",
      label: "Studio Amber",
      css: "radial-gradient(ellipse 75% 95% at 50% 0%, rgba(226, 152, 84, 0.52), transparent 68%), linear-gradient(160deg, #2b1d12 0%, #191414 60%, #121116 100%)",
    },
    {
      id: "parchment-warm",
      label: "Warm Linen",
      css: "radial-gradient(ellipse 80% 85% at 20% 20%, rgba(217, 132, 78, 0.28), transparent 65%), linear-gradient(135deg, #ebe2d4 0%, #ddd0be 54%, #e8dfd1 100%)",
    },
    {
      id: "nocturne",
      label: "Nocturne",
      css: "radial-gradient(ellipse 85% 95% at 70% 15%, rgba(139, 118, 196, 0.42), transparent 64%), linear-gradient(135deg, #151221 0%, #111118 58%, #191522 100%)",
    },
  ],

  cleanCoverValue(raw) {
    let s = String(raw ?? "").trim();
    if (!s) return "";
    // Strip outer quotes first
    s = s.replace(/^["']+/, "").replace(/["']+$/, "").trim();
    // Unwrap Obsidian embed/wikilink syntax: ![[path|alias]] or [[path|alias]]
    const wikiM = s.match(/^!?\[\[([^\]|]+)(?:\|[^\]]*)?\]\]$/);
    if (wikiM) s = wikiM[1].trim();
    return s;
  },

  parseCoverPosition(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 50;
    return Math.max(0, Math.min(100, Math.round(n)));
  },

  getCoverGradientCss(rawCover) {
    const clean = CORE.cleanCoverValue(rawCover);
    if (!clean) return "";
    if (/^(?:linear|radial|conic)-gradient\(/i.test(clean)) return clean;
    const m = clean.match(/^gradient:([a-z0-9-]+)$/i);
    if (!m) return "";
    const id = m[1].toLowerCase();
    const hit = (CORE.COVER_GRADIENTS || []).find((g) => g.id === id);
    return hit ? hit.css : "";
  },

  COVER_FRAMING_DEFAULTS: {
    gap: 268,
    fade: 58,
    ambient: 28,
    dim: 18,
  },

  COVER_FRAMING_PRESETS: [
    { id: "cinematic", label: "Cinematic", gap: 268, fade: 58, ambient: 28, dim: 18 },
    { id: "separated", label: "Separated", gap: 326, fade: 35, ambient: 0, dim: 8 },
    { id: "fullbleed", label: "Full Bleed", gap: 224, fade: 72, ambient: 42, dim: 28 },
    { id: "subtle", label: "Subtle", gap: 284, fade: 82, ambient: 14, dim: 46 },
  ],

  parseCoverFraming(fm = {}) {
    const d = CORE.COVER_FRAMING_DEFAULTS;
    const safe = fm && typeof fm === "object" ? fm : {};
    const clamp = (val, min, max, fallback) => {
      if (val === undefined || val === null || val === "") return fallback;
      const n = Number(val);
      return Number.isFinite(n) ? Math.max(min, Math.min(max, Math.round(n))) : fallback;
    };
    return {
      gap: clamp(safe.cover_gap, 180, 340, d.gap),
      fade: clamp(safe.cover_fade, 0, 100, d.fade),
      ambient: clamp(safe.cover_ambient, 0, 100, d.ambient),
      dim: clamp(safe.cover_dim, 0, 80, d.dim),
    };
  },

  buildCoverMaskCss(fadePct = 58) {
    const f = Math.max(0, Math.min(100, Number(fadePct) || 0));
    if (f <= 2) return "none";
    // Higher fade = earlier solid cutoff + higher transparent stop so bottom details vanish before title
    const solidStop = Math.max(4, Math.round(62 - f * 0.56));
    const midStop = Math.max(solidStop + 14, Math.round(88 - f * 0.48));
    const endStop = Math.max(midStop + 8, Math.round(104 - f * 0.24));
    return `linear-gradient(to bottom, black ${solidStop}%, rgba(0, 0, 0, 0.62) ${midStop}%, transparent ${Math.min(100, endStop)}%)`;
  },

  extractCanvasLinkedPaths(canvasJsonText = "") {
    try {
      const parsed = JSON.parse(String(canvasJsonText || "{}"));
      const nodes = Array.isArray(parsed?.nodes) ? parsed.nodes : [];
      const linkedFiles = [];
      for (const n of nodes) {
        if (n && n.type === "file" && typeof n.file === "string" && n.file.trim()) {
          linkedFiles.push(n.file.trim());
        }
      }
      return { nodeCount: nodes.length, linkedFiles };
    } catch (_) {
      return { nodeCount: 0, linkedFiles: [] };
    }
  },

  upsertCanvasFileNode(canvasJsonText = "", filePath = "", opts = {}) {
    const target = String(filePath || "").trim();
    if (!target) return { changed: false, jsonText: canvasJsonText };
    let parsed;
    try {
      parsed = canvasJsonText && String(canvasJsonText).trim() ? JSON.parse(canvasJsonText) : {};
    } catch (_) {
      return { changed: false, jsonText: canvasJsonText };
    }
    if (!parsed || typeof parsed !== "object") parsed = {};
    if (!Array.isArray(parsed.nodes)) parsed.nodes = [];
    if (!Array.isArray(parsed.edges)) parsed.edges = [];

    const exists = parsed.nodes.some((n) => n && n.type === "file" && String(n.file || "").trim() === target);
    if (exists) return { changed: false, jsonText: canvasJsonText };

    let minX = 0;
    let minY = 0;
    if (parsed.nodes.length > 0) {
      minX = parsed.nodes.reduce((m, n) => Math.min(m, Number(n?.x) || 0), Infinity);
      minY = parsed.nodes.reduce((m, n) => Math.min(m, Number(n?.y) || 0), Infinity);
      if (!Number.isFinite(minX)) minX = 0;
      if (!Number.isFinite(minY)) minY = 0;
      minX = minX - 480;
    }

    const id = `at-note-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
    parsed.nodes.unshift({
      id,
      type: "file",
      file: target,
      x: Math.round(minX),
      y: Math.round(minY),
      width: opts.width || 420,
      height: opts.height || 520,
      color: opts.color || "2",
    });

    return { changed: true, jsonText: `${JSON.stringify(parsed, null, 2)}\n` };
  },

  removeCanvasFileNode(canvasJsonText = "", filePath = "") {
    const target = String(filePath || "").trim();
    if (!target) return { changed: false, jsonText: canvasJsonText };
    let parsed;
    try {
      parsed = JSON.parse(String(canvasJsonText || "{}"));
    } catch (_) {
      return { changed: false, jsonText: canvasJsonText };
    }
    if (!parsed || !Array.isArray(parsed.nodes)) return { changed: false, jsonText: canvasJsonText };
    const removedIds = new Set();
    const nextNodes = parsed.nodes.filter((n) => {
      if (n && n.type === "file" && String(n.file || "").trim() === target) {
        if (n.id) removedIds.add(n.id);
        return false;
      }
      return true;
    });
    if (removedIds.size === 0 && nextNodes.length === parsed.nodes.length) {
      return { changed: false, jsonText: canvasJsonText };
    }
    parsed.nodes = nextNodes;
    if (Array.isArray(parsed.edges) && removedIds.size > 0) {
      parsed.edges = parsed.edges.filter((e) => !removedIds.has(e?.fromNode) && !removedIds.has(e?.toNode));
    }
    return { changed: true, jsonText: `${JSON.stringify(parsed, null, 2)}\n` };
  },

  renameCanvasFileNode(canvasJsonText = "", oldPath = "", newPath = "") {
    const oldP = String(oldPath || "").trim();
    const newP = String(newPath || "").trim();
    if (!oldP || !newP || oldP === newP) return { changed: false, jsonText: canvasJsonText };
    let parsed;
    try {
      parsed = JSON.parse(String(canvasJsonText || "{}"));
    } catch (_) {
      return { changed: false, jsonText: canvasJsonText };
    }
    if (!parsed || !Array.isArray(parsed.nodes)) return { changed: false, jsonText: canvasJsonText };
    let changed = false;
    for (const n of parsed.nodes) {
      if (n && n.type === "file" && String(n.file || "").trim() === oldP) {
        n.file = newP;
        changed = true;
      }
    }
    return { changed, jsonText: changed ? `${JSON.stringify(parsed, null, 2)}\n` : canvasJsonText };
  },
};

/* ==========================================================================
   MODULAR SPACES — pure registry + helpers (single source of truth for which
   Studio spaces exist, which are on, where to land, and what each surface may
   reference). Every space can stand alone; at least one always stays on.
   ========================================================================== */
(function extendCoreWithModularSpaces() {
  const ATELIER_SPACES = [
    {
      id: "overview",
      flag: "showHomeTab",
      defaultOn: true,
      label: "Home",
      labels: {},
      desc: "Your daily canvas",
      chord: "h",
      icon: "home",
      category: "core",
      pairsWith: ["calendar", "memos"],
      captureKind: "task",
    },
    {
      id: "calendar",
      flag: "showAgendaTab",
      defaultOn: true,
      label: "Agenda",
      labels: {},
      desc: "Tasks and calendar",
      chord: "a",
      icon: "calendar",
      category: "core",
      pairsWith: ["overview", "memos"],
      captureKind: "task",
    },
    {
      id: "studio",
      flag: "showContentTab",
      defaultOn: true,
      label: "Content",
      labels: { creator: "Content", builder: "Studio", writer: "Writing", minimal: "Content" },
      desc: "Scripts and storyboards",
      chord: "c",
      icon: "script",
      category: "create",
      pairsWith: ["gallery", "bookmarks"],
      captureKind: "idea",
    },
    {
      id: "library",
      flag: "showLibraryTab",
      defaultOn: true,
      label: "Books",
      labels: {},
      desc: "Your reading room",
      chord: "b",
      icon: "book",
      category: "collect",
      pairsWith: ["memos", "overview"],
      captureKind: "book",
    },
    {
      id: "gallery",
      flag: "showGalleryTab",
      defaultOn: false,
      label: "Gallery",
      labels: {},
      desc: "Visual moodboard",
      chord: "g",
      icon: "image",
      category: "collect",
      pairsWith: ["studio", "bookmarks"],
      captureKind: "media",
    },
    {
      id: "bookmarks",
      flag: "showBookmarksTab",
      defaultOn: false,
      label: "Bookmarks",
      labels: {},
      desc: "Saved links",
      chord: "m",
      icon: "bookmark",
      category: "collect",
      pairsWith: ["studio", "library"],
      captureKind: "bookmark",
    },
    {
      id: "memos",
      flag: "showMemosTab",
      defaultOn: true,
      label: "Jots",
      labels: {},
      desc: "Quick thoughts",
      chord: "j",
      icon: "memo",
      category: "capture",
      pairsWith: ["calendar", "overview"],
      captureKind: "jot",
    },
    {
      id: "ecosystem",
      flag: "showServerTab",
      defaultOn: false,
      label: "Homelab",
      labels: {},
      desc: "Sync and services",
      chord: "l",
      icon: "server",
      category: "system",
      pairsWith: [],
      captureKind: "",
    },
    {
      id: "email",
      flag: "showEmailTab",
      defaultOn: false,
      label: "Inbox",
      labels: {},
      desc: "Email triage",
      chord: "e",
      icon: "mail",
      category: "capture",
      pairsWith: ["calendar", "ecosystem"],
      captureKind: "",
    },
  ];

  const SPACE_BY_ID = new Map(ATELIER_SPACES.map((sp) => [sp.id, sp]));

  // Bento widget type -> owning space ("" = space-agnostic, always allowed)
  const WIDGET_SPACE_OWNERS = {
    tasks: "calendar",
    schedule: "calendar",
    projects: "calendar",
    "content-pipeline": "studio",
    "books-reading": "library",
    bookmarks: "bookmarks",
    "gallery-pinboard": "gallery",
    "homelab-vitals": "ecosystem",
    "email-triage": "email",
  };

  const PROFILE_SCOPE_ORDER = ["overview", "notes", "tasks", "habits", "reading", "creative", "bookmarks"];

  const safeSettings = (s) => (s && typeof s === "object" ? s : {});

  function getSpaceDef(id) {
    return SPACE_BY_ID.get(String(id || "")) || null;
  }

  function isFlagOn(settings, def) {
    if (!def) return false;
    const v = safeSettings(settings)[def.flag];
    return def.defaultOn ? v !== false : v === true;
  }

  function getSpaceLabel(settings, id) {
    const def = getSpaceDef(id);
    if (!def) return "";
    const arch = String(safeSettings(settings).workspaceArchetype || "creator").toLowerCase();
    return (def.labels && def.labels[arch]) || def.label;
  }

  function customCanvasEntries(settings) {
    const list = Array.isArray(safeSettings(settings).customCanvasTabs) ? settings.customCanvasTabs : [];
    const out = [];
    const seen = new Set();
    for (const ct of list) {
      if (!ct || typeof ct.id !== "string" || !ct.id.startsWith("canvas-") || !ct.name || seen.has(ct.id)) continue;
      seen.add(ct.id);
      out.push([ct.id, String(ct.name)]);
    }
    return out;
  }

  function orderTabs(tabs, savedOrder) {
    if (typeof CORE.orderStudioTabs === "function") return CORE.orderStudioTabs(tabs, savedOrder);
    if (!Array.isArray(savedOrder) || savedOrder.length === 0) return tabs.slice();
    const byId = new Map(tabs.map((t) => [t[0], t]));
    const out = [];
    const seen = new Set();
    for (const raw of savedOrder) {
      const id = String(raw || "").trim();
      if (!id || seen.has(id) || !byId.has(id)) continue;
      seen.add(id);
      out.push(byId.get(id));
    }
    for (const t of tabs) if (!seen.has(t[0])) out.push(t);
    return out;
  }

  /** Built-in + custom tabs that are switched on, before the non-zero fallback. */
  function rawEnabledTabs(settings) {
    const s = safeSettings(settings);
    const tabs = [];
    for (const def of ATELIER_SPACES) {
      if (!isFlagOn(s, def)) continue;
      tabs.push([def.id, getSpaceLabel(s, def.id)]);
    }
    for (const ct of customCanvasEntries(s)) tabs.push(ct);
    return tabs;
  }

  /** [[id, label], ...] in chrome order. Never empty: falls back to Home. */
  function getEnabledStudioTabs(settings) {
    const s = safeSettings(settings);
    const tabs = rawEnabledTabs(s);
    if (tabs.length === 0) return [["overview", getSpaceLabel(s, "overview") || "Home"]];
    return orderTabs(tabs, s.tabOrder);
  }

  function isSpaceEnabled(settings, tabId) {
    const s = safeSettings(settings);
    const id = String(tabId || "").trim();
    if (!id) return false;
    if (id === "profile") return s.showProfileButton !== false;
    if (id.startsWith("canvas-")) return customCanvasEntries(s).some(([cid]) => cid === id);
    const def = getSpaceDef(id);
    if (!def) return false;
    if (isFlagOn(s, def)) return true;
    // Non-zero invariant: Home stands in when every space is off
    return id === "overview" && rawEnabledTabs(s).length === 0;
  }

  function resolveLandingTab(settings, requestedTab) {
    const s = safeSettings(settings);
    const req = String(requestedTab || "").trim();
    if (req && isSpaceEnabled(s, req)) return req;
    const def = String(s.defaultTab || "").trim();
    if (def && def !== "profile" && isSpaceEnabled(s, def)) return def;
    const tabs = getEnabledStudioTabs(s);
    return tabs[0] ? tabs[0][0] : "overview";
  }

  function getWidgetOwnerSpace(type) {
    return WIDGET_SPACE_OWNERS[String(type || "").trim().toLowerCase()] || "";
  }

  function isWidgetAllowed(widget, settings) {
    if (!widget || typeof widget !== "object") return false;
    const type = String(widget.type || "").trim().toLowerCase();
    const s = safeSettings(settings);
    if (type === "habits" && s.showHabits === false) return false;
    if (type === "email-triage") return Boolean(s.enableEmail || s.showEmailTab);
    const owner = getWidgetOwnerSpace(type);
    return !owner || isSpaceEnabled(settings, owner);
  }

  function filterWidgetsForSpaces(widgets, settings) {
    if (!Array.isArray(widgets)) return [];
    return widgets.filter((w) => isWidgetAllowed(w, settings));
  }

  function getEnabledProfileScopes(settings, opts = {}) {
    const s = safeSettings(settings);
    const on = (id) => isSpaceEnabled(s, id);
    const scopes = new Set(["overview"]);
    const hasTasks = on("calendar");
    const hasHabits = s.showHabits !== false && (Boolean(s.showHabits === true && (on("calendar") || on("overview"))) || Boolean(opts && opts.hasHabits));
    const hasReading = on("library");
    const hasCreative = on("studio") || on("memos") || on("gallery");
    const hasBookmarks = on("bookmarks");

    if (hasTasks) scopes.add("tasks");
    if (hasHabits) scopes.add("habits");
    if (hasReading) scopes.add("reading");
    if (hasCreative) scopes.add("creative");
    if (hasBookmarks) scopes.add("bookmarks");

    // Universal Vault Pulse ("Notes"): always surfaced for Notes-only / minimal / 1-space setups
    const specializedCount =
      (hasTasks ? 1 : 0) + (hasHabits ? 1 : 0) + (hasReading ? 1 : 0) + (hasCreative ? 1 : 0) + (hasBookmarks ? 1 : 0);
    if (specializedCount < 2 || Boolean(opts && opts.includeNotes)) {
      scopes.add("notes");
    }
    return PROFILE_SCOPE_ORDER.filter((id) => scopes.has(id));
  }

  /** Which enabled spaces can take a "+ Capture" (task / idea) quick capture. */
  function hasQuickCaptureSpace(settings) {
    const tabs = getEnabledStudioTabs(settings);
    return tabs.some(([id]) => {
      if (String(id).startsWith("canvas-")) return true;
      const def = getSpaceDef(id);
      return Boolean(def && (def.captureKind === "task" || def.captureKind === "idea"));
    });
  }

  function decodeBasicEntities(str) {
    return String(str || "")
      .replace(/&nbsp;/gi, " ")
      .replace(/&amp;/gi, "&")
      .replace(/&lt;/gi, "<")
      .replace(/&gt;/gi, ">")
      .replace(/&quot;/gi, '"')
      .replace(/&#39;|&apos;/gi, "'");
  }

  /** A calm 1–2 line prose snippet: no YAML, code, headings, embeds, link syntax or HTML. */
  function extractCleanSnippet(markdownText, maxLen = 140) {
    const limit = Math.max(16, Math.round(Number(maxLen) || 140));
    let text = String(markdownText || "").replace(/\r\n?/g, "\n");
    if (!text.trim()) return "";
    text = text.replace(/^\uFEFF/, "");
    // YAML frontmatter
    text = text.replace(/^---\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/, "");
    // Fenced code / math blocks, Obsidian comments, HTML comments
    text = text
      .replace(/^[ \t]*(```|~~~)[^\n]*\n[\s\S]*?(?:\n[ \t]*\1[^\n]*|$)/gm, "\n")
      .replace(/^\s*\$\$[\s\S]*?\$\$/gm, "\n")
      .replace(/%%[\s\S]*?%%/g, " ")
      .replace(/<!--[\s\S]*?-->/g, " ");
    const kept = [];
    for (const rawLine of text.split("\n")) {
      let ln = rawLine.trim();
      if (!ln) {
        kept.push("");
        continue;
      }
      if (/^#{1,6}(\s|$)/.test(ln)) continue; // headings
      if (/^(?:[-*_]\s*){3,}$/.test(ln)) continue; // horizontal rules
      if (/^\|.*\|$/.test(ln) || /^\|?\s*:?-{3,}/.test(ln)) continue; // tables
      if (/^>\s*\[!/.test(ln)) continue; // callout headers
      if (/^[A-Za-z0-9_ -]{1,40}::/.test(ln)) continue; // dataview inline fields
      if (/^(?:!\[\[[^\]]*\]\]\s*)+$/.test(ln)) continue; // embed-only lines
      ln = ln
        .replace(/^>+\s?/, "")
        .replace(/^[-*+]\s+\[.\]\s+/, "")
        .replace(/^[-*+]\s+/, "")
        .replace(/^\d+[.)]\s+/, "");
      kept.push(ln);
    }
    let body = kept.join("\n");
    body = body
      .replace(/!\[\[[^\]]*\]\]/g, " ")
      .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
      .replace(/\[\[([^\]|#^]*)(?:[#^][^\]|]*)?\|([^\]]+)\]\]/g, "$2")
      .replace(/\[\[([^\]|]+)\]\]/g, (_, target) => {
        const clean = String(target).split(/[#^]/)[0].split("/").pop();
        return clean || String(target).replace(/^[#^]+/, "");
      })
      .replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, "$1")
      .replace(/\[[A-Za-z0-9_ -]{1,40}::[^\]]*\]/g, " ")
      .replace(/<\/?[a-zA-Z][^>]*>/g, " ")
      .replace(/\s\^[A-Za-z0-9-]+(?=\s|$)/g, " ")
      .replace(/`{1,3}([^`]*)`{1,3}/g, "$1")
      .replace(/(\*\*|__)(.+?)\1/g, "$2")
      .replace(/(^|[\s(])[*_]([^*_\n]+)[*_](?=[\s).,!?:;]|$)/g, "$1$2")
      .replace(/~~(.+?)~~/g, "$1")
      .replace(/==(.+?)==/g, "$1")
      .replace(/(^|\s)#[A-Za-z][\w/-]*/g, "$1")
      .replace(/https?:\/\/\S+/g, " ");
    body = decodeBasicEntities(body);
    const paragraphs = body
      .split(/\n{2,}/)
      .map((p) => p.replace(/\s+/g, " ").trim())
      .filter((p) => p && /[A-Za-z0-9\u00C0-\uFFFF]/.test(p));
    let out = paragraphs.join(" ").replace(/\s+([.,!?;:])/g, "$1").trim();
    if (out.length <= limit) return out;
    const cut = out.slice(0, limit - 1);
    const lastSpace = cut.lastIndexOf(" ");
    out = (lastSpace > limit * 0.55 ? cut.slice(0, lastSpace) : cut).replace(/[\s,.;:–—-]+$/, "");
    return `${out}…`;
  }

  /** YouTube watch / short / embed / youtu.be URL -> high-quality thumbnail URL, else null. */
  function extractYoutubeThumb(url) {
    const raw = String(url || "").trim();
    if (!raw) return null;
    let parsed;
    try {
      parsed = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`);
    } catch (_) {
      return null;
    }
    const host = parsed.hostname.toLowerCase().replace(/^www\.|^m\.|^music\./, "");
    const isId = (v) => /^[A-Za-z0-9_-]{11}$/.test(String(v || ""));
    let id = "";
    if (host === "youtu.be") {
      id = parsed.pathname.split("/").filter(Boolean)[0] || "";
    } else if (host === "youtube.com" || host === "youtube-nocookie.com") {
      const parts = parsed.pathname.split("/").filter(Boolean);
      if (parts[0] === "watch") id = parsed.searchParams.get("v") || "";
      else if (["shorts", "embed", "live", "v", "e"].includes(parts[0])) id = parts[1] || "";
      else if (parsed.searchParams.get("v")) id = parsed.searchParams.get("v");
    }
    return isId(id) ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
  }

  /**
   * Cheap passive counts from a vault path list (no file reads), so Settings and nudges
   * can say "12 notes" on a space that is still off.
   */
  function countSpaceVaultSignals(filePaths, settings) {
    const s = safeSettings(settings);
    const trimDir = (v, fb) => String(v || fb).trim().replace(/^\/+|\/+$/g, "") || fb;
    const bmDir = `${trimDir(s.nativeBookmarksPath, "3-resources/Bookmarks")}/`;
    const booksDir = `${trimDir(s.nativeBooksPath, "3-resources/Books")}/`;
    const memosDir = `${trimDir(s.nativeMemosPath, "0-planning/Memos")}/`;
    const tasksDir = `${trimDir(s.nativeTasksPath, "0-planning/Tasks")}/`;
    const counts = { bookmarks: 0, books: 0, memos: 0, gallery: 0, scripts: 0, tasks: 0, homelab: 0, notes: 0 };
    for (const raw of Array.isArray(filePaths) ? filePaths : []) {
      const p = String(raw || "");
      if (!p || p.startsWith(".obsidian/") || p.startsWith("4-archives/") || p.includes(".sync-conflict-")) continue;
      const low = p.toLowerCase();
      const ext = low.includes(".") ? low.slice(low.lastIndexOf(".") + 1) : "";
      if (ext === "md") counts.notes++;
      if (p.startsWith(bmDir) || p === "Bookmarks.md" || p === "3-resources/Bookmarks.md") counts.bookmarks++;
      if (p.startsWith(booksDir) && (ext === "epub" || ext === "pdf" || ext === "md")) counts.books++;
      else if (ext === "epub") counts.books++;
      if (p.startsWith(memosDir) && ext === "md") counts.memos++;
      if (p.startsWith(tasksDir) && ext === "md") counts.tasks++;
      if (p.startsWith("1-projects/content/scripts/") && ext === "md") counts.scripts++;
      if (/^(png|jpe?g|webp|gif|avif|svg|mp4|webm|mov|m4v)$/.test(ext) && !low.includes("/covers/") && !low.includes("cover")) {
        counts.gallery++;
      }
      if (p.startsWith("3-resources/Integrations/Synced/") && /homelab|vitals|pihole/i.test(p)) counts.homelab++;
    }
    return counts;
  }

  // =========================================================================
  // PALETTE & LOOK STUDIO — Perceptual WCAG-Safe Dynamic Accent Engine
  // =========================================================================

  const PALETTE_PRESETS = Object.freeze([
    Object.freeze({ id: "copper", name: "Copper", hex: "#d9844e", lightHex: "#a85622" }),
    Object.freeze({ id: "gold", name: "Gold", hex: "#c9a25e", lightHex: "#87651c" }),
    Object.freeze({ id: "sage", name: "Sage", hex: "#6fa68a", lightHex: "#2e6b4f" }),
    Object.freeze({ id: "mono", name: "Mono", hex: "#a1a1aa", lightHex: "#52525b" }),
    Object.freeze({ id: "crimson", name: "Crimson", hex: "#d15b6b", lightHex: "#b03247" }),
    Object.freeze({ id: "cobalt", name: "Cobalt", hex: "#6b96d6", lightHex: "#2d5ea8" }),
    Object.freeze({ id: "plum", name: "Plum", hex: "#b382c8", lightHex: "#7b4396" }),
  ]);

  const DARK_SURFACE_REF = { r: 25, g: 25, b: 32 }; // #191920 (--at-surface-2)
  const LIGHT_BG_REF = { r: 246, g: 243, b: 238 }; // #f6f3ee (--at-bg light)
  const LIGHT_SURFACE_2_REF = { r: 239, g: 234, b: 226 }; // #efeae2 (--at-surface-2 light)
  const ON_ACCENT_DARK = { r: 18, g: 16, b: 14 }; // #12100e
  const ON_ACCENT_LIGHT = { r: 255, g: 255, b: 255 }; // #ffffff

  function normalizeHexColor(input) {
    const raw = String(input || "").trim().replace(/^#/, "");
    if (/^[0-9a-fA-F]{3}$/.test(raw)) {
      const expanded = raw
        .split("")
        .map((c) => c + c)
        .join("")
        .toLowerCase();
      return `#${expanded}`;
    }
    if (/^[0-9a-fA-F]{6}$/.test(raw)) {
      return `#${raw.toLowerCase()}`;
    }
    return "";
  }

  function hexToRgb(hex) {
    const clean = normalizeHexColor(hex) || "#d9844e";
    return {
      r: parseInt(clean.slice(1, 3), 16),
      g: parseInt(clean.slice(3, 5), 16),
      b: parseInt(clean.slice(5, 7), 16),
    };
  }

  function rgbToHex(r, g, b) {
    const ch = (v) =>
      Math.max(0, Math.min(255, Math.round(Number(v) || 0)))
        .toString(16)
        .padStart(2, "0");
    return `#${ch(r)}${ch(g)}${ch(b)}`;
  }

  function rgbToHsl(r, g, b) {
    const rn = Math.max(0, Math.min(255, r)) / 255;
    const gn = Math.max(0, Math.min(255, g)) / 255;
    const bn = Math.max(0, Math.min(255, b)) / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
      else if (max === gn) h = (bn - rn) / d + 2;
      else h = (rn - gn) / d + 4;
      h *= 60;
    }
    return { h, s, l };
  }

  function hslToRgb(h, s, l) {
    const hn = (((Number(h) || 0) % 360) + 360) % 360;
    const sn = Math.max(0, Math.min(1, Number(s) || 0));
    const ln = Math.max(0, Math.min(1, Number(l) || 0));
    if (sn === 0) {
      const v = Math.round(ln * 255);
      return { r: v, g: v, b: v };
    }
    const q = ln < 0.5 ? ln * (1 + sn) : ln + sn - ln * sn;
    const p = 2 * ln - q;
    const hue2rgb = (t) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 1 / 2) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    const hk = hn / 360;
    return {
      r: Math.round(hue2rgb(hk + 1 / 3) * 255),
      g: Math.round(hue2rgb(hk) * 255),
      b: Math.round(hue2rgb(hk - 1 / 3) * 255),
    };
  }

  function relativeLuminance(rgb) {
    const lin = (v) => {
      const c = Math.max(0, Math.min(255, Number(v) || 0)) / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * lin(rgb.r) + 0.7152 * lin(rgb.g) + 0.0722 * lin(rgb.b);
  }

  function contrastRatioRgb(a, b) {
    const la = relativeLuminance(a);
    const lb = relativeLuminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  function wcagContrastRatio(hexA, hexB) {
    return contrastRatioRgb(hexToRgb(hexA), hexToRgb(hexB));
  }

  function liftLightnessForContrast(h, s, startL, bgRgb, minRatio, maxL = 0.94) {
    let lo = Math.max(0, Math.min(maxL, startL));
    if (contrastRatioRgb(hslToRgb(h, s, lo), bgRgb) >= minRatio) return lo;
    let hi = maxL;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (contrastRatioRgb(hslToRgb(h, s, mid), bgRgb) >= minRatio) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  function lowerLightnessForContrast(h, s, startL, bgRgb, minRatio, minL = 0.06) {
    let hi = Math.max(minL, Math.min(1, startL));
    if (contrastRatioRgb(hslToRgb(h, s, hi), bgRgb) >= minRatio) return hi;
    let lo = minL;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (contrastRatioRgb(hslToRgb(h, s, mid), bgRgb) >= minRatio) lo = mid;
      else hi = mid;
    }
    return lo;
  }

  function resolveActiveAccentHex(settings) {
    const s = safeSettings(settings);
    const custom = normalizeHexColor(s.customAccentHex);
    if (custom) return custom;
    const rawId = String(s.accentPreset || "copper").trim().toLowerCase();
    const id = rawId === "obsidian" ? "mono" : rawId;
    const preset = PALETTE_PRESETS.find((p) => p.id === id);
    return preset ? preset.hex : "#d9844e";
  }

  function derivePaletteTokens(inputHex, isLight = false) {
    const light = Boolean(isLight);
    const hex = normalizeHexColor(inputHex) || "#d9844e";
    const matchedPreset = PALETTE_PRESETS.find((p) => p.hex === hex);
    const seedHex = light && matchedPreset && matchedPreset.lightHex ? matchedPreset.lightHex : hex;
    const seedHsl = rgbToHsl(...Object.values(hexToRgb(seedHex)));

    const h = seedHsl.h;
    let s = seedHsl.s;
    let l = seedHsl.l;

    if (light) {
      // Moderate extreme neon saturation slightly when darkening bright yellows/cyans into rich light inks
      if (s > 0.86 && l > 0.45) s = 0.86;
      if (l < 0.14) l = 0.14;
      // Guarantee >= 4.55 contrast on Warm Parchment (#f6f3ee) -> automatically guarantees >= 5.0 on #fff and with #fff onAccent
      l = lowerLightnessForContrast(h, s, l, LIGHT_BG_REF, 4.55, 0.08);
    } else {
      // Softly tame blinding glare (#ffffff / #fff000 / #00ffff) while preserving hue & editorial poise
      if (l > 0.84) l = 0.84;
      const seedLum = relativeLuminance(hslToRgb(h, s, l));
      if (s > 0.86 && (l > 0.54 || seedLum > 0.62)) {
        s = 0.82;
        l = Math.min(l, seedLum > 0.72 ? 0.52 : 0.66);
      }
      // Guarantee >= 4.55 contrast on Dark Surface 2 (#191920) -> lifts #0f172a/#000 & guarantees >= 4.95 with #12100e onAccent
      l = liftLightnessForContrast(h, s, l, DARK_SURFACE_REF, 4.55, 0.86);
    }

    const accentRgb = hslToRgb(h, s, l);
    const accent = rgbToHex(accentRgb.r, accentRgb.g, accentRgb.b);

    const accent2L = light ? Math.max(0.11, l - 0.06) : Math.min(0.9, l + 0.08);
    const accent2S = Math.min(1, s * (light ? 1.05 : 1.04));
    const accent2Rgb = hslToRgb(h, accent2S, accent2L);
    const accent2 = rgbToHex(accent2Rgb.r, accent2Rgb.g, accent2Rgb.b);

    const crDark = contrastRatioRgb(accentRgb, ON_ACCENT_DARK);
    const crLight = contrastRatioRgb(accentRgb, ON_ACCENT_LIGHT);
    const onAccent = crDark >= crLight ? "#12100e" : "#ffffff";

    // Accent-tinted text rendered over surfaces & soft-tinted pills (strict WCAG AA >= 4.5 with headroom)
    let inkL;
    if (light) {
      inkL = lowerLightnessForContrast(h, Math.min(1, s * 1.03), Math.max(0.11, l - 0.04), LIGHT_SURFACE_2_REF, 5.0, 0.07);
    } else {
      inkL = liftLightnessForContrast(h, Math.min(0.9, s * 0.96), Math.min(0.88, Math.max(l + 0.09, 0.64)), DARK_SURFACE_REF, 5.2, 0.92);
    }
    const inkRgb = hslToRgb(h, light ? Math.min(1, s * 1.03) : Math.min(0.9, s * 0.96), inkL);
    const ink = rgbToHex(inkRgb.r, inkRgb.g, inkRgb.b);

    const rgb = `${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}`;
    const soft = `rgba(${rgb}, ${light ? 0.12 : 0.15})`;
    const border = `rgba(${rgb}, ${light ? 0.34 : 0.38})`;
    const glow = `rgba(${rgb}, ${light ? 0.26 : 0.42})`;

    return {
      hex,
      accent,
      accent2,
      rgb,
      soft,
      border,
      ink,
      onAccent,
      glow,
    };
  }

  Object.assign(CORE, {
    ATELIER_SPACES,
    getSpaceDef,
    getSpaceLabel,
    isSpaceEnabled,
    getEnabledStudioTabs,
    resolveLandingTab,
    getWidgetOwnerSpace,
    filterWidgetsForSpaces,
    getEnabledProfileScopes,
    hasQuickCaptureSpace,
    extractCleanSnippet,
    extractYoutubeThumb,
    countSpaceVaultSignals,
    PALETTE_PRESETS,
    normalizeHexColor,
    wcagContrastRatio,
    resolveActiveAccentHex,
    derivePaletteTokens,
  });
})();

/* ==========================================================================
   EPUB_CORE — Pure Zero-Dependency ZIP + OPF + TOC + Safe-HTML EPUB Engine
   Works identically on Obsidian Desktop (Node zlib) & Mobile (DecompressionStream)
   ========================================================================== */
