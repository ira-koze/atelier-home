/* ==========================================================================
   THE ATELIER — Native Habit Tracker UI (12e-view-studio-habits.js)
   Auto-globbed right after 12d-view-studio-media.js via build.mjs.
   Three cohesive, zero-bloat surfaces backed by plain Markdown (`0-planning/Habits.md`):
   1. Home Bento Canvas Widget (`_renderHabitsWidget`)
   2. Agenda -> Today compact check-in strip (`_renderAgendaTodayHabitsStrip`)
   3. Agenda -> Habits 14-day interactive studio (`renderHabitsStudio`)
   ========================================================================== */

(function registerStudioHabitsMethods() {
  const DAY_LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
  const TIME_ORDER = { morning: 1, afternoon: 2, anytime: 3, evening: 4 };
  const TIME_LABELS = { morning: "Morning", afternoon: "Afternoon", evening: "Evening", anytime: "Anytime" };
  const VALID_HABIT_STYLES = ["matrix", "rings", "checklist"];

  function weeklyTargetForCadence(cadence = "daily") {
    const raw = String(cadence || "daily").toLowerCase().trim();
    if (raw === "weekdays") return 5;
    const m = raw.match(/^(\d+)\s*x/);
    if (m) return Math.max(1, Math.min(7, Number(m[1]) || 7));
    return 7;
  }

  function isoDayLetter(dateStr = "") {
    const parts = String(dateStr || "").split("-").map(Number);
    if (parts.length !== 3) return "";
    const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
    return DAY_LETTERS[dt.getUTCDay()] || "";
  }

  function isoDayNum(dateStr = "") {
    const parts = String(dateStr || "").split("-");
    return parts.length === 3 ? String(Number(parts[2])) : "";
  }

  Object.assign(AtelierStudioView.prototype, {
    /* Cross-space links (Agenda ↔ Jots ↔ Habits ↔ Content): render only when the target space is on,
       route through spaces-core's navigateToTab when present, and never flip show*Tab silently. */
    _atSpaceOn(tabId) {
      const s = this.plugin?.settings || {};
      if (typeof CORE !== "undefined" && typeof CORE.isSpaceEnabled === "function") {
        try {
          return Boolean(CORE.isSpaceEnabled(s, tabId));
        } catch (_) {}
      }
      if (tabId === "memos") return s.showMemosTab !== false;
      if (tabId === "calendar") return s.showAgendaTab !== false;
      if (tabId === "studio") return s.showContentTab !== false;
      if (tabId === "library") return s.showLibraryTab !== false;
      if (tabId === "overview") return s.showHomeTab !== false;
      return true;
    },

    _atGoSpace(tabId, prep, opts = {}) {
      const apply = () => {
        if (typeof prep === "function") prep(this);
      };
      if (typeof this.navigateToTab === "function") {
        return this.navigateToTab(tabId, Object.assign({}, opts, { beforeRender: apply }));
      }
      if (!this._atSpaceOn(tabId)) {
        if (typeof opts.fallback === "function") opts.fallback();
        return false;
      }
      apply();
      if (this.activeTab !== tabId) this.plugin?.playSound?.("tab");
      this.activeTab = tabId;
      this.render({ preserveScroll: false });
      return true;
    },

    _getHabitsStyle() {
      const raw = String(this.plugin?.settings?.habitsStyle || "matrix").trim().toLowerCase();
      if (raw === "grid") return "matrix";
      if (raw === "list") return "checklist";
      return VALID_HABIT_STYLES.includes(raw) ? raw : "matrix";
    },

    _isHabitFeatureDiscovered(featureId) {
      const s = this.plugin?.settings || {};
      if (s.progressiveDiscovery === false) return true;
      if (typeof CORE !== "undefined" && CORE) {
        if (typeof CORE.isFeatureDiscovered === "function") {
          try { return Boolean(CORE.isFeatureDiscovered(s, featureId)); } catch (_) {}
        }
        if (typeof CORE.isFeatureRevealed === "function") {
          try { return Boolean(CORE.isFeatureRevealed(s, featureId)); } catch (_) {}
        }
      }
      return Array.isArray(s.discoveredFeatures) && s.discoveredFeatures.includes(featureId);
    },

    _markHabitFeatureDiscovered(featureId) {
      const s = this.plugin?.settings;
      if (!s || !featureId) return;
      let changed = false;
      if (typeof CORE !== "undefined" && CORE && typeof CORE.markFeatureDiscovered === "function") {
        try {
          const prevLen = Array.isArray(s.discoveredFeatures) ? s.discoveredFeatures.length : 0;
          const res = CORE.markFeatureDiscovered(s, featureId);
          const nextLen = Array.isArray(s.discoveredFeatures) ? s.discoveredFeatures.length : 0;
          changed = Boolean(res === true || nextLen !== prevLen);
        } catch (_) {}
      } else {
        if (!Array.isArray(s.discoveredFeatures)) s.discoveredFeatures = [];
        if (!s.discoveredFeatures.includes(featureId)) {
          s.discoveredFeatures.push(featureId);
          changed = true;
        }
      }
      if (changed) this.plugin?.saveSettings?.();
    },

    _renderHabitsStyleSwitch(host, opts = {}) {
      const cur = this._getHabitsStyle();
      return this._renderCyclingLayoutSwitch(
        host,
        [
          { id: "matrix", label: "Grid", icon: "grid" },
          { id: "rings", label: "Rings", icon: "circle-dot" },
          { id: "checklist", label: "List", icon: "list" },
        ],
        cur,
        async (id) => {
          if (this.plugin?.settings) {
            this.plugin.settings.habitsStyle = id;
            await this.plugin.saveSettings?.();
          }
          this.plugin.playSound?.("morph");
          await this.render({ preserveScroll: true });
          this.contentEl?.querySelector(".at-habits-style-seg")?.focus({ preventScroll: true });
        },
        {
          cls: "at-habits-style-seg",
          compact: Boolean(opts.compact),
          dataAttr: "data-habits-style",
          ariaLabel: "Habits view style",
          morphKey: opts.compact ? "habits-widget" : "habits",
        }
      );
    },

    _isJustCompletedHabit(habitId, dateStr) {
      const jc = this._justCompletedHabit;
      if (!jc || !habitId || !dateStr) return false;
      if (Date.now() - Number(jc.at || 0) > 900) return false;
      return jc.id === habitId && jc.date === dateStr;
    },

    _mountHabitStreakBadge(host, habit, opts = {}) {
      const streak = Number(habit?.currentStreak) || 0;
      const best = Number(habit?.bestStreak) || streak;
      const unit = habit?.streakUnit || "d";
      if (streak <= 0 && !opts.showZero) return null;
      const isHot = streak >= 7;
      const cls = [
        "at-habit-streak-pill",
        streak > 0 ? "is-lit" : "is-idle",
        isHot ? "is-hot" : "",
      ]
        .filter(Boolean)
        .join(" ");
      const pill = host.createSpan({
        cls,
        attr: {
          title:
            streak > 0
              ? `Current streak: ${streak}${unit}${best > streak ? ` · Best: ${best}${unit}` : ""}`
              : best > 0
              ? `No active streak · Best: ${best}${unit}`
              : "Log today to start a streak",
        },
      });
      if (streak > 0) {
        mountAtIcon(pill, "flame", { size: isHot ? 11 : 10, accent: true, cls: "at-habit-streak-ico" });
      }
      pill.createSpan({ cls: "at-habit-streak-val", text: `${streak}${unit}` });
      return pill;
    },

    _mountHabitWeeklyBar(host, habit, recent7) {
      const logSet = new Set(habit.log || []);
      const done7 = recent7.filter((ds) => logSet.has(ds)).length;
      const target7 = weeklyTargetForCadence(habit.cadence);
      const pct = Math.min(100, Math.round((done7 / Math.max(1, target7)) * 100));
      const wrap = host.createDiv({
        cls: `at-habit-wk-prog${pct >= 100 ? " is-complete" : ""}`,
        attr: { title: `Weekly progress: ${done7} of ${target7} (${pct}%)` },
      });
      const track = wrap.createDiv({ cls: "at-habit-wk-track" });
      const fill = track.createDiv({ cls: "at-habit-wk-fill" });
      fill.style.width = `${pct}%`;
      fill.style.setProperty("--hab-color", habit.color || "var(--at-accent, #d9844e)");
      wrap.createSpan({ cls: "at-habit-wk-lbl", text: `${done7}/${target7}` });
      return { done7, target7, pct };
    },

    _mountHabitCompletionRing(host, habit, recent7, opts = {}) {
      const logSet = new Set(habit.log || []);
      const done7 = recent7.filter((ds) => logSet.has(ds)).length;
      const target7 = weeklyTargetForCadence(habit.cadence);
      const pct = Math.min(100, Math.round((done7 / Math.max(1, target7)) * 100));
      const size = Number(opts.size) || 44;
      const strokeWidth = Number(opts.strokeWidth) || 4;
      const ringWrap = host.createDiv({ cls: "at-habit-ring-svg-wrap" });
      if (typeof CORE?.buildSvgRing === "function" && typeof mountSvgMarkup === "function") {
        mountSvgMarkup(
          ringWrap,
          CORE.buildSvgRing(pct, {
            size,
            strokeWidth,
            accent: "var(--hab-color, var(--at-accent, #d9844e))",
            track: "var(--at-habit-ring-track, rgba(244,238,228,0.12))",
            textColor: "var(--at-ink, #f4f0e8)",
            label: `${done7}/${target7}`,
          })
        );
      } else {
        ringWrap.createSpan({ cls: "at-habit-ring-fallback", text: `${done7}/${target7}` });
      }
      return { done7, target7, pct };
    },

    _getHabitsFilePath() {
      return (
        String(this.plugin?.settings?.nativeHabitsPath || "0-planning/Habits.md")
          .trim()
          .replace(/^\/+/, "") || "0-planning/Habits.md"
      );
    },

    async _ensureHabitsLoaded(todayStr = "") {
      const today = todayStr || window.moment().format("YYYY-MM-DD");
      const filePath = this._getHabitsFilePath();
      const tf = this.app.vault.getAbstractFileByPath(filePath);
      if (!tf) {
        this._habitsList = Array.isArray(this._habitsList) ? this._habitsList : [];
        return this._habitsList;
      }
      try {
        const raw = await this.app.vault.cachedRead(tf);
        this._habitsList = CORE.parseHabitsMarkdown(raw, today);
        return this._habitsList;
      } catch (_) {
        return Array.isArray(this._habitsList) ? this._habitsList : [];
      }
    },

    async _saveHabitsList(nextHabits, opts = {}) {
      const today = opts.todayStr || window.moment().format("YYYY-MM-DD");
      const filePath = this._getHabitsFilePath();
      const prevHabits = Array.isArray(this._habitsList) ? this._habitsList.slice() : [];
      this._habitsList = Array.isArray(nextHabits) ? nextHabits.slice() : [];
      if (this._cachedData) this._cachedData.habits = this._habitsList;

      const md = CORE.serializeHabitsMarkdown(this._habitsList, today);
      const dir = filePath.includes("/") ? filePath.slice(0, filePath.lastIndexOf("/")) : "";
      if (dir && typeof this._ensureFolderExists === "function") {
        await this._ensureFolderExists(dir);
      }

      this.plugin.recordSelfWrite(filePath);
      const existing = this.app.vault.getAbstractFileByPath(filePath);
      if (existing) {
        await this.app.vault.modify(existing, md);
      } else {
        await this.app.vault.create(filePath, md);
      }

      if (opts.undoLabel) {
        this.showUndoToast(opts.undoLabel, async () => {
          this._habitsList = prevHabits;
          if (this._cachedData) this._cachedData.habits = prevHabits;
          const prevMd = CORE.serializeHabitsMarkdown(prevHabits, today);
          this.plugin.recordSelfWrite(filePath);
          const f = this.app.vault.getAbstractFileByPath(filePath);
          if (f) await this.app.vault.modify(f, prevMd);
          await this.render({ preserveScroll: true });
        });
      }
    },

    async _toggleHabitOnDate(habitId, dateStr, opts = {}) {
      const today = window.moment().format("YYYY-MM-DD");
      const targetDate = dateStr || today;
      const current = Array.isArray(this._habitsList) ? this._habitsList : [];
      const target = current.find((h) => h.id === habitId);
      if (!target) return;
      const { habits: next, completed } = CORE.toggleHabitLogDate(current, habitId, targetDate, today);
      this._justCompletedHabit = completed ? { id: habitId, date: targetDate, at: Date.now() } : null;
      this.plugin.playSound?.(completed ? "complete" : "click");
      await this._saveHabitsList(next, {
        todayStr: today,
        undoLabel: opts.silent ? "" : `${completed ? "Logged" : "Unchecked"} ${target.title}`,
      });
      await this.render({ preserveScroll: true });
      if (completed) {
        const clearId = setTimeout(() => {
          if (this._justCompletedHabit?.id === habitId && this._justCompletedHabit?.date === targetDate) {
            this._justCompletedHabit = null;
          }
        }, 720);
        this._registerCleanup?.(() => clearTimeout(clearId));
      }
    },

    /* --------------------------------------------------------------------
       1. HOME BENTO CANVAS WIDGET (`type: "habits"`)
       -------------------------------------------------------------------- */
    _renderHabitsWidget(container, data, widget = {}) {
      const s = this.plugin.settings;
      if (s.showHabits === false) return;
      const cfg = widget.config && typeof widget.config === "object" ? widget.config : {};
      const showWeekStrip = cfg.showWeekStrip !== false;
      const hideCompleted = Boolean(cfg.hideCompleted);
      const timeFilter = String(cfg.timeFilter || "all");
      const todayStr = window.moment().format("YYYY-MM-DD");
      const allHabits = Array.isArray(data?.habits)
        ? data.habits
        : Array.isArray(this._habitsList)
        ? this._habitsList
        : [];
      this._habitsList = allHabits;

      const activeHabits = allHabits
        .filter((h) => !h.archived)
        .filter((h) => (timeFilter === "all" ? true : h.timeOfDay === timeFilter))
        .sort((a, b) => (TIME_ORDER[a.timeOfDay] || 3) - (TIME_ORDER[b.timeOfDay] || 3));

      const visibleHabits = hideCompleted ? activeHabits.filter((h) => !h.doneToday) : activeHabits;
      const summary = CORE.computeDailyHabitSummary(allHabits, todayStr);
      const recent7 = CORE.getRecentHabitDates(todayStr, 7);

      const habitsStyle = this._getHabitsStyle();
      const panel = container.classList?.contains("at-widget-body")
        ? container.createDiv({ cls: "at-panel at-habits-widget", attr: { "data-at-habits-style": habitsStyle } })
        : container.createDiv({ cls: "at-panel at-habits-widget", attr: { "data-at-habits-style": habitsStyle } });

      const head = panel.createDiv({ cls: "at-panel-head at-habits-w-head" });
      const titleGrp = head.createDiv({ cls: "at-habits-w-title-grp" });
      titleGrp.createEl("h3", { cls: "at-panel-title", text: String(widget.title || "").trim() || "Habits" });
      if (summary.totalDue > 0) {
        titleGrp.createSpan({
          cls: `at-habits-progress-pill${summary.allDone ? " is-complete" : ""}`,
          text: summary.allDone ? "All done" : `${summary.doneDue}/${summary.totalDue}`,
        });
      }

      const headActs = head.createDiv({ cls: "at-habits-w-acts" });
      this._renderHabitsStyleSwitch(headActs, { compact: true });
      const addToggleBtn = headActs.createEl("button", {
        cls: "at-mini-btn ghost at-habits-w-add-btn",
        attr: { type: "button", title: "Add habit", "aria-label": "Add habit" },
      });
      mountAtIcon(addToggleBtn, "plus", { size: 12.5 });
      addToggleBtn.addEventListener("click", () => {
        this._habitsWidgetAdding = !this._habitsWidgetAdding;
        this.render({ preserveScroll: true });
        if (this._habitsWidgetAdding) {
          setTimeout(() => this.contentEl?.querySelector(".at-habits-quick-inp")?.focus(), 20);
        }
      });

      if (this._atSpaceOn("calendar")) {
        const openStudioBtn = headActs.createEl("button", {
          cls: "at-sec-link",
          text: "Habits →",
          attr: { type: "button", title: "Open Habits Space" },
        });
        openStudioBtn.addEventListener("click", () => {
          this._markHabitFeatureDiscovered("habits");
          this._atGoSpace("calendar", () => {
            this.calMode = "habits";
          });
        });
      }

      // Inline Quick-Add Bar
      if (this._habitsWidgetAdding) {
        const addBar = panel.createDiv({ cls: "at-habits-quick-add" });
        const inp = addBar.createEl("input", {
          type: "text",
          cls: "at-inline-input at-habits-quick-inp",
          attr: { placeholder: "New daily habit (Enter to add)…", "aria-label": "New habit title" },
        });
        const cadSel = addBar.createEl("select", { cls: "at-habits-mini-select", attr: { "aria-label": "Cadence" } });
        for (const [v, l] of [["daily", "Daily"], ["weekdays", "Weekdays"], ["3x/week", "3×/wk"], ["5x/week", "5×/wk"]]) {
          cadSel.createEl("option", { value: v, text: l });
        }
        const commit = async () => {
          const title = inp.value.trim();
          if (!title) {
            this._habitsWidgetAdding = false;
            this.render({ preserveScroll: true });
            return;
          }
          const next = CORE.upsertHabit(this._habitsList || [], { title, cadence: cadSel.value }, todayStr);
          this._habitsWidgetAdding = false;
          await this._saveHabitsList(next, { todayStr, undoLabel: `Added habit "${title}"` });
          await this.render({ preserveScroll: true });
        };
        inp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            commit();
          } else if (ev.key === "Escape") {
            this._habitsWidgetAdding = false;
            this.render({ preserveScroll: true });
          }
        });
        const okBtn = addBar.createEl("button", { cls: "at-action-btn accent at-habits-ok-btn", text: "Add", attr: { type: "button" } });
        okBtn.addEventListener("click", commit);
      }

      if (activeHabits.length === 0) {
        const empty = panel.createDiv({ cls: "at-habits-empty is-invite" });
        if (!this._habitsWidgetAdding) {
          // A quiet preview of what a week of streaks looks like.
          const week = empty.createDiv({ cls: "at-habits-invite-week", attr: { "aria-hidden": "true" } });
          for (let d = 0; d < 7; d++) week.createSpan({ cls: `at-habits-invite-dot${d < 4 ? " is-on" : ""}${d === 3 ? " is-today" : ""}` });
          empty.createDiv({ cls: "at-habits-invite-title", text: "Small things, every day" });
          empty.createDiv({ cls: "at-habits-invite-sub", text: "Pick one to start a streak. Check-ins are kept as plain Markdown in your vault." });
          const starters = empty.createDiv({ cls: "at-habits-invite-starters", attr: { role: "group", "aria-label": "Starter habits" } });
          for (const [title, cadence] of [
            ["Read 20 min", "daily"],
            ["Move 30 min", "5x/week"],
            ["Journal", "daily"],
            ["Drink water", "daily"],
          ]) {
            const chip = starters.createEl("button", {
              cls: "at-habits-invite-chip",
              text: title,
              attr: { type: "button", "data-habit-starter": title, title: `Track “${title}” (${cadence})` },
            });
            chip.addEventListener("click", async () => {
              chip.disabled = true;
              this.plugin.playSound?.("click");
              const next = CORE.upsertHabit(this._habitsList || [], { title, cadence }, todayStr);
              await this._saveHabitsList(next, { todayStr, undoLabel: `Added habit "${title}"` });
              await this.render({ preserveScroll: true });
            });
          }
        }
        const addFirst = empty.createEl("button", { cls: "at-action-btn at-tonal-cta", attr: { type: "button" } });
        setAtButtonContent(addFirst, "plus", "Your own habit", { size: 12.5 });
        if (this._habitsWidgetAdding) addFirst.style.display = "none";
        addFirst.addEventListener("click", () => {
          this._habitsWidgetAdding = true;
          this.render({ preserveScroll: true });
          setTimeout(() => this.contentEl?.querySelector(".at-habits-quick-inp")?.focus(), 20);
        });
        return;
      }

      const mountWidgetRhythmFooter = () => {
        if (summary.totalDue <= 0) return;
        const foot = panel.createDiv({ cls: "at-habits-w-rhythm-foot" });
        const meter = foot.createDiv({ cls: "at-habits-rhythm-track" });
        const fill = meter.createDiv({ cls: "at-habits-rhythm-fill" });
        fill.style.width = `${summary.pct}%`;
        const meta = foot.createDiv({ cls: "at-habits-w-rhythm-meta" });
        meta.createSpan({ text: summary.allDone ? "Daily rhythm complete" : `${summary.doneDue}/${summary.totalDue} today · ${summary.pct}%` });
        if (summary.activeStreaks > 0) {
          meta.createSpan({ text: `${summary.activeStreaks} active ${summary.activeStreaks === 1 ? "streak" : "streaks"}` });
        }
      };

      if (habitsStyle === "rings") {
        const listEl = panel.createDiv({ cls: "at-habits-w-list at-habits-rings-grid" });
        for (const h of visibleHabits) {
          const justDone = this._isJustCompletedHabit(h.id, todayStr);
          const card = listEl.createEl("button", {
            cls: `at-habit-ring-card${h.doneToday ? " is-done" : ""}${justDone ? " is-just-completed" : ""}`,
            attr: {
              type: "button",
              "data-habit-id": h.id,
              "aria-pressed": h.doneToday ? "true" : "false",
              "aria-label": `Toggle ${h.title} today`,
              style: `--hab-color:${h.color}`,
            },
          });
          const ringHead = card.createDiv({ cls: "at-habit-ring-top" });
          const { done7, target7 } = this._mountHabitCompletionRing(ringHead, h, recent7, { size: 42, strokeWidth: 3.8 });
          const stateDot = ringHead.createSpan({
            cls: `at-habit-ring-today-dot${h.doneToday ? " is-checked" : ""}${justDone ? " is-just-completed" : ""}`,
            attr: { "aria-hidden": "true" },
          });
          if (h.doneToday) mountAtIcon(stateDot, "check", { size: 10 });
          card.createDiv({ cls: "at-habit-ring-title", text: h.title });
          const metaRow = card.createDiv({ cls: "at-habit-ring-meta" });
          metaRow.createSpan({ cls: "at-habit-ring-week", text: `${done7}/${target7} wk` });
          this._mountHabitStreakBadge(metaRow, h);
          card.addEventListener("click", () => this._toggleHabitOnDate(h.id, todayStr));
        }
        mountWidgetRhythmFooter();
        return;
      }

      if (habitsStyle === "checklist") {
        const listEl = panel.createDiv({ cls: "at-habits-w-list at-habits-checklist" });
        for (const h of visibleHabits) {
          const justDone = this._isJustCompletedHabit(h.id, todayStr);
          const row = listEl.createDiv({
            cls: `at-habit-row is-checklist${h.doneToday ? " is-done" : ""}${justDone ? " is-just-completed" : ""}`,
            attr: { "data-habit-id": h.id, style: `--hab-color:${h.color}` },
          });
          const chk = row.createEl("button", {
            cls: `at-habit-check${h.doneToday ? " is-checked" : ""}${justDone ? " is-just-completed" : ""}`,
            attr: {
              type: "button",
              "aria-pressed": h.doneToday ? "true" : "false",
              "aria-label": `Toggle ${h.title}`,
              style: `--hab-color:${h.color}`,
            },
          });
          if (h.doneToday) mountAtIcon(chk, "check", { size: 11 });
          chk.addEventListener("click", (ev) => {
            ev.stopPropagation();
            this._toggleHabitOnDate(h.id, todayStr);
          });

          const info = row.createDiv({ cls: "at-habit-row-info" });
          info.createSpan({ cls: "at-habit-row-title", text: h.title });
          this._mountHabitWeeklyBar(row, h, recent7);
          this._mountHabitStreakBadge(row, h);
          row.addEventListener("click", () => this._toggleHabitOnDate(h.id, todayStr));
        }
        mountWidgetRhythmFooter();
        return;
      }

      const listEl = panel.createDiv({ cls: "at-habits-w-list" });
      for (const h of visibleHabits) {
        const justDone = this._isJustCompletedHabit(h.id, todayStr);
        const row = listEl.createDiv({
          cls: `at-habit-row${h.doneToday ? " is-done" : ""}${justDone ? " is-just-completed" : ""}`,
          attr: { "data-habit-id": h.id, style: `--hab-color:${h.color}` },
        });
        const chk = row.createEl("button", {
          cls: `at-habit-check${h.doneToday ? " is-checked" : ""}${justDone ? " is-just-completed" : ""}`,
          attr: {
            type: "button",
            "aria-pressed": h.doneToday ? "true" : "false",
            "aria-label": `Toggle ${h.title}`,
            style: `--hab-color:${h.color}`,
          },
        });
        if (h.doneToday) mountAtIcon(chk, "check", { size: 11 });
        chk.addEventListener("click", () => this._toggleHabitOnDate(h.id, todayStr));

        const info = row.createDiv({ cls: "at-habit-row-info" });
        info.createSpan({ cls: "at-habit-row-title", text: h.title });
        this._mountHabitStreakBadge(info, h);

        if (showWeekStrip) {
          const dots = row.createDiv({ cls: "at-habit-dots7" });
          const logSet = new Set(h.log || []);
          for (const ds of recent7) {
            const lit = logSet.has(ds);
            const justDot = this._isJustCompletedHabit(h.id, ds);
            const dot = dots.createEl("button", {
              cls: `at-habit-dot${lit ? " is-lit" : ""}${ds === todayStr ? " is-today" : ""}${justDot ? " is-just-completed" : ""}`,
              attr: {
                type: "button",
                title: `${ds}${lit ? " · Completed" : ""}`,
                "aria-label": `${h.title} on ${ds}`,
                style: `--hab-color:${h.color}`,
              },
            });
            dot.addEventListener("click", (ev) => {
              ev.stopPropagation();
              this._toggleHabitOnDate(h.id, ds);
            });
          }
        }
      }
      mountWidgetRhythmFooter();
    },

    /* --------------------------------------------------------------------
       2. AGENDA -> TODAY COMPACT HABIT STRIP
       -------------------------------------------------------------------- */
    _renderAgendaTodayHabitsStrip(container, data, todayStr) {
      if (this.plugin.settings.showHabits === false) return;
      const allHabits = Array.isArray(data?.habits)
        ? data.habits
        : Array.isArray(this._habitsList)
        ? this._habitsList
        : [];
      this._habitsList = allHabits;
      const dueHabits = allHabits
        .filter((h) => !h.archived && CORE.isHabitDueOnDate(h, todayStr))
        .sort((a, b) => (TIME_ORDER[a.timeOfDay] || 3) - (TIME_ORDER[b.timeOfDay] || 3));
      if (dueHabits.length === 0) return;

      const summary = CORE.computeDailyHabitSummary(allHabits, todayStr);
      const discovered = this._isHabitFeatureDiscovered("agenda-habits-strip");
      const strip = container.createDiv({
        cls: `at-agenda-habits-strip is-agenda-tail${discovered ? "" : " is-fresh-discovery"}`,
        attr: {
          role: "region",
          "aria-label": "Today's habits",
          "data-discovery-revealed": discovered ? "true" : "false",
        },
      });

      const lead = strip.createDiv({ cls: "at-agenda-habits-lead" });
      lead.createSpan({ cls: "at-agenda-habits-label", text: "Today's habits" });
      lead.createSpan({
        cls: `at-habits-progress-pill${summary.allDone ? " is-complete" : ""}`,
        text: `${summary.doneDue}/${summary.totalDue}`,
      });

      const chips = strip.createDiv({ cls: "at-agenda-habits-chips" });
      for (const h of dueHabits) {
        const justDone = this._isJustCompletedHabit(h.id, todayStr);
        const chip = chips.createEl("button", {
          cls: `at-agenda-habit-chip${h.doneToday ? " is-done" : ""}${justDone ? " is-just-completed" : ""}`,
          attr: {
            type: "button",
            "data-habit-id": h.id,
            "aria-pressed": h.doneToday ? "true" : "false",
            style: `--hab-color:${h.color}`,
          },
        });
        const dot = chip.createSpan({ cls: "at-agenda-habit-dot" });
        if (h.doneToday) mountAtIcon(dot, "check", { size: 9.5 });
        chip.createSpan({ cls: "at-agenda-habit-name", text: h.title });
        if (h.currentStreak >= 2) {
          chip.createSpan({ cls: "at-agenda-habit-streak", text: `${h.currentStreak}${h.streakUnit || "d"}` });
        }
        chip.addEventListener("click", () => {
          this._markHabitFeatureDiscovered("agenda-habits-strip");
          this._toggleHabitOnDate(h.id, todayStr);
        });
      }

      const gridBtn = strip.createEl("button", {
        cls: "at-sec-link at-agenda-habits-link",
        text: "Habits →",
        attr: { type: "button", title: "Open Habits Space" },
      });
      gridBtn.addEventListener("click", () => {
        this._markHabitFeatureDiscovered("agenda-habits-strip");
        this._markHabitFeatureDiscovered("habits");
        this.calMode = "habits";
        this.render({ preserveScroll: false });
      });
    },

    /* --------------------------------------------------------------------
       3. AGENDA -> HABITS FULL 14-DAY STUDIO
       -------------------------------------------------------------------- */
    renderHabitsStudio(shell, data, todayStr) {
      this._markHabitFeatureDiscovered("habits");
      const today = todayStr || window.moment().format("YYYY-MM-DD");
      const allHabits = Array.isArray(data?.habits)
        ? data.habits
        : Array.isArray(this._habitsList)
        ? this._habitsList
        : [];
      this._habitsList = allHabits;

      const activeHabits = allHabits
        .filter((h) => !h.archived)
        .sort((a, b) => (TIME_ORDER[a.timeOfDay] || 3) - (TIME_ORDER[b.timeOfDay] || 3));
      const archivedHabits = allHabits.filter((h) => h.archived);
      const summary = CORE.computeDailyHabitSummary(allHabits, today);
      const dates14 = CORE.getRecentHabitDates(today, 14);

      const habitsStyle = this._getHabitsStyle();
      const activeCardStyle = ["elevated", "hairline", "flat"].includes(String(this.plugin?.settings?.bentoCardStyle || "").toLowerCase())
        ? String(this.plugin.settings.bentoCardStyle).toLowerCase()
        : "elevated";
      const restModeOn = Boolean(this.plugin?.settings?.profileRestMode);
      const recent7 = CORE.getRecentHabitDates(today, 7);
      const root = shell.createDiv({
        cls: `at-habits-studio${restModeOn ? " is-rest-mode" : ""}`,
        attr: {
          "data-at-habits-style": habitsStyle,
          "data-at-card-style": activeCardStyle,
          "data-rest-mode": restModeOn ? "on" : "off",
        },
      });

      // Compact Rhythm Summary & Streamlined Action Bar
      const topBar = root.createDiv({ cls: "at-habits-studio-top" });
      const rhythmSummary = topBar.createDiv({ cls: "at-habits-rhythm-summary" });
      const kpis = rhythmSummary.createDiv({ cls: "at-habits-studio-kpis" });
      kpis.createSpan({
        cls: `at-habits-kpi${summary.allDone ? " is-accent" : ""}`,
        text: `Today ${summary.doneDue}/${summary.totalDue} (${summary.pct}%)`,
      });
      if (activeHabits.length) {
        const statsBtn = kpis.createEl("button", {
          cls: "at-sec-link at-habit-stats-toggle", text: "Trends",
          attr: { type: "button", "aria-expanded": String(Boolean(this._showHabitTrends)) },
        });
        const trends = kpis.createSpan({ cls: "at-habit-trends",
          text: summary.activeStreaks + " active streak" + (summary.activeStreaks === 1 ? "" : "s") +
            " · " + summary.avgRate30d + "% 30-day average" });
        trends.hidden = !this._showHabitTrends;
        statsBtn.addEventListener("click", () => {
          this._showHabitTrends = trends.hidden;
          trends.hidden = !this._showHabitTrends;
          statsBtn.setAttribute("aria-expanded", String(this._showHabitTrends));
        });
      }
      if (summary.totalDue > 0) {
        const rhythmTrack = rhythmSummary.createDiv({
          cls: "at-habits-rhythm-track is-studio",
          attr: { role: "progressbar", "aria-valuenow": String(summary.pct), "aria-valuemin": "0", "aria-valuemax": "100", "aria-label": "Today's habits completion" },
        });
        const rhythmFill = rhythmTrack.createDiv({ cls: "at-habits-rhythm-fill" });
        rhythmFill.style.width = `${summary.pct}%`;
      }

      const topActs = topBar.createDiv({ cls: "at-habits-studio-acts" });
      this._renderHabitsStyleSwitch(topActs);
      const restBtn = topActs.createEl("button", {
        cls: `at-action-btn at-habits-rest-btn${restModeOn ? " is-active" : ""}`,
        attr: {
          type: "button",
          "data-action": "toggle-habits-rest-mode",
          "aria-pressed": restModeOn ? "true" : "false",
          title: "Pause streak pressure on recovery days",
        },
      });
      setAtButtonContent(restBtn, "moon", restModeOn ? "Rest Mode: On" : "Rest Mode", { size: 12.5, accent: restModeOn });
      restBtn.addEventListener("click", async () => {
        if (!this.plugin?.settings) return;
        this.plugin.settings.profileRestMode = !Boolean(this.plugin.settings.profileRestMode);
        this.plugin.playSound?.("morph");
        await this.plugin.saveSettings?.();
        this.render({ preserveScroll: true });
      });
      if (archivedHabits.length > 0) {
        const archBtn = topActs.createEl("button", {
          cls: `at-action-btn${this._habitsShowArchived ? " active" : ""}`,
          text: this._habitsShowArchived ? "Hide Archived" : `Archived (${archivedHabits.length})`,
          attr: { type: "button" },
        });
        archBtn.addEventListener("click", () => {
          this._habitsShowArchived = !this._habitsShowArchived;
          this.render({ preserveScroll: true });
        });
      }

      const newBtn = topActs.createEl("button", {
        cls: "at-action-btn at-tonal-cta at-habits-new-btn",
        attr: { type: "button", title: "Create a new recurring habit" },
      });
      setAtButtonContent(newBtn, "repeat", "New Habit", { size: 13 });
      newBtn.addEventListener("click", () => {
        this._editingHabitDraft = this._editingHabitDraft
          ? null
          : { id: "", title: "", cadence: "daily", timeOfDay: "morning", color: CORE.HABIT_COLOR_SWATCHES[0].hex };
        this.render({ preserveScroll: true });
        if (this._editingHabitDraft) {
          setTimeout(() => this.contentEl?.querySelector(".at-habit-form-title")?.focus(), 25);
        }
      });

      // Inline Habit Composer / Editor
      if (this._editingHabitDraft) {
        const draft = this._editingHabitDraft;
        const form = root.createDiv({ cls: "at-habit-editor-card" });
        const titleInp = form.createEl("input", {
          type: "text",
          cls: "at-inline-input at-habit-form-title",
          attr: { placeholder: "Habit name (e.g. Morning Movement, Read 20 Pages)…", "aria-label": "Habit name" },
        });
        titleInp.value = draft.title || "";
        titleInp.addEventListener("input", () => { draft.title = titleInp.value; });

        const controls = form.createDiv({ cls: "at-habit-editor-controls" });
        const cadSel = controls.createEl("select", { cls: "at-media-select", attr: { "aria-label": "Cadence" } });
        for (const [v, l] of [["daily", "Daily"], ["weekdays", "Weekdays"], ["3x/week", "3× / week"], ["4x/week", "4× / week"], ["5x/week", "5× / week"]]) {
          const o = cadSel.createEl("option", { value: v, text: l });
          if (draft.cadence === v) o.selected = true;
        }
        cadSel.addEventListener("change", () => { draft.cadence = cadSel.value; });

        const timeSel = controls.createEl("select", { cls: "at-media-select", attr: { "aria-label": "Time of day" } });
        for (const [v, l] of [["morning", "Morning"], ["afternoon", "Afternoon"], ["evening", "Evening"], ["anytime", "Anytime"]]) {
          const o = timeSel.createEl("option", { value: v, text: l });
          if (draft.timeOfDay === v) o.selected = true;
        }
        timeSel.addEventListener("change", () => { draft.timeOfDay = timeSel.value; });

        const swatches = controls.createDiv({ cls: "at-habit-swatches" });
        for (const sw of CORE.HABIT_COLOR_SWATCHES) {
          const sb = swatches.createEl("button", {
            cls: `at-habit-swatch${draft.color === sw.hex ? " is-active" : ""}`,
            attr: { type: "button", title: sw.label, "aria-label": sw.label, style: `background:${sw.hex}` },
          });
          sb.addEventListener("click", () => {
            draft.color = sw.hex;
            this.render({ preserveScroll: true });
          });
        }

        const formActs = controls.createDiv({ cls: "at-habit-editor-acts" });
        const cancelBtn = formActs.createEl("button", { cls: "at-action-btn", text: "Cancel", attr: { type: "button" } });
        cancelBtn.addEventListener("click", () => {
          this._editingHabitDraft = null;
          this.render({ preserveScroll: true });
        });
        const saveBtn = formActs.createEl("button", {
          cls: "at-action-btn accent",
          text: draft.id ? "Save" : "Create Habit",
          attr: { type: "button" },
        });
        const commitDraft = async () => {
          const title = String(draft.title || "").trim();
          if (!title) return;
          const next = CORE.upsertHabit(this._habitsList || [], draft, today);
          this._editingHabitDraft = null;
          await this._saveHabitsList(next, { todayStr: today, undoLabel: draft.id ? `Updated "${title}"` : `Added "${title}"` });
          await this.render({ preserveScroll: true });
        };
        saveBtn.addEventListener("click", commitDraft);
        titleInp.addEventListener("keydown", (ev) => {
          if (ev.key === "Enter") {
            ev.preventDefault();
            commitDraft();
          } else if (ev.key === "Escape") {
            this._editingHabitDraft = null;
            this.render({ preserveScroll: true });
          }
        });
      }

      // Empty State
      if (activeHabits.length === 0) {
        const empty = root.createDiv({ cls: "at-habits-studio-empty" });
        mountAtIcon(empty, "repeat", { size: 28, accent: true });
        empty.createDiv({ cls: "at-habits-empty-title", text: "Build your daily rhythm" });
        const startBtn = empty.createEl("button", { cls: "at-action-btn at-tonal-cta", attr: { type: "button" } });
        setAtButtonContent(startBtn, "repeat", "Create First Habit", { size: 13 });
        startBtn.addEventListener("click", () => {
          this._editingHabitDraft = { id: "", title: "", cadence: "daily", timeOfDay: "morning", color: CORE.HABIT_COLOR_SWATCHES[0].hex };
          this.render({ preserveScroll: true });
          setTimeout(() => this.contentEl?.querySelector(".at-habit-form-title")?.focus(), 25);
        });
        return;
      }

      const mountStudioRowActions = (parent, h) => {
        const rowActs = parent.createDiv({ cls: "at-habits-row-acts" });
        const editBtn = rowActs.createEl("button", {
          cls: "at-mini-btn ghost",
          attr: { type: "button", title: "Edit habit", "aria-label": `Edit ${h.title}` },
        });
        mountAtIcon(editBtn, "edit", { size: 11.5 });
        editBtn.addEventListener("click", (ev) => {
          ev.stopPropagation();
          this._editingHabitDraft = {
            id: h.id,
            title: h.title,
            cadence: h.cadence,
            timeOfDay: h.timeOfDay,
            color: h.color,
          };
          this.render({ preserveScroll: true });
        });

        const delBtn = rowActs.createEl("button", {
          cls: "at-mini-btn ghost",
          attr: { type: "button", title: "Delete habit", "aria-label": `Delete ${h.title}` },
        });
        mountAtIcon(delBtn, "trash", { size: 11.5 });
        delBtn.addEventListener("click", async (ev) => {
          ev.stopPropagation();
          const next = CORE.deleteHabit(this._habitsList || [], h.id);
          await this._saveHabitsList(next, { todayStr: today, undoLabel: `Deleted "${h.title}"` });
          await this.render({ preserveScroll: true });
        });
      };

      if (habitsStyle === "rings") {
        const ringsGrid = root.createDiv({ cls: "at-habits-rings-studio-grid" });
        for (const h of activeHabits) {
          const justDone = this._isJustCompletedHabit(h.id, today);
          const card = ringsGrid.createDiv({
            cls: `at-habit-ring-card is-studio${h.doneToday ? " is-done" : ""}${justDone ? " is-just-completed" : ""}`,
            attr: { "data-habit-id": h.id, style: `--hab-color:${h.color}` },
          });
          const cardHead = card.createDiv({ cls: "at-habit-ring-studio-head" });
          const tapBtn = cardHead.createEl("button", {
            cls: "at-habit-ring-tap",
            attr: {
              type: "button",
              "aria-pressed": h.doneToday ? "true" : "false",
              "aria-label": `Toggle ${h.title} today`,
              title: h.doneToday ? "Completed today — tap to undo" : "Tap to log today",
            },
          });
          const { done7, target7 } = this._mountHabitCompletionRing(tapBtn, h, recent7, { size: 52, strokeWidth: 4.2 });
          const copy = cardHead.createDiv({ cls: "at-habit-ring-copy" });
          copy.createDiv({ cls: "at-habit-ring-title", text: h.title });
          const subParts = [h.cadence === "daily" ? "Daily" : h.cadence === "weekdays" ? "Weekdays" : h.cadence];
          if (h.timeOfDay && h.timeOfDay !== "anytime") subParts.push(TIME_LABELS[h.timeOfDay] || h.timeOfDay);
          copy.createDiv({ cls: "at-habits-name-sub", text: subParts.join(" · ") });

          const chk = cardHead.createEl("button", {
            cls: `at-habit-check${h.doneToday ? " is-checked" : ""}${justDone ? " is-just-completed" : ""}`,
            attr: {
              type: "button",
              "aria-pressed": h.doneToday ? "true" : "false",
              "aria-label": `Toggle ${h.title} today`,
              style: `--hab-color:${h.color}`,
            },
          });
          if (h.doneToday) mountAtIcon(chk, "check", { size: 11 });
          tapBtn.addEventListener("click", () => this._toggleHabitOnDate(h.id, today));
          chk.addEventListener("click", (ev) => {
            ev.stopPropagation();
            this._toggleHabitOnDate(h.id, today);
          });

          // Interactive 7-day rhythm strip & weekly bar inside each Ring card
          const ringMid = card.createDiv({ cls: "at-habit-ring-studio-mid" });
          this._mountHabitWeeklyBar(ringMid, h, recent7);
          const rDots = ringMid.createDiv({ cls: "at-habit-dots7" });
          const rLogSet = new Set(h.log || []);
          for (const ds of recent7) {
            const lit = rLogSet.has(ds);
            const justDot = this._isJustCompletedHabit(h.id, ds);
            const dot = rDots.createEl("button", {
              cls: `at-habit-dot${lit ? " is-lit" : ""}${ds === today ? " is-today" : ""}${justDot ? " is-just-completed" : ""}`,
              attr: {
                type: "button",
                title: `${h.title} · ${ds}${lit ? " (Done)" : ""}`,
                "aria-label": `${h.title} on ${ds}`,
                style: `--hab-color:${h.color}`,
              },
            });
            dot.addEventListener("click", (ev) => {
              ev.stopPropagation();
              this._toggleHabitOnDate(h.id, ds);
            });
          }

          const foot = card.createDiv({ cls: "at-habit-ring-studio-foot" });
          const statsWrap = foot.createDiv({ cls: "at-habit-ring-stats" });
          this._mountHabitStreakBadge(statsWrap, h, { showZero: true });
          statsWrap.createSpan({ cls: "at-habit-ring-week", text: `${done7}/${target7} wk · ${h.rate30d}%` });
          mountStudioRowActions(foot, h);
        }
      } else if (habitsStyle === "checklist") {
        const chkList = root.createDiv({ cls: "at-habits-checklist-studio" });
        for (const h of activeHabits) {
          const justDone = this._isJustCompletedHabit(h.id, today);
          const row = chkList.createDiv({
            cls: `at-habit-check-row${h.doneToday ? " is-done" : ""}${justDone ? " is-just-completed" : ""}`,
            attr: { "data-habit-id": h.id, style: `--hab-color:${h.color}` },
          });
          const chk = row.createEl("button", {
            cls: `at-habit-check${h.doneToday ? " is-checked" : ""}${justDone ? " is-just-completed" : ""}`,
            attr: {
              type: "button",
              "aria-pressed": h.doneToday ? "true" : "false",
              "aria-label": `Toggle ${h.title} today`,
              style: `--hab-color:${h.color}`,
            },
          });
          if (h.doneToday) mountAtIcon(chk, "check", { size: 11 });
          chk.addEventListener("click", (ev) => {
            ev.stopPropagation();
            this._toggleHabitOnDate(h.id, today);
          });

          const meta = row.createDiv({ cls: "at-habits-name-meta" });
          meta.createDiv({ cls: "at-habits-name-txt", text: h.title });
          const subParts = [h.cadence === "daily" ? "Daily" : h.cadence === "weekdays" ? "Weekdays" : h.cadence];
          if (h.timeOfDay && h.timeOfDay !== "anytime") subParts.push(TIME_LABELS[h.timeOfDay] || h.timeOfDay);
          meta.createDiv({ cls: "at-habits-name-sub", text: subParts.join(" · ") });

          const mid = row.createDiv({ cls: "at-habit-list-mid" });
          this._mountHabitWeeklyBar(mid, h, recent7);
          const lDots = mid.createDiv({ cls: "at-habit-dots7" });
          const lLogSet = new Set(h.log || []);
          for (const ds of recent7) {
            const lit = lLogSet.has(ds);
            const justDot = this._isJustCompletedHabit(h.id, ds);
            const dot = lDots.createEl("button", {
              cls: `at-habit-dot${lit ? " is-lit" : ""}${ds === today ? " is-today" : ""}${justDot ? " is-just-completed" : ""}`,
              attr: {
                type: "button",
                title: `${h.title} · ${ds}${lit ? " (Done)" : ""}`,
                "aria-label": `${h.title} on ${ds}`,
                style: `--hab-color:${h.color}`,
              },
            });
            dot.addEventListener("click", (ev) => {
              ev.stopPropagation();
              this._toggleHabitOnDate(h.id, ds);
            });
          }

          const right = row.createDiv({ cls: "at-habit-check-right" });
          this._mountHabitStreakBadge(right, h);
          mountStudioRowActions(right, h);
          row.addEventListener("click", (ev) => {
            if (ev.target?.closest?.("button")) return;
            this._toggleHabitOnDate(h.id, today);
          });
        }
      } else {
        // Interactive Habit Grid — crisp 7-day window ending Today on narrow/mobile screens, full 14-day grid on desktop
        const viewportW = typeof window !== "undefined" ? window.innerWidth || 1280 : 1280;
        const containerW = Number(shell?.clientWidth) || viewportW;
        const isNarrowGrid = viewportW <= 640 || (containerW > 0 && containerW <= 540);
        const matrixDates = isNarrowGrid ? recent7 : dates14;
        const matrixWrap = root.createDiv({ cls: "at-habits-matrix-wrap" });
        const matrix = matrixWrap.createDiv({
          cls: `at-habits-matrix${isNarrowGrid ? " is-week-window" : ""}`,
          attr: { "data-days-window": String(matrixDates.length) },
        });

        // Column headers
        const mHead = matrix.createDiv({ cls: "at-habits-matrix-head" });
        mHead.createDiv({ cls: "at-habits-col-name", text: "HABIT" });
        const dayCols = mHead.createDiv({ cls: "at-habits-col-days" });
        for (const ds of matrixDates) {
          const dCell = dayCols.createDiv({ cls: `at-habits-day-hdr${ds === today ? " is-today" : ""}` });
          dCell.createSpan({ cls: "at-habits-day-ltr", text: isoDayLetter(ds) });
          dCell.createSpan({ cls: "at-habits-day-num", text: isoDayNum(ds) });
        }
        mHead.createDiv({ cls: "at-habits-col-stats", text: "STREAK · 30D" });

        // Active habit rows
        for (const h of activeHabits) {
          const justDone = this._isJustCompletedHabit(h.id, today);
          const row = matrix.createDiv({
            cls: `at-habits-matrix-row${h.doneToday ? " is-done-today" : ""}${justDone ? " is-just-completed" : ""}`,
            attr: { "data-habit-id": h.id, style: `--hab-color:${h.color}` },
          });

          const nameCol = row.createDiv({ cls: "at-habits-col-name" });
          const chk = nameCol.createEl("button", {
            cls: `at-habit-check${h.doneToday ? " is-checked" : ""}${justDone ? " is-just-completed" : ""}`,
            attr: { type: "button", "aria-label": `Toggle ${h.title} today`, style: `--hab-color:${h.color}` },
          });
          if (h.doneToday) mountAtIcon(chk, "check", { size: 11 });
          chk.addEventListener("click", () => this._toggleHabitOnDate(h.id, today));

          const meta = nameCol.createDiv({ cls: "at-habits-name-meta" });
          meta.createDiv({ cls: "at-habits-name-txt", text: h.title });
          const subLine = meta.createDiv({ cls: "at-habits-name-sub-row" });
          const subParts = [h.cadence === "daily" ? "Daily" : h.cadence === "weekdays" ? "Weekdays" : h.cadence];
          if (h.timeOfDay && h.timeOfDay !== "anytime") subParts.push(TIME_LABELS[h.timeOfDay] || h.timeOfDay);
          subLine.createSpan({ cls: "at-habits-name-sub", text: subParts.join(" · ") });
          this._mountHabitWeeklyBar(subLine, h, recent7);

          // Interactive day cells ending on Today
          const cellsWrap = row.createDiv({ cls: "at-habits-col-days" });
          const logSet = new Set(h.log || []);
          for (const ds of matrixDates) {
            const lit = logSet.has(ds);
            const due = CORE.isHabitDueOnDate(h, ds);
            const justCell = this._isJustCompletedHabit(h.id, ds);
            const cell = cellsWrap.createEl("button", {
              cls: `at-habits-cell${lit ? " is-lit" : ""}${ds === today ? " is-today" : ""}${!due ? " is-rest" : ""}${justCell ? " is-just-completed" : ""}`,
              attr: {
                type: "button",
                title: `${h.title} · ${ds}${lit ? " (Done)" : due ? "" : " (Rest day)"}`,
                "aria-label": `${h.title} on ${ds}`,
                style: `--hab-color:${h.color}`,
              },
            });
            if (lit) mountAtIcon(cell, "check", { size: 10.5 });
            cell.addEventListener("click", () => this._toggleHabitOnDate(h.id, ds));
          }

          // Stats + calm hover edit/archive/delete
          const statCol = row.createDiv({ cls: "at-habits-col-stats" });
          this._mountHabitStreakBadge(statCol, h, { showZero: true });
          statCol.createSpan({ cls: "at-habits-rate-txt", text: `${h.rate30d}%` });
          mountStudioRowActions(statCol, h);
        }

        // Auto-scroll right edge (Today) into view only for wider 14-day grids that overflow horizontally
        if (!isNarrowGrid && typeof requestAnimationFrame === "function") {
          requestAnimationFrame(() => {
            if (matrixWrap.isConnected && matrixWrap.scrollWidth > matrixWrap.clientWidth) {
              matrixWrap.scrollLeft = matrixWrap.scrollWidth;
            }
          });
        }
      }

      // Optional Archived list
      if (this._habitsShowArchived && archivedHabits.length > 0) {
        const archSec = root.createDiv({ cls: "at-habits-archived-sec" });
        archSec.createDiv({ cls: "at-habits-archived-head", text: "ARCHIVED HABITS" });
        for (const ah of archivedHabits) {
          const ar = archSec.createDiv({ cls: "at-habits-archived-row" });
          ar.createSpan({ text: ah.title });
          const restBtn = ar.createEl("button", { cls: "at-action-btn", text: "Restore", attr: { type: "button" } });
          restBtn.addEventListener("click", async () => {
            const next = CORE.archiveHabit(this._habitsList || [], ah.id, false, today);
            await this._saveHabitsList(next, { todayStr: today, undoLabel: `Restored "${ah.title}"` });
            await this.render({ preserveScroll: true });
          });
        }
      }
    },
  });
})();
