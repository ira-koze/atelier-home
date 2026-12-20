/* ==========================================================================
   NOTE CRAFT, MARKDOWN CLOAKING, CLEAN EXPORT & PLUGIN COEXISTENCE CORE
   (02r-note-craft-coexistence-core.js — auto-globbed after 02q via build.mjs)
   100% pure, deterministic, zero-DOM / zero-Node, mobile-safe engine:
   - classifyAtelierNotePath (PARA + custom paths + non-PARA frontmatter/marker detection)
   - findCloakableRanges (CM6 Live Preview + Reading View range detector)
   - exportCleanMarkdown (portable standard Markdown stripping raw plumbing)
   - buildExportHtmlDocument (self-contained XSS-safe editorial HTML & print PDF)
   - PARTNER_PLUGINS & detectPluginCoexistence (19 community plugins autodetect)
   ========================================================================== */

(function extendCoreWithNoteCraftCoexistence() {
  const INTERNAL_INLINE_KEYS = new Set([
    "img",
    "icon",
    "added",
    "desc",
    "color",
    "log",
    "cadence",
    "id",
    "list",
    "flow",
    "pinned",
    "archived",
    "order",
    "uid",
    "source",
    "synced",
  ]);

  const HUMAN_INLINE_KEYS = new Set([
    "due",
    "priority",
    "est",
    "time",
    "repeat",
    "completion",
    "cat",
    "shelf",
  ]);

  const INTERNAL_FRONTMATTER_KEY_RE =
    /^(?:atelier_|at_|caldav_|synced_at|sync_id|memo_id|bookmark_id|cover_cache|last_opened_ms|epub_cfi|canvas_layout|resurface_|email_fid|feed_id)/i;

  function safeObj(val) {
    return val && typeof val === "object" && !Array.isArray(val) ? val : {};
  }

  function normPath(raw) {
    return String(raw || "")
      .replace(/\\/g, "/")
      .replace(/^\/+|\/+$/g, "")
      .trim();
  }

  function pathStartsWithDir(filePathLower, dirPath) {
    const dir = normPath(dirPath).toLowerCase();
    if (!dir) return false;
    return filePathLower === dir || filePathLower.startsWith(`${dir}/`);
  }

  function getBasenameNoExt(filePath) {
    const clean = normPath(filePath);
    const base = clean.split("/").pop() || "";
    return base.replace(/\.md$/i, "");
  }

  // ==========================================================================
  // 1. ATELIER NOTE CLASSIFIER (PARA + Custom Paths + Existing Non-PARA Vaults)
  // ==========================================================================

  function classifyAtelierNotePath(filePath, settings = {}, meta = {}) {
    const s = safeObj(settings);
    const m = safeObj(meta);
    const clean = normPath(filePath);
    const lower = clean.toLowerCase();
    const base = clean.split("/").pop() || "";
    const baseLower = base.toLowerCase();
    const baseNoExt = getBasenameNoExt(clean);
    const vp = safeObj(s.vaultPaths);

    const memosDir = normPath(s.nativeMemosPath || "0-planning/Memos");
    const tasksDir = normPath(s.nativeTasksPath || "0-planning/Tasks");
    const habitsPath = normPath(s.nativeHabitsPath || "0-planning/Habits.md");
    const bookmarksDir = normPath(s.nativeBookmarksPath || "3-resources/Bookmarks");
    const booksDir = normPath(s.nativeBooksPath || "3-resources/Books");
    const emailInboxPath = normPath(s.emailInboxPath || "0-planning/Email-Triage.md");
    const dailyDir = normPath(vp.dailyDir || "0-planning/1-daily");
    const scriptsDir = normPath(vp.scriptsDir || "1-projects/content/scripts");

    const emailSpaceId = s.showEmailTab ? "email" : "ecosystem";

    if (clean && /\.md$/i.test(clean)) {
      // Habits note
      if (lower === habitsPath.toLowerCase() || baseLower === "habits.md") {
        return { kind: "habits", spaceId: "calendar", label: "Habits" };
      }

      // Calendar Events note
      if (baseLower === "calendar-events.md") {
        return { kind: "events", spaceId: "calendar", label: "Agenda" };
      }

      // Email Triage / Snapshot notes
      if (
        lower === emailInboxPath.toLowerCase() ||
        baseLower === "email-triage.md" ||
        baseLower === "email-snapshot.md"
      ) {
        return { kind: "email", spaceId: emailSpaceId, label: "Email Triage" };
      }

      // Bookmarks note / folder
      if (baseLower === "atelier-bookmarks.md" || pathStartsWithDir(lower, bookmarksDir)) {
        return { kind: "bookmarks", spaceId: "bookmarks", label: "Bookmarks" };
      }

      // Memos / Jots monthly logs
      if (pathStartsWithDir(lower, memosDir)) {
        return { kind: "memos", spaceId: "memos", label: "Jots" };
      }

      // Native Tasks lists
      if (pathStartsWithDir(lower, tasksDir)) {
        return { kind: "tasks", spaceId: "calendar", label: "Tasks", listName: baseNoExt || "Inbox" };
      }

      // Books folder
      if (pathStartsWithDir(lower, booksDir) && !lower.includes("/_templates/") && !lower.includes("/covers/")) {
        return { kind: "book", spaceId: "library", label: "Books" };
      }

      // Scripts / Content channels
      if (pathStartsWithDir(lower, scriptsDir)) {
        return { kind: "script", spaceId: "studio", label: "Content" };
      }
      if (Array.isArray(s.channels)) {
        for (const ch of s.channels) {
          if (ch && ch.basePath && pathStartsWithDir(lower, ch.basePath)) {
            return { kind: "script", spaceId: "studio", label: "Content" };
          }
        }
      }

      // Daily notes
      if (pathStartsWithDir(lower, dailyDir) || (lower.includes("/daily/") && /^\d{4}-\d{2}-\d{2}$/.test(baseNoExt))) {
        return { kind: "daily", spaceId: "overview", label: "Daily Note" };
      }
    }

    // Existing non-PARA vault fallback via frontmatter.type or content markers (#103)
    const fm = safeObj(m.frontmatter);
    const rawType = String(fm.type || fm.kind || m.type || "").trim().toLowerCase();
    if (rawType) {
      if (rawType === "book" || rawType === "reading" || rawType === "ebook") {
        return { kind: "book", spaceId: "library", label: "Books" };
      }
      if (rawType === "script" || rawType === "video" || rawType === "episode" || rawType === "draft" || rawType === "essay") {
        return { kind: "script", spaceId: "studio", label: "Content" };
      }
      if (rawType === "project") {
        return { kind: "project", spaceId: "calendar", label: "Projects" };
      }
      if (rawType === "daily" || rawType === "daily-note" || rawType === "journal") {
        return { kind: "daily", spaceId: "overview", label: "Daily Note" };
      }
      if (rawType === "memos" || rawType === "memo" || rawType === "jots" || rawType === "jot") {
        return { kind: "memos", spaceId: "memos", label: "Jots" };
      }
      if (rawType === "habits" || rawType === "habit") {
        return { kind: "habits", spaceId: "calendar", label: "Habits" };
      }
      if (rawType === "bookmarks" || rawType === "bookmark") {
        return { kind: "bookmarks", spaceId: "bookmarks", label: "Bookmarks" };
      }
      if (rawType === "email" || rawType === "email-inbox") {
        return { kind: "email", spaceId: emailSpaceId, label: "Email Triage" };
      }
      if (rawType === "tasks" || rawType === "task-list") {
        return { kind: "tasks", spaceId: "calendar", label: "Tasks", listName: baseNoExt || "Inbox" };
      }
    }

    const contentSample = String(m.content || m.sample || "");
    if (contentSample) {
      if (/<!--\s*memo:[^\n>]*-->/i.test(contentSample)) {
        return { kind: "memos", spaceId: "memos", label: "Jots" };
      }
      if (/%%caldav:[^%\n]+%%/i.test(contentSample)) {
        return { kind: "events", spaceId: "calendar", label: "Agenda" };
      }
      if (/%%mail:[^%\n]+%%/i.test(contentSample)) {
        return { kind: "email", spaceId: emailSpaceId, label: "Email Triage" };
      }
      if (/\[cadence::[^\]]+\]/i.test(contentSample) && /\[log::[^\]]*\]/i.test(contentSample)) {
        return { kind: "habits", spaceId: "calendar", label: "Habits" };
      }
    }

    return null;
  }

  // ==========================================================================
  // 2. LIVE PREVIEW & READING VIEW CLOAKABLE RANGE DETECTOR
  // ==========================================================================

  function findInlineCodeSpans(lineText) {
    const spans = [];
    const s = String(lineText || "");
    let i = 0;
    while (i < s.length) {
      if (s[i] !== "`") {
        i++;
        continue;
      }
      let ticks = 0;
      while (i + ticks < s.length && s[i + ticks] === "`") ticks++;
      const closeRe = "`".repeat(ticks);
      const endIdx = s.indexOf(closeRe, i + ticks);
      if (endIdx !== -1) {
        spans.push([i, endIdx + ticks]);
        i = endIdx + ticks;
      } else {
        i += ticks;
      }
    }
    return spans;
  }

  function overlapsCodeSpan(from, to, codeSpans) {
    for (const [cs, ce] of codeSpans) {
      if (from < ce && to > cs) return true;
    }
    return false;
  }

  function formatHumanDisplayPill(key, rawValue) {
    const k = String(key || "").trim().toLowerCase();
    const val = String(rawValue || "").trim();
    if (!val) return "";
    if (k === "due") return `Due ${val}`;
    if (k === "priority") return val.charAt(0).toUpperCase() + val.slice(1).toLowerCase();
    if (k === "repeat") return `↻ ${val}`;
    if (k === "completion") return `✓ ${val}`;
    return val;
  }

  function formatHumanExportText(key, rawValue) {
    const k = String(key || "").trim().toLowerCase();
    const val = String(rawValue || "").trim();
    if (!val) return "";
    if (k === "due") return `(Due: ${val})`;
    if (k === "priority") return `(Priority: ${val.charAt(0).toUpperCase() + val.slice(1).toLowerCase()})`;
    if (k === "repeat") return `(Repeats: ${val})`;
    if (k === "completion") return `(Done: ${val})`;
    return `(${val})`;
  }

  function findCloakableRanges(lineText) {
    const s = String(lineText || "");
    if (!s) return [];
    const codeSpans = findInlineCodeSpans(s);
    const rawRanges = [];

    const swallowLeadingSpace = (idx) => (idx > 0 && s[idx - 1] === " " && !overlapsCodeSpan(idx - 1, idx, codeSpans) ? idx - 1 : idx);

    // 1. HTML machine comments: <!-- memo:... --> and <!-- at-... -->
    const htmlCommentRe = /<!--\s*(?:memo:|at-)[\s\S]*?-->/gi;
    let m;
    while ((m = htmlCommentRe.exec(s)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (overlapsCodeSpan(start, end, codeSpans)) continue;
      rawRanges.push({
        from: swallowLeadingSpace(start),
        to: end,
        kind: "comment",
      });
    }

    // 2. Obsidian machine comments: %%caldav:...%%, %%mail:...%%, %%atelier:...%%
    const obsCommentRe = /%%(?:caldav|mail|atelier):[^%]*%%/gi;
    while ((m = obsCommentRe.exec(s)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (overlapsCodeSpan(start, end, codeSpans)) continue;
      rawRanges.push({
        from: swallowLeadingSpace(start),
        to: end,
        kind: "obsidian-comment",
      });
    }

    // 3. Inline Dataview/Atelier fields: [key:: value]
    const fieldRe = /\[([a-zA-Z][a-zA-Z0-9_-]*)::\s*([^\]]*)\]/g;
    while ((m = fieldRe.exec(s)) !== null) {
      const start = m.index;
      const end = start + m[0].length;
      if (overlapsCodeSpan(start, end, codeSpans)) continue;
      const key = m[1].trim().toLowerCase();
      const value = m[2].trim();
      if (INTERNAL_INLINE_KEYS.has(key)) {
        rawRanges.push({
          from: swallowLeadingSpace(start),
          to: end,
          kind: "internal-field",
          key,
          value,
        });
      } else if (HUMAN_INLINE_KEYS.has(key)) {
        rawRanges.push({
          from: start,
          to: end,
          kind: "human-field",
          key,
          value,
          displayPill: formatHumanDisplayPill(key, value),
        });
      }
    }

    // Sort and eliminate overlaps cleanly
    rawRanges.sort((a, b) => a.from - b.from || b.to - a.to);
    const out = [];
    let lastEnd = -1;
    for (const r of rawRanges) {
      if (r.from < lastEnd) continue;
      out.push(r);
      lastEnd = r.to;
    }
    return out;
  }

  // ==========================================================================
  // 3. PORTABLE CLEAN MARKDOWN EXPORTER
  // ==========================================================================

  function filterFrontmatterBlock(fmBlock, stripAll) {
    if (stripAll) return "";
    const lines = fmBlock.split("\n");
    // Expect lines[0] === "---" and last line === "---"
    if (lines.length < 3) return fmBlock;
    const inner = lines.slice(1, -1);
    const kept = [];
    let skippingBlock = false;

    for (const line of inner) {
      const topKeyM = line.match(/^([a-zA-Z0-9_-]+)\s*:/);
      if (topKeyM) {
        skippingBlock = INTERNAL_FRONTMATTER_KEY_RE.test(topKeyM[1]);
        if (!skippingBlock) kept.push(line);
      } else if (!skippingBlock) {
        kept.push(line);
      }
    }

    const hasMeaningful = kept.some((l) => l.trim().length > 0);
    if (!hasMeaningful) return "";
    return `---\n${kept.join("\n")}\n---\n`;
  }

  function exportCleanMarkdown(rawMarkdown, opts = {}) {
    const options = safeObj(opts);
    const stripFrontmatter = Boolean(options.stripFrontmatter);
    const convertHumanFields = options.convertHumanFields !== false;

    const normalized = String(rawMarkdown || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    if (!normalized) return "";

    let frontmatterOut = "";
    let body = normalized;

    const fmMatch = body.match(/^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/);
    if (fmMatch) {
      const fmRaw = fmMatch[0].replace(/\n$/, "");
      frontmatterOut = filterFrontmatterBlock(fmRaw, stripFrontmatter);
      body = body.slice(fmMatch[0].length);
    }

    const lines = body.split("\n");
    const outLines = [];
    let activeFenceChar = "";
    let activeFenceLen = 0;

    for (const line of lines) {
      const fenceM = line.match(/^[ \t]*(`{3,}|~{3,})/);
      if (fenceM) {
        const ch = fenceM[1][0];
        const len = fenceM[1].length;
        if (!activeFenceChar) {
          activeFenceChar = ch;
          activeFenceLen = len;
        } else if (ch === activeFenceChar && len >= activeFenceLen && /^[ \t]*[`~]+[ \t]*$/.test(line)) {
          activeFenceChar = "";
          activeFenceLen = 0;
        }
        outLines.push(line);
        continue;
      }

      // Inside fenced code blocks: byte-preserve untouched!
      if (activeFenceChar) {
        outLines.push(line);
        continue;
      }

      const ranges = findCloakableRanges(line);
      if (ranges.length === 0) {
        outLines.push(line);
        continue;
      }

      // Rebuild line cleanly from non-cloaked slices + converted human fields
      let rebuilt = "";
      let cursor = 0;
      for (const r of ranges) {
        rebuilt += line.slice(cursor, r.from);
        if (r.kind === "human-field") {
          rebuilt += convertHumanFields ? formatHumanExportText(r.key, r.value) : line.slice(r.from, r.to);
        }
        cursor = r.to;
      }
      rebuilt += line.slice(cursor);

      // If the entire line was a standalone machine comment (e.g. <!-- at-brief:start -->), omit it
      if (rebuilt.trim() === "" && line.trim() !== "") {
        continue;
      }

      // Clean double spaces created by stripping mid-line internal fields while preserving indentation
      const indentM = rebuilt.match(/^([ \t]*)/);
      const indent = indentM ? indentM[1] : "";
      const rest = rebuilt.slice(indent.length).replace(/[ \t]{2,}/g, " ").replace(/[ \t]+$/, "");
      outLines.push(indent + rest);
    }

    let cleanedBody = outLines.join("\n");
    // Strip leading blank lines when frontmatter was removed
    if (!frontmatterOut) {
      cleanedBody = cleanedBody.replace(/^\n+/, "");
    }
    // Collapse 3+ consecutive newlines outside code? Safe simple collapse on blank-only runs
    cleanedBody = cleanedBody.replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "");

    const combined = frontmatterOut
      ? cleanedBody
        ? `${frontmatterOut}\n${cleanedBody}\n`
        : `${frontmatterOut}`
      : cleanedBody
      ? `${cleanedBody}\n`
      : "";

    return combined;
  }

  // ==========================================================================
  // 4. SELF-CONTAINED XSS-SAFE EDITORIAL HTML / PRINT-PDF BUILDER
  // ==========================================================================

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeHref(rawHref) {
    const trimmed = String(rawHref || "").trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("#")) return trimmed;
    if (/^(?:https?:|mailto:)/i.test(trimmed)) return trimmed;
    return "";
  }

  function sanitizeAccentHex(rawHex, fallback) {
    const s = String(rawHex || "").trim();
    return /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(s) ? s : fallback;
  }

  function renderInlineMarkdownSafe(rawLine) {
    // 1. Protect inline code spans first
    const codeTokens = [];
    let work = String(rawLine || "").replace(/`([^`]+)`/g, (_, code) => {
      const idx = codeTokens.length;
      codeTokens.push(`<code>${escapeHtml(code)}</code>`);
      return `\u0000CODE${idx}\u0000`;
    });

    // 2. Escape ALL remaining raw HTML so zero scripts/tags can inject
    work = escapeHtml(work);

    // 3. Markdown links [label](url) with strict href allowlist
    work = work.replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, label, rawUrl) => {
      const safe = sanitizeHref(rawUrl.replace(/&amp;/g, "&"));
      if (!safe) return label;
      return `<a href="${escapeHtml(safe)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
    });

    // 4. Wikilinks [[Target|Alias]] or [[Target]]
    work = work.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, '<span class="at-exp-wikilink">$2</span>');
    work = work.replace(/\[\[([^\]]+)\]\]/g, '<span class="at-exp-wikilink">$1</span>');

    // 5. Bold, italic, strikethrough
    work = work.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    work = work.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    work = work.replace(/(^|[\s(])\*([^*\n]+)\*(?=[\s).,!?:;]|$)/g, "$1<em>$2</em>");
    work = work.replace(/~~([^~]+)~~/g, "<del>$1</del>");

    // 6. Restore protected inline code spans
    work = work.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)] || "");
    return work;
  }

  function markdownToSafeHtml(cleanMarkdown) {
    let text = String(cleanMarkdown || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    // Strip leading YAML frontmatter from rendered HTML body
    text = text.replace(/^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/, "");

    const lines = text.split("\n");
    const blocks = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];

      // Fenced code block
      const fenceM = line.match(/^[ \t]*(`{3,}|~{3,})(.*)$/);
      if (fenceM) {
        const fChar = fenceM[1][0];
        const fLen = fenceM[1].length;
        const lang = escapeHtml(fenceM[2].trim().split(/\s+/)[0] || "");
        const codeLines = [];
        i++;
        while (i < lines.length) {
          const endM = lines[i].match(/^[ \t]*(`{3,}|~{3,})[ \t]*$/);
          if (endM && endM[1][0] === fChar && endM[1].length >= fLen) {
            i++;
            break;
          }
          codeLines.push(lines[i]);
          i++;
        }
        blocks.push(`<pre><code${lang ? ` data-lang="${lang}"` : ""}>${escapeHtml(codeLines.join("\n"))}</code></pre>`);
        continue;
      }

      if (!line.trim()) {
        i++;
        continue;
      }

      // Horizontal rule
      if (/^[ \t]*(?:---+|\*\*\*+|___+)[ \t]*$/.test(line)) {
        blocks.push("<hr/>");
        i++;
        continue;
      }

      // Headings
      const hM = line.match(/^(#{1,6})\s+(.+)$/);
      if (hM) {
        const lvl = hM[1].length;
        blocks.push(`<h${lvl}>${renderInlineMarkdownSafe(hM[2].trim())}</h${lvl}>`);
        i++;
        continue;
      }

      // Blockquote
      if (/^\s*>\s?/.test(line)) {
        const qLines = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          qLines.push(lines[i].replace(/^\s*>\s?/, ""));
          i++;
        }
        blocks.push(`<blockquote>${qLines.map((ql) => `<p>${renderInlineMarkdownSafe(ql)}</p>`).join("")}</blockquote>`);
        continue;
      }

      // Unordered / Task list
      if (/^\s*[-*+]\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*[-*+]\s+/.test(lines[i])) {
          const rawItem = lines[i].replace(/^\s*[-*+]\s+/, "");
          const taskM = rawItem.match(/^\[([ xX])\]\s*(.*)$/);
          if (taskM) {
            const done = taskM[1].toLowerCase() === "x";
            items.push(
              `<li class="at-exp-task${done ? " is-done" : ""}"><span class="at-exp-box" aria-hidden="true">${done ? "✓" : ""}</span><span>${renderInlineMarkdownSafe(taskM[2])}</span></li>`
            );
          } else {
            items.push(`<li>${renderInlineMarkdownSafe(rawItem)}</li>`);
          }
          i++;
        }
        blocks.push(`<ul>${items.join("")}</ul>`);
        continue;
      }

      // Ordered list
      if (/^\s*\d+\.\s+/.test(line)) {
        const items = [];
        while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
          items.push(`<li>${renderInlineMarkdownSafe(lines[i].replace(/^\s*\d+\.\s+/, ""))}</li>`);
          i++;
        }
        blocks.push(`<ol>${items.join("")}</ol>`);
        continue;
      }

      // Paragraph
      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() &&
        !/^(#{1,6}\s|>\s?|[-*+]\s+|\d+\.\s+|```|~~~|---+|\*\*\*+|___+)/.test(lines[i].trim())
      ) {
        pLines.push(lines[i].trim());
        i++;
      }
      blocks.push(`<p>${renderInlineMarkdownSafe(pLines.join(" "))}</p>`);
    }

    return blocks.join("\n");
  }

  function buildExportHtmlDocument(cleanMarkdown, meta = {}) {
    const m = safeObj(meta);
    const theme = String(m.theme || "light").trim().toLowerCase() === "dark" ? "dark" : "light";
    const isDark = theme === "dark";
    const title = String(m.title || "Untitled Note").trim() || "Untitled Note";
    const date = String(m.date || "").trim();
    const author = String(m.author || "").trim();
    const accent = sanitizeAccentHex(m.accentHex, isDark ? "#d9844e" : "#b8622c");

    const bg = isDark ? "#0e0e12" : "#faf7f2";
    const surface = isDark ? "#17171e" : "#f2ece2";
    const ink = isDark ? "#f4f0e8" : "#1c1917";
    const muted = isDark ? "rgba(244, 240, 232, 0.62)" : "rgba(28, 25, 23, 0.62)";
    const border = isDark ? "rgba(244, 238, 228, 0.12)" : "rgba(34, 28, 22, 0.14)";

    const bodyHtml = markdownToSafeHtml(cleanMarkdown);
    const metaBits = [author, date].filter(Boolean).map(escapeHtml).join(" · ");

    return [
      "<!DOCTYPE html>",
      `<html lang="en" data-theme="${theme}">`,
      "<head>",
      '<meta charset="utf-8"/>',
      '<meta name="viewport" content="width=device-width, initial-scale=1"/>',
      `<title>${escapeHtml(title)}</title>`,
      "<style>",
      `:root { --bg: ${bg}; --surface: ${surface}; --ink: ${ink}; --muted: ${muted}; --border: ${border}; --accent: ${accent}; }`,
      "* { box-sizing: border-box; }",
      'body { margin: 0; padding: 48px 24px 64px; background: var(--bg); color: var(--ink); font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif; font-size: 15.5px; line-height: 1.7; -webkit-font-smoothing: antialiased; }',
      ".at-doc { max-width: 720px; margin: 0 auto; }",
      ".at-doc-head { padding-bottom: 20px; margin-bottom: 28px; border-bottom: 1px solid var(--border); }",
      '.at-doc-title { margin: 0 0 8px; font-family: "New York", "Iowan Old Style", Georgia, serif; font-size: 32px; font-weight: 500; letter-spacing: -0.02em; line-height: 1.15; }',
      ".at-doc-meta { font-size: 12px; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); font-variant-numeric: tabular-nums; }",
      '.at-doc-body h1, .at-doc-body h2, .at-doc-body h3 { font-family: "New York", "Iowan Old Style", Georgia, serif; font-weight: 500; letter-spacing: -0.015em; margin: 1.6em 0 0.55em; line-height: 1.25; }',
      ".at-doc-body h2 { font-size: 22px; } .at-doc-body h3 { font-size: 18px; }",
      ".at-doc-body p { margin: 0 0 1em; }",
      ".at-doc-body a { color: var(--accent); text-decoration: underline; text-underline-offset: 3px; }",
      ".at-doc-body .at-exp-wikilink { color: var(--accent); font-weight: 500; }",
      ".at-doc-body blockquote { margin: 1.2em 0; padding: 4px 0 4px 16px; border-left: 2.5px solid var(--accent); color: var(--muted); font-style: italic; }",
      ".at-doc-body pre { background: var(--surface); border: 1px solid var(--border); border-radius: 10px; padding: 14px 16px; overflow-x: auto; font-size: 13px; line-height: 1.55; }",
      '.at-doc-body code { font-family: ui-monospace, "SF Mono", Menlo, monospace; font-size: 0.9em; background: var(--surface); padding: 1px 5px; border-radius: 4px; }',
      ".at-doc-body pre code { background: transparent; padding: 0; }",
      ".at-doc-body ul, .at-doc-body ol { padding-left: 22px; margin: 0 0 1em; }",
      ".at-doc-body li.at-exp-task { list-style: none; margin-left: -22px; display: flex; align-items: baseline; gap: 8px; }",
      ".at-doc-body li.at-exp-task.is-done { color: var(--muted); text-decoration: line-through; }",
      ".at-doc-body .at-exp-box { display: inline-flex; align-items: center; justify-content: center; width: 14px; height: 14px; border-radius: 4px; border: 1.5px solid var(--accent); font-size: 10px; color: var(--accent); flex-shrink: 0; }",
      ".at-doc-body hr { border: 0; border-top: 1px solid var(--border); margin: 28px 0; }",
      "@page { margin: 18mm; }",
      "@media print { :root { --bg: #ffffff; --surface: #f5f3ef; --ink: #141312; --muted: #57534e; --border: #e5e0d8; } body { padding: 0; background: #ffffff; color: #141312; } .no-print { display: none !important; } h1, h2, h3 { break-after: avoid; } pre, blockquote { break-inside: avoid; } }",
      "</style>",
      "</head>",
      "<body>",
      '<article class="at-doc">',
      '<header class="at-doc-head">',
      `<h1 class="at-doc-title">${escapeHtml(title)}</h1>`,
      ...(metaBits ? [`<div class="at-doc-meta">${metaBits}</div>`] : []),
      "</header>",
      `<main class="at-doc-body">\n${bodyHtml}\n</main>`,
      "</article>",
      "</body>",
      "</html>",
    ].join("\n");
  }

  // ==========================================================================
  // 5. SMART PLUGIN COEXISTENCE REGISTRY & AUTODETECT (19 COMMUNITY PLUGINS)
  // ==========================================================================

  const PARTNER_PLUGINS = [
    {
      id: "aperture",
      name: "Aperture",
      category: "Visual",
      defaultStatus: "bridged",
      summary: "Shares Atelier theme tokens and Spotlight bridge.",
      bodyClass: "",
    },
    {
      id: "pixel-banner",
      name: "Pixel Banner",
      category: "Appearance",
      defaultStatus: "auto-yielded",
      summary: "Atelier yields note header spacing to Pixel Banner.",
      bodyClass: "at-yield-banners",
    },
    {
      id: "obsidian-banners",
      name: "Banners",
      category: "Appearance",
      defaultStatus: "auto-yielded",
      summary: "Atelier yields note header spacing to Banners.",
      bodyClass: "at-yield-banners",
    },
    {
      id: "iconic",
      name: "Iconic",
      category: "Appearance",
      defaultStatus: "compatible",
      summary: "Scoped cleanly; Atelier never overrides sidebar file icons.",
      bodyClass: "",
    },
    {
      id: "obsidian-icon-folder",
      name: "Iconize",
      category: "Appearance",
      defaultStatus: "compatible",
      summary: "Scoped cleanly; sidebar folder icons stay untouched.",
      bodyClass: "",
    },
    {
      id: "homepage",
      name: "Homepage",
      category: "Startup",
      defaultStatus: "auto-yielded",
      startupConflict: true,
      summary: "Both plugins can open a landing view at startup.",
      bodyClass: "",
    },
    {
      id: "home-tab",
      name: "Home Tab",
      category: "Startup",
      defaultStatus: "auto-yielded",
      startupConflict: true,
      summary: "Both plugins can open a landing view at startup.",
      bodyClass: "",
    },
    {
      id: "obsidian-tasks-plugin",
      name: "Tasks",
      category: "Planning",
      defaultStatus: "bridged",
      summary: "Interoperates directly with standard Markdown task lines.",
      bodyClass: "",
    },
    {
      id: "omnisearch",
      name: "Omnisearch",
      category: "Navigation",
      defaultStatus: "compatible",
      summary: "Coexists cleanly with Atelier Spotlight.",
      bodyClass: "",
    },
    {
      id: "dataview",
      name: "Dataview",
      category: "Data",
      defaultStatus: "compatible",
      summary: "Cloaked inline fields remain 100% Dataview-queryable.",
      bodyClass: "",
    },
    {
      id: "templater-obsidian",
      name: "Templater",
      category: "Templates",
      defaultStatus: "compatible",
      summary: "Compatible with Atelier native starter templates.",
      bodyClass: "",
    },
    {
      id: "obsidian-linter",
      name: "Linter",
      category: "Formatting",
      defaultStatus: "compatible",
      summary: "Preserves clean YAML frontmatter and Markdown spacing.",
      bodyClass: "",
    },
    {
      id: "obsidian-style-settings",
      name: "Style Settings",
      category: "Appearance",
      defaultStatus: "auto-yielded",
      summary: "Atelier scopes custom tokens strictly inside Studio views.",
      bodyClass: "at-yield-style-settings",
    },
    {
      id: "obsidian-day-planner",
      name: "Day Planner",
      category: "Planning",
      defaultStatus: "compatible",
      summary: "Shares standard HH:MM time-block syntax.",
      bodyClass: "",
    },
    {
      id: "obsidian-full-calendar",
      name: "Full Calendar",
      category: "Planning",
      defaultStatus: "compatible",
      summary: "Coexists cleanly alongside Atelier Agenda and ICS feeds.",
      bodyClass: "",
    },
    {
      id: "obsidian-kanban",
      name: "Kanban",
      category: "Planning",
      defaultStatus: "compatible",
      summary: "Markdown Kanban boards stay untouched.",
      bodyClass: "",
    },
    {
      id: "obsidian-projects",
      name: "Projects",
      category: "Planning",
      defaultStatus: "compatible",
      summary: "Coexists cleanly with Atelier Projects.",
      bodyClass: "",
    },
    {
      id: "editing-toolbar",
      name: "Editing Toolbar",
      category: "Editor",
      defaultStatus: "auto-yielded",
      summary: "Atelier offsets its quiet Note Action Bar cleanly below Editing Toolbar.",
      bodyClass: "at-yield-editing-toolbar",
    },
    {
      id: "obsidian-meta-bind-plugin",
      name: "Meta Bind",
      category: "Data",
      defaultStatus: "compatible",
      summary: "Compatible with Atelier note properties and cloaking.",
      bodyClass: "",
    },
  ];

  const STATUS_LABELS = {
    bridged: "Bridged",
    "auto-yielded": "Auto-yielded",
    compatible: "Compatible",
    attention: "Attention",
  };

  function normalizeEnabledPluginSet(input) {
    const set = new Set();
    if (!input) return set;
    if (input instanceof Set) {
      for (const id of input) if (id) set.add(String(id).trim().toLowerCase());
      return set;
    }
    if (Array.isArray(input)) {
      for (const id of input) if (id) set.add(String(id).trim().toLowerCase());
      return set;
    }
    if (typeof input === "object") {
      for (const [k, v] of Object.entries(input)) {
        if (v) set.add(String(k).trim().toLowerCase());
      }
    }
    return set;
  }

  function detectPluginCoexistence(enabledPluginIds, settings = {}, activeTheme = "") {
    const s = safeObj(settings);
    const enabledSet = normalizeEnabledPluginSet(enabledPluginIds);
    const smartOn = s.smartPluginCoexistence !== false;
    const autoOpenOn = s.autoOpenOnStartup !== false;

    const detected = [];
    const bodyClassSet = new Set();
    const recommendations = [];
    let attentionCount = 0;

    for (const def of PARTNER_PLUGINS) {
      if (!enabledSet.has(def.id)) continue;

      let status = def.defaultStatus;
      let summary = def.summary;
      let fixAction = null;

      if (def.startupConflict) {
        if (autoOpenOn) {
          status = "attention";
          summary = `${def.name} also opens at startup — yield Atelier auto-open to prevent competing tabs.`;
          fixAction = { id: "yield-startup", label: `Yield startup to ${def.name}` };
          attentionCount++;
          recommendations.push({
            pluginId: def.id,
            pluginName: def.name,
            severity: "warn",
            message: summary,
            action: fixAction,
          });
        } else {
          status = "auto-yielded";
          summary = `Atelier auto-open is off; ${def.name} owns startup cleanly.`;
        }
      }

      if (smartOn && def.bodyClass) {
        bodyClassSet.add(def.bodyClass);
      }

      detected.push({
        id: def.id,
        name: def.name,
        category: def.category,
        status,
        statusLabel: STATUS_LABELS[status] || "Compatible",
        summary,
        bodyClass: def.bodyClass || "",
        fixAction,
      });
    }

    // Sort attention items first, then bridged, auto-yielded, compatible
    const statusOrder = { attention: 0, bridged: 1, "auto-yielded": 2, compatible: 3 };
    detected.sort((a, b) => (statusOrder[a.status] ?? 9) - (statusOrder[b.status] ?? 9) || a.name.localeCompare(b.name));

    return {
      enabled: smartOn,
      activeTheme: String(activeTheme || "").trim(),
      detected,
      attentionCount,
      bodyClasses: Array.from(bodyClassSet),
      recommendations,
    };
  }

  function findInlineNoteTagRanges(lineText) {
    const s = String(lineText || "");
    if (!s || !s.includes("#")) return [];
    // Skip ATX headings (# Title) and standalone comments
    if (/^\s*#{1,6}(?:\s|$)/.test(s)) return [];
    const protectedSpans = findInlineCodeSpans(s);
    const protectRe = /(?:https?:\/\/\S+|\[\[[^\]]+\]\]|\[[^\]]*\]\([^)]*\)|<!--[\s\S]*?-->|%%[^%]*%%)/gi;
    let pm;
    while ((pm = protectRe.exec(s)) !== null) {
      protectedSpans.push([pm.index, pm.index + pm[0].length]);
    }
    const ranges = [];
    const tagRe = /(^|[\s([{"'])#([A-Za-z_\p{L}][A-Za-z0-9_\-/\p{L}\p{N}]*)/gu;
    let m;
    while ((m = tagRe.exec(s)) !== null) {
      const leadLen = m[1] ? m[1].length : 0;
      const hashIdx = m.index + leadLen;
      const endIdx = m.index + m[0].length;
      const tag = String(m[2] || "").replace(/\/+$/, "");
      if (!tag || /^[0-9]+$/.test(tag)) continue;
      // Ignore CSS hex colors (#fff, #d9844e, #aabbccdd)
      if (/^(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(tag) && /(?:color|bg|hex|fill|stroke|[:=])\s*$/i.test(s.slice(0, hashIdx))) continue;
      if (overlapsCodeSpan(hashIdx, endIdx, protectedSpans)) continue;
      const from = hashIdx > 0 && s[hashIdx - 1] === " " && !overlapsCodeSpan(hashIdx - 1, hashIdx, protectedSpans) ? hashIdx - 1 : hashIdx;
      ranges.push({ from, to: endIdx, kind: "note-tag", tag });
    }
    return ranges;
  }

  function extractAllNoteTags(rawMarkdown = "", fm = {}) {
    const out = [];
    const seen = new Set();
    const pushTag = (raw) => {
      const clean = String(raw || "").trim().replace(/^#+/, "").replace(/\/+$/, "");
      if (!clean || /^[0-9/]+$/.test(clean)) return;
      const key = clean.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      out.push(clean);
    };

    const meta = safeObj(fm);
    const fmRaw = meta.tags !== undefined ? meta.tags : meta.tag;
    if (Array.isArray(fmRaw)) {
      for (const t of fmRaw) pushTag(t);
    } else if (typeof fmRaw === "string" && fmRaw.trim()) {
      const unwrapped = fmRaw.trim().replace(/^\[|\]$/g, "");
      for (const part of unwrapped.split(/[,\s]+/)) pushTag(part.replace(/^["']|["']$/g, ""));
    }

    let body = String(rawMarkdown || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
    body = body.replace(/^---\n[\s\S]*?\n---[ \t]*(?:\n|$)/, "");
    const lines = body.split("\n");
    let fenceChar = "";
    let fenceLen = 0;
    for (const line of lines) {
      const fmLine = line.match(/^[ \t]*(`{3,}|~{3,})/);
      if (fmLine) {
        const ch = fmLine[1][0];
        const len = fmLine[1].length;
        if (!fenceChar) {
          fenceChar = ch;
          fenceLen = len;
        } else if (ch === fenceChar && len >= fenceLen && /^[ \t]*[`~]+[ \t]*$/.test(line)) {
          fenceChar = "";
          fenceLen = 0;
        }
        continue;
      }
      if (fenceChar) continue;
      for (const r of findInlineNoteTagRanges(line)) pushTag(r.tag);
    }
    return out;
  }

  Object.assign(CORE, {
    classifyAtelierNotePath,
    findCloakableRanges,
    findInlineNoteTagRanges,
    extractAllNoteTags,
    exportCleanMarkdown,
    buildExportHtmlDocument,
    PARTNER_PLUGINS,
    detectPluginCoexistence,
  });
})();
