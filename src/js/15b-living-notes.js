/* ==========================================================================
   THE ATELIER — Living Notes v2 Plugin Extension (15b-living-notes.js)
   Auto-globbed right after 15-plugin.js via build.mjs.
   Patches AtelierHomePlugin.prototype cleanly (same pattern as
   16-experience-layer.js) to deliver:
   1. Living Note v2 Editorial Masthead + Segmented Lens Bar across ALL
      Atelier note types (`project`, `weekly`, `monthly`, `quarterly`,
      `yearly`, `goal`, `area`) with zero-flicker atomic offscreen renders.
   2. Unified Living Closing Reflection & Prompt Backlog footer across ALL
      `*-reflect` blocks (`daily-reflect`, `weekly-reflect`, `project-reflect`,
      `goal-reflect`, `area-reflect`, `monthly-reflect`, `quarterly-reflect`,
      `yearly-reflect`, `reflect`) powered by `02m-prompts-core.js`
      (`0-planning/Prompts.md` Fresh Queue, custom prompts, rotation & Deck).
   ========================================================================== */

(function patchLivingNotesOnPlugin() {
  if (typeof AtelierHomePlugin === "undefined" || !AtelierHomePlugin.prototype) return;
  const P = AtelierHomePlugin.prototype;
  if (P._livingNotesPatched) return;
  P._livingNotesPatched = true;

  const origRenderAtelierNoteBlock = P.renderAtelierNoteBlock;
  const origTagNoteContainer = P.tagNoteContainer;
  const origRenderNoteCoverBanner = P.renderNoteCoverBanner;

  function todayIso() {
    if (typeof window !== "undefined" && window.moment) return window.moment().format("YYYY-MM-DD");
    return new Date().toISOString().slice(0, 10);
  }

  function currentHour() {
    if (typeof window !== "undefined" && window.moment) return window.moment().hour();
    return new Date().getHours();
  }

  function applyIconBtn(btn, iconName, label, opts = {}) {
    if (typeof setAtButtonContent === "function") {
      setAtButtonContent(btn, iconName, label, { size: opts.size || 12, ...opts });
    } else {
      btn.setText(opts.fallback || label);
    }
    return btn;
  }

  function classifyNoteKind(p = "") {
    const pl = String(p || "").toLowerCase();
    if (pl.endsWith(".canvas")) return "Canvas";
    if (pl.includes("/scripts/") || pl.startsWith("1-projects/content/")) return "Content";
    if (pl.startsWith("1-projects/")) return "Project";
    if (pl.startsWith("0-planning/0-goals/")) return "Goal";
    if (pl.startsWith("2-areas/")) return "Area";
    if (pl.startsWith("0-planning/1-daily/")) return "Daily";
    if (pl.startsWith("0-planning/2-weekly/")) return "Weekly";
    if (pl.startsWith("0-planning/tasks/")) return "Tasks";
    if (pl.startsWith("3-resources/books/")) return "Book";
    return "Note";
  }

  function formatShortDue(plugin, dateStr = "") {
    if (!dateStr) return "";
    if (typeof CORE.formatDateDisplay === "function") {
      return CORE.formatDateDisplay(dateStr, plugin?.settings?.dateFormat || "MMM D");
    }
    return dateStr;
  }

  // Enhance Living Note & Atelier Note cover banners with Optical Cover Studio treatments & procedural SVG fallback
  if (typeof origRenderNoteCoverBanner === "function") {
    P.renderNoteCoverBanner = function (containerEl, file, fm = {}, mode = "", retryDepth = 0) {
      const res = origRenderNoteCoverBanner.call(this, containerEl, file, fm, mode, retryDepth);
      if (!containerEl || !file || !file.path) return res;
      if (typeof CORE === "undefined" || typeof CORE.resolveOpticalCoverAttrs !== "function") return res;

      const opt = CORE.resolveOpticalCoverAttrs(
        { surface: "living-note", hasImage: true, loupe: false },
        this.settings || {}
      );
      const accentHex = typeof this.getActivePaletteTokens === "function" ? this.getActivePaletteTokens()?.accent || "" : "";
      const makeBannerFallback = () =>
        typeof CORE.buildOpticalFallbackCover === "function"
          ? CORE.buildOpticalFallbackCover(
              {
                title: file.basename || "Note",
                author: Array.isArray(fm?.author) ? fm.author.join(", ") : String(fm?.author || ""),
                category: String(mode || fm?.type || classifyNoteKind(file.path) || "Note"),
                kind: "living-note",
              },
              { aspect: "cinema", accentHex }
            )
          : null;

      const banners = containerEl.querySelectorAll?.(".at-note-cover-banner") || [];
      for (const banner of banners) {
        for (const cls of opt.classes) banner.classList.add(cls);
        for (const [k, v] of Object.entries(opt.attrs)) banner.setAttribute(k, String(v));

        const imgEl = banner.querySelector("img.at-note-cover-img");
        if (imgEl && imgEl.dataset.atOptFallbackBound !== "1" && opt.treatment !== "clean") {
          imgEl.dataset.atOptFallbackBound = "1";
          imgEl.addEventListener(
            "error",
            (ev) => {
              if (imgEl.dataset.atOpticalFallback === "1") return;
              const fb = makeBannerFallback();
              if (!fb) return;
              ev.stopImmediatePropagation?.();
              imgEl.dataset.atOpticalFallback = "1";
              imgEl.classList.add("at-opt-fallback-img");
              imgEl.src = fb.dataUri;
            },
            { capture: true }
          );
        }
      }

      // Support explicit procedural cover keyword (`cover: optical` / `cover: monograph` / `cover: auto`)
      const rawCovKw = String(fm?.cover || fm?.banner || "").trim().toLowerCase();
      if (
        (rawCovKw === "optical" || rawCovKw === "monograph" || rawCovKw === "auto") &&
        banners.length === 0 &&
        !(typeof this.shouldYieldNoteBanners === "function" && this.shouldYieldNoteBanners())
      ) {
        const fb = makeBannerFallback();
        if (fb) {
          const scroller = containerEl.querySelector?.(".cm-scroller, .markdown-preview-view");
          const sizer = containerEl.querySelector?.(".cm-sizer, .markdown-preview-sizer");
          if (scroller && !scroller.querySelector(":scope > .at-note-cover-backdrop")) {
            const backdrop = document.createElement("div");
            backdrop.className = "at-note-cover-backdrop is-image is-optical-fallback";
            backdrop.dataset.coverPath = file.path;
            backdrop.dataset.hasCover = "1";
            backdrop.dataset.atOpticalFallback = "1";
            const banner = document.createElement("div");
            banner.className = "at-note-cover-banner is-image";
            for (const cls of opt.classes) banner.classList.add(cls);
            for (const [k, v] of Object.entries(opt.attrs)) banner.setAttribute(k, String(v));
            const img = document.createElement("img");
            img.className = "at-note-cover-img at-opt-fallback-img";
            img.src = fb.dataUri;
            img.alt = `${file.basename} cover`;
            img.draggable = false;
            img.dataset.atOpticalFallback = "1";
            banner.appendChild(img);
            backdrop.appendChild(banner);
            if (scroller.firstChild) scroller.insertBefore(backdrop, scroller.firstChild);
            else scroller.appendChild(backdrop);
            sizer?.classList?.add("at-has-cover-pad");
          }
        }
      }

      return res;
    };
  }

  // Normalize `*-reflect` blockMode when tagging the note container
  if (typeof origTagNoteContainer === "function") {
    P.tagNoteContainer = function (leafRoot, isAtelier, mode, force) {
      let cleanMode = mode;
      if (typeof CORE.isReflectBlockMode === "function" && CORE.isReflectBlockMode(mode)) {
        const resolved = CORE.resolveReflectKind(mode, "", "");
        // Preserve an already-set opening mode if present on viewEl
        const existing =
          leafRoot?.querySelector?.(".markdown-preview-view, .markdown-source-view")?.dataset?.atelierMode || "";
        cleanMode = existing && !CORE.isReflectBlockMode(existing) ? existing : resolved;
      }
      return origTagNoteContainer.call(this, leafRoot, isAtelier, cleanMode, force);
    };
  }

  P._getLivingNoteState = function (notePath = "") {
    if (!this._livingNoteState) this._livingNoteState = new Map();
    return (
      this._livingNoteState.get(notePath) || {
        lens: "",
        collapsed: false,
        promptOffset: 0,
        echoOffset: 0,
        addingPrompt: false,
      }
    );
  };

  P._setLivingNoteState = function (notePath = "", patch = {}) {
    if (!this._livingNoteState) this._livingNoteState = new Map();
    const cur = this._getLivingNoteState(notePath);
    const next = Object.assign({}, cur, patch);
    this._livingNoteState.set(notePath, next);
    // Keep legacy daily lens state in sync for promptOffset / echoOffset
    if (typeof this._setDailyLensState === "function" && (patch.promptOffset !== undefined || patch.echoOffset !== undefined)) {
      this._setDailyLensState(notePath, {
        ...(patch.promptOffset !== undefined ? { promptOffset: patch.promptOffset } : {}),
        ...(patch.echoOffset !== undefined ? { echoOffset: patch.echoOffset } : {}),
      });
    }
    return next;
  };

  P._resolveWikiFile = function (hint = "") {
    const clean = String(hint || "").replace(/[\[\]"']/g, "").split("|")[0].trim();
    if (!clean) return null;
    const direct =
      this.app.vault.getAbstractFileByPath(clean) ||
      this.app.vault.getAbstractFileByPath(`${clean}.md`);
    if (direct) return direct;
    const low = clean.replace(/\.md$/i, "").toLowerCase();
    const mdFiles = this.app.vault.getMarkdownFiles?.() || [];
    return (
      mdFiles.find((f) => f.path.toLowerCase() === `${low}.md`) ||
      mdFiles.find((f) => f.basename.toLowerCase() === low) ||
      null
    );
  };

  P._parseTasksInFile = async function (tf, todayStr = "") {
    if (!tf) return [];
    const raw = await this.app.vault.cachedRead(tf).catch(() => "");
    const lines = String(raw || "").replace(/\r\n/g, "\n").split("\n");
    const listName = tf.basename || "";
    const out = [];
    let inFence = false;
    for (let i = 0; i < lines.length; i++) {
      const ln = lines[i];
      if (/^(?:```|~~~)/.test(ln.trim())) {
        inFence = !inFence;
        continue;
      }
      if (inFence) continue;
      const isOpen = /^[-*]\s*\[ \]\s+/.test(ln);
      const isDone = !isOpen && /^[-*]\s*\[[xX]\]\s+/.test(ln);
      if (!isOpen && !isDone) continue;
      const parsed =
        typeof CORE.parseTaskLine === "function"
          ? CORE.parseTaskLine(ln, { path: tf.path, line: i, basename: listName }, todayStr)
          : null;
      if (!parsed || !parsed.text) continue;
      out.push({
        ...parsed,
        done: isDone,
        path: tf.path,
        file: tf,
        line: i,
        rawLine: ln,
        listName: parsed.listName || listName,
      });
    }
    return out;
  };

  P._collectAllVaultTasksLight = async function (todayStr = "") {
    const studioData = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view?._cachedData;
    if (Array.isArray(studioData?.tasks) && studioData.tasks.length > 0) {
      return studioData.tasks;
    }
    const vp = typeof CORE.getVaultPaths === "function" ? CORE.getVaultPaths(this.app, this.settings) : { tasksDir: "0-planning/Tasks" };
    const tasksDir = String(this.settings?.nativeTasksPath || vp.tasksDir || "0-planning/Tasks").replace(/\/+$/, "");
    const mdFiles = this.app.vault.getMarkdownFiles?.() || [];
    const taskFiles = mdFiles.filter((f) => f.path.startsWith(`${tasksDir}/`));
    const all = [];
    for (const tf of taskFiles) {
      const list = await this._parseTasksInFile(tf, todayStr);
      for (const item of list) all.push(item);
    }
    return all;
  };

  P._collectLivingNoteSources = async function (mode, file, raw, fm) {
    const todayStr = todayIso();
    const vp =
      typeof CORE.getVaultPaths === "function"
        ? CORE.getVaultPaths(this.app, this.settings)
        : { mode: "para", dailyDir: "0-planning/1-daily", projectsDir: "1-projects" };
    const mdFiles = this.app.vault.getMarkdownFiles?.() || [];
    const projectMeta = this.settings?.projectMeta || {};
    const habitsPath = this.settings?.nativeHabitsPath || "0-planning/Habits.md";

    const sources = {
      todayStr,
      notePath: file.path,
      noteRaw: raw,
      fm,
      vp,
      projectMeta,
      habitsPath,
      goals: [],
      areas: [],
      projects: [],
      backlinks: [],
      linkedListTasks: [],
      linkedTaskListPath: "",
      touchedDates: [],
      dailyLogs: [],
      vaultTasks: [],
      habits: [],
    };

    const readFm = (mf) =>
      Object.assign(
        {},
        this.app.metadataCache?.getFileCache?.(mf)?.frontmatter || {},
        this.getFmOverride?.(mf.path) || {}
      );

    // Quick helper to count tasks in a project/goal note (including optional linked fm.tasks list!)
    const countProjectTasks = async (mf, mfm) => {
      const pRaw = await this.app.vault.cachedRead(mf).catch(() => "");
      let open = (pRaw.match(/^[-*]\s*\[ \]\s+/gm) || []).length;
      let done = (pRaw.match(/^[-*]\s*\[[xX]\]\s+/gm) || []).length;
      if (open + done === 0 && mfm?.tasks) {
        const ltf = this._resolveWikiFile(mfm.tasks);
        if (ltf) {
          const lRaw = await this.app.vault.cachedRead(ltf).catch(() => "");
          open += (lRaw.match(/^[-*]\s*\[ \]\s+/gm) || []).length;
          done += (lRaw.match(/^[-*]\s*\[[xX]\]\s+/gm) || []).length;
        }
      }
      return { open, done, total: open + done };
    };

    if (mode === "project") {
      // Linked native task list (from `fm.tasks` or matching `0-planning/Tasks/<basename>.md`)
      let taskFile = fm.tasks ? this._resolveWikiFile(fm.tasks) : null;
      if (!taskFile) {
        const tasksDir = String(this.settings?.nativeTasksPath || "0-planning/Tasks").replace(/\/+$/, "");
        taskFile = this.app.vault.getAbstractFileByPath(`${tasksDir}/${file.basename}.md`) || null;
      }
      if (taskFile && taskFile.path !== file.path) {
        sources.linkedTaskListPath = taskFile.path;
        sources.linkedListTasks = await this._parseTasksInFile(taskFile, todayStr);
      }

      // Goals & Areas lookup for resolving links
      for (const mf of mdFiles) {
        if (mf.path === file.path) continue;
        const mfm = readFm(mf);
        const t = String(mfm.type || "").toLowerCase();
        if (t === "goal" || mf.path.startsWith("0-planning/0-goals/")) {
          sources.goals.push({ name: mf.basename, path: mf.path, status: mfm.status || "ongoing" });
        } else if (t === "area" || mf.path.startsWith("2-areas/")) {
          sources.areas.push({ name: mf.basename, path: mf.path, status: mfm.status || "active" });
        }
      }

      // Backlinks via Obsidian metadataCache.resolvedLinks
      const resLinks = this.app.metadataCache?.resolvedLinks || {};
      const seenBl = new Set();
      for (const [srcPath, targets] of Object.entries(resLinks)) {
        if (srcPath === file.path || !targets || !targets[file.path] || seenBl.has(srcPath)) continue;
        seenBl.add(srcPath);
        const sf = this.app.vault.getAbstractFileByPath(srcPath);
        if (!sf) continue;
        sources.backlinks.push({ name: sf.basename, path: srcPath, kind: classifyNoteKind(srcPath) });
        if (/^\d{4}-\d{2}-\d{2}$/.test(sf.basename)) {
          sources.touchedDates.push(sf.basename);
        }
      }
      return sources;
    }

    if (CORE.isPeriodicMode(mode)) {
      const periodKey = String(fm.period || file.basename || "").trim();
      const period = CORE.computePeriodWindow(mode, periodKey, todayStr);
      const dailyPrefix = `${vp.dailyDir}/`;

      // Daily logs within period window
      if (period.valid) {
        const periodDailyFiles = mdFiles
          .filter(
            (f) =>
              f.path.startsWith(dailyPrefix) &&
              /^\d{4}-\d{2}-\d{2}$/.test(f.basename) &&
              f.basename >= period.startDate &&
              f.basename <= period.endDate
          )
          .sort((a, b) => a.basename.localeCompare(b.basename))
          .slice(0, 31);

        for (const df of periodDailyFiles) {
          const dRaw = await this.app.vault.cachedRead(df).catch(() => "");
          const openCount = (dRaw.match(/^[-*]\s*\[ \]\s+/gm) || []).length;
          const doneCount = (dRaw.match(/^[-*]\s*\[[xX]\]\s+/gm) || []).length;
          const snip =
            typeof CORE.extractDailyReflectionSnippet === "function"
              ? CORE.extractDailyReflectionSnippet(dRaw)
              : null;
          sources.dailyLogs.push({
            dateStr: df.basename,
            path: df.path,
            exists: true,
            openCount,
            doneCount,
            totalCount: openCount + doneCount,
            snippet: snip?.text || "",
          });
        }
      }

      // Active goals & ongoing projects
      for (const mf of mdFiles) {
        if (mf.path === file.path) continue;
        const mfm = readFm(mf);
        const t = String(mfm.type || "").toLowerCase();
        const st = String(mfm.status || "ongoing").toLowerCase();
        if ((t === "goal" || mf.path.startsWith("0-planning/0-goals/")) && st !== "archived") {
          sources.goals.push({
            name: mf.basename,
            path: mf.path,
            status: st,
            targetDate: String(mfm.target_date || mfm.deadline || "").slice(0, 10),
          });
        } else if ((t === "project" || mf.path.startsWith("1-projects/")) && st !== "archived") {
          if (st === "ongoing" || st === "active") {
            const cnt = await countProjectTasks(mf, mfm);
            sources.projects.push({
              name: mf.basename,
              path: mf.path,
              status: st,
              done: cnt.done,
              total: cnt.total,
            });
          }
        }
      }

      sources.vaultTasks = await this._collectAllVaultTasksLight(todayStr);
      return sources;
    }

    if (mode === "goal") {
      const needle = file.basename.toLowerCase();
      for (const mf of mdFiles) {
        if (mf.path === file.path) continue;
        const mfm = readFm(mf);
        const t = String(mfm.type || "").toLowerCase();
        const st = String(mfm.status || "ongoing").toLowerCase();
        if (t === "area" || mf.path.startsWith("2-areas/")) {
          sources.areas.push({ name: mf.basename, path: mf.path, status: st });
        }
        const gRef = String(mfm.goal || mfm.parentgoals || "").toLowerCase();
        if ((t === "project" || mf.path.startsWith("1-projects/")) && gRef.includes(needle)) {
          const cnt = await countProjectTasks(mf, mfm);
          sources.projects.push({
            name: mf.basename,
            path: mf.path,
            status: st,
            done: cnt.done,
            total: cnt.total,
          });
        }
      }
      return sources;
    }

    if (mode === "area") {
      const needle = file.basename.toLowerCase();
      for (const mf of mdFiles) {
        if (mf.path === file.path) continue;
        const mfm = readFm(mf);
        const t = String(mfm.type || "").toLowerCase();
        const st = String(mfm.status || "ongoing").toLowerCase();
        const aRef = String(mfm.area || mfm.parent || "").toLowerCase();
        if ((t === "goal" || mf.path.startsWith("0-planning/0-goals/")) && aRef.includes(needle)) {
          sources.goals.push({
            name: mf.basename,
            path: mf.path,
            status: st,
            targetDate: String(mfm.target_date || mfm.deadline || "").slice(0, 10),
          });
        }
        if (
          (t === "project" || mf.path.startsWith("1-projects/")) &&
          (aRef.includes(needle) || mf.path.toLowerCase().includes(`/${needle}/`))
        ) {
          const cnt = await countProjectTasks(mf, mfm);
          sources.projects.push({
            name: mf.basename,
            path: mf.path,
            status: st,
            done: cnt.done,
            total: cnt.total,
          });
        }
      }
      const hf = this.app.vault.getAbstractFileByPath(habitsPath);
      if (hf && typeof CORE.parseHabitsMarkdown === "function") {
        const hRaw = await this.app.vault.cachedRead(hf).catch(() => "");
        sources.habits = CORE.parseHabitsMarkdown(hRaw, todayStr);
      }
      return sources;
    }

    return sources;
  };

  P._ensurePromptsFile = async function (todayStr = "") {
    const promptsPath = CORE.PROMPT_LIBRARY_PATH || "0-planning/Prompts.md";
    let pf = this.app.vault.getAbstractFileByPath(promptsPath);
    if (!pf) {
      const dir = promptsPath.includes("/") ? promptsPath.slice(0, promptsPath.lastIndexOf("/")) : "";
      if (dir) await this.app.vault.adapter.mkdir(dir).catch(() => {});
      const starter =
        typeof CORE.buildStarterPromptsMarkdown === "function"
          ? CORE.buildStarterPromptsMarkdown(todayStr || todayIso())
          : `---\ntype: atelier-prompts\nupdated: ${todayStr || todayIso()}\natelier_ignore_tasks: true\n---\n\n# Prompts\n\n## Fresh Queue\n\n## Custom Prompts\n\n## Backlog\n`;
      this.recordSelfWrite(promptsPath);
      pf = await this.app.vault.create(promptsPath, starter);
    }
    return { file: pf, path: promptsPath };
  };

  P._collectLivingEchoes = async function (kind, file, raw, fm, dateStr) {
    // Daily notes use the exact Pass 9 Personal Lore collector
    if (kind === "daily" && typeof this._collectDailyEchoes === "function") {
      const res = await this._collectDailyEchoes(dateStr);
      return {
        entries: res.pastDailyEntries || [],
        bookQuotes: res.bookQuotes || [],
        directEchoes: [],
      };
    }

    const directEchoes = [];
    // Project: echo earlier decisions from this project's working log
    if (kind === "project" && typeof CORE.extractDecisionLogEntries === "function") {
      const decisions = CORE.extractDecisionLogEntries(raw);
      for (const d of decisions.slice(0, 6)) {
        if (d.text && d.text.length >= 16) {
          directEchoes.push({
            kind: "decision",
            badge: d.date ? `Decision · ${formatShortDue(this, d.date)}` : "Project log",
            prompt: "",
            text: d.text,
            sourcePath: file.path,
            sourceLabel: file.basename,
          });
        }
      }
    }

    // Periodic: echo reflections from daily logs inside this period
    if (CORE.isPeriodicMode(kind)) {
      const periodKey = String(fm.period || file.basename || "").trim();
      const period = CORE.computePeriodWindow(kind, periodKey, dateStr);
      const vp = typeof CORE.getVaultPaths === "function" ? CORE.getVaultPaths(this.app, this.settings) : { dailyDir: "0-planning/1-daily" };
      const dailyPrefix = `${vp.dailyDir}/`;
      const mdFiles = this.app.vault.getMarkdownFiles?.() || [];
      if (period.valid) {
        const periodDailies = mdFiles
          .filter(
            (f) =>
              f.path.startsWith(dailyPrefix) &&
              /^\d{4}-\d{2}-\d{2}$/.test(f.basename) &&
              f.basename >= period.startDate &&
              f.basename <= period.endDate
          )
          .sort((a, b) => b.basename.localeCompare(a.basename))
          .slice(0, 10);
        for (const df of periodDailies) {
          const dRaw = await this.app.vault.cachedRead(df).catch(() => "");
          const snip = typeof CORE.extractDailyReflectionSnippet === "function" ? CORE.extractDailyReflectionSnippet(dRaw) : null;
          if (snip && snip.text) {
            directEchoes.push({
              kind: "journal",
              badge: `From ${formatShortDue(this, df.basename)}`,
              prompt: snip.prompt || "",
              text: snip.text,
              sourcePath: df.path,
              sourceLabel: df.basename,
            });
          }
        }
      }
    }

    const base = typeof this._collectDailyEchoes === "function" ? await this._collectDailyEchoes(dateStr) : { pastDailyEntries: [], bookQuotes: [] };
    return {
      entries: base.pastDailyEntries || [],
      bookQuotes: base.bookQuotes || [],
      directEchoes,
    };
  };

  /**
   * Renders the Living Note v2 Editorial Masthead + Segmented Lens Bar
   * for `project`, `weekly`, `monthly`, `quarterly`, `yearly`, `goal`, `area`.
   */
  P.renderLivingNoteBlock = async function (box, mode, file, raw, fm, source, el, ctx) {
    const sources = await this._collectLivingNoteSources(mode, file, raw, fm);
    const model = CORE.buildLivingNoteModel(mode, { path: file.path, basename: file.basename, raw, fm }, sources);
    const rerenderSelf = () => this.renderAtelierNoteBlock(source, el, ctx);
    const getStudioView = () => this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view || { app: this.app, plugin: this };
    const openNote = async (targetPath) => {
      if (!targetPath) return;
      const target = this.app.vault.getAbstractFileByPath(targetPath);
      if (target) await this.app.workspace.getLeaf(false).openFile(target);
    };

    const openOrCreatePeriodNote = async (periodKind, targetKey) => {
      if (!targetKey) return;
      const vp = sources.vp || { mode: "para", dailyDir: "0-planning/1-daily" };
      const dirMap = {
        weekly: vp.mode === "para" ? "0-planning/2-weekly" : vp.dailyDir,
        monthly: vp.mode === "para" ? "0-planning/3-monthly" : vp.dailyDir,
        quarterly: vp.mode === "para" ? "0-planning/4-quarterly" : vp.dailyDir,
        yearly: vp.mode === "para" ? "0-planning/5-yearly" : vp.dailyDir,
      };
      const dir = dirMap[periodKind] || "0-planning/2-weekly";
      const targetPath = `${dir}/${targetKey}.md`;
      let tf = this.app.vault.getAbstractFileByPath(targetPath);
      if (!tf && typeof CORE.buildPeriodicNoteMarkdown === "function") {
        await this.app.vault.adapter.mkdir(dir).catch(() => {});
        const win = CORE.computePeriodWindow(periodKind, targetKey, sources.todayStr);
        const title =
          periodKind === "weekly"
            ? `Week ${targetKey.split("-W")[1] || ""} · ${targetKey.slice(0, 4)}`
            : win.label || targetKey;
        this.recordSelfWrite(targetPath);
        tf = await this.app.vault.create(
          targetPath,
          CORE.buildPeriodicNoteMarkdown(periodKind, targetKey, { today: sources.todayStr, title })
        );
      }
      if (tf) await openNote(tf.path);
    };

    const completeTaskItem = async (taskItem, chkBtn) => {
      const tf = taskItem.file || this.app.vault.getAbstractFileByPath(taskItem.path) || file;
      if (!tf) return;
      if (chkBtn) chkBtn.disabled = true;
      this.recordSelfWrite(tf.path);
      await this.app.vault.process(tf, (content) => {
        const ls = content.split("\n");
        let idx =
          taskItem.line >= 0 && taskItem.line < ls.length && ls[taskItem.line] === taskItem.rawLine
            ? taskItem.line
            : ls.indexOf(taskItem.rawLine);
        if (idx < 0) return content;
        const orig = ls[idx];
        if (!/^\s*[-*]\s*\[ \]/.test(orig)) return content;
        ls[idx] = CORE.toggleTaskLine(orig, sources.todayStr);
        if (
          taskItem.recurrence &&
          typeof CORE.nextRecurrenceDate === "function" &&
          typeof CORE.spawnRecurringTaskLine === "function"
        ) {
          const nextDue = CORE.nextRecurrenceDate(taskItem.due || sources.todayStr, taskItem.recurrence);
          const spawned = nextDue ? CORE.spawnRecurringTaskLine(orig, nextDue) : "";
          if (spawned) ls.splice(idx + 1, 0, spawned);
        }
        return ls.join("\n");
      });
      this.playSound?.("complete");
      await this.dispatchMutation({ paths: [tf.path] });
      rerenderSelf();
    };

    const addTaskToCurrentNote = async (textVal) => {
      const v = String(textVal || "").trim();
      if (!v) return;
      const repTag = mode === "area" ? ` [repeat::${model.reviewCadence || "weekly"}]` : "";
      const taskLine = `- [ ] ${v}${repTag} [created::${sources.todayStr}]`;
      this.recordSelfWrite(file.path);
      await this.app.vault.process(file, (content) => CORE.insertTaskIntoLivingNoteMarkdown(content, taskLine, mode));
      this.playSound?.("create");
      await this.dispatchMutation({ paths: [file.path] });
      new Notice(`Added to ${file.basename}`);
      rerenderSelf();
    };

    const addDecisionToCurrentNote = async (textVal) => {
      const v = String(textVal || "").trim();
      if (!v) return;
      this.recordSelfWrite(file.path);
      await this.app.vault.process(file, (content) =>
        CORE.insertDecisionIntoNoteMarkdown(content, v, sources.todayStr)
      );
      this.playSound?.("create");
      await this.dispatchMutation({ paths: [file.path] });
      new Notice(`Logged entry to ${file.basename} ✓`);
      rerenderSelf();
    };

    // ==================== 1. TOP ROW: Kicker, Status / Period Nav + Quiet Utility Links ====================
    const topBar = box.createDiv({ cls: "at-ln-top" });
    const metaRow = topBar.createDiv({ cls: "at-ln-meta-row" });

    metaRow.createSpan({ cls: "at-ln-kicker", text: model.kicker });

    // Interactive Status Cycle Pill (Project / Goal / Area)
    if (model.status && model.statusCycle.length > 0) {
      const stBtn = applyIconBtn(
        metaRow.createEl("button", {
          cls: `at-ln-status is-${model.status}`,
          attr: { type: "button", title: "Click to cycle status (updates YAML frontmatter live)" },
        }),
        "sync",
        model.status,
        { iconPos: "right", size: 10.5, fallback: `${model.status} ↻` }
      );
      stBtn.addEventListener("click", async () => {
        const curIdx = model.statusCycle.indexOf(model.status);
        const nextSt = model.statusCycle[(curIdx + 1) % model.statusCycle.length];
        this.recordSelfWrite(file.path);
        if (this.app.fileManager?.processFrontMatter) {
          await this.app.fileManager.processFrontMatter(file, (f) => {
            f.status = nextSt;
          });
        } else if (typeof this._updateDailyFrontmatterFields === "function") {
          await this._updateDailyFrontmatterFields(file, { status: nextSt });
        }
        await this.dispatchMutation({ paths: [file.path], fmPatches: { [file.path]: { status: nextSt } } });
        this.playSound?.("click");
        new Notice(`${file.basename} → ${nextSt}`);
        rerenderSelf();
      });
    }

    // Periodic Navigation (`‹ Dec 7–13, 2026 ›`)
    if (CORE.isPeriodicMode(mode) && model.period?.valid) {
      const navWrap = metaRow.createDiv({ cls: "at-ln-period-nav", attr: { role: "navigation", "aria-label": `${mode} navigation` } });
      const prevB = navWrap.createEl("button", {
        cls: "at-ln-nav-arrow",
        attr: { type: "button", title: `Open ${model.period.prevKey}`, "aria-label": `Previous ${mode}` },
      });
      if (typeof mountAtIcon === "function") mountAtIcon(prevB, "chevron-left", { size: 12 });
      else prevB.setText("‹");
      prevB.addEventListener("click", () => openOrCreatePeriodNote(mode, model.period.prevKey));

      navWrap.createSpan({ cls: "at-ln-period-lbl at-db-num", text: model.period.label });

      const nextB = navWrap.createEl("button", {
        cls: "at-ln-nav-arrow",
        attr: { type: "button", title: `Open ${model.period.nextKey}`, "aria-label": `Next ${mode}` },
      });
      if (typeof mountAtIcon === "function") mountAtIcon(nextB, "chevron-right", { size: 12 });
      else nextB.setText("›");
      nextB.addEventListener("click", () => openOrCreatePeriodNote(mode, model.period.nextKey));
    }

    // Linked Goal (on Project)
    if (mode === "project" && model.linkedGoal?.name) {
      const gBtn = applyIconBtn(
        metaRow.createEl("button", {
          cls: "at-ln-link-chip",
          attr: { type: "button", title: `Open goal: ${model.linkedGoal.name}` },
        }),
        "star",
        model.linkedGoal.name,
        { size: 11, accent: true, fallback: `→ ${model.linkedGoal.name}` }
      );
      gBtn.addEventListener("click", () => {
        if (model.linkedGoal.path) openNote(model.linkedGoal.path);
        else new Notice(`Goal: ${model.linkedGoal.name}`);
      });
    }

    // Linked Area (on Goal or Project)
    if ((mode === "goal" || mode === "project") && model.linkedArea?.name) {
      const aBtn = applyIconBtn(
        metaRow.createEl("button", {
          cls: "at-ln-link-chip",
          attr: { type: "button", title: `Open area: ${model.linkedArea.name}` },
        }),
        "compass",
        model.linkedArea.name,
        { size: 11, fallback: model.linkedArea.name }
      );
      aBtn.addEventListener("click", () => {
        if (model.linkedArea.path) openNote(model.linkedArea.path);
        else new Notice(`Area: ${model.linkedArea.name}`);
      });
    }

    // Review cadence (on Area)
    if (mode === "area" && model.reviewCadence) {
      metaRow.createSpan({
        cls: "at-ln-meta-pill",
        text: `${model.reviewCadence.charAt(0).toUpperCase()}${model.reviewCadence.slice(1)} review`,
      });
    }

    // Due / Target date pill (non-periodic)
    if (!CORE.isPeriodicMode(mode) && model.due) {
      metaRow.createSpan({
        cls: "at-ln-meta-pill at-db-num",
        text: `Due ${formatShortDue(this, model.due)}`,
      });
    }

    // Right quiet utility links: Cover · Edit · Tasks (project) · Studio
    const util = topBar.createDiv({ cls: "at-ln-util" });

    if (typeof this.createCoverActionButton === "function") {
      this.createCoverActionButton(util, file, fm, { cls: "at-ln-ghost-btn", iconSize: 12 });
    } else if (typeof this.openCoverPickerModal === "function") {
      const hasCover = Boolean(String(fm?.cover || fm?.banner || "").trim());
      const covBtn = applyIconBtn(
        util.createEl("button", {
          cls: `at-ln-ghost-btn at-cover-action-btn${hasCover ? " has-cover" : ""}`,
          attr: {
            type: "button",
            title: hasCover ? "Change note cover / banner" : "Set note cover / banner",
            "data-action": "note-open-cover",
            "data-cover-path": file.path,
            "data-has-cover": hasCover ? "1" : "0",
          },
        }),
        "image",
        hasCover ? "Edit cover" : "Cover",
        { size: 12, accent: hasCover, fallback: hasCover ? "Edit cover" : "Cover" }
      );
      covBtn.addEventListener("click", () => this.openCoverPickerModal(file));
    }

    if (mode === "project" && typeof AtelierProjectModal !== "undefined") {
      const editPB = applyIconBtn(
        util.createEl("button", {
          cls: "at-ln-ghost-btn",
          attr: { type: "button", title: "Edit project metadata, goal & due date" },
        }),
        "edit",
        "Edit",
        { size: 12, fallback: "Edit" }
      );
      editPB.addEventListener("click", () => {
        new AtelierProjectModal(this.app, getStudioView(), {
          name: file.basename,
          path: file.path,
          goal: model.linkedGoal?.name || "",
        }).open();
      });

      const tasksB = applyIconBtn(
        util.createEl("button", {
          cls: "at-ln-ghost-btn",
          attr: { type: "button", title: "Open project in Tasks view" },
        }),
        "arrow-up-right",
        "Tasks",
        { iconPos: "right", size: 11.5, fallback: "Tasks" }
      );
      tasksB.addEventListener("click", async () => {
        await this.activateStudioView("calendar", true);
        const v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
        if (v) {
          v.calMode = "tasks";
          v.taskListFilter = model.linkedTaskListPath ? `list:${model.linkedTaskListPath.split("/").pop().replace(/\.md$/i, "")}` : `proj:${file.path}`;
          v.render({ preserveScroll: false });
        }
      });
    } else if (mode === "goal" && typeof AtelierGoalModal !== "undefined") {
      const editGB = applyIconBtn(
        util.createEl("button", {
          cls: "at-ln-ghost-btn",
          attr: { type: "button", title: "Edit goal outcome, target date & area" },
        }),
        "edit",
        "Edit",
        { size: 12, fallback: "Edit" }
      );
      editGB.addEventListener("click", () => {
        new AtelierGoalModal(this.app, getStudioView(), { name: file.basename, path: file.path }).open();
      });
    }

    const studioB = applyIconBtn(
      util.createEl("button", { cls: "at-ln-ghost-btn", attr: { type: "button", title: "Back to Atelier Studio" } }),
      "home",
      "Studio",
      { size: 12, fallback: "Studio" }
    );
    studioB.addEventListener("click", () => this.activateStudioView("overview", true));

    if (this.settings?.showNoteActionBar !== false && typeof this.createNoteExportButton === "function") {
      this.createNoteExportButton(util, file, {
        cls: "at-ln-ghost-btn",
        iconSize: 11.5,
        label: "Export",
        actionAttr: "living-note-export-menu",
      });
    }

    // ==================== 2. HORIZON LINE: Context · Micro Progress / Week Bars · 18px Jewel Ring ====================
    const horizon = box.createDiv({ cls: "at-ln-horizon" });
    const hLeft = horizon.createDiv({ cls: "at-ln-h-left at-db-num" });

    if (mode === "project") {
      const parts = [];
      if (model.openTasks.length > 0) parts.push(`${model.openTasks.length} open`);
      if (model.decisions.length > 0) parts.push(`${model.decisions.length} decision${model.decisions.length === 1 ? "" : "s"}`);
      if (model.backlinks.length > 0) parts.push(`${model.backlinks.length} linked`);
      if (parts.length === 0) parts.push("Ready for first action");
      hLeft.createSpan({ text: parts.join(" · ") });
      if (model.linkedTaskListPath) {
        const listBase = model.linkedTaskListPath.split("/").pop().replace(/\.md$/i, "");
        hLeft.createSpan({ cls: "at-ln-h-sep", text: "·" });
        const listBtn = hLeft.createEl("button", {
          cls: "at-ln-h-link",
          text: `${listBase} board`,
          attr: { type: "button", title: `Open linked task list ${model.linkedTaskListPath}` },
        });
        listBtn.addEventListener("click", () => openNote(model.linkedTaskListPath));
      }
    } else if (mode === "weekly") {
      hLeft.createSpan({ text: `${model.loggedDaysCount}/7 days logged` });
      if (model.periodCompletedTasks.length > 0) {
        hLeft.createSpan({ cls: "at-ln-h-sep", text: "·" });
        hLeft.createSpan({ text: `${model.periodCompletedTasks.length} completed` });
      }
    } else if (CORE.isPeriodicMode(mode)) {
      const pBits = [];
      if (model.period?.valid) pBits.push(`${model.period.pctElapsed}% elapsed`);
      if (model.loggedDaysCount > 0) pBits.push(`${model.loggedDaysCount} daily log${model.loggedDaysCount === 1 ? "" : "s"}`);
      if (model.periodCompletedTasks.length > 0) pBits.push(`${model.periodCompletedTasks.length} done`);
      hLeft.createSpan({ text: pBits.join(" · ") || model.period?.label || mode });
    } else if (mode === "goal") {
      const gBits = [];
      gBits.push(`${model.linkedProjects.length} project${model.linkedProjects.length === 1 ? "" : "s"}`);
      if (model.milestonesOpen.length > 0) gBits.push(`${model.milestonesOpen.length} open milestone${model.milestonesOpen.length === 1 ? "" : "s"}`);
      if (model.metric) gBits.push(model.metric);
      hLeft.createSpan({ text: gBits.join(" · ") });
    } else if (mode === "area") {
      hLeft.createSpan({
        text: `${model.linkedProjects.length} project${model.linkedProjects.length === 1 ? "" : "s"} · ${model.linkedGoals.length} goal${model.linkedGoals.length === 1 ? "" : "s"}`,
      });
    }

    // Center micro-strip: 7-day interactive mini bar strip for Weekly, or sleek 4px progress hairline for others
    if (mode === "weekly" && model.dailyLogs.length === 7) {
      const strip = horizon.createDiv({ cls: "at-ln-week-bars", attr: { role: "group", "aria-label": "Week daily completion strip" } });
      for (const dl of model.dailyLogs) {
        const col = strip.createEl("button", {
          cls: `at-ln-wbar-day${dl.exists ? " has-log" : ""}${dl.isToday ? " is-today" : ""}${dl.doneCount > 0 ? " has-done" : ""}`,
          attr: {
            type: "button",
            title: `${dl.shortWeekday} ${dl.shortLabel}${dl.exists ? ` · ${dl.doneCount}/${dl.totalCount} done` : " · Open to create"}`,
          },
        });
        const barTrack = col.createSpan({ cls: "at-ln-wbar-track" });
        const fill = barTrack.createSpan({ cls: "at-ln-wbar-fill" });
        const fillPct = dl.totalCount > 0 ? Math.max(18, dl.pct) : dl.exists ? 26 : 0;
        fill.style.height = `${fillPct}%`;
        col.createSpan({ cls: "at-ln-wbar-let", text: dl.dayLetter });
        col.addEventListener("click", async () => {
          if (dl.path) {
            await openNote(dl.path);
          } else if (typeof this.ensureDailyNote === "function") {
            const { file: df } = await this.ensureDailyNote(dl.dateStr, { vp: sources.vp, hydrateIfStub: true });
            if (df) await openNote(df.path);
          }
        });
      }
    } else {
      const barTrack = horizon.createDiv({ cls: "at-ln-hairline-track" });
      const barFill = barTrack.createDiv({ cls: "at-ln-hairline-fill" });
      barFill.style.width = `${model.pct}%`;
    }

    // Right 18px jewel progress ring + tabular ratio
    const hRight = horizon.createDiv({ cls: "at-ln-h-right at-db-num" });
    if (model.totalTasks > 0) {
      if (typeof mountSvgMarkup === "function" && typeof CORE.buildSvgRing === "function") {
        mountSvgMarkup(hRight, CORE.buildSvgRing(model.pct, { size: 18, strokeWidth: 2.5, hideLabel: true }));
      }
      hRight.createSpan({ text: `${model.completedTasks}/${model.totalTasks}` });
    } else {
      hRight.createSpan({ cls: "at-ln-h-clear", text: model.status === "completed" ? "Completed" : "Clean slate" });
    }

    // ==================== 3. SEGMENTED UNDERLINE LENS BAR + COLLAPSE TOGGLE ====================
    const saved = this._getLivingNoteState(file.path);
    const activeLens = model.lenses.some((l) => l.id === saved.lens) ? saved.lens : model.defaultLens;
    const isCollapsed = Boolean(saved.collapsed);

    const lensBar = box.createDiv({ cls: "at-ln-lens-bar", attr: { role: "tablist", "aria-label": `${mode} context` } });
    const tabsWrap = lensBar.createDiv({ cls: "at-ln-lens-tabs" });
    for (const ln of model.lenses) {
      const isAct = !isCollapsed && activeLens === ln.id;
      const tb = tabsWrap.createEl("button", {
        cls: `at-ln-lens-tab${isAct ? " is-active" : ""}`,
        attr: { type: "button", role: "tab", "aria-selected": isAct ? "true" : "false", "data-lens": ln.id },
      });
      tb.createSpan({ text: ln.label });
      if (ln.count) tb.createSpan({ cls: "at-ln-lens-cnt at-db-num", text: ln.count });
      tb.addEventListener("click", () => {
        if (!isCollapsed && activeLens === ln.id) {
          this._setLivingNoteState(file.path, { lens: ln.id, collapsed: true });
        } else {
          this._setLivingNoteState(file.path, { lens: ln.id, collapsed: false });
        }
        rerenderSelf();
      });
    }

    const foldBtn = lensBar.createEl("button", {
      cls: "at-ln-lens-fold",
      attr: { type: "button", title: isCollapsed ? "Expand panel" : "Collapse for pure writing", "aria-label": isCollapsed ? "Expand panel" : "Collapse panel" },
    });
    if (typeof mountAtIcon === "function") mountAtIcon(foldBtn, isCollapsed ? "chevron-down" : "chevron-up", { size: 12 });
    else foldBtn.setText(isCollapsed ? "▾" : "▴");
    foldBtn.addEventListener("click", () => {
      this._setLivingNoteState(file.path, { lens: activeLens, collapsed: !isCollapsed });
      rerenderSelf();
    });

    // ==================== 4. ACTIVE LENS BODY (BORDERLESS SWISS ROWS) ====================
    if (isCollapsed) return;

    const body = box.createDiv({ cls: "at-ln-lens-body", attr: { "data-active-lens": activeLens } });

    const renderTaskRow = (list, t) => {
      const row = list.createDiv({ cls: "at-ln-row" });
      const chk = row.createEl("button", {
        cls: "at-ln-chk",
        attr: { type: "button", "aria-label": `Complete ${t.text}`, title: "Mark completed" },
      });
      chk.style.setProperty("--tsk-color", t.accentColor || "#d9844e");
      chk.addEventListener("click", (e) => {
        e.stopPropagation();
        completeTaskItem(t, chk);
      });

      const titleBtn = row.createEl("button", {
        cls: "at-ln-row-title-btn",
        text: t.text,
        attr: { type: "button", title: t.inNote ? "In this note" : t.path || "" },
      });
      titleBtn.addEventListener("click", () => {
        if (!t.inNote && t.path) openNote(t.path);
      });

      if (t.priority === "high") {
        row.createSpan({ cls: "at-ln-pri-dot", attr: { title: "High priority" } });
      }

      if (typeof this.startFocusOnTask === "function") {
        const focusMini = row.createEl("button", {
          cls: "at-ln-row-focus",
          attr: { type: "button", title: `Focus ${this.settings?.focusMinutes || 25}m` },
        });
        if (typeof mountAtIcon === "function") mountAtIcon(focusMini, "timer", { size: 11.5 });
        else focusMini.setText("▶");
        focusMini.addEventListener("click", (e) => {
          e.stopPropagation();
          const v = getStudioView();
          const targetFile = t.file || this.app.vault.getAbstractFileByPath(t.path) || file;
          this.startFocusOnTask(t.text, { path: targetFile.path, file: targetFile, line: t.line, text: t.text }, v);
        });
      }

      const tagText = t.due ? formatShortDue(this, t.due) : !t.inNote && t.listName ? t.listName : "";
      if (tagText) row.createSpan({ cls: "at-ln-row-tag at-db-num", text: tagText });
    };

    const renderProjectRow = (list, p) => {
      const row = list.createEl("button", { cls: "at-ln-row is-clickable", attr: { type: "button", title: p.path } });
      const ico = row.createSpan({ cls: "at-ln-row-ico" });
      if (typeof mountSvgMarkup === "function" && typeof CORE.buildSvgRing === "function" && p.total > 0) {
        mountSvgMarkup(ico, CORE.buildSvgRing(p.pct, { size: 15, strokeWidth: 2.2, hideLabel: true }));
      } else if (typeof mountAtIcon === "function") {
        mountAtIcon(ico, "layers", { size: 12 });
      }
      row.createSpan({ cls: "at-ln-row-title", text: p.name });
      row.createSpan({
        cls: "at-ln-row-tag at-db-num",
        text: p.total > 0 ? `${p.done}/${p.total} · ${p.pct}%` : p.status || "ongoing",
      });
      row.addEventListener("click", () => openNote(p.path));
    };

    const renderGoalRow = (list, g) => {
      const row = list.createEl("button", { cls: "at-ln-row is-clickable", attr: { type: "button", title: g.path } });
      const ico = row.createSpan({ cls: "at-ln-row-ico" });
      if (typeof mountAtIcon === "function") mountAtIcon(ico, "star", { size: 12, accent: true });
      row.createSpan({ cls: "at-ln-row-title", text: g.name });
      row.createSpan({
        cls: "at-ln-row-tag at-db-num",
        text: g.targetDate ? formatShortDue(this, g.targetDate) : g.status || "ongoing",
      });
      row.addEventListener("click", () => openNote(g.path));
    };

    const renderInlineAdd = (placeholder, onCommit) => {
      const addLine = body.createDiv({ cls: "at-ln-inline-add" });
      const inp = addLine.createEl("input", {
        cls: "at-ln-bare-inp",
        type: "text",
        placeholder,
      });
      inp.addEventListener("keydown", async (e) => {
        if (e.key !== "Enter") return;
        e.preventDefault();
        const val = inp.value.trim();
        if (!val) return;
        inp.value = "";
        await onCommit(val);
      });
    };

    // ----- LENS ROUTING -----
    if (activeLens === "actions" || activeLens === "milestones") {
      const list = body.createDiv({ cls: "at-ln-stream" });
      const items = activeLens === "milestones" ? model.milestonesOpen : model.openTasks;
      if (items.length === 0) {
        list.createDiv({
          cls: "at-ln-empty",
          text: activeLens === "milestones" ? "No open milestones yet — add one below." : "All actions clear — add the next move below.",
        });
      } else {
        for (const t of items.slice(0, 10)) renderTaskRow(list, t);
      }
      renderInlineAdd(
        activeLens === "milestones" ? "+ Add milestone and press Enter…" : "+ Add next action and press Enter…",
        addTaskToCurrentNote
      );
    } else if (activeLens === "decisions") {
      const list = body.createDiv({ cls: "at-ln-stream" });
      if (model.decisions.length === 0) {
        list.createDiv({ cls: "at-ln-empty", text: "No decisions logged yet — capture one below." });
      } else {
        for (const d of model.decisions.slice(0, 8)) {
          const row = list.createDiv({ cls: "at-ln-row" });
          row.createSpan({ cls: "at-ln-row-lead at-db-num", text: d.date ? formatShortDue(this, d.date) : "Note" });
          row.createSpan({ cls: "at-ln-row-title is-wrap", text: d.text });
        }
      }
      renderInlineAdd("+ Log a dated decision or working update and press Enter…", addDecisionToCurrentNote);
    } else if (activeLens === "linked") {
      const list = body.createDiv({ cls: "at-ln-stream" });
      if (model.linkedTaskListPath) {
        const tbRow = list.createEl("button", { cls: "at-ln-row is-clickable", attr: { type: "button" } });
        tbRow.createSpan({ cls: "at-ln-row-lead", text: "Tasks" });
        tbRow.createSpan({
          cls: "at-ln-row-title",
          text: model.linkedTaskListPath.split("/").pop().replace(/\.md$/i, ""),
        });
        tbRow.createSpan({ cls: "at-ln-row-tag", text: "Board" });
        tbRow.addEventListener("click", () => openNote(model.linkedTaskListPath));
      }
      if (model.backlinks.length === 0 && !model.linkedTaskListPath) {
        list.createDiv({ cls: "at-ln-empty", text: "No linked notes yet — reference this note with [[wikilinks]]." });
      } else {
        for (const bl of model.backlinks.slice(0, 10)) {
          const row = list.createEl("button", { cls: "at-ln-row is-clickable", attr: { type: "button", title: bl.path } });
          row.createSpan({ cls: "at-ln-row-lead", text: bl.kind });
          row.createSpan({ cls: "at-ln-row-title", text: bl.name });
          row.addEventListener("click", () => openNote(bl.path));
        }
      }
      if (model.touchedDates?.length > 0) {
        const foot = body.createDiv({ cls: "at-ln-touched-foot at-db-num" });
        foot.createSpan({
          text: `Recent activity: ${model.touchedDates.slice(0, 4).map((d) => formatShortDue(this, d)).join(" · ")}`,
        });
      }
    } else if (activeLens === "outcomes") {
      const list = body.createDiv({ cls: "at-ln-stream" });
      const combined = [...(model.outcomesOpen || []), ...(model.carryoverTasks || []).slice(0, 6)];
      if (combined.length === 0) {
        list.createDiv({ cls: "at-ln-empty", text: "No open outcomes yet — define this period's priorities below." });
      } else {
        for (const t of combined.slice(0, 10)) renderTaskRow(list, t);
      }
      renderInlineAdd("+ Add outcome for this period and press Enter…", addTaskToCurrentNote);
    } else if (activeLens === "days") {
      const list = body.createDiv({ cls: "at-ln-stream" });
      if (!model.dailyLogs || model.dailyLogs.length === 0) {
        list.createDiv({ cls: "at-ln-empty", text: "No daily logs captured during this period yet." });
      } else {
        for (const dl of model.dailyLogs.slice(0, 10)) {
          const row = list.createEl("button", {
            cls: `at-ln-row is-clickable${dl.isToday ? " is-today" : ""}`,
            attr: { type: "button" },
          });
          row.createSpan({
            cls: "at-ln-row-lead at-db-num",
            text: dl.shortWeekday ? `${dl.shortWeekday} ${dl.dayNum}` : formatShortDue(this, dl.dateStr),
          });
          row.createSpan({
            cls: "at-ln-row-title",
            text: dl.snippet || (dl.exists ? formatShortDue(this, dl.dateStr) : "No log yet — click to start"),
          });
          row.createSpan({
            cls: "at-ln-row-tag at-db-num",
            text: dl.totalCount > 0 ? `${dl.doneCount}/${dl.totalCount}` : dl.exists ? "Logged" : "+",
          });
          row.addEventListener("click", async () => {
            if (dl.path) {
              await openNote(dl.path);
            } else if (typeof this.ensureDailyNote === "function") {
              const { file: df } = await this.ensureDailyNote(dl.dateStr, { vp: sources.vp, hydrateIfStub: true });
              if (df) await openNote(df.path);
            }
          });
        }
      }
    } else if (activeLens === "projects") {
      const list = body.createDiv({ cls: "at-ln-stream" });
      const projs = mode === "goal" || mode === "area" ? model.linkedProjects : model.ongoingProjects;
      if (!projs || projs.length === 0) {
        list.createDiv({ cls: "at-ln-empty", text: "No linked projects yet." });
      } else {
        for (const p of projs.slice(0, 10)) renderProjectRow(list, p);
      }
      if ((mode === "goal" || mode === "area") && typeof AtelierProjectModal !== "undefined") {
        const foot = body.createDiv({ cls: "at-ln-lens-foot" });
        const addPB = applyIconBtn(
          foot.createEl("button", { cls: "at-ln-foot-btn", attr: { type: "button" } }),
          "plus",
          "New project",
          { size: 11.5, accent: true, fallback: "+ New project" }
        );
        addPB.addEventListener("click", () => {
          new AtelierProjectModal(
            this.app,
            getStudioView(),
            null,
            mode === "goal" ? { prelinkGoal: file.basename } : { prelinkArea: file.basename }
          ).open();
        });
      }
    } else if (activeLens === "goals") {
      const list = body.createDiv({ cls: "at-ln-stream" });
      const goals = mode === "area" ? model.linkedGoals : model.activeGoals;
      if (!goals || goals.length === 0) {
        list.createDiv({ cls: "at-ln-empty", text: "No linked goals yet." });
      } else {
        for (const g of goals.slice(0, 8)) renderGoalRow(list, g);
      }
      if (mode === "area" && typeof AtelierGoalModal !== "undefined") {
        const foot = body.createDiv({ cls: "at-ln-lens-foot" });
        const addGB = applyIconBtn(
          foot.createEl("button", { cls: "at-ln-foot-btn", attr: { type: "button" } }),
          "plus",
          "New goal",
          { size: 11.5, accent: true, fallback: "+ New goal" }
        );
        addGB.addEventListener("click", () => {
          new AtelierGoalModal(this.app, getStudioView(), null, { prelinkArea: file.basename }).open();
        });
      }
    } else if (activeLens === "habits") {
      if (model.habits && model.habits.length > 0) {
        const hWrap = body.createDiv({ cls: "at-ln-habits-row" });
        for (const h of model.habits.slice(0, 10)) {
          const pill = hWrap.createEl("button", {
            cls: `at-ln-habit-pill${h.done ? " is-done" : ""}`,
            attr: { type: "button", "aria-pressed": h.done ? "true" : "false" },
          });
          pill.style.setProperty("--hab-color", h.color || "#d9844e");
          const dot = pill.createSpan({ cls: "at-ln-habit-chk" });
          if (h.done && typeof mountAtIcon === "function") mountAtIcon(dot, "check", { size: 9.5 });
          pill.createSpan({ cls: "at-ln-habit-title", text: h.title });
          if (h.streak > 0) pill.createSpan({ cls: "at-ln-habit-streak at-db-num", text: `${h.streak}d` });
          pill.addEventListener("click", async () => {
            if (typeof CORE.toggleHabitLogDate !== "function" || typeof CORE.serializeHabitsMarkdown !== "function") return;
            const hf = this.app.vault.getAbstractFileByPath(sources.habitsPath);
            if (!hf) return;
            pill.disabled = true;
            try {
              const curRaw = await this.app.vault.read(hf);
              const parsedHabits = CORE.parseHabitsMarkdown(curRaw, sources.todayStr);
              const { habits: nextHabits, completed } = CORE.toggleHabitLogDate(
                parsedHabits,
                h.id,
                sources.todayStr,
                sources.todayStr
              );
              const nextMd = CORE.serializeHabitsMarkdown(nextHabits, sources.todayStr);
              this.recordSelfWrite(hf.path);
              await this.app.vault.modify(hf, nextMd);
              this.playSound?.(completed ? "complete" : "click");
              await this.dispatchMutation({ paths: [hf.path] });
              await rerenderSelf();
            } finally {
              if (pill.isConnected) pill.disabled = false;
            }
          });
        }
      }
      if (model.commitmentsOpen && model.commitmentsOpen.length > 0) {
        const list = body.createDiv({ cls: "at-ln-stream" });
        for (const t of model.commitmentsOpen.slice(0, 8)) renderTaskRow(list, t);
      } else if (!model.habits || model.habits.length === 0) {
        body.createDiv({ cls: "at-ln-empty", text: "No recurring habits or commitments yet." });
      }
      renderInlineAdd("+ Add recurring commitment and press Enter…", addTaskToCurrentNote);
    } else if (activeLens === "wins" || activeLens === "done") {
      const list = body.createDiv({ cls: "at-ln-stream" });
      const wins = activeLens === "wins" ? model.noteWins || [] : [];
      const doneItems = activeLens === "wins" ? model.periodCompletedTasks || [] : model.doneTasks || [];
      const doneProjs = mode === "goal" && activeLens === "done" ? model.completedProjects || [] : [];

      for (const w of wins.slice(0, 6)) {
        const row = list.createDiv({ cls: "at-ln-row is-win" });
        const ico = row.createSpan({ cls: "at-ln-win-ico" });
        if (typeof mountAtIcon === "function") mountAtIcon(ico, "trophy", { size: 11, accent: true });
        row.createSpan({ cls: "at-ln-row-title", text: w.text });
        row.createSpan({ cls: "at-ln-row-tag", text: "Win" });
      }
      for (const p of doneProjs.slice(0, 6)) {
        const row = list.createEl("button", { cls: "at-ln-row is-clickable is-done", attr: { type: "button" } });
        const ico = row.createSpan({ cls: "at-ln-done-ico" });
        if (typeof mountAtIcon === "function") mountAtIcon(ico, "check", { size: 11 });
        row.createSpan({ cls: "at-ln-row-title", text: p.name });
        row.createSpan({ cls: "at-ln-row-tag", text: "Project" });
        row.addEventListener("click", () => openNote(p.path));
      }
      for (const dt of doneItems.slice(0, 12)) {
        const row = list.createDiv({ cls: "at-ln-row is-done" });
        const ico = row.createSpan({ cls: "at-ln-done-ico" });
        if (typeof mountAtIcon === "function") mountAtIcon(ico, "check", { size: 11 });
        row.createSpan({ cls: "at-ln-row-title", text: dt.text });
        const metaTxt = dt.completion ? formatShortDue(this, dt.completion) : dt.listName || "";
        if (metaTxt) row.createSpan({ cls: "at-ln-row-tag at-db-num", text: metaTxt });
      }
      if (wins.length === 0 && doneItems.length === 0 && doneProjs.length === 0) {
        list.createDiv({
          cls: "at-ln-empty",
          text: activeLens === "wins" ? "Completed tasks and logged wins for this period will gather here." : "Completed items will gather here.",
        });
      }
    }
  };

  /**
   * Unified Closing Reflection & Vault Prompt Backlog block for ALL note types
   * (`daily-reflect`, `daily-footer`, `weekly-reflect`, `monthly-reflect`,
   * `quarterly-reflect`, `yearly-reflect`, `project-reflect`, `goal-reflect`,
   * `area-reflect`, `reflect`).
   */
  P.renderLivingReflectBlock = async function (box, mode, file, raw, fm, source, el, ctx) {
    const kind = CORE.resolveReflectKind(mode, fm?.type, file.path);
    const todayStr = todayIso();
    const rawDate =
      kind === "daily" && /^\d{4}-\d{2}-\d{2}$/.test(String(file?.basename || ""))
        ? file.basename
        : /^\d{4}-\d{2}-\d{2}$/.test(String(fm?.date || "").slice(0, 10))
        ? String(fm.date).slice(0, 10)
        : todayStr;
    const curHour = currentHour();
    const state = this._getLivingNoteState(file.path);
    const rerenderSelf = () => this.renderAtelierNoteBlock(source, el, ctx);
    const openNote = async (targetPath) => {
      if (!targetPath) return;
      const target = this.app.vault.getAbstractFileByPath(targetPath);
      if (target) await this.app.workspace.getLeaf(false).openFile(target);
    };

    // ==================== 1. REFLECT HEADER + LIVE PROMPT BACKLOG ====================
    const promptsPath = CORE.PROMPT_LIBRARY_PATH || "0-planning/Prompts.md";
    const promptsFile = this.app.vault.getAbstractFileByPath(promptsPath);
    let parsedPrompts = null;
    if (promptsFile && typeof CORE.parsePromptsMarkdown === "function") {
      const pRaw = await this.app.vault.read(promptsFile).catch(() => "");
      parsedPrompts = CORE.parsePromptsMarkdown(pRaw);
    }

    let selectedPrompts = [];
    let freshCount = 0;
    if (typeof CORE.selectPromptsForContext === "function") {
      const sel = CORE.selectPromptsForContext(parsedPrompts, {
        kind,
        dateStr: rawDate,
        hour: curHour,
        offset: state.promptOffset || 0,
        count: 3,
      });
      selectedPrompts = Array.isArray(sel?.prompts) ? sel.prompts : [];
      freshCount = Number(sel?.freshCount || 0);
    }

    // Safe fallback if prompts core is not loaded
    if (selectedPrompts.length === 0) {
      const fallbackTexts =
        typeof CORE.getDailyReflectionPrompts === "function"
          ? CORE.getDailyReflectionPrompts(rawDate, curHour, state.promptOffset || 0)
          : ["What actually moved the needle?", "What created friction — and what's the fix?", "What deserves full attention next?"];
      selectedPrompts = fallbackTexts.map((t, idx) => ({
        id: `fb-${idx}`,
        text: t,
        category: kind,
        source: "backlog",
        isFresh: false,
        lastUsed: "",
      }));
    }

    const promptSec = box.createDiv({ cls: "at-dr-sec" });
    const pHead = promptSec.createDiv({ cls: "at-dr-head" });
    const pHeadL = pHead.createDiv({ cls: "at-dr-head-l" });
    pHeadL.createSpan({
      cls: "at-dr-kicker",
      text: kind === "daily" ? "REFLECT" : `REFLECT · ${kind.toUpperCase()}`,
    });
    if (freshCount > 0) {
      pHeadL.createSpan({
        cls: "at-dr-fresh-badge at-db-num",
        text: `${freshCount} fresh`,
        attr: { title: `${freshCount} prompt${freshCount === 1 ? "" : "s"} waiting in Fresh Queue` },
      });
    }

    const pHeadR = pHead.createDiv({ cls: "at-dr-head-r" });
    const addPromptToggle = pHeadR.createEl("button", {
      cls: `at-dr-link at-dr-add-prompt-btn${state.addingPrompt ? " is-active" : ""}`,
      text: state.addingPrompt ? "Cancel" : "+ New prompt",
      attr: { type: "button", "data-action": "new-prompt", title: "Add a fresh prompt straight into 0-planning/Prompts.md" },
    });
    addPromptToggle.addEventListener("click", () => {
      this._setLivingNoteState(file.path, { addingPrompt: !state.addingPrompt });
      rerenderSelf();
    });

    const shufBtn = pHeadR.createEl("button", {
      cls: "at-dr-link",
      text: "Shuffle",
      attr: { type: "button", "data-action": "shuffle-prompts", title: "Rotate to the next set of prompts" },
    });
    shufBtn.addEventListener("click", () => {
      this._setLivingNoteState(file.path, { promptOffset: (state.promptOffset || 0) + 1 });
      rerenderSelf();
    });

    const deckBtn = pHeadR.createEl("button", {
      cls: "at-dr-link",
      text: "Deck",
      attr: { type: "button", "data-action": "open-deck", title: `Open ${promptsPath}` },
    });
    deckBtn.addEventListener("click", async () => {
      const { file: pf } = await this._ensurePromptsFile(todayStr);
      if (pf) await openNote(pf.path);
    });

    // Inline 1-line `+ New prompt` composer (adds straight to 0-planning/Prompts.md Fresh Queue)
    if (state.addingPrompt) {
      const composer = promptSec.createDiv({ cls: "at-dr-composer" });
      const newInp = composer.createEl("input", {
        cls: "at-dr-new-inp",
        type: "text",
        placeholder: "Write a fresh reflection prompt…",
        attr: { "aria-label": "New reflection prompt" },
      });

      const catSel = composer.createEl("select", {
        cls: "at-dr-select",
        attr: { "aria-label": "Prompt category", title: "Category" },
      });
      const defaultCat = kind === "daily" ? "any" : kind;
      const categories = [
        { v: "any", l: "Any" },
        { v: "morning", l: "Morning" },
        { v: "evening", l: "Evening" },
        { v: "weekly", l: "Weekly" },
        { v: "project", l: "Project" },
        { v: "goal", l: "Goal" },
        { v: "area", l: "Area" },
        { v: "stoic", l: "Stoic" },
        { v: "craft", l: "Craft" },
        { v: "creative", l: "Creative" },
      ];
      for (const c of categories) {
        const opt = catSel.createEl("option", { value: c.v, text: c.l });
        if (c.v === defaultCat) opt.selected = true;
      }

      const queueSel = composer.createEl("select", {
        cls: "at-dr-select",
        attr: { "aria-label": "Prompt queue", title: "Destination section" },
      });
      for (const q of [
        { v: "fresh", l: "Fresh Queue" },
        { v: "custom", l: "Custom" },
        { v: "backlog", l: "Backlog" },
      ]) {
        const opt = queueSel.createEl("option", { value: q.v, text: q.l });
        if (q.v === "fresh") opt.selected = true;
      }

      const saveBtn = composer.createEl("button", {
        cls: "at-dr-save-prompt-btn",
        text: "Add",
        attr: { type: "button", "data-action": "save-prompt" },
      });

      const commitNewPrompt = async () => {
        const txt = newInp.value.trim();
        if (!txt) return;
        saveBtn.disabled = true;
        try {
          const { file: pf, path: pPath } = await this._ensurePromptsFile(todayStr);
          const curRaw = await this.app.vault.read(pf).catch(() => "");
          const nextMd =
            typeof CORE.addPromptToMarkdown === "function"
              ? CORE.addPromptToMarkdown(curRaw, { text: txt, category: catSel.value || "any", queue: queueSel.value || "fresh" }, todayStr)
              : `${curRaw.trimEnd()}\n- ${txt}\n`;
          this.recordSelfWrite(pPath);
          await this.app.vault.modify(pf, nextMd);
          this._setLivingNoteState(file.path, { addingPrompt: false, promptOffset: 0 });
          this.playSound?.("create");
          await this.dispatchMutation({ paths: [pPath] });
          new Notice(queueSel.value === "fresh" ? "Added to Fresh Queue ✓" : "Prompt saved to Deck ✓");
          rerenderSelf();
        } finally {
          if (saveBtn.isConnected) saveBtn.disabled = false;
        }
      };

      saveBtn.addEventListener("click", commitNewPrompt);
      newInp.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitNewPrompt();
        } else if (e.key === "Escape") {
          this._setLivingNoteState(file.path, { addingPrompt: false });
          rerenderSelf();
        }
      });
      setTimeout(() => {
        if (newInp.isConnected) newInp.focus();
      }, 0);
    }

    // Prompt Pills (NOTE: keep button textContent 100% pure prompt text — Fresh cue is a visual copper dot!)
    const pWrap = promptSec.createDiv({ cls: "at-dr-prompts" });
    for (const pr of selectedPrompts) {
      const promptText = String(pr?.text || pr || "").trim();
      if (!promptText) continue;
      const isFresh = Boolean(pr?.isFresh || pr?.source === "fresh");
      const btn = pWrap.createEl("button", {
        cls: `at-dr-prompt-btn${isFresh ? " is-fresh" : ""}`,
        attr: {
          type: "button",
          title: isFresh ? "Fresh Queue prompt — click to insert above footer" : "Insert prompt into this note",
          "data-prompt-id": pr?.id || "",
          "data-prompt-source": pr?.source || "backlog",
          "data-is-fresh": isFresh ? "true" : "false",
        },
      });
      if (isFresh) {
        btn.createSpan({ cls: "at-dr-fresh-dot", attr: { "aria-hidden": "true" } });
      } else if (typeof mountAtIcon === "function") {
        mountAtIcon(btn, "plus", { size: 11, accent: true });
      }
      btn.createSpan({ text: promptText });

      btn.addEventListener("click", async () => {
        this.recordSelfWrite(file.path);
        await this.app.vault.process(file, (content) =>
          typeof CORE.insertPromptAboveReflectBlock === "function"
            ? CORE.insertPromptAboveReflectBlock(content, promptText)
            : typeof CORE.insertPromptIntoDailyMarkdown === "function"
            ? CORE.insertPromptIntoDailyMarkdown(content, promptText)
            : `${content.trimEnd()}\n\n### ${promptText}\n\n`
        );

        // Rotate prompt in 0-planning/Prompts.md with `[used::YYYY-MM-DD]`
        const touchedPaths = [file.path];
        if (typeof CORE.markPromptUsedInMarkdown === "function") {
          try {
            const { file: pf, path: pPath } = await this._ensurePromptsFile(todayStr);
            const curPromptsRaw = await this.app.vault.read(pf).catch(() => "");
            const nextPromptsRaw = CORE.markPromptUsedInMarkdown(curPromptsRaw, promptText, todayStr);
            if (nextPromptsRaw && nextPromptsRaw !== curPromptsRaw) {
              this.recordSelfWrite(pPath);
              await this.app.vault.modify(pf, nextPromptsRaw);
              touchedPaths.push(pPath);
            }
          } catch (_) {}
        }

        this.playSound?.("create");
        await this.dispatchMutation({ paths: touchedPaths });
        new Notice("Prompt added to note");
        rerenderSelf();
      });
    }

    // ==================== 2. PERSONAL VAULT ECHO ====================
    const { entries, bookQuotes, directEchoes } = await this._collectLivingEchoes(kind, file, raw, fm, rawDate);
    let echo = null;
    let echoTotal = 0;

    if (directEchoes.length > 0) {
      const fallbackRes =
        typeof CORE.selectDailyEcho === "function"
          ? CORE.selectDailyEcho(rawDate, entries, bookQuotes, 0)
          : { echo: null, total: 0 };
      const combined = [...directEchoes, ...(fallbackRes.echo ? [fallbackRes.echo] : [])];
      echoTotal = combined.length;
      echo = combined[(state.echoOffset || 0) % combined.length];
    } else if (typeof CORE.selectDailyEcho === "function") {
      const echoRes = CORE.selectDailyEcho(rawDate, entries, bookQuotes, state.echoOffset || 0);
      echo = echoRes.echo;
      echoTotal = echoRes.total;
    }

    if (echo) {
      const eSec = box.createDiv({ cls: "at-dr-sec at-dr-echo-sec" });
      const eHead = eSec.createDiv({ cls: "at-dr-head" });
      eHead.createSpan({ cls: "at-dr-kicker", text: String(echo.badge || "VAULT ECHO").toUpperCase() });
      if (echoTotal > 1) {
        const nextEchoBtn = eHead.createEl("button", {
          cls: "at-dr-link",
          text: "Next echo",
          attr: { type: "button" },
        });
        nextEchoBtn.addEventListener("click", () => {
          this._setLivingNoteState(file.path, { echoOffset: (state.echoOffset || 0) + 1 });
          rerenderSelf();
        });
      }
      const quoteBox = eSec.createDiv({ cls: "at-dr-echo-body" });
      if (echo.prompt) quoteBox.createDiv({ cls: "at-dr-echo-prompt", text: echo.prompt });
      quoteBox.createDiv({ cls: "at-dr-echo-text", text: `“${echo.text}”` });
      if (echo.sourcePath) {
        const srcBtn = quoteBox.createEl("button", {
          cls: "at-dr-echo-src",
          text: `— ${echo.sourceLabel}`,
          attr: { type: "button" },
        });
        srcBtn.addEventListener("click", () => openNote(echo.sourcePath));
      }
    }

    // ==================== 3. QUIET WIN / NOTE CLOSURE ROW ====================
    const closeRow = box.createDiv({ cls: "at-dr-close-row" });
    const placeholderMap = {
      daily: "Log a win before closing the day…",
      weekly: "Log a highlight or win for this week…",
      monthly: "Log a highlight or win for this month…",
      quarterly: "Log a highlight or win for this quarter…",
      yearly: "Log a defining win for this year…",
      project: "Log a dated decision or milestone win…",
      goal: "Log milestone progress or a win…",
      area: "Log a highlight or adjustment…",
    };
    const btnLabelMap = {
      daily: "Log win",
      weekly: "Log win",
      monthly: "Log win",
      quarterly: "Log win",
      yearly: "Log win",
      project: "Log entry",
      goal: "Log win",
      area: "Log win",
    };

    const winInp = closeRow.createEl("input", {
      cls: "at-db-bare-inp",
      type: "text",
      placeholder: placeholderMap[kind] || "Log a win or note…",
    });
    const commitClosure = async () => {
      const val = winInp.value.trim();
      if (!val) return;
      winInp.value = "";
      this.recordSelfWrite(file.path);
      await this.app.vault.process(file, (content) => {
        if (kind === "project") {
          return CORE.insertDecisionIntoNoteMarkdown(content, val, todayStr);
        }
        if (kind === "daily" && typeof CORE.insertWinIntoDailyMarkdown === "function") {
          return CORE.insertWinIntoDailyMarkdown(content, val);
        }
        return CORE.insertWinAboveReflectBlock(content, val);
      });
      this.playSound?.("complete");
      await this.dispatchMutation({ paths: [file.path] });
      new Notice(kind === "project" ? "Logged entry ✓" : "Win logged ✓");
    };
    winInp.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        commitClosure();
      }
    });
    const winBtn = closeRow.createEl("button", {
      cls: "at-dr-win-btn",
      text: btnLabelMap[kind] || "Log win",
      attr: { type: "button" },
    });
    winBtn.addEventListener("click", commitClosure);

    // Evening Wrap shortcut on today's Daily Note (preserves Pass 9 behavior)
    if (kind === "daily" && rawDate === todayStr) {
      const wrapB = closeRow.createEl("button", {
        cls: "at-db-ghost-btn",
        attr: { type: "button", title: "Open Evening Wrap" },
      });
      if (typeof setAtButtonContent === "function") setAtButtonContent(wrapB, "moon", "Wrap", { size: 11.5 });
      else wrapB.setText("Wrap");
      wrapB.addEventListener("click", async () => {
        let v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
        if (!v) {
          await this.activateStudioView("overview", true);
          v = this.app.workspace.getLeavesOfType(VIEW_TYPE_ATELIER)?.[0]?.view;
        }
        if (v) {
          if (!v._cachedData && typeof v.collectVaultData === "function") {
            v._cachedData = await v.collectVaultData().catch(() => null);
          }
          if (typeof v.openDailyWrapModal === "function") v.openDailyWrapModal();
        }
      });
    }
  };

  /**
   * Wrapped `renderAtelierNoteBlock`:
   * - `daily` -> delegates untouched to original Pass 9 Daily Brief
   * - `*-reflect` / `daily-footer` / `reflect` -> atomic offscreen Unified Living Reflection & Prompt Backlog
   * - `project | weekly | monthly | quarterly | yearly | goal | area` -> atomic offscreen Living Note v2 Masthead
   */
  P.renderAtelierNoteBlock = async function (source, el, ctx) {
    const mode = String(source || "").trim().toLowerCase().split(/\s+/)[0] || "project";

    if (mode === "daily") {
      return origRenderAtelierNoteBlock.call(this, source, el, ctx);
    }

    const isReflect = typeof CORE.isReflectBlockMode === "function" && CORE.isReflectBlockMode(mode);
    const isLiving = typeof CORE.isLivingNoteMode === "function" && CORE.isLivingNoteMode(mode);

    if (!isReflect && !isLiving) {
      return origRenderAtelierNoteBlock.call(this, source, el, ctx);
    }

    const preset =
      typeof this.getActivePaletteTokens === "function"
        ? this.getActivePaletteTokens()
        : (typeof ACCENT_PRESETS !== "undefined" && ACCENT_PRESETS[this.settings?.accentPreset]) || {
            accent: "#d9844e",
            soft: "rgba(217, 132, 78, 0.16)",
          };

    const file = ctx?.sourcePath ? this.app.vault.getAbstractFileByPath(ctx.sourcePath) : null;
    if (!file) {
      el.empty();
      const fallbackBox = el.createDiv({
        cls: isReflect
          ? `at-note-widget at-nw-daily-reflect at-nw-reflect`
          : `at-note-widget at-nw-living at-nw-${mode}`,
      });
      fallbackBox.style.setProperty("--at-accent", preset.accent);
      fallbackBox.style.setProperty("--at-accent-soft", preset.soft);
      fallbackBox.createSpan({ cls: "at-panel-meta", text: `ATELIER ${mode.toUpperCase()} WIDGET` });
      return;
    }

    const raw = await this.app.vault.read(file).catch(() => "");
    const fm = Object.assign(
      {},
      this.app.metadataCache?.getFileCache?.(file)?.frontmatter || {},
      typeof CORE.parseFrontmatter === "function" ? CORE.parseFrontmatter(raw) : {},
      this.getFmOverride?.(file.path) || {}
    );

    // Atomic offscreen DOM build -> zero-flicker single swap
    const box = document.createElement("div");
    box.style.setProperty("--at-accent", preset.accent);
    box.style.setProperty("--at-accent-soft", preset.soft);

    if (isReflect) {
      const kind = CORE.resolveReflectKind(mode, fm?.type, file.path);
      box.className = `at-note-widget at-nw-daily-reflect at-nw-reflect at-nw-reflect-${kind}`;
      await this.renderLivingReflectBlock(box, mode, file, raw, fm, source, el, ctx);
    } else {
      box.className = `at-note-widget at-nw-living at-nw-${mode}`;
      await this.renderLivingNoteBlock(box, mode, file, raw, fm, source, el, ctx);
    }

    if (typeof el.replaceChildren === "function") {
      el.replaceChildren(box);
    } else {
      el.empty();
      el.appendChild(box);
    }
  };
})();
